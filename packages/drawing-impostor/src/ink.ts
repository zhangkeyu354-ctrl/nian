export const PAPER_WIDTH = 768, PAPER_HEIGHT = 600;
export const INK_COLORS = ["#292138", "#f4ebde", "#e45b71", "#cf8a39", "#edbf48", "#75a268", "#4aa69a", "#4479bc", "#926fce", "#8b5947", "#e19baf"];
export const INK_WIDTHS = [4, 9, 18] as const;
export type Point = [x: number, y: number];
export type InkAction = { id: string } & (
  { type: "stroke"; pen: "brush" | "eraser"; stroke: string; color: string; width: number; points: Point[]; part: number; done: boolean } |
  { type: "fill"; color: string; point: Point } | { type: "undo" } | { type: "clear" }
);
export type Ink = InkAction & { revision: number; at: number };
export type Page = { revision: number; ops: Ink[] };
export type Book = Record<string, Page>;
export const emptyPage = (): Page => ({ revision: 0, ops: [] });
function point(v: unknown): Point {
  if (!Array.isArray(v) || v.length !== 2 || !v.every(x => Number.isInteger(x) && x >= 0 && x <= 1024)) throw Error("笔画坐标超出画纸");
  return [v[0], v[1]];
}
const validId = (v: unknown): v is string => typeof v === "string" && /^[a-zA-Z0-9:_-]{1,55}$/.test(v);
const inkColor = (v: unknown) => {
  if (typeof v !== "string" || !/^#[a-fA-F0-9]{6}$/.test(v)) throw Error("颜色不正确");
  return v.toLowerCase();
};
export function validateInk(v: unknown): InkAction {
  if (!v || typeof v !== "object") throw Error("笔画内容不正确");
  const a = v as Record<string, unknown>;
  if (!validId(a.id)) throw Error("笔画编号不正确");
  if (a.type === "clear" || a.type === "undo") return { id: a.id, type: a.type };
  if (a.type === "fill") return { id: a.id, type: a.type, color: inkColor(a.color), point: point(a.point) };
  if (a.type !== "stroke" || !validId(a.stroke) || (a.pen !== "brush" && a.pen !== "eraser") ||
      !INK_WIDTHS.some(w => w === a.width) || typeof a.part !== "number" || !Number.isInteger(a.part) || a.part < 0 || a.part > 2300 ||
      !Array.isArray(a.points) || a.points.length > 80 || typeof a.done !== "boolean" || (!a.points.length && (!a.done || a.part === 0))) throw Error("无效笔画");
  return { type: "stroke", id: a.id, stroke: a.stroke, pen: a.pen, color: inkColor(a.color), width: a.width as number, part: a.part, points: a.points.map(point), done: a.done };
}
type StrokeOp = Extract<Ink, { type: "stroke" }>;
type PageCache = { ids: Map<string, Ink>; byStroke: Map<string, StrokeOp>; points: number };
const indexes = new WeakMap<Page, PageCache>();
function index(page: Page) {
  let cache = indexes.get(page);
  if (cache) return cache;
  cache = { ids: new Map(), byStroke: new Map(), points: 0 };
  for (const op of page.ops) {
    cache.ids.set(op.id, op);
    if (op.type === "stroke") { cache.byStroke.set(op.stroke, op); cache.points += op.points.length; }
  }
  indexes.set(page, cache);
  return cache;
}
export function appendInk(page: Page, input: unknown, now: number, budget?: (action: InkAction) => void) {
  const a = validateInk(input), cache = index(page);
  const old = cache.ids.get(a.id);
  if (old) return { ink: old, accepted: false };
  // A whole round has a bound independent of packet timing; a single long stroke is allowed.
  if (page.ops.length >= 3_200) throw Error("本轮笔画已满");
  if (a.type === "stroke") {
    const previous = cache.byStroke.get(a.stroke);
    if (a.part !== (previous ? previous.part + 1 : 0) || previous?.done ||
      (previous && (previous.color !== a.color || previous.pen !== a.pen || previous.width !== a.width))) throw Error("笔画顺序已变化，请接回画纸");
    if (cache.points + a.points.length > 36_000) throw Error("本轮画纸点数已满");
  }
  budget?.(a);
  const ink: Ink = { ...a, revision: ++page.revision, at: now };
  page.ops.push(ink);
  cache.ids.set(a.id, ink);
  if (ink.type === "stroke") { cache.byStroke.set(ink.stroke, ink); cache.points += ink.points.length; }
  return { ink, accepted: true };
}
export function animationKey(op: InkAction) {
  return op.type === "stroke" ? "s:" + op.stroke : "o:" + op.id;
}
/** Undo removes the entire most recent input job. Clear is itself a reversible job. */
export function visibleOps(ops: InkAction[]) {
  const done: InkAction[][] = [];
  for (const op of ops) {
    if (op.type === "undo") { done.pop(); continue; }
    const last = done.at(-1);
    if (op.type === "stroke" && last?.length && animationKey(last[0]!) === animationKey(op)) last.push(op);
    else done.push([op]);
  }
  let from = 0;
  for (let j = done.length - 1; j >= 0; --j) if (done[j]![0]?.type === "clear") { from = j + 1; break; }
  return done.slice(from).flat();
}
