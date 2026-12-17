import { expect, test } from "vitest";
import { PrivateTable, type TableData } from "../src/private-table.ts";
import {
  selectedEditionRules,
  type Card,
} from "../../../packages/threshold/src/engine.ts";
const rules = selectedEditionRules();
type Hand = ReturnType<typeof rules.deal>["privateZones"][number];
type Inner = {
  removed: number[];
  dead: Record<number, Card>;
  pile: Card[];
  out: Card[];
  credits: number;
  pending: {
    type: string;
    seat?: number;
    watchers?: number[];
    cards?: Card[];
    revived?: number;
    finish?: boolean;
  } | null;
};
function table(
  party: boolean,
  blind: boolean,
  rescue: boolean,
  id = "zombie-streaking",
) {
  const pos = rules.deal(4, { edition: "cross", crossId: id });
  const seats = [0, 1, 2, 3].map((i) => ({
    id: "state-" + i,
    token: "seat-" + i,
    name: "座位" + i,
  }));
  pos.privateZones = [
    {
      cards: ["hold", "hazard", "cat1", ...(rescue ? ["zombie" as const] : [])],
      known: [],
      blind,
    },
    { cards: ["grave", "zombie"], known: [] },
    { cards: ["cat2"], known: [] },
    { cards: ["cat3"], known: [] },
  ];
  (pos.internal as Inner).pile = ["hazard", "hazard", "cat2", "hazard"];
  let save: TableData<Hand> = {
    ...pos,
    code: "R94Z",
    version: 5,
    party,
    seats,
    hostId: seats[0].id,
    phase: "playing",
    match: 1,
  };
  function open() {
    const t = new PrivateTable(
      "R94Z",
      party,
      { min: 2, max: 10 },
      rules,
      (s) => (save = s),
      JSON.parse(JSON.stringify(save)),
    );
    for (const seat of seats) t.connect(seat.token);
    return t;
  }
  let t = open();
  const resume = () => {
    t = open();
  };
  const d = () => save.internal as Inner;
  const act = (
    i: number,
    op: string,
    a: Record<string, unknown> = {},
    v = t.version,
  ) => t.dispatch(seats[i].token, v, { type: "ACT", input: { op, ...a } });
  const view = (i: number) => t.view(seats[i]?.token);
  const info = () =>
    view(-1).info as {
      actionSeat: number;
      dead: { seat: number; cause: Card }[];
      prompt: string | null;
    };
  const own = () => (view(0).privateZone as { cards: string[] }).cards;
  const pass = () => {
    for (let n = 0; n < 3; n++) act(info().actionSeat, "pass");
  };
  const privacy = () => {
    expect(view(-1).privateZone).toBeNull();
    expect(t.view("late").privateZone).toBeNull();
    expect(JSON.stringify(view(-1))).not.toMatch(
      /"(revived|watchers|blindWindow|pile|cards|depth|observedDepths|privateZones|token)":/,
    );
    for (let i = 0; i < 4; i++) expect(view(i).info).toEqual(info());
    if (blind)
      expect(own()).toEqual(save.privateZones[0].cards.map(() => "hidden"));
  };
  const stock = () =>
    [
      ...d().pile,
      ...d().out,
      ...Object.values(d().dead),
      ...save.privateZones.flatMap((h) => h.cards),
      ...(d().pending?.cards ?? []),
    ].sort();
  const before = stock();
  return {
    act,
    privacy,
    save: () => save,
    resume,
    view,
    info,
    pass,
    d,
    stock,
    before,
    hand: () => save.privateZones[0].cards,
  };
}
for (const party of [false, true]) {
  const room = party ? "party" : "ordinary";
  for (const blind of [false, true])
    for (const rescue of [false, true])
      for (const keep of [false, true]) {
        test(
          room +
            " revival hold=" +
            keep +
            " blind=" +
            blind +
            " spare=" +
            rescue,
          () => {
            const x = table(party, blind, rescue);
            x.act(0, "draw");
            if (x.info().prompt === "danger") x.act(0, "forfeit");
            expect(x.d().dead).toEqual({ 0: "hazard" });
            x.act(1, "play", { index: 0 });
            x.pass();
            x.act(0, "contribute", { index: keep ? 2 : 0 });
            expect(x.hand()).toContain("hazard");
            // Only the temporary saved order is fixed after the real shuffle.
            // Preserve every card: there is no RNG control in the server.
            const { pile } = x.d();
            const first = pile.indexOf("hazard");
            expect(first).toBeGreaterThanOrEqual(0);
            [pile[0], pile[first]] = [pile[first], pile[0]];
            x.resume();
            x.privacy();
            x.act(1, "draw");
            x.act(1, "protect", { index: 0 });
            const v = x.save().version;
            expect(() => x.act(1, "revive", { target: 3 })).toThrow();
            expect(x.save().version).toBe(v);
            x.act(1, "revive", { target: 0 });
            const expected: Card[] = [
              ...(keep
                ? ["hold" as const, "hazard" as const]
                : ["cat1" as const]),
              ...(rescue ? ["zombie" as const] : []),
            ];
            function verify() {
              expect(x.d().removed).toEqual(keep ? [] : [0]);
              expect(x.d().dead).toEqual(keep ? {} : { 0: "hazard" });
              expect(x.info().dead).toEqual(
                keep ? [] : [{ seat: 0, cause: "hazard" }],
              );
              expect(x.hand()).toEqual(expected);
              x.privacy();
              expect(x.stock()).toEqual(x.before);
            }
            verify();
            x.resume();
            verify();
            expect(x.d().pending).toMatchObject({
              type: "recover",
              seat: 1,
              cards: ["hazard", "hazard"],
            });
            expect(() => x.act(1, "revive", { target: 0 }, v)).toThrow();
            expect(() => x.act(0, "protect", { index: 0 })).toThrow();
            expect(() => x.act(0, "insert", { depth: 0 })).toThrow();
            expect(x.save().version).toBe(v + 1);
            x.act(1, "insert", { depth: 1 });
            x.resume();
            verify();
            expect(x.d().pending).toMatchObject({
              type: "recover",
              seat: 1,
              cards: ["hazard"],
            });
            x.act(1, "insert", { depth: 2 });
            x.resume();
            verify();
            expect(x.info()).toMatchObject({ prompt: null, actionSeat: 2 });
            expect(x.save().turn).toBe(2);
            expect(x.d().pile.slice(1, 3)).toEqual(["hazard", "hazard"]);
            expect(x.save().version).toBe(v + 3);
          },
        );
      }
  for (const count of [1, 2])
    test(
      room +
        " old save: first legal insert resolves exposed seat; " +
        count +
        " remaining",
      () => {
        const x = table(party, true, true);
        const d = x.d();
        x.save().turn = 1;
        x.save().privateZones[0].cards = ["hazard", "cat1", "zombie"];
        d.pending = {
          type: "recover",
          seat: 1,
          cards: Array<Card>(count).fill("hazard"),
          watchers: [3],
          revived: 0,
          finish: true,
        };
        d.credits = 2;
        x.resume();
        const before = x.stock();
        expect(() => x.act(1, "insert", { depth: 99 })).toThrow();
        expect(x.d().removed).toEqual([]);
        x.act(1, "insert", { depth: 1 });
        x.resume();
        x.privacy();
        expect(x.d().dead).toEqual({ 0: "hazard" });
        expect(x.hand()).toEqual(["cat1", "zombie"]);
        if (count === 2) {
          expect(x.d().pending).toMatchObject({ seat: 1, cards: ["hazard"] });
          x.act(1, "insert", { depth: 2 });
        }
        x.resume();
        x.privacy();
        expect(x.d().pending).toBeNull();
        expect(x.stock()).toEqual(before);
        expect(x.d().credits).toBe(1);
        expect(x.save().turn).toBe(1);
        expect(
          (x.view(3).privateZone as { observedDepths: number[] })
            .observedDepths,
        ).toEqual(count === 1 ? [1] : [1, 2]);
      },
    );
  test(
    room +
      " losing protection while already living still opens a normal rescue window",
    () => {
      const x = table(party, false, true);
      x.save().turn = 1;
      x.save().privateZones[1].cards = ["request"];
      x.resume();
      x.act(1, "play", { index: 0, target: 0 });
      x.pass();
      x.act(0, "give", { index: 0 });
      expect(x.d().dead).toEqual({});
      expect(x.info()).toMatchObject({ actionSeat: 0, prompt: "danger" });
    },
  );
  test(
    room +
      " no retroactive change to unrelated profiles on restored pending action",
    () => {
      const x = table(party, false, true, "zombie-imploding");
      x.save().turn = 1;
      x.save().privateZones[0].cards = ["hazard", "zombie"];
      x.d().pending = {
        type: "recover",
        seat: 1,
        cards: ["hazard"],
        watchers: [],
        revived: 0,
      };
      x.resume();
      x.act(1, "insert", { depth: 0 });
      expect(x.info()).toMatchObject({ actionSeat: 0, prompt: "danger" });
    },
  );
}
