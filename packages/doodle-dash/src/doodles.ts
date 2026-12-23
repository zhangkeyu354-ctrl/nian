/**
 * 人机画的画：真人随手画的简笔画，取自 Google「Quick, Draw!」数据集（CC BY 4.0，https://github.com/googlecreativelab/quickdraw-dataset）。
 * 只在服务器用（答案和画都不能提前到玩家手里），不要从网页代码引用。
 * doodles.json：words 是「词里出现的字 → 画的种类」（长词在前），kinds 是每种的几幅画，坐标 0..255。
 */
import { readFileSync } from "node:fs";
import type { Drawing, Stroke } from "./index.ts";

const { words, kinds } = JSON.parse(readFileSync(new URL("./doodles.json", import.meta.url), "utf8")) as {
  words: Record<string, string>;
  kinds: Record<string, number[][][]>;
};
const KEYS = Object.keys(words);

/** 这个词该画什么：先找一模一样的，再找词里含有的（「喂鱼」画鱼）；没有就返回 null */
export function doodleKind(forms: string[]): string | null {
  for (const f of forms) if (Object.hasOwn(words, f)) return known(words[f]);
  // 单字容易误伤（「马桶」不是马），放在词尾才算
  for (const f of forms) for (const k of KEYS) if (k.length > 1 ? f.includes(k) : f.endsWith(k)) return known(words[k]);
  return null;
}

/** 表里写 skip 的词：字面像但不是一回事（「斑马线」不是马），宁可不会画 */
const known = (kind: string) => (kind === "skip" ? null : kind);

/** 人机的一幅画。h 决定挑哪一幅、摆在哪、用什么颜色 */
export function doodleFor(forms: string[], h: number): Stroke[] {
  let x = (h + 1) | 0;
  const rnd = () => ((x = (Math.imul(x, 1103515245) + 12345) & 0x7fffffff), x / 0x7fffffff);
  rnd();
  const kind = doodleKind(forms);
  if (!kind) return scribble(rnd);
  const list = kinds[kind];
  const pic = list[Math.floor(rnd() * list.length)];
  const k = 2.7 + rnd() * 0.5,
    turn = (rnd() - 0.5) * 0.14,
    dx = 500 + (rnd() - 0.5) * 90,
    dy = 500 + (rnd() - 0.5) * 90;
  const c = rnd() < 0.55 ? 0 : [1, 2, 4, 5, 6, 7][Math.floor(rnd() * 6)]; // 黄色太浅，不用
  const cos = Math.cos(turn) * k,
    sin = Math.sin(turn) * k;
  return pic.map((s) => {
    const p: number[] = [];
    for (let i = 0; i < s.length; i += 2) {
      const a = s[i] - 128,
        b = s[i + 1] - 128;
      p.push(clamp(dx + a * cos - b * sin), clamp(dy + a * sin + b * cos));
    }
    return { w: 10, ...(c ? { c } : {}), p };
  });
}
const clamp = (v: number) => Math.max(10, Math.min(990, Math.round(v)));

/** 不会画的词：绕几个圈糊弄过去 */
function scribble(rnd: () => number): Stroke[] {
  const n = 2 + Math.floor(rnd() * 2);
  const out: Stroke[] = Array.from({ length: n }, () => {
    const p: number[] = [];
    const cx = 300 + rnd() * 400,
      cy = 300 + rnd() * 400,
      r = 70 + rnd() * 120,
      a0 = rnd() * 6;
    for (let i = 0; i < 26; i++) p.push(clamp(cx + Math.cos(a0 + i * 0.6) * r * (0.5 + i / 40)), clamp(cy + Math.sin(a0 + i * 0.6) * r * 0.7));
    return { w: 10, p };
  });
  return out;
}

/** 画到一半：按点数截取前 part（0..1） */
export function partOf(strokes: Stroke[], part: number, rev: number): Drawing {
  let left = Math.ceil(strokes.reduce((n, s) => n + s.p.length / 2, 0) * part);
  const out: Stroke[] = [];
  for (const s of strokes) {
    if (left <= 0) break;
    const n = Math.min(left, s.p.length / 2);
    out.push({ ...s, p: s.p.slice(0, n * 2) });
    left -= n;
  }
  return { rev, strokes: out };
}
