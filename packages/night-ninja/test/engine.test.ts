import { describe, expect, it } from "vitest";
import { CARDS, TOKENS, housesFor, createNN, reduceNN, timeoutNN, viewForNN, assertInvariants, scoreOf, cardName, houseName, type NNState, type Command } from "../src/index.ts";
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

describe("规则联动", () => {
  it("掘墓人挖到上忍立刻打出：查看→击杀→目标打出还施僧反杀", () => {
    let s = setup(4, [[id("trickster", 2)], [id("monk")], [], [id("shinobi", 5)]], [["lotus", 1], ["crane", 1], ["lotus", 2], ["crane", 2]], 2);
    s.discard = [id("spy", 1), id("shinobi", 2)];
    s = run(s, { type: "DECIDE", actor: 0, cards: [id("trickster", 2)] });
    s = run(s, { type: "CHOOSE", actor: 0, choice: "pick", index: 0 }, { type: "CHOOSE", actor: 0, choice: "now" });
    expect(s.night!.pending!.type).toBe("TARGET");
    s = run(s, { type: "TARGET", actor: 0, target: 1 }, { type: "CHOOSE", actor: 0, choice: "kill" }, { type: "CHOOSE", actor: 1, choice: "monk" });
    expect(s.players[0].alive).toBe(false);
    expect(s.players[1].alive).toBe(true);
    expect(s.stats!.kills[1]).toBe(1);
    assertInvariants(s);
  });
  it("被还施僧反杀的刺客，后面排队的牌失效", () => {
    let s = setup(4, [[id("blind", 1), id("blind", 4)], [id("monk")], [id("blind", 6)], []], undefined, 3);
    s = run(s, { type: "DECIDE", actor: 0, cards: [id("blind", 1), id("blind", 4)] }, { type: "DECIDE", actor: 2, cards: [id("blind", 6)] });
    s = run(s, { type: "TARGET", actor: 0, target: 1 }, { type: "CHOOSE", actor: 1, choice: "monk" });
    expect(s.players[0].alive).toBe(false);
    // 刺客 4 失效，直接轮到 2 号的刺客 6
    expect(s.night!.pending).toMatchObject({ type: "TARGET", seat: 2 });
  });
  it("百变者把首脑持有者的流派换掉，首脑按换后的流派获胜", () => {
    let s = setup(4, [[id("trickster", 1)], [id("mastermind")], [], [id("shinobi", 1)]], [["lotus", 1], ["crane", 1], ["lotus", 2], ["crane", 2]], 2);
    s = run(s, { type: "DECIDE", actor: 0, cards: [id("trickster", 1)] }, { type: "TARGET", actor: 0, target: 1, target2: 2 }, { type: "CHOOSE", actor: 0, choice: "swap" });
    s = run(s, { type: "DECIDE", actor: 3, cards: [] });
    expect(s.result!.mastermind).toBe(1);
    expect(s.result!.winner).toBe("lotus");
  });
  it("灵魂商贩交换后双方枚数不变、总分守恒", () => {
    let s = setup(4, [[id("trickster", 4)], [], [], [id("blind", 1)]], undefined, 2);
    s.players[0].tokens = [s.bag.pop()!];
    s.players[1].tokens = [s.bag.pop()!, s.bag.pop()!];
    const total = scoreOf(s.players[0]) + scoreOf(s.players[1]);
    s = run(s, { type: "DECIDE", actor: 0, cards: [id("trickster", 4)] }, { type: "TARGET", actor: 0, target: 1 }, { type: "CHOOSE", actor: 0, choice: "token" }, { type: "CHOOSE", actor: 0, choice: "swap", give: 0, take: 1 });
    expect(s.players[0].tokens.length).toBe(1);
    expect(s.players[1].tokens.length).toBe(2);
    expect(scoreOf(s.players[0]) + scoreOf(s.players[1])).toBe(total);
    assertInvariants(s);
  });
  it("裁判击杀不给反应机会；窃贼没人比自己多时只公开", () => {
    let s = setup(4, [[id("trickster", 5)], [id("martyr")], [id("trickster", 6)], []], undefined, 2);
    s = run(s, { type: "DECIDE", actor: 0, cards: [id("trickster", 5)] }, { type: "DECIDE", actor: 2, cards: [id("trickster", 6)] });
    expect(s.players[0].revealed).toBe(true);
    expect(s.night!.pending).toMatchObject({ type: "TARGET", seat: 2 });
    s = reduceNN(s, { type: "TARGET", actor: 2, target: 1 });
    expect(s.players[1].alive).toBe(false);
    expect(s.players[1].hand).toContain(id("martyr"));
  });
});

