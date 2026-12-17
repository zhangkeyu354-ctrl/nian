import { expect, test } from "vitest";
import {
  createThreshold,
  revivalConfig,
  selectedEditionRules,
  type Card,
} from "../src/engine.ts";

type Mode = Parameters<typeof revivalConfig>[0];
type Stock = {
  pile: Card[];
  out: Card[];
  sidelined: Card[];
  dead: Record<number, Card>;
  removed: number[];
  companion?: { shield: boolean; flips: Card[]; won: boolean };
  pending?: { type: string; cards?: Card[] };
};
const rules = selectedEditionRules();
const stock = (s: ReturnType<typeof rules.deal>) => s.internal as Stock;
function rotateSeed(seed: number) {
  return (n: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed % n;
  };
}
const cases: { edition: Mode; n: number; short: boolean; left: number }[] = [];
for (const n of [2, 3, 4, 5, 6, 7, 8, 9]) {
  cases.push({
    edition: n <= 6 ? "apocalypse" : "apocalypseParty",
    n,
    short: false,
    left: [16, 22, 28, 34, 40, 41, 42, 43][n - 2],
  });
}
for (const edition of ["fourth", "fourthParty"] as const) {
  for (const n of [2, 3, 4, 5]) {
    cases.push({
      edition,
      n,
      short: false,
      left: (edition === "fourth" ? [42, 44, 38, 32] : [37, 39, 52, 46])[n - 2],
    });
    if (n < 5 || edition === "fourthParty")
      cases.push({ edition, n, short: true, left: [16, 22, 28, 34][n - 2] });
  }
}
cases.push({ edition: "zombieCompanion", n: 2, short: false, left: 10 });
test.each(cases)(
  "$edition n=$n short=$short: count every zone before the first turn",
  ({ edition, n, short, left }) => {
    const s = rules.deal(n, { edition, short, starter: n - 1 }),
      d = stock(s);
    const guards = s.privateZones.map((h) => h.cards[0]);
    expect(s.privateZones).toHaveLength(n);
    expect(
      s.privateZones.every(
        (h) => h.cards.length === 8 && !h.cards.includes("hazard"),
      ),
    ).toBe(true);
    expect(guards.filter((c) => c === "zombie")).toHaveLength(Math.min(n, 5));
    expect(guards.filter((c) => c === "recover")).toHaveLength(
      Math.max(0, n - 5),
    );
    expect(d.pile).toHaveLength(left);
    expect(d.pile.filter((k) => k === "hazard")).toHaveLength(
      n - 1 + Number(edition === "zombieCompanion"),
    );
    const ordinary = [
      ...s.privateZones.flatMap((h) => h.cards.slice(1)),
      ...d.pile.filter((k) => k !== "hazard"),
      ...d.sidelined,
    ];
    expect(ordinary).not.toContain("zombie");
    expect(ordinary).not.toContain("recover");
    expect(d.sidelined).not.toContain("hazard");
    const count = (k: Card) => ordinary.filter((c) => c === k).length;
    if (edition.startsWith("apocalypse")) {
      expect(ordinary).toHaveLength(n < 7 ? 78 : n === 7 ? 88 : 112);
      expect(
        ["zCat1", "zCat2", "zCat3", "zCat4"].map((k) => count(k as Card)),
      ).toEqual([4, 4, 4, 4]);
      expect(
        ["cat1", "cat2", "cat3", "cat4", "cat5", "wild"].map((k) =>
          count(k as Card),
        ),
      ).toEqual([0, 0, 0, 0, 0, 0]);
      expect(count("clone")).toBe(3);
      expect(count("dig")).toBe(4);
      expect(count("targeted")).toBe(n < 7 ? 0 : n === 7 ? 3 : 5);
      expect(count("bottom")).toBe(n < 7 ? 0 : n === 7 ? 4 : 7);
    } else if (edition === "zombieCompanion") {
      expect(ordinary).toHaveLength(22);
      expect(d.companion).toEqual({ shield: true, won: false, flips: [] });
      expect(d.sidelined).toEqual([]);
      expect(s.turn).toBe(1);
    } else {
      const base = edition === "fourth" ? 46 : n <= 3 ? 41 : 60;
      expect(ordinary).toHaveLength(base + (n === 2 ? 9 : 17));
      expect([
        count("clone"),
        count("dig"),
        count("clair"),
        count("shuffleNow"),
      ]).toEqual([2, 4, 2, 1]);
      expect([
        count("deadAttack"),
        count("grave"),
        count("feed"),
        count("super"),
      ]).toEqual(n === 2 ? [0, 0, 0, 0] : [3, 1, 2, 2]);
      expect(count("block")).toBe(edition === "fourth" || n >= 4 ? 5 : 4);
      if (!short) expect(d.sidelined).toEqual([]);
    }
    const info = rules.publicInfo!(s);
    expect(info).toMatchObject({
      edition,
      short,
      remaining: left,
      actionSeat: n - 1,
    });
    for (const k of [
      "sidelined",
      "privateZones",
      "pile",
      "out",
      "protections",
      "observed",
    ])
      expect(info).not.toHaveProperty(k);
  },
);
test("only supported boxes, player counts and combinations can be started", () => {
  for (const [edition, n, extra] of [
    ["zombieCompanion", 3, {}],
    ["zombieCompanion", 2, { starter: 3 }],
    ["zombieCompanion", 2, { short: true }],
    ["fourth", 5, { short: true }],
    ["fourth", 6, {}],
    ["fourthParty", 6, {}],
    ["apocalypse", 7, {}],
    ["apocalypse", 3, { short: true }],
    ["apocalypseParty", 6, {}],
    ["apocalypseParty", 10, {}],
    ["apocalypse", 6, { dualRisk: true }],
    ["zombie", 2, { starter: 2 }],
  ] as const)
    expect(() => rules.deal(n, { edition, ...extra })).toThrow();
  const s = rules.deal(2, { edition: "zombieCompanion", starter: 2 });
  expect(s.turn).toBe(1);
  expect(stock(s).companion!.flips).toHaveLength(1);
  expect(() => rules.apply(s, 2, { op: "draw" })).toThrow();
  const basic = rules.deal(2, { edition: "zombie" });
  expect(stock(basic).pile).toHaveLength(9);
  expect(stock(basic).companion).toBeUndefined();
});
test("starting protection mix is shuffled rather than tied to high or low seat numbers", () => {
  const places = new Set<number>();
  for (let i = 1; i <= 64; i++) {
    const s = createThreshold({
      ...revivalConfig("apocalypse", 6),
      rng: rotateSeed(i),
    }).deal(6);
    places.add(s.privateZones.findIndex((h) => h.cards[0] === "recover"));
  }
  expect(places.size).toBe(6);
});

