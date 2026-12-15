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
  /** 贸易站模块：已经插上家徽的能力（0~4） */
  posts?: number[];
}
export type Phase = "TURN" | "FORT" | "CONQUEST" | "POST_GEM" | "DISCARD" | "NOBLE" | "FINISHED";
/**
 * 贸易站模块（官方扩展「璀璨之城」）：回合结束（贵族之后）满足条件就自动插 1 个家徽，此后一直有效。
 *  0：3 红 + 1 白 —— 每买 1 张牌，拿 1 个宝石（插家徽的那回合不算）
 *  1：2 白 —— 拿 2 个同色时，再拿 1 个别的颜色
 *  2：3 蓝 + 1 黑 —— 买牌时每个黄金当 2 个同色宝石（上限仍按 1 个算）
 *  3：5 绿 + 1 位贵族 —— 5 分
 *  4：3 黑 —— 你插了几个家徽就几分
 */
export const POSTS: { need: Partial<Record<Color, number>>; noble?: boolean }[] = [
  { need: { red: 3, white: 1 } },
  { need: { white: 2 } },
  { need: { blue: 3, black: 1 } },
  { need: { green: 5 }, noble: true },
  { need: { black: 3 } },
];
export const hasPost = (p: { posts?: number[] }, i: number) => !!p.posts?.includes(i);
export const postPoints = (p: GMPlayer) => (hasPost(p, 3) ? 5 : 0) + (hasPost(p, 4) ? p.posts!.length : 0);
/** 要塞模块（官方扩展「日不落」）：每人 3 座 */
export const FORTS_PER_PLAYER = 3;
export interface Fort { seat: number; n: number }
export interface GMOptions { forts?: boolean; posts?: boolean }
export type GMEvent = { seq: number } & (
  | { t: "take"; by: number; gems: Partial<Gems>; post?: boolean }
  | { t: "post"; by: number; i: number }
  | { t: "reserve"; by: number; level: 1 | 2 | 3; id: number | null; gold: boolean; fromDeck: boolean }
  | { t: "buy"; by: number; id: number; fromReserve: boolean; paid: Partial<Gems>; conquest?: boolean }
  | { t: "fort"; by: number; mode: "place" | "move" | "remove" | "back"; id: number; from?: number; owner?: number; n?: number }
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
  /** 要塞：牌 id → 谁的、几座；null = 没开要塞模块 */
  forts: Record<number, Fort> | null;
  /** 买走后等放完要塞再补牌的空位 [等级下标, 位置] */
  refill: [number, number][];
  /** 本回合已经征服过 */
  conquered: boolean;
  /** 贸易站模块开没开（和要塞二选一） */
  posts?: boolean;
}
export type Command = { actor: number } & (
  | { type: "TAKE"; colors: Color[] }
  | { type: "RESERVE"; level: 1 | 2 | 3; slot: number | "deck" }
  | { type: "BUY"; id: number }
  | { type: "DISCARD"; gems: Partial<Gems> }
  | { type: "NOBLE"; id: number }
  | { type: "PASS" }
  | { type: "FORT"; mode: "place"; id: number }
  | { type: "FORT"; mode: "move"; from: number; id: number }
  | { type: "FORT"; mode: "remove"; id: number }
  | { type: "FORT"; mode: "skip" }
  | { type: "CONQUER"; id: number }
  | { type: "CONQUER_SKIP" }
  | { type: "POST_GEM"; color: Color }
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

export function createGM(names: string[], opts: { seed: number; start?: number } & GMOptions): GMState {
  const n = names.length;
  if (n < MIN_PLAYERS || n > MAX_PLAYERS) fail(`璀璨宝石需要 ${MIN_PLAYERS}–${MAX_PLAYERS} 人`);
  const rand = rng(opts.seed);
  const decks = [1, 2, 3].map((lv) => shuffle(CARDS.filter((c) => c.level === lv).map((c) => c.id), rand));
  const board = decks.map((d) => [0, 1, 2, 3].map(() => d.pop() ?? null));
  const nobles = shuffle(NOBLES.map((x) => x.id), rand).slice(0, n + 1);
  const g = gemsFor(n);
  const start = opts.start ?? 0;
  return {
    players: names.map((name) => ({ name, gems: emptyGems(), cards: [], reserved: [], nobles: [], posts: [] })),
    bank: { white: g, blue: g, green: g, red: g, black: g, gold: GOLD },
    decks, board, nobles, start, turn: start, phase: "TURN", round: 1, lastRound: false,
    options: [], log: [], seq: 0, ranking: null, winners: [],
    forts: opts.forts ? {} : null, refill: [], conquered: false, posts: !!opts.posts && !opts.forts,
  };
}

/* ---------- 要塞 ---------- */
export const fortsLeft = (s: GMState, seat: number) => FORTS_PER_PLAYER - Object.values(s.forts ?? {}).reduce((t, f) => t + (f.seat === seat ? f.n : 0), 0);
const faceUp = (s: GMState) => s.board.flat().filter((x): x is number => x !== null);
/** 有对手要塞的牌，这个人不能买也不能扣 */
export const blockedFor = (s: GMState, seat: number, id: number) => !!s.forts?.[id] && s.forts[id].seat !== seat;
/** 这一步能怎么放要塞 */
export function fortMoves(s: GMState, seat: number) {
  const f = s.forts ?? {};
  const targets = faceUp(s).filter((id) => !f[id] || f[id].seat === seat);
  const mine = Object.keys(f).map(Number).filter((id) => f[id].seat === seat);
  return {
    place: fortsLeft(s, seat) > 0 ? targets : [],
    move: mine.flatMap((from) => targets.filter((to) => to !== from).map((to) => [from, to] as [number, number])),
    remove: faceUp(s).filter((id) => f[id] && f[id].seat !== seat && f[id].n === 1),
  };
}
const anyFortMove = (s: GMState, seat: number) => { const m = fortMoves(s, seat); return m.place.length + m.move.length + m.remove.length > 0; };
/** 自己 3 座都在上面、还买得起的牌（征服） */
export const conquerable = (s: GMState, seat: number) =>
  s.forts && !s.conquered ? faceUp(s).filter((id) => s.forts![id]?.seat === seat && s.forts![id].n === FORTS_PER_PLAYER && payment(s.players[seat], id)) : [];
/** 牌离开桌面时，上面的要塞回到主人手里 */
function fortsBack(s: GMState, id: number) {
  const f = s.forts?.[id];
  if (!f) return;
  delete s.forts![id];
  emit(s, { t: "fort", by: f.seat, mode: "back", id, n: f.n });
}
function doRefill(s: GMState) {
  for (const [lv, i] of s.refill) if (s.board[lv][i] === null) s.board[lv][i] = s.decks[lv].pop() ?? null;
  s.refill = [];
}
/** 买完牌：开了要塞就先放要塞，再补牌 */
function afterBuy(s: GMState, seat: number): GMState {
  if (s.forts && anyFortMove(s, seat)) {
    s.phase = "FORT";
    return s;
  }
  doRefill(s);
  return afterAction(s, seat);
}
/** 主行动（或征服）做完：看能不能征服，再检查宝石上限和贵族 */
function afterAction(s: GMState, seat: number): GMState {
  s.phase = "TURN";
  if (conquerable(s, seat).length) {
    s.phase = "CONQUEST";
    s.options = conquerable(s, seat);
    return s;
  }
  return afterTokens(s, seat);
}

/** 某人每种颜色的奖励（买下的发展卡张数） */
export function bonuses(p: Pick<GMPlayer, "cards">): Record<Color, number> {
  const b = { white: 0, blue: 0, green: 0, red: 0, black: 0 };
  for (const id of p.cards) b[card(id).bonus]++;
  return b;
}
export const points = (p: GMPlayer) => p.cards.reduce((t, id) => t + card(id).points, 0) + p.nobles.reduce((t, id) => t + noble(id).points, 0) + postPoints(p);

/** 买这张牌要付的宝石（先用宝石、不够补黄金）；付不起返回 null */
export function payment(p: Pick<GMPlayer, "gems" | "cards" | "posts">, id: number): Partial<Gems> | null {
  const c = card(id);
  const b = bonuses(p);
  const pay: Partial<Gems> = {};
  // 贸易站「黄金翻倍」：每个黄金抵 2 个同色
  const per = hasPost(p, 2) ? 2 : 1;
  let gold = 0;
  for (const col of COLORS) {
    const need = Math.max(0, (c.cost[col] ?? 0) - b[col]);
    const own = Math.min(need, p.gems[col]);
    if (own) pay[col] = own;
    gold += Math.ceil((need - own) / per);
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
  const per = hasPost(p, 2) ? 2 : 1;
  for (const col of COLORS) miss += Math.ceil(Math.max(0, (c.cost[col] ?? 0) - b[col] - p.gems[col]) / per);
  return Math.max(0, miss - p.gems.gold);
}
/** 某个贸易站能力的条件满足了吗 */
export const postReady = (p: GMPlayer, i: number) => {
  const b = bonuses(p);
  const r = POSTS[i];
  return COLORS.every((c) => b[c] >= (r.need[c] ?? 0)) && (!r.noble || p.nobles.length > 0);
};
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
  if (reservable(s, seat) && (s.board.some((row) => row.some((x) => x !== null && !blockedFor(s, seat, x))) || s.decks.some((d) => d.length))) return true;
  const ids = [...s.board.flat().filter((x): x is number => x !== null && !blockedFor(s, seat, x)), ...p.reserved.map((r) => r.id)];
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
  if (s.phase === "FORT") {
    if (cmd.type !== "FORT") return fail("先放一座要塞");
    const f = s.forts!;
    const m = fortMoves(s, seat);
    if (cmd.mode === "skip") {
      if (m.place.length + m.move.length + m.remove.length) fail("还有地方可以放要塞");
    } else if (cmd.mode === "place") {
      if (!m.place.includes(cmd.id)) fail("这张牌不能放要塞");
      f[cmd.id] = { seat, n: (f[cmd.id]?.n ?? 0) + 1 };
      emit(s, { t: "fort", by: seat, mode: "place", id: cmd.id, n: f[cmd.id].n });
    } else if (cmd.mode === "move") {
      if (!m.move.some(([a, b]) => a === cmd.from && b === cmd.id)) fail("要塞不能这样移动");
      f[cmd.from].n--;
      if (!f[cmd.from].n) delete f[cmd.from];
      f[cmd.id] = { seat, n: (f[cmd.id]?.n ?? 0) + 1 };
      emit(s, { t: "fort", by: seat, mode: "move", from: cmd.from, id: cmd.id, n: f[cmd.id].n });
    } else if (cmd.mode === "remove") {
      if (!m.remove.includes(cmd.id)) fail("只能拿掉正好 1 座对手要塞");
      const owner = f[cmd.id].seat;
      delete f[cmd.id];
      emit(s, { t: "fort", by: seat, mode: "remove", id: cmd.id, owner });
    } else return fail("要塞操作不对");
    doRefill(s);
    return s.conquered ? afterTokens(s, seat) : afterAction(s, seat);
  }
  if (s.phase === "CONQUEST") {
    if (cmd.type === "CONQUER_SKIP") {
      s.conquered = true;
      s.options = [];
      return afterTokens(s, seat);
    }
    if (cmd.type !== "CONQUER") return fail("先决定要不要征服");
    if (!s.options.includes(cmd.id)) fail("这张牌不能征服");
    const pay = payment(p, cmd.id) ?? fail("买不起");
    for (const k of TOKENS) { const n = pay[k] ?? 0; p.gems[k] -= n; s.bank[k] += n; }
    for (let lv = 0; lv < 3; lv++) { const i = s.board[lv].indexOf(cmd.id); if (i >= 0) { s.board[lv][i] = null; s.refill.push([lv, i]); } }
    fortsBack(s, cmd.id);
    p.cards.push(cmd.id);
    s.conquered = true;
    s.options = [];
    emit(s, { t: "buy", by: seat, id: cmd.id, fromReserve: false, paid: clean(pay), conquest: true });
    if (anyFortMove(s, seat)) { s.phase = "FORT"; return s; }
    doRefill(s);
    return afterTokens(s, seat);
  }
  if (s.phase === "POST_GEM") {
    if (cmd.type !== "POST_GEM") return fail("先拿贸易站给的 1 个宝石");
    if (!(COLORS as readonly string[]).includes(cmd.color) || s.bank[cmd.color] <= 0) fail("这种颜色没有了");
    s.bank[cmd.color]--;
    p.gems[cmd.color]++;
    emit(s, { t: "take", by: seat, gems: { [cmd.color]: 1 }, post: true });
    s.phase = "TURN";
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
      // 贸易站「2 白」：拿 2 个同色时可以再拿 1 个别的颜色
      const twoPlus = cs.length === 3 && cs[0] === cs[1] && cs[2] !== cs[0];
      if (two || twoPlus) {
        if (!canTakeTwo(s, cs[0])) fail("这种颜色剩下不到 4 个，不能拿两个同色");
        if (twoPlus && !hasPost(p, 1)) fail("要拿三种不同颜色");
        if (twoPlus && s.bank[cs[2]] <= 0) fail("这种颜色已经拿完了");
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
      return afterAction(s, seat);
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
        if (blockedFor(s, seat, id)) fail("这张牌上有别人的要塞，不能扣");
        fortsBack(s, id);
        s.board[lv - 1][slot] = s.decks[lv - 1].pop() ?? null;
      }
      p.reserved.push({ id, hidden: fromDeck });
      const gold = s.bank.gold > 0;
      if (gold) {
        s.bank.gold--;
        p.gems.gold++;
      }
      emit(s, { t: "reserve", by: seat, level: lv, id: fromDeck ? null : id, gold, fromDeck });
      return afterAction(s, seat);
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
        if (blockedFor(s, seat, id)) fail("这张牌上有别人的要塞，只有他能买");
      }
      const pay = payment(p, id) ?? fail(`还差 ${shortBy(p, id)} 颗宝石，买不起`);
      for (const k of TOKENS) {
        const n = pay[k] ?? 0;
        p.gems[k] -= n;
        s.bank[k] += n;
      }
      if (r >= 0) p.reserved.splice(r, 1);
      else if (s.forts) { s.board[pos![0]][pos![1]] = null; s.refill.push(pos!); fortsBack(s, id); }
      else s.board[pos![0]][pos![1]] = s.decks[pos![0]].pop() ?? null;
      p.cards.push(id);
      emit(s, { t: "buy", by: seat, id, fromReserve: r >= 0, paid: clean(pay) });
      if (s.forts) return afterBuy(s, seat);
      // 贸易站「3 红 1 白」：买牌后拿 1 个宝石
      if (s.posts && hasPost(p, 0) && COLORS.some((c) => s.bank[c] > 0)) { s.phase = "POST_GEM"; return s; }
      return afterTokens(s, seat);
    }
    case "PASS": {
      if (hasMove(s, seat)) fail("还有能做的行动，不能跳过");
      emit(s, { t: "pass", by: seat });
      return afterAction(s, seat);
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
  s.conquered = false;
  if (s.posts) {
    const p = s.players[seat];
    p.posts ??= [];
    for (let i = 0; i < POSTS.length; i++) if (!p.posts.includes(i) && postReady(p, i)) { p.posts.push(i); emit(s, { t: "post", by: seat, i }); }
  }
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
  if (s.forts) {
    const up = new Set(s.board.flat());
    for (const [id, f] of Object.entries(s.forts)) {
      if (!up.has(Number(id))) fail(`要塞在不在桌上的牌 ${id} 上`);
      if (f.n < 1 || f.n > FORTS_PER_PLAYER) fail("要塞数量不对");
    }
    for (let i = 0; i < n; i++) if (fortsLeft(s, i) < 0) fail("要塞超过 3 座");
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
  posts: number[];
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
  /** 要塞：牌 id → 谁的几座；null = 这局没开要塞 */
  forts: Record<number, Fort> | null;
  /** 这局开了贸易站 */
  posts: boolean;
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
      posts: [...(p.posts ?? [])],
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
    forts: s.forts ? structuredClone(s.forts) : null,
    posts: !!s.posts,
    log: s.log.slice(-30).map((e) => (e.t === "reserve" && e.fromDeck && e.by !== seat && !over ? { ...e, id: null } : e)),
    ranking: s.ranking ? [...s.ranking] : null,
    winners: [...s.winners],
  };
}
