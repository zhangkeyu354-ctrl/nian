import { test, expect, vi } from "vitest";
import {
  PrivateTable,
  privateTableParty,
  type TableData,
  type TableRules,
} from "../src/private-table.ts";
import { selectedEditionRules } from "../../../packages/threshold/src/engine.ts";

const live = selectedEditionRules();
type Hand = ReturnType<typeof live.deal>["privateZones"][number];
const limits = { min: 2, max: 5 };
function setup(party = false, rules: TableRules<Hand> = live) {
  let data: TableData<Hand> | undefined,
    fail = false;
  const newTable = (saved?: TableData<Hand>) =>
    new PrivateTable(
      "LSC2",
      party,
      limits,
      rules,
      (x) => {
        if (fail) throw Error("保存失败");
        data = x;
      },
      saved,
    );
  const room = newTable();
  const a = room.claim("甲"),
    b = room.claim("乙"),
    c = room.claim("丙");
  const off = [a, b, c].map((s) => room.connect(s.token));
  const send = (token: string, type: string, extras = {}) =>
    room.dispatch(token, room.version, { type, ...extras });
  return {
    room,
    a,
    b,
    c,
    off,
    send,
    newTable,
    saved: () => structuredClone(data!),
    fail: (v: boolean) => {
      fail = v;
    },
  };
}

test("an offline last ordinary host gets a 45 second grace on the last device; no card or chair moves", () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  try {
    vi.setSystemTime(100_000);
    const { room, a, b, c, off, send, saved, fail } = setup();
    const secondA = room.connect(a.token);
    send(a.token, "START", { options: { edition: "original", starter: 2 } });
    const initial = saved();
    off[0]();
    vi.setSystemTime(160_000);
    expect(room.sweepOrdinaryHost()).toBe(false);
    secondA();
    vi.setSystemTime(204_999);
    expect(room.sweepOrdinaryHost()).toBe(false);
    const returnA = room.connect(a.token);
    vi.setSystemTime(210_000);
    expect(room.sweepOrdinaryHost()).toBe(false);
    returnA();
    vi.setSystemTime(254_999);
    expect(room.sweepOrdinaryHost()).toBe(false);
    vi.setSystemTime(255_000);
    fail(true);
    expect(() => room.sweepOrdinaryHost()).toThrow("保存失败");
    expect(room.view().hostId).toBe(a.playerId);
    expect(room.version).toBe(initial.version);
    fail(false);
    expect(room.sweepOrdinaryHost()).toBe(true);
    expect(saved()).toEqual({
      ...initial,
      hostId: b.playerId,
      version: initial.version + 1,
    });
    room.connect(a.token);
    expect(room.sweepOrdinaryHost()).toBe(false);
    expect(room.normalOwner(b.token, room.version)).toBe(true);
    expect(room.normalOwner(a.token, room.version)).toBe(false);
    expect(room.view(c.token).me).toBe(2);
  } finally {
    vi.useRealTimers();
  }
});

test("ordinary host can remove only a distinct offline player; lobby leave revokes old token", () => {
  const { room, a, b, c, off, send, saved, fail } = setup();
  expect(() =>
    send(b.token, "KICK_OFFLINE", { playerId: c.playerId }),
  ).toThrow();
  expect(() => send(a.token, "KICK_OFFLINE", { playerId: c.playerId })).toThrow(
    /离线/,
  );
  off[2]();
  const before = saved();
  fail(true);
  expect(() => send(a.token, "KICK_OFFLINE", { playerId: c.playerId })).toThrow(
    /保存失败/,
  );
  expect(room.view().seats.map((s) => s.id)).toEqual(
    before.seats.map((s) => s.id),
  );
  fail(false);
  let up = room.connect(c.token);
  expect(() => send(a.token, "KICK_OFFLINE", { playerId: c.playerId })).toThrow(
    /离线/,
  );
  up();
  send(a.token, "KICK_OFFLINE", { playerId: c.playerId });
  expect(room.seat(c.token)).toBe(-1);
  expect(room.view(c.token).privateZone).toBeNull();
  expect(() => room.connect(c.token)).toThrow();
  send(a.token, "LEAVE");
  expect(room.view().hostId).toBe(b.playerId);
  expect(room.view().seats.map((s) => s.name)).toEqual(["乙"]);
  expect(room.view(b.token).startGate?.ready).toBe(false);
  send(b.token, "LEAVE");
  expect(room.phase).toBe("waiting");
  expect(room.size).toBe(0);
});

