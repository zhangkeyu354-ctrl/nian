import { BAN_COL, BAN_NUM, COLNAME, families, family, familyOf, FIELDS, INFO, parts, PUZZLES, RECIPES, RIVERS, SEATS, TASKS, TEN, TOWN, type Aid, type AnyRecipe, type Card, type Col, type Color, type Eid, type Family, type FieldId, type Level, type Perk, type Recipe, type RiverRecipe, type Seatcol, type Stage, type TaskKind } from "./data.ts";
export * from "./data.ts";
import { hexLeft, improve, keepWhy, keptAt, taleFamilies, tipOn, tipWhy, GOLEMS, type Hex, type Improve, type Mark, type Tale, type Tip } from "./story.ts";
export * from "./story.ts";

export type Rng = (n: number) => number;
export type StarSrc = "j1" | "j2" | "nine" | "r159" | "lap4" | "abil" | "river" | "dragon";
/** 场上一格。face 是盖着当稀有牌；lr 是双色牌左右两边各是什么颜色；under 是压在下面的骷髅，最后一张在最上面 */
export interface Cell { card: Card | null; camp?: true; face?: true; lr?: [Col, Col]; under: Card[] }
export interface Row { cells: Cell[]; sleep: Eid[]; fields: FieldId[]; /** 第几圈，从 1 数 */ lap: number; closed: boolean; /** 营地奖励牌放在第几格，后面只看通用规则 */ camp: number }
export interface Awake { e: Eid; jewel?: AnyRecipe | "golem" | "store" | "cat"; /** 个人复苏区：哪种颜色的板，归哪一席 */ own?: Seatcol; seat?: number }
export interface Task { id: number; k: TaskKind; done?: true; /** 别人的任务，还看不见 */ hidden?: true }
export interface Seat { col: Seatcol; /** 两人局的第二种颜色 */ col2?: Seatcol; hand: Card[]; deck: Card[]; size: number; perk?: Perk; tasks: Task[]; drew: number; /** 沟通圆片放在哪 */ marks: (string | null)[]; /** 单人：还剩几枚圆片能抽牌 */ discs: number }
export type Ask =
  | { k: "revive"; seat: number; row: number } | { k: "camp"; seat: number } | { k: "star"; seat: number; to: "hand" | "dragon" } | { k: "take"; seat: number } | { k: "kappa"; seat: number }
  | { k: "mummy"; seat: number; left: number } | { k: "river"; seat: number; opts: RiverRecipe[] } | { k: "jewel"; seat: number; tag: NonNullable<Awake["jewel"]> } | { k: "disc"; seat: number } | { k: "bonus"; seat: number } | { k: "task"; seat: number };
export type Todo = { t: "row"; row: number } | { t: "river" | "clear" | "end" | "gk" | "next" | "dragon" | "second" | "after" | "back" } | { t: "ask"; ask: Ask };
export interface Cfg { stage: Stage; level: Level; n: number; colors: Seatcol[]; perks?: (Perk | null)[]; /** 单人：一个人管三席，main 是主魔像 */ solo?: { main: number }; /** 开场的四个族照规则书第一局 */ first?: boolean; /** 几颗星星算赢，只有自然之星用 */ goal?: number; /** 自然之星：开局前拿走的星星 */ less?: StarSrc[]; /** 单人故事模式 */ tale?: true }
export interface Result { win: boolean; why: string }
export interface Ev { n: number; t: string; seat?: number; /** 只有这些人看得见 card */ to?: number[]; card?: Card; cards?: Card[]; row?: number; i?: number; e?: Eid; v?: number; s?: string; seat2?: number }
export interface State {
  cfg: Cfg; seats: Seat[]; rows: Row[]; decks: Partial<Record<Eid, Card[]>>; awake: Awake[]; town: Awake | null; river: Card[]; bonus: Card[]; discard: Card[]; hearts: number;
  used: AnyRecipe[]; recipes: AnyRecipe[]; stars: { src: StarSrc; seat: number }[]; left: StarSrc[]; abil: number; keys: { seat: number; c: Seatcol }[];
  /** 紫星牌、白骷髅、守门人牌：得星星时拿 */ stock: Card[]; piles: number[][]; level: number; hp: number; gk: Card[] | null; keyc: Partial<Record<Seatcol, number>>; tasks: Task[]; random: Card[];
  /** 龙那关 */ keyRare: number | null; discsOn: Partial<Record<Seatcol, "seat" | "gk">>; boards: number[]; bonuses: string[]; dragon: boolean;
  step: "first" | "turn" | "second" | "after" | "ask" | "over"; seat: number; start: number; ask: Ask | null; todo: Todo[]; acts: number; turn: number; /** 这回合动过的行 */ touched: number[]; /** 亮着的手牌 */ shown: number[]; taskOpen: boolean; markOn: boolean; window: number; result: Result | null; seq: number; uid: number;
  /** 练习里送牌不花爱心：连着送了几次，电脑靠它避免来回送个没完 */ gifts?: number;
  /** 故事模式：整趟的记录、还没送出去的魔像宝石、猫在不在镇上、伽马补到 4 张、这一章的成绩 */
  tale?: Tale; gems?: number[]; catIn?: true; catGem?: AnyRecipe; four?: true; /** 出完牌后停一下，好用圆片 */ hold?: boolean; mark?: Mark | null;
  stats: { rareTop: boolean; wild: boolean; max: number; over: number; plays: number; jewels: number; cover: number; hands: number };
}
export type To = number | "river";
export type Move =
  | { type: "FIRST" } | { type: "PLAY"; card: number; to: To; flip?: boolean; face?: boolean } | { type: "STOP" }
  | { type: "ABILITY"; card: number; row?: number; i?: number; cards?: number[]; recipe?: AnyRecipe; target?: Eid }
  | { type: "JEWEL"; cards: number[]; recipe: Recipe; target: Eid } | { type: "GIVE"; card: number; to: number }
  | { type: "ANSWER"; e?: Eid; own?: boolean; row?: number; card?: number; from?: number; recipe?: RiverRecipe | null; c?: Seatcol; b?: string; task?: number }
  | { type: "STORE"; card: number } | { type: "GEM"; from: "golem" | "cat"; target: Eid } | DiscMove | Improve | { type: "HOLD"; on: boolean }
  | { type: "DRAW"; seat: number } | { type: "MARK"; i: number; at: string | null } | { type: "GIVEUP" };

export type DiscUse = "draw" | "give" | "free" | "store" | "river" | "lend" | "sweep" | "down" | "four";
/** 故事模式用圆片。from 是抽牌的来处，cards 是用到的牌 */
export interface DiscMove { type: "DISC"; use: DiscUse; from?: ("own" | "rand")[]; cards?: number[]; to?: number; row?: number; flip?: boolean }
const bad = (m: string): never => { throw Error(m); };
export const has = (c: Color | undefined, x: Col) => !!c && parts(c).includes(x);
export const GOAL_KEYS = 4;
/** 演出用：每件事发生时留一份当时的样子。电脑推算时不留。 */
let film: { e: Ev; s: State }[] | null = null;
let quiet = false;
function emit(s: State, e: Omit<Ev, "n">) { s.seq++; if (quiet) return; const ev = { n: s.seq, ...e } as Ev; if (film) film.push({ e: ev, s: structuredClone(s) }); }

function parse(txt: string, o: string, e: Eid, next: () => number): Card[] {
  return txt.split(" ").map(t => {
    if (t === "r") return { id: next(), k: "r", o }; if (t === "a") return { id: next(), k: "a", a: e, o }; if (t.endsWith("s")) return { id: next(), k: "s", c: t[0] as Color, o };
    return { id: next(), k: "n", c: t.slice(0, -1) as Color, n: Number(t.slice(-1)), o };
  });
}
export function shuffle<T>(l: T[], r: Rng) { for (let i = l.length - 1; i > 0; i--) { const j = r(i + 1);[l[i], l[j]] = [l[j], l[i]]; } return l; }
const pickSome = <T>(l: readonly T[], n: number, r: Rng) => shuffle([...l], r).slice(0, n);

