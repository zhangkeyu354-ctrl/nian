import { describe, expect, it } from "vitest";
import { BASE_COUNTS, FIXED, buildCards, createHD, reduceHD, timeoutHD, viewForHD, assertInvariants, culpritHolder, kindOf, type HDState, type Kind, type Command } from "../src/index.ts";
import { botMove } from "../src/bot.ts";

const NAMES = (n: number) => Array.from({ length: n }, (_, i) => "P" + i);
const run = (s: HDState, ...cmds: Command[]) => cmds.reduce(reduceHD, s);

/** 摆好手牌（按牌种），跳过第一发现者 */
function setup(hands: Kind[][], opts: { boy?: boolean; target?: number } = {}): HDState {
  const s = structuredClone(createHD(NAMES(hands.length), { seed: 3, ...opts }));
  const pool = s.cards.map((c) => c.id);
  const take = (k: Kind) => pool.splice(pool.findIndex((id) => s.cards[id].kind === k), 1)[0];
  s.players.forEach((p, i) => (p.hand = hands[i].map(take)));
  // 把剩下的牌放到出牌区，保持守恒
  const firstAt = pool.findIndex((id) => s.cards[id].kind === "first");
  s.table = [{ seat: 0, card: pool.splice(firstAt, 1)[0] }];
  const extra = hands.length * 4 - hands.flat().length - 1;
  s.table.push(...pool.slice(0, extra).map((card) => ({ seat: 0, card })));
  s.plays = 1;
  s.turn = 0;
  s.players.forEach((p) => (p.notes = []));
  return s;
}
const card = (s: HDState, seat: number, k: Kind) => s.players[seat].hand.find((c) => kindOf(s, c) === k)!;

describe("配置", () => {
  it("中文版 32 张；少年替换 1 张目击者", () => {
    expect(Object.values(BASE_COUNTS).reduce((a, b) => a + b, 0)).toBe(32);
    const b = buildCards(true);
    expect(b.length).toBe(32);
    expect(b.filter((c) => c.kind === "witness").length).toBe(2);
    expect(b.filter((c) => c.kind === "boy").length).toBe(1);
  });
  for (const n of [3, 4, 5, 6, 7, 8])
    it(`${n} 人：每人 4 张，固定牌都在`, () => {
      for (let seed = 1; seed < 30; seed++) {
        const s = createHD(NAMES(n), { seed });
        assertInvariants(s);
        const kinds = s.players.flatMap((p) => p.hand.map((c) => kindOf(s, c)));
        expect(kinds.length).toBe(n * 4);
        for (const [k, cnt] of Object.entries(FIXED[n] ?? {})) expect(kinds.filter((x) => x === k).length).toBeGreaterThanOrEqual(cnt);
        expect(kinds.filter((x) => x === "first").length).toBe(1);
        expect(kinds.filter((x) => x === "culprit").length).toBe(1);
        expect(s.turn).toBe(s.firstSeat);
      }
    });
  it("第一张只能是第一发现者", () => {
    const s = createHD(NAMES(4), { seed: 5 });
    const other = s.players[s.turn].hand.find((c) => kindOf(s, c) !== "first")!;
    expect(() => reduceHD(s, { type: "PLAY", actor: s.turn, card: other })).toThrow();
    const f = s.players[s.turn].hand.find((c) => kindOf(s, c) === "first")!;
    expect(reduceHD(s, { type: "PLAY", actor: s.turn, card: f }).turn).toBe((s.turn + 1) % 4);
  });
  it("少年开局与犯人互相确认", () => {
    const s = createHD(NAMES(5), { seed: 9, boy: true });
    const boy = s.players.findIndex((p) => p.hand.some((c) => kindOf(s, c) === "boy"));
    const cul = culpritHolder(s);
    expect(boy).toBeGreaterThanOrEqual(0);
    if (boy !== cul) {
      expect(s.players[boy].notes[0].text).toContain(s.players[cul].name);
      expect(s.players[cul].notes[0].text).toContain(s.players[boy].name);
    }
  });
});

