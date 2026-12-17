import { expect, test } from "vitest";
import { PrivateTable, type TableData } from "../src/private-table.ts";
import {
  selectedEditionRules,
  type Card,
} from "../../../packages/threshold/src/engine.ts";
const rules = selectedEditionRules();
type H = ReturnType<typeof rules.deal>["privateZones"][number];
type Action = "potluck" | "garbage";
type Internal = {
  pending: {
    type: string;
    index: number;
    order: number[];
    potluck?: boolean;
    collected: Card[];
  } | null;
  out: Card[];
  pile: Card[];
  sidelined: Card[];
};
function tableFor(party: boolean, action: Action, hands: Card[][]) {
  const crossId = action === "potluck" ? "good-barking" : "good-streaking";
  const pos = rules.deal(hands.length, { edition: "cross", crossId });
  pos.privateZones = hands.map((cards) => ({ cards: [...cards], known: [] }));
  const seats = hands.map((_, i) => ({
    name: "玩家" + i,
    id: "tester" + i,
    token: "access" + i,
  }));
  let latest: TableData<H> = {
    ...pos,
    code: "UXW2",
    party,
    version: 1,
    match: 1,
    phase: "playing",
    seats,
    hostId: seats[0].id,
  };
  const intern = () => latest.internal as Internal;
  intern().pile = ["cat4", "cat3", "hazard"];
  const open = () => {
    const r = new PrivateTable(
      "UXW2",
      party,
      { min: 2, max: 10 },
      rules,
      (d) => (latest = d),
      JSON.parse(JSON.stringify(latest)),
    );
    for (const s of seats) r.connect(s.token);
    return r;
  };
  let t = open();
  const act = (
    i: number,
    op: string,
    args: Record<string, unknown> = {},
    version = t.version,
  ) =>
    t.dispatch(seats[i].token, version, {
      type: "ACT",
      input: { op, ...args },
    });
  const info = () =>
    t.view().info as {
      godOwner: number;
      actionSeat: number;
      prompt: string | null;
    };
  const own = (i: number) => t.view(seats[i].token).privateZone!;
  const begin = (mimic = false, block = false) => {
    act(0, "play", { index: 0, ...(mimic ? { as: action } : {}) });
    if (block) act(1, "block", { index: 0 });
    for (let i = 0; i < 9 && info().prompt === "response"; i++)
      act(info().actionSeat, "pass");
  };
  const resume = () => {
    t = open();
  };
  const contribute = (i: number, index = 0) => act(i, "contribute", { index });
  const protectedAt = (i: number) => {
    expect(info().godOwner).toBe(i);
    expect(own(i).cards).toContain("god");
    for (const cards of [
      intern().pile,
      intern().out,
      intern().sidelined,
      intern().pending?.collected ?? [],
    ])
      expect(cards).not.toContain("god");
    expect(t.view().privateZone).toBeNull();
    expect(t.view("other").privateZone).toBeNull();
    expect(JSON.stringify(info())).not.toMatch(
      /"(collected|privateZones|pile|mimics|order|cards|token)":/,
    );
  };
  return {
    act,
    own,
    begin,
    resume,
    contribute,
    protectedAt,
    intern,
    info,
    turn: () => t.view().turn,
    v: () => t.version,
  };
}
for (const party of [false, true])
  for (const action of ["garbage", "potluck"] as const) {
    const tag = (party ? "party" : "ordinary") + " / " + action + ": ";
    test(
      tag +
        "skip protected-only hand between two contributors; resume in place",
      () => {
        const x = tableFor(party, action, [
          [action, "cat1"],
          ["god"],
          ["cat2"],
        ]);
        x.begin();
        expect(x.info().actionSeat).toBe(0);
        x.contribute(0);
        x.resume();
        expect(x.info().actionSeat).toBe(2);
        x.protectedAt(1);
        expect(() => x.contribute(1)).toThrow();
        const ver = x.v();
        x.contribute(2);
        expect(() => x.act(2, "contribute", { index: 0 }, ver)).toThrow();
        x.resume();
        expect(x.info().prompt).toBeNull();
        expect(x.turn()).toBe(0);
        x.protectedAt(1);
        expect(x.intern().pile.length).toBe(5);
        if (action === "potluck")
          expect(x.intern().pile.slice(0, 2)).toEqual(["cat2", "cat1"]);
        x.act(0, "draw");
        expect(x.turn()).toBe(1);
      },
    );
    test(
      tag +
        "skip if actor retains only protected card, or no one can contribute",
      () => {
        const x = tableFor(party, action, [[action, "god"], [], ["cat2"]]);
        x.begin();
        expect(x.info().actionSeat).toBe(2);
        x.contribute(2);
        expect(x.info().prompt).toBeNull();
        x.protectedAt(0);
        const y = tableFor(party, action, [[action], ["god"], []]);
        y.begin();
        expect(y.info().prompt).toBeNull();
        y.protectedAt(1);
        expect(y.intern().pile).toEqual(["cat4", "cat3", "hazard"]);
      },
    );
    test(
      tag + "holder of another card cannot skip, or deposit protected card",
      () => {
        const x = tableFor(party, action, [[action], ["god", "cat2"], []]);
        x.begin();
        expect(x.info().actionSeat).toBe(1);
        x.resume();
        const v = x.v();
        expect(() => x.act(1, "skipReturn")).toThrow();
        expect(() => x.act(1, "contribute")).toThrow();
        expect(() => x.contribute(1)).toThrow(/不会进入/);
        expect(x.v()).toBe(v);
        x.protectedAt(1);
        x.contribute(1, 1);
        expect(x.info().prompt).toBeNull();
        x.protectedAt(1);
        expect(x.own(1).cards).toEqual(["god"]);
      },
    );
    test(
      tag +
        "old interrupted queue closes only on exact authorized seat, keeping previous contributions",
      () => {
        const x = tableFor(party, action, [[], ["god"], []]);
        const d = x.intern();
        d.out = [action];
        d.pending = {
          type: "garbage",
          potluck: action === "potluck",
          order: [0, 1],
          index: 1,
          collected: action === "potluck" ? [] : ["cat1"],
        };
        if (action === "potluck") d.pile.unshift("cat1");
        x.resume();
        expect(x.info().actionSeat).toBe(1);
        const version = x.v();
        expect(x.own(1).maySkipReturn).toBe(true);
        expect(x.own(0).maySkipReturn).toBeUndefined();
        expect(() => x.act(1, "skipReturn", { index: 0 })).toThrow();
        expect(() => x.act(0, "skipReturn")).toThrow();
        expect(() => x.contribute(1)).toThrow();
        expect(x.v()).toBe(version);
        x.act(1, "skipReturn");
        x.resume();
        expect(x.info().prompt).toBeNull();
        x.protectedAt(1);
        expect(x.intern().pile.slice().sort()).toEqual([
          "cat1",
          "cat3",
          "cat4",
          "hazard",
        ]);
        if (action === "potluck") expect(x.intern().pile[0]).toBe("cat1");
        expect(() => x.act(1, "skipReturn", {}, version)).toThrow();
      },
    );
    test(
      tag +
        "ability options are static in this profile, only the holder sees them",
      () => {
        const x = tableFor(party, action, [["god", "cat1"], ["cat2"], []]);
        const choices = (i: number) => (x.own(i) as { mimics?: Card[] }).mimics;
        expect(choices(0)).toContain(action);
        expect(choices(1)).toBeUndefined();
        for (const k of [
          "god",
          "devil",
          "hold",
          "block",
          "hazard",
          "tower",
          "bark",
          "implodeUp",
          "implodeDown",
          action === "potluck" ? "garbage" : "potluck",
        ]) {
          expect(choices(0)).not.toContain(k);
          expect(() => x.act(0, "play", { index: 0, as: k })).toThrow();
        }
        x.protectedAt(0);
        x.begin(true);
        expect(x.info().godOwner).toBe(-1);
        expect(x.info().actionSeat).toBe(0);
        x.contribute(0);
        x.contribute(1);
        x.resume();
        expect(x.info().prompt).toBeNull();
        expect(choices(0)).toBeUndefined();
        expect(x.intern().out).not.toContain("god");
        expect(x.intern().pile).not.toContain("god");
      },
    );
    test(tag + "a canceled action never prompts anyone to contribute", () => {
      const x = tableFor(party, action, [
        [action, "god"],
        ["block", "cat2"],
        [],
      ]);
      x.begin(false, true);
      x.resume();
      x.protectedAt(0);
      expect(x.info().prompt).toBeNull();
      expect(x.own(1).cards).toEqual(["cat2"]);
      expect(x.intern().pile).toEqual(["cat4", "cat3", "hazard"]);
    });
  }