export const fits = (stage: Stage, level: Level) => stage === "F" ? level === "expert" : stage === "P" ? level === "beginner" : true;
function fieldPlan(stage: Stage, level: Level, r: Rng): FieldId[][] {
  const mix = (l: FieldId[]) => shuffle([...l], r), four: FieldId[] = mix(["FOREST", "LAKE", "GRASSLAND", "RIVERSIDE"]), top: FieldId[] = stage === "B" ? mix(TOWN) : stage === "C" ? ["LABYRINTH"] : ["MOUNTAIN"];
  if (stage === "F") { const l = mix([...TEN.filter(f => f !== "CAMP" && f !== "MOUNTAIN"), "LABYRINTH"]); return [top, l.slice(0, 4), [...l.slice(4, 8), ...mix(TOWN)]]; }
  if (stage === "C") {
    if (level === "beginner" || level === "plus") return [top, ["CAMP"], mix(["MOUNTAIN", "CAVE", "FOREST", "LAKE"])];
    const l = mix(TEN.filter(f => f !== (level === "standard" ? "SWAMP" : "CAMP"))); return [top, l.slice(0, 4), l.slice(4, 8)];
  }
  if (level === "beginner" || level === "plus") return [top, ["CAVE"], ["CAMP"]];
  if (level === "standard") return [top, ["CAVE"], four];
  const l = mix(TEN.filter(f => f !== "MOUNTAIN" && f !== "CAMP")); return [top, l.slice(0, 4), l.slice(4, 8)];
}
export function setup(cfg: Cfg, r: Rng, saga?: Tale): State {
  const tale = saga && structuredClone(saga), kept = tale ? tale.golems.flatMap(g => g.kept.map(k => k.card)) : [];
  /** 收藏在魔像那里的牌不再出现 */
  const cut = (l: Card[]) => l.filter(c => { const i = kept.findIndex(x => x.k === c.k && x.n === c.n && x.c === c.c && x.o === c.o); if (i < 0) return true; kept.splice(i, 1); return false; });
  const { stage, level, n } = cfg, pro = level === "pro", plus = level === "plus"; let uid = 1; const next = () => uid++;
  const rare = (o: string): Card => ({ id: next(), k: "r", o }), purple = (v: number): Card => ({ id: next(), k: "n", c: "P", n: v, o: "p" });
  const random: Card[] = shuffle(cut([...SEATS.flatMap(c => Array.from({ length: 9 }, (_, i): Card => ({ id: next(), k: "n", c, n: i + 1, o: "x" }))), ...(pro || stage === "E" && plus ? [] : [0, 1, 2, 3].map(() => rare("x")))]), r);
  const fam = tale ? taleFamilies(stage, level) : families(stage, level), decks: State["decks"] = {}, three = (f: Family) => { const all = family(f); if (tale && f === "B") return shuffle(all.filter(e => e !== "B3"), r); if (tale?.out[f]) return shuffle(all.filter(e => e !== tale.out[f]), r); if (f === "F") return [...all]; if (cfg.first) return all.slice(0, 3); if (stage === "A" && plus && f === "C") return shuffle(["C1" as Eid, ...pickSome(all.filter(e => e !== "C1"), 2, r)], r); return shuffle(pickSome(all, 3, r), r); };
  let rows = fam.map(f => f === "B" && stage === "B" && !tale ? shuffle([...family("B")], r) : three(f));
  if (stage === "F") { const [a, b, c] = rows; rows = [0, 1, 2].map(i => [a[i], b[i], c[i]]); }
  const fields = fieldPlan(stage, level, r);
  const colors = cfg.colors, seats: Seat[] = colors.slice(0, n).map((col, i) => {
    const start = (c: Seatcol) => shuffle(cut([1, 2, 3, 4, 5].map((v): Card => ({ id: next(), k: "n", c, n: v, o: c }))), r), perk = cfg.perks?.[i] ?? undefined;
    const size = perk === "apprentice" ? 4 : perk === "two" ? 2 : cfg.solo && !tale && stage !== "F" && i !== cfg.solo.main ? 2 : 3; let deck: Card[], col2: Seatcol | undefined;
    if (n === 2) col2 = colors[2 + i] ?? SEATS.filter(c => !colors.slice(0, 2).includes(c))[i];
    if (stage === "F") { const e = ("D" + (SEATS.indexOf(col) + 1)) as Eid; deck = shuffle(parse(INFO[e].deck!, e, e, next), r); }
    else if (perk === "destiny") deck = random.length >= 32 ? random.splice(0, 8) : shuffle(SEATS.flatMap(c => [1, 2, 3, 4, 5, 6, 7, 8, 9].map((v): Card => ({ id: next(), k: "n", c, n: v, o: "x" }))), r).slice(0, 8);
    else { deck = start(col); if (n === 2) deck.push(...start(col2!).slice(0, 2)); if (tale?.golems[i].hex.includes("blue")) deck.push(...start("B").slice(0, 2)); }
    const jinn = stage === "F" && cfg.solo && col === "G" ? 4 : size, hand = deck.splice(0, jinn);
    return { col, ...(col2 ? { col2 } : {}), hand, deck, size, ...(perk ? { perk } : {}), tasks: [], drew: 0, marks: [null, null], discs: cfg.solo ? tale?.golems[i].hex.includes("disc") ? 3 : 2 : 0 };
  });
  for (const e of rows.flat()) {
    const f = familyOf(e); if (f === "E" || f === "F") { decks[e] = random.splice(0, 8); continue; }
    decks[e] = shuffle(cut(parse(INFO[e].deck!, e, e, next)).filter(c => stage !== "P" || c.k !== "a"), r);
  }
  const recipes: AnyRecipe[] = stage === "P" ? [] : stage === "F" ? ["any3", "trio", "r159", "v1", "v2", "v3", "v4"] : n === 3 ? ["same3", "diff3", "one", "pair", "trio", "r159"] : ["any2", "any3", "same3", "diff3", "one", "pair", "trio", "r159"];
  const srcs: StarSrc[] = stage === "P" ? [] : stage === "F" ? ["river", "dragon", "j1", "j2", "nine"] : stage === "A" ? (plus ? ["nine", "r159", "lap4", "abil"] : ["j1", "j2", "nine", "r159", "lap4", "abil"]) : ["j1", "j2", "nine", "r159", "lap4"];
  const bonus: Card[] = pro ? [1, 5, 9].map(purple) : stage === "A" && plus ? [] : (tale ? cut([0, 1, 2, 3].map(() => rare("v"))).slice(0, 3) : [0, 1, 2].map(() => rare("v"))), discard: Card[] = stage === "A" && plus ? [rare("v")] : [];
  const gkCard = (o: string, c: Col | Aid): Card => c.length === 1 ? { id: next(), k: "s", c: c as Col, o } : { id: next(), k: "a", a: c as Aid, o };
  const half2 = () => shuffle([...(["R", "B", "G", "Y", "P", "P"] as Col[]).map(c => gkCard("k2", c)), gkCard("k2", "KJ"), gkCard("k2", "KS")], r);
  let gk: Card[] | null = null;
  if (stage === "D" || stage === "B" && plus) {
    // 上半叠里的能力牌是「两张同数字」那颗；三人局多两张什么也不做的
    const one: Card[] = [...(["R", "B", "G", "Y"] as Col[]).map(c => gkCard("k1", c)), { id: next(), k: "a", a: "KJ", n: 2, o: "k1" }, gkCard("k1", "KS")]; if (n === 3) one.push({ id: next(), k: "a", o: "k1" }, { id: next(), k: "a", o: "k1" });
    gk = [...shuffle(one, r), ...half2()];
  }
  const stock: Card[] = stage === "B" || stage === "C" ? cut([1, 2, 3, 4, 5, 6, 7, 8, 9].filter(v => !pro || ![1, 5, 9].includes(v)).map(purple)) : stage === "D" ? [0, 1, 2, 3].map((): Card => ({ id: next(), k: "w", o: "p" })) : stage === "F" ? half2().sort((a, b) => a.id - b.id) : [];
  const s: State = {
    cfg, seats, rows: rows.map((sleep, i) => ({ cells: [], sleep, fields: fields[i], lap: 1, closed: false, camp: -1 })), decks, awake: [], town: null, river: [], bonus, discard, hearts: 3,
    used: [], recipes, stars: [], left: srcs.filter(x => !cfg.less?.includes(x)), abil: 0, keys: [], stock, piles: stage === "C" ? [0, 1].map(() => [0, 0, 0, 0]) : [], level: 0, hp: 20, gk, keyc: {}, tasks: [], random,
    keyRare: null, discsOn: {}, boards: seats.map(() => 0), bonuses: stage === "F" ? ["rare", "heart", "camp", "river"] : [], dragon: false,
    step: "first", seat: 0, start: 0, ask: null, todo: [], acts: 0, turn: 0, touched: [], shown: [], taskOpen: !!cfg.solo, markOn: stage !== "E", window: -1, result: null, seq: 0, uid,
    stats: { rareTop: false, wild: false, max: 3, over: 0, plays: 0, jewels: 0, cover: 0, hands: 0 },
    ...(tale ? { tale, gems: [0, 1, 2].filter(g => stage === "E" && keptAt(tale, g)), hold: true } : {}),
  };
  if (stage === "C") for (let l = 0; l < 4; l++) { const [a, b] = pickSome([0, 1, 2, 3], 2, r); s.piles[0][l] = a; s.piles[1][l] = b; }
  if (stage === "E") {
    let tid = 1; const nums = shuffle(["n6", "n7", "n8", "n9"] as TaskKind[], r), gen = shuffle((["star", "star", "jewel", "jewel", "late", "column", "rare", "twin"] as TaskKind[]).filter(k => !plus || k !== "late" && k !== "rare"), r);
    for (const p of seats) p.tasks = [...(tale ? [] : [{ id: tid++, k: "start" as TaskKind }]), { id: tid++, k: nums.pop()! }, { id: tid++, k: gen.pop()! }];
    if (n < 4) s.tasks = gen.map(k => ({ id: tid++, k })); for (const c of SEATS) s.keyc[c] = 0;
    if (plus) for (const p of seats) p.marks = [null];
  }
  if (cfg.solo) s.start = s.seat = stage === "F" ? 0 : cfg.solo.main;
  // 守门人、静默两关按红、蓝、绿的顺序定先手，其余由大家看着手牌商量
  if (stage === "D" || stage === "E") for (const c of SEATS) { const i = seats.findIndex(p => p.col === c); if (i >= 0) { s.start = s.seat = i; break; } }
  if (stage === "D" || stage === "E" || cfg.solo && stage !== "F") { s.step = "turn"; begin(s); }
  return s;
}

