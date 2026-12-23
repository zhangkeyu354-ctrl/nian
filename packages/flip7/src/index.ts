/**
 * Flip 7（The Op Games, 2024）规则引擎。纯函数：reduceFL(state, command) → 新状态。
 * 规则依据官方规则书（英文版）：
 * - 94 张牌：数字牌 12×12、11×11 … 1×1、0×1（共 79）；加分牌 +2 +4 +6 +8 +10、×2 各 1（共 6）；
 *   行动牌 冻结 Freeze、连抽三张 Flip Three、第二次机会 Second Chance 各 3（共 9）。
 * - 发牌：庄家从左手边起给每位仍在场的玩家发 1 张明牌；行动牌立刻结算。
 * - 之后从庄家左手边起轮流：要牌（翻 1 张）或停牌（锁定本轮分数）。
 * - 翻到和自己面前重复的数字 = 爆牌，本轮 0 分（除非有第二次机会：弃掉重复牌和第二次机会）。
 * - 凑满 7 张不同数字 = Flip 7：本轮立刻结束，此人额外 +15。
 * - 冻结：指定一位仍在场的玩家（可以是自己），他立刻锁定分数退出本轮。
 * - 连抽三张：指定一位仍在场的玩家（可以是自己），他必须连翻 3 张；爆牌或 Flip 7 即停。
 *   其间翻到的第二次机会立刻生效；冻结 / 连抽三张要等 3 张翻完、他还在场时才结算。
 * - 第二次机会：一次只能持有 1 张；再拿到要送给另一位在场且没有的玩家，没人可送就弃掉。
 * - 计分：数字和（有 ×2 先翻倍）+ 加分牌 +（Flip 7 再加 15）；爆牌 0 分。
 * - 一轮结束时有人 ≥200 分：分数最高者获胜；最高分并列则继续打下一轮。
 * - 牌堆不在轮与轮之间重洗；摸空时把弃牌堆洗成新牌堆（场上的牌不动）。
 */

export type Card =
  | `n${0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12}`
  | "p2" | "p4" | "p6" | "p8" | "p10" | "x2"
  | "freeze" | "flip3" | "second";
export type ActionCard = "freeze" | "flip3" | "second";

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 10;
export const DEFAULT_TARGET = 200;
export const FLIP7_BONUS = 15;
export const SEVEN = 7;

export const isNumber = (c: Card): c is Extract<Card, `n${number}`> => c[0] === "n";
export const numValue = (c: Card) => (isNumber(c) ? Number(c.slice(1)) : -1);
export const isModifier = (c: Card): c is "p2" | "p4" | "p6" | "p8" | "p10" | "x2" => c[0] === "p" || c === "x2";
export const isAction = (c: Card): c is ActionCard => c === "freeze" || c === "flip3" || c === "second";
export const modValue = (c: Card) => (c[0] === "p" ? Number(c.slice(1)) : 0);

export const CARD_NAME: Record<string, string> = { freeze: "冻结", flip3: "连抽三张", second: "第二次机会", x2: "×2" };
export const cardName = (c: Card) => (isNumber(c) ? String(numValue(c)) : c[0] === "p" ? "+" + modValue(c) : CARD_NAME[c]);
export const ACTION_TEXT: Record<ActionCard, string> = {
  freeze: "指定一位在场玩家（可以是自己）：他立刻锁定分数，退出本轮",
  flip3: "指定一位在场玩家（可以是自己）：他必须连翻 3 张牌",
  second: "保留在面前：下次翻到重复数字时，弃掉那张牌和这张，继续留在场上",
};

export function buildDeck(): Card[] {
  const d: Card[] = ["n0"];
  for (let v = 1; v <= 12; v++) for (let k = 0; k < v; k++) d.push(("n" + v) as Card);
  d.push("p2", "p4", "p6", "p8", "p10", "x2");
  for (let k = 0; k < 3; k++) d.push("freeze", "flip3", "second");
  return d;
}
export const DECK_SIZE = 94;

export type Status = "active" | "stayed" | "frozen" | "bust" | "flip7";
export interface PlayerState {
  name: string;
  score: number;
  /** 面前的数字牌（按翻出顺序） */
  line: Card[];
  /** 面前的加分牌 */
  mods: Card[];
  /** 面前的行动牌（冻结、连抽三张、已用掉的第二次机会不在这里） */
  actions: Card[];
  /** 是否持有第二次机会 */
  second: boolean;
  status: Status;
  /** 爆牌时翻出的那张重复牌（只用来展示） */
  bustCard?: Card;
}

