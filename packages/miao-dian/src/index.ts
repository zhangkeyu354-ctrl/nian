// 喵电感应（Maudit Mot Dit，Cocktail Games）规则引擎。
// 依据：官方规则书（rulespal.com/maudit-mot-dit/rulebook）、繁中版开箱规则（punchboardgame.pixnet.net）。
// 网页版裁定见 docs/handoff/喵电感应_规则与裁定.md。
import wordBank from "../data/words.zh.json" with { type: "json" };

export const WORDS: string[] = wordBank as string[];
export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 6;
export const MAX_CLUE_LEN = 8;
export const MAX_GUESS_LEN = 10;
/** 5 人及以上：每条提示最多 3 人猜 */
export const guessLimit = (n: number) => (n >= 5 ? 3 : n - 1);
export const CURSE_PENALTY = 4;
export const SWAPS_PER_PLAYER = 2; // 出题人说「两个都玩过」换词的次数（每人每局）

export type MDMode = "text" | "voice";
export interface MDOption {
  word: string;
  target: number; // 必须用几条提示猜中
  badLuck: boolean; // 霉运卡效果
}
export interface MDGuess {
  seat: number;
  text: string; // 语音模式为空
  pass?: boolean;
}
export interface MDClue {
  text: string; // 语音模式为空
  guesses: MDGuess[];
  correct: number[]; // 本条提示猜中的人
}
export interface MDVote {
  kind: "curse" | "slow";
  by: number;
  clue: number; // curse：针对第几条提示（0 起）
  yes: number[];
  no: number[];
}
export interface MDLog {
  describer: number;
  word: string;
  target: number;
  clues: MDClue[];
  winners: number[];
  at: number; // 第几条猜中（0 = 没猜中）
  describerScored: boolean;
  replay: boolean;
  badLuckTo?: number;
  timedOut?: boolean;
}
export type MDPhase = "PICK" | "CLUE" | "GUESS" | "JUDGE" | "BADLUCK" | "REVEAL" | "FINISHED";
export interface MDState {
  seed: number;
  rng: number;
  mode: MDMode;
  players: { name: string }[];
  phase: MDPhase;
  describer: number;
  first: number;
  turnsDone: number; // 不含连庄
  options: MDOption[];
  chosen: MDOption | null;
  clues: MDClue[];
  score: number[];
  badLuck: number[];
  curse: number | null; // 持有诅咒板块的座位
  zeroed: number[]; // 因第二次拿诅咒而清零的记录（座位）
  vote: MDVote | null;
  log: MDLog[];
  usedWords: string[];
  pendingReplay: boolean;
  ready: number[]; // REVEAL 阶段已点继续
  seq: number[];
  avoid?: string[]; // 开局时要避开的词（房间出过的 + 在场所有人玩过的）
  swaps?: number[];
  cursedThisTurn?: boolean;
}
export type MDCommand =
  | { type: "PICK"; seat: number; seq: number; index: number }
  | { type: "CLUE"; seat: number; seq: number; text: string }
  | { type: "GUESS"; seat: number; seq: number; text: string }
  | { type: "PASS"; seat: number; seq: number }
  | { type: "JUDGE"; seat: number; seq: number; correct: number[] }
  | { type: "GIVE_BAD_LUCK"; seat: number; seq: number; target: number }
  | { type: "CALL_VOTE"; seat: number; seq: number; kind: "curse" | "slow"; clue?: number }
  | { type: "VOTE"; seat: number; seq: number; ok: boolean }
  | { type: "NEXT"; seat: number; seq: number }
  | { type: "REDRAW"; seat: number; seq: number };