/* ---------- 看得见的状态 ---------- */
export const slots = (s: State, r: number) => { const row = s.rows[r]; return 3 + Math.min(4, row.lap); };
export const fieldOf = (row: Row): FieldId => row.fields[0];
export const naked = (c: Cell) => !!c.card && (c.card.k === "s" || c.card.k === "w");
export const isWild = (c: Cell) => !!c.camp || !!c.face || c.card?.k === "r" || c.card?.k === "a";
const firstNaked = (row: Row) => row.cells.findIndex(naked);
export const shared = (s: State) => s.awake.filter(a => !a.own);
/** 对这一席起作用的诅咒 */
export function curses(s: State, seat: number): Eid[] { const l = s.awake.filter(a => !a.jewel && (a.own === undefined || a.seat === seat)).map(a => a.e); if (s.town && !s.town.jewel) l.push(s.town.e); return l; }
/** 灯神、巴龙这类对大家有利的效果 */
export function boon(s: State, seat: number, e: Eid) { return s.cfg.stage === "F" ? s.seats[seat]?.col === SEATS[Number(e[1]) - 1] : curses(s, seat).includes(e); }
export const festival = (s: State) => !s.rows[0].closed && s.rows.some(r => !r.closed && fieldOf(r) === "FESTIVAL");
/** 这回合能出几张：1，最多 2，或者必须 2 */
export const twice = (s: State, seat: number): 1 | 2 | "must" => festival(s) && s.cfg.level === "plus" && s.cfg.stage === "B" ? "must" : festival(s) || boon(s, seat, "D1") ? 2 : 1;
export const canFace = (s: State, seat: number, c: Card) => { const p = s.seats[seat]?.perk; return p === "rarity" && c.k === "a" && !(s.cfg.stage === "A" && c.a?.[0] === "A") || p === "calm" && c.k === "n" && c.c === "B" && c.n! % 2 === 0; };
const CYCLE: Col[] = ["R", "B", "G", "Y"];
const rightCol = (c: Cell | undefined): Col | null => !c || isWild(c) ? null : c.card!.k === "w" ? null : c.lr ? c.lr[1] : c.card!.c as Col;
const leftCol = (c: Cell | undefined): Col | null => !c || isWild(c) ? null : c.card!.k === "w" ? null : c.lr ? c.lr[0] : c.card!.c as Col;
const NUMS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const allow = (f: FieldId, n: number) => f === "GRASSLAND" ? [1, 2, 3, 4, 8, 9].includes(n) : f === "RIVERSIDE" ? n % 2 === 1 : f === "VALLEY" ? n % 2 === 0 : f === "SWAMP" ? n <= 5 : true;
const step2 = (f: FieldId, a: number, b: number) => f === "MOUNTAIN" || f === "CASTLE" ? b > a : f === "CAVE" ? b < a : f === "FOREST" ? Math.abs(a - b) !== 1 : f === "DESERT" ? Math.abs(a - b) === 1 : f === "LOST" ? Math.abs(a - b) >= 3 : f === "FOG" ? a === b : true;
/** 场地牌对数字的要求：放到第 i 格的左边可能是哪些数字。null 是没有限制 */
function before(row: Row, i: number): number[] | null {
  const f = fieldOf(row), from = row.camp + 1; let set: number[] | null = null;
  for (let j = from; j < i; j++) {
    const c = row.cells[j]; if (naked(c)) continue;
    if (!isWild(c)) { set = [c.card!.n!]; continue; }
    set = NUMS.filter(v => allow(f, v) && (set === null || set.some(a => step2(f, a, v))));
  }
  return set;
}
/** 整行的颜色要求：湖泊、沼泽看循环从哪开始，城堡、迷途森林看是哪种颜色 */
function colorsLeft(row: Row, upto: number): Col[] {
  const f = fieldOf(row), cyc = f === "LAKE" || f === "SWAMP"; let ok = [...CYCLE];
  for (let j = row.camp + 1; j < Math.min(upto, row.cells.length); j++) {
    const c = row.cells[j]; if (isWild(c) || c.card!.k === "w") continue; const l = parts(c.card!.c!); if (l.includes("P")) continue;
    const next = ok.filter(x => l.includes(cyc ? CYCLE[(CYCLE.indexOf(x) + j) % 4] : x)); if (next.length) ok = next;
  }
  return ok;
}
export interface Laid { flip?: boolean; face?: boolean; /** 电脑推算时先算好的诅咒，省得每张牌重算 */ cur?: Eid[]; /** 伽马用圆片盖着放 */ force?: boolean }
export const sides = (c: Card, flip?: boolean): [Col, Col] => { const p = parts(c.c!); return p.length === 1 ? [p[0], p[0]] : flip ? [p[1], p[0]] : [p[0], p[1]]; };
/** 能不能放进这一行。能放返回 null，不能返回一句话的原因 */
export function fieldWhy(s: State, seat: number, card: Card, r: number, laid: Laid = {}): string | null {
  const row = s.rows[r], p = s.seats[seat]; if (!row) return "没有这一行"; if (row.closed) return "这一行已经走完了";
  const open = firstNaked(row), full = row.cells.length >= slots(s, r), at = open >= 0 ? open : row.cells.length, f = fieldOf(row), free = (p?.perk === "challenger" || hexOn(s, seat, "yellow")) && card.k === "n" && card.c === "Y", cur = free ? [] : laid.cur ?? curses(s, seat);
  const face = !!laid.face; if (face && !laid.force && !canFace(s, seat, card)) return "这张牌不能盖着放";
  if (card.k === "a" && !face) return "能力牌要直接使用，或者放进河里";
  if (card.k === "w") return row.cells.some(c => c.card?.k === "s") ? null : "白骷髅只能盖在彩色骷髅上";
  if (card.k === "r" || face) {
    if (p?.perk === "guardian") return "你的称号不能把稀有牌放进场地";
    if (cur.includes("B3")) return "女巫的诅咒：稀有牌不能放进场地"; return open < 0 && full ? "这一行放满了，先盖住骷髅" : null;
  }
  const col = parts(card.c!); for (const e of cur) { const c = BAN_COL[e]; if (c && col.includes(c)) return `${INFO[e].name}的诅咒：${COLNAME[c]}色不能放`; }
  if (card.k === "n") for (const e of cur) if (BAN_NUM[e]?.includes(card.n!)) return `${INFO[e].name}的诅咒：${card.n} 不能放`;
  const skull = card.k === "s", cover = !skull && open >= 0; if (!cover && full) return "这一行放满了，先盖住骷髅";
  const base = row.camp >= 0, rule: FieldId = base ? "CAMP" : f, name = FIELDS[rule].name, i = cover ? at : row.cells.length;
  if (cover) { const under = row.cells[at].card!; if (under.k === "s" && !col.includes(under.c as Col)) return `要用${COLNAME[under.c!]}色的牌盖住骷髅`; }
  const same = rule === "CASTLE" || rule === "LOST", cyc = rule === "LAKE" || rule === "SWAMP";
  if (!cover && (same || cyc)) { const ok = colorsLeft(row, i); if (!col.includes("P") && !ok.some(x => col.includes(cyc ? CYCLE[(CYCLE.indexOf(x) + i) % 4] : x))) return cyc ? `${name}：这里要放${[...new Set(ok.map(x => COLNAME[CYCLE[(CYCLE.indexOf(x) + i) % 4]]))].join("或")}色` : `${name}：整行要同一种颜色`; }
  if (!cover && !same) {
    const l = sides(card, laid.flip)[0], prev = row.cells[i - 1], pc = rightCol(prev);
    if (pc && pc === l) { const pp = row.cells[i - 2], two = boon(s, seat, "D2") && !(leftCol(prev) === l && rightCol(pp) === l); if (!two) return `左边也是${COLNAME[l]}色，同色不能相邻`; }
  }
  if (skull) return null;
  const v = card.n!; if (!allow(rule, v)) return `${name}：${FIELDS[rule].rule}`;
  const prev = row.cells[i - 1], pn = prev && !isWild(prev) && !naked(prev) ? prev.card!.n! : null, len = slots(s, r);
  if (rule === "LABYRINTH") {
    const j = len - 1 - i, mate = j < i ? row.cells[j] : undefined; if (mate && !isWild(mate) && !naked(mate) && mate.card!.n !== v) return `迷宫：这里要放 ${mate.card!.n}，和左边第 ${j + 1} 张对称`;
    if (pn === v && !(len % 2 === 0 && i === len / 2)) { const pp = row.cells[i - 2], n2 = pp && !isWild(pp) && !naked(pp) ? pp.card!.n : null; if (!(boon(s, seat, "D4") && n2 !== v)) return `左边也是 ${v}，同数字不能相邻`; }
    return null;
  }
  const set = before(row, i); if (set && !set.some(a => step2(rule, a, v))) return `${name}：${FIELDS[rule].rule}`;
  if (pn === v && rule !== "FOG") { const pp = row.cells[i - 2], n2 = pp && !isWild(pp) && !naked(pp) ? pp.card!.n : null; if (!(boon(s, seat, "D4") && n2 !== v)) return `左边也是 ${v}，同数字不能相邻`; }
  return null;
}
export function riverWhy(s: State, card: Card): string | null {
  if (card.k === "w") return "骷髅牌不能放进河里"; if (card.k === "s" && s.keyRare === null) return s.cfg.stage === "F" ? "拿到钥匙奖励的稀有牌以后，骷髅才能进河" : "骷髅牌不能放进河里";
  return s.river.length >= 5 ? "河已经满了" : null;
}
/** 盖着的能力牌、数字牌也按稀有牌算 */
export type Knack = Perk | "redcol" | "rednum";
const colorOpts = (c: Card, wild: boolean): Col[] => c.k === "r" || wild && c.c === "R" ? ["R", "B", "G", "Y", "P"] : c.k === "n" ? parts(c.c!) : [];
const numOpts = (c: Card, wild: boolean): number[] => c.k === "r" || wild && c.c === "R" && c.k === "n" ? NUMS : c.k === "n" ? [c.n!] : [];
export function recipeFits(r: Recipe, cards: Card[], perk?: Knack): boolean {
  const w = perk === "passion" || perk === "redcol", wn = perk === "passion" || perk === "rednum"; if (cards.length !== RECIPES[r].n || cards.some(c => c.k === "s" || c.k === "w")) return false; if (r === "any2" || r === "any3" || r === "town2") return true; if (cards.some(c => c.k === "a")) return false;
  const cs = cards.map(c => colorOpts(c, w)), ns = cards.map(c => numOpts(c, wn)), inAll = <T>(l: T[][]) => l[0].some(x => l.every(y => y.includes(x)));
  switch (r) {
    case "one": return ns[0].includes(1) || ns[0].includes(9); case "four": return ns[0].includes(4); case "pair": case "trio": return inAll(ns); case "same3": return inAll(cs);
    case "diff3": return cs[0].some(a => cs[1].some(b => b !== a && cs[2].some(c => c !== a && c !== b)));
    case "r159": return [[1, 5, 9], [1, 9, 5], [5, 1, 9], [5, 9, 1], [9, 1, 5], [9, 5, 1]].every(o => !o.every((v, i) => ns[i].includes(v))) ? false : true;
  }
}
export const hexOn = (s: State, seat: number, h: Hex) => !!s.tale?.golems[seat]?.hex.includes(h);
/** 这一席拿这几张牌能不能做这颗宝石 */
export function canMake(s: State, seat: number, r: Recipe, cards: Card[]): boolean {
  const p = s.seats[seat], a = hexOn(s, seat, "col"), b = hexOn(s, seat, "num"); if (recipeFits(r, cards, p?.perk ?? (a && b ? "passion" : a ? "redcol" : b ? "rednum" : undefined))) return true;
  return hexOn(s, seat, "four") && cards.length === 4 && p.hand.length === 4 && s.recipes.includes(r) && cards.every(c => c.k !== "s" && c.k !== "w");
}
/** 一次最多用几张做宝石 */
export const maxCraft = (s: State, seat: number) => hexOn(s, seat, "four") && s.seats[seat].hand.length === 4 ? 4 : 3;
const riverOk = (c: Card, t: string) => t === "*" || c.k === "r" || (t === "S" ? c.k === "s" : t === "PS" ? c.k === "s" && c.c === "P" : t === "57" ? c.k === "n" && (c.n === 5 || c.n === 7) : t === "8" ? c.k === "n" && c.n === 8 : t === "G3" ? c.k === "n" && c.n === 3 && has(c.c, "G") : t === "D" ? false : (c.k === "n" || c.k === "s") && has(c.c, t as Col));
/** 河里最多有几张对得上这个配方，电脑估局面用 */
export function riverMatch(cards: Card[], r: RiverRecipe): number {
  const need = RIVERS[r].need, go = (i: number, mask: number): number => { if (i === cards.length) return 0; let b = go(i + 1, mask); for (let k = 0; k < need.length; k++) if (!(mask >> k & 1) && riverOk(cards[i], need[k])) b = Math.max(b, 1 + go(i + 1, mask | 1 << k)); return b; }; return go(0, 0);
}
export function riverFits(cards: Card[], r: RiverRecipe): boolean {
  const need = [...RIVERS[r].need], ok = riverOk;
  const go = (i: number, usedMask: number): boolean => i === need.length || cards.some((c, j) => !(usedMask >> j & 1) && ok(c, need[i]) && go(i + 1, usedMask | 1 << j)); return go(0, 0);
}
/** 静默那章的最后一颗：九个族都有宝石，三颗魔像宝石、爱猫宝石都送出去了，就送给猫 */
export const catTakes = (s: State) => !!s.tale && s.cfg.stage === "E" && s.tale.cat === 2 && shared(s).length === 9 && s.awake.every(a => a.jewel) && s.awake.filter(a => a.jewel === "store").length === 3 && s.awake.some(a => a.jewel === "cat");
/** 还能收宝石的族。幽灵镇上那位只认自己的配方 */
export const targets = (s: State, r?: AnyRecipe): Eid[] => r === "four" || r === "town2" ? (s.town && !s.town.jewel ? [s.town.e] : []) : s.awake.filter(a => !a.jewel && familyOf(a.e) !== "F").map(a => a.e);
export const openRecipes = (s: State): Recipe[] => [...(s.town && !s.town.jewel ? ["four", "town2"] as Recipe[] : []), ...(targets(s).length || catTakes(s) ? s.recipes.filter(r => !s.used.includes(r) && !(r in RIVERS)) as Recipe[] : [])];
export const freeGive = (s: State, seat: number, c: Card) => { const p = s.seats[seat].perk; return s.cfg.stage === "P" || p === "guide" || hexOn(s, seat, "g159") && c.k === "n" && c.c === "G" && [1, 5, 9].includes(c.n!) || p === "harmony" && c.k === "n" && c.c === "G" && c.n! % 2 === 1; };
export function giveWhy(s: State, seat: number, c: Card): string | null { if (s.seats.length < 2) return "没有队友"; if (freeGive(s, seat, c)) return null; if (s.seats[seat].perk === "broken") return "你的称号不能花爱心"; return s.hearts > 0 ? null : "没有爱心了"; }

