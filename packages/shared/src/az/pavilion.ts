import { FACTORIES, drawMany, drawTile, emit, must, pickBest, rand, range, rankResults, sum, uniq, type AzCore, type AzLevel } from "./common.ts";

/* 颜色编号：0 紫 1 绿 2 橙 3 黄 4 蓝 5 红。星位：0 左上 1 右上 2 右 3 右下 4 左下 5 左 6 中央。
   星内六格从正上方起顺时针：0 上 1 右上 2 右下 3 下 4 左下 5 左上。逐格数据见资料包 168 格表。 */
export type PavBoard = "color" | "free" | "glazeO" | "glazeP";
export interface PavConfig { board: PavBoard; wild: "std" | "mini"; goals: boolean }
export function normalizePavilion(raw: unknown): PavConfig {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<PavConfig>;
  const board = r.board && ["color", "free", "glazeO", "glazeP"].includes(r.board) ? r.board : "color";
  return { board, wild: r.wild === "mini" && !board.startsWith("glaze") ? "mini" : "std", goals: r.goals === true };
}
const COST_COLOR = [[6, 1, 2, 3, 4, 5], [5, 6, 1, 2, 3, 4], [4, 5, 6, 1, 2, 3], [3, 4, 5, 6, 1, 2], [2, 3, 4, 5, 6, 1], [1, 2, 3, 4, 5, 6], [1, 2, 3, 4, 5, 6]];
const COST_FREE = [[6, 3, 2, 1, 4, 5], [5, 6, 3, 2, 1, 4], [4, 5, 6, 3, 2, 1], [1, 4, 5, 6, 3, 2], [2, 1, 4, 5, 6, 3], [3, 2, 1, 4, 5, 6], [3, 3, 3, 3, 3, 3]];
const OUTER = [2, 5, 4, 3, 1, 0], CENTER_O = [0, 1, 2, 3, 4, 5], CENTER_P = [2, 5, 4, 3, 1, 0];
const isFree = (b: PavBoard) => b === "free" || b === "glazeP";
export const pavCost = (b: PavBoard, star: number, cell: number) => (isFree(b) ? COST_FREE : COST_COLOR)[star][cell];
/** 这一格固定要哪种颜色；null 表示由玩家决定 */
export function pavFixed(b: PavBoard, star: number, cell: number): number | null {
  if (star === 6) return b === "glazeO" ? CENTER_O[cell] : b === "glazeP" ? CENTER_P[cell] : null;
  return isFree(b) ? null : OUTER[star];
}
export const wildOrder = (c: PavConfig) => c.board === "glazeP" ? [2, 5, 4, 3, 1, 0] : c.wild === "mini" ? [3, 5, 1, 2, 0, 4] : [0, 1, 2, 3, 4, 5];
export const starPoints = (b: PavBoard) => b === "glazeP" ? { colors: [14, 15, 20, 16, 17, 18], multi: 15 } : { colors: [20, 18, 17, 16, 15, 14], multi: b === "glazeO" ? 15 : 12 };
export const numberPoints = (b: PavBoard) => b === "glazeP" ? [3, 6, 18, 12] : [4, 8, 12, 16];
export const setPoints = (b: PavBoard) => b === "glazeO" ? 15 : b === "glazeP" ? 12 : 0;

