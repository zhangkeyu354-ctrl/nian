// 一智千金（Wits & Wagers，North Star Games）规则引擎。
// 依据：官方规则书（North Star Games 2007 版，world-of-board-games.com.sg/docs/Wits-Wagers.pdf）。
// 网页版裁定见 docs/handoff/一智千金_规则与裁定.md。
import bank from "../data/questions.zh.json" with { type: "json" };

export interface WWQuestion { q: string; a: number; u: string }
export const QUESTIONS: WWQuestion[] = bank as WWQuestion[];
export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 7; // 官方下注版最多 7 个答案格
export const QUESTIONS_PER_GAME = 7;
export const BONUS = 3; // 写出获胜答案的人奖励 3 分
export const SWAPS_PER_PLAYER = 2; // 每人每局可以说「玩过了」换题的次数
/** 题目的稳定编号（用题面文字，题库增删不会错位）。 */
export const qid = (i: number) => QUESTIONS[i].q;
/** 下注版：0 号格为「全部太大」赔 6；1–7 号为答案格，从小到大，中间 2 赔 1。 */
export const ODDS = [6, 5, 4, 3, 2, 3, 4, 5];

export interface WWBet { slot: number; extra: number } // extra：压在下注标记下面的筹码
export interface WWRound {
  qi: number;
  answers: (number | null)[]; // 每人写的答案，没写为 null
  slots: { value: number | null; seats: number[] }[]; // 下标 0–7，0 号为全部太大
  bets: (WWBet | null)[][]; // 每人两个下注标记
  done: boolean[]; // 下注完毕
  winSlot: number | null;
  gains: number[]; // 本题每人净得
  swappedBy?: number[]; // 本题被谁换过（按顺序）
}
export type WWPhase = "ANSWER" | "BET" | "REVEAL" | "FINISHED";
export interface WWState {
  seed: number;
  rng: number;
  players: { name: string }[];
  phase: WWPhase;
  order: number[]; // 本局 7 道题在题库里的下标
  qn: number; // 第几题（0 起）
  round: WWRound;
  chips: number[];
  history: WWRound[];
  ready: number[];
  seq: number[];
  avoid: string[]; // 开局时要避开的题（房间出过的 + 在场所有人玩过的）
  burned: string[]; // 本局被换掉的题
  swaps: number[]; // 每人已换题次数
}
export type WWCommand =
  | { type: "ANSWER"; seat: number; seq: number; value: number }
  | { type: "BET"; seat: number; seq: number; bets: (WWBet | null)[] }
  | { type: "DONE_BET"; seat: number; seq: number }
  | { type: "NEXT"; seat: number; seq: number }
  | { type: "SKIP"; seat: number; seq: number };

function ensure(v: unknown, m: string): asserts v {
  if (!v) throw Error(m);
}
function rand(s: WWState) {
  let t = (s.rng + 0x6d2b79f5) >>> 0;
  s.rng = t;
  let r = Math.imul(t ^ (t >>> 15), 1 | t);
  r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
  return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
}
const emptySlots = () => ODDS.map(() => ({ value: null as number | null, seats: [] as number[] }));
function newRound(s: WWState): WWRound {
  const n = s.players.length;
  return { qi: s.order[s.qn], answers: Array(n).fill(null), slots: emptySlots(), bets: Array.from({ length: n }, () => [null, null]), done: Array(n).fill(false), winSlot: null, gains: Array(n).fill(0) };
}

export function createWW(names: string[], opts: { seed: number; avoid?: (string | number)[] }): WWState {
  ensure(names.length >= MIN_PLAYERS && names.length <= MAX_PLAYERS, `人数必须为 ${MIN_PLAYERS}–${MAX_PLAYERS} 人`);
  const s: WWState = { seed: opts.seed, rng: opts.seed >>> 0, players: names.map((name) => ({ name })), phase: "ANSWER", order: [], qn: 0, round: null as unknown as WWRound, chips: names.map(() => 0), history: [], ready: [], seq: names.map(() => 0), avoid: (opts.avoid ?? []).filter((x): x is string => typeof x === "string"), burned: [], swaps: names.map(() => 0) };
  const avoid = new Set(s.avoid);
  let pool = QUESTIONS.map((_, i) => i).filter((i) => !avoid.has(qid(i)));
  if (pool.length < QUESTIONS_PER_GAME) pool = QUESTIONS.map((_, i) => i);
  for (let k = 0; k < QUESTIONS_PER_GAME; k++) s.order.push(pool.splice(Math.floor(rand(s) * pool.length), 1)[0]);
  s.round = newRound(s);
  return s;
}

