/**
 * 文字麻将 规则引擎（纯函数：不读时钟、不用 Math.random，随机数来自 seed）。
 * 规则依据：docs/word-mahjong/规则.md（v1.0 定稿）。
 * 胡牌不做自动判定：引擎只检查牌是否用对（14 张、白板填了字、箭头不在首位），
 * 句子/词语算不算数由其他玩家投票决定。
 */
import { CHAR_POOL, POOLS, POOL_NAME, POOL_HINT, SPOKEN_POOL, MIXED_POOL, type CharPoolId } from "./chars.ts";

export { CHAR_POOL, POOLS, POOL_NAME, POOL_HINT, SPOKEN_POOL, MIXED_POOL, type CharPoolId };

/** c=字牌 b=白板 a=左箭头 */
export type TileKind = "c" | "b" | "a";
export interface Tile { id: number; k: TileKind; ch: string }

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 4;
export const HAND = 13;
export const CHAR_TILES = 132;
export const BLANKS = 2;
export const ARROWS = 2;
export const MAX_COPIES = 4;
export const DECK_SIZE = CHAR_TILES + BLANKS + ARROWS;
/** 别人打出牌后，大家决定胡/吃/过的时间 */
export const CLAIM_MS = 6_000;
/** 弃牌胡喊出后，整理句子的时间 */
export const ARRANGE_MS = 120_000;
/** 投票时间：没投的算同意 */
export const VOTE_MS = 20_000;
/** 断句可用的标点（不占牌） */
export const PUNCT = ["，", "。", "！", "？", "、", "；", "：", "…"] as const;

export type Mode = "sentence" | "pairs";
export const MODE_NAME: Record<Mode, string> = { sentence: "一句话", pairs: "七小对" };

/** 提出胡牌时交给大家看的排列 */
export interface Declaration {
  mode: Mode;
  /** 14 张牌的 id，按摆放顺序；七小对每两张一个词 */
  order: number[];
  /** 白板 id → 当作的字 */
  fills: Record<string, string>;
  /** 一句话：每张牌后面的标点（"" 表示没有），长度 14；七小对忽略 */
  punct: string[];
}

export type Phase = "TURN" | "CLAIM" | "ARRANGE" | "VOTE" | "FINISHED";
export type ClaimResponse = "PASS" | "DRAW" | "CHI" | "HU";

export interface Player { name: string; hand: Tile[]; discards: Tile[] }

export type WMEvent =
  | { t: "DRAW"; who: number }
  | { t: "DISCARD"; who: number; tile: Tile }
  | { t: "CHI"; who: number; tile: Tile }
  | { t: "CALL"; who: number; from: number | null }
  | { t: "CANCEL"; who: number }
  | { t: "VOTED"; who: number; agree: number; reject: number; pass: boolean }
  | { t: "WIN"; who: number }
  | { t: "EXHAUST" };

export interface Vote {
  who: number;
  /** 自摸 null；弃牌胡为出牌人 */
  from: number | null;
  decl: Declaration;
  tiles: Tile[];
  /** 胡牌内容（每个元素一个字，标点另放） */
  chars: string[];
  text: string;
  votes: Record<string, boolean>;
}

export interface Result {
  kind: "win" | "exhaust";
  who: number | null;
  from: number | null;
  decl: Declaration | null;
  tiles: Tile[];
  text: string;
}

export interface WMState {
  phase: Phase;
  players: Player[];
  wall: Tile[];
  dealer: number;
  turn: number;
  /** 刚打出、等待处理的牌 */
  last: { by: number; tile: Tile } | null;
  claims: Record<string, ClaimResponse>;
  /** 正在整理弃牌胡的人 */
  arrange: { who: number; by: number; tile: Tile } | null;
  vote: Vote | null;
  /** 每人最近一次被否决的那手牌（排序后的 id），原样不能再提 */
  rejected: (string | null)[];
  result: Result | null;
  deadline: number | null;
  events: WMEvent[];
  eventNo: number;
}

