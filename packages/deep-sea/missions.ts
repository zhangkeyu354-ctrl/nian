// 32 关的规则、任务抽取和发牌限制。依据 logbook_EN.pdf p5–21、manual_EN.pdf p8–9、13–14、17、19–22。
import type { Count } from "./table.ts";
import { NEED } from "./judge.ts";
import catalog from "./catalog.json" with { type: "json" };
import list from "./missions.json" with { type: "json" };

/** 怎么分任务。turns 轮选；hardest 船长先拿最难的；skip 船长不拿；one 商量由一人全拿；captain 船长全拿或转交；ask 挨个问；free 自由商量。 */
export type Alloc = "turns" | "hardest" | "skip" | "one" | "captain" | "ask" | "free";
/** 通信。cur 洋流：只亮牌不说高低；share 深海迷醉：全队共用人数减二枚；none 不能通信；random 开局抽一张彩色牌决定。 */
export type Comm = "cur" | "share" | "none" | "random";
export type Rule = { level: number; alloc: Alloc; comm?: Comm; need?: 1 | 2; seconds?: number };
const S: Record<number, Partial<Rule>> = {
  6: { alloc: "one" }, 9: { comm: "cur" }, 10: { alloc: "captain" }, 11: { comm: "share" }, 13: { alloc: "captain" },
  14: { alloc: "ask", need: 1, seconds: 210, comm: "cur" }, 15: { alloc: "ask", need: 1, seconds: 180, comm: "share" }, 16: { alloc: "ask", need: 1, seconds: 150, comm: "none" },
  17: { alloc: "free" }, 19: { alloc: "hardest" }, 20: { comm: "random" }, 21: { comm: "random" }, 22: { comm: "random" }, 23: { comm: "random" }, 24: { comm: "random" },
  25: { comm: "random", alloc: "skip" }, 26: { comm: "random", alloc: "ask", need: 2, seconds: 300 }, 27: { comm: "random" },
  28: { alloc: "free" }, 29: { alloc: "free" }, 30: { alloc: "free" }, 31: { alloc: "free" },
};
export const LAST = 32;
/** timed 只对 14、15、16、26 关有意义：限时就不受通信限制；26 关不限时则难度升到 12。 */
export function rule(mission: number, timed = false): Rule {
  const m = list.find(x => x.id === mission);
  if (!m) throw Error("no such mission");
  const r: Rule = { level: m.level ?? 0, alloc: "turns", ...S[mission] };
  if (r.seconds) {
    if (timed) { if (mission !== 26) delete r.comm; }
    else { delete r.seconds; if (mission === 26) r.level = 12; }
  }
  return r;
}
export const difficulty = (id: number, n: Count) => catalog[id - 1].difficulty[n - 3];
export const CAPTAIN_BANNED = [4, 5, 6];

