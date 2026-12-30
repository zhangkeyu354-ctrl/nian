import { makeBoard, starts, other, RES, shuffle, topo, YIELD, type Board, type Res, type Topo } from "./board.ts";
/** 卡坦岛基础版规则（3–4 人，5–6 人用「双人行动」）。纯函数，不看时间、不看网络。 */
export type Rng = (n: number) => number;
export type Dev = "knight" | "roads" | "plenty" | "mono" | "vp";
export type Phase = "setup" | "roll" | "discard" | "robber" | "steal" | "main" | "over";
export type Five = [number, number, number, number, number];
export interface Opts { random: boolean; goal: number }
export interface Player { res: Five; dev: { k: Dev; t: number }[]; knights: number; /** 掷骰一共领过多少张，结算时看 */ got: Five; stolen: number; lost: number }
export interface Offer { id: number; by: number; give: Five; want: Five; ans: (null | "yes" | "no" | { give: Five; want: Five })[] }
export interface Build { v: number; by: number; city: boolean }
export type News = { id: number; by: number } & (
  | { k: "open" } | { k: "place"; builds: Build[]; roads: Record<number, number> } | { k: "turn"; pair?: boolean } | { k: "roll"; d: [number, number] } | { k: "gain"; list: { p: number; h: number; v: number; r: Res; n: number }[]; short?: Res[]; start?: boolean }
  | { k: "road"; e: number; free?: boolean } | { k: "settle"; v: number; free?: boolean } | { k: "city"; v: number } | { k: "buy"; card?: Dev } | { k: "dev"; card: Dev; r?: Res[]; take?: number[] }
  | { k: "discard"; cs: Five } | { k: "robber"; h: number; from: number } | { k: "steal"; to: number; r?: Res } | { k: "bank"; give: Five; get: Five } | { k: "trade"; to: number; give: Five; get: Five } | { k: "offer"; give: Five; want: Five }
  | { k: "longest"; from: number | null; n: number } | { k: "army"; from: number | null; n: number } | { k: "win" });
export interface State {
  board: Board; n: number; opts: Opts; players: Player[]; roads: Record<number, number>; builds: Build[]; bank: Five; deck: Dev[]; phase: Phase; back: "roll" | "main"; turn: number; pair: number | null; tick: number; round: number;
  /** 摆放阶段：第几手、刚放下的村庄 */ step: number; last: number | null; first: number;
  dice: [number, number] | null; free: number; played: boolean; discard: number[]; victims: number[]; offer: Offer | null; offers: number; longest: number | null; army: number | null; len: number[]; win: number | null; news: News[]; seq: number; asks: number; rolls: number[];
}
export type Move =
  | { type: "SETTLE"; v: number } | { type: "ROAD"; e: number } | { type: "CITY"; v: number } | { type: "BUY" } | { type: "ROLL" } | { type: "END" }
  | { type: "KNIGHT" } | { type: "ROADS" } | { type: "PLENTY"; r: [Res, Res] } | { type: "MONO"; r: Res } | { type: "ROBBER"; h: number } | { type: "STEAL"; p: number } | { type: "DISCARD"; cs: Five }
  | { type: "BANK"; give: Res; get: Res } | { type: "OFFER"; give: Five; want: Five } | { type: "ANSWER"; id: number; yes: boolean; counter?: { give: Five; want: Five } } | { type: "DEAL"; id: number; p: number } | { type: "CANCEL" };
