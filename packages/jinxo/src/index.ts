// JinxO（心有灵犀 3×3）规则引擎。
// 依据：官方规则书（rulespal.com/jinxo/rulebook）+ 用户裁定（docs/handoff/JinxO_规则与裁定.md）。
import topicBank from "../data/topics.zh.json" with { type: "json" };
import advancedBank from "../data/topics-advanced.zh.json" with { type: "json" };

export interface JXTopicCard {
  id: string;
  topics: string[];
  sourceIds?: string[]; // 十选一时展示过的实体题卡，用于跨局避重
}
export const TOPIC_CARDS: JXTopicCard[] = topicBank as JXTopicCard[];
/** 进阶题：偏门、难撞，看各人脑洞。房主自己选开不开，默认不开 */
export const ADVANCED_CARDS: JXTopicCard[] = advancedBank as JXTopicCard[];
export const TOPIC_MODES = ["standard", "mixed", "advanced"] as const;
export type JXTopicMode = (typeof TOPIC_MODES)[number];
export const isTopicMode = (x: unknown): x is JXTopicMode => TOPIC_MODES.includes(x as JXTopicMode);

export const ROUNDS = 3;
export const TOPICS_PER_ROUND = 3;
export const ANSWERS_PER_TOPIC = 3;
export const MAX_ANSWER_LEN = 12;
/** 整行加分（上→下）、整列加分（左→右）：按官方答题板印刷位置。 */
export const ROW_BONUS = [3, 2, 1];
export const COL_BONUS = [1, 2, 3];

export type Mark = "open" | "circle" | "cross";
export interface JXCell {
  text: string;
  topic: number; // 本轮第几个话题 0..2
  mark: Mark;
  star: boolean;
}
export interface JXClaim {
  seat: number;
  cell: number;
  auto: boolean; // 字面相同自动判撞
  challengedBy: number[];
  votes: Record<number, boolean>;
}
export interface JXCall {
  seat: number;
  cell: number;
  text: string;
  claims: JXClaim[];
  done: number[]; // 已表态（认领或没有）的玩家
  /** 人工认领已锁定：进入独立质疑期，任何人均可提出异议。 */
  awaitConfirm?: boolean;
  /** 独立质疑期中已经明确看完全部认领的座位。 */
  reviewed?: number[];
  outcome?: "none" | "jinx" | "many";
}
export interface JXRoundScore {
  circles: number;
  crosses?: number;
  stars: number;
  bonus: number;
  total: number;
}
export type JXPhase = "CHOOSE" | "WRITE" | "CALL" | "MATCH" | "VOTE" | "ROUND_END" | "FINISHED";
export interface JXState {
  seed: number;
  rng: number;
  players: { name: string }[];
  round: number; // 1..3
  phase: JXPhase;
  firstPlayer: number;
  topicIndex: number; // 本轮第几个话题
  card: JXTopicCard | null;
  topics: string[]; // 本轮已选的话题
  usedCards: string[];
  boards: (JXCell | null)[][]; // [seat][0..8]
  pending: Record<number, number[]>; // WRITE 阶段：已提交的格子
  active: number;
  call: JXCall | null;
  calledTexts: string[];
  history: JXCall[];
  scores: JXRoundScore[][]; // [round-1][seat]
  doneBy: number | null; // 谁先写完（触发本轮结束）
  nextReady?: number[]; // 看完本轮结算、准备下一轮的玩家
  topicBallot?: boolean;
  topicVotes?: Record<number, number>; // 选题时只向客户端发送本人的选择
  manualBallot?: boolean; // 新局人工配对需要表决；不改变旧存档的裁定
  topicMode?: JXTopicMode; // 没有就是标准题
  avoid?: string[]; // 开局时要避开的话题卡（房间出过的 + 在场所有人玩过的）
  swaps?: number[]; // 每人已换话题卡次数
  lastCall?: JXCall | null; // 本轮最后一次喊答案（结算页回顾）
  seq: number[];
}
export type JXCommand =
  | { type: "TOPIC_VOTE"; seat: number; seq: number; index: number; cardId: string }
  | { type: "CHOOSE_TOPIC"; seat: number; seq: number; index: number }
  | { type: "SUBMIT"; seat: number; seq: number; answers: { cell: number; text: string }[] }
  | { type: "CALL"; seat: number; seq: number; cell: number }
  | { type: "PASS_CALL"; seat: number; seq: number }
  | { type: "CLAIM"; seat: number; seq: number; cell: number | null }
  | { type: "CHALLENGE"; seat: number; seq: number; target: number }
  | { type: "VOTE"; seat: number; seq: number; target: number; ok: boolean }
  | { type: "CONFIRM"; seat: number; seq: number }
  | { type: "NEXT_ROUND"; seat: number; seq: number }
  | { type: "REDRAW_TOPIC"; seat: number; seq: number };