describe("牌效", () => {
  it("侦探：手牌 4 张不能用；3 张以下说中则侦探 2 分、其余 1 分", () => {
    let s = setup([["detective", "normal", "witness"], ["culprit", "trade", "rumor", "rumor"], ["trade", "trade", "trade", "trade"]]);
    s = run(s, { type: "PLAY", actor: 0, card: card(s, 0, "detective") }, { type: "TARGET", actor: 0, target: 1 });
    expect(s.phase).toBe("ROUND_END");
    expect(s.result!.outcome).toBe("detective");
    expect(s.players.map((p) => p.score)).toEqual([2, 0, 1]);
  });
  it("侦探：手里 4 张时不能打（有别的牌）；全是侦探则无效打出", () => {
    let s = setup([["detective", "normal", "normal", "witness"], ["culprit"], ["trade"]]);
    expect(() => reduceHD(s, { type: "PLAY", actor: 0, card: card(s, 0, "detective") })).toThrow();
    s = setup([["detective", "detective", "detective", "culprit"], ["trade"], ["trade"]]);
    s = reduceHD(s, { type: "PLAY", actor: 0, card: card(s, 0, "detective") });
    expect(s.pending).toBeNull();
    expect(s.table.at(-1)!.note).toBe("无效");
    expect(s.turn).toBe(1);
  });
  it("不在场证明：犯人拿着它可以否认", () => {
    let s = setup([["detective", "normal"], ["culprit", "alibi"], ["trade"]]);
    s = run(s, { type: "PLAY", actor: 0, card: card(s, 0, "detective") }, { type: "TARGET", actor: 0, target: 1 });
    expect(s.phase).toBe("PLAY");
    expect(s.turn).toBe(1);
  });
  it("犯人只能最后一张打出：犯人和共犯各 2 分", () => {
    let s = setup([["culprit", "normal"], ["accomplice", "normal"], ["trade", "trade"]]);
    expect(() => reduceHD(s, { type: "PLAY", actor: 0, card: card(s, 0, "culprit") })).toThrow();
    s = run(s, { type: "PLAY", actor: 0, card: card(s, 0, "normal") }, { type: "PLAY", actor: 1, card: card(s, 1, "accomplice") });
    expect(s.players[1].accomplice).toBe(true);
    s = run(s, { type: "PLAY", actor: 2, card: card(s, 2, "trade") });
    s = run(s, { type: "TARGET", actor: 2, target: 1 }, { type: "PICK", actor: 2, card: card(s, 2, "trade") }, { type: "PICK", actor: 1, card: card(s, 1, "normal") });
    s = run(s, { type: "PLAY", actor: 0, card: card(s, 0, "culprit") });
    expect(s.result!.outcome).toBe("culprit");
    expect(s.players.map((p) => p.score)).toEqual([2, 2, 0]);
  });
  it("神犬：被咬者自选弃牌；不是犯人则神犬交给他；是犯人则神犬 3 分", () => {
    let s = setup([["dog", "normal"], ["culprit", "alibi", "normal"], ["trade", "trade"]]);
    s = run(s, { type: "PLAY", actor: 0, card: card(s, 0, "dog") }, { type: "TARGET", actor: 0, target: 1 });
    expect(s.pending!.type).toBe("DOG_DISCARD");
    s = reduceHD(s, { type: "PICK", actor: 1, card: card(s, 1, "normal") });
    expect(s.players[1].hand.map((c) => kindOf(s, c)).sort()).toEqual(["alibi", "culprit", "dog"]);
    assertInvariants(s);
    s = setup([["dog", "normal"], ["culprit", "alibi"], ["trade", "trade"]]);
    s = run(s, { type: "PLAY", actor: 0, card: card(s, 0, "dog") }, { type: "TARGET", actor: 0, target: 1 }, { type: "PICK", actor: 1, card: card(s, 1, "culprit") });
    expect(s.result!.outcome).toBe("dog");
    expect(s.players.map((p) => p.score)).toEqual([3, 0, 1]);
  });
  it("共犯玩家抓到犯人：共犯优先，无人立功", () => {
    let s = setup([["accomplice", "detective", "normal"], ["culprit", "normal"], ["trade", "alibi"]]);
    s = run(s, { type: "PLAY", actor: 0, card: card(s, 0, "accomplice") }, { type: "PLAY", actor: 1, card: card(s, 1, "normal") }, { type: "PLAY", actor: 2, card: card(s, 2, "alibi") });
    s = run(s, { type: "PLAY", actor: 0, card: card(s, 0, "detective") }, { type: "TARGET", actor: 0, target: 1 });
    expect(s.result!.winners).toEqual([]);
    expect(s.players.map((p) => p.score)).toEqual([0, 0, 1]);
  });
  it("情报交换：同时传给左手边，空手者只收不传", () => {
    let s = setup([["info", "culprit"], ["normal", "alibi"], []]);
    s = reduceHD(s, { type: "PLAY", actor: 0, card: card(s, 0, "info") });
    expect(s.pending!.type).toBe("INFO");
    s = run(s, { type: "PICK", actor: 0, card: card(s, 0, "culprit") }, { type: "PICK", actor: 1, card: card(s, 1, "alibi") });
    expect(s.players[1].hand.map((c) => kindOf(s, c)).sort()).toEqual(["culprit", "normal"]);
    expect(s.players[2].hand.map((c) => kindOf(s, c))).toEqual(["alibi"]);
    expect(s.players[0].hand).toEqual([]);
    expect(s.turn).toBe(1);
  });
  it("谣言：每人从右手边随机抽一张", () => {
    let s = setup([["rumor", "normal"], ["culprit"], ["alibi", "trade"]]);
    s = reduceHD(s, { type: "PLAY", actor: 0, card: card(s, 0, "rumor") });
    expect(s.players.map((p) => p.hand.length)).toEqual([1, 1, 2]);
    expect(s.players[2].hand.some((c) => kindOf(s, c) === "culprit")).toBe(true);
    assertInvariants(s);
  });
  it("目击者：只有自己看到", () => {
    let s = setup([["witness", "normal"], ["culprit", "alibi"], ["trade"]]);
    s = run(s, { type: "PLAY", actor: 0, card: card(s, 0, "witness") }, { type: "TARGET", actor: 0, target: 1 });
    expect(viewForHD(s, 0).notes.at(-1)!.text).toContain("犯人");
    expect(viewForHD(s, 2).notes).toEqual([]);
  });
  it("看不到别人的手牌", () => {
    const s = createHD(NAMES(5), { seed: 2 });
    const v = JSON.stringify(viewForHD(s, 0));
    for (const c of s.players[1].hand) expect(v.includes(`"id":${c},`)).toBe(false);
  });
});

describe("整局", () => {
  for (const n of [3, 4, 5, 6, 7, 8])
    it(`${n} 人人机打到结束`, () => {
      for (let seed = 1; seed <= (n >= 7 ? 8 : 15); seed++) {
        let s = createHD(NAMES(n), { seed, boy: seed % 2 === 0 });
        for (let step = 0; step < 5000 && s.phase !== "FINISHED"; step++) {
          let moved = false;
          for (let i = 0; i < n && !moved; i++) {
            const c = botMove(s, i);
            if (c) {
              s = reduceHD(s, c);
              moved = true;
            }
          }
          if (!moved) s = timeoutHD(s);
          assertInvariants(s);
        }
        expect(s.phase).toBe("FINISHED");
        expect(s.winners.length).toBeGreaterThan(0);
        expect(Math.max(...s.players.map((p) => p.score))).toBeGreaterThanOrEqual(s.target);
      }
    }, 60_000);
  it("只打一局", () => {
    let s = createHD(NAMES(4), { seed: 4, target: 0 });
    for (let i = 0; i < 500 && s.phase === "PLAY"; i++) s = timeoutHD(s);
    expect(s.phase).toBe("FINISHED");
  });
});