export type Command = { actor: number | "server"; now: number } & (
  | { type: "DISCARD"; tile: number }
  | { type: "DECLARE"; decl: Declaration }
  | { type: "CLAIM"; response: ClaimResponse }
  | { type: "CANCEL" }
  | { type: "VOTE"; agree: boolean }
  | { type: "TIMEOUT" }
);

const fail = (msg: string): never => { throw new Error(msg); };

/** mulberry32：给定种子的确定性随机数 */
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

/** 配牌：常用字按字频加权抽 132 张（每字最多 4 张）+ 白板 2 + 左箭头 2，洗好返回 */
export function buildDeck(seed: number, pool: ReadonlyArray<readonly [string, number]> = CHAR_POOL): Tile[] {
  const rand = rng(seed);
  const counts = new Map<string, number>();
  let total = pool.reduce((a, [, w]) => a + w, 0);
  const chars: string[] = [];
  for (let n = 0; n < CHAR_TILES; n++) {
    let r = rand() * total;
    let pick = "";
    for (const [c, w] of pool) {
      if ((counts.get(c) ?? 0) >= MAX_COPIES) continue;
      r -= w;
      pick = c;
      if (r < 0) break;
    }
    if (!pick) fail("字池不够配牌");
    const k = (counts.get(pick) ?? 0) + 1;
    counts.set(pick, k);
    if (k === MAX_COPIES) total -= pool.find(([c]) => c === pick)![1];
    chars.push(pick);
  }
  const deck: Omit<Tile, "id">[] = [
    ...chars.map((ch) => ({ k: "c" as const, ch })),
    ...Array.from({ length: BLANKS }, () => ({ k: "b" as const, ch: "" })),
    ...Array.from({ length: ARROWS }, () => ({ k: "a" as const, ch: "" })),
  ];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck.map((t, id) => ({ id, ...t }));
}

export function createWM(names: string[], opts: { seed: number; dealer: number; pool?: CharPoolId }): WMState {
  if (names.length < MIN_PLAYERS || names.length > MAX_PLAYERS) fail(`文字麻将需要 ${MIN_PLAYERS}–${MAX_PLAYERS} 人。`);
  if (!(opts.dealer >= 0 && opts.dealer < names.length)) fail("庄家座位无效。");
  const wall = buildDeck(opts.seed, POOLS[opts.pool ?? "written"]);
  const players: Player[] = names.map((name) => ({ name, hand: [], discards: [] }));
  for (let r = 0; r < HAND; r++) for (let i = 0; i < names.length; i++) players[(opts.dealer + i) % names.length].hand.push(wall.shift()!);
  const s: WMState = {
    phase: "TURN", players, wall, dealer: opts.dealer, turn: opts.dealer, last: null, claims: {}, arrange: null, vote: null,
    rejected: names.map(() => null), result: null, deadline: null, events: [], eventNo: 0,
  };
  startTurn(s, opts.dealer);
  return s;
}

const clone = (s: WMState): WMState => structuredClone(s);
const push = (s: WMState, e: WMEvent) => {
  s.events.push(e);
  s.eventNo++;
  if (s.events.length > 40) s.events.splice(0, s.events.length - 40);
};
export const nextSeat = (s: { players: unknown[] }, seat: number) => (seat + 1) % s.players.length;
export const handKey = (ids: number[]) => [...ids].sort((a, b) => a - b).join(",");

/** 轮到某人：自动摸一张；牌堆空了就流局 */
function startTurn(s: WMState, seat: number) {
  s.last = null;
  s.claims = {};
  s.arrange = null;
  s.vote = null;
  s.deadline = null;
  if (!s.wall.length) {
    s.phase = "FINISHED";
    s.result = { kind: "exhaust", who: null, from: null, decl: null, tiles: [], text: "" };
    push(s, { t: "EXHAUST" });
    return;
  }
  s.players[seat].hand.push(s.wall.shift()!);
  s.turn = seat;
  s.phase = "TURN";
  push(s, { t: "DRAW", who: seat });
}

const isHan = (c: string) => /^\p{Script=Han}$/u.test(c);

