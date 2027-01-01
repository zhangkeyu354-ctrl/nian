import { ARTISTS, artistOf, BONUS, CARDS, CASH, DEAL, FIFTH, MAX, MIN, SEASONS, typeOf, type Opts, type Type } from "./data.ts";

/** 返回 0 到 n-1 的随机整数 */
export type Rng = (n: number) => number;
/** play 选画，show 挂上墙，pair 配双拍，price 定价，bid 竞拍，sold 成交，ghost 要不要翻，stop 收场，season 看这一季的账，over 终局 */
export type Step = "play" | "show" | "pair" | "price" | "bid" | "sold" | "ghost" | "stop" | "season" | "over";
/** to 为 -1 是付给银行 */
export type Pay = { to: number; n: number };
export type Result = { winner: number; price: number; pays: Pay[]; /** 双拍没人配，第一位卖家白拿 */ lone?: true };
export type Lot = {
  no: number; cards: number[]; sellers: number[]; type: Type;
  /** 没人的席位翻出来的，不拍卖 */ ghost?: true;
  /** 现在的价，和是谁出的 */ bid: number; by: number | null;
  /** 轮流表态时轮到谁 */ ask: number | null;
  /** 已经不跟的人 */ out: number[]; /** 每个人最近一次喊的价 */ said: (number | null)[];
  /** 暗标：每个人写的数，null 是还没写好 */ bids: (number | null)[] | null;
  /** 双拍：每个人悄悄交的决定，画的编号、-1 不配、null 还没决定 */ pairs: (number | null)[] | null;
  result: Result | null; /** 第几张画惹的收场，这一件不卖 */ unsold?: true;
};
export type Why = "fifth" | "last" | "empty";
export type Season = { counts: number[]; rank: number[]; bonus: number[]; value: number[]; own: number[][]; earn: number[]; why: Why };
export type Entry = { season: number; cards: number[]; sellers: number[]; type: Type; ghost?: true; winner: number | null; price: number; pays: Pay[] };
export type State = {
  n: number; opts: Opts; seq: number; lots: number; step: Step; season: number;
  /** 轮到第几席。两个人时有四席，单数席没人 */ turn: number; start: number;
  cash: number[]; hands: number[][]; ghosts: number[][]; deck: number[]; own: number[][]; counts: number[];
  lot: Lot | null; why: Why | null; ask: number | null; ready: number[]; seasons: Season[]; log: Entry[];
};
export type Move = { type: "PLAY"; card: number } | { type: "PAIR"; card: number } | { type: "SKIP" } | { type: "PRICE"; n: number } | { type: "BID"; n: number } | { type: "PASS" } | { type: "FLIP" };

const no = (m: string): never => { throw Error(m); };
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const sum = (a: readonly number[]) => a.reduce((x, y) => x + y, 0);
export const seatsOf = (s: Pick<State, "n">) => s.n === 2 ? 4 : s.n;
/** 这一席是哪位玩家，没人就是 -1 */
export const playerAt = (s: Pick<State, "n">, seat: number) => s.n === 2 ? seat % 2 ? -1 : seat / 2 : seat;
const seatOf = (s: Pick<State, "n">, p: number) => s.n === 2 ? p * 2 : p;
const clockwise = (n: number, from: number) => range(n).map(i => (from + 1 + i) % n);
const sellerOf = (l: Lot) => l.sellers.at(-1)!;
const noHands = (s: State) => s.hands.every(h => !h.length);

