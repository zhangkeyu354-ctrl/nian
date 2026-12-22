/**
 * UNO 规则引擎：纯函数，不读时钟、不用 Math.random（随机数全部来自 seed）。
 * 规则依据：docs/uno/UNO_调研_版本规则美术音效_2026-12-13.md
 *  - classic：Mattel 现行经典版（108 张），房规做成开关
 *  - mercy：UNO Show 'Em No Mercy 无情版（168 张）
 *  - flip：第二阶段再做
 */

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 10;
export const HAND_SIZE = 7;
/** 无情版：手牌达到这么多张直接出局 */
export const MERCY_LIMIT = 25;

export type Mode = "classic" | "mercy" | "flip";
/** 亮面四色 r 红 y 黄 g 绿 b 蓝；Flip 暗面四色 p 粉 t 青 o 橙 u 紫 */
export type Color = "r" | "y" | "g" | "b" | "p" | "t" | "o" | "u";
export const COLORS: Color[] = ["r", "y", "g", "b"];
export const DARK_COLORS: Color[] = ["p", "t", "o", "u"];
export const COLOR_NAME: Record<Color, string> = { r: "红", y: "黄", g: "绿", b: "蓝", p: "粉", t: "青", o: "橙", u: "紫" };

/**
 * 牌面种类
 * n=数字；skip 跳过；rev 反转；d2 +2；w 万能；w4 万能+4
 * 无情版：d4 彩色+4；dall 弃同色；skall 全员跳过；wr4 万能反转+4；w6 万能+6；w10 万能+10；wroul 万能颜色轮盘
 */
export type Kind = "n" | "skip" | "rev" | "d2" | "w" | "w4" | "d4" | "dall" | "skall" | "wr4" | "w6" | "w10" | "wroul"
  /** Flip：d1 +1；wd2 万能+2；flip 翻转；d5 +5；wdc 万能抽色（暗面的全员跳过沿用 skall） */
  | "d1" | "wd2" | "flip" | "d5" | "wdc";
export type Face = Omit<Card, "id">;
export interface Card { id: number; k: Kind; c: Color | null; v: number }

export const isWild = (k: Kind) => k === "w" || k === "w4" || k === "wr4" || k === "w6" || k === "w10" || k === "wroul" || k === "wd2" || k === "wdc";
/** 罚牌张数（能叠加的牌） */
export const drawValue = (k: Kind): number => (k === "d1" ? 1 : k === "d2" || k === "wd2" ? 2 : k === "d4" || k === "w4" || k === "wr4" ? 4 : k === "d5" ? 5 : k === "w6" ? 6 : k === "w10" ? 10 : 0);
export const KIND_NAME: Record<Kind, string> = {
  n: "数字", skip: "跳过", rev: "反转", d2: "+2", w: "万能", w4: "万能+4",
  d4: "+4", dall: "弃同色", skall: "全员跳过", wr4: "万能反转+4", w6: "万能+6", w10: "万能+10", wroul: "颜色轮盘",
  d1: "+1", wd2: "万能+2", flip: "翻转", d5: "+5", wdc: "万能抽色",
};
export const cardName = (x: Card) => (x.c ? COLOR_NAME[x.c] : "") + (x.k === "n" ? String(x.v) : KIND_NAME[x.k]);

/** 计分：数字面值；彩色功能 20；万能 50（经典和无情版相同） */
export const cardPoints = (x: Face, mode: Mode = "classic") => {
  if (x.k === "n") return x.v;
  if (mode === "flip") return ({ d1: 10, skall: 30, w: 40, wd2: 50, wdc: 60 } as Partial<Record<Kind, number>>)[x.k] ?? 20;
  return isWild(x.k) ? 50 : 20;
};
/** 无情版：每淘汰一人，赢家多得 250 */
export const MERCY_KO_POINTS = 250;

type Spec = [Kind, Color | null, number, number]; // 种类、颜色、点数、张数
/** 经典版 108 张：每色 0×1、1–9×2、跳过/反转/+2 各×2；万能×4、万能+4×4 */
function classicSpecs(): Spec[] {
  const out: Spec[] = [];
  for (const c of COLORS) {
    out.push(["n", c, 0, 1]);
    for (let v = 1; v <= 9; v++) out.push(["n", c, v, 2]);
    out.push(["skip", c, 0, 2], ["rev", c, 0, 2], ["d2", c, 0, 2]);
  }
  out.push(["w", null, 0, 4], ["w4", null, 0, 4]);
  return out;
}
/**
 * 无情版 168 张（CHECK_REQUIRED：张数按网上整理的清单，总数 168 已核对）：
 * 每色 0–9 各×2（80）、跳过×3、反转×3、+2×3、彩色+4×2、弃同色×3、全员跳过×2；
 * 万能反转+4×8、万能+6×4、万能+10×4、颜色轮盘×8
 */
