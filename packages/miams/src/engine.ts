import { card, CARDS } from "./cards.ts";
import { SHEETS, type Bonus } from "./sheets.ts";

export { card, CARDS } from "./cards.ts";
export { SHEETS } from "./sheets.ts";

export const FRUITS = ["orange", "watermelon", "kiwi", "strawberry", "blackberry"] as const;
export type Fruit = (typeof FRUITS)[number];
export type Face = Fruit | "cross" | "wild";
export const FRUIT_NAME: Record<Face, string> = { orange: "橙子", watermelon: "西瓜", kiwi: "猕猴桃", strawberry: "草莓", blackberry: "黑莓", cross: "叉", wild: "棉花糖" };
/** 行序和记分纸一致：两连、三连、三加二、四连、五色、五连。 */
export const ROWS = [
  { name: "两连串", need: [2], text: "2 个一样" }, { name: "三连串", need: [3], text: "3 个一样" }, { name: "三加二串", need: [3, 2], text: "3 个一样加 2 个一样" },
  { name: "四连串", need: [4], text: "4 个一样" }, { name: "五色串", need: [1, 1, 1, 1, 1], text: "5 种水果各 1 个" }, { name: "五连串", need: [5], text: "5 个一样" },
];
export const PRICES = [3, 3, 2, 1, 0];
export const HEART_MAX = 50, TOKEN_SUPPLY = 12, BLIND = 3;
export const LEVELS = [{ name: "尝一口", cross: 0 }, { name: "吃午饭", cross: 2 }, { name: "饿坏了", cross: 4 }];
export const ARTHUR = "亚瑟";
/** 亚瑟的红骰点数对应哪一行。 */
export const ARTHUR_ROW: Record<Fruit | "wild", number> = { orange: 0, strawberry: 1, blackberry: 2, kiwi: 3, watermelon: 4, wild: 5 };

/** 0 空格，1 叉，2 圈 */
export type Mark = 0 | 1 | 2;
export interface Owned { id: number; /** 刚从市场买来，下个自己的回合才生效 */ fresh?: boolean }
export interface Player {
  sheet: number; marks: Mark[][]; caught: boolean[]; first: boolean;
  hearts: number; stars: number; red: number; reroll: number; cards: Owned[];
  /** 还欠着没划的叉。row 有值表示只能划这一行。 */
  pend: { row: number | null }[];
  stat: { skewers: number; best: number; crosses: number; bought: number };
}
export interface Die { id: number; red?: boolean; face: Face }
export interface Fxe { t: string; p: number; [k: string]: unknown }
export interface Options { sameSheet: boolean }
export interface State {
  n: number; opts: Options; solo: null | { level: number };
  players: Player[]; deck: number[]; deckLeft: number; market: (number | null)[]; discard: number[];
  start: number; actor: number; round: number; phase: "start" | "roll" | "finish" | "over";
  dice: Die[]; /** 这回合额外添的水果 */ extra: { id: string; face: Face }[]; /** 已经定下来当什么的水果 */ fixed: Record<string, Fruit>;
  used: number; /** 用标记换来的重掷次数 */ paid: number; rolls: number; bought: boolean;
  /** 有人到 50 颗心，打完这一轮就结束 */ last: boolean; winners: number[];
  events: Fxe[]; log: { p: number; r: number; text: string }[];
}
export type Assign = Record<string, Fruit>;
export type Move =
  | { type: "ROLL"; red?: boolean } | { type: "REROLL"; dice: number[] } | { type: "STAR_REROLL" } | { type: "BUY_RED" }
  | { type: "USE"; card: number; assign?: Assign; pick?: number }
  | { type: "SCORE"; rows: number[]; assign?: Assign } | { type: "CATCH"; slot: number; assign?: Assign } | { type: "NOTHING"; assign?: Assign }
  | { type: "CROSS"; row: number; col: number } | { type: "BUY"; slot: number } | { type: "DONE" } | { type: "ARTHUR" };
type Rnd = (n: number) => number;
const fail = (m: string): never => { throw Error(m); };

export const has = (p: Player, id: number) => p.cards.some(c => c.id === id && !c.fresh);
const shuffle = <T>(list: T[], rnd: Rnd) => { for (let i = list.length - 1; i > 0; i--) { const j = rnd(i + 1); [list[i], list[j]] = [list[j], list[i]]; } return list; };
const cellOf = (p: Player, r: number, c: number) => SHEETS[p.sheet][r].cells[c];
/** 这一行下一个要用的格子；6 个普通格都满了就是 6（末格）。 */
export const nextCol = (p: Player, r: number) => { const i = p.marks[r].indexOf(0); return i < 0 ? 6 : i; };
export const openRows = (p: Player) => ROWS.map((_, r) => r).filter(r => p.marks[r].includes(0));
export const isArthur = (s: State, i: number) => !!s.solo && i === 1;
export const total = (p: Player) => p.hearts + p.stars;

