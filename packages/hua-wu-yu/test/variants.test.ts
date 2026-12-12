import { describe, it, expect } from "vitest";
import { createHW, reduceHW, timeoutHW, viewForHW, votersOf, canSubmit, scoreDouble, scoreParty, scoreTeams, partnerOf, teamOf, VARIANTS, type HWState, type HWCommand, type HWVariant } from "../src/index.ts";

type Payload = HWCommand extends infer T ? (T extends unknown ? Omit<T, "seat" | "seq"> : never) : never;
const act = (s: HWState, seat: number, c: Payload) => reduceHW(s, { ...c, seat, seq: s.seq[seat] + 1 } as HWCommand);
const names = (n: number) => Array.from({ length: n }, (_, i) => "玩家" + (i + 1));
const start = (n: number, variant: HWVariant, seed = 3) => {
  const s = createHW(names(n), { seed, variant });
  s.storyteller = 0;
  return s;
};
const slotOf = (s: HWState, owner: number) => s.table.findIndex((t) => t.owner === owner);

describe("玩法人数", () => {
  it("每种玩法只允许官方人数", () => {
    expect(() => createHW(names(9), { seed: 1 })).toThrow("经典模式不能 9 人玩");
    expect(() => createHW(names(5), { seed: 1, variant: "party" })).toThrow("派对模式不能 5 人玩");
    expect(() => createHW(names(9), { seed: 1, variant: "teams" })).toThrow("组队模式不能 9 人玩");
    for (const v of VARIANTS) for (const n of v.counts) expect(createHW(names(n), { seed: n, variant: v.id }).players.length).toBe(n);
  });
  it("派对、组队每人 4 张手牌；双票 12 人 6 张", () => {
    expect(createHW(names(8), { seed: 1, variant: "party" }).hands.every((h) => h.length === 4)).toBe(true);
    expect(createHW(names(10), { seed: 1, variant: "teams" }).hands.every((h) => h.length === 4)).toBe(true);
    expect(createHW(names(12), { seed: 1, variant: "double" }).hands.every((h) => h.length === 6)).toBe(true);
  });
});

describe("双票", () => {
  const toVote = (n = 4) => {
    let s = start(n, "double");
    s = act(s, 0, { type: "TELL", card: s.hands[0][0], clue: "远方" });
    for (let i = 1; i < n; i++) s = act(s, i, { type: "SUBMIT", cards: s.hands[i].slice(0, n === 3 ? 2 : 1) });
    return s;
  };
  it("必须投两票，可以投同一张，不能投自己的牌", () => {
    const s = toVote();
    const st = slotOf(s, 0);
    expect(() => act(s, 1, { type: "VOTE", slot: st })).toThrow("要投两票");
    expect(() => act(s, 1, { type: "VOTE", slot: st, slot2: slotOf(s, 1) })).toThrow("不能投自己");
    expect(act(s, 1, { type: "VOTE", slot: st, slot2: st }).votes2[1]).toBe(st);
  });
  it("部分投中：说书人 +3，每张投中的票 +3，别人的牌每票 +1", () => {
    let s = toVote();
    const st = slotOf(s, 0);
    s = act(s, 1, { type: "VOTE", slot: st, slot2: st });
    s = act(s, 2, { type: "VOTE", slot: st, slot2: slotOf(s, 3) });
    s = act(s, 3, { type: "VOTE", slot: slotOf(s, 1), slot2: slotOf(s, 2) });
    expect(s.score).toEqual([3, 6 + 1, 3 + 1, 1]);
    expect(s.log[0].kind).toBe("some");
  });
  it("全部票都在说书人牌上：其他人各 +4；一票没中：其他人各 +2", () => {
    const table = [{ card: "a", owner: 0 }, { card: "b", owner: 1 }, { card: "c", owner: 2 }];
    expect(scoreDouble(3, 0, table, [null, 0, 0], [null, 0, 0])).toEqual({ gains: [0, 4, 4], kind: "all" });
    expect(scoreDouble(3, 0, table, [null, 2, 1], [null, 2, 1])).toEqual({ gains: [0, 4, 4], kind: "none" });
  });
});