function ensure(v: unknown, m: string): asserts v {
  if (!v) throw Error(m);
}
function next(rng: number) {
  let t = (rng + 0x6d2b79f5) >>> 0;
  let r = Math.imul(t ^ (t >>> 15), 1 | t);
  r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
  return { rng: t, value: ((r ^ (r >>> 14)) >>> 0) / 4294967296 };
}
/** 判断两个答案是否字面相同：忽略空格、标点、大小写、全半角。 */
export function normalize(text: string) {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]/gu, "");
}
function drawOne(s: JXState, avoid: Set<string>) {
  const mode = s.topicMode ?? "standard";
  let cards = mode === "advanced" ? ADVANCED_CARDS : TOPIC_CARDS;
  if (mode === "mixed") { // 两种题各一半，不按张数比例
    const coin = next(s.rng);
    s.rng = coin.rng;
    if (coin.value < 0.5) cards = ADVANCED_CARDS;
  }
  const pool = cards.filter((c) => !s.usedCards.includes(c.id) && !avoid.has(c.id));
  const from = pool.length ? pool : cards.filter((c) => !s.usedCards.includes(c.id));
  const n = next(s.rng);
  s.rng = n.rng;
  const card = from[Math.floor(n.value * from.length)];
  s.usedCards.push(card.id);
  return card;
}
function drawCard(s: JXState, avoid: Set<string>) {
  const first = drawOne(s, avoid);
  if (!s.topicBallot) { s.card = first; return; }
  const cards = [first, ...Array.from({length: 3}, () => drawOne(s, avoid))];
  const options = cards.flatMap(c => c.topics);
  for (let i = options.length - 1; i > 0; i--) {
    const roll = next(s.rng); s.rng = roll.rng;
    const j = Math.floor(roll.value * (i + 1));
    [options[i], options[j]] = [options[j], options[i]];
  }
  s.card = { id: first.id, sourceIds: cards.map(c => c.id), topics: options.slice(0, 10) };
  s.topicVotes = {};
}
function selectTopic(s: JXState, index: number) {
  s.topics.push(s.card!.topics[index]); s.card = null;
  s.topicVotes = undefined; s.pending = {}; s.phase = "WRITE";
}
function closeTopicBallot(s: JXState) {
  const counts = s.card!.topics.map(() => 0);
  for (const v of Object.values(s.topicVotes ?? {})) counts[v]++;
  const max = Math.max(...counts), tied = counts.flatMap((n, i) => n === max ? [i] : []);
  let index = tied[0];
  if (tied.length > 1) {
    const tie = next(s.rng); s.rng = tie.rng;
    index = tied[Math.floor(tie.value * tied.length)];
  }
  selectTopic(s, index);
}
const avoidMap = new WeakMap<JXState, Set<string>>();
const avoidOf = (s: JXState) => avoidMap.get(s) ?? new Set(s.avoid ?? []);
export const SWAPS_PER_PLAYER = 2;

export function createJX(names: string[], opts: { seed: number; avoid?: string[]; topicMode?: JXTopicMode; topicBallot?: boolean }): JXState {
  ensure(names.length >= 4 && names.length <= 8, "人数必须为 4–8 人");
  let rng = opts.seed >>> 0;
  const n = next(rng);
  rng = n.rng;
  const first = Math.floor(n.value * names.length);
  const s: JXState = {
    seed: opts.seed,
    rng,
    players: names.map((name) => ({ name })),
    round: 1,
    phase: "CHOOSE",
    firstPlayer: first,
    topicIndex: 0,
    card: null,
    topics: [],
    usedCards: [],
    boards: names.map(() => Array(9).fill(null)),
    pending: {},
    active: first,
    call: null,
    calledTexts: [],
    history: [],
    scores: [],
    doneBy: null,
    seq: names.map(() => 0),
    avoid: opts.avoid ?? [],
    manualBallot: true, topicBallot: opts.topicBallot === true,
    topicMode: opts.topicMode ?? "standard",
    swaps: names.map(() => 0),
  };
  avoidMap.set(s, new Set(opts.avoid ?? []));
  drawCard(s, avoidOf(s));
  return s;
}

