import { CHAM, COPIES, CRAB, CROC, GOAL, HALVES, HERMIT, isWild, kindOf, LION, MANTIS, mateOf, MONKEY, OCTO, PARROT, PEACOCK, poolOf, type Opts } from "./data.ts";

export type Rng = (n: number) => number;
export type Side = "l" | "r";
/** draw 选一摞翻；choose 收下还是放回；place 必须收下，选左右；power 用不用本事；put 鹦鹉猜错放回哪摞；pair 两只变色龙塞哪摞；round 看这一轮的结果 */
export type Step = "draw" | "choose" | "place" | "power" | "put" | "pair" | "round" | "over";
export type Way = "four" | "lion" | "octopus";
export type Move =
  | { type: "DRAW"; deck: number } | { type: "KEEP"; side: Side } | { type: "BACK"; deck: number }
  | { type: "BITE"; card: number; deck: number } | { type: "SHIFT"; card: number; to: number } | { type: "SWAP"; card: number }
  | { type: "GUESS"; kind: number; deck: number } | { type: "PUT"; deck: number } | { type: "TRADE"; card: number; deck: number }
  | { type: "AGAIN" | "SKIP" } | { type: "PAIR"; deck: number };
export interface Proof { way: Way; /** 牌列里的第几张 */ at: number[] }
/** 桌上发生的事，全部是公开的，画面照着一件件演 */
export type Beat =
  | { t: "deal"; round: number; first: number }
  | { t: "turn"; seat: number; again?: true }
  | { t: "draw"; seat: number; deck: number; card: number; /** 这张必须收下 */ must?: true }
  | { t: "back"; seat: number; deck: number; card: number; /** 鹦鹉猜错放回去的 */ miss?: true }
  | { t: "place"; seat: number; card: number; side: Side }
  | { t: "bite"; seat: number; row: number; card: number; deck: number; /** 螳螂拿掉自己一张 */ own?: true }
  | { t: "shift"; seat: number; row: number; card: number; to: number }
  | { t: "swap"; seat: number; row: number; card: number; monkey: number }
  | { t: "guess"; seat: number; kind: number; deck: number; card: number; hit: boolean }
  | { t: "trade"; seat: number; row: number; card: number; fresh: number; deck: number }
  | { t: "pair"; seat: number; row: number; cards: number[]; deck: number }
  | { t: "again"; seat: number }
  | { t: "skip"; seat: number; kind: number }
  | { t: "refill"; to: number; n: number }
  | { t: "crown"; seat: number; full: boolean; proofs: Proof[]; row: number[] }
  | { t: "tie" }
  | { t: "win"; seats: number[] };
