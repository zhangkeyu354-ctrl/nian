import { describe, it, expect } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TWRoom, botPairs } from "../src/tw-rooms.ts";

describe("双胞胎人机", () => {
  it("人机配 5 对且互不重复", () => {
    const slots = ["tw001", "tw002", "tw003", "tw004", "tw005", "tw006", "tw007", "tw008", "tw009", "tw010", "tw011"];
    const p = botPairs(slots, 42);
    expect(p.length).toBe(5);
    expect(new Set(p.flat()).size).toBe(10);
  });
  it("1 人 + 2 人机能打完 4 轮", () => {
    let t = 1_000_000;
    const r = TWRoom.create("ABCD", mkdtempSync(join(tmpdir(), "tw")), { clock: () => t });
    const { token } = r.claim("我");
    let seq = 0;
    const act = (a: any) => r.action(token, ++seq, a, t);
    act({ type: "SET_SETTINGS", count: 3 });
    act({ type: "ADD_BOT" });
    act({ type: "ADD_BOT" });
    expect(r.file.players.filter((p) => p.bot).length).toBe(2);
    act({ type: "READY" });
    act({ type: "START" });
    for (let i = 0; i < 2000 && r.file.state!.phase !== "FINISHED"; i++) {
      const st = r.file.state!;
      if (st.phase === "PAIRING" && !st.submitted[0]) {
        for (let k = 0; k < 5; k++) act({ type: "PAIR", a: k * 2, b: k * 2 + 1 });
        act({ type: "SUBMIT" });
      }
      if (st.phase === "ROUND_END" && !st.nextReady.includes(0)) act({ type: "NEXT_ROUND" });
      t += 1000;
      r.tick(t);
    }
    expect(r.file.state!.phase).toBe("FINISHED");
    expect(r.file.state!.answers.every((round) => round.every((a) => a.pairs.length === 5))).toBe(true);
  });
});