/** 这一席现在能不能做点什么。能就返回 true，不列全部 */
export function canAct(s: State, seat: number): boolean {
  const p = s.seats[seat], must = twice(s, seat) === "must";
  for (const c of p.hand) {
    if (c.k === "a" && (c.a !== "C2" || s.rows.some(r => r.cells.some(x => !x.camp)))) return true; if (!giveWhy(s, seat, c)) return true;
    if (!must && (!riverWhy(s, c) || plays(s, seat, c).length)) return true;
  }
  if (must && p.hand.length > 1 && firstOk(s, seat).length) return true;
  if (s.tale && (p.hand.some(c => !keepWhy(s.tale!, seat, c)) || gemReady(s, seat).length && targets(s).length)) return true;
  const open = openRecipes(s); if (!open.length) return false; const h = p.hand.filter(c => c.k !== "s" && c.k !== "w");
  return combos(h, maxCraft(s, seat)).some(l => open.some(r => canMake(s, seat, r, l)));
}
/** 现在能送的特别宝石：自己收藏来的、爱猫带来的 */
export const gemReady = (s: State, seat: number): ("golem" | "cat")[] => s.tale ? [...(s.gems?.includes(seat) ? ["golem" as const] : []), ...(s.tale.cat === 1 && s.tale.at >= 2 ? ["cat" as const] : [])] : [];
export const DISC_TWO: DiscUse[] = ["lend", "down", "four"];
/** 场上最右边的那张在哪几行。走完四圈的行不算 */
export const sweepRows = (s: State) => { const l = s.rows.map(r => r.closed ? 0 : r.cells.length), m = Math.max(...l); return m ? l.flatMap((x, i) => x === m ? [i] : []) : []; };
export const drawCount = (s: State, g: number) => Math.min(g === 2 ? 1 : tipOn(s.tale!, g, "draw2") ? 2 : 1, (g === 2 ? 0 : s.seats[g].deck.length) + (tipOn(s.tale!, g, "rand") ? s.random.length : 0));
/** 圆片的这个本事学会了没有 */
export const discKnown = (s: State, g: number, u: DiscUse): boolean => { const t = s.tale; if (!t) return false; if (u === "draw") return (["draw", "draw2", "rand"] as Tip[]).some(k => GOLEMS[g].tips.some(x => x.k === k) && tipOn(t, g, k)); if (u === "four") return t.golems[g].hex.includes("refill"); return tipOn(t, g, u); };
/** 现在为什么不能这样用圆片。能用返回 null */
export function discWhy(s: State, seat: number, u: DiscUse): string | null {
  const p = s.seats[seat], t = s.tale; if (!t || !p) return "故事模式才能这样用圆片"; if (seat !== s.seat || s.step !== "turn" && s.step !== "after") return "只能在自己的回合用"; if (!s.markOn) return "拿到第一颗星星才能用圆片"; if (!discKnown(s, seat, u)) return "还没学会";
  if (p.discs < (DISC_TWO.includes(u) ? 2 : 1)) return DISC_TWO.includes(u) && p.discs ? "要两枚圆片" : "圆片用完了";
  switch (u) {
    case "draw": return drawCount(s, seat) ? null : "牌堆是空的"; case "give": return p.hand.length ? null : "手里没有牌"; case "river": return s.river.length ? null : "河是空的"; case "sweep": return sweepRows(s).length ? null : "场上没有牌"; case "lend": return null; case "four": return s.four ? "已经补到 4 张了" : null;
    case "free": return p.hand.some(c => freePlays(s, seat, c).length) ? null : "没有放得下的牌"; case "down": return p.hand.length && s.rows.some((_, r) => p.hand.some(c => !fieldWhy(s, seat, c, r, { face: true, force: true }))) ? null : "没有地方放"; case "store": return p.hand.some(c => s.seats.some((_, g) => g !== seat && !keepWhy(t, g, c))) ? null : "没有牌能收藏到别处";
  }
}
export const DISC_USES: DiscUse[] = ["draw", "give", "free", "store", "river", "lend", "sweep", "down", "four"];
export const discUses = (s: State, seat = s.seat) => DISC_USES.filter(u => !discWhy(s, seat, u));
/** 不管诅咒时能放哪里 */
export const freePlays = (s: State, seat: number, c: Card): { row: number; flip?: boolean }[] => c.k === "a" ? [] : s.rows.flatMap((_, row) => !fieldWhy(s, seat, c, row, { cur: [] }) ? [{ row }] : c.k === "n" && c.c!.length === 2 && !fieldWhy(s, seat, c, row, { cur: [], flip: true }) ? [{ row, flip: true }] : []);
export function combos(h: Card[], max: number): Card[][] { const out: Card[][] = []; const go = (i: number, l: Card[]) => { if (l.length) out.push(l); if (l.length === max) return; for (let j = i; j < h.length; j++) go(j + 1, [...l, h[j]]); }; go(0, []); return out; }
export type PlayMove = Extract<Move, { type: "PLAY" }>;
/** 这张牌能放的每一种放法（不含进河） */
export function plays(s: State, seat: number, c: Card): PlayMove[] {
  const out: PlayMove[] = [];
  for (let r = 0; r < s.rows.length; r++) {
    if (c.k !== "a" && !fieldWhy(s, seat, c, r)) out.push({ type: "PLAY", card: c.id, to: r });
    if (c.k === "n" && c.c!.length === 2 && !fieldWhy(s, seat, c, r, { flip: true })) out.push({ type: "PLAY", card: c.id, to: r, flip: true });
    if (canFace(s, seat, c) && !fieldWhy(s, seat, c, r, { face: true })) out.push({ type: "PLAY", card: c.id, to: r, face: true });
  }
  return out;
}
export const allPlays = (s: State, seat: number): PlayMove[] => s.seats[seat].hand.flatMap(c => [...plays(s, seat, c), ...(riverWhy(s, c) ? [] : [{ type: "PLAY", card: c.id, to: "river" } as PlayMove])]);
/** 必须连出两张时，第一张只能选后面还接得上第二张的 */
export function firstOk(s: State, seat: number): PlayMove[] {
  return allPlays(s, seat).filter(m => { const t = structuredClone(s), was = quiet; quiet = true; try { lay(t, seat, m); return allPlays(t, seat).length > 0; } catch { return false; } finally { quiet = was; } });
}

/* ---------- 发生的事 ---------- */
const all = (s: State) => s.seats.map((_, i) => i);
const cardOf = (s: State, seat: number, id: number) => s.seats[seat].hand.find(c => c.id === id) ?? bad("这张牌不在手里");
const drop = (s: State, seat: number, id: number) => { const h = s.seats[seat].hand, i = h.findIndex(c => c.id === id); if (i < 0) bad("这张牌不在手里"); s.shown = s.shown.filter(x => x !== id); return h.splice(i, 1)[0]; };
const gain = (s: State, seat: number, c: Card) => { s.seats[seat].hand.push(c); s.stats.max = Math.max(s.stats.max, s.seats[seat].hand.length); };
const ask = (s: State, a: Ask) => s.todo.unshift({ t: "ask", ask: a });
const lose = (s: State, why: string) => { if (s.result) return; s.result = { win: false, why }; s.step = "over"; settle(s, false); s.ask = null; s.todo = []; emit(s, { t: "lose", s: why }); };
/** 做宝石这一步里先把星星都算完，再看有没有过关 */
let hush = false;
/** 故事模式每章都要做完六种宝石；最后一章还要九个族都戴上宝石 */
const taleGems = (s: State) => s.recipes.every(r => s.used.includes(r)) && (s.cfg.stage !== "E" || shared(s).length === 9 && s.awake.every(a => a.jewel));
function settle(s: State, won: boolean) {
  const t = s.tale; if (!t) return; const cap = (n: number, m: number) => Math.min(n, m), rares = [...s.river, ...s.seats.flatMap(p => p.hand)].filter(c => c.k === "r").length;
  if (won) { const m: Mark = { star: cap(s.stars.length, 4), heart: cap(s.hearts, 2), rare: cap(rares, 2), lost: t.lost, total: 0 }; m.total = Math.max(0, m.star + m.heart + m.rare - m.lost); t.marks.push(m); t.stars += m.star; t.at++; t.lost = 0; s.mark = m; }
  else if (t.lost) { s.mark = { star: 0, heart: 0, rare: 0, lost: 2, total: 0 }; t.marks.push(s.mark); t.at++; t.lost = 0; } else { t.lost = 1; s.mark = null; }
}
function checkWin(s: State) {
  if (s.result) return true; const st = s.cfg.stage; let ok = false; if (hush || s.tale && !taleGems(s)) return false;
  if (st === "P") ok = s.awake.length >= 9; else if (st === "A") ok = s.stars.length >= (s.cfg.goal ?? 4); else if (st === "E" && s.cfg.level === "plus") ok = false; else ok = s.keys.length >= GOAL_KEYS;
  if (ok) win(s); return ok;
}
function win(s: State) { s.result = { win: true, why: s.tale ? TALE_WIN[s.cfg.stage] ?? "" : STAGE_WIN[s.cfg.stage] }; settle(s, true); s.step = "over"; s.ask = null; s.todo = []; emit(s, { t: "win" }); }
const TALE_WIN: Partial<Record<Stage, string>> = { A: "星星和六种宝石都齐了", B: "猫找到了，六种宝石也做完了", C: "走出了迷宫，六种宝石也做完了", D: "守门人倒下了，六种宝石也做完了", E: "九个族都戴上了宝石" };
const STAGE_WIN: Record<Stage, string> = { P: "九个族都醒了", A: "星星集齐了", B: "四个幽灵都醒了", C: "走出了迷宫", D: "守门人倒下了", E: "任务都完成了", F: "找到了回家的路" };

