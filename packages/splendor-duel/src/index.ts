/**
 * 璀璨宝石·对决（Splendor Duel）规则引擎：纯函数，服务器权威。
 * 规则按官方规则书，细节与 BGA 官方实现（github.com/thoun/splendorduel）逐条对齐：
 *  - 棋盘 5×5，袋子里 25 枚：五色各 4、珍珠 2、黄金 3；补充时按中心向外的螺旋顺序填空格。
 *  - 特权卷轴共 3 张，后手开局拿 1 张。
 *  - 回合：可选行动（先用特权，各拿 1 枚非黄金；再补充棋盘，对手得 1 特权）→ 必选行动三选一：
 *    拿 1~3 枚相邻成直线的宝石/珍珠（不能拿黄金）；拿 1 枚黄金并扣一张牌；买一张牌。
 *  - 一次拿到 3 枚同色或 2 枚珍珠：对手得 1 特权。拿不了也买不了时必须先补充棋盘。
 *  - 卡牌能力：再来一回合、百搭（放到已有颜色的一列）、从棋盘拿 1 枚同色、拿 1 特权、从对手拿 1 枚非黄金。
 *  - 皇冠累计到 3、6 时选一张皇室卡（有能力）。
 *  - 回合结束：宝石最多 10 枚；补牌；达成 20 分 / 10 皇冠 / 单一颜色列 10 分之一即获胜。
 */
import { CARDS, ROYALS, type Ability, type Color, type DuelCard } from "./data.ts";

export { CARDS, ROYALS };
export type { Ability, Color, DuelCard };

export const COLORS: Color[] = ["white", "blue", "green", "red", "black"];
export type Gem = Color | "pearl";
export type Token = Gem | "gold";
export const TOKENS: Token[] = ["white", "blue", "green", "red", "black", "pearl", "gold"];
export const COLOR_NAME: Record<Token, string> = { white: "白", blue: "蓝", green: "绿", red: "红", black: "黑", pearl: "珍珠", gold: "黄金" };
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
const TOKEN_SET: Record<Token, number> = { white: 4, blue: 4, green: 4, red: 4, black: 4, pearl: 2, gold: 3 };

export type Gems = Record<Token, number>;
export interface OwnedCard { id: number; col: Color | null }
export interface Player {
  name: string;
  gems: Gems;
  cards: OwnedCard[];
  reserved: { id: number; hidden: boolean }[];
  royals: number[];
  privileges: number;
}
export type Phase = "TURN" | "RESERVE" | "JOKER" | "MATCH" | "STEAL" | "ROYAL" | "DISCARD" | "FINISHED";
export type WinBy = "points" | "crowns" | "color";

export type DuelEvent = { seq: number } & (
  | { t: "privilege"; by: number; cells: number[]; gems: Gem[] }
  | { t: "refill"; by: number; cells: number[]; tokens: Token[] }
  | { t: "scroll"; to: number; from: "supply" | "opponent"; why: "refill" | "three" | "pearls" | "card" | "royal" }
  | { t: "take"; by: number; cells: number[]; gems: Token[] }
  | { t: "reserve"; by: number; level: 1 | 2 | 3; id: number | null; fromDeck: boolean }
  | { t: "buy"; by: number; id: number; fromReserve: boolean; paid: Partial<Gems> }
  | { t: "joker"; by: number; id: number; col: Color }
  | { t: "match"; by: number; cell: number; gem: Gem }
  | { t: "steal"; by: number; gem: Gem }
  | { t: "royal"; by: number; id: number }
  | { t: "again"; by: number }
  | { t: "skip"; by: number; what: "match" | "steal" }
  | { t: "discard"; by: number; gems: Partial<Gems> }
  | { t: "pass"; by: number }
  | { t: "end"; winner: number; by: WinBy[] }
);
type DistOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
export type DuelEventBody = DistOmit<DuelEvent, "seq">;

export interface DuelState {
  players: [Player, Player];
  /** 25 格，null = 空 */
  board: (Token | null)[];
  bag: Token[];
  decks: number[][];
  /** 三级金字塔：row[0] 一级 5 张 … */
  pyramid: (number | null)[][];
  royals: number[];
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
  round: number;
  rngState: number;
  log: DuelEvent[];
  seq: number;
  winner: number | null;
  winBy: WinBy[];
}