export type StructKind = "pillar" | "statue" | "window" | "fountain";
export interface Struct { kind: StructKind; i: number; cells: [number, number][]; gain: number }
const N = 0, NE = 1, SE = 2, S = 3, SW = 4, NW = 5;
const PILLAR: [number, number][][] = [[[0, SE], [0, S], [6, N], [6, NW]], [[1, S], [1, SW], [6, NE], [6, N]], [[2, SW], [2, NW], [6, SE], [6, NE]], [[3, NW], [3, N], [6, S], [6, SE]], [[4, N], [4, NE], [6, SW], [6, S]], [[5, NE], [5, SE], [6, NW], [6, SW]]];
const STATUE: [number, number][][] = [[[0, NE], [0, SE], [1, NW], [1, SW]], [[1, SE], [1, S], [2, N], [2, NW]], [[2, S], [2, SW], [3, NE], [3, N]], [[3, SW], [3, NW], [4, SE], [4, NE]], [[4, NW], [4, N], [5, S], [5, SE]], [[5, N], [5, NE], [0, SW], [0, S]]];
const WINDOW: [number, number][][] = [[[0, NW], [0, N]], [[1, N], [1, NE]], [[2, NE], [2, SE]], [[3, SE], [3, S]], [[4, S], [4, SW]], [[5, SW], [5, NW]]];
const FOUNTAIN: [number, number][][] = [[[0, N], [0, NE], [1, NW], [1, N]], [[1, NE], [1, SE], [2, N], [2, NE]], [[2, SE], [2, S], [3, NE], [3, SE]], [[3, S], [3, SW], [4, SE], [4, S]], [[4, SW], [4, NW], [5, S], [5, SW]], [[5, NW], [5, N], [0, SW], [0, NW]]];
const make = (kind: StructKind, list: [number, number][][], gain: number): Struct[] => list.map((cells, i) => ({ kind, i, cells, gain }));
export const structures = (b: PavBoard): Struct[] => [...make("pillar", PILLAR, 1), ...make("statue", STATUE, 2), ...make("window", WINDOW, 3), ...(b.startsWith("glaze") ? make("fountain", FOUNTAIN, 1) : [])];
export type Stars = (number | null)[][];
const done = (st: Stars, x: Struct) => x.cells.every(([a, b]) => st[a][b] !== null);
export const builtOf = (b: PavBoard, st: Stars) => structures(b).filter(x => done(st, x));

/** 2019 目标奖励 16 张：先完成的人拿走 */
export const PAV_GOALS = [
  "完成一颗红星", "完成一颗蓝星", "完成一颗黄星", "完成一颗紫星", "完成一颗绿星", "完成一颗橙星", "完成中央的六色星",
  "围满 4 根柱子", "围满 3 座雕像", "围满 2 扇窗", "围满 1 扇窗、2 座雕像、3 根柱子",
  "盖满所有数字 1", "盖满所有数字 2", "盖满所有数字 3", "盖满所有数字 4", "分数达到 40",
];
export function goalMet(b: PavBoard, p: Pick<PavPlayer, "stars" | "score">, g: number): boolean {
  if (g < 6) { const c = [5, 4, 3, 0, 1, 2][g]; return p.stars.some(st => st.every(t => t === c)); }
  if (g === 6) return p.stars[6].every(t => t !== null) && uniq(p.stars[6]).length === 6;
  if (g === 15) return p.score >= 40;
  if (g >= 11) return numberDone(b, p.stars, g - 10);
  const k = builtOf(b, p.stars), c = (x: StructKind) => k.filter(s => s.kind === x).length;
  return g === 7 ? c("pillar") >= 4 : g === 8 ? c("statue") >= 3 : g === 9 ? c("window") >= 2 : c("window") >= 1 && c("statue") >= 2 && c("pillar") >= 3;
}
export const numberDone = (b: PavBoard, st: Stars, n: number) => st.every((cells, s) => cells.every((t, c) => pavCost(b, s, c) !== n || t !== null));

export interface PavPlayer { score: number; hand: number[]; stars: Stars; passed: boolean; goals: number[] }
export interface PavState extends AzCore {
  edition: "pavilion"; config: PavConfig; bag: number[]; lid: number[];
  factories: number[][]; center: number[]; centerFirst: boolean; supply: (number | null)[];
  step: "take" | "place"; turn: number; first: number; nextFirst: number; picks: number; goals: number[]; players: PavPlayer[];
}
export type PavAction =
  | { t: "take"; from: number; color: number }
  | { t: "place"; star: number; cell: number; color: number; wild: number }
  | { t: "pick"; i: number }
  | { t: "pass"; keep: number[] };