export function setup(n: number, opts: Options, rnd: Rnd, start = 0, solo: number | null = null): State {
  if (n < 2 || n > 5 || solo !== null && n !== 2) fail("需要 1–5 名玩家");
  const sheets = shuffle([0, 1, 2, 3, 4, 5], rnd), deck = shuffle(CARDS.map(c => c.id), rnd);
  const players = Array.from({ length: n }, (_, i): Player => { const sheet = opts.sameSheet ? sheets[0] : sheets[i]; return { sheet, marks: SHEETS[sheet].map(r => r.cells.map(c => c.crossed ? 1 : 0)), caught: [false, false, false], first: false, hearts: 0, stars: 0, red: 0, reroll: 0, cards: [], pend: [], stat: { skewers: 0, best: 0, crosses: 0, bought: 0 } }; });
  if (solo !== null) {
    // 难度：亚瑟每行先划掉最前面的几个空格，不拿奖励；首列因此划满的，首列奖励也算没有了
    const a = players[1]; for (const row of a.marks) for (let k = 0; k < LEVELS[solo].cross; k++) { const i = row.indexOf(0); if (i >= 0) row[i] = 1; }
    if (a.marks.every(r => r[0])) a.first = true;
  }
  const market = deck.splice(0, 5);
  const s: State = { n, opts: { sameSheet: !!opts.sameSheet }, solo: solo === null ? null : { level: solo }, players, deck, deckLeft: deck.length, market, discard: [], start: solo === null ? start : 1, actor: solo === null ? start : 1, round: 1, phase: "start", dice: [], extra: [], fixed: {}, used: 0, paid: 0, rolls: 0, bought: false, last: false, winners: [], events: [], log: [] };
  s.events = [{ t: "deal", p: -1 }, { t: "turn", p: s.actor }]; return s;
}

