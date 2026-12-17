import { test, expect } from "vitest";
import {
  createWorkshop,
  type Exhibit,
  type Item,
  type Workshop,
} from "../src/workshop.ts";

// Independent community-art workshop. No commercial deck or edition names.
// A sign-up badge unlocks three exhibits, two joined by a shared dependency.
const badge = (id: string): Item => ({ id, effect: "badge" });
const fixture: Exhibit[] = [
  { needs: [], items: [badge("ticket")] },
  { needs: [0], items: [badge("clay"), badge("ink"), badge("glass")] },
  { needs: [0], items: [badge("chalk")] },
  { needs: [0], items: [badge("leaf"), badge("stone")] },
  {
    needs: [1, 3],
    items: [badge("wind"), badge("wave"), badge("flag"), badge("soil")],
  },
  {
    needs: [2, 4],
    items: [
      { id: "curate", effect: "share" },
      { id: "gift", effect: "move" },
      { id: "tour", effect: "orbit" },
      badge("ribbon"),
    ],
    retire: ["ticket"],
  },
];
const api = createWorkshop(fixture);
function restore(s: Workshop): Workshop {
  return JSON.parse(JSON.stringify(s));
}
// Test oracle only: the player receives slot numbers, not the mapping.
function inspect(s: Workshop, node: number, seat = 1) {
  const pending = api.grant(s, seat);
  const slot = pending.prompt!.doors.indexOf(node);
  expect(slot).toBeGreaterThanOrEqual(0);
  return api.submit(pending, seat, { slot });
}
function unlock(s: Workshop, node: number, to = 1) {
  return api.submit(inspect(s, node), 1, { choice: 0, to });
}
function staged(count = 4) {
  let s = api.begin(count);
  for (const node of [0, 3, 1, 4, 2]) s = unlock(s, node);
  expect(s.prompt).toBeNull();
  expect(s.collection.history).toEqual([0, 3, 1, 4, 2]);
  expect(api.inventory(s.collection)).toHaveLength(11);
  return inspect(s, 5);
}

test("a prerequisite never creates a grant, and one grant exposes one exhibit to the chosen seat alone", () => {
  const s = unlock(api.begin(4), 0);
  expect(s.prompt).toBeNull();
  expect(() => api.submit(s, 1, { slot: 0 })).toThrow();
  const p = api.grant(s, 2);
  expect(p.prompt!.doors.toSorted()).toEqual([1, 2, 3]);
  expect(api.own(p, 2)).toEqual({ available: 3 });
  expect(api.own(p, 0)).toBeNull();
  expect(() => api.grant(p, 1)).toThrow();
  expect(() => api.finish(p)).toThrow();
  expect(() => api.leave(p, 2)).toThrow();
  for (const invalid of [
    null,
    [],
    { grant: 1 },
    { slot: 3 },
    { slot: -1 },
    { slot: 0.1 },
    { slot: "1" },
    { slot: NaN },
    { slot: Infinity },
    { slot: true },
    { slot: 0, seat: 2 },
    { slot: 0, door: 4 },
  ])
    expect(() => api.submit(p, 2, invalid)).toThrow();
  expect(() => api.submit(p, 0, { slot: 0 })).toThrow();
  expect(() => api.submit(p, 2, { choice: 0, to: 1 })).toThrow();
  const chosen = api.submit(restore(p), 2, {
    slot: p.prompt!.doors.indexOf(1),
  });
  expect(api.own(chosen, 2)?.choices?.map((item) => item.id)).toEqual([
    "clay",
    "ink",
    "glass",
  ]);
  expect(api.own(chosen, 1)).toBeNull();
  expect(JSON.stringify(api.visible(chosen))).not.toMatch(
    /ink|chalk|clay|glass|doors|revision|ticket.*ticket/,
  );
  expect(() => api.submit(chosen, 2, { slot: 1 })).toThrow();
  expect(() => api.submit(chosen, 1, { choice: 1, to: 1 })).toThrow();
  expect(() => api.submit(chosen, 2, { choice: 1, to: 1, actor: 2 })).toThrow();
  expect(() => api.finish(chosen)).toThrow();
  const copy = api.own(chosen, 2)!.choices!;
  copy[0].id = "changed";
  const out = api.submit(restore(chosen), 2, { choice: 1, to: 0 });
  expect(api.visible(out)).toEqual({
    completed: 2,
    waiting: null,
    badges: [
      { id: "ticket", seat: 1 },
      { id: "ink", seat: 0 },
    ],
  });
  expect(api.inventory(api.finish(out))).toEqual([
    "ticket",
    "clay",
    "ink",
    "glass",
  ]);
  expect(api.discarded(out)).toEqual(["clay", "glass"]);
  expect(() => api.submit(out, 2, { choice: 1, to: 0 })).toThrow();
  expect(s.collection.history).toEqual([0]);
});