describe("随机乱打压力测试", () => {
  /** 每一步随机挑一个合法操作（包括放弃、不亮、不反应等），检查不变量和隐私 */
  function candidates(s: NNState): Command[] {
    const out: Command[] = [];
    const n = s.players.length;
    if (s.phase === "DRAFT") s.draft!.offers.forEach((o, a) => s.draft!.picked[a] === null && o.forEach((card) => out.push({ type: "DRAFT_PICK", actor: a, card })));
    if (s.phase === "ROUND_END") s.ack.forEach((k, a) => !k && out.push({ type: "ACK", actor: a }));
    const nt = s.night;
    if (s.phase === "NIGHT" && nt) {
      const pd = nt.pending;
      if (!pd) nt.decided.forEach((d, a) => {
        if (d !== null) return;
        const cs = s.players[a].hand.filter((c) => CARDS[c].kind === ["spy", "mystic", "trickster", "blind", "shinobi"][nt.stage]);
        out.push({ type: "DECIDE", actor: a, cards: [] }, { type: "DECIDE", actor: a, cards: cs });
      });
      else {
        const a = pd.seat;
        for (let t = 0; t < n; t++) for (let u = 0; u < n; u++) out.push({ type: "TARGET", actor: a, target: t, target2: u });
        for (const choice of ["forfeit", "swap", "keep", "reveal", "house", "token", "pick", "now", "kill", "spare", "monk", "martyr", "none"])
          for (let i = 0; i < 3; i++) out.push({ type: "CHOOSE", actor: a, choice, index: i % 2, give: i % 2, take: i });
      }
    }
    return out;
  }
  it("200 局随机操作：不卡死、牌不重复、标记守恒、别人看不到你的手牌", () => {
    let finished = 0;
    for (let g = 0; g < 200; g++) {
      const n = 4 + (g % 8);
      let s = createNN(NAMES(n), { seed: 1000 + g });
      const rng = { rng: g * 7919 };
      for (let step = 0; step < 4000 && s.phase !== "FINISHED"; step++) {
        const c = candidates(s);
        let moved = false;
        for (let tries = 0; tries < 40 && !moved; tries++) {
          const cmd = c[Math.floor(((rng.rng = (rng.rng * 1103515245 + 12345) >>> 0) / 4294967296) * c.length)];
          try {
            s = reduceNN(s, cmd);
            moved = true;
          } catch {}
        }
        if (!moved) s = timeoutNN(s);
        assertInvariants(s);
        if (step % 7 === 0) {
          const v = viewForNN(s, 0);
          const others = s.players.slice(1).flatMap((p) => p.hand);
          expect(v.hand.some((c) => others.includes(c))).toBe(false);
          expect(JSON.stringify(v.players)).not.toMatch(/"hand"/);
        }
      }
      if (s.phase === "FINISHED") finished++;
    }
    expect(finished).toBe(200);
  }, 120_000);
});

describe("演出事件（公开记录附带的结构化内容）", () => {
  it("跟文字说的一致，不把偷看到的内容带给别人", () => {
    for (let g = 0; g < 40; g++) {
      let s = createNN(NAMES(4 + (g % 8)), { seed: 500 + g });
      for (let step = 0; step < 600 && s.phase !== "FINISHED"; step++) {
        let moved = false;
        for (let i = 0; i < s.players.length && !moved; i++) { const c = botMove(s, i); if (c) { s = reduceNN(s, c); moved = true; } }
        if (!moved) s = timeoutNN(s);
      }
      for (const l of s.log) {
        const e = l.ev;
        if (!e) continue;
        const said = (i: number) => l.text.includes(`${i + 1}号 `);
        if ("seat" in e) expect(said(e.seat)).toBe(true);
        if ("to" in e) for (const t of [e.to].flat()) expect(said(t)).toBe(true);
        if (e.t === "reveal") expect(l.text).toContain(houseName(e.house));
        if (e.t === "play") expect(l.text).toContain(cardName(e.card));
        if (e.t === "look" || e.t === "dig") expect(JSON.stringify(e)).not.toMatch(/house"?:|got|value/);
      }
      const v = viewForNN(s, 0);
      expect(v.logTotal).toBe(s.log.length);
      expect(v.noteTotal).toBe(s.players[0].notes.length);
      expect(v.log.at(-1)).toEqual(s.log.at(-1));
    }
  });
});
