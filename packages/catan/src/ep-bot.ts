import { pips, YIELD, type Res } from "./board.ts";
import { citySpots, COST, has, left, open, settleSpots, sum, T, type Five, type Move, type Rng, type State } from "./engine.ts";
import { atCouncil, bulk, berths, corsairSpots, crewSpots, epRoadOk, epStartRoads, epStartSpots, EP_COST, foggy, foundSpots, full, haulSpots, huntable, launchSpots, quaysBy, QUESTS, reach, seaway, skills, spare, step, epSiteOk, type Boat, type Cargo } from "./ep.ts";
/** 探险家与海盗的电脑玩家：每条船按装着的东西找目的地，走最短的海路去。 */
type Want = { cost: Five; move: Move; w: number };
const max = <X,>(a: X[], f: (x: X) => number): X => a.reduce((x, y) => f(y) > f(x) ? y : x);
const worth = (s: State, v: number) => { const t = T(s), seen = new Set<number>(); let n = 0; for (const h of t.verts[v].hs) { const x = s.board.hexes[h], r = YIELD[x.t]; if (r !== null) { n += pips(x.n); if (!seen.has(r)) n += 1.5; seen.add(r); } else if (x.t === "G" && x.n) n += pips(x.n) * 1.4; } return n; };
const ends = (s: State, e: number) => { const q = T(s).edges[e]; return [q.a, q.b]; };
/** 从一条边出发，到每条水道要几步 */
function chart(s: State, from: number) { const t = T(s), d = new Map([[from, 0]]), q = [from]; for (const x of q) { if (x !== from && ends(s, x).some(v => foggy(s, v).length)) continue; for (const v of ends(s, x)) for (const y of t.verts[v].es) if (!d.has(y) && seaway(s, y)) { d.set(y, d.get(x)! + 1); q.push(y); } } return d; }
const own = (s: State, p: number) => s.ep!.boats.filter(b => b.by === p);
const quays = (s: State, p: number) => Object.entries(s.ep!.quay).filter(([v]) => s.builds.some(b => b.v === +v && b.by === p)).map(([v, l]) => ({ v: +v, l }));
/** 这条船想去哪些边，各值多少 */
function aims(s: State, b: Boat): Map<number, number> {
  const e = s.ep!, p = b.by, t = T(s), out = new Map<number, number>(), put = (x: number, w: number) => { if (seaway(s, x) && w > (out.get(x) ?? 0)) out.set(x, w); }, at = (v: number, w: number) => { for (const x of t.verts[v].es) put(x, w); }, near = (h: number, w: number) => { for (const v of t.hv[h]) at(v, w); };
  const fog = (w: number) => { for (let x = 0; x < t.edges.length; x++) if (seaway(s, x) && ends(s, x).some(v => foggy(s, v).length)) put(x, w); }, busy = own(s, p).filter(o => o !== b);
  if (b.load.includes("fish") || b.load.includes("spice")) { if (e.council !== null) { at(t.hv[e.council][0], 20); at(t.hv[e.council][3], 20); } if (b.load.includes("spice") && b.load.includes("crew")) for (const f of e.farms) if (!f.men[p]) near(f.h, 22); return out; }
  if (b.load.includes("settler")) { if (left(s, p).settle > 0) for (let v = 0; v < t.verts.length; v++) if (!s.builds.some(q => q.v === v || t.verts[v].vs.includes(q.v)) && epSiteOk(s, p, v) && !t.verts[v].hs.some(h => e.home.includes(h))) at(v, 7 + worth(s, v)); fog(11); return out; }
  if (b.load.includes("crew")) { const n = b.load.filter(c => c === "crew").length; for (const l of e.lairs) if (l.won === null && sum(l.men) < 3) near(l.h, 12 + sum(l.men) * 2 + n); for (const f of e.farms) if (!f.men[p]) near(f.h, f.sacks ? 17 : 8); fog(9); return out; }
  for (const q of e.shoals) if (q.fish) near(q.h, 15); for (const l of e.lairs) if (l.won !== null && l.won !== s.tick && l.men[p]) near(l.h, 6);
  for (const q of quays(s, p)) at(q.v, q.l.length ? 16 : 4); if (busy.every(o => o.load.length || o.mp === 0)) fog(8); else fog(5); if (QUESTS[e.id].includes("fish")) for (const q of e.shoals) near(q.h, 4.5); return out;
}
/** 往目标走一段；已经在最好的地方就不动 */
function head(s: State, b: Boat): { e: number; d: number; best: number; toll: boolean } | null {
  const a = aims(s, b); if (!a.size) return null; const go = reach(s, b); if (!go.size) return null; const sp = full(s, b.by), val = (from: number, spent: number) => { const d = chart(s, from); let n = -1; for (const [x, w] of a) { const k = d.get(x); if (k !== undefined) n = Math.max(n, w / (2 + (k + spent) / sp + (k ? .25 : 0))); } return n; };
  // 海图只从目标倒着算一次：每个目标分数随距离衰减，取能走到的边里最高的
  const here = val(b.e, 0), list = [...go].map(([x, w]) => ({ e: x, d: w.d, toll: w.toll, best: val(x, 0) - (w.toll ? .6 : 0) })); const top = max(list, x => x.best * 100 - x.d); return top.best > here + .01 ? top : null;
}
const loadFor = (s: State, p: number, pool: Cargo[]): Cargo[] => pool.includes("spice") ? pool.filter(c => c === "spice").slice(0, 2) : pool.includes("fish") ? ["fish"] : pool.includes("settler") ? ["settler"] : pool.filter(c => c === "crew").slice(0, 2);
export function epSail(s: State, p: number, r: Rng): Move {
  const e = s.ep!, bs = own(s, p), t = T(s);
  for (const b of bs) if (huntable(s, b)) return { type: "HUNT", id: b.id };
  if (!e.cast && e.shoals.some(q => !q.fish) && QUESTS[e.id].includes("fish")) return { type: "CAST" };
  for (const b of [...bs].sort((x, y) => (y.id === e.now ? 1 : 0) - (x.id === e.now ? 1 : 0) || bulk(y.load) - bulk(x.load))) {
    if (atCouncil(s, b) && b.load.some(c => c === "fish" || c === "spice")) return { type: "SELLOFF", id: b.id };
    const crew = crewSpots(s, b); if (crew.length) { const q = max(crew, x => e.farms.some(f => f.h === x.h && f.sacks) ? 9 : e.lairs.some(l => l.h === x.h) ? 5 + x.max : 1); return { type: "LAND", id: b.id, h: q.h, n: q.max }; }
    const site = foundSpots(s, b).filter(v => !t.verts[v].hs.every(h => e.home.includes(h) || s.board.hexes[h].t === "S")); if (site.length) { const v = max(site, x => worth(s, x)), go = b.mp === 0 ? null : head(s, b); if (!go || worth(s, v) >= 5) return { type: "FOUND", id: b.id, v }; }
    const haul = haulSpots(s, b); if (haul.length) return { type: "HAUL", id: b.id, h: haul[0] };
    const dock = quaysBy(s, b)[0]; if (dock !== undefined && b.mp !== 0) { const q = e.quay[dock] ?? [], want = loadFor(s, p, [...b.load, ...q]); if (q.length && !b.load.length && want.length || b.load.length === 1 && b.load[0] === "crew" && q.includes("crew")) return { type: "SHIFT", id: b.id, v: dock, ship: want }; }
    if (b.mp === 0) continue; const go = head(s, b); if (go) return { type: "VOYAGE", id: b.id, e: go.e };
  }
  // 差一点就到的船，付 1 羊毛再走两步
  for (const b of bs) if (!b.wool && b.load.length && b.mp !== 0 && s.players[p].res[2] > 1 && e.now === b.id && r(2)) return { type: "WOOL", id: b.id };
  return { type: "END" };
}
export function epPhase(s: State, p: number, r: Rng): Move {
  const e = s.ep!, t = T(s);
  if (s.phase === "setup") { const k = step(s)!; if (k.k === "harbor" || k.k === "settle") return { type: "SETTLE", v: max(epStartSpots(s), v => worth(s, v) + r(10) / 20) }; if (k.k === "road") return { type: "ROAD", e: max(epStartRoads(s), x => Math.max(...ends(s, x).map(v => worth(s, v))) + r(10) / 10) }; return { type: "LAUNCH", e: max(launchSpots(s, p), x => Math.max(...ends(s, x).map(v => t.verts[v].x))) }; }
  if (s.phase === "pirate") return { type: "CORSAIR", h: max(corsairSpots(s), h => { let n = r(10) / 10; for (const b of e.boats) if (t.he[h].includes(b.e)) n += b.by === p ? -5 : sum(s.players[b.by].res) || e.gold[b.by] ? 3 + open(s, b.by) * .4 : .5; if (e.shoals.some(q => q.h === h)) n += .5; return n; }) };
  if (s.phase === "steal") return { type: "ROB", p: max(s.victims, i => open(s, i) * 2 + sum(s.players[i].res)) };
  return epSail(s, p, r);
}
/** 行动阶段想造的东西 */
export function epWants(s: State, p: number, road: (s: State, p: number) => { e: number | null } | null): Want[] {
  const e = s.ep!, out: Want[] = [], L = left(s, p), sets = settleSpots(s, p), sp = spare(s, p), bs = own(s, p), store = quays(s, p).flatMap(q => q.l), idle = (c: Cargo) => store.filter(x => x === c).length + bs.reduce((n, b) => n + b.load.filter(x => x === c).length, 0);
  if (sets.length) out.push({ cost: COST.settle, move: { type: "SETTLE", v: max(sets, v => worth(s, v)) }, w: 10 });
  const cs = citySpots(s, p); if (cs.length) out.push({ cost: EP_COST.harbor, move: { type: "CITY", v: max(cs, v => T(s).verts[v].x) }, w: 9.2 });
  const at = launchSpots(s, p); if (at.length && sp.ship > 0 && (!bs.length || store.length || bs.length < 2)) out.push({ cost: EP_COST.ship, move: { type: "LAUNCH", e: max(at, x => Math.max(...ends(s, x).map(v => T(s).verts[v].x))) }, w: bs.length ? store.length ? 8.8 : 6 : 9.8 });
  const put = (what: "settler" | "crew") => { const q = berths(s, p, what).filter(x => !x.full); return q.length ? max(q, x => x.id !== undefined && !bs.find(b => b.id === x.id)!.load.includes("settler") ? 2 : 1) : null; };
  if (L.settle > 0 && !idle("settler")) { const q = put("settler"); if (q) out.push({ cost: EP_COST.settler, move: { type: "HIRE", what: "settler", ...(q.id === undefined ? { v: q.v! } : { id: q.id }) }, w: bs.length ? 9 : 7 }); }
  const lair = e.lairs.filter(l => l.won === null).reduce((n, l) => n + 3 - sum(l.men), 0), farm = e.farms.filter(f => !f.men[p]).length, need = Math.min(3, lair) + farm; if (sp.crew > 0 && idle("crew") < need) { const q = put("crew"); if (q) out.push({ cost: EP_COST.crew, move: { type: "HIRE", what: "crew", ...(q.id === undefined ? { v: q.v! } : { id: q.id }) }, w: 8.6 + (idle("crew") ? .4 : 0) }); }
  if (L.road > 0 && !sets.length && L.settle > 0) { const g = road(s, p); if (g?.e != null && epRoadOk(s, p, g.e)) out.push({ cost: COST.road, move: { type: "ROAD", e: g.e }, w: 5 }); }
  return out.sort((a, b) => b.w - a.w);
}
/** 金币：差一两张就买，资源多得没处用就换金币 */
export function epDeal(s: State, p: number, ws: Want[]): Move | null {
  const e = s.ep!, me = s.players[p].res; if (e.quick < skills(s, p, "gold")) { const i = [0, 1, 2, 3, 4].filter(k => me[k] > 2); if (i.length) return { type: "QUICK", give: max(i, k => me[k]) as Res }; }
  if (e.buys < 2 && e.gold[p] >= 2) for (const w of ws.slice(0, 3)) { const miss = w.cost.map((n, i) => Math.max(0, n - me[i])), n = sum(miss); if (n && n <= Math.min(2 - e.buys, Math.floor(e.gold[p] / 2))) { const i = miss.findIndex((k, j) => k > 0 && s.bank[j] > 0); if (i >= 0) return { type: "COIN", r: i as Res }; } }
  return !ws.some(w => has(me, w.cost)) && sum(me) > 9 && me.some(n => n > 4) ? { type: "MINT", give: me.indexOf(Math.max(...me)) as Res } : null;
}