export function setup(n: number, opts: Opts, rng: Rng, first = rng(n)): State {
  if (!Number.isInteger(n) || n < MIN || n > MAX) no(`需要 ${MIN} 到 ${MAX} 个人`);
  const deck = CARDS.map(c => c.id); for (let i = deck.length - 1; i > 0; i--) { const j = rng(i + 1); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  const s: State = {
    n, opts: { ...opts }, seq: 0, lots: 0, step: "play", season: 0, turn: 0, start: 0, cash: Array(n).fill(CASH), hands: range(n).map(() => []),
    ghosts: n === 2 ? [[], []] : n === 3 && opts.ghost ? [[]] : [], deck, own: [], counts: [], lot: null, why: null, ask: null, ready: [], seasons: [], log: [],
  };
  s.start = seatOf(s, first); open(s); return s;
}
/** 新一季：发牌，从 start 那一席起找第一个有牌的 */
function open(s: State) {
  const d = s.n === 3 && s.opts.ghost ? 4 : s.n, per = DEAL[d][s.season];
  for (let i = 0; i < per; i++) for (const h of [...s.hands, ...s.ghosts]) { const c = s.deck.pop(); if (c !== undefined) h.push(c); }
  s.own = range(s.n).map(() => []); s.counts = Array(5).fill(0); s.lot = null; s.why = null; s.ready = [];
  if (noHands(s)) { s.step = "over"; s.seq++; return; }
  s.turn = (s.start + seatsOf(s) - 1) % seatsOf(s); next(s);
}
/** 往左找下一席：有牌的玩家来卖，没人的席位自动翻一张 */
function next(s: State) {
  if (noHands(s)) return stop(s, "empty");
  const m = seatsOf(s);
  for (let i = 1; i <= m; i++) {
    const seat = (s.turn + i) % m, p = playerAt(s, seat);
    if (p >= 0 && s.hands[p].length) { s.turn = seat; s.lot = null; s.step = "play"; s.ask = p; s.seq++; return; }
    if (p < 0 && s.ghosts[(seat - 1) / 2].length) { s.turn = seat; return flip(s, (seat - 1) / 2); }
  }
  stop(s, "empty");
}
function hang(s: State, card: number, seller: number, ghost?: true) {
  if (!s.lot || ghost) s.lot = { no: ++s.lots, cards: [], sellers: [], type: typeOf(card), bid: 0, by: null, ask: null, out: [], said: Array(s.n).fill(null), bids: null, pairs: null, result: null, ...(ghost ? { ghost } : {}) };
  const l = s.lot; l.cards.push(card); if (!ghost) l.sellers.push(seller); l.type = typeOf(card); l.pairs = null; s.counts[artistOf(card)]++; s.ask = null; s.step = "show"; s.seq++;
}
function flip(s: State, pile: number) { hang(s, s.ghosts[pile].pop()!, -1, true); }
function stop(s: State, why: Why) { s.why = why; if (s.lot && !s.lot.result && !s.lot.ghost) { s.lot.unsold = true; record(s); } s.ask = null; s.step = "stop"; s.seq++; }
function record(s: State) { const l = s.lot!, r = l.result; s.log.push({ season: s.season, cards: [...l.cards], sellers: [...l.sellers], type: l.type, winner: r?.winner ?? null, price: r?.price ?? 0, pays: r?.pays ?? [], ...(l.ghost ? { ghost: true } : {}) }); }

/** 双拍能配的画：同一位画家，本身不是双拍 */
export const matches = (hand: readonly number[], first: number) => hand.filter(c => artistOf(c) === artistOf(first) && typeOf(c) !== "double");
/** 现在能挂出来卖的画。两个人玩时，双拍要手里有能配的才能卖；手里只剩这样的双拍，就照样能卖 */
export function sellable(hand: readonly number[], n: number) { const ok = n === 2 ? hand.filter(c => typeOf(c) !== "double" || matches(hand, c).length) : [...hand]; return ok.length ? ok : [...hand]; }
function askPair(s: State) {
  const l = s.lot!;
  // 两个人时只有自己能配自己的
  l.pairs = s.hands.map((h, i) => (s.n === 2 && i !== l.sellers[0]) || !matches(h, l.cards[0]).length ? -1 : null);
  s.step = "pair"; s.seq++;
}
function auction(s: State) {
  const l = s.lot!, me = sellerOf(l); l.bid = 0; l.by = null; l.out = []; l.said = Array(s.n).fill(null); l.ask = null; l.bids = null;
  if (l.type === "fixed") { if (!s.cash[me] && s.opts.zero === "keep") return close(s, me, 0); s.step = "price"; s.ask = me; s.seq++; return; }
  if (l.type === "sealed") l.bids = s.cash.map(c => c ? null : 0);
  if (l.type === "once") l.ask = clockwise(s.n, me)[0];
  s.step = "bid"; s.ask = l.ask; s.seq++; if (l.bids?.every(b => b !== null)) reveal(s);
}
/** 每个人该付给谁。自己那一份付给银行 */
export function payment(price: number, sellers: readonly number[], winner: number, split: Opts["split"]): Pay[] {
  if (!price) return []; const [a, b] = [sellers[0], sellers.at(-1)!], shares: [number, number][] = a === b || split === "second" ? [[b, price]] : [[a, Math.floor(price / 2)], [b, Math.ceil(price / 2)]];
  return shares.filter(x => x[1]).map(([to, n]) => ({ to: to === winner ? -1 : to, n }));
}
function close(s: State, winner: number, price: number, lone?: true) {
  const l = s.lot!; if (price > s.cash[winner]) no("余额不够");
  const pays = payment(price, l.sellers, winner, s.opts.split); s.cash[winner] -= price; for (const p of pays) if (p.to >= 0) s.cash[p.to] += p.n;
  s.own[winner].push(...l.cards); l.result = { winner, price, pays, ...(lone ? { lone } : {}) }; l.ask = null; s.ask = null; s.step = "sold"; s.seq++; record(s);
}
function reveal(s: State) {
  const l = s.lot!, me = sellerOf(l), bids = l.bids as number[], top = Math.max(...bids); if (!top) return close(s, me, 0);
  // 一样高：卖家优先，再从卖家左边顺时针数
  const who = [me, ...clockwise(s.n, me)].find(i => bids[i] === top)!; l.bid = top; l.by = who; close(s, who, top);
}
function passOn(s: State) {
  const l = s.lot!, me = sellerOf(l), order = l.type === "fixed" ? clockwise(s.n, me).filter(i => i !== me) : clockwise(s.n, me), i = order.indexOf(l.ask!) + 1;
  if (i < order.length) { l.ask = s.ask = order[i]; s.seq++; return; }
  if (l.type === "fixed") close(s, me, l.bid); else close(s, l.by ?? me, l.bid);
}
/** 轮到的人其实没得选（钱不够），替他跳过 */
const broke = (s: State) => { const l = s.lot; if (s.step !== "bid" || !l || l.ask === null) return false; return l.type === "fixed" ? s.cash[l.ask] < l.bid : s.cash[l.ask] <= l.bid; };
const allOut = (s: State) => { const l = s.lot!; return range(s.n).every(i => i === l.by || l.out.includes(i) || s.cash[i] <= l.bid); };

export type Auto = "show" | "flip" | "pair" | "pass" | "hammer" | "sold" | "reveal" | "stop" | null;
/** 现在是不是不用等人、自己会往下走的时候 */
export function auto(s: State): Auto {
  const l = s.lot;
  if (s.step === "show") return l!.ghost ? "flip" : "show"; if (s.step === "sold") return l!.bids ? "reveal" : "sold"; if (s.step === "stop") return "stop";
  if (s.step === "pair") return l!.pairs!.every(x => x !== null) ? "pair" : null;
  if (s.step === "bid") return broke(s) ? "pass" : l!.type === "open" && allOut(s) ? "hammer" : null; return null;
}
/** 公开拍卖到点落槌也走这里 */
export function advance(s: State, rng: Rng) {
  const l = s.lot;
  switch (s.step) {
    case "show": {
      const full = s.counts[artistOf(l!.cards.at(-1)!)] >= FIFTH;
      if (l!.ghost) { record(s); return full ? stop(s, "fifth") : next(s); }
      if (full) return stop(s, "fifth"); if (noHands(s) && s.opts.last === "stop") return stop(s, "last");
      return l!.type === "double" ? askPair(s) : auction(s);
    }
    case "pair": {
      const who = [l!.sellers[0], ...clockwise(s.n, l!.sellers[0])].find(i => (l!.pairs![i] ?? -1) >= 0);
      if (who === undefined) return close(s, l!.sellers[0], 0, true);
      const c = l!.pairs![who]!; s.hands[who] = s.hands[who].filter(x => x !== c); hang(s, c, who); return;
    }
    case "bid": { if (broke(s)) return passOn(s); if (l!.type !== "open") no("还有人没表态"); return close(s, l!.by ?? sellerOf(l!), l!.bid); }
    case "sold": {
      const r = l!.result!, o = s.opts, me = sellerOf(l!); s.turn = seatOf(s, me);
      if (s.n === 3 && s.ghosts[0]?.length && !noHands(s) && (r.lone ? o.ghostLone : r.price > 0 || o.ghostFree)) { s.step = "ghost"; s.ask = o.ghostBy === "winner" ? r.winner : me; s.seq++; return; }
      return next(s);
    }
    case "stop": return settle(s);
    case "season": return nextSeason(s, rng);
    default: no("还在等人操作");
  }
}
/** 排名：多的在前，一样多时稀有的在前，一张都没有的不排 */
export const rankOf = (counts: readonly number[]) => range(5).filter(a => counts[a]).sort((a, b) => counts[b] - counts[a] || a - b).slice(0, 3);
/** 每位画家以前各季累计的牌子 */
export const marksOf = (seasons: readonly Season[]) => range(5).map(a => sum(seasons.map(x => x.bonus[a])));
/** 这样的张数收场，每幅画值多少 */
export function worth(counts: readonly number[], marks: readonly number[]) { const rank = rankOf(counts), v = Array(5).fill(0) as number[]; rank.forEach((a, i) => { v[a] = marks[a] + BONUS[i]; }); return v; }
function settle(s: State) {
  const marks = marksOf(s.seasons), rank = rankOf(s.counts), bonus = Array(5).fill(0) as number[]; rank.forEach((a, i) => { bonus[a] = BONUS[i]; });
  const value = worth(s.counts, marks), earn = s.own.map(o => sum(o.map(c => value[artistOf(c)]))); earn.forEach((e, i) => { s.cash[i] += e; });
  s.seasons.push({ counts: [...s.counts], rank, bonus, value, own: s.own.map(o => [...o]), earn, why: s.why! });
  // 下一季从最后亮牌的人左边开始
  const l = s.lot, last = l && !l.ghost && l.sellers.length ? seatOf(s, l.sellers.at(-1)!) : s.turn; s.start = (last + 1) % seatsOf(s);
  s.ready = []; s.ask = null; s.step = "season"; s.seq++;
}
function nextSeason(s: State, _rng: Rng) { if (s.season >= SEASONS - 1) { s.step = "over"; s.lot = null; s.seq++; return; } s.season++; open(s); }
export function ready(s: State, p: number) { if (s.step !== "season" || s.ready.includes(p)) return; s.ready.push(p); }

/** 现在等哪几位 */
export function waiting(s: State): number[] {
  const l = s.lot; if (auto(s)) return [];
  switch (s.step) {
    case "play": case "price": case "ghost": return [s.ask!];
    case "pair": return range(s.n).filter(i => l!.pairs![i] === null);
    case "bid": return l!.bids ? range(s.n).filter(i => l!.bids![i] === null) : l!.ask !== null ? [l!.ask] : range(s.n).filter(i => i !== l!.by && !l!.out.includes(i) && s.cash[i] > l!.bid);
    case "season": return range(s.n).filter(i => !s.ready.includes(i));
    default: return [];
  }
}
const whole = (v: unknown, lo: number, hi: number) => { if (typeof v !== "number" || !Number.isInteger(v)) return no("要写整数"); if (v < lo) no(lo ? `最少 ${lo} 万` : "不能写负数"); if (v > hi) no(`你只有 ${hi} 万`); return v; };
export function apply(s: State, p: number, m: Move) {
  const l = s.lot, cash = s.cash[p]; if (!Number.isInteger(p) || p < 0 || p >= s.n) no("请先坐下");
  switch (m.type) {
    case "PLAY": {
      if (s.step !== "play" || s.ask !== p) no("还没轮到你卖画"); if (!s.hands[p].includes(m.card)) no("你手里没有这幅画"); if (!sellable(s.hands[p], s.n).includes(m.card)) no("两个人玩时，手里有能配的才能卖双拍");
      s.hands[p] = s.hands[p].filter(c => c !== m.card); s.lot = null; return hang(s, m.card, p);
    }
    case "PAIR": case "SKIP": {
      if (m.type === "SKIP" && s.step === "ghost") { if (s.ask !== p) no("不由你决定"); return next(s); }
      if (s.step !== "pair" || l!.pairs![p] !== null) no("现在不用配画");
      if (m.type === "PAIR" && !matches(s.hands[p], l!.cards[0]).includes(m.card)) no("要配同一位画家、不是双拍的画");
      l!.pairs![p] = m.type === "PAIR" ? m.card : -1; s.seq++; return;
    }
    case "FLIP": { if (s.step !== "ghost" || s.ask !== p) no("现在不能翻"); return flip(s, 0); }
    case "PRICE": {
      if (s.step !== "price" || s.ask !== p) no("现在不用定价"); l!.bid = whole(m.n, cash ? 1 : 0, cash); l!.by = p; s.step = "bid"; l!.ask = s.ask = clockwise(s.n, p)[0]; s.seq++; return;
    }
    case "BID": {
      if (s.step !== "bid") no("现在不能出价");
      if (l!.type === "sealed") { if (l!.bids![p] !== null) no("你已经封好了"); l!.bids![p] = whole(m.n, 0, cash); s.seq++; if (l!.bids!.every(b => b !== null)) reveal(s); return; }
      if (l!.type === "fixed") { if (l!.ask !== p) no("还没问到你"); if (m.n !== l!.bid) no("价钱是定好的"); if (cash < l!.bid) no("你的钱不够"); l!.by = p; return close(s, p, l!.bid); }
      if (l!.type === "once" && l!.ask !== p) no("还没轮到你出价"); if (l!.by === p) no("现在最高价就是你的");
      if (typeof m.n === "number" && m.n <= l!.bid) no(`已经有人出到 ${l!.bid} 万，要更高才行`); l!.bid = whole(m.n, l!.bid + 1, cash); l!.by = p; l!.said[p] = l!.bid;
      if (l!.type === "once") return passOn(s); l!.out = l!.out.filter(i => i !== p); s.seq++; return;
    }
    case "PASS": {
      if (s.step !== "bid") no("现在不用表态"); if (l!.type === "sealed") return apply(s, p, { type: "BID", n: 0 });
      if (l!.type !== "open") { if (l!.ask !== p) no("还没轮到你"); l!.out.push(p); return passOn(s); }
      if (l!.by === p) no("现在最高价就是你的"); if (!l!.out.includes(p)) { l!.out.push(p); s.seq++; } return;
    }
    default: no("没有这个操作");
  }
}
/** 终局名次：钱多的在前，一样多就并列 */
export function finals(s: Pick<State, "cash">) { const rank = s.cash.map((_, i) => i).sort((a, b) => s.cash[b] - s.cash[a]); return { rank, winners: rank.filter(i => s.cash[i] === s.cash[rank[0]]) }; }

export type View = Omit<State, "hands" | "ghosts" | "deck" | "cash" | "lot" | "opts"> & {
  opts: Opts; /** 别人的是 null，除非现金公开或打完了 */ cash: (number | null)[]; hand: number[]; held: number[]; ghosts: number[]; marks: number[]; value: number[]; auto: Auto; waiting: number[];
  lot: (Omit<Lot, "bids" | "pairs"> & { bids: (number | null)[] | null; /** 暗标谁写好了 */ done: number[]; /** 我在双拍里的决定 */ mine: number | null }) | null;
};
/** me 为 -1 是旁观 */
export function viewFor(s: State, me: number): View {
  const { hands, ghosts, deck: _, cash, lot: l, ...rest } = structuredClone(s), marks = marksOf(s.seasons), all = s.opts.cash === "open" || s.step === "over", shown = s.step === "sold";
  // 双拍里谁有画可配、谁交了决定都不能说；等谁也只告诉本人
  const wait = waiting(s), secret = s.step === "pair";
  return {
    ...rest, cash: cash.map((c, i) => all || i === me ? c : null), hand: hands[me] ?? [], held: hands.map(h => h.length), ghosts: ghosts.map(g => g.length), marks, value: worth(s.counts, marks), auto: secret ? null : auto(s), waiting: secret ? wait.filter(i => i === me) : wait,
    lot: l && { ...l, bids: l.bids && (shown ? l.bids : l.bids.map((b, i) => i === me ? b : null)), done: l.bids ? range(s.n).filter(i => l.bids![i] !== null) : [], mine: l.pairs?.[me] ?? null, pairs: undefined } as View["lot"],
  };
}
export const nameOfArtist = (a: number) => ARTISTS[a].name;
