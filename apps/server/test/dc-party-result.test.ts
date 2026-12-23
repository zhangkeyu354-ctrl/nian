import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { encryptorOf, type Team } from "../../../packages/decrypto/src/index.ts";
import { FINAL_MS, revealSteps } from "../../../packages/decrypto/src/show.ts";
import type { DCRoom } from "../src/dc-rooms.ts";
import { decryptoParty } from "../src/party-adapters/dc.ts";

afterEach(() => void vi.useRealTimers());

it("截码战派对房：开门和称号演完才给总结算", () => {
  vi.useFakeTimers({ now: 1_000_000 });
  const dir = mkdtempSync(join(tmpdir(), "dc-party-")), rooms = new Map<string, DCRoom>(), adapter = decryptoParty(rooms, dir);
  try {
    const { code, seats } = adapter.start(["甲", "乙", "丙", "丁"].map((name) => ({ name })), { addBots: 0 }) as { code: string; seats: { token: string; playerId: string }[] };
    const room = rooms.get(code)!;
    const act = (i: number, action: object) => { const me = room.file.players[i]; room.action(me.token, (room.file.seq[me.id] ?? 0) + 1, action as never); };
    if (!room.file.state) { seats.forEach((_, i) => { if (!room.file.players[i].ready) act(i, { type: "READY" }); }); act(0, { type: "START" }); }
    for (let n = 0; room.file.state!.phase !== "FINISHED"; n++) {
      if (n > 200) throw Error("打不完");
      expect(adapter.result(code)).toBeNull();
      const s = room.file.state!, all = room.file.players.map((p, i) => ({ i, t: p.team as Team }));
      if (s.phase === "CLUE") for (const t of [0, 1] as Team[]) act(encryptorOf(s, t), { type: "CLUE", clues: ["天亮", "很贵", "会飞"] });
      else if (s.phase === "GUESS") {
        for (const kind of ["decode", "intercept"] as const) for (const t of [0, 1] as Team[]) {
          const st = room.file.state!, i = all.find((x) => x.t === t && x.i !== encryptorOf(st, t))!.i;
          if (st.phase === "GUESS" && !st.done[t][kind]) act(i, { type: "GUESS", kind, guess: [1, 2, 3] });
        }
      } else if (s.phase === "RESULT") { for (const { i } of all) if (room.file.state!.phase === "RESULT") act(i, { type: "NEXT_ROUND" }); }
      else for (const t of [0, 1] as Team[]) act(all.find((x) => x.t === t)!.i, { type: "TIEBREAK", words: ["一", "二", "三", "四"] });
    }
    vi.advanceTimersByTime(FINAL_MS - 1);
    expect(adapter.result(code)).toBeNull();
    vi.advanceTimersByTime(1);
    expect(adapter.result(code)?.ranking).toHaveLength(4);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

it("揭晓：白队全部翻完才轮到黑队，有截获时多一步", () => {
  const first = revealSteps(false), later = revealSteps(true);
  expect(first).toHaveLength(8); expect(later).toHaveLength(10);
  for (const list of [first, later]) {
    expect(list.map((x) => x.team)).toEqual([...list.map((x) => x.team)].sort());
    expect(list.every((x, i) => !i || x.at > list[i - 1].at)).toBe(true);
  }
});
