import { expect, test } from "vitest";
import { applyAz, azSettings, botAz, createAz, waitingAz, type AzState } from "../src/az/index.ts";
import { basePreview, baseLeft, duelPreview, gardenPreview, pavPreview, sinPreview } from "../src/az/preview.ts";
import { bonusOf } from "../src/az/base.ts";
import { WHEEL, groupsOf } from "../src/az/garden.ts";
import { pavBonus } from "../src/az/pavilion.ts";
import { sum } from "../src/az/common.ts";

/** 整局打下去，每一步把「之前」和「之后」交给检查 */
function walk(settings: object, seed: number, look: (a: any, move: any, b: any, seat: number, events: any[]) => void) {
  let s: AzState = createAz(["a", "b"], azSettings(settings), seed);
  for (let i = 0; i < 700 && s.phase === "playing"; i++) { const seat = waitingAz(s)[0], move = botAz(s, seat, "hard"), next = applyAz(s, seat, move); look(s, move, next, seat, next.events.filter(e => e.n > s.eventNo)); s = next; }
}
// 预告的分数必须和真正结算出来的一样，差一分玩家就不再信它
test("基础版：贴墙得分和预告一致", () => {
  let seen = 0;
  for (const seed of [3, 11, 29]) walk({ edition: "base" }, seed, (a, _m, _b, seat, events) => {
    // 这一手是别人拿的，自己准备行没变，正好拿来对
    for (const e of events) if (e.k === "lay" && e.seat !== seat) { const p = a.players[e.seat], x = basePreview(a, p, e.row, p.lines[e.row].c)!; expect([x.c, x.pts]).toEqual([e.col, e.pts]); seen++; }
  });
  expect(seen).toBeGreaterThan(15);
});
test("基础版：差几块和终局奖励对得上", () => {
  walk({ edition: "base" }, 5, a => { for (const p of a.players) { const l = baseLeft(a.config, p.wall), b = bonusOf(a.config, p.wall); expect([l.rows, l.cols, l.sets].map(x => x.filter(n => !n).length)).toEqual([b.rows.length, b.cols.length, b.sets.length]); } });
});
test("双人对决：贴穹顶得分和预告一致，连特殊砖一起", () => {
  let seen = 0;
  for (const seed of [2, 8, 21, 40]) walk({ edition: "duel" }, seed, (a, m, _b, _seat, events) => {
    const i = events.findIndex(e => e.k === "lay"); if (i < 0 || a.step !== "lay" || events[i].chips.length) return;
    const e = events[i], x = duelPreview(a.players[e.seat], e.row, e.color); if (!x || x.c !== e.col) return; void m;
    expect(x.pts).toBe(e.pts + (events[i + 1]?.k === "special" ? events[i + 1].pts : 0)); seen++;
  });
  expect(seen).toBeGreaterThan(5);
});
test("彩绘玻璃：装满得分和预告一致", () => {
  let seen = 0;
  for (const seed of [4, 9]) walk({ edition: "sintra" }, seed, (a, m, _b, seat, events) => {
    const w = events.find(e => e.k === "window"), t = events.find(e => e.k === "take"); if (!w || !t) return;
    expect(sinPreview(a.players[seat], w.col, a.bonus[a.round - 1], t.slots.map(() => m.color))).toBe(w.pts + w.bonus); seen++;
  });
  expect(seen).toBeGreaterThan(8);
});
test("夏日行宫：贴砖得分、补给和终局奖励和预告一致", () => {
  for (const [seed, config] of [[4, {}], [9, { board: "free", goals: true }], [6, { board: "glazeO" }]] as const) walk({ edition: "pavilion", config }, seed, (a, m, b, seat, events) => {
    const e = events.find(x => x.k === "place"); if (!e) return; const x = pavPreview(a, a.players[seat], m.star, m.cell, m.color), end = (s: any) => sum(pavBonus(s.config.board, s.players[seat].stars).map(y => y.pts));
    expect(x).toEqual({ pts: e.pts, picks: Math.min(sum(e.built.map((y: any) => y[2])) + e.goals.length, a.supply.filter((t: any) => t !== null).length), end: end(b) - end(a) });
  });
});
test("女王花园：终局连片得分和预告一致", () => {
  walk({ edition: "garden" }, 4, (a, _m, b, seat, events) => {
    const e = events.find(x => x.k === "tile"); if (!e) return; const end = (s: any) => sum(groupsOf(s.players[seat].cells, s.config.wheel).map(g => g.pts + g.bonus));
    expect(gardenPreview(a.players[seat], e.cell, e.tile, a.config.wheel, WHEEL[a.config.wheel as "std"][a.round - 1]).end).toBe(end(b) - end(a));
  });
});
