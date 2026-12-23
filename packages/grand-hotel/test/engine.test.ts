import { describe, expect, it } from "vitest";
import {
  apply, canGoal, canPass, checkinCells, danceSeats, dieQuote, finalLines, goalMet, hallScores, hireCost, missing, noItems, ranked, ranking, roomCells, roomCost, setup, turnNumbers, upcoming, viewFor, waiting,
  type Move, type Options, type State,
} from "../src/engine.ts";
import { botMove, safeMove } from "../src/bot.ts";
import { BOARDS, GUESTS, STAFF } from "../src/cards.ts";
import { ENTRANCES } from "../src/boards.ts";

const seeded = (seed: number) => { let a = seed >>> 0; return (m: number) => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) % m; }; };
/** 跳到第一轮第一位玩家的回合，桌面清干净，方便单测。 */
function table(n = 2, opts: Partial<Options> = {}, seed = 1) {
  const rng = seeded(seed), s = setup(n, opts, rng, 0);
  while (s.phase !== "turn") { const w = waiting(s)[0]; apply(s, w, safeMove(s, w, rng)!, rng); }
  s.players.forEach(p => { p.money = 10; p.vp = 0; p.emperor = 0; p.staff = []; p.cafe = []; p.hand = []; p.kitchen = noItems(); p.todo = []; p.stats = {}; p.rooms = Array(20).fill(0); p.rooms[0] = p.rooms[1] = p.rooms[2] = 1; });
  const go = (m: Move, who = s.actor) => apply(s, who, m, rng);
  const todo = (kind: string, who = 0) => { const t = s.players[who].todo.find(x => x.kind === kind); if (!t) throw Error("没有待办 " + kind + "：" + JSON.stringify(s.players[who].todo)); return t; };
  return { s, go, todo, me: s.players[0], dice: (...v: number[]) => { s.dice = v.map(x => ({ v: x })); }, rng };
}
const seat = (id: number, full = true) => { const got = noItems(); if (full) for (const c of GUESTS.find(g => g.id === id)!.order) got[c as "S"]++; return { id, got }; };
const plain = (color: string, size?: number) => GUESTS.find(g => g.color === color && !g.fx.length === false && (size == null || g.order.length === size) && g.mod === 0)!.id;

describe("奥地利大饭店：数据", () => {
  it("牌数、编号、版图格子齐全", () => {
    expect(new Set(GUESTS.map(g => g.id)).size).toBe(GUESTS.length); expect(new Set(STAFF.map(g => g.id)).size).toBe(STAFF.length);
    expect(GUESTS.filter(g => g.mod === 0)).toHaveLength(56); expect(STAFF.filter(g => g.mod === 0)).toHaveLength(48);
    for (const b of Object.values(BOARDS)) { expect(b.groups.flat().sort((x, y) => x - y)).toEqual(Array.from({ length: 20 }, (_, i) => i)); for (const g of b.groups) expect(new Set(g.map(c => b.rows[Math.floor(c / 5)][c % 5])).size).toBe(1); }
  });
});

