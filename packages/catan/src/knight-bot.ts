import { pips, YIELD, type Res } from "./board.ts";
import { builtAt, COST, has, left, open, rate, roadSpots, sum, T, zero, type Five, type Move, type Rng, type State } from "./engine.ts";
import { aims, asking, canPromote, chaseable, fleeSpots, HAND, holds, improvable, knightAt, metroSpots, musterSpots, PROG, reach, ready, SHORE, spare, wallSpots, wins, type Prog, type Track } from "./knights.ts";
/** 城市与骑士里电脑怎么想。只看公开的场面和自己的手牌 */
type Want = { cost: Five; move: Move; w: number };
const yieldAt = (s: State, v: number) => sum(T(s).verts[v].hs.map(h => pips(s.board.hexes[h].n)));
const mine = (s: State, p: number) => s.ck!.knights.filter(k => k.by === p);
const bestOf = <X,>(a: X[], f: (x: X) => number) => a.reduce((x, y) => f(y) > f(x) ? y : x);
/** 蛮族有多急：城市比立着的骑士多出多少，船还差几步 */
function threat(s: State, p: number) {
  const c = s.ck!, cities = s.builds.filter(b => b.city).length, force = s.players.map((_, i) => sum(c.knights.filter(k => k.by === i && k.on).map(k => k.lv))), total = sum(force), near = SHORE - c.barb, others = Math.min(...force.filter((_, i) => i !== p)), prey = s.builds.some(b => b.by === p && b.city && !c.metro.some(m => m?.v === b.v));
  return { gap: cities - total, near, mine: force[p], low: force[p] <= others, prey, top: Math.max(...force.filter((_, i) => i !== p)) };
}
/** 骑士放哪：挨着出产多的地、能挡别人、不占自己的好村址 */
const post = (s: State, p: number, v: number) => { const t = T(s), near = t.verts[v].vs.some(x => builtAt(s, x)), h = t.verts[v].hs; return (near ? 2 : 0) + (h.includes(s.board.robber) ? 3 : 0) + (t.verts[v].es.some(e => s.roads[e] !== undefined && s.roads[e] !== p) ? 1.2 : 0) - (near ? 0 : yieldAt(s, v) * .2); };
export function knightWants(s: State, p: number, r: Rng): Want[] {
  const c = s.ck!, out: Want[] = [], d = threat(s, p), me = mine(s, p), off = me.filter(k => !k.on), rush = d.prey && d.near <= 3 && d.gap > 0 && d.low ? 5 : d.near <= 3 && d.mine + 3 >= d.top ? 2.5 : 0;
  if (off.length) out.push({ cost: COST.activate, move: { type: "ACTIVATE", v: bestOf(off, k => k.lv).v }, w: d.near <= 4 ? 7.8 + rush : 5 });
  const spots = spare(s, p, 1) > 0 ? musterSpots(s, p) : []; if (spots.length) out.push({ cost: COST.recruit, move: { type: "RECRUIT", v: bestOf(spots, v => post(s, p, v)) }, w: me.length < 1 ? 9.2 + rush * .5 : me.length < 3 ? 6.8 + rush * .5 : 5 });
  const up = me.filter(k => canPromote(s, k)); if (up.length) out.push({ cost: COST.recruit, move: { type: "PROMOTE", v: bestOf(up, k => k.lv + (k.on ? .5 : 0)).v }, w: 6.6 + rush * .4 });
  const wl = wallSpots(s, p); if (wl.length && sum(s.players[p].res) >= 6) out.push({ cost: COST.wall, move: { type: "WALL", v: wl[0] }, w: holds(s, p) < 9 ? 7.2 : 5.5 });
  for (const t of [0, 1, 2] as Track[]) if (!improvable(s, p, t)) { const n = c.level[p][t] + 1, cost = zero(8), get = wins(s, p, t); cost[5 + t] = n; out.push({ cost, move: { type: "IMPROVE", t, ...(get ? { v: metroSpots(s, p)[0] } : {}) }, w: get ? 14 : n === 3 ? 9.6 : n === 4 && c.metro[t] ? 7.4 : 9 - n * .2 + r(5) / 10 }); } return out;
}
/** 手上的进步牌和骑士有没有马上值得做的 */
export function knightPlay(s: State, p: number, ws: Want[], tax: () => number): Move | null {
  const c = s.ck!, me = s.players[p], at = aims(s, p), full = c.cards[p].length > 3, card = (k: Prog, x: object = {}): Move => ({ type: "CARD", card: k, ...x }), t = T(s), foes = (a: number[]) => bestOf(a, i => open(s, i) * 3 + sum(s.players[i].res));
  if (s.phase === "roll") { if (!at.alchemy) return null; const red = [1, 2, 3, 4, 5, 6], val = (n: number) => { let k = 0; s.board.hexes.forEach((h, i) => { if (h.n === n && i !== s.board.robber && YIELD[h.t] !== null) for (const v of t.hv[i]) { const b = builtAt(s, v); if (b?.by === p) k += b.city ? 2 : 1; else if (b) k -= .3; } }); return k; }, n = bestOf([2, 3, 4, 5, 6, 8, 9, 10, 11, 12], val); if (val(n) < 2 && !full) return null; const b = red.find(x => n - x >= 1 && n - x <= 6)!; return card("alchemy", { d: [n - b, b] }); }
  const d = threat(s, p), miss = (w: Want | undefined) => w ? w.cost.map((n, i) => Math.max(0, n - me.res[i])) : [];
  if (at.irrigate && gainOf(s, p, "F")) return card("irrigate"); if (at.mining && gainOf(s, p, "M")) return card("mining");
  if (at.medicine) return card("medicine", { v: bestOf(at.medicine, v => yieldAt(s, v)) }); if (at.engineer) return card("engineer", { v: at.engineer[0] });
  if (at.crane) { const k = bestOf(at.crane as Track[], x => (wins(s, p, x) ? 9 : 0) + c.level[p][x]); if (c.level[p][k] >= 1 || full) return card("crane", { t: k, ...(wins(s, p, k) ? { v: metroSpots(s, p)[0] } : {}) }); }
  if (at.smith) { const ks = mine(s, p).filter(k => canPromote(s, k)).sort((a, b) => b.lv - a.lv), vs: number[] = []; const room = [0, spare(s, p, 1), spare(s, p, 2), spare(s, p, 3)]; for (const k of ks) if (vs.length < 2 && room[k.lv + 1] > 0) { room[k.lv + 1]--; room[k.lv]++; vs.push(k.v); } if (vs.length) return card("smith", { vs }); }
  if (at.warlord && mine(s, p).some(k => !k.on) && (d.near <= 3 || full)) return card("warlord");
  if (at.roads && roadSpots(s, p).length && left(s, p).road >= 2) return card("roads");
  if (at.merchant && c.merchant?.by !== p) return card("merchant", { h: bestOf(at.merchant, h => { const y = YIELD[s.board.hexes[h].t]; return y === null ? -1 : me.res[y] + pips(s.board.hexes[h].n) * .3; }) });
  if (at.wedding && s.players.some((q, i) => i !== p && open(s, i) > open(s, p) && sum(q.res) > 1)) return card("wedding"); if (at.guild) return card("guild", { p: foes(at.guild) }); if (at.spy) return card("spy", { p: bestOf(at.spy, i => c.cards[i].length) });
  if (at.sabotage && s.players.some((q, i) => i !== p && open(s, i) >= open(s, p) && sum(q.res) > 4)) return card("sabotage"); if (at.tax && (full || !s.board.hexes[s.board.robber] || s.phase === "main")) { const h = tax(); if (at.tax.includes(h)) return card("tax", { h }); }
  if (at.treason) return card("treason", { p: bestOf(at.treason, i => Math.max(...mine(s, i).map(k => k.lv)) + open(s, i) * .3) }); if (at.intrigue && (full || at.intrigue.some(v => knightAt(s, v)!.lv > 1))) return card("intrigue", { v: bestOf(at.intrigue, v => knightAt(s, v)!.lv) });
  if (at.resmono || at.trademono) { const w = miss(ws[0]), i = w.findIndex((n, k) => n && (k < 5 ? !!at.resmono : !!at.trademono)); if (i >= 0) return card(i < 5 ? "resmono" : "trademono", { r: i }); if (full) return at.resmono ? card("resmono", { r: 4 }) : card("trademono", { r: 5 }); }
  if (at.harbor && sum(me.res.slice(0, 5)) >= 3 && s.players.some((_, i) => i !== p && s.builds.some(b => b.by === i && b.city))) return card("harbor");
  if (c.harbor.length) { const q = c.harbor.find(i => sum(s.players[i].res) > 0), g = me.res.slice(0, 5).reduce((a, n, i) => n > (me.res[a] ?? 0) ? i : a, 0); if (q !== undefined && me.res[g] > 1) return { type: "HARBOR", p: q, r: g as Res }; }
  if (at.fleet) { const i = me.res.findIndex((n, k) => n >= 4 && rate(s, p, k as Res) > 2); if (i >= 0) return card("fleet", { r: i }); }
  if (at.diplomat) { const other = at.diplomat.filter(e => (s.roads[e] ?? s.sv?.ships[e]) !== p); if (other.length) { const o = s.longest !== null && s.longest !== p ? other.filter(e => s.roads[e] === s.longest) : []; if (o.length || full) return card("diplomat", { e: (o.length ? o : other)[0] }); } }
  if (at.invent) { const v = (h: number) => { let n = 0; for (const x of t.hv[h]) { const b = builtAt(s, x); if (b) n += b.by === p ? b.city ? 2 : 1 : -.5; } return n; }, hs = at.invent, k = (h: number) => pips(s.board.hexes[h].n); let best: [number, number] | null = null, w = full ? .5 : 2; for (const a of hs) for (const b of hs) if (a < b) { const g = (v(a) - v(b)) * (k(b) - k(a)); if (g > w) { w = g; best = [a, b]; } } if (best) return card("invent", { hs: best }); }
  // 骑士：赶走堵着自己的强盗；强的把别人的赶开
  for (const k of ready(s, p)) { const x = chaseable(s, k); if (x.robber && t.hv[s.board.robber].some(v => builtAt(s, v)?.by === p) && (d.near > 2 || d.gap < 0)) return { type: "CHASE", v: k.v, what: "robber" }; if (d.near > 4 && k.lv > 1) { const hit = reach(s, p, k.v, k.lv).hit; if (hit.length && has(me.res, COST.activate)) return { type: "MARCH", v: k.v, to: bestOf(hit, v => knightAt(s, v)!.lv) }; } }
  return null;
}
const gainOf = (s: State, p: number, k: "F" | "M") => s.board.hexes.some((h, i) => h.t === k && T(s).hv[i].some(v => builtAt(s, v)?.by === p));
/** 有人要自己回话：选城、挑牌、挪骑士 */
export function knightReply(s: State, p: number, r: Rng): Move | null {
  const c = s.ck!, a = asking(s).find(x => x.p === p); if (!a) return null; const me = s.players[p], shed = (n: number) => { const res = [...me.res], out = zero(8); for (let k = n; k > 0; k--) { const i = bestOf(res.map((_, i) => i).filter(i => res[i]), i => res[i] - (i > 4 ? .6 : 0)); res[i]--; out[i]++; } return out; }, worthOf = (k: Prog) => ({ merchant: 6, resmono: 5, crane: 5, medicine: 6, treason: 5, wedding: 5, guild: 5, spy: 4, irrigate: 4, mining: 4, warlord: 4, smith: 5 } as Partial<Record<Prog, number>>)[k] ?? 3;
  switch (a.k) {
    case "pillage": return { type: "REPLY", v: bestOf(s.builds.filter(b => b.by === p && b.city && !c.metro.some(m => m?.v === b.v)).map(b => b.v), v => -yieldAt(s, v) - (c.walls.includes(v) ? 3 : 0)) };
    case "draw": { const ts = ([0, 1, 2] as Track[]).filter(t => c.decks[t].length); return { type: "REPLY", t: ts[r(ts.length)] }; }
    case "toss": return { type: "REPLY", is: c.cards[p].map((k, i) => ({ i, w: worthOf(k) })).sort((x, y) => x.w - y.w).slice(0, a.n).map(x => x.i) };
    case "gift": return { type: "REPLY", r: bestOf([0, 1, 2, 3, 4].filter(i => s.bank[i]), i => -me.res[i] * 2 + (i > 2 ? .5 : 0)) as Res };
    case "flee": return { type: "REPLY", v: bestOf(fleeSpots(s, a), v => post(s, p, v)) };
    case "betray": return { type: "REPLY", v: bestOf(mine(s, p), k => -k.lv * 2 - (k.on ? 1 : 0)).v };
    case "place": { const lv = ([3, 2, 1] as const).find(l => l <= a.lv && spare(s, p, l) > 0)!; return { type: "REPLY", lv, v: bestOf(musterSpots(s, p), v => post(s, p, v)) }; }
    case "give": case "half": return { type: "REPLY", cs: shed(a.n) };
    case "goods": return { type: "REPLY", r: bestOf([5, 6, 7].filter(i => me.res[i]), i => me.res[i]) as Res };
    case "guild": { const you = [...s.players[a.q].res], out = zero(8); for (let k = Math.min(2, sum(you)); k > 0; k--) { const i = bestOf(you.map((_, i) => i).filter(i => you[i]), i => (i > 4 ? 2 : 0) + (me.res[i] ? 0 : 1.5)); you[i]--; out[i]++; } return { type: "REPLY", cs: out }; }
    case "spy": { const x = c.cards[a.q]; return x.length ? { type: "REPLY", is: [bestOf(x.map((_, i) => i), i => worthOf(x[i]))] } : { type: "REPLY" }; }
  }
}
export { HAND, PROG };
