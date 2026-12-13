/**
 * 文字麻将 规则引擎（纯函数：不读时钟、不用 Math.random，随机数来自 seed）。
 * 规则依据：docs/word-mahjong/规则.md（v1.0 定稿）。
 * 胡牌不做自动判定：引擎只检查牌是否用对（14 张、白板填了字、箭头不在首位），
 * 句子/词语算不算数由其他玩家投票决定。
 */
import { CHAR_POOL, POOLS, POOL_NAME, POOL_HINT, SPOKEN_POOL, MIXED_POOL, type CharPoolId } from "./chars.ts";
import { BASE_WORDS, SPOKEN_WORDS } from "./words.ts";
export { BASE_WORDS };
import { MAX_PACKS, OLD_PACK_IDS, PACK_IDS, PACK_MERGED, PACK_STATUS, PACK_TILES, PACKS, PACKS_V2, PACKS_V3, type OldPackId, type PackId } from "./packs.ts";
export { MAX_PACKS, PACK_IDS, PACK_STATUS, PACK_TILES, PACKS, type PackId };

export { CHAR_POOL, POOLS, POOL_NAME, POOL_HINT, SPOKEN_POOL, MIXED_POOL, type CharPoolId };

/** c=字牌 b=白板 a=左箭头 */
export type TileKind = "c" | "b" | "a";
export interface Tile { id: number; k: TileKind; ch: string }

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;
export const HAND = 13;
export const CHAR_TILES = 132;
export const BLANKS = 2;
export const ARROWS = 2;
export const MAX_COPIES = 4;
export const DECK_SIZE = CHAR_TILES + BLANKS + ARROWS;

/**
 * 牌库规格随人数变化（2026-12-12，用户要求最多 8 人）：4 人以下一副 136 张不变；
 * 每多 1 人加 34 张（保证每人仍能摸约 21 轮），骨架字、每字上限、主题字、白板和箭头按比例加。
 */
export interface DeckSpec { size: number; specials: number; skeleton: number; maxCopies: number; packTiles: number }
export function deckSpec(players = 4): DeckSpec {
  const size = Math.max(DECK_SIZE, 34 * players);
  const f = size / DECK_SIZE;
  return { size, specials: Math.ceil(size / 68), skeleton: Math.round(3 * f), maxCopies: Math.round(4 * f), packTiles: Math.round(16 * f) };
}
/** 一局最多胡几个人：4 人以下 1 个，之后每多 1 人多 1 个（胡了的人离场，其余人接着打） */
export const huLimit = (players: number, multi = true) => (multi ? Math.max(1, players - 3) : 1);
/** 每种胡法的分数（点炮的人赔这么多；自摸翻倍，还在场的每人都赔） */
export const MODE_POINTS: Record<"sentence" | "pairs" | "words32", number> = { sentence: 2, pairs: 1, words32: 1 };
/** 别人打出牌后，大家决定胡/吃/过的时间 */
export const CLAIM_MS = 20_000;
/** 弃牌胡喊出后，整理句子的时间 */
export const ARRANGE_MS = 120_000;
/** 投票时间：没投的算同意 */
export const VOTE_MS = 20_000;
/** 断句可用的标点（不占牌） */
export const PUNCT = ["，", "。", "！", "？", "、", "；", "：", "…"] as const;

export type Mode = "sentence" | "pairs" | "words32";
export const MODES: readonly Mode[] = ["sentence", "pairs", "words32"];
export const MODE_NAME: Record<Mode, string> = { sentence: "一句话", pairs: "七小对", words32: "三二胡" };
export const MODE_HINT: Record<Mode, string> = { sentence: "14 字连成一句话", pairs: "7 个两字词", words32: "4 个三字词＋1 个两字词" };
/** 每种胡法的分词：一句话不分词 */
export const MODE_GROUPS: Record<Mode, number[] | null> = { sentence: null, pairs: [2, 2, 2, 2, 2, 2, 2], words32: [3, 3, 3, 3, 2] };
/** 每个位置是不是一个词的开头 */
export function wordStarts(mode: Mode): boolean[] {
  const g = MODE_GROUPS[mode];
  const out = Array(HAND + 1).fill(false);
  if (!g) { out[0] = true; return out; }
  let i = 0;
  for (const n of g) { out[i] = true; i += n; }
  return out;
}