/**
 * 检查胡牌排列是否用对了牌，并算出要给大家看的文字。
 * 只查硬规则：正好这 14 张、白板填一个汉字、箭头不在首位（七小对里箭头只能当词的第二个字）、标点合法。
 */
export function renderDeclaration(decl: Declaration, tiles: Tile[]): { chars: string[]; text: string } {
  if (!decl || (decl.mode !== "sentence" && decl.mode !== "pairs")) fail("请选择胡法。");
  if (!Array.isArray(decl.order) || decl.order.length !== HAND + 1) fail("胡牌要用 14 张牌。");
  const byId = new Map(tiles.map((t) => [t.id, t]));
  if (byId.size !== HAND + 1 || new Set(decl.order).size !== HAND + 1 || !decl.order.every((id) => byId.has(id))) fail("胡牌必须正好用你手上的 14 张牌。");
  const fills = decl.fills ?? {};
  const chars: string[] = [];
  decl.order.forEach((id, i) => {
    const t = byId.get(id)!;
    if (t.k === "c") chars.push(t.ch);
    else if (t.k === "b") {
      const f = String(fills[String(id)] ?? "").trim();
      if (!isHan(f)) fail("白板要填上一个汉字。");
      chars.push(f);
    } else {
      if (i === 0) fail("左箭头不能放在第一位。");
      if (decl.mode === "pairs" && i % 2 === 0) fail("七小对里左箭头只能放在词的第二个字。");
      chars.push(chars[i - 1]);
    }
  });
  if (decl.mode === "pairs") {
    const words = Array.from({ length: 7 }, (_, i) => chars[2 * i] + chars[2 * i + 1]);
    return { chars, text: words.join(" ") };
  }
  const punct = decl.punct ?? [];
  if (!Array.isArray(punct) || punct.length > HAND + 1) fail("标点无效。");
  for (const p of punct) if (p && !(PUNCT as readonly string[]).includes(p)) fail("标点无效。");
  return { chars, text: chars.map((c, i) => c + (punct[i] ?? "")).join("") };
}

function beginVote(s: WMState, who: number, from: number | null, decl: Declaration, tiles: Tile[], now: number) {
  const key = handKey(tiles.map((t) => t.id));
  if (s.rejected[who] === key) fail("这手牌刚被否决，换了牌才能再提。");
  const { chars, text } = renderDeclaration(decl, tiles);
  s.phase = "VOTE";
  s.vote = { who, from, decl: structuredClone(decl), tiles: decl.order.map((id) => tiles.find((t) => t.id === id)!), chars, text, votes: {} };
  s.arrange = null;
  s.deadline = now + VOTE_MS;
  push(s, { t: "CALL", who, from });
}

/** 弃牌后的回应是否已经齐了 */
function responders(s: WMState) {
  return s.players.map((_, i) => i).filter((i) => i !== s.last!.by);
}

function resolveClaims(s: WMState, now: number) {
  const last = s.last!;
  const n = s.players.length;
  for (let d = 1; d < n; d++) {
    const seat = (last.by + d) % n;
    if (s.claims[seat] === "HU") {
      s.phase = "ARRANGE";
      s.arrange = { who: seat, by: last.by, tile: last.tile };
      s.claims = {};
      s.deadline = now + ARRANGE_MS;
      push(s, { t: "CALL", who: seat, from: last.by });
      return;
    }
  }
  const next = nextSeat(s, last.by);
  if (s.claims[next] === "CHI") {
    const pile = s.players[last.by].discards;
    pile.splice(pile.findIndex((t) => t.id === last.tile.id), 1);
    s.players[next].hand.push(last.tile);
    s.last = null;
    s.claims = {};
    s.turn = next;
    s.phase = "TURN";
    s.deadline = null;
    push(s, { t: "CHI", who: next, tile: last.tile });
    return;
  }
  startTurn(s, next);
}

