import { expect, test } from "vitest";
import { PrivateTable, type TableData } from "../src/private-table.ts";
import {
  selectedEditionRules,
  type Card,
} from "../../../packages/threshold/src/engine.ts";
const rules = selectedEditionRules();
type H = ReturnType<typeof rules.deal>["privateZones"][number];
type Save = TableData<H>;
type State = {
  pile: Card[];
  dead?: Record<number, Card>;
  removed: number[];
  direction: 1 | -1;
  sharePolicy?: number;
  out: Card[];
  pending?: { type: string; share?: number };
};
function setup(
  party: boolean,
  dir: 1 | -1,
  revival = true,
  card: Card = "share3",
) {
  const crossId = revival ? "zombie-barking" : "original-imploding-barking";
  const dead = dir === 1 ? 1 : 3;
  const seats = [0, 1, 2, 3].map((i) => ({
    id: "participant" + i,
    token: "seat" + i,
    name: "角色" + i,
  }));
  const pos = rules.deal(4, { edition: "cross", crossId });
  pos.privateZones = [
    { cards: [card, "advance"], known: [] },
    ...Array.from({ length: 3 }, () => ({
      cards: ["block" as Card],
      known: [],
    })),
  ];
  const state = pos.internal as State;
  state.direction = dir;
  state.removed = [dead];
  if (revival) state.dead = { [dead]: "hazard" };
  state.pile = ["cat3", "cat4", "hazard", "cat2"];
  let latest: Save = {
    ...pos,
    code: "NX45",
    party,
    version: 1,
    phase: "playing",
    match: 1,
    seats,
    hostId: seats[0].id,
  };
  const start = () => {
    const table = new PrivateTable(
      "NX45",
      party,
      { min: 2, max: 10 },
      rules,
      (s) => {
        latest = s;
      },
      JSON.parse(JSON.stringify(latest)),
    );
    const disconnect = seats.map((s) => table.connect(s.token));
    return { table, disconnect };
  };
  let { table, disconnect } = start();
  const act = (seat: number, op: string, args: Record<string, unknown> = {}) =>
    table.dispatch(seats[seat].token, table.version, {
      type: "ACT",
      input: { op, ...args },
    });
  const view = (seat: number) => table.view(seats[seat]?.token);
  const save = () => latest.internal as State;
  const restored = () => {
    ({ table, disconnect } = start());
  };
  const pass = () => {
    let n = 0;
    for (;;) {
      const d = view(-1).info as { actionSeat: number; prompt: string | null };
      if (d.prompt !== "response") break;
      if (++n > 4) throw Error("unbounded response");
      act(d.actionSeat, "pass");
    }
  };
  const startSharing = () => {
    act(0, "play", { index: 0 });
    pass();
  };
  const finish = () => act(0, "arrange", { order: [2, 0, 1] });
  const assertAccess = (recipients: number[], expected: Card[]) => {
    for (const i of [0, 1, 2, 3]) {
      expect(view(i).privateZone?.known, "private seat " + i).toEqual(
        recipients.includes(i) ? expected : [],
      );
      expect(view(i).info).toEqual(view(-1).info);
    }
    expect(view(-1).privateZone).toBeNull();
    expect(table.view("unknown").privateZone).toBeNull();
    expect(() => table.claim("迟到访客")).toThrow();
    expect(() => table.connect("other")).toThrow();
    expect(JSON.stringify(view(-1))).not.toMatch(
      /"(known|cards|pile|privateZones|share|token|observedDepths)":/,
    );
  };
  return {
    dead,
    save,
    view,
    restored,
    startSharing,
    finish,
    assertAccess,
    act,
    pass,
    block: () => {
      const action = (view(-1).info as { actionSeat: number }).actionSeat;
      act(action, "block", { index: 0 });
      pass();
    },
    legacy: () => {
      delete (latest.internal as State).sharePolicy;
      latest.privateZones[dead].known = [];
      latest.privateZones[2].known = ["hazard", "cat3", "cat4"];
    },
    drop: (i: number) => disconnect[i](),
    turn: () => table.view().turn,
  };
}
for (const party of [false, true])
  for (const dir of [1, -1] as const) {
    const tag = (party ? "party" : "ordinary") + " / " + dir;
    test(
      tag +
        ": only the adjacent retired seat receives the selected order, without taking the turn",
      () => {
        const x = setup(party, dir);
        x.startSharing();
        x.assertAccess([0], ["cat3", "cat4", "hazard"]);
        x.drop(x.dead);
        x.finish();
        x.assertAccess([0, x.dead], ["hazard", "cat3", "cat4"]);
        expect(x.turn()).toBe(0);
        x.restored();
        x.assertAccess([0, x.dead], ["hazard", "cat3", "cat4"]);
        expect(() => x.act(x.dead, "draw")).toThrow();
        x.act(0, "play", { index: 0 });
        x.pass();
        expect(x.turn()).toBe(2);
        x.assertAccess([0, x.dead], ["hazard", "cat3", "cat4"]);
      },
    );
    test(
      tag +
        ": recompute recipients of restored pending orders; do not trust a stale next-live seat",
      () => {
        const x = setup(party, dir);
        x.startSharing();
        const p = x.save().pending!;
        expect(p.type).toBe("arrange");
        p.share = 2;
        delete x.save().sharePolicy;
        x.restored();
        x.assertAccess([0], ["cat3", "cat4", "hazard"]);
        x.finish();
        x.assertAccess([0, x.dead], ["hazard", "cat3", "cat4"]);
      },
    );
    test(
      tag + ": do not redisplay or perpetuate ambiguous old saved previews",
      () => {
        const x = setup(party, dir);
        x.startSharing();
        x.finish();
        // Simulate an old completed action stored against the wrong next-live seat.
        x.legacy();
        x.restored();
        x.assertAccess([], []);
        x.act(0, "play", { index: 0 });
        x.pass();
        x.restored();
        x.assertAccess([], []);
      },
    );

    test(tag + ": no shared preview for canceled actions", () => {
      const x = setup(party, dir);
      x.act(0, "play", { index: 0 });
      x.block();
      x.assertAccess([], []);
      x.restored();
      x.assertAccess([], []);
      expect(x.turn()).toBe(0);
    });
    test(tag + ": ordinary private reordering never shows another seat", () => {
      const x = setup(party, dir, true, "now3");
      x.startSharing();
      x.assertAccess([0], ["cat3", "cat4", "hazard"]);
      x.finish();
      x.restored();
      x.assertAccess([], []);
    });
    test(tag + ": outside revival a removed neighbor remains excluded", () => {
      const x = setup(party, dir, false);
      x.startSharing();
      x.finish();
      x.restored();
      x.assertAccess([0, 2], ["hazard", "cat3", "cat4"]);
    });
  }
