import { isLand } from "./sea.ts";
import { other, shuffle, YIELD, type Res } from "./board.ts";
import { actor, builtAt, checkRoads, checkWin, COST, finish, has, isRes, left, open, pay, produce, say, shipSpots, roadSpots, steal, sum, T, taken, zero, type Five, type Rng, type State } from "./engine.ts";
/** 城市与骑士：骑士、商品、城市发展、进步牌、蛮族。规则照官方 2025 版规则书（v6.250401） */
/** 三条发展线：0 科学（纸）、1 贸易（布）、2 政治（钱币）。商品编号是 5 + 线 */
export type Track = 0 | 1 | 2;
export type Prog = "alchemy" | "crane" | "engineer" | "invent" | "irrigate" | "medicine" | "mining" | "roads" | "smith" | "print" | "harbor" | "guild" | "merchant" | "fleet" | "resmono" | "trademono" | "diplomat" | "warlord" | "spy" | "intrigue" | "sabotage" | "tax" | "treason" | "charter" | "wedding";
/** 每种进步牌在哪一叠、几张。每叠 18 张 */
export const PROG: Record<Prog, { t: Track; n: number }> = {
  alchemy: { t: 0, n: 2 }, crane: { t: 0, n: 2 }, engineer: { t: 0, n: 1 }, invent: { t: 0, n: 2 }, irrigate: { t: 0, n: 2 }, medicine: { t: 0, n: 2 }, mining: { t: 0, n: 2 }, roads: { t: 0, n: 2 }, smith: { t: 0, n: 2 }, print: { t: 0, n: 1 },
  harbor: { t: 1, n: 2 }, guild: { t: 1, n: 2 }, merchant: { t: 1, n: 6 }, fleet: { t: 1, n: 2 }, resmono: { t: 1, n: 4 }, trademono: { t: 1, n: 2 },
  charter: { t: 2, n: 1 }, diplomat: { t: 2, n: 2 }, warlord: { t: 2, n: 2 }, spy: { t: 2, n: 3 }, intrigue: { t: 2, n: 2 }, sabotage: { t: 2, n: 2 }, tax: { t: 2, n: 2 }, treason: { t: 2, n: 2 }, wedding: { t: 2, n: 2 },
};
/** 蛮族船从起点到上岸要走几步 */
export const SHORE = 7;
export const HAND = 4;
export interface Knight { v: number; by: number; lv: 1 | 2 | 3; on: boolean; /** 哪一回合升过级、哪一回合叫醒的 */ up: number; lit: number }
export type Ask = { p: number; /** 同一批的可以同时答；小的先来 */ b: number } & ({ k: "pillage" } | { k: "draw" } | { k: "toss"; n: number } | { k: "gift" } | { k: "flee"; v: number; lv: 1 | 2 | 3; on: boolean; by: number } | { k: "betray"; to: number } | { k: "place"; lv: 1 | 2 | 3; on: boolean } | { k: "give"; n: number; to: number } | { k: "half"; n: number } | { k: "goods"; to: number; r: Res } | { k: "guild"; q: number } | { k: "spy"; q: number });
export interface Court {
  /** 蛮族船走了几步 */ barb: number; raids: number; /** 强盗、海盗进场时站哪 */ home: { robber: number; pirate: number | null }; decks: Prog[][]; cards: Prog[][]; level: number[][];
  metro: ({ p: number; v: number } | null)[]; walls: number[]; knights: Knight[]; merchant: { h: number; by: number } | null; medal: number[]; medals: number; vp: Prog[][];
  /** 这回合：商船队点了哪种、商港还能找谁换 */ fleet: Res | null; harbor: number[]; hunt: "robber" | "pirate" | null;
  asks: Ask[]; next: "produce" | "main" | "end"; ev: Event | null;
}
/** 事件骰：船三面，三条线各一面 */
export type Event = "ship" | Track;
export type KnightMove =
  | { type: "RECRUIT" | "PROMOTE" | "ACTIVATE" | "WALL"; v: number } | { type: "MARCH"; v: number; to: number } | { type: "CHASE"; v: number; what: "robber" | "pirate" } | { type: "IMPROVE"; t: Track; v?: number } | { type: "HARBOR"; p: number; r: Res }
  | { type: "CARD"; card: Prog; d?: [number, number]; t?: Track; v?: number; vs?: number[]; h?: number; hs?: [number, number]; p?: number; r?: Res; e?: number } | { type: "REPLY"; v?: number; is?: number[]; cs?: Five; r?: Res; t?: Track; lv?: 1 | 2 | 3 };
