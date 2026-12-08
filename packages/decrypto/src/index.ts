// 截码战 Decrypto（Thomas Dagenais-Lespérance）规则引擎 —— 官方 4–8 人两队规则：
// 每队 4 个秘密关键词（编号 1–4）。每轮两队各有一名加密者（队内轮流）抽一张 3 位密码（1–4 不重复），写 3 条线索。
// 己队其他人解码；对手从第 2 轮起尝试截获。截获对 → 对手得 1 枚截获标记；己队解错 → 己队得 1 枚失误标记。
// 先得 2 枚截获标记的队获胜；先得 2 枚失误标记的队落败。最多 8 轮。
// 两队同时满足条件或第 8 轮结束仍无胜负：分数 = 截获 − 失误，高者胜；仍平 → 各自猜对方 4 个关键词，猜中多者胜；再平则平局。
// 网页做法：两队的线索同时写；之后两队同时解码己方、截获对方（官方是依次进行，结果相同，只是更快）。
import bank from "../data/words.zh.json" with { type: "json" };
import hardBank from "../data/words.hard.zh.json" with { type: "json" };

export const WORDS: string[] = bank as string[];
// 进阶词库：抽象概念、典故、神话、成语等，房主可在大厅开启
export const HARD_WORDS: string[] = hardBank as string[];
export const MIN_PLAYERS = 4, MAX_PLAYERS = 8, MAX_ROUNDS = 8, CLUE_MAX = 20;
export type Team = 0 | 1;
export const TEAM_NAMES = ["白队", "黑队"] as const;

export type DCPhase = "CLUE" | "GUESS" | "RESULT" | "TIEBREAK" | "FINISHED";
export type Code = [number, number, number];
export interface DCRoundLog {
  code: Code;
  clues: string[];
  decode: number[] | null; // 己队猜的
  intercept: number[] | null; // 对手猜的（第 1 轮为 null）
  decodeOk: boolean;
  interceptOk: boolean;
  decodeTimeout?: boolean;
  interceptTimeout?: boolean;
  encryptor: number; // 座位
}
export interface DCTeamState {
  words: string[];
  members: number[]; // 座位，按队内顺序
  turn: number; // 已当过几次加密者
  intercepts: number;
  misses: number;
  log: DCRoundLog[];
}
export interface DCDraft { decode: number[]; intercept: number[] }
export interface DCState {
  seed: number;
  rng: number;
  players: { name: string; team: Team }[];
  teams: [DCTeamState, DCTeamState];
  round: number;
  phase: DCPhase;
  codes: [Code, Code];
  clues: [string[] | null, string[] | null];
  drafts: [DCDraft, DCDraft];
  done: [{ decode: boolean; intercept: boolean }, { decode: boolean; intercept: boolean }];
  nextReady: number[];
  winner: Team | null; // FINISHED 后 null = 平局
  endReason: string;
  tiebreak: [string[] | null, string[] | null];
  tiebreakHits: [number, number] | null;
  used: string[];
  seq: number[];
}
export type DCCommand =
  | { type: "CLUE"; seat: number; seq: number; clues: string[] }
  | { type: "DRAFT"; seat: number; seq: number; kind: "decode" | "intercept"; guess: number[] }
  | { type: "GUESS"; seat: number; seq: number; kind: "decode" | "intercept"; guess: number[] }
  | { type: "NEXT_ROUND"; seat: number; seq: number }
  | { type: "TIEBREAK"; seat: number; seq: number; words: string[] };

