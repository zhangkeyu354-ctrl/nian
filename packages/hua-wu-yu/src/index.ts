// 画物语：原创说书人猜图派对游戏的规则引擎（纯函数，不依赖网络和界面）。
// 规则与网页版裁定见 docs/hua-wu-yu/01-接入方案.md 第 2 节、第 9 节（H1–H7 按推荐值）。
import cardBank from "../data/cards.json" with { type: "json" };

export interface HWCardInfo {
  id: string;
  theme: string;
  /** 原创题材（卡图生成指令里的一句话），没有插画时作为文字卡显示 */
  concept: string;
  /** 是否已有正式插画 */
  art: boolean;
}
export const CARDS: HWCardInfo[] = cardBank as HWCardInfo[];
export const CARD_BY_ID = new Map(CARDS.map((c) => [c.id, c]));
export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 8;
export const HAND_SIZE = 6;
/** 手牌数：官方规则 3 人局每人 7 张（每轮交 2 张、补 2 张），其余 6 张。 */
export const handSize = (n: number) => (n === 3 ? 7 : HAND_SIZE);
export const MAX_CLUE_LEN = 30;
export const TARGETS = [20, 30, 40] as const;
export const DEFAULT_TARGET = 30;
/** 3 人局每人交 2 张，桌上才有 5 张可选（H2） */
export const submitCount = (n: number) => (n === 3 ? 2 : 1);

export type HWMode = "text" | "voice";
export type HWPhase = "TELL" | "SUBMIT" | "VOTE" | "REVEAL" | "FINISHED";
export interface HWSlot {
  card: string;
  owner: number;
}
export interface HWRound {
  storyteller: number;
  clue: string;
  /** 摊开的牌（按摊开顺序）及归属 */
  table: HWSlot[];
  /** 每个座位投的位置；说书人和弃票为 null */
  votes: (number | null)[];
  gains: number[];
  /** all：全员找到；none：没人找到；some：有人找到；void：说书人超时作废 */
  kind: "all" | "none" | "some" | "void";
}
export interface HWState {
  seed: number;
  rng: number;
  mode: HWMode;
  target: number;
  players: { name: string }[];
  phase: HWPhase;
  storyteller: number;
  round: number;
  deck: string[];
  hands: string[][];
  discard: string[];
  clue: string;
  storyCard: string | null;
  /** 每个座位交出的牌；说书人与还没交的人为 null */
  submitted: (string[] | null)[];
  /** VOTE 阶段摊开的牌 */
  table: HWSlot[];
  votes: (number | null)[];
  voted: boolean[];
  score: number[];
  log: HWRound[];
  ready: number[];
  seq: number[];
  /** 本局发出过的牌（给房间记「出过的牌」） */
  dealt: string[];
  total: number;
  endReason?: "score" | "deck";
}
export type HWCommand =
  | { type: "TELL"; seat: number; seq: number; card: string; clue: string }
  | { type: "SUBMIT"; seat: number; seq: number; cards: string[] }
  | { type: "VOTE"; seat: number; seq: number; slot: number }
  | { type: "NEXT"; seat: number; seq: number };

function ensure(v: unknown, m: string): asserts v {
  if (!v) throw Error(m);
}
function rand(s: HWState) {
  let t = (s.rng + 0x6d2b79f5) >>> 0;
  s.rng = t;
  let r = Math.imul(t ^ (t >>> 15), 1 | t);
  r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
  return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
}
function shuffle<T>(s: HWState, list: T[]) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand(s) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const others = (s: HWState) => s.players.map((_, i) => i).filter((i) => i !== s.storyteller);
/** 一轮最多要补几张牌：说书人 1 张 + 其他人各 submitCount 张 */
const refillNeed = (s: HWState) => 1 + (s.players.length - 1) * submitCount(s.players.length);

/**
 * 开局。pool 为可用卡（默认全部）；avoid 里的卡（本房间出过的、在场玩家见过的）排到牌堆最后。
 * 牌堆不够每人 6 张加一轮补牌时报错。
 */
