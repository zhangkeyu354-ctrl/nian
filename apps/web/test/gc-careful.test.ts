import { describe, expect, it } from "vitest";
import { setup, viewFor, type Card, type Kind, type State } from "../../../packages/good-cop/src/engine.ts";
import { ownShot } from "../../../packages/good-cop/src/protocol.ts";
import { careful, knownOf, suffer } from "../src/gc/words.ts";

const K: Record<string, Kind> = { h: "honest", c: "crooked", A: "agent", K: "kingpin" };
const table = (rows: string[], change: (s: State) => void = () => {}) => {
  const s = setup(rows.length, { module: "base", smuggler: false, firstPromo: false }, () => 0, 0); let id = 0;
  rows.forEach((row, i) => Object.assign(s.players[i], { cards: [...row].map((x): Card => ({ id: id++, k: K[x], up: false })), hand: [], knows: [] })); s.step = "act"; change(s); return s;
};
const FIVE = ["Ahc", "Kcc", "hhc", "cch", "hhh"], aim = (s: State, i: number, to: number) => { s.players[i].gun = { aim: to, hot: -1 }; };

describe("动手前的提醒", () => {
  it("不知道对方底细时不拦，也不会借提醒漏底", () => { const v = viewFor(table(FIVE, s => aim(s, 0, 2)), 0); expect(careful(v, 0, "shoot", {})).toBeNull(); expect(knownOf(v, 0, 2)).toBe("他的底细你一张都没看过"); });
  it("看过两张同一边的，提醒可能是自己人", () => { const v = viewFor(table(FIVE, s => { aim(s, 0, 2); s.players[0].knows = [6, 7]; }), 0); expect(careful(v, 0, "shoot", {})).toContain("多半和你一边"); expect(knownOf(v, 0, 2)).toBe("你知道他有忠诚、忠诚"); });
  it("打自己这边受伤的首领，说明会输；打对面首领不拦", () => {
    const s = table(["hhc", "Kcc", "Ahc", "cch", "hhh"], x => { aim(x, 0, 2); aim(x, 1, 2); for (const i of [1, 2]) x.players[i].cards.forEach(c => { c.up = true; }); x.players[2].cards[0].wound = true; });
    expect(careful(viewFor(s, 0), 0, "shoot", {})).toContain("你们就输了"); expect(careful(viewFor(s, 1), 1, "shoot", {})).toBeNull();
  });
  it("枪指着自己、翻开自己的首领、对讲机指自己，都再问一句", () => {
    const v = viewFor(table(FIVE, s => aim(s, 0, 0)), 0); expect(careful(v, 0, "shoot", {})).toContain("你自己");
    expect(careful(v, 0, "show", { slots: [[0, 0]] })).toContain("首领"); expect(careful(v, 0, "show", { slots: [[0, 1]] })).toBeNull(); expect(careful(v, 0, "WalkieTalkie", { seats: [0] })).toContain("瞄准你"); expect(careful(v, 0, "WalkieTalkie", { seats: [1] })).toBeNull();
  });
  it("看过的底细再查，提醒白费一回合", () => { const v = viewFor(table(FIVE, s => { s.players[0].knows = [6]; }), 0); expect(careful(v, 0, "inv", { slots: [[2, 0]] })).toContain("看过了，是忠诚"); expect(careful(v, 0, "inv", { slots: [[2, 1]] })).toBeNull(); });
  it("有人打我才拦「不用」；自己开枪不用再被问装备", () => {
    const s = table(FIVE, x => { aim(x, 1, 0); x.actor = x.doer = 1; x.action = { k: "shoot", by: 1 }; x.step = "react"; for (const i of [0, 1, 2]) x.players[i].hand = ["RiotShield"]; });
    expect(suffer(viewFor(s, 0), 0)).toContain("你会受伤"); expect(suffer(viewFor(s, 2), 2)).toBeNull(); expect(ownShot(viewFor(s, 1), 1)).toBe(true); expect(ownShot(viewFor(s, 0), 0)).toBe(false);
    s.stirred = true; expect(ownShot(viewFor(s, 1), 1)).toBe(false);
  });
});
