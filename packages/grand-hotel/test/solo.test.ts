import { describe, expect, it } from "vitest";
import { apply, dieQuote, finalLines, guest, guestCost, missing, noItems, ranking, rivalCell, rivalDie, rivalGuest, setup, staff, tollFree, viewFor, waiting, type Move, type Options, type State } from "../src/engine.ts";
import { botMove, safeMove } from "../src/bot.ts";
import { BOARDS, GUESTS } from "../src/cards.ts";
import { ELISABETH, LEOPOLD, soloCard, SOLO_CARDS, type SoloHotelId } from "../src/solo-cards.ts";

const seeded = (seed: number) => { let a = seed >>> 0; return (m: number) => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) % m; }; };
/** 停在第一轮对手的第一个回合，对手的东西清干净。 */
function table(opts: Partial<Options> = {}, level: 1 | 2 | 3 = 3, hotel?: SoloHotelId, seed = 1) {
  const rng = seeded(seed), s = setup(2, opts, rng, 0, level, hotel);
  while (s.phase !== "turn") { const w = waiting(s)[0]; apply(s, w, safeMove(s, w, rng)!, rng); }
  const foe = s.players[1], me = s.players[0]; foe.vp = 0; me.vp = 0; me.money = 10; me.todo = [];
  const card = (id: number) => { s.solo!.deck.unshift(id); s.solo!.left = []; s.actor = 1; do apply(s, 1, { type: "SOLO" }, rng); while (s.solo!.left.length); };
  return { s, rng, foe, me, card, x: s.solo!, dice: (...v: number[]) => { s.dice = v.map(n => ({ v: n })); }, go: (m: Move) => apply(s, 0, m, rng), mine: () => { s.actor = 0; s.turn = { guest: 0, die: false, act: null, boosted: false, wray: false, touched: false, acc: { e: 0, dish: 0, drink: 0 }, offered: [] }; } };
}
const by = (color: string, vp?: number, n = 0) => GUESTS.filter(g => g.mod === 0 && g.color === color && (vp === undefined || g.vp === vp))[n].id;

describe("奥地利大饭店：官方单人开局", () => {
  it("指令卡 20+20 张，每副正好 5 个员工符号；10 张对过原图", () => {
    for (const d of [LEOPOLD, ELISABETH]) { expect(d).toHaveLength(20); expect(d.filter(id => soloCard(id).acts.split(" ").some(a => a[0] === "s"))).toHaveLength(5); }
    expect(SOLO_CARDS.filter(c => c.seen)).toHaveLength(10);
  });
  it("对手先手、没钱没厨房、5 名终局员工；玩家抽 10 留 6", () => {
    const rng = seeded(4), s = setup(2, {}, rng, 0, 1), foe = s.players[1];
    expect(s.start).toBe(1); expect(foe).toMatchObject({ money: 0, hand: [], board: "night" }); expect(Object.values(foe.kitchen).every(n => !n)).toBe(true);
    expect(s.solo!.pile).toHaveLength(5); expect(s.solo!.pile.every(id => staff(id).when === "end" && !s.staffDeck.includes(id))).toBe(true);
    expect(waiting(s)).toEqual([0]); expect(s.packs[0]).toHaveLength(10); const deck = s.staffDeck.length, cards = s.packs[0].slice(0, 6);
    expect(() => apply(s, 0, { type: "KEEP", cards: cards.slice(1) }, rng)).toThrow("6 张");
    apply(s, 0, { type: "KEEP", cards }, rng); expect(s.players[0].hand).toEqual(cards); expect(s.staffDeck).toHaveLength(deck + 4); expect(s.phase).toBe("guest0"); expect(waiting(s)).toEqual([0]);
  });
  it("开舞会或名人用伊丽莎白的牌，其余用利奥波德的；万能钥匙不能开", () => {
    expect(setup(2, { m1: true }, seeded(1), 0, 1).solo!.deck.every(id => id > 212)).toBe(true); expect(setup(2, { m5: true, m4: true }, seeded(1), 0, 1)).toMatchObject({ opts: { m4: false } });
    expect(setup(2, { m5: true }, seeded(1), 0, 1).solo!.deck.every(id => id < 213)).toBe(true);
  });
  it("牌堆、私有员工不发给玩家", () => { const { s } = table(); const v = viewFor(s, 0); expect([...v.solo!.deck, ...v.solo!.pile].every(n => n === 0)).toBe(true); });
  it("各家酒店：3 选 1，起始 7 克朗", () => {
    const rng = seeded(2), s = setup(2, { m3: true }, rng, 0, 1); apply(s, 0, safeMove(s, 0)!, rng); expect(s.phase).toBe("auction"); expect(s.entrances).toHaveLength(3); expect(s.players[0].money).toBe(7);
    expect(() => apply(s, 0, { type: "BID", hotel: s.entrances[0], bid: 0 }, rng)).toThrow("不用出价"); const id = s.entrances[1]; apply(s, 0, { type: "HOTEL", hotel: id }, rng); expect(s.players[0].entrance).toBe(id);
  });
});