for (const party of [false, true])
  for (const action of ["potluck", "garbage"] as const) {
    const tag = (party ? "party" : "ordinary") + " / " + action + ": ";
    test(
      tag +
        "an old pending queue with no valid cards leaves stock and turn unchanged",
      () => {
        const x = tableFor(party, action, [[], ["god"], []]);
        x.intern().pending = {
          type: "garbage",
          potluck: action === "potluck",
          order: [1],
          index: 0,
          collected: [],
        };
        x.resume();
        x.act(1, "skipReturn");
        x.resume();
        x.protectedAt(1);
        expect(x.info().prompt).toBeNull();
        expect(x.intern().pile).toEqual(["cat4", "cat3", "hazard"]);
        expect(x.turn()).toBe(0);
      },
    );
    test(
      tag +
        "the legacy bypass cannot be invoked for other combinations, return types, or recipients",
      () => {
        const x = tableFor(party, action, [[], ["god"], []]);
        const original =
          action === "potluck" ? "good-barking" : "good-streaking";
        const internal = x.intern() as Internal & { crossId: string };
        for (const [id, top, recipient] of [
          ["original-all3", action === "potluck", undefined],
          [original, action !== "potluck", undefined],
          [original, action === "potluck", 0],
        ] as const) {
          internal.crossId = id;
          internal.pending = {
            type: "garbage",
            potluck: top,
            order: [1],
            index: 0,
            collected: [],
            recipient,
          } as NonNullable<Internal["pending"]>;
          x.resume();
          expect(x.own(1).maySkipReturn).toBeUndefined();
          expect(() => x.act(1, "skipReturn")).toThrow();
        }
      },
    );
  }
