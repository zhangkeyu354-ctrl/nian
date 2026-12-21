import { describe, it, expect } from "vitest";
import {
  createClassicGame,
  applyClassicAction as act,
  viewClassic,
  CLASSIC_SIZES,
  type ClassicState,
} from "../src/arthur/classic.ts";
const init = (n = 5, o = {}) =>
  createClassicGame(
    Array.from({ length: n }, (_, i) => "骑士" + i),
    o,
    () => 0.83,
  );
const all = (s: ClassicState) => s.players.map((_, i) => i);
function ack(s: ClassicState) {
  for (const i of all(s)) s = act(s, i, { type: "NEXT" });
  return s;
}
function propose(
  s: ClassicState,
  yes = true,
  team = all(s).slice(0, viewClassic(s, 0).size),
) {
  s = act(s, s.leader, { type: "PROPOSE", team });
  for (const i of all(s)) s = act(s, i, { type: "VOTE", approve: yes });
  return ack(s);
}
function mission(s: ClassicState, fails = 0) {
  let bad = all(s).filter((i) => viewClassic(s, i).private.side === "evil"),
    next = all(s).filter((i) => !bad.includes(i));
  s = propose(s, true, [...bad, ...next].slice(0, viewClassic(s, 0).size));
  for (const i of s.team)
    s = act(s, i, {
      type: "MISSION",
      fail: bad.indexOf(i) >= 0 && bad.indexOf(i) < fails,
    });
  return ack(s);
}
describe("阿瓦隆经典版印刷规则与按座位分发", () => {
  for (const n of [5, 6, 7, 8, 9, 10])
    it(n + " 人三胜后刺中或错过梅林", () => {
      let s = init(n);
      expect(
        s.roles.filter((r) => ["assassin", "minion"].includes(r)),
      ).toHaveLength(n <= 6 ? 2 : n === 10 ? 4 : 3);
      s = mission(mission(mission(s)));
      expect(s.phase).toBe("assassinate");
      const assassin = s.roles.indexOf("assassin"),
        merlin = s.roles.indexOf("merlin");
      expect(
        act(s, assassin, { type: "ASSASSINATE", target: merlin }).winner,
      ).toBe("evil");
      expect(
        act(s, assassin, {
          type: "ASSASSINATE",
          target: s.roles.indexOf("servant"),
        }).winner,
      ).toBe("good");
    });
  it("刺杀目标仅在实际指认完成后公开，命中和未中都保留真实座位", () => {
    const s = mission(mission(mission(init()))), assassin = s.roles.indexOf("assassin");
    for (const p of all(s)) expect(viewClassic(s, p)).not.toHaveProperty("assassinationTarget");
    for (const target of [s.roles.indexOf("merlin"),s.roles.indexOf("servant")]) {
      const end=act(s,assassin,{type:"ASSASSINATE",target});
      for (const p of all(s)) expect(viewClassic(end,p).assassinationTarget).toBe(target);
    }
  });
  it("五次否决即结束；平票否决", () => {
    let s = init(6);
    for (let k = 0; k < 5; k++) {
      s = act(s, s.leader, { type: "PROPOSE", team: [0, 1] });
      for (const i of all(s)) s = act(s, i, { type: "VOTE", approve: i < 3 });
      expect(s.votesHistory.at(-1)?.approved).toBe(false);
      s = ack(s);
    }
    expect(s.winner).toBe("evil");
  });
  it("无人能提前看组队票，投票揭晓后保留逐人选择", () => {
    let s = init();
    s = act(s, s.leader, { type: "PROPOSE", team: [0, 1] });
    s = act(s, 0, { type: "VOTE", approve: false });
    const v = viewClassic(s, 1);
    expect(v.votesHistory).toEqual([]);
    expect(v.submitted).toEqual([0]);
    expect(JSON.stringify(v)).not.toContain('"votes":');
    expect(() => act(s, 0, { type: "VOTE", approve: true })).toThrow();
    for (let i = 1; i < 5; i++) s = act(s, i, { type: "VOTE", approve: true });
    expect(viewClassic(s, 1).votesHistory[0].ballots).toEqual([
      false,
      true,
      true,
      true,
      true,
    ]);
  });
  it("任务投票只公布匿名失败总数，不可还原每人出牌", () => {
    const s = init(7);
    const evil = all(s).filter(
      (i) => viewClassic(s, i).private.side === "evil",
    );
    let game = propose(s, true, evil.slice(0, 2));
    const end = (idx: number) => {
      let g = game;
      for (const i of g.team)
        g = act(g, i, { type: "MISSION", fail: i === idx });
      return g;
    };
    for (const i of all(s))
      expect(viewClassic(end(evil[0]), i)).toEqual(
        viewClassic(end(evil[1]), i),
      );
  });
  it("七人第四任务需要两败；第 5 个任务回复一败门槛", () => {
    let s = mission(mission(mission(init(7), 1), 0), 0);
    expect(s.mission).toBe(4);
    expect(mission(s, 1).missions.at(-1)?.success).toBe(true);
    s = mission(s, 2);
    expect(s.phase).toBe("team");
    expect(viewClassic(s, 0).failsRequired).toBe(1);
    expect(mission(s, 1).winner).toBe("evil");
  });
  it("角色知道的信息受限；刺客目标不能泄露奥伯伦", () => {
    let s = init(10, {
      morgana: true,
      mordred: true,
      oberon: true,
      percival: true,
    });
    const idx = (r: string) => s.roles.findIndex((x) => x === r),
      sees = (r: string) =>
        viewClassic(s, idx(r)).private.knowledge.map((x) => x.seat);
    expect(sees("merlin")).toContain(idx("oberon"));
    expect(sees("merlin")).not.toContain(idx("mordred"));
    expect(sees("percival").sort()).toEqual(
      [idx("merlin"), idx("morgana")].sort(),
    );
    expect(sees("oberon")).toEqual([]);
    expect(sees("assassin")).not.toContain(idx("oberon"));
    s = mission(mission(mission(s)));
    expect(viewClassic(s, idx("assassin")).eligible).toContain(idx("oberon"));
    expect(
      act(s, idx("assassin"), { type: "ASSASSINATE", target: idx("oberon") })
        .winner,
    ).toBe("good");
  });
  it("湖中仙女第 2 次任务后查验，结果仅自己可见，不能反查前任", () => {
    let s = mission(mission(init(7, { lady: true })));
    expect(s.phase).toBe("lady");
    const holder = s.lady!.holder,
      target = (holder + 1) % 7;
    s = act(s, holder, { type: "INSPECT", target });
    expect(
      viewClassic(s, holder).private.knowledge.some((k) =>
        k.label.startsWith("湖中仙女"),
      ),
    ).toBe(true);
    expect(
      viewClassic(s, target).private.knowledge.some((k) =>
        k.label.startsWith("湖中仙女"),
      ),
    ).toBe(false);
    s = mission(s, 1);
    expect(() => act(s, target, { type: "INSPECT", target: holder })).toThrow();
  });
  it("不接受重复队员、越权和好人出失败", () => {
    let s = init();
    expect(() =>
      act(s, (s.leader + 1) % 5, { type: "PROPOSE", team: [0, 1] }),
    ).toThrow();
    expect(() => act(s, s.leader, { type: "PROPOSE", team: [0, 0] })).toThrow();
    const good = all(s)
      .filter((i) => viewClassic(s, i).private.side === "good")
      .slice(0, 2);
    s = propose(s, true, good);
    expect(() => act(s, good[0], { type: "MISSION", fail: true })).toThrow();
    expect(() => init(5, { morgana: true, oberon: true })).toThrow();
    expect(CLASSIC_SIZES[10]).toEqual([3, 4, 4, 5, 5]);
  });
});
