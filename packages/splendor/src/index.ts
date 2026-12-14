/**
 * 璀璨宝石（Splendor）基础版规则引擎：纯函数，不读时钟、不用 Math.random（随机只来自 seed）。
 * 规则依据：官方规则书（Space Cowboys，2014 / 2024 新版同规则），见 docs/splendor/规则.md。
 *
 * 线上取舍（写在规则说明里）：
 * - 买牌时自动先用宝石、不够再用黄金（实体规则允许自愿多用黄金，线上省掉这个选择，对结果几乎无影响）。
 * - 一个行动都做不了时可以「跳过」（官方规则书没写，按官方赛事规则处理）。
 * - 拿三种不同颜色：桌上不足 3 种颜色时，拿剩下的几种（BGA 同样处理）。
 */
import { CARDS, COLORS, NOBLES, type Color, type DevCard, type Noble } from "./data.ts";

export { CARDS, COLORS, NOBLES, type Color, type DevCard, type Noble };
export type Token = Color | "gold";
export const TOKENS: Token[] = [...COLORS, "gold"];
export type Gems = Record<Token, number>;

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 4;
export const WIN_POINTS = 15;
export const HAND_LIMIT = 10;
export const RESERVE_LIMIT = 3;
export const GOLD = 5;
/** 每色宝石数：2 人 4 个，3 人 5 个，4 人 7 个 */
export const gemsFor = (n: number) => (n <= 2 ? 4 : n === 3 ? 5 : 7);
export const COLOR_NAME: Record<Token, string> = { white: "白钻", blue: "蓝宝石", green: "绿宝石", red: "红宝石", black: "黑玛瑙", gold: "黄金" };
export const LEVEL_NAME = ["", "一级", "二级", "三级"] as const;

export const card = (id: number): DevCard => CARDS[id];
export const noble = (id: number): Noble => NOBLES[id];

