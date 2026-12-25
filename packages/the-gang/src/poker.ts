/** 一张牌：0–51 是四种花色的 2 到 A，52、53 是小丑，54 是专家牌「多出来的 J」，算 J 但没有花色。 */
export type Card = number;
export const JACK = 54;
export const SUITS = ["♠", "♥", "♦", "♣"] as const;
export const SUIT_NAMES = ["黑桃", "红桃", "方块", "梅花"] as const;
export const isJoker = (c: Card) => c === 52 || c === 53;
export const rankOf = (c: Card) => c === JACK ? 11 : (c >> 2) + 2;
export const suitOf = (c: Card) => c === JACK ? -1 : c & 3;
export const cardOf = (rank: number, suit: number): Card => (rank - 2) * 4 + suit;
export const rankText = (r: number) => r <= 10 ? String(r) : "JQKA"[r - 11];
export const cardText = (c: Card) => isJoker(c) ? "小丑" : c === JACK ? "没有花色的 J" : SUITS[suitOf(c)] + rankText(rankOf(c));
export const isFace = (c: Card) => !isJoker(c) && rankOf(c) >= 11 && rankOf(c) <= 13;

/** 牌型从小到大，1 到 10 */
export const CATS = ["", "高牌", "一对", "两对", "三条", "顺子", "同花", "葫芦", "四条", "同花顺", "皇家同花顺"] as const;
const B = 15, P5 = B ** 5;
/** 打手的「压过同牌型」夹在牌型和点数中间，所以牌型乘 2 留一位出来 */
const pack = (cat: number, a = 0, b = 0, c = 0, d = 0, e = 0) => cat * 2 * P5 + (((a * B + b) * B + c) * B + d) * B + e;
export const muscle = (key: number) => key + P5;
export const catOf = (key: number) => Math.floor(key / (2 * P5));
export const kickersOf = (key: number) => { let x = key % P5; const out: number[] = []; for (let i = 0; i < 5; i++) { out.unshift(x % B); x = Math.floor(x / B); } return out.filter(Boolean); };

const cnt = new Int8Array(16), bits = new Int32Array(4), num = new Int8Array(4);
const run = (m: number) => { if (m & (1 << 14)) m |= 2; for (let hi = 14; hi >= 5; hi--) if (((m >> (hi - 4)) & 31) === 31) return hi; return 0; };
/** 从手上这些牌里挑最好的五张，返回能直接比大小的数。不到五张也能比（刚发牌的时候）。 */
export function score(cards: readonly Card[]): number {
  cnt.fill(0); bits.fill(0); num.fill(0); let all = 0;
  for (const c of cards) { const r = c === 54 ? 11 : (c >> 2) + 2; cnt[r]++; all |= 1 << r; if (c !== 54) { bits[c & 3] |= 1 << r; num[c & 3]++; } }
  let flush = -1; for (let s = 0; s < 4; s++) if (num[s] >= 5) flush = s;
  if (flush >= 0) { const hi = run(bits[flush]); if (hi) return hi === 14 ? pack(10) : pack(9, hi); }
  let four = 0, three = 0, p1 = 0, p2 = 0;
  for (let r = 14; r >= 2; r--) { const n = cnt[r]; if (n >= 4) { if (!four) four = r; else if (!p1) p1 = r; } else if (n === 3) { if (!three) three = r; else if (!p1) p1 = r; } else if (n === 2) { if (!p1) p1 = r; else if (!p2) p2 = r; } }
  const top = (k: number, a = 0, b = 0) => { const out = [0, 0, 0, 0, 0]; let i = 0; for (let r = 14; r >= 2 && i < k; r--) if (cnt[r] && r !== a && r !== b) out[i++] = r; return out; };
  // 五张 J：四条 J，再拿一张最大的当踢脚，可以就是第五张 J
  if (four) { const k = top(1, four)[0]; return pack(8, four, cnt[four] > 4 ? Math.max(four, k) : k); }
  if (three && p1) return pack(7, three, p1);
  if (flush >= 0) { const out: number[] = []; for (let r = 14; r >= 2 && out.length < 5; r--) if (bits[flush] >> r & 1) out.push(r); return pack(6, ...out as [number]); }
  const hi = run(all); if (hi) return pack(5, hi);
  if (three) { const k = top(2, three); return pack(4, three, k[0], k[1]); }
  if (p1 && p2) return pack(3, p1, p2, top(1, p1, p2)[0]);
  if (p1) { const k = top(3, p1); return pack(2, p1, k[0], k[1], k[2]); }
  const k = top(5); return pack(1, k[0], k[1], k[2], k[3], k[4]);
}
/** 手牌 own，加上几摞公开的牌（平常一摞一张，小丑变出来的一摞有两三张，只能用其中一张）。
 *  omaha：正好用两张手牌、三张公共牌。返回最好的分数和用了哪几摞的第几张。 */