describe("奥地利大饭店：对手照指令卡行动", () => {
  it("按颜色拿分最高的；没有该色拿全队最高；平手看手指", () => {
    const { s, foe } = table(); s.queue = [by("Y", 0, 0), by("B"), by("Y", 0, 1), by("R", 2), by("R", 7)];
    expect(rivalGuest(s, "Y", "L")).toBe(2); expect(rivalGuest(s, "Y", "R")).toBe(0); expect(rivalGuest(s, "R", "R")).toBe(4); expect(rivalGuest(s, "G", "R")).toBe([0, 1, 2, 3, 4].reduce((a, b) => guest(s.queue[b]!).vp > guest(s.queue[a]!).vp ? b : a));
    foe.rooms = foe.rooms.map((_, c) => rivalCell({ ...s, players: [s.players[0], { ...foe, rooms: foe.rooms.map((_, k) => k === c ? 0 : 2) }] } as State, "R") === c ? 2 : 0);
    expect(rivalCell(s, "R")).toBe(-1); expect(guest(s.queue[rivalGuest(s, "R", "R")]!).color).not.toBe("R");
    foe.rooms = Array(20).fill(2); expect(rivalGuest(s, "?", "R")).toBe(-1);
  });
  it("蓝红黄住最底层最左的同色房，绿色住最右一列最底下的空房", () => {
    const { s, foe } = table(), row = [...BOARDS.night.rows].join(""), at = [..."YBGRG"].map(c => { const cell = rivalCell(s, c as "B"); foe.rooms[cell] = 2; return cell; });
    expect(at).toEqual([row.indexOf("Y"), row.indexOf("B"), 4, row.indexOf("R"), 9]);
  });
  it("骰子：两种里拿多的，平手看手指，没有就拿最多的", () => {
    const { s, dice } = table(); dice(1, 1, 2, 2, 4, 4, 4, 5, 5, 3); expect(rivalDie(s, [1, 2], "R")).toEqual({ v: 1, c: null }); expect(rivalDie(s, [1, 2], "L").v).toBe(2); expect(rivalDie(s, [], "R").v).toBe(4); expect(rivalDie(s, [6], "R").v).toBe(4); expect(rivalDie(s, [3], "R").v).toBe(3);
  });
  it("三档难度：容易不做银框金框，普通只跳过金框", () => {
    for (const [level, vp] of [[1, [0, 0, 0]], [2, [1, 0, 0]], [3, [1, 0, 0]]] as const) { const t = table({}, level); t.dice(4, 4, 1); t.card(196); expect(t.x.goals).toEqual(vp); expect(t.foe.emperor).toBe(2); }
    for (const [level, n] of [[1, 0], [2, 0], [3, 1]] as const) { const t = table({}, level); t.dice(1, 2, 2); t.card(207); expect(t.foe.staff).toHaveLength(n); expect(t.foe.dice).toEqual([2]); expect(t.foe.sent).toHaveLength(2); }
  });
  it("目标走 III、II，第三次拿最高的空位；完成后改推进度最少的", () => {
    const t = table(); t.s.objectives[0].marks = [0]; for (let i = 0; i < 3; i++) { t.dice(1, 1, 1, 1); t.s.phase = "turn"; t.foe.dice = []; t.card(200); }
    expect(t.x.goals).toEqual([3, 0, 0]); expect(t.s.objectives[0].marks).toEqual([0, 1]); expect(t.foe.stats["目标"]).toBe(10); t.foe.dice = []; t.dice(1, 1, 1); t.card(200); expect(t.x.goals).toEqual([3, 0, 1]);
  });
  it("皇帝来访：对手照样得分退格，没有赏罚；同分算对手赢", () => {
    const t = table(); t.s.round = 3; t.foe.emperor = 0; t.me.emperor = 9; t.dice(4); t.me.passed = true; t.card(197); expect(["review", "emperor"]).toContain(t.s.phase); expect(t.s.report!.rows[1]).toMatchObject({ before: 3, good: false, bad: false }); expect(t.foe.emperor).toBe(0);
    t.s.players[0].vp = t.s.players[1].vp = 30; expect(ranking(t.s)[0]).toBe(1); expect(finalLines(t.s, 1).map(l => l.label)).toEqual(["住客房间"]);
  });
  it("玩家不能替对手翻卡，对手也不会先过", () => { const t = table(); t.mine(); expect(() => t.go({ type: "SOLO" })).toThrow(); expect(botMove(t.s, 1)).toBeNull(); t.s.actor = 1; expect(botMove(t.s, 1)).toEqual({ type: "SOLO" }); });
});

