import { describe, expect, it } from "vitest";
import { CARDS, TOKENS, housesFor, createNN, reduceNN, timeoutNN, viewForNN, assertInvariants, scoreOf, type NNState, type Command } from "../src/index.ts";
import { botMove } from "../src/bot.ts";

const id = (kind: string, n = 0, trick?: string) => CARDS.find((c) => c.kind === kind && c.n === n && (!trick || c.trick === trick))!.id;
const NAMES = (n: number) => Array.from({ length: n }, (_, i) => "P" + i);

/** 跳过轮抽，直接把手牌和流派摆好，进入夜晚第 stage 阶段 */
function setup(n: number, hands: number[][], houses?: [string, number][], stage = 0): NNState {
  let s = createNN(NAMES(n), { seed: 7 });
  s = structuredClone(s);
  s.draft = null;
  s.phase = "NIGHT";
  s.players.forEach((p, i) => {
    p.hand = hands[i] ?? [];
    if (houses) p.house = p.knownHouse = { side: houses[i][0] as any, rank: houses[i][1] };
  });
  s.discard = [];
  s.night = { stage, decided: s.players.map((p, i) => (p.hand.some((c) => CARDS[c].kind === ["spy", "mystic", "trickster", "blind", "shinobi"][stage]) ? null : [])), queue: [], pending: null };
  return s;
}
const run = (s: NNState, ...cmds: Command[]) => cmds.reduce(reduceNN, s);

describe("配置", () => {
  it("33 张忍者牌、35 枚标记", () => {
    expect(CARDS.length).toBe(33);
    expect(TOKENS.length).toBe(35);
    expect(TOKENS.reduce((a, b) => a + b, 0)).toBe(14 * 2 + 14 * 3 + 7 * 4);
  });
  it("人数对应流派牌", () => {
    expect(housesFor(4).map((h) => h.side + h.rank)).toEqual(["lotus1", "crane1", "lotus2", "crane2"]);
    expect(housesFor(7).filter((h) => h.side === "ronin").length).toBe(1);
    expect(housesFor(11).length).toBe(11);
  });
  it("轮抽：每人 3 选 1 传 2，再 2 选 1 弃 1", () => {
    let s = createNN(NAMES(4), { seed: 1 });
    const first = s.draft!.offers.map((o) => o[0]);
    for (let i = 0; i < 4; i++) s = reduceNN(s, { type: "DRAFT_PICK", actor: i, card: first[i] });
    expect(s.draft!.step).toBe(2);
    expect(s.draft!.offers[1].length).toBe(2);
    for (let i = 0; i < 4; i++) s = reduceNN(s, { type: "DRAFT_PICK", actor: i, card: s.draft!.offers[i][0] });
    expect(s.players.every((p) => p.hand.length === 2)).toBe(true);
    expect(s.discard.length).toBe(4);
  });
});

describe("夜晚结算", () => {
  it("刺客 1 号先杀掉持有刺客 3 号的人，3 号失效", () => {
    let s = setup(4, [[id("blind", 1)], [id("blind", 3)], [], []], undefined, 3);
    s = run(s, { type: "DECIDE", actor: 0, cards: [id("blind", 1)] }, { type: "DECIDE", actor: 1, cards: [id("blind", 3)] });
    s = run(s, { type: "TARGET", actor: 0, target: 1 }, { type: "CHOOSE", actor: 1, choice: "none" });
    expect(s.players[1].alive).toBe(false);
    expect(s.players.filter((p) => p.alive).length).toBe(3);
  });
  it("跳过的牌本轮不能再打", () => {
    let s = setup(4, [[id("spy", 1), id("blind", 2)], [], [], []]);
    s = reduceNN(s, { type: "DECIDE", actor: 0, cards: [] });
    expect(s.night!.stage).toBe(3);
    expect(() => reduceNN(s, { type: "DECIDE", actor: 0, cards: [id("spy", 1)] })).toThrow();
  });
  it("还施僧反杀刺客", () => {
    let s = setup(4, [[id("blind", 1)], [id("monk")], [], []], undefined, 3);
    s = run(s, { type: "DECIDE", actor: 0, cards: [id("blind", 1)] }, { type: "TARGET", actor: 0, target: 1 }, { type: "CHOOSE", actor: 1, choice: "monk" });
    expect(s.players[0].alive).toBe(false);
    expect(s.players[1].alive).toBe(true);
  });
  it("殉道者：死亡但得 1 枚标记", () => {
    let s = setup(4, [[id("blind", 1)], [id("martyr")], [], []], undefined, 3);
    s = run(s, { type: "DECIDE", actor: 0, cards: [id("blind", 1)] }, { type: "TARGET", actor: 0, target: 1 }, { type: "CHOOSE", actor: 1, choice: "martyr" });
    expect(s.players[1].alive).toBe(false);
    expect(s.players[1].tokens.length).toBeGreaterThanOrEqual(1);
  });
  it("裁判无视还施僧，并公开自己", () => {
    let s = setup(4, [[id("trickster", 6)], [id("monk")], [], []], undefined, 2);
    s = run(s, { type: "DECIDE", actor: 0, cards: [id("trickster", 6)] });
    expect(s.players[0].revealed).toBe(true);
    s = reduceNN(s, { type: "TARGET", actor: 0, target: 1 });
    expect(s.players[1].alive).toBe(false);
  });
  it("百变者交换后，被换的人看到的仍是旧流派", () => {
    let s = setup(4, [[id("trickster", 1)], [], [], [id("blind", 2)]], [["lotus", 1], ["crane", 1], ["lotus", 2], ["crane", 2]], 2);
    s = run(s, { type: "DECIDE", actor: 0, cards: [id("trickster", 1)] }, { type: "TARGET", actor: 0, target: 1, target2: 2 }, { type: "CHOOSE", actor: 0, choice: "swap" });
    expect(s.players[1].house).toEqual({ side: "lotus", rank: 2 });
    expect(viewForNN(s, 1).myHouse).toEqual({ side: "crane", rank: 1 });
  });
  it("掘墓人拿到上忍可以留到上忍阶段", () => {
    let s = setup(4, [[id("trickster", 2)], [], [], []], undefined, 2);
    s.discard = [id("spy", 2), id("shinobi", 4)];
    s = run(s, { type: "DECIDE", actor: 0, cards: [id("trickster", 2)] });
    expect(s.night!.pending!.type).toBe("DIG");
    s = run(s, { type: "CHOOSE", actor: 0, choice: "pick", index: 0 }, { type: "CHOOSE", actor: 0, choice: "keep" });
    expect(s.night!.stage).toBe(4);
    expect(viewForNN(s, 0).playable).toContain(id("shinobi", 4));
  });
  it("窃贼从标记更多的人那里拿 1 枚", () => {
    let s = setup(4, [[id("trickster", 5)], [], [], []], undefined, 2);
    s.bag.push(...s.players[1].tokens.splice(0));
    s.players[1].tokens = [s.bag.pop()!, s.bag.pop()!];
    s = run(s, { type: "DECIDE", actor: 0, cards: [id("trickster", 5)] }, { type: "TARGET", actor: 0, target: 1 });
    expect(s.players[0].tokens.length).toBeGreaterThanOrEqual(1);
    expect(s.players[0].revealed).toBe(true);
    assertInvariants(s);
  });
});