function ensure(v: unknown, m: string): asserts v {
  if (!v) throw Error(m);
}
function rand(s: MDState) {
  let t = (s.rng + 0x6d2b79f5) >>> 0;
  s.rng = t;
  let r = Math.imul(t ^ (t >>> 15), 1 | t);
  r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
  return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
}
/** 比对答案：忽略空格、标点、大小写、全半角。 */
export function normalize(text: string) {
  return text.normalize("NFKC").toLowerCase().replace(/[\s\p{P}\p{S}]/gu, "");
}
// 原版卡上数字分布：2–4 最常见，1 和 5 较少
const TARGETS = [1, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 5, 5];
function drawOptions(s: MDState, avoid: Set<string>) {
  const out: MDOption[] = [];
  const used = new Set([...s.usedWords, ...avoid]);
  let pool = WORDS.filter((w) => !used.has(w));
  if (pool.length < 2) pool = WORDS.filter((w) => !s.usedWords.includes(w));
  if (pool.length < 2) pool = [...WORDS];
  while (out.length < 2) {
    const word = pool[Math.floor(rand(s) * pool.length)];
    if (out.some((o) => o.word === word)) continue;
    const target = TARGETS[Math.floor(rand(s) * TARGETS.length)];
    out.push({ word, target, badLuck: target > 1 && rand(s) < 0.22 });
  }
  if (out[0].target === out[1].target) out[1].target = out[1].target >= 4 ? out[1].target - 2 : out[1].target + 1;
  s.options = out;
}
const avoidMap = new WeakMap<MDState, Set<string>>();
const avoidOf = (s: MDState) => avoidMap.get(s) ?? new Set(s.avoid ?? []);

export function createMD(names: string[], opts: { seed: number; mode?: MDMode; avoid?: string[] }): MDState {
  ensure(names.length >= MIN_PLAYERS && names.length <= MAX_PLAYERS, `人数必须为 ${MIN_PLAYERS}–${MAX_PLAYERS} 人`);
  const s: MDState = {
    seed: opts.seed,
    rng: opts.seed >>> 0,
    mode: opts.mode === "voice" ? "voice" : "text",
    players: names.map((name) => ({ name })),
    phase: "PICK",
    describer: 0,
    first: 0,
    turnsDone: 0,
    options: [],
    chosen: null,
    clues: [],
    score: names.map(() => 0),
    badLuck: names.map(() => 0),
    curse: null,
    zeroed: [],
    vote: null,
    log: [],
    usedWords: [],
    pendingReplay: false,
    ready: [],
    seq: names.map(() => 0),
    avoid: opts.avoid ?? [],
    swaps: names.map(() => 0),
  };
  s.first = s.describer = Math.floor(rand(s) * names.length);
  avoidMap.set(s, new Set(opts.avoid ?? []));
  drawOptions(s, avoidOf(s));
  return s;
}

export const totalTurns = (s: MDState) => s.players.length * 2;
const guessers = (s: MDState) => s.players.map((_, i) => i).filter((i) => i !== s.describer);
const curClue = (s: MDState) => s.clues[s.clues.length - 1];

function closeGuessing(s: MDState) {
  const c = curClue(s);
  const key = normalize(s.chosen!.word);
  const exact = c.guesses.filter((g) => !g.pass && normalize(g.text) === key).map((g) => g.seat);
  if (exact.length || c.guesses.every((g) => g.pass)) settleClue(s, exact);
  else s.phase = "JUDGE"; // 有人猜了但字面不同：出题人判断是不是同一个意思
}
function settleClue(s: MDState, correct: number[]) {
  const c = curClue(s);
  const k = s.clues.length;
  const target = s.chosen!.target;
  c.correct = [...new Set(correct)].filter((i) => i !== s.describer).sort((a, b) => a - b);
  if (c.correct.length) {
    for (const i of c.correct) s.score[i] += k;
    const exact = k === target;
    if (exact) s.score[s.describer] += k;
    const replay = exact && target === 1;
    s.pendingReplay = replay;
    pushLog(s, c.correct, k, exact, replay);
    if (s.chosen!.badLuck) {
      s.phase = "BADLUCK";
      return;
    }
    toReveal(s);
  } else if (k >= target) {
    s.pendingReplay = false;
    pushLog(s, [], 0, false, false);
    toReveal(s);
  } else s.phase = "CLUE";
}
function pushLog(s: MDState, winners: number[], at: number, describerScored: boolean, replay: boolean) {
  s.log.push({ describer: s.describer, word: s.chosen!.word, target: s.chosen!.target, clues: structuredClone(s.clues), winners, at, describerScored, replay });
}
function toReveal(s: MDState) {
  s.phase = "REVEAL";
  s.ready = [];
  s.vote = null;
}
function nextTurn(s: MDState) {
  if (!s.pendingReplay) {
    s.turnsDone++;
    if (s.turnsDone >= totalTurns(s)) {
      s.phase = "FINISHED";
      s.options = [];
      s.chosen = null;
      return;
    }
    s.describer = (s.describer + 1) % s.players.length;
  }
  s.pendingReplay = false;
  s.cursedThisTurn = false;
  s.chosen = null;
  s.clues = [];
  s.vote = null;
  s.ready = [];
  s.phase = "PICK";
  drawOptions(s, avoidOf(s));
}
function giveCurse(s: MDState, seat: number) {
  if (s.curse === seat) {
    s.score[seat] = 0; // 已持有时再拿：立即失去所有分数（霉运卡保留）
    s.zeroed.push(seat);
  }
  s.curse = seat;
}
function resolveVote(s: MDState) {
  const v = s.vote!;
  const n = s.players.length;
  if (v.yes.length * 2 > n) {
    if (v.kind === "curse") giveCurse(s, s.describer);
    else s.badLuck[s.describer]++;
  }
  s.vote = null;
}
// 「想太久了」在出题过程中发起；「提示跑题」要等本题揭晓（猜题者知道谜底）后，指定某一条提示发起
const canVote = (s: MDState, kind: string) => (kind === "curse" ? s.phase === "REVEAL" : ["PICK", "CLUE", "GUESS", "JUDGE"].includes(s.phase));

