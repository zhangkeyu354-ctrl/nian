import { describe, expect, it } from "vitest";
import { appendChunk, copyDrawing, emptyDrawing, type Chunk, type Drawing } from "../../../packages/drawing-party/src/index.ts";
import { paintAppended } from "../src/drawing/render.ts";

// 只记录画了几段，不需要真实画布
function fakeCanvas() {
  const calls = { stroke: 0 };
  const g = {
    setTransform() {}, beginPath() {}, moveTo() {}, lineTo() {}, quadraticCurveTo() {},
    stroke() { calls.stroke++; },
    set strokeStyle(_: string) {}, set lineWidth(_: number) {}, set lineCap(_: string) {}, set lineJoin(_: string) {},
  };
  return { canvas: { width: 1024, height: 512, getContext: () => g } as unknown as HTMLCanvasElement, calls };
}
const chunk = (seq: number, n: number, end = false, id = "a"): Chunk => ({
  id, seq, color: 0, width: 8, end,
  points: Array.from({ length: n }, (_, j) => [10 + seq * 60 + j * 5, 100, seq * 1000 + j * 16]),
});
// 与客户端收到 dp:ink 时的做法一致：写时复制
const add = (d: Drawing, c: Chunk) => { const next = copyDrawing(d); appendChunk(next, c); return next; };

describe("观看作画只补画新增部分", () => {
  it("同一笔追加的点只补画新段", () => {
    const { canvas, calls } = fakeCanvas();
    const a = add(emptyDrawing(2), chunk(0, 6));
    const b = add(a, chunk(1, 6));
    expect(paintAppended(canvas, a, b)).toBe(true);
    expect(calls.stroke).toBe(6);
  });
  it("新的一笔（未抬笔）也能增量画", () => {
    const { canvas } = fakeCanvas();
    const a = add(add(emptyDrawing(2), chunk(0, 4)), chunk(1, 0, true));
    const b = add(a, chunk(0, 5, false, "b"));
    expect(paintAppended(canvas, a, b)).toBe(true);
  });
  it("抬笔、撤销、清空、换画都要求整幅重画", () => {
    const { canvas } = fakeCanvas();
    const a = add(emptyDrawing(2), chunk(0, 6));
    expect(paintAppended(canvas, a, add(a, chunk(1, 3, true)))).toBe(false);
    const undone = { ...a, strokes: [], revision: a.revision + 1 };
    expect(paintAppended(canvas, a, undone)).toBe(false);
    const two = add(add(a, chunk(1, 0, true)), chunk(0, 4, false, "b"));
    expect(paintAppended(canvas, two, structuredClone(add(two, chunk(1, 3, false, "b"))))).toBe(false);
    expect(paintAppended(canvas, a, { ...emptyDrawing(1), revision: 9 })).toBe(false);
  });
});
