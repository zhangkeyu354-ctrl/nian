import { expect, it, describe } from "vitest";
import { conflict, difficulty, draw, rule, clash, mustRedeal, CAPTAIN_BANNED } from "../missions.ts";
import { collect, deal, deck, duo, expire, move, redeal, view, type Count, type Table } from "../table.ts";
import catalog from "../catalog.json" with { type: "json" };
const seeded = (s: number) => (k: number) => { s = (s * 48271) % 2147483647; return s % k; };
const mix = (r: (k: number) => number) => { const a = deck.slice(); for (let i = a.length - 1; i > 0; i--) { const j = r(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const setup = (m: number, n: Count, r: (k: number) => number, timed = false) => { const x = rule(m, timed); return { ids: draw(m, n, r, timed), alloc: x.alloc, comm: x.comm, need: x.need, seconds: x.seconds }; };
it("难度表 96 项齐全，都写明来源", () => {
  expect(catalog.length).toBe(96);
  for (const c of catalog) { expect(c.difficulty.length).toBe(3); expect(c.difficulty.every(d => d >= 1 && d <= 7)).toBe(true); expect(c.adopted).toContain("第三方"); }
});
describe.each([3, 4, 5] as const)("%i 人抽任务", n => {
  it("每一关都正好凑满难度、不重复、没有明显冲突", () => {
    const r = seeded(41 + n);
    for (let m = 1; m <= 32; m++) for (const timed of [false, true]) for (let i = 0; i < 25; i++) {
      const x = rule(m, timed), ids = draw(m, n, r, timed);
      if (!x.level) { if (m !== 32) expect(ids).toEqual([]); continue; }
      expect(ids.reduce((a, id) => a + difficulty(id, n), 0), `第 ${m} 关`).toBe(x.level);
      expect(new Set(ids).size).toBe(ids.length);
      const one = x.alloc === "captain" || x.alloc === "one" || x.need === 1;
      expect(conflict(ids, n, one ? "one" : x.alloc)).toBe(-1);
      if (x.alloc === "captain" || x.alloc === "ask") expect(ids.some(id => CAPTAIN_BANNED.includes(id))).toBe(false);
    }
  });
  it("牌够时先避开刚用过的任务", () => { const used = draw(20, n, seeded(3)); expect(draw(20, n, seeded(8), false, used).some(id => used.includes(id))).toBe(false); });
});
it("规则书举的冲突：不同人赢第一墩和赢前两墩；同一人则可以", () => {
  expect(clash(79, 78, 4, false)).toBe(true); expect(clash(79, 78, 4, true)).toBe(false);
  expect(clash(74, 79, 4, true)).toBe(true); expect(clash(74, 79, 4, false)).toBe(false);
  expect(clash(81, 82, 4, true)).toBe(true); expect(clash(43, 39, 4, true)).toBe(true); expect(clash(43, 39, 4, false)).toBe(false);
  expect(clash(22, 26, 4, false)).toBe(true); expect(clash(24, 67, 4, true)).toBe(true); expect(clash(16, 20, 4, false)).toBe(true);
  expect(clash(74, 71, 4, true)).toBe(false); expect(clash(75, 85, 4, true)).toBe(true); expect(clash(55, 57, 4, true)).toBe(true);
});
it("必败的潜艇牌型重新发牌", () => {
  expect(mustRedeal([51], [["s1", "s2", "s3", "s4"], []])).toBe(true); expect(mustRedeal([52], [["s1", "s4"], []])).toBe(true); expect(mustRedeal([52], [["s2", "s4"], []])).toBe(false);
  expect(mustRedeal([58], [["s1", "s2", "s3", "s4", "p7"]])).toBe(true); expect(mustRedeal([74], [["s1", "s2", "s3", "s4"]])).toBe(false);
});
/** 随机但合法地把一局走完；同时查每一步的公开状态没有泄露别人的牌 */
function run(t: Table, r: (k: number) => number, people: number[]) {
  for (let step = 0; step < 400 && t.phase !== "won" && t.phase !== "lost"; step++) {
    if (t.phase === "take") { collect(t); continue; }
    const views = people.map(p => view(t, p));
    views.forEach((v, i) => {
      const text = JSON.stringify(v), open = new Set([...t.trick.map(x => x[1]), ...t.signals.flatMap(s => s ? [s[0]] : []), ...(t.extra ?? []).flat().map(s => s[0]), ...(t.partner?.up ?? [])]);
      t.hands.forEach((h, q) => { if (q !== people[i]) for (const c of h) if (!open.has(c)) expect(text.includes('"' + c + '"'), c).toBe(false); });
      if (t.forecasts?.[91] !== undefined && t.objectives.find(o => o[1] === 91)![0] !== people[i] && !v.partner) expect((v as any).forecasts[91]).toBe(null);
    });
    const who = (q: number) => q;
    if (t.phase === "claim") { const forced = (views[0] as any).forced; expect(move(t, who(t.turn), t.alloc === "captain" || forced || r(3) === 0 ? "yes" : "no", "")).toBe(true); continue; }
    if (t.phase === "share") {
      if (t.pool.length) { let ok = false; for (let k = 0; k < 40 && !ok; k++) { const q = t.owners ? t.owners[k % t.owners.length] : r(t.n); ok = move(t, q, "take", String(t.pool[0])); } expect(ok).toBe(true); continue; }
      const p = people.find((_, i) => (views[i] as any).mayReady);
      if (p === undefined) { // 两名志愿者都要有任务
        const idle = t.owners!.find(q => !t.objectives.some(o => o[0] === q))!, x = t.objectives[0]; expect(move(t, x[0], "back", String(x[1]))).toBe(true); expect(move(t, idle, "take", String(x[1]))).toBe(true); continue;
      }
      expect(move(t, p, "ready", "")).toBe(true); continue;
    }
    if (t.phase === "draft") {
      const v = view(t, t.turn) as any, banned = t.turn === t.cap && t.partner === undefined ? v.banned[t.cap] : v.banned[t.turn], ok = t.pool.filter(id => !banned.includes(id));
      expect(ok.length || v.canPass, "选任务卡住").toBeTruthy();
      expect(move(t, t.turn, ok.length ? "accept" : "pass", String(ok[0] ?? ""))).toBe(true); continue;
    }
    const due = (views[0] as any).due as [number, number][];
    if (due.length) { expect(view(t, t.turn).legal).toEqual([]); expect(move(t, due[0][0], "forecast", due[0][1] + ":2")).toBe(true); continue; }
    if (t.seconds && !t.clock) { expect(move(t, t.cap, "clock", "")).toBe(true); continue; }
    const p = t.turn, legal = p === 2 && t.partner ? view(t, t.cap).partner!.legal : view(t, p).legal;
    expect(legal.length, "没有能出的牌").toBeGreaterThan(0);
    expect(move(t, p, "play", legal[r(legal.length)])).toBe(true);
  }
  expect(["won", "lost"]).toContain(t.phase);
}
describe.each([2, 3, 4, 5] as const)("%i 人", n => {
  it("32 关都能从分任务走到结局，不卡住、不泄密", () => {
    const r = seeded(900 + n), k = (n === 2 ? 3 : n) as Count;
    for (let m = 1; m <= 32; m++) for (const timed of rule(m, true).seconds ? [false, true] : [false]) for (let i = 0; i < 6; i++) {
      const s = setup(m, k, r, timed), rank = 1 + r(9);
      let t: Table; do t = n === 2 ? duo(mix(r), r(26), false, m, rank, s) : deal(n, mix(r), false, m, rank, s); while (redeal(t, s.ids));
      run(t, r, n === 2 ? [0, 1] : [...Array(n).keys()]);
    }
  });
});
const table = (m: number, ids: number[], timed = false) => { const x = rule(m, timed); return deal(4, deck, false, m, 1, { ids, alloc: x.alloc, comm: x.comm, need: x.need, seconds: x.seconds }); };
it("第 14 关：从船长左手挨个问，最后一人（船长）不能拒绝", () => {
  const t = table(14, [79, 85]), c = t.cap, q = (i: number) => (c + i) % 4;
  expect(move(t, c, "yes", "")).toBe(false);
  for (const i of [1, 2, 3]) expect(move(t, q(i), "no", "")).toBe(true);
  expect(move(t, c, "no", "")).toBe(false); expect(move(t, c, "yes", "")).toBe(true);
  expect(t.objectives).toEqual([[c, 79], [c, 85]]); expect(t.phase).toBe("play"); expect(view(t, 0).comm).toBe("cur");
});
it("第 10 关：转交后只能在第一墩之前通信", () => {
  const t = table(10, [79]), c = t.cap, q = (c + 2) % 4;
  expect(move(t, q, "yes", "")).toBe(false); expect(move(t, c, "offer", "")).toBe(true); expect(move(t, q, "yes", "")).toBe(true);
  expect(t.early).toBe(true); expect(t.turn).toBe(c);
  expect(view(t, q).marks.length).toBeGreaterThan(0);
  while (view(t, 0).phase === "play") move(t, t.turn, "play", view(t, t.turn).legal[0]); collect(t);
  if (view(t, 0).phase === "play") expect(view(t, q).marks).toEqual([]);
});
it("第 19 关：船长先拿最难的；船长不能拿和自己比的任务", () => {
  const t = table(19, [4, 86, 79]), top = [86, 79].sort((a, b) => difficulty(b, 4) - difficulty(a, 4));
  expect(move(t, t.cap, "accept", "4")).toBe(false); expect(move(t, t.cap, "accept", String(top[1]))).toBe(false); expect(move(t, t.cap, "accept", String(top[0]))).toBe(true);
});
it("第 25 关：船长不拿任务", () => { const t = table(25, [79, 80, 49, 50]); expect(t.turn).toBe((t.cap + 1) % 4); for (const id of [...t.pool]) expect(move(t, t.turn, "accept", String(id))).toBe(true); expect(t.objectives.some(o => o[0] === t.cap)).toBe(false); });
it("第 16 关：不限时就不能通信；限时到点算失败", () => {
  const go = (t: Table) => move(t, (t.cap + 1) % 4, "yes", "");
  const a = table(16, [85]); go(a); expect(view(a, 0).marks).toEqual([]);
  const b = table(16, [85], true); go(b); expect(view(b, b.cap).legal).toEqual([]); expect(move(b, b.cap, "clock", "")).toBe(true); expect(view(b, 0).marks.length).toBeGreaterThan(0); expect(move(b, 0, "rescue", "left")).toBe(false);
  expire(b); expect(b.phase).toBe("lost"); expect(view(b, 0).timeout).toBe(true);
});
it("预测：90 公开，91 保密，求救换牌后重写", () => {
  const t = table(17, [90, 91]); move(t, 1, "take", "90"); move(t, 2, "take", "91"); for (const p of [0, 1, 2, 3]) expect(move(t, p, "ready", "")).toBe(true);
  expect(view(t, t.turn).legal).toEqual([]); expect(move(t, 1, "forecast", "91:3")).toBe(false); expect(move(t, 1, "forecast", "90:3")).toBe(true); expect(move(t, 2, "forecast", "91:1")).toBe(true);
  expect(view(t, 0).forecasts).toEqual({ 90: 3, 91: null }); expect(view(t, 2).forecasts[91]).toBe(1);
  move(t, 0, "rescue", "left"); for (const p of [1, 2, 3]) move(t, p, "agree", ""); for (const p of [0, 1, 2, 3]) expect(move(t, p, "give", t.hands[p].find(c => c[0] !== "s")!)).toBe(true);
  expect(view(t, 0).due.length).toBe(2);
});