export const chooser = (s: JXState) => (s.firstPlayer + s.topicIndex) % s.players.length;
const openCells = (s: JXState, seat: number) =>
  s.boards[seat].map((c, i) => (c && c.mark === "open" ? i : -1)).filter((i) => i >= 0);
/** 可以喊出的格子：未标记，且这段揭晓里还没人喊过同样的答案。 */
export function callableCells(s: JXState, seat: number) {
  const called = new Set(s.calledTexts.map(normalize));
  return openCells(s, seat).filter((i) => !called.has(normalize(s.boards[seat][i]!.text)));
}

function startCalls(s: JXState) {
  s.phase = "CALL";
  s.active = s.firstPlayer;
  s.calledTexts = [];
  s.history = [];
  s.call = null;
  s.doneBy = null;
}
function needsVote(s: JXState, k: JXClaim) {
  return !k.auto && (!!s.manualBallot || k.challengedBy.length > 0);
}
function voters(s: JXState, k: JXClaim) {
  return s.players.map((_, i) => i).filter((i) => i !== k.seat);
}
function allVotesIn(s: JXState, claims: JXClaim[]) {
  return claims.every(k => voters(s, k).every(v => Object.hasOwn(k.votes, v)));
}
function claimValid(s: JXState, k: JXClaim) {
  if (!needsVote(s, k)) return true;
  const yes = Object.values(k.votes).filter(Boolean).length;
  if (s.manualBallot) return yes * 2 > voters(s, k).length;
  const no = Object.values(k.votes).filter((v) => !v).length;
  return yes >= no; // 平票算撞
}
function afterAllDone(s: JXState) {
  const c = s.call!;
  if (c.claims.some((k) => !k.auto)) {
    // 每次有效人工认领都拥有同一段完整的独立质疑期；认领锁定，不能再改/反复延时。
    c.awaitConfirm = true;
    c.reviewed = [];
  } else resolveCall(s);
}
function finishReview(s: JXState) {
  const c = s.call!;
  c.awaitConfirm = false;
  const pending = c.claims.filter(k => needsVote(s, k));
  if (pending.length && (!s.manualBallot || !allVotesIn(s, pending))) s.phase = "VOTE";
  else resolveCall(s);
}
function resolveCall(s: JXState) {
  const c = s.call!;
  const valid = c.claims.filter((k) => claimValid(s, k));
  const own = s.boards[c.seat][c.cell]!;
  if (valid.length === 0) {
    own.mark = "cross";
    c.outcome = "none";
  } else {
    own.mark = "circle";
    for (const k of valid) s.boards[k.seat][k.cell]!.mark = "circle";
    if (valid.length === 1) {
      own.star = true;
      s.boards[valid[0].seat][valid[0].cell]!.star = true;
      c.outcome = "jinx";
    } else c.outcome = "many";
  }
  c.claims = c.claims.map((k) => ({ ...k }));
  s.calledTexts.push(c.text);
  s.history.push(c);
  s.call = null;
  advance(s);
}
function advance(s: JXState) {
  const n = s.players.length;
  const done = s.players.map((_, i) => i).filter((i) => openCells(s, i).length === 0);
  if (done.length) {
    s.doneBy = done.includes(s.active) ? s.active : done[0];
    return endRound(s);
  }
  // 顺时针找下一位还能喊的玩家；所有人都喊不出时本轮结束
  for (let step = 1; step <= n; step++) {
    const seat = (s.active + step) % n;
    if (callableCells(s, seat).length) {
      s.active = seat;
      s.phase = "CALL";
      return;
    }
  }
  s.doneBy = null;
  endRound(s);
}
export function scoreBoard(board: (JXCell | null)[]): JXRoundScore {
  const circ = (i: number) => board[i]?.mark === "circle";
  const circles = board.filter((c) => c?.mark === "circle").length;
  const stars = board.filter((c) => c?.star).length;
  let bonus = 0;
  for (let r = 0; r < 3; r++) if ([0, 1, 2].every((c) => circ(r * 3 + c))) bonus += ROW_BONUS[r];
  for (let c = 0; c < 3; c++) if ([0, 1, 2].every((r) => circ(r * 3 + c))) bonus += COL_BONUS[c];
  const crosses = board.filter((c) => c?.mark === "cross").length;
  return { circles, crosses, stars, bonus, total: circles + stars * 2 + bonus };
}
function endRound(s: JXState) {
  s.call = null;
  s.nextReady = [];
  s.lastCall = s.history[s.history.length - 1] ?? null;
  s.scores.push(s.boards.map(scoreBoard));
  s.phase = s.round >= ROUNDS ? "FINISHED" : "ROUND_END";
}
export function totals(s: JXState) {
  return s.players.map((_, i) => s.scores.reduce((a, r) => a + r[i].total, 0));
}

