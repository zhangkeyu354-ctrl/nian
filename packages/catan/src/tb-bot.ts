import { other, pips, YIELD, type Res } from "./board.ts";
import { actor, builtAt, COST, has, open, roadSpots, score, sum, T, zero, type Five, type Move, type Rng, type State } from "./engine.ts";
import { beatSpots, BRIDGE, bridgeSpots, CART, castleEdges, DEPOT, denOf, driveSpots, foeSpots, freeRiders, goldy, levySpots, mateSpots, MEND, payFish, priceOf, quakeable, REFIT, rideSpots, spendCost, tbAsking, wagonSpots } from "./tb.ts";
/** 商人与蛮族的电脑玩家 */
type Want = { cost: Five; move: Move; w: number };
const max = <X,>(a: X[], f: (x: X) => number): X => a.reduce((x, y) => f(y) > f(x) ? y : x);
/** 自己最不心疼的一张 */
const spareRes = (s: State, p: number): Res => max(([0, 1, 2, 3, 4] as Res[]).filter(i => s.players[p].res[i]), i => s.players[p].res[i] + (i === 0 ? .1 : 0));
const lead = (s: State, ps: number[]) => max(ps, i => open(s, i) * 3 + sum(s.players[i].res));
/** 眼下最缺的资源 */
export const need = (s: State, p: number, ws: Want[]): Res => { const me = s.players[p].res; for (const w of ws) { const i = w.cost.findIndex((n, k) => k < 5 && n > me[k] && s.bank[k] > 0); if (i >= 0) return i as Res; } return max(([0, 1, 2, 3, 4] as Res[]).filter(i => s.bank[i]), i => -me[i]); };
export function tbWants(s: State, p: number): Want[] {
  const t = s.tb!, out: Want[] = []; const broken = t.broken.find(e => s.roads[e] === p); if (broken !== undefined) out.push({ cost: MEND, move: { type: "MEND", e: broken }, w: 11 });
  if (t.id === "TB2") { const at = bridgeSpots(s, p); if (at.length) { const T0 = T(s), val = (e: number) => Math.max(...[T0.edges[e].a, T0.edges[e].b].map(v => builtAt(s, v) ? 0 : sum(T0.verts[v].hs.map(h => pips(s.board.hexes[h].n))))); out.push({ cost: BRIDGE, move: { type: "BRIDGE", e: max(at, val) }, w: 8.4 + (t.gold[p] <= Math.min(...t.gold) + 2 ? 1.5 : 0) }); } }
  if (t.id === "TB4") { const mine = t.riders.filter(k => k.by === p).length; if (mine < 6) out.push({ cost: COST.dev, move: { type: "BUY" }, w: mine < 3 ? 8.6 : 7 }); }
  if (t.id === "TB5" && t.lv[p] < 4) out.push({ cost: REFIT[t.lv[p]], move: { type: "REFIT" }, w: 8.8 - t.lv[p] * .5 }); return out;
}
/** 掷骰前后、自己回合里能做的小动作 */
export function tbPlay(s: State, p: number, ws: Want[], r: Rng): Move | null {
  const t = s.tb!, me = s.players[p], main = s.phase === "main", stuck = s.board.robber >= 0 && T(s).hv[s.board.robber].some(v => builtAt(s, v)?.by === p);
  if (t.two && !t.spent && t.id !== "TB1" && t.tok[p] >= spendCost(s, p) + (score(s, p) >= s.opts.goal - 2 ? 0 : 1)) { const q = 1 - p;
    if (stuck && t.id !== "TB4" && t.id !== "TB5" && !denOf(s).includes(s.board.robber)) return { type: "SPEND", what: "robber" };
    if (main && sum(me.res) >= 3 && sum(s.players[q].res) >= 3 && ws[0] && !has(me.res, ws[0].cost) && r(3) === 0) return { type: "SPEND", what: "force" }; }
  if (!main || s.offer) return null;
  if (t.two && !t.sold && t.id !== "TB1" && t.id !== "TB4" && me.knights && s.army !== p && t.tok[p] < 2) return { type: "SELL" };
  if (t.boot === p) { const to = s.players.flatMap((_, i) => i !== p && open(s, i) >= open(s, p) ? [i] : []); if (to.length) return { type: "BOOT", p: lead(s, to) }; }
  if (t.id === "TB1") { const f = t.fish[p], n = sum(f), can = (k: Parameters<typeof priceOf>[2]) => payFish(f, priceOf(s, p, k)) !== null; if (n) { if (stuck && can("away")) return { type: "FISH", what: "away" }; const w = ws[0]; if (w && can("take")) { const miss = sum(w.cost.map((x, i) => Math.max(0, x - me.res[i]))); if (miss === 1 || n >= 9) { const r0 = need(s, p, ws); if (s.bank[r0]) return { type: "FISH", what: "take", r: r0 }; } } if (can("dev") && s.deck.length) return { type: "FISH", what: "dev" }; if (f.length >= 6) { const ps = s.players.flatMap((q, i) => i !== p && sum(q.res) ? [i] : []); if (can("steal") && ps.length) return { type: "FISH", what: "steal", p: lead(s, ps) }; } } }
  if (goldy(t) && t.gold[p] >= 2 && t.buys < 2 && ws[0]) { const keep = t.id === "TB2" ? (t.gold[p] - 2 <= Math.min(...t.gold.filter((_, i) => i !== p)) ? 1 : 0) : t.id === "TB5" ? (t.gold[p] < 4 ? 1 : 0) : 0, w = ws.find(w => { const miss = sum(w.cost.map((x, i) => Math.max(0, x - me.res[i]))); return miss > 0 && miss <= Math.min(2 - t.buys, Math.floor(t.gold[p] / 2)); }); if (w && !keep) return { type: "COIN", r: need(s, p, [w]) }; }
  if (t.id === "TB2" && t.gold[p] <= Math.min(...t.gold) && t.gold.some(g => g > t.gold[p])) for (const i of [0, 1, 2, 3, 4] as Res[]) if (me.res[i] >= 5) return { type: "MINT", give: i };
  if (t.id === "TB5" && !s.played && me.dev.some(d => d.k === "swift" && d.t !== s.tick)) return { type: "SWIFT" }; return null;
}
/** 这条边对挡路有多大用：别人的路上、靠近货场 */
const block = (s: State, p: number, e: number) => { const t = T(s), by = s.roads[e]; let n = by === undefined ? 0 : by === p ? -4 : 2 + (by < s.n && sum(s.players[by].res) ? 2 : 0); for (const v of [t.edges[e].a, t.edges[e].b]) if (t.verts[v].mid) n += 1; return n; };
export function foeMove(s: State, p: number, r: Rng): Move { const t = s.tb!, to = max(foeSpots(s), e => block(s, p, e) + r(10) / 9), from = max(t.foes, e => -block(s, p, e) + r(10) / 20); return { type: "FOE", from, to }; }
/** 离目标还有多远（移动力） */
function haul(s: State, p: number): Move {
  const t = s.tb!, T0 = T(s), load = t.load[p], goal = s.board.hexes.flatMap((h, i) => { const d = h.sp ? DEPOT[h.t as "K" | "Q" | "Z"] : null; return d && (load === null ? t.stacks[h.t as "K"].length > 0 : (d.want as readonly number[]).includes(load)) ? [i] : []; });
  const mids = new Map(T0.verts.flatMap((v, i) => v.mid ? [[v.hs[0], i] as [number, number]] : [])), dist = new Map<number, number>(), q: number[] = []; for (const h of goal) { const v = mids.get(h)!; if (v !== t.at[p]) { dist.set(v, 0); q.push(v); } }
  const wall = new Set(s.board.hexes.flatMap((h, i) => (h.bar ?? []).map(d => T0.he[i][d]))); for (let i = 0; i < q.length; i++) { q.sort((a, b) => i < q.length ? 0 : dist.get(a)! - dist.get(b)!); const v = q[i]; for (const e of T0.verts[v].es) { if (wall.has(e)) continue; const x = other(T0.edges[e], v), by = s.roads[e], d = dist.get(v)! + (by === undefined ? 2 : by === p ? 1 : 1.3) + (t.foes.includes(e) ? 1.6 : 0); if (T0.verts[x].mid && x !== t.at[p]) continue; if (d < (dist.get(x) ?? 99) - 1e-6) { dist.set(x, d); q.push(x); } } if (q.length > 4000) break; }
  const here = dist.get(t.at[p]) ?? 99, beat = beatSpots(s, p); if (beat.length && t.mp > 1) { const e = beat.find(e => (dist.get(other(T0.edges[e], t.at[p])) ?? 99) < here); if (e !== undefined) return { type: "BEAT", e }; }
  if (!t.fed && s.players[p].res[3] > 0 && t.mp > 0 && here > t.mp && (here <= t.mp + 2 || s.players[p].res[3] > 2)) return { type: "FEED" };
  const go = [...driveSpots(s, p)].filter(([v]) => (dist.get(v) ?? 99) < here - .01); if (!go.length) return { type: "END" }; const [v] = max(go, ([v, x]) => -(dist.get(v) ?? 99) * 10 - x.gold * 2 - x.mp * .1); return { type: "DRIVE", v };
}
/** 骑士往哪走：凑够人数能打赢的地最好 */
function ride(s: State, p: number): Move {
  const t = s.tb!, T0 = T(s), mine = freeRiders(s, p).sort((a, b) => a.by === p ? -1 : b.by === p ? 1 : 0), home = new Set(castleEdges(s)); if (!mine.length) return { type: "END" };
  const val = (e: number, self: number) => { let n = 0; for (const h of T0.edges[e].hs) { const men = t.men[h]; if (!men) continue; const near = t.riders.filter(k => k.e !== self && T0.he[h].includes(k.e)).length; n += near >= men + 1 ? .5 : near === men ? 9 + men : 3 - (men - near) * .6; } return n; };
  for (const k of mine) { const map = rideSpots(s, k.e), wheat = s.players[p].res[3], opts = [...map].filter(([, x]) => x.d <= 3 || x.d <= 5 && wheat > 0); if (!opts.length) continue; const [to, x] = max(opts, ([e, x]) => val(e, k.e) - (x.d > 3 ? 2.2 : 0) - x.d * .02), now = val(k.e, k.e); if (home.has(k.e) || val(to, k.e) - (x.d > 3 ? 2.2 : 0) > now + .4) return { type: "RIDE", from: k.e, to }; } return { type: "END" };
}
function lay(s: State, p: number, es: number[]) { const t = s.tb!, T0 = T(s), val = (e: number) => { let n = s.roads[e] === p ? 1.5 : s.roads[e] !== undefined ? -.8 : 0; for (const v of [T0.edges[e].a, T0.edges[e].b]) { const b = builtAt(s, v), k = T0.verts[v].es.filter(x => t.wagons.some(w => w.e === x)).length; if (b) n += (b.by === p ? 1 : -.8) * (k === 1 ? 4 : k ? 0 : 1.6); } return n; }; return max(es, val); }
/** 轮到自己回话 */
export function tbReply(s: State, p: number, r: Rng): Move | null {
  const a = tbAsking(s).find(x => x.p === p); if (!a) return null; const t = s.tb!, T0 = T(s), me = s.players[p];
  switch (a.k) {
    case "boon": return { type: "TELL", r: need(s, p, [{ cost: COST.city, move: { type: "END" }, w: 1 }]) }; case "rob": return { type: "TELL", p: lead(s, a.ps) }; case "quake": return { type: "TELL", e: max(quakeable(s, p), e => -[T0.edges[e].a, T0.edges[e].b].filter(v => builtAt(s, v)).length + r(9) / 20) };
    case "give": return { type: "TELL", r: spareRes(s, p) }; case "help": return { type: "TELL", r: spareRes(s, p), p: max(a.ps, i => -open(s, i)) }; case "swap": { const f = t.fish[p], low = Math.min(...f); return { type: "TELL", n: low < 2 ? low : -1 }; }
    case "repay": { const cs = zero(5), left = [...me.res]; for (let k = 0; k < a.n; k++) { const i = max([0, 1, 2, 3, 4].filter(i => left[i]), i => left[i]); cs[i]++; left[i]--; } return { type: "TELL", cs }; }
    case "bid": { const cs = zero(5); const mine = s.builds.filter(b => b.by === p).some(b => wagonSpots(s).some(w => [w.from, w.to].includes(b.v))); if (mine || actor(s) === p) { const extra = Math.max(0, me.res[2] - 1), corn = Math.max(0, me.res[3] - 2); cs[2] = Math.min(2, extra); cs[3] = Math.min(1, corn); } return { type: "TELL", cs }; }
    case "site": return { type: "TELL", e: lay(s, p, wagonSpots(s).map(w => w.e)) }; case "lay": return { type: "TELL", e: lay(s, p, wagonSpots(s, a.skip).map(w => w.e)) };
    case "levy": { const val = (e: number) => { let n = 0; for (const h of T0.edges[e].hs) if (t.men[h]) n += 2 + t.men[h] - t.riders.filter(k => T0.he[h].includes(k.e)).length; return n + r(9) / 20; }; return { type: "TELL", e: max(levySpots(s, a.card), val) }; }
    case "seize": return { type: "TELL", h: max(t.shore.filter(h => t.men[h]), h => t.men[h] + T0.hv[h].filter(v => builtAt(s, v)?.by === p).length * 2) };
    case "turn": { const src = t.shore.filter(h => t.men[h]), mine = (h: number) => sum(T0.hv[h].map(v => { const b = builtAt(s, v); return !b ? 0 : b.by === p ? 3 : -1.5; })), a1 = [...src].sort((x, y) => mine(y) + (t.men[y] > 2 ? 3 : 0) - mine(x) - (t.men[x] > 2 ? 3 : 0)); for (let i = 0; i < 12; i++) { const hs = a1.slice(i % Math.max(1, a1.length)).concat(a1).filter((h, k, l) => l.indexOf(h) === k).slice(0, a.n); while (hs.length < a.n) hs.push(-1); const to = t.shore.filter(h => t.men[h] < 3 && !hs.includes(h)).sort((x, y) => mine(x) - mine(y)).slice(0, a.n); if (to.length === a.n) return { type: "TELL", hs, to }; } return null; }
    case "oust": return { type: "TELL", e: max(foeSpots(s).filter(e => e !== a.e), e => block(s, p, e) + r(10) / 9) };
  }
}
/** 剧本多出来的几个阶段 */
export function tbPhase(s: State, p: number, r: Rng): Move | null {
  if (s.phase === "cart") return haul(s, p); if (s.phase === "ride") return ride(s, p);
  if (s.phase === "mate") { const what = s.tb!.mate[0], T0 = T(s), all = mateSpots(s, what).flatMap(x => x.at.map(at => ({ by: x.q, at }))), foe = 1 - p, val = (x: { by: number; at: number }) => { const vs = what === "road" ? [T0.edges[x.at].a, T0.edges[x.at].b] : [x.at]; let n = r(10) / 10; for (const v of vs) { if (T0.verts[v].es.some(e => s.roads[e] === p)) n -= 2; if (T0.verts[v].es.some(e => s.roads[e] === foe)) n += 1.5; } if (what === "road" && s.len[x.by] >= 4) n -= 3; return n; }; const x = max(all, val); return what === "road" ? { type: "MATE", by: x.by, e: x.at } : { type: "MATE", by: x.by, v: x.at }; } return null;
}
export { CART, roadSpots, YIELD };
