import { other, pips, YIELD, type Res } from "./board.ts";
import { knightPlay, knightReply, knightWants } from "./knight-bot.ts";
import { knightAt } from "./knights.ts";
import { foeMove, tbPhase, tbPlay, tbReply, tbWants } from "./tb-bot.ts";
import { epDeal, epPhase, epWants } from "./ep-bot.ts";
import { barred } from "./tb.ts";
import { SCENE, WONDER, type Wonder } from "./sea.ts";
import { levelOf, looseShips, portSpots, shipSpots, thiefSpots, track, wonderList, wonderOk, apply, builtAt, citySpots, COST, has, left, longest, open, rate, roadSpots, score, settleSpots, sum, T, zero, type Five, type Move, type Rng, type State } from "./engine.ts";
/** 电脑玩家。只用自己看得到的东西：自己的手牌、别人的张数和场面。 */
const income = (s: State, p: number): Five => { const t = T(s), w = zero(s.bank.length); for (const b of s.builds) if (b.by === p) for (const h of t.verts[b.v].hs) { const x = s.board.hexes[h], r = YIELD[x.t]; if (r !== null) { const g = s.ck && b.city && (r === 0 || r === 2 || r === 4) ? r === 0 ? 5 : r === 2 ? 6 : 7 : 0; w[r] += pips(x.n) * (b.city && !g ? 2 : 1); if (g) w[g] += pips(x.n); } else if (x.t === "G") for (let i = 0; i < 5; i++) w[i] += pips(x.n) * .3 * (b.city ? 2 : 1); } return w; };
const BASE = [1.05, 1.05, .9, 1.15, 1.1];
/** 一个顶点值多少：出产机会、补上缺的资源、港口 */
function spot(s: State, p: number, v: number) {
  const t = T(s), have = income(s, p); let n = 0; const seen = new Set<number>(), here = zero();
  for (const h of t.verts[v].hs) { const x = s.board.hexes[h], r = YIELD[x.t]; if (r === null) { if (x.t === "G") n += pips(x.n) * 1.25; continue; } n += pips(x.n) * BASE[r]; here[r] += pips(x.n); if (!have[r] && !seen.has(r)) n += 2.6; seen.add(r); }
  const w = s.sv; if (w && s.phase !== "setup") { const gain = SCENE[w.sea.id].isle; if (gain && t.verts[v].hs.some(h => w.sea.isle[h] >= 0 && !w.been[p].includes(w.sea.isle[h]))) n += gain * 4; if (w.sea.beach[p] === v) n += 2; } if (w && w.sea.id === "SF8" && [...w.sea.wall, ...w.sea.bridge, ...w.sea.light].includes(v)) n += 2.5;
  const port = s.board.ports.find(q => { const e = t.edges[q.e]; return e.a === v || e.b === v; }); if (port) n += port.t === -1 ? 1.4 : (have[port.t] + here[port.t]) * .32; return n;
}
/** 从自己的路网出发，最近的好村址和要走的边 */
function plan(s: State, p: number) {
  const t = T(s), dist = new Map<number, { d: number; e: number | null }>(), q: number[] = [];
  for (const [e, by] of Object.entries(s.roads)) if (by === p) for (const v of [t.edges[+e].a, t.edges[+e].b]) { const b = builtAt(s, v); if ((!b || b.by === p) && !dist.has(v)) { dist.set(v, { d: 0, e: null }); q.push(v); } }
  let best: { v: number; d: number; e: number | null; w: number } | null = null;
  while (q.length) { const v = q.shift()!, at = dist.get(v)!; if (!builtAt(s, v) && !knightAt(s, v) && !t.verts[v].vs.some(x => builtAt(s, x))) { const w = spot(s, p, v) / (at.d + 1.6); if (!best || w > best.w) best = { v, d: at.d, e: at.e, w }; } if (at.d >= 4 || builtAt(s, v) && builtAt(s, v)!.by !== p || knightAt(s, v) && knightAt(s, v)!.by !== p) continue; for (const e of t.verts[v].es) { if (s.roads[e] !== undefined || barred(s, e)) continue; const x = other(t.edges[e], v); if (dist.has(x) || t.verts[x].mid) continue; dist.set(x, { d: at.d + 1, e: at.e ?? e }); q.push(x); } }
  return best;
}
/** 航海家：路和船一起算，下一步该往哪边修。目标有好村址、迷雾、部落的标记、布匹村落 */
function voyage(s: State, p: number): { e: number; ship: boolean; w: number } | null {
  const w = s.sv!, t = T(s), L = left(s, p), roads = new Set(roadSpots(s, p)), ships = new Set(shipSpots(s, p)), seen = new Map<string, { d: number; e: number; ship: boolean }>(), q: { v: number; k: number }[] = []; let best: { e: number; ship: boolean; w: number } | null = null;
  if (w.sea.id === "SF7" && w.lairs[p]) { const l = w.line[p].es, far = [...ships].filter(e => !t.edges[e].hs.some(h => w.sea.isle[h] >= 0 && w.sea.isle[h] === w.sea.isle[t.verts[w.sea.east[0].v].hs[0]])), done = l.length && track(s, p).at(-1) === w.sea.forts[p]; if (far.length && !done) return { e: l.length ? far[0] : far.reduce((a, b) => reach(s, p, b) < reach(s, p, a) ? b : a), ship: true, w: 6 }; }
  const value = (v: number, ship: boolean, e: number) => {
    let n = 0; const c = w.chips[e]; if (ship && c) n += c.k === "vp" ? 9 : c.k === "dev" ? 6 : 3; if (ship) w.sea.towns.forEach((x, i) => { if (x.v === v && !w.ties[p].includes(i) && w.stock[i]) n += 6 + pips(x.n) * .8; });
    const fog = t.verts[v].hs.filter(h => s.board.hexes[h].t === "X").length; if (fog) n += 4 + fog * 3; if (L.settle > 0 && !builtAt(s, v) && !t.verts[v].vs.some(x => builtAt(s, x)) && landable(s, p, v)) n = Math.max(n, spot(s, p, v)); return n;
  };
  const go = (v: number, k: number, e: number, d: number, first: { e: number; ship: boolean }) => { const key = v + "/" + k; if (seen.has(key)) return; seen.set(key, { d, ...first }); q.push({ v, k }); const n = value(v, k === 2, e) / (d + 1.2); if (n > 0 && (!best || n > best.w)) best = { ...first, w: n }; };
  for (const e of roads) for (const [a, b] of [[t.edges[e].a, t.edges[e].b], [t.edges[e].b, t.edges[e].a]]) if (from(s, p, a, 1)) go(b, 1, e, 1, { e, ship: false });
  for (const e of ships) for (const [a, b] of [[t.edges[e].a, t.edges[e].b], [t.edges[e].b, t.edges[e].a]]) if (from(s, p, a, 2)) go(b, 2, e, 1, { e, ship: true });
  for (const { v, k } of q) { const at = seen.get(v + "/" + k)!; if (at.d >= 6 || builtAt(s, v)) continue; for (const e of t.verts[v].es) { if (s.roads[e] !== undefined || w.ships[e] !== undefined) continue; const hs = t.edges[e].hs.map(h => s.board.hexes[h].t); if (k === 1 ? !hs.some(x => x !== "S" && x !== "X") : !(hs.length < 2 || hs.includes("S"))) continue; go(other(t.edges[e], v), k, e, at.d + 1, at); } }
  return best;
}
const landable = (s: State, p: number, v: number) => { const w = s.sv!, hs = T(s).verts[v].hs.map(h => s.board.hexes[h]), real = hs.filter(h => h.t !== "S" && h.t !== "X"); if (!real.length || w.sea.numbered && !real.some(h => h.n)) return false; return w.sea.id !== "SF7" || v === w.sea.beach[p] || real.some(h => h.n && h.x > 7); };
const from = (s: State, p: number, v: number, k: number) => { const b = builtAt(s, v); return b ? b.by === p : T(s).verts[v].es.some(e => (k === 1 ? s.roads[e] : s.sv!.ships[e]) === p); };
/** 从这条边到自己的登陆点大概多远 */
const reach = (s: State, p: number, e: number) => { const t = T(s), a = t.verts[t.edges[e].a], b = t.verts[s.sv!.sea.beach[p]]; return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); };
type Want = { cost: Five; move: Move; w: number };
/** 现在想做的事，按想要的程度排 */
function wants(s: State, p: number, r: Rng): Want[] {
  if (s.ep) return epWants(s, p, plan); const out: Want[] = [], L = left(s, p), sets = settleSpots(s, p), pl = plan(s, p), pts = score(s, p), near = pts >= s.opts.goal - 2;
  if (sets.length) { const v = sets.reduce((a, b) => spot(s, p, b) > spot(s, p, a) ? b : a); out.push({ cost: COST.settle, move: { type: "SETTLE", v }, w: 10 }); }
  const cs = citySpots(s, p); if (cs.length) { const t = T(s), y = (v: number) => sum(t.verts[v].hs.map(h => pips(s.board.hexes[h].n))), v = cs.reduce((a, b) => y(b) > y(a) ? b : a); out.push({ cost: COST.city, move: { type: "CITY", v }, w: 9 + y(v) * .12 }); }
  if (s.sv) {
    const w = s.sv, go = voyage(s, p); if (go) out.push({ cost: go.ship ? COST.ship : COST.road, move: go.ship ? { type: "SHIP", e: go.e } : { type: "ROAD", e: go.e }, w: sets.length ? 6 : 7 + Math.min(1.8, go.w * .3) });
    if (w.sea.id === "SF8") { const k = Object.entries(w.wonders).find(x => x[1].p === p)?.[0] as Wonder | undefined; if (k) out.push({ cost: WONDER[k].cost, move: { type: "LEVEL" }, w: 9.4 + levelOf(s, p) * .4 }); else { const ks = wonderList(s.n).filter(k => !w.wonders[k] && wonderOk(s, p, k)); if (ks.length) { const inc = income(s, p), v = (k: Wonder) => -sum(WONDER[k].cost.map((n, i) => n / (inc[i] + .7))); out.push({ cost: [0, 0, 0, 0, 0], move: { type: "CLAIM", w: ks.reduce((a, b) => v(b) > v(a) ? b : a) }, w: 13 }); } } }
  } else { const roads = roadSpots(s, p); if (roads.length) {
    const target = Math.max(5, ...s.len.map((n, i) => i === p ? 0 : n + 1)), chase = s.longest !== p && s.len[p] >= 3 && target - s.len[p] <= 2;
    if (chase) { const e = roads.reduce((a, b) => tryRoad(s, p, b) > tryRoad(s, p, a) ? b : a); if (tryRoad(s, p, e) > s.len[p]) out.push({ cost: COST.road, move: { type: "ROAD", e }, w: near ? 12 : 6.5 }); }
    if (pl?.e != null && roads.includes(pl.e) && L.settle > 0 && !sets.length) out.push({ cost: COST.road, move: { type: "ROAD", e: pl.e }, w: 7.5 });
  } }
  if (s.ck) out.push(...knightWants(s, p, r)); if (s.tb) out.push(...tbWants(s, p));
  if (s.deck.length) out.push({ cost: COST.dev, move: { type: "BUY" }, w: near ? 8 : 4.5 + (r(10) / 10) }); return out.sort((a, b) => b.w - a.w);
}
function tryRoad(s: State, p: number, e: number) { return longest({ ...(s.sv ? { sv: s.sv } : {}), board: s.board, builds: s.builds, roads: { ...s.roads, [e]: p } }, p).length; }
const lack = (res: Five, c: Five): Five => c.map((n, i) => Math.max(0, n - res[i])) as Five;
function robberSpot(s: State, p: number, r: Rng) {
  const t = T(s), ok = s.sv || s.tb?.robin ? new Set(thiefSpots(s, p).robber) : null, val = (h: number) => { if (h === s.board.robber || ok && !ok.has(h)) return -99; const x = s.board.hexes[h]; let n = r(10) / 20; for (const v of t.hv[h]) { const b = builtAt(s, v); if (!b || b.by >= s.n) continue; const k = pips(x.n) * (b.city ? 2 : 1); if (b.by === p) n -= k * 2.5; else n += k * (.6 + open(s, b.by) * .16) + (sum(s.players[b.by].res) ? 1 : 0); } return n; };
  return s.board.hexes.map((_, i) => i).reduce((a, b) => val(b) > val(a) ? b : a);
}
/** 海盗去哪：贴着别人船多的海格，别堵自己 */
function thief(s: State, p: number, r: Rng): Move {
  const t = T(s), h = robberSpot(s, p, r), ps = s.sv ? thiefSpots(s, p).pirate : []; if (!ps.length) return { type: "ROBBER", h }; const w = s.sv!, on = (i: number) => i < 0 ? [] : t.he[i].map(e => w.ships[e]).filter(x => x !== undefined), mine = w.pirate !== null && on(w.pirate).includes(p);
  const val = (i: number) => { let n = i < 0 ? 0 : r(10) / 20; const seen = new Set<number>(); for (const x of on(i)) if (x === p) n -= 3; else { n += .7; if (!seen.has(x) && (sum(s.players[x].res) || w.cloth[x])) { seen.add(x); n += .8 + open(s, x) * .2 + (w.cloth[x] ? 1 : 0); } } return n; }, b = ps.reduce((a, c) => val(c) > val(a) ? c : a);
  return !blocked(s, p) && (mine || val(b) > 3.2 + r(20) / 10) ? { type: "PIRATE", h: b } : { type: "ROBBER", h };
}
/** 金矿挑什么：先补眼下最想做的事缺的 */
function gold(s: State, p: number, r: Rng): Five {
  const out = zero(), res = [...s.players[p].res] as Five, bank = [...s.bank] as Five, inc = income(s, p); let ws: Want[] = []; const ph = s.phase; try { if (s.sv!.after !== "setup") { s.phase = "main"; ws = wants(s, p, r); } } finally { s.phase = ph; }
  for (let k = s.sv!.gold[p]; k > 0; k--) { let i = -1; for (const w of ws) { i = lack(res, w.cost).findIndex((n, j) => n && j < 5 && bank[j]); if (i >= 0) break; } if (i < 0) i = [0, 1, 2, 3, 4].filter(j => bank[j]).sort((a, b) => res[a] * 3 + inc[a] - res[b] * 3 - inc[b])[0]; out[i]++; res[i]++; bank[i]--; } return out;
}
function dump(s: State, p: number): Five { const res = [...s.players[p].res] as Five, out = zero(res.length), inc = income(s, p); for (let k = Math.floor(sum(res) / 2); k > 0; k--) { const i = res.map((_, i) => i).filter(i => res[i]).sort((a, b) => res[b] * 2 + inc[b] * .15 - res[a] * 2 - inc[a] * .15)[0]; res[i]--; out[i]++; } return out; }
const blocked = (s: State, p: number) => { const t = T(s); if (s.board.robber < 0) return false; return t.hv[s.board.robber].some(v => builtAt(s, v)?.by === p); };
/** 掷骰前后都想得起来用的发展牌 */
function card(s: State, p: number, ws: Want[]): Move | null {
  const me = s.players[p], can = (k: string) => !s.played && !s.free && me.dev.some(d => d.k === k && d.t !== s.tick); if (s.played) return null;
  if (can("knight") && s.sv?.sea.id === "SF7") { if (s.phase === "main" && Object.values(s.sv.ships).filter(x => x === p).length > s.sv.war.filter(e => s.sv!.ships[e] === p).length) return { type: "KNIGHT" }; } else if (can("knight")) { const top = Math.max(0, ...s.players.map((q, i) => i === p ? 0 : q.knights)); if (blocked(s, p) || s.phase === "main" && s.army !== p && me.knights + 1 >= 3 && me.knights + 1 > top || s.phase === "main" && me.dev.length > 2) return { type: "KNIGHT" }; }
  if (s.phase !== "main") return null; const w = ws[0], miss = w ? lack(me.res, w.cost) : zero();
  if (can("plenty") && w && sum(miss) && sum(miss) <= 2) { const r = miss.flatMap((n, i) => Array(n).fill(i) as Res[]); while (r.length < 2) r.push(4); if (r.every(x => s.bank[x] > 1)) return { type: "PLENTY", r: [r[0], r[1]] }; }
  if (can("roads") && (s.sv ? voyage(s, p) !== null && left(s, p).road + left(s, p).ship >= 2 : roadSpots(s, p).length && left(s, p).road >= 2)) return { type: "ROADS" };
  if (can("mono") && w) { const others = sum(s.players.map((q, i) => i === p ? 0 : sum(q.res))); const i = miss.findIndex(n => n); if (others >= 9 && i >= 0) return { type: "MONO", r: i as Res }; }
  return null;
}
const spare = (res: Five, c: Five): Five => res.map((n, i) => Math.max(0, n - (c[i] ?? 0))) as Five;
export function think(s: State, p: number, r: Rng): Move | null {
  const me = s.players[p];
  if (s.phase === "discard") return s.discard.includes(p) ? { type: "DISCARD", cs: dump(s, p) } : null;
  if (s.phase === "gold") return s.sv!.gold[p] ? { type: "PICK", cs: gold(s, p, r) } : null;
  if (s.phase === "ask") return s.tb?.asks.length ? tbReply(s, p, r) : knightReply(s, p, r);
  if (p !== (s.pair ?? s.turn)) return null;
  if (s.ep && ["setup", "pirate", "steal", "sail"].includes(s.phase)) return epPhase(s, p, r);
  if (s.phase === "port") { const es = portSpots(s, p), t = T(s), k = (s.sv!.quay.length ? s.sv!.quay.at(-1) : s.sv!.held.find(q => q.p === p)?.t) ?? -1, val = (e: number) => { let n = r(100) / 50; for (const h of t.edges[e].hs) { const x = s.board.hexes[h], q = YIELD[x.t]; if (q !== null) n += pips(x.n) * (q === k ? .1 : .3); } return n; }; return { type: "PORT", e: es.reduce((a, b) => val(b) > val(a) ? b : a) }; }
  if (s.phase === "setup") { if (s.last === null) { const v = settleSpots(s, p); return { type: "SETTLE", v: v.reduce((a, b) => spot(s, p, b) > spot(s, p, a) ? b : a) }; } const t = T(s), es = roadSpots(s, p), sail = s.sv ? shipSpots(s, p) : [], out = s.sv ? sail.filter(e => { const id = s.sv!.sea.id, v = t.verts[other(t.edges[e], s.last!)]; return id === "SF3" || id === "SF5" || id === "SF6" || (id === "SF1" || id === "SF2") && v.hs.length && r(3) > 0; }) : []; if (sail.length && (!es.length || out.length && r(4) > 0)) return { type: "SHIP", e: (out.length ? out : sail)[r((out.length || sail.length))] }; const val = (e: number) => { const v = other(t.edges[e], s.last!); return Math.max(0, ...t.verts[v].vs.filter(x => x !== s.last && !builtAt(s, x) && !t.verts[x].vs.some(q => builtAt(s, q))).map(x => spot(s, p, x))) + r(10) / 20; }; return { type: "ROAD", e: es.reduce((a, b) => val(b) > val(a) ? b : a) }; }
  if (s.phase === "mate" || s.phase === "ride" || s.phase === "cart") return tbPhase(s, p, r);
  if (s.phase === "robber") return s.tb?.id === "TB5" ? foeMove(s, p, r) : thief(s, p, r);
  if (s.phase === "steal" && s.sv?.lift) { const c = s.victims.filter(i => s.sv!.cloth[i]); return { type: "LIFT", p: c.reduce((a, b) => s.sv!.cloth[b] > s.sv!.cloth[a] ? b : a) }; }
  if (s.phase === "steal") return { type: "STEAL", p: s.victims.reduce((a, b) => open(s, b) * 3 + sum(s.players[b].res) > open(s, a) * 3 + sum(s.players[a].res) ? b : a) };
  if (s.free && s.sv) { const go = voyage(s, p); if (go) return { type: go.ship ? "SHIP" : "ROAD", e: go.e }; const es = roadSpots(s, p), sh = shipSpots(s, p); return es.length ? { type: "ROAD", e: es[r(es.length)] } : { type: "SHIP", e: sh[r(sh.length)] }; }
  if (s.free) { const es = roadSpots(s, p), pl = plan(s, p); return { type: "ROAD", e: pl?.e != null && es.includes(pl.e) ? pl.e : es.reduce((a, b) => tryRoad(s, p, b) > tryRoad(s, p, a) ? b : a) }; }
  const ws = wants(s, p, r), c = s.ck ? s.offer ? null : knightPlay(s, p, ws, () => robberSpot(s, p, r)) : card(s, p, ws); if (c) return c; if (s.tb) { const m = tbPlay(s, p, ws, r); if (m) return m; } if (s.phase === "roll") return { type: "ROLL" };
  if (s.offer) { // 有人答应就成交，都回了话还没人要就撤
    const o = s.offer, yes = o.ans.findIndex((a, i) => i !== p && a === "yes" && has(s.players[i].res, o.want)); if (yes >= 0) return { type: "DEAL", id: o.id, p: yes };
    const alt = o.ans.findIndex((a, i) => i !== p && !!a && typeof a === "object" && has(me.res, a.give) && has(s.players[i].res, a.want) && worth(s, p, a.want, a.give) > .3); if (alt >= 0) return { type: "DEAL", id: o.id, p: alt }; return { type: "CANCEL" };
  }
  if (s.ep) { const m = epDeal(s, p, ws); if (m) return m; }
  for (const w of ws) if (has(me.res, w.cost)) { const top = ws[0]; if (w === top || w.w > 7 || has(spare(me.res, w.cost), lack(me.res, top.cost)) && !w.cost.some((n, i) => n && top.cost[i] && me.res[i] - n < Math.min(me.res[i], top.cost[i] ?? 0)) || sum(me.res) > 7) return w.move; }
  for (const w of ws.slice(0, 2)) { // 和银行换到正好够
    const miss = lack(me.res, w.cost), extra = spare(me.res, w.cost), n = sum(miss); if (!n) continue; const ways = (me.res.map((_, i) => i) as Res[]).map(i => Math.floor(extra[i] / rate(s, p, i))); if (sum(ways) < n) continue; const give = ways.findIndex(k => k > 0) as Res, get = miss.findIndex((k, i) => k && s.bank[i] > 0) as Res; if (get >= 0) return { type: "BANK", give, get };
  }
  if (s.pair === null && ws[0] && !asked(s, p)) { const w = ws[0], miss = lack(me.res, w.cost), extra = spare(me.res, w.cost); if (sum(miss) === 1 && sum(extra)) { const give = zero(extra.length), want = zero(extra.length), i = extra.indexOf(Math.max(...extra)); give[i] = 1; want[miss.findIndex(n => n)] = 1; if (!want[i]) return { type: "OFFER", give, want }; } }
  if (sum(me.res) > 7) for (const i of me.res.map((_, i) => i) as Res[]) if (me.res[i] >= rate(s, p, i) + 1) { const w = ws[0], miss = w ? lack(me.res, w.cost) : zero(), g = miss.findIndex((n, k) => n && k !== i && s.bank[k]); if (g >= 0) return { type: "BANK", give: i, get: g as Res }; }
  if (s.sv && ws[0]?.move.type !== "SHIP" && left(s, p).ship < 3) { const loose = looseShips(s, p).filter(e => !s.sv!.line[p].es.includes(e)); if (loose.length) { const from = loose[r(loose.length)], keep = s.sv.ships[from]; delete s.sv.ships[from]; let go: ReturnType<typeof voyage>; try { go = voyage(s, p); } finally { s.sv.ships[from] = keep; } if (go?.ship && go.w > 2 && shipSpots(s, p, from).includes(go.e)) return { type: "SAIL", from, e: go.e }; } }
  return { type: "END" };
}
/** 这一回合已经喊过一次价 */
const asked = (s: State, p: number) => { for (let i = s.news.length - 1; i >= 0; i--) { const q = s.news[i]; if (q.k === "turn") return false; if (q.k === "offer" && q.by === p) return true; } return false; };
/** 拿 get 给 give，对自己值多少 */
function worth(s: State, p: number, get: Five, give: Five) {
  const me = s.players[p], inc = income(s, p), v = (i: number, n: number) => (1.4 + (inc[i] ? 6 / (inc[i] + 3) : 2.2)) * (n > 2 ? .55 : n > 1 ? .8 : 1.15); let n = 0; for (let i = 0; i < me.res.length; i++) { for (let k = 0; k < (get[i] ?? 0); k++) n += v(i, me.res[i] + k); for (let k = 0; k < (give[i] ?? 0); k++) n -= v(i, me.res[i] - k); }
  const after = me.res.map((x, i) => x + (get[i] ?? 0) - (give[i] ?? 0)) as Five; for (const c of [COST.settle, COST.city]) { if (sum(lack(after, c)) < sum(lack(me.res, c))) n += .8; if (!sum(lack(after, c)) && sum(lack(me.res, c))) n += 1.6; } return n;
}
/** 别人喊价时答不答应 */
export function answer(s: State, p: number): Move | null {
  const o = s.offer; if (!o || o.by === p || o.ans[p] !== null) return null; const me = s.players[p]; if (!has(me.res, o.want)) return { type: "ANSWER", id: o.id, yes: false };
  const lead = open(s, o.by), mine = open(s, p), guard = lead >= s.opts.goal - 2 ? 9 : Math.max(0, lead - mine) * .35; return { type: "ANSWER", id: o.id, yes: worth(s, p, o.give, o.want) > .5 + guard };
}
/** 到点了替他走最稳的一步 */
export function safe(s: State, p: number, r: Rng): Move | null { if (s.phase === "sail") return { type: "END" }; if (s.phase === "main" && !s.free) return s.offer ? { type: "CANCEL" } : { type: "END" }; if (s.phase === "roll" && !s.free) return { type: "ROLL" }; return think(s, p, r); }
export { apply };