function finishVote(s: WMState, now: number) {
  const v = s.vote!;
  let agree = 0;
  let reject = 0;
  s.players.forEach((_, i) => {
    if (i === v.who) return;
    if (v.votes[i] === false) reject++;
    else agree++;
  });
  const pass = agree >= reject;
  push(s, { t: "VOTED", who: v.who, agree, reject, pass });
  if (pass) {
    if (v.from !== null) {
      const pile = s.players[v.from].discards;
      const tile = v.tiles.find((t) => !s.players[v.who].hand.some((h) => h.id === t.id))!;
      pile.splice(pile.findIndex((t) => t.id === tile.id), 1);
      s.players[v.who].hand.push(tile);
    }
    s.phase = "FINISHED";
    s.result = { kind: "win", who: v.who, from: v.from, decl: v.decl, tiles: v.tiles, text: v.text };
    s.vote = null;
    s.deadline = null;
    push(s, { t: "WIN", who: v.who });
    return;
  }
  s.rejected[v.who] = handKey(v.tiles.map((t) => t.id));
  if (v.from === null) {
    // 自摸被否：照常打出一张
    s.phase = "TURN";
    s.turn = v.who;
    s.vote = null;
    s.deadline = null;
  } else {
    // 弃牌胡被否：那张牌留在弃牌区，出牌人的下家照常摸牌
    startTurn(s, nextSeat(s, v.from));
  }
  void now;
}

export function reduceWM(prev: WMState, cmd: Command): WMState {
  if (prev.phase === "FINISHED") fail("本局已经结束。");
  const s = clone(prev);
  const now = cmd.now;
  if (cmd.type === "TIMEOUT") {
    if (cmd.actor !== "server") fail("操作无效。");
    if (s.deadline === null || now < s.deadline) fail("还没到时间。");
    if (s.phase === "CLAIM") {
      const next = nextSeat(s, s.last!.by);
      for (const i of responders(s)) s.claims[i] ??= i === next ? "DRAW" : "PASS";
      resolveClaims(s, now);
    } else if (s.phase === "ARRANGE") {
      push(s, { t: "CANCEL", who: s.arrange!.who });
      startTurn(s, nextSeat(s, s.arrange!.by));
    } else if (s.phase === "VOTE") finishVote(s, now);
    return s;
  }
  const me = cmd.actor;
  if (typeof me !== "number" || !(me >= 0 && me < s.players.length)) fail("座位无效。");
  const hand = s.players[me as number].hand;
  switch (cmd.type) {
    case "DISCARD": {
      if (s.phase !== "TURN" || s.turn !== me) fail("还没轮到你出牌。");
      const at = hand.findIndex((t) => t.id === cmd.tile);
      if (at < 0) fail("你手上没有这张牌。");
      const [tile] = hand.splice(at, 1);
      s.players[me as number].discards.push(tile);
      s.last = { by: me as number, tile };
      s.claims = {};
      s.phase = "CLAIM";
      s.deadline = now + CLAIM_MS;
      push(s, { t: "DISCARD", who: me as number, tile });
      return s;
    }
    case "DECLARE": {
      if (s.phase === "TURN") {
        if (s.turn !== me) fail("还没轮到你。");
        beginVote(s, me as number, null, cmd.decl, hand, now);
        return s;
      }
      if (s.phase === "ARRANGE") {
        if (s.arrange!.who !== me) fail("现在不是你胡牌。");
        beginVote(s, me as number, s.arrange!.by, cmd.decl, [...hand, s.arrange!.tile], now);
        return s;
      }
      return fail("现在不能胡牌。");
    }
    case "CLAIM": {
      if (s.phase !== "CLAIM") fail("现在没有可以吃或胡的牌。");
      const last = s.last!;
      if (me === last.by) fail("不能吃或胡自己打出的牌。");
      if (s.claims[me as number]) fail("你已经选过了。");
      const next = nextSeat(s, last.by);
      const r = cmd.response;
      if (r === "CHI" || r === "DRAW") { if (me !== next) fail("只有下家可以吃牌。"); }
      else if (r === "PASS") { if (me === next) fail("请选择吃牌或摸牌。"); }
      else if (r !== "HU") fail("操作无效。");
      if (r === "HU" && s.rejected[me as number] === handKey([...hand, last.tile].map((t) => t.id))) fail("这手牌刚被否决，换了牌才能再提。");
      s.claims[me as number] = r;
      // 胡优先：有人喊胡且离出牌人最近的人都已表态时就能结算；否则等大家都回应
      if (responders(s).every((i) => s.claims[i])) resolveClaims(s, now);
      return s;
    }
    case "CANCEL": {
      if (s.phase !== "ARRANGE" || s.arrange!.who !== me) fail("现在不能取消。");
      push(s, { t: "CANCEL", who: me as number });
      startTurn(s, nextSeat(s, s.arrange!.by));
      return s;
    }
    case "VOTE": {
      if (s.phase !== "VOTE") fail("现在没有在投票。");
      if (s.vote!.who === me) fail("提出胡牌的人不投票。");
      if (s.vote!.votes[me as number] !== undefined) fail("你已经投过了。");
      s.vote!.votes[me as number] = !!cmd.agree;
      if (s.players.every((_, i) => i === s.vote!.who || s.vote!.votes[i] !== undefined)) finishVote(s, now);
      return s;
    }
  }
  return fail("操作无效。");
}

