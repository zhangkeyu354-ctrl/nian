import { expect, test } from "vitest";
import { PrivateTable, type TableData } from "../src/private-table.ts";
import {
  selectedEditionRules,
  type Card,
} from "../../../packages/threshold/src/engine.ts";
const rules = selectedEditionRules();
type Hand = ReturnType<typeof rules.deal>["privateZones"][number];
type Timer = "idle" | "watch" | "sorting" | "already";
type Hidden = {
  blindWindow?: "play" | "watch";
  observedDepths?: number[];
  cards: Card[];
};
type Inner = {
  removed: number[];
  dead: Record<number, Card>;
  out: Card[];
  pending: unknown;
  pile: Card[];
};
function setup(
  party: boolean,
  first: Card,
  timing: Timer,
  id = "zombie-streaking",
  blind = true,
) {
  const pos = rules.deal(4, { edition: "cross", crossId: id });
  const seats = [0, 1, 2, 3].map((i) => ({
    id: "test-" + i,
    token: "person-" + i,
    name: "玩家" + i,
  }));
  const state = pos.internal as Inner;
  state.dead = { 1: "hazard" };
  state.removed = [1];
  state.out = [];
  state.pile = ["cat2", "cat4", "hazard"];
  const ordinary = () => ({ cards: ["cat1" as Card], known: [] });
  pos.privateZones = [
    ordinary(),
    { cards: [first, "cat3"], known: [], blind },
    ordinary(),
    ordinary(),
  ];
  if (timing === "watch" || timing === "already") {
    state.pending = {
      type: "recover",
      watchers: timing === "already" ? [1] : [],
      seat: 0,
      cards: ["hazard"],
    };
  } else if (timing === "sorting")
    state.pending = { type: "arrange", seat: 0, count: 3 };
  let saved: TableData<Hand> = {
    ...pos,
    version: 1,
    code: "R92T",
    party,
    phase: "playing",
    seats,
    hostId: seats[0].id,
    match: 1,
  };
  function start() {
    const t = new PrivateTable(
      "R92T",
      party,
      { min: 2, max: 10 },
      rules,
      (x) => (saved = x),
      JSON.parse(JSON.stringify(saved)),
    );
    const leave = seats.map((s) => t.connect(s.token));
    return { t, leave };
  }
  let { t, leave } = start();
  const resume = () => {
    ({ t, leave } = start());
  };
  const act = (i: number, input: Record<string, unknown>, v = t.version) =>
    t.dispatch(seats[i].token, v, { type: "ACT", input });
  const view = (i: number) => t.view(seats[i]?.token);
  const own = (i = 1) => view(i).privateZone as Hidden;
  const info = () =>
    view(-1).info as {
      actionSeat: number;
      prompt: string | null;
      event: string;
    };
  const attempt = (op: string, args: Record<string, unknown> = {}) =>
    act(1, { op, index: 0, ...args });
  const hidden = (n: number) => {
    expect(own().cards).toEqual(Array(n).fill("hidden"));
    expect(view(-1).privateZone).toBeNull();
    expect(t.view("late").privateZone).toBeNull();
    for (const i of [0, 2, 3]) {
      expect(own(i).blindWindow).toBeUndefined();
      expect(own(i).observedDepths).toBeUndefined();
      expect(view(i).info).toEqual(info());
    }
    expect(JSON.stringify(view(-1))).not.toMatch(
      /"(blindWindow|observedDepths|watchers|pile|token|privateZones|cards|known)":/,
    );
  };
  return {
    act,
    attempt,
    view,
    info,
    own,
    hidden,
    resume,
    offline: () => leave[1](),
    v: () => t.version,
    can: (input: unknown) => rules.canAct!(saved, 1, input),
    direct: (input: unknown) => rules.apply(saved, 1, input),
    intern: () => saved.internal as Inner,
    raw: () => saved.privateZones[1].cards,
  };
}
const failure = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as Error).message;
  }
  throw Error("expected a refusal");
};
for (const party of [false, true]) {
  const room = party ? "party" : "ordinary";
  for (const op of ["play", "watch"] as const) {
    const legal = op === "play" ? "idle" : "watch";
    const other = op === "play" ? "watch" : "idle";
    const good = op === "play" ? "shuffleNow" : "clair";
    const tag = room + " / " + op + ": ";
    for (const card of [good, "cat1"] as const) {
      test(tag + "legal window consumes one blind selection: " + card, () => {
        const x = setup(party, card, legal);
        x.hidden(2);
        x.resume();
        expect(x.can({ op, index: 0 })).toBe(true);
        expect(x.own().blindWindow).toBe(op);
        const v = x.v();
        x.attempt(op);
        expect(x.v()).toBe(v + 1);
        x.resume();
        x.hidden(1);
        expect(x.raw()).toEqual(["cat3"]);
        expect(x.intern().out).toEqual([card]);
        expect(x.view(1).turn).toBe(0);
        expect(() => x.act(1, { op, index: 0 }, v)).toThrow();
        expect(x.v()).toBe(v + 1);
        if (op === "watch") {
          expect(x.info().prompt).toBe("recover");
          expect(x.own().blindWindow).toBe(card === good ? undefined : "watch");
          x.act(0, { op: "insert", depth: 2 });
          x.resume();
          x.hidden(1);
          expect(x.own().observedDepths).toEqual(
            card === good ? [2] : undefined,
          );
          expect(x.view(1).turn).toBe(2);
        } else if (card === good) {
          expect(x.info().prompt).toBe("response");
          for (let j = 0; j < 3; j++)
            x.act(x.info().actionSeat, { op: "pass" });
          expect(x.info().prompt).toBeNull();
          expect(x.view(1).turn).toBe(0);
        } else expect(x.info().prompt).toBeNull();
      });
      test(tag + "wrong window cannot spend: " + card, () => {
        const x = setup(party, card, other);
        const before = x.view(1);
        expect(x.can({ op, index: 0 })).toBe(false);
        expect(() => x.attempt(op)).toThrow();
        expect(x.view(1)).toEqual(before);
        x.resume();
        x.hidden(2);
        expect(x.raw()).toEqual([card, "cat3"]);
        expect(x.intern().out).toEqual([]);
      });
    }
    test(
      tag + "same hints and rejections for every possible hidden selection",
      () => {
        const cards: Card[] = [
          "cat1",
          "clair",
          "shuffleNow",
          "feed",
          "hold",
          "hazard",
          "block",
          "clone",
        ];
        const surfaces = cards.map((c) => {
          const x = setup(party, c, legal);
          const valid = { op, index: 0 };
          const stale = setup(party, c, "sorting");
          const wrong = setup(party, c, other);
          const invalid = { op, index: 0, target: 3 };
          const v = x.v();
          const feedback = [
            failure(() => x.attempt(op, { index: -1 })),
            failure(() => x.attempt(op, { index: 2 })),
            failure(() => x.attempt(op, { index: 0.5 })),
            failure(() => x.attempt(op, { target: 3 })),
            failure(() => x.attempt(op, { as: "shuffleNow" })),
            failure(() => x.direct(invalid)),
            failure(() => stale.attempt(op)),
            failure(() => wrong.direct(valid)),
          ];
          expect(x.v()).toBe(v);
          expect(x.intern().out).toEqual([]);
          x.resume();
          x.hidden(2);
          return JSON.stringify({
            feedback,
            own: x.own(),
            public: x.info(),
            can: x.can(valid),
          });
        });
        expect(new Set(surfaces).size).toBe(1);
      },
    );
    test(
      tag + "offline or stale seat cannot pay or see another player's hand",
      () => {
        const x = setup(party, good, legal);
        const v = x.v();
        x.offline();
        expect(() => x.attempt(op)).toThrow();
        x.resume();
        x.hidden(2);
        expect(() => x.act(1, { op, index: 0 }, v - 1)).toThrow();
        expect(x.v()).toBe(v);
        expect(x.raw()).toEqual([good, "cat3"]);
        expect(() => x.act(2, { op, index: 0 })).toThrow();
        x.hidden(2);
      },
    );
  }
  test(
    room + " / already watching: no second fee or second observation",
    () => {
      const x = setup(party, "clair", "already");
      x.resume();
      x.hidden(2);
      expect(x.own().blindWindow).toBeUndefined();
      expect(x.can({ op: "watch", index: 0 })).toBe(false);
      expect(() => x.attempt("watch")).toThrow();
      expect(x.v()).toBe(1);
      x.act(0, { op: "insert", depth: 0 });
      x.resume();
      x.hidden(2);
      expect(x.own().observedDepths).toEqual([0]);
    },
  );
  test(
    room +
      " / a legal instant can deliver to the retired seat without revealing incoming cards",
    () => {
      const x = setup(party, "feed", "idle");
      x.attempt("play", { target: 1 });
      for (let j = 0; j < 3; j++) x.act(x.info().actionSeat, { op: "pass" });
      for (const i of [0, 2, 3]) x.act(i, { op: "contribute", index: 0 });
      x.resume();
      x.hidden(4);
      expect(x.view(1).turn).toBe(0);
      expect(x.own().blindWindow).toBe("play");
    },
  );
  test(
    room + " / no new blind channel in other mixes, no fee on visible hands",
    () => {
      for (const [id, blind] of [
        ["zombie-barking", true],
        ["zombie-imploding", true],
        ["zombie-streaking", false],
      ] as const) {
        const x = setup(party, "cat1", "idle", id, blind);
        expect(x.own().blindWindow).toBeUndefined();
        expect(() => x.attempt("play")).toThrow();
        expect(x.raw()).toEqual(["cat1", "cat3"]);
        expect(x.intern().out).toEqual([]);
      }
    },
  );
}
for (const party of [false, true]) {
  const tag = party ? "party" : "ordinary";
  test(
    tag + " / empty hand never gets a paid attempt, in either window",
    () => {
      for (const timing of ["idle", "watch"] as const) {
        const x = setup(party, "clair", timing);
        x.raw().splice(0);
        x.resume();
        x.hidden(0);
        expect(x.own().blindWindow).toBeUndefined();
        const v = x.v();
        for (const op of ["play", "watch"])
          expect(() => x.attempt(op)).toThrow();
        expect(x.v()).toBe(v);
        expect(x.intern().out).toEqual([]);
      }
    },
  );
  test(
    tag +
      " / preselected second retired recipient is honored; others do not gain a turn",
    () => {
      const x = setup(party, "feed", "idle");
      x.intern().dead[3] = "hazard";
      x.intern().removed.push(3);
      x.resume();
      x.attempt("play", { target: 3 });
      for (let j = 0; j < 3; j++) x.act(x.info().actionSeat, { op: "pass" });
      for (const i of [0, 2]) x.act(i, { op: "contribute", index: 0 });
      x.resume();
      x.hidden(1);
      expect(x.own(3).cards).toHaveLength(3);
      expect(x.view(1).turn).toBe(0);
    },
  );
}
