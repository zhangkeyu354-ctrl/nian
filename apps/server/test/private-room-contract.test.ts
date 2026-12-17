import { it, expect } from "vitest";
import {
  PrivateTable,
  type TableRules,
  type TableData,
} from "../src/private-table.ts";
const rules: TableRules<string | null> = {
  deal(n) {
    return {
      privateZones: Array.from({ length: n }, (_, i) => "fixture" + i),
      turn: 0,
      ranking: null,
    };
  },
  ownInfo(x, i) {
    return i === 0 ? null : x.privateZones[i];
  },
  apply() {
    throw Error("not used");
  },
};
const limits = { min: 2, max: 10 };
function create(party = false) {
  let stored: TableData<string | null> | undefined;
  const r = new PrivateTable("ZZY2", party, limits, rules, (s) => (stored = s));
  const [a, b] = ["A", "B"].map((s) => r.claim(s));
  r.connect(a.token);
  const off = r.connect(b.token);
  return { r, a, b, off, state: () => stored! };
}
it("a projection intentionally returning null must not fall back to the full private data", () => {
  const { r, a, b } = create();
  r.dispatch(a.token, r.version, { type: "START" });
  expect(r.view(a.token).privateZone).toBeNull();
  expect(r.view(b.token).privateZone).toBe("fixture1");
  expect(r.view().privateZone).toBeNull();
});
it("host transfer rejects self, guest, stale revision, non-member and offline seats", () => {
  const { r, a, b, off } = create();
  const revision = r.version;
  const transfer = (token: string, playerId: string, v = revision) =>
    r.dispatch(token, v, { type: "TRANSFER", playerId });
  expect(() => transfer(a.token, a.playerId)).toThrow();
  expect(() => transfer(a.token, "other")).toThrow();
  expect(() => transfer(b.token, b.playerId)).toThrow();
  expect(() => transfer(a.token, b.playerId, revision - 1)).toThrow();
  off();
  expect(() => transfer(a.token, b.playerId)).toThrow();
  expect(r.version).toBe(revision);
  expect(r.view().hostId).toBe(a.playerId);
  r.connect(b.token);
  transfer(a.token, b.playerId);
  expect(r.view().hostId).toBe(b.playerId);
  expect(() => transfer(a.token, a.playerId, r.version)).toThrow();
});
it("the party transport owns the title, not local buttons", () => {
  const { r, a, b } = create(true);
  expect(() =>
    r.dispatch(a.token, r.version, { type: "TRANSFER", playerId: b.playerId }),
  ).toThrow();
  r.syncPartyHost(b.playerId);
  expect(r.view().hostId).toBe(b.playerId);
});
it("bad snapshots cannot create a live seat", () => {
  const { state } = create();
  for (const changes of [
    { version: NaN },
    { version: -1 },
    { match: 0.3 },
    { seats: [] },
    { party: 1 },
  ])
    expect(
      () =>
        new PrivateTable(
          "ZZY2",
          false,
          limits,
          rules,
          () => {},
          Object.assign({}, state(), changes),
        ),
    ).toThrow();
});