export function createHW(names: string[], opts: { seed: number; mode?: HWMode; target?: number; pool?: string[]; avoid?: string[] }): HWState {
  ensure(names.length >= MIN_PLAYERS && names.length <= MAX_PLAYERS, `人数必须为 ${MIN_PLAYERS}–${MAX_PLAYERS} 人`);
  const target = opts.target ?? DEFAULT_TARGET;
  ensure((TARGETS as readonly number[]).includes(target), "终局分数只能是 20、30 或 40");
  const pool = [...new Set(opts.pool ?? CARDS.map((c) => c.id))];
  ensure(pool.every((id) => CARD_BY_ID.has(id)), "卡牌不存在");
  const s: HWState = {
    seed: opts.seed,
    rng: opts.seed >>> 0,
    mode: opts.mode === "voice" ? "voice" : "text",
    target,
    players: names.map((name) => ({ name })),
    phase: "TELL",
    storyteller: 0,
    round: 1,
    deck: [],
    hands: names.map(() => []),
    discard: [],
    clue: "",
    storyCard: null,
    submitted: names.map(() => null),
    table: [],
    votes: names.map(() => null),
    voted: names.map(() => false),
    score: names.map(() => 0),
    log: [],
    ready: [],
    seq: names.map(() => 0),
    dealt: [],
    total: pool.length,
  };
  const avoid = new Set(opts.avoid ?? []);
  s.deck = [...shuffle(s, pool.filter((id) => !avoid.has(id))), ...shuffle(s, pool.filter((id) => avoid.has(id)))];
  ensure(s.deck.length >= names.length * handSize(names.length) + refillNeed(s), "卡牌数量不够开局");
  for (let k = 0; k < handSize(names.length); k++) for (let i = 0; i < names.length; i++) draw(s, i);
  s.storyteller = Math.floor(rand(s) * names.length);
  assertInvariantsHW(s);
  return s;
}
function draw(s: HWState, seat: number) {
  const card = s.deck.shift()!;
  s.hands[seat].push(card);
  s.dealt.push(card);
}
function takeFromHand(s: HWState, seat: number, cards: string[]) {
  ensure(new Set(cards).size === cards.length, "不能重复选同一张牌");
  for (const c of cards) ensure(s.hands[seat].includes(c), "这张牌不在你手里");
  s.hands[seat] = s.hands[seat].filter((c) => !cards.includes(c));
}

function openTable(s: HWState) {
  const slots: HWSlot[] = [{ card: s.storyCard!, owner: s.storyteller }];
  for (const i of others(s)) for (const card of s.submitted[i]!) slots.push({ card, owner: i });
  s.table = shuffle(s, slots);
  s.votes = s.players.map(() => null);
  s.voted = s.players.map(() => false);
  s.phase = "VOTE";
}

/** 计分（方案 2.3）：全中或全不中说书人 0、其他人各 2；否则说书人与找到的人各 3；另外每张被别人投中的牌，主人 +1。 */
export function scoreRound(n: number, storyteller: number, table: HWSlot[], votes: (number | null)[]) {
  const gains = Array.from({ length: n }, () => 0);
  const storySlot = table.findIndex((t) => t.owner === storyteller);
  const voters = Array.from({ length: n }, (_, i) => i).filter((i) => i !== storyteller);
  const found = voters.filter((i) => votes[i] === storySlot);
  const kind: HWRound["kind"] = found.length === voters.length ? "all" : found.length === 0 ? "none" : "some";
  if (kind === "some") {
    gains[storyteller] += 3;
    for (const i of found) gains[i] += 3;
  } else for (const i of voters) gains[i] += 2;
  for (const i of voters) {
    const v = votes[i];
    if (v === null) continue;
    const owner = table[v].owner;
    if (owner !== storyteller && owner !== i) gains[owner] += 1;
  }
  return { gains, kind };
}