export type KnightNews =
  | { k: "draw"; p: number; t: Track; card?: Prog; open?: boolean } | { k: "siege"; cities: number; force: number[]; win: boolean; medal: number | null; tie: number[]; first: boolean; robber: number; /** 出力更少、但只有大都会，所以轮不到的人 */ safe?: number[] } | { k: "sack"; v: number; p: number; wall: boolean }
  | { k: "improve"; t: Track; n: number; crane?: boolean } | { k: "metro"; t: Track; v: number; from: number | null } | { k: "wall"; v: number; free?: boolean } | { k: "recruit" | "activate"; v: number; free?: boolean } | { k: "promote"; v: number; lv: number; free?: boolean }
  | { k: "march"; v: number; to: number; lv: number; hit: number | null } | { k: "flee"; p: number; v: number; to: number | null; lv: number } | { k: "chase"; v: number; what: "robber" | "pirate" } | { k: "toss"; p: number; n: number }
  | { k: "prog"; card: Prog; t?: Track; r?: Res; p?: number; hs?: [number, number]; h?: number; e?: number; d?: [number, number]; n?: number; take?: number[]; vs?: number[] } | { k: "gift"; p: number; r: Res } | { k: "give"; p: number; to: number; n: number; cs?: Five } | { k: "half"; p: number; cs: Five }
  | { k: "swap"; p: number; r: Res; get: Res | null } | { k: "spied"; p: number; card?: Prog; got: boolean } | { k: "betray"; p: number; v: number; lv: number } | { k: "defect"; v: number; lv: number; on: boolean };
