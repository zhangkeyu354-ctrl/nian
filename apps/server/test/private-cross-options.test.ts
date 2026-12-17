import { expect, test } from "vitest";
import { PrivateTable, type TableData } from "../src/private-table.ts";
import {
  selectedEditionRules,
  type Card,
} from "../../../packages/threshold/src/engine.ts";
const rules = selectedEditionRules();
type Hand = ReturnType<typeof rules.deal>["privateZones"][number];
type Internal = {
  pile: Card[];
  out: Card[];
  direction: number;
  pending: unknown;
};
type Own = { cards: Card[]; mimics?: Card[]; known: Card[] };
const profile = "good-imploding";
const actions = ["reverse", "arrange", "bottom"] as const;
function room(party: boolean, holder = 0, blind = false, mode = profile) {
  const pos = rules.deal(
    4,
    mode === "goodEvil"
      ? { edition: mode }
      : { edition: "cross", crossId: mode },
  );
  const d = pos.internal as Internal;
  d.pile = ["cat1", "cat3", "cat2", "hazard", "cat4"];
  pos.privateZones = [
    { cards: ["cat1"], known: [] },
    { cards: ["block"], known: [] },
    { cards: ["cat3"], known: [] },
    { cards: ["cat4"], known: [] },
  ];
  pos.privateZones[holder].cards.unshift("god");
  pos.privateZones[holder].blind = blind;
  const seats = [0, 1, 2, 3].map((i) => ({
    token: "token-" + i,
    id: "id-" + i,
    name: "测试" + i,
  }));
  let save: TableData<Hand> = {
    ...pos,
    code: "C2Z9",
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
    for (const s of seats) t.connect(s.token);
    return t;
  };
  let t = start();
  const resume = () => {
    t = start();
  };
  const act = (
    i: number,
    op: string,
    data: Record<string, unknown> = {},
    version = t.version,
  ) =>
    t.dispatch(seats[i].token, version, {
      type: "ACT",
      input: { op, ...data },
    });
  const view = (i: number) => t.view(seats[i]?.token);
  const own = (i: number) => view(i).privateZone as Own;
  const verifyPrivacy = (recipient?: number) => {
    expect(view(-1).privateZone).toBeNull();
    expect(t.view("late").privateZone).toBeNull();
    expect(JSON.stringify(view(-1))).not.toMatch(
      /"(mimics|privateZones|token|pile|known|cards)":/,
    );
    for (const i of [0, 1, 2, 3]) {
      expect(view(i).info).toEqual(view(-1).info);
      if (i !== recipient) expect(own(i).mimics).toBeUndefined();
      else expect(own(i).mimics).toEqual(expect.arrayContaining([...actions]));
    }
  };
  return {
    act,
    view,
    own,
    verifyPrivacy,
    resume,
    d: () => save.internal as Internal,
    version: () => t.version,
  };
}
for (const party of [false, true]) {
  const label = party ? "party" : "ordinary";
  test(
    label + " choices follow only the visible holder and not the current turn",
    () => {
      const x = room(party, 2);
      x.verifyPrivacy(2);
      x.resume();
      x.verifyPrivacy(2);
      const v = x.version();
      expect(() => x.act(2, "play", { index: 0, as: "bottom" })).toThrow();
      expect(() => x.act(0, "play", { index: 0, as: "bottom" })).toThrow();
      expect(x.version()).toBe(v);
      const y = room(party, 0, true);
      y.verifyPrivacy();
      expect(y.own(0).cards).toEqual(["hidden", "hidden"]);
      y.resume();
      y.verifyPrivacy();
    },
  );
  test(
    label + " mismatched and forbidden options do not spend the privilege",
    () => {
      const x = room(party);
      const v = x.version();
      x.verifyPrivacy(0);
      for (const as of [
        "god",
        "block",
        "devil",
        "bark",
        "tower",
        "hazard",
        "hold",
        "implodeUp",
        "implodeDown",
        "garbage",
        "potluck",
        "now3",
        "copy",
        "__proto__",
        "",
      ]) {
        expect(x.own(0).mimics).not.toContain(as);
        expect(() => x.act(0, "play", { index: 0, as })).toThrow();
        expect(x.version()).toBe(v);
        expect(x.own(0).cards).toEqual(["god", "cat1"]);
      }
      x.resume();
      x.verifyPrivacy(0);
    },
  );
  for (const as of actions)
    for (const blocked of [false, true]) {
      test(label + " private choice " + as + " blocked=" + blocked, () => {
        const x = room(party);
        const start = x.version();
        x.verifyPrivacy(0);
        x.act(0, "play", { index: 0, as });
        x.resume();
        x.verifyPrivacy();
        expect(x.view(0).info).toMatchObject({
          actionSeat: 1,
          prompt: "response",
          godOwner: -1,
        });
        expect(() => x.act(0, "play", { index: 0, as }, start)).toThrow();
        if (blocked) x.act(1, "block", { index: 0 });
        for (const i of blocked ? [2, 3, 0] : [1, 2, 3]) x.act(i, "pass");
        x.resume();
        x.verifyPrivacy();
        if (as === "arrange" && !blocked) {
          expect(x.own(0).known).toEqual(["cat1", "cat3", "cat2"]);
          for (const i of [1, 2, 3]) expect(x.own(i).known).toEqual([]);
          expect(() => x.act(1, "arrange", { order: [2, 1, 0] })).toThrow();
          x.act(0, "arrange", { order: [2, 1, 0] });
        }
        const d = x.d();
        expect(d.pending).toBeNull();
        expect(d.direction).toBe(as === "reverse" && !blocked ? -1 : 1);
        expect(d.pile.slice(0, 3)).toEqual(
          as === "arrange" && !blocked
            ? ["cat2", "cat3", "cat1"]
            : ["cat1", "cat3", "cat2"],
        );
        expect(x.own(0).cards).toEqual(
          as === "bottom" && !blocked ? ["cat1", "cat4"] : ["cat1"],
        );
        expect(x.view(-1).turn).toBe(
          blocked ? 0 : as === "bottom" ? 1 : as === "reverse" ? 3 : 0,
        );
        expect(d.out).toEqual(blocked ? ["block"] : []);
        expect(d.pile).not.toContain("god");
        x.verifyPrivacy();
      });
    }
  test(label + " other source profiles keep their own choices", () => {
    for (const id of ["goodEvil", "good-streaking", "good-barking"]) {
      const x = room(party, 0, false, id);
      const values = x.own(0).mimics;
      // 2025 独立善恶：上帝猫可当本盒适用的功能牌，但不能当末日（good-evil-2025.test.ts 同口径）。
      if (id === "goodEvil") { expect(Array.isArray(values)).toBe(true); expect(values).not.toContain("armageddon"); }
      else
        expect(values).toContain(id === "good-barking" ? "potluck" : "garbage");
      for (const k of actions) expect(values || []).not.toContain(k);
    }
  });
}
