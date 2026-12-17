import { it, expect } from "vitest";
import {
  sample,
  type CutPolicy,
} from "../../../packages/table-tools/src/sample.ts";
import { PrivateTable } from "../src/private-table.ts";
import { roomLab } from "./fixtures/private-table-lab.ts";
const defaults = {
  sample: "normal",
  cost: 2,
  cutoff: 1,
  after: 1,
  returnsAllowed: false,
};
const profile: CutPolicy = {
  minSeats: 2,
  maxSeats: 3,
  stage: "afterAssignment",
  numerator: 1,
  denominator: 2,
  keep: ["protected"],
};
const supply = Array.from({ length: 10 }, (_, i) => ({
  id: String(i),
  family: i < 3 ? "protected" : "other",
  locked: i === 9,
}));
const create = (n: number) => {
  const r = new PrivateTable(
    "LAB2",
    false,
    { min: 2, max: 6 },
    roomLab(),
    () => {},
  );
  const users = Array.from({ length: n }, (_, i) => r.claim("席" + i));
  users.forEach((u) => r.connect(u.token));
  const send = (slot: number, input: unknown, v = r.version) =>
    r.dispatch(users[slot].token, v, { type: "ACT", input });
  const start = (options: object = {}) =>
    r.dispatch(users[0].token, r.version, {
      type: "START",
      options: { ...defaults, ...options },
    });
  const mine = (i: number) => r.view(users[i].token);
  return { r, send, start, mine };
};
it("honors phases, protects tagged and locked stock, and samples at most once", () => {
  const pre = sample(supply, 2, "beforeAssignment", profile, false, () => 0);
  expect(pre.stock).toEqual(supply);
  expect(pre.applied).toBe(false);
  const reduced = sample(
    pre.stock,
    2,
    "afterAssignment",
    profile,
    pre.applied,
    () => 0,
  );
  expect(reduced.stock.map((s) => s.id)).toEqual([
    "0",
    "1",
    "2",
    "6",
    "7",
    "8",
    "9",
  ]);
  expect(
    sample(reduced.stock, 2, "afterAssignment", profile, reduced.applied),
  ).toEqual(reduced);
  expect(sample(supply, 2, "afterAssignment", null, false)).toEqual(pre);
});
it("invalid range, share, entropy or stage never modifies the original", () => {
  const old = structuredClone(supply);
  expect(() => sample(supply, 4, "afterAssignment", profile, false)).toThrow();
  for (const bad of [
    { denominator: 0 },
    { numerator: 0 },
    { minSeats: 3, maxSeats: 2 },
    { numerator: 2.1 },
  ]) {
    expect(() =>
      sample(supply, 2, "afterAssignment", { ...profile, ...bad }, false),
    ).toThrow();
  }
  expect(() =>
    sample(supply, 3, "afterAssignment", profile, false, (n) => n),
  ).toThrow();
  expect(supply).toEqual(old);
});
it.each([2, 3])(
  "normal, pre-allocation and post-allocation are distinct at %i seats",
  (n) => {
    for (const [mode, count] of [
      ["normal", 21],
      ["first", 16],
      ["later", 12],
    ] as const) {
      const { start, r, send } = create(n);
      start({ sample: mode });
      expect(r.view().info).toMatchObject({
        remaining: count,
        sampleDone: mode !== "normal",
      });
      for (let i = 0; i < n - 1; i++) send(i, { op: "retire" });
      expect(r.phase).toBe("finished");
      expect(r.view().info).toMatchObject({ winners: [n - 1] });
    }
  },
);
it("out-of-range choice and unknown configuration fail atomically", () => {
  const { r, start } = create(4);
  const before = r.view();
  for (const opts of [
    { sample: "later" },
    { sample: "first" },
    { sample: "unknown" },
    { cutoff: 4 },
    { after: 0 },
    { cost: 9 },
  ])
    expect(() => start(opts)).toThrow();
  expect(r.view()).toEqual(before);
  start();
  expect(r.phase).toBe("playing");
});
it("private material remains private and invalid exchanges are transactional", () => {
  const { r, start, mine, send } = create(3);
  start();
  const v = mine(0),
    a = v.privateZone!.items;
  const all = v.info as { pool: { id: string }[] };
  const target = all.pool[0].id;
  expect(r.view().privateZone).toBeNull();
  for (const item of a) {
    expect(JSON.stringify(r.view())).not.toContain(item.id);
    expect(JSON.stringify(mine(1))).not.toContain(item.id);
  }
  const act = { op: "trade", payment: [a[0].id, a[1].id], target };
  for (const bad of [
    { ...act, payment: [a[0].id, a[3].id] },
    { ...act, payment: [a[0].id, a[0].id] },
    { ...act, target: a[1].id },
    { ...act, payment: [target, a[1].id] },
  ]) {
    expect(() => send(0, bad)).toThrow();
    expect(mine(0)).toEqual(v);
  }
  expect(() => send(1, act)).toThrow();
  send(0, act);
  expect(mine(0).privateZone!.items.length).toBe(3);
  expect(() => send(0, act, v.version)).toThrow();
  expect(() => send(0, act)).toThrow();
});
it("disabled switches reject return and exchange; changing the cut line preserves ties", () => {
  const { r, start, send } = create(4);
  start({ cost: 0, cutoff: 2 });
  expect(() => send(0, { op: "trade" })).toThrow();
  send(0, { op: "retire" });
  expect(() => send(1, { op: "restore", slot: 0 })).toThrow();
  send(1, { op: "retire" });
  expect(r.view().info).toMatchObject({ winners: [2, 3] });
});
it("honors a successful return before settling; cannot return an active slot or restore twice", () => {
  const { r, start, send } = create(3);
  start({ returnsAllowed: true, after: 2 });
  send(0, { op: "retire" });
  expect(r.phase).toBe("playing");
  expect(() => send(1, { op: "restore", slot: 1 })).toThrow();
  send(1, { op: "restore", slot: 0 });
  expect(r.view().turn).toBe(2);
  expect(() => send(2, { op: "restore", slot: 0 })).toThrow();
  send(2, { op: "retire" });
  expect(r.view().info).toMatchObject({ winners: [0, 1], restored: true });
});