/** 把答案摆上下注版：相同答案共用一格；奇数个放正中 2 赔 1，偶数个时中间格空着、两边各放一个 3 赔 1。 */
export function layout(answers: (number | null)[]) {
  const slots = emptySlots();
  const uniq = [...new Set(answers.filter((a): a is number => a !== null))].sort((a, b) => a - b);
  const m = uniq.length;
  const pos = (k: number) => (m % 2 ? 4 - (m - 1) / 2 + k : k < m / 2 ? 4 - m / 2 + k : 5 - m / 2 + k);
  uniq.forEach((v, k) => {
    const sl = slots[pos(k)];
    sl.value = v;
    sl.seats = answers.map((a, i) => (a === v ? i : -1)).filter((i) => i >= 0);
  });
  return slots;
}
export function winningSlot(slots: WWRound["slots"], answer: number) {
  let best = 0;
  for (let i = 1; i < slots.length; i++) if (slots[i].seats.length && (slots[i].value ?? Infinity) <= answer) best = i;
  return best;
}
/** 换题：优先没人玩过、本局没出过的题；实在没有就放宽到「本局没出过」。 */
function pickReplacement(s: WWState) {
  const taken = new Set(s.order);
  const banned = new Set([...(s.avoid ?? []), ...(s.burned ?? []), ...s.history.map((h) => qid(h.qi))]);
  let pool = QUESTIONS.map((_, i) => i).filter((i) => !taken.has(i) && !banned.has(qid(i)));
  if (!pool.length) pool = QUESTIONS.map((_, i) => i).filter((i) => !taken.has(i) && !(s.burned ?? []).includes(qid(i)));
  if (!pool.length) return null;
  return pool[Math.floor(rand(s) * pool.length)];
}
const usable = (s: WWState, i: number) => i === 0 || s.round.slots[i].seats.length > 0;
const staked = (bets: (WWBet | null)[]) => bets.reduce((t, b) => t + (b?.extra ?? 0), 0);

function toBet(s: WWState) {
  s.round.slots = layout(s.round.answers);
  s.phase = "BET";
}
function settle(s: WWState) {
  const r = s.round;
  const q = QUESTIONS[r.qi];
  r.winSlot = winningSlot(r.slots, q.a);
  r.bets.forEach((bs, i) => {
    for (const b of bs) {
      if (!b) continue;
      r.gains[i] += b.slot === r.winSlot ? (1 + b.extra) * ODDS[b.slot] : -b.extra;
    }
  });
  if (r.winSlot > 0) for (const i of r.slots[r.winSlot].seats) r.gains[i] += BONUS;
  r.gains.forEach((g, i) => (s.chips[i] += g));
  s.phase = "REVEAL";
  s.ready = [];
}
function next(s: WWState) {
  s.history.push(s.round);
  s.qn++;
  s.ready = [];
  if (s.qn >= QUESTIONS_PER_GAME) {
    s.phase = "FINISHED";
    return;
  }
  s.round = newRound(s);
  s.phase = "ANSWER";
}