export interface Reserved { id: number; /** 从牌堆顶盲扣的，别人看不到是哪张 */ hidden: boolean }
export interface GMPlayer {
  name: string;
  gems: Gems;
  /** 买下的发展卡 id */
  cards: number[];
  reserved: Reserved[];
  nobles: number[];
}
export type Phase = "TURN" | "DISCARD" | "NOBLE" | "FINISHED";
export type GMEvent = { seq: number } & (
  | { t: "take"; by: number; gems: Partial<Gems> }
  | { t: "reserve"; by: number; level: 1 | 2 | 3; id: number | null; gold: boolean; fromDeck: boolean }
  | { t: "buy"; by: number; id: number; fromReserve: boolean; paid: Partial<Gems> }
  | { t: "discard"; by: number; gems: Partial<Gems> }
  | { t: "noble"; by: number; id: number; auto: boolean }
  | { t: "pass"; by: number }
  | { t: "last"; by: number }
  | { t: "end" }
);
export interface GMState {
  players: GMPlayer[];
  bank: Gems;
  /** decks[0] = 一级牌堆（数组末尾是牌堆顶） */
  decks: number[][];
  /** board[0] = 一级 4 个位置；null = 牌堆已空 */
  board: (number | null)[][];
  nobles: number[];
  start: number;
  turn: number;
  phase: Phase;
  /** 第几轮（每人一回合算一轮） */
  round: number;
  /** 有人达到 15 分：打完这一轮结束 */
  lastRound: boolean;
  /** NOBLE 阶段可选的贵族 */
  options: number[];
  log: GMEvent[];
  /** 事件流水号（前端靠它认出新事件） */
  seq: number;
  /** 结束时：名次（座位号），并列的按座位排 */
  ranking: number[] | null;
  winners: number[];
}
export type Command = { actor: number } & (
  | { type: "TAKE"; colors: Color[] }
  | { type: "RESERVE"; level: 1 | 2 | 3; slot: number | "deck" }
  | { type: "BUY"; id: number }
  | { type: "DISCARD"; gems: Partial<Gems> }
  | { type: "NOBLE"; id: number }
  | { type: "PASS" }
);
export type DistOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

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
function shuffle<T>(xs: T[], rand: () => number) {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const emptyGems = (): Gems => ({ white: 0, blue: 0, green: 0, red: 0, black: 0, gold: 0 });
export const total = (g: Partial<Gems>) => TOKENS.reduce((t, k) => t + (g[k] ?? 0), 0);
const fail = (msg: string): never => { throw new Error(msg); };

export function createGM(names: string[], opts: { seed: number; start?: number }): GMState {
  const n = names.length;
  if (n < MIN_PLAYERS || n > MAX_PLAYERS) fail(`璀璨宝石需要 ${MIN_PLAYERS}–${MAX_PLAYERS} 人`);
  const rand = rng(opts.seed);
  const decks = [1, 2, 3].map((lv) => shuffle(CARDS.filter((c) => c.level === lv).map((c) => c.id), rand));
  const board = decks.map((d) => [0, 1, 2, 3].map(() => d.pop() ?? null));
  const nobles = shuffle(NOBLES.map((x) => x.id), rand).slice(0, n + 1);
  const g = gemsFor(n);
  const start = opts.start ?? 0;
  return {
    players: names.map((name) => ({ name, gems: emptyGems(), cards: [], reserved: [], nobles: [] })),
    bank: { white: g, blue: g, green: g, red: g, black: g, gold: GOLD },
    decks, board, nobles, start, turn: start, phase: "TURN", round: 1, lastRound: false,
    options: [], log: [], seq: 0, ranking: null, winners: [],
  };
}

/** 某人每种颜色的奖励（买下的发展卡张数） */
export function bonuses(p: GMPlayer): Record<Color, number> {
  const b = { white: 0, blue: 0, green: 0, red: 0, black: 0 };
  for (const id of p.cards) b[card(id).bonus]++;
  return b;
}
export const points = (p: GMPlayer) => p.cards.reduce((t, id) => t + card(id).points, 0) + p.nobles.reduce((t, id) => t + noble(id).points, 0);

/** 买这张牌要付的宝石（先用宝石、不够补黄金）；付不起返回 null */
export function payment(p: GMPlayer, id: number): Partial<Gems> | null {
  const c = card(id);
  const b = bonuses(p);
  const pay: Partial<Gems> = {};
  let gold = 0;
  for (const col of COLORS) {
    const need = Math.max(0, (c.cost[col] ?? 0) - b[col]);
    const own = Math.min(need, p.gems[col]);
    if (own) pay[col] = own;
    gold += need - own;
  }
  if (gold > p.gems.gold) return null;
  if (gold) pay.gold = gold;
  return pay;
}
/** 还差几颗才买得起（算上黄金）；0 = 买得起 */
export function shortBy(p: GMPlayer, id: number) {
  const c = card(id);
  const b = bonuses(p);
  let miss = 0;
  for (const col of COLORS) miss += Math.max(0, (c.cost[col] ?? 0) - b[col] - p.gems[col]);
  return Math.max(0, miss - p.gems.gold);
}
const qualifies = (p: GMPlayer, id: number) => {
  const b = bonuses(p);
  return COLORS.every((c) => b[c] >= (noble(id).need[c] ?? 0));
};
/** 「拿三种不同颜色」这次最多/最少拿几种：桌上有几种颜色就拿几种，最多 3 */
export const takeThreeCount = (s: GMState) => Math.min(3, COLORS.filter((c) => s.bank[c] > 0).length);
export const canTakeTwo = (s: GMState, c: Color) => s.bank[c] >= 4;
export const reservable = (s: GMState, seat: number) => s.players[seat].reserved.length < RESERVE_LIMIT;
/** 这回合有没有任何能做的行动 */
export function hasMove(s: GMState, seat: number) {
  const p = s.players[seat];
  if (takeThreeCount(s) > 0) return true;
  if (reservable(s, seat) && (s.board.some((row) => row.some((x) => x !== null)) || s.decks.some((d) => d.length))) return true;
  const ids = [...s.board.flat().filter((x): x is number => x !== null), ...p.reserved.map((r) => r.id)];
  return ids.some((id) => payment(p, id));
}

export function reduceGM(state: GMState, cmd: Command): GMState {
  const s: GMState = structuredClone(state);
  if (s.phase === "FINISHED") fail("这局已经结束");
  const seat = cmd.actor;
  if (seat !== s.turn) fail("还没轮到你");
  const p = s.players[seat];
  if (s.phase === "DISCARD") {
    if (cmd.type !== "DISCARD") return fail("先把宝石退回到 10 个");
    const g = cmd.gems ?? {};
    const over = total(p.gems) - HAND_LIMIT;
    if (total(g) !== over) fail(`要退回正好 ${over} 个`);
    for (const k of TOKENS) {
      const n = g[k] ?? 0;
      if (!Number.isInteger(n) || n < 0 || n > p.gems[k]) fail("退回的宝石数量不对");
    }
    for (const k of TOKENS) {
      const n = g[k] ?? 0;
      p.gems[k] -= n;
      s.bank[k] += n;
    }
    emit(s, { t: "discard", by: seat, gems: clean(g) });
    return afterTokens(s, seat);
  }
  if (s.phase === "NOBLE") {
    if (cmd.type !== "NOBLE") return fail("先选一位来拜访的贵族");
    if (!s.options.includes(cmd.id)) fail("这位贵族不能选");
    takeNoble(s, seat, cmd.id, false);
    return endTurn(s, seat);
  }
  switch (cmd.type) {
    case "TAKE": {
      const cs = cmd.colors;
      if (!Array.isArray(cs) || !cs.every((c) => (COLORS as readonly string[]).includes(c))) fail("宝石颜色不对");
      const two = cs.length === 2 && cs[0] === cs[1];
      if (two) {
        if (!canTakeTwo(s, cs[0])) fail("这种颜色剩下不到 4 个，不能拿两个同色");
      } else {
        if (new Set(cs).size !== cs.length) fail("要拿三种不同颜色");
        const want = takeThreeCount(s);
        if (cs.length !== want) fail(want === 3 ? "要拿 3 个不同颜色" : `桌上只剩 ${want} 种颜色，要拿 ${want} 个`);
        if (cs.some((c) => s.bank[c] <= 0)) fail("这种颜色已经拿完了");
      }
      const got: Partial<Gems> = {};
      for (const c of cs) {
        s.bank[c]--;
        p.gems[c]++;
        got[c] = (got[c] ?? 0) + 1;
      }
      emit(s, { t: "take", by: seat, gems: got });
      return afterTokens(s, seat);
    }
    case "RESERVE": {
      if (!reservable(s, seat)) fail(`最多保留 ${RESERVE_LIMIT} 张`);
      const lv = cmd.level;
      if (lv !== 1 && lv !== 2 && lv !== 3) fail("牌的等级不对");
      let id: number;
      const fromDeck = cmd.slot === "deck";
      if (fromDeck) {
        id = s.decks[lv - 1].pop() ?? fail("这一级的牌堆已经空了");
      } else {
        const slot = cmd.slot as number;
        if (!Number.isInteger(slot) || slot < 0 || slot > 3) fail("位置不对");
        id = s.board[lv - 1][slot] ?? fail("这个位置没有牌");
        s.board[lv - 1][slot] = s.decks[lv - 1].pop() ?? null;
      }
      p.reserved.push({ id, hidden: fromDeck });
      const gold = s.bank.gold > 0;
      if (gold) {
        s.bank.gold--;
        p.gems.gold++;
      }
      emit(s, { t: "reserve", by: seat, level: lv, id: fromDeck ? null : id, gold, fromDeck });
      return afterTokens(s, seat);
    }
    case "BUY": {
      const id = cmd.id;
      const r = p.reserved.findIndex((x) => x.id === id);
      let pos: [number, number] | null = null;
      if (r < 0) {
        for (let lv = 0; lv < 3; lv++) {
          const i = s.board[lv].indexOf(id);
          if (i >= 0) pos = [lv, i];
        }
        if (!pos) fail("这张牌不在桌上，也不在你的保留区");
      }
      const pay = payment(p, id) ?? fail(`还差 ${shortBy(p, id)} 颗宝石，买不起`);
      for (const k of TOKENS) {
        const n = pay[k] ?? 0;
        p.gems[k] -= n;
        s.bank[k] += n;
      }
      if (r >= 0) p.reserved.splice(r, 1);
      else s.board[pos![0]][pos![1]] = s.decks[pos![0]].pop() ?? null;
      p.cards.push(id);
      emit(s, { t: "buy", by: seat, id, fromReserve: r >= 0, paid: clean(pay) });
      return afterTokens(s, seat);
    }
    case "PASS": {
      if (hasMove(s, seat)) fail("还有能做的行动，不能跳过");
      emit(s, { t: "pass", by: seat });
      return afterTokens(s, seat);
    }
    default:
      return fail("现在不能这样做");
  }
}
function emit(s: GMState, e: DistOmit<GMEvent, "seq">) {
  s.seq++;
  s.log.push({ ...e, seq: s.seq } as GMEvent);
}
const clean = (g: Partial<Gems>) => Object.fromEntries(TOKENS.filter((k) => (g[k] ?? 0) > 0).map((k) => [k, g[k]])) as Partial<Gems>;

/** 行动后：先检查 10 个上限，再看贵族 */
function afterTokens(s: GMState, seat: number): GMState {
  if (total(s.players[seat].gems) > HAND_LIMIT) {
    s.phase = "DISCARD";
    return s;
  }
  const can = s.nobles.filter((id) => qualifies(s.players[seat], id));
  if (can.length > 1) {
    s.phase = "NOBLE";
    s.options = can;
    return s;
  }
  if (can.length === 1) takeNoble(s, seat, can[0], true);
  return endTurn(s, seat);
}
function takeNoble(s: GMState, seat: number, id: number, auto: boolean) {
  s.nobles = s.nobles.filter((x) => x !== id);
  s.players[seat].nobles.push(id);
  s.options = [];
  emit(s, { t: "noble", by: seat, id, auto });
}
function endTurn(s: GMState, seat: number): GMState {
  s.phase = "TURN";
  s.options = [];
  if (!s.lastRound && points(s.players[seat]) >= WIN_POINTS) {
    s.lastRound = true;
    emit(s, { t: "last", by: seat });
  }
  const next = (seat + 1) % s.players.length;
  if (next === s.start) {
    if (s.lastRound) return finish(s);
    s.round++;
  }
  s.turn = next;
  if (s.log.length > 60) s.log = s.log.slice(-60);
  return s;
}
/** 分数高的在前；同分时买的发展卡少的在前；还一样算并列 */
export function rank(s: GMState) {
  const key = (i: number) => [points(s.players[i]), -s.players[i].cards.length] as const;
  return s.players.map((_, i) => i).sort((a, b) => key(b)[0] - key(a)[0] || key(b)[1] - key(a)[1] || a - b);
}
function finish(s: GMState): GMState {
  s.phase = "FINISHED";
  s.ranking = rank(s);
  const top = s.ranking[0];
  const same = (i: number) => points(s.players[i]) === points(s.players[top]) && s.players[i].cards.length === s.players[top].cards.length;
  s.winners = s.ranking.filter(same);
  emit(s, { t: "end" });
  return s;
}

/** 牌数、宝石数守恒检查（测试与读档用） */
export function assertInvariants(s: GMState) {
  const n = s.players.length;
  const g = gemsFor(n);
  for (const k of TOKENS) {
    const sum = s.bank[k] + s.players.reduce((t, p) => t + p.gems[k], 0);
    if (sum !== (k === "gold" ? GOLD : g)) fail(`${k} 数量不守恒：${sum}`);
    if (s.bank[k] < 0) fail("银行宝石为负");
  }
  const ids = [...s.decks.flat(), ...s.board.flat().filter((x): x is number => x !== null), ...s.players.flatMap((p) => [...p.cards, ...p.reserved.map((r) => r.id)])];
  if (ids.length !== CARDS.length || new Set(ids).size !== CARDS.length) fail("发展卡数量不守恒");
  const nb = [...s.nobles, ...s.players.flatMap((p) => p.nobles)];
  if (nb.length !== n + 1 || new Set(nb).size !== nb.length) fail("贵族数量不守恒");
  for (const p of s.players) {
    if (p.reserved.length > RESERVE_LIMIT) fail("保留超过 3 张");
  }
}

/* ---------- 给某个座位看的画面（藏住别人盲扣的牌和牌堆顺序） ---------- */
export interface ViewReserved { id: number | null; level: 1 | 2 | 3; hidden: boolean }
export interface ViewPlayer {
  name: string;
  gems: Gems;
  cards: number[];
  bonus: Record<Color, number>;
  points: number;
  reserved: ViewReserved[];
  nobles: number[];
}
export interface GMView {
  me: number;
  players: ViewPlayer[];
  bank: Gems;
  deckCount: number[];
  board: (number | null)[][];
  nobles: number[];
  start: number;
  turn: number;
  phase: Phase;
  round: number;
  lastRound: boolean;
  options: number[];
  log: GMEvent[];
  ranking: number[] | null;
  winners: number[];
}
export function viewForGM(s: GMState, seat: number): GMView {
  const over = s.phase === "FINISHED";
  return {
    me: seat,
    players: s.players.map((p, i) => ({
      name: p.name,
      gems: { ...p.gems },
      cards: [...p.cards],
      bonus: bonuses(p),
      points: points(p),
      // 盲扣的牌只有自己看得到；结束后全部公开
      reserved: p.reserved.map((r) => ({ id: r.hidden && i !== seat && !over ? null : r.id, level: card(r.id).level, hidden: r.hidden })),
      nobles: [...p.nobles],
    })),
    bank: { ...s.bank },
    deckCount: s.decks.map((d) => d.length),
    board: s.board.map((r) => [...r]),
    nobles: [...s.nobles],
    start: s.start,
    turn: s.turn,
    phase: s.phase,
    round: s.round,
    lastRound: s.lastRound,
    options: [...s.options],
    log: s.log.slice(-30).map((e) => (e.t === "reserve" && e.fromDeck && e.by !== seat && !over ? { ...e, id: null } : e)),
    ranking: s.ranking ? [...s.ranking] : null,
    winners: [...s.winners],
  };
}