describe("派对", () => {
  it("说书人只说线索不出牌，所有人交牌、投票，说书人另下陷阱", () => {
    let s = start(6, "party");
    s = act(s, 0, { type: "TELL", clue: "回声" });
    expect(s.storyCard).toBeNull();
    expect(canSubmit(s, 0)).toBe(true);
    for (let i = 0; i < 6; i++) s = act(s, i, { type: "SUBMIT", cards: [s.hands[i][0]] });
    expect(s.phase).toBe("VOTE");
    expect(s.table.length).toBe(6);
    expect(votersOf(s)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(() => act(s, 0, { type: "VOTE", slot: 0 })).toThrow("陷阱");
    expect(viewForHW(s, 1).myTrap).toBeNull();
    s = act(s, 0, { type: "VOTE", slot: 0, slot2: 3 });
    expect(viewForHW(s, 0).myTrap).toBe(3);
    expect(viewForHW(s, 1).myTrap).toBeNull();
  });
  it("计分：投中陷阱 0 分，独自一人投 0 分，其他人得所投牌的票数（可以投自己的牌）", () => {
    const table = Array.from({ length: 6 }, (_, k) => ({ card: "c" + k, owner: k }));
    // 0、1、2 投牌 0；3、4 投牌 1（陷阱）；5 独自投牌 5
    expect(scoreParty(6, table, [0, 0, 0, 1, 1, 5], 1).gains).toEqual([3, 3, 3, 0, 0, 0]);
  });
  it("每轮补满后手牌传给左手边", () => {
    let s = start(6, "party");
    s = act(s, 0, { type: "TELL", clue: "回声" });
    for (let i = 0; i < 6; i++) s = act(s, i, { type: "SUBMIT", cards: [s.hands[i][0]] });
    const kept = s.hands.map((h) => [...h]);
    s = act(s, 0, { type: "VOTE", slot: 0, slot2: 1 });
    for (let i = 1; i < 6; i++) s = act(s, i, { type: "VOTE", slot: 0 });
    for (let i = 0; i < 6; i++) s = act(s, i, { type: "NEXT" });
    expect(s.phase).toBe("TELL");
    for (let i = 0; i < 6; i++) {
      expect(s.hands[i].length).toBe(4);
      for (const c of kept[(i + 5) % 6]) expect(s.hands[i]).toContain(c);
    }
  });
});

describe("组队", () => {
  it("队友坐对面；说书人队友必须交牌，其他队任一人交、另一人投", () => {
    let s = start(8, "teams");
    expect(partnerOf(8, 0)).toBe(4);
    expect(teamOf(8, 5)).toBe(1);
    s = act(s, 0, { type: "TELL", card: s.hands[0][0], clue: "灯塔" });
    expect(() => act(s, 0, { type: "SUBMIT", cards: [s.hands[0][0]] })).toThrow("不用再出牌");
    s = act(s, 4, { type: "SUBMIT", cards: [s.hands[4][0]] });
    s = act(s, 1, { type: "SUBMIT", cards: [s.hands[1][0]] });
    expect(canSubmit(s, 5)).toBe(false);
    expect(() => act(s, 5, { type: "SUBMIT", cards: [s.hands[5][0]] })).toThrow("队友已经交过牌");
    s = act(s, 6, { type: "SUBMIT", cards: [s.hands[6][0]] });
    s = act(s, 3, { type: "SUBMIT", cards: [s.hands[3][0]] });
    expect(s.phase).toBe("VOTE");
    expect(s.table.length).toBe(5);
    expect(votersOf(s)).toEqual([2, 5, 7]);
    expect(() => act(s, 4, { type: "VOTE", slot: 0 })).toThrow("说书人那队");
    expect(() => act(s, 1, { type: "VOTE", slot: 0 })).toThrow("由队友投票");
    expect(() => act(s, 5, { type: "VOTE", slot: slotOf(s, 1) })).toThrow("自己队");
    s = act(s, 5, { type: "VOTE", slot: slotOf(s, 0) });
    s = act(s, 2, { type: "VOTE", slot: slotOf(s, 4) });
    s = act(s, 7, { type: "VOTE", slot: slotOf(s, 1) });
    // 说书人队 +3、骗到 1 票 +1 = 4；第 1 队投中 +3、骗到 1 票 +1 = 4；第 2、3 队 0
    expect(s.score).toEqual([4, 4, 0, 0, 4, 4, 0, 0]);
    for (let i = 0; i < 8; i++) s = act(s, i, { type: "NEXT" });
    expect(s.hands.every((h) => h.length === 4)).toBe(true);
  });
  it("全中、全不中：说书人队 0，其他队各 +2", () => {
    const table = [{ card: "a", owner: 0 }, { card: "b", owner: 4 }, { card: "c", owner: 1 }];
    expect(scoreTeams(4 * 2, 0, table, [null, null, 0, null, null, 0, null, 0], [2, 5, 7]).gains).toEqual([0, 2, 2, 2, 0, 2, 2, 2]);
  });
});

describe("各玩法整局（含超时）", () => {
  for (const v of VARIANTS) {
    for (const n of [v.counts[0], v.counts[v.counts.length - 1]]) {
      it(`${v.name} ${n} 人随机打到终局`, () => {
        let s = createHW(names(n), { seed: n * 7 + v.id.length, variant: v.id, target: 20 });
        let r = 0;
        const rnd = () => ((r = (r * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
        for (let step = 0; step < 4000 && s.phase !== "FINISHED"; step++) {
          if (rnd() < 0.04) { s = timeoutHW(s); continue; }
          if (s.phase === "TELL") s = act(s, s.storyteller, { type: "TELL", card: s.hands[s.storyteller][0], clue: "线索" });
          else if (s.phase === "SUBMIT") {
            const who = s.players.map((_, i) => i).find((i) => canSubmit(s, i));
            if (who === undefined) s = timeoutHW(s);
            else s = act(s, who, { type: "SUBMIT", cards: s.hands[who].slice(0, n === 3 && (v.id === "classic" || v.id === "double") ? 2 : 1) });
          } else if (s.phase === "VOTE") {
            const who = votersOf(s).find((i) => !s.voted[i])!;
            const ok = s.table.map((t, k) => k).filter((k) => v.id === "party" || (s.table[k].owner !== who && !(v.id === "teams" && teamOf(n, s.table[k].owner) === teamOf(n, who))));
            const pick = ok[Math.floor(rnd() * ok.length)];
            s = act(s, who, { type: "VOTE", slot: pick, slot2: ok[Math.floor(rnd() * ok.length)] });
          } else if (s.phase === "REVEAL") s = timeoutHW(s);
        }
        expect(s.phase).toBe("FINISHED");
        if (v.id === "teams") for (let i = 0; i < n; i++) expect(s.score[i]).toBe(s.score[partnerOf(n, i)]);
      });
    }
  }
});
