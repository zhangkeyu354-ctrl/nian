import { it, expect } from "vitest";
import { castLayout, revealOrder, showTimeline, titles } from "../src/xb/ui-model.ts";
it("揭晓不超过 12 秒：先翻牌、再宣布、最后算分；没人质疑就少一步", () => {
  for (const n of [3, 4, 6, 10]) for (const challenged of [true, false]) {
    const at = (ms: number) => showTimeline(ms, n, challenged), end = at(12000);
    expect(at(0)).toMatchObject({ visible: 0, warmup: true, scores: false, done: false });
    expect(end.duration).toBeLessThanOrEqual(12000);
    expect(end).toMatchObject({ visible: n - 1, verdict: true, scores: true, done: true, settlementIndex: challenged ? 1 : 0 });
    let last = at(0);
    for (let ms = 0; ms <= 12000; ms += 50) {
      const f = at(ms);
      expect(f.visible).toBeGreaterThanOrEqual(last.visible);
      if (f.verdict) expect(f.visible).toBe(n - 1);
      if (f.settlementIndex >= 0) expect(f.verdict).toBe(true);
      last = f;
    }
  }
});
it("翻牌顺序：想想不翻，被指认的人和老实人压轴，老实人最后", () => {
  const view: any = { guesser: "b", players: ["a", "b", "c", "d", "e"].map((id) => ({ id })), history: [{ selected: "a", truth: "c" }] };
  expect(revealOrder(view)).toEqual(["d", "e", "a", "c"]);
  view.history = [{ selected: "c", truth: "c" }];
  expect(revealOrder(view)).toEqual(["a", "d", "e", "c"]);
});
it("座位排布：人数对得上，不超出给定的地方", () => {
  for (const [w, h] of [[390, 420], [360, 220], [1440, 460], [520, 340]]) for (let n = 1; n <= 10; n++) {
    const { rows, size } = castLayout(w, h, n, 40);
    expect(rows.reduce((a, b) => a + b, 0)).toBe(n);
    expect(rows.length * (size * 0.95 + 40)).toBeLessThanOrEqual(h + 4);
    expect(Math.max(...rows) * size).toBeLessThanOrEqual(w * 1.07);
  }
});
it("趣味称号只读已揭晓历史、支持并列；不把娱乐次数算成分数", () => {
  const view: any = {
    players: [
      { id: "a", name: "甲" },
      { id: "b", name: "乙" },
      { id: "c", name: "丙" },
    ],
    history: [{ guesser: "a", selected: "b", truth: "c" }],
  };
  const before = JSON.stringify(view);
  expect(titles(view, { c: 5 }).map((x) => x.names)).toEqual([
    "乙",
    "甲",
    "丙",
  ]);
  expect(JSON.stringify(view)).toBe(before);
});
