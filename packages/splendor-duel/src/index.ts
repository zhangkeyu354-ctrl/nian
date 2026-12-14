/**
 * 璀璨宝石·对决（Splendor Duel）规则引擎：纯函数，服务器权威。
 * 规则按官方规则书，细节与 BGA 官方实现（github.com/thoun/splendorduel）逐条对齐：
 *  - 棋盘 5×5，袋子里 25 枚：五色各 4、珍珠 2、黄金 3；补充时按中心向外的螺旋顺序填空格。
 *  - 特权卷轴共 3 张，后手开局拿 1 张。
 *  - 回合：可选行动（先用特权，各拿 1 枚非黄金；再补充棋盘，对手得 1 特权）→ 必选行动三选一：
 *    拿 1~3 枚相邻成直线的筹码（不能拿黄金）；拿 1 枚黄金并扣一张牌；买一张牌。
 *  - 一次拿到 3 枚同色或 2 枚珍珠：对手得 1 特权。拿不了也买不了时必须先补充棋盘。
 *  - 卡牌能力：再来一回合、百搭（放到已有颜色的一列）、从棋盘拿 1 枚同色、拿 1 特权、从对手拿 1 枚非黄金。
 *  - 皇冠累计到 3、6 时选一张皇室卡（有能力）。
 *  - 回合结束：筹码最多 10 枚；补牌；达成 20 分 / 10 皇冠 / 单一颜色 10 分之一即获胜。
 * 扩展「赝品商」（房主可开）：袋子里多 4 枚玻璃；桌上 3 张赝品商卡可以买；皇室卡 12 张里随机 4 张。
 */
import {
  CARDS, COUNTERFEITERS, ROYALS as BASE_ROYALS, ROYALS_EXPANSION,
  type Ability, type CfCost, type Color, type Conversion, type CounterfeiterCard, type DuelCard, type RoyalAbility,
} from "./data.ts";

export { CARDS, COUNTERFEITERS };
export type { Ability, Color, CounterfeiterCard, DuelCard, RoyalAbility };

export const COLORS: Color[] = ["white", "blue", "green", "red", "black"];
/** 能从棋盘拿的（不含黄金） */
export type Gem = Color | "pearl" | "glass";
export type Token = Gem | "gold";
export const TOKENS: Token[] = ["white", "blue", "green", "red", "black", "pearl", "glass", "gold"];
export const COLOR_NAME: Record<Token, string> = { white: "白", blue: "蓝", green: "绿", red: "红", black: "黑", pearl: "珍珠", glass: "玻璃", gold: "黄金" };
export const LEVEL_NAME = { 1: "一级", 2: "二级", 3: "三级" } as const;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 2;
export const HAND_LIMIT = 10;
export const RESERVE_LIMIT = 3;
export const PRIVILEGES = 3;
export const WIN_POINTS = 20;
export const WIN_CROWNS = 10;
export const WIN_COLOR = 10;
/** 每级桌上翻开几张：一级 5、二级 4、三级 3 */
export const ROW_SIZE = [5, 4, 3] as const;
/** 补充棋盘的螺旋顺序（格子编号 = 行*5+列，0 起）：从正中心开始向外绕 */
export const SPIRAL: number[] = [
  [3, 3], [4, 3], [4, 2], [3, 2], [2, 2], [2, 3], [2, 4], [3, 4], [4, 4], [5, 4], [5, 3], [5, 2], [5, 1],
  [4, 1], [3, 1], [2, 1], [1, 1], [1, 2], [1, 3], [1, 4], [1, 5], [2, 5], [3, 5], [4, 5], [5, 5],
].map(([r, c]) => (r - 1) * 5 + (c - 1));
const tokenSet = (cf: boolean): Record<Token, number> => ({ white: 4, blue: 4, green: 4, red: 4, black: 4, pearl: 2, glass: cf ? 4 : 0, gold: 3 });

/** 全部皇室卡（基础 4 张 + 扩展 8 张） */
export interface Royal { id: number; points: number; ab: RoyalAbility[] }
export const ALL_ROYALS: Royal[] = [...BASE_ROYALS.map((r) => ({ ...r, ab: r.ab as RoyalAbility[] })), ...ROYALS_EXPANSION];
export const royal = (id: number) => ALL_ROYALS[id] ?? fail("没有这张皇室卡");
/** 按编号查皇室卡（含扩展） */
export const ROYALS = ALL_ROYALS;
export const cfCard = (id: number) => COUNTERFEITERS[id] ?? fail("没有这张赝品商卡");

/** 赝品商卡编号（= BGA 的 type - 1） */
export const CF = { ROYAL: 8, AGAIN: 9, STEAL: 10, GLASS_FREE: 11, PRIVILEGE: 12, CROWNS: 13, RESERVE: 14, MATCH: 15, PEEK: 16 } as const;
export type EndPower = typeof CF.ROYAL | typeof CF.AGAIN | typeof CF.STEAL | typeof CF.PEEK;

export type Gems = Record<Token, number>;
export interface OwnedCard { id: number; col: Color | null }
export interface Player {
  name: string;
  gems: Gems;
  cards: OwnedCard[];
  reserved: { id: number; hidden: boolean }[];
  royals: number[];
  privileges: number;
  /** 买到/拿到的赝品商卡 */
  cf: number[];
}
export type Phase =
  | "TURN" | "RESERVE" | "JOKER" | "MATCH" | "TAKE_BOARD" | "STEAL" | "ROYAL" | "TAKE_CF"
  | "ENDPOWER" | "PEEK_DECK" | "PEEK_CARD" | "DISCARD" | "FINISHED";
export type WinBy = "points" | "crowns" | "color";
/** 从棋盘拿筹码的能力：一种全拿走 / 1 枚黄金 / 任意 3 枚 */
export type TakeMode = "kind" | "gold" | "three";