// ---------- 明显凑不成的组合（manual p14）：换掉后翻出来的那张 ----------
type Range = Record<string, [number, number]>;
const COLORS: Record<number, Range> = {
  37: { p: [1, 1], g: [1, 1] }, 38: { y: [7, 9] }, 39: { p: [5, 9] }, 40: { g: [2, 2] }, 41: { b: [2, 2] }, 42: { p: [1, 1] }, 43: { p: [0, 0] }, 44: { p: [1, 9], y: [1, 9], g: [1, 9], b: [1, 9] },
  36: { g: [1, 9] }, 51: { s: [1, 1] }, 52: { s: [1, 1] }, 53: { s: [1, 1] }, 54: { s: [1, 4] }, 55: { s: [2, 2] }, 56: { s: [3, 3] }, 57: { s: [0, 0] }, 58: { p: [1, 9], s: [1, 4] }, 59: { g: [1, 9], s: [1, 4] },
  62: { g: [0, 0] }, 63: { y: [0, 0] }, 64: { p: [0, 0], b: [0, 0] }, 65: { y: [0, 0], g: [0, 0] }, 92: { p: [1, 9], y: [1, 9] }, 93: { g: [1, 9], y: [1, 9] }, 94: { p: [1, 9], b: [1, 9] }, 95: { y: [1, 9] }, 96: { p: [1, 9] },
};
const cards = (id: number) => ({ 36: ["g2"], 52: ["s1"], 53: ["s2"], 58: ["p7"], 59: ["g9"] } as Record<number, string[]>)[id] ?? NEED[id] ?? [];
const range = (id: number): Range => {
  const r: Range = { ...COLORS[id] };
  for (const c of new Set((NEED[id] ?? []).map(c => c[0]))) r[c] ??= [NEED[id].filter(x => x[0] === c).length, c === "s" ? 4 : 9];
  return r;
};
const BAN: Record<number, number[]> = { 66: [8, 9], 67: [9], 68: [5], 69: [1], 70: [1, 2, 3] };
const RANK: Record<number, [number, number, number]> = { 20: [3, 4, 4], 21: [5, 3, 4], 22: [9, 3, 4], 23: [7, 2, 4], 24: [9, 4, 4], 25: [6, 3, 3], 26: [9, 2, 2], 10: [5, 1, 4], 11: [3, 1, 4], 12: [5, 1, 4], 15: [2, 1, 4] };
/** 一墩不赢也能成的任务 */
const IDLE = new Set([3, 5, 6, 43, 57, 60, 61, ...Array.from({ length: 14 }, (_, i) => 62 + i), 90, 91]);
const run = (m: number) => m.toString(2).split("0").reduce((a, s) => Math.max(a, s.length), 0), bits = (m: number) => m.toString(2).split("1").length - 1;
const solid = (m: number) => run(m) === bits(m);
/** 只看“赢了第几墩”的任务：m 的第 i 位代表赢下第 i+1 墩 */
const SPOT: Record<number, (m: number, last: number) => boolean> = {
  71: m => !(m & 15), 72: m => !(m & 7), 73: m => !(m & 31), 74: m => !m, 75: m => run(m) < 2, 76: (m, z) => !!(m & z), 77: m => (m & 7) === 7, 78: m => (m & 3) === 3, 79: m => !!(m & 1),
  80: (m, z) => !!(m & 1) && !!(m & z), 81: (m, z) => m === z, 82: m => m === 1, 83: m => bits(m) === 1, 84: m => bits(m) === 2, 85: m => run(m) >= 2, 86: m => run(m) >= 3, 87: m => bits(m) === 4, 88: m => bits(m) === 3 && solid(m), 89: m => bits(m) === 2 && solid(m), 36: (m, z) => !!(m & z),
};
const memo = new Map<string, boolean>();
function pairClash(a: number, b: number, n: Count, same: boolean): boolean {
  if (a > b) [a, b] = [b, a];
  const key = [a, b, n, same].join();
  if (!memo.has(key)) memo.set(key, compare(a, b, n, same));
  return memo.get(key)!;
}
function compare(a: number, b: number, n: Count, same: boolean): boolean {
  const T = Math.floor(40 / n), full = 1 << T, z = full >> 1, A = SPOT[a], B = SPOT[b], ra = range(a), rb = range(b);
  if (A && B) {
    if (same) { let ok = false; for (let m = 0; m < full && !ok; m++) ok = A(m, z) && B(m, z); if (!ok) return true; }
    else { // B 的某个赢墩集合要能避开 A 的
      const sub = new Uint8Array(full); for (let m = 0; m < full; m++) sub[m] = B(m, z) ? 1 : 0;
      for (let i = 1; i < full; i <<= 1) for (let m = 0; m < full; m++) if (m & i) sub[m] |= sub[m ^ i];
      let ok = false; for (let m = 0; m < full && !ok; m++) ok = A(m, z) && !!sub[full - 1 - m]; if (!ok) return true;
    }
  }
  if (same) {
    if ((a === 74 && !IDLE.has(b)) || (b === 74 && !IDLE.has(a))) return true;
    for (const s in ra) if (rb[s] && Math.max(ra[s][0], rb[s][0]) > Math.min(ra[s][1], rb[s][1])) return true;
    const only = (x: number, y: number) => (x === 52 || x === 53) && cards(y).some(c => c[0] === "s" && !cards(x).includes(c));
    if (only(a, b) || only(b, a)) return true;
    const ban = (x: number, y: number) => BAN[x] && (cards(y).some(c => c[0] !== "s" && BAN[x].includes(+c[1])) || RANK[y] && BAN[x].includes(RANK[y][0]));
    if (ban(a, b) || ban(b, a)) return true;
    return !!RANK[a] && !!RANK[b] && RANK[a][0] === RANK[b][0] && Math.max(RANK[a][1], RANK[b][1]) > Math.min(RANK[a][2], RANK[b][2]);
  }
  for (const s in ra) if (rb[s] && ra[s][0] + rb[s][0] > (s === "s" ? 4 : 9)) return true;
  if (cards(a).some(c => cards(b).includes(c))) return true;
  return !!RANK[a] && !!RANK[b] && RANK[a][0] === RANK[b][0] && RANK[a][1] + RANK[b][1] > 4;
}
/** 不依赖真实手牌的胜墩可行性。牌的最终分配可能让任务失败，但必须先排除
 * 已经展示出的任务本身互相矛盾（manual pp.13–14、18）。船长在这里编号 0。
 * 总墩数 13/10/8，枚举每人的胜墩数，再精确检查位置及领取限制；不预知手牌。
 */