export function reduceJX(prev: JXState, c: JXCommand): JXState {
  const s = structuredClone(prev);
  avoidMap.set(s, avoidOf(prev));
  ensure(Number.isInteger(c.seat) && c.seat >= 0 && c.seat < s.players.length, "座位无效");
  ensure(c.seq === s.seq[c.seat] + 1, "操作序号不连续");
  s.seq[c.seat] = c.seq;
  switch (c.type) {
    case "TOPIC_VOTE": {
      ensure(s.phase === "CHOOSE" && s.topicBallot && s.card, "现在不是全员选题时间");
      ensure(c.cardId === s.card.id, "已换到下一题，请重新选择");
      ensure(Number.isInteger(c.index) && c.index >= 0 && c.index < s.card.topics.length, "话题无效");
      (s.topicVotes ??= {})[c.seat] = c.index;
      if (Object.keys(s.topicVotes).length === s.players.length) closeTopicBallot(s);
      break;
    }
    case "CHOOSE_TOPIC": {
      ensure(s.phase === "CHOOSE", "现在不是选话题的时候");
      ensure(!s.topicBallot, "全员选题由投票决定");
      ensure(c.seat === chooser(s), "这次轮到别人选话题");
      ensure(s.card && Number.isInteger(c.index) && s.card.topics[c.index], "话题无效");
      selectTopic(s, c.index);
      break;
    }
    case "REDRAW_TOPIC": {
      ensure(s.phase === "CHOOSE" && s.card, "只有选话题时能换");
      ensure(!s.topicBallot, "全员选题由投票决定");
      ensure(c.seat === chooser(s), "这次轮到别人选话题");
      s.swaps ??= s.players.map(() => 0);
      ensure(s.swaps[c.seat] < SWAPS_PER_PLAYER, `每人每局只能换 ${SWAPS_PER_PLAYER} 次`);
      s.swaps[c.seat]++;
      drawCard(s, avoidOf(s));
      break;
    }
    case "SUBMIT": {
      ensure(s.phase === "WRITE", "现在不能写答案");
      ensure(!s.pending[c.seat], "你已经交过了");
      ensure(Array.isArray(c.answers) && c.answers.length === ANSWERS_PER_TOPIC, "要写满 3 个答案");
      const board = s.boards[c.seat];
      const cells = new Set<number>();
      const texts = new Set(board.filter(Boolean).map((x) => normalize(x!.text)));
      for (const a of c.answers) {
        ensure(Number.isInteger(a.cell) && a.cell >= 0 && a.cell < 9 && !board[a.cell] && !cells.has(a.cell), "格子已被占用");
        ensure(typeof a.text === "string", "答案无效");
        const t = a.text.trim();
        ensure(t.length > 0 && [...t].length <= MAX_ANSWER_LEN, `答案要 1–${MAX_ANSWER_LEN} 个字`);
        const k = normalize(t);
        ensure(k.length > 0, "答案不能只有符号");
        ensure(!texts.has(k), `「${t}」板上已经写过了`);
        texts.add(k);
        cells.add(a.cell);
      }
      for (const a of c.answers) board[a.cell] = { text: a.text.trim(), topic: s.topicIndex, mark: "open", star: false };
      s.pending[c.seat] = [...cells];
      if (Object.keys(s.pending).length === s.players.length) {
        s.pending = {};
        s.topicIndex++;
        if (s.topicIndex >= TOPICS_PER_ROUND) startCalls(s);
        else {
          s.phase = "CHOOSE";
          drawCard(s, avoidOf(s));
        }
      }
      break;
    }
    case "CALL": {
      ensure(s.phase === "CALL", "现在不能喊答案");
      ensure(c.seat === s.active, "还没轮到你");
      ensure(callableCells(s, c.seat).includes(c.cell), "这个答案不能喊");
      const text = s.boards[c.seat][c.cell]!.text;
      const key = normalize(text);
      const claims: JXClaim[] = [];
      s.boards.forEach((b, seat) => {
        if (seat === c.seat) return;
        const i = b.findIndex((x) => x && x.mark === "open" && normalize(x.text) === key);
        if (i >= 0) claims.push({ seat, cell: i, auto: true, challengedBy: [], votes: {} });
      });
      s.call = { seat: c.seat, cell: c.cell, text, claims, done: claims.map((k) => k.seat) };
      s.phase = "MATCH";
      if (s.call.done.length === s.players.length - 1) resolveCall(s);
      break;
    }
    case "PASS_CALL": {
      ensure(s.phase === "CALL" && c.seat === s.active, "还没轮到你");
      ensure(callableCells(s, c.seat).length === 0, "你还有能喊的答案");
      s.calledTexts = s.calledTexts; // 无变化，只是跳过
      advance(s);
      break;
    }
    case "CLAIM": {
      ensure(s.phase === "MATCH" && s.call, "现在不能认领");
      const call = s.call;
      ensure(!call.awaitConfirm, "配对已锁定，现在是质疑期");
      ensure(c.seat !== call.seat, "这是你自己喊的答案");
      ensure(!call.claims.some((k) => k.seat === c.seat && k.auto), "你的答案已自动判撞");
      const old = call.claims.find((k) => k.seat === c.seat);
      call.claims = call.claims.filter((k) => k.seat !== c.seat);
      if (c.cell !== null) {
        const cell = s.boards[c.seat][c.cell];
        ensure(Number.isInteger(c.cell) && cell && cell.mark === "open", "这个格子不能认领");
        // 重发同一认领不能抹掉已经收到的异议。
        call.claims.push(old?.cell === c.cell ? old : { seat: c.seat, cell: c.cell, auto: false, challengedBy: [], votes: {} });
      }
      if (!call.done.includes(c.seat)) call.done.push(c.seat);
      if (call.done.length === s.players.length - 1) afterAllDone(s);
      break;
    }
    case "CHALLENGE": {
      ensure(s.phase === "MATCH" && s.call, "现在不能质疑");
      const k = s.call.claims.find((x) => x.seat === c.target);
      ensure(k && !k.auto, "这个答案不能质疑");
      ensure(c.seat !== c.target, "不能质疑自己");
      if (!k.challengedBy.includes(c.seat)) k.challengedBy.push(c.seat);
      k.votes[c.seat] = false;
      break;
    }
    case "VOTE": {
      ensure(s.phase === "VOTE" && s.call, "现在不是投票时间");
      const k = s.call.claims.find((x) => x.seat === c.target);
      ensure(k && needsVote(s, k), "这个认领不需要投票");
      ensure(typeof c.ok === "boolean", "请投有效票");
      ensure(voters(s, k).includes(c.seat), "你不能给自己的认领投票");
      k.votes[c.seat] = c.ok;
      const open = s.call.claims.filter((x) => needsVote(s, x));
      if (allVotesIn(s, open)) resolveCall(s);
      break;
    }
    case "CONFIRM": {
      ensure(s.phase === "MATCH" && s.call?.awaitConfirm, "现在不需要确认");
      s.call.reviewed ??= [];
      if (!s.call.reviewed.includes(c.seat)) s.call.reviewed.push(c.seat);
      // 只有全员明确看完才能提前结束；不能由喊题者单独结束，让别人来不及质疑。
      if (s.call.reviewed.length === s.players.length) finishReview(s);
      break;
    }
    case "NEXT_ROUND": {
      ensure(s.phase === "ROUND_END", "本轮尚未结束");
      s.nextReady ??= [];
      if (!s.nextReady.includes(c.seat)) s.nextReady.push(c.seat);
      if (s.nextReady.length === s.players.length) startNextRound(s);
      break;
    }
    default:
      throw Error("未知操作");
  }
  assertInvariantsJX(s);
  return s;
}