/* ── 骰子和水果 ── */
export interface Unit { id: string; die: number | null; red?: boolean; face: Face; /** 能当哪些水果 */ can: Fruit[]; fixed?: boolean }
/** 桌面上所有的骰面和额外水果。 */
export function units(s: State): Unit[] {
  const p = s.players[s.actor], out: Unit[] = [];
  if (s.phase === "start" || isArthur(s, s.actor)) return out;
  const add = (id: string, die: number | null, face: Face, red?: boolean) => {
    let can: Fruit[] = face === "cross" ? [] : face === "wild" ? [...FRUITS] : [face]; const fixed = s.fixed[id];
    if (face === "watermelon" && has(p, 3)) can.push("strawberry"); if (can.includes("strawberry") && face !== "wild" && has(p, 4)) can.push("kiwi");
    if (fixed) can = [fixed]; out.push({ id, die, face, can, ...(red ? { red } : {}), ...(fixed ? { fixed: true } : {}) });
  };
  for (const d of s.dice) { add("d" + d.id, d.id, d.face, d.red); if (d.red && has(p, 12)) add("d" + d.id + "b", d.id, d.face, true); }
  if (has(p, 1)) add("w", null, "watermelon"); if (has(p, 2)) add("o", null, "orange");
  for (const x of s.extra) add(x.id, null, x.face); return out;
}
type Counts = number[];
interface Way { counts: Counts; assign: Assign }
/** 所有可能的水果组合：同样的数量只留变动最少的一种。 */
export function ways(list: Unit[]): Way[] {
  let now = new Map<string, Way>([["0,0,0,0,0", { counts: [0, 0, 0, 0, 0], assign: {} }]]);
  // 能变的少的先放，变动少的分法先占住位置
  for (const u of [...list].filter(u => u.can.length).sort((a, b) => a.can.length - b.can.length)) {
    const next = new Map<string, Way>();
    for (const w of now.values()) for (const f of u.can) { const counts = [...w.counts]; counts[FRUITS.indexOf(f)]++; const key = counts.join(); if (!next.has(key)) next.set(key, { counts, assign: { ...w.assign, [u.id]: f } }); }
    now = next;
  }
  return [...now.values()];
}
/** 这些水果够不够同时串出这几串，每个水果只用一次。 */
export function feasible(counts: Counts, rows: number[]): boolean {
  if (!rows.length) return true; const [r, ...rest] = [...rows].sort((a, b) => b - a), need = ROWS[r].need;
  if (r === 4) return counts.every(c => c > 0) && feasible(counts.map(c => c - 1), rest);
  for (let a = 0; a < 5; a++) {
    if (counts[a] < need[0]) continue; const left = [...counts]; left[a] -= need[0];
    if (need.length === 1) { if (feasible(left, rest)) return true; continue; }
    for (let b = 0; b < 5; b++) if (b !== a && left[b] >= need[1]) { const two = [...left]; two[b] -= need[1]; if (feasible(two, rest)) return true; }
  }
  return false;
}
/** 挑出每一串用的是哪几个水果，给画面用。 */
export function picks(list: Unit[], assign: Assign, rows: number[]): string[][] | null {
  const pool = FRUITS.map(f => list.filter(u => (assign[u.id] ?? u.face) === f && u.can.length).map(u => u.id)), order = rows.map((r, i) => ({ r, i })).sort((a, b) => b.r - a.r), out: string[][] = rows.map(() => []);
  const go = (k: number): boolean => {
    if (k === order.length) return true; const { r, i } = order[k], need = ROWS[r].need;
    if (r === 4) { if (pool.some(x => !x.length)) return false; const got = pool.map(x => x.shift()!); out[i] = got; if (go(k + 1)) return true; pool.forEach((x, j) => x.unshift(got[j])); return false; }
    for (let a = 0; a < 5; a++) {
      if (pool[a].length < need[0]) continue; const one = pool[a].splice(0, need[0]);
      if (need.length === 1) { out[i] = one; if (go(k + 1)) return true; }
      else for (let b = 0; b < 5; b++) if (b !== a && pool[b].length >= need[1]) { const two = pool[b].splice(0, need[1]); out[i] = [...one, ...two]; if (go(k + 1)) return true; pool[b].unshift(...two); }
      pool[a].unshift(...one);
    }
    return false;
  };
  return go(0) ? out : null;
}
/** 黄牌会给多少：[爱心, 星] */
export function yellow(p: Player, counts: Counts): [number, number] {
  const k = has(p, 15) ? 2 : 1, [o, , w, , b] = counts;
  return [((has(p, 37) ? w : 0) + (has(p, 38) ? b : 0)) * k, ((has(p, 39) ? o : 0) + (has(p, 40) ? b : 0) + (has(p, 41) && counts.some(c => c >= 6) ? 10 : 0)) * k];
}
/** 选好要串哪几串以后，替玩家安排棉花糖和能变的水果：先保证串得出，再让黄牌拿得最多。 */
export function arrange(s: State, rows: number[], list = ways(units(s))): Way | null {
  const p = s.players[s.actor]; let best: Way | null = null, top = -1;
  for (const w of list) { if (!feasible(w.counts, rows)) continue; const [h, x] = yellow(p, w.counts), v = h + x; if (v > top) { top = v; best = w; } }
  return best;
}
/** 已选 chosen 之后，还能再加哪几行。 */
export function choices(s: State, chosen: number[] = [], list = ways(units(s))): number[] {
  if (s.phase !== "roll" || chosen.length && !has(s.players[s.actor], 9)) return [];
  return ROWS.map((_, r) => r).filter(r => list.some(w => feasible(w.counts, [...chosen, r])));
}
const checkAssign = (list: Unit[], assign: Assign | undefined): Counts => {
  const counts = [0, 0, 0, 0, 0];
  for (const u of list) { if (!u.can.length) continue; const f = assign?.[u.id] ?? (u.face === "wild" ? u.can[0] : u.fixed ? u.can[0] : u.face as Fruit); if (!u.can.includes(f)) fail("这个水果不能这样变"); counts[FRUITS.indexOf(f)]++; }
  return counts;
};
export const crossesOf = (s: State) => s.dice.filter(d => d.face === "cross").length;