function reveal(s: State) { s.shown = s.seats.flatMap(p => p.hand.map(c => c.id)); emit(s, { t: "reveal" }); }
function heart(s: State, n: number) { const was = s.hearts; s.hearts = Math.min(3, s.hearts + n); emit(s, { t: "heart", v: s.hearts - was }); }
function drawOne(s: State, seat: number, from = seat) { const c = s.seats[from].deck.shift(); if (c) { gain(s, seat, c); emit(s, { t: "draw", seat, seat2: from, to: [seat], card: c }); } return !!c; }
function gainKey(s: State, seat: number, c?: Seatcol) {
  if (s.keys.length >= GOAL_KEYS) return; s.keys.push({ seat, c: c ?? SEATS.find(x => !s.keys.some(k => k.c === x))! }); emit(s, { t: "key", seat, v: s.keys.length });
  if (!checkWin(s) && s.cfg.stage === "F") ask(s, { k: "bonus", seat });
}
/** 得到星星奖励，不一定真的拿到星星 */
function prize(s: State, seat: number, to: "hand" | "dragon" = "hand") {
  const st = s.cfg.stage; if (s.result) return;
  if (st === "E") { if (s.cfg.level === "plus") heart(s, 1); else if (s.cfg.solo) all(s).forEach(i => drawOne(s, i)); else reveal(s); return; }
  if (!s.stock.length) return; if (st === "D") { const c = s.stock.pop()!; gain(s, seat, c); emit(s, { t: "prize", seat, card: c }); return; }
  if (st === "B" || st === "C" || st === "F") ask(s, { k: "star", seat, to });
}
function gainStar(s: State, seat: number, src: StarSrc, to: "hand" | "dragon" = "hand") {
  if (!s.left.includes(src) || s.result) return; s.left = s.left.filter(x => x !== src); s.stars.push({ src, seat }); emit(s, { t: "star", seat, v: s.stars.length, s: src });
  const st = s.cfg.stage, k = s.stars.length, plus = s.cfg.level === "plus"; if (st === "A") { checkWin(s); return; }
  if (st === "E") {
    if (k === 1) { s.markOn = true; emit(s, { t: "discs" }); }
    if (!plus) {
      if (k === 2) { s.taskOpen = true; emit(s, { t: "tasks" }); } if (k >= 3) s.cfg.solo ? all(s).forEach(i => drawOne(s, i)) : reveal(s);
      if (k === 3 || k === 4) for (const i of all(s)) if (ownCard(s, i)) doTask(s, i, "start"); if (k === 2 || k === 4) s.window = s.turn;
      if (k === 2 || k === 4) rareTask(s); doTask(s, seat, "star");
    } else {
      doTask(s, seat, "star"); if (k === 2 || k === 3) heart(s, 3);
      if (k === 4) { reveal(s); if (s.keys.length < GOAL_KEYS) lose(s, "钥匙还没集齐，就拿到了第 4 颗星星"); else { const miss = all(s).filter(i => !ownCard(s, i)); if (miss.length) lose(s, "拿到第 4 颗星星时，有人手里没有自己颜色的 1 到 5"); else win(s); } }
    }
    return;
  }
  if (st === "F" && k === 4) gainKey(s, seat); prize(s, seat, to);
}
export const ownCard = (s: State, i: number) => s.seats[i].hand.find(c => c.k === "n" && has(c.c, s.seats[i].col) && c.n! <= 5);
const rareTask = (s: State) => { for (const i of all(s)) if (s.seats[i].hand.some(c => c.k === "r")) doTask(s, i, "rare"); };
/** 这一席做到了一件事。进阶里算在下一位的任务上 */
function did(s: State, seat: number, k: TaskKind) { if (s.cfg.stage !== "E") return; doTask(s, seat, k); }
function doTask(s: State, actor: number, k: TaskKind) {
  if (s.cfg.stage !== "E" || s.result) return; const plus = s.cfg.level === "plus", n = s.seats.length, i = plus && k !== "start" ? (actor + 1) % n : actor, p = s.seats[i]; if (plus && k === "start") return;
  const t = p.tasks.find(x => x.k === k && !x.done); if (!t) return; const spare = SEATS.filter(c => !s.seats.some(x => x.col === c)), key: Seatcol | undefined = s.keyc[p.col]! < 2 ? p.col : spare.find(c => s.keyc[c]! < 2); if (!key) return;
  t.done = true; s.keyc[key]!++; emit(s, { t: "task", seat: i, s: k, v: s.keyc[key], seat2: SEATS.indexOf(key) });
  if (s.keyc[key] === 2) gainKey(s, i, key); if (s.result) return;
  const mine = s.keyc[p.col] === 2;
  if (n === 4 && mine) { p.tasks = p.tasks.filter(x => x.done); return; }
  if (spare.length && mine && !spare.some(c => s.keyc[c]! < 2)) { p.tasks = p.tasks.filter(x => x.done); return; }
  if ((n === 2 || n === 3 && mine && p.drew < 1) && s.tasks.length) { p.drew++; if (s.cfg.solo && s.stars.length >= 2 && s.tasks.length > 1) ask(s, { k: "task", seat: i }); else { p.tasks.push(s.tasks.shift()!); emit(s, { t: "newtask", seat: i }); } }
}
function giveJewel(s: State, seat: number, e: Eid, tag: NonNullable<Awake["jewel"]>) {
  const a = s.town?.e === e ? s.town : s.awake.find(x => x.e === e); if (!a || a.jewel) bad("这一族不能收宝石"); a!.jewel = tag; s.stats.jewels++; emit(s, { t: "jewel", seat, e, s: tag });
  jewelStars(s, seat); if (shared(s).findIndex(x => x.e === e) >= 6) did(s, seat, "late");
}
function jewelStars(s: State, seat: number) { const l = shared(s); for (const [k, i] of [["j1", 0], ["j2", 3]] as const) if (l.length >= i + 3 && l.slice(i, i + 3).every(a => a.jewel)) gainStar(s, seat, k); }
/** 手里三种宝石都做完，龙那关得一把钥匙 */
const handDone = (s: State, seat: number) => { if (s.cfg.stage === "F" && ["any3", "trio", "r159"].every(r => s.used.includes(r as Recipe))) gainKey(s, seat); };
function toDiscard(s: State, l: (Card | null | undefined)[]) { for (const c of l) if (c) s.discard.push(c); }
/** 弃掉场上几张：从上面一行的右端开始，一格连同压着的骷髅算一张 */
function wreck(s: State, n: number, skip = -1) { for (let r = 0; r < s.rows.length && n; r++) while (n && r !== skip && s.rows[r].cells.length) { const row = s.rows[r], c = row.cells.pop()!; toDiscard(s, [c.card, ...c.under]); if (c.camp) row.camp = -1; n--; emit(s, { t: "wreck", row: r, i: row.cells.length, ...(c.card ? { card: c.card } : {}) }); } }
function yeti(s: State) { for (const i of all(s)) { const c = s.seats[i].deck.shift(); if (c) { s.discard.push(c); emit(s, { t: "mill", seat: i, card: c }); } } }
function kappa(s: State, seat: number) { if (!s.bonus.length) return; if (new Set(s.bonus.map(c => c.k + c.n)).size > 1) ask(s, { k: "kappa", seat }); else { const c = s.bonus.pop()!; s.discard.push(c); emit(s, { t: "kappa", card: c }); } }
function steal(s: State, by?: Awake) { const a = shared(s).find(x => x.jewel && x !== by); if (!a) return null; const j = a.jewel!; delete a.jewel; if (by) by.jewel = j; emit(s, { t: "steal", e: a.e, s: by ? by.e : "box" }); return a; }

function newField(s: State, row: number) { const r = s.rows[row]; if (r.fields.length > 1) { r.fields.shift(); emit(s, { t: "field", row, s: r.fields[0] }); } }
function clearRow(s: State, row: number) { const r = s.rows[row], n = r.cells.length; for (const c of r.cells) toDiscard(s, [c.card, ...c.under]); r.cells = []; r.camp = -1; emit(s, { t: "clear", row, v: n }); }
function wake(s: State, seat: number, row: number, e: Eid, own: boolean) {
  const R = s.rows[row], st = s.cfg.stage, p = s.seats[seat]; R.sleep = R.sleep.filter(x => x !== e); const deck = s.decks[e] ?? []; delete s.decks[e]; p.deck.push(...deck);
  const a: Awake = { e }, town = st === "B" && row === 0;
  if (own) { a.own = [p.col, p.col2][s.boards[seat]] as Seatcol; a.seat = seat; s.boards[seat]++; }
  if (town) { const old = s.town; s.town = a; if (old) { delete old.jewel; s.awake.push(old); } } else s.awake.push(a);
  if (e[0] === "F") a.jewel = "golem";
  emit(s, { t: "wake", seat, row, e, v: deck.length, ...(own ? { s: "own" } : {}) });
  if (town) { gainKey(s, seat); if (s.result) return; }
  clearRow(s, row); R.lap++;
  if (st === "P" && !R.sleep.length || st === "F" && s.dragon && row === 2 && !R.sleep.length) { R.closed = true; emit(s, { t: "close", row }); } else newField(s, row);
  if (own) { s.discsOn[a.own!] = "seat"; emit(s, { t: "board", seat, s: a.own }); boardsDone(s, seat); }
  if (!own && shared(s).length === 9 && st !== "P") gainStar(s, seat, "nine");
  if (s.result) return;
  // 魔像抢来的宝石要等它站好位置再算
  if (e === "E1") yeti(s); else if (e === "E2") wreck(s, 2, row); else if (e === "E3") kappa(s, seat);
  else if (e === "E4") { if (steal(s, a)) { jewelStars(s, seat); if (shared(s).indexOf(a) >= 6) did(s, seat, "late"); } }
  if (e[0] === "F" && targets(s).length) { delete a.jewel; const l = targets(s); if (l.length === 1) giveJewel(s, seat, l[0], "golem"); else ask(s, { k: "jewel", seat, tag: "golem" }); }
  if (town) jewelStars(s, seat);
  checkWin(s);
}
const boardsDone = (s: State, seat: number) => { if (SEATS.every(c => s.discsOn[c]) && !s.bonuses.includes("boards")) { s.bonuses.push("boards"); gainKey(s, seat); } };
/** 猫回来了：镇上那一位去大家的复苏区，猫带来最后一把钥匙 */
function catHome(s: State, seat: number) { const old = s.town; s.town = null; if (old) { delete old.jewel; s.awake.push(old); } s.catIn = true; s.tale!.cat = 1; emit(s, { t: "cat", seat }); if (shared(s).length === 9) gainStar(s, seat, "nine"); if (!s.result) gainKey(s, seat); }
function lap4(s: State, seat: number, row: number) {
  const R = s.rows[row]; R.closed = true; emit(s, { t: "close", row, v: 4 }); R.lap = 4;
  if (s.tale && s.cfg.stage === "B" && row === 0) { catHome(s, seat); return; }
  if (row === 1) { heart(s, 3); return; }
  if (row === 0) { campAsk(s, seat); return; }
  if (s.cfg.stage === "F") { s.todo.unshift({ t: "dragon" }); gainStar(s, seat, "dragon", "dragon"); return; }
  gainStar(s, seat, "lap4");
}
export const campRows = (s: State) => s.rows.flatMap((r, i) => !r.closed && r.camp < 0 && (r.cells.length < slots(s, i) || firstNaked(r) >= 0) ? [i] : []);
function campAsk(s: State, seat: number) { const l = campRows(s); if (l.length === 1) putCamp(s, seat, l[0]); else if (l.length) ask(s, { k: "camp", seat }); }
function putCamp(s: State, seat: number, row: number) {
  const r = s.rows[row], i = firstNaked(r); let at = i;
  if (i >= 0) { const c = r.cells[i]; c.under.push(c.card!); c.card = null; c.camp = true; delete c.lr; } else { at = r.cells.length; r.cells.push({ card: null, camp: true, under: [] }); }
  r.camp = at; emit(s, { t: "camp", seat, row, i: at }); solved(s, seat, row, at); queueRow(s, row);
}
/** 一行满了、最后一格不是骷髅，就轮到叫醒或拿第四圈奖励 */
const complete = (s: State, row: number) => { const r = s.rows[row]; return !r.closed && r.cells.length >= slots(s, row) && firstNaked(r) < 0; };
const queueRow = (s: State, row: number) => { if (complete(s, row) && !s.todo.some(t => t.t === "row" && t.row === row)) s.todo.unshift({ t: "row", row }); };