export type DuelEvent = { seq: number } & (
  | { t: "privilege"; by: number; cells: number[]; gems: Gem[]; spent: number }
  | { t: "refill"; by: number; cells: number[]; tokens: Token[] }
  | { t: "scroll"; to: number; from: "supply" | "opponent"; why: "refill" | "three" | "pearls" | "card" | "royal" }
  | { t: "take"; by: number; cells: number[]; gems: Token[]; power?: boolean }
  | { t: "reserve"; by: number; level: 1 | 2 | 3; id: number | null; fromDeck: boolean }
  | { t: "buy"; by: number; id: number; fromReserve: boolean; paid: Partial<Gems> }
  | { t: "buycf"; by: number; id: number; paid: Partial<Gems>; free?: boolean; fromDeck?: boolean }
  | { t: "joker"; by: number; id: number; col: Color }
  | { t: "match"; by: number; cells: number[]; gems: Gem[] }
  | { t: "steal"; by: number; gem: Gem }
  | { t: "royal"; by: number; id: number }
  | { t: "again"; by: number }
  | { t: "bag"; by: number; tokens: Token[] }
  | { t: "power"; by: number; power: EndPower; paid: Partial<Gems> }
  | { t: "peek"; by: number; level: 1 | 2 | 3 }
  | { t: "skip"; by: number; what: "match" | "steal" | "take" | "reserve" | "cf" }
  | { t: "discard"; by: number; gems: Partial<Gems> }
  | { t: "pass"; by: number }
  | { t: "end"; winner: number; by: WinBy[] }
);
type DistOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
export type DuelEventBody = DistOmit<DuelEvent, "seq">;

export interface DuelOptions { counterfeiters?: boolean }
export interface DuelState {
  players: [Player, Player];
  /** 25 格，null = 空 */
  board: (Token | null)[];
  bag: Token[];
  decks: number[][];
  /** 三级金字塔：row[0] 一级 5 张 … */
  pyramid: (number | null)[][];
  /** 桌上可拿的皇室卡 */
  royals: number[];
  /** 扩展：没发到桌上的皇室卡（用赝品商能力拿走后从这里补） */
  royalBox: number[];
  /** 扩展：是否开了赝品商 */
  cf: boolean;
  cfDeck: number[];
  cfRow: (number | null)[];
  turn: number;
  start: number;
  phase: Phase;
  /** 本回合已经补充过棋盘（之后不能再用特权，也不能再补） */
  refilled: boolean;
  /** 这一回合结束后同一个人再来一回合 */
  again: boolean;
  /** 能力结算完后要不要拿皇室卡 */
  royalDue: boolean;
  /** 正在结算能力的那张牌（百搭、拿同色） */
  pending: number | null;
  takeMode: TakeMode | null;
  /** 这一回合已经用过的赝品商能力 */
  used: { privilegeExtra: boolean; royal: boolean; steal: boolean; peek: boolean; royalFromCf: boolean };
  /** 回合结束能力已经结束（用了「再来一回合」「看牌堆」或选择不用） */
  endClosed: boolean;
  /** 「看牌堆顶 3 张」：只给本人看 */
  peek: { level: 1 | 2 | 3; ids: number[] } | null;
  round: number;
  rngState: number;
  log: DuelEvent[];
  seq: number;
  winner: number | null;
  winBy: WinBy[];
}

export type ReservePick = { level: 1 | 2 | 3; slot: number | "deck" };
export type Command = { actor: number } & (
  | { type: "PRIVILEGE"; cells: number[] }
  | { type: "REFILL" }
  | { type: "TAKE"; cells: number[] }
  | { type: "RESERVE"; level: 1 | 2 | 3; slot: number | "deck"; also?: ReservePick }
  | { type: "BUY"; id: number }
  | { type: "BUY_CF"; id: number }
  | { type: "JOKER"; col: Color }
  | { type: "MATCH"; cells: number[] }
  | { type: "TAKE_BOARD"; cells: number[] }
  | { type: "STEAL"; gem: Gem }
  | { type: "ROYAL"; id: number }
  | { type: "TAKE_CF"; id: number | "deck" }
  | { type: "ENDPOWER"; power: EndPower }
  | { type: "END_PASS" }
  | { type: "PEEK_DECK"; level: 1 | 2 | 3 }
  | { type: "PEEK_CARD"; id: number }
  | { type: "DISCARD"; gems: Partial<Gems> }
  | { type: "PASS" }
);

export class DuelError extends Error {}
const fail = (msg: string): never => { throw new DuelError(msg); };