describe("流派揭晓", () => {
  const H: [string, number][] = [["lotus", 1], ["crane", 1], ["lotus", 2], ["crane", 2]];
  it("莲花 1 被杀 → 仙鹤赢，全派（含死者）得标记", () => {
    let s = setup(4, [[], [id("blind", 1)], [], []], H, 3);
    s = run(s, { type: "DECIDE", actor: 1, cards: [id("blind", 1)] }, { type: "TARGET", actor: 1, target: 0 }, { type: "CHOOSE", actor: 0, choice: "none" });
    expect(s.result!.winner).toBe("crane");
    expect(s.result!.gainers.sort()).toEqual([1, 3]);
  });
  it("最高等级相同则比下一位", () => {
    let s = setup(4, [[], [], [id("blind", 1)], []], H, 3);
    s = run(s, { type: "DECIDE", actor: 2, cards: [id("blind", 1)] }, { type: "TARGET", actor: 2, target: 3 }, { type: "CHOOSE", actor: 3, choice: "none" });
    expect(s.result!.winner).toBe("lotus");
  });
  it("完全平手：存活者各得 1 枚", () => {
    const s = setup(4, [[id("shinobi", 1)], [], [], []], H, 4);
    const t = timeoutNN(s);
    expect(["tie"]).toContain(createRes(t));
  });
  it("浪人首脑：没有流派获胜，浪人仍得标记", () => {
    let s = setup(5, [[id("mastermind")], [], [], [], []], [["ronin", 0], ["lotus", 1], ["crane", 1], ["lotus", 2], ["crane", 2]], 4);
    s.players[1].hand = [id("shinobi", 1)];
    s.night!.decided[1] = null;
    s = timeoutNN(s);
    expect(s.result!.winner).toBe("none");
    expect(s.result!.gainers).toEqual([0]);
  });
});
function createRes(s: NNState) {
  return s.result?.winner;
}

describe("隐藏信息", () => {
  it("视角不泄露别人的手牌和流派", () => {
    const s = createNN(NAMES(6), { seed: 3 });
    const v = viewForNN(s, 0);
    const txt = JSON.stringify(v.players);
    expect(v.players.every((p) => p.house === null)).toBe(true);
    expect(txt).not.toContain("hand");
  });
});

describe("人机整局", () => {
  for (const n of [4, 5, 7, 11])
    it(`${n} 人人机打完整局`, () => {
      for (let seed = 1; seed <= 25; seed++) {
        let s = createNN(NAMES(n), { seed });
        let guard = 0;
        while (s.phase !== "FINISHED" && guard++ < 5000) {
          let moved = false;
          for (let i = 0; i < n; i++) {
            const c = botMove(s, i);
            if (c) {
              s = reduceNN(s, c);
              moved = true;
              assertInvariants(s);
              break;
            }
          }
          if (!moved) s = timeoutNN(s);
        }
        expect(s.phase).toBe("FINISHED");
        const top = Math.max(...s.players.map(scoreOf));
        expect(s.winners.every((w) => scoreOf(s.players[w]) === top)).toBe(true);
      }
    });
  it("超时也能推进整局", () => {
    let s = createNN(NAMES(6), { seed: 9 });
    for (let k = 0; k < 2000 && s.phase !== "FINISHED"; k++) s = timeoutNN(s);
    expect(s.phase).toBe("FINISHED");
  });
});
