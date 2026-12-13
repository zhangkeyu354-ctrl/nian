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

export type Mode = "classic" | "mercy";
export type Color = "r" | "y" | "g" | "b";
export const COLORS: Color[] = ["r", "y", "g", "b"];
export const COLOR_NAME: Record<Color, string> = { r: "红", y: "黄", g: "绿", b: "蓝" };

/**
 * 牌面种类
 * n=数字；skip 跳过；rev 反转；d2 +2；w 万能；w4 万能+4
 * 无情版：d4 彩色+4；dall 弃同色；skall 全员跳过；wr4 万能反转+4；w6 万能+6；w10 万能+10；wroul 万能颜色轮盘
 */
export type Kind = "n" | "skip" | "rev" | "d2" | "w" | "w4" | "d4" | "dall" | "skall" | "wr4" | "w6" | "w10" | "wroul";
export interface Card { id: number; k: Kind; c: Color | null; v: number }

export const isWild = (k: Kind) => k === "w" || k === "w4" || k === "wr4" || k === "w6" || k === "w10" || k === "wroul";
/** 罚牌张数（能叠加的牌） */
export const drawValue = (k: Kind): number => (k === "d2" ? 2 : k === "d4" || k === "w4" || k === "wr4" ? 4 : k === "w6" ? 6 : k === "w10" ? 10 : 0);
export const KIND_NAME: Record<Kind, string> = {
  n: "数字", skip: "跳过", rev: "反转", d2: "+2", w: "万能", w4: "万能+4",
  d4: "+4", dall: "弃同色", skall: "全员跳过", wr4: "万能反转+4", w6: "万能+6", w10: "万能+10", wroul: "颜色轮盘",
};
export const cardName = (x: Card) => (x.c ? COLOR_NAME[x.c] : "") + (x.k === "n" ? String(x.v) : KIND_NAME[x.k]);