/** 房间设置 */
export type ChiRule = "next" | "all";
export interface WMRules {
  pool: CharPoolId;
  /** next=只有下家能吃；all=谁都能吃 */
  chi: ChiRule;
  /** 加入白板、左箭头 */
  specials: boolean;
  /** 允许的胡法（至少一种） */
  modes: Mode[];
  /** 主题字库（第 2 版配牌才生效），最多 MAX_PACKS 个 */
  packs: PackId[];
  /** 多人胡：true=5 人以上能胡 n-3 个（默认）；false=一局只胡一个人 */
  multiHu: boolean;
  /** 配牌版本：缺省=第 1 版（旧存档重放用），2=基础牌库（骨架字＋两字词）＋主题字库，3=换掉难搭配字的词表。只在开局快照里出现 */
  deck?: 2 | 3 | 4;
}
/** 新开的局用的配牌版本 */
export const DECK_VERSION = 4 as const;
/**
 * 第 4 版（2026-12-14）加的「连接字」：两字词里几乎抽不到、造句又最常用的字，每副各放约 1 张（按人数放大）。
 */
export const GLUE = "也都和吗呢吧啊把被给让就很太还又";
export const DEFAULT_RULES: WMRules = { pool: "spoken", chi: "next", specials: true, modes: ["sentence", "pairs", "words32"], packs: [], multiHu: true };
export const CHI_NAME: Record<ChiRule, string> = { next: "只吃上家", all: "谁的都能吃" };
/** 规范化设置（旧房间、坏数据都按默认补齐） */
export function normalizeRules(r: Partial<WMRules> | null | undefined): WMRules {
  const pool = r?.pool && ["spoken", "written", "mixed"].includes(r.pool) ? r.pool : DEFAULT_RULES.pool;
  const chi = r?.chi === "all" ? "all" : "next";
  const specials = r?.specials === false ? false : true;
  const modes = MODES.filter((m) => Array.isArray(r?.modes) && r!.modes.includes(m));
  const raw: string[] = Array.isArray(r?.packs) ? r!.packs : [];
  const old = r?.deck === 2 || r?.deck === 3;
  // 旧存档按旧主题原样重放；新房间把已合并的旧主题（情绪）换成新主题
  const packs = (old
    ? OLD_PACK_IDS.filter((p) => raw.includes(p))
    : PACK_IDS.filter((p) => raw.includes(p) || raw.some((x) => PACK_MERGED[x] === p))).slice(0, MAX_PACKS) as PackId[];
  return { pool, chi, specials, modes: modes.length ? modes : [...DEFAULT_RULES.modes], packs, multiHu: r?.multiHu === false ? false : true, ...(r?.deck === 2 || r?.deck === 3 || r?.deck === 4 ? { deck: r.deck } : {}) };
}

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
  | { t: "WIN"; who: number; points?: number; more?: boolean }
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