type Pattern = { max: number[]; min: number[]; top?: number[]; tail?: number[] };
const countsMemo = new Map<Count, number[][]>(), masksMemo = new Map<Count, number[][]>();
function counts(n: Count): number[][] {
  let out = countsMemo.get(n);
  if (!out) {
    const total = Math.floor(40 / n);
    out = [];
    const walk = (a: number[], left: number) => {
      if (a.length === n - 1) { out!.push([...a, left]); return; }
      for (let k = 0; k <= left; k++) walk([...a, k], left - k);
    };
    walk([], total);
    out.sort((a, b) => a.reduce((s, k) => s + k * k, 0) - b.reduce((s, k) => s + k * k, 0));
    countsMemo.set(n, out);
  }
  return out;
}
function masks(n: Count): number[][] {
  let out = masksMemo.get(n);
  if (!out) {
    const total = Math.floor(40 / n);
    out = Array.from({ length: total + 1 }, () => []);
    for (let m = 0; m < (1 << total); m++) out[bits(m)].push(m);
    masksMemo.set(n, out);
  }
  return out;
}
const validMasksMemo = new Map<string, number[]>();
function validMasks(id: number, n: Count, k: number): number[] {
  const f = SPOT[id], z = (1 << Math.floor(40 / n)) >> 1;
  if (!f) return masks(n)[k];
  const key = [id, n, k].join();
  let out = validMasksMemo.get(key);
  if (!out) { out = masks(n)[k].filter(m => f(m, z)); validMasksMemo.set(key, out); }
  return out;
}
function acceptsCount(id: number, p: number, c: number[]): boolean {
  if (p === 0 && CAPTAIN_BANNED.includes(id)) return false;
  const k = c[p], others = c.filter((_, i) => i !== p);
  switch (id) {
    case 1: return others.every(x => k > x);
    case 2: return k > others.reduce((s, x) => s + x, 0);
    case 3: return others.every(x => k < x);
    case 4: return k > c[0];
    case 5: return k < c[0];
    case 6: return k === c[0];
    default: return k > 0 || IDLE.has(id);
  }
}
/** 分任务规则的可能席位容量。无需知道领哪张牌，先查是否存在合法领取方案。 */
function patterns(ids: number[], n: Count, alloc: Alloc): Pattern[] {
  const m = ids.length, zero = () => Array<number>(n).fill(0), any = () => Array<number>(n).fill(m);
  if (alloc === "one" || alloc === "captain") return Array.from({ length: n }, (_, p) => {
    const a = zero(); a[p] = m; return { max: a, min: a };
  });
  if (alloc === "ask") {
    const out: Pattern[] = [];
    for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
      const max = zero(), min = zero(); max[p] = max[q] = m - 1; min[p] = min[q] = 1;
      out.push({ max, min });
    }
    return out;
  }
  if (alloc === "free") return [{ max: any(), min: zero() }];
  const start = alloc === "skip" ? 1 : 0, people = n - start;
  const eligible = ids.filter(id => !CAPTAIN_BANNED.includes(id)), top = alloc === "hardest" && eligible.length
    ? eligible.filter(id => difficulty(id, n) === Math.max(...eligible.map(x => difficulty(x, n)))) : undefined;
  if (m < people) {
    const max = Array<number>(n).fill(1), min = zero(); if (start) max[0] = 0; if (top) min[0] = 1;
    return [{ max, min, top }];
  }
  const normal = zero();
  for (let i = 0; i < m; i++) normal[start + i % people]++;
  const out: Pattern[] = [{ max: normal, min: normal, top }];
  // 船长遇到只剩比较船长的任务时自动跳过。只可能出现在末尾（最多三张）。
  if (!start) for (let i = n; i < m; i += n) {
    if (m - i > ids.filter(id => CAPTAIN_BANNED.includes(id)).length) continue;
    const a = zero(), tail = zero();
    for (let j = 0; j < i; j++) a[j % n]++;
    for (let j = i; j < m; j++) { const p = 1 + (j - i) % (n - 1); a[p]++; tail[p]++; }
    out.push({ max: a, min: a, top, tail });
  }
  return out;
}
/** 某些任务必须在一墩内同时发生（赢墩牌、点数、颜色等）。这些抽象条件只排除
 * 数学上不可能同墩的组合，不假定真实手牌、首出花色或其他玩家会怎样打法。 */