type Task =
  | { t: "deal"; order: number[]; i: number }
  | { t: "next" }
  | { t: "flip3"; seat: number; left: number; deferred: ActionCard[] }
  | { t: "action"; seat: number; card: ActionCard };

export interface Pending {
  type: "TARGET";
  seat: number;
  card: ActionCard;
  options: number[];
}
export interface RoundResult {
  round: number;
  gains: number[];
  flip7: number | null;
  /** 每人本轮面前的牌（结算用） */
  lines: { line: Card[]; mods: Card[]; status: Status; second: boolean }[];
}
export interface LogEntry { round: number; text: string; seat?: number; kind?: "draw" | "bust" | "action" | "stay" | "end" | "flip7" }
/** 一步一步发生了什么：只给界面逐张演出、给人机留等待时间用，不参与规则。每步附上那位玩家这一步之后的牌面。 */
export interface BeatSeat { seat: number; line: Card[]; mods: Card[]; second: boolean; status: Status; bustCard?: Card }
export type Beat = { n: number; deck: number; p?: BeatSeat } & (
  | { t: "round"; round: number; dealer: number }
  /** out：keep 留在面前；bust 爆牌；saved 第二次机会挡下；flip7 凑满；hold 行动牌等指定；defer 连抽中先放一边；drop 弃掉 */
  | { t: "draw"; seat: number; card: Card; out: "keep" | "bust" | "saved" | "flip7" | "hold" | "defer" | "drop"; deal?: boolean; f3?: number }
  | { t: "action"; seat: number; to: number; card: ActionCard }
  | { t: "stay"; seat: number }
  | { t: "shuffle" }
  | { t: "end"; flip7: number | null }
);
export type Phase = "PLAY" | "ROUND_END" | "FINISHED";

export interface FLState {
  players: PlayerState[];
  deck: Card[];
  discard: Card[];
  dealer: number;
  turn: number;
  round: number;
  target: number;
  phase: Phase;
  tasks: Task[];
  pending: Pending | null;
  /** 最近翻开的牌：给界面做动画 */
  last: { seat: number; card: Card; n: number } | null;
  draws: number;
  result: RoundResult | null;
  ack: boolean[];
  winners: number[];
  log: LogEntry[];
  rng: number;
  /** 最近的演出步骤和总步数；旧存档没有 */
  trail?: Beat[];
  beats?: number;
}

export type Command =
  | { type: "HIT"; actor: number }
  | { type: "STAY"; actor: number }
  | { type: "TARGET"; actor: number; target: number }
  | { type: "ACK"; actor: number };