function mercySpecs(): Spec[] {
  const out: Spec[] = [];
  for (const c of COLORS) {
    for (let v = 0; v <= 9; v++) out.push(["n", c, v, 2]);
    out.push(["skip", c, 0, 3], ["rev", c, 0, 3], ["d2", c, 0, 3], ["d4", c, 0, 2], ["dall", c, 0, 3], ["skall", c, 0, 2]);
  }
  out.push(["wr4", null, 0, 8], ["w6", null, 0, 4], ["w10", null, 0, 4], ["wroul", null, 0, 8]);
  return out;
}
/**
 * Flip 112 张双面牌：亮面每色 1–9 各×2、+1/反转/跳过/翻转 各×2，万能×4、万能+2×4；
 * 暗面每色 1–9 各×2、+5/反转/全员跳过/翻转 各×2，万能×4、万能抽色×4。亮暗两面随机配对（按种子）。
 */
function flipSpecs(dark: boolean): Spec[] {
  const out: Spec[] = [];
  for (const c of dark ? DARK_COLORS : COLORS) {
    for (let v = 1; v <= 9; v++) out.push(["n", c, v, 2]);
    out.push([dark ? "d5" : "d1", c, 0, 2], ["rev", c, 0, 2], [dark ? "skall" : "skip", c, 0, 2], ["flip", c, 0, 2]);
  }
  out.push(["w", null, 0, 4], [dark ? "wdc" : "wd2", null, 0, 4]);
  return out;
}
export function buildFlipDark(): Face[] {
  const out: Face[] = [];
  for (const [k, c, v, n] of flipSpecs(true)) for (let i = 0; i < n; i++) out.push({ k, c, v });
  return out;
}
export function buildDeck(mode: Mode): Card[] {
  if (mode === "flip") {
    const cards: Card[] = [];
    for (const [k, c, v, n] of flipSpecs(false)) for (let i = 0; i < n; i++) cards.push({ id: cards.length, k, c, v });
    return cards;
  }
  const cards: Card[] = [];
  for (const [k, c, v, n] of mode === "mercy" ? mercySpecs() : classicSpecs()) for (let i = 0; i < n; i++) cards.push({ id: cards.length, k, c, v });
  return cards;
}
export const DECK_SIZE: Record<Mode, number> = { classic: 108, mercy: 168, flip: 112 };

/** 房间设置 */
export interface UNRules {
  mode: Mode;
  /** 叠加罚牌：+2 接 +2、+4 接 +4（官方说是房规；无情版固定开，且可接更大的） */
  stack: boolean;
  /** 叠加时允许 +2 上接 +4（经典版） */
  stackMix: boolean;
  /** +4 质疑（官方规则；经典版） */
  challenge: boolean;
  /** 7 换手、0 传手（经典版房规；无情版固定开） */
  sevenZero: boolean;
  /** 抢出：手里有和桌面完全相同的牌可以插队出 */
  jumpIn: boolean;
  /** 摸到能出为止（经典版房规；无情版固定开） */
  drawUntil: boolean;
  /** 0=打一局定胜负（现行官方）；500 / 1000 = 累计分数 */
  target: 0 | 500 | 1000;
  /** 全部打完才结束：先出完的人记名次退场，其余人接着打，直到只剩一人（房规，默认关） */
  playOut: boolean;
}
export const DEFAULT_RULES: UNRules = { mode: "classic", stack: true, stackMix: true, challenge: true, sevenZero: false, jumpIn: false, drawUntil: false, target: 0, playOut: false };
export function normalizeRules(r: Partial<UNRules> | undefined): UNRules {
  const mode: Mode = r?.mode === "mercy" ? "mercy" : r?.mode === "flip" ? "flip" : "classic";
  const target = r?.target === 500 || r?.target === 1000 ? r.target : 0;
  const playOut = !!r?.playOut;
  if (mode === "mercy") return { mode, playOut, stack: true, stackMix: true, challenge: false, sevenZero: true, jumpIn: !!r?.jumpIn, drawUntil: true, target };
  // Flip：没有 0，不做 7-0；叠加只允许同种罚牌（+1 接 +1、+5 接 +5、万能+2 接万能+2）
  if (mode === "flip") return { mode, target, playOut, stack: r?.stack ?? DEFAULT_RULES.stack, stackMix: false, challenge: r?.challenge ?? DEFAULT_RULES.challenge, sevenZero: false, jumpIn: !!r?.jumpIn, drawUntil: !!r?.drawUntil };
  return {
    mode, target, playOut,
    stack: r?.stack ?? DEFAULT_RULES.stack,
    stackMix: r?.stackMix ?? DEFAULT_RULES.stackMix,
    challenge: r?.challenge ?? DEFAULT_RULES.challenge,
    sevenZero: !!r?.sevenZero, jumpIn: !!r?.jumpIn, drawUntil: !!r?.drawUntil,
  };
}

export interface UNPlayer {
  name: string;
  hand: Card[];
  /** 整场累计分 */
  total: number;
  /** 已喊 UNO（手里剩 1 张时有效） */
  uno: boolean;
  /** 无情版：被淘汰（本局） */
  out: boolean;
  /** 全部打完模式：本局第几个出完（1 起），还没出完是 null */
  place: number | null;
  /** 本局结算后已确认 */
  ready: boolean;
}

