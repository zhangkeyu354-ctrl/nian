import { describe, expect, it } from "vitest";
import { createMAGame, reduceMA } from "../src/index.ts";
import type { MACommand, MAState } from "../src/index.ts";

/** 固定种子随机作答，直到出现死局提示、整局结束或走满 limit 步 */
function play(seed: number, deadlockProof: boolean, limit: number) {
  let a = seed;
  const rnd = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
  let s: MAState = createMAGame({
    players: Array.from({ length: 8 }, (_, i) => ({ id: "p" + i, name: "P" + i })),
    seed,
    settings: { races: 4, variant: "standard", deal: "draft", bananaBackwardPass: true, independentMasterminds: true,
      secondWindPreview: true, twistMatchDeck: true, ...(deadlockProof ? { deadlockProof: true as const } : {}) },
  });
  let steps = 0;
  const ended = () => s.log.find((l) => l.text.startsWith("所有人的骰子都被锁住"));
  for (; steps < limit && s.phase !== "over" && !ended(); steps++) {
    let c: MACommand;
    if (s.phase === "draft") c = { type: "DRAFT", player: s.draft!.order[s.draft!.step], racer: pick(s.draft!.pool) };
    else if (s.phase === "choose") {
      const p = s.players.find((x) => !x.choices.length)!;
      c = { type: "CHOOSE", player: p.id, racer: pick(p.hand.filter((x) => !p.used.includes(x))) };
    } else c = { type: "ANSWER", player: s.pending!.player, value: pick(s.pending!.options).value };
    s = reduceMA(s, c);
  }
  return { s, steps, ended: !!ended() };
}

describe("骰子全被锁住的死局会结束本场（2026-12-24，自动测试超时查出）", () => {
  it("惊艳者 + 候补演员 + 尺蠖 + 巨婴：没人能动，本场结束并保留冠军", () => {
    const { s, ended } = play(1000063, true, 400);
    expect(ended).toBe(true);
    const podium = s.log.find((l) => l.fx?.kind === "podium")!;
    expect(podium.fx).toMatchObject({ race: 0, places: [{ racer: "sw_null", place: 1 }] });
    expect(s.phase).toBe("choose"); // 接着打下一场
  });
  it("惊艳者 + 船长插队 + 水管 + 黏黏怪：同样结束", () => {
    expect(play(2000330, true, 600).ended).toBe(true);
  }, 20000);
  it("旧存档没有这个设置，照旧不结束，重放不变", () => {
    const { s, ended } = play(1000063, false, 400);
    expect(ended).toBe(false);
    expect(s.settings).not.toHaveProperty("deadlockProof");
    expect(s.race!.index).toBe(0);
  });
});