export function reduceWW(prev: WWState, c: WWCommand): WWState {
  const s = structuredClone(prev);
  ensure(Number.isInteger(c.seat) && c.seat >= 0 && c.seat < s.players.length, "座位无效");
  ensure(c.seq === s.seq[c.seat] + 1, "操作序号不连续");
  s.seq[c.seat] = c.seq;
  const r = s.round;
  switch (c.type) {
    case "ANSWER": {
      ensure(s.phase === "ANSWER", "现在不是写答案的时候");
      ensure(typeof c.value === "number" && Number.isFinite(c.value) && c.value >= 0 && c.value < 1e12, "请填一个数字");
      r.answers[c.seat] = Math.round(c.value * 1000) / 1000;
      if (r.answers.every((a) => a !== null)) toBet(s);
      break;
    }
    case "BET": {
      ensure(s.phase === "BET", "现在不能下注");
      ensure(!r.done[c.seat], "你已经下注完毕");
      ensure(Array.isArray(c.bets) && c.bets.length === 2, "下注格式不对");
      const bets = c.bets.map((b) => {
        if (b === null) return null;
        ensure(Number.isInteger(b.slot) && b.slot >= 0 && b.slot < ODDS.length && usable(s, b.slot), "只能押在有答案的格子或「全部太大」");
        ensure(Number.isInteger(b.extra) && b.extra >= 0, "筹码数无效");
        ensure(s.qn > 0 || b.extra === 0, "第 1 题只能用下注标记，从第 2 题起才能加筹码");
        return { slot: b.slot, extra: b.extra };
      });
      ensure(staked(bets) <= Math.max(0, s.chips[c.seat]), "筹码不够");
      r.bets[c.seat] = bets;
      break;
    }
    case "DONE_BET": {
      ensure(s.phase === "BET", "现在不能下注");
      r.done[c.seat] = true;
      if (r.done.every(Boolean)) settle(s);
      break;
    }
    case "SKIP": {
      ensure(s.phase === "ANSWER", "只有写答案阶段能换题");
      ensure((s.swaps?.[c.seat] ?? 0) < SWAPS_PER_PLAYER, `每人每局只能换 ${SWAPS_PER_PLAYER} 次题`);
      const fresh = pickReplacement(s);
      ensure(fresh !== null, "题库里没有可以换的题了");
      s.swaps ??= s.players.map(() => 0);
      s.burned ??= [];
      s.swaps[c.seat]++;
      s.burned.push(qid(r.qi));
      const by = [...(r.swappedBy ?? []), c.seat];
      s.order[s.qn] = fresh;
      s.round = newRound(s);
      s.round.swappedBy = by;
      break;
    }
    case "NEXT": {
      ensure(s.phase === "REVEAL", "现在不能继续");
      if (!s.ready.includes(c.seat)) s.ready.push(c.seat);
      if (s.ready.length === s.players.length) next(s);
      break;
    }
    default:
      throw Error("未知操作");
  }
  return s;
}

/** 超时：没写答案的人这题没有答案卡；没下完注的按已放好的算；结算页直接进下一题。 */
export function timeoutWW(prev: WWState): WWState {
  const s = structuredClone(prev);
  if (s.phase === "ANSWER") toBet(s);
  else if (s.phase === "BET") settle(s);
  else if (s.phase === "REVEAL") next(s);
  return s;
}

export function statsWW(s: WWState) {
  const st = s.players.map(() => ({ closest: 0, bestWin: 0, betWins: 0 }));
  for (const r of s.history) {
    if (r.winSlot && r.winSlot > 0) for (const i of r.slots[r.winSlot].seats) st[i].closest++;
    r.bets.forEach((bs, i) => {
      for (const b of bs) if (b && b.slot === r.winSlot) { st[i].betWins++; st[i].bestWin = Math.max(st[i].bestWin, (1 + b.extra) * ODDS[b.slot]); }
    });
  }
  return st;
}

/** 某个座位看到的局面：写答案阶段只看到谁写好了；下注起答案公开（原版答案卡翻开摆在下注版上）。 */
export function viewForWW(s: WWState, seat: number) {
  const r = s.round;
  const open = s.phase !== "ANSWER";
  const q = QUESTIONS[r.qi];
  const shown = s.phase === "REVEAL" || s.phase === "FINISHED";
  return {
    phase: s.phase,
    players: s.players,
    qn: s.qn,
    total: QUESTIONS_PER_GAME,
    question: { id: q.q, q: q.q, u: q.u, a: shown ? q.a : null },
    swappedBy: r.swappedBy ?? [],
    swapsLeft: s.players.map((_, i) => SWAPS_PER_PLAYER - (s.swaps?.[i] ?? 0)),
    burned: s.burned ?? [],
    answered: r.answers.map((a) => a !== null),
    myAnswer: r.answers[seat],
    answers: open ? r.answers : r.answers.map((a, i) => (i === seat ? a : null)),
    slots: open ? r.slots : [],
    bets: open ? r.bets : [],
    done: r.done,
    winSlot: r.winSlot,
    gains: r.gains,
    chips: s.chips,
    ready: s.ready,
    stats: s.phase === "FINISHED" ? statsWW(s) : null,
    history: s.phase === "FINISHED" ? s.history.map((h) => ({ q: QUESTIONS[h.qi].q, a: QUESTIONS[h.qi].a, u: QUESTIONS[h.qi].u, win: h.winSlot ? h.slots[h.winSlot].value : null, winners: h.winSlot ? h.slots[h.winSlot].seats : [] })) : [],
  };
}
export type WWView = ReturnType<typeof viewForWW>;