export function reduceMD(prev: MDState, c: MDCommand): MDState {
  const s = structuredClone(prev);
  avoidMap.set(s, avoidOf(prev));
  ensure(Number.isInteger(c.seat) && c.seat >= 0 && c.seat < s.players.length, "座位无效");
  ensure(c.seq === s.seq[c.seat] + 1, "操作序号不连续");
  s.seq[c.seat] = c.seq;
  const isDescriber = c.seat === s.describer;
  switch (c.type) {
    case "PICK": {
      ensure(s.phase === "PICK", "现在不是选词的时候");
      ensure(isDescriber, "这回合由别人出题");
      ensure(c.index === 0 || c.index === 1, "选项无效");
      s.chosen = s.options[c.index];
      s.usedWords.push(...s.options.map((o) => o.word));
      s.options = [];
      s.clues = [];
      s.phase = "CLUE";
      break;
    }
    case "REDRAW": {
      ensure(s.phase === "PICK", "只有挑词时能换");
      ensure(isDescriber, "只有出题人能换词");
      s.swaps ??= s.players.map(() => 0);
      ensure(s.swaps[c.seat] < SWAPS_PER_PLAYER, `每人每局只能换 ${SWAPS_PER_PLAYER} 次`);
      s.swaps[c.seat]++;
      s.usedWords.push(...s.options.map((o) => o.word));
      drawOptions(s, avoidOf(s));
      break;
    }
    case "CLUE": {
      ensure(s.phase === "CLUE", "现在不能给提示");
      ensure(isDescriber, "只有出题人能给提示");
      if (s.mode === "text") {
        ensure(typeof c.text === "string", "提示无效");
        const t = c.text.trim();
        const k = normalize(t);
        ensure(k.length > 0 && [...t].length <= MAX_CLUE_LEN, `提示要 1–${MAX_CLUE_LEN} 个字`);
        ensure(!/\s/.test(t), "提示只能是一个词，不能有空格");
        const w = normalize(s.chosen!.word);
        ensure(!k.includes(w) && !w.includes(k), "提示不能包含谜底里的字词");
        ensure(!s.clues.some((x) => normalize(x.text) === k), "这条提示已经说过了");
        s.clues.push({ text: t, guesses: [], correct: [] });
        s.phase = "GUESS";
      } else {
        // 语音模式：出题人口头说出提示，点按钮表示「说完了」，然后直接判断谁猜中
        s.clues.push({ text: "", guesses: [], correct: [] });
        s.phase = "JUDGE";
      }
      break;
    }
    case "GUESS":
    case "PASS": {
      ensure(s.phase === "GUESS" && s.mode === "text", "现在不能猜");
      ensure(!isDescriber, "出题人不能猜");
      const cl = curClue(s);
      ensure(!cl.guesses.some((g) => g.seat === c.seat), "这条提示你已经猜过了");
      if (c.type === "GUESS") {
        ensure(typeof c.text === "string", "答案无效");
        const t = c.text.trim();
        ensure(normalize(t).length > 0 && [...t].length <= MAX_GUESS_LEN, `答案要 1–${MAX_GUESS_LEN} 个字`);
        ensure(cl.guesses.filter((g) => !g.pass).length < guessLimit(s.players.length), "这条提示的猜测名额已满");
        cl.guesses.push({ seat: c.seat, text: t });
      } else cl.guesses.push({ seat: c.seat, text: "", pass: true });
      const real = cl.guesses.filter((g) => !g.pass).length;
      if (cl.guesses.length === s.players.length - 1 || real >= guessLimit(s.players.length)) closeGuessing(s);
      break;
    }
    case "JUDGE": {
      ensure(s.phase === "JUDGE", "现在不需要判断");
      ensure(isDescriber, "由出题人判断");
      ensure(Array.isArray(c.correct) && c.correct.every((i) => Number.isInteger(i) && i >= 0 && i < s.players.length && i !== s.describer), "选择无效");
      if (s.mode === "text") {
        const cl = curClue(s);
        const guessed = new Set(cl.guesses.filter((g) => !g.pass).map((g) => g.seat));
        ensure(c.correct.every((i) => guessed.has(i)), "只能选这条提示下猜过的人");
      } else ensure(c.correct.length <= guessLimit(s.players.length), "这条提示最多算 " + guessLimit(s.players.length) + " 人猜中");
      settleClue(s, c.correct);
      break;
    }
    case "GIVE_BAD_LUCK": {
      ensure(s.phase === "BADLUCK", "现在不能发霉运卡");
      ensure(isDescriber, "由出题人发霉运卡");
      ensure(Number.isInteger(c.target) && c.target >= 0 && c.target < s.players.length && c.target !== c.seat, "要发给一位对手");
      s.badLuck[c.target]++;
      s.log[s.log.length - 1].badLuckTo = c.target;
      toReveal(s);
      break;
    }
    case "CALL_VOTE": {
      ensure(c.kind === "curse" || c.kind === "slow", "投票类型无效");
      ensure(canVote(s, c.kind), c.kind === "curse" ? "要等本题揭晓后才能质疑提示" : "现在不能发起投票");
      ensure(!isDescriber, "出题人不能对自己发起投票");
      ensure(!s.vote, "已经有一个投票在进行");
      let clue = s.clues.length - 1;
      if (c.kind === "curse") {
        ensure(!s.cursedThisTurn, "这一题已经质疑过了");
        ensure(Number.isInteger(c.clue) && c.clue! >= 0 && c.clue! < s.clues.length, "请选一条提示");
        clue = c.clue!;
        s.cursedThisTurn = true;
      }
      s.vote = { kind: c.kind, by: c.seat, clue, yes: [c.seat], no: [s.describer] };
      if (s.vote.yes.length * 2 > s.players.length) resolveVote(s);
      break;
    }
    case "VOTE": {
      ensure(s.vote, "现在没有投票");
      ensure(!isDescriber, "出题人不参与这次投票");
      const v = s.vote;
      ensure(!v.yes.includes(c.seat) && !v.no.includes(c.seat), "你已经投过了");
      (c.ok ? v.yes : v.no).push(c.seat);
      if (v.yes.length * 2 > s.players.length || v.yes.length + v.no.length === s.players.length) resolveVote(s);
      if (!s.vote && s.phase === "REVEAL" && s.ready.length === s.players.length) nextTurn(s);
      break;
    }
    case "NEXT": {
      ensure(s.phase === "REVEAL", "现在不能继续");
      if (!s.ready.includes(c.seat)) s.ready.push(c.seat);
      if (s.ready.length === s.players.length && !s.vote) nextTurn(s);
      break;
    }
    default:
      throw Error("未知操作");
  }
  assertInvariantsMD(s);
  return s;
}

