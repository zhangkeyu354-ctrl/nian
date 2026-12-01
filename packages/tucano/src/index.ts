/**
 * 巨嘴鸟 Tucano（Théo Rivière / Helvetiq 2021）规则引擎。纯函数 reduceTC(state, command)。
 * 规则依据：Helvetiq 官方英文规则书（1jour-1jeu 镜像）+ Board Game Arena 官方授权数字版的卡牌数据。
 * 详见 docs/tucano/RULES.md。全部 70 张牌、13 种水果计分表与 BGA 数据一致，并复现规则书的计分例子（37 分）。
 */

export const FRUITS = [
  { id: "acai", name: "巴西莓", count: 6, kind: "set", points: [0, 1, 2, 3, 5, 8, 13], color: "#5560b5" },
  { id: "avocado", name: "牛油果", count: 5, kind: "major", low: 1, high: 3, color: "#a69a63" },
  { id: "banana", name: "香蕉", count: 5, kind: "major", low: 0, high: 2, color: "#e8c42c" },
  { id: "carambola", name: "杨桃", count: 5, kind: "set", points: [0, 1, 3, 6, 10, 15], color: "#a9c43a" },
  { id: "coconut", name: "椰子", count: 6, kind: "set", points: [0, 8, 6, 4, 2, 0, -2], color: "#8a5a3a" },
  { id: "fig", name: "无花果", count: 4, kind: "set", points: [0, -2, 0, 9, 16], color: "#9a63b5" },
  { id: "lime", name: "青柠", count: 2, kind: "set", points: [0, -2, -8], color: "#6db34a" },
  { id: "lychee", name: "荔枝", count: 2, kind: "set", points: [0, 5, 12], color: "#e8705c" },
  { id: "orange", name: "橙子", count: 4, kind: "set", points: [0, 4, 8, 12, 0], color: "#f29a2e" },
  { id: "papaya", name: "木瓜", count: 4, kind: "set", points: [0, 1, 1, 9, 20], color: "#ee7a3a" },
  { id: "pineapple", name: "菠萝", count: 3, kind: "set", points: [0, 0, -2, -4], color: "#e2b93b" },
  { id: "pomegranate", name: "石榴", count: 6, kind: "major", low: -1, high: 1, color: "#c9343d" },
  { id: "rambutan", name: "红毛丹", count: 5, kind: "set", points: [0, 3, 6, 9, 12, 15], color: "#d9506a" },
] as const satisfies readonly FruitDef[];
export interface FruitDef {
  id: string;
  name: string;
  count: number;
  kind: "set" | "major";
  points?: readonly number[];
  low?: number;
  high?: number;
  color: string;
}
export const JOKER = 13;
export const FLIP = 14;
export const GIFT = 15;
export const STEAL = 16;
export const KIND_NAMES = [...FRUITS.map((f) => f.name), "彩虹万能牌", "翻面巨嘴鸟", "赠送巨嘴鸟", "抢夺巨嘴鸟"];
/** 每种牌的张数（下标 = 种类 0..16） */
export const KIND_COUNTS = [...FRUITS.map((f) => f.count), 1, 4, 4, 4];
/** 牌号 → 种类。牌号 0..69 按种类依次排列 */
export const KIND_OF: number[] = KIND_COUNTS.flatMap((n, k) => Array<number>(n).fill(k));
export const TOTAL_CARDS = KIND_OF.length; // 70
export const kindOf = (id: number) => KIND_OF[id];
export const isToucan = (id: number) => KIND_OF[id] >= FLIP;
export const isFruitCard = (id: number) => KIND_OF[id] <= JOKER;

