import { describe, it, expect } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { storeSeen, seenBy, forgetSeen } from "../src/seen.ts";
import { WWRoom } from "../src/ww-rooms.ts";
import { XBRoom } from "../src/xb-rooms.ts";
import { QUESTIONS, qid } from "../../../packages/wits-wagers/src/index.ts";

describe("跨房间记住玩过的题", () => {
  it("只合并在场玩家的记录；离开的人不再算；格式不对会拒绝", () => {
    const f: { seen?: Record<string, string[]> } = {};
    storeSeen(f, "a", ["x", "y"]);
    storeSeen(f, "b", ["y", "z"]);
    expect(seenBy(f, ["a", "b"]).sort()).toEqual(["x", "y", "z"]);
    expect(seenBy(f, ["a"]).sort()).toEqual(["x", "y"]);
    forgetSeen(f, "a");
    expect(seenBy(f, ["a", "b"]).sort()).toEqual(["y", "z"]);
    expect(() => storeSeen(f, "a", [1, 2])).toThrow();
  });
  it("一智千金：开局避开在场所有人玩过的题", () => {
    const r = WWRoom.create("SEEN", mkdtempSync(join(tmpdir(), "ww-")));
    const ps = ["甲", "乙", "丙"].map((n) => r.claim(n));
    r.action(ps[0].token, 1, { type: "SET_SETTINGS", count: 3 });
    const all = QUESTIONS.map((_, i) => qid(i));
    // 甲见过前一半，乙见过后一半除了最后 10 道
    r.action(ps[0].token, 2, { type: "SEEN", ids: all.slice(0, 150) });
    r.action(ps[1].token, 1, { type: "SEEN", ids: all.slice(150, all.length - 10) });
    ps.forEach((p, i) => r.action(p.token, i === 0 ? 3 : i === 1 ? 2 : 1, { type: "READY" }));
    r.action(ps[0].token, 4, { type: "START" });
    const order = r.file.state!.order;
    expect(order.every((i) => i >= all.length - 10)).toBe(true);
  });
  it("瞎掰王：开局优先抽在场所有人都没见过的词", () => {
    const r = new XBRoom("SEENX");
    const a = r.join("甲"), b = r.join("乙");
    r.join("丙");
    const before = r.availableTopics().map((t) => t.id);
    r.command(a, { type: "SEEN", ids: before.slice(0, 20) });
    r.command(b, { type: "SEEN", ids: before.slice(20, 40) });
    const after = r.availableTopics().map((t) => t.id);
    expect(after.some((id) => before.slice(0, 40).includes(id))).toBe(false);
  });
});