/** 超时：没猜的当作不猜；没判断的当作没人猜中；霉运卡随机发；结算页直接进下一位；投票按已投结算。 */
export function timeoutMD(prev: MDState, what: "phase" | "vote" = "phase"): MDState {
  const s = structuredClone(prev);
  avoidMap.set(s, avoidOf(prev));
  if (what === "vote") {
    if (s.vote) resolveVote(s);
    if (s.phase === "REVEAL" && s.ready.length === s.players.length) nextTurn(s);
  } else if (s.phase === "PICK") {
    // 出题人一直不选（多半掉线了）：替他选第一个词
    s.chosen = s.options[0];
    s.usedWords.push(...s.options.map((o) => o.word));
    s.options = [];
    s.clues = [];
    s.phase = "CLUE";
  } else if (s.phase === "CLUE") {
    // 出题人迟迟不给提示：这个词作废，谁都不得分，换下一位
    s.pendingReplay = false;
    pushLog(s, [], 0, false, false);
    s.log[s.log.length - 1].timedOut = true;
    toReveal(s);
  } else if (s.phase === "GUESS") {
    const cl = curClue(s);
    for (const i of guessers(s)) if (!cl.guesses.some((g) => g.seat === i)) cl.guesses.push({ seat: i, text: "", pass: true });
    closeGuessing(s);
  } else if (s.phase === "JUDGE") settleClue(s, []);
  else if (s.phase === "BADLUCK") {
    const opp = guessers(s);
    const t = opp[Math.floor(rand(s) * opp.length)];
    s.badLuck[t]++;
    s.log[s.log.length - 1].badLuckTo = t;
    toReveal(s);
  } else if (s.phase === "REVEAL") {
    if (s.vote) resolveVote(s);
    nextTurn(s);
  }
  assertInvariantsMD(s);
  return s;
}

