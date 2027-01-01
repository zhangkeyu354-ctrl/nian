/**
 * 秒懂 · 心领神绘（Doodle Dash，Buvarp & Svensson 2021）规则引擎。纯函数 reduceDD(state, command, now)。
 * 规则依据：Asmodee 西班牙语官方规则书（4 页）。详见 docs/doodle-dash/RULES.md。
 *
 * 线上适配（官方规则书之外的决定）：
 * - 首位猜词者随机（原版为年纪最大者）；之后按座位顺序轮换。
 * - 同时抢圆柱/骰子：服务器先收到者先得（原版为年纪小者）。
 * - 判词：写法一致自动判对；其余由画手投票，过半同意算对，平票或超时算错。
 * - 违规（画了字母/数字）：任一玩家发起，其他玩家过半确认后换一张新卡重来本轮，猜词者与积分不变。
 * - 防卡死：绘画 150 秒后若还没停，服务器自动叫停；持骰者 8 秒不掷骰，服务器替他连续掷。
 */
import { CARDS, autoMatch, wordPackCardIds, type WordPack, type WordCard } from "./words.ts";
export { CARDS, normalize, autoMatch, wordPackCardIds, isWordPack } from "./words.ts";
export type { WordPack } from "./words.ts";

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 7;
export const DRAW_LIMIT_MS = 150_000;
export const DIE_IDLE_MS = 8_000;
export const DIE_AUTO_GAP_MS = 550;
export const VOTE_MS = 25_000;
export const MAX_STROKES = 600;
export const MAX_POINTS = 12_000;
export const PEN_WIDTHS = [5, 10, 22] as const;
export const ERASER_WIDTHS = [24, 48] as const;

/** 一笔：w 线宽（逻辑画布 1000 宽），e 是否橡皮，p 扁平坐标 [x0,y0,x1,y1…]，范围 0..1000（正方形画板） */
/** 画笔颜色：c 是下标，缺省 0 = 墨黑（老画作兼容） */
export const INK_COLORS = ["#1d1b1a", "#e0453a", "#f2921d", "#f2c82e", "#3ba55c", "#2f7fd8", "#8a55c9", "#8b5a2b"] as const;
export interface Stroke {
  w: number;
  e?: 1;
  c?: number;
  p: number[];
}
export interface Drawing {
  strokes: Stroke[];
  rev: number;
}
export const PAPER_W = 1000;
export const PAPER_H = 1000;

export type Phase = "PICK" | "DRAW" | "REVEAL" | "RESULT" | "FINISHED";
export interface Guess {
  group: number;
  text: string;
  correct: boolean;
  /** 自动判 / 画手投票 / 超时 */
  by: "auto" | "vote" | "timeout";
}
export interface Vote {
  text: string;
  group: number;
  votes: Record<number, boolean>;
  deadline: number;
}
export interface Violation {
  by: number;
  artist: number;
  votes: Record<number, boolean>;
  deadline: number;
}
export interface RoundRecord {
  no: number;
  guesser: number;
  word: string[];
  drawings: Record<number, Drawing>;
  groups: number[][];
  guesses: Guess[];
  scorers: number[];
  token: number | null;
  die: number | null;
}
export interface DDState {
  seed: number;
  rng: number;
  names: string[];
  family: boolean;
  /** 正式计分轮用的卡（按顺序），以及违规换卡用的备用卡 */
  deck: number[];
  spare: number[];
  totalRounds: number;
  round: number; // 0-based
  firstGuesser: number;
  guesser: number;
  card: number;
  phase: Phase;
  pick: number | null;
  drawStart: number;
  finished: number[]; // 按先后，画完的画手
  token: number | null; // 金色圆柱
  die: number | null; // 停止骰
  rolls: { face: number; at: number }[];
  lastRollAt: number;
  /** 持骰者 8 秒没掷，服务器开始代掷（每 0.55 秒一次），他自己一掷就停止代掷 */
  autoRoll: boolean;
  stopped: boolean;
  stopReason: "die" | "timeout" | null;
  drawings: Record<number, Drawing>;
  groups: number[][];
  groupIndex: number;
  guesses: Guess[];
  vote: Vote | null;
  violation: Violation | null;
  restarts: number;
  /** 每人本局还能「玩过了换一张」的次数 */
  swaps: number[];
  /** 本局累计换卡次数和最近一次换卡的人 */
  swapped: number;
  swapper: number | null;
  scores: number[];
  scorers: number[];
  resultAt: number;
  ready: number[];
  history: RoundRecord[];
  version: number;
}

