// 双胞胎 Twins（Stephen Glenn）规则引擎 —— 中文版/后续版规则：
// 4 轮；每轮 11 张图，每人秘密配 5 对，剩 1 张是「烂苹果」。
// 普通配对：同一对有 k≥2 人选，每人 +k（全员一致也照算 N 分）；只有自己选 0 分。
// 烂苹果：同一张有 b≥2 人选，每人 +2b；只有自己 0 分。
// 网页裁定：90 秒限时由房间计时；到时冻结草稿，未配满 5 对的没有烂苹果，未配完的单张不算。
// 揭晓：没人撞上的一起亮，撞上的一组一组亮（stepEnd）；第 4 轮也先停在本轮结算，再进终局。
import { stepCount, stepEnd } from "./show.ts";
import bank from "../data/images.zh.json" with { type: "json" };

export interface TWImage { id: string; name: string; emoji: string; cat: string }
export const IMAGES: TWImage[] = bank as TWImage[];
export const ROUNDS = 4, SLOTS = 11, PAIRS = 5;
export const MIN_PLAYERS = 3, MAX_PLAYERS = 8;

export type TWPhase = "PAIRING" | "REVEAL" | "ROUND_END" | "FINISHED";
export type Pair = [number, number];
export interface TWEntry { kind: "pair" | "apple"; slots: number[]; seats: number[]; points: number }
export interface TWState {
  seed: number;
  rng: number;
  players: { name: string }[];
  round: number;
  phase: TWPhase;
  slots: string[]; // 本轮 11 张图（图片 id）
  used: string[]; // 本局已出现过的图
  drafts: Pair[][]; // [seat]
  submitted: boolean[];
  entries: TWEntry[]; // 本轮揭晓条目（结算后生成）
  revealIndex: number; // 已揭晓几条
  scores: number[][]; // [round-1][seat]
  answers: { pairs: Pair[]; apple: number | null }[][]; // [round-1][seat]
  history: string[][]; // 每轮的图
  avoid?: string[];
  nextReady: number[];
  seq: number[];
}
export type TWCommand =
  | { type: "PAIR"; seat: number; seq: number; a: number; b: number }
  | { type: "UNPAIR"; seat: number; seq: number; slot: number }
  | { type: "SUBMIT"; seat: number; seq: number }
  | { type: "REVEAL_NEXT"; seat: number; seq: number }
  | { type: "REVEAL_ALL"; seat: number; seq: number }
  | { type: "NEXT_ROUND"; seat: number; seq: number };

