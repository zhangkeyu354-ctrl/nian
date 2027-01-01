import { order, power, rank, read, suit, weigh, wild, type Play } from "./cards.ts";
/** 理牌：把一手牌拆成最少、最顺的几手。cost 大概是「还要自己抢几次牌权才能走完」，炸弹和大牌能帮忙抢，所以是负的 */
export interface Neat { cost: number; sets: Play[] }
type Item = { v: number; slots: number[]; w: number };
const single = (v: number) => v === 17 ? .12 : v === 16 ? .38 : v === 15 ? .6 : v === 14 ? .82 : 1.06 - v * .012;
const pair = (v: number) => v > 15 ? .1 : v === 15 ? .3 : v === 14 ? .5 : v === 13 ? .72 : 1 - v * .012;
const triple = (v: number) => v >= 15 ? .3 : v === 14 ? .45 : v === 13 ? .62 : .96 - v * .014;
export const boom = (n: number) => n >= 6 ? -1.25 - (n - 6) * .15 : n === 5 ? -.95 : -.8;
/** 一手牌留着值多少 */
export function worth(p: Play, lv: number, decks = 2) {
  const f = power(p, decks); if (f) return p.k === "flush" ? -1.1 : p.k === "kings" ? -1.6 : boom(p.cards.length) - p.key * .012;
  return p.k === "one" ? single(p.key) : p.k === "two" ? pair(p.key) : p.k === "three" || p.k === "full" ? triple(p.key) : p.k === "run" ? .98 - p.key * .022 : .9 - p.key * .02;
}
const memo = new Map<string, Neat>();
export function neat(hand: readonly number[], lv: number, decks = 2): Neat {
  const key = [...hand].sort((a, b) => a - b).join() + "|" + lv + decks, old = memo.get(key); if (old) return old;
  const wilds = hand.filter(c => wild(c, lv)), rest = hand.filter(c => !wild(c, lv)); let best: Neat = { cost: Infinity, sets: [] };
  // 先定要不要留同花顺（最多两条），剩下的只看点数
  const flushes: { cards: number[]; w: number }[] = [];
  for (let t = 0; t < 4; t++) { const own = new Map<number, number[]>(); for (const c of rest) if (suit(c) === t) own.set(rank(c), [...own.get(rank(c)) ?? [], c]); for (let top = 5; top <= 14; top++) { const cs: number[] = []; let w = 0; for (let r = top - 4; r <= top; r++) { const c = own.get(r === 1 ? 14 : r)?.[0]; if (c === undefined) w++; else cs.push(c); } if (w <= Math.min(1, wilds.length)) flushes.push({ cards: cs, w }); } }
  const go = (used: { cards: number[]; w: number }[]) => {
    const w = wilds.length - used.reduce((n, f) => n + f.w, 0); if (w < 0) return; const gone = new Set(used.flatMap(f => f.cards)), left = rest.filter(c => !gone.has(c)); let k = 0;
    const res = split(left, w, lv); const sets: Play[] = used.map(f => read([...f.cards, ...wilds.slice(k, k += f.w)], lv, decks).find(p => p.k === "flush")!), cost = res.cost + sets.reduce((n, p) => n + worth(p, lv, decks), 0);
    if (cost < best.cost - 1e-9) { const pool = new Map<number, number[]>(), jok = wilds.slice(k); for (const c of left) pool.set(rank(c), [...pool.get(rank(c)) ?? [], c]);
      const more = res.items.map(it => { const cs: number[] = []; for (const r of it.slots) { const c = pool.get(r)?.shift(); if (c !== undefined) cs.push(c); else cs.push(jok.shift()!); } const list = read(cs, lv, decks); return list.find(p => p.k !== "flush" && p.key === it.v) ?? list[0]; });
      best = { cost, sets: [...sets, ...more] }; }
  };
  go([]); flushes.slice(0, 14).forEach((f, i) => { go([f]); flushes.slice(i + 1, 14).forEach(g => { if (!g.cards.some(c => f.cards.includes(c))) go([f, g]); }); });
  if (memo.size > 4000) memo.clear(); memo.set(key, best); return best;
}
/** 只看点数的拆法：挑顺子、三连对、钢板，剩下的归成炸弹、三带二、对子、单张 */
function split(cards: number[], w: number, lv: number): { cost: number; items: Item[] } {
  const n = Array<number>(18).fill(0); for (const c of cards) n[rank(c)]++; let best = Infinity, items: Item[] = [], tries = 0;
  const leaf = (combos: Item[], cost: number, w: number) => {
    // 对王收在一起；四王是天王炸
    const list: { r: number; n: number; w: number }[] = []; for (let r = 2; r <= 17; r++) if (n[r]) list.push({ r, n: n[r], w: 0 }); const out: Item[] = [];
    const small = list.find(x => x.r === 16), big = list.find(x => x.r === 17); let sum = cost; if (small && big && small.n >= 2 && big.n >= 2) { small.n -= 2; big.n -= 2; sum -= 1.6; out.push({ v: 0, slots: [16, 16, 17, 17], w: 0 }); }
    const val = (r: number, k: number) => { const v = order(r, lv); return !k ? 0 : k === 1 ? single(v) : k === 2 ? pair(v) : k === 3 ? triple(v) - .35 : boom(k) - v * .012; };
    let free = w; while (free > 0) { let pick: typeof list[0] | null = null, gain = -single(15); for (const x of list) if (x.r < 15 && x.n) { const g = val(x.r, x.n + 1) - val(x.r, x.n); if (g < gain) { gain = g; pick = x; } } if (!pick) break; pick.n++; pick.w++; free--; }
    if (free) { const x = list.find(y => y.r === lv); if (x) { x.n += free; x.w += free; } else list.push({ r: lv, n: free, w: free }); }
    const trips = list.filter(x => x.n === 3 && x.r < 15), pairs = list.filter(x => x.n === 2).sort((a, b) => order(a.r, lv) - order(b.r, lv)), slot = (x: { r: number; n: number }) => Array<number>(x.n).fill(x.r);
    for (const x of list) { if (!x.n || x.n === 2 || trips.includes(x)) continue; const v = order(x.r, lv); if (x.r > 15 && x.n === 3) { sum += .2; out.push({ v, slots: slot(x), w: 0 }); } else { sum += x.n === 1 ? single(v) : boom(x.n) - v * .012; out.push({ v, slots: slot(x), w: x.w }); } }
    for (const x of trips) { const v = order(x.r, lv), p = pairs[0] && order(pairs[0].r, lv) < 14 ? pairs.shift() : undefined; sum += triple(v); out.push({ v, slots: [...slot(x), ...p ? slot(p) : []], w: x.w + (p?.w ?? 0) }); }
    for (const x of pairs) { const v = order(x.r, lv); sum += pair(v); out.push({ v, slots: slot(x), w: x.w }); }
    if (sum < best) { best = sum; items = [...combos, ...out]; }
  };
  const R = (r: number) => r === 1 ? 14 : r;
  const dfs = (top: number, combos: Item[], cost: number, w: number) => {
    if (tries++ > 900) return; if (top > 14) { leaf(combos, cost, w); return; }
    const take = (slots: number[], c: number) => { let used = 0; const did: number[] = []; for (const r of slots) if (n[r]) { n[r]--; did.push(r); } else used++; if (used <= w) dfs(top, [...combos, { v: top, slots, w: used }], cost + c, w - used); for (const r of did) n[r]++; };
    if (top >= 5) { const s = [top - 4, top - 3, top - 2, top - 1, top].map(R), miss = s.filter(r => !n[r]).length, lone = s.filter(r => n[r] === 1).length, keep = !s.some(r => n[r] === 4 || n[r] === 2 && lone < 3); if (keep && miss <= Math.min(1, w) && lone >= (miss ? 3 : 2)) take(s, .98 - top * .022); }
    if (top >= 3) { const s = [top - 2, top - 1, top].map(R); if (s.every(r => n[r] >= 2 && n[r] !== 4) && s.filter(r => n[r] === 2).length >= 2) take(s.flatMap(r => [r, r]), .9 - top * .02); }
    if (top >= 2) { const s = [top - 1, top].map(R); if (s.every(r => n[r] === 3)) take(s.flatMap(r => [r, r, r]), .9 - top * .02); }
    dfs(top + 1, combos, cost, w);
  };
  dfs(2, [], 0, w); if (best === Infinity) leaf([], 0, w); return { cost: best, items };
}
export { weigh };