export type Command =
  | { type: "PICK"; actor: number; number: number }
  | { type: "SAVE"; actor: number; drawing: Drawing }
  | { type: "FINISH"; actor: number; drawing?: Drawing }
  | { type: "ROLL"; actor: number }
  | { type: "GUESS"; actor: number; text: string }
  | { type: "JUDGE"; actor: number; accept: boolean }
  | { type: "REPORT"; actor: number; artist: number }
  | { type: "REPORT_VOTE"; actor: number; accept: boolean }
  | { type: "NEXT"; actor: number }
  | { type: "SWAP"; actor: number };

function fail(msg: string): never {
  throw Error(msg);
}
function rand(s: DDState) {
  // mulberry32
  let t = (s.rng = (s.rng + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function shuffle<T>(s: DDState, a: T[]) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand(s) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export const roundsFor = (n: number) => (n <= 4 ? 12 : 2 * n);
export const cardOf = (id: number): WordCard => CARDS[id];
export const drawersOf = (s: DDState) => s.names.map((_, i) => i).filter((i) => i !== s.guesser);
export const usesToken = (s: { names: string[] }) => s.names.length >= 4;
export function word(s: DDState) {
  return s.pick === null ? null : cardOf(s.card).words[s.pick - 1].forms;
}
const empty = (): Drawing => ({ strokes: [], rev: 0 });

/** 每人每局可以换卡的次数 */
export const SWAPS_PER_GAME = 2;
/** 卡的稳定编号（用第一个词），给「玩过的题」记录用，词库增删不会错位 */
export const cardKey = (id: number) => {
  let h = 5381;
  for (const c of CARDS[id].words.map((w) => w.forms[0]).join("|")) h = (Math.imul(h, 33) ^ c.charCodeAt(0)) >>> 0;
  return "dd:" + h.toString(36); // 不透露词本身，猜词者看到也没用
};
export function createDD(names: string[], opts: { seed: number; family?: boolean; wordPack?: WordPack; first?: number; avoid?: number[] }, now = 0): DDState {
  const n = names.length;
  if (n < MIN_PLAYERS || n > MAX_PLAYERS) fail("人数须为 3–7");
  const s = {
    seed: opts.seed,
    rng: opts.seed | 0,
    names: [...names],
    family: !!opts.family,
    history: [],
    scores: names.map(() => 0),
    version: 0,
  } as unknown as DDState;
  const shuffled = shuffle(s, wordPackCardIds(opts.wordPack ?? "classic"));
  const avoid = new Set(opts.avoid ?? []);
  // 同一房间前几局用过的卡排到最后，尽量不重复
  const ids = [...shuffled.filter((id) => !avoid.has(id)), ...shuffled.filter((id) => avoid.has(id))];
  s.totalRounds = roundsFor(n);
  s.deck = ids.slice(0, s.totalRounds);
  s.spare = ids.slice(s.totalRounds);
  s.firstGuesser = opts.first ?? Math.floor(rand(s) * n);
  s.round = 0;
  s.restarts = 0;
  s.swaps = names.map(() => SWAPS_PER_GAME);
  beginRound(s, s.deck[0], now);
  return s;
}
function beginRound(s: DDState, card: number, now: number) {
  s.guesser = (s.firstGuesser + s.round) % s.names.length;
  s.card = card;
  s.phase = "PICK";
  s.pick = null;
  s.drawStart = 0;
  s.finished = [];
  s.token = null;
  s.die = null;
  s.rolls = [];
  s.lastRollAt = 0;
  s.autoRoll = false;
  s.stopped = false;
  s.stopReason = null;
  s.drawings = {};
  for (const d of drawersOf(s)) s.drawings[d] = empty();
  s.groups = [];
  s.groupIndex = 0;
  s.guesses = [];
  s.vote = null;
  s.violation = null;
  s.scorers = [];
  s.resultAt = 0;
  s.ready = [];
  void now;
}
function checkDrawing(d: unknown): Drawing {
  if (!d || typeof d !== "object") fail("画作无效");
  const x = d as Drawing;
  if (!Array.isArray(x.strokes) || x.strokes.length > MAX_STROKES || !Number.isSafeInteger(x.rev)) fail("画作无效");
  let pts = 0;
  for (const st of x.strokes) {
    if (!st || !Array.isArray(st.p) || st.p.length < 2 || st.p.length % 2) fail("画作无效");
    const widths: readonly number[] = st.e ? ERASER_WIDTHS : PEN_WIDTHS;
    if (!widths.includes(st.w)) fail("画笔无效");
    if (st.c !== undefined && (!Number.isInteger(st.c) || st.c < 0 || st.c >= INK_COLORS.length)) fail("画笔颜色无效");
    pts += st.p.length / 2;
    for (let i = 0; i < st.p.length; i++) {
      const v = st.p[i];
      if (!Number.isInteger(v) || v < 0 || v > (i % 2 ? PAPER_H : PAPER_W)) fail("坐标无效");
    }
  }
  if (pts > MAX_POINTS) fail("这幅画太复杂了");
  return { rev: x.rev, strokes: x.strokes.map((st) => ({ w: st.w, ...(st.e ? { e: 1 as const } : {}), ...(!st.e && st.c ? { c: st.c } : {}), p: [...st.p] })) };
}
function accept(s: DDState, actor: number, d: Drawing | undefined) {
  if (!d) return;
  const next = checkDrawing(d);
  if (next.rev >= s.drawings[actor].rev) s.drawings[actor] = next;
}
function stop(s: DDState, reason: "die" | "timeout") {
  s.stopped = true;
  s.stopReason = reason;
  const rest = drawersOf(s).filter((d) => d !== s.token && d !== s.die);
  const groups: number[][] = [];
  if (s.token !== null) groups.push([s.token]);
  if (s.die !== null) groups.push([s.die]);
  if (rest.length) groups.push(rest);
  s.groups = groups;
  s.groupIndex = 0;
  s.phase = "REVEAL";
}
function finishRound(s: DDState, now: number) {
  s.phase = "RESULT";
  s.resultAt = now;
  s.vote = null;
  s.violation = null;
  for (const p of s.scorers) s.scores[p]++;
  s.history.push({
    no: s.round + 1,
    guesser: s.guesser,
    word: word(s) ?? [],
    drawings: structuredClone(s.drawings),
    groups: structuredClone(s.groups),
    guesses: structuredClone(s.guesses),
    scorers: [...s.scorers],
    token: s.token,
    die: s.die,
  });
}
function resolveGuess(s: DDState, text: string, correct: boolean, by: Guess["by"], now: number) {
  s.guesses.push({ group: s.groupIndex, text, correct, by });
  s.vote = null;
  if (correct) {
    s.scorers = [s.guesser, ...s.groups[s.groupIndex]];
    finishRound(s, now);
  } else if (s.groupIndex + 1 < s.groups.length) s.groupIndex++;
  else {
    s.scorers = [];
    finishRound(s, now);
  }
}
function rollDie(s: DDState, now: number) {
  const face = Math.floor(rand(s) * 6); // 0 = 停止面，其余 5 面空白
  s.rolls.push({ face, at: now });
  if (s.rolls.length > 40) s.rolls.splice(0, s.rolls.length - 40);
  s.lastRollAt = now;
  if (face === 0) stop(s, "die");
}
/** 玩过了换一张：换备用卡，猜词者重新选号，不算违规重来 */
function swapCard(s: DDState, now: number) {
  const card = s.spare.shift();
  if (card === undefined) fail("备用卡用完了");
  beginRound(s, card, now);
}
function restartWithSpare(s: DDState, now: number) {
  const card = s.spare.shift() ?? s.deck[s.round];
  s.restarts++;
  beginRound(s, card, now);
}
/** 投票人：除了猜词者之外、没被投票的画手 */
const voters = (s: DDState) => drawersOf(s);

export function reduceDD(prev: DDState, cmd: Command, now: number): DDState {
  const s = structuredClone(prev);
  const a = cmd.actor;
  if (!Number.isInteger(a) || a < 0 || a >= s.names.length) fail("座位无效");
  const isDrawer = a !== s.guesser;
  switch (cmd.type) {
    case "PICK": {
      if (s.phase !== "PICK") fail("现在不能选词");
      if (a !== s.guesser) fail("只有猜词者选数字");
      const n = cmd.number;
      if (!Number.isInteger(n) || n < 1 || n > 7) fail("请选 1–7");
      if (s.family && cardOf(s.card).words[n - 1].starred) fail("家庭模式下这个号码是难词，请换一个数字");
      s.pick = n;
      s.phase = "DRAW";
      s.drawStart = now;
      break;
    }
    case "SAVE": {
      if (s.phase !== "DRAW" || s.stopped) fail("已经停笔");
      if (!isDrawer) fail("猜词者不能画");
      if (s.finished.includes(a)) fail("你已经画好了");
      accept(s, a, cmd.drawing);
      break;
    }
    case "FINISH": {
      if (s.phase !== "DRAW" || s.stopped) fail("已经停笔");
      if (!isDrawer) fail("猜词者不能画");
      if (s.finished.includes(a)) return prev; // 重复提交不处理
      accept(s, a, cmd.drawing);
      s.finished.push(a);
      if (usesToken(s) && s.token === null) s.token = a;
      else if (s.die === null) {
        s.die = a;
        s.lastRollAt = now;
      }
      break;
    }
    case "ROLL": {
      if (s.phase !== "DRAW" || s.stopped) fail("已经停笔");
      if (s.die !== a) fail("只有拿到骰子的人可以掷骰");
      s.autoRoll = false;
      rollDie(s, now);
      break;
    }
    case "GUESS": {
      if (s.phase !== "REVEAL") fail("现在不能猜");
      if (a !== s.guesser) fail("只有猜词者可以猜");
      if (s.vote || s.violation) fail("正在投票");
      const text = typeof cmd.text === "string" ? cmd.text.trim().slice(0, 24) : "";
      if (!text) fail("请填写答案");
      const forms = word(s)!;
      if (autoMatch(text, forms)) resolveGuess(s, text, true, "auto", now);
      else s.vote = { text, group: s.groupIndex, votes: {}, deadline: now + VOTE_MS };
      break;
    }
    case "JUDGE": {
      if (s.phase !== "REVEAL" || !s.vote) fail("没有需要判定的答案");
      if (!isDrawer) fail("猜词者不能投票");
      if (a in s.vote.votes) return prev;
      s.vote.votes[a] = !!cmd.accept;
      settleVote(s, now, false);
      break;
    }
    case "REPORT": {
      if (s.phase !== "REVEAL" || s.violation || s.vote) fail("现在不能举报");
      const shown = s.groups.slice(0, s.groupIndex + 1).flat();
      if (!shown.includes(cmd.artist)) fail("这幅画还没翻开");
      s.violation = { by: a, artist: cmd.artist, votes: { [a]: true }, deadline: now + VOTE_MS };
      settleViolation(s, now, false);
      break;
    }
    case "REPORT_VOTE": {
      if (!s.violation) fail("没有举报");
      if (a in s.violation.votes) return prev;
      s.violation.votes[a] = !!cmd.accept;
      settleViolation(s, now, false);
      break;
    }
    case "SWAP": {
      if (s.phase !== "DRAW" || s.stopped) fail("现在不能换卡");
      if (!isDrawer) fail("猜词者看不到词，不能换");
      if (s.finished.length) fail("已经有人画完了，不能再换");
      s.swaps ??= s.names.map(() => SWAPS_PER_GAME);
      if (s.swaps[a] <= 0) fail("你这局的换卡次数用完了");
      s.swaps[a]--;
      s.swapped = (s.swapped ?? 0) + 1;
      s.swapper = a;
      swapCard(s, now);
      break;
    }
    case "NEXT": {
      if (s.phase !== "RESULT") fail("本轮还没结束");
      if (!s.ready.includes(a)) s.ready.push(a);
      break;
    }
    default:
      fail("未知操作");
  }
  s.version++;
  return s;
}
function settleVote(s: DDState, now: number, timeout: boolean) {
  const v = s.vote!;
  const all = voters(s);
  const yes = all.filter((p) => v.votes[p] === true).length;
  const no = all.filter((p) => v.votes[p] === false).length;
  if (yes * 2 > all.length) resolveGuess(s, v.text, true, "vote", now);
  else if (no * 2 >= all.length) resolveGuess(s, v.text, false, "vote", now);
  else if (timeout) resolveGuess(s, v.text, false, "timeout", now);
}
function settleViolation(s: DDState, now: number, timeout: boolean) {
  const v = s.violation!;
  const all = s.names.map((_, i) => i).filter((p) => p !== v.artist);
  const yes = all.filter((p) => v.votes[p] === true).length;
  const no = all.filter((p) => v.votes[p] === false).length;
  if (yes * 2 > all.length) restartWithSpare(s, now);
  else if (no * 2 >= all.length || timeout) s.violation = null;
}
/** 推进与时间有关的事情（服务器定时调用）；返回新状态或 null（无变化） */
export function tickDD(prev: DDState, now: number, opts: { connected?: (seat: number) => boolean; humans?: (seat: number) => boolean } = {}): DDState | null {
  const s = prev;
  if (s.phase === "DRAW" && !s.stopped) {
    if (s.die !== null && now - s.lastRollAt >= (s.autoRoll ? DIE_AUTO_GAP_MS : DIE_IDLE_MS)) {
      const n = structuredClone(s);
      n.autoRoll = true;
      rollDie(n, now);
      n.version++;
      return n;
    }
    if (now - s.drawStart >= DRAW_LIMIT_MS) {
      const n = structuredClone(s);
      stop(n, "timeout");
      n.version++;
      return n;
    }
  }
  if (s.phase === "REVEAL" && s.vote && now >= s.vote.deadline) {
    const n = structuredClone(s);
    settleVote(n, now, true);
    n.version++;
    return n;
  }
  if (s.phase === "REVEAL" && s.violation && now >= s.violation.deadline) {
    const n = structuredClone(s);
    settleViolation(n, now, true);
    n.version++;
    return n;
  }
  if (s.phase === "RESULT") {
    const humans = s.names.map((_, i) => i).filter((p) => (opts.humans?.(p) ?? true) && (opts.connected?.(p) ?? true));
    if (humans.every((p) => s.ready.includes(p)) || now - s.resultAt > 60_000) {
      const n = structuredClone(s);
      if (n.round + 1 >= n.totalRounds) n.phase = "FINISHED";
      else {
        n.round++;
        beginRound(n, n.deck[n.round], now);
      }
      n.version++;
      return n;
    }
  }
  return null;
}

export interface DDView {
  phase: Phase;
  me: number;
  names: string[];
  family: boolean;
  round: number;
  totalRounds: number;
  guesser: number;
  firstGuesser: number;
  /** 画手才有；猜词者为 null，直到本轮结束 */
  word: string[] | null;
  /** 选词阶段：家庭模式下哪些号码不可选（只给号码，不给内容） */
  blocked: number[];
  pick: number | null;
  drawStart: number;
  finished: number[];
  token: number | null;
  die: number | null;
  rolls: { face: number; at: number }[];
  stopped: boolean;
  stopReason: "die" | "timeout" | null;
  /** 自己的草稿（画手，DRAW 阶段用于恢复） */
  mine: Drawing | null;
  /** 已经翻开的画 */
  revealed: Record<number, Drawing>;
  groups: number[][];
  groupIndex: number;
  guesses: Guess[];
  vote: (Omit<Vote, "votes"> & { voted: number[]; mine: boolean | null }) | null;
  violation: (Omit<Violation, "votes"> & { voted: number[]; mine: boolean | null }) | null;
  scores: number[];
  scorers: number[];
  ready: number[];
  restarts: number;
  swaps: number[];
  cardKey: string | null;
  swapped: number;
  swapper: number | null;
  /** 已结束的轮（只在 RESULT/FINISHED 给完整内容；进行中给空数组以省流量） */
  history: RoundRecord[];
  version: number;
}
export function viewForDD(s: DDState, seat: number, withHistory = false): DDView {
  const over = s.phase === "RESULT" || s.phase === "FINISHED";
  const isGuesser = seat === s.guesser;
  const revealed: Record<number, Drawing> = {};
  if (s.phase === "REVEAL") for (const p of s.groups.slice(0, s.groupIndex + 1).flat()) revealed[p] = s.drawings[p];
  if (over) Object.assign(revealed, s.drawings);
  const pub = <T extends { votes: Record<number, boolean> }>(v: T | null) =>
    v ? { ...v, votes: undefined, voted: Object.keys(v.votes).map(Number), mine: seat in v.votes ? v.votes[seat] : null } : null;
  return {
    phase: s.phase,
    me: seat,
    names: s.names,
    family: s.family,
    round: s.round,
    totalRounds: s.totalRounds,
    guesser: s.guesser,
    firstGuesser: s.firstGuesser,
    word: !isGuesser || over ? (s.pick ? word(s) : null) : null,
    blocked: s.family ? cardOf(s.card).words.flatMap((w, i) => (w.starred ? [i + 1] : [])) : [],
    pick: s.pick,
    drawStart: s.drawStart,
    finished: s.finished,
    token: s.token,
    die: s.die,
    rolls: s.rolls.slice(-6),
    stopped: s.stopped,
    stopReason: s.stopReason,
    mine: !isGuesser && s.phase === "DRAW" ? s.drawings[seat] ?? null : null,
    revealed,
    groups: s.phase === "PICK" || s.phase === "DRAW" ? [] : s.groups,
    groupIndex: s.groupIndex,
    guesses: s.guesses,
    vote: pub(s.vote) as DDView["vote"],
    violation: pub(s.violation) as DDView["violation"],
    scores: s.scores,
    scorers: s.scorers,
    ready: s.ready,
    restarts: s.restarts,
    swaps: s.swaps ?? s.names.map(() => SWAPS_PER_GAME),
    cardKey: s.pick ? cardKey(s.card) : null,
    swapped: s.swapped ?? 0,
    swapper: s.swapper ?? null,
    history: withHistory || s.phase === "FINISHED" ? s.history : [],
    version: s.version,
  };
}
export function assertInvariants(s: DDState) {
  if (s.names.length < MIN_PLAYERS || s.names.length > MAX_PLAYERS) fail("人数无效");
  if (s.scores.length !== s.names.length) fail("积分无效");
  if (s.token !== null && s.token === s.die) fail("圆柱和骰子不能同一人");
  if (s.token !== null && !usesToken(s)) fail("3 人局没有圆柱");
  if (s.guesser !== (s.firstGuesser + s.round) % s.names.length) fail("猜词者错位");
  if (s.drawings[s.guesser]) fail("猜词者不该有画");
}