const no = (m: string): never => { throw Error(m); };
export const COST = { road: [1, 1, 0, 0, 0] as Five, settle: [1, 1, 1, 1, 0] as Five, city: [0, 0, 0, 2, 3] as Five, dev: [0, 0, 1, 1, 1] as Five };
export const LIMIT = { road: 15, settle: 5, city: 4 };
export const zero = (): Five => [0, 0, 0, 0, 0];
export const sum = (a: readonly number[]) => a.reduce((n, x) => n + x, 0);
export const has = (a: readonly number[], b: readonly number[]) => b.every((n, i) => a[i] >= n);
const add = (a: Five, b: readonly number[], k = 1) => { for (let i = 0; i < 5; i++) a[i] += b[i] * k; };
export const actor = (s: State) => s.pair ?? s.turn;
export const T = (s: Pick<State, "board">): Topo => topo(s.board.hexes);
export const builtAt = (s: Pick<State, "builds">, v: number) => s.builds.find(b => b.v === v);
const count = (s: Pick<State, "builds">, p: number, city: boolean) => s.builds.filter(b => b.by === p && b.city === city).length;
const roadsOf = (s: Pick<State, "roads">, p: number) => Object.keys(s.roads).map(Number).filter(e => s.roads[e] === p);
export const left = (s: Pick<State, "builds" | "roads">, p: number) => ({ road: LIMIT.road - roadsOf(s, p).length, settle: LIMIT.settle - count(s, p, false), city: LIMIT.city - count(s, p, true) });
export const open = (s: Pick<State, "builds" | "longest" | "army">, p: number) => count(s, p, false) + 2 * count(s, p, true) + (s.longest === p ? 2 : 0) + (s.army === p ? 2 : 0);
export const score = (s: State, p: number) => open(s, p) + s.players[p].dev.filter(d => d.k === "vp").length;
export function rate(s: Pick<State, "board" | "builds">, p: number, r: Res) { const t = T(s); let n = 4; for (const q of s.board.ports) { const e = t.edges[q.e]; if (s.builds.some(b => b.by === p && (b.v === e.a || b.v === e.b))) { if (q.t === r) return 2; if (q.t === -1) n = 3; } } return n; }
/** 能铺路的边 */
export function roadSpots(s: State, p: number): number[] {
  const t = T(s); if (s.phase === "setup") return s.last === null ? [] : t.verts[s.last].es.filter(e => s.roads[e] === undefined); if (left(s, p).road <= 0) return [];
  return t.edges.flatMap((e, i) => { if (s.roads[i] !== undefined) return []; const ok = [e.a, e.b].some(v => { const b = builtAt(s, v); return b ? b.by === p : t.verts[v].es.some(q => s.roads[q] === p); }); return ok ? [i] : []; });
}
export function settleSpots(s: State, p: number): number[] {
  const t = T(s), setup = s.phase === "setup"; if (setup ? s.last !== null : left(s, p).settle <= 0) return [];
  return t.verts.flatMap((v, i) => builtAt(s, i) || v.vs.some(q => builtAt(s, q)) || !setup && !v.es.some(e => s.roads[e] === p) ? [] : [i]);
}
export const citySpots = (s: State, p: number) => left(s, p).city <= 0 ? [] : s.builds.filter(b => b.by === p && !b.city).map(b => b.v);
/** 最长的一条路：同一段不走两次，被别人的房子截断 */
export function longest(s: Pick<State, "board" | "roads" | "builds">, p: number): number[] {
  const t = T(s), mine = roadsOf(s, p), used = new Set<number>(); let best: number[] = []; const path: number[] = [];
  const walk = (v: number) => { if (path.length > best.length) best = [...path]; const b = builtAt(s, v); if (b && b.by !== p && path.length) return; for (const e of t.verts[v].es) if (s.roads[e] === p && !used.has(e)) { used.add(e); path.push(e); walk(other(t.edges[e], v)); path.pop(); used.delete(e); } };
  for (const v of new Set(mine.flatMap(e => [t.edges[e].a, t.edges[e].b]))) walk(v); return best;
}
type Plain = News extends infer N ? N extends News ? Omit<N, "id" | "by"> : never : never;
function say(s: State, by: number, x: Plain) { s.news.push({ id: ++s.seq, by, ...x } as News); if (s.news.length > 60) s.news.splice(0, s.news.length - 60); }
function checkRoads(s: State) {
  s.len = s.players.map((_, p) => longest(s, p).length); const max = Math.max(...s.len), old = s.longest; let next: number | null;
  if (max < 5) next = null; else { const top = s.len.flatMap((n, p) => n === max ? [p] : []); next = old !== null && top.includes(old) ? old : top.length === 1 ? top[0] : null; }
  if (next !== old) { s.longest = next; say(s, next ?? old!, { k: "longest", from: next === null ? null : old, n: next === null ? 0 : max }); }
}
function checkWin(s: State) { const p = actor(s); if (s.phase !== "setup" && s.win === null && score(s, p) >= s.opts.goal) { s.win = p; s.phase = "over"; s.offer = null; say(s, p, { k: "win" }); } }
export function setup(n: number, opts: Opts, r: Rng): State {
  const big = n > 4, board = makeBoard(big ? "big" : "small", opts.random, r), deck: Dev[] = shuffle([...Array(big ? 20 : 14).fill("knight"), ...Array(5).fill("vp"), ...(["roads", "plenty", "mono"] as Dev[]).flatMap(k => Array(big ? 3 : 2).fill(k))], r), first = r(n), c = big ? 24 : 19;
  const s: State = { board, n, opts, players: Array.from({ length: n }, () => ({ res: zero(), dev: [], knights: 0, got: zero(), stolen: 0, lost: 0 })), roads: {}, builds: [], bank: [c, c, c, c, c], deck, phase: "setup", back: "main", turn: first, pair: null, tick: 1, round: 0, step: 0, last: null, first, dice: null, free: 0, played: false, discard: [], victims: [], offer: null, offers: 0, longest: null, army: null, len: Array(n).fill(0), win: null, news: [], seq: 0, asks: 1, rolls: Array(13).fill(0) };
  say(s, first, { k: "open" }); if (opts.random) return s;
  // 固定图：村庄和路照规则书摆好，直接领开局资源。5 人时没人用的那个颜色只摆村庄、不摆路，占着位置（by 等于人数，不属于任何人）
  const t = T(s), all = starts(big ? "big" : "small"); all.slice(0, big ? 6 : n).forEach((two, p) => two.forEach(q => { s.builds.push({ v: q.v, by: p, city: false }); if (p < n) s.roads[q.e] = p; }));
  say(s, first, { k: "place", builds: s.builds.map(b => ({ ...b })), roads: { ...s.roads } });
  const list = all.slice(0, n).flatMap((two, p) => t.verts[two[1].v].hs.flatMap(h => { const q = YIELD[board.hexes[h].t]; return q === null ? [] : [{ p, h, v: two[1].v, r: q, n: 1 }]; }));
  gain(s, list); say(s, first, { k: "gain", list, start: true }); s.step = 2 * n; begin(s, first); return s;
}
/** 掷出 total 时谁领什么；不够分的那种谁都不领，除非只有一个人要 */
export function harvest(s: State, total: number) {
  const t = T(s), list: { p: number; h: number; v: number; r: Res; n: number }[] = [], short: Res[] = [];
  s.board.hexes.forEach((h, i) => { const r = YIELD[h.t]; if (h.n !== total || i === s.board.robber || r === null) return; for (const v of t.hv[i]) { const b = builtAt(s, v); if (b && b.by < s.n) list.push({ p: b.by, h: i, v, r, n: b.city ? 2 : 1 }); } });
  for (let r = 0 as Res; r < 5; r++) { const mine = list.filter(x => x.r === r), need = sum(mine.map(x => x.n)); if (need <= s.bank[r]) continue; short.push(r); let rest = new Set(mine.map(x => x.p)).size === 1 ? s.bank[r] : 0; for (const x of mine) { x.n = Math.min(x.n, rest); rest -= x.n; } }
  return { list: list.filter(x => x.n), short };
}
function gain(s: State, list: ReturnType<typeof harvest>["list"]) { for (const x of list) { s.players[x.p].res[x.r] += x.n; s.players[x.p].got[x.r] += x.n; s.bank[x.r] -= x.n; } }
function pay(s: State, p: number, c: Five) { if (!has(s.players[p].res, c)) no("资源不够"); add(s.players[p].res, c, -1); add(s.bank, c); }
function begin(s: State, p: number) { s.turn = p; s.pair = null; s.phase = "roll"; s.dice = null; s.played = false; s.free = 0; s.offer = null; s.tick++; if (p === s.first) s.round++; say(s, p, { k: "turn" }); checkWin(s); }
function toRobber(s: State) { s.phase = "robber"; }
function use(s: State, p: number, k: Dev) {
  if (s.phase !== "roll" && s.phase !== "main") no("现在不能用发展牌"); if (s.free) no("先把路铺完"); if (s.played) no("一回合只能用一张发展牌"); const i = s.players[p].dev.findIndex(d => d.k === k && d.t !== s.tick); if (i < 0) no("这张牌刚买，下回合才能用"); s.players[p].dev.splice(i, 1); s.played = true; s.offer = null;
}
const five = (a: unknown): a is Five => Array.isArray(a) && a.length === 5 && a.every(n => Number.isInteger(n) && n >= 0 && n <= 30);
const isRes = (r: unknown): r is Res => Number.isInteger(r) && (r as number) >= 0 && (r as number) < 5;
function swapOk(give: Five, want: Five) { if (!five(give) || !five(want)) no("交易内容不对"); if (!sum(give) || !sum(want)) no("两边都要拿出东西"); if (give.some((n, i) => n && want[i])) no("不能用同一种资源换同一种"); }
/** 现在在等哪些人 */
export function waiting(s: State): number[] { return s.phase === "over" ? [] : s.phase === "discard" ? s.discard : [actor(s)]; }
export function apply(s: State, p: number, m: Move, r: Rng) {
  if (s.phase === "over") no("这一局已经结束"); if (!Number.isInteger(p) || p < 0 || p >= s.n) no("请先坐下"); const me = s.players[p], t = T(s);
  if (m.type === "DISCARD") {
    if (s.phase !== "discard" || !s.discard.includes(p)) no("现在不用弃牌"); if (!five(m.cs) || sum(m.cs) !== Math.floor(sum(me.res) / 2)) no("要正好弃一半"); if (!has(me.res, m.cs)) no("没有这么多");
    add(me.res, m.cs, -1); add(s.bank, m.cs); me.lost += sum(m.cs); s.discard = s.discard.filter(x => x !== p); say(s, p, { k: "discard", cs: m.cs }); if (!s.discard.length) toRobber(s); s.asks++; return;
  }
  if (m.type === "ANSWER") {
    const o = s.offer; if (!o || o.id !== m.id) return void no("这笔交易已经撤了"); if (p === o.by) no("等别人回话"); if (m.counter) { const c = m.counter; swapOk(c.give, c.want); if (!has(me.res, c.want)) no("你没有这么多"); o.ans[p] = { give: [...c.give], want: [...c.want] }; } else { if (m.yes && !has(me.res, o.want)) no("你没有这么多"); o.ans[p] = m.yes ? "yes" : "no"; } return;
  }
  if (p !== actor(s)) no("还没轮到你"); if (s.phase === "discard") no("等大家弃完牌"); s.asks++;
  const main = () => { if (s.phase !== "main") no(s.phase === "roll" ? "先掷骰子" : "现在不能这样做"); if (s.free) no("先把免费的路铺完"); };
  switch (m.type) {
    case "SETTLE": {
      if (!settleSpots(s, p).includes(m.v)) { if (s.phase !== "setup" && left(s, p).settle <= 0) no("村庄用完了，先升级一座"); no("这里不能盖村庄"); }
      if (s.phase === "setup") { s.builds.push({ v: m.v, by: p, city: false }); s.last = m.v; say(s, p, { k: "settle", v: m.v, free: true }); return; }
      main(); pay(s, p, COST.settle); s.builds.push({ v: m.v, by: p, city: false }); s.offer = null; say(s, p, { k: "settle", v: m.v }); checkRoads(s); checkWin(s); return;
    }
    case "ROAD": {
      if (!roadSpots(s, p).includes(m.e)) no(s.phase !== "setup" && left(s, p).road <= 0 ? "路用完了" : "这里不能铺路");
      if (s.phase === "setup") {
        s.roads[m.e] = p; say(s, p, { k: "road", e: m.e, free: true });
        if (s.step >= s.n) { const list = t.verts[s.last!].hs.flatMap(h => { const q = YIELD[s.board.hexes[h].t]; return q === null ? [] : [{ p, h, v: s.last!, r: q, n: 1 }]; }); gain(s, list); say(s, p, { k: "gain", list, start: true }); }
        s.last = null; s.step++; if (s.step === 2 * s.n) begin(s, s.first); else s.turn = (s.first + (s.step < s.n ? s.step : 2 * s.n - 1 - s.step)) % s.n; return;
      }
      const free = s.free > 0; if (free) { if (s.phase !== "main" && s.phase !== "roll") no("现在不能铺路"); s.free--; } else { main(); pay(s, p, COST.road); }
      s.roads[m.e] = p; s.offer = null; say(s, p, { k: "road", e: m.e, ...(free ? { free: true } : {}) }); if (s.free && !roadSpots(s, p).length) s.free = 0; checkRoads(s); checkWin(s); return;
    }
    case "CITY": { main(); if (!citySpots(s, p).includes(m.v)) no(left(s, p).city <= 0 ? "城市用完了" : "只能升级自己的村庄"); pay(s, p, COST.city); builtAt(s, m.v)!.city = true; s.offer = null; say(s, p, { k: "city", v: m.v }); checkWin(s); return; }
    case "BUY": { main(); if (!s.deck.length) no("发展牌卖完了"); pay(s, p, COST.dev); const k = s.deck.pop()!; me.dev.push({ k, t: s.tick }); s.offer = null; say(s, p, { k: "buy", card: k }); checkWin(s); return; }
    case "ROLL": {
      if (s.phase !== "roll") no("这回合已经掷过了"); if (s.free) no("先把免费的路铺完"); const d: [number, number] = [r(6) + 1, r(6) + 1], n = d[0] + d[1]; s.dice = d; s.rolls[n]++; say(s, p, { k: "roll", d }); s.phase = "main"; s.back = "main";
      if (n === 7) { s.discard = s.players.flatMap((q, i) => sum(q.res) > 7 ? [i] : []); if (s.discard.length) s.phase = "discard"; else toRobber(s); return; }
      const { list, short } = harvest(s, n); gain(s, list); say(s, p, { k: "gain", list, ...(short.length ? { short } : {}) }); return;
    }
    case "KNIGHT": { const back = s.phase; use(s, p, "knight"); s.back = back as "roll" | "main"; me.knights++; say(s, p, { k: "dev", card: "knight" }); if (me.knights >= 3 && s.army !== p && (s.army === null || me.knights > s.players[s.army].knights)) { const from = s.army; s.army = p; say(s, p, { k: "army", from, n: me.knights }); } toRobber(s); checkWin(s); return; }
    case "ROADS": { if (!roadSpots(s, p).length) no("没有能铺路的地方"); use(s, p, "roads"); s.free = Math.min(2, left(s, p).road); say(s, p, { k: "dev", card: "roads" }); return; }
    case "PLENTY": { if (!Array.isArray(m.r) || m.r.length !== 2 || !m.r.every(isRes)) no("选两张资源"); const w = zero(); for (const q of m.r) w[q]++; if (!has(s.bank, w)) no("银行没有这么多"); use(s, p, "plenty"); add(me.res, w); add(s.bank, w, -1); say(s, p, { k: "dev", card: "plenty", r: [...m.r] }); return; }
    case "MONO": { if (!isRes(m.r)) no("选一种资源"); use(s, p, "mono"); const take = s.players.map((q, i) => i === p ? 0 : q.res[m.r]); s.players.forEach((q, i) => { if (i !== p) { q.lost += q.res[m.r]; q.res[m.r] = 0; } }); me.res[m.r] += sum(take); me.stolen += sum(take); say(s, p, { k: "dev", card: "mono", r: [m.r], take }); return; }
    case "ROBBER": {
      if (s.phase !== "robber") no("现在不用移动强盗"); if (!Number.isInteger(m.h) || !s.board.hexes[m.h]) no("选一块地"); if (m.h === s.board.robber) no("强盗要换个地方"); const from = s.board.robber; s.board.robber = m.h; say(s, p, { k: "robber", h: m.h, from });
      s.victims = [...new Set(t.hv[m.h].flatMap(v => { const b = builtAt(s, v); return b && b.by !== p && b.by < s.n && sum(s.players[b.by].res) ? [b.by] : []; }))]; if (!s.victims.length) s.phase = s.back; else if (s.victims.length === 1) steal(s, p, s.victims[0], r); else s.phase = "steal"; return;
    }
    case "STEAL": if (s.phase !== "steal" || !s.victims.includes(m.p)) no("不能偷这个人"); steal(s, p, m.p, r); return;
    case "BANK": { main(); if (!isRes(m.give) || !isRes(m.get) || m.give === m.get) no("选两种不同的资源"); const k = rate(s, p, m.give); if (me.res[m.give] < k) no(`要 ${k} 张${RES[m.give]}才能换`); if (!s.bank[m.get]) no(`银行没有${RES[m.get]}了`); const give = zero(), get = zero(); give[m.give] = k; get[m.get] = 1; add(me.res, give, -1); add(s.bank, give); add(me.res, get); add(s.bank, get, -1); s.offer = null; say(s, p, { k: "bank", give, get }); return; }
    case "OFFER": { main(); if (s.pair !== null) no("副行动只能和银行换"); swapOk(m.give, m.want); if (!has(me.res, m.give)) no("你没有这么多"); s.offer = { id: ++s.offers, by: p, give: [...m.give], want: [...m.want], ans: Array(s.n).fill(null) }; say(s, p, { k: "offer", give: [...m.give], want: [...m.want] }); return; }
    case "DEAL": {
      main(); const o = s.offer; if (!o || o.id !== m.id) return void no("这笔交易已经撤了"); const a = o.ans[m.p]; if (!a || a === "no") return void no("对方还没答应"); const give = a === "yes" ? o.give : a.give, get = a === "yes" ? o.want : a.want, you = s.players[m.p];
      if (!has(me.res, give)) no("你没有这么多"); if (!has(you.res, get)) no("对方已经没有这么多了"); add(me.res, give, -1); add(you.res, give); add(you.res, get, -1); add(me.res, get); s.offer = null; say(s, p, { k: "trade", to: m.p, give: [...give], get: [...get] }); return;
    }
    case "CANCEL": s.offer = null; return;
    case "END": {
      main(); s.offer = null; if (s.pair === null && s.n > 4) { s.pair = (s.turn + 3) % s.n; s.played = false; s.tick++; say(s, s.pair, { k: "turn", pair: true }); checkWin(s); return; } begin(s, (s.turn + 1) % s.n); return;
    }
    default: no("没有这个操作");
  }
}
function steal(s: State, p: number, q: number, r: Rng) { const you = s.players[q], pool = you.res.flatMap((n, i) => Array(n).fill(i) as Res[]), x = pool[r(pool.length)]; you.res[x]--; you.lost++; s.players[p].res[x]++; s.players[p].stolen++; s.victims = []; s.phase = s.back; say(s, p, { k: "steal", to: q, r: x }); }
export interface Seat { cards: number; dev: number; knights: number; open: number; roads: number; left: ReturnType<typeof left> }
export interface View {
  board: Board; n: number; opts: Opts; me: number; phase: Phase; turn: number; pair: number | null; tick: number; round: number; step: number; last: number | null; first: number; asks: number; roads: Record<number, number>; builds: Build[]; bank: Five; deck: number; dice: State["dice"]; free: number; played: boolean;
  seats: Seat[]; res: Five | null; hand: { k: Dev; fresh: boolean }[]; discard: number[]; victims: number[]; offer: Offer | null; longest: number | null; army: number | null; win: number | null; news: News[]; seq: number; wait: number[];
  spots: { road: number[]; settle: number[]; city: number[] } | null; rates: number[] | null; end: { score: number[]; vp: number[]; got: Five[]; stolen: number[]; lost: number[]; rolls: number[] } | null;
}
export function viewFor(s: State, me: number): View {
  const on = me >= 0 && me < s.n, mine = on && s.win === null && waiting(s).includes(me), over = s.win !== null;
  const hide = (q: News): News => q.k === "steal" && me !== q.by && me !== q.to ? { ...q, r: undefined } : q.k === "buy" && me !== q.by ? { ...q, card: undefined } : q;
  return {
    board: s.board, n: s.n, opts: s.opts, me, phase: s.phase, turn: s.turn, pair: s.pair, tick: s.tick, round: s.round, step: s.step, last: s.last, first: s.first, asks: s.asks, roads: s.roads, builds: s.builds, bank: s.bank, deck: s.deck.length, dice: s.dice, free: s.free, played: s.played,
    seats: s.players.map((p, i) => ({ cards: sum(p.res), dev: p.dev.length, knights: p.knights, open: open(s, i), roads: s.len[i], left: left(s, i) })), res: on ? s.players[me].res : null, hand: on ? s.players[me].dev.map(d => ({ k: d.k, fresh: d.t === s.tick })) : [], discard: s.discard, victims: s.victims, offer: s.offer, longest: s.longest, army: s.army, win: s.win, news: s.news.map(hide), seq: s.seq, wait: waiting(s),
    spots: mine ? { road: roadSpots(s, me), settle: settleSpots(s, me), city: s.phase === "setup" ? [] : citySpots(s, me) } : null, rates: on ? ([0, 1, 2, 3, 4] as Res[]).map(r => rate(s, me, r)) : null,
    end: over ? { score: s.players.map((_, i) => score(s, i)), vp: s.players.map(p => p.dev.filter(d => d.k === "vp").length), got: s.players.map(p => p.got), stolen: s.players.map(p => p.stolen), lost: s.players.map(p => p.lost), rolls: s.rolls } : null,
  };
}