const no = (m: string): never => { throw Error(m); };
export const knightAt = (s: Pick<State, "ck">, v: number) => s.ck?.knights.find(k => k.v === v);
/** 这个路口上是不是站着别人的骑士 */
export const foe = (s: Pick<State, "ck">, v: number, p: number) => { const k = knightAt(s, v); return !!k && k.by !== p; };
export function court(n: number, home: Court["home"], r: Rng): Court {
  const decks = ([0, 1, 2] as Track[]).map(t => shuffle((Object.keys(PROG) as Prog[]).filter(k => PROG[k].t === t).flatMap(k => Array(PROG[k].n).fill(k) as Prog[]), r)), each = <T,>(f: () => T) => Array.from({ length: n }, f);
  return { barb: 0, raids: 0, home, decks, cards: each(() => []), level: each(() => [0, 0, 0]), metro: [null, null, null], walls: [], knights: [], merchant: null, medal: each(() => 0), medals: n > 4 ? 8 : 6, vp: each(() => []), fleet: null, harbor: [], hunt: null, asks: [], next: "main", ev: null };
}
export const fame = (s: Pick<State, "ck">, p: number) => { const c = s.ck; return c ? c.medal[p] + c.vp[p].length + (c.merchant?.by === p ? 1 : 0) + 2 * c.metro.filter(m => m?.p === p).length : 0; };
export const holds = (s: Pick<State, "ck" | "builds">, p: number) => 7 + 2 * (s.ck?.walls.filter(v => s.builds.find(b => b.v === v)?.by === p).length ?? 0);
const mineAt = (s: State, e: number, p: number) => s.roads[e] === p ? 1 : s.sv?.ships[e] === p ? 2 : 0;
const empty = (s: State, v: number) => !builtAt(s, v) && !knightAt(s, v);
/** 新骑士能站的路口：挨着自己的路（或船），空着 */
export const musterSpots = (s: State, p: number) => T(s).verts.flatMap((v, i) => empty(s, i) && v.es.some(e => mineAt(s, e, p)) ? [i] : []);
export const spare = (s: State, p: number, lv: number) => 2 - s.ck!.knights.filter(k => k.by === p && k.lv === lv).length;
export const canPromote = (s: State, k: Knight) => k.lv < 3 && k.up !== s.tick && spare(s, k.by, k.lv + 1) > 0 && (k.lv === 1 || s.ck!.level[k.by][2] >= 3);
/** 骑士沿自己连着的路能走到哪。能越过自己的棋子，不能越过别人的；路和船只在自己的房子那里接得上 */
export function reach(s: State, p: number, from: number, lv: number): { go: number[]; hit: number[] } {
  const t = T(s), seen = new Set<string>(), q: [number, number][] = [], go = new Set<number>(), hit = new Set<number>();
  const step = (v: number, k: number) => { for (const e of t.verts[v].es) { const x = mineAt(s, e, p); if (!x || k && x !== k && builtAt(s, v)?.by !== p) continue; const w = other(t.edges[e], v), key = w + "/" + x; if (seen.has(key)) continue; seen.add(key); const b = builtAt(s, w), n = knightAt(s, w); if (n && n.by !== p) { if (n.lv < lv) hit.add(w); continue; } if (b && b.by !== p) continue; if (!b && !n && w !== from) go.add(w); q.push([w, x]); } };
  step(from, 0); while (q.length) { const [v, k] = q.shift()!; step(v, k); } return { go: [...go], hit: [...hit] };
}
/** 能动的骑士：立着，而且不是这回合才叫醒的 */
export const ready = (s: State, p: number) => s.ck!.knights.filter(k => k.by === p && k.on && k.lit !== s.tick);
export const chaseable = (s: State, k: Knight) => { const hs = T(s).verts[k.v].hs, c = s.ck!; return { robber: s.board.robber >= 0 && hs.includes(s.board.robber), pirate: c.raids > 0 && s.sv?.pirate != null && s.sv.pirate >= 0 && hs.includes(s.sv.pirate) }; };
export const wallSpots = (s: State, p: number) => { const mine = s.builds.filter(b => b.by === p && b.city).map(b => b.v); return s.ck!.walls.filter(v => mine.includes(v)).length >= 3 ? [] : mine.filter(v => !s.ck!.walls.includes(v)); };
/** 能放大都会的城市：一座城只能放一个 */
export const metroSpots = (s: State, p: number) => s.builds.filter(b => b.by === p && b.city && !s.ck!.metro.some(m => m?.v === b.v)).map(b => b.v);
/** 升到下一级会不会拿到大都会 */
export const wins = (s: State, p: number, t: Track) => { const c = s.ck!, n = c.level[p][t] + 1, m = c.metro[t]; return n === 4 ? !m : n === 5 && m?.p !== p && (!m || c.level[m.p][t] < 5); };
/** 这条线现在能不能往上升（不看商品够不够） */
export function improvable(s: State, p: number, t: Track) { if (s.ck!.level[p][t] >= 5) return "已经到顶了"; if (!s.builds.some(b => b.by === p && b.city)) return "至少要有一座城市"; if (wins(s, p, t) && !metroSpots(s, p).length) return "没有空着的城市放大都会"; return ""; }
function improve(s: State, p: number, t: Track, v: number | undefined, off: number) {
  const c = s.ck!; if (t !== 0 && t !== 1 && t !== 2) no("选一条发展线"); const bad = improvable(s, p, t); if (bad) no(bad); const n = c.level[p][t] + 1, get = wins(s, p, t), at = metroSpots(s, p); if (get && at.length > 1 && (v === undefined || !at.includes(v))) no("选一座城市放大都会");
  const cost = zero(8); cost[5 + t] = n - off; pay(s, p, cost, ["纸", "布", "钱币"][t] + "不够"); c.level[p][t] = n; s.offer = null; say(s, p, { k: "improve", t, n, ...(off ? { crane: true } : {}) });
  if (get) { const from = c.metro[t]?.p ?? null, to = at.length > 1 ? v! : at[0]; c.metro[t] = { p, v: to }; say(s, p, { k: "metro", t, v: to, from }); }
  checkWin(s);
}
function draw(s: State, q: number, t: Track, b: number) {
  const c = s.ck!, card = c.decks[t].pop(); if (!card) return; const vp = card === "print" || card === "charter"; (vp ? c.vp : c.cards)[q].push(card); say(s, actor(s), { k: "draw", p: q, t, card, ...(vp ? { open: true } : {}) });
  if (q !== actor(s) && c.cards[q].length > HAND) c.asks.push({ p: q, b, k: "toss", n: c.cards[q].length - HAND });
}
/** 掷三颗骰子：先看事件骰，再看两颗数字骰。第二颗是红骰。fix 是用炼金术定好的点数 */
export function rollAll(s: State, p: number, r: Rng, fix?: [number, number]) {
  const c = s.ck!, d: [number, number] = fix ?? [r(6) + 1, r(6) + 1], f = r(6), ev: Event = f < 3 ? "ship" : (f - 3) as Track; s.dice = d; s.rolls[d[0] + d[1]]++; s.phase = "main"; s.back = "main"; c.ev = ev; c.next = "produce"; if (ev === "ship") c.barb++; say(s, p, { k: "roll", d, ev, barb: c.barb });
  if (ev === "ship") { if (c.barb >= SHORE) siege(s, p, r); } else for (let i = 0; i < s.n; i++) { const q = (p + i) % s.n, n = c.level[q][ev]; if (n && d[1] <= n + 1) draw(s, q, ev, 0); }
  checkWin(s); pump(s, r);
}
/** 蛮族上岸：城市数对上立着的骑士 */
function siege(s: State, p: number, r: Rng) {
  const c = s.ck!, cities = s.builds.filter(b => b.city && b.by < s.n).length, force = s.players.map((_, i) => sum(c.knights.filter(k => k.by === i && k.on).map(k => k.lv))), win = sum(force) >= cities, first = c.raids === 0, order = Array.from({ length: s.n }, (_, i) => (p + i) % s.n), top = Math.max(...force);
  const best = win && top > 0 ? order.filter(i => force[i] === top) : [], medal = best.length === 1 && c.medals > 0 ? best[0] : null; if (medal !== null) { c.medal[medal]++; c.medals--; }
  c.raids++; c.barb = 0; if (first) { s.board.robber = c.home.robber; if (s.sv) s.sv.pirate = c.home.pirate; }
  const prey = (i: number) => s.builds.filter(b => b.by === i && b.city && !c.metro.some(m => m?.v === b.v)).map(b => b.v), low = Math.min(...order.filter(i => prey(i).length).map(i => force[i])), safe = win ? [] : order.filter(i => force[i] <= low && !prey(i).length && c.metro.some(m => m?.p === i));
  say(s, p, { k: "siege", cities, force, win, medal, tie: best.length > 1 ? best : [], first, robber: first ? s.board.robber : -1, ...(safe.length ? { safe } : {}) });
  if (!win) { for (const f of [...new Set(force)].sort((a, b) => a - b)) { const hit = order.filter(i => force[i] === f && prey(i).length); if (!hit.length) continue; for (const i of hit) if (prey(i).length === 1) sack(s, i, prey(i)[0]); else c.asks.push({ p: i, b: 0, k: "pillage" }); break; } }
  else if (best.length > 1 && c.decks.some(d => d.length)) best.forEach((i, k) => c.asks.push({ p: i, b: k, k: "draw" }));
  for (const k of c.knights) k.on = false; void r;
}
function sack(s: State, p: number, v: number) { const c = s.ck!, b = builtAt(s, v)!, flat = left(s, p).settle <= 0; b.city = false; if (flat) b.tip = true; const wall = c.walls.includes(v); c.walls = c.walls.filter(x => x !== v); say(s, actor(s), { k: "sack", v, p, wall }); }
/** 没人要回话了就接着走 */
export function pump(s: State, r: Rng) {
  const c = s.ck!; if (s.phase === "over") return; if (c.asks.length) { c.asks.sort((a, b) => a.b - b.b); s.phase = "ask"; return; } if (s.phase === "ask") s.phase = "main"; const n = c.next; c.next = "main"; if (n === "produce") produce(s, actor(s)); else if (n === "end") finish(s, actor(s), r); else checkWin(s);
}
export const asking = (s: State) => { const c = s.ck!, b = Math.min(...c.asks.map(a => a.b)); return c.asks.filter(a => a.b === b); };
/** 引水渠：掷完没拿到任何东西的人可以挑一张资源 */
export function aqueduct(s: State, got: Set<number>) { const c = s.ck!; if (!s.bank.slice(0, 5).some(n => n)) return; for (let i = 0; i < s.n; i++) if (c.level[i][0] >= 3 && !got.has(i)) c.asks.push({ p: i, b: 0, k: "gift" }); if (c.asks.length) s.phase = "ask"; }
/** 空头的路：有一头没连自己的路、房子或骑士 */
export function openRoads(s: State): number[] { const t = T(s), all = [...Object.keys(s.roads), ...Object.keys(s.sv?.ships ?? {})].map(Number); return all.filter(e => { const q = s.roads[e] ?? s.sv!.ships[e]; return q < s.n && [t.edges[e].a, t.edges[e].b].some(v => builtAt(s, v)?.by !== q && knightAt(s, v)?.by !== q && !t.verts[v].es.some(x => x !== e && mineAt(s, x, q))); }); }
/** 密谋能赶的骑士：站在自己路边的别家骑士 */
export const schemes = (s: State, p: number) => s.ck!.knights.filter(k => k.by !== p && T(s).verts[k.v].es.some(e => mineAt(s, e, p))).map(k => k.v);
export const landNext = (s: State, p: number) => { const t = T(s); return s.board.hexes.flatMap((h, i) => isLand(h.t) && h.t !== "G" && t.hv[i].some(v => builtAt(s, v)?.by === p) ? [i] : []); };
export const swappable = (s: State) => s.board.hexes.flatMap((h, i) => h.n && ![2, 6, 8, 12].includes(h.n) && isLand(h.t) ? [i] : []);
const rich = (s: State, p: number, even = false) => s.players.flatMap((_, i) => i !== p && (open(s, i) > open(s, p) || even && open(s, i) === open(s, p)) ? [i] : []);
/** 每张牌现在能指哪些目标；没有这个键就是现在打不出 */
export function aims(s: State, p: number): Partial<Record<Prog, number[]>> {
  const c = s.ck!, out: Partial<Record<Prog, number[]>> = {}, on = s.phase === "main" && !s.free;
  for (const k of new Set(c.cards[p])) { if (k === "alchemy") { if (s.phase === "roll") out[k] = []; continue; } if (!on) continue; const a = aim(s, p, k); if (a) out[k] = a; } return out;
}
function aim(s: State, p: number, k: Prog): number[] | null {
  const c = s.ck!, need = (a: number[]) => a.length ? a : null, others = s.players.map((_, i) => i).filter(i => i !== p);
  switch (k) {
    case "crane": return need(([0, 1, 2] as Track[]).filter(t => !improvable(s, p, t) && s.players[p].res[5 + t] >= c.level[p][t])); case "engineer": return need(wallSpots(s, p)); case "invent": { const h = swappable(s); return h.length > 1 ? h : null; }
    case "medicine": return has(s.players[p].res, [0, 0, 0, 1, 2]) ? need(upgrade(s, p)) : null; case "roads": return roadSpots(s, p).length || shipSpots(s, p).length ? [] : null; case "smith": return need(c.knights.filter(q => q.by === p && canPromote(s, q)).map(q => q.v));
    case "guild": return need(rich(s, p).filter(i => sum(s.players[i].res))); case "merchant": return need(landNext(s, p)); case "diplomat": return need(openRoads(s)); case "warlord": return []; case "spy": return need(others.filter(i => c.cards[i].length)); case "intrigue": return need(schemes(s, p));
    case "tax": return c.raids ? need(s.board.hexes.flatMap((h, i) => isLand(h.t) && i !== s.board.robber ? [i] : [])) : null; case "treason": return need(others.filter(i => c.knights.some(q => q.by === i))); case "print": case "charter": case "alchemy": return null; default: return [];
  }
}
const upgrade = (s: State, p: number) => { const b = s.builds.filter(b => b.by === p && !b.city), tip = b.filter(b => b.tip); return (tip.length ? tip : left(s, p).city > 0 ? b : []).map(b => b.v); };
/** 把别人的骑士赶走：他得自己挪一步，没地方去就回到手里 */
function displace(s: State, k: Knight, by: number) { const c = s.ck!; c.knights = c.knights.filter(q => q !== k); const spots = reach(s, k.by, k.v, 0).go.filter(v => empty(s, v)); if (spots.length > 1) { c.asks.push({ p: k.by, b: 0, k: "flee", v: k.v, lv: k.lv, on: k.on, by }); return; } flee(s, { p: k.by, v: k.v, lv: k.lv, on: k.on }, spots[0] ?? null); }
function flee(s: State, k: { p: number; v: number; lv: 1 | 2 | 3; on: boolean }, to: number | null) { if (to !== null) s.ck!.knights.push({ v: to, by: k.p, lv: k.lv, on: k.on, up: -1, lit: -1 }); say(s, actor(s), { k: "flee", p: k.p, v: k.v, to, lv: k.lv }); checkRoads(s); }
export const fleeSpots = (s: State, a: { p: number; v: number }) => reach(s, a.p, a.v, 0).go.filter(v => empty(s, v));
const pickOk = (s: State, cs: Five | undefined, from: readonly number[], n: number): Five => { if (!Array.isArray(cs) || cs.length !== s.bank.length || !cs.every(x => Number.isInteger(x) && x >= 0) || sum(cs) !== n) no(`要正好选 ${n} 张`); if (!has(from, cs!)) no("没有这么多"); return cs!; };
const move = (s: State, from: number, to: number, cs: Five) => { cs.forEach((n, i) => { s.players[from].res[i] -= n; s.players[to].res[i] += n; }); s.players[from].lost += sum(cs); s.players[to].stolen += sum(cs); };
export function reply(s: State, p: number, m: Extract<KnightMove, { type: "REPLY" }>, r: Rng) {
  const c = s.ck!, a = s.phase === "ask" ? asking(s).find(x => x.p === p) : undefined; if (!a) return void no("现在不用回话"); const me = s.players[p], by = actor(s);
  switch (a.k) {
    case "pillage": { const v = m.v!; if (!s.builds.some(b => b.v === v && b.by === p && b.city) || c.metro.some(x => x?.v === v)) no("选一座没有大都会的城市"); sack(s, p, v); break; }
    case "draw": if (m.t !== 0 && m.t !== 1 && m.t !== 2 || !c.decks[m.t].length) no("选一叠还有牌的"); draw(s, p, m.t!, a.b); break;
    case "toss": { const is = [...new Set(m.is ?? [])]; if (is.length !== a.n || is.some(i => !c.cards[p][i])) no(`要正好弃 ${a.n} 张`); for (const i of is) { const k = c.cards[p][i]; c.decks[PROG[k].t].unshift(k); } c.cards[p] = c.cards[p].filter((_, i) => !is.includes(i)); say(s, by, { k: "toss", p, n: a.n }); break; }
    case "gift": if (!isRes(m.r) || m.r! > 4 || !s.bank[m.r!]) no("选一种还有的资源"); me.res[m.r!]++; me.got[m.r!]++; s.bank[m.r!]--; say(s, by, { k: "gift", p, r: m.r! }); break;
    case "flee": if (!fleeSpots(s, a).includes(m.v!)) no("骑士不能去那里"); flee(s, a, m.v!); break;
    case "betray": { const k = c.knights.find(k => k.v === m.v && k.by === p); if (!k) return void no("选一个自己的骑士"); c.knights = c.knights.filter(q => q !== k); say(s, by, { k: "betray", p, v: k.v, lv: k.lv }); checkRoads(s); if ([1, 2, 3].some(l => l <= k.lv && spare(s, a.to, l) > 0) && musterSpots(s, a.to).length) c.asks.push({ p: a.to, b: a.b, k: "place", lv: k.lv, on: k.on }); break; }
    case "place": { if (m.v === -1) break; const lv = m.lv ?? 1; if (![1, 2, 3].includes(lv) || lv > a.lv || spare(s, p, lv) <= 0) no("没有这种骑士可以放"); if (!musterSpots(s, p).includes(m.v!)) no("骑士要放在自己路边的空路口"); c.knights.push({ v: m.v!, by: p, lv, on: a.on, up: -1, lit: s.tick }); say(s, by, { k: "defect", v: m.v!, lv, on: a.on }); checkRoads(s); break; }
    case "give": { const cs = pickOk(s, m.cs, me.res, a.n); move(s, p, a.to, cs); say(s, by, { k: "give", p, to: a.to, n: a.n, cs: [...cs] }); break; }
    case "half": { const cs = pickOk(s, m.cs, me.res, a.n); cs.forEach((n, i) => { me.res[i] -= n; s.bank[i] += n; }); me.lost += a.n; say(s, by, { k: "half", p, cs: [...cs] }); break; }
    case "goods": if (!isRes(m.r) || m.r! < 5 || !me.res[m.r!]) no("选一张自己的商品"); me.res[m.r!]--; s.players[a.to].res[m.r!]++; s.players[a.to].res[a.r]--; me.res[a.r]++; say(s, by, { k: "swap", p, r: a.r, get: m.r! }); break;
    case "guild": { const you = s.players[a.q], cs = pickOk(s, m.cs, you.res, Math.min(2, sum(you.res))); move(s, a.q, p, cs); say(s, by, { k: "give", p: a.q, to: p, n: sum(cs), cs: [...cs] }); break; }
    case "spy": { const i = m.is?.[0]; if (i === undefined) { say(s, by, { k: "spied", p: a.q, got: false }); break; } const k = c.cards[a.q][i]; if (!k) return void no("没有这张牌"); c.cards[a.q].splice(i, 1); c.cards[p].push(k); say(s, by, { k: "spied", p: a.q, card: k, got: true }); break; }
  }
  c.asks.splice(c.asks.indexOf(a), 1); s.asks++; pump(s, r);
}
/** 轮到的人在行动里能做的事 */
export function knightMove(s: State, p: number, m: Exclude<KnightMove, { type: "REPLY" }>, r: Rng) {
  const c = s.ck!, me = s.players[p], main = () => { if (s.phase !== "main") no(s.phase === "roll" ? "先掷骰子" : "现在不能这样做"); if (s.free) no("先把免费的路铺完"); }, own = (v: number) => c.knights.find(k => k.v === v && k.by === p) ?? no("选一个自己的骑士"), done = () => { s.offer = null; checkRoads(s); checkWin(s); };
  if (m.type === "CARD" && m.card === "alchemy") { if (s.phase !== "roll") no("炼金术要在掷骰子之前用"); const d = m.d; if (!Array.isArray(d) || d.length !== 2 || !d.every(n => Number.isInteger(n) && n >= 1 && n <= 6)) return void no("选好两颗骰子的点数"); play(s, p, "alchemy"); say(s, p, { k: "prog", card: "alchemy", d: [d[0], d[1]] }); rollAll(s, p, r, [d[0], d[1]]); return; }
  main();
  switch (m.type) {
    case "WALL": if (!wallSpots(s, p).includes(m.v)) no("城墙要修在自己没有墙的城市下面，最多三道"); pay(s, p, COST.wall); c.walls.push(m.v); s.offer = null; say(s, p, { k: "wall", v: m.v }); return;
    case "RECRUIT": if (spare(s, p, 1) <= 0) no("基础骑士用完了，先给一个升级"); if (!musterSpots(s, p).includes(m.v)) no("骑士要放在自己路边的空路口"); pay(s, p, COST.recruit); c.knights.push({ v: m.v, by: p, lv: 1, on: false, up: -1, lit: -1 }); say(s, p, { k: "recruit", v: m.v }); done(); return;
    case "PROMOTE": { const k = own(m.v); if (k.lv === 3) no("已经是最强的骑士"); if (k.up === s.tick) no("一个骑士一回合只能升一次"); if (k.lv === 2 && c.level[p][2] < 3) no("政治要到要塞那一级才能升"); if (!canPromote(s, k)) no("下一级的骑士都在场上了"); pay(s, p, COST.recruit); k.lv = (k.lv + 1) as 2; k.up = s.tick; s.offer = null; say(s, p, { k: "promote", v: k.v, lv: k.lv }); return; }
    case "ACTIVATE": { const k = own(m.v); if (k.on) no("这个骑士已经立着了"); pay(s, p, COST.activate); k.on = true; k.lit = s.tick; s.offer = null; say(s, p, { k: "activate", v: k.v }); return; }
    case "MARCH": { const k = own(m.v); if (!ready(s, p).includes(k)) no(k.on ? "刚叫醒的骑士下回合才能动" : "先叫醒这个骑士"); const at = reach(s, p, k.v, k.lv), hit = at.hit.includes(m.to); if (!hit && !at.go.includes(m.to)) no("骑士只能沿自己连着的路走"); const you = hit ? knightAt(s, m.to)! : null; const from = k.v; if (you) c.knights = c.knights.filter(q => q !== you); k.v = m.to; k.on = false; say(s, p, { k: "march", v: from, to: m.to, lv: k.lv, hit: you?.by ?? null }); if (you) displace(s, you, p); c.next = "main"; done(); pump(s, r); return; }
    case "CHASE": { const k = own(m.v); if (!ready(s, p).includes(k)) no(k.on ? "刚叫醒的骑士下回合才能动" : "先叫醒这个骑士"); if (m.what !== "robber" && m.what !== "pirate" || !chaseable(s, k)[m.what]) no("要站在它旁边才能赶"); k.on = false; c.hunt = m.what; s.offer = null; say(s, p, { k: "chase", v: k.v, what: m.what }); s.back = "main"; s.phase = "robber"; return; }
    case "IMPROVE": improve(s, p, m.t, m.v, 0); return;
    case "HARBOR": { if (!c.harbor.includes(m.p)) no("这回合不能再和他换"); if (!isRes(m.r) || m.r > 4 || !me.res[m.r]) no("选一张自己的资源"); c.harbor = c.harbor.filter(i => i !== m.p); s.offer = null; if (!sum(s.players[m.p].res.slice(5))) { say(s, p, { k: "swap", p: m.p, r: m.r, get: null }); return; } c.asks.push({ p: m.p, b: 0, k: "goods", to: p, r: m.r }); c.next = "main"; pump(s, r); return; }
    case "CARD": card(s, p, m, r); return;
  }
}
function play(s: State, p: number, k: Prog) { const c = s.ck!, i = c.cards[p].indexOf(k); if (i < 0) no("手上没有这张牌"); c.cards[p].splice(i, 1); c.decks[PROG[k].t].unshift(k); s.offer = null; }
function card(s: State, p: number, m: Extract<KnightMove, { type: "CARD" }>, r: Rng) {
  const c = s.ck!, me = s.players[p], k = m.card; if (!c.cards[p].includes(k)) no("手上没有这张牌"); const at = aim(s, p, k); if (!at) no("这张牌现在用不上"); const want = (x: number | undefined, t: string) => { if (x === undefined || !at!.includes(x)) no(t); return x!; }, tell = (x: object = {}) => say(s, p, { k: "prog", card: k, ...x }); const take = (kind: "F" | "M", x: Res) => { const t = T(s), n = 2 * s.board.hexes.filter((h, i) => h.t === kind && t.hv[i].some(v => builtAt(s, v)?.by === p)).length, got = Math.min(n, s.bank[x]); me.res[x] += got; me.got[x] += got; s.bank[x] -= got; tell({ r: x, n: got }); }; c.next = "main";
  switch (k) {
    case "crane": { const t = want(m.t, "选一条发展线") as Track, get = wins(s, p, t), v = metroSpots(s, p); if (get && v.length > 1 && !v.includes(m.v!)) no("选一座城市放大都会"); play(s, p, k); tell({ t }); improve(s, p, t, m.v, 1); return; }
    case "engineer": { const v = want(m.v, "选一座没有城墙的城市"); play(s, p, k); tell(); c.walls.push(v); say(s, p, { k: "wall", v, free: true }); return; }
    case "invent": { const [a, b] = m.hs ?? []; want(a, "选两块地换数字"); want(b, "选两块地换数字"); if (a === b) no("选两块不同的地"); play(s, p, k); const x = s.board.hexes[a!], y = s.board.hexes[b!]; [x.n, y.n] = [y.n, x.n]; tell({ hs: [a!, b!] }); return; }
    case "irrigate": play(s, p, k); take("F", 3); return; case "mining": play(s, p, k); take("M", 4); return;
    case "medicine": { const v = want(m.v, "选一座村庄"); play(s, p, k); tell(); pay(s, p, [0, 0, 0, 1, 2]); const b = builtAt(s, v)!; b.city = true; delete b.tip; say(s, p, { k: "city", v }); checkWin(s); return; }
    case "roads": play(s, p, k); s.free = Math.min(2, left(s, p).road + left(s, p).ship); tell(); return;
    case "smith": { const vs = [...new Set(m.vs ?? [])]; if (!vs.length || vs.length > 2) no("选一个或两个骑士"); const ks = vs.map(v => c.knights.find(q => q.v === v && q.by === p) ?? no("选自己的骑士")).sort((a, b) => b.lv - a.lv), keep = ks.map(q => q.lv); for (const q of ks) { if (!canPromote(s, q)) { ks.forEach((x, i) => { if (x.lv !== keep[i]) { x.lv = keep[i]; x.up = -1; } }); no("这个骑士现在不能升"); } q.lv = (q.lv + 1) as 2; q.up = s.tick; } play(s, p, k); tell({ vs }); for (const q of ks) say(s, p, { k: "promote", v: q.v, lv: q.lv, free: true }); return; }
    case "harbor": play(s, p, k); c.harbor = s.players.map((_, i) => i).filter(i => i !== p); tell(); return;
    case "guild": { const q = want(m.p, "选一个分数比你高的人"); play(s, p, k); tell({ p: q }); c.asks.push({ p, b: 0, k: "guild", q }); pump(s, r); return; }
    case "merchant": { const h = want(m.h, "选一块挨着自己房子的地"); play(s, p, k); c.merchant = { h, by: p }; tell({ h }); checkWin(s); return; }
    case "fleet": if (!isRes(m.r)) no("选一种资源或商品"); play(s, p, k); c.fleet = m.r!; tell({ r: m.r }); return;
    case "resmono": case "trademono": { const good = k === "trademono"; if (!isRes(m.r) || good !== m.r! > 4) no(good ? "选一种商品" : "选一种资源"); play(s, p, k); const x = m.r!, out = s.players.map((q, i) => { const n = i === p ? 0 : Math.min(good ? 1 : 2, q.res[x]); if (n) { q.res[x] -= n; q.lost += n; } return n; }); me.res[x] += sum(out); me.stolen += sum(out); tell({ r: x, take: out }); return; }
    case "diplomat": { const e = want(m.e, "选一条空头的路"), ship = s.roads[e] === undefined, q = ship ? s.sv!.ships[e] : s.roads[e]; play(s, p, k); if (ship) { delete s.sv!.ships[e]; s.sv!.fresh = s.sv!.fresh.filter(x => x !== e); } else delete s.roads[e]; tell({ e, p: q }); if (q === p && (ship ? shipSpots(s, p) : roadSpots(s, p)).length) { s.free = 1; s.only = ship ? "ship" : "road"; } checkRoads(s); checkWin(s); return; }
    case "warlord": play(s, p, k); tell({ vs: c.knights.filter(q => q.by === p && !q.on).map(q => q.v) }); for (const q of c.knights) if (q.by === p && !q.on) { q.on = true; q.lit = s.tick; } return;
    case "spy": { const q = want(m.p, "选一个手上有进步牌的人"); play(s, p, k); tell({ p: q }); c.asks.push({ p, b: 0, k: "spy", q }); pump(s, r); return; }
    case "intrigue": { const v = want(m.v, "选一个站在你路边的骑士"), q = knightAt(s, v)!; play(s, p, k); tell({ p: q.by, vs: [v] }); displace(s, q, p); checkWin(s); pump(s, r); return; }
    case "sabotage": play(s, p, k); tell(); for (const i of rich(s, p, true)) { const n = Math.floor(sum(s.players[i].res) / 2); if (n) c.asks.push({ p: i, b: 0, k: "half", n }); } pump(s, r); return;
    case "wedding": play(s, p, k); tell(); for (const i of rich(s, p)) { const n = Math.min(2, sum(s.players[i].res)); if (n) c.asks.push({ p: i, b: 0, k: "give", n, to: p }); } pump(s, r); return;
    case "tax": { const h = want(m.h, "选一块新的地"); play(s, p, k); tell({ h }); const from = s.board.robber, t = T(s); s.board.robber = h; say(s, p, { k: "robber", h, from }); s.back = "main"; for (const q of new Set(t.hv[h].flatMap(v => { const b = builtAt(s, v); return b && b.by !== p && b.by < s.n && sum(s.players[b.by].res) ? [b.by] : []; }))) steal(s, p, q, r); return; }
    case "treason": { const q = want(m.p, "选一个有骑士的人"); play(s, p, k); tell({ p: q }); c.asks.push({ p: q, b: 0, k: "betray", to: p }); pump(s, r); return; }
    default: no("没有这个操作");
  }
}
/** 给每个人看的部分：别人的进步牌只看得到张数 */
export function courtView(s: State, me: number) {
  const { decks, cards, asks, home: _, ...c } = s.ck!, on = me >= 0 && me < s.n, act = on && s.phase === "main" && !s.free && actor(s) === me, now = s.phase === "ask" ? asking(s) : [], mine = now.find(a => a.p === me) ?? null; void asks;
  return { ...c, decks: decks.map(d => d.length), cards: cards.map(x => x.length), hand: on ? cards[me] : [], hold: s.players.map((_, i) => holds(s, i)), force: s.players.map((_, i) => sum(c.knights.filter(k => k.by === i && k.on).map(k => k.lv))), asks: now.map(a => a.k === "flee" ? { p: a.p, k: a.k } : { p: a.p, k: a.k }), ask: mine,
    peek: mine?.k === "guild" ? { res: s.players[mine.q].res } : mine?.k === "spy" ? { cards: cards[mine.q] } : null, flee: mine?.k === "flee" ? fleeSpots(s, mine) : mine?.k === "place" ? musterSpots(s, me) : [],
    can: act ? { recruit: spare(s, me, 1) > 0 ? musterSpots(s, me) : [], promote: c.knights.filter(k => k.by === me && canPromote(s, k)).map(k => k.v), activate: c.knights.filter(k => k.by === me && !k.on).map(k => k.v), wall: wallSpots(s, me), act: Object.fromEntries(ready(s, me).map(k => [k.v, { ...reach(s, me, k.v, k.lv), ...chaseable(s, k) }])), improve: ([0, 1, 2] as Track[]).map(t => improvable(s, me, t)), metro: ([0, 1, 2] as Track[]).map(t => !improvable(s, me, t) && wins(s, me, t)), city: metroSpots(s, me) } : null, aims: on && actor(s) === me ? aims(s, me) : {} };
}
/** 哪些动静别人看不全 */
export function veil<Q extends { by: number; k: string }>(q: Q, me: number): Q {
  const x = q as unknown as { by: number } & KnightNews; if (x.k === "draw" && !x.open && x.p !== me) return { ...q, card: undefined }; if (x.k === "give" && x.p !== me && x.to !== me) return { ...q, cs: undefined }; if (x.k === "spied" && x.p !== me && x.by !== me) return { ...q, card: undefined }; return q;
}
export { taken, YIELD };