export const wildOf = (s: Pick<PavState, "config" | "round">) => wildOrder(s.config)[Math.min(5, s.round - 1)];
export function createPavilion(ids: string[], raw: unknown, seed: number): PavState {
  must(ids.length >= 2 && ids.length <= 4, "夏日行宫需要 2 到 4 人");
  const config = normalizePavilion(raw);
  const s: PavState = {
    edition: "pavilion", phase: "playing", ids, round: 0, seed: seed >>> 0, stage: 0, events: [], eventNo: 0, config, bag: Array(6).fill(22), lid: Array(6).fill(0),
    factories: [], center: [], centerFirst: true, supply: Array(10).fill(null), step: "take", turn: 0, first: 0, nextFirst: 0, picks: 0, goals: config.goals ? range(16) : [],
    players: ids.map(() => ({ score: 5, hand: Array(6).fill(0), stars: range(7).map(() => Array(6).fill(null)), passed: false, goals: [] })),
  };
  s.first = s.nextFirst = Math.floor(rand(s) * ids.length);
  refillSupply(s); setup(s);
  return s;
}
function refillSupply(s: PavState) { s.supply = s.supply.map(t => t ?? drawTile(s)); }
function setup(s: PavState) {
  s.round++; s.step = "take"; s.turn = s.first; s.center = []; s.centerFirst = true;
  s.players.forEach(p => (p.passed = false));
  s.factories = range(FACTORIES[s.ids.length]).map(() => drawMany(s, 4));
  emit(s, "deal", { round: s.round, wild: wildOf(s), first: s.first });
  s.stage++;
  if (!s.factories.some(f => f.length)) startPlace(s);
}
function startPlace(s: PavState) { s.step = "place"; s.turn = s.nextFirst; emit(s, "placing", { round: s.round }); }
export const waitingPavilion = (s: PavState) => s.phase === "ended" ? [] : [s.turn];