function closeVoting(s: HWState) {
  const { gains, kind } = scoreRound(s.players.length, s.storyteller, s.table, s.votes);
  gains.forEach((g, i) => (s.score[i] += g));
  s.log.push({ storyteller: s.storyteller, clue: s.clue, table: structuredClone(s.table), votes: [...s.votes], gains, kind });
  s.phase = "REVEAL";
  s.ready = [];
}
function voidRound(s: HWState) {
  s.log.push({ storyteller: s.storyteller, clue: "", table: [], votes: s.players.map(() => null), gains: s.players.map(() => 0), kind: "void" });
  s.phase = "REVEAL";
  s.ready = [];
}

function nextRound(s: HWState) {
  s.discard.push(...s.table.map((t) => t.card));
  s.table = [];
  s.storyCard = null;
  s.submitted = s.players.map(() => null);
  s.votes = s.players.map(() => null);
  s.voted = s.players.map(() => false);
  s.clue = "";
  s.ready = [];
  if (s.score.some((x) => x >= s.target)) {
    s.phase = "FINISHED";
    s.endReason = "score";
    return;
  }
  const need = s.hands.reduce((sum, h) => sum + (handSize(s.players.length) - h.length), 0);
  // 牌堆补不满所有人，或补完后下一轮就无牌可补：本局结束
  if (s.deck.length < need) {
    s.phase = "FINISHED";
    s.endReason = "deck";
    return;
  }
  for (let i = 0; i < s.players.length; i++) while (s.hands[i].length < handSize(s.players.length)) draw(s, i);
  s.storyteller = (s.storyteller + 1) % s.players.length;
  s.round++;
  s.phase = "TELL";
}

export function reduceHW(prev: HWState, c: HWCommand): HWState {
  const s = structuredClone(prev);
  ensure(Number.isInteger(c.seat) && c.seat >= 0 && c.seat < s.players.length, "座位无效");
  ensure(c.seq === s.seq[c.seat] + 1, "操作序号不连续");
  s.seq[c.seat] = c.seq;
  const isTeller = c.seat === s.storyteller;
  switch (c.type) {
    case "TELL": {
      ensure(s.phase === "TELL", "现在不是说书的时候");
      ensure(isTeller, "这一轮由别人说书");
      ensure(typeof c.card === "string", "请选一张牌");
      ensure(typeof c.clue === "string", "线索无效");
      const clue = c.clue.trim();
      ensure([...clue].length <= MAX_CLUE_LEN, `线索最多 ${MAX_CLUE_LEN} 个字`);
      ensure(s.mode === "voice" || clue.length > 0, "请写一句线索");
      takeFromHand(s, c.seat, [c.card]);
      s.storyCard = c.card;
      s.clue = clue;
      s.phase = "SUBMIT";
      break;
    }
    case "SUBMIT": {
      ensure(s.phase === "SUBMIT", "现在不能出牌");
      ensure(!isTeller, "说书人这一轮不用再出牌");
      ensure(!s.submitted[c.seat], "你已经交过牌了");
      const k = submitCount(s.players.length);
      ensure(Array.isArray(c.cards) && c.cards.length === k && c.cards.every((x) => typeof x === "string"), `请选 ${k} 张牌`);
      takeFromHand(s, c.seat, c.cards);
      s.submitted[c.seat] = [...c.cards];
      if (others(s).every((i) => s.submitted[i])) openTable(s);
      break;
    }
    case "VOTE": {
      ensure(s.phase === "VOTE", "现在不能投票");
      ensure(!isTeller, "说书人不投票");
      ensure(!s.voted[c.seat], "你已经投过票了");
      ensure(Number.isInteger(c.slot) && c.slot >= 0 && c.slot < s.table.length, "请选一张牌");
      ensure(s.table[c.slot].owner !== c.seat, "不能投自己交的牌");
      s.votes[c.seat] = c.slot;
      s.voted[c.seat] = true;
      if (others(s).every((i) => s.voted[i])) closeVoting(s);
      break;
    }
    case "NEXT": {
      ensure(s.phase === "REVEAL", "现在不能继续");
      if (!s.ready.includes(c.seat)) s.ready.push(c.seat);
      if (s.ready.length === s.players.length) nextRound(s);
      break;
    }
    default:
      throw Error("未知操作");
  }
  assertInvariantsHW(s);
  return s;
}