function startNextRound(s: JXState) {
  {
    {
      const last = s.scores[s.scores.length - 1].map((x) => x.total);
      const low = Math.min(...last);
      // 上一轮最低分者先手；并列时从上一轮先手往后数第一位
      const n = s.players.length;
      let first = s.firstPlayer;
      for (let step = 1; step <= n; step++) {
        const seat = (s.firstPlayer + step) % n;
        if (last[seat] === low) {
          first = seat;
          break;
        }
      }
      s.round++;
      s.firstPlayer = first;
      s.topicIndex = 0;
      s.topics = [];
      s.boards = s.players.map(() => Array(9).fill(null));
      s.calledTexts = [];
      s.history = [];
      s.doneBy = null;
      s.nextReady = [];
      s.lastCall = null;
      s.phase = "CHOOSE";
      drawCard(s, avoidOf(s));
    }
  }
}

/** 配对、独立质疑期、投票分别超时：每次只结束当前阶段，未投的票不计。 */
export function timeoutJX(prev: JXState): JXState {
  const s = structuredClone(prev);
  avoidMap.set(s, avoidOf(prev));
  if (s.phase === "CHOOSE" && s.topicBallot) closeTopicBallot(s);
  else if (s.phase === "MATCH" && s.call) {
    if (s.call.awaitConfirm) finishReview(s);
    else {
      for (let i = 0; i < s.players.length; i++) if (i !== s.call.seat && !s.call.done.includes(i)) s.call.done.push(i);
      afterAllDone(s);
    }
  } else if (s.phase === "VOTE" && s.call) resolveCall(s);
  else if (s.phase === "ROUND_END") startNextRound(s);
  assertInvariantsJX(s);
  return s;
}

