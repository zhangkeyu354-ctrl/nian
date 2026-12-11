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
export const MAX_PLAYERS = 12;
export const HAND_SIZE = 6;
/**
 * 玩法（官方规则，见 docs/hua-wu-yu/官方模式.md）：
 * classic 经典 3–8 人；double 双票 3–12 人；party 派对 6–12 人；teams 组队 8/10/12 人。
 */
export type HWVariant = "classic" | "double" | "party" | "teams";
export const VARIANTS: { id: HWVariant; name: string; counts: number[] }[] = [
  { id: "classic", name: "经典", counts: [3, 4, 5, 6, 7, 8] },
  { id: "double", name: "双票", counts: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
  { id: "party", name: "派对", counts: [6, 7, 8, 9, 10, 11, 12] },
  { id: "teams", name: "组队", counts: [8, 10, 12] },
];
export const variantAllows = (v: HWVariant, n: number) => !!VARIANTS.find((x) => x.id === v)?.counts.includes(n);
export const isVariant = (v: unknown): v is HWVariant => VARIANTS.some((x) => x.id === v);
/** 手牌数：派对、组队 4 张；其余官方规则 3 人局每人 7 张（每轮交 2 张、补 2 张），其余 6 张。 */
export const handSize = (n: number, variant: HWVariant = "classic") => (variant === "party" || variant === "teams" ? 4 : n === 3 ? 7 : HAND_SIZE);
/** 组队：队友坐对面（座位 i 与 i + n/2 一队） */
export const teamOf = (n: number, seat: number) => seat % (n / 2);
export const partnerOf = (n: number, seat: number) => (seat + n / 2) % n;
export const MAX_CLUE_LEN = 30;
export const TARGETS = [20, 30, 40] as const;
export const DEFAULT_TARGET = 30;
/** 3 人局每人交 2 张，桌上才有 5 张可选（H2） */
export const submitCount = (n: number, variant: HWVariant = "classic") => (n === 3 && (variant === "classic" || variant === "double") ? 2 : 1);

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
  /** 双票模式的第二票 */
  votes2?: (number | null)[];
  /** 派对模式说书人下的陷阱 */
  trap?: number | null;
  gains: number[];
  /** all：全员找到；none：没人找到；some：有人找到；party：派对模式；void：说书人超时作废 */
  kind: "all" | "none" | "some" | "party" | "void";
}
export interface HWState {
  seed: number;
  rng: number;
  mode: HWMode;
  variant: HWVariant;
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
  /** 双票模式第二票 */
  votes2: (number | null)[];
  /** 派对模式：说书人暗中下的陷阱 */
  trap: number | null;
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
  | { type: "TELL"; seat: number; seq: number; card?: string; clue: string }
  | { type: "SUBMIT"; seat: number; seq: number; cards: string[] }
  | { type: "VOTE"; seat: number; seq: number; slot: number; slot2?: number }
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
const seats = (s: HWState) => s.players.map((_, i) => i);
const hs = (s: HWState) => handSize(s.players.length, s.variant);
const sc = (s: HWState) => submitCount(s.players.length, s.variant);
/** 一轮摊开几张牌 */
const refillNeed = (s: HWState) =>
  s.variant === "party" ? s.players.length : s.variant === "teams" ? s.players.length / 2 + 1 : 1 + (s.players.length - 1) * sc(s);
/** 组队：说书人那队之外的队伍号 */
const otherTeams = (s: HWState) => {
  const n = s.players.length;
  return Array.from({ length: n / 2 }, (_, t) => t).filter((t) => t !== teamOf(n, s.storyteller));
};
/** 这一轮谁可以交牌（组队里每队任一人，交了的人定下来） */
export function canSubmit(s: HWState, seat: number) {
  if (s.phase !== "SUBMIT" || s.submitted[seat]) return false;
  const n = s.players.length;
  if (s.variant === "party") return true;
  if (seat === s.storyteller) return false;
  if (s.variant === "teams") return !s.submitted[partnerOf(n, seat)];
  return true;
}
function submitDone(s: HWState) {
  const n = s.players.length;
  if (s.variant === "party") return seats(s).every((i) => s.submitted[i]);
  if (s.variant === "teams") {
    if (!s.submitted[partnerOf(n, s.storyteller)]) return false;
    return otherTeams(s).every((t) => s.submitted[t] || s.submitted[t + n / 2]);
  }
  return others(s).every((i) => s.submitted[i]);
}
/** 这一轮投票的人 */
export function votersOf(s: Pick<HWState, "players" | "variant" | "storyteller" | "submitted">) {
  const n = s.players.length;
  if (s.variant === "party") return s.players.map((_, i) => i);
  if (s.variant === "teams") {
    const st = teamOf(n, s.storyteller);
    return s.players.map((_, i) => i).filter((i) => teamOf(n, i) !== st && !s.submitted[i]);
  }
  return s.players.map((_, i) => i).filter((i) => i !== s.storyteller);
}

/**
 * 开局。pool 为可用卡（默认全部）；avoid 里的卡（本房间出过的、在场玩家见过的）排到牌堆最后。
 * 牌堆不够每人 6 张加一轮补牌时报错。
 */
export function createHW(names: string[], opts: { seed: number; mode?: HWMode; variant?: HWVariant; target?: number; pool?: string[]; avoid?: string[] }): HWState {
  const variant = opts.variant ?? "classic";
  ensure(isVariant(variant), "玩法无效");
  ensure(variantAllows(variant, names.length), `${VARIANTS.find((v) => v.id === variant)!.name}模式不能 ${names.length} 人玩`);
  const target = opts.target ?? DEFAULT_TARGET;
  ensure((TARGETS as readonly number[]).includes(target), "终局分数只能是 20、30 或 40");
  const pool = [...new Set(opts.pool ?? CARDS.map((c) => c.id))];
  ensure(pool.every((id) => CARD_BY_ID.has(id)), "卡牌不存在");
  const s: HWState = {
    seed: opts.seed,
    rng: opts.seed >>> 0,
    mode: opts.mode === "voice" ? "voice" : "text",
    variant,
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
    votes2: names.map(() => null),
    trap: null,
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
  ensure(s.deck.length >= names.length * hs(s) + refillNeed(s), "卡牌数量不够开局");
  for (let k = 0; k < hs(s); k++) for (let i = 0; i < names.length; i++) draw(s, i);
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
  const slots: HWSlot[] = s.storyCard ? [{ card: s.storyCard, owner: s.storyteller }] : [];
  for (const i of seats(s)) for (const card of s.submitted[i] ?? []) slots.push({ card, owner: i });
  s.table = shuffle(s, slots);
  s.votes = s.players.map(() => null);
  s.votes2 = s.players.map(() => null);
  s.trap = null;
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

/**
 * 双票（Odyssey）：按票数算——全部票都在说书人牌上：说书人 0、其他人 +4；一票都没有：说书人 0、其他人 +2；
 * 否则说书人 +3，每张投中说书人的票 +3。非说书人的牌每得 1 票，主人 +1。
 */
export function scoreDouble(n: number, storyteller: number, table: HWSlot[], votes: (number | null)[], votes2: (number | null)[]) {
  const gains = Array.from({ length: n }, () => 0);
  const storySlot = table.findIndex((t) => t.owner === storyteller);
  const voters = Array.from({ length: n }, (_, i) => i).filter((i) => i !== storyteller);
  const cast = voters.flatMap((i) => [votes[i], votes2[i]].filter((v): v is number => v !== null).map((v) => ({ i, v })));
  const hits = cast.filter((x) => x.v === storySlot);
  const kind: HWRound["kind"] = cast.length > 0 && hits.length === cast.length ? "all" : hits.length === 0 ? "none" : "some";
  if (kind === "all") for (const i of voters) gains[i] += 4;
  else if (kind === "none") for (const i of voters) gains[i] += 2;
  else {
    gains[storyteller] += 3;
    for (const h of hits) gains[h.i] += 3;
  }
  for (const { i, v } of cast) {
    const owner = table[v].owner;
    if (owner !== storyteller && owner !== i) gains[owner] += 1;
  }
  return { gains, kind };
}

/**
 * 派对（Dixit Party）：每人投给自己觉得最多人会选的牌；投中陷阱的人 0 分；
 * 一张牌只有自己一人投，0 分；其他人得「自己投的那张牌的票数」。
 */
export function scoreParty(n: number, table: HWSlot[], votes: (number | null)[], trap: number | null) {
  const gains = Array.from({ length: n }, () => 0);
  const count = table.map((_, k) => votes.filter((v) => v === k).length);
  for (let i = 0; i < n; i++) {
    const v = votes[i];
    if (v === null || v === trap || count[v] < 2) continue;
    gains[i] = count[v];
  }
  return { gains, kind: "party" as HWRound["kind"] };
}

/**
 * 组队（Dixit for Teams）：分数记到队伍（两名队友同分）。全中或全不中：说书人队 0，其他队各 +2；
 * 否则说书人队 +3，投中的队 +3。每张非说书人的牌每得 1 票，交牌那队 +1。
 */
export function scoreTeams(n: number, storyteller: number, table: HWSlot[], votes: (number | null)[], voters: number[]) {
  const half = n / 2;
  const team = Array.from({ length: half }, () => 0);
  const st = teamOf(n, storyteller);
  const storySlot = table.findIndex((t) => t.owner === storyteller);
  const found = voters.filter((i) => votes[i] === storySlot);
  const kind: HWRound["kind"] = found.length === voters.length ? "all" : found.length === 0 ? "none" : "some";
  if (kind === "some") {
    team[st] += 3;
    for (const i of found) team[teamOf(n, i)] += 3;
  } else for (let t = 0; t < half; t++) if (t !== st) team[t] += 2;
  for (const i of voters) {
    const v = votes[i];
    if (v === null) continue;
    const owner = table[v].owner;
    if (owner !== storyteller) team[teamOf(n, owner)] += 1;
  }
  return { gains: Array.from({ length: n }, (_, i) => team[teamOf(n, i)]), kind };
}

function closeVoting(s: HWState) {
  const n = s.players.length;
  const { gains, kind } =
    s.variant === "double" ? scoreDouble(n, s.storyteller, s.table, s.votes, s.votes2)
    : s.variant === "party" ? scoreParty(n, s.table, s.votes, s.trap)
    : s.variant === "teams" ? scoreTeams(n, s.storyteller, s.table, s.votes, votersOf(s))
    : scoreRound(n, s.storyteller, s.table, s.votes);
  gains.forEach((g, i) => (s.score[i] += g));
  s.log.push({
    storyteller: s.storyteller, clue: s.clue, table: structuredClone(s.table), votes: [...s.votes], gains, kind,
    ...(s.variant === "double" ? { votes2: [...s.votes2] } : {}),
    ...(s.variant === "party" ? { trap: s.trap } : {}),
  });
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
  s.votes2 = s.players.map(() => null);
  s.trap = null;
  s.voted = s.players.map(() => false);
  s.clue = "";
  s.ready = [];
  if (s.score.some((x) => x >= s.target)) {
    s.phase = "FINISHED";
    s.endReason = "score";
    return;
  }
  const need = s.hands.reduce((sum, h) => sum + (hs(s) - h.length), 0);
  // 牌堆补不满所有人，或补完后下一轮就无牌可补：本局结束
  if (s.deck.length < need) {
    s.phase = "FINISHED";
    s.endReason = "deck";
    return;
  }
  for (let i = 0; i < s.players.length; i++) while (s.hands[i].length < hs(s)) draw(s, i);
  // 派对：补满后所有人把手牌传给左手边（下一个座位）
  if (s.variant === "party") s.hands = s.hands.map((_, i) => s.hands[(i - 1 + s.players.length) % s.players.length]);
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
      ensure(typeof c.clue === "string", "线索无效");
      const clue = c.clue.trim();
      ensure([...clue].length <= MAX_CLUE_LEN, `线索最多 ${MAX_CLUE_LEN} 个字`);
      ensure(s.mode === "voice" || clue.length > 0, "请写一句线索");
      if (s.variant === "party") {
        // 派对：说书人先说线索、不出牌，之后和大家一起交牌
        s.storyCard = null;
      } else {
        ensure(typeof c.card === "string", "请选一张牌");
        takeFromHand(s, c.seat, [c.card]);
        s.storyCard = c.card;
      }
      s.clue = clue;
      s.phase = "SUBMIT";
      break;
    }
    case "SUBMIT": {
      ensure(s.phase === "SUBMIT", "现在不能出牌");
      ensure(s.variant === "party" || !isTeller, "说书人这一轮不用再出牌");
      ensure(!s.submitted[c.seat], "你已经交过牌了");
      if (s.variant === "teams") {
        const n = s.players.length;
        ensure(teamOf(n, c.seat) !== teamOf(n, s.storyteller) || c.seat === partnerOf(n, s.storyteller), "说书人这一轮不用再出牌");
        ensure(!s.submitted[partnerOf(n, c.seat)], "队友已经交过牌了，你负责投票");
      }
      const k = sc(s);
      ensure(Array.isArray(c.cards) && c.cards.length === k && c.cards.every((x) => typeof x === "string"), `请选 ${k} 张牌`);
      takeFromHand(s, c.seat, c.cards);
      s.submitted[c.seat] = [...c.cards];
      if (submitDone(s)) openTable(s);
      break;
    }
    case "VOTE": {
      ensure(s.phase === "VOTE", "现在不能投票");
      const voters = votersOf(s);
      if (!voters.includes(c.seat)) {
        if (isTeller) throw Error("说书人不投票");
        throw Error(s.variant === "teams" ? (teamOf(s.players.length, c.seat) === teamOf(s.players.length, s.storyteller) ? "说书人那队这一轮不投票" : "你交了牌，由队友投票") : "你这一轮不投票");
      }
      ensure(!s.voted[c.seat], "你已经投过票了");
      const okSlot = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) < s.table.length;
      ensure(okSlot(c.slot), "请选一张牌");
      const n = s.players.length;
      const own = (k: number) => s.table[k].owner === c.seat || (s.variant === "teams" && teamOf(n, s.table[k].owner) === teamOf(n, c.seat));
      if (s.variant !== "party") ensure(!own(c.slot), s.variant === "teams" ? "不能投自己队交的牌" : "不能投自己交的牌");
      if (s.variant === "double") {
        ensure(okSlot(c.slot2), "双票模式要投两票（可以投同一张）");
        ensure(!own(c.slot2), "不能投自己交的牌");
        s.votes2[c.seat] = c.slot2;
      }
      if (s.variant === "party" && isTeller) {
        ensure(okSlot(c.slot2), "请再选一张牌下陷阱");
        s.trap = c.slot2;
      }
      s.votes[c.seat] = c.slot;
      s.voted[c.seat] = true;
      if (voters.every((i) => s.voted[i])) closeVoting(s);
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
    const k = sc(s);
    const n = s.players.length;
    let must: number[];
    if (s.variant === "teams") {
      must = [];
      if (!s.submitted[partnerOf(n, s.storyteller)]) must.push(partnerOf(n, s.storyteller));
      for (const t of otherTeams(s)) if (!s.submitted[t] && !s.submitted[t + n / 2]) must.push(rand(s) < 0.5 ? t : t + n / 2);
    } else must = (s.variant === "party" ? seats(s) : others(s)).filter((i) => !s.submitted[i]);
    for (const i of must) {
      if (s.submitted[i]) continue;
      const pick = shuffle(s, s.hands[i]).slice(0, k);
      takeFromHand(s, i, pick);
      s.submitted[i] = pick;
    }
    openTable(s);
  } else if (s.phase === "VOTE") {
    for (const i of votersOf(s)) s.voted[i] = true;
    closeVoting(s);
  } else if (s.phase === "REVEAL") nextRound(s);
  assertInvariantsHW(s);
  return s;
}

export function assertInvariantsHW(s: HWState) {
  ensure(s.players.length >= MIN_PLAYERS && s.players.length <= MAX_PLAYERS, "人数异常");
  ensure(s.storyteller >= 0 && s.storyteller < s.players.length, "说书人异常");
  const all = [...s.deck, ...s.hands.flat(), ...s.discard, ...s.table.map((t) => t.card)];
  if (s.phase === "SUBMIT") all.push(...(s.storyCard ? [s.storyCard] : []), ...s.submitted.flatMap((x) => x ?? []));
  ensure(all.length === s.total && new Set(all).size === s.total, "卡牌数量异常");
  ensure(s.phase !== "SUBMIT" || s.variant === "party" || !!s.storyCard, "说书状态异常");
  ensure(s.phase !== "VOTE" || s.table.length === refillNeed(s), "牌桌状态异常");
  if (s.phase === "TELL") ensure(s.hands.every((h) => h.length === hs(s)), "手牌数量异常");
}

/** 终局统计：说书得分、找到说书人的次数、骗到的票数。 */
export function statsHW(s: HWState) {
  const st = s.players.map(() => ({ asTeller: 0, tells: 0, found: 0, fooled: 0, riddles: 0 }));
  for (const l of s.log) {
    if (l.kind === "void") continue;
    if (l.kind === "party") {
      st[l.storyteller].tells++;
      continue;
    }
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
  const n = s.players.length;
  return {
    mode: s.mode,
    variant: s.variant,
    /** 组队：我的队友座位 */
    partner: s.variant === "teams" ? partnerOf(n, seat) : null,
    canSubmit: canSubmit(s, seat),
    voters: voting ? votersOf(s) : [],
    myTrap: voting && seat === s.storyteller ? s.trap : null,
    myVote2: s.votes2[seat] ?? null,
    phase: s.phase,
    players: s.players,
    target: s.target,
    round: s.round,
    storyteller: s.storyteller,
    submitCount: sc(s),
    deckCount: s.deck.length,
    hand: s.hands[seat] ?? [],
    clue: s.phase === "TELL" ? "" : s.clue,
    myStoryCard: seat === s.storyteller ? s.storyCard : null,
    mySubmitted: s.submitted[seat] ?? null,
    submitted: s.submitted.map((x) => !!x),
    table: voting ? s.table.map((t) => t.card) : [],
    mySlots: voting ? s.table.map((t, i) => (t.owner === seat || (s.variant === "teams" && teamOf(n, t.owner) === teamOf(n, seat)) ? i : -1)).filter((i) => i >= 0) : [],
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
