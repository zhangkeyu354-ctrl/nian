import { expect, test } from "vitest";
import { selectedEditionRules } from "../../../packages/threshold/src/engine.ts";
import {
  PrivateTable,
  privateTableParty,
  type TableData,
} from "../src/private-table.ts";
const rules = selectedEditionRules();
type H = ReturnType<typeof rules.deal>["privateZones"][number];
const options = { edition: "journal" };
const limits = { min: 2, max: 10 },
  saveCommand = { type: "SAVE_FIRST_WIN" };
for (const n of [2, 3, 4, 5]) {
  test(
    "journal only: " +
      n +
      " players, server deal stays independent of recorded wins or other profiles",
    () => {
      const s = rules.deal(n, options);
      expect(rules.publicInfo!(s)).toMatchObject({
        edition: "journal",
        short: n === 2,
        counts: Array(n).fill(4),
        remaining: [25, 35, 32, 29][n - 2],
      });
      const d = s.internal as {
        pile: string[];
        sidelined: string[];
        relaySeat?: number;
      };
      expect(d.pile.filter((c) => c === "hazard")).toHaveLength(n - 1);
      expect(d.sidelined).toHaveLength(n === 2 ? 11 : 0);
      expect(d.sidelined).not.toContain("hazard");
      expect(d.relaySeat).toBeUndefined();
      const stock = [
        ...d.pile,
        ...d.sidelined,
        ...s.privateZones.flatMap((h) => h.cards),
      ];
      expect(stock.filter((k) => k === "recover")).toHaveLength(
        n === 2 ? 4 : 6,
      );
      expect(stock.filter((k) => k === "bottom")).toHaveLength(3);
      expect(stock.filter((k) => k === "targeted")).toHaveLength(3);
      expect(stock).not.toContain("splinter");
      expect(() => rules.apply(s, 0, { op: "relay", target: 1 })).toThrow();
    },
  );
}
test("journal cannot be mixed, enlarged, or force-opened by client settings", () => {
  for (const n of [1, 6, 10]) expect(() => rules.deal(n, options)).toThrow();
  for (const key of [
    "progress",
    "firstWin",
    "sealed",
    "unlocked",
    "crossId",
    "recipe",
    "recipeSpec",
    "copies",
    "starterIndex",
    "short",
    "dualRisk",
  ])
    expect(() => rules.deal(3, { ...options, [key]: true })).toThrow();
  expect(() => rules.deal(2, { ...options, short: "yes" })).toThrow();
});
function series(party: boolean) {
  let seq = 2,
    writeOK = true;
  const rooms = new Map<string, PrivateTable<H>>(),
    files = new Map<string, TableData<H>>();
  function make(code = "TJV" + seq++, data?: TableData<H>) {
    const t = new PrivateTable(
      code,
      party,
      limits,
      rules,
      (d) => {
        if (!writeOK) throw Error("save failed");
        files.set(code, d);
      },
      data,
    );
    rooms.set(code, t);
    return t;
  }
  const members = [{ name: "甲" }, { name: "乙" }];
  const adapter = privateTableParty(
    "threshold",
    limits,
    rooms,
    () => make(),
    (r) => rooms.delete(r.code),
    () => {},
  );
  const next = (settings?: unknown) => {
    const launched = adapter.start(members, { addBots: 0, settings });
    const room = rooms.get(launched.code)!;
    launched.seats.forEach((s) => room.connect(s.token));
    return room;
  };
  let room = party ? next() : make();
  if (!party) members.forEach((m) => room.connect(room.claim(m.name).token));
  const saved = () => files.get(room.code)!;
  const token = (i: number) => saved().seats[i].token;
  const view = (i: number) => room.view(token(i));
  const restore = () => {
    const data = JSON.parse(JSON.stringify(saved()));
    const before = [room.view(), view(0), view(1)];
    room = make(room.code, data);
    [0, 1].forEach((i) => room.connect(token(i)));
    expect([room.view(), view(0), view(1)]).toEqual(before);
  };
  const dispatch = (i: number, command: unknown, version = room.version) =>
    room.dispatch(token(i), version, command);
  const rematch = () => {
    if (party) room = next(adapter.replaySettings!(room.code));
    else dispatch(0, { type: "REMATCH" });
  };
  const start = (edition = "journal") =>
    dispatch(0, { type: "START", options: { edition } });
  const finish = (loser: number) => {
    // Rotate an existing risk into the draw position. No extra card is introduced.
    const snap = JSON.parse(JSON.stringify(saved()));
    const deck = snap.internal.pile;
    const risk = deck.indexOf("hazard");
    expect(risk).toBeGreaterThanOrEqual(0);
    deck.unshift(deck.splice(risk, 1)[0]);
    snap.turn = loser;
    room = make(room.code, snap);
    [0, 1].forEach((i) => room.connect(token(i)));
    dispatch(loser, { type: "ACT", input: { op: "draw" } });
    dispatch(loser, { type: "ACT", input: { op: "forfeit" } });
    expect(room.view().phase).toBe("finished");
  };
  const recordOf = (child: PrivateTable<H>) =>
    child.view(files.get(child.code)!.seats[0].token).firstWin;
  return {
    room: () => room,
    start,
    finish,
    restore,
    dispatch,
    rematch,
    view,
    token,
    saved,
    adapter,
    next,
    recordOf,
    fail: () => (writeOK = false),
  };
}
for (const party of [false, true]) {
  const label = party ? "party" : "ordinary";
  test(
    label +
      ": only actual first winner can opt in, durable across restart, rematch, mode switches, no spectator disclosure or stale update",
    () => {
      const a = series(party);
      expect(() => a.dispatch(0, saveCommand)).toThrow();
      expect(() => a.dispatch(1, { type: "START", options })).toThrow();
      a.start();
      expect(() => a.dispatch(0, saveCommand)).toThrow();
      a.finish(0);
      const v = a.room().version;
      expect(a.view(1).firstWin).toEqual({ state: "offered", maySave: true });
      expect(a.view(0).firstWin).toEqual({ state: "offered", maySave: false });
      expect(a.room().view().firstWin).toBeUndefined();
      a.restore();
      expect(() => a.dispatch(0, saveCommand)).toThrow();
      expect(() => a.dispatch(1, { ...saveCommand, stage: 7 })).toThrow();
      expect(() =>
        a.dispatch(1, { type: "RESET", firstWin: "offered" }),
      ).toThrow();
      expect(() => a.dispatch(1, saveCommand, v - 1)).toThrow();
      expect(a.room().version).toBe(v);
      const before = a.saved();
      a.dispatch(1, saveCommand);
      expect(a.saved()).toEqual({
        ...before,
        version: v + 1,
        firstWin: "saved",
      });
      expect(() => a.dispatch(1, saveCommand, v)).toThrow();
      expect(() => a.dispatch(1, saveCommand)).toThrow();
      expect(a.room().view().firstWin).toBeUndefined();
      a.restore();
      const oldToken = a.token(1);
      a.rematch();
      a.restore();
      expect(a.token(1) === oldToken).toBe(!party);
      expect(a.view(1).firstWin).toEqual({ state: "saved", maySave: false });
      a.start("relay");
      expect(a.view(1).firstWin).toBeUndefined();
      a.finish(1);
      expect(() => a.dispatch(0, saveCommand)).toThrow();
      a.rematch();
      a.restore();
      a.start();
      expect(a.view(0).firstWin).toEqual({ state: "saved", maySave: false });
      expect(a.view(0).info).toMatchObject({ remaining: 25 });
      a.finish(1);
      expect(() => a.dispatch(0, saveCommand)).toThrow();
      expect(a.saved().firstWin).toBe("saved");
    },
  );
  test(
    label +
      ": no auto-save; rematch while unclaimed cannot grant another winner first-game rights",
    () => {
      const a = series(party);
      a.start();
      a.finish(0);
      a.rematch();
      a.restore();
      a.start();
      a.finish(1);
      expect(a.view(0).firstWin).toEqual({ state: "expired", maySave: false });
      expect(() => a.dispatch(0, saveCommand)).toThrow();
      expect(() => a.dispatch(1, saveCommand)).toThrow();
    },
  );
  test(
    label +
      ": failed persistence never consumes an offer or changes the public version",
    () => {
      const a = series(party);
      a.start();
      a.finish(1);
      const before = a.view(0);
      a.fail();
      expect(() => a.dispatch(0, saveCommand)).toThrow(/save failed/);
      expect(a.view(0)).toEqual(before);
    },
  );
}
test("party: opaque server replay proof cannot be serialized, forged or reused for another table", () => {
  const a = series(true);
  a.start();
  a.finish(1);
  a.dispatch(0, saveCommand);
  const proof = a.adapter.replaySettings!(a.room().code);
  for (const forged of [
    JSON.parse(JSON.stringify(proof)),
    { firstWin: "saved", code: a.room().code },
    null,
  ]) {
    const other = a.next(forged);
    expect(a.recordOf(other)).toBeUndefined();
    const first = a.adapter.replaySettings!(other.code);
    expect(first).toBeUndefined();
  }
  const valid = a.next(proof);
  const duplicate = a.next(proof);
  // A waiting table has no public status for anonymous observers.
  expect(a.recordOf(valid)).toEqual({ state: "saved", maySave: false });
  expect(a.recordOf(duplicate)).toBeUndefined();
  expect(valid.view().firstWin).toBeUndefined();
  expect(duplicate.view().firstWin).toBeUndefined();
});