export type Phase = "PLAY" | "TOUCAN" | "JOKER" | "FINISHED";
export interface PlayerState {
  name: string;
  /** 面前公开的水果牌（含万能牌） */
  up: number[];
  /** 翻面保护的牌堆，谁都不能看（包括自己），终局才揭晓 */
  down: number[];
}
export interface LogEntry {
  type: "TAKE" | "GIFT" | "STEAL" | "FLIP" | "FIZZLE" | "REFILL" | "JOKER" | "END";
  seat: number;
  column?: number;
  cards?: number[];
  target?: number;
  card?: number;
  toucan?: number;
  count?: number;
  fruit?: number;
}
export interface ScoreLine {
  fruit: number;
  count: number;
  points: number;
  /** 多数水果：自己是否独占最多 */
  top?: boolean;
}
export interface FinalScore {
  seat: number;
  total: number;
  lines: ScoreLine[];
  jokerFruit: number | null;
}
export interface TCState {
  seed: number;
  rng: number;
  phase: Phase;
  players: PlayerState[];
  deck: number[];
  columns: number[][];
  discard: number[];
  turn: number;
  first: number;
  takes: number;
  /** 本回合拿到、还没结算的巨嘴鸟 */
  pending: number[];
  /** 本回合拿走的那一列（用于画面） */
  lastColumn: number | null;
  /** 终局：万能牌持有人与选择 */
  jokerSeat: number | null;
  jokerFruit: number | null;
  scores: FinalScore[] | null;
  log: LogEntry[];
}

export type Command =
  | { type: "TAKE"; actor: number; column: number }
  | { type: "TOUCAN"; actor: number; card: number; target?: number; pick?: number }
  | { type: "JOKER"; actor: number; fruit: number };

