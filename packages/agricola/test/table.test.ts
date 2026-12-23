import { describe, expect, it } from "vitest";
import type { SetupOptions } from "../engine/index.mjs";
import { OLD_DECKS, OLD_EXTRA } from "../src/protocol.ts";
import { AgTable } from "../src/table.ts";

const run = (seed: number, options: SetupOptions, quick = true) => {
  let t = AgTable.start(seed, { playerNames: Array.from({ length: options.playerCount }, (_, i) => "玩家" + (i + 1)), ...options }), steps = 0;
  while (!t.over) {
    if (++steps > 4000) throw Error("走了太多步还没结束：" + JSON.stringify(t.core.getState().interaction).slice(0, 600));
    const seat = t.waiting()[0], did = t.auto(seat, quick);
    if (!did) throw Error("电脑卡住：" + JSON.stringify(t.core.getState().interaction).slice(0, 900));
    if (steps === 60) t = AgTable.load(JSON.parse(JSON.stringify(t.save())));
  }
  return t.core.getState();
};
describe("农场主整局", () => {
  const all: [string, SetupOptions][] = [
    ["单人", { playerCount: 1 }], ["单人十选七", { playerCount: 1, soloHandMode: "choose-7" }], ["两人", { playerCount: 2 }], ["三人", { playerCount: 3 }], ["四人轮抽", { playerCount: 4, draftMode: "simultaneous", draftPoolSize: 7 }],
    ["五人", { playerCount: 5 }], ["六人", { playerCount: 6 }], ["沼泽", { playerCount: 3, enableFarmersOfTheMoor: true }], ["四季", { playerCount: 3, enableThroughTheSeasons: true }], ["父母牌", { playerCount: 2, enableParentCards: true }],
    ...[2, 4, 6].map((n): [string, SetupOptions] => [`旧版牌 ${n} 人`, { playerCount: n, cardEdition: "classic", classicDeckIds: [...OLD_DECKS, ...OLD_EXTRA] }]),
    ["全开", { playerCount: 4, enableFarmersOfTheMoor: true, enableThroughTheSeasons: true, enableParentCards: true }],
  ];
  it.each(all)("%s能打完十四轮", (_name, options) => {
    const end = run(20261223, options);
    expect(end.state.round).toBe(14); expect(end.scores).toHaveLength(options.playerCount);
    console.log(_name, end.scores!.map(s => s.total).join(" "));
  }, 60_000);
  it("电脑先试走再挑，成绩要像个会玩的人", () => { const end = run(12, { playerCount: 2 }, false); expect(Math.min(...end.scores!.map(s => s.total))).toBeGreaterThan(5); }, 60_000);
  it("没翻开的回合牌不发给网页", () => {
    const t = AgTable.start(7, { playerCount: 2 }), order = t.core.state.roundActionOrder as string[], v = t.view(0);
    expect(v.spaces.filter(s => s.opened).map(s => s.id)).toEqual([order[0]]); for (const id of order.slice(1)) expect(v.spaces.some(s => s.id === id)).toBe(false);
  });
  it("看不到别人的手牌", () => {
    const t = AgTable.start(7, { playerCount: 3 }), text = JSON.stringify(t.view(0));
    for (const p of t.core.state.players.slice(1)) for (const c of [...p.minorHand, ...p.occupationHand]) expect(text).not.toContain(c);
    for (const c of t.core.state.players[0].minorHand) expect(text).toContain(c);
  });
});