/** 一次胡牌：pay[i] 是这次每个座位的得失分 */
export interface Hu {
  who: number;
  from: number | null;
  decl: Declaration;
  tiles: Tile[];
  text: string;
  points: number;
  pay: number[];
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
  rules: WMRules;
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
  /** 本局已经胡了的人（按先后），胡了就离场 */
  hus: Hu[];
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
export function buildDeck(seed: number, pool: ReadonlyArray<readonly [string, number]> = CHAR_POOL, specials = true): Tile[] {
  const charTiles = specials ? CHAR_TILES : DECK_SIZE;
  const rand = rng(seed);
  const counts = new Map<string, number>();
  let total = pool.reduce((a, [, w]) => a + w, 0);
  const chars: string[] = [];
  for (let n = 0; n < charTiles; n++) {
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
    ...Array.from({ length: specials ? BLANKS : 0 }, () => ({ k: "b" as const, ch: "" })),
    ...Array.from({ length: specials ? ARROWS : 0 }, () => ({ k: "a" as const, ch: "" })),
  ];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck.map((t, id) => ({ id, ...t }));
}

/** 第 2 版配牌的骨架字：每局固定各 3 张，负责把字串成句子 */
export const SKELETON = "我你他的了是不有在这一个人大好说去来要们";
export const SKELETON_COPIES = 3;

/** 第 2 版配牌：骨架字各 3 张；每个主题字库约 PACK_TILES 张（整词放入）；其余按常用两字词成对放入（保证字能互相搭上）。每字最多 4 张 */
export function buildDeck2(seed: number, packs: readonly PackId[] = [], specials = true, version: 2 | 3 | 4 = DECK_VERSION, players = 4): Tile[] {
  const baseWords = version === 2 ? SPOKEN_WORDS : BASE_WORDS;
  // 4 人以下的规格和改人数之前完全一样（旧存档重放不变）
  const spec = deckSpec(players);
  const MAX_COPIES = spec.maxCopies;
  const nSpecial = specials ? spec.specials : 0;
  const charTiles = spec.size - 2 * nSpecial;
  const rand = rng(seed);
  const counts = new Map<string, number>();
  const chars: string[] = [];
  const add = (c: string) => { counts.set(c, (counts.get(c) ?? 0) + 1); chars.push(c); };
  const room = (c: string) => (counts.get(c) ?? 0) < MAX_COPIES;
  const pickFrom = (list: ReadonlyArray<readonly [string, number]>, fits: (x: string) => boolean): string | null => {
    let total = 0;
    for (const [x, w] of list) if (fits(x)) total += w;
    if (!total) return null;
    let r = rand() * total;
    let last: string | null = null;
    for (const [x, w] of list) {
      if (!fits(x)) continue;
      last = x;
      r -= w;
      if (r < 0) return x;
    }
    return last;
  };
  const wordFits = (w: string) => {
    const need = new Map<string, number>();
    for (const c of w) need.set(c, (need.get(c) ?? 0) + 1);
    return [...need].every(([c, n]) => (counts.get(c) ?? 0) + n <= MAX_COPIES);
  };
  for (const c of SKELETON) for (let i = 0; i < spec.skeleton; i++) add(c);
  if (version >= 4) { const g = Math.max(1, Math.round(spec.size / DECK_SIZE)); for (const c of GLUE) for (let i = 0; i < g; i++) add(c); }
  for (const id of packs.slice(0, MAX_PACKS)) {
    // 词（2～3 字）比单字更常抽到；抽中的条目放两份，同主题的字之间也能凑对
    const entries = (version === 2 ? PACKS_V2[id as OldPackId] : version === 3 ? PACKS_V3[id as OldPackId].entries : PACKS[id as (typeof PACK_IDS)[number]].entries).map((e) => [e, [...e].length > 1 ? 3 : 1] as const);
    const goal = Math.min(charTiles, chars.length + spec.packTiles);
    while (chars.length < goal) {
      const left = goal - chars.length;
      const e = pickFrom(entries, (x) => [...x].length <= left && wordFits(x));
      if (!e) break;
      for (const c of e) add(c);
      if ([...e].length * 2 <= left && wordFits(e)) for (const c of e) add(c);
    }
  }
  while (chars.length + 2 <= charTiles) {
    const w = pickFrom(baseWords, wordFits);
    if (!w) break;
    for (const c of w) add(c);
  }
  while (chars.length < charTiles) {
    const c = pickFrom(SPOKEN_POOL, room);
    if (!c) fail("字池不够配牌");
    add(c as string);
  }
  const deck: Omit<Tile, "id">[] = [
    ...chars.map((ch) => ({ k: "c" as const, ch })),
    ...Array.from({ length: nSpecial }, () => ({ k: "b" as const, ch: "" })),
    ...Array.from({ length: nSpecial }, () => ({ k: "a" as const, ch: "" })),
  ];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck.map((t, id) => ({ id, ...t }));
}

export function createWM(names: string[], opts: { seed: number; dealer: number; pool?: CharPoolId; rules?: Partial<WMRules> }): WMState {
  // 旧调用只传 pool：保持旧行为（只吃下家、有特殊牌、只有一句话/七小对）
  const rules = opts.rules ? normalizeRules({ ...opts.rules, pool: opts.rules.pool ?? opts.pool }) : normalizeRules({ pool: opts.pool ?? "written", chi: "next", specials: true, modes: ["sentence", "pairs"] });
  if (names.length < MIN_PLAYERS || names.length > MAX_PLAYERS) fail(`文字麻将需要 ${MIN_PLAYERS}–${MAX_PLAYERS} 人。`);
  if (!(opts.dealer >= 0 && opts.dealer < names.length)) fail("庄家座位无效。");
  const wall = rules.deck ? buildDeck2(opts.seed, rules.packs, rules.specials, rules.deck, names.length) : buildDeck(opts.seed, POOLS[rules.pool], rules.specials);
  const players: Player[] = names.map((name) => ({ name, hand: [], discards: [] }));
  for (let r = 0; r < HAND; r++) for (let i = 0; i < names.length; i++) players[(opts.dealer + i) % names.length].hand.push(wall.shift()!);
  const s: WMState = {
    rules, phase: "TURN", players, wall, dealer: opts.dealer, turn: opts.dealer, last: null, claims: {}, arrange: null, vote: null,
    rejected: names.map(() => null), result: null, hus: [], deadline: null, events: [], eventNo: 0,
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
/** 这个座位是不是已经胡了离场 */
export const isOut = (s: { hus?: readonly { who: number }[] }, seat: number) => !!s.hus?.some((h) => h.who === seat);
/** 下一个还在场的座位 */
export const nextSeat = (s: { players: unknown[]; hus?: readonly { who: number }[] }, seat: number) => {
  const n = s.players.length;
  for (let d = 1; d <= n; d++) { const i = (seat + d) % n; if (!isOut(s, i)) return i; }
  return (seat + 1) % n;
};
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
    s.result = s.hus.length ? huResult(s.hus[0]) : { kind: "exhaust", who: null, from: null, decl: null, tiles: [], text: "" };
    push(s, { t: "EXHAUST" });
    return;
  }
  s.players[seat].hand.push(s.wall.shift()!);
  s.turn = seat;
  s.phase = "TURN";
  push(s, { t: "DRAW", who: seat });
}

const huResult = (h: Hu): Result => ({ kind: "win", who: h.who, from: h.from, decl: h.decl, tiles: h.tiles, text: h.text });

const isHan = (c: string) => /^\p{Script=Han}$/u.test(c);

/**
 * 检查胡牌排列是否用对了牌，并算出要给大家看的文字。
 * 只查硬规则：正好这 14 张、白板填一个汉字、箭头不在首位（七小对里箭头只能当词的第二个字）、标点合法。
 */
export function renderDeclaration(decl: Declaration, tiles: Tile[], modes: readonly Mode[] = MODES): { chars: string[]; text: string } {
  if (!decl || !MODES.includes(decl.mode)) fail("请选择胡法。");
  if (!modes.includes(decl.mode)) fail("这个房间没开" + MODE_NAME[decl.mode] + "。");
  const starts = wordStarts(decl.mode);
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
      if (decl.mode !== "sentence" && starts[i]) fail("左箭头不能放在一个词的第一个字。");
      chars.push(chars[i - 1]);
    }
  });
  const groups = MODE_GROUPS[decl.mode];
  if (groups) {
    const words: string[] = [];
    let at = 0;
    for (const n of groups) { words.push(chars.slice(at, at + n).join("")); at += n; }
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
  const { chars, text } = renderDeclaration(decl, tiles, s.rules.modes);
  s.phase = "VOTE";
  s.vote = { who, from, decl: structuredClone(decl), tiles: decl.order.map((id) => tiles.find((t) => t.id === id)!), chars, text, votes: {} };
  s.arrange = null;
  s.deadline = now + VOTE_MS;
  push(s, { t: "CALL", who, from });
}