/* ── 重掷次数、价钱、爱心 ── */
const base = (p: Player) => Math.max(0, 1 + (has(p, 21) ? 1 : 0) - (has(p, 18) ? 1 : 0));
/** 不用花标记的重掷还剩几次。 */
export const freeLeft = (s: State) => Math.max(0, base(s.players[s.actor]) + s.paid - s.used);
export const redTokens = (p: Player) => p.red + (has(p, 10) ? p.reroll : 0);
export const rerollTokens = (p: Player) => p.reroll + (has(p, 10) ? p.red : 0);
export const canReroll = (s: State) => s.phase === "roll" && (freeLeft(s) > 0 || rerollTokens(s.players[s.actor]) > 0);
/** slot 0–4 是市场从上到下，5 是牌堆盲抽。买不了返回 null。 */
export function price(s: State, seat: number, slot: number): number | null {
  const p = s.players[seat], off = has(p, 8) ? 1 : 0;
  if (slot === 5) return s.deckLeft ? BLIND - off : null; const id = s.market[slot]; if (!id) return null;
  if (card(id).kind === "yellow" && has(p, 22) || card(id).kind === "pink" && has(p, 23)) return 0; return Math.max(0, PRICES[slot] - off);
}
export const times = (p: Player, col: number) => (has(p, 17) ? 2 : 1) * (has(p, 18) ? 2 : 1) * (col < 2 && has(p, 19) ? 2 : 1) * (col === 6 && has(p, 20) ? 2 : 1);
/** 依次串这几行会得多少爱心（按各自下一格算）。 */
export function worth(p: Player, rows: number[]) {
  const col = ROWS.map((_, r) => nextCol(p, r)), marks = p.marks.map(r => [...r]);
  return rows.map(r => { const c = col[r], hearts = (c === 6 ? SHEETS[p.sheet][r].repeat : cellOf(p, r, c).hearts) * times(p, c), bonus = c === 6 ? null : cellOf(p, r, c).bonus; if (c < 6) { marks[r][c] = 2; const i = marks[r].indexOf(0); col[r] = i < 0 ? 6 : i; } return { row: r, col: c, hearts, bonus }; });
}

const say = (s: State, p: number, text: string) => { s.log.push({ p, r: s.round, text }); if (s.log.length > 90) s.log.shift(); };
function gainHearts(s: State, i: number, n: number, why: string) {
  if (n <= 0) return; const p = s.players[i], sum = p.hearts + n, over = Math.max(0, sum - HEART_MAX), before = p.hearts; p.hearts = Math.min(HEART_MAX, sum);
  s.events.push({ t: "hearts", p: i, n: p.hearts - before, why });
  if (over) { p.stars += over; s.events.push({ t: "stars", p: i, n: over, why: "over" }); say(s, i, `爱心满了，多出的 ${over} 颗换成星`); }
  if (p.hearts === HEART_MAX && before < HEART_MAX) { s.last = true; s.events.push({ t: "fifty", p: i }); say(s, i, "集满 50 颗爱心，打完这一轮就结束"); }
}
function gainStars(s: State, i: number, n: number, why: string) { if (n > 0) { s.players[i].stars += n; s.events.push({ t: "stars", p: i, n, why }); } }
/** 标记总共各 12 枚，拿完就没有了。 */
function gainToken(s: State, i: number, k: "red" | "reroll", n: number) {
  const left = TOKEN_SUPPLY - s.players.reduce((a, p) => a + p[k], 0), got = Math.min(n, Math.max(0, left)); s.players[i][k] += got;
  if (got) s.events.push({ t: "token", p: i, k, n: got }); if (got < n) say(s, i, `${k === "red" ? "红骰" : "重掷"}标记被拿光了，少拿 ${n - got} 枚`);
}
function spend(s: State, i: number, k: "red" | "reroll") {
  const p = s.players[i], other = k === "red" ? "reroll" : "red", from = p[k] ? k : has(p, 10) && p[other] ? other : fail(k === "red" ? "没有红骰标记" : "没有重掷次数了"); p[from]--; s.events.push({ t: "token", p: i, k: from, n: -1 });
}
function sheetBonus(s: State, i: number, b: Bonus | null) {
  if (!b) return; const p = s.players[i], k = has(p, 13) ? 2 : 1;
  if (b === "s" || b === "S") { gainStars(s, i, (b === "S" ? 3 : 1) * k, "sheet"); return; }
  if (isArthur(s, i)) { p.pend.push({ row: null }); s.events.push({ t: "swap", p: i }); return; } // 亚瑟的标记马上换成一个叉
  gainToken(s, i, b === "r" ? "red" : "reroll", k);
}
function mark(s: State, i: number, r: number, c: number, m: 1 | 2) {
  const p = s.players[i]; p.marks[r][c] = m; if (m === 1) { p.stat.crosses++; s.events.push({ t: "cross", p: i, row: r, col: c }); }
  sheetBonus(s, i, cellOf(p, r, c).bonus); if (m === 1 && has(p, 5)) gainStars(s, i, 1, "card5");
  if (!p.first && p.marks.every(x => x[0])) { p.first = true; s.events.push({ t: "first", p: i }); say(s, i, "第一列全部标满"); gainStars(s, i, 3 * (has(p, 13) ? 2 : 1), "first"); }
}
/** 亚瑟划叉：没满的行里挑标记最少的，一样多取最上面的。 */
export const arthurRow = (p: Player) => openRows(p).sort((a, b) => p.marks[a].filter(Boolean).length - p.marks[b].filter(Boolean).length || a - b)[0];
/** 不用选的叉直接划掉：没格子的作废，指定行的划最前面，亚瑟照规则划。 */
function settle(s: State, i: number) {
  const p = s.players[i];
  for (let guard = 0; p.pend.length && guard < 200; guard++) {
    const open = openRows(p); if (!open.length) { p.pend = []; return; }
    if (isArthur(s, i)) { p.pend.shift(); const r = arthurRow(p); mark(s, i, r, nextCol(p, r), 1); continue; }
    const at = p.pend.findIndex(x => x.row !== null && (!open.includes(x.row) || !has(p, 11))); if (at < 0) return;
    const [{ row }] = p.pend.splice(at, 1); if (open.includes(row!)) mark(s, i, row!, nextCol(p, row!), 1);
  }
}
const owe = (s: State, i: number, n: number, row: number | null = null) => { for (let k = 0; k < n; k++) s.players[i].pend.push({ row }); };