describe("奥地利大饭店：骰子与行动", () => {
  it("开局手牌 6 张、10 克朗、四种餐饮各 1、骰子数 10/12/14", () => {
    for (const [n, d] of [[2, 10], [3, 12], [4, 14]]) { const s = setup(n, {}, seeded(3), 0); expect(s.players.every(p => p.hand.length === 6 && p.money === 10 && p.kitchen.S === 1 && p.kitchen.K === 1)).toBe(true); expect(table(n).s.dice).toHaveLength(d); }
  });
  it("回合顺序是蛇形：两人局 1-2-2-1", () => { const { s } = table(3); expect(upcoming(s).map(x => x.p)).toEqual([0, 1, 2, 2, 1, 0]); expect(turnNumbers(s, s.players[1])).toEqual([2, 5]); });
  it("取甜点：蛋糕不能比馅饼多，多付 1 克朗强度加 1", () => {
    const { s, go, todo, dice, me } = table(); dice(1, 1, 1, 4);
    go({ type: "DIE", v: 1, boost: true }); expect(me.money).toBe(9); expect(todo("dishes").n).toBe(4); expect(s.dice).toHaveLength(3);
    expect(() => go({ type: "DO", id: todo("dishes").id, items: ["C", "C", "C", "S"] })).toThrow("苹果馅饼");
    go({ type: "DO", id: todo("dishes").id, items: ["C", "C", "S", "S"] }); expect(me.kitchen).toMatchObject({ S: 2, C: 2 });
  });
  it("6 点是万能，要多付 1 克朗", () => { const { go, dice, me } = table(); dice(6, 6, 2); go({ type: "DIE", v: 6, as: 4 }); expect(me.money).toBe(9); expect(me.todo[0]).toMatchObject({ kind: "split", n: 2 }); });
  it("准备房间按楼层付钱、必须挨着，高层印刷分照拿", () => {
    const { s, go, todo, dice, me } = table(); dice(3, 3, 1); me.rooms[7] = 1; me.rooms[12] = 1; me.rooms[13] = 1;
    expect(roomCells(s, 0)).toContain(18); expect(roomCells(s, 0)).not.toContain(19); expect(roomCost(s, 0, 18)).toBe(3);
    go({ type: "DIE", v: 3 }); go({ type: "DO", id: todo("room").id, cell: 18 }); expect(me).toMatchObject({ money: 7, vp: 2 });
    expect(() => go({ type: "DO", id: todo("room").id, cell: 15 })).toThrow("挨着");
  });
  it("雇员工的减价等于骰子数", () => { const { go, todo, dice, me } = table(); dice(5, 5, 1); const card = STAFF.find(c => c.cost === 5 && c.when === "end")!.id; me.hand = [card]; expect(hireCost(card, 2)).toBe(3); go({ type: "DIE", v: 5 }); go({ type: "DO", id: todo("hire").id, card }); expect(me.money).toBe(7); expect(me.staff).toEqual([card]); });
  it("大家都过：扔 1 颗重掷，直到没有骰子也不会卡住", () => {
    const { s, go, dice } = table(); dice(1, 2, 3); go({ type: "PASS" }); go({ type: "PASS" }); expect(s.dice).toHaveLength(2); expect(s.phase).toBe("turn");
    for (let i = 0; i < 4 && s.round === 1; i++) go({ type: "PASS" }); expect(s.round).toBe(2);
  });
  it("接过客就不能再过", () => { const { s, go } = table(); go({ type: "GUEST", slot: 4 }); expect(canPass(s, 0)).toBe(false); expect(() => go({ type: "PASS" })).toThrow("不能过"); expect(() => go({ type: "GUEST", slot: 4 })).toThrow("已经接过客"); });
  it("付不起任何骰子时，拿一颗作废，不会卡死", () => { const { s, go, dice, me } = table(); dice(6, 6); me.money = 0; go({ type: "DIE", v: 6, as: 1 }); expect(me.todo).toHaveLength(0); expect(s.turn.die).toBe(true); go({ type: "END" }); expect(s.actor).toBe(1); });
});

describe("奥地利大饭店：客人与房间", () => {
  it("上餐一次 1 克朗最多 3 份", () => {
    const { go, me } = table(); const id = GUESTS.find(g => g.order === "SCW")?.id ?? plain("R", 3); me.cafe = [seat(id, false)]; me.kitchen = { S: 4, C: 4, W: 4, K: 4, H: 0 };
    const need = missing(me.cafe[0]), moves = (["S", "C", "W", "K"] as const).flatMap(k => Array(need[k]).fill({ table: 0, item: k }));
    expect(() => go({ type: "SERVE", moves: [...moves, moves[0]] })).toThrow(); go({ type: "SERVE", moves }); expect(me.money).toBe(9); expect(missing(me.cafe[0])).toEqual(noItems());
  });
  it("客人只能住同色空房，绿色客人哪种都行；住满一组拿奖励", () => {
    const { s, go, me } = table(); const red = plain("R"), blue = plain("B"), green = plain("G");
    me.rooms = Array(20).fill(1); me.cafe = [seat(red), seat(blue), seat(green)];
    expect(checkinCells(me, red).every(c => BOARDS.night.rows[Math.floor(c / 5)][c % 5] === "R")).toBe(true); expect(checkinCells(me, green)).toHaveLength(20);
    const cell = checkinCells(me, blue)[0], group = BOARDS.night.groups.find(g => g.includes(cell))!; for (const c of group) if (c !== cell) me.rooms[c] = 2;
    go({ type: "CHECKIN", table: 1, cell }); expect(me.stats["住满一组"]).toBe([2, 5, 9, 15][group.length - 1]); expect(me.groups).toHaveLength(1); expect(s.players[0].cafe).toHaveLength(2);
  });
  it("公共目标先到 15、再 10、再 5，没有第四个位置", () => { const { s, go, me } = table(); s.objectives[0] = { id: "money", marks: [] }; me.money = 20; go({ type: "GOAL", slot: 0 }); expect(me.vp).toBe(15); expect(canGoal(s, 0, 0)).toBe(false); s.players[1].money = 20; s.objectives[0].marks = [0, 2, 3]; expect(goalMet(s, 1, "money")).toBe(true); expect(canGoal(s, 1, 0)).toBe(false); });
  it("克朗上限 20，溢出时可以自己决定先后", () => { const { s, go, todo, me, dice } = table(); me.money = 19; dice(4, 4, 4); go({ type: "DIE", v: 4 }); go({ type: "DO", id: todo("split").id, money: 3 }); expect(me.money).toBe(20); expect(me.todo).toHaveLength(0); expect(s.turn.die).toBe(true); });
});