/** PLAY=正常出牌；ROULETTE=颜色轮盘的下家选颜色；ROUND_END=本局结算；FINISHED=整场结束 */
export type Phase = "PLAY" | "ROULETTE" | "ROUND_END" | "FINISHED";

export type UNEvent =
  | { seq: number; t: "play"; by: number; card: Card; color: Color; jump?: boolean; uno?: boolean }
  | { seq: number; t: "draw"; by: number; n: number; why: "turn" | "penalty" | "uno" | "challenge" | "roulette" }
  | { seq: number; t: "pass"; by: number }
  | { seq: number; t: "skip"; by: number; all?: boolean }
  | { seq: number; t: "reverse"; by: number; dir: 1 | -1 }
  | { seq: number; t: "challenge"; by: number; target: number; ok: boolean }
  | { seq: number; t: "uno"; by: number }
  | { seq: number; t: "catch"; by: number; target: number }
  | { seq: number; t: "swap"; by: number; target: number }
  | { seq: number; t: "rotate"; by: number; dir: 1 | -1 }
  | { seq: number; t: "discardAll"; by: number; n: number; color: Color }
  | { seq: number; t: "out"; by: number }
  | { seq: number; t: "finish"; by: number; place: number }
  | { seq: number; t: "roulette"; by: number; color: Color; n: number }
  | { seq: number; t: "shuffle"; by: number }
  | { seq: number; t: "round"; by: number; round: number }
  | { seq: number; t: "flip"; by: number; side: "light" | "dark" };

export interface RoundResult {
  round: number;
  winner: number;
  /** 每人本局剩余手牌 */
  hands: Card[][];
  /** 本局得分（只有赢家有分；全部打完模式里每个出完的人都有） */
  scores: number[];
  /** 本局被淘汰的人（无情版） */
  outs: number[];
  totals: number[];
  /** 全部打完模式：本局名次（座位号，从第一名排到最后） */
  order?: number[];
}

export interface UNState {
  seed: number;
  rules: UNRules;
  round: number;
  players: UNPlayer[];
  /** 摸牌堆（末尾是顶） */
  deck: Card[];
  /** 弃牌堆（末尾是顶） */
  discard: Card[];
  /** 无情版：出局的人的手牌，摸牌堆用完时洗回去 */
  aside: Card[];
  /** 当前要跟的颜色（万能牌选的颜色） */
  color: Color;
  dir: 1 | -1;
  start: number;
  turn: number;
  phase: Phase;
  /** 累计待摸的罚牌张数（0=没有） */
  pending: number;
  /** 最后一张罚牌的张数（无情版：只能接相同或更大的） */
  pendingTop: number;
  /** 可被质疑的万能+4：by=出牌的人，illegal=出的时候手里有当时的颜色 */
  challengeable: { by: number; illegal: boolean } | null;
  /** 本回合摸到的那张能出的牌（只能出它或者过） */
  drawnId: number | null;
  /** 颜色轮盘：谁来选颜色 */
  roulette: { by: number; victim: number; why?: "flip" } | null;
  /** Flip：当前朝上的一面；other=每张牌另一面（按牌 id） */
  side: "light" | "dark";
  other: Record<number, Face>;
  /** Flip 万能抽色：下家要一直摸到当前颜色为止 */
  drawColor: boolean;
  /** 剩 1 张没喊 UNO、还能被抓的人 */
  unoWindow: number | null;
  /** 随机数计数（洗牌用） */
  shuffles: number;
  log: UNEvent[];
  seq: number;
  results: RoundResult[];
  ranking: number[] | null;
  /** 本局按先后出局的人（无情版） */
  outOrder: number[];
  /** 全部打完模式：本局先出完的人已经拿到的分 */
  gains: number[];
}

export type Command =
  | { type: "PLAY"; actor: number; id: number; color?: Color; target?: number; uno?: boolean }
  | { type: "DRAW"; actor: number }
  | { type: "PASS"; actor: number }
  | { type: "CHALLENGE"; actor: number }
  | { type: "PICK"; actor: number; color: Color }
  | { type: "UNO"; actor: number }
  | { type: "CATCH"; actor: number; target: number }
  | { type: "READY"; actor: number };

export type DistOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
const fail = (msg: string): never => { throw new Error(msg); };

