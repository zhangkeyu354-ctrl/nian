/** 牌、牌型、大小。一张牌是一个数：第几副 × 54 + 花色点数。0–51 是 2 到 A 各四门（黑桃、红桃、梅花、方块），52 小王，53 大王 */
export type Kind = "one" | "two" | "three" | "full" | "run" | "tube" | "plate" | "bomb" | "flush" | "kings";
export const NAME: Record<Kind, string> = { one: "单张", two: "对子", three: "三张", full: "三带二", run: "顺子", tube: "三连对", plate: "钢板", bomb: "炸弹", flush: "同花顺", kings: "天王炸" };
/** cards 按摆出来的顺序；face 是每张牌当什么用（逢人配会变），和 cards 一一对应 */
export interface Play { k: Kind; key: number; cards: number[]; face: number[] }
export const SMALL = 16, BIG = 17;
export const kindOf = (c: number) => c % 54;
export const rank = (c: number) => { const k = c % 54; return k < 52 ? 2 + (k >> 2) : k - 36; };
export const suit = (c: number) => { const k = c % 54; return k < 52 ? k & 3 : -1; };
export const wild = (c: number, lv: number) => c % 54 === (lv - 2) * 4 + 1;
/** 单看点数的大小：级牌在 A 上面、小王下面 */
export const order = (r: number, lv: number) => r === lv ? 15 : r;
export const weigh = (c: number, lv: number) => order(rank(c), lv);
export const label = (r: number) => r === SMALL ? "小王" : r === BIG ? "大王" : r === 14 || r === 1 ? "A" : r === 13 ? "K" : r === 12 ? "Q" : r === 11 ? "J" : String(r);
export const deckOf = (decks: number) => Array.from({ length: decks * 54 }, (_, i) => i);
/** 从大到小理牌 */
export const sorted = (hand: readonly number[], lv: number) => [...hand].sort((a, b) => weigh(b, lv) - weigh(a, lv) || Number(wild(b, lv)) - Number(wild(a, lv)) || suit(a) - suit(b) || a - b);
/** 炸弹的力气，普通牌是 0。五张炸 < 同花顺 < 六张炸；两副牌四王最大；三副牌四王夹在十张和十一张炸弹之间，六王最大 */
export const power = (p: Pick<Play, "k" | "cards">, decks = 2) => p.k === "bomb" ? p.cards.length : p.k === "flush" ? 5.5 : p.k === "kings" ? p.cards.length === decks * 2 ? 100 : 10.5 : 0;
export function beats(a: Play, b: Play | null, decks = 2) {
  if (!b) return true; const x = power(a, decks), y = power(b, decks);
  return x || y ? x > y || x === y && a.key > b.key : a.k === b.k && a.key > b.key;
}
/** A 在顺子、连对、钢板里可以当 1 */
const real = (r: number) => r === 1 ? 14 : r;
/** 把牌放进一排格子：slots 是每格要的点数，配牌补空格。放不下返回 null */
function lay(cards: number[], slots: number[], lv: number, tone = -1): { cards: number[]; face: number[] } | null {
  const wilds = cards.filter(c => wild(c, lv)), rest = cards.filter(c => !wild(c, lv)), out: number[] = [], face: number[] = [];
  for (const s of slots) {
    const r = real(s), i = rest.findIndex(c => rank(c) === r);
    if (i >= 0) { const c = rest.splice(i, 1)[0]; out.push(c); face.push(kindOf(c)); continue; }
    if (r > 14 || !wilds.length) return null;
    out.push(wilds.shift()!); face.push((r - 2) * 4 + (tone < 0 ? 1 : tone));
  }
  return rest.length || wilds.length ? null : { cards: out, face };
}
const span = (top: number, n: number, each: number) => Array.from({ length: n * each }, (_, i) => top - n + 1 + Math.floor(i / each));
/** 这几张牌能当什么出。带逢人配时可能有好几种，力气大的、点数大的排前面 */
export function read(cards: readonly number[], lv: number, decks = 2): Play[] {
  const n = cards.length, out: Play[] = []; if (!n || new Set(cards).size !== n) return out; const own = [...cards];
  const add = (k: Kind, key: number, slots: number[], tone = -1) => { const l = lay(own, slots, lv, tone); if (l && !out.some(p => p.k === k && p.key === key)) out.push({ k, key, ...l }); };
  const plain = own.filter(c => !wild(c, lv)), ranks = [...new Set(plain.map(rank))], kings = plain.filter(c => rank(c) > 14), only = ranks.length === 0 ? lv : ranks.length === 1 ? ranks[0] : 0;
  if (only) { const same = Array<number>(n).fill(only), v = order(only, lv); if (n <= 3) add(n === 1 ? "one" : n === 2 ? "two" : "three", v, same); else if (only < 15) add("bomb", v, same); }
  if (kings.length === n) { const small = kings.filter(c => rank(c) === SMALL).length; if (n === 4 && small === 2 || n === 2 * decks && small === decks) add("kings", 0, [...kings].map(rank).sort((a, b) => a - b)); }
  if (n === 5) {
    if (ranks.length <= 2) for (const t of ranks.length ? ranks : [lv]) for (const p of ranks.length === 2 ? ranks : [lv]) if (t !== p && t < 15) add("full", order(t, lv), [t, t, t, p, p]);
    if (!kings.length) { const suits = new Set(plain.map(suit)), tone = suits.size === 1 ? suit(plain[0]) : -1; for (let top = 14; top >= 5; top--) { const s = span(top, 5, 1); if (tone >= 0) add("flush", top, s, tone); if (tone < 0 || own.length > plain.length) add("run", top, s); } }
  }
  if (n === 6 && !kings.length) for (let top = 14; top >= 2; top--) { if (top >= 3) add("tube", top, span(top, 3, 2)); add("plate", top, span(top, 2, 3)); }
  return out.sort((a, b) => power(b, decks) - power(a, decks) || b.key - a.key);
}
/** 手里能出的牌，每种牌型每个大小给一手，配牌尽量省着用。target 是要压的牌 */
export function plays(hand: readonly number[], lv: number, target: Play | null, decks = 2): Play[] {
  const by = new Map<number, number[]>(), wilds: number[] = [], out: Play[] = [];
  for (const c of hand) if (wild(c, lv)) wilds.push(c); else by.set(rank(c), [...by.get(rank(c)) ?? [], c]);
  const have = (r: number) => by.get(real(r)) ?? [], w = wilds.length;
  const need = target ? power(target, decks) : 0;
  const push = (k: Kind, key: number, slots: number[], from?: (r: number) => number[], tone = -1) => {
    if (target && !need && k !== target.k && !["bomb", "flush", "kings"].includes(k)) return;
    const used = new Set<number>(), cards: number[] = [], face: number[] = []; let left = w;
    for (const s of slots) { const c = (from ?? have)(s).find(x => !used.has(x)); if (c !== undefined) { used.add(c); cards.push(c); face.push(kindOf(c)); } else { if (real(s) > 14 || !left) return; cards.push(wilds[w - left--]); face.push((real(s) - 2) * 4 + (tone < 0 ? 1 : tone)); } }
    const p = { k, key, cards, face }; if (beats(p, target, decks)) out.push(p);
  };
  for (const r of [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, SMALL, BIG]) {
    const v = order(r, lv), n = have(r).length; if (!n && !(r === lv && w)) continue;
    push("one", v, [r]); push("two", v, [r, r]); if (r < 15 || n >= 3) push("three", v, [r, r, r]);
    if (r < 15) for (let k = 4; k <= n + w; k++) push("bomb", v, Array(k).fill(r));
    if (r < 15 && n + w >= 3) for (const p of [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, SMALL, BIG]) if (p !== r && have(p).length + Math.max(0, w - Math.max(0, 3 - n)) >= 2 && (p < 15 || have(p).length >= 2) && (have(p).length || p === lv)) push("full", v, [r, r, r, p, p]);
  }
  for (let top = 14; top >= 2; top--) {
    if (top >= 5) {
      const s = span(top, 5, 1), miss = s.filter(r => !have(r).length).length;
      if (miss <= w) { push("run", top, s); const p = out.at(-1); if (p?.k === "run" && p.key === top) { const t = new Set(p.face.map(f => f & 3)); if (t.size === 1) { // 凑巧同花了：换一张别的花色才算顺子
        const i = s.findIndex(r => have(r).length > 1 && have(r).some(c => suit(c) !== suit(p.cards[0]))); if (i < 0) out.pop(); else { p.cards[i] = have(s[i]).find(c => suit(c) !== suit(p.cards[0]))!; p.face[i] = kindOf(p.cards[i]); } } } }
      for (let tone = 0; tone < 4; tone++) { const from = (r: number) => have(r).filter(c => suit(c) === tone); if (s.filter(r => !from(r).length).length <= w) push("flush", top, s, from, tone); }
    }
    if (top >= 3) push("tube", top, span(top, 3, 2)); push("plate", top, span(top, 2, 3));
  }
  const s = have(SMALL), b = have(BIG); if (s.length >= 2 && b.length >= 2) { push("kings", 0, [SMALL, SMALL, BIG, BIG]); if (decks === 3 && s.length === 3 && b.length === 3) push("kings", 0, [SMALL, SMALL, SMALL, BIG, BIG, BIG]); }
  return out;
}