function ensure(ok: unknown, msg: string): asserts ok {
  if (!ok) throw Error(msg);
}
function next(state: { rng: number }) {
  // mulberry32
  let t = (state.rng = (state.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function shuffle<T>(state: { rng: number }, a: T[]) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(next(state) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * 开局（规则书 Setting up the game）：拿出 12 张巨嘴鸟，其余 58 张洗匀分两叠；
 * 巨嘴鸟洗进其中一叠，另一叠放在上面组成牌堆。翻 3 张成 3 列，中间列再加 1 张。
 */
export function createTC(names: string[], opts: { seed: number; first?: number }): TCState {
  ensure(names.length >= 2 && names.length <= 4, "巨嘴鸟需要 2–4 名玩家");
  const st = { rng: opts.seed >>> 0 };
  const ids = Array.from({ length: TOTAL_CARDS }, (_, i) => i);
  const toucans = ids.filter(isToucan);
  const others = shuffle(st, ids.filter((i) => !isToucan(i)));
  const half = others.length / 2; // 29
  const top = others.slice(0, half);
  const bottom = shuffle(st, [...others.slice(half), ...toucans]);
  const deck = [...top, ...bottom];
  const first = opts.first ?? Math.floor(next(st) * names.length);
  // 先左中右各翻一张，中间列再加一张
  const columns: number[][] = [[deck.shift()!], [deck.shift()!], [deck.shift()!]];
  columns[1].push(deck.shift()!);
  return {
    seed: opts.seed,
    rng: st.rng,
    phase: "PLAY",
    players: names.map((name) => ({ name, up: [], down: [] })),
    deck,
    columns,
    discard: [],
    turn: first,
    first,
    takes: 0,
    pending: [],
    lastColumn: null,
    jokerSeat: null,
    jokerFruit: null,
    scores: null,
    log: [],
  };
}

/** 某个玩家某种水果的张数（公开 + 翻面） */
export function countOf(p: PlayerState, kind: number, includeDown = true) {
  let n = 0;
  for (const c of p.up) if (KIND_OF[c] === kind) n++;
  if (includeDown) for (const c of p.down) if (KIND_OF[c] === kind) n++;
  return n;
}

/** 一张巨嘴鸟此刻有没有能执行的效果 */
export function toucanHasEffect(s: Pick<TCState, "players">, seat: number, card: number) {
  const k = KIND_OF[card];
  const me = s.players[seat];
  if (k === FLIP || k === GIFT) return me.up.length > 0;
  return s.players.some((p, i) => i !== seat && p.up.length > 0);
}

/** 结算一位玩家的分数（counts 已含万能牌） */
export function scoreAll(counts: number[][]): { total: number; lines: ScoreLine[] }[] {
  return counts.map((mine) => {
    const lines: ScoreLine[] = [];
    FRUITS.forEach((f, k) => {
      const n = mine[k];
      if (!n) return;
      if (f.kind === "set") {
        lines.push({ fruit: k, count: n, points: f.points![n] ?? 0 });
      } else {
        const max = Math.max(...counts.map((c) => c[k]));
        const holders = counts.filter((c) => c[k] === max).length;
        const top = n === max && holders === 1;
        lines.push({ fruit: k, count: n, points: n * (top ? f.high! : f.low!), top });
      }
    });
    return { total: lines.reduce((a, l) => a + l.points, 0), lines };
  });
}

export function finalCounts(s: TCState, jokerFruit = s.jokerFruit) {
  return s.players.map((p, seat) => {
    const c = FRUITS.map((_, k) => countOf(p, k));
    if (seat === s.jokerSeat && jokerFruit !== null) c[jokerFruit]++;
    return c;
  });
}

/** 万能牌可以并入的水果：还没集满的（含 0 张，参照 BGA 数字版） */
export function jokerOptions(s: TCState, seat: number) {
  const p = s.players[seat];
  return FRUITS.map((f, k) => k).filter((k) => countOf(p, k) < FRUITS[k].count);
}

function refill(s: TCState) {
  const cards: number[] = [];
  for (let c = 0; c < 3 && s.deck.length; c++) {
    const card = s.deck.shift()!;
    s.columns[c].push(card);
    cards.push(card);
  }
  if (cards.length) s.log.push({ type: "REFILL", seat: s.turn, cards });
}

function finishTurn(s: TCState) {
  s.pending = [];
  if (s.deck.length) refill(s);
  const left = s.columns.filter((c) => c.length).length;
  if (left <= 1 && !s.deck.length) {
    // 规则书：只剩 1 列时游戏结束，弃掉这一列
    for (const c of s.columns) s.discard.push(...c.splice(0));
    endGame(s);
    return;
  }
  s.turn = (s.turn + 1) % s.players.length;
}

function endGame(s: TCState) {
  s.log.push({ type: "END", seat: s.turn });
  const seat = s.players.findIndex((p) => [...p.up, ...p.down].some((c) => KIND_OF[c] === JOKER));
  s.jokerSeat = seat >= 0 ? seat : null;
  if (s.jokerSeat !== null && jokerOptions(s, s.jokerSeat).length) {
    s.phase = "JOKER";
    s.turn = s.jokerSeat;
  } else score(s);
}

function score(s: TCState) {
  const res = scoreAll(finalCounts(s));
  s.scores = res.map((r, seat) => ({ seat, ...r, jokerFruit: seat === s.jokerSeat ? s.jokerFruit : null }));
  s.phase = "FINISHED";
}

export function reduceTC(prev: TCState, cmd: Command): TCState {
  const s: TCState = structuredClone(prev);
  ensure(cmd && Number.isInteger(cmd.actor), "无效操作");
  if (cmd.type === "TAKE") {
    ensure(s.phase === "PLAY", "现在不能拿牌");
    ensure(cmd.actor === s.turn, "还没轮到你");
    ensure(Number.isInteger(cmd.column) && cmd.column >= 0 && cmd.column < 3, "没有这一列");
    const col = s.columns[cmd.column];
    ensure(col.length > 0, "这一列是空的");
    const cards = col.splice(0);
    const me = s.players[cmd.actor];
    s.takes++;
    s.lastColumn = cmd.column;
    s.log.push({ type: "TAKE", seat: cmd.actor, column: cmd.column, cards });
    me.up.push(...cards.filter((c) => !isToucan(c)));
    s.pending = cards.filter(isToucan);
    if (s.pending.length) {
      s.phase = "TOUCAN";
      autoFizzle(s);
    }
    if (s.phase === "PLAY") finishTurn(s);
    return s;
  }
  if (cmd.type === "TOUCAN") {
    ensure(s.phase === "TOUCAN", "现在没有要结算的巨嘴鸟");
    ensure(cmd.actor === s.turn, "还没轮到你");
    ensure(s.pending.includes(cmd.card), "这张巨嘴鸟不是你这回合拿到的");
    const k = KIND_OF[cmd.card];
    const me = s.players[cmd.actor];
    if (!toucanHasEffect(s, cmd.actor, cmd.card)) {
      s.log.push({ type: "FIZZLE", seat: cmd.actor, toucan: cmd.card });
    } else if (k === FLIP) {
      const n = me.up.length;
      me.down.push(...me.up.splice(0));
      s.log.push({ type: "FLIP", seat: cmd.actor, toucan: cmd.card, count: n });
    } else if (k === GIFT) {
      ensure(Number.isInteger(cmd.target) && cmd.target !== cmd.actor && s.players[cmd.target!], "请选一位其他玩家");
      const i = me.up.indexOf(cmd.pick!);
      ensure(i >= 0, "请从你面前公开的水果里选一张");
      me.up.splice(i, 1);
      s.players[cmd.target!].up.push(cmd.pick!);
      s.log.push({ type: "GIFT", seat: cmd.actor, toucan: cmd.card, target: cmd.target, card: cmd.pick });
    } else {
      ensure(Number.isInteger(cmd.target) && cmd.target !== cmd.actor && s.players[cmd.target!], "请选一位其他玩家");
      const them = s.players[cmd.target!];
      const i = them.up.indexOf(cmd.pick!);
      ensure(i >= 0, "只能拿对方面前公开的水果（翻面的不行）");
      them.up.splice(i, 1);
      me.up.push(cmd.pick!);
      s.log.push({ type: "STEAL", seat: cmd.actor, toucan: cmd.card, target: cmd.target, card: cmd.pick });
    }
    s.pending = s.pending.filter((c) => c !== cmd.card);
    s.discard.push(cmd.card);
    autoFizzle(s);
    if (!s.pending.length) {
      s.phase = "PLAY";
      finishTurn(s);
    }
    return s;
  }
  if (cmd.type === "JOKER") {
    ensure(s.phase === "JOKER", "现在不能分配万能牌");
    ensure(cmd.actor === s.jokerSeat, "万能牌不在你手里");
    ensure(jokerOptions(s, cmd.actor).includes(cmd.fruit), "万能牌不能并入已经集满的水果");
    s.jokerFruit = cmd.fruit;
    s.log.push({ type: "JOKER", seat: cmd.actor, fruit: cmd.fruit });
    score(s);
    return s;
  }
  throw Error("未知操作");
}

/**
 * 剩下的巨嘴鸟如果全都没有效果，直接弃掉（规则书：无法使用就弃掉）。
 * 只要还有一张有效果，就让玩家自己决定顺序——先结算的可能让后面的变得有效或无效。
 */
function autoFizzle(s: TCState) {
  if (s.pending.length && s.pending.every((c) => !toucanHasEffect(s, s.turn, c))) {
    for (const c of s.pending) {
      s.log.push({ type: "FIZZLE", seat: s.turn, toucan: c });
      s.discard.push(c);
    }
    s.pending = [];
    s.phase = "PLAY";
  }
}

/** 发给某位玩家的视图：牌堆只给张数，翻面牌堆只给张数（连自己也看不到），终局全部揭晓 */
export interface TCView {
  phase: Phase;
  me: number;
  turn: number;
  first: number;
  takes: number;
  totalTurns: number;
  deck: number;
  columns: number[][];
  discard: number;
  pending: number[];
  lastColumn: number | null;
  players: { name: string; up: number[]; downCount: number; down: number[] | null }[];
  jokerSeat: number | null;
  jokerFruit: number | null;
  jokerOptions: number[];
  scores: FinalScore[] | null;
  log: LogEntry[];
}
export function viewForTC(s: TCState, seat: number): TCView {
  const reveal = s.phase === "JOKER" || s.phase === "FINISHED";
  return {
    phase: s.phase,
    me: seat,
    turn: s.turn,
    first: s.first,
    takes: s.takes,
    totalTurns: 24,
    deck: s.deck.length,
    columns: s.columns.map((c) => [...c]),
    discard: s.discard.length,
    pending: [...s.pending],
    lastColumn: s.lastColumn,
    players: s.players.map((p) => ({ name: p.name, up: [...p.up], downCount: p.down.length, down: reveal ? [...p.down] : null })),
    jokerSeat: reveal ? s.jokerSeat : null,
    jokerFruit: s.jokerFruit,
    jokerOptions: s.phase === "JOKER" && seat === s.jokerSeat ? jokerOptions(s, seat) : [],
    scores: s.scores,
    log: s.log.slice(-40),
  };
}

export function assertInvariants(s: TCState) {
  const all = [...s.deck, ...s.discard, ...s.columns.flat(), ...s.players.flatMap((p) => [...p.up, ...p.down]), ...s.pending];
  ensure(all.length === TOTAL_CARDS && new Set(all).size === TOTAL_CARDS, "牌数不对");
  ensure(s.players.length >= 2 && s.players.length <= 4, "人数不对");
  ensure(s.columns.length === 3, "列数不对");
}