function scene(edition: Mode, hands: Card[][], pile: Card[]) {
  let s = rules.deal(hands.length, { edition });
  s.privateZones = hands.map((cards) => ({ cards: cards.slice(), known: [] }));
  stock(s).pile = pile.slice();
  return {
    get state() {
      return s;
    },
    get stock() {
      return stock(s);
    },
    get info() {
      return rules.publicInfo!(s) as {
        actionSeat: number;
        prompt: string | null;
      };
    },
    get hands() {
      return s.privateZones.map((h) => h.cards);
    },
    own(i: number) {
      return rules.ownInfo!(s, i);
    },
    act(i: number, op: string, more = {}) {
      expect(rules.canAct!(s, i, { op, ...more })).toBe(true);
      s = rules.apply(s, i, { op, ...more });
    },
    passAll() {
      let t = 0;
      while (this.info.prompt === "response") {
        if (++t > hands.length) throw Error("response chain stalled");
        this.act(this.info.actionSeat, "pass");
      }
    },
  };
}
const helper = "zombieCompanion";
test("the common role cannot be targeted or operated and rotates each extra turn publicly", () => {
  const b = scene(
    helper,
    [["pressure", "request", "cat1", "cat1"], ["zombie"]],
    ["scan", "advance", "hazard", "hazard"],
  );
  expect(() =>
    rules.apply(b.state, 0, { op: "play", index: 1, target: 2 }),
  ).toThrow();
  expect(() =>
    rules.apply(b.state, 0, { op: "combo", indices: [2, 3], target: 2 }),
  ).toThrow();
  expect(rules.canAct!(b.state, 2, { op: "draw" })).toBe(false);
  b.act(0, "play", { index: 0 });
  b.passAll();
  expect(b.info).toMatchObject({
    actionSeat: 1,
    credits: 1,
    companion: { shield: true, flips: ["scan", "advance"], dead: false },
  });
  expect(b.stock.pile).toEqual(["hazard", "hazard", "scan", "advance"]);
  expect(b.hands).toEqual([["request", "cat1", "cat1"], ["zombie"]]);
});
test("the helper revives a defeated human, retaining the hand and returning both risks at the bottom", () => {
  const b = scene(
    helper,
    [["cat1"], ["advance"]],
    ["hazard", "hazard", "scan"],
  );
  b.act(0, "draw");
  expect(b.hands[0]).toEqual(["cat1"]);
  expect(b.info).toMatchObject({
    actionSeat: 1,
    dead: [],
    companion: { flips: ["hazard"], shield: false, won: false },
  });
  expect(b.stock.pile).toEqual(["scan", "hazard", "hazard"]);
  expect(b.stock.out).toEqual(["zombie"]);
});
test("shield then death on successive forced flips; restoring the public seat never invents a third hand or second shield", () => {
  const b = scene(helper, [["pressure"], ["zombie"]], ["hazard", "hazard"]);
  b.act(0, "play", { index: 0 });
  b.passAll();
  expect(b.info).toMatchObject({
    actionSeat: 1,
    credits: 1,
    dead: [{ seat: 2, cause: "hazard" }],
    companion: { shield: false, dead: true, flips: ["hazard", "hazard"] },
  });
  b.act(1, "draw");
  b.act(1, "protect", { index: 0 });
  expect(() => rules.apply(b.state, 1, { op: "revive", target: 0 })).toThrow();
  b.act(1, "revive", { target: 2 });
  b.act(1, "insert", { depth: 0 });
  b.act(1, "insert", { depth: 1 });
  expect(b.info).toMatchObject({
    actionSeat: 0,
    dead: [],
    companion: { shield: false, dead: false },
  });
  expect(b.hands).toHaveLength(2);
  expect(b.stock.pile).toEqual(["hazard", "hazard"]);
});
test("the public seat can win, or die and leave a single human winner", () => {
  const alone = scene(helper, [[], []], ["hazard", "scan", "hazard"]);
  alone.act(0, "draw");
  expect(alone.state.ranking).toBeNull();
  alone.act(1, "draw");
  expect(alone.info).toMatchObject({ winnerSeat: 2, companion: { won: true } });
  expect(alone.state.turn).toBeNull();
  expect(alone.state.ranking).toEqual([1, 0]);
  const person = scene(helper, [[], []], ["hazard", "hazard"]);
  person.stock.companion!.shield = false;
  person.act(0, "draw");
  expect(person.info).toMatchObject({
    winnerSeat: 1,
    companion: { won: false, dead: true },
  });
  expect(person.state.ranking).toEqual([1, 0]);
});
test("defeated players can block, then play an instant shuffle without assuming the living turn", () => {
  const b = scene(
    helper,
    [["block", "shuffleNow"], ["pressure"]],
    ["hazard", "scan", "hazard"],
  );
  b.act(0, "draw");
  b.act(1, "play", { index: 0 });
  b.act(0, "block", { index: 0 });
  b.passAll();
  expect(b.info).toMatchObject({ actionSeat: 1, credits: 1 });
  b.act(0, "play", { index: 0 });
  b.passAll();
  expect(b.info).toMatchObject({ actionSeat: 1, credits: 1 });
  expect(b.hands[0]).toEqual([]);
  expect(rules.canAct!(b.state, 0, { op: "draw" })).toBe(false);
});
test("a defeated player may start an instant transfer to self; only living hands contribute", () => {
  const b = scene(
    "fourth",
    [["feed"], ["scan", "mix"], ["cat2"], ["cat3"]],
    ["hazard", "hazard", "hazard"],
  );
  b.act(0, "draw");
  expect(() =>
    rules.apply(b.state, 0, { op: "play", index: 0, target: 1 }),
  ).toThrow();
  b.act(0, "play", { index: 0, target: 0 });
  b.passAll();
  for (const i of [1, 2, 3]) b.act(i, "contribute", { index: 0 });
  expect(b.hands).toEqual([["scan", "cat2", "cat3"], ["mix"], [], []]);
  expect(b.info).toMatchObject({
    actionSeat: 1,
    dead: [{ seat: 0, cause: "hazard" }],
  });
});
test("a dead observer learns only the permitted pair of insertion depths; other clients cannot read them", () => {
  const b = scene(
    "fourth",
    [["clair", "clair"], ["scan"], ["zombie"], ["cat1"]],
    ["hazard", "hazard", "hazard", "mix"],
  );
  b.act(0, "draw");
  b.act(1, "draw");
  b.act(2, "draw");
  b.act(2, "protect", { index: 0 });
  b.act(2, "revive", { target: 1 });
  expect(b.stock.removed).toEqual([0]);
  expect(b.own(0).mayWatch).toBe(true);
  b.act(0, "watch", { index: 0 });
  expect(b.own(0).mayWatch).toBeUndefined();
  expect(() => rules.apply(b.state, 0, { op: "watch", index: 0 })).toThrow();
  b.act(2, "insert", { depth: 1 });
  b.act(2, "insert", { depth: 2 });
  expect(b.own(0).observedDepths).toEqual([1, 2]);
  for (const i of [1, 2, 3]) expect(b.own(i).observedDepths).toBeUndefined();
  expect(JSON.stringify(b.info)).not.toContain("observed");
});
test("a plain protection and a copy of it never revive a dead player; only the revival protection does", () => {
  for (const kind of ["recover", "zombie", "clone"] as const) {
    const b = scene(
      "apocalypse",
      [["cat1"], ["recover", "zombie", "clone"], [], [], [], []],
      ["hazard", "hazard", "cat2", "hazard", "hazard", "hazard"],
    );
    if (kind === "clone") b.stock.out.push("recover");
    b.act(0, "draw");
    b.act(1, "draw");
    b.act(1, "protect", { index: b.hands[1].indexOf(kind) });
    if (kind === "zombie") {
      expect(b.info.prompt).toBe("revive");
      b.act(1, "revive", { target: 0 });
      b.act(1, "insert", { depth: 0 });
    } else expect(b.info.prompt).toBe("recover");
    b.act(1, "insert", { depth: 0 });
    expect(b.stock.removed).toEqual(kind === "zombie" ? [] : [0]);
    expect(b.stock.out.at(-1)).toBe(kind);
  }
});
test("all supported profiles finish with conserved risks and no non-human wait states across seeded replays", () => {
  for (const { n, edition, short } of cases)
    for (let seed = 1; seed <= 10; seed++) {
      const r = createThreshold({
        ...revivalConfig(edition, n),
        rng: rotateSeed(seed),
      });
      let x = r.deal(n, {
          short,
          starter: seed % (n + Number(edition === helper)),
        }),
        actions = 0;
      while (x.ranking === null) {
        if (++actions > 210) throw Error(edition + " stalled");
        const d = stock(x),
          p = d.pending;
        const inFlight =
          p?.type === "danger" || p?.type === "revive"
            ? 1
            : p?.type === "recover"
              ? (p.cards?.length ?? 1)
              : 0;
        const risks =
          Object.keys(d.dead).length +
          d.pile.filter((c) => c === "hazard").length +
          inFlight;
        if (risks !== n - 1 + Number(edition === helper))
          throw Error(edition + " risk invariant");
        const who = x.turn!;
        if (!(who >= 0 && who < n)) throw Error("not a human seat");
        const hand = x.privateZones[who].cards;
        const act = !p
          ? { op: "draw" }
          : p.type === "danger"
            ? {
                op: "protect",
                index: ["zombie", "recover", "clone"]
                  .map((k) => hand.indexOf(k as Card))
                  .find((i) => i >= 0),
              }
            : p.type === "revive"
              ? { op: "revive", target: d.removed[0] }
              : { op: "insert", depth: 0 };
        x = r.apply(x, who, act);
      }
      expect(x.ranking!.slice().sort((a, b) => a - b)).toEqual(
        Array.from({ length: n }, (_, i) => i),
      );
      expect(x.turn).toBeNull();
    }
});