test("all valid topological orders are admitted, but a dependent exhibit never opens early", () => {
  let count = 0;
  function walk(s: Workshop) {
    const nodes = s.collection.history;
    if (nodes.length === 5) {
      count++;
      expect(api.grant(s, 1).prompt!.doors).toEqual([5]);
      expect(s.prompt).toBeNull();
      return;
    }
    const p = api.grant(s, 1);
    expect(p.prompt!.doors).not.toContain(5);
    if (!nodes.includes(1) || !nodes.includes(3))
      expect(p.prompt!.doors).not.toContain(4);
    for (const node of p.prompt!.doors) walk(unlock(s, node));
  }
  walk(api.begin(2));
  expect(count).toBe(8);
});

for (const count of [2, 3, 4, 5])
  test(
    count +
      " seats: distributing a nonmultiple cannot give anyone another until this pass is full",
    () => {
      const s = staged(count);
      const seats = [0, 1, 2, 3].map((n) => n % count);
      const before = restore(s);
      const badges = api.own(s, 1)!.badgeIds!;
      expect(badges).toEqual(["leaf", "clay", "wind", "chalk"]);
      for (const invalid of [
        [0, 0, 1, 1],
        [],
        [1, 0],
        [0, 1, 0, 0],
        [0, 1, 1, count],
        [...seats, 0],
        null,
      ]) {
        expect(() =>
          api.submit(s, 1, { choice: 0, badges, seats: invalid }),
        ).toThrow();
        expect(s).toEqual(before);
      }
      const done = api.submit(restore(s), 1, { choice: 0, badges, seats });
      expect(done.badges.map((m) => m.seat)).toEqual(seats);
      expect(done.badges.map((m) => m.id)).not.toContain("ticket");
      expect(api.inventory(done.collection)).not.toContain("ticket");
      expect(api.inventory(done.collection)).toHaveLength(14);
      expect(api.discarded(done)).toContain("gift");
      expect(api.discarded(done)).not.toContain("curate");
      expect(() => api.grant(done, 0)).toThrow();
    },
  );

test("replacement also applies when the redistribution action is discarded instead of used", () => {
  const s = staged();
  expect(() => api.submit(s, 1, { choice: 1, badge: "wind", to: 1 })).toThrow();
  expect(() =>
    api.submit(s, 1, { choice: 1, badge: "ticket", to: 3 }),
  ).toThrow();
  const done = api.submit(s, 1, { choice: 1, badge: "wind", to: 3 });
  expect(done.badges.map((m) => m.seat)).toEqual([1, 1, 3, 1]);
  expect(api.discarded(done)).toContain("curate");
  expect(api.discarded(done)).not.toContain("gift");
  expect(api.inventory(done.collection)).not.toContain("ticket");
  expect(api.inventory(done.collection)).toContain("curate");
  expect(api.inventory(done.collection)).toContain("gift");
  expect(api.inventory(done.collection)).toHaveLength(14);
});

test("leaving removes only that seat's badges and excludes it from both directions and allocation", () => {
  let active = api.begin(4);
  for (const [node, to] of [
    [0, 1],
    [1, 0],
    [2, 1],
    [3, 2],
    [4, 3],
  ])
    active = unlock(active, node, to);
  const left = api.leave(active, 2);
  expect(left.badges.map((b) => b.id)).not.toContain("leaf");
  expect(() => api.grant(left, 2)).toThrow();
  const s = inspect(left, 5);
  for (const invalid of [
    { choice: 1, badge: "wind", to: 2 },
    { choice: 3, to: 2 },
    { choice: 0, badges: ["clay", "chalk", "wind"], seats: [0, 1, 2] },
    { choice: 2, direction: 0 },
    { choice: 2, direction: "-1" },
  ])
    expect(() => api.submit(s, 1, invalid)).toThrow();
  expect(
    api.submit(s, 1, { choice: 2, direction: 1 }).badges.map((b) => b.seat),
  ).toEqual([1, 3, 0]);
  expect(
    api.submit(s, 1, { choice: 2, direction: -1 }).badges.map((b) => b.seat),
  ).toEqual([3, 0, 1]);
  expect(
    api
      .submit(s, 1, {
        choice: 0,
        badges: ["clay", "chalk", "wind"],
        seats: [1, 0, 3],
      })
      .badges.map((b) => b.seat),
  ).toEqual([1, 0, 3]);
});

