import { DECKS, MIN, MODES, type Mode } from "./data.ts";
import { judge, type Verdict } from "./judge.ts";

/** 牌都用编号表示，查 DECKS[mode][编号]。deck 从前面翻，赢来的放后面；open 最后一张在最上面。 */
export type Seat = { deck: number[]; open: number[]; out: boolean; /** 极限：这一轮按错几次 */ wrong: number };
export type Event =
  | { k: "deal" }
  | { k: "flip"; seat: number; card: number; /** 翻出来以后的局面编号 */ board: number }
  /** from：从哪几个座位收了明牌；bell：另外从铃下面收了几张 */
  | { k: "hit"; seat: number; verdict: Verdict; from: number[]; bell: number; /** 是在最后这张翻开之前按到的 */ before?: true }
  /** pay：依次赔给谁；bell：压到铃下面几张；to：最后一次铃按错，桌上的牌归谁 */
  | { k: "miss"; seat: number; verdict: Verdict; pay: number[]; bell: number; to: number | null; before?: true }
  | { k: "out"; seat: number }
  | { k: "last"; by: "rule" | "time" }
  | { k: "recycle" }
  | { k: "over"; winners: number[] };
export type State = {
  schema: 1; mode: Mode;
  /** last：最后一次铃；all：打到一个人拿光 */
  ending: "last" | "all";
  seats: Seat[];
  /** 极限：压在铃下面的牌，和是谁压的 */
  bell: { card: number; from: number }[];
  /** 轮到谁翻；-1 是谁都没有暗牌了，等一会儿没人按就 recycle */
  turn: number;
  /** 局面编号，每翻一张、每结算一次加 1 */
  board: number;
  /** 刚结算完，等下一张翻开才能按 */
  locked: boolean;
  /** 上一张翻开之前的判定；中间结算过就是 null */
  was: Verdict | null;
  last: "" | "rule" | "time";
  /** 连着几次没人按、收回重翻 */
  idle: number;
  over: boolean; winners: number[]; seq: number; log: (Event & { seq: number })[];
};
export type Rand = (n: number) => number;
const LOG = 60;

const fail = (message: string): never => { throw Error(message); };
function shuffle(cards: number[], rand: Rand) { for (let i = cards.length - 1; i > 0; i--) { const j = rand(i + 1); [cards[i], cards[j]] = [cards[j], cards[i]]; } return cards; }
function note(s: State, e: Event) { s.log.push({ ...e, seq: ++s.seq }); if (s.log.length > LOG) s.log.splice(0, s.log.length - LOG); }
const alive = (s: State) => s.seats.flatMap((p, i) => (p.out ? [] : [i]));
/** 从 from 起顺时针第一个还能翻牌的人 */
function nextFrom(s: State, from: number) { const n = s.seats.length; for (let k = 0; k < n; k++) { const i = (from + k) % n; if (!s.seats[i].out && s.seats[i].deck.length) return i; } return -1; }

export function setup(players: number, opts: { mode: Mode; ending: "last" | "all" }, rand: Rand): State {
  if (!Object.hasOwn(MODES, opts.mode)) fail("没有这种玩法");
  if (players < MIN || players > MODES[opts.mode].max) fail(`${MODES[opts.mode].name}要 ${MIN} 到 ${MODES[opts.mode].max} 个人`);
  const cards = shuffle(DECKS[opts.mode].map((_, i) => i), rand);
  const s: State = {
    schema: 1, mode: opts.mode, ending: players === 2 ? "all" : opts.ending, seats: Array.from({ length: players }, (_, i) => ({ deck: cards.filter((_, k) => k % players === i), open: [], out: false, wrong: 0 })),
    bell: [], turn: rand(players), board: 0, locked: true, was: null, last: "", idle: 0, over: false, winners: [], seq: 0, log: [],
  };
  note(s, { k: "deal" }); return s;
}
export const verdict = (s: State) => judge(s.mode, s.seats.map(p => (p.open.length ? DECKS[s.mode][p.open.at(-1)!] : null)));
export const total = (s: State) => s.bell.length + s.seats.reduce((n, p) => n + p.deck.length + p.open.length, 0);
/** 比输赢时算谁有几张：出局的不算 */
export const score = (s: State, i: number) => (s.seats[i].out ? 0 : s.seats[i].deck.length + s.seats[i].open.length);

export function flip(s: State, seat: number) {
  if (s.over) fail("这一局已经结束"); if (seat !== s.turn) fail("还没轮到你翻牌");
  s.was = s.locked ? null : verdict(s);
  const p = s.seats[seat], card = p.deck.shift()!; p.open.push(card);
  s.board++; s.locked = false; s.turn = nextFrom(s, seat + 1); note(s, { k: "flip", seat, card, board: s.board });
}
function finish(s: State) {
  s.over = true; s.locked = true; s.turn = -1; const top = Math.max(...s.seats.map((_, i) => score(s, i)));
  s.winners = alive(s).filter(i => score(s, i) === top); note(s, { k: "over", winners: s.winners });
}
/**
 * 按铃结算。before 为真时按翻最后一张之前的局面判（见 fair.ts）。
 * 谁最先按由房间那层决定，这里只管结算一个人。返回按对没有。
 */