/** 这颗星的这一格能不能放这种颜色 */
export function cellBlock(b: PavBoard, stars: Stars, star: number, cell: number, color: number): string | null {
  const st = stars[star];
  if (!st || st[cell] === undefined) return "没有这一格";
  if (st[cell] !== null) return "这一格已经有砖";
  const fixed = pavFixed(b, star, cell);
  if (fixed !== null) return fixed === color ? null : "这一格要放指定的颜色";
  const have = st.filter((t): t is number => t !== null);
  if (star === 6 && !isFree(b)) return have.includes(color) ? "中央星的六块颜色都要不同" : null;
  if (have.length < 2) return null;
  if (have[0] === have[1]) return color === have[0] ? null : "这颗星已经定成单色";
  return have.includes(color) ? "这颗星已经定成六色，不能重复" : null;
}
export function wildRange(s: Pick<PavState, "config" | "round">, hand: number[], color: number, cost: number): [number, number] | null {
  const w = wildOf(s);
  if (color === w) return hand[w] >= cost ? [0, 0] : null;
  if (hand[color] < 1) return null;
  const lo = Math.max(0, cost - hand[color]), hi = Math.min(cost - 1, hand[w]);
  return lo <= hi ? [lo, hi] : null;
}
/** 环形相连的格数（含自己） */
export function runCells(st: (number | null)[], cell: number): number[] {
  const out = [cell];
  for (const d of [1, 5]) for (let k = (cell + d) % 6; st[k] !== null && !out.includes(k); k = (k + d) % 6) out.push(k);
  return out;
}
export function applyPavilion(s: PavState, seat: number, a: PavAction) {
  must(waitingPavilion(s).includes(seat), "还没轮到你");
  const p = s.players[seat], n = s.ids.length, w = wildOf(s);
  if (a.t === "take") {
    must(s.step === "take", "现在是贴砖的时候");
    const center = a.from === -1, pool = center ? s.center : s.factories[a.from];
    must(pool?.length, "这里没有砖");
    must(pool.includes(a.color), "这里没有这种砖");
    const onlyWild = pool.every(t => t === w);
    must(a.color !== w || onlyWild, "本轮万能色不能单独拿，除非这里只剩它");
    const got = onlyWild ? [w] : [...pool.filter(t => t === a.color), ...(pool.includes(w) ? [w] : [])];
    const rest = [...pool];
    for (const t of got) { rest.splice(rest.indexOf(t), 1); p.hand[t]++; }
    let lost = 0, first = false;
    if (center) {
      s.center = rest;
      if (s.centerFirst) { s.centerFirst = false; s.nextFirst = seat; first = true; const old = p.score; p.score = Math.min(old, Math.max(1, old - got.length)); lost = old - p.score; }
    } else { s.factories[a.from] = []; s.center.push(...rest); }
    emit(s, "take", { seat, from: a.from, got, rest: center ? [] : rest, first, lost });
    s.stage++;
    if (s.center.length || s.factories.some(f => f.length)) s.turn = (s.turn + 1) % n; else startPlace(s);
    return;
  }
  must(s.step === "place", "先把桌上的砖拿完");
  if (a.t === "pick") {
    must(s.picks > 0, "现在不能从补给拿砖");
    const t = s.supply[a.i];
    must(t !== null && t !== undefined, "这里没有砖");
    s.supply[a.i] = null; p.hand[t]++; s.picks--;
    emit(s, "pick", { seat, i: a.i, tile: t });
    s.stage++;
    if (!s.picks || !s.supply.some(x => x !== null)) endPlace(s);
    return;
  }
  must(!s.picks, "先从补给里选砖");
  if (a.t === "pass") {
    const total = sum(p.hand), last = s.round >= 6;
    must(Array.isArray(a.keep) && a.keep.length === 6 && a.keep.every((k, i) => Number.isInteger(k) && k >= 0 && k <= p.hand[i]), "留下的砖不对");
    must(sum(a.keep) <= 4, "最多留 4 块");
    const keep = last ? Array(6).fill(0) : a.keep, drop = total - sum(keep), old = p.score;
    p.hand.forEach((h, i) => { s.lid[i] += h - keep[i]; });
    p.hand = [...keep]; p.passed = true; p.score = Math.min(old, Math.max(1, old - drop));
    emit(s, "pass", { seat, keep, drop, lost: old - p.score });
    return nextPlace(s);
  }
  must(a.t === "place", "无效操作");
  const why = cellBlock(s.config.board, p.stars, a.star, a.cell, a.color);
  must(!why, why ?? "");
  const cost = pavCost(s.config.board, a.star, a.cell), r = wildRange(s, p.hand, a.color, cost);
  must(r, "砖不够");
  must(Number.isInteger(a.wild) && a.wild >= r[0] && a.wild <= r[1], "万能砖的数量不对");
  p.hand[a.color] -= cost - a.wild; p.hand[w] -= a.wild;
  s.lid[a.color] += cost - a.wild - 1; s.lid[w] += a.wild;
  const before = new Set(builtOf(s.config.board, p.stars).map(x => x.kind + x.i));
  p.stars[a.star][a.cell] = a.color;
  const run = runCells(p.stars[a.star], a.cell);
  p.score += run.length;
  const built = builtOf(s.config.board, p.stars).filter(x => !before.has(x.kind + x.i));
  let picks = sum(built.map(x => x.gain));
  const goals = s.goals.filter(g => goalMet(s.config.board, p, g));
  s.goals = s.goals.filter(g => !goals.includes(g)); p.goals.push(...goals); picks += goals.length;
  s.picks = Math.min(picks, s.supply.filter(t => t !== null).length);
  emit(s, "place", { seat, star: a.star, cell: a.cell, color: a.color, paid: [cost - a.wild, a.wild], pts: run.length, run, built: built.map(x => [x.kind, x.i, x.gain]), goals });
  if (s.picks) { s.stage++; return; }
  endPlace(s);
}
function endPlace(s: PavState) { s.picks = 0; refillSupply(s); nextPlace(s); }
function nextPlace(s: PavState) {
  s.stage++;
  if (!s.players.every(p => p.passed)) { do s.turn = (s.turn + 1) % s.ids.length; while (s.players[s.turn].passed); return; }
  s.first = s.nextFirst;
  if (s.round >= 6) finish(s); else setup(s);
}
export function pavBonus(b: PavBoard, stars: Stars) {
  const sp = starPoints(b), parts: { label: string; pts: number }[] = [], names = ["紫", "绿", "橙", "黄", "蓝", "红"];
  stars.forEach(st => { if (st.some(t => t === null)) return; const mono = st.every(t => t === st[0]); parts.push(mono ? { label: names[st[0]!] + "星", pts: sp.colors[st[0]!] } : { label: "六色星", pts: sp.multi }); });
  numberPoints(b).forEach((pts, i) => { if (numberDone(b, stars, i + 1)) parts.push({ label: `盖满数字 ${i + 1}`, pts }); });
  if (setPoints(b)) { const k = builtOf(b, stars), sets = Math.min(...(["pillar", "statue", "window", "fountain"] as const).map(x => k.filter(y => y.kind === x).length)); if (sets) parts.push({ label: `四种建筑 ${sets} 套`, pts: sets * setPoints(b) }); }
  return parts;
}
function finish(s: PavState) {
  s.phase = "ended";
  s.results = rankResults(s.players.map((p, seat) => { const parts = pavBonus(s.config.board, p.stars); return { seat, total: p.score + sum(parts.map(x => x.pts)), tie: 0, parts: [{ label: "六轮得分", pts: p.score }, ...parts] }; }));
  emit(s, "end");
}