test("finished removal puts remaining seats back in lobby without re-indexing a live match", () => {
  const rules: TableRules<Hand> = {
    ...live,
    apply(x) {
      return { ...x, turn: null, ranking: [0, 1, 2] };
    },
  };
  const { room, a, b, c, off, send } = setup(false, rules);
  send(a.token, "START", { options: { edition: "original", starter: 1 } });
  expect(() => send(b.token, "LEAVE")).toThrow(/暂离/);
  off[2]();
  expect(() => send(a.token, "KICK_OFFLINE", { playerId: c.playerId })).toThrow(
    /暂离/,
  );
  send(b.token, "ACT", { input: { op: "draw" } });
  expect(room.view().ranking).toEqual([0, 1, 2]);
  expect(() => send(b.token, "LEAVE")).toThrow(/暂离/);
  expect(room.view().ranking).toEqual([0, 1, 2]);
  send(a.token, "KICK_OFFLINE", { playerId: c.playerId });
  expect(room.phase).toBe("waiting");
  expect(room.view().ranking).toBeNull();
  expect(room.seat(b.token)).toBe(1);
  expect(room.view(b.token).privateZone).toBeNull();
});

test("party waiting kick is rollback-safe, only unseats a target, and cannot kick a live seat", () => {
  const { room, a, b, c, off, send, saved, fail } = setup(true);
  const rooms = new Map([[room.code, room]]);
  const discard = vi.fn(),
    publish = vi.fn(),
    create = () => room;
  const adapter = privateTableParty(
    "threshold",
    limits,
    rooms,
    create,
    discard,
    publish,
  );
  const req = {
    game: "threshold",
    code: room.code,
    playerId: b.playerId,
    token: b.token,
  };
  const before = saved();
  fail(true);
  expect(() => adapter.preparePartyKick!(req, false)).toThrow(/保存失败/);
  expect(room.seat(b.token)).toBe(1);
  fail(false);
  const staged = adapter.preparePartyKick!(req, false);
  expect(staged.returnToLobby).toBeUndefined();
  expect(saved().seats).toHaveLength(2);
  expect(room.seat(b.token)).toBe(1);
  staged.rollback();
  expect(saved()).toEqual(before);
  const committed = adapter.preparePartyKick!(req, false);
  committed.commit();
  expect(discard).not.toHaveBeenCalled();
  expect(publish).toHaveBeenCalledTimes(1);
  expect(room.seat(b.token)).toBe(-1);
  expect(room.seat(c.token)).toBe(1);
  expect(room.view().hostId).toBe(a.playerId);
  expect(room.sweepOrdinaryHost(Date.now() + 100_000)).toBe(false);
  send(a.token, "START", { options: { edition: "original" } });
  off[2]();
  expect(() =>
    adapter.preparePartyKick!(
      { ...req, playerId: c.playerId, token: c.token },
      false,
    ),
  ).toThrow(/进行中/);
});

test("only the sentinel or an in-range host choice is valid, without reordering real members", () => {
  let next = 0;
  const rooms = new Map<string, PrivateTable<Hand>>();
  const create = () => {
    const code = ["LAB2", "LAB3", "LAB4", "LAB5"][next++];
    const r = new PrivateTable(code, true, limits, live, () => {});
    rooms.set(code, r);
    return r;
  };
  const adapter = privateTableParty(
    "threshold",
    limits,
    rooms,
    create,
    (r) => rooms.delete(r.code),
    () => {},
  );
  const names = [{ name: "甲" }, { name: "乙" }, { name: "丙" }];
  for (const [hostIndex, i] of [
    [-1, 0],
    [2, 2],
  ]) {
    const res = adapter.start(names, { addBots: 0, hostIndex });
    const r = rooms.get(res.code)!;
    expect(r.view().seats.map((s) => s.name)).toEqual(["甲", "乙", "丙"]);
    expect(r.view().hostId).toBe(res.seats[i].playerId);
  }
  for (const hostIndex of [-2, 3])
    expect(() => adapter.start(names, { addBots: 0, hostIndex })).toThrow(
      /房主座位无效/,
    );
  expect(rooms.size).toBe(2);
});