describe("奥地利大饭店：皇帝与终局", () => {
  const toEmperor = (tile: string, prepare: (t: ReturnType<typeof table>) => void) => { const t = table(); t.s.round = 3; t.s.tiles[0] = tile; prepare(t); t.s.dice = [{ v: 4 }]; t.go({ type: "DIE", v: 4 }); t.go({ type: "DO", id: t.todo("split").id, money: 1 }); t.go({ type: "END" }); return t; };
  it("第 3 轮：先按格子得分，再退 3 格；剩 3 格以上有奖，退到 0 受罚", () => {
    const { s, me } = toEmperor("A-money", t => { t.me.emperor = 7; }); expect(s.phase).toBe("review"); expect(me).toMatchObject({ emperor: 4, vp: 5, money: 14 }); expect(s.players[1]).toMatchObject({ emperor: 0, money: 7 });
    apply(s, 1, { type: "READY" }, seeded(1)); expect(s.phase).toBe("review"); apply(s, 0, { type: "READY" }, seeded(1)); expect(s.round).toBe(4); expect(s.start).toBe(1);
  });
  it("剩 1–2 格：不奖不罚", () => { const { me } = toEmperor("A-money", t => { t.me.emperor = 4; }); expect(me).toMatchObject({ emperor: 1, money: 11 }); });
  it("终局：住客房按楼层算分，剩余餐饮和克朗各 1 分，没送走的客人各扣 5", () => { const { s, me } = table(); me.rooms[0] = 2; me.rooms[18] = 2; me.money = 4; me.kitchen.S = 2; me.cafe = [seat(plain("R"), false)]; expect(finalLines(s, 0).map(l => l.vp)).toEqual([5, 6, -5]); });
  it("同分看剩余餐饮加克朗", () => { const { s } = table(); s.players[0].vp = s.players[1].vp = 50; s.players[1].money = 12; expect(ranking(s)).toEqual([1, 0]); });
});

describe("奥地利大饭店：华尔兹", () => {
  it("香槟不能比蛋糕多", () => { const { go, todo, dice, me } = table(2, { m1: true }); dice(1, 1, 1); go({ type: "DIE", v: 1 }); expect(() => go({ type: "DO", id: todo("dishes").id, items: ["S", "S", "H"] })).toThrow("香槟"); go({ type: "DO", id: todo("dishes").id, items: ["S", "C", "H"] }); expect(me.kitchen).toMatchObject({ S: 1, C: 1, H: 1 }); });
  it("第几排就付几瓶香槟，只有右边舞厅的上排能坐阳台", () => { const { s, me } = table(2, { m1: true }); me.kitchen.H = 3; expect(danceSeats(s, 0).every(x => x.cost === x.row + 1)).toBe(true); s.halls.forEach(h => { h.rows[2] = [1, 1, 1]; }); expect(danceSeats(s, 0).filter(x => x.row === 2)).toEqual([{ hall: 2, row: 2, cost: 3, balcony: true }]); });
  it("没有舞者的舞厅扣 5 分，并列平分向下取整", () => { const { s } = table(3, { m1: true }); s.halls[0] = { id: "sperl", rows: [[0, 1], [], []] }; expect(hallScores(s, 0).map(x => x.vp)).toEqual([12, 12, -5]); expect(ranked([2, 2, 0], [7, 2])).toEqual([4, 4, 0]); });
  it("彩色骰子多付骰子数减 1，并带走名人", () => { const { s, go, me } = table(2, { m2: true }); s.dice = [{ v: 4, c: 1 }, { v: 4 }, { v: 4 }]; expect(dieQuote(s, 0, 4, 1)).toMatchObject({ strength: 3, cost: 2 }); const id = s.lounge[1]!.id; go({ type: "DIE", v: 4, color: 1 }); expect(me).toMatchObject({ money: 8, celebs: [id] }); expect(s.lounge[1]).toBeNull(); });
  it("万能钥匙：下轮先手，过过牌就不能拿", () => {
    const { s, go, me } = table(3, { m4: true }); expect(turnNumbers(s, me)).toEqual([1, 4]); const other = s.players[2].money; go({ type: "KEY", item: "K", as: 4 }); expect(s.key).toBe(0); expect(me.kitchen.K).toBe(1); expect(s.players[2].money).toBe(other + 1); expect(s.players[1].money).toBe(10);
    const b = table(3, { m4: true }); b.go({ type: "PASS" }); b.s.actor = 0; expect(() => b.go({ type: "KEY", item: "K", as: 4 })).toThrow("万能钥匙");
  });
  it("酒店竞价：价高者得，最后一家免费给最后一位", () => { const rng = seeded(4), s = setup(3, { m3: true }, rng, 0), [a, b] = s.entrances; apply(s, 0, { type: "BID", hotel: a, bid: 0 }, rng); apply(s, 1, { type: "BID", bid: 2 }, rng); apply(s, 2, { type: "BID_PASS" }, rng); expect(() => apply(s, 0, { type: "BID", bid: 2 }, rng)).toThrow("高"); apply(s, 0, { type: "BID_PASS" }, rng); expect(s.players[1].entrance).toBe(a); while (s.players[1].todo.length) apply(s, 1, safeMove(s, 1, rng)!, rng); apply(s, 0, { type: "BID", hotel: b, bid: 1 }, rng); apply(s, 2, { type: "BID_PASS" }, rng); expect(s.players[0].entrance).toBe(b); expect(s.players[2].entrance).toBeTruthy(); expect(ENTRANCES.some(e => e.id === s.players[2].entrance)).toBe(true); });
});