/** 图案对不对得上。must 是这次新放的那一格，图案里必须用到它 */
export function matchAt(s: State, p: string[], y: number, x: number, wild: boolean): [number, number][] | null {
  const out: [number, number][] = [];
  for (let r = 0; r < p.length; r++) for (let c = 0; c < p[r].length; c++) {
    if (p[r][c] === ".") continue; const cell = s.rows[y + r]?.cells[x + c]; if (!cell || naked(cell)) return null;
    if (isWild(cell)) { if (!wild) return null; } else if (!has(cell.card!.c, p[r][c] as Col)) return null; out.push([y + r, x + c]);
  }
  return out;
}
export const puzzle = (s: State, side: number, l = s.level) => PUZZLES[l]?.[s.piles[side]?.[l]];
const spots = (s: State, p: string[], wild: boolean) => { const out: { x: number; at: [number, number][] }[] = []; for (let y = 0; y + p.length <= 3; y++) for (let x = 0; x + p[0].length <= 7; x++) { const at = matchAt(s, p, y, x, wild); if (at) out.push({ x, at }); } return out; };
function solved(s: State, seat: number, row: number, i: number) {
  const hit = (at: [number, number][]) => at.some(([y, x]) => y === row && x === i);
  if (s.cfg.stage === "E") { const c = [0, 1, 2].map(r => s.rows[r].cells[i]); if (c.every(x => x && !naked(x)) && SEATS.concat("P" as Seatcol).some(k => c.every(x => isWild(x!) || has(x!.card!.c, k)))) did(s, seat, "column"); }
  if (s.cfg.stage !== "C" || s.level > 3 || s.result) return; let at: [number, number][] | null = null, side = 0;
  if (s.cfg.level === "plus") { const A = spots(s, puzzle(s, 0), false), B = spots(s, puzzle(s, 1), false); for (const a of A) for (const b of B) if (a.x < b.x && (hit(a.at) || hit(b.at))) { at = [...a.at, ...b.at]; side = 2; break; } }
  else for (side = 0; side < 2; side++) { const m = spots(s, puzzle(s, side), true).find(x => hit(x.at)); if (m) { at = m.at; break; } }
  if (!at) return; if (at.some(([y, x]) => isWild(s.rows[y].cells[x]))) s.stats.wild = true;
  const lv = s.level; emit(s, { t: "puzzle", seat, v: lv, i: side, s: at.map(a => a.join("")).join() }); s.level++; gainKey(s, seat, SEATS[lv]);
}
const LIMITS = { D: [15, 10, 5, 0], plus: [10, 5, 0, 0] };
export const limitOf = (s: State, k = s.keys.length) => (s.cfg.level === "plus" ? LIMITS.plus : LIMITS.D)[Math.min(3, k)];
/** 进阶里下一把钥匙该谁来打。没人用的颜色谁都行 */
export const finisher = (s: State): number[] => { const c = SEATS[Math.min(3, s.keys.length)], l = s.seats.flatMap((p, i) => p.col === c || p.col2 === c ? [i] : []); return l.length ? l : all(s); };
function hurt(s: State, seat: number, n: number, r: Rng) {
  if (s.cfg.stage !== "D" || s.keys.length >= 4) return; const lim = limitOf(s), to = s.hp - n, plus = s.cfg.level === "plus", last = s.keys.length === 3; s.stats.hands = Math.max(s.stats.hands, n);
  if (to > lim) { s.hp = to; emit(s, { t: "hurt", seat, v: n }); return; }
  if (plus && (!finisher(s).includes(seat) || last && to < lim)) { s.hp = lim + 1; emit(s, { t: "hurt", seat, v: n, s: "short" }); return; }
  const over = lim - to; s.stats.over += over; s.hp = lim; emit(s, { t: "hurt", seat, v: n }); const key = s.keys.length; gainKey(s, seat, SEATS[key]); if (s.result) return; s.hp = 20; emit(s, { t: "hp" });
  if (plus) {
    for (let i = 0; i < over; i++) { const c = s.seats[seat].deck.shift(); if (!c) break; s.discard.push(c); emit(s, { t: "mill", seat, card: c }); }
    const d = r(4) + 1; emit(s, { t: "attack", v: d }); if (d === 1) yeti(s); else if (d === 2) wreck(s, 2); else if (d === 3) kappa(s, seat); else steal(s);
  }
}
/** 把一张牌放上场或放进河里，马上发生的事都在这里 */
function lay(s: State, seat: number, m: PlayMove, r: Rng = () => 0, extra: Laid = {}) {
  const card = cardOf(s, seat, m.card), p = s.seats[seat];
  if (m.to === "river") { const why = riverWhy(s, card); if (why) bad(why); drop(s, seat, card.id); s.river.push(card); emit(s, { t: "river", seat, card }); return; }
  const why = fieldWhy(s, seat, card, m.to, { ...m, ...extra }); if (why) bad(why); drop(s, seat, card.id); s.stats.plays++;
  const row = s.rows[m.to], open = card.k === "w" ? row.cells.findIndex(c => c.card?.k === "s") : firstNaked(row), face = !!m.face, wild = card.k === "r" || face; let i: number;
  if (card.k === "w" || card.k !== "s" && open >= 0) {
    i = open; const c = row.cells[i]; c.under.push(c.card!); c.card = card; if (face) c.face = true; if (card.k === "n" && !face) c.lr = sides(card, m.flip); else delete c.lr;
    if (card.k !== "w") s.stats.cover++;
  } else { i = row.cells.length; row.cells.push({ card, under: [], ...(face ? { face: true as const } : {}), ...(card.k === "n" && !face ? { lr: sides(card, m.flip) } : {}) }); }
  if (wild && m.to === 0) s.stats.rareTop = true;
  if (!s.touched.includes(m.to)) s.touched.push(m.to);
  const c = row.cells[i], covered = c.under.length > 0; emit(s, { t: "play", seat, card, row: m.to, i, ...(covered ? { v: 1 } : {}) });
  if (card.k === "s" || card.k === "w") return;
  if (!wild) { if (s.stars.length < 3) did(s, seat, ("n" + card.n) as TaskKind); if (covered) hurt(s, seat, card.n!, r); }
  else if (card.k === "r" && row.cells[i - 1]?.card?.k === "r") did(s, seat, "twin");
  if (s.result) return; if (s.rows[m.to].cells[i] === c) solved(s, seat, m.to, i);
}
/** 出完牌：先叫醒，再收河，最后补牌 */
function finish(s: State) {
  if (s.result) return; const rows = s.touched.filter(r => complete(s, r)); s.touched = [];
  s.todo.push(...rows.map(row => ({ t: "row", row } as Todo)), { t: "river" }, ...(s.tale ? [{ t: "after" } as Todo] : []), { t: "end" });
}
function riverTodo(s: State) {
  if (s.river.length < 5) return;
  if (s.cfg.stage === "F") {
    const gains = (Object.keys(RIVERS) as RiverRecipe[]).filter(k => !s.used.includes(k) && riverFits(s.river, k) && (RIVERS[k].gain !== "jewel" || targets(s).length > 0) && (k !== "disc" || SEATS.some(c => !s.discsOn[c])));
    s.todo.unshift({ t: "clear" }); if (gains.length) ask(s, { k: "river", seat: s.seat, opts: gains }); return;
  }
  s.todo.unshift({ t: "clear" });
}
function riverClear(s: State) {
  if (!s.bonus.length && !s.dragon) { lose(s, "河满了，河边已经没有奖励牌"); return; }
  const n = s.river.length; toDiscard(s, s.river.filter(c => c.id !== s.keyRare)); s.river = s.river.filter(c => c.id === s.keyRare); emit(s, { t: "drain", v: n });
  if (!s.bonus.length) return; if (new Set(s.bonus.map(c => c.k + c.n)).size > 1) ask(s, { k: "take", seat: s.seat }); else takeBonus(s, s.seat, s.bonus[0].id);
}
function takeBonus(s: State, seat: number, id: number) { const i = s.bonus.findIndex(c => c.id === id); if (i < 0) bad("没有这张牌"); const c = s.bonus.splice(i, 1)[0]; gain(s, seat, c); emit(s, { t: "take", seat, card: c }); }
const goal = (s: State, seat: number) => { const p = s.seats[seat]; return p.perk === "two" ? 2 : p.perk === "apprentice" || boon(s, seat, "D3") || s.four && seat === 2 ? 4 : p.size; };
function end(s: State) {
  if (s.river.length >= 5) { s.todo.unshift({ t: "river" }, { t: "end" }); return; }
  const seat = s.seat, g = goal(s, seat); while (s.seats[seat].hand.length < g && drawOne(s, seat)) { /* 补到够 */ }
  if (s.window === s.turn) rareTask(s); if (s.result) return; s.acts++; s.shown = []; const every = s.seats.length === 3 ? 3 : 4;
  if (s.gk && s.acts % every === 0 && !(s.tale && s.keys.length >= GOAL_KEYS)) s.todo.push({ t: "gk" }); s.todo.push({ t: "next" });
}
function gkTurn(s: State, r: Rng) {
  const c = s.gk!.shift(), next = (s.seat + 1) % s.seats.length; if (!c) { lose(s, "守门人的牌翻完了"); return; }
  if (c.k === "s") {
    // 守门人不受个人效果影响，借先手的位置判断全场的诅咒
    for (let row = 0; row < 3; row++) if (!fieldWhy({ ...s, seats: s.seats.map(p => ({ ...p, perk: undefined })) }, next, c, row)) { const R = s.rows[row]; R.cells.push({ card: c, under: [] }); emit(s, { t: "gkplay", card: c, row, i: R.cells.length - 1 }); return; }
    s.discard.push(c); emit(s, { t: "gkmiss", card: c }); return;
  }
  s.discard.push(c); emit(s, { t: "gkcard", card: c });
  if (c.a === "KS") deal(s, s.start, r);
  else if (c.a === "KJ") { const k: Recipe = c.n === 2 ? "pair" : "trio", t = shared(s).find(a => !a.jewel); if (t && s.recipes.includes(k) && !s.used.includes(k)) { s.used.push(k); giveJewel(s, next, t.e, k); } }
}
function deal(s: State, from: number, r: Rng) { const l = shuffle(s.seats.flatMap(p => p.hand), r), n = s.seats.length; for (const p of s.seats) p.hand = []; l.forEach((c, i) => gain(s, (from + i) % n, c)); s.shown = []; emit(s, { t: "shuffle", seat: from }); }
function begin(s: State) { s.step = "turn"; s.turn++; s.touched = []; emit(s, { t: "turn", seat: s.seat }); stuck(s); }
/** 故事模式走不动时还有没有别的办法：圆片，或者现在学一样本事 */
export function rescue(s: State) { const t = s.tale, g = s.seat, p = s.seats[g]; if (!t || !p) return false; if (hexLeft(t, g) > 0) return true; return s.markOn && p.discs > 0 && (discUses({ ...s, step: "turn" }, g).length > 0 || GOLEMS[g].tips.some(x => !tipWhy(t, g, x.k))); }
/** 轮到的人什么都做不了就输了。单人时还有圆片能抽牌就再等等 */
function stuck(s: State) {
  const p = s.seats[s.seat]; if (canAct(s, s.seat)) return;
  if (s.tale) { if (rescue(s)) return; } else if (s.cfg.solo && s.markOn && p.deck.length && p.discs > (s.cfg.stage === "F" ? 1 : 0)) return;
  lose(s, p.hand.length ? "轮到的人一步也走不了" : "轮到的人手里没有牌了");
}
function dragon(s: State, seat: number, r: Rng) {
  const R = s.rows[2], cards = R.cells.flatMap(c => c.card ? [c.card] : []); toDiscard(s, R.cells.flatMap(c => c.under)); if (R.cells.some(c => c.face)) for (const c of R.cells) delete c.face;
  const extra = s.egg; delete s.egg; const deck = shuffle([...cards, ...(extra ? [extra] : [])], r); s.seats[seat].deck.push(...deck); s.dragon = true; R.cells = []; R.camp = -1; R.closed = false; R.lap = 1; if (R.fields.length > 1) R.fields.shift();
  const l = shuffle([...family("E")], r); R.sleep = l; for (const e of l) s.decks[e] = s.random.splice(0, 8); emit(s, { t: "dragon", seat, v: deck.length }); emit(s, { t: "field", row: 2, s: R.fields[0] });
}
export interface State { /** 龙复苏时挑好、等着一起洗进去的那张 */ egg?: Card }
function run(s: State, r: Rng) {
  s.ask = null;
  for (let guard = 0; guard < 400 && s.todo.length && !s.result; guard++) {
    const t = s.todo.shift()!;
    if (s.tale && checkWin(s)) return;
    if (t.t === "ask") { s.ask = t.ask; s.step = "ask"; return; }
    switch (t.t) {
      case "row": if (complete(s, t.row)) { const R = s.rows[t.row]; if (!R.sleep.length) lap4(s, s.seat, t.row); else if (R.sleep.length === 1 && !(s.cfg.stage === "F" && boardsLeft(s, s.seat))) wake(s, s.seat, t.row, R.sleep[0], false); else ask(s, { k: "revive", seat: s.seat, row: t.row }); } break;
      case "river": riverTodo(s); break; case "clear": riverClear(s); break; case "end": end(s); break; case "gk": gkTurn(s, r); break; case "dragon": dragon(s, s.seat, r); break;
      case "second": if (allPlays(s, s.seat).length) { s.step = "second"; return; } finish(s); break;
      case "after": if (s.hold && discUses({ ...s, step: "after" }).length) { s.step = "after"; return; } break;
      case "back": s.step = "turn"; stuck(s); return;
      case "next": s.seat = (s.seat + 1) % s.seats.length; begin(s); break;
    }
  }
}
export const boardsLeft = (s: State, seat: number) => s.cfg.stage === "F" && s.boards[seat] < (s.seats[seat].col2 ? 2 : 1);

