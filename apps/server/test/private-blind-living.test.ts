import { expect, test } from "vitest";
import { PrivateTable, type TableData } from "../src/private-table.ts";
import {
  selectedEditionRules,
  type Card,
} from "../../../packages/threshold/src/engine.ts";
const rules = selectedEditionRules();
// 房间层先按 canAct 拦下不在窗口内的操作，引擎层再拦其余非法输入；两种拒绝都算对。
const REJECT = /回合或操作无效|现在不能进行该操作/;
type Hand = ReturnType<typeof rules.deal>["privateZones"][number];
type Internal = {
  pile: Card[];
  out: Card[];
  removed: number[];
  dead: Record<number, Card>;
  pending: unknown;
};
type Mine = { cards: Card[]; blindWindow?: string; maySkipReturn?: boolean };
type Op = "turn" | "idle" | "watch" | "other" | "gift" | "give" | "grave";
function build(
  party: boolean,
  op: Op,
  cards: Card[],
  blind = true,
  id = "zombie-streaking",
  retired = false,
) {
  const p = rules.deal(4, { edition: "cross", crossId: id });
  const d = p.internal as Internal;
  p.turn = op === "turn" ? 0 : 1;
  d.pile = ["cat1", "hazard", "cat2", "hazard"];
  d.out = blind ? ["blind"] : [];
  p.privateZones = [
    { cards, known: [], blind },
    { cards: ["cat2"], known: [] },
    { cards: ["cat3"], known: [] },
    { cards: ["cat4"], known: [], blind: true },
  ];
  const dead = op === "grave" ? 0 : op === "gift" || retired ? 3 : undefined;
  if (dead !== undefined) {
    d.removed = [dead];
    d.dead = { [dead]: "hazard" };
  }
  if (op === "gift" || op === "grave")
    d.pending = {
      type: "garbage",
      order: [0],
      index: 0,
      collected: [],
      recipient: op === "gift" ? 3 : undefined,
    };
  if (op === "give") d.pending = { type: "give", from: 0, to: 2 };
  if (op === "watch")
    d.pending = { type: "recover", seat: 1, watchers: [], cards: ["hazard"] };
  if (op === "other") d.pending = { type: "arrange", seat: 1, count: 3 };
  const seats = [0, 1, 2, 3].map((i) => ({
    token: "seat-" + i,
    id: "id-" + i,
    name: "测试" + i,
  }));
  let save: TableData<Hand> = {
    ...p,
    code: "H3YZ",
    hostId: seats[0].id,
    phase: "playing",
    match: 1,
    version: 2,
    party,
    seats,
  };
  const start = () => {
    const t = new PrivateTable(
      save.code,
      party,
      { min: 2, max: 10 },
      rules,
      (s) => (save = s),
      JSON.parse(JSON.stringify(save)),
    );
    for (const seat of seats) t.connect(seat.token);
    return t;
  };
  let t = start();
  const resume = () => {
    t = start();
  };
  const act = (input: Record<string, unknown>, i = 0, version = t.version) =>
    t.dispatch(seats[i].token, version, { type: "ACT", input });
  const view = (i: number) => t.view(seats[i]?.token);
  const own = (i = 0) => view(i).privateZone as Mine;
  const raw = (i = 0) => save.privateZones[i].cards;
  const info = () =>
    view(-1).info as { prompt: string | null; actionSeat: number };
  const privacy = () => {
    expect(view(-1).privateZone).toBeNull();
    expect(t.view("late").privateZone).toBeNull();
    expect(JSON.stringify(view(-1))).not.toMatch(
      /"(blindWindow|maySkipReturn|privateZones|token|pile|known|cards|recipient|collected)":/,
    );
    for (const i of [0, 1, 2, 3]) {
      expect(view(i).info).toEqual(view(-1).info);
      if (save.privateZones[i].blind)
        expect(own(i).cards).toEqual(raw(i).map(() => "hidden"));
    }
  };
  const dNow = () => save.internal as Internal;
  return {
    act,
    view,
    own,
    privacy,
    raw,
    resume,
    d: dNow,
    info,
    version: () => t.version,
  };
}
for (const party of [false, true]) {
  const room = party ? "party" : "ordinary";
  for (const card of [
    "grave",
    "deadAttack",
    "feed",
    "zombie",
    "clair",
    "cat1",
    "shuffleNow",
  ] as Card[]) {
    test(
      room + " active commit consumes even an inapplicable hidden " + card,
      () => {
        const x = build(party, "turn", [card, "cat2"]);
        x.privacy();
        x.resume();
        const v = x.version();
        x.act({ op: "play", index: 0 });
        expect(x.version()).toBe(v + 1);
        expect(x.raw()).toEqual(["cat2"]);
        expect(x.d().out.at(-1)).toBe(card);
        expect(x.info().prompt).toBe(card === "shuffleNow" ? "response" : null);
        expect(() => x.act({ op: "play", index: 0 }, 0, v)).toThrow();
        x.resume();
        x.privacy();
      },
    );
  }
  test(
    room + " a blind clone without a copyable action cannot disclose itself",
    () => {
      const x = build(party, "turn", ["clone", "cat2"]);
      x.d().out = ["clone"];
      x.resume();
      x.act({ op: "play", index: 0 });
      expect(x.info().prompt).toBeNull();
      expect(x.raw()).toEqual(["cat2"]);
    },
  );
  for (const op of ["idle", "watch"] as const)
    for (const valid of [false, true]) {
      const card = valid ? (op === "idle" ? "shuffleNow" : "clair") : "cat1";
      test(room + " interrupt " + op + " valid=" + valid, () => {
        const x = build(party, op, [card, "cat2"]);
        const action = op === "idle" ? "play" : "watch";
        const v = x.version();
        x.privacy();
        expect(x.own().blindWindow).toBe(action);
        for (const a of [
          { op: action, index: -1 },
          { op: action, index: 2 },
          { op: action, index: 0, target: 2 },
          { op: action, index: 0, unexpected: 1 },
          { op: op === "idle" ? "watch" : "play", index: 0 },
        ])
          expect(() => x.act(a)).toThrow(REJECT);
        expect(x.version()).toBe(v);
        x.act({ op: action, index: 0 });
        x.resume();
        x.privacy();
        expect(x.raw()).toEqual(["cat2"]);
        expect(x.d().out.at(-1)).toBe(card);
        if (op === "watch")
          expect(x.d().pending).toMatchObject({ watchers: valid ? [0] : [] });
        else expect(x.info().prompt).toBe(valid ? "response" : null);
      });
      test(
        room + " invalid stage " + op + " valid=" + valid + " consumes nothing",
        () => {
          const x = build(party, "other", [card, "cat2"]);
          const v = x.version();
          expect(x.own().blindWindow).toBeUndefined();
          for (const index of [0, 1])
            expect(() =>
              x.act({ op: op === "idle" ? "play" : "watch", index }),
            ).toThrow(REJECT);
          x.resume();
          x.privacy();
          expect(x.version()).toBe(v);
          expect(x.raw()).toEqual([card, "cat2"]);
        },
      );
    }
  for (const op of ["turn", "idle"] as const)
    test(room + " preselected retired recipient for " + op, () => {
      const x = build(
        party,
        op,
        ["feed", "cat1"],
        true,
        "zombie-streaking",
        true,
      );
      x.act({ op: "play", index: 0, target: 3 });
      expect(x.info().prompt).toBe("response");
      for (let j = 0; j < 3; j++) x.act({ op: "pass" }, x.info().actionSeat);
      expect(x.d().pending).toMatchObject({ type: "garbage", recipient: 3 });
      x.privacy();
    });
  test(
    room +
      " blind gift substitutes a legal card for the forbidden position, only once",
    () => {
      const x = build(party, "gift", ["hazard", "hold"]);
      const v = x.version();
      x.privacy();
      expect(() => x.act({ op: "contribute", index: 0 }, 2)).toThrow(REJECT);
      expect(() => x.act({ op: "contribute", index: -1 })).toThrow();
      expect(x.version()).toBe(v);
      x.act({ op: "contribute", index: 0 });
      x.resume();
      x.privacy();
      expect(x.raw(3)).toEqual(["cat4", "hold"]);
      expect(x.raw()).toEqual([]);
      expect(x.d().dead).toEqual({ 0: "hazard", 3: "hazard" });
      expect(x.info().prompt).toBeNull();
      expect(() => x.act({ op: "contribute", index: 0 }, 0, v)).toThrow();
      expect(x.version()).toBe(v + 1);
    },
  );
  for (const blind of [true, false]) {
    test(room + " gift legal position never substituted blind=" + blind, () => {
      const x = build(party, "gift", ["hazard", "hold", "cat1"], blind);
      if (!blind)
        expect(() => x.act({ op: "contribute", index: 0 })).toThrow(
          "不能把已拆除的炸弹猫给出局玩家",
        );
      x.act({ op: "contribute", index: 2 });
      x.resume();
      x.privacy();
      expect(x.raw(3)).toEqual(["cat4", "cat1"]);
      expect(x.raw()).toEqual(["hazard", "hold"]);
    });
    test(
      room +
        " stale empty gift save can progress without trying positions blind=" +
        blind,
      () => {
        const x = build(party, "gift", [], blind);
        expect(x.own().maySkipReturn).toBe(true);
        x.resume();
        x.privacy();
        for (const index of [-1, 0, 1])
          expect(() => x.act({ op: "contribute", index })).toThrow("手牌无效");
        expect(() => x.act({ op: "skipReturn" }, 2)).toThrow();
        x.act({ op: "skipReturn" });
        x.resume();
        expect(x.info().prompt).toBeNull();
        expect(x.raw(3)).toEqual(["cat4"]);
      },
    );
    test(
      room +
        " ordinary transfer still permits choosing the risk blind=" +
        blind,
      () => {
        const x = build(party, "give", ["hazard", "hold"], blind);
        x.act({ op: "give", index: 0 });
        x.resume();
        x.privacy();
        expect(x.raw()).toEqual(["hold"]);
        expect(x.d().dead).toEqual({ 2: "hazard" });
      },
    );
    test(
      room +
        " retired contribution to the draw pile is not a gift blind=" +
        blind,
      () => {
        const x = build(party, "grave", ["hazard", "hold"], blind);
        const size = x.d().pile.length;
        x.act({ op: "contribute", index: 0 });
        x.resume();
        x.privacy();
        expect(x.raw()).toEqual(["hold"]);
        expect(x.d().pile.length).toBe(size + 1);
        expect(x.d().pile.filter((k) => k === "hazard")).toHaveLength(3);
      },
    );
  }
  test(
    room +
      " other combinations, nonblind decisions and unsupported combos stay outside blind play",
    () => {
      const other = build(party, "idle", ["cat1"], true, "zombie-barking");
      expect(other.own().blindWindow).toBeUndefined();
      expect(() => other.act({ op: "play", index: 0 })).toThrow();
      const own = build(party, "turn", ["grave"], false);
      expect(() => own.act({ op: "play", index: 0 })).toThrow("尚无出局玩家");
      expect(own.raw()).toEqual(["grave"]);
      const x = build(party, "turn", ["cat1", "cat1"]);
      expect(() => x.act({ op: "combo", indices: [0, 1], target: 1 })).toThrow(REJECT);
      expect(x.raw()).toEqual(["cat1", "cat1"]);
    },
  );
}