export interface State {
  opts: Opts; n: number; round: number; turn: number; first: number; active: number; step: Step;
  /** 两摞牌，第 0 张是最上面 */ decks: number[][]; rows: number[][];
  /** 翻出来还没有落下的牌 */ held: number | null; /** 刚打出、本事还没了结的牌 */ played: number | null; /** 这回合结束后再来一回合 */ again: boolean;
  pool: number; halves: number[]; full: number | null; winners: number[];
  /** 这一轮是谁赢的，平局是 null */ last: { seat: number | null; proofs: Proof[]; full: boolean } | null;
  /** 看过结果的人 */ ready: number[];
  log: { seq: number; b: Beat }[]; seq: number;
  stats: { ways: Record<Way, number>[]; rounds: number[]; powers: number[]; guess: number[] };
}
const fail = (m: string): never => { throw Error(m); };
export const shuffle = (a: number[], rng: Rng) => { for (let i = a.length - 1; i > 0; i--) { const j = rng(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const KEEP = 40;
const say = (s: State, b: Beat) => { s.log.push({ seq: ++s.seq, b }); if (s.log.length > KEEP) s.log.splice(0, s.log.length - KEEP); };

function deal(s: State, first: number, rng: Rng) {
  const all = shuffle(poolOf(s.opts).flatMap(k => Array.from({ length: COPIES }, (_, i) => k * COPIES + i)), rng);
  s.decks = [all.slice(0, 32), all.slice(32)]; s.rows = Array.from({ length: s.n }, () => []); s.held = s.played = null; s.again = false; s.last = null; s.ready = [];
  s.first = s.active = first; s.turn++; s.step = "draw"; say(s, { t: "deal", round: s.round, first });
}
export function setup(n: number, opts: Opts, rng: Rng, first = rng(n)): State {
  if (n < 2 || n > 5) fail("要 2 到 5 个人"); if (opts.team && n !== 4) fail("两两一队要正好 4 个人");
  const s: State = { opts, n, round: 1, turn: 0, first, active: first, step: "draw", decks: [[], []], rows: [], held: null, played: null, again: false, pool: HALVES, halves: Array(n).fill(0), full: null, winners: [], last: null, ready: [], log: [], seq: 0, stats: { ways: Array.from({ length: n }, () => ({ four: 0, lion: 0, octopus: 0 })), rounds: Array(n).fill(0), powers: Array(n).fill(0), guess: Array(n).fill(0) } };
  deal(s, first, rng); return s;
}

/* ── 怎么算凑成 ── */
/** 一列牌满足哪几种赢法，各给出一份看得见的证据 */
export function proofs(row: readonly number[]): Proof[] {
  const k = row.map(kindOf), out: Proof[] = [];
  for (let i = 0; i + 4 <= k.length; i++) { const real = new Set(k.slice(i, i + 4).filter(x => !isWild(x))); if (real.size <= 1) { out.push({ way: "four", at: [i, i + 1, i + 2, i + 3] }); break; } }
  if (k.includes(LION)) {
    const at = [k.indexOf(LION)], seen = new Set([LION]); k.forEach((x, i) => { if (!isWild(x) && !seen.has(x)) { seen.add(x); at.push(i); } }); k.forEach((x, i) => { if (isWild(x) && at.length < 7) at.push(i); });
    if (at.length >= 7) out.push({ way: "lion", at: at.slice(0, 7).sort((a, b) => a - b) });
  }
  if (k.includes(OCTO)) {
    const dig = (i: number, used: number[], at: number[]): number[] | null => {
      if (used.length === 3) return at; if (i + 1 >= k.length) return null; const a = k[i], b = k[i + 1];
      if (a === b || isWild(a) || isWild(b)) for (const x of isWild(a) && isWild(b) ? [CROC, PARROT, CRAB, LION, MONKEY, HERMIT, OCTO] : [isWild(a) ? b : a]) if (!used.includes(x)) { const r = dig(i + 2, [...used, x], [...at, i, i + 1]); if (r) return r; }
      return dig(i + 1, used, at);
    };
    const at = dig(0, [], []); if (at) out.push({ way: "octopus", at });
  }
  return out;
}

/* ── 牌堆 ── */
const left = (s: Pick<State, "decks">) => s.decks[0].length + s.decks[1].length;
/** 一摞空了，从另一摞最底下拿大约一半过来，顺序不变。只剩一张就不分了 */
function refill(s: State) { const e = s.decks.findIndex(d => !d.length), from = s.decks[1 - e]; if (e < 0 || from.length < 2) return; const n = Math.floor(from.length / 2); s.decks[e] = from.splice(from.length - n, n); say(s, { t: "refill", to: e, n }); }
const okDeck = (d: unknown): d is number => d === 0 || d === 1;
const where = (s: { rows: number[][] }, card: unknown) => { const r = s.rows.findIndex(x => x.includes(card as number)); return r < 0 ? null : { row: r, at: s.rows[r].indexOf(card as number) }; };

/** 刚打出的牌有没有事可做。没有就不问，直接往下走 */
export function usable(s: Pick<State, "rows" | "active" | "played"> & { left: number }): boolean {
  if (s.played === null) return false; const own = s.rows[s.active], n = s.rows.reduce((a, r) => a + r.length, 0);
  switch (kindOf(s.played)) {
    case CROC: case MONKEY: return n > 1; case PARROT: return s.left > 0; case CRAB: return s.rows.some(r => r.length > 1); case PEACOCK: return n > 0; case MANTIS: return true;
    case HERMIT: return own.some(c => kindOf(c) === CRAB || isWild(kindOf(c))); default: return false;
  }
}
/** 这会儿能不能放回去改翻另一摞 */
export const canBack = (s: { step: Step; left: number }) => s.step === "choose" && s.left > 0;

/* ── 往下走 ── */
const paired = (s: State) => s.rows.findIndex(r => r.filter(c => kindOf(c) === CHAM).length > 1);
/** 每件事做完都从这里过：先清掉成双的变色龙，再看本事，最后结束回合 */
function flow(s: State) {
  if (paired(s) >= 0) { s.step = "pair"; return; }
  if (s.played !== null && usable({ ...s, left: left(s) })) { if (kindOf(s.played) === PARROT || kindOf(s.played) === PEACOCK) refill(s); s.step = "power"; return; }
  s.played = null; endTurn(s);
}
function done(s: State) { s.stats.powers[s.active]++; s.played = null; flow(s); }
function endTurn(s: State) {
  const seat = s.active, got = proofs(s.rows[seat]);
  if (got.length) {
    const full = s.pool === 0; if (full) s.full = seat; else { s.pool--; s.halves[seat]++; }
    s.stats.rounds[seat]++; for (const p of got) s.stats.ways[seat][p.way]++; s.last = { seat, proofs: got, full }; say(s, { t: "crown", seat, full, proofs: got, row: [...s.rows[seat]] });
    if (full || s.halves[seat] >= GOAL) { s.winners = s.opts.team ? [seat, mateOf(seat)].sort() : [seat]; s.step = "over"; say(s, { t: "win", seats: s.winners }); } else s.step = "round"; return;
  }
  if (!left(s)) { s.last = { seat: null, proofs: [], full: false }; s.step = "round"; say(s, { t: "tie" }); return; }
  const again = s.again; s.again = false; if (!again) s.active = (seat + 1) % s.n; s.turn++; s.step = "draw"; say(s, { t: "turn", seat: s.active, ...(again ? { again } : {}) }); refill(s);
}
function place(s: State, side: Side) { const c = s.held!; s.held = null; if (side === "l") s.rows[s.active].unshift(c); else s.rows[s.active].push(c); s.played = c; say(s, { t: "place", seat: s.active, card: c, side }); flow(s); }

/** 看过结果了。全员看过就开下一轮；赢家的下一家先来，平局由上一轮先手的下一家先来 */
export function ready(s: State, seat: number, rng: Rng) { if (s.step !== "round") fail("现在不用按这个"); if (!s.ready.includes(seat)) s.ready.push(seat); if (s.ready.length >= s.n) nextRound(s, rng); }
export function nextRound(s: State, rng: Rng) { if (s.step !== "round") fail("这一轮还没打完"); const first = ((s.last?.seat ?? s.first) + 1) % s.n; s.round++; deal(s, first, rng); }

export function apply(s: State, seat: number, m: Move) {
  if (s.step === "over") fail("这局已经打完了"); if (s.step === "round") fail("先看完这一轮的结果"); if (seat !== s.active) fail("还没轮到你");
  const need = (step: Step, msg: string) => { if (s.step !== step) fail(msg); }, deck = (d: unknown) => okDeck(d) ? d : fail("没有这一摞牌"), side = (x: unknown) => x === "l" || x === "r" ? x : fail("只能放在最左边或最右边");
  /** 本事只能由刚打出的那一种牌来用 */
  const power = (k: number) => { need("power", "现在没有本事可以用"); if (kindOf(s.played!) !== k) fail("这张牌没有这个本事"); };
  const target = (card: unknown) => where(s, card) ?? fail("桌上没有这张牌");
  switch (m.type) {
    case "DRAW": { need("draw", "这回合已经翻过牌了"); const d = deck(m.deck); if (!s.decks[d].length) fail("这摞没有牌了"); const c = s.decks[d].shift()!; s.held = c; s.step = "choose"; say(s, { t: "draw", seat, deck: d, card: c }); break; }
    case "KEEP": { if (s.step !== "choose" && s.step !== "place") fail("现在没有牌要收下"); place(s, side(m.side)); break; }
    case "BACK": {
      need("choose", s.step === "place" ? "这张必须收下" : "现在不能放回"); const d = deck(m.deck); if (!left(s)) fail("没有别的牌可以翻了，只能收下");
      s.decks[d].unshift(s.held!); say(s, { t: "back", seat, deck: d, card: s.held! }); s.held = null; const o = 1 - d; if (!s.decks[o].length) refill(s);
      const c = s.decks[o].shift()!; s.held = c; s.step = "place"; say(s, { t: "draw", seat, deck: o, card: c, must: true }); break;
    }
    case "BITE": {
      need("power", "现在没有本事可以用"); const k = kindOf(s.played!); if (k !== CROC && k !== MANTIS) fail("这张牌没有这个本事"); const at = target(m.card), d = deck(m.deck);
      if (k === CROC && m.card === s.played) fail("鳄鱼不能叼走自己"); if (k === MANTIS && at.row !== seat) fail("螳螂只能拿掉自己牌列里的一张");
      s.rows[at.row].splice(at.at, 1); s.decks[d].push(m.card); say(s, { t: "bite", seat, row: at.row, card: m.card, deck: d, ...(k === MANTIS ? { own: true as const } : {}) }); done(s); break;
    }
    case "SHIFT": {
      power(CRAB); const at = target(m.card), row = s.rows[at.row]; if (!Number.isInteger(m.to) || m.to < 0 || m.to >= row.length) fail("挪不到那里"); if (m.to === at.at) fail("它本来就在那里");
      row.splice(at.at, 1); row.splice(m.to, 0, m.card); say(s, { t: "shift", seat, row: at.row, card: m.card, to: m.to }); done(s); break;
    }
    case "SWAP": {
      power(MONKEY); const a = target(s.played!), b = target(m.card); if (m.card === s.played) fail("要和另一张牌换");
      s.rows[a.row][a.at] = m.card; s.rows[b.row][b.at] = s.played!; say(s, { t: "swap", seat, row: b.row, card: m.card, monkey: s.played! }); done(s); break;
    }
    case "GUESS": {
      power(PARROT); if (!poolOf(s.opts).includes(m.kind)) fail("这局没有这种动物"); const d = deck(m.deck); if (!s.decks[d].length) fail("这摞没有牌了");
      const c = s.decks[d].shift()!, k = kindOf(c), hit = k === m.kind || isWild(k); s.stats.powers[seat]++; if (hit) s.stats.guess[seat]++; s.held = c; s.played = null; s.step = hit ? "place" : "put"; say(s, { t: "guess", seat, kind: m.kind, deck: d, card: c, hit }); break;
    }
    case "PUT": { need("put", "现在没有牌要放回"); const d = deck(m.deck); s.decks[d].unshift(s.held!); say(s, { t: "back", seat, deck: d, card: s.held!, miss: true }); s.held = null; flow(s); break; }
    case "TRADE": {
      power(PEACOCK); const at = target(m.card), d = deck(m.deck); s.decks[d].push(m.card); const c = s.decks[d].shift()!; s.rows[at.row][at.at] = c; say(s, { t: "trade", seat, row: at.row, card: m.card, fresh: c, deck: d }); done(s); break;
    }
    case "AGAIN": { power(HERMIT); s.again = true; say(s, { t: "again", seat }); done(s); break; }
    case "SKIP": { need("power", "现在没有要跳过的"); if (kindOf(s.played!) === MANTIS) fail("螳螂必须拿掉自己的一张牌"); say(s, { t: "skip", seat, kind: kindOf(s.played!) }); s.played = null; flow(s); break; }
    case "PAIR": { need("pair", "现在没有成双的变色龙"); const d = deck(m.deck), r = paired(s), two = s.rows[r].filter(c => kindOf(c) === CHAM); s.rows[r] = s.rows[r].filter(c => kindOf(c) !== CHAM); s.decks[d].push(...two); say(s, { t: "pair", seat, row: r, cards: two, deck: d }); if (s.played !== null && !where(s, s.played)) s.played = null; flow(s); break; }
    default: fail("没有这个操作");
  }
}

/** 所有人看到的都一样：牌堆只有张数，没翻开的牌谁也不知道 */
export interface View extends Omit<State, "decks"> { decks: number[] }
export function viewFor(s: State): View { const { decks, ...rest } = s; return { ...rest, decks: decks.map(d => d.length) }; }
