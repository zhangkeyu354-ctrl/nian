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
export function clash(a: number, b: number, n: Count, same: boolean): boolean {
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
/** 返回该换掉的那张的下标，-1 表示没有明显冲突 */
export function conflict(ids: number[], n: Count, alloc: Alloc): number {
  const single = alloc === "one" || alloc === "captain", people = alloc === "skip" ? n - 1 : n, split = (alloc === "turns" || alloc === "hardest" || alloc === "skip") && ids.length <= people;
  for (let j = 1; j < ids.length; j++) for (let i = 0; i < j; i++) {
    const s = clash(ids[i], ids[j], n, true), d = clash(ids[i], ids[j], n, false);
    if (single ? s : split ? d : s && d) return j;
  }
  return -1;
}
/** manual p8：一张张翻，超过总难度的跳过，直到正好凑满。used 是最近用过的，牌够时先避开。 */
export function draw(mission: number, n: Count, rnd: (k: number) => number, timed = false, used: number[] = []): number[] {
  if (mission === 32) return [74, 88, 85, 80];
  const r = rule(mission, timed), single = r.alloc === "one" || r.alloc === "captain" || r.alloc === "ask" && r.need === 1, alloc: Alloc = single ? "one" : r.alloc;
  if (!r.level) return [];
  const all = catalog.map(c => c.id).filter(id => !(r.alloc === "captain" || r.alloc === "ask") || !CAPTAIN_BANNED.includes(id));
  const mix = (a: number[]) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  for (let round = 0; round < 60; round++) {
    const deck = [...mix(all.filter(id => !used.includes(id))), ...mix(all.filter(id => used.includes(id)))], out: number[] = [];
    let sum = 0;
    for (const id of deck) if (sum + difficulty(id, n) <= r.level) { out.push(id); sum += difficulty(id, n); if (sum === r.level) break; }
    if (sum !== r.level) continue;
    for (let tries = 0; tries < 80; tries++) {
      const j = conflict(out, n, alloc);
      if (j < 0) return out;
      const same = deck.filter(id => !out.includes(id) && difficulty(id, n) === difficulty(out[j], n));
      if (!same.length) break;
      out[j] = same[rnd(same.length)];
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