/* ---------- 随机数（状态里存种子，重放确定） ---------- */
function next(s: { rngState: number }) {
  s.rngState = (s.rngState + 0x6d2b79f5) >>> 0;
  let t = s.rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function shuffle<T>(s: { rngState: number }, a: T[]) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(next(s) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
/** 外部用的随机数（人机） */
export function rng(seed: number) {
  const s = { rngState: seed >>> 0 };
  return () => next(s);
}

export const card = (id: number) => CARDS[id] ?? fail("没有这张牌");
export const zero = (): Gems => ({ white: 0, blue: 0, green: 0, red: 0, black: 0, pearl: 0, glass: 0, gold: 0 });
export const total = (g: Partial<Gems>) => TOKENS.reduce((t, k) => t + (g[k] ?? 0), 0);
const opp = (seat: number) => 1 - seat;
const emit = (s: DuelState, e: DuelEventBody) => { s.log.push({ ...e, seq: ++s.seq } as DuelEvent); };

/** 计算用的最小玩家信息（界面上也能直接用） */
export interface Holder { gems: Gems; cards: OwnedCard[]; cf?: number[]; royals?: number[] }
export const hasCf = (p: Holder, id: number) => !!p.cf?.includes(id);
/** 每种颜色的折扣（百搭卡按放到的那一列算） */
export function bonuses(p: Holder): Record<Color, number> {
  const b = { white: 0, blue: 0, green: 0, red: 0, black: 0 };
  for (const o of p.cards) if (o.col) b[o.col] += card(o.id).n;
  return b;
}
export const points = (p: Holder) => p.cards.reduce((t, o) => t + card(o.id).points, 0) + (p.royals ?? []).reduce((t, r) => t + royal(r).points, 0);
export const crowns = (p: Holder) => p.cards.reduce((t, o) => t + card(o.id).crowns, 0) + (p.cf ?? []).reduce((t, id) => t + cfCard(id).crowns, 0);
/** 每一列（颜色）的分数，百搭卡算进它放的那一列；没颜色的牌不算 */
export function colorPoints(p: Holder): Record<Color, number> {
  const out = { white: 0, blue: 0, green: 0, red: 0, black: 0 };
  for (const o of p.cards) if (o.col) out[o.col] += card(o.id).points;
  return out;
}
export const hasColoredCard = (p: Holder) => p.cards.some((o) => o.col !== null);
export const handLimitCount = (p: Holder) => total(p.gems) - (hasCf(p, CF.GLASS_FREE) ? p.gems.glass : 0);
export const reserveLimit = (p: Holder) => (hasCf(p, CF.RESERVE) ? 5 : RESERVE_LIMIT);
export const winGoals = (p: Holder) => ({
  points: WIN_POINTS,
  crowns: (p.royals ?? []).some((r) => royal(r).ab.includes("win9crowns")) ? 9 : WIN_CROWNS,
  color: (p.royals ?? []).some((r) => royal(r).ab.includes("win9color")) ? 9 : WIN_COLOR,
});

/* ---------- 付钱：先算折扣，再找最省的付法（可用赝品商的玻璃换算，黄金当任何筹码） ---------- */
type CostKey = Color | "pearl" | "glass" | "gold";
const COST_KEYS: CostKey[] = ["white", "blue", "green", "red", "black", "pearl", "glass", "gold"];
/** 折扣后的费用（只有五色能被折扣） */
export function reducedCost(p: Holder, cost: CfCost): Partial<Record<CostKey, number>> {
  const b = bonuses(p);
  const out: Partial<Record<CostKey, number>> = {};
  for (const k of COST_KEYS) {
    const n = Math.max(0, (cost[k] ?? 0) - ((COLORS as string[]).includes(k) ? b[k as Color] : 0));
    if (n) out[k] = n;
  }
  return out;
}
/** 付出去的「价值」：越小越好（黄金最珍贵，其次珍珠） */
const WEIGHT: Record<Token, number> = { white: 1, blue: 1, green: 1, red: 1, black: 1, pearl: 2.5, glass: 1.2, gold: 3 };
export function payFor(p: Holder, cost: CfCost): Partial<Gems> | null {
  const need = reducedCost(p, cost);
  const convs: Conversion[] = (p.cf ?? []).map((id) => cfCard(id).conv).filter((c): c is Conversion => !!c);
  let best: Partial<Gems> | null = null;
  let bestW = Infinity;
  const have = { ...p.gems };
  const paid = zero();
  const uses = convs.map(() => 0);
  const keys = COST_KEYS.filter((k) => (need[k] ?? 0) > 0);
  const rest = { ...need };
  const go = (i: number, w: number) => {
    if (w >= bestW) return;
    while (i < keys.length && (rest[keys[i]] ?? 0) <= 0) i++;
    if (i >= keys.length) { bestW = w; best = Object.fromEntries(TOKENS.filter((k) => paid[k]).map((k) => [k, paid[k]])) as Partial<Gems>; return; }
    const k = keys[i];
    // 同色筹码（黄金的费用只能用黄金）
    if (have[k] > 0) { have[k]--; paid[k]++; rest[k]!--; go(i, w + WEIGHT[k]); rest[k]!++; paid[k]--; have[k]++; }
    // 黄金当万能
    if (k !== "gold" && have.gold > 0) { have.gold--; paid.gold++; rest[k]!--; go(i, w + WEIGHT.gold); rest[k]!++; paid.gold--; have.gold++; }
    // 赝品商换算：付玻璃（玻璃不够可以用黄金补）抵 n 个
    convs.forEach((c, j) => {
      if (uses[j] >= c.times) return;
      const fits = c.to === k || (c.to === "any" && (COLORS as string[]).includes(k));
      if (!fits) return;
      for (let gold = 0; gold <= Math.min(c.glass, have.gold); gold++) {
        const glass = c.glass - gold;
        if (have.glass < glass) continue;
        const before = rest[k]!;
        have.glass -= glass; have.gold -= gold; paid.glass += glass; paid.gold += gold; uses[j]++;
        rest[k] = Math.max(0, before - c.n);
        go(i, w + glass * WEIGHT.glass + gold * WEIGHT.gold);
        rest[k] = before;
        have.glass += glass; have.gold += gold; paid.glass -= glass; paid.gold -= gold; uses[j]--;
      }
    });
  };
  go(0, 0);
  return best;
}
/** 买这张珠宝卡要付什么；买不起返回 null */
export function payment(p: Holder, id: number): Partial<Gems> | null {
  const c = card(id);
  if (c.wild && !hasColoredCard(p)) return null;
  return payFor(p, c.cost);
}
/** 大概还差几枚（提示用） */
export function shortBy(p: Holder, cost: CfCost) {
  const need = reducedCost(p, cost);
  let miss = 0;
  for (const k of COST_KEYS) if (k !== "gold") miss += Math.max(0, (need[k] ?? 0) - p.gems[k]);
  const spareGold = Math.max(0, p.gems.gold - (need.gold ?? 0));
  return Math.max(0, miss - spareGold) + Math.max(0, (need.gold ?? 0) - p.gems.gold);
}

/* ---------- 开局 ---------- */
export function createDuel(names: [string, string] | string[], opts: { seed: number; start?: number } & DuelOptions): DuelState {
  if (names.length !== 2) fail("对决版只能 2 人玩");
  const start = opts.start ?? 0;
  const cf = !!opts.counterfeiters;
  const set = tokenSet(cf);
  const s: DuelState = {
    players: [0, 1].map((i) => ({ name: names[i], gems: zero(), cards: [], reserved: [], royals: [], privileges: i === start ? 0 : 1, cf: [] })) as unknown as [Player, Player],
    board: Array(25).fill(null),
    bag: TOKENS.flatMap((k) => Array<Token>(set[k]).fill(k)),
    decks: [[], [], []],
    pyramid: [[], [], []],
    royals: [],
    royalBox: [],
    cf,
    cfDeck: [],
    cfRow: [],
    turn: start,
    start,
    phase: "TURN",
    refilled: false,
    again: false,
    royalDue: false,
    pending: null,
    takeMode: null,
    used: { privilegeExtra: false, royal: false, steal: false, peek: false, royalFromCf: false },
    endClosed: false,
    peek: null,
    round: 1,
    rngState: opts.seed >>> 0,
    log: [],
    seq: 0,
    winner: null,
    winBy: [],
  };
  for (const lv of [1, 2, 3] as const) s.decks[lv - 1] = shuffle(s, CARDS.filter((c) => c.level === lv).map((c) => c.id));
  for (let lv = 0; lv < 3; lv++) s.pyramid[lv] = Array.from({ length: ROW_SIZE[lv] }, () => s.decks[lv].pop() ?? null);
  if (cf) {
    const box = shuffle(s, ALL_ROYALS.map((r) => r.id));
    s.royals = box.splice(0, 4);
    s.royalBox = box;
    s.cfDeck = shuffle(s, COUNTERFEITERS.map((c) => c.id));
    s.cfRow = [s.cfDeck.pop()!, s.cfDeck.pop()!, s.cfDeck.pop()!];
  } else s.royals = BASE_ROYALS.map((r) => r.id);
  fillBoard(s);
  return s;
}

/** 把袋子里的东西按螺旋顺序填进空格；返回填了哪些格 */
function fillBoard(s: DuelState) {
  shuffle(s, s.bag);
  const cells: number[] = [];
  const tokens: Token[] = [];
  for (const i of SPIRAL) {
    if (!s.bag.length) break;
    if (s.board[i] !== null) continue;
    const t = s.bag.pop()!;
    s.board[i] = t;
    cells.push(i);
    tokens.push(t);
  }
  return { cells, tokens };
}

/** 拿 1 张特权：桌上没有了就从对手那里拿；自己已经 3 张就不拿 */
function giveScroll(s: DuelState, to: number, why: Extract<DuelEventBody, { t: "scroll" }>["why"]) {
  const me = s.players[to];
  const other = s.players[opp(to)];
  if (me.privileges >= PRIVILEGES) return;
  const fromOpp = me.privileges + other.privileges >= PRIVILEGES;
  if (fromOpp) other.privileges--;
  me.privileges++;
  emit(s, { t: "scroll", to, from: fromOpp ? "opponent" : "supply", why });
}

/* ---------- 合法性辅助 ---------- */
const rc = (i: number) => [Math.floor(i / 5), i % 5] as const;
/** 1~3 格是否在一条直线上且相邻（横、竖、斜），中间不能空 */
export function inLine(cells: number[]) {
  if (cells.length <= 1) return true;
  const pts = [...cells].map(rc).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const dr = pts[1][0] - pts[0][0];
  const dc = pts[1][1] - pts[0][1];
  if (Math.abs(dr) > 1 || Math.abs(dc) > 1 || (dr === 0 && dc === 0)) return false;
  for (let i = 2; i < pts.length; i++) if (pts[i][0] - pts[i - 1][0] !== dr || pts[i][1] - pts[i - 1][1] !== dc) return false;
  return true;
}
const isGem = (t: Token | null | undefined): t is Gem => !!t && t !== "gold";
export const canReserve = (s: DuelState, seat: number) => s.players[seat].reserved.length < reserveLimit(s.players[seat]);
/** 扣牌阶段能扣几张（赝品商「保留 5 张」的人一次可以扣 2 张） */
export const reservePicks = (s: DuelState, seat: number) => {
  const p = s.players[seat];
  return hasCf(p, CF.RESERVE) && p.reserved.length < reserveLimit(p) - 1 ? 2 : 1;
};
export const boardCount = (s: DuelState) => s.board.filter((x) => x !== null).length;
export const canRefill = (s: DuelState) => !s.refilled && s.bag.length > 0 && boardCount(s) < 25;
/** 这一次用特权最多拿几枚（赝品商：每回合第一次多拿 1 枚） */
export const privilegeMax = (s: DuelState, seat: number) => {
  const p = s.players[seat];
  if (!p.privileges) return 0;
  return p.privileges + (hasCf(p, CF.PRIVILEGE) && !s.used.privilegeExtra ? 1 : 0);
};
export const canUsePrivilege = (s: DuelState, seat: number) => !s.refilled && s.players[seat].privileges > 0 && s.board.some(isGem);
export function canTakeTokens(s: DuelState, seat: number) {
  if (s.board.some(isGem)) return true;
  return s.board.includes("gold") && canReserve(s, seat) && hasReservable(s);
}
const hasReservable = (s: DuelState) => s.pyramid.some((r) => r.some((x) => x !== null)) || s.decks.some((d) => d.length > 0);
export function buyable(s: DuelState, seat: number) {
  const p = s.players[seat];
  return [...s.pyramid.flat().filter((x): x is number => x !== null), ...p.reserved.map((r) => r.id)].filter((id) => payment(p, id));
}
export function buyableCf(s: DuelState, seat: number) {
  if (!s.cf) return [];
  const p = s.players[seat];
  return s.cfRow.filter((x): x is number => x !== null).filter((id) => payFor(p, cfCard(id).cost));
}
/** 拿不了也买不了、但能补充时：必须先补充棋盘 */
export const mustRefill = (s: DuelState, seat: number) => canRefill(s) && !canTakeTokens(s, seat) && !buyable(s, seat).length && !buyableCf(s, seat).length;
/** 什么都做不了（极少见）：允许跳过 */
export const stuck = (s: DuelState, seat: number) => !canRefill(s) && !canTakeTokens(s, seat) && !buyable(s, seat).length && !buyableCf(s, seat).length;
/** 回合结束时能用的赝品商能力 */
export function endPowers(s: DuelState, seat: number): EndPower[] {
  if (!s.cf || s.endClosed) return [];
  const p = s.players[seat];
  const o = s.players[opp(seat)];
  const glassy = p.gems.glass + p.gems.gold;
  const out: EndPower[] = [];
  if (hasCf(p, CF.ROYAL) && glassy >= 1 + p.royals.length && !s.used.royal && s.royals.length) out.push(CF.ROYAL);
  if (hasCf(p, CF.AGAIN) && p.privileges >= 1 && glassy >= 1 && !s.again) out.push(CF.AGAIN);
  if (hasCf(p, CF.STEAL) && p.privileges >= 1 && glassy >= 1 && !s.used.steal && TOKENS.some((g) => g !== "gold" && o.gems[g] > 0)) out.push(CF.STEAL);
  if (hasCf(p, CF.PEEK) && glassy >= 2 && canReserve(s, seat) && !s.used.peek && s.decks.some((d) => d.length)) out.push(CF.PEEK);
  return out;
}

/* ---------- 主函数 ---------- */
export function reduceDuel(state: DuelState, cmd: Command): DuelState {
  const s: DuelState = structuredClone(state);
  if (s.phase === "FINISHED") fail("这局已经结束");
  const seat = cmd.actor;
  if (seat !== s.turn) fail("还没轮到你");
  const p = s.players[seat];
  const o = s.players[opp(seat)];

  switch (s.phase) {
    case "DISCARD": {
      if (cmd.type !== "DISCARD") return fail("先退回多余的筹码");
      const need = handLimitCount(p) - HAND_LIMIT;
      const back = cmd.gems ?? {};
      if (TOKENS.some((k) => !Number.isInteger(back[k] ?? 0) || (back[k] ?? 0) < 0 || (back[k] ?? 0) > p.gems[k])) fail("退回的筹码不对");
      const free = hasCf(p, CF.GLASS_FREE);
      if ((free && back.glass) || total(back) !== need) fail(`要退回 ${need} 枚${free ? "（玻璃不算，也不用退）" : ""}`);
      for (const k of TOKENS) { const n = back[k] ?? 0; p.gems[k] -= n; for (let i = 0; i < n; i++) s.bag.push(k); }
      emit(s, { t: "discard", by: seat, gems: clean(back) });
      return finishTurn(s, seat);
    }
    case "RESERVE": {
      if (cmd.type !== "RESERVE") return fail("选一张牌扣下");
      const picks: ReservePick[] = [{ level: cmd.level, slot: cmd.slot }, ...(cmd.also ? [cmd.also] : [])];
      if (picks.length > reservePicks(s, seat)) fail("这次只能扣 1 张");
      if (picks.length === 2 && picks[0].level === picks[1].level && picks[0].slot === picks[1].slot && picks[0].slot !== "deck") fail("要扣两张不同的牌");
      for (const pk of picks) doReserve(s, seat, pk.level, pk.slot);
      return afterPower(s, seat);
    }
    case "JOKER": {
      if (cmd.type !== "JOKER") return fail("先选百搭卡放到哪一列");
      if (!COLORS.includes(cmd.col) || !p.cards.some((x) => x.col === cmd.col)) fail("只能放到你已经有牌的颜色");
      const own = p.cards.find((x) => x.id === s.pending && x.col === null) ?? fail("没有要放的百搭卡");
      own.col = cmd.col;
      emit(s, { t: "joker", by: seat, id: own.id, col: cmd.col });
      s.pending = null;
      return afterPower(s, seat);
    }
    case "MATCH": {
      if (cmd.type !== "MATCH") return fail("先从棋盘上拿同色宝石");
      const col = card(s.pending!).bonus!;
      const cells = uniq(cmd.cells);
      const got = cells.map((i) => s.board[i]);
      const plus = hasCf(p, CF.MATCH);
      const ok = (cells.length === 1 && (got[0] === col || (plus && isGem(got[0])))) || (plus && cells.length === 2 && got.every((g) => g === col));
      if (!ok) fail(plus ? `拿 1~2 枚${COLOR_NAME[col]}，或者任意 1 枚（不能拿黄金）` : `要拿 1 枚${COLOR_NAME[col]}`);
      for (const i of cells) s.board[i] = null;
      for (const g of got) p.gems[g!]++;
      emit(s, { t: "match", by: seat, cells, gems: got as Gem[] });
      s.pending = null;
      return afterPower(s, seat);
    }
    case "TAKE_BOARD": {
      if (cmd.type !== "TAKE_BOARD") return fail("先从棋盘拿筹码");
      const cells = uniq(cmd.cells);
      const got = cells.map((i) => s.board[i] ?? fail("那一格是空的"));
      if (s.takeMode === "gold") {
        if (cells.length !== 1 || got[0] !== "gold") fail("拿 1 枚黄金");
      } else if (s.takeMode === "three") {
        if (!cells.length || cells.length > 3 || !got.every(isGem)) fail("任选 1~3 枚（不能拿黄金）");
      } else {
        const kind = got[0];
        if (!isGem(kind) || !got.every((g) => g === kind) || cells.length !== s.board.filter((t) => t === kind).length) fail("选一种，把棋盘上这一种全拿走（不能拿黄金）");
      }
      for (const i of cells) s.board[i] = null;
      for (const g of got) p.gems[g]++;
      emit(s, { t: "take", by: seat, cells, gems: got, power: true });
      s.takeMode = null;
      return afterPower(s, seat);
    }
    case "STEAL": {
      if (cmd.type !== "STEAL") return fail("先选对手的 1 枚筹码");
      if (!isGem(cmd.gem) || !TOKENS.includes(cmd.gem) || o.gems[cmd.gem] <= 0) fail("只能拿对手有的宝石、珍珠或玻璃（不能拿黄金）");
      o.gems[cmd.gem]--;
      p.gems[cmd.gem]++;
      emit(s, { t: "steal", by: seat, gem: cmd.gem });
      return afterPower(s, seat);
    }
    case "ROYAL": {
      if (cmd.type !== "ROYAL") return fail("先选一张皇室卡");
      if (!s.royals.includes(cmd.id)) fail("这张皇室卡已经被拿走");
      s.royals = s.royals.filter((r) => r !== cmd.id);
      p.royals.push(cmd.id);
      emit(s, { t: "royal", by: seat, id: cmd.id });
      if (s.used.royalFromCf) {
        // 用赝品商能力拿的：从剩下的皇室卡里补一张到桌上
        s.used.royalFromCf = false;
        if (s.royalBox.length) s.royals.push(s.royalBox.pop()!);
      } else s.royalDue = false;
      return applyPowers(s, seat, royal(cmd.id).ab, null);
    }
    case "TAKE_CF": {
      if (cmd.type !== "TAKE_CF") return fail("先拿一张赝品商卡");
      let id: number;
      if (cmd.id === "deck") id = s.cfDeck.pop() ?? fail("赝品商牌堆空了");
      else {
        const i = s.cfRow.indexOf(cmd.id);
        if (i < 0) fail("这张赝品商卡不在桌上");
        id = cmd.id;
        s.cfRow[i] = null;
      }
      p.cf.push(id);
      emit(s, { t: "buycf", by: seat, id, paid: {}, free: true, fromDeck: cmd.id === "deck" });
      checkCrowns(s, seat, cfCard(id).crowns);
      return afterPower(s, seat);
    }
    case "ENDPOWER": {
      if (cmd.type === "END_PASS") { s.endClosed = true; return endOfTurn(s, seat); }
      if (cmd.type !== "ENDPOWER") return fail("先决定要不要用赝品商能力");
      if (!endPowers(s, seat).includes(cmd.power)) fail("现在不能用这个能力");
      const spend = (n: number) => {
        const paid: Partial<Gems> = {};
        for (let i = 0; i < n; i++) { const k: Token = p.gems.glass > 0 ? "glass" : "gold"; p.gems[k]--; s.bag.push(k); paid[k] = (paid[k] ?? 0) + 1; }
        return paid;
      };
      if (cmd.power === CF.ROYAL) {
        const paid = spend(1 + p.royals.length);
        emit(s, { t: "power", by: seat, power: cmd.power, paid });
        s.used.royal = true;
        s.used.royalFromCf = true;
        s.phase = "ROYAL";
        return s;
      }
      if (cmd.power === CF.AGAIN) {
        p.privileges--;
        const paid = spend(1);
        emit(s, { t: "power", by: seat, power: cmd.power, paid });
        s.again = true;
        emit(s, { t: "again", by: seat });
        s.endClosed = true;
        return endOfTurn(s, seat);
      }
      if (cmd.power === CF.STEAL) {
        p.privileges--;
        const paid = spend(1);
        emit(s, { t: "power", by: seat, power: cmd.power, paid });
        s.used.steal = true;
        s.phase = "STEAL";
        return s;
      }
      const paid = spend(2);
      emit(s, { t: "power", by: seat, power: cmd.power, paid });
      s.used.peek = true;
      s.phase = "PEEK_DECK";
      return s;
    }
    case "PEEK_DECK": {
      if (cmd.type !== "PEEK_DECK") return fail("先选一个牌堆");
      const d = s.decks[cmd.level - 1] ?? fail("牌的等级不对");
      if (!d.length) fail("这一级牌堆空了");
      s.peek = { level: cmd.level, ids: d.slice(-3).reverse() };
      emit(s, { t: "peek", by: seat, level: cmd.level });
      s.phase = "PEEK_CARD";
      return s;
    }
    case "PEEK_CARD": {
      if (cmd.type !== "PEEK_CARD") return fail("先选一张扣下");
      const pk = s.peek!;
      if (!pk.ids.includes(cmd.id)) fail("只能从看到的牌里选");
      const d = s.decks[pk.level - 1];
      d.splice(d.indexOf(cmd.id), 1);
      p.reserved.push({ id: cmd.id, hidden: true });
      emit(s, { t: "reserve", by: seat, level: pk.level, id: cmd.id, fromDeck: true });
      // 没选的放到牌堆底
      for (const id of pk.ids) if (id !== cmd.id) { d.splice(d.indexOf(id), 1); d.unshift(id); }
      s.peek = null;
      s.endClosed = true;
      return endOfTurn(s, seat);
    }
    case "TURN":
      break;
    default:
      return fail("现在不能这样做");
  }

  switch (cmd.type) {
    case "PRIVILEGE": {
      if (s.refilled) fail("补充棋盘之后不能再用特权");
      const cells = uniq(cmd.cells);
      if (!cells.length) fail("至少选 1 枚");
      const max = privilegeMax(s, seat);
      if (cells.length > max) fail(`这次最多拿 ${max} 枚`);
      const gems = cells.map((i) => { const t = s.board[i] ?? fail("那一格是空的"); if (t === "gold") fail("特权不能拿黄金"); return t as Gem; });
      for (const i of cells) s.board[i] = null;
      for (const g of gems) p.gems[g]++;
      const extra = hasCf(p, CF.PRIVILEGE) && !s.used.privilegeExtra && cells.length >= 2;
      if (extra) s.used.privilegeExtra = true;
      const spent = cells.length - (extra ? 1 : 0);
      p.privileges -= spent;
      emit(s, { t: "privilege", by: seat, cells, gems, spent });
      return s;
    }
    case "REFILL": {
      if (s.refilled) fail("这回合已经补充过了");
      if (!s.bag.length) fail("袋子是空的");
      if (boardCount(s) >= 25) fail("棋盘是满的");
      giveScroll(s, opp(seat), "refill");
      const r = fillBoard(s);
      s.refilled = true;
      emit(s, { t: "refill", by: seat, ...r });
      return s;
    }
    case "TAKE": {
      if (mustRefill(s, seat)) fail("现在拿不了也买不了，要先补充棋盘");
      const cells = uniq(cmd.cells);
      if (!cells.length || cells.length > 3) fail("拿 1~3 枚");
      const got = cells.map((i) => s.board[i] ?? fail("那一格是空的"));
      if (got.includes("gold")) {
        if (cells.length !== 1) fail("黄金只能单独拿 1 枚，而且要扣一张牌");
        if (!canReserve(s, seat)) fail(`最多保留 ${reserveLimit(p)} 张，不能再拿黄金`);
        if (!hasReservable(s)) fail("没有可以扣的牌了");
        s.board[cells[0]] = null;
        p.gems.gold++;
        emit(s, { t: "take", by: seat, cells, gems: ["gold"] });
        s.phase = "RESERVE";
        return s;
      }
      if (!inLine(cells)) fail("要拿相邻、在一条直线上的筹码（横、竖、斜都行，中间不能有空格）");
      for (const i of cells) s.board[i] = null;
      for (const g of got) p.gems[g]++;
      emit(s, { t: "take", by: seat, cells, gems: got });
      if (got.filter((g) => g === "pearl").length >= 2) giveScroll(s, opp(seat), "pearls");
      else if (([...COLORS, "glass"] as Token[]).some((c) => got.filter((g) => g === c).length >= 3)) giveScroll(s, opp(seat), "three");
      return endOfTurn(s, seat);
    }
    case "BUY": {
      if (mustRefill(s, seat)) fail("现在要先补充棋盘");
      const id = cmd.id;
      const r = p.reserved.findIndex((x) => x.id === id);
      let pos: [number, number] | null = null;
      if (r < 0) {
        for (let lv = 0; lv < 3; lv++) { const i = s.pyramid[lv].indexOf(id); if (i >= 0) pos = [lv, i]; }
        if (!pos) fail("这张牌不在桌上，也不在你的保留区");
      }
      const c = card(id);
      if (c.wild && !hasColoredCard(p)) fail("百搭卡要放到你已有的颜色上，你还没有带颜色的牌");
      const pay = payment(p, id) ?? fail(`还差 ${shortBy(p, c.cost)} 枚，买不起`);
      for (const k of TOKENS) { const n = pay[k] ?? 0; p.gems[k] -= n; for (let i = 0; i < n; i++) s.bag.push(k); }
      if (r >= 0) p.reserved.splice(r, 1);
      else s.pyramid[pos![0]][pos![1]] = null;
      p.cards.push({ id, col: c.wild ? null : c.bonus });
      emit(s, { t: "buy", by: seat, id, fromReserve: r >= 0, paid: clean(pay) });
      checkCrowns(s, seat, c.crowns);
      return applyPowers(s, seat, c.ab, id);
    }
    case "BUY_CF": {
      if (!s.cf) fail("没开赝品商扩展");
      if (mustRefill(s, seat)) fail("现在要先补充棋盘");
      const i = s.cfRow.indexOf(cmd.id);
      if (i < 0) fail("这张赝品商卡不在桌上");
      const c = cfCard(cmd.id);
      const pay = payFor(p, c.cost) ?? fail(`还差 ${shortBy(p, c.cost)} 枚，买不起`);
      for (const k of TOKENS) { const n = pay[k] ?? 0; p.gems[k] -= n; for (let j = 0; j < n; j++) s.bag.push(k); }
      s.cfRow[i] = null;
      p.cf.push(cmd.id);
      emit(s, { t: "buycf", by: seat, id: cmd.id, paid: clean(pay) });
      checkCrowns(s, seat, c.crowns);
      return afterPower(s, seat);
    }
    case "PASS": {
      if (!stuck(s, seat)) fail("还有能做的行动，不能跳过");
      emit(s, { t: "pass", by: seat });
      return endOfTurn(s, seat);
    }
    case "RESERVE":
      return fail("要扣牌，先从棋盘拿 1 枚黄金");
    default:
      return fail("现在不能这样做");
  }
}

function doReserve(s: DuelState, seat: number, level: 1 | 2 | 3, slot: number | "deck") {
  const p = s.players[seat];
  if (level !== 1 && level !== 2 && level !== 3) fail("牌的等级不对");
  if (!canReserve(s, seat)) fail(`最多保留 ${reserveLimit(p)} 张`);
  let id: number;
  if (slot === "deck") {
    id = s.decks[level - 1].pop() ?? fail("这一级牌堆空了");
    p.reserved.push({ id, hidden: true });
  } else {
    id = s.pyramid[level - 1]?.[slot] ?? fail("这个位置没有牌");
    s.pyramid[level - 1][slot] = null;
    p.reserved.push({ id, hidden: false });
  }
  emit(s, { t: "reserve", by: seat, level, id, fromDeck: slot === "deck" });
}

/** 皇冠跨过 3 或 6：结算完能力后选皇室卡 */
function checkCrowns(s: DuelState, seat: number, added: number) {
  if (!added) return;
  const after = crowns(s.players[seat]);
  const before = after - added;
  if ((before < 3 && after >= 3) || (before < 6 && after >= 6)) s.royalDue = true;
}

/** 依次结算能力；需要玩家选择的停下来等 */
function applyPowers(s: DuelState, seat: number, ab: RoyalAbility[], id: number | null): DuelState {
  const p = s.players[seat];
  const o = s.players[opp(seat)];
  let wait: Phase | null = null;
  for (const a of ab) {
    if (a === "again") { s.again = true; emit(s, { t: "again", by: seat }); }
    else if (a === "privilege") giveScroll(s, seat, id === null ? "royal" : "card");
    else if (a === "wild") { s.pending = id; wait = "JOKER"; }
    else if (a === "match") {
      const col = card(id!).bonus!;
      if (s.board.includes(col) || (hasCf(p, CF.MATCH) && s.board.some(isGem))) { s.pending = id; wait = "MATCH"; }
      else emit(s, { t: "skip", by: seat, what: "match" });
    } else if (a === "steal") {
      if (TOKENS.some((g) => g !== "gold" && o.gems[g] > 0)) wait = "STEAL";
      else emit(s, { t: "skip", by: seat, what: "steal" });
    } else if (a === "reserve") {
      if (canReserve(s, seat) && hasReservable(s)) wait = "RESERVE";
      else emit(s, { t: "skip", by: seat, what: "reserve" });
    } else if (a === "takeKind" || a === "take3") {
      if (s.board.some(isGem)) { s.takeMode = a === "takeKind" ? "kind" : "three"; wait = "TAKE_BOARD"; }
      else emit(s, { t: "skip", by: seat, what: "take" });
    } else if (a === "takeGold") {
      if (s.board.includes("gold")) { s.takeMode = "gold"; wait = "TAKE_BOARD"; }
      else emit(s, { t: "skip", by: seat, what: "take" });
    } else if (a === "takeCf") {
      if (s.cfRow.some((x) => x !== null) || s.cfDeck.length) wait = "TAKE_CF";
      else emit(s, { t: "skip", by: seat, what: "cf" });
    } else if (a === "bag2") {
      shuffle(s, s.bag);
      const got = s.bag.splice(-Math.min(2, s.bag.length));
      for (const t of got) p.gems[t]++;
      if (got.length) emit(s, { t: "bag", by: seat, tokens: got });
    }
  }
  if (wait) { s.phase = wait; return s; }
  return afterPower(s, seat);
}

/** 能力结算完：该拿皇室卡就拿，然后结束回合 */
function afterPower(s: DuelState, seat: number): DuelState {
  s.phase = "TURN";
  if (s.royalDue) {
    if (s.royals.length) { s.phase = "ROYAL"; return s; }
    s.royalDue = false;
  }
  return endOfTurn(s, seat);
}

function endOfTurn(s: DuelState, seat: number): DuelState {
  if (endPowers(s, seat).length) { s.phase = "ENDPOWER"; return s; }
  if (handLimitCount(s.players[seat]) > HAND_LIMIT) { s.phase = "DISCARD"; return s; }
  return finishTurn(s, seat);
}

export function winReasons(p: Holder): WinBy[] {
  const goal = winGoals(p);
  const out: WinBy[] = [];
  if (points(p) >= goal.points) out.push("points");
  if (crowns(p) >= goal.crowns) out.push("crowns");
  if (Object.values(colorPoints(p)).some((n) => n >= goal.color)) out.push("color");
  return out;
}

function finishTurn(s: DuelState, seat: number): DuelState {
  // 补牌
  for (let lv = 0; lv < 3; lv++) for (let i = 0; i < ROW_SIZE[lv]; i++) if (s.pyramid[lv][i] === null && s.decks[lv].length) s.pyramid[lv][i] = s.decks[lv].pop()!;
  if (s.cf) {
    for (let i = 0; i < 3; i++) if (s.cfRow[i] === null || s.cfRow[i] === undefined) s.cfRow[i] = s.cfDeck.pop() ?? null;
  }
  s.phase = "TURN";
  s.pending = null;
  s.takeMode = null;
  s.refilled = false;
  s.royalDue = false;
  s.endClosed = false;
  s.peek = null;
  s.used = { privilegeExtra: false, royal: false, steal: false, peek: false, royalFromCf: false };
  const why = winReasons(s.players[seat]);
  if (why.length) {
    s.phase = "FINISHED";
    s.winner = seat;
    s.winBy = why;
    s.again = false;
    emit(s, { t: "end", winner: seat, by: why });
    return s;
  }
  if (s.again) { s.again = false; return s; }
  s.turn = opp(seat);
  if (s.turn === s.start) s.round++;
  return s;
}

const uniq = (a: number[]) => {
  if (!Array.isArray(a) || a.some((x) => !Number.isInteger(x) || x < 0 || x > 24)) fail("格子不对");
  return [...new Set(a)];
};
const clean = (g: Partial<Gems>) => Object.fromEntries(TOKENS.filter((k) => (g[k] ?? 0) > 0).map((k) => [k, g[k]])) as Partial<Gems>;

/* ---------- 校验 ---------- */
export function assertInvariants(s: DuelState) {
  const set = tokenSet(s.cf);
  for (const k of TOKENS) {
    const n = s.board.filter((x) => x === k).length + s.bag.filter((x) => x === k).length + s.players[0].gems[k] + s.players[1].gems[k];
    if (n !== set[k]) fail(`${COLOR_NAME[k]} 数量不守恒：${n}`);
    if (s.players.some((p) => p.gems[k] < 0)) fail("筹码为负");
  }
  const ids = [...s.decks.flat(), ...s.pyramid.flat().filter((x): x is number => x !== null), ...s.players.flatMap((p) => [...p.cards.map((c) => c.id), ...p.reserved.map((r) => r.id)])];
  if (ids.length !== CARDS.length || new Set(ids).size !== CARDS.length) fail("卡牌数量不守恒");
  const roy = [...s.royals, ...s.royalBox, ...s.players.flatMap((p) => p.royals)];
  const nRoy = s.cf ? ALL_ROYALS.length : BASE_ROYALS.length;
  if (roy.length !== nRoy || new Set(roy).size !== nRoy) fail("皇室卡不守恒");
  if (s.cf) {
    const cfs = [...s.cfDeck, ...s.cfRow.filter((x): x is number => x !== null), ...s.players.flatMap((p) => p.cf)];
    if (cfs.length !== COUNTERFEITERS.length || new Set(cfs).size !== COUNTERFEITERS.length) fail("赝品商卡不守恒");
  }
  const pv = s.players[0].privileges + s.players[1].privileges;
  if (pv > PRIVILEGES || s.players.some((p) => p.privileges < 0)) fail("特权数量不对");
  for (const p of s.players) {
    if (p.reserved.length > reserveLimit(p)) fail("保留超过上限");
    for (const o of p.cards) if (card(o.id).wild && o.col === null && !(s.phase === "JOKER" && s.pending === o.id)) fail("百搭卡没放好");
  }
  if (s.phase === "TURN" && s.players.some((p) => handLimitCount(p) > HAND_LIMIT)) fail("筹码超过 10 枚");
}

/* ---------- 给某个座位看的画面 ---------- */
export interface ViewPlayer extends Holder {
  name: string;
  gems: Gems;
  cards: OwnedCard[];
  bonus: Record<Color, number>;
  points: number;
  crowns: number;
  colorPoints: Record<Color, number>;
  reserved: { id: number | null; level: 1 | 2 | 3; hidden: boolean }[];
  royals: number[];
  privileges: number;
  cf: number[];
  goals: { points: number; crowns: number; color: number };
  reserveLimit: number;
  handCount: number;
}
export interface DuelView {
  me: number;
  players: ViewPlayer[];
  board: (Token | null)[];
  bag: number;
  deckCount: number[];
  pyramid: (number | null)[][];
  royals: number[];
  supply: number;
  cf: boolean;
  cfRow: (number | null)[];
  cfDeck: number;
  turn: number;
  start: number;
  phase: Phase;
  refilled: boolean;
  again: boolean;
  pending: number | null;
  takeMode: TakeMode | null;
  round: number;
  log: DuelEvent[];
  winner: number | null;
  winBy: WinBy[];
  /** 提示：当前这个人能做什么 */
  canRefill: boolean;
  mustRefill: boolean;
  stuck: boolean;
  privilegeMax: number;
  reservePicks: number;
  endPowers: EndPower[];
  /** 「看牌堆顶」只有本人看得到 */
  peek: { level: 1 | 2 | 3; ids: number[] } | null;
}
export function viewForDuel(s: DuelState, seat: number): DuelView {
  const over = s.phase === "FINISHED";
  return {
    me: seat,
    players: s.players.map((p, i) => ({
      name: p.name,
      gems: { ...p.gems },
      cards: p.cards.map((c) => ({ ...c })),
      bonus: bonuses(p),
      points: points(p),
      crowns: crowns(p),
      colorPoints: colorPoints(p),
      reserved: p.reserved.map((r) => ({ id: r.hidden && i !== seat && !over ? null : r.id, level: card(r.id).level, hidden: r.hidden })),
      royals: [...p.royals],
      privileges: p.privileges,
      cf: [...p.cf],
      goals: winGoals(p),
      reserveLimit: reserveLimit(p),
      handCount: handLimitCount(p),
    })),
    board: [...s.board],
    bag: s.bag.length,
    deckCount: s.decks.map((d) => d.length),
    pyramid: s.pyramid.map((r) => [...r]),
    royals: [...s.royals],
    supply: PRIVILEGES - s.players[0].privileges - s.players[1].privileges,
    cf: s.cf,
    cfRow: [...s.cfRow],
    cfDeck: s.cfDeck.length,
    turn: s.turn,
    start: s.start,
    phase: s.phase,
    refilled: s.refilled,
    again: s.again,
    pending: s.pending,
    takeMode: s.takeMode,
    round: s.round,
    log: s.log.slice(-80).map((e) => (e.t === "reserve" && e.fromDeck && e.by !== seat && !over ? { ...e, id: null } : e)),
    winner: s.winner,
    winBy: [...s.winBy],
    canRefill: canRefill(s),
    mustRefill: mustRefill(s, s.turn),
    stuck: stuck(s, s.turn),
    privilegeMax: privilegeMax(s, s.turn),
    reservePicks: reservePicks(s, s.turn),
    endPowers: endPowers(s, s.turn),
    peek: s.peek && s.turn === seat ? { level: s.peek.level, ids: [...s.peek.ids] } : null,
  };
}
