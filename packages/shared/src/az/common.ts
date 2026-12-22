/** 花砖物语五款共用的底子：随机、袋子、事件。各版本的规则在各自文件里，互不引用。 */
export type AzEdition = "base" | "pavilion" | "duel" | "sintra" | "garden";
export type AzLevel = "normal" | "hard";

/** 每个版本的状态都带这些字段；其余字段由各版本自己定义。 */
export interface AzCore {
  edition: AzEdition;
  phase: "playing" | "ended";
  ids: string[];
  round: number;
  /** 只在服务器上：随机种子。发给玩家前必须去掉。 */
  seed: number;
  /** 每出现一个新的决定就加一，服务器用它重新计时。 */
  stage: number;
  events: AzEvent[];
  eventNo: number;
  results?: AzResult[];
}
export interface AzResult { seat: number; total: number; rank: number; tie: number; parts: { label: string; pts: number }[] }
export interface AzEvent { n: number; k: string; seat?: number; [key: string]: unknown }

export function must(ok: unknown, message: string): asserts ok { if (!ok) throw Error(message); }

export function rand(s: { seed: number }): number {
  // mulberry32
  s.seed = (s.seed + 0x6d2b79f5) >>> 0;
  let t = s.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const randInt = (s: { seed: number }, n: number) => Math.floor(rand(s) * n);
export function shuffle<T>(s: { seed: number }, list: T[]): T[] {
  for (let i = list.length - 1; i > 0; i--) { const j = randInt(s, i + 1); [list[i], list[j]] = [list[j], list[i]]; }
  return list;
}
export const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
export const range = (n: number) => Array.from({ length: n }, (_, i) => i);
export const uniq = <T,>(a: T[]) => [...new Set(a)];

/** 袋子只记每种还剩几块，抽的时候才随机，所以不存在会泄露的「砖序」。 */
export interface Sack { seed: number; bag: number[]; lid: number[] }
export function drawTile(s: Sack): number | null {
  if (!sum(s.bag)) { s.bag = s.lid; s.lid = s.bag.map(() => 0); }
  const total = sum(s.bag);
  if (!total) return null;
  let r = randInt(s, total);
  for (let i = 0; i < s.bag.length; i++) { if (r < s.bag[i]) { s.bag[i]--; return i; } r -= s.bag[i]; }
  return null;
}
export function drawMany(s: Sack, n: number): number[] {
  const out: number[] = [];
  while (out.length < n) { const t = drawTile(s); if (t === null) break; out.push(t); }
  return out;
}

const KEEP_EVENTS = 80;
/** n 是事件编号，牌桌靠它决定演到哪，事件内容里不能再用 n（块数用 num） */
export function emit(s: AzCore, k: string, data: Record<string, unknown> & { n?: never; k?: never } = {}) {
  s.events.push({ ...data, n: ++s.eventNo, k });
  if (s.events.length > KEEP_EVENTS) s.events.splice(0, s.events.length - KEEP_EVENTS);
}
export function rankResults(rows: { seat: number; total: number; tie: number; parts: AzResult["parts"] }[]): AzResult[] {
  return rows.map(r => ({ ...r, rank: 1 + rows.filter(o => o.total > r.total || (o.total === r.total && o.tie > r.tie)).length }))
    .sort((a, b) => a.rank - b.rank || a.seat - b.seat);
}
export const FACTORIES = [0, 5, 5, 7, 9];
/** 人机挑分数最高的走法；普通档带一点随机，不会每次都一样。 */
export function pickBest<A>(s: { seed: number }, options: A[], score: (a: A) => number, noise: number): A {
  let best = options[0], top = -Infinity;
  for (const o of options) { const v = score(o) + rand(s) * noise; if (v > top) { top = v; best = o; } }
  return best;
}
