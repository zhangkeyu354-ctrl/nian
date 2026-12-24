import { describe, expect, it } from "vitest";
import type { SetupOptions } from "../engine/index.mjs";
import { OLD_DECKS, OLD_EXTRA } from "../src/protocol.ts";
import { play } from "../src/bot.ts";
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
  it.each(["打出", "跳过"])("长者在别人手里：开局先问持牌人，%s以后还是先手先走", how => {
    const t = AgTable.start(15, { playerCount: 3, playerNames: ["甲", "乙", "丙"], deckIds: ["A", "B", "C", "D", "E"] }), s = t.core.state;
    expect(s.players[1].occupationHand).toContain("E096_Elder"); expect(s.currentPlayerIndex).toBe(0); expect(t.waiting()).toEqual([1]);
    expect(() => t.act(0, { t: "space", id: "forest" })).toThrow("还没轮到你");
    const { options } = t.core.getState().interaction.request!, pick = options!.find(o => /skip/.test(o.value) === (how === "跳过"))!;
    t.act(1, { t: "choice", value: pick.value }); expect(t.waiting()).toEqual([0]);
    expect(t.core.state.players[1].occupationPlayed.includes("E096_Elder" as never)).toBe(how === "打出");
    t.act(0, { t: "space", id: "forest" }); expect(t.core.state.players[0].resources.wood).toBeGreaterThan(0);
  });
  it("新来的牲口都有地方住，就不再问一遍", () => {
    let asked = 0, settled = 0;
    for (let seed = 1; seed <= 6; seed++) { const t = AgTable.start(seed, { playerCount: 2, playerNames: ["甲", "乙"] }, true); for (let i = 0; i < 900 && !t.over; i++) { const q = t.core.getState().interaction, p = t.core.state.players[q.playerIndex ?? t.core.state.currentPlayerIndex].resources; if (q.stateId === "wait" && q.request?.kind === "animal-reorg") { asked++; const zones = q.request.zones as { animalCount: number }[]; if (zones.reduce((n, z) => n + z.animalCount, 0) === p.sheep + p.boar + p.cattle) settled++; } t.auto(t.waiting()[0], true); } }
    expect(asked).toBeGreaterThan(0); expect(settled).toBe(0);
  }, 60_000);
  it("烤面包的记录写明是谁烤的", () => {
    let baked = 0;
    for (let seed = 1; seed <= 8 && baked < 2; seed++) { const t = AgTable.start(seed, { playerCount: 2, playerNames: ["甲", "乙"] }, true); for (let i = 0; i < 900 && !t.over; i++) t.auto(t.waiting()[0], true); for (const l of t.core.state.log as { key: string; params?: Record<string, unknown> }[]) if (l.key === "log.bakeBread") { baked++; expect(["甲", "乙"]).toContain(l.params?.player); } }
    expect(baked).toBeGreaterThan(0);
  }, 60_000);
  it("没翻开的回合牌不发给网页", () => {
    const t = AgTable.start(7, { playerCount: 2 }), order = t.core.state.roundActionOrder as string[], v = t.view(0);
    expect(v.spaces.filter(s => s.opened).map(s => s.id)).toEqual([order[0]]); for (const id of order.slice(1)) expect(v.spaces.some(s => s.id === id)).toBe(false);
  });
  it("看不到别人的手牌", () => {
    const t = AgTable.start(7, { playerCount: 3 }), text = JSON.stringify(t.view(0));
    for (const p of t.core.state.players.slice(1)) for (const c of [...p.minorHand, ...p.occupationHand]) expect(text).not.toContain(c);
    for (const c of t.core.state.players[0].minorHand) expect(text).toContain(c);
  });
  it("一个人玩沼泽，买马和打工按牌面上的人数算", () => {
    const t = AgTable.start(7, { playerCount: 1, enableFarmersOfTheMoor: true }), moor = t.core.state.farmersOfTheMoor as { specialActionCards: { id: string; players: number[]; actions: string[]; location: unknown }[] }, got: Record<string, unknown> = {};
    for (const card of moor.specialActionCards) {
      for (const c of moor.specialActionCards) c.location = c === card ? { kind: "solo-current" } : { kind: "solo-discard", order: moor.specialActionCards.indexOf(c) };
      for (const a of ["horse-market", "hiring-fair"] as const) if (card.actions.includes(a)) {
        const u = AgTable.load(structuredClone(t.save())); u.core.state.players[0].resources.food = 5; const done = play(u.core, 0, { t: "special", card: card.id, id: a });
        got[card.players.join("") + a] = [done.ok, u.core.state.players[0].resources.food];
      }
    }
    expect(got).toEqual({ "13hiring-fair": [true, 7], "156horse-market": [true, 4], "156hiring-fair": [true, 6], "12horse-market": [true, 4], "12hiring-fair": [true, 6], "13horse-market": [true, 5], "14hiring-fair": [true, 6], "14horse-market": [true, 5] });
  });
});
