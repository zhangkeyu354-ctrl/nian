import { describe, expect, it } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DCRoom, DC_SAND_MS, DC_NEXT_MS } from "../src/dc-rooms.ts";
import { encryptorOf, type Team } from "../../../packages/decrypto/src/index.ts";

// 整局模拟：按秒推进时钟，玩家随机拖延/不交/不点继续，连打多局（含再来一局），
// 检查计时与阶段推进完全符合规则：不跳轮、不提前、不卡死。
function sim(count: number, seed: number) {
  let rnd = seed;
  const r = () => ((rnd = (rnd * 1103515245 + 12345) % 2147483648) / 2147483648);
  let now = 1_000_000;
  const room = DCRoom.create("ABCD", mkdtempSync(join(tmpdir(), "dcsim-")), { clock: () => now, allowFixedSeed: true });
  const ps = [room.claim("p0")];
  room.action(ps[0].token, 1, { type: "SET_SETTINGS", count } as never);
  for (let i = 1; i < count; i++) ps.push(room.claim("p" + i));
  const seq = ps.map((_, i) => (i === 0 ? 1 : 0));
  const act = (i: number, c: object) => { try { room.action(ps[i].token, ++seq[i], c as never); } catch (e) { seq[i]--; throw e; } };
  const games: string[] = [];
  for (let g = 0; g < 3; g++) {
    ps.forEach((_, i) => act(i, { type: "READY" }));
    act(0, { type: "START", seed: seed + g });
    const persona = ps.map(() => r()); // 每人习惯：越大越拖
    let firstAt: number | null = null, fixed: number | null = null, phaseKey = "", rounds = new Set<number>();
    for (let sec = 0; sec < 4 * 3600; sec++) {
      const s = room.file.state!;
      if (s.phase === "FINISHED") break;
      const key = s.round + s.phase;
      if (key !== phaseKey) { phaseKey = key; firstAt = null; fixed = null; rounds.add(s.round); }
      // 计时规则检查
      if (s.phase === "CLUE") {
        const half = !!s.clues[0] !== !!s.clues[1];
        if (!half) expect(room.file.deadline ?? null).toBeNull();
        else { firstAt ??= now; fixed ??= room.file.deadline!; expect(room.file.deadline).toBe(fixed); expect(fixed).toBeGreaterThanOrEqual(firstAt - 1000 + DC_SAND_MS); expect(fixed).toBeLessThanOrEqual(firstAt + DC_SAND_MS); }
      }
      if (s.phase === "GUESS") {
        const fin = [0, 1].map((t) => s.done[t].decode && s.done[t].intercept);
        if (fin[0] === fin[1]) expect(room.file.deadline ?? null).toBeNull();
        else { firstAt ??= now; fixed ??= room.file.deadline!; expect(room.file.deadline).toBe(fixed); expect(fixed).toBeGreaterThanOrEqual(firstAt - 1000 + DC_SAND_MS); expect(fixed).toBeLessThanOrEqual(firstAt + DC_SAND_MS); }
      }
      if (s.phase === "RESULT") { firstAt ??= now; fixed ??= room.file.deadline!; expect(room.file.deadline).toBe(fixed); expect(fixed).toBeGreaterThanOrEqual(firstAt - 1000 + DC_NEXT_MS); expect(fixed).toBeLessThanOrEqual(firstAt + DC_NEXT_MS); }
      // 玩家行为
      for (let i = 0; i < count; i++) {
        if (r() < persona[i] * 0.98 + 0.01) continue;
        const t = room.file.players[i].team as Team, st = room.file.state!;
        try {
          if (st.phase === "CLUE" && encryptorOf(st, t) === i && !st.clues[t]) act(i, { type: "CLUE", clues: ["甲", "乙", "丙"] });
          else if (st.phase === "GUESS") {
            const kind = encryptorOf(st, t) === i ? "intercept" : r() < 0.5 ? "decode" : "intercept";
            if (!st.done[t][kind]) act(i, { type: "GUESS", kind, guess: [1, 2, 3] });
          } else if (st.phase === "RESULT" && !st.nextReady.includes(i)) act(i, { type: "NEXT_ROUND" });
          else if (st.phase === "TIEBREAK" && !st.tiebreak[t]) act(i, { type: "TIEBREAK", words: ["a", "b", "c", "d"] });
        } catch { /* 规则不允许的操作被拒绝，属正常 */ }
      }
      const before = room.file.state!.round + room.file.state!.phase;
      const was = structuredClone(room.file.state!);
      const dl = room.file.deadline;
      now += 1000;
      const fired = room.tick(now);
      if (fired) {
        // 只有截止时间真的到了才会超时推进，且 CLUE 超时时一定已有一队交了
        expect(dl).not.toBeNull();
        expect(now).toBeGreaterThanOrEqual(dl!);
        if (was.phase === "CLUE") expect(!!was.clues[0] !== !!was.clues[1]).toBe(true);
        if (was.phase === "GUESS") expect([0, 1].some((t) => was.done[t].decode && was.done[t].intercept)).toBe(true);
        expect(room.file.state!.round + room.file.state!.phase).not.toBe(before);
      }
    }
    const end = room.file.state!;
    expect(end.phase).toBe("FINISHED");
    expect([...rounds].sort((a, b) => a - b)).toEqual(Array.from({ length: rounds.size }, (_, k) => k + 1)); // 轮次连续，没有跳轮
    games.push(String(end.round));
    act(0, { type: "REMATCH" });
    expect(room.file.deadline ?? null).toBeNull();
  }
  return games;
}

describe("截码战房间整局模拟（计时/超时/再来一局）", () => {
  for (const count of [4, 5, 6, 8]) for (const seed of [1, 7, 42, 99, 2026, 3, 11, 500, 777, 31337])
    it(`${count} 人 seed ${seed}`, () => { expect(sim(count, seed).length).toBe(3); });
});