type TrickNeed = { winner?: number; sub?: boolean; pure?: boolean; lo?: number; hi?: number; parity?: number; sum?: [number, number]; rank?: [number, number][]; card?: string[]; colors?: string[] };
function trickNeed(id: number, n: Count): TrickNeed | undefined {
  switch (id) {
    case 7: return { pure: true, hi: 6 };
    case 8: return { pure: true, lo: 6 };
    case 9: return { winner: 6 };
    case 10: return { winner: 5 };
    case 11: return { winner: 3 };
    case 12: return { winner: 7, rank: [[5, 1]] };
    case 13: return { winner: 4, rank: [[8, 1]] };
    case 14: return { winner: 6, rank: [[6, 2]] };
    case 15: return { winner: 2 };
    case 36: return { card: ["g2"] };
    case 46: return { pure: true, parity: 0 };
    case 47: return { pure: true, parity: 1 };
    case 48: return { pure: true, sum: [[24, 29, 32][n - 3], n * 9] };
    case 49: return { pure: true, sum: [n, [7, 11, 15][n - 3]] };
    case 50: return { pure: true, sum: [22, 23] };
    case 58: return { sub: true, card: ["p7"] };
    case 59: return { sub: true, card: ["g9"] };
    case 93: return { colors: ["g", "y"] };
    case 94: return { colors: ["p", "b"] };
  }
}
function sameTrick(needs: TrickNeed[], n: Count): boolean {
  if (needs.length < 2) return true;
  const winners = new Set(needs.flatMap(x => x.winner === undefined ? [] : [x.winner]));
  const pure = needs.some(x => x.pure), sub = needs.some(x => x.sub);
  const parity = new Set(needs.flatMap(x => x.parity === undefined ? [] : [x.parity]));
  if (winners.size > 1 || parity.size > 1 || sub && (pure || winners.size)) return false;
  const lo = Math.max(1, ...needs.map(x => x.lo ?? 1)), hi = Math.min(9, ...needs.map(x => x.hi ?? 9));
  const allRanks = Array.from({ length: 9 }, (_, i) => i + 1).filter(r => r >= lo && r <= hi && (!parity.size || parity.has(r % 2)));
  const cards = [...new Set(needs.flatMap(x => x.card ?? []))];
  const rank = allRanks.map(r => Math.max(cards.filter(c => +c[1] === r).length, winners.has(r) ? 1 : 0, ...needs.flatMap(x => (x.rank ?? []).filter(v => v[0] === r).map(v => v[1]))));
  if (cards.some(c => !allRanks.includes(+c[1])) || [...winners].some(r => !allRanks.includes(r))
    || needs.some(x => x.rank?.some(v => !allRanks.includes(v[0]))) || rank.some(x => x > 4)) return false;
  const slots = n - Number(sub), required = rank.reduce((s, x) => s + x, 0);
  const colors = new Set([...cards.map(c => c[0]), ...needs.flatMap(x => x.colors ?? [])]);
  if (required > slots || colors.size > slots) return false;
  if (!pure && !needs.some(x => x.sum)) return true;
  const pool = allRanks.flatMap((r, i) => Array<number>(4 - rank[i]).fill(r)), left = slots - required;
  if (pool.length < left) return false;
  const base = allRanks.reduce((s, r, i) => s + r * rank[i], 0);
  const min = base + pool.slice(0, left).reduce((s, r) => s + r, 0);
  const max = base + (left ? pool.slice(-left).reduce((s, r) => s + r, 0) : 0);
  return Math.max(min, ...needs.map(x => x.sum?.[0] ?? 0)) <= Math.min(max, ...needs.map(x => x.sum?.[1] ?? 100));
}
function enoughTricks(ids: number[], n: Count, k: number): boolean {
  const needs = ids.flatMap(id => { const x = trickNeed(id, n); return x ? [x] : []; });
  if (needs.length <= k) return true;
  if (!k) return false;
  const groups: TrickNeed[][] = [];
  let visits = 0;
  const walk = (i: number): boolean => {
    if (i === needs.length) return true;
    if (++visits > 1000) return true; // 未证明的组合留给玩家，不能误替换。
    for (const g of groups) {
      g.push(needs[i]); const ok = sameTrick(g, n) && walk(i + 1); g.pop(); if (ok) return true;
    }
    if (groups.length < k) { groups.push([needs[i]]); const ok = walk(i + 1); groups.pop(); if (ok) return true; }
    return false;
  };
  return walk(0);
}
/** 同一人收牌约束的保守总量下界/上界；避免把配牌难度误判成任务必然冲突。 */
type Limits = { lo: number[]; hi: number[]; ranksLo: number[]; ranksHi: number[] };
const limitMemo = new Map<string, Limits | undefined>();
function cardLimits(ids: number[], k: number, n: Count): Limits | undefined {
  const key = [n,k,...ids.slice().sort((a,b)=>a-b)].join();
  if (limitMemo.has(key)) return limitMemo.get(key);
  const result = calculateLimits(ids,k,n);
  if (limitMemo.size >= 4096) limitMemo.delete(limitMemo.keys().next().value!);
  limitMemo.set(key,result); return result;
}
function calculateLimits(ids: number[], k: number, n: Count): Limits | undefined {
  const colors = [..."pygbs"], lo = Array<number>(5).fill(0), hi = [9, 9, 9, 9, 4];
  const ranksLo = Array<number>(9).fill(0), ranksHi = Array<number>(9).fill(4);
  const required = [...new Set(ids.flatMap(cards))];
  for (const id of ids) {
    const r = range(id);
    for (let i = 0; i < colors.length; i++) {
      const x = r[colors[i]]; if (x) { lo[i] = Math.max(lo[i], x[0]); hi[i] = Math.min(hi[i], x[1]); }
    }
    const v = RANK[id];
    if (v) { ranksLo[v[0] - 1] = Math.max(ranksLo[v[0] - 1], v[1]); ranksHi[v[0] - 1] = Math.min(ranksHi[v[0] - 1], v[2]); }
    for (const v of BAN[id] ?? []) ranksHi[v - 1] = 0;
    const need = trickNeed(id, n);
    if (need?.winner !== undefined) ranksLo[need.winner - 1] = Math.max(ranksLo[need.winner - 1], 1);
    for (const [r, count] of need?.rank ?? []) ranksLo[r - 1] = Math.max(ranksLo[r - 1], count);
  }
  for (let i = 0; i < colors.length; i++) lo[i] = Math.max(lo[i], required.filter(c => c[0] === colors[i]).length);
  for (let i = 0; i < 9; i++) ranksLo[i] = Math.max(ranksLo[i], required.filter(c => c[0] !== "s" && +c[1] === i + 1).length);
  const size = k * n, sum = (a: number[]) => a.reduce((s, x) => s + x, 0);
  if (lo.some((x, i) => x > hi[i]) || ranksLo.some((x, i) => x > ranksHi[i])
    || sum(lo) > size || sum(hi) < size || sum(ranksLo) + lo[4] > size || sum(ranksHi) + hi[4] < size || !enoughTricks(ids,n,k)) return undefined;
  return { lo, hi, ranksLo, ranksHi };
}
/** 几项位置任务都满足的赢墩方案。搜索里会反复问同一组，不记住的话三人高关一次要算好几秒，全站跟着卡。 */
const sharedMemo = new Map<string, number[]>();
function sharedMasks(ids: number[], n: Count, k: number): number[] {
  if (ids.length === 1) return validMasks(ids[0], n, k);
  const a = ids.slice().sort((x, y) => x - y), key = [n, k, ...a].join();
  let out = sharedMemo.get(key);
  if (!out) {
    const z = (1 << Math.floor(40 / n)) >> 1;
    out = validMasks(a[0], n, k).filter(m => a.every(id => SPOT[id](m, z)));
    if (sharedMemo.size >= 4096) sharedMemo.delete(sharedMemo.keys().next().value!);
    sharedMemo.set(key, out);
  }
  return out;
}
function compatibleMasks(n: Count, c: number[], groups: number[][]) {
  const restricted = groups.flatMap((ids, p) => {
    const special = ids.filter(id => SPOT[id]);
    if (!special.length) return [];
    return [sharedMasks(special, n, c[p])];
  }).sort((a, b) => a.length - b.length);
  if (restricted.some(a => !a.length)) return false;
  const seen = new Set<string>();
  const walk = (i: number, used: number): boolean => {
    if (i === restricted.length) return true; // 无位置条件的其他人正好分完余下墩。
    const key = i + ":" + used;
    if (seen.has(key)) return false;
    for (const m of restricted[i]) if (!(m & used) && walk(i + 1, m | used)) return true;
    seen.add(key); return false;
  };
  return walk(0, 0);
}
type Proof = "possible" | "impossible" | "unknown";
/** Hard cap on deterministic search nodes, not elapsed time: slow hardware never changes the draw.
 * An exhausted proof is UNKNOWN, never grounds to replace a potentially legitimate task. */