/** 弃牌后的回应是否已经齐了 */
function responders(s: WMState) {
  return s.players.map((_, i) => i).filter((i) => i !== s.last!.by && !isOut(s, i));
}

function resolveClaims(s: WMState, now: number) {
  const last = s.last!;
  const n = s.players.length;
  for (let d = 1; d < n; d++) {
    const seat = (last.by + d) % n;
    if (!isOut(s, seat) && s.claims[seat] === "HU") {
      s.phase = "ARRANGE";
      s.arrange = { who: seat, by: last.by, tile: last.tile };
      s.claims = {};
      s.deadline = now + ARRANGE_MS;
      push(s, { t: "CALL", who: seat, from: last.by });
      return;
    }
  }
  const next = nextSeat(s, last.by);
  // 吃：离出牌人最近的先吃（只吃上家时只有下家能选吃）
  for (let d = 1; d < n; d++) {
    const seat = (last.by + d) % n;
    if (isOut(s, seat) || s.claims[seat] !== "CHI") continue;
    const pile = s.players[last.by].discards;
    pile.splice(pile.findIndex((t) => t.id === last.tile.id), 1);
    s.players[seat].hand.push(last.tile);
    s.last = null;
    s.claims = {};
    s.turn = seat;
    s.phase = "TURN";
    s.deadline = null;
    push(s, { t: "CHI", who: seat, tile: last.tile });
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
    // 算分：一句话 2 分、七小对/三二胡 1 分；点炮只由出牌人赔；自摸翻倍，还在场的每人都赔
    const base = MODE_POINTS[v.decl.mode];
    const pay = s.players.map(() => 0);
    if (v.from === null) {
      for (let i = 0; i < s.players.length; i++) {
        if (i === v.who || isOut(s, i)) continue;
        pay[i] -= base * 2;
        pay[v.who] += base * 2;
      }
    } else { pay[v.from] -= base; pay[v.who] += base; }
    s.hus.push({ who: v.who, from: v.from, decl: v.decl, tiles: v.tiles, text: v.text, points: pay[v.who], pay });
    s.vote = null;
    s.deadline = null;
    const more = s.hus.length < huLimit(s.players.length, s.rules.multiHu);
    push(s, { t: "WIN", who: v.who, points: pay[v.who], more });
    if (more) {
      // 胡了的人离场，从他的下家接着打
      startTurn(s, nextSeat(s, v.who));
      return;
    }
    s.phase = "FINISHED";
    s.result = huResult(s.hus[0]);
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
      if (isOut(s, me as number)) fail("你已经胡了，等这局结束。");
      if (s.claims[me as number]) fail("你已经选过了。");
      const next = nextSeat(s, last.by);
      const r = cmd.response;
      if (r === "DRAW") { if (me !== next) fail("只有下家摸牌。"); }
      else if (r === "CHI") { if (me !== next && s.rules.chi !== "all") fail("这个房间只有下家可以吃牌。"); }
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
  rules: WMRules;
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
  /** 本局已经胡了的人（胡了就离场） */
  hus: Hu[];
  /** 本局最多胡几个人 */
  huLimit: number;
  /** 本局结束后公开所有人的最后一手（结束前为 null） */
  hands: Tile[][] | null;
  deadline: number | null;
  events: WMEvent[];
  eventNo: number;
}

/** 给某个座位看的画面：别人的手牌和牌堆都不发（本局结束后公开所有人的手牌）；投票中不公开谁投了什么 */
export function viewForWM(s: WMState, seat: number): WMView {
  return {
    rules: s.rules,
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
    hus: s.hus,
    huLimit: huLimit(s.players.length, s.rules.multiHu),
    hands: s.phase === "FINISHED" ? s.players.map((p) => p.hand) : null,
    deadline: s.deadline,
    events: s.events,
    eventNo: s.eventNo,
  };
}

/** 下一局的庄家：有人胡就由第一个胡的人坐庄；流局庄家不变 */
export function nextDealer(s: WMState): number {
  if (s.phase !== "FINISHED") fail("本局还没结束。");
  return s.result?.kind === "win" && s.result.who !== null ? s.result.who : s.dealer;
}