export function randInt(s: { rng: number }, n: number) {
  // mulberry32
  let t = (s.rng = (s.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return (((t ^ (t >>> 14)) >>> 0) % n);
}
function shuffle<T>(s: { rng: number }, a: T[]) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(s, i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export interface Options { seed: number; target?: number; dealer?: number }

export function createFL(names: string[], opts: Options): FLState {
  if (names.length < MIN_PLAYERS || names.length > MAX_PLAYERS) throw Error(`人数须为${MIN_PLAYERS}至${MAX_PLAYERS}`);
  const s: FLState = {
    players: names.map((name) => ({ name, score: 0, line: [], mods: [], actions: [], second: false, status: "active" })),
    deck: [],
    discard: [],
    dealer: 0,
    turn: 0,
    round: 0,
    target: opts.target ?? DEFAULT_TARGET,
    phase: "PLAY",
    tasks: [],
    pending: null,
    last: null,
    draws: 0,
    result: null,
    ack: names.map(() => false),
    winners: [],
    log: [],
    rng: opts.seed >>> 0,
  };
  s.deck = shuffle(s, buildDeck());
  const dealer = opts.dealer ?? randInt(s, names.length);
  startRound(s, dealer);
  return s;
}

const n = (s: FLState) => s.players.length;
const active = (s: FLState, seat: number) => s.players[seat].status === "active";
const nm = (s: FLState, seat: number) => s.players[seat].name;
const log = (s: FLState, text: string, seat?: number, kind?: LogEntry["kind"]) => s.log.push({ round: s.round, text, seat, kind });

type NewBeat = Beat extends infer B ? (B extends Beat ? Omit<B, "n" | "deck" | "p"> : never) : never;
const TRAIL = 90;
function beat(s: FLState, b: NewBeat, seat?: number) {
  s.beats = (s.beats ?? 0) + 1;
  const p = seat === undefined ? null : s.players[seat];
  const e = { ...b, n: s.beats, deck: s.deck.length } as Beat;
  if (p) e.p = { seat: seat!, line: [...p.line], mods: [...p.mods], second: p.second, status: p.status, ...(p.bustCard ? { bustCard: p.bustCard } : {}) };
  s.trail = [...(s.trail ?? []), e].slice(-TRAIL);
}

function startRound(s: FLState, dealer: number) {
  s.round++;
  s.dealer = dealer;
  s.phase = "PLAY";
  s.result = null;
  s.last = null;
  s.ack = s.players.map(() => false);
  for (const p of s.players) Object.assign(p, { line: [], mods: [], actions: [], second: false, status: "active", bustCard: undefined });
  const order = Array.from({ length: n(s) }, (_, k) => (dealer + 1 + k) % n(s));
  s.turn = order[0];
  s.tasks = [{ t: "deal", order, i: 0 }];
  log(s, `第 ${s.round} 轮开始，${nm(s, dealer)} 当庄家`, undefined, "end");
  beat(s, { t: "round", round: s.round, dealer });
  advance(s);
}

/** 摸一张：牌堆空了就把弃牌堆洗进来；两边都空返回 null */
function take(s: FLState): Card | null {
  if (!s.deck.length) {
    if (!s.discard.length) return null;
    s.deck = shuffle(s, s.discard);
    s.discard = [];
    log(s, "牌堆摸完了，弃牌堆洗成新牌堆");
    beat(s, { t: "shuffle" });
  }
  return s.deck.pop()!;
}

/** seat 翻一张牌并立刻结算（行动牌在连抽三张中会延后） */
function draw(s: FLState, seat: number, flip3?: Extract<Task, { t: "flip3" }>, deal = false) {
  const card = take(s);
  if (card === null) {
    // 极端情况：一张牌都没了。所有在场玩家直接锁定分数。
    log(s, "没有牌可以翻了，所有在场玩家锁定分数");
    for (const p of s.players) if (p.status === "active") p.status = "stayed";
    return;
  }
  const p = s.players[seat];
  s.draws++;
  s.last = { seat, card, n: s.draws };
  const show = (out: Extract<Beat, { t: "draw" }>["out"]) => beat(s, { t: "draw", seat, card, out, ...(deal ? { deal: true } : {}), ...(flip3 ? { f3: flip3.left } : {}) }, seat);
  if (isNumber(card)) {
    if (p.line.includes(card)) {
      if (p.second) {
        p.second = false;
        s.discard.push(card, "second");
        log(s, `${p.name} 翻到重复的 ${numValue(card)}——第二次机会救了一命`, seat, "action");
        show("saved");
      } else {
        p.status = "bust";
        p.bustCard = card;
        s.discard.push(card);
        log(s, `${p.name} 翻到重复的 ${numValue(card)}，爆牌！`, seat, "bust");
        show("bust");
      }
      return;
    }
    p.line.push(card);
    log(s, `${p.name} 翻到 ${numValue(card)}`, seat, "draw");
    if (p.line.length >= SEVEN) {
      p.status = "flip7";
      log(s, `${p.name} 凑满 7 张不同数字——FLIP 7！`, seat, "flip7");
    }
    show(p.status === "flip7" ? "flip7" : "keep");
    return;
  }
  if (isModifier(card)) {
    p.mods.push(card);
    log(s, `${p.name} 翻到 ${cardName(card)}`, seat, "draw");
    show("keep");
    return;
  }
  if (card === "second") {
    log(s, `${p.name} 翻到第二次机会`, seat, "action");
    if (!p.second) {
      p.second = true;
      show("keep");
    } else {
      const options = secondTargets(s, seat);
      show(options.length ? "hold" : "drop");
      if (options.length) s.tasks.push({ t: "action", seat, card });
      else {
        s.discard.push(card);
        log(s, "已经有第二次机会，也没人可送，弃掉", seat);
      }
    }
    return;
  }
  log(s, `${p.name} 翻到${CARD_NAME[card]}`, seat, "action");
  show(flip3 && flip3.seat === seat ? "defer" : "hold");
  if (flip3 && flip3.seat === seat) flip3.deferred.push(card);
  else s.tasks.push({ t: "action", seat, card });
}

const secondTargets = (s: FLState, seat: number) => s.players.map((_, i) => i).filter((i) => i !== seat && active(s, i) && !s.players[i].second);
export function targetsFor(s: FLState, seat: number, card: ActionCard): number[] {
  if (card === "second") return secondTargets(s, seat);
  return s.players.map((_, i) => i).filter((i) => active(s, i));
}

function roundOver(s: FLState) {
  return s.players.some((p) => p.status === "flip7") || !s.players.some((p) => p.status === "active");
}

export function roundPoints(p: Pick<PlayerState, "line" | "mods" | "status">) {
  if (p.status === "bust") return 0;
  const sum = p.line.reduce((a, c) => a + numValue(c), 0);
  return sum * (p.mods.includes("x2") ? 2 : 1) + p.mods.reduce((a, c) => a + modValue(c), 0) + (p.status === "flip7" ? FLIP7_BONUS : 0);
}

function nextActive(s: FLState, from: number) {
  for (let k = 1; k <= n(s); k++) {
    const i = (from + k) % n(s);
    if (active(s, i)) return i;
  }
  return from;
}

function applyAction(s: FLState, seat: number, card: ActionCard, target: number) {
  const p = s.players[target];
  if (card === "freeze") {
    p.status = "frozen";
    p.actions.push(card);
    log(s, target === seat ? `${nm(s, seat)} 冻结了自己，锁定 ${roundPoints(p)} 分` : `${nm(s, seat)} 冻结了 ${p.name}，他锁定 ${roundPoints(p)} 分`, target, "action");
  } else if (card === "flip3") {
    p.actions.push(card);
    log(s, target === seat ? `${nm(s, seat)} 让自己连抽三张` : `${nm(s, seat)} 让 ${p.name} 连抽三张`, target, "action");
    s.tasks.push({ t: "flip3", seat: target, left: 3, deferred: [] });
  } else {
    p.second = true;
    log(s, `${nm(s, seat)} 把第二次机会送给了 ${p.name}`, target, "action");
  }
  beat(s, { t: "action", seat, to: target, card }, target);
}

/** 一直推进，直到需要有人做选择（要牌/停牌、指定目标）或本轮结束 */
function advance(s: FLState) {
  for (let guard = 0; guard < 2000; guard++) {
    if (s.pending || s.phase !== "PLAY") return;
    if (roundOver(s)) return endRound(s);
    const top = s.tasks[s.tasks.length - 1];
    if (!top) {
      if (!active(s, s.turn)) s.turn = nextActive(s, s.turn);
      return; // 等 s.turn 要牌或停牌
    }
    if (top.t === "deal") {
      if (top.i >= top.order.length) {
        s.tasks.pop();
        s.turn = top.order[0];
        continue;
      }
      const seat = top.order[top.i++];
      if (active(s, seat)) draw(s, seat, undefined, true);
      continue;
    }
    if (top.t === "next") {
      s.tasks.pop();
      s.turn = nextActive(s, s.turn);
      continue;
    }
    if (top.t === "flip3") {
      if (top.left > 0 && active(s, top.seat)) {
        top.left--;
        draw(s, top.seat, top);
        continue;
      }
      s.tasks.pop();
      // 三张翻完（或提前出局）：延后的行动牌这时结算；人不在场就弃掉
      const deferred = top.deferred;
      if (active(s, top.seat)) for (let k = deferred.length - 1; k >= 0; k--) s.tasks.push({ t: "action", seat: top.seat, card: deferred[k] });
      else if (deferred.length) s.discard.push(...deferred);
      continue;
    }
    // action
    const options = targetsFor(s, top.seat, top.card);
    if (!options.length) {
      s.tasks.pop();
      s.discard.push(top.card);
      continue;
    }
    if (options.length === 1) {
      s.tasks.pop();
      applyAction(s, top.seat, top.card, options[0]);
      continue;
    }
    s.pending = { type: "TARGET", seat: top.seat, card: top.card, options };
    return;
  }
  throw Error("推进循环异常");
}

function endRound(s: FLState) {
  s.tasks = [];
  s.pending = null;
  const flip7 = s.players.findIndex((p) => p.status === "flip7");
  const gains = s.players.map((p) => roundPoints(p));
  s.result = {
    round: s.round,
    gains,
    flip7: flip7 < 0 ? null : flip7,
    lines: s.players.map((p) => ({ line: [...p.line], mods: [...p.mods], status: p.status === "active" ? "stayed" : p.status, second: p.second })),
  };
  beat(s, { t: "end", flip7: s.result.flip7 });
  s.players.forEach((p, i) => {
    p.score += gains[i];
    if (p.status === "active") p.status = "stayed";
    s.discard.push(...p.line, ...p.mods, ...p.actions, ...(p.second ? (["second"] as Card[]) : []));
    // 牌已收进弃牌堆；本轮面前的牌留在 result.lines 里给结算画面用
    p.line = [];
    p.mods = [];
    p.actions = [];
    p.second = false;
  });
  log(s, `第 ${s.round} 轮结束：` + s.players.map((p, i) => `${p.name} +${gains[i]}`).join("，"), undefined, "end");
  const top = Math.max(...s.players.map((p) => p.score));
  const leaders = s.players.map((_, i) => i).filter((i) => s.players[i].score === top);
  if (top >= s.target && leaders.length === 1) {
    s.phase = "FINISHED";
    s.winners = leaders;
    log(s, `${nm(s, leaders[0])} 以 ${top} 分获胜！`, leaders[0], "end");
  } else {
    if (top >= s.target) log(s, `最高分 ${top} 并列，加赛一轮`, undefined, "end");
    s.phase = "ROUND_END";
  }
}

export function reduceFL(prev: FLState, cmd: Command): FLState {
  const s = structuredClone(prev);
  const a = cmd.actor;
  if (!Number.isInteger(a) || a < 0 || a >= n(s)) throw Error("座位无效");
  switch (cmd.type) {
    case "ACK": {
      if (s.phase !== "ROUND_END") throw Error("现在不需要确认");
      s.ack[a] = true;
      if (s.ack.every(Boolean)) startRound(s, (s.dealer + 1) % n(s));
      return s;
    }
    case "TARGET": {
      const pd = s.pending;
      if (s.phase !== "PLAY" || !pd || pd.seat !== a) throw Error("现在不该你选目标");
      if (!pd.options.includes(cmd.target)) throw Error("不能选这个人");
      s.pending = null;
      s.tasks.pop();
      applyAction(s, a, pd.card, cmd.target);
      advance(s);
      return s;
    }
    case "HIT":
    case "STAY": {
      if (s.phase !== "PLAY" || s.pending || s.tasks.length || s.turn !== a) throw Error("还没轮到你");
      if (!active(s, a)) throw Error("你已经不在本轮了");
      if (cmd.type === "STAY") {
        s.players[a].status = "stayed";
        log(s, `${nm(s, a)} 停牌，锁定 ${roundPoints(s.players[a])} 分`, a, "stay");
        beat(s, { t: "stay", seat: a }, a);
        s.turn = nextActive(s, a);
      } else {
        s.tasks.push({ t: "next" });
        draw(s, a);
      }
      advance(s);
      return s;
    }
  }
  throw Error("未知操作");
}

/** 现在在等谁 */
export function waiting(s: FLState): number[] {
  if (s.phase === "ROUND_END") return s.ack.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
  if (s.phase !== "PLAY") return [];
  if (s.pending) return [s.pending.seat];
  if (!s.tasks.length && active(s, s.turn)) return [s.turn];
  return [];
}

/** 倒计时到了的默认操作：要牌/停牌 → 停牌；选目标 → 第一个别人（没有就自己）；结算 → 全体确认 */
export function defaultMove(s: FLState): Command | null {
  if (s.phase === "ROUND_END") {
    const i = s.ack.findIndex((v) => !v);
    return i < 0 ? null : { type: "ACK", actor: i };
  }
  if (s.phase !== "PLAY") return null;
  if (s.pending) {
    const pd = s.pending;
    const other = pd.options.find((i) => i !== pd.seat);
    return { type: "TARGET", actor: pd.seat, target: other ?? pd.options[0] };
  }
  const w = waiting(s);
  return w.length ? { type: "STAY", actor: w[0] } : null;
}
export function timeoutFL(prev: FLState): FLState {
  let s = prev;
  if (s.phase === "ROUND_END") {
    for (let i = 0; i < n(s); i++) if (!s.ack[i] && s.phase === "ROUND_END") s = reduceFL(s, { type: "ACK", actor: i });
    return s;
  }
  const m = defaultMove(s);
  return m ? reduceFL(s, m) : s;
}

/** 还没出现过的牌（=牌堆里的牌，按公开信息可以数出来）。牌堆顺序不公开。 */
export function unseen(s: Pick<FLState, "deck">): Partial<Record<Card, number>> {
  const out: Partial<Record<Card, number>> = {};
  for (const c of s.deck) out[c] = (out[c] ?? 0) + 1;
  return out;
}
/** seat 现在要牌会爆的概率（第二次机会在手时为 0） */
export function bustChance(s: Pick<FLState, "deck" | "discard" | "players">, seat: number) {
  const p = s.players[seat];
  if (p.second) return 0;
  const pool = s.deck.length ? s.deck : s.discard;
  if (!pool.length) return 0;
  return pool.filter((c) => isNumber(c) && p.line.includes(c)).length / pool.length;
}

export interface FLView {
  me: number;
  phase: Phase;
  round: number;
  target: number;
  dealer: number;
  turn: number;
  players: (Omit<PlayerState, never> & { points: number })[];
  deckCount: number;
  discardCount: number;
  pending: Pending | null;
  /** 正在连抽三张的人和剩几张 */
  flip3: { seat: number; left: number } | null;
  last: FLState["last"];
  result: RoundResult | null;
  ack: boolean[];
  winners: number[];
  waiting: number[];
  log: LogEntry[];
  /** 我现在要牌会爆的概率（0–1） */
  risk: number;
  unseen: Partial<Record<Card, number>>;
  trail: Beat[];
}

export function viewForFL(s: FLState, me: number): FLView {
  const f3 = [...s.tasks].reverse().find((t) => t.t === "flip3") as Extract<Task, { t: "flip3" }> | undefined;
  return {
    me,
    phase: s.phase,
    round: s.round,
    target: s.target,
    dealer: s.dealer,
    turn: s.turn,
    players: s.players.map((p) => ({ ...structuredClone(p), points: roundPoints(p) })),
    deckCount: s.deck.length,
    discardCount: s.discard.length,
    pending: s.pending,
    flip3: f3 ? { seat: f3.seat, left: f3.left } : null,
    last: s.last,
    result: s.result,
    ack: [...s.ack],
    winners: [...s.winners],
    waiting: waiting(s),
    log: s.log.slice(-60),
    risk: me >= 0 && s.players[me] ? bustChance(s, me) : 0,
    unseen: unseen(s),
    trail: s.trail ?? [],
  };
}

/** 翻牌前面前已有几张数字牌；够 4 张就慢慢掀，不看结果，免得提前露馅 */
export const hadBefore = (b: Extract<Beat, { t: "draw" }>) => (b.p?.line.length ?? 0) - (isNumber(b.card) && (b.out === "keep" || b.out === "flip7") ? 1 : 0);
export const slowFlip = (b: Extract<Beat, { t: "draw" }>) => !b.deal && hadBefore(b) >= 4;
/** 每一步在桌上演多久（毫秒）。界面按它播放，服务器按它让人机等，两边同一份。 */
export function beatMs(b: Beat): number {
  switch (b.t) {
    case "round": return 1100;
    case "shuffle": return 700;
    case "stay": return 700;
    case "end": return b.flip7 === null ? 1300 : 900;
    case "action": return b.card === "freeze" ? 1500 : b.card === "flip3" ? 1100 : 950;
    case "draw": {
      if (b.out === "flip7") return 4200;
      if (b.out === "bust") return 2500;
      if (b.out === "saved") return 2100;
      if (b.deal && b.out === "keep") return 330;
      return (b.out === "keep" ? 950 : 1150) + (slowFlip(b) ? 500 : 0);
    }
  }
}
/** 从第 from 步之后一共要演多久 */
export const trailMs = (trail: Beat[] | undefined, from: number) => (trail ?? []).reduce((a, b) => a + (b.n > from ? beatMs(b) : 0), 0);

/** 存档校验：牌的总数必须守恒 */
export function assertInvariants(s: FLState) {
  const all: Card[] = [...s.deck, ...s.discard];
  for (const p of s.players) all.push(...p.line, ...p.mods, ...p.actions, ...(p.second ? (["second"] as Card[]) : []));
  for (const t of s.tasks) {
    if (t.t === "flip3") all.push(...t.deferred);
    if (t.t === "action") all.push(t.card);
  }
  if (all.length !== DECK_SIZE) throw Error(`牌数不守恒：${all.length}`);
  const want = buildDeck().sort().join();
  if (all.sort().join() !== want) throw Error("牌的组成不对");
  if (s.phase === "PLAY" && s.ack.some(Boolean)) throw Error("确认状态异常");
}