const PROOF_NODES = 12000;
export function proveAssignment(ids: number[], n: Count, alloc: Alloc, partial = false, whole = ids): Proof {
  if (!ids.length) return "possible";
  let visits = 0, unknown = false;
  const plans = patterns(whole, n, alloc), missing = 40 % n;
  // 关系任务少时无需重复检查相同编号的配额；先找一个完整可行方案。
  for (const c of counts(n)) {
    const candidates = ids.map(id => Array.from({ length: n }, (_, p) => p)
      .filter(p => acceptsCount(id, p, c) && validMasks(id, n, c[p]).length && !!cardLimits([id], c[p], n)));
    if (candidates.some(a => !a.length)) continue;
    const order = ids.map((_, i) => i).sort((a, b) => candidates[a].length - candidates[b].length || Number(!!SPOT[ids[b]]) - Number(!!SPOT[ids[a]]));
    for (const plan of plans) {
      if (order.some(i => !candidates[i].some(p => plan.max[p]))) continue;
      const groups = c.map(() => [] as number[]), owners = new Map<number, number>();
      const walk = (i: number): boolean => {
        if (++visits > PROOF_NODES) { unknown = true; return false; }
        if (i === order.length) {
          if (!partial && (groups.some((g, p) => g.length < plan.min[p]) || plan.top && !groups[0].some(id => plan.top!.includes(id))
            || plan.tail?.some((q, p) => groups[p].filter(id => CAPTAIN_BANNED.includes(id)).length < q))) return false;
          const limits = groups.map((g, p) => cardLimits(g, c[p], n));
          if (limits.some(x => !x)) return false;
          const total = (key: "lo" | "hi" | "ranksLo" | "ranksHi", j: number) => limits.reduce((s, x) => s + x![key][j], 0);
          if ([9, 9, 9, 9, 4].some((s, j) => total("lo", j) > s || total("hi", j) < s - missing)
            || Array.from({ length: 9 }, (_, j) => j).some(j => total("ranksLo", j) > 4 || total("ranksHi", j) < 4 - missing)) return false;
          return compatibleMasks(n, c, groups);
        }
        const j = order[i], id = ids[j];
        for (const p of candidates[j]) {
          if (groups[p].length >= plan.max[p] || [...owners].some(([other, q]) => pairClash(id, other, n, p === q))) continue;
          groups[p].push(id); owners.set(id, p);
          // 暂时已领取的任务也必须能兼容；其余任务尚未决定。
          const ok = cardLimits(groups[p], c[p], n) && compatibleMasks(n, c, groups);
          if (ok && walk(i + 1)) return true;
          groups[p].pop(); owners.delete(id);
          if (unknown) return false;
        }
        return false;
      };
      if (walk(0)) return "possible";
      if (unknown) return "unknown";
    }
  }
  return "impossible";
}
/** 两项任务是否确实不能由同一人或不同的人完成。 */
const proofMemo = new Map<string, boolean>();
export function clash(a: number, b: number, n: Count, same: boolean): boolean {
  if (a > b) [a, b] = [b, a];
  const key = [a, b, n, same].join();
  if (!proofMemo.has(key)) proofMemo.set(key, pairClash(a, b, n, same) || proveAssignment([a, b], n, same ? "one" : "turns") === "impossible");
  return proofMemo.get(key)!;
}
/** 同难度替换最近造成无解的牌；按最终任务数判断前缀，绝不把可由一人承担的牌误判成冲突。 */
export function conflict(ids: number[], n: Count, alloc: Alloc): number {
  const single = alloc === "one" || alloc === "captain", people = alloc === "skip" ? n - 1 : n;
  const distinct = (["turns", "hardest", "skip"].includes(alloc) && ids.length <= people) || (alloc === "ask" && ids.length === 2);
  // 常见明确矛盾先走两牌缓存；其他情形由全组容量和胜墩位置求解。
  if (single || distinct) for (let j = 1; j < ids.length; j++) for (let i = 0; i < j; i++) {
    if (clash(ids[i], ids[j], n, single)) return j;
  }
  if (proveAssignment(ids, n, alloc) !== "impossible") return -1;
  for (let j = 0; j < ids.length - 1; j++) if (proveAssignment(ids.slice(0, j + 1), n, alloc, true, ids) === "impossible") return j;
  return ids.length - 1;
}
/** 官方教学 p12：翻到适合当前人数、难度为 1 的一张随机任务。 */
export function drawTutorial(n: Count, rnd: (k: number) => number): number[] {
  const pool = catalog.filter(c => difficulty(c.id, n) === 1);
  return [pool[rnd(pool.length)].id];
}
/** manual p8：一张张翻，超过总难度的跳过，直到正好凑满。used 是最近用过的，牌够时先避开。 */
export function draw(mission: number, n: Count, rnd: (k: number) => number, timed = false, used: number[] = []): number[] {
  if (mission === 32) return [74, 88, 85, 80];
  const r = rule(mission, timed), single = r.alloc === "one" || r.alloc === "captain" || r.alloc === "ask" && r.need === 1, alloc: Alloc = single ? "one" : r.alloc;
  if (!r.level) return [];
  const all = catalog.map(c => c.id);
  let fallbackSeed = ((mission * 37 + n * 13) ^ (timed ? 123456 : 654321)) >>> 0;
  let random = rnd;
  const mix = (a: number[]) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = random(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const roots = new Set<string>();
  const fallback = (k: number) => ((fallbackSeed = (Math.imul(fallbackSeed, 1664525) + 1013904223) >>> 0) % k);
  for (let round = 0; round < 60; round++) {
    // 仅随机源反复生成失败组合时才启用局部确定性备用序列；正常抽取不改变随机源。
    if (round === 3) random = fallback;
    const deck = [...mix(all.filter(id => !used.includes(id))), ...mix(all.filter(id => used.includes(id)))], out: number[] = [];
    let sum = 0;
    for (const id of deck) if (sum + difficulty(id, n) <= r.level) { out.push(id); sum += difficulty(id, n); if (sum === r.level) break; }
    if (sum !== r.level) continue;
    const root = out.join();
    if (roots.has(root)) { random = fallback; continue; }
    roots.add(root);
    const visited = new Set([out.join()]);
    for (let tries = 0; tries < 32; tries++) {
      const j = conflict(out, n, alloc);
      if (j < 0) return out;
      const same = deck.filter(id => !out.includes(id) && difficulty(id, n) === difficulty(out[j], n)
        && !visited.has(out.map((x, i) => i === j ? id : x).join()));
      if (!same.length) break;
      out[j] = same[random(same.length)]; visited.add(out.join());
    }
  }
  throw Error("cannot draw mission " + mission);
}
/** 部分潜艇任务遇到这些手牌必然失败，直接重新发牌，不算一次尝试（manual p14、17；51–56 的条件来自第三方表）。 */
export function mustRedeal(ids: number[], hands: string[][]): boolean {
  return hands.some(h => {
    const has = (...a: (number | string)[]) => a.every(x => h.includes(typeof x === "number" ? "s" + x : x)), all = has(1, 2, 3, 4);
    return ids.some(id => id === 51 || id === 56 ? all : id === 52 ? has(1, 4) || has(1, 2, 3) : id === 53 ? has(2, 4) || has(1, 2, 3) : id === 55 ? has(2, 3, 4) : id === 58 ? all && has("p7") : id === 59 ? all && has("g9") : false);
  });
}