/** 人机：打一张（优先打出重复最多的字，没有就随便打） */
export function botDiscard(s: WMState, seat: number, pick: (n: number) => number): number {
  const hand = s.players[seat].hand;
  const count = new Map<string, number>();
  for (const t of hand) if (t.k === "c") count.set(t.ch, (count.get(t.ch) ?? 0) + 1);
  const dup = hand.filter((t) => t.k === "c" && (count.get(t.ch) ?? 0) > 2);
  const pool = dup.length ? dup : hand.filter((t) => t.k === "c");
  const list = pool.length ? pool : hand;
  return list[pick(list.length)].id;
}

export interface WMView {
  phase: Phase;
  me: number;
  players: { name: string; count: number; discards: Tile[] }[];
  hand: Tile[];
  wall: number;
  dealer: number;
  turn: number;
  last: { by: number; tile: Tile } | null;
  /** 只告诉大家谁已经表态；自己的选择单独给 */
  claimed: number[];
  myClaim: ClaimResponse | null;
  arrange: { who: number; by: number; tile: Tile } | null;
  vote: (Omit<Vote, "votes"> & { voted: number[]; myVote: boolean | null }) | null;
  myRejected: string | null;
  result: Result | null;
  /** 本局结束后公开所有人的最后一手（结束前为 null） */
  hands: Tile[][] | null;
  deadline: number | null;
  events: WMEvent[];
  eventNo: number;
}

/** 给某个座位看的画面：别人的手牌和牌堆都不发（本局结束后公开所有人的手牌）；投票中不公开谁投了什么 */
export function viewForWM(s: WMState, seat: number): WMView {
  return {
    phase: s.phase,
    me: seat,
    players: s.players.map((p) => ({ name: p.name, count: p.hand.length, discards: p.discards })),
    hand: seat >= 0 ? s.players[seat].hand : [],
    wall: s.wall.length,
    dealer: s.dealer,
    turn: s.turn,
    last: s.last,
    claimed: Object.keys(s.claims).map(Number),
    myClaim: seat >= 0 ? (s.claims[seat] ?? null) : null,
    arrange: s.arrange,
    vote: s.vote && (() => {
      const { votes, ...rest } = s.vote!;
      return { ...rest, voted: Object.keys(votes).map(Number), myVote: seat >= 0 && votes[seat] !== undefined ? votes[seat] : null };
    })(),
    myRejected: seat >= 0 ? s.rejected[seat] : null,
    result: s.result,
    hands: s.phase === "FINISHED" ? s.players.map((p) => p.hand) : null,
    deadline: s.deadline,
    events: s.events,
    eventNo: s.eventNo,
  };
}

/** 下一局的庄家：有人胡就由胡的人坐庄；流局庄家不变 */
export function nextDealer(s: WMState): number {
  if (s.phase !== "FINISHED") fail("本局还没结束。");
  return s.result?.kind === "win" && s.result.who !== null ? s.result.who : s.dealer;
}