/** 超时（H4/H6）：说书超时本轮作废；出牌超时替没交的人随机交；投票超时当弃票；揭晓超时直接下一轮。 */
export function timeoutHW(prev: HWState): HWState {
  const s = structuredClone(prev);
  if (s.phase === "TELL") voidRound(s);
  else if (s.phase === "SUBMIT") {
    const k = submitCount(s.players.length);
    for (const i of others(s)) {
      if (s.submitted[i]) continue;
      const pick = shuffle(s, s.hands[i]).slice(0, k);
      takeFromHand(s, i, pick);
      s.submitted[i] = pick;
    }
    openTable(s);
  } else if (s.phase === "VOTE") {
    for (const i of others(s)) s.voted[i] = true;
    closeVoting(s);
  } else if (s.phase === "REVEAL") nextRound(s);
  assertInvariantsHW(s);
  return s;
}

export function assertInvariantsHW(s: HWState) {
  ensure(s.players.length >= MIN_PLAYERS && s.players.length <= MAX_PLAYERS, "人数异常");
  ensure(s.storyteller >= 0 && s.storyteller < s.players.length, "说书人异常");
  const all = [...s.deck, ...s.hands.flat(), ...s.discard, ...s.table.map((t) => t.card)];
  if (s.phase === "SUBMIT") all.push(s.storyCard!, ...s.submitted.flatMap((x) => x ?? []));
  ensure(all.length === s.total && new Set(all).size === s.total, "卡牌数量异常");
  ensure(s.phase !== "SUBMIT" || !!s.storyCard, "说书状态异常");
  ensure(s.phase !== "VOTE" || s.table.length === refillNeed(s), "牌桌状态异常");
  if (s.phase === "TELL") ensure(s.hands.every((h) => h.length === handSize(s.players.length)), "手牌数量异常");
}

/** 终局统计：说书得分、找到说书人的次数、骗到的票数。 */
export function statsHW(s: HWState) {
  const st = s.players.map(() => ({ asTeller: 0, tells: 0, found: 0, fooled: 0, riddles: 0 }));
  for (const l of s.log) {
    if (l.kind === "void") continue;
    st[l.storyteller].tells++;
    st[l.storyteller].asTeller += l.gains[l.storyteller];
    if (l.kind !== "some") st[l.storyteller].riddles++;
    const storySlot = l.table.findIndex((t) => t.owner === l.storyteller);
    l.votes.forEach((v, i) => {
      if (v === null) return;
      if (v === storySlot) st[i].found++;
      else st[l.table[v].owner].fooled++;
    });
  }
  return st;
}

/**
 * 发给某个座位的视图。隐私（方案第 3 节）：
 * 牌堆只给张数；手牌只给本人；说书人的牌、谁交了哪张、投了哪张在揭晓前只给本人；
 * 摊开的牌在 VOTE 阶段只给卡号和「哪些是我的」，不带归属。
 */
export function viewForHW(s: HWState, seat: number) {
  const voting = s.phase === "VOTE";
  return {
    mode: s.mode,
    phase: s.phase,
    players: s.players,
    target: s.target,
    round: s.round,
    storyteller: s.storyteller,
    submitCount: submitCount(s.players.length),
    deckCount: s.deck.length,
    hand: s.hands[seat] ?? [],
    clue: s.phase === "TELL" ? "" : s.clue,
    myStoryCard: seat === s.storyteller ? s.storyCard : null,
    mySubmitted: s.submitted[seat] ?? null,
    submitted: s.submitted.map((x, i) => i !== s.storyteller && !!x),
    table: voting ? s.table.map((t) => t.card) : [],
    mySlots: voting ? s.table.map((t, i) => (t.owner === seat ? i : -1)).filter((i) => i >= 0) : [],
    voted: s.voted,
    myVote: s.votes[seat] ?? null,
    score: s.score,
    ready: s.ready,
    log: s.log,
    last: s.phase === "REVEAL" || s.phase === "FINISHED" ? (s.log[s.log.length - 1] ?? null) : null,
    stats: statsHW(s),
    endReason: s.endReason ?? null,
  };
}
export type HWView = ReturnType<typeof viewForHW>;
