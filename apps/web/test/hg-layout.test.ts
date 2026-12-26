import { describe, expect, it } from "vitest";
import { hot, layout, type Box } from "../src/hg/layout.ts";

const over = (a: Box, b: Box) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > .5 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > .5;
/** 屏幕大小减去 44 高的顶栏 */
const SIZES = [[360, 640], [390, 844], [430, 932], [320, 568], [390, 664], [360, 520], [844, 390], [667, 375], [740, 360], [768, 1024], [1024, 768], [1366, 768], [1920, 1080], [2560, 1300], [960, 600]];
describe("德国心脏病的摆法", () => {
  for (const [W, H] of SIZES) for (const swap of [false, true]) it(`${W}×${H}${swap ? " 左右对调" : ""}`, () => {
    for (let n = 2; n <= 6; n++) {
      const h = H - 44, l = layout(W, h, n, swap), seats = l.seats.map(s => ({ ...s, w: l.w, h: l.h + l.lab })), deck = { x: l.deck.x - 8, y: l.deck.y - 8, w: l.deck.w + 16, h: l.deck.h + 32 }, all = [...seats, l.bell, deck];
      expect(l.seats).toHaveLength(n); for (const b of all) { expect(b.x, `${n} 人出左边`).toBeGreaterThanOrEqual(-1); expect(b.y).toBeGreaterThanOrEqual(-1); expect(b.x + b.w).toBeLessThanOrEqual(W + 1); expect(b.y + b.h).toBeLessThanOrEqual(h + 5); }
      all.forEach((a, i) => all.forEach((b, j) => { if (j > i) expect(over(a, b), `${n} 人第 ${i} 和 ${j} 块叠住了 ${JSON.stringify([a, b])}`).toBe(false); }));
      const r = hot(l), gapX = Math.max(deck.x - r.x - r.w, r.x - deck.x - deck.w), gapY = Math.max(deck.y - r.y - r.h, r.y - deck.y - deck.h); expect(Math.max(gapX, gapY)).toBeGreaterThanOrEqual(23); expect(r.w).toBeGreaterThan(100);
      for (const s of seats) expect(over(s, l.say), `${n} 人挡住说话`).toBe(false); expect(over(l.bell, l.say)).toBe(false);
    }
  });
  it("6 个人时牌也够大", () => { expect(layout(390, 800, 6).w).toBeGreaterThanOrEqual(135); expect(layout(360, 596, 6).w).toBeGreaterThanOrEqual(100); expect(layout(360, 520, 6).w).toBeGreaterThanOrEqual(80); });
  it("位子在屏幕上顺时针转", () => { for (const [W, H] of SIZES) for (let n = 3; n <= 6; n++) { const l = layout(W, H - 44, n), p = l.seats, cx = p.reduce((a, s) => a + s.x, 0) / n, cy = p.reduce((a, s) => a + s.y, 0) / n; if (new Set(p.map(s => Math.round(s.y))).size < 2) continue; let turn = 0; p.forEach((s, i) => { const t = p[(i + 1) % n], a = Math.atan2(s.y - cy, s.x - cx); let d = Math.atan2(t.y - cy, t.x - cx) - a; while (d < 0) d += 2 * Math.PI; turn += d; }); expect(turn, `${W}×${H} ${n} 人`).toBeCloseTo(2 * Math.PI, 3); } });
});