describe("奥地利大饭店：保密与整局", () => {
  it("看不到别人的手牌和牌堆", () => { const s = setup(3, { draft: true, m2: true }, seeded(9), 0), v = viewFor(s, 0); expect(v.packs[1].every(c => c === 0)).toBe(true); expect(v.packs[0]).toEqual(s.packs[0]); expect([...v.guestDeck, ...v.staffDeck].every(c => c === 0)).toBe(true); const t = table(2).s; t.players[1].hand = [5, 6]; expect(viewFor(t, 0).players[1].hand).toEqual([0, 0]); expect(viewFor(t, -1).players[1].hand).toEqual([0, 0]); });
  const play = (seed: number, n: number, bits: number, mover: typeof botMove) => {
    const rng = seeded(seed), s: State = setup(n, { m1: !!(bits & 1), m2: !!(bits & 2), m3: !!(bits & 4), m4: !!(bits & 8), m5: !!(bits & 16), day: seed % 2 === 0, promo: seed % 3 === 0, draft: seed % 5 === 0 }, rng);
    for (let i = 0; s.phase !== "over"; i++) {
      if (i > 4000) throw Error("对局没有结束"); const w = waiting(s)[0], m = mover(s, w, rng) ?? safeMove(s, w, rng); if (!m) throw Error("卡住：" + s.phase + JSON.stringify(s.players[w].todo)); apply(s, w, m, rng);
      for (const p of s.players) if (p.money < 0 || p.money > 20 || p.emperor < 0 || p.emperor > 13 || Object.values(p.kitchen).some(x => x < 0)) throw Error("数值越界");
    }
    const all = [...s.guestDeck, ...s.guestDiscard, ...s.queue, ...s.players.flatMap(p => [...p.cafe.map(t => t.id), ...p.keep, ...p.pile])].filter(x => x != null);
    expect(new Set(all).size).toBe(all.length); expect(all).toHaveLength(56 + (bits & 1 ? 29 : 0) + (seed % 3 === 0 ? 2 : 0)); expect(s.round).toBe(7); expect(s.final).toHaveLength(n); expect(s.winners.length).toBeGreaterThan(0);
  };
  it("32 种模块组合都能随便走到终局", () => {
    const wild: typeof botMove = (s, w, rng) => { for (let i = 0; i < 3; i++) { const p = s.players[w]; if (s.phase !== "turn" || p.todo.length) break; const m: Move = [{ type: "GUEST" as const, slot: rng!(5) }, { type: "PASS" as const }, { type: "KEY" as const, item: "S" as const, as: rng!(5) + 1 }][rng!(3)]; try { apply(structuredClone(s), w, m, seeded(1)); return m; } catch { /* 换一种 */ } } return safeMove(s, w, rng); };
    for (let bits = 0; bits < 32; bits++) play(bits + 40, 2 + bits % 3, bits, wild);
  }, 60_000);
  it("电脑能打完基础版和全模块", () => { play(1, 2, 0, botMove); play(2, 4, 31, botMove); }, 30_000);
});