/** 计分：数字面值；彩色功能 20；万能 50（经典和无情版相同） */
export const cardPoints = (x: Card) => (x.k === "n" ? x.v : isWild(x.k) ? 50 : 20);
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
export function buildDeck(mode: Mode): Card[] {
  const cards: Card[] = [];
  for (const [k, c, v, n] of mode === "mercy" ? mercySpecs() : classicSpecs()) for (let i = 0; i < n; i++) cards.push({ id: cards.length, k, c, v });
  return cards;
}
export const DECK_SIZE: Record<Mode, number> = { classic: 108, mercy: 168 };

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
}
export const DEFAULT_RULES: UNRules = { mode: "classic", stack: true, stackMix: true, challenge: true, sevenZero: false, jumpIn: false, drawUntil: false, target: 0 };
export function normalizeRules(r: Partial<UNRules> | undefined): UNRules {
  const mode: Mode = r?.mode === "mercy" ? "mercy" : "classic";
  const target = r?.target === 500 || r?.target === 1000 ? r.target : 0;
  if (mode === "mercy") return { mode, stack: true, stackMix: true, challenge: false, sevenZero: true, jumpIn: !!r?.jumpIn, drawUntil: true, target };
  return {
    mode, target,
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
  | { seq: number; t: "roulette"; by: number; color: Color; n: number }
  | { seq: number; t: "shuffle"; by: number }
  | { seq: number; t: "round"; by: number; round: number };

export interface RoundResult {
  round: number;
  winner: number;
  /** 每人本局剩余手牌 */
  hands: Card[][];
  /** 本局得分（只有赢家有分） */
  scores: number[];
  /** 本局被淘汰的人（无情版） */
  outs: number[];
  totals: number[];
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
  roulette: { by: number; victim: number } | null;
  /** 剩 1 张没喊 UNO、还能被抓的人 */
  unoWindow: number | null;
  /** 随机数计数（洗牌用） */
  shuffles: number;
  log: UNEvent[];
  seq: number;
  results: RoundResult[];
  ranking: number[] | null;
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
    players: names.map((name) => ({ name, hand: [], total: 0, uno: false, out: false, ready: false })),
    deck: [], discard: [], aside: [], color: "r", dir: 1, start: ((opts.start ?? 0) % n + n) % n, turn: 0, phase: "PLAY",
    pending: 0, pendingTop: 0, challengeable: null, drawnId: null, roulette: null, unoWindow: null,
    shuffles: 0, log: [], seq: 0, results: [], ranking: null,
  };
  return startRound(s, s.start);
}

function startRound(s: UNState, start: number): UNState {
  const round = s.round + 1;
  const deck = shuffle(buildDeck(s.rules.mode), (s.seed + round * 7919) >>> 0);
  const players = s.players.map((p) => ({ ...p, hand: [] as Card[], uno: false, out: false, ready: false }));
  for (let i = 0; i < HAND_SIZE; i++) for (const p of players) p.hand.push(deck.pop()!);
  // 起始牌：翻到数字牌为止（现行官方），翻到的功能牌洗回牌堆底
  const skipped: Card[] = [];
  let top = deck.pop()!;
  while (top.k !== "n") { skipped.push(top); top = deck.pop()!; }
  const out: UNState = {
    ...s, round, players, deck: [...skipped, ...deck], discard: [top], aside: [], color: top.c!, dir: 1, start, turn: start, phase: "PLAY",
    pending: 0, pendingTop: 0, challengeable: null, drawnId: null, roulette: null, unoWindow: null,
  };
  return event(out, { t: "round", by: start, round });
}

function event(s: UNState, e: DistOmit<UNEvent, "seq">): UNState {
  const seq = s.seq + 1;
  s.seq = seq;
  s.log = [...s.log, { ...e, seq } as UNEvent].slice(-40);
  return s;
}

const clone = (s: UNState): UNState => ({
  ...s,
  players: s.players.map((p) => ({ ...p, hand: [...p.hand] })),
  deck: [...s.deck], discard: [...s.discard], aside: [...s.aside], log: [...s.log],
});

export const top = (s: UNState) => s.discard[s.discard.length - 1];
export const active = (s: UNState) => s.players.map((p, i) => (p.out ? -1 : i)).filter((i) => i >= 0);
/** 从 from 往当前方向数 step 个还在场的人 */
export function nextSeat(s: UNState, from: number, step = 1): number {
  const n = s.players.length;
  let i = from;
  for (let k = 0; k < step; k++) {
    let guard = 0;
    do { i = ((i + s.dir) % n + n) % n; guard++; } while (s.players[i].out && guard <= n);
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
    // 经典：+2 接 +2；+4 接 +4；开了混叠还能 +2 上接 +4
    if (t.k === "d2") return x.k === "d2" || (x.k === "w4" && s.rules.stackMix && legalW4(s, seat, x));
    if (t.k === "w4") return x.k === "w4";
    return false;
  }
  if (isWild(x.k)) return true;
  return x.c === s.color || (x.k === "n" ? t.k === "n" && t.v === x.v : x.k === t.k);
}
/** 经典版：万能+4 是否「合法」（手里没有当前颜色）——不合法也能出，只是会被质疑 */
function legalW4(s: UNState, seat: number, x: Card) {
  return !s.players[seat].hand.some((h) => h.id !== x.id && h.c === s.color);
}
/** 抢出：和桌面那张完全相同（同色同牌面，非万能） */
export function canJumpIn(s: UNState, seat: number, x: Card): boolean {
  if (!s.rules.jumpIn || s.phase !== "PLAY" || s.pending > 0 || seat === s.turn || s.players[seat].out) return false;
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
/** 无情版：手牌 ≥25 张出局 */
function checkMercy(s: UNState, seat: number) {
  const p = s.players[seat];
  if (s.rules.mode !== "mercy" || p.out || p.hand.length < MERCY_LIMIT) return;
  p.out = true;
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

/** 检查本局是否结束 */
function checkRoundEnd(s: UNState): boolean {
  const alive = active(s);
  const winner = s.players.findIndex((p) => !p.out && p.hand.length === 0);
  if (winner >= 0) { endRound(s, winner); return true; }
  if (alive.length === 1) { endRound(s, alive[0]); return true; }
  return false;
}
function endRound(s: UNState, winner: number) {
  // 最后一张是罚牌：下家先摸完再算分
  if (s.pending > 0) {
    const victim = nextSeat(s, winner);
    if (victim !== winner) drawN(s, victim, s.pending, "penalty");
    s.pending = 0;
  }
  const outs = s.players.map((p, i) => (p.out ? i : -1)).filter((i) => i >= 0);
  const pts = s.players.reduce((t, p, i) => (i === winner ? t : t + p.hand.reduce((a, x) => a + cardPoints(x), 0)), 0)
    + (s.rules.mode === "mercy" ? outs.length * MERCY_KO_POINTS : 0);
  const scores = s.players.map((_, i) => (i === winner ? pts : 0));
  s.players.forEach((p, i) => { p.total += scores[i]; p.ready = false; });
  s.results = [...s.results, {
    round: s.round, winner, hands: s.players.map((p) => [...p.hand]), scores, outs, totals: s.players.map((p) => p.total),
  }];
  s.pending = 0; s.pendingTop = 0; s.challengeable = null; s.drawnId = null; s.roulette = null; s.unoWindow = null;
  const done = s.rules.target === 0 || s.players.some((p) => p.total >= s.rules.target);
  if (done) {
    s.phase = "FINISHED";
    s.ranking = finalRanking(s);
  } else s.phase = "ROUND_END";
}
/** 名次：分数制按总分；单局按（赢家、在场的人按剩余牌分少→多、出局的人按出局先后反序） */
function finalRanking(s: UNState): number[] {
  const idx = s.players.map((_, i) => i);
  if (s.rules.target > 0) return idx.sort((a, b) => s.players[b].total - s.players[a].total || a - b);
  const last = s.results[s.results.length - 1];
  const left = (i: number) => last.hands[i].reduce((a, x) => a + cardPoints(x), 0);
  const outOrder = s.log.filter((e) => e.t === "out").map((e) => e.by);
  const rank = (i: number) => (i === last.winner ? -1 : s.players[i].out ? 1e6 + (outOrder.length - outOrder.lastIndexOf(i)) : left(i) * 100 + last.hands[i].length);
  return idx.sort((a, b) => rank(a) - rank(b) || a - b);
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
  if (isWild(card.k) && !cmd.color) fail("请选择颜色");
  const wasColor = s.color;
  const illegalW4 = card.k === "w4" && s.players[a].hand.some((h) => h.id !== card.id && h.c === wasColor);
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
      if (t === undefined || t === a || !s.players[t] || s.players[t].out) fail("请选择要换牌的人");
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
  if (me.hand.length === 0 && dv) {
    if (card.k === "wr4") s.dir = s.dir === 1 ? -1 : 1;
    s.pending += dv;
  }
  if (checkRoundEnd(s)) return s;

  if (dv) {
    if (card.k === "wr4") s.dir = (s.dir === 1 ? -1 : 1);
    if (card.k === "wr4") event(s, { t: "reverse", by: a, dir: s.dir });
    s.pending += dv;
    s.pendingTop = dv;
    if (card.k === "w4" && s.rules.challenge && !mercy) s.challengeable = { by: a, illegal: illegalW4 };
    // 关掉叠加：下家只能接受（或质疑），在下家的回合里点「摸 N 张」
    advance(s, a);
    return s;
  }
  if (card.k === "skip") { event(s, { t: "skip", by: nextSeat(s, a) }); advance(s, a, 1); return s; }
  if (card.k === "skall") { event(s, { t: "skip", by: a, all: true }); s.turn = a; return s; }
  if (card.k === "rev") {
    s.dir = s.dir === 1 ? -1 : 1;
    event(s, { t: "reverse", by: a, dir: s.dir });
    if (n === 2) { s.turn = a; return s; } // 两人局：反转=跳过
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
export interface UNViewPlayer { name: string; count: number; total: number; uno: boolean; out: boolean; ready: boolean }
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
  roulette: { by: number; victim: number } | null;
  unoWindow: number | null;
  log: UNEvent[];
  results: RoundResult[];
  ranking: number[] | null;
}
export function viewForUN(s: UNState, seat: number): UNView {
  const end = s.phase === "ROUND_END" || s.phase === "FINISHED";
  return {
    rules: s.rules, round: s.round, phase: s.phase,
    players: s.players.map((p) => ({ name: p.name, count: p.hand.length, total: p.total, uno: p.uno, out: p.out, ready: p.ready })),
    hand: s.players[seat]?.hand ?? [],
    playable: end || !s.players[seat] ? [] : playable(s, seat),
    top: top(s), recent: s.discard.slice(-4), deckCount: s.deck.length,
    color: s.color, dir: s.dir, turn: s.turn, pending: s.pending,
    canChallenge: !!s.challengeable && s.turn === seat,
    drawnId: s.turn === seat ? s.drawnId : null,
    roulette: s.roulette, unoWindow: s.unoWindow,
    // 日志里换手/传手不含牌面；出局后的手牌不下发
    log: s.log, results: s.results, ranking: s.ranking,
  };
}
