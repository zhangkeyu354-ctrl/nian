import { describe, expect, it } from "vitest";
import { damp } from "../src/ma/arena.ts";
import { groundMatrix, lens, project, type Shot } from "../src/ma/camera3.ts";

const shot: Shot = { lo: -0.25, hi: 5.2, mid: 1.5, wide: 3.35 }, inset = { top: 80, bottom: 16 };
/** 按浏览器的做法用 matrix3d 变换图层里的一个点 */
const css = (m: string, x: number, y: number) => { const v = m.slice(9, -1).split(",").map(Number), w = v[3] * x + v[7] * y + v[15]; return { x: (v[0] * x + v[4] * y + v[12]) / w, y: (v[1] * x + v[5] * y + v[13]) / w }; };

describe("魔法运动员立体赛道镜头", () => {
  it.each([[true, 390, 470], [false, 560, 390], [true, 360, 300]])("棋盘图层和纸板人落在同一个点（竖屏 %s，%i×%i）", (tall, w, h) => {
    const l = lens(tall ? shot : { lo: -0.12, hi: 3.1, mid: 3.4, wide: 7.2 }, w, h, inset, tall), a = 0.007;
    for (const [x, y] of [[0.4, 0.3], [3, 1.5], [6, 2.8]]) {
      const p = project(l, x, y), q = css(groundMatrix(l, 0, 0, a), x / a, y / a);
      expect(q.x).toBeCloseTo(p.x, 1); expect(q.y).toBeCloseTo(p.y, 1);
    }
  });
  it("竖屏：越往前跑越远、越小，离镜头近的在画面下方", () => {
    const l = lens(shot, 390, 470, inset, true), near = project(l, 0.3, 0.4), far = project(l, 5, 0.4);
    expect(near.y).toBeGreaterThan(far.y); expect(near.s).toBeGreaterThan(far.s);
    expect(project(l, 1, 0.3).x).toBeLessThan(project(l, 1, 2.7).x);
    expect(project(l, shot.lo, 1.5).y).toBeLessThanOrEqual(470);
  });
  it("镜头跟随会停在目标上，不会冲过头来回晃", () => {
    let v = 0, s = 0, top = 0;
    for (let i = 0; i < 200; i++) { [v, s] = damp(v, 5, s, 0.28, 1 / 60); top = Math.max(top, v); }
    expect(v).toBeCloseTo(5, 3); expect(top).toBeLessThan(5.01);
  });
});