/** 终局称号用的统计：出题得分、猜词得分、正好次数、猜中次数。 */
export function statsMD(s: MDState) {
  const st = s.players.map(() => ({ asDescriber: 0, asGuesser: 0, exact: 0, hits: 0, early: 0 }));
  for (const l of s.log) {
    if (l.describerScored) { st[l.describer].asDescriber += l.at; st[l.describer].exact++; }
    else if (l.winners.length) st[l.describer].early++;
    for (const w of l.winners) { st[w].asGuesser += l.at; st[w].hits++; }
  }
  return st;
}
export function finalScores(s: MDState) {
  return s.players.map((_, i) => s.score[i] - s.badLuck[i] - (s.curse === i ? CURSE_PENALTY : 0));
}

export function assertInvariantsMD(s: MDState) {
  ensure(s.players.length >= MIN_PLAYERS && s.players.length <= MAX_PLAYERS, "人数异常");
  ensure(s.describer >= 0 && s.describer < s.players.length, "出题人异常");
  ensure((s.phase === "PICK") === (s.options.length === 2), "选词状态异常");
  ensure(["PICK", "FINISHED"].includes(s.phase) || !!s.chosen, "谜底状态异常");
  ensure(!["GUESS", "JUDGE"].includes(s.phase) || s.clues.length > 0, "提示状态异常");
  ensure(!s.chosen || s.clues.length <= s.chosen.target, "提示数超过上限");
}

/** 发给某个座位的视图：谜底只给出题人；猜测在这条提示收齐前互相看不到。 */
export function viewForMD(s: MDState, seat: number) {
  const me = seat === s.describer;
  const showWord = me || s.phase === "REVEAL" || s.phase === "FINISHED";
  const clues = s.clues.map((c, i) => {
    const open = i < s.clues.length - 1 || s.phase !== "GUESS";
    return {
      text: c.text,
      correct: c.correct,
      guesses: c.guesses.map((g) => (open || g.seat === seat ? g : { seat: g.seat, text: "", pass: !!g.pass, hidden: true as const })),
    };
  });
  return {
    mode: s.mode,
    phase: s.phase,
    players: s.players,
    describer: s.describer,
    turn: s.turnsDone + 1,
    totalTurns: totalTurns(s),
    options: me ? s.options : [],
    swapsLeft: s.players.map((_, i) => SWAPS_PER_PLAYER - (s.swaps?.[i] ?? 0)),
    word: showWord && s.chosen ? s.chosen.word : null,
    // 原版：选的是哪个词、要几条提示，都藏在盒子里，只有出题人知道，揭晓时才公开
    target: showWord ? (s.chosen?.target ?? null) : null,
    badLuckCard: showWord ? (s.chosen?.badLuck ?? false) : false,
    clues,
    guessLimit: guessLimit(s.players.length),
    score: s.score,
    badLuck: s.badLuck,
    curse: s.curse,
    zeroed: s.zeroed,
    vote: s.vote,
    cursedThisTurn: !!s.cursedThisTurn,
    log: s.phase === "FINISHED" ? s.log : s.log.slice(-3),
    stats: statsMD(s),
    last: s.log[s.log.length - 1] ?? null,
    replay: s.pendingReplay,
    ready: s.ready,
    finals: finalScores(s),
  };
}
export type MDView = ReturnType<typeof viewForMD>;
