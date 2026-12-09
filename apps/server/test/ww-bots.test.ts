import { describe, it, expect } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WWRoom } from "../src/ww-rooms.ts";

describe("一智千金人机", () => {
  it("1 人 + 2 人机能打完 7 题", () => {
    let t = 1_000_000;
    const r = WWRoom.create("ABCD", mkdtempSync(join(tmpdir(), "ww")), { clock: () => t });
    const { token } = r.claim("我");
    let seq = 0;
    const act = (a: any) => r.action(token, ++seq, a, t);
    act({ type: "SET_SETTINGS", count: 3 });
    act({ type: "ADD_BOT" });
    act({ type: "ADD_BOT" });
    act({ type: "READY" });
    act({ type: "START" });
    for (let i = 0; i < 5000 && r.file.state!.phase !== "FINISHED"; i++) {
      const st = r.file.state!;
      if (st.phase === "ANSWER" && st.round.answers[0] === null) act({ type: "ANSWER", value: 100 });
      if (st.phase === "BET" && !st.round.done[0]) act({ type: "DONE_BET" });
      if (st.phase === "REVEAL" && !st.ready.includes(0)) act({ type: "NEXT" });
      t += 1000;
      r.tick(t);
    }
    expect(r.file.state!.phase).toBe("FINISHED");
    expect(r.file.state!.history.every((h) => h.answers[1] !== null && h.bets[1][0] !== null)).toBe(true);
  });
});