export function legalPavilion(s: PavState, seat: number): PavAction[] {
  if (!waitingPavilion(s).includes(seat)) return [];
  const p = s.players[seat], w = wildOf(s), out: PavAction[] = [];
  if (s.step === "take") {
    [s.center, ...s.factories].forEach((pool, i) => { const only = pool.every(t => t === w); for (const color of uniq(pool)) if (color !== w || only) out.push({ t: "take", from: i - 1, color }); });
    return out;
  }
  if (s.picks) return s.supply.flatMap((t, i) => t === null ? [] : [{ t: "pick" as const, i }]);
  for (const star of range(7)) for (const cell of range(6)) {
    if (p.stars[star][cell] !== null) continue;
    for (const color of range(6)) {
      if (!p.hand[color] || cellBlock(s.config.board, p.stars, star, cell, color)) continue;
      const r = wildRange(s, p.hand, color, pavCost(s.config.board, star, cell));
      if (r) for (let wild = r[0]; wild <= r[1]; wild++) out.push({ t: "place", star, cell, color, wild });
    }
  }
  out.push({ t: "pass", keep: bestKeep(s, p) });
  return out;
}
/** 停手时默认留什么：先留下一轮的万能色，再留最多的颜色 */
export function bestKeep(s: Pick<PavState, "config" | "round">, p: Pick<PavPlayer, "hand">): number[] {
  if (s.round >= 6) return Array(6).fill(0);
  const next = wildOrder(s.config)[s.round], left = [...p.hand], keep = Array(6).fill(0);
  for (let i = 0; i < 4; i++) {
    const c = left[next] ? next : left.indexOf(Math.max(...left));
    if (!left[c]) break;
    left[c]--; keep[c]++;
  }
  return keep;
}
function placeValue(s: PavState, p: PavPlayer, star: number, cell: number, color: number): number {
  const b = s.config.board;
  p.stars[star][cell] = color;
  const st = p.stars[star], pts = runCells(st, cell).length, filled = st.filter(t => t !== null).length, sp = starPoints(b);
  const mono = st.every(t => t === null || t === st.find(x => x !== null)), prize = star === 6 || (!mono && filled > 1) ? sp.multi : sp.colors[color];
  let v = pts + prize * (filled === 6 ? 1 : [0, .06, .12, .22, .36, .6][filled] - [0, 0, .06, .12, .22, .36][filled]);
  for (const x of structures(b)) if (x.cells.some(([a, c]) => a === star && c === cell)) { const k = x.cells.filter(([a, c]) => p.stars[a][c] !== null).length / x.cells.length; v += x.gain * (k === 1 ? 2.1 : k * .7); }
  p.stars[star][cell] = null;
  return v;
}
/** 手里这些砖大概能换来多少分 */
function handValue(s: PavState, p: PavPlayer, hand: number[]): number {
  const h = [...hand], stars = p.stars.map(x => [...x]), q = { ...p, stars };
  let v = 0;
  for (let k = 0; k < 9; k++) {
    let best: { v: number; star: number; cell: number; color: number; cost: number; wild: number } | null = null;
    for (const star of range(7)) for (const cell of range(6)) for (const color of range(6)) {
      if (!h[color] || cellBlock(s.config.board, stars, star, cell, color)) continue;
      const cost = pavCost(s.config.board, star, cell), r = wildRange(s, h, color, cost);
      if (!r) continue;
      const val = placeValue(s, q, star, cell, color), rate = val - cost * .55 - r[0] * .3;
      if (!best || rate > best.v) best = { v: rate, star, cell, color, cost, wild: r[0] };
    }
    if (!best) break;
    v += Math.max(.2, best.v + best.cost * .3);
    h[best.color] -= best.cost - best.wild; h[wildOf(s)] -= best.wild; stars[best.star][best.cell] = best.color;
  }
  const left = sum(h);
  return v + (s.round >= 6 ? -left : Math.min(4, left) * .55 - Math.max(0, left - 4));
}
export function botPavilion(s: PavState, seat: number, level: AzLevel): PavAction {
  const p = s.players[seat], moves = legalPavilion(s, seat), hard = level === "hard", w = wildOf(s);
  if (moves.length === 1) return moves[0];
  if (s.step === "take") return pickBest(s, moves, a => {
    if (a.t !== "take") return 0;
    const pool = a.from === -1 ? s.center : s.factories[a.from], only = pool.every(t => t === w), n = only ? 1 : pool.filter(t => t === a.color).length, hand = [...p.hand];
    if (only) hand[w]++; else { hand[a.color] += n; if (pool.includes(w)) hand[w]++; }
    const took = n + (!only && pool.includes(w) ? 1 : 0), penalty = a.from === -1 && s.centerFirst ? took - 1.5 : 0;
    return (hard ? handValue(s, p, hand) : took * 1.2 + hand[a.color] * .5) - penalty;
  }, hard ? .1 : 1.5);
  if (s.picks) return pickBest(s, moves, a => { if (a.t !== "pick") return 0; const t = s.supply[a.i]!, hand = [...p.hand]; hand[t]++; return (hard ? handValue(s, p, hand) : hand[t]) + (t === w ? 1.2 : 0); }, hard ? .05 : .8);
  const left = sum(p.hand);
  return pickBest(s, moves, a => {
    if (a.t === "pass") return s.round >= 6 ? -99 : left <= 4 ? (hard ? 1.6 : 1.2) : 1.2 - (left - 4) * 1.3;
    if (a.t !== "place") return 0;
    const cost = pavCost(s.config.board, a.star, a.cell);
    // 尽量少用万能砖；便宜的先放
    return placeValue(s, p, a.star, a.cell, a.color) - cost * (left > 4 ? .12 : .5) - a.wild * .35 + (s.round >= 6 ? 5 : 0);
  }, hard ? .05 : 1);
}
export function viewPavilion(s: PavState) { const { seed: _s, bag, lid, ...rest } = s; return { ...rest, bagLeft: sum(bag), lidLeft: sum(lid) }; }
export type PavView = ReturnType<typeof viewPavilion>;
export const pavTiles = (s: PavState) => sum(s.bag) + sum(s.lid) + s.center.length + sum(s.factories.map(f => f.length)) + s.supply.filter(t => t !== null).length + sum(s.players.map(p => sum(p.hand) + p.stars.flat().filter(t => t !== null).length));