function ensure(v: unknown, m: string): asserts v { if (!v) throw Error(m); }
function rand(s: DCState) {
  let t = (s.rng = (s.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function drawCode(s: DCState): Code {
  const d = [1, 2, 3, 4];
  const out: number[] = [];
  while (out.length < 3) out.push(d.splice(Math.floor(rand(s) * d.length), 1)[0]);
  return out as Code;
}
export const encryptorOf = (s: DCState, t: Team) => { const T = s.teams[t]; return T.members[T.turn % T.members.length]; };
const other = (t: Team) => (1 - t) as Team;
const isCode = (g: unknown): g is Code =>
  Array.isArray(g) && g.length === 3 && g.every((x) => Number.isInteger(x) && x >= 1 && x <= 4) && new Set(g).size === 3;
const validDraft = (g: unknown) =>
  Array.isArray(g) && g.length === 3 && g.every((x) => Number.isInteger(x) && x >= 0 && x <= 4) && new Set(g.filter((x) => x)).size === g.filter((x) => x).length;
const same = (a: number[] | null, b: number[]) => !!a && a.every((x, i) => x === b[i]);
const blank = (): DCDraft => ({ decode: [0, 0, 0], intercept: [0, 0, 0] });
export const norm = (w: string) => w.replace(/\s+/g, "").toLowerCase();

const NEAR_GROUPS = [["烤串", "羊肉串"], ["腊肠", "香肠"], ["港口", "码头"], ["半夜", "凌晨"], ["功夫", "武术"], ["KTV", "卡拉OK"], ["中奖", "抽奖", "彩票"], ["豹子", "猎豹"], ["海豹", "海狮"], ["娃娃机", "抓娃娃"], ["猜拳", "石头剪刀布"], ["雪糕", "冰棍", "冰淇淋"], ["哈士奇", "狗"], ["荷花", "莲花"], ["筷子", "勺子"], ["诺亚方舟", "方舟"], ["内功", "内力"], ["平行世界", "平行宇宙"], ["西游记", "金箍棒", "筋斗云", "七十二变", "紧箍咒", "唐僧肉", "女儿国", "火焰山", "盘丝洞", "流沙河", "高老庄", "火眼金睛", "孙悟空", "猪八戒", "唐僧", "牛魔王", "铁扇公主"]];
const NEAR = new Map<string, string[]>();
for (const g of NEAR_GROUPS) for (const w of g) NEAR.set(w, g.filter((x) => x !== w));

export function createDC(players: { name: string; team: Team }[], opts: { seed: number; avoid?: string[]; hard?: boolean; mix?: boolean }): DCState {
  ensure(players.length >= MIN_PLAYERS && players.length <= MAX_PLAYERS, "人数必须为 4–8");
  const members: [number[], number[]] = [[], []];
  players.forEach((p, i) => members[p.team].push(i));
  ensure(members[0].length >= 2 && members[1].length >= 2, "每队至少 2 人");
  const s: DCState = {
    seed: opts.seed, rng: opts.seed >>> 0, players: players.map((p) => ({ ...p })),
    teams: [0, 1].map((t): DCTeamState => ({ words: [], members: members[t], turn: 0, intercepts: 0, misses: 0, log: [] })) as unknown as [DCTeamState, DCTeamState],
    round: 1, phase: "CLUE", codes: [[1, 2, 3], [1, 2, 3]], clues: [null, null], drafts: [blank(), blank()],
    done: [{ decode: false, intercept: false }, { decode: false, intercept: false }], nextReady: [], winner: null, endReason: "",
    tiebreak: [null, null], tiebreakHits: null, used: [], seq: players.map(() => 0),
  };
  const avoid = new Set(opts.avoid ?? []);
  const bankAll = opts.mix ? [...WORDS, ...HARD_WORDS] : opts.hard ? HARD_WORDS : WORDS;
  const fresh = bankAll.filter((w) => !avoid.has(w));
  const pool = (fresh.length >= 8 ? fresh : bankAll).slice();
  // 意思太接近的词不在同一局出现（例如「烤串」和「羊肉串」）
  const picked = new Set<string>();
  for (const t of [0, 1] as Team[]) for (let k = 0; k < 4; k++) {
    let w = pool.splice(Math.floor(rand(s) * pool.length), 1)[0];
    while (pool.length && (NEAR.get(w) ?? []).some((x) => picked.has(x))) w = pool.splice(Math.floor(rand(s) * pool.length), 1)[0];
    picked.add(w); s.teams[t].words.push(w);
  }
  s.used = [...s.teams[0].words, ...s.teams[1].words];
  s.teams[0].turn = Math.floor(rand(s) * members[0].length);
  s.teams[1].turn = Math.floor(rand(s) * members[1].length);
  s.codes = [drawCode(s), drawCode(s)];
  return s;
}

function needIntercept(s: DCState) { return s.round > 1; }

function resolveRound(s: DCState) {
  for (const t of [0, 1] as Team[]) {
    const T = s.teams[t], O = s.teams[other(t)];
    const code = s.codes[t];
    const decode = s.drafts[t].decode, intercept = needIntercept(s) ? s.drafts[other(t)].intercept : null;
    const decodeOk = same(decode, code), interceptOk = !!intercept && same(intercept, code);
    if (!decodeOk) T.misses++;
    if (interceptOk) O.intercepts++;
    const decodeTimeout = decode.every((x) => x === 0);
    const interceptTimeout = !!intercept && intercept.every((x) => x === 0);
    T.log.push({
      code,
      clues: s.clues[t]!,
      decode: decode.slice(),
      intercept: intercept?.slice() ?? null,
      decodeOk,
      interceptOk,
      decodeTimeout,
      interceptTimeout,
      encryptor: encryptorOf(s, t),
    });
  }
  s.phase = "RESULT";
  s.nextReady = [];
}

/** 本轮结束后判断：返回 null 表示继续；否则返回胜者（"tie" = 进入猜词决胜）。 */
export function judge(s: DCState): Team | "tie" | null {
  const [A, B] = s.teams;
  const aWin = A.intercepts >= 2 || B.misses >= 2, bWin = B.intercepts >= 2 || A.misses >= 2;
  if (aWin && !bWin) return 0;
  if (bWin && !aWin) return 1;
  if (!aWin && !bWin && s.round < MAX_ROUNDS) return null;
  const sa = A.intercepts - A.misses, sb = B.intercepts - B.misses;
  return sa > sb ? 0 : sb > sa ? 1 : "tie";
}
function reasonFor(s: DCState, w: Team) {
  const W = s.teams[w], L = s.teams[other(w)];
  if (W.intercepts >= 2 && L.misses < 2) return `${TEAM_NAMES[w]}截获了 2 次情报`;
  if (L.misses >= 2 && W.intercepts < 2) return `${TEAM_NAMES[other(w)]}解码失误 2 次`;
  return `按分数（截获 − 失误）${TEAM_NAMES[w]}领先`;
}

function advance(s: DCState) {
  const j = judge(s);
  if (j === null) {
    s.round++;
    s.teams[0].turn++;
    s.teams[1].turn++;
    s.codes = [drawCode(s), drawCode(s)];
    s.clues = [null, null];
    s.drafts = [blank(), blank()];
    s.done = [{ decode: false, intercept: false }, { decode: false, intercept: false }];
    s.phase = "CLUE";
  } else if (j === "tie") {
    s.phase = "TIEBREAK";
    s.endReason = "两队打平，进入猜词决胜";
  } else {
    s.phase = "FINISHED";
    s.winner = j;
    s.endReason = reasonFor(s, j);
  }
  s.nextReady = [];
}

function finishTiebreak(s: DCState) {
  const hits = [0, 1].map((t) => {
    const guess = s.tiebreak[t]!, real = s.teams[other(t as Team)].words;
    return guess.filter((g, i) => norm(g) === norm(real[i])).length;
  }) as [number, number];
  s.tiebreakHits = hits;
  s.phase = "FINISHED";
  s.winner = hits[0] > hits[1] ? 0 : hits[1] > hits[0] ? 1 : null;
  s.endReason = s.winner === null ? `猜词决胜也打平（各猜中 ${hits[0]} 个）` : `猜词决胜：${TEAM_NAMES[s.winner]}猜中 ${hits[s.winner]} 个，对方 ${hits[other(s.winner)]} 个`;
}

export function reduceDC(prev: DCState, c: DCCommand): DCState {
  const s = structuredClone(prev);
  ensure(c.seat >= 0 && c.seat < s.players.length, "座位无效");
  ensure(c.seq === s.seq[c.seat] + 1, "命令序号不连续");
  s.seq[c.seat] = c.seq;
  const t = s.players[c.seat].team, enc = encryptorOf(s, t);
  switch (c.type) {
    case "CLUE": {
      ensure(s.phase === "CLUE", "现在不是写线索的时候");
      ensure(c.seat === enc, "这轮不是你当加密者");
      ensure(!s.clues[t], "线索已经交了");
      ensure(Array.isArray(c.clues) && c.clues.length === 3 && c.clues.every((x) => typeof x === "string"), "要写 3 条线索");
      const clues = c.clues.map((x) => x.trim().slice(0, CLUE_MAX));
      ensure(clues.every((x) => x.length > 0), "每条线索都要写");
      s.clues[t] = clues;
      if (s.clues[0] && s.clues[1]) {
        s.phase = "GUESS";
        if (!needIntercept(s)) s.done.forEach((d) => (d.intercept = true));
      }
      return s;
    }
    case "DRAFT":
    case "GUESS": {
      ensure(s.phase === "GUESS", "现在不是猜密码的时候");
      ensure(c.kind === "decode" || c.kind === "intercept", "操作无效");
      if (c.kind === "decode") ensure(c.seat !== enc, "加密者不能参与解码");
      else ensure(needIntercept(s), "第 1 轮不截获");
      ensure(!s.done[t][c.kind], "已经提交了");
      if (c.type === "DRAFT") {
        ensure(validDraft(c.guess), "密码格式不对");
        s.drafts[t][c.kind] = c.guess.slice();
        return s;
      }
      ensure(isCode(c.guess), "要选满 3 个不同的数字");
      s.drafts[t][c.kind] = c.guess.slice();
      s.done[t][c.kind] = true;
      if (s.done.every((d) => d.decode && d.intercept)) resolveRound(s);
      return s;
    }
    case "NEXT_ROUND": {
      ensure(s.phase === "RESULT", "本轮还没结束");
      if (!s.nextReady.includes(c.seat)) s.nextReady.push(c.seat);
      if (s.nextReady.length === s.players.length) advance(s);
      return s;
    }
    case "TIEBREAK": {
      ensure(s.phase === "TIEBREAK", "现在不是猜词决胜");
      ensure(!s.tiebreak[t], "本队已经提交了");
      ensure(Array.isArray(c.words) && c.words.length === 4 && c.words.every((x) => typeof x === "string"), "要写 4 个词");
      s.tiebreak[t] = c.words.map((x) => x.trim().slice(0, 12));
      if (s.tiebreak[0] && s.tiebreak[1]) finishTiebreak(s);
      return s;
    }
  }
}

/** 超时推进：CLUE/GUESS 沙漏强制推进，RESULT 进入下一轮，TIEBREAK 未交算全错。 */
export function timeoutDC(prev: DCState): DCState {
  const s = structuredClone(prev);
  if (s.phase === "CLUE") {
    for (const t of [0, 1] as Team[]) s.clues[t] ??= ["", "", ""];
    s.phase = "GUESS";
    if (!needIntercept(s)) s.done.forEach((d) => (d.intercept = true));
  } else if (s.phase === "GUESS") {
    const empty = blank();
    for (const t of [0, 1] as Team[]) {
      for (const k of ["decode", "intercept"] as const) {
        if (!s.done[t][k]) {
          s.drafts[t][k] = empty[k].slice();
          s.done[t][k] = true;
        }
      }
    }
    resolveRound(s);
  } else if (s.phase === "RESULT") {
    advance(s);
  } else if (s.phase === "TIEBREAK") {
    // 猜词决胜超时：没交的队算全部猜错
    for (const t of [0, 1] as Team[]) s.tiebreak[t] ??= ["", "", "", ""];
    finishTiebreak(s);
  }
  return s;
}

export function assertInvariantsDC(s: DCState) {
  ensure(s.teams[0].words.length === 4 && s.teams[1].words.length === 4, "关键词数量错误");
  ensure(s.codes.every(isCode), "密码错误");
  ensure(s.round >= 1 && s.round <= MAX_ROUNDS, "轮数错误");
}

export interface DCTeamView {
  members: number[];
  encryptor: number;
  intercepts: number;
  misses: number;
  log: DCRoundLog[];
  clues: string[] | null; // 本轮线索（对手的在两队都交完后才可见）
  clueDone: boolean;
  done: { decode: boolean; intercept: boolean };
}
export interface DCView {
  phase: DCPhase;
  round: number;
  players: { name: string; team: Team }[];
  myTeam: Team;
  myWords: string[];
  myCode: Code | null; // 我是加密者时可见
  teams: [DCTeamView, DCTeamView];
  draft: DCDraft; // 本队草稿（队友共享）
  nextReady: number[];
  winner: Team | null;
  endReason: string;
  allWords: [string[], string[]] | null; // 终局公开
  tiebreak: [string[] | null, string[] | null] | null;
  tiebreakHits: [number, number] | null;
  myTiebreakDone: boolean;
  needIntercept: boolean;
}
export function viewForDC(s: DCState, seat: number): DCView {
  const t = s.players[seat].team;
  const over = s.phase === "FINISHED";
  const bothClues = !!(s.clues[0] && s.clues[1]);
  const teams = ([0, 1] as Team[]).map((k) => ({
    members: s.teams[k].members,
    encryptor: encryptorOf(s, k),
    intercepts: s.teams[k].intercepts,
    misses: s.teams[k].misses,
    log: s.teams[k].log,
    clues: k === t || bothClues ? s.clues[k] : null,
    clueDone: !!s.clues[k],
    done: s.done[k],
  })) as [DCTeamView, DCTeamView];
  // 本队线索在交完之前只有加密者自己看得到（草稿在前端）；交完就全队可见
  return structuredClone({
    phase: s.phase, round: s.round, players: s.players, myTeam: t,
    myWords: s.teams[t].words,
    myCode: encryptorOf(s, t) === seat && (s.phase === "CLUE" || s.phase === "GUESS") ? s.codes[t] : null,
    teams, draft: s.drafts[t], nextReady: s.nextReady, winner: s.winner, endReason: s.endReason,
    allWords: over ? [s.teams[0].words, s.teams[1].words] : null,
    tiebreak: over ? s.tiebreak : null, tiebreakHits: s.tiebreakHits,
    myTiebreakDone: !!s.tiebreak[t], needIntercept: needIntercept(s),
  });
}
