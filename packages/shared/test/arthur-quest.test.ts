import { describe, it, expect } from "vitest";
import {
  applyQuest as play,
  createQuest as create,
  viewQuest as see,
  QUEST_ROLE,
  QUEST_SIZES,
  type QuestState,
} from "../src/arthur/quest.ts";
const names = (n: number) =>
  Array.from({ length: n }, (_, i) => "玩家" + (i + 1));
const setup = (n: number, hunter = false) =>
  create(names(n), { preset: hunter ? "hunter" : "standard" }, () => 0.9999);
const ids = (s: QuestState) => s.players.map((_, i) => i);
const seat = (s: QuestState, r: QuestState["roles"][number]) =>
  s.roles.indexOf(r);
const ack = (s: QuestState) =>
  ids(s).reduce((p, i) => play(p, i, { type: "NEXT" }), s);
function trip(s: QuestState, fail: boolean, magic?: number) {
  const g = see(s, s.leader),
    m = seat(s, "morgan"),
    team = [m, ...ids(s).filter((i) => i !== m)].slice(0, g.size);
  s = play(s, s.leader, { type: "PROPOSE", team, magic: magic ?? m });
  for (const i of team) {
    const v = see(s, i);
    s = play(s, i, {
      type: "MISSION",
      fail: (fail && i === m) || !v.quest!.canSucceed,
    });
  }
  expect(s.phase).toBe("missionResult");
  return s;
}
function transfer(s: QuestState) {
  let v = see(s, s.leader);
  const [leader, holder] = v.eligible;
  s = play(s, s.leader, {
    type: "HANDOFF",
    leader,
    ...(v.quest!.amuletDue ? { amulet: holder } : {}),
  });
  if (s.phase === "amulet") {
    v = see(s, s.amuletHolder!);
    s = play(s, s.amuletHolder!, { type: "INSPECT", target: v.eligible[0] });
  }
  return s;
}
function untilFinal(n: number, hunter = false) {
  let s = setup(n, hunter);
  for (let i = 0; i < (n === 4 ? 2 : 3); i++) {
    s = ack(trip(s, true));
    if (s.phase === "handoff") s = transfer(s);
  }
  return s;
}
const isEvil = (s: QuestState, i: number) => see(s, i).private.side === "evil";
function accuse(s: QuestState, perfect: boolean) {
  const evil = ids(s).filter((i) => isEvil(s, i));
  const good = ids(s).filter((i) => !isEvil(s, i));
  let j = 0;
  for (const i of ids(s)) {
    const picks = isEvil(s, i)
      ? ids(s)
          .filter((x) => x !== i)
          .slice(0, 2)
      : [evil[j % evil.length], evil[(j + 1) % evil.length]];
    if (!isEvil(s, i)) {
      j += 2;
      if (!perfect && i === good[0]) picks[0] = good[1];
    }
    s = play(s, i, { type: "ACCUSE", targets: picks });
  }
  return s;
}
describe("Quest 标准零售版", () => {
  it("4 人两面来自标准版说明书，不混用导演版任务", () => {
    for (const [board, expected] of [
      ["A", [2, 3, 3, 2]],
      ["B", [2, 3, 2, 3]],
    ] as const) {
      const s = create(names(4), { fourBoard: board });
      expect(
        [1, 2, 3, 4].map((m) => see({ ...s, mission: m }, 0).size),
      ).toEqual(expected);
    }
  });
  it("拒绝超人数、空名字、未核实的设置和猎杀人数", () => {
    expect(() => create(names(3))).toThrow();
    expect(() => create(names(11))).toThrow();
    expect(() => create(["", "a", "b", "c"])).toThrow();
    expect(() => create(names(4), { preset: "hunter" })).toThrow();
    expect(() => create(names(6), { preset: "director" } as never)).toThrow();
  });
  it.each([4, 5, 6, 7, 8, 9, 10])(
    "%i 人标准局从派队到三胜，投票不公开身份",
    (n) => {
      let s = setup(n);
      expect(s.roles).toHaveLength(n);
      expect(ids(s).filter((i) => isEvil(s, i))).toHaveLength(
        n <= 5 ? 2 : n === 10 ? 4 : 3,
      );
      for (let row = 0; row < 3; row++) {
        expect(see(s, 0).size).toBe(QUEST_SIZES[n][row]);
        s = ack(trip(s, false));
        if (row !== 2) {
          expect(s.phase).toBe("handoff");
          s = transfer(s);
        }
      }
      expect(s).toMatchObject({ phase: "finished", winner: "good" });
      for (const i of ids(s)) {
        const v = see(s, i);
        expect(v.missions.map((m) => m.fails)).toEqual([0, 0, 0]);
        expect(v.roles).toHaveLength(n);
        expect(v.votesHistory).toEqual([]);
      }
    },
  );
  it.each([4, 5, 6, 7, 8, 9, 10])(
    "%i 人最后机会：同时提交、只以正义方指向的并集判定",
    (n) => {
      let s = untilFinal(n);
      expect(s.phase).toBe("final-discussion");
      expect(s.missions.length).toBe(n === 4 ? 2 : 3);
      s = ack(s);
      expect(s.phase).toBe("accuse");
      const one = play(s, 0, { type: "ACCUSE", targets: [1, 2] });
      expect(see(one, 1).quest!.arrows).toBeUndefined();
      expect(see(one, 1).submitted).toEqual([0]);
      expect(see(one, 1).roles).toBeUndefined();
      expect(() => play(one, 0, { type: "ACCUSE", targets: [1, 2] })).toThrow();
      s = accuse(s, true);
      while (s.phase === "adjust") {
        const i = ids(s).find((i) => see(s, i).quest!.adjustRole)!;
        s = play(s, i, { type: "ADJUST" });
      }
      expect(s.winner).toBe("good");
    },
  );
  it("首领随机与洗牌入口；视图返回的列表不能写穿", () => {
    let calls = 0;
    const s = create(names(5), {}, () => {
      calls++;
      return 0.41;
    });
    expect(calls).toBe(5);
    expect(s.leader).toBe(2);
    let v = see(s, 1);
    v.players[0].name = "改";
    v.quest!.veterans.length = 0;
    expect(s.players[0].name).toBe("玩家1");
    expect(s.veterans).toEqual([2]);
    expect(() => see(s, -1)).toThrow();
  });
  it("四五人王储看不到摩根，摩根单向知道王储", () => {
    const s = setup(4),
      m = seat(s, "morgan"),
      sc = seat(s, "scion");
    expect(see(s, m).private.knowledge).toEqual([{ seat: sc, label: "王储" }]);
    expect(see(s, sc).private.knowledge).toEqual([]);
  });
  it("幻形妖不被看见也不看同伴；公开数据不能推断手里交了什么", () => {
    let s = setup(6),
      m = seat(s, "morgan"),
      c = seat(s, "changeling"),
      b = seat(s, "minion");
    expect(see(s, c).private.knowledge).toEqual([]);
    expect(see(s, m).private.knowledge.map((x) => x.seat)).toEqual([b]);
    s = play(s, s.leader, { type: "PROPOSE", team: [m, b], magic: m });
    expect(s.phase).toBe("mission");
    expect(() => play(s, m, { type: "VOTE", approve: true })).toThrow();
    const a = play(s, m, { type: "MISSION", fail: false }),
      f = play(s, m, { type: "MISSION", fail: true });
    expect(see(a, c)).toEqual(see(f, c));
    const ea = play(a, b, { type: "MISSION", fail: true }),
      ef = play(f, b, { type: "MISSION", fail: false });
    expect(see(ea, c)).toEqual(see(ef, c));
    expect(ea.cards).toEqual(Array(6).fill(null));
  });
  it("德语授权规则第 5 页：魔法只能给本次队员；领袖参队时可给自己", () => {
    const s = setup(5),
      rest = ids(s).filter((i) => i !== s.leader);
    expect(() =>
      play(s, s.leader, {
        type: "PROPOSE",
        team: rest.slice(0, 2),
        magic: s.leader,
      }),
    ).toThrow("本次任务");
    expect(() =>
      play(s, s.leader, {
        type: "PROPOSE",
        team: [s.leader, rest[0]],
        magic: rest[1],
      }),
    ).toThrow("本次任务");
    expect(
      play(s, s.leader, {
        type: "PROPOSE",
        team: [s.leader, rest[0]],
        magic: s.leader,
      }).magic,
    ).toBe(s.leader);
  });
  it("只有领袖派队、不能重选同一人；持魔法的非摩根邪恶也必须出成功", () => {
    let s = setup(5),
      m = seat(s, "morgan"),
      sc = seat(s, "scion");
    expect(() =>
      play(s, (s.leader + 1) % 5, { type: "PROPOSE", team: [m, sc], magic: m }),
    ).toThrow();
    expect(() =>
      play(s, s.leader, { type: "PROPOSE", team: [m, m], magic: m }),
    ).toThrow();
    s = play(s, s.leader, { type: "PROPOSE", team: [m, sc], magic: sc });
    expect(see(s, sc).private.canFail).toBe(false);
    expect(() => play(s, sc, { type: "MISSION", fail: true })).toThrow();
    expect(() => play(s, 2, { type: "MISSION", fail: false })).toThrow();
    s = play(s, sc, { type: "MISSION", fail: false });
    expect(() => play(s, sc, { type: "MISSION", fail: false })).toThrow();
  });
  it("7+ 第四任务只出一张失败仍然成功；6 人第四任务一张就失败", () => {
    for (const n of [6, 7, 8, 9, 10]) {
      let s = setup(n);
      s = { ...s, mission: 4 };
      const result = trip(s, true);
      expect(result.missions[0]).toMatchObject({
        required: n === 6 ? 1 : 2,
        fails: 1,
        success: n !== 6,
      });
    }
  });
  it("护身符和退休领袖互斥；持符、被查验、阵营显示区分，符主私有", () => {
    let s = setup(8);
    s = transfer(ack(trip(s, false)));
    s = ack(trip(s, true));
    const l = s.leader,
      [other, h] = see(s, l).eligible;
    expect(() =>
      play(s, l, { type: "HANDOFF", leader: other, amulet: other }),
    ).toThrow();
    expect(() =>
      play(s, l, { type: "HANDOFF", leader: other, amulet: l }),
    ).toThrow();
    s = play(s, l, { type: "HANDOFF", leader: other, amulet: h });
    const target = s.firstLeader;
    expect(see(s, h).eligible).toContain(target);
    expect(see(s, h).eligible).not.toContain(h);
    expect(() => play(s, h, { type: "INSPECT", target: h })).toThrow();
    s = play(s, h, { type: "INSPECT", target });
    expect(
      see(s, h).private.knowledge.some((x) => x.label.startsWith("护身符查验")),
    ).toBe(true);
    expect(
      see(s, l).private.knowledge.some((x) => x.label.startsWith("护身符查验")),
    ).toBe(false);
    expect(s.checked).toEqual([target]);
    s = ack(trip(s, true));
    expect(see(s, s.leader).eligible).not.toContain(h);
    expect(see(s, s.leader).eligible).not.toContain(l);
  });
  it("四人两败指错会输，但全坏队长例外胜利", () => {
    let s = untilFinal(4);
    s = ack(s);
    const good = ids(s).filter((i) => !isEvil(s, i)),
      bad = ids(s).filter((i) => isEvil(s, i));
    expect(accuse({ ...s, veterans: [good[0], bad[0]] }, false).winner).toBe(
      "evil",
    );
    expect(accuse({ ...s, veterans: bad }, false).winner).toBe("good");
  });
  it("公爵在最终指认后能收一手；大公可改一手，不能由旁人代行", () => {
    let s = accuse(ack(untilFinal(9)), false);
    expect(s.phase).toBe("adjust");
    const dk = seat(s, "duke"),
      ad = seat(s, "archduke"),
      evil = ids(s).filter((i) => isEvil(s, i)),
      good = ids(s).filter((i) => !isEvil(s, i));
    expect(() => play(s, evil[0], { type: "ADJUST" })).toThrow();
    s = play(s, ad, { type: "ADJUST", from: good[0], hand: 0, to: evil[0] });
    expect(s.arrows[good[0]][0]).toBe(evil[0]);
    expect(() => play(s, ad, { type: "ADJUST" })).toThrow();
    const before = s.arrows[good[1]][0];
    s = play(s, dk, { type: "ADJUST", from: good[1], hand: 0 });
    expect(before).not.toBeNull();
    expect(s.arrows[good[1]][0]).toBeNull();
    expect(s.phase).toBe("finished");
  });
  it("推荐角色：受魔法的侍从只能失败；捣乱者被教士查为邪恶，杀手不见同伴", () => {
    let s = setup(7, true);
    const youth = seat(s, "youth"),
      cleric = seat(s, "cleric"),
      tr = seat(s, "troublemaker");
    s = { ...s, firstLeader: tr };
    expect(see(s, cleric).private.knowledge).toContainEqual({
      seat: tr,
      label: "初任领袖显示为邪恶",
    });
    expect(see(s, seat(s, "hunter")).private.knowledge).toEqual([]);
    s = play(s, s.leader, {
      type: "PROPOSE",
      team: [youth, cleric],
      magic: youth,
    });
    expect(see(s, youth).quest!.canSucceed).toBe(false);
    expect(see(s, youth).private.canFail).toBe(true);
    expect(() => play(s, youth, { type: "MISSION", fail: false })).toThrow();
    expect(() => play(s, youth, { type: "MISSION", fail: true })).not.toThrow();
  });
  it("标准推荐角色三胜仍猎杀：须中教士，公爵按忠臣，猜错立败", () => {
    let s = setup(7, true);
    for (let i = 0; i < 3; i++) {
      s = ack(trip(s, false));
      if (i < 2) s = transfer(s);
    }
    expect(s.phase).toBe("hunt");
    const h = seat(s, "hunter"),
      c = seat(s, "cleric"),
      d = seat(s, "duke");
    expect(() => play(s, h, { type: "HUNT" })).toThrow();
    expect(see(s, h).quest!.huntRoles).not.toContain(QUEST_ROLE.duke);
    expect(() =>
      play(s, h, {
        type: "HUNT",
        guesses: [
          { seat: c, role: QUEST_ROLE.youth },
          { seat: d, role: QUEST_ROLE.servant },
        ],
      }),
    ).toThrow();
    expect(
      play(s, h, {
        type: "HUNT",
        guesses: [
          { seat: c, role: QUEST_ROLE.cleric },
          { seat: d, role: QUEST_ROLE.servant },
        ],
      }).winner,
    ).toBe("evil");
    expect(
      play(s, h, {
        type: "HUNT",
        guesses: [
          { seat: d, role: QUEST_ROLE.cleric },
          { seat: c, role: QUEST_ROLE.servant },
        ],
      }).winner,
    ).toBe("good");
  });
  it("三败可沉默：杀手身份及选择不向旁观玩家泄露", () => {
    let s = untilFinal(7, true),
      h = seat(s, "hunter");
    expect(s.phase).toBe("final-discussion");
    expect(() => play(s, h, { type: "HUNT" })).toThrow();
    s = ack(s);
    expect(s.phase).toBe("huntChoice");
    expect(see(s, h).quest!.canHunt).toBe(true);
    expect(see(s, (h + 1) % 7).quest!.actor).toBeNull();
    s = play(s, h, { type: "HUNT" });
    expect(see(s, (h + 1) % 7).roles).toBeUndefined();
    expect(s.phase).toBe("accuse");
  });
});