function begin(s: State) {
  const p = s.players[s.actor]; for (const c of p.cards) delete c.fresh;
  s.phase = "start"; s.dice = []; s.extra = []; s.fixed = {}; s.used = s.paid = s.rolls = 0; s.bought = false; s.events.push({ t: "turn", p: s.actor });
}
/** 都处理完就换人；一轮走完而且有人到过 50 颗心，就结束。 */
function flow(s: State) {
  if (s.phase !== "finish" || !s.bought || s.players.some(p => p.pend.length)) return;
  s.actor = (s.actor + 1) % s.n;
  if (s.actor === s.start) {
    if (s.last) {
      const best = Math.max(...s.players.map(total)); s.phase = "over"; s.dice = []; s.extra = []; s.winners = s.players.flatMap((p, i) => total(p) === best ? [i] : []);
      if (s.solo && s.winners.length > 1) s.winners = [1]; // 单人要比亚瑟高才算赢
      s.events.push({ t: "over", p: -1 }); return;
    }
    s.round++;
  }
  begin(s);
}
const roll = (red: boolean, rnd: Rnd): Face => { const i = rnd(6); return i < 5 ? FRUITS[i] : red ? "wild" : "cross"; };

/** 现在要等谁操作。 */
export function waiting(s: State): number[] {
  if (s.phase === "over") return []; const out = s.players.flatMap((p, i) => p.pend.length ? [i] : []);
  if (!out.includes(s.actor) && !(s.phase === "finish" && s.bought)) out.unshift(s.actor); return out;
}
/** 能不能用这张粉牌；不能就说明原因。 */
export function whyNot(s: State, seat: number, id: number): string | null {
  const p = s.players[seat]; if (seat !== s.actor || card(id).kind !== "pink") return "现在用不了"; if (!has(p, id)) return "刚买的牌下回合才能用";
  if (p.pend.length) return "先把叉划完"; if (s.phase === "finish") return "串完了，下回合再用"; if (s.phase === "over") return "已经结束了";
  if ([26, 27, 28, 29, 32, 33].includes(id) && s.phase !== "roll") return "掷完骰子才能用";
  if (id === 25 && !s.deckLeft) return "牌堆空了"; if (id === 33 && !crossesOf(s)) return "没有掷出叉"; if ((id === 34 || id === 35) && !openRows(p).length) return "记分纸已经满了";
  if (id === 36 && !s.discard.length) return "弃牌堆里没有粉牌";
  if (id === 27 && !units(s).some(u => u.can.includes("kiwi"))) return "面前没有猕猴桃"; if (id === 28 && !units(s).some(u => u.can.includes("orange"))) return "面前没有橙子"; if (id === 26 && !units(s).some(u => u.can.length)) return "面前没有水果";
  return null;
}
/** 26、27、28 现在用能拿多少，以及哪些棉花糖要因此定下来。 */
export function pinkGain(s: State, id: number, assign?: Assign): { n: number; lock: Assign } {
  const list = units(s), lock: Assign = {};
  if (id === 26) {
    const best = assign ? null : ways(list).sort((a, b) => b.counts.filter(Boolean).length - a.counts.filter(Boolean).length)[0], as = assign ?? best!.assign, seen = new Set<Fruit>();
    checkAssign(list, as); for (const u of [...list].filter(u => u.can.length).sort((a, b) => a.can.length - b.can.length)) { const f = as[u.id] ?? u.can[0]; if (!seen.has(f)) { seen.add(f); if (u.can.length > 1) lock[u.id] = f; } }
    return { n: seen.size * 2, lock };
  }
  const f: Fruit = id === 27 ? "kiwi" : "orange"; let n = 0; if (assign) checkAssign(list, assign);
  for (const u of list) if (assign ? (assign[u.id] ?? (u.can.includes(u.face as Fruit) ? u.face : u.can[0])) === f && u.can.length : u.can.includes(f)) { n++; if (u.can.length > 1) lock[u.id] = f; }
  return { n: n * (id === 27 ? 2 : 3), lock };
}