export function assertInvariantsJX(s: JXState) {
  ensure(s.players.length >= 4 && s.players.length <= 8, "人数异常");
  ensure(s.boards.length === s.players.length && s.boards.every((b) => b.length === 9), "答题板异常");
  ensure(s.round >= 1 && s.round <= ROUNDS, "轮次异常");
  ensure(s.scores.length === (s.phase === "ROUND_END" || s.phase === "FINISHED" ? s.round : s.round - 1), "计分异常");
  ensure((s.phase === "MATCH" || s.phase === "VOTE") === !!s.call, "揭晓状态异常");
  ensure((s.phase === "CHOOSE") === !!s.card, "话题卡状态异常");
}

/** 发给某个座位的视图：写答案阶段看不到别人的答案；揭晓时只看到已标记或被认领的格子。 */
export function viewForJX(s: JXState, seat: number) {
  const revealing = ["CALL", "MATCH", "VOTE"].includes(s.phase);
  const ended = s.phase === "ROUND_END" || s.phase === "FINISHED";
  const shown = new Set<string>();
  if (s.call) {
    shown.add(s.call.seat + ":" + s.call.cell);
    s.call.claims.forEach((k) => shown.add(k.seat + ":" + k.cell));
  }
  const boards = s.boards.map((b, p) =>
    b.map((cell, i) => {
      if (!cell) return null;
      if (p === seat || ended || (revealing && (cell.mark !== "open" || shown.has(p + ":" + i)))) return cell;
      return { text: "", topic: cell.topic, mark: cell.mark, star: cell.star, hidden: true as const };
    }),
  );
  return {
    round: s.round,
    phase: s.phase,
    players: s.players,
    firstPlayer: s.firstPlayer,
    chooser: chooser(s),
    topicIndex: s.topicIndex,
    card: s.card,
    topicBallot: !!s.topicBallot, topicVoted: Object.keys(s.topicVotes ?? {}).length, topicVote: s.topicVotes?.[seat] ?? null,
    manualBallot: !!s.manualBallot,
    swapsLeft: s.players.map((_, i) => SWAPS_PER_PLAYER - (s.swaps?.[i] ?? 0)),
    topics: s.topics,
    boards,
    submitted: Object.keys(s.pending).map(Number),
    active: s.active,
    callable: s.phase === "CALL" && seat === s.active ? callableCells(s, seat) : [],
    call: s.call,
    calledTexts: s.calledTexts,
    history: s.history.slice(-12),
    live: s.boards.map(scoreBoard),
    scores: s.scores,
    totals: totals(s),
    doneBy: s.doneBy,
    nextReady: s.nextReady ?? [],
    lastCall: s.lastCall ?? null,
  };
}
export type JXView = ReturnType<typeof viewForJX>;