describe("奥地利大饭店：单人配模块", () => {
  it("舞会：带舞者的客人不住店，去下一座舞厅下排", () => { const t = table({ m1: true }); t.dice(4, 4, 1); const rooms = t.foe.rooms.filter(Boolean).length; t.card(216); expect(t.s.halls[0].rows[0]).toEqual([1]); expect(t.foe.rooms.filter(Boolean)).toHaveLength(rooms); expect(t.foe.rest.reduce((a, b) => a + b)).toBe(9); });
  it("名人：只开名人时忽略舞者；拿走分数最高的彩色骰子和奖励", () => {
    const t = table({ m2: true }); t.s.lounge = t.s.lounge.map((c, i) => c && { ...c, vp: [1, 4, 2][i] }); t.s.dice = [{ v: 2, c: 0 }, { v: 5, c: 1 }, { v: 3, c: 2 }, { v: 2 }]; t.card(230);
    expect(t.foe.dice).toEqual([5]); expect(t.foe.celebs).toHaveLength(1); expect(t.foe.emperor).toBe(6); expect(t.foe.stats["名人"]).toBe(4); expect(t.s.lounge[1]).toBeNull();
  });
  it("收费桥：对手留牌，玩家多付 1 克朗，对手按牌数得分", () => {
    const t = table({ m3: true }, 1, "toll"); t.dice(1, 1, 2); t.card(193); expect(t.x.tolls[1]).toBe(1); t.x.tolls[1] = 3; t.mine(); t.me.entrance = null; t.foe.vp = 0; expect(dieQuote(t.s, 0, 1).cost).toBe(1); t.go({ type: "DIE", v: 1 }); expect(t.me.money).toBe(9); expect(t.foe.vp).toBe(3); expect(t.x.tolls[1]).toBe(2);
    const u = table({ m3: true }, 1, "toll"); u.mine(); u.me.entrance = null; u.dice(1, 2); u.x.tolls[1] = u.x.tolls[2] = 1; u.me.money = 0; expect(tollFree(u.s, 0)).toBe(true); u.go({ type: "DIE", v: 1 }); expect(u.me).toMatchObject({ vp: -5, money: 0 }); expect(u.me.todo.length).toBeGreaterThan(0);
  });
  it("寿司度假村：齿轮跑到最左客人，玩家多付 1 克朗；排到最右对手得 8 分", () => {
    const t = table({ m3: true }, 1, "sushi"); t.x.cells = [0, 1, 2, 3, 4]; t.dice(1, 1, 1); t.card(193); expect(t.x.gears).toEqual([t.s.queue[0]]); t.mine(); t.me.entrance = null; t.me.cafe = []; expect(guestCost(t.s, 0, 0)).toBe(4); expect(guestCost(t.s, 0, 0, true)).toBe(1);
    t.x.gears = [t.s.queue[3]!]; t.foe.vp = 0; t.go({ type: "GUEST", slot: 4 }); expect(t.foe.vp).toBe(8); expect(t.x.gears).toEqual([]);
  });
  it("九星客栈：推进目标得星，玩家住满一层摘星，皇帝来访后按颗数得分", () => {
    const t = table({ m3: true }, 1, "stars"); t.dice(1, 1, 3); t.card(195); expect(t.x.stars).toBe(1); t.x.stars = 4; t.mine(); t.me.entrance = null; const id = by("G"); t.me.rooms = [2, 2, 2, 2, 1, ...Array(15).fill(0)]; const got = noItems(); for (const c of guest(id).order) got[c as "S"]++; t.me.cafe = [{ id, got }]; t.go({ type: "CHECKIN", table: 0, cell: 4 }); expect(t.x.stars).toBe(3);
  });
  it("高定酒店：3 位 5–7 分贵客、18 份餐饮；玩家拿骰子要端给他们，上齐就入住得分", () => {
    const t = table({ m3: true }, 1, "couture"), x = t.x; expect(t.foe.cafe).toHaveLength(3); expect(t.foe.cafe.every(c => [5, 6, 7].includes(guest(c.id).vp))).toBe(true); expect(t.foe.rooms.filter(r => r === 1)).toHaveLength(3); expect(x.items.slice(1).filter(Boolean).length + x.pool.length).toBe(18);
    t.mine(); t.me.entrance = null; const c = t.foe.cafe[0], need = [...guest(c.id).order] as "S"[]; for (const k of need) c.got[k]++; c.got[need[0]]--; t.foe.cafe = [c]; t.foe.vp = 0; x.items[1] = need[0]; t.dice(1, 2); t.go({ type: "DIE", v: 1 }); expect(t.foe.cafe).toHaveLength(0); expect(t.foe.vp).toBe(guest(c.id).vp); expect(x.items[1]).toBeNull(); expect(missing(c).S).toBe(0);
  });
  const runs: [string, Partial<Options>, 1 | 2 | 3, SoloHotelId?][] = [["基础", {}, 1], ["基础", {}, 3], ["华尔兹全开", { m1: true, m2: true, m3: true, m5: true }, 3, "couture"], ["舞会", { m1: true }, 2], ["名人加员工", { m2: true, m5: true }, 2], ["收费桥", { m3: true }, 3, "toll"], ["寿司", { m3: true, m5: true }, 3, "sushi"], ["九星", { m3: true }, 3, "stars"], ["白天", { day: true }, 2]];
  it.each(runs)("%s打满 7 轮：对手 14 个回合，分数对得上", (_, opts, level, hotel) => {
    for (let seed = 1; seed <= 3; seed++) {
      const rng = seeded(seed), s = setup(2, opts, rng, 0, level, hotel); let guard = 0;
      while (s.phase !== "over" && guard++ < 3000) { const w = waiting(s)[0]; let m = seed === 1 ? botMove(s, w, rng)! : safeMove(s, w, rng)!; try { apply(s, w, m, rng); } catch { m = safeMove(s, w, rng)!; apply(s, w, m, rng); } }
      expect(s.phase).toBe("over"); expect(s.solo!.seen).toHaveLength(14); expect(s.players[1].vp).toBe(s.final![1].reduce((n, l) => n + l.vp, 0)); expect(Object.values(s.players[1].stats).reduce((a, b) => a + b, 0)).toBe(s.final![1][0].vp);
      expect(s.players[1].money).toBe(0); expect(s.winners).toEqual([s.players[0].vp > s.players[1].vp ? 0 : 1]); expect(s.players[1].staff.length + s.solo!.pile.length).toBe(5);
    }
  }, 30_000);
});
