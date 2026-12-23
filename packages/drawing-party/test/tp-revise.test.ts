import { expect, it } from "vitest";
import { act, appendChunk, emptyDrawing, ERASER, ERASER_WIDTHS, PEN_WIDTHS, startGame, tick, viewFor, type Game } from "../src/index.ts";
import { LAST_PAGE_MS, PASS_MS, VERDICT_RESULT_MS } from "../src/show.ts";
const ps = ["a", "b", "c", "d"].map((id) => ({ id, name: id }));
const prompt = () => { let s = startGame("tp", ps, 1000, { fakeIndex: 1, wordIndex: 0 }); s = tick(s, s.deadline); return tick(s, s.deadline); };
const all = (s: Game, make: (id: string) => any, t = s.deadline - 1000) => ps.reduce((g, p) => act(g, p.id, make(p.id), t), s);
it("交了题还能拿回来改，大家交齐以后就不行了", () => {
  let s = prompt(); const t = s.deadline - 1000;
  s = act(s, "a", { type: "TEXT", text: "第一版" }, t);
  expect(viewFor(s, "b").doneIds).toEqual(["a"]);
  expect(() => act(s, "b", { type: "REVISE" }, t)).toThrow();
  s = act(s, "a", { type: "REVISE" }, t);
  expect(s.chains[0]).toEqual([]); expect(viewFor(s, "a").submitted).toBe(false);
  s = all(s, (id) => ({ type: "TEXT", text: "题目" + id }), t);
  expect(s.phase).toBe("TASK"); expect(s.chains[0].map((e) => e.text)).toEqual(["题目a"]);
  expect(s.deadline).toBe(t + PASS_MS + 90000);
  expect(() => act(s, "a", { type: "REVISE" }, t)).toThrow();
});
it("交了画以后看到的仍是上家的题，拿回来改不丢画也不碰别人的本子", () => {
  let s = all(prompt(), (id) => ({ type: "TEXT", text: "题目" + id })); const t = s.deadline - 1000, id = viewFor(s, "b").task!.id;
  s.drawings[id] = emptyDrawing(4 / 3); appendChunk(s.drawings[id], { id: "x", seq: 0, points: [[1, 1, 0]], color: 0, width: 4, end: true });
  s = act(s, "b", { type: "SUBMIT" }, t);
  expect(viewFor(s, "b").task!.source.text).toBe("题目a"); expect(s.chains[0]).toHaveLength(2);
  s = act(s, "b", { type: "REVISE" }, t);
  expect(s.chains.map((c) => c.length)).toEqual([1, 1, 1, 1]); expect(s.drawings[id].strokes).toHaveLength(1);
  // 没交但画了几笔，到点也算数；一笔没画才算空着
  s = tick(s, s.deadline);
  expect(s.chains[0][1].missing).toBeUndefined(); expect(s.chains[1][1].missing).toBe(true);
});
it("最后一页留够演出时间，盖章结果到点自动去颁奖", () => {
  let s = prompt(); while (s.phase !== "REVEAL") s = tick(s, s.deadline);
  while (s.phase === "REVEAL") s = act(s, "a", { type: "NEXT" }, 5000);
  expect(s.phase).toBe("VERDICT"); expect(s.deadline).toBe(5000 + LAST_PAGE_MS + 30000);
  s = all(s, () => ({ type: "VERDICT_VOTE", chain: 0, choice: "success" }), 6000);
  expect(s.phase).toBe("VERDICT_RESULT"); expect(s.deadline).toBe(6000 + VERDICT_RESULT_MS);
  s = tick(s, s.deadline); expect(s.phase).toBe("AWARD");
});
it("橡皮用橡皮的粗细，画笔用画笔的粗细", () => {
  const c = (color: number, width: number) => () => appendChunk(emptyDrawing(), { id: "x", seq: 0, points: [[1, 1, 0]], color, width, end: true });
  expect(c(ERASER, ERASER_WIDTHS[3])).not.toThrow(); expect(c(0, PEN_WIDTHS[0])).not.toThrow(); expect(c(ERASER - 1, 28)).not.toThrow();
  expect(c(ERASER, 4)).toThrow(); expect(c(0, 80)).toThrow(); expect(c(ERASER + 1, 16)).toThrow();
});