export function best(own: readonly Card[], stacks: readonly (readonly Card[])[], omaha = false): { key: number; from: Card[] } {
  let key = -1, from: Card[] = []; const pick: Card[] = [];
  const test = () => {
    if (!omaha) { const all = [...own, ...pick], k = score(all); if (k > key) { key = k; from = all; } return; }
    const mine = pairs(own), three = triples(pick);
    for (const a of mine) for (const b of three) { const all = [...a, ...b], k = score(all); if (k > key) { key = k; from = all; } }
  };
  const go = (i: number) => { if (i === stacks.length) { test(); return; } for (const c of stacks[i]) { pick.push(c); go(i + 1); pick.pop(); } };
  go(0); return { key, from };
}
const pairs = (x: readonly Card[]) => { if (x.length < 3) return [x]; const out: Card[][] = []; for (let i = 0; i < x.length; i++) for (let j = i + 1; j < x.length; j++) out.push([x[i], x[j]]); return out; };
const triples = (x: readonly Card[]) => { if (x.length < 4) return [x]; const out: Card[][] = []; for (let i = 0; i < x.length; i++) for (let j = i + 1; j < x.length; j++) for (let k = j + 1; k < x.length; k++) out.push([x[i], x[j], x[k]]); return out; };
/** 具体是哪五张，给画面圈出来用 */
export function five(from: readonly Card[], key: number): Card[] {
  if (from.length <= 5) return [...from]; const goal = key % (2 * P5) >= P5 ? key - P5 : key, n = from.length;
  for (let m = 0; m < 1 << n; m++) { const p = from.filter((_, i) => m >> i & 1); if (p.length === 5 && score(p) === goal) return p; } return [];
}
/** 五张里真正凑成牌型的那几张，剩下的是踢脚。高牌一张都不算 */
export function core(cards: readonly Card[], key: number): Card[] {
  const c = catOf(key), k = kickersOf(key); if (c === 1) return []; const ranks = c === 2 || c === 4 || c === 8 ? k.slice(0, 1) : c === 3 ? k.slice(0, 2) : null; return ranks ? cards.filter(x => ranks.includes(rankOf(x))) : [...cards];
}
/** 「一对 8」「葫芦 K 带 3」 */
export function handText(key: number): string {
  const c = catOf(key), k = kickersOf(key).map(rankText), n = CATS[c];
  if (c === 10) return n; if (c === 9 || c === 5) return `${k[0]} 顶${n}`; if (c === 8 || c === 4 || c === 2) return `${n} ${k[0]}`;
  if (c === 7) return `葫芦 ${k[0]} 带 ${k[1]}`; if (c === 3) return `两对 ${k[0]} 和 ${k[1]}`; return `${n} ${k[0]}`;
}
/** 同一种牌型靠什么分大小：剩下的踢脚 */
export function kickText(key: number): string {
  const c = catOf(key), k = kickersOf(key).map(rankText), skip = { 1: 1, 2: 1, 3: 2, 4: 1, 6: 1, 8: 1 }[c]; const rest = skip === undefined ? [] : k.slice(skip); return rest.join(" ");
}
