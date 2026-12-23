import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { JXRoom } from "../src/jx-rooms.ts";
import { jinxOParty } from "../src/party-adapters/jx.ts";
import { finishMs } from "../../../packages/jinxo/src/show.ts";

afterEach(() => void vi.useRealTimers());

it("JinxO 派对房：等最后一喊、第三轮成绩和领奖台演完才给总结算", () => {
  vi.useFakeTimers({ now: 1_000_000 });
  const dir = mkdtempSync(join(tmpdir(), "jx-party-")), rooms = new Map<string, JXRoom>(), adapter = jinxOParty(rooms, dir);
  try {
    const { code, seats } = adapter.start(["甲", "乙", "丙", "丁"].map((name) => ({ name })), { addBots: 0 }) as { code: string; seats: { token: string; playerId: string }[] };
    const room = rooms.get(code)!;
    const act = (i: number, action: object) => { const me = room.me(seats[i].token)!; room.action(seats[i].token, (room.file.seq[me.id] ?? 0) + 1, action as never); };
    if (!room.file.state) { seats.forEach((_, i) => { if (!room.file.players[i].ready) act(i, { type: "READY" }); }); act(0, { type: "START" }); }
    for (let n = 0; room.file.state!.phase !== "FINISHED"; n++) {
      if (n > 2000) throw Error("打不完");
      expect(adapter.result(code)).toBeNull();
      const s = room.file.state!, v = (i: number) => room.snapshot(seats[i].token).view!;
      if (s.phase === "CHOOSE") act(v(0).chooser, { type: "CHOOSE_TOPIC", index: 0 });
      else if (s.phase === "WRITE") seats.forEach((_, i) => { const free = v(i).boards[i].flatMap((x, k) => (x ? [] : [k])); act(i, { type: "SUBMIT", answers: [0, 1, 2].map((k) => ({ cell: free[k], text: `词${s.topicIndex}${k}` })) }); });
      else if (s.phase === "CALL") { const c = v(s.active).callable; act(s.active, c.length ? { type: "CALL", cell: c[0] } : { type: "PASS_CALL" }); }
      else if (s.phase === "MATCH") { const c = s.call!; if (c.awaitConfirm) act(c.seat, { type: "CONFIRM" }); else act(seats.findIndex((_, i) => i !== c.seat && !c.done.includes(i)), { type: "CLAIM", cell: null }); }
      else seats.forEach((_, i) => { if (room.file.state!.phase === "ROUND_END") act(i, { type: "NEXT_ROUND" }); });
    }
    const wait = finishMs(room.file.state!.lastCall?.outcome);
    expect(wait).toBeGreaterThan(10_000);
    expect(adapter.result(code)).toBeNull();
    vi.advanceTimersByTime(wait - 1);
    expect(adapter.result(code)).toBeNull();
    vi.advanceTimersByTime(1);
    expect(adapter.result(code)).not.toBeNull();
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