export function apply(s: State, seat: number, m: Move, rnd: Rnd) {
  const p = s.players[seat] ?? fail("你不在这一局里"); if (s.phase === "over") fail("这一局已经结束了");
  if (!m || typeof m !== "object") fail("请求格式错误");
  if (m.type === "CROSS") {
    if (!p.pend.length) fail("现在没有叉要划"); const { row, col } = m; if (![0, 1, 2, 3, 4, 5].includes(row) || ![0, 1, 2, 3, 4, 5].includes(col)) fail("没有这个格子");
    if (p.marks[row][col]) fail("这格已经标过了"); if (!has(p, 11) && col !== nextCol(p, row)) fail("要从最前面的空格划起");
    const at = p.pend.findIndex(x => x.row === row), use = at >= 0 ? at : p.pend.findIndex(x => x.row === null); if (use < 0) fail("这一行这次不能划");
    s.events = []; p.pend.splice(use, 1); mark(s, seat, row, col, 1); say(s, seat, `在${ROWS[row].name}划了 1 个叉`); settle(s, seat); flow(s); return;
  }
  if (seat !== s.actor) fail("还没轮到你"); if (p.pend.length) fail("先把叉划完");
  const start = s.phase === "start", rolling = s.phase === "roll";
  if (m.type === "ARTHUR") {
    if (!isArthur(s, seat) || !start) fail("现在不能这样做"); s.events = []; const face = roll(true, rnd) as Fruit | "wild", r = ARTHUR_ROW[face], c = nextCol(p, r), hearts = c === 6 ? SHEETS[p.sheet][r].repeat : cellOf(p, r, c).hearts;
    s.dice = [{ id: 0, red: true, face }]; s.events.push({ t: "arthur", p: seat, face, row: r }, { t: "skewer", p: seat, row: r, col: c, hearts, units: [] }); p.stat.skewers++; p.stat.best = Math.max(p.stat.best, hearts);
    if (c < 6) mark(s, seat, r, c, 2); gainHearts(s, seat, hearts, "skewer"); say(s, seat, `掷出${FRUIT_NAME[face]}，串${ROWS[r].name}，得 ${hearts} 颗心`); settle(s, seat);
    owe(s, 0, has(s.players[0], 14) ? 2 : 1); settle(s, 0); s.phase = "finish"; s.bought = true; flow(s); return;
  }
  if (isArthur(s, seat)) fail("亚瑟自己会走");
  switch (m.type) {
    case "ROLL": {
      if (!start) fail("这回合已经掷过了"); if (m.red && !redTokens(p)) fail("没有红骰标记"); s.events = []; if (m.red) spend(s, seat, "red");
      s.dice = Array.from({ length: has(p, 17) ? 4 : 5 }, (_, id): Die => ({ id, face: roll(false, rnd) })); if (m.red) s.dice.push({ id: 5, red: true, face: roll(true, rnd) });
      s.phase = "roll"; s.rolls = 1; s.events.push({ t: "roll", p: seat, dice: s.dice.map(d => d.id), first: true }); return;
    }
    case "REROLL": {
      if (!rolling) fail("先掷骰子"); const ids = [...new Set(Array.isArray(m.dice) ? m.dice : [])]; if (!ids.length || ids.some(x => !s.dice.some(d => d.id === x))) fail("先点要重掷的骰子");
      if (!canReroll(s)) fail("没有重掷次数了"); s.events = []; if (!freeLeft(s)) { spend(s, seat, "reroll"); s.paid += has(p, 24) ? 2 : 1; } s.used++; again(s, seat, ids, rnd); return;
    }
    case "STAR_REROLL": {
      if (!has(p, 6)) fail("你没有这张牌"); if (!rolling) fail("先掷骰子"); const ids = s.dice.filter(d => d.face === "cross").map(d => d.id); if (!ids.length) fail("没有掷出叉"); if (p.stars < 1) fail("星不够");
      s.events = []; p.stars--; s.events.push({ t: "stars", p: seat, n: -1, why: "pay" }); say(s, seat, `付 1 颗星，重掷 ${ids.length} 个叉`); again(s, seat, ids, rnd); return;
    }
    case "BUY_RED": {
      if (!has(p, 7)) fail("你没有这张牌"); if (!start && !rolling) fail("串完了，下回合再换"); if (p.stars < 2) fail("星不够"); if (s.players.reduce((a, x) => a + x.red, 0) >= TOKEN_SUPPLY) fail("红骰标记被拿光了");
      s.events = []; p.stars -= 2; s.events.push({ t: "stars", p: seat, n: -2, why: "pay" }); gainToken(s, seat, "red", 1); say(s, seat, "付 2 颗星，换 1 枚红骰标记"); return;
    }
    case "USE": use(s, seat, m); return;
    case "SCORE": case "CATCH": case "NOTHING": {
      if (!rolling) fail(start ? "先掷骰子" : "这回合已经串过了"); const list = units(s), all = ways(list), can = choices(s, [], all); let counts: Counts;
      if (m.type === "SCORE") {
        const rows = m.rows; if (!Array.isArray(rows) || !rows.length || rows.length > 6 || rows.some(r => !ROWS[r])) fail("先选要串哪一行"); if (rows.length > 1 && !has(p, 9)) fail("一回合只能串一串");
        const assign = m.assign ?? arrange(s, rows, all)?.assign ?? fail("这些水果串不出来"); counts = checkAssign(list, assign); const used = feasible(counts, rows) ? picks(list, assign, rows) : null; if (!used) fail("这些水果串不出来");
        s.events = [];
        rows.forEach((r, k) => {
          const c = nextCol(p, r), hearts = (c === 6 ? SHEETS[p.sheet][r].repeat : cellOf(p, r, c).hearts) * times(p, c), faces = used![k].map(id => assign[id] ?? list.find(u => u.id === id)!.face);
          s.events.push({ t: "skewer", p: seat, row: r, col: c, hearts, times: times(p, c), units: used![k], faces }); p.stat.skewers++; p.stat.best = Math.max(p.stat.best, hearts); say(s, seat, `串了${ROWS[r].name}，得 ${hearts} 颗心`);
          if (c < 6) mark(s, seat, r, c, 2); gainHearts(s, seat, hearts, "skewer");
        });
      } else {
        if (can.length) fail("有能串的，先串水果"); counts = checkAssign(list, m.assign ?? arrange(s, [], all)?.assign);
        if (m.type === "NOTHING") { if (p.caught.includes(false)) fail("挑一个安慰奖"); s.events = [{ t: "nothing", p: seat }]; say(s, seat, "什么也没串成"); }
        else { if (![0, 1, 2].includes(m.slot) || p.caught[m.slot]) fail("这个安慰奖拿过了"); s.events = [{ t: "catch", p: seat, slot: m.slot }]; p.caught[m.slot] = true; sheetBonus(s, seat, (["s", "r", "o"] as const)[m.slot]); say(s, seat, `没串成，拿安慰奖：${["1 颗星", "红骰标记", "重掷标记"][m.slot]}`); }
      }
      endScore(s, seat, counts); return;
    }
    case "BUY": {
      if (s.phase !== "finish" || s.bought) fail("串完水果才能买牌"); const cost = price(s, seat, m.slot) ?? fail("这里没有牌"); if (p.stars < cost) fail("星不够");
      s.events = []; p.stars -= cost; if (cost) s.events.push({ t: "stars", p: seat, n: -cost, why: "pay" }); let id: number;
      if (m.slot === 5) { id = s.deck.shift()!; s.deckLeft = s.deck.length; }
      else { id = s.market[m.slot]!; for (let k = m.slot; k > 0; k--) s.market[k] = s.market[k - 1]; s.market[0] = s.deck.shift() ?? null; s.deckLeft = s.deck.length; }
      p.cards.push({ id, fresh: true }); p.stat.bought++; s.bought = true; s.events.push({ t: "buy", p: seat, id, slot: m.slot, cost }); say(s, seat, `${m.slot === 5 ? "盲抽到" : "买了"}「${card(id).name}」，${cost ? `花 ${cost} 颗星` : "没花星"}`); flow(s); return;
    }
    case "DONE": if (s.phase !== "finish" || s.bought) fail(s.phase === "finish" ? "已经结束了" : "先串水果"); s.events = [{ t: "done", p: seat }]; s.bought = true; flow(s); return;
    default: fail("不认识的操作");
  }
}
function again(s: State, seat: number, ids: number[], rnd: Rnd) {
  for (const d of s.dice) if (ids.includes(d.id)) { d.face = roll(!!d.red, rnd); delete s.fixed["d" + d.id]; delete s.fixed["d" + d.id + "b"]; }
  s.rolls++; s.events.push({ t: "roll", p: seat, dice: ids });
}
function use(s: State, seat: number, m: { card: number; assign?: Assign; pick?: number }) {
  const p = s.players[seat], id = m.card; if (!p.cards.some(c => c.id === id)) fail("你没有这张牌"); const why = whyNot(s, seat, id); if (why) fail(why);
  if (id === 36 && !s.discard.includes(m.pick!)) fail("挑一张弃掉的粉牌"); const gain = [26, 27, 28].includes(id) ? pinkGain(s, id, m.assign) : null; if (gain && !gain.n) fail("现在用拿不到东西");
  s.events = [{ t: "use", p: seat, id }]; p.cards = p.cards.filter(c => c.id !== id); s.discard.push(id); say(s, seat, `用了「${card(id).name}」`);
  if (has(p, 16)) gainStars(s, seat, 3, "card16");
  if (gain) { Object.assign(s.fixed, gain.lock); if (id === 27) gainStars(s, seat, gain.n, "card"); else gainHearts(s, seat, gain.n, "card"); }
  switch (id) {
    case 25: for (let k = 0; k < 2 && s.deck.length; k++) { const got = s.deck.shift()!; p.cards.push({ id: got }); s.events.push({ t: "draw", p: seat, id: got }); say(s, seat, `抽到「${card(got).name}」`); } s.deckLeft = s.deck.length; break;
    case 29: s.extra.push(...(["strawberry", "blackberry", "watermelon"] as const).map((face, k) => ({ id: `x${s.extra.length + k}`, face }))); s.events.push({ t: "extra", p: seat, n: 3 }); break;
    case 30: gainToken(s, seat, "red", 2); break;
    case 31: gainToken(s, seat, "reroll", 3); break;
    case 32: s.extra.push({ id: `x${s.extra.length}`, face: "wild" }); s.events.push({ t: "extra", p: seat, n: 1 }); break;
    case 33: { const ids = s.dice.filter(d => d.face === "cross").map(d => { d.face = "wild"; return d.id; }); s.events.push({ t: "sweeten", p: seat, dice: ids }); break; }
    case 34: owe(s, seat, 3); settle(s, seat); break;
    case 35: for (const r of openRows(p)) owe(s, seat, 1, r); settle(s, seat); break;
    case 36: s.discard = s.discard.filter(x => x !== m.pick); p.cards.push({ id: m.pick! }); s.events.push({ t: "draw", p: seat, id: m.pick, from: "discard" }); break;
  }
}
/** 串完：黄牌依次触发，叉分给对手，然后可以买牌。 */
function endScore(s: State, seat: number, counts: Counts) {
  const p = s.players[seat], twice = has(p, 15) ? 2 : 1, [o, , w, , b] = counts;
  for (const { id } of p.cards.filter(c => !c.fresh && card(c.id).kind === "yellow").sort((x, y) => x.id - y.id)) for (let k = 0; k < twice; k++) {
    const n = id === 37 ? w : id === 38 || id === 40 ? b : id === 39 ? o : id === 41 ? counts.some(c => c >= 6) ? 10 : 0 : 1; if (!n) continue;
    s.events.push({ t: "yellow", p: seat, id }); if (id === 42) owe(s, seat, 1); else { say(s, seat, `「${card(id).name}」得 ${n} 颗${id < 39 ? "心" : "星"}`); if (id < 39) gainHearts(s, seat, n, "yellow"); else gainStars(s, seat, n, "yellow"); }
  }
  s.phase = "finish"; settle(s, seat); const x = crossesOf(s); if (!x) return; s.events.push({ t: "give", p: seat, n: x });
  // 单人时亚瑟自己划；多人时每个对手各划各的
  for (let i = 0; i < s.n; i++) if (i !== seat) { owe(s, i, x * (has(s.players[i], 14) ? 2 : 1)); settle(s, i); }
}
/** 名次：总分高的在前，同分并列。 */
export const ranking = (s: State) => s.players.map((_, i) => i).sort((a, b) => total(s.players[b]) - total(s.players[a]) || Number(s.winners.includes(b)) - Number(s.winners.includes(a)) || a - b);
/** 牌堆顺序不能让任何人看到。 */
export function viewFor(s: State): State { return { ...s, deck: [] }; }