/** mulberry32 */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle<T>(xs: T[], seed: number): T[] {
  const a = [...xs];
  const r = rng(seed);
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function createUN(names: string[], opts: { seed: number; rules?: Partial<UNRules>; start?: number }): UNState {
  const n = names.length;
  if (n < MIN_PLAYERS || n > MAX_PLAYERS) fail(`UNO 需要 ${MIN_PLAYERS}–${MAX_PLAYERS} 人`);
  const s: UNState = {
    seed: opts.seed, rules: normalizeRules(opts.rules), round: 0,
    players: names.map((name) => ({ name, hand: [], total: 0, uno: false, out: false, place: null, ready: false })),
    deck: [], discard: [], aside: [], color: "r", dir: 1, start: ((opts.start ?? 0) % n + n) % n, turn: 0, phase: "PLAY",
    pending: 0, pendingTop: 0, challengeable: null, drawnId: null, roulette: null, unoWindow: null,
    side: "light", other: {}, drawColor: false,
    shuffles: 0, log: [], seq: 0, results: [], ranking: null, outOrder: [], gains: names.map(() => 0),
  };
  return startRound(s, s.start);
}

function startRound(s: UNState, start: number): UNState {
  const round = s.round + 1;
  const deck = shuffle(buildDeck(s.rules.mode), (s.seed + round * 7919) >>> 0);
  const players = s.players.map((p) => ({ ...p, hand: [] as Card[], uno: false, out: false, place: null, ready: false }));
  for (let i = 0; i < HAND_SIZE; i++) for (const p of players) p.hand.push(deck.pop()!);
  // 起始牌：翻到数字牌为止（现行官方），翻到的功能牌洗回牌堆底
  const skipped: Card[] = [];
  let top = deck.pop()!;
  while (top.k !== "n") { skipped.push(top); top = deck.pop()!; }
  // Flip：给每张亮面配一个随机暗面
  const other: Record<number, Face> = {};
  if (s.rules.mode === "flip") shuffle(buildFlipDark(), (s.seed * 7 + round * 104723) >>> 0).forEach((f, i) => { other[i] = f; });
  const out: UNState = {
    ...s, round, players, deck: [...skipped, ...deck], discard: [top], aside: [], color: top.c!, dir: 1, start, turn: start, phase: "PLAY",
    pending: 0, pendingTop: 0, challengeable: null, drawnId: null, roulette: null, unoWindow: null,
    side: "light", other, drawColor: false, outOrder: [], gains: players.map(() => 0),
  };
  return event(out, { t: "round", by: start, round });
}

function event(s: UNState, e: DistOmit<UNEvent, "seq">): UNState {
  const seq = s.seq + 1;
  s.seq = seq;
  s.log = [...s.log, { ...e, seq } as UNEvent].slice(-40);
  return s;
}

/** 翻转：所有牌（牌堆、弃牌堆、手牌）一起翻到另一面；弃牌堆顶那张翻过来仍在顶上 */
function flipAll(s: UNState) {
  const other: Record<number, Face> = {};
  const sw = (c: Card): Card => { const o = s.other[c.id]; other[c.id] = { k: c.k, c: c.c, v: c.v }; return { id: c.id, ...o }; };
  s.deck = s.deck.map(sw);
  s.discard = s.discard.map(sw);
  s.aside = s.aside.map(sw);
  for (const p of s.players) p.hand = p.hand.map(sw);
  s.other = other;
  s.side = s.side === "light" ? "dark" : "light";
}
export const sideColors = (s: { side?: "light" | "dark" }) => (s.side === "dark" ? DARK_COLORS : COLORS);

const clone = (s: UNState): UNState => ({
  ...s,
  players: s.players.map((p) => ({ ...p, hand: [...p.hand] })),
  deck: [...s.deck], discard: [...s.discard], aside: [...s.aside], log: [...s.log], outOrder: [...s.outOrder], gains: [...s.gains],
});

export const top = (s: UNState) => s.discard[s.discard.length - 1];
/** 还在打的人：没出局，也没出完 */
const playing = (p: UNPlayer) => !p.out && p.place === null;
export const active = (s: UNState) => s.players.map((p, i) => (playing(p) ? i : -1)).filter((i) => i >= 0);
/** 从 from 往当前方向数 step 个还在场的人 */
export function nextSeat(s: UNState, from: number, step = 1): number {
  const n = s.players.length;
  let i = from;
  for (let k = 0; k < step; k++) {
    let guard = 0;
    do { i = ((i + s.dir) % n + n) % n; guard++; } while (!playing(s.players[i]) && guard <= n);
  }
  return i;
}

/** 这张牌现在能不能正常出（不考虑抢出） */
export function canPlay(s: UNState, seat: number, x: Card): boolean {
  if (s.phase !== "PLAY") return false;
  const t = top(s);
  if (s.pending > 0) {
    const dv = drawValue(x.k);
    if (!dv || !s.rules.stack) return false;
    if (s.rules.mode === "mercy") return dv >= s.pendingTop;
    if (s.rules.mode === "flip") return x.k === t.k;
    // 经典：+2 接 +2；+4 接 +4；开了混叠还能 +2 上接 +4
    if (t.k === "d2") return x.k === "d2" || (x.k === "w4" && s.rules.stackMix && legalW4(s, seat, x));
    if (t.k === "w4") return x.k === "w4";
    return false;
  }
  if (s.drawColor) return false;
  if (isWild(x.k)) return true;
  return x.c === s.color || (x.k === "n" ? t.k === "n" && t.v === x.v : x.k === t.k);
}
/** 经典版：万能+4 是否「合法」（手里没有当前颜色）——不合法也能出，只是会被质疑 */
function legalW4(s: UNState, seat: number, x: Card) {
  return !s.players[seat].hand.some((h) => h.id !== x.id && h.c === s.color);
}
/** 抢出：和桌面那张完全相同（同色同牌面，非万能） */
export function canJumpIn(s: UNState, seat: number, x: Card): boolean {
  if (!s.rules.jumpIn || s.phase !== "PLAY" || s.pending > 0 || seat === s.turn || !playing(s.players[seat])) return false;
  const t = top(s);
  return !isWild(x.k) && x.c === t.c && x.k === t.k && x.v === t.v;
}
export const playable = (s: UNState, seat: number) => {
  const hand = s.players[seat].hand;
  if (seat !== s.turn) return hand.filter((x) => canJumpIn(s, seat, x)).map((x) => x.id);
  if (s.drawnId !== null) return hand.filter((x) => x.id === s.drawnId && canPlay(s, seat, x)).map((x) => x.id);
  return hand.filter((x) => canPlay(s, seat, x)).map((x) => x.id);
};

/** 摸一张：牌堆空了先把弃牌堆（留顶）和出局的牌洗回去 */
function drawOne(s: UNState, seat: number): Card | null {
  if (!s.deck.length) {
    const rest = [...s.discard.slice(0, -1), ...s.aside];
    if (!rest.length) return null;
    s.shuffles++;
    s.deck = shuffle(rest, (s.seed * 31 + s.shuffles * 104729) >>> 0);
    s.discard = [top(s)];
    s.aside = [];
    event(s, { t: "shuffle", by: seat });
  }
  const c = s.deck.pop()!;
  s.players[seat].hand.push(c);
  s.players[seat].uno = false;
  if (s.unoWindow === seat) s.unoWindow = null;
  return c;
}
function drawN(s: UNState, seat: number, n: number, why: Extract<UNEvent, { t: "draw" }>["why"]) {
  let got = 0;
  for (let i = 0; i < n; i++) if (drawOne(s, seat)) got++;
  event(s, { t: "draw", by: seat, n: got, why });
  checkMercy(s, seat);
}
/** Flip 万能抽色：一直摸到当前颜色为止 */
function drawUntilColor(s: UNState, seat: number) {
  let n = 0;
  for (let guard = 0; guard < 200; guard++) {
    const c = drawOne(s, seat);
    if (!c) break;
    n++;
    if (c.c === s.color) break;
  }
  event(s, { t: "draw", by: seat, n, why: "roulette" });
}
/** 无情版：手牌 ≥25 张出局 */
function checkMercy(s: UNState, seat: number) {
  const p = s.players[seat];
  if (s.rules.mode !== "mercy" || p.out || p.hand.length < MERCY_LIMIT) return;
  p.out = true;
  s.outOrder.push(seat);
  s.aside.push(...p.hand);
  p.hand = [];
  p.uno = false;
  if (s.unoWindow === seat) s.unoWindow = null;
  event(s, { t: "out", by: seat });
}

/** 结束当前回合，轮到下一位（skip=再多跳过几人） */
function advance(s: UNState, from: number, skip = 0) {
  s.drawnId = null;
  s.turn = nextSeat(s, from, 1 + skip);
}

const handPoints = (s: UNState, hand: Card[]) => hand.reduce((a, x) => a + cardPoints(x, s.rules.mode), 0);
/** 检查本局是否结束 */
function checkRoundEnd(s: UNState): boolean {
  const winner = s.players.findIndex((p) => playing(p) && p.hand.length === 0);
  if (winner >= 0) {
    if (!s.rules.playOut) { endRound(s, winner); return true; }
    const place = s.players.filter((p) => p.place !== null).length + 1;
    s.players[winner].place = place;
    s.players[winner].uno = false;
    event(s, { t: "finish", by: winner, place });
  }
  const alive = active(s);
  if (alive.length <= 1) {
    const first = s.players.findIndex((p) => p.place === 1);
    endRound(s, first >= 0 ? first : alive[0], winner >= 0 ? winner : null);
    return true;
  }
  // 出完就按那一刻其他人手里的牌算分；最后一张带来的罚牌还没摸，不算进去
  if (winner >= 0) s.gains[winner] = alive.reduce((t, i) => t + handPoints(s, s.players[i].hand), 0);
  return false;
}
/** last：刚刚出完、让本局结束的人（他打出的罚牌由剩下的人摸）；null=别人全出局才结束 */
function endRound(s: UNState, winner: number, last: number | null = winner) {
  // 最后一张是罚牌：下家先摸完再算分
  if (s.pending > 0 && last !== null) {
    const victim = nextSeat(s, last);
    if (victim !== last) drawN(s, victim, s.pending, "penalty");
    s.pending = 0;
  }
  const outs = s.players.map((p, i) => (p.out ? i : -1)).filter((i) => i >= 0);
  const ko = s.rules.mode === "mercy" ? outs.length * MERCY_KO_POINTS : 0;
  let scores: number[];
  if (s.rules.playOut) {
    if (last !== null) s.gains[last] = active(s).reduce((t, i) => t + handPoints(s, s.players[i].hand), 0);
    scores = s.gains.map((g, i) => g + (i === winner ? ko : 0));
  } else {
    const pts = s.players.reduce((t, p, i) => (i === winner ? t : t + handPoints(s, p.hand)), 0) + ko;
    scores = s.players.map((_, i) => (i === winner ? pts : 0));
  }
  s.players.forEach((p, i) => { p.total += scores[i]; p.ready = false; });
  s.results = [...s.results, {
    round: s.round, winner, hands: s.players.map((p) => [...p.hand]), scores, outs, totals: s.players.map((p) => p.total),
    ...(s.rules.playOut ? { order: roundOrder(s, winner) } : {}),
  }];
  s.pending = 0; s.pendingTop = 0; s.challengeable = null; s.drawnId = null; s.roulette = null; s.unoWindow = null; s.drawColor = false;
  const done = s.rules.target === 0 || s.players.some((p) => p.total >= s.rules.target);
  if (done) {
    s.phase = "FINISHED";
    s.ranking = s.rules.target > 0
      ? s.players.map((_, i) => i).sort((a, b) => s.players[b].total - s.players[a].total || a - b)
      : roundOrder(s, winner);
  } else s.phase = "ROUND_END";
}
/** 本局名次：出完的人按先后、赢家、在场的人按剩余牌分少→多、出局的人按出局先后反序 */
function roundOrder(s: UNState, winner: number): number[] {
  const rank = (i: number) => {
    const p = s.players[i];
    if (p.place !== null) return p.place - 1000;
    if (i === winner) return -1;
    return p.out ? 1e6 - s.outOrder.indexOf(i) : handPoints(s, p.hand) * 100 + p.hand.length;
  };
  return s.players.map((_, i) => i).sort((a, b) => rank(a) - rank(b) || a - b);
}

export function reduceUN(state: UNState, cmd: Command): UNState {
  const s = clone(state);
  const a = cmd.actor;
  const me = s.players[a] ?? fail("没有这个座位");

  if (cmd.type === "READY") {
    if (s.phase !== "ROUND_END") fail("现在不用确认");
    me.ready = true;
    if (s.players.every((p) => p.ready)) {
      const start = (s.start + 1) % s.players.length;
      return startRound(s, start);
    }
    return s;
  }
  if (s.phase === "ROUND_END" || s.phase === "FINISHED") fail("这一局已经结束");
  if (me.out) fail("你已经出局了");
  // 最后一张是「翻转」、翻过来是万能牌时，出完的人还要选一次颜色
  if (me.place !== null && !(cmd.type === "PICK" && s.roulette?.victim === a)) fail("你已经出完了，看大家打完");

  if (cmd.type === "UNO") {
    if (me.hand.length > 2 || me.uno) fail("现在不用喊 UNO");
    if (me.hand.length === 2 && s.turn !== a) fail("轮到你出倒数第二张时再喊");
    me.uno = true;
    if (s.unoWindow === a) s.unoWindow = null;
    return event(s, { t: "uno", by: a });
  }
  if (cmd.type === "CATCH") {
    const t = cmd.target;
    if (s.unoWindow !== t || t === a) fail("现在抓不了");
    const p = s.players[t];
    if (p.hand.length !== 1 || p.uno) fail("现在抓不了");
    s.unoWindow = null;
    event(s, { t: "catch", by: a, target: t });
    drawN(s, t, 2, "uno");
    checkRoundEnd(s);
    return s;
  }

  if (cmd.type === "PICK") {
    if (s.phase !== "ROULETTE" || !s.roulette || s.roulette.victim !== a) fail("现在不用选颜色");
    if (!sideColors(s).includes(cmd.color)) fail("没有这个颜色");
    if (s.roulette?.why === "flip") {
      // 翻过来顶上是万能牌：打出翻转的人选颜色
      s.color = cmd.color;
      s.roulette = null;
      s.phase = "PLAY";
      if (checkRoundEnd(s)) return s;
      advance(s, a);
      return s;
    }
    const victim = a;
    let n = 0;
    let hit = false;
    for (let guard = 0; guard < 300 && !hit; guard++) {
      const c = drawOne(s, victim);
      if (!c) break;
      n++;
      if (c.c === cmd.color) hit = true;
      if (s.rules.mode === "mercy" && me.hand.length >= MERCY_LIMIT) break;
    }
    s.roulette = null;
    s.phase = "PLAY";
    event(s, { t: "roulette", by: victim, color: cmd.color, n });
    checkMercy(s, victim);
    if (checkRoundEnd(s)) return s;
    advance(s, victim);
    return s;
  }
  if (s.phase !== "PLAY") fail("现在不能这样做");

  // 任何“正式行动”都会关掉抓 UNO 的窗口（被抓的人自己补喊除外）
  const closeWindow = () => { if (s.unoWindow !== null && s.unoWindow !== a) s.unoWindow = null; };

  if (cmd.type === "CHALLENGE") {
    if (s.turn !== a || !s.challengeable) fail("现在不能质疑");
    const { by, illegal } = s.challengeable!;
    closeWindow();
    s.challengeable = null;
    event(s, { t: "challenge", by: a, target: by, ok: illegal });
    if (s.drawColor) {
      s.drawColor = false;
      if (illegal) {
        drawUntilColor(s, by);
        if (checkRoundEnd(s)) return s;
        return s;
      }
      drawUntilColor(s, a);
      drawN(s, a, 2, "challenge");
      if (checkRoundEnd(s)) return s;
      advance(s, a);
      return s;
    }
    if (illegal) {
      drawN(s, by, s.pending, "challenge");
      s.pending = 0; s.pendingTop = 0;
      if (checkRoundEnd(s)) return s;
      // 质疑成功：轮到质疑者正常出牌
      return s;
    }
    drawN(s, a, s.pending + 2, "challenge");
    s.pending = 0; s.pendingTop = 0;
    if (checkRoundEnd(s)) return s;
    advance(s, a);
    return s;
  }

  if (cmd.type === "DRAW") {
    if (s.turn !== a) fail("还没轮到你");
    if (s.drawnId !== null) fail("已经摸过牌了");
    closeWindow();
    s.challengeable = null;
    if (s.drawColor) {
      s.drawColor = false;
      drawUntilColor(s, a);
      if (checkRoundEnd(s)) return s;
      advance(s, a);
      return s;
    }
    if (s.pending > 0) {
      const n = s.pending;
      s.pending = 0; s.pendingTop = 0;
      drawN(s, a, n, "penalty");
      if (checkRoundEnd(s)) return s;
      advance(s, a);
      return s;
    }
    const until = s.rules.drawUntil;
    let n = 0;
    let got: Card | null = null;
    for (let guard = 0; guard < 300; guard++) {
      const c = drawOne(s, a);
      if (!c) break;
      n++;
      if (canPlay(s, a, c)) { got = c; break; }
      if (!until) break;
      if (s.rules.mode === "mercy" && me.hand.length >= MERCY_LIMIT) break;
    }
    event(s, { t: "draw", by: a, n, why: "turn" });
    checkMercy(s, a);
    if (checkRoundEnd(s)) return s;
    if (me.out || !got) { advance(s, a); return s; }
    s.drawnId = got.id;
    return s;
  }

  if (cmd.type === "PASS") {
    if (s.turn !== a || s.drawnId === null) fail("先摸牌才能过");
    event(s, { t: "pass", by: a });
    advance(s, a);
    return s;
  }

  // PLAY
  const card = me.hand.find((x) => x.id === cmd.id) ?? fail("你没有这张牌");
  const jump = a !== s.turn;
  if (jump) {
    if (!canJumpIn(s, a, card)) fail("还没轮到你");
  } else {
    if (s.drawnId !== null && card.id !== s.drawnId) fail("摸牌后只能出刚摸到的那张");
    if (!canPlay(s, a, card)) fail("这张牌现在不能出");
  }
  if (isWild(card.k) && (!cmd.color || !sideColors(s).includes(cmd.color))) fail("请选择颜色");
  const wasColor = s.color;
  const illegalW4 = (card.k === "w4" || card.k === "wd2" || card.k === "wdc") && s.players[a].hand.some((h) => h.id !== card.id && h.c === wasColor);
  closeWindow();
  if (s.unoWindow === a) s.unoWindow = null;
  me.hand = me.hand.filter((x) => x.id !== card.id);
  s.discard.push(card);
  s.color = isWild(card.k) ? cmd.color! : card.c!;
  s.challengeable = null;
  s.drawnId = null;
  if (cmd.uno && me.hand.length === 1) me.uno = true;
  event(s, { t: "play", by: a, card, color: s.color, jump: jump || undefined, uno: me.hand.length === 1 && me.uno ? true : undefined });
  if (jump) s.turn = a;

  // 剩 1 张没喊：打开抓的窗口
  if (me.hand.length === 1 && !me.uno) s.unoWindow = a;
  if (me.hand.length !== 1) me.uno = false;

  const mercy = s.rules.mode === "mercy";
  const n = active(s).length;

  // 弃同色：把手里同色的牌全部压到它下面
  if (card.k === "dall") {
    const same = me.hand.filter((x) => x.c === card.c);
    if (same.length) {
      me.hand = me.hand.filter((x) => x.c !== card.c);
      s.discard.splice(s.discard.length - 1, 0, ...same);
      event(s, { t: "discardAll", by: a, n: same.length, color: card.c! });
    }
    if (me.hand.length === 1 && !me.uno) s.unoWindow = a;
  }

  // 7 换手 / 0 传手
  if ((mercy || s.rules.sevenZero) && card.k === "n" && (card.v === 7 || card.v === 0) && me.hand.length > 0) {
    if (card.v === 7) {
      const t = cmd.target;
      if (t === undefined || t === a || !s.players[t] || !playing(s.players[t])) fail("请选择要换牌的人");
      [me.hand, s.players[t!].hand] = [s.players[t!].hand, me.hand];
      me.uno = false; s.players[t!].uno = false;
      if (s.unoWindow === a || s.unoWindow === t) s.unoWindow = null;
      event(s, { t: "swap", by: a, target: t! });
    } else {
      const seats = active(s);
      const hands = seats.map((i) => s.players[i].hand);
      // 每个人把手牌传给出牌方向上的下一位
      seats.forEach((i) => { const to = nextSeat(s, i); s.players[to].hand = hands[seats.indexOf(i)]; });
      seats.forEach((i) => { s.players[i].uno = false; });
      s.unoWindow = null;
      event(s, { t: "rotate", by: a, dir: s.dir });
    }
  }

  const dv = drawValue(card.k);
  // 最后一张是罚牌：先记账，结算时下家先摸完
  if (me.hand.length === 0 && dv && (!s.rules.playOut || n <= 2)) {
    if (card.k === "wr4") s.dir = s.dir === 1 ? -1 : 1;
    s.pending += dv;
  }
  if (checkRoundEnd(s)) return s;

  if (dv) {
    if (card.k === "wr4") s.dir = (s.dir === 1 ? -1 : 1);
    if (card.k === "wr4") event(s, { t: "reverse", by: a, dir: s.dir });
    s.pending += dv;
    s.pendingTop = dv;
    if ((card.k === "w4" || card.k === "wd2") && s.rules.challenge && !mercy) s.challengeable = { by: a, illegal: illegalW4 };
    // 关掉叠加：下家只能接受（或质疑），在下家的回合里点「摸 N 张」
    advance(s, a);
    return s;
  }
  if (card.k === "skip") { event(s, { t: "skip", by: nextSeat(s, a) }); advance(s, a, 1); return s; }
  if (card.k === "skall") {
    // 拿它当最后一张出完：自己不能再出，直接轮到下一个还在场的人
    if (me.place !== null) { advance(s, a); return s; }
    event(s, { t: "skip", by: a, all: true });
    s.turn = a;
    return s;
  }
  if (card.k === "rev") {
    s.dir = s.dir === 1 ? -1 : 1;
    event(s, { t: "reverse", by: a, dir: s.dir });
    if (n === 2) { s.turn = a; return s; } // 两人局：反转=跳过
    advance(s, a);
    return s;
  }
  if (card.k === "wdc") {
    s.drawColor = true;
    if (s.rules.challenge) s.challengeable = { by: a, illegal: illegalW4 };
    advance(s, a);
    return s;
  }
  if (card.k === "flip") {
    flipAll(s);
    event(s, { t: "flip", by: a, side: s.side });
    const t = top(s);
    if (isWild(t.k)) {
      // 翻过来顶上是万能牌：打出翻转的人来选颜色
      s.phase = "ROULETTE";
      s.roulette = { by: a, victim: a, why: "flip" };
      s.turn = a;
      return s;
    }
    s.color = t.c!;
    advance(s, a);
    return s;
  }
  if (card.k === "wroul") {
    const victim = nextSeat(s, a);
    s.phase = "ROULETTE";
    s.roulette = { by: a, victim };
    s.turn = victim;
    return s;
  }
  advance(s, a);
  return s;
}

// ───────── 视角（隐藏别人的手牌） ─────────
export interface UNViewPlayer { name: string; count: number; total: number; uno: boolean; out: boolean; place: number | null; ready: boolean }
export interface UNView {
  rules: UNRules;
  round: number;
  phase: Phase;
  players: UNViewPlayer[];
  hand: Card[];
  /** 我现在能出的牌 id */
  playable: number[];
  top: Card;
  /** 弃牌堆最近几张（做动画用） */
  recent: Card[];
  deckCount: number;
  color: Color;
  dir: 1 | -1;
  turn: number;
  pending: number;
  canChallenge: boolean;
  drawnId: number | null;
  roulette: { by: number; victim: number; why?: "flip" } | null;
  unoWindow: number | null;
  /** Flip：当前一面；别人手牌朝外的那一面（大家都看得到，自己的为 null）；牌堆顶露出的那一面 */
  side: "light" | "dark";
  backs: (Face[] | null)[];
  deckBack: Face | null;
  drawColor: boolean;
  log: UNEvent[];
  results: RoundResult[];
  ranking: number[] | null;
}
export function viewForUN(s: UNState, seat: number): UNView {
  const end = s.phase === "ROUND_END" || s.phase === "FINISHED";
  return {
    rules: s.rules, round: s.round, phase: s.phase,
    players: s.players.map((p) => ({ name: p.name, count: p.hand.length, total: p.total, uno: p.uno, out: p.out, place: p.place, ready: p.ready })),
    hand: s.players[seat]?.hand ?? [],
    playable: end || !s.players[seat] ? [] : playable(s, seat),
    top: top(s), recent: s.discard.slice(-4), deckCount: s.deck.length,
    color: s.color, dir: s.dir, turn: s.turn, pending: s.pending,
    canChallenge: !!s.challengeable && s.turn === seat,
    drawnId: s.turn === seat ? s.drawnId : null,
    roulette: s.roulette, unoWindow: s.unoWindow,
    side: s.side ?? "light", drawColor: !!s.drawColor,
    backs: s.rules.mode === "flip" ? s.players.map((p, i) => (i === seat ? null : p.hand.map((c) => s.other[c.id]))) : s.players.map(() => null),
    deckBack: s.rules.mode === "flip" && s.deck.length ? s.other[s.deck[s.deck.length - 1].id] ?? null : null,
    // 日志里换手/传手不含牌面；出局后的手牌不下发
    log: s.log, results: s.results, ranking: s.ranking,
  };
}