export type Command = { actor: number } & (
  | { type: "PRIVILEGE"; cells: number[] }
  | { type: "REFILL" }
  | { type: "TAKE"; cells: number[] }
  | { type: "RESERVE"; level: 1 | 2 | 3; slot: number | "deck" }
  | { type: "BUY"; id: number }
  | { type: "JOKER"; col: Color }
  | { type: "MATCH"; cell: number }
  | { type: "STEAL"; gem: Gem }
  | { type: "ROYAL"; id: number }
  | { type: "DISCARD"; gems: Partial<Gems> }
  | { type: "PASS" }
);

export class DuelError extends Error {}
const fail = (msg: string): never => { throw new DuelError(msg); };

/* ---------- 随机数（状态里存种子，重放确定） ---------- */
function next(s: DuelState) {
  s.rngState = (s.rngState + 0x6d2b79f5) >>> 0;
  let t = s.rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function shuffle<T>(s: DuelState, a: T[]) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(next(s) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** 外部用的随机数（人机） */
export function rng(seed: number) {
  const s = { rngState: seed >>> 0 } as DuelState;
  return () => next(s);
}

export const card = (id: number) => CARDS[id] ?? fail("没有这张牌");
export const zero = (): Gems => ({ white: 0, blue: 0, green: 0, red: 0, black: 0, pearl: 0, gold: 0 });
export const total = (g: Partial<Gems>) => TOKENS.reduce((t, k) => t + (g[k] ?? 0), 0);
const opp = (seat: number) => 1 - seat;
const emit = (s: DuelState, e: DuelEventBody) => { s.log.push({ ...e, seq: ++s.seq } as DuelEvent); };

/** 每种颜色的折扣（百搭卡按放到的那一列算） */
export function bonuses(p: Player): Record<Color, number> {
  const b = { white: 0, blue: 0, green: 0, red: 0, black: 0 };
  for (const o of p.cards) if (o.col) b[o.col] += card(o.id).n;
  return b;
}
export const points = (p: Player) => p.cards.reduce((t, o) => t + card(o.id).points, 0) + p.royals.reduce((t, r) => t + ROYALS[r].points, 0);
export const crowns = (p: Player) => p.cards.reduce((t, o) => t + card(o.id).crowns, 0);
/** 每一列（颜色）的分数，百搭卡算进它放的那一列；没颜色的牌不算 */
export function colorPoints(p: Player): Record<Color, number> {
  const out = { white: 0, blue: 0, green: 0, red: 0, black: 0 };
  for (const o of p.cards) if (o.col) out[o.col] += card(o.id).points;
  return out;
}
export const hasColoredCard = (p: Player) => p.cards.some((o) => o.col !== null);

/** 买这张牌要付的宝石（先用同色和珍珠，不够的用黄金）；买不起返回 null */
export function payment(p: Player, id: number): Partial<Gems> | null {
  const c = card(id);
  if (c.wild && !hasColoredCard(p)) return null;
  const b = bonuses(p);
  const pay: Partial<Gems> = {};
  let gold = 0;
  for (const k of [...COLORS, "pearl"] as Gem[]) {
    const need = Math.max(0, (c.cost[k] ?? 0) - (k === "pearl" ? 0 : b[k as Color]));
    const own = Math.min(need, p.gems[k]);
    if (own) pay[k] = own;
    gold += need - own;
  }
  if (gold > p.gems.gold) return null;
  if (gold) pay.gold = gold;
  return pay;
}
export const shortBy = (p: Player, id: number) => {
  const c = card(id);
  const b = bonuses(p);
  let gold = 0;
  for (const k of [...COLORS, "pearl"] as Gem[]) gold += Math.max(0, (c.cost[k] ?? 0) - (k === "pearl" ? 0 : b[k as Color]) - p.gems[k]);
  return Math.max(0, gold - p.gems.gold);
};

/* ---------- 开局 ---------- */
export function createDuel(names: [string, string] | string[], opts: { seed: number; start?: number }): DuelState {
  if (names.length !== 2) fail("对决版只能 2 人玩");
  const start = opts.start ?? 0;
  const s: DuelState = {
    players: [0, 1].map((i) => ({ name: names[i], gems: zero(), cards: [], reserved: [], royals: [], privileges: i === start ? 0 : 1 })) as unknown as [Player, Player],
    board: Array(25).fill(null),
    bag: TOKENS.flatMap((k) => Array<Token>(TOKEN_SET[k]).fill(k)),
    decks: [[], [], []],
    pyramid: [[], [], []],
    royals: ROYALS.map((r) => r.id),
    turn: start,
    start,
    phase: "TURN",
    refilled: false,
    again: false,
    royalDue: false,
    pending: null,
    round: 1,
    rngState: opts.seed >>> 0,
    log: [],
    seq: 0,
    winner: null,
    winBy: [],
  };
  for (const lv of [1, 2, 3] as const) s.decks[lv - 1] = shuffle(s, CARDS.filter((c) => c.level === lv).map((c) => c.id));
  for (let lv = 0; lv < 3; lv++) s.pyramid[lv] = Array.from({ length: ROW_SIZE[lv] }, () => s.decks[lv].pop() ?? null);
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
export const canReserve = (s: DuelState, seat: number) => s.players[seat].reserved.length < RESERVE_LIMIT;
export const boardCount = (s: DuelState) => s.board.filter((x) => x !== null).length;
export const canRefill = (s: DuelState) => !s.refilled && s.bag.length > 0 && boardCount(s) < 25;
export const canUsePrivilege = (s: DuelState, seat: number) => !s.refilled && s.players[seat].privileges > 0 && s.board.some((x) => x !== null && x !== "gold");
export function canTakeTokens(s: DuelState, seat: number) {
  if (s.board.some((x) => x !== null && x !== "gold")) return true;
  return s.board.includes("gold") && canReserve(s, seat) && hasReservable(s);
}
const hasReservable = (s: DuelState) => s.pyramid.some((r) => r.some((x) => x !== null)) || s.decks.some((d) => d.length > 0);
export function buyable(s: DuelState, seat: number) {
  const p = s.players[seat];
  return [...s.pyramid.flat().filter((x): x is number => x !== null), ...p.reserved.map((r) => r.id)].filter((id) => payment(p, id));
}
/** 拿不了也买不了、但能补充时：必须先补充棋盘 */
export const mustRefill = (s: DuelState, seat: number) => canRefill(s) && !canTakeTokens(s, seat) && !buyable(s, seat).length;
/** 什么都做不了（极少见）：允许跳过 */
export const stuck = (s: DuelState, seat: number) => !canRefill(s) && !canTakeTokens(s, seat) && !buyable(s, seat).length;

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
      if (cmd.type !== "DISCARD") return fail("先退回多余的宝石");
      const need = total(p.gems) - HAND_LIMIT;
      const back = cmd.gems ?? {};
      if (TOKENS.some((k) => (back[k] ?? 0) < 0 || (back[k] ?? 0) > p.gems[k])) fail("退回的宝石不对");
      if (total(back) !== need) fail(`要退回 ${need} 枚`);
      for (const k of TOKENS) { const n = back[k] ?? 0; p.gems[k] -= n; for (let i = 0; i < n; i++) s.bag.push(k); }
      emit(s, { t: "discard", by: seat, gems: clean(back) });
      return finishTurn(s, seat);
    }
    case "RESERVE": {
      if (cmd.type !== "RESERVE") return fail("拿了黄金，选一张牌扣下");
      doReserve(s, seat, cmd.level, cmd.slot);
      return afterMain(s, seat, null);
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
      if (cmd.type !== "MATCH") return fail("先从棋盘上拿 1 枚同色宝石");
      const col = card(s.pending!).bonus!;
      if (s.board[cmd.cell] !== col) fail(`要拿${COLOR_NAME[col]}色的`);
      s.board[cmd.cell] = null;
      p.gems[col]++;
      emit(s, { t: "match", by: seat, cell: cmd.cell, gem: col });
      s.pending = null;
      return afterPower(s, seat);
    }
    case "STEAL": {
      if (cmd.type !== "STEAL") return fail("先选对手的 1 枚宝石");
      if (cmd.gem === ("gold" as Gem) || !(cmd.gem in o.gems) || o.gems[cmd.gem] <= 0) fail("只能拿对手有的宝石或珍珠（不能拿黄金）");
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
      s.royalDue = false;
      emit(s, { t: "royal", by: seat, id: cmd.id });
      return applyPowers(s, seat, ROYALS[cmd.id].ab, null);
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
      if (cells.length > p.privileges) fail(`你只有 ${p.privileges} 张特权`);
      const gems = cells.map((i) => { const t = s.board[i] ?? fail("那一格是空的"); if (t === "gold") fail("特权不能拿黄金"); return t as Gem; });
      for (const i of cells) s.board[i] = null;
      for (const g of gems) p.gems[g]++;
      p.privileges -= cells.length;
      emit(s, { t: "privilege", by: seat, cells, gems });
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
        if (!canReserve(s, seat)) fail(`最多保留 ${RESERVE_LIMIT} 张，不能再拿黄金`);
        if (!hasReservable(s)) fail("没有可以扣的牌了");
        s.board[cells[0]] = null;
        p.gems.gold++;
        emit(s, { t: "take", by: seat, cells, gems: ["gold"] });
        s.phase = "RESERVE";
        return s;
      }
      if (!inLine(cells)) fail("要拿相邻、在一条直线上的宝石（横、竖、斜都行，中间不能有空格）");
      for (const i of cells) s.board[i] = null;
      for (const g of got) p.gems[g]++;
      emit(s, { t: "take", by: seat, cells, gems: got });
      if (got.filter((g) => g === "pearl").length >= 2) giveScroll(s, opp(seat), "pearls");
      else if (COLORS.some((c) => got.filter((g) => g === c).length >= 3)) giveScroll(s, opp(seat), "three");
      return afterMain(s, seat, null);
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
      const pay = payment(p, id) ?? fail(`还差 ${shortBy(p, id)} 枚，买不起`);
      for (const k of TOKENS) { const n = pay[k] ?? 0; p.gems[k] -= n; for (let i = 0; i < n; i++) s.bag.push(k); }
      if (r >= 0) p.reserved.splice(r, 1);
      else s.pyramid[pos![0]][pos![1]] = null;
      p.cards.push({ id, col: c.wild ? null : c.bonus });
      emit(s, { t: "buy", by: seat, id, fromReserve: r >= 0, paid: clean(pay) });
      return afterMain(s, seat, id);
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

/** 主行动做完：买的牌先结算皇冠和能力 */
function afterMain(s: DuelState, seat: number, bought: number | null): DuelState {
  if (bought === null) return endOfTurn(s, seat);
  const c = card(bought);
  const after = crowns(s.players[seat]);
  const before = after - c.crowns;
  s.royalDue = c.crowns > 0 && ((before < 3 && after >= 3) || (before < 6 && after >= 6));
  return applyPowers(s, seat, c.ab, bought);
}

/** 依次结算能力；需要玩家选择的停下来等 */
function applyPowers(s: DuelState, seat: number, ab: Ability[], id: number | null): DuelState {
  const p = s.players[seat];
  const o = s.players[opp(seat)];
  let wait: Phase | null = null;
  for (const a of ab) {
    if (a === "again") { s.again = true; emit(s, { t: "again", by: seat }); }
    else if (a === "privilege") giveScroll(s, seat, id === null ? "royal" : "card");
    else if (a === "wild") { s.pending = id; wait = "JOKER"; }
    else if (a === "match") {
      const col = card(id!).bonus!;
      if (s.board.includes(col)) { s.pending = id; wait = "MATCH"; }
      else emit(s, { t: "skip", by: seat, what: "match" });
    } else if (a === "steal") {
      if (([...COLORS, "pearl"] as Gem[]).some((g) => o.gems[g] > 0)) wait = "STEAL";
      else emit(s, { t: "skip", by: seat, what: "steal" });
    }
  }
  void p;
  if (wait) { s.phase = wait; return s; }
  return afterPower(s, seat);
}

/** 能力结算完：该拿皇室卡就拿，然后结束回合 */
function afterPower(s: DuelState, seat: number): DuelState {
  if (s.royalDue && s.royals.length) { s.phase = "ROYAL"; return s; }
  s.royalDue = false;
  return endOfTurn(s, seat);
}

function endOfTurn(s: DuelState, seat: number): DuelState {
  if (total(s.players[seat].gems) > HAND_LIMIT) { s.phase = "DISCARD"; return s; }
  return finishTurn(s, seat);
}

export function winReasons(p: Player): WinBy[] {
  const out: WinBy[] = [];
  if (points(p) >= WIN_POINTS) out.push("points");
  if (crowns(p) >= WIN_CROWNS) out.push("crowns");
  if (Object.values(colorPoints(p)).some((n) => n >= WIN_COLOR)) out.push("color");
  return out;
}

function finishTurn(s: DuelState, seat: number): DuelState {
  // 补牌
  for (let lv = 0; lv < 3; lv++) for (let i = 0; i < ROW_SIZE[lv]; i++) if (s.pyramid[lv][i] === null && s.decks[lv].length) s.pyramid[lv][i] = s.decks[lv].pop()!;
  s.phase = "TURN";
  s.pending = null;
  s.refilled = false;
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
  for (const k of TOKENS) {
    const n = s.board.filter((x) => x === k).length + s.bag.filter((x) => x === k).length + s.players[0].gems[k] + s.players[1].gems[k];
    if (n !== TOKEN_SET[k]) fail(`${COLOR_NAME[k]} 数量不守恒：${n}`);
    if (s.players.some((p) => p.gems[k] < 0)) fail("宝石为负");
  }
  const ids = [...s.decks.flat(), ...s.pyramid.flat().filter((x): x is number => x !== null), ...s.players.flatMap((p) => [...p.cards.map((c) => c.id), ...p.reserved.map((r) => r.id)])];
  if (ids.length !== CARDS.length || new Set(ids).size !== CARDS.length) fail("卡牌数量不守恒");
  const roy = [...s.royals, ...s.players.flatMap((p) => p.royals)];
  if (roy.length !== ROYALS.length || new Set(roy).size !== ROYALS.length) fail("皇室卡不守恒");
  const pv = s.players[0].privileges + s.players[1].privileges;
  if (pv > PRIVILEGES || s.players.some((p) => p.privileges < 0)) fail("特权数量不对");
  for (const p of s.players) {
    if (p.reserved.length > RESERVE_LIMIT) fail("保留超过 3 张");
    for (const o of p.cards) if (card(o.id).wild && o.col === null && !(s.phase === "JOKER" && s.pending === o.id)) fail("百搭卡没放好");
  }
  if (s.phase !== "DISCARD" && s.phase !== "FINISHED" && s.phase === "TURN" && s.players.some((p) => total(p.gems) > HAND_LIMIT)) fail("宝石超过 10 枚");
}

/* ---------- 给某个座位看的画面 ---------- */
export interface ViewPlayer {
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
  turn: number;
  start: number;
  phase: Phase;
  refilled: boolean;
  again: boolean;
  pending: number | null;
  round: number;
  log: DuelEvent[];
  winner: number | null;
  winBy: WinBy[];
  /** 提示：当前这个人能做什么 */
  canRefill: boolean;
  mustRefill: boolean;
  stuck: boolean;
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
    })),
    board: [...s.board],
    bag: s.bag.length,
    deckCount: s.decks.map((d) => d.length),
    pyramid: s.pyramid.map((r) => [...r]),
    royals: [...s.royals],
    supply: PRIVILEGES - s.players[0].privileges - s.players[1].privileges,
    turn: s.turn,
    start: s.start,
    phase: s.phase,
    refilled: s.refilled,
    again: s.again,
    pending: s.pending,
    round: s.round,
    log: s.log.slice(-80).map((e) => (e.t === "reserve" && e.fromDeck && e.by !== seat && !over ? { ...e, id: null } : e)),
    winner: s.winner,
    winBy: [...s.winBy],
    canRefill: canRefill(s),
    mustRefill: mustRefill(s, s.turn),
    stuck: stuck(s, s.turn),
  };
}
