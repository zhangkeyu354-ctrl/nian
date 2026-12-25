import { face } from "./cards.ts";

/** 把一张牌补进空位以后，这一排能看出来的规律。只说看得见的事实，不评对错；电脑也靠它挑牌。 */
export interface Pattern { text: string; dim: "a" | "h" | "num" | "all"; w: number }
const NAME = { a: "动物", h: "帽子", num: "数字" } as const, CN = ["零", "一", "两", "三", "四", "五", "六"];
const same = (x: number[], y: number[]) => x.every((v, i) => v === y[i]);

export function patterns(line: (number | null)[], card: number): Pattern[] {
  const row = line.map(c => face(c ?? card)), out: Pattern[] = [];
  for (const dim of ["a", "h", "num"] as const) {
    const s = row.map(f => f[dim]), name = NAME[dim], rev = [...s].reverse(), count = new Map<number, number>(); s.forEach(v => count.set(v, (count.get(v) ?? 0) + 1));
    const c = [...count.values()].sort((x, y) => x - y), kinds = c.length, add = (text: string, w: number) => out.push({ text, dim, w });
    if (kinds === 1) { add(`${name}全都一样`, 5); continue; }
    const order = same(s, rev) ? "sym" : s.every((v, i) => i < 2 || v === s[i - 2]) ? "two" : s.every((v, i) => i < 3 || v === s[i - 3]) ? "three" : same([s[0], s[2], s[4]], [s[1], s[3], s[5]]) ? "pairs" : "";
    if (order === "sym") add(`${name}左右对称`, 5); if (order === "two") add(`${name}隔一个一换`, 5); if (order === "three") add(`${name}三个一轮`, 4.5); if (order === "pairs") add(`${name}两两一对`, 4.5);
    if (dim === "num") {
      const step = s.slice(1).map((v, i) => v - s[i]);
      if (step.every(d => d >= 0) || step.every(d => d <= 0)) add(step[0] > 0 || step.some(d => d > 0) ? "数字从小到大" : "数字从大到小", 4.5);
      if (kinds === 5) add("1 到 5 都有", 2.2); else if (kinds === 3 && c[0] === 2) add("数字成双成对", 2.6); else if (kinds === 2 && c[0] === 3) add("两个数字各三张", 2.4); else if (kinds === 3 && same(c, [1, 2, 3])) add("数字一张、两张、三张", 1.6);
      if (s[0] + s[1] + s[2] === s[3] + s[4] + s[5]) add("左右三张数字加起来相等", .8);
      const at = line.indexOf(null); if (at > 0 && at < 5 && !order && (s[at] - s[at - 1]) === (s[at + 1] - s[at]) && s[at] !== s[at - 1]) add(`数字接上 ${s[at - 1]}、${s[at]}、${s[at + 1]}`, 2);
    } else if (kinds === 3 && c[0] === 2) add(`三种${name}各两${dim === "a" ? "只" : "顶"}`, 3); else if (kinds === 2 && c[0] === 3) add(`两种${name}各三${dim === "a" ? "只" : "顶"}`, 2.6); else if (same(c, [1, 2, 3])) add(`${name}一${dim === "a" ? "只" : "顶"}、${CN[2]}${dim === "a" ? "只" : "顶"}、三${dim === "a" ? "只" : "顶"}`, 1.8);
  }
  const spread = (["a", "h", "num"] as const).map(d => { const m = new Map<number, number>(); row.forEach(f => m.set(f[d], (m.get(f[d]) ?? 0) + 1)); return [...m.values()].sort().join(""); });
  if (spread[0] === spread[1] && spread[1] === spread[2]) out.push({ text: spread[0] === "222" ? "每一样都是两两成对" : spread[0] === "123" ? "每一样都是一、二、三" : "三样的多少都一样", dim: "all", w: 2.4 });
  return out.sort((x, y) => y.w - x.w);
}
export const harmony = (line: (number | null)[], card: number) => patterns(line, card).reduce((s, p) => s + p.w, 0);
/** 说理由时能直接点的几句：每种属性先挑最显眼的一条 */
export function reasons(line: (number | null)[], card: number, max = 4) {
  const seen = new Set<string>(), all = patterns(line, card), first = all.filter(p => !seen.has(p.dim) && seen.add(p.dim)); return [...first, ...all.filter(p => !first.includes(p))].slice(0, max).map(p => p.text);
}