function ability(s: State, seat: number, m: Extract<Move, { type: "ABILITY" }>, r: Rng) {
  const c = cardOf(s, seat, m.card); if (c.k !== "a") bad("这不是能力牌"); const a = c.a!, sealed = s.seats[seat].perk === "sealed", A = s.cfg.stage === "A";
  if (a === "C2" && !sealed) {
    const cell = s.rows[m.row ?? -1]?.cells[m.i ?? -1]; if (!cell || cell.camp || !cell.card) bad("选场上的一张牌来交换"); drop(s, seat, c.id); const old = cell!.card!; cell!.card = c; delete cell!.lr; delete cell!.face; gain(s, seat, old);
    if (!s.touched.includes(m.row!)) s.touched.push(m.row!); emit(s, { t: "swap", seat, row: m.row!, i: m.i!, card: old, s: "C2" }); if (m.row === 0) s.stats.rareTop = true; solved(s, seat, m.row!, m.i!); return;
  }
  if (a === "B3" && !sealed && m.recipe) { if (m.recipe === "r159" || !s.recipes.includes(m.recipe) || s.used.includes(m.recipe)) bad("这颗宝石做不了"); if (!m.target || !targets(s).includes(m.target)) bad("选一个还没有宝石的族"); }
  if (a === "C1" && !sealed && m.cards?.length) { const x = s.discard.find(y => y.id === m.cards![0]); if (!x || !(x.k === "r" || s.cfg.level === "pro" && x.k === "n" && x.c === "P")) bad("只能捡稀有牌"); }
  if (a === "C3" && !sealed) { const l = [...new Set(m.cards ?? [])], ok = s.river.filter(x => x.id !== s.keyRare); if (l.length !== Math.min(2, ok.length) || !l.every(id => ok.some(x => x.id === id))) bad(ok.length > 1 ? "从河里选两张" : "从河里选一张"); }
  if (a === "KJ" && !sealed && m.target && !targets(s).includes(m.target)) bad("选一个还没有宝石的族");
  drop(s, seat, c.id); if (!(A && a[0] === "A" && !sealed)) s.discard.push(c); emit(s, { t: "ability", seat, card: c, ...(sealed ? { s: "sealed" } : {}) }); if (sealed) return;
  if (a[0] === "A") { if (A) { s.abil++; if (s.abil === 3) gainStar(s, seat, "abil"); } else prize(s, seat); return; }
  switch (a) {
    case "B1": if (s.cfg.solo) all(s).forEach(i => drawOne(s, i)); else reveal(s); break; case "B2": heart(s, 1); break; case "KH": heart(s, 3); break;
    case "B3": if (m.recipe && m.target) { s.used.push(m.recipe); giveJewel(s, seat, m.target, m.recipe); if (["same3", "diff3", "trio"].includes(m.recipe)) did(s, seat, "jewel"); handDone(s, seat); } break;
    case "KJ": if (m.target && !s.used.includes("trio")) { s.used.push("trio"); giveJewel(s, seat, m.target, "trio"); handDone(s, seat); } break;
    case "KS": deal(s, (seat + 1) % s.seats.length, r); break;
    case "C1": { const i = s.discard.findIndex(x => x.id === m.cards?.[0]); if (i >= 0) { const x = s.discard.splice(i, 1)[0]; s.bonus.push(x); emit(s, { t: "medusa", seat, card: x }); } break; }
    case "C3": for (const id of m.cards ?? []) { const i = s.river.findIndex(x => x.id === id); if (i >= 0) { const x = s.river.splice(i, 1)[0]; gain(s, seat, x); emit(s, { t: "kraken", seat, card: x }); } } break;
    case "C4": if (s.seats.some(p => p.deck.length)) ask(s, { k: "mummy", seat, left: 3 }); break;
  }
}
function answer(s: State, seat: number, m: Extract<Move, { type: "ANSWER" }>, r: Rng) {
  const a = s.ask; if (!a || a.seat !== seat) return bad("现在不用你选");
  switch (a.k) {
    case "revive": { const R = s.rows[a.row]; if (!m.e || !R.sleep.includes(m.e)) bad("选这一行里还睡着的一族"); if (m.own && !boardsLeft(s, seat)) bad("个人复苏区用过了"); wake(s, seat, a.row, m.e!, !!m.own); break; }
    case "camp": if (!campRows(s).includes(m.row ?? -1)) bad("营地放不进这一行"); putCamp(s, seat, m.row!); break;
    case "star": { const i = s.stock.findIndex(c => c.id === m.card); if (i < 0) bad("选一张还在的星星牌"); const c = s.stock.splice(i, 1)[0]; if (a.to === "dragon") s.egg = c; else gain(s, seat, c); emit(s, { t: "prize", seat, card: c }); break; }
    case "take": takeBonus(s, seat, m.card ?? -1); break;
    case "kappa": { const i = s.bonus.findIndex(c => c.id === m.card); if (i < 0) bad("选一张要弃掉的"); const c = s.bonus.splice(i, 1)[0]; s.discard.push(c); emit(s, { t: "kappa", card: c }); break; }
    case "mummy": { const p = s.seats[m.from ?? -1]; if (!p?.deck.length) bad("这个牌库没有牌"); drawOne(s, seat, m.from!); if (a.left > 1 && s.seats.some(x => x.deck.length)) ask(s, { ...a, left: a.left - 1 }); break; }
    case "river": {
      if (m.recipe === null) break; if (!m.recipe || !a.opts.includes(m.recipe)) bad("选一样能换的"); s.used.push(m.recipe!); const g = RIVERS[m.recipe!].gain; emit(s, { t: "brew", seat, s: m.recipe! });
      if (g === "jewel") { const l = targets(s); if (l.length === 1) giveJewel(s, seat, l[0], m.recipe!); else ask(s, { k: "jewel", seat, tag: m.recipe! }); } else if (g === "key") gainKey(s, seat); else if (g === "star") gainStar(s, seat, "river"); else ask(s, { k: "disc", seat }); break;
    }
    case "jewel": if (!m.e || !targets(s).includes(m.e)) bad("选一个还没有宝石的族"); giveJewel(s, seat, m.e!, a.tag); checkWin(s); break;
    case "disc": if (!m.c || !SEATS.includes(m.c) || s.discsOn[m.c]) bad("选一个还空着的颜色"); s.discsOn[m.c!] = "gk"; emit(s, { t: "board", seat, s: m.c }); boardsDone(s, seat); break;
    case "bonus": {
      const b = m.b ?? ""; if (!s.bonuses.includes(b) || b === "boards") bad("选一个还在的奖励"); s.bonuses = s.bonuses.filter(x => x !== b); const id = ++s.uid; emit(s, { t: "keybonus", seat, s: b });
      if (b === "rare") { s.keyRare = id; s.river.unshift({ id, k: "r", o: "v" }); emit(s, { t: "keyrare" }); } else if (b === "heart") { const c: Card = { id, k: "a", a: "KH", o: "p" }; gain(s, seat, c); emit(s, { t: "prize", seat, card: c }); } else if (b === "river") { const c: Card = { id, k: "r", o: "v" }; s.bonus.push(c); emit(s, { t: "medusa", seat, card: c }); } else campAsk(s, seat); break;
    }
    case "task": { const i = s.tasks.findIndex(t => t.id === m.task); if (i < 0) bad("选一张任务"); s.seats[seat].tasks.push(s.tasks.splice(i, 1)[0]); emit(s, { t: "newtask", seat }); break; }
  }
}
/** 把手牌收到某个魔像那里 */
function keep(s: State, seat: number, golem: number, id: number) { const c = drop(s, seat, id), t = s.tale!; t.golems[golem].kept.push({ at: t.at, card: { id: 0, k: c.k, o: c.o, ...(c.k === "n" ? { c: c.c, n: c.n } : {}) } }); emit(s, { t: "keep", seat, seat2: golem, card: c }); if (s.cfg.stage === "E") { s.gems!.push(golem); emit(s, { t: "golemgem", seat: golem }); } }
function useDisc(s: State, seat: number, m: DiscMove, r: Rng) {
  const p = s.seats[seat], ids = [...new Set(m.cards ?? [])], only = () => { if (ids.length !== 1) bad("选一张牌"); return cardOf(s, seat, ids[0]); }, mate = () => { const to = m.to ?? -1; if (!Number.isInteger(to) || !s.seats[to] || to === seat) bad("选另一个魔像"); return to; };
  const pay = () => { p.discs -= DISC_TWO.includes(m.use) ? 2 : 1; emit(s, { t: "disc", seat, s: m.use }); }, play = (extra: Laid) => { const c = only(), row = m.row ?? -1; if (![0, 1, 2].includes(row)) bad("没有这一行"); const why = fieldWhy(s, seat, c, row, { flip: m.flip, ...extra }); if (why) bad(why); pay(); lay(s, seat, { type: "PLAY", card: c.id, to: row, ...(m.flip ? { flip: true } : {}), ...(extra.face ? { face: true } : {}) }, r, extra); };
  switch (m.use) {
    case "draw": { const l = m.from ?? [], own = l.filter(x => x === "own").length, n = drawCount(s, seat); if (l.length !== n || !l.every(x => x === "own" || x === "rand") || own > (seat === 2 ? 0 : p.deck.length) || n - own > (tipOn(s.tale!, seat, "rand") ? s.random.length : 0)) bad("选好从哪里抽"); pay(); for (const x of l) if (x === "own") drawOne(s, seat); else { const c = s.random.shift()!; gain(s, seat, c); emit(s, { t: "draw", seat, seat2: seat, to: [seat], card: c, s: "rand" }); } break; }
    case "give": { const to = mate(); if (!ids.length || ids.length > 1 && !tipOn(s.tale!, seat, "any")) bad("只能送一张"); const l = ids.map(id => cardOf(s, seat, id)); pay(); for (const c of l) { drop(s, seat, c.id); gain(s, to, c); emit(s, { t: "give", seat, seat2: to, to: [seat, to], card: c }); } break; }
    case "free": { const c = only(); if (c.k === "a") bad("能力牌不能这样放"); play({ cur: [] }); break; }
    case "down": play({ face: true, force: true, cur: [] }); break;
    case "store": { const c = only(), to = mate(), why = keepWhy(s.tale!, to, c); if (why) bad(why); pay(); keep(s, seat, to, c.id); break; }
    case "river": { const i = s.river.findIndex(c => c.id === ids[0]); if (i < 0 || ids.length !== 1) bad("选河里的一张牌"); pay(); const c = s.river.splice(i, 1)[0]; gain(s, seat, c); emit(s, { t: "kraken", seat, card: c }); break; }
    case "lend": { const to = mate(); pay(); s.seats[to].discs++; emit(s, { t: "lend", seat, seat2: to }); break; }
    case "sweep": { const l = sweepRows(s), row = l.length === 1 ? l[0] : m.row ?? -1; if (!l.includes(row)) bad("选最右边的那一张"); pay(); const R = s.rows[row], c = R.cells.pop()!; toDiscard(s, [c.card, ...c.under]); if (c.camp) R.camp = -1; emit(s, { t: "wreck", row, i: R.cells.length, ...(c.card ? { card: c.card } : {}) }); break; }
    case "four": pay(); s.four = true; break; default: bad("没有这种用法");
  }
}
/** 圆片能放的地方：场上的格子、河、某种宝石、某一族、弃牌堆、某人的牌库 */
const SPOT = /^(f[0-2]-[0-7]|v|x|j:[a-z0-9]{2,5}|e:[A-F][1-4]|d[0-3])$/;
export function apply(s: State, seat: number, m: Move, r: Rng) {
  if (!m || typeof m !== "object") bad("请求格式错误");
  if (m.type === "LIGHT" || m.type === "OPEN" || m.type === "OUT") { const t = s.tale ?? bad("故事模式才能强化魔像"); improve(t, m); if (m.type === "OPEN" && m.hex === "disc" && !s.result) s.seats[1].discs++; s.seq++; return; }
  if (s.result) bad("这一局已经结束了");
  if (m.type === "HOLD") { if (!s.tale) bad("请求格式错误"); s.hold = m.on === true; s.seq++; return; }
  if (m.type === "GIVEUP") { lose(s, s.cfg.solo ? "这一局到这里为止" : "大家决定到这里为止"); return; }
  if (["PLAY", "JEWEL", "ABILITY", "STORE", "GEM", "DISC"].includes(m.type)) s.gifts = 0;
  if (m.type === "MARK") {
    const p = s.seats[seat] ?? bad("请先坐下"); if (s.cfg.solo) bad("单人玩不用圆片沟通"); if (!s.markOn) bad("拿到第一颗星星才能用圆片"); const plus = s.cfg.stage === "E" && s.cfg.level === "plus", max = plus ? 1 : 2 - (s.cfg.stage === "F" && s.discsOn[p.col] === "seat" ? 1 : 0);
    if (!Number.isInteger(m.i) || m.i < 0 || m.i >= max) bad("没有这枚圆片"); if (m.at !== null && (typeof m.at !== "string" || !SPOT.test(m.at) || plus && !/^[fv]/.test(m.at))) bad("圆片不能放在这里"); p.marks[m.i] = m.at; s.seq++; return;
  }
  if (m.type === "FIRST") { if (s.step !== "first" || !s.seats[seat]) bad("先手已经定了"); s.start = s.seat = seat; emit(s, { t: "first", seat }); begin(s); return; }
  if (m.type === "DRAW") {
    const p = s.seats[m.seat]; if (s.tale) bad("故事模式要在自己的回合用圆片"); if (!s.markOn) bad("拿到第一颗星星才能用圆片"); if (!s.cfg.solo || !p || !["turn", "second", "ask", "first"].includes(s.step)) return bad("现在不能抽牌"); const F = s.cfg.stage === "F"; if (p.discs <= (F ? 1 : 0)) bad("这一席的圆片用完了"); if (!p.deck.length) bad("牌库是空的"); p.discs--; emit(s, { t: "disc", seat: m.seat }); drawOne(s, m.seat); if (F) drawOne(s, m.seat); if (s.step === "turn") stuck(s); return;
  }
  if (m.type === "ANSWER") { if (s.step !== "ask") bad("现在不用选"); const a = s.ask!; const back = s.todo; s.todo = []; try { answer(s, seat, m, r); } catch (e) { s.todo = back; s.ask = a; throw e; } s.todo.push(...back); run(s, r); return; }
  if (seat !== s.seat) bad("还没轮到你");
  if (m.type === "DISC") {
    const why = discWhy(s, seat, m.use); if (why) bad(why); const was = s.step, rest = s.todo.splice(0); useDisc(s, seat, m, r); if (s.result) return;
    const asks = s.todo.splice(0), rows = s.touched.filter(x => complete(s, x)); s.touched = []; s.todo.push(...asks, ...rows.map(row => ({ t: "row", row } as Todo)), { t: was === "after" ? "after" : "back" }, ...rest); run(s, r); return;
  }
  if (s.step === "after") { if (m.type !== "STOP") bad("这回合出过牌了，还能用圆片，或者结束回合"); run(s, r); return; }
  if (s.step !== "turn" && s.step !== "second") bad("现在不能出牌");
  if (s.step === "second") { if (m.type === "STOP") { if (twice(s, seat) === "must" && allPlays(s, seat).length) bad("节日里必须出两张"); finish(s); run(s, r); return; } if (m.type !== "PLAY") bad("第二张只能放进场地或河里"); }
  switch (m.type) {
    case "PLAY": {
      if (!(typeof m.to === "number" && [0, 1, 2].includes(m.to) || m.to === "river")) bad("没有这个地方"); const second = s.step === "second", mode = twice(s, seat);
      if (!second && mode === "must" && !firstOk(s, seat).some(x => x.card === m.card && x.to === m.to && !!x.flip === !!m.flip && !!x.face === !!m.face)) { const c = cardOf(s, seat, m.card), why = m.to === "river" ? riverWhy(s, c) : fieldWhy(s, seat, c, m.to as number, m); bad(why ?? "节日里要出两张，这样放第二张就接不上了"); }
      lay(s, seat, m, r); if (s.result) return; if (!second && mode !== 1) s.todo.push({ t: "second" }); else { const asks = s.todo.splice(0); finish(s); s.todo.unshift(...asks); }
      run(s, r); return;
    }
    case "ABILITY": ability(s, seat, m, r); break;
    case "JEWEL": {
      const ids = [...new Set(m.cards)], cards = ids.map(id => cardOf(s, seat, id)); if (!Object.hasOwn(RECIPES, m.recipe) || !openRecipes(s).includes(m.recipe)) bad("这颗宝石现在做不了"); if (!canMake(s, seat, m.recipe, cards)) bad(`这几张牌不够做「${RECIPES[m.recipe].name}」`); const cat = !targets(s).length && catTakes(s); if (!cat && !targets(s, m.recipe).includes(m.target)) bad("选一个还没有宝石的族"); hush = !!s.tale;
      try {
      for (const id of ids) s.river.push(drop(s, seat, id)); emit(s, { t: "craft", seat, cards, s: m.recipe }); if (m.recipe !== "four" && m.recipe !== "town2") s.used.push(m.recipe); if (cat) { s.catGem = m.recipe; s.stats.jewels++; emit(s, { t: "catgem", seat, s: m.recipe }); } else giveJewel(s, seat, m.target, m.recipe); if (["same3", "diff3", "trio"].includes(m.recipe)) did(s, seat, "jewel"); if (m.recipe === "r159" && s.cfg.stage !== "F") gainStar(s, seat, "r159"); handDone(s, seat);
      } finally { hush = false; }
      break;
    }
    case "GIVE": { const c = cardOf(s, seat, m.card), why = giveWhy(s, seat, c); if (why) bad(why); if (!s.seats[m.to] || m.to === seat) bad("选一个队友"); if (!freeGive(s, seat, c)) s.hearts--; s.gifts = (s.gifts ?? 0) + 1; drop(s, seat, c.id); gain(s, m.to, c); emit(s, { t: "give", seat, seat2: m.to, to: [seat, m.to], card: c }); break; }
    case "STORE": { const t = s.tale ?? bad("故事模式才能收藏"), c = cardOf(s, seat, m.card), why = keepWhy(t, seat, c); if (why) bad(why); keep(s, seat, seat, c.id); break; }
    case "GEM": { if (!gemReady(s, seat).includes(m.from)) bad("没有这颗宝石"); if (!targets(s).includes(m.target)) bad("选一个还没有宝石的族"); hush = true; try { if (m.from === "cat") s.tale!.cat = 2; else s.gems = s.gems!.filter(g => g !== seat); giveJewel(s, seat, m.target, m.from === "cat" ? "cat" : "store"); } finally { hush = false; } break; }
    default: bad("请求格式错误");
  }
  if (s.tale && checkWin(s)) return;
  if (s.result) return; const asks = s.todo.splice(0); finish(s); s.todo.unshift(...asks); run(s, r);
}
/** 带上演出：返回这一步里依次发生的事，和每件事发生时的样子 */
export function applyFilm(s: State, seat: number, m: Move, r: Rng) { const old = film; film = []; try { apply(s, seat, m, r); return film; } finally { film = old; } }
export function silently<T>(f: () => T): T { const old = quiet; quiet = true; try { return f(); } finally { quiet = old; } }
/** 现在在等谁 */
export const waiting = (s: State): number[] => s.step === "over" ? [] : s.step === "first" ? s.seats.map((_, i) => i) : s.step === "ask" ? [s.ask!.seat] : [s.seat];
export const taskName = (k: TaskKind) => TASKS[k].name;

/** 过关后这一局做到的挑战 */
export function feats(s: State): string[] {
  if (!s.result?.win || s.cfg.stage === "P") return []; const st = s.cfg.stage, out: string[] = [];
  if (!s.left.length) out.push("full"); if (s.awake.length > 2 && [...s.awake, ...(s.town ? [s.town] : [])].every(a => a.jewel)) out.push("purest"); if (s.hearts === 3) out.push("kind"); if (shared(s).length + (s.town ? 1 : 0) >= 9) out.push("nine");
  if (!s.stats.rareTop) out.push("bare"); if (st === "C" && !s.stats.wild) out.push("honest"); if (st === "D" && !s.stats.over) out.push("exact"); if (s.bonus.length >= 3) out.push("dry"); return out;
}