test("server-only carry is a detached history, not a new deal, user ID or badge projection", () => {
  const first = unlock(unlock(api.begin(3), 0), 1);
  const prev = api.finish(first);
  expect(Object.keys(prev).sort()).toEqual(["history", "revision"]);
  const next = api.begin(5, JSON.parse(JSON.stringify(prev)));
  prev.history.length = 0;
  expect(api.inventory(next.collection)).toEqual([
    "ticket",
    "clay",
    "ink",
    "glass",
  ]);
  expect(api.visible(next)).toEqual({
    waiting: null,
    badges: [],
    completed: 2,
  });
  expect(api.discarded(next)).toEqual([]);
  expect(next.live).toEqual([true, true, true, true, true]);
  expect(next.used).toEqual([]);
  expect(api.grant(next, 3).prompt!.doors.toSorted()).toEqual([2, 3]);
  expect(first.badges).toHaveLength(2);
  expect(api.begin(3).collection.history).toEqual([]);
});

test("a copy of a stage cannot be rebound to an incompatible catalogue or invalid dependency", () => {
  const original = structuredClone(fixture);
  const isolated = createWorkshop(original);
  const p = isolated.grant(isolated.begin(2), 0);
  original[0].items[0].id = "modified";
  expect(
    isolated.own(isolated.submit(p, 0, { slot: 0 }), 0)?.choices?.[0].id,
  ).toBe("ticket");
  expect(() => createWorkshop(original).validate(restore(p))).toThrow();
  for (const history of [
    [1],
    [0, 0],
    [0, 1, 4],
    [0, 1, 2, 3, 5],
    [0, -1],
    [0, 2.5],
  ]) {
    expect(() =>
      api.begin(3, { revision: p.collection.revision, history }),
    ).toThrow();
  }
  for (const broken of [
    [],
    [{ needs: [0], items: [badge("x")] }],
    [{ needs: [], items: [badge("x"), badge("x")] }],
    [{ needs: [], items: [] }],
    [{ needs: [], items: [badge("x")], retire: ["ghost"] }],
    [
      { needs: [], items: [badge("x")] },
      { needs: [], items: [badge("y")], retire: ["x"] },
    ],
  ])
    expect(() => createWorkshop(broken)).toThrow();
});
test("a corrupted pending reveal never discloses a future item", () => {
  const s = api.grant(unlock(api.begin(4), 0), 1);
  for (const patch of [
    { door: 4 },
    { doors: [1, 1, 3] },
    { doors: [1] },
    { doors: [1, 2, 5] },
    { seat: -1 },
    { seat: 5 },
  ]) {
    const bad = restore(s);
    Object.assign(bad.prompt!, patch);
    expect(() => api.own(bad, 1)).toThrow();
    expect(() => api.submit(bad, 1, { slot: 0 })).toThrow();
  }
  const bad = restore(s);
  bad.badges[0].id = "curate";
  expect(() => api.visible(bad)).toThrow();
});

test("empty stage and no eligible target use explicit neutral actions without manufacturing a mark", () => {
  const stage = createWorkshop([
    {
      needs: [],
      items: [
        { id: "q", effect: "share" },
        { id: "m", effect: "move" },
      ],
    },
  ]);
  const s = stage.submit(stage.grant(stage.begin(2), 0), 0, { slot: 0 });
  expect(() => stage.submit(s, 0, { choice: 1, to: 1, badge: 0 })).toThrow();
  expect(stage.submit(s, 0, { choice: 1 }).badges).toEqual([]);
  expect(
    stage.submit(s, 0, { choice: 0, badges: [], seats: [] }).badges,
  ).toEqual([]);
  expect(() =>
    stage.submit(s, 0, { choice: 0, badges: [], seats: [1] }),
  ).toThrow();
});

test("manual allocation order is independent from original display order, with no lost or doubled badge", () => {
  const s = staged(2);
  const seats = [0, 1, 0, 1];
  const badges = ["clay", "chalk", "leaf", "wind"];
  for (const bad of [
    ["clay", "clay", "leaf", "wind"],
    ["ticket", "chalk", "leaf", "wind"],
    ["clay", "chalk", "leaf"],
    ["clay", "foo", "leaf", "wind"],
  ])
    expect(() => api.submit(s, 1, { choice: 0, badges: bad, seats })).toThrow();
  const out = api.submit(s, 1, { choice: 0, badges, seats });
  expect(out.badges).toEqual([
    { id: "leaf", seat: 0 },
    { id: "clay", seat: 0 },
    { id: "wind", seat: 1 },
    { id: "chalk", seat: 1 },
  ]);
  expect(api.own(s, 1)!.badgeIds).toEqual(["leaf", "clay", "wind", "chalk"]);
});