export function ring(s: State, seat: number, before = false) {
  if (s.over) fail("这一局已经结束"); const p = s.seats[seat]; if (!p || p.out) fail("你已经出局了"); if (s.locked) fail("等下一张牌翻开再按");
  const v = before ? s.was ?? fail("那一刻已经过去了") : verdict(s), was = alive(s), finale = s.last, early = before ? { before: true as const } : {}; let from = seat, ended = false; s.idle = 0;
  if (v.ok) {
    const mine = s.bell.some(b => b.from === seat), take = s.seats.flatMap((q, i) => (q.open.length && (!mine || i === seat) ? [i] : [])), under = s.bell.length;
    for (const i of take) p.deck.push(...s.seats[i].open.splice(0)); p.deck.push(...s.bell.splice(0).map(b => b.card));
    for (const q of s.seats) q.wrong = 0; note(s, { k: "hit", seat, verdict: v, from: take, bell: under, ...(before ? { before: true as const } : {}) }); ended = !!finale;
  } else if (finale && was.length === 2 && (s.mode !== "junior" || finale === "time")) {
    const to = was.find(i => i !== seat)!; for (const q of s.seats) s.seats[to].deck.push(...q.open.splice(0));
    note(s, { k: "miss", seat, verdict: v, pay: [], bell: 0, to, ...early }); ended = true;
  } else if (s.mode === "extreme") {
    p.wrong++; const cards = p.open.splice(0); if (p.wrong > 1) { cards.push(...p.deck.splice(0)); p.out = true; }
    s.bell.push(...cards.map(card => ({ card, from: seat }))); note(s, { k: "miss", seat, verdict: v, pay: [], bell: cards.length, to: null, ...early }); from = seat + 1; ended = finale === "time";
  } else {
    const n = s.seats.length, pay: number[] = []; if (!p.deck.length) p.out = true;
    for (let k = 1; k < n && p.deck.length; k++) { const i = (seat + k) % n; if (!s.seats[i].out) { s.seats[i].deck.push(p.deck.shift()!); pay.push(i); } }
    note(s, { k: "miss", seat, verdict: v, pay, bell: 0, to: null, ...early }); from = s.turn < 0 ? seat + 1 : s.turn; ended = finale === "time";
  }
  s.board++; s.locked = true; s.was = null;
  for (const i of was) { const q = s.seats[i]; if (!q.out && !q.deck.length && !q.open.length) q.out = true; if (q.out) note(s, { k: "out", seat: i }); }
  const left = alive(s).length; if (ended || left < 2) { finish(s); return v.ok; }
  if (!s.last && s.ending === "last" && (s.mode === "junior" ? left < s.seats.length : left === 2)) { s.last = "rule"; note(s, { k: "last", by: "rule" }); }
  s.turn = nextFrom(s, from); return v.ok;
}
/** 时间到：下一次按铃结算完就结束。铃先锁住，好让大家看清这是最后一次 */
export function timeUp(s: State) { if (s.over || s.last === "time") return; s.last = "time"; s.board++; s.locked = true; s.was = null; note(s, { k: "last", by: "time" }); }
/** 谁都没有暗牌、又没人按铃：各自洗一洗翻回去。连着三次都没人按，或者时间已经到了，就直接数牌。 */
export function recycle(s: State, rand: Rand) {
  if (s.over || s.turn >= 0) fail("还有人能翻牌");
  if (++s.idle >= 3 || s.last === "time") { s.board++; finish(s); return; }
  for (const p of s.seats) if (!p.out) p.deck = shuffle(p.open.splice(0), rand);
  s.board++; s.locked = true; s.was = null; note(s, { k: "recycle" }); s.turn = nextFrom(s, rand(s.seats.length));
}
/** 发给玩家的样子：暗牌只给张数，不给是什么 */
export function viewFor(s: State) {
  return {
    mode: s.mode, ending: s.ending, turn: s.turn, board: s.board, locked: s.locked, last: s.last, over: s.over, winners: s.winners, seq: s.seq, log: s.log.slice(-16), bell: s.seats.map((_, i) => s.bell.filter(b => b.from === i).length),
    seats: s.seats.map((p, i) => ({ deck: p.deck.length, open: p.open.length, top: p.open.at(-1) ?? null, out: p.out, score: score(s, i) })),
  };
}
export type View = ReturnType<typeof viewFor>;