function ensure(v: unknown, m: string): asserts v { if (!v) throw Error(m); }
function rand(s: TWState) {
  // mulberry32
  let t = (s.rng = (s.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const pairKey = (a: number, b: number) => Math.min(a, b) + ":" + Math.max(a, b);
export function appleOf(pairs: Pair[]): number | null {
  if (pairs.length !== PAIRS) return null;
  const used = new Set(pairs.flat());
  for (let i = 0; i < SLOTS; i++) if (!used.has(i)) return i;
  return null;
}

function draw(s: TWState) {
  const blocked = new Set([...s.used]);
  const fresh = IMAGES.filter((x) => !blocked.has(x.id) && !(s.avoid ?? []).includes(x.id));
  const pool = fresh.length >= SLOTS ? fresh : IMAGES.filter((x) => !blocked.has(x.id));
  const pick: string[] = [];
  const p = pool.slice();
  while (pick.length < SLOTS) pick.push(p.splice(Math.floor(rand(s) * p.length), 1)[0].id);
  s.slots = pick;
  s.used.push(...pick);
  s.history.push(pick);
}

export function createTW(names: string[], opts: { seed: number; avoid?: string[] }): TWState {
  ensure(names.length >= MIN_PLAYERS && names.length <= MAX_PLAYERS, "人数必须为 3–8");
  const n = names.length;
  const s: TWState = {
    seed: opts.seed, rng: opts.seed >>> 0, players: names.map((name) => ({ name })), round: 1, phase: "PAIRING",
    slots: [], used: [], drafts: names.map(() => []), submitted: names.map(() => false), entries: [], revealIndex: 0,
    scores: [], answers: [], history: [], avoid: opts.avoid?.slice(-120), nextReady: [], seq: names.map(() => 0),
  };
  draw(s);
  void n;
  return s;
}

/** 纯计分：answers[seat] = {pairs, apple}；返回揭晓条目与每人得分。 */
export function scoreRound(answers: { pairs: Pair[]; apple: number | null }[]) {
  const n = answers.length;
  const pairSeats = new Map<string, number[]>(), order: string[] = [];
  answers.forEach((a, seat) => {
    const mine = new Set<string>();
    for (const [x, y] of a.pairs) {
      const k = pairKey(x, y);
      if (mine.has(k)) continue;
      mine.add(k);
      if (!pairSeats.has(k)) { pairSeats.set(k, []); order.push(k); }
      pairSeats.get(k)!.push(seat);
    }
  });
  const totals = Array(n).fill(0);
  const entries: TWEntry[] = order.map((k) => {
    const seats = pairSeats.get(k)!;
    const points = seats.length >= 2 ? seats.length : 0;
    seats.forEach((p) => (totals[p] += points));
    return { kind: "pair", slots: k.split(":").map(Number), seats, points };
  });
  const apples = new Map<number, number[]>();
  answers.forEach((a, seat) => { if (a.apple !== null) { if (!apples.has(a.apple)) apples.set(a.apple, []); apples.get(a.apple)!.push(seat); } });
  // 普通配对里人多的排后面，制造高潮；烂苹果放最后
  entries.sort((a, b) => a.seats.length - b.seats.length);
  const appleEntries: TWEntry[] = [...apples.entries()].sort((a, b) => a[1].length - b[1].length).map(([slot, seats]) => {
    const points = seats.length >= 2 ? 2 * seats.length : 0;
    seats.forEach((p) => (totals[p] += points));
    return { kind: "apple", slots: [slot], seats, points };
  });
  return { entries: [...entries, ...appleEntries], totals };
}

function freeze(s: TWState) {
  const answers = s.drafts.map((pairs) => ({ pairs: pairs.map((p) => [...p] as Pair), apple: appleOf(pairs) }));
  const { entries, totals } = scoreRound(answers);
  s.answers.push(answers);
  s.scores.push(totals);
  s.entries = entries;
  s.revealIndex = 0;
  s.phase = "REVEAL";
}

function finishReveal(s: TWState) {
  s.revealIndex = s.entries.length;
  s.phase = "ROUND_END";
  s.nextReady = [];
}
/** 往下亮一步；全亮过了才进结算，最后一组也看得到 */
function revealStep(s: TWState) {
  if (s.revealIndex >= s.entries.length) finishReveal(s);
  else s.revealIndex = stepEnd(s.entries, s.revealIndex);
}
function afterRound(s: TWState) {
  if (s.round < ROUNDS) return startNext(s);
  s.phase = "FINISHED";
  s.nextReady = [];
}

export function reduceTW(prev: TWState, c: TWCommand): TWState {
  const s = structuredClone(prev);
  ensure(Number.isInteger(c.seat) && c.seat >= 0 && c.seat < s.players.length, "座位无效");
  ensure(c.seq === s.seq[c.seat] + 1, "命令序号不连续");
  s.seq[c.seat] = c.seq;
  const d = s.drafts[c.seat];
  switch (c.type) {
    case "PAIR": {
      ensure(s.phase === "PAIRING", "现在不能配对");
      ensure(!s.submitted[c.seat], "已经提交，不能再改");
      const { a, b } = c;
      ensure(Number.isInteger(a) && Number.isInteger(b) && a >= 0 && b >= 0 && a < SLOTS && b < SLOTS && a !== b, "图片编号无效");
      ensure(d.length < PAIRS, "已经配满 5 对");
      ensure(!d.flat().includes(a) && !d.flat().includes(b), "这张图已经配过了");
      d.push([a, b]);
      break;
    }
    case "UNPAIR": {
      ensure(s.phase === "PAIRING" && !s.submitted[c.seat], "现在不能改");
      const i = d.findIndex((p) => p.includes(c.slot));
      ensure(i >= 0, "这张图还没配");
      d.splice(i, 1);
      break;
    }
    case "SUBMIT": {
      ensure(s.phase === "PAIRING", "现在不能提交");
      ensure(d.length === PAIRS, "要配满 5 对才能提交");
      s.submitted[c.seat] = true;
      if (s.submitted.every(Boolean)) freeze(s);
      break;
    }
    case "REVEAL_NEXT": {
      ensure(s.phase === "REVEAL", "不在揭晓阶段");
      revealStep(s);
      break;
    }
    case "REVEAL_ALL": {
      ensure(s.phase === "REVEAL", "不在揭晓阶段");
      finishReveal(s);
      break;
    }
    case "NEXT_ROUND": {
      ensure(s.phase === "ROUND_END", "现在不能进入下一轮");
      if (!s.nextReady.includes(c.seat)) s.nextReady.push(c.seat);
      if (s.nextReady.length === s.players.length) afterRound(s);
      break;
    }
    default: throw Error("未知操作");
  }
  assertInvariantsTW(s);
  return s;
}

function startNext(s: TWState) {
  s.round++;
  s.phase = "PAIRING";
  s.drafts = s.players.map(() => []);
  s.submitted = s.players.map(() => false);
  s.entries = [];
  s.revealIndex = 0;
  s.nextReady = [];
  draw(s);
}

/** 计时到：配对阶段冻结；揭晓阶段往下亮一步；结算阶段直接进入下一轮或终局。 */
export function timeoutTW(prev: TWState): TWState {
  const s = structuredClone(prev);
  if (s.phase === "PAIRING") freeze(s);
  else if (s.phase === "REVEAL") revealStep(s);
  else if (s.phase === "ROUND_END") afterRound(s);
  assertInvariantsTW(s);
  return s;
}

export function totalsTW(s: TWState) {
  return s.players.map((_, i) => s.scores.reduce((t, r, ri) => t + (ri < s.scores.length - (s.phase === "REVEAL" ? 1 : 0) ? r[i] : 0), 0));
}

export function viewForTW(s: TWState, seat: number) {
  const revealing = s.phase !== "PAIRING";
  const shown = s.entries.slice(0, s.revealIndex);
  // 揭晓中：只把已揭晓条目的分算进去
  const base = totalsTW(s);
  const live = s.players.map((_, i) => base[i] + (s.phase === "REVEAL" ? shown.reduce((t, e) => t + (e.seats.includes(i) ? e.points : 0), 0) : 0));
  return {
    round: s.round,
    phase: s.phase,
    players: s.players,
    slots: s.slots,
    myDraft: s.drafts[seat],
    submitted: s.submitted,
    entries: shown,
    entryCount: revealing ? s.entries.length : 0,
    stepCount: revealing ? stepCount(s.entries) : 0,
    revealIndex: s.revealIndex,
    totals: live,
    scores: s.phase === "REVEAL" ? s.scores.slice(0, -1) : s.scores,
    myAnswers: s.answers.map((r) => r[seat]),
    allAnswers: s.phase === "ROUND_END" || s.phase === "FINISHED" ? s.answers[s.answers.length - 1] : null,
    history: s.history,
    finalAnswers: s.phase === "FINISHED" ? s.answers : null,
    nextReady: s.nextReady,
  };
}
export type TWView = ReturnType<typeof viewForTW>;

export function assertInvariantsTW(s: TWState) {
  ensure(s.slots.length === SLOTS && new Set(s.slots).size === SLOTS, "图片数量错误");
  ensure(new Set(s.used).size === s.used.length, "同局图片重复");
  for (const d of s.drafts) {
    ensure(d.length <= PAIRS, "配对过多");
    const f = d.flat();
    ensure(new Set(f).size === f.length && f.every((x) => x >= 0 && x < SLOTS), "配对图片无效");
  }
  ensure(s.round >= 1 && s.round <= ROUNDS, "轮次错误");
}
