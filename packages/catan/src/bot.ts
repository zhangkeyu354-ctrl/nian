import { other, pips, YIELD, type Res } from "./board.ts";
import { apply, builtAt, citySpots, COST, has, left, longest, open, rate, roadSpots, score, settleSpots, sum, T, zero, type Five, type Move, type Rng, type State } from "./engine.ts";
/** 电脑玩家。只用自己看得到的东西：自己的手牌、别人的张数和场面。 */
const income = (s: State, p: number): Five => { const t = T(s), w = zero(); for (const b of s.builds) if (b.by === p) for (const h of t.verts[b.v].hs) { const x = s.board.hexes[h], r = YIELD[x.t]; if (r !== null) w[r] += pips(x.n) * (b.city ? 2 : 1); } return w; };
const BASE = [1.05, 1.05, .9, 1.15, 1.1];
/** 一个顶点值多少：出产机会、补上缺的资源、港口 */
function spot(s: State, p: number, v: number) {
  const t = T(s), have = income(s, p); let n = 0; const seen = new Set<number>(), here = zero();
  for (const h of t.verts[v].hs) { const x = s.board.hexes[h], r = YIELD[x.t]; if (r === null) continue; n += pips(x.n) * BASE[r]; here[r] += pips(x.n); if (!have[r] && !seen.has(r)) n += 2.6; seen.add(r); }
  const port = s.board.ports.find(q => { const e = t.edges[q.e]; return e.a === v || e.b === v; }); if (port) n += port.t === -1 ? 1.4 : (have[port.t] + here[port.t]) * .32; return n;
}
/** 从自己的路网出发，最近的好村址和要走的边 */
function plan(s: State, p: number) {
  const t = T(s), dist = new Map<number, { d: number; e: number | null }>(), q: number[] = [];
  for (const [e, by] of Object.entries(s.roads)) if (by === p) for (const v of [t.edges[+e].a, t.edges[+e].b]) { const b = builtAt(s, v); if ((!b || b.by === p) && !dist.has(v)) { dist.set(v, { d: 0, e: null }); q.push(v); } }
  let best: { v: number; d: number; e: number | null; w: number } | null = null;
  while (q.length) { const v = q.shift()!, at = dist.get(v)!; if (!builtAt(s, v) && !t.verts[v].vs.some(x => builtAt(s, x))) { const w = spot(s, p, v) / (at.d + 1.6); if (!best || w > best.w) best = { v, d: at.d, e: at.e, w }; } if (at.d >= 4 || builtAt(s, v) && builtAt(s, v)!.by !== p) continue; for (const e of t.verts[v].es) { if (s.roads[e] !== undefined) continue; const x = other(t.edges[e], v); if (dist.has(x)) continue; dist.set(x, { d: at.d + 1, e: at.e ?? e }); q.push(x); } }
  return best;
}
type Want = { cost: Five; move: Move; w: number };
/** 现在想做的事，按想要的程度排 */
function wants(s: State, p: number, r: Rng): Want[] {
  const out: Want[] = [], L = left(s, p), sets = settleSpots(s, p), pl = plan(s, p), pts = score(s, p), near = pts >= s.opts.goal - 2;
  if (sets.length) { const v = sets.reduce((a, b) => spot(s, p, b) > spot(s, p, a) ? b : a); out.push({ cost: COST.settle, move: { type: "SETTLE", v }, w: 10 }); }
  const cs = citySpots(s, p); if (cs.length) { const t = T(s), y = (v: number) => sum(t.verts[v].hs.map(h => pips(s.board.hexes[h].n))), v = cs.reduce((a, b) => y(b) > y(a) ? b : a); out.push({ cost: COST.city, move: { type: "CITY", v }, w: 9 + y(v) * .12 }); }
  const roads = roadSpots(s, p); if (roads.length) {
    const target = Math.max(5, ...s.len.map((n, i) => i === p ? 0 : n + 1)), chase = s.longest !== p && s.len[p] >= 3 && target - s.len[p] <= 2;
    if (chase) { const e = roads.reduce((a, b) => tryRoad(s, p, b) > tryRoad(s, p, a) ? b : a); if (tryRoad(s, p, e) > s.len[p]) out.push({ cost: COST.road, move: { type: "ROAD", e }, w: near ? 12 : 6.5 }); }
    if (pl?.e != null && L.settle > 0 && !sets.length) out.push({ cost: COST.road, move: { type: "ROAD", e: pl.e }, w: 7.5 });
  }
  if (s.deck.length) out.push({ cost: COST.dev, move: { type: "BUY" }, w: near ? 8 : 4.5 + (r(10) / 10) }); return out.sort((a, b) => b.w - a.w);
}
function tryRoad(s: State, p: number, e: number) { return longest({ board: s.board, builds: s.builds, roads: { ...s.roads, [e]: p } }, p).length; }
const lack = (res: Five, c: Five): Five => c.map((n, i) => Math.max(0, n - res[i])) as Five;
function robberSpot(s: State, p: number, r: Rng) {
  const t = T(s), val = (h: number) => { if (h === s.board.robber) return -99; const x = s.board.hexes[h]; let n = r(10) / 20; for (const v of t.hv[h]) { const b = builtAt(s, v); if (!b || b.by >= s.n) continue; const k = pips(x.n) * (b.city ? 2 : 1); if (b.by === p) n -= k * 2.5; else n += k * (.6 + open(s, b.by) * .16) + (sum(s.players[b.by].res) ? 1 : 0); } return n; };
  return s.board.hexes.map((_, i) => i).reduce((a, b) => val(b) > val(a) ? b : a);
}
function dump(s: State, p: number): Five { const res = [...s.players[p].res] as Five, out = zero(), inc = income(s, p); for (let k = Math.floor(sum(res) / 2); k > 0; k--) { const i = [0, 1, 2, 3, 4].filter(i => res[i]).sort((a, b) => res[b] * 2 + inc[b] * .15 - res[a] * 2 - inc[a] * .15)[0]; res[i]--; out[i]++; } return out; }
const blocked = (s: State, p: number) => { const t = T(s); return t.hv[s.board.robber].some(v => builtAt(s, v)?.by === p); };
/** 掷骰前后都想得起来用的发展牌 */
function card(s: State, p: number, ws: Want[]): Move | null {
  const me = s.players[p], can = (k: string) => !s.played && !s.free && me.dev.some(d => d.k === k && d.t !== s.tick); if (s.played) return null;
  if (can("knight")) { const top = Math.max(0, ...s.players.map((q, i) => i === p ? 0 : q.knights)); if (blocked(s, p) || s.phase === "main" && s.army !== p && me.knights + 1 >= 3 && me.knights + 1 > top || s.phase === "main" && me.dev.length > 2) return { type: "KNIGHT" }; }
  if (s.phase !== "main") return null; const w = ws[0], miss = w ? lack(me.res, w.cost) : zero();
  if (can("plenty") && w && sum(miss) && sum(miss) <= 2) { const r = miss.flatMap((n, i) => Array(n).fill(i) as Res[]); while (r.length < 2) r.push(4); if (r.every(x => s.bank[x] > 1)) return { type: "PLENTY", r: [r[0], r[1]] }; }
  if (can("roads") && roadSpots(s, p).length && left(s, p).road >= 2) return { type: "ROADS" };
  if (can("mono") && w) { const others = sum(s.players.map((q, i) => i === p ? 0 : sum(q.res))); const i = miss.findIndex(n => n); if (others >= 9 && i >= 0) return { type: "MONO", r: i as Res }; }
  return null;
}
const spare = (res: Five, c: Five): Five => res.map((n, i) => Math.max(0, n - c[i])) as Five;
export function think(s: State, p: number, r: Rng): Move | null {
  const me = s.players[p];
  if (s.phase === "discard") return s.discard.includes(p) ? { type: "DISCARD", cs: dump(s, p) } : null;
  if (p !== (s.pair ?? s.turn)) return null;
  if (s.phase === "setup") { if (s.last === null) { const v = settleSpots(s, p); return { type: "SETTLE", v: v.reduce((a, b) => spot(s, p, b) > spot(s, p, a) ? b : a) }; } const t = T(s), es = roadSpots(s, p), val = (e: number) => { const v = other(t.edges[e], s.last!); return Math.max(0, ...t.verts[v].vs.filter(x => x !== s.last && !builtAt(s, x) && !t.verts[x].vs.some(q => builtAt(s, q))).map(x => spot(s, p, x))) + r(10) / 20; }; return { type: "ROAD", e: es.reduce((a, b) => val(b) > val(a) ? b : a) }; }
  if (s.phase === "robber") return { type: "ROBBER", h: robberSpot(s, p, r) };
  if (s.phase === "steal") return { type: "STEAL", p: s.victims.reduce((a, b) => open(s, b) * 3 + sum(s.players[b].res) > open(s, a) * 3 + sum(s.players[a].res) ? b : a) };
  if (s.free) { const es = roadSpots(s, p), pl = plan(s, p); return { type: "ROAD", e: pl?.e != null && es.includes(pl.e) ? pl.e : es.reduce((a, b) => tryRoad(s, p, b) > tryRoad(s, p, a) ? b : a) }; }
  const ws = wants(s, p, r), c = card(s, p, ws); if (c) return c; if (s.phase === "roll") return { type: "ROLL" };
  if (s.offer) { // 有人答应就成交，都回了话还没人要就撤
    const o = s.offer, yes = o.ans.findIndex((a, i) => i !== p && a === "yes" && has(s.players[i].res, o.want)); if (yes >= 0) return { type: "DEAL", id: o.id, p: yes };
    const alt = o.ans.findIndex((a, i) => i !== p && !!a && typeof a === "object" && has(me.res, a.give) && has(s.players[i].res, a.want) && worth(s, p, a.want, a.give) > .3); if (alt >= 0) return { type: "DEAL", id: o.id, p: alt }; return { type: "CANCEL" };
  }
  for (const w of ws) if (has(me.res, w.cost)) { const top = ws[0]; if (w === top || w.w > 7 || has(spare(me.res, w.cost), lack(me.res, top.cost)) && !w.cost.some((n, i) => n && top.cost[i] && me.res[i] - n < Math.min(me.res[i], top.cost[i])) || sum(me.res) > 7) return w.move; }
  for (const w of ws.slice(0, 2)) { // 和银行换到正好够
    const miss = lack(me.res, w.cost), extra = spare(me.res, w.cost); let n = sum(miss); if (!n) continue; const ways = ([0, 1, 2, 3, 4] as Res[]).map(i => Math.floor(extra[i] / rate(s, p, i))); if (sum(ways) < n) continue; const give = ways.findIndex(k => k > 0) as Res, get = miss.findIndex((k, i) => k && s.bank[i] > 0) as Res; if (get >= 0) return { type: "BANK", give, get };
  }
  if (s.pair === null && ws[0] && !asked(s, p)) { const w = ws[0], miss = lack(me.res, w.cost), extra = spare(me.res, w.cost); if (sum(miss) === 1 && sum(extra)) { const give = zero(), want = zero(), i = extra.indexOf(Math.max(...extra)); give[i] = 1; want[miss.findIndex(n => n)] = 1; if (!want[i]) return { type: "OFFER", give, want }; } }
  if (sum(me.res) > 7) for (const i of [0, 1, 2, 3, 4] as Res[]) if (me.res[i] >= rate(s, p, i) + 1) { const w = ws[0], miss = w ? lack(me.res, w.cost) : zero(), g = miss.findIndex((n, k) => n && k !== i && s.bank[k]); if (g >= 0) return { type: "BANK", give: i, get: g as Res }; }
  return { type: "END" };
}
/** 这一回合已经喊过一次价 */
const asked = (s: State, p: number) => { for (let i = s.news.length - 1; i >= 0; i--) { const q = s.news[i]; if (q.k === "turn") return false; if (q.k === "offer" && q.by === p) return true; } return false; };
/** 拿 get 给 give，对自己值多少 */
function worth(s: State, p: number, get: Five, give: Five) {
  const me = s.players[p], inc = income(s, p), v = (i: number, n: number) => (1.4 + (inc[i] ? 6 / (inc[i] + 3) : 2.2)) * (n > 2 ? .55 : n > 1 ? .8 : 1.15); let n = 0; for (let i = 0; i < 5; i++) { for (let k = 0; k < get[i]; k++) n += v(i, me.res[i] + k); for (let k = 0; k < give[i]; k++) n -= v(i, me.res[i] - k); }
  const after = me.res.map((x, i) => x + get[i] - give[i]) as Five; for (const c of [COST.settle, COST.city]) { if (sum(lack(after, c)) < sum(lack(me.res, c))) n += .8; if (!sum(lack(after, c)) && sum(lack(me.res, c))) n += 1.6; } return n;
}
/** 别人喊价时答不答应 */
export function answer(s: State, p: number): Move | null {
  const o = s.offer; if (!o || o.by === p || o.ans[p] !== null) return null; const me = s.players[p]; if (!has(me.res, o.want)) return { type: "ANSWER", id: o.id, yes: false };
  const lead = open(s, o.by), mine = open(s, p), guard = lead >= s.opts.goal - 2 ? 9 : Math.max(0, lead - mine) * .35; return { type: "ANSWER", id: o.id, yes: worth(s, p, o.give, o.want) > .5 + guard };
}
/** 到点了替他走最稳的一步 */
export function safe(s: State, p: number, r: Rng): Move | null { if (s.phase === "main" && !s.free) return s.offer ? { type: "CANCEL" } : { type: "END" }; if (s.phase === "roll" && !s.free) return { type: "ROLL" }; return think(s, p, r); }
export { apply };
