import { describe, expect, it } from "vitest";
import { countActiveTableDevices, isTableActivityEvent } from "../src/active-table-devices.ts";
const now = 2_000_000;
const room = { file: { stage: "game", players: [ { playerId: "host", token: "h" }, { playerId: "guest", token: "g" }, { playerId: "observer", token: "o" }, { playerId: "bot", token: "b", bot: true } ], lineup: ["host", "guest", "bot"] } };
const member = (deviceId: string | undefined, socketId: string, id?: string, token?: string, r: unknown = room) => ({ deviceId, socketId, code: "AAAA", data: { unRoom: r, unSeat: id, unToken: token } });
const counts = (members: ReturnType<typeof member>[], props: Partial<Parameters<typeof countActiveTableDevices>[0]> = {}) => countActiveTableDevices({ game: "un", state: "play", room, lastActivity: now, now, members, ...props });
describe("live table-device participation", () => {
  it("counts one device once on the same table, another seat on another device separately", () => {
    const host = member("A", "1", "host", "h"), guest = member("B", "2", "guest", "g");
    expect(counts([host, { ...host, socketId: "3" }, guest])).toBe(2);
  });
  it("sums same device on two distinct tables independently", () => {
    const host = member("A", "1", "host", "h");
    expect(counts([host]) + counts([{ ...host, socketId: "2", code: "BBBB" }])).toBe(2);
  });
  it("excludes joined-but-not-claimed, unassigned roster members, stale/replaced seats and bots", () => {
    expect(counts([member("A", "1", "host", "h"), member("B", "2"), member("C", "3", "observer", "o"), member("D", "4", "gone", "x"), member("E", "5", "bot", "b")])).toBe(1);
  });
  it("excludes waiting, settled, party, voice and the exact 30-minute idle cutoff", () => {
    const m = [member("A", "1", "host", "h")];
    for (const p of [{ state: "wait" }, { state: "over" }, { game: "party" }, { game: "voice" }, { lastActivity: now - 30 * 60000 }, { lastActivity: undefined }, { room: { file: { stage: "lobby" } } }] as const) expect(counts(m, p)).toBe(0);
    expect(counts(m, { lastActivity: now - 30 * 60000 + 1 })).toBe(1);
  });
  it("stable device IDs deduplicate reconnects and cookie fallback; missing device IDs use connection IDs", () => {
    const old = member("?same-network|browser", "1", "host", "h"), fresh = { ...old, socketId: "2" };
    expect(counts([old, fresh])).toBe(1);
    expect(counts([member(undefined, "1", "host", "h"), member(undefined, "2", "guest", "g")])).toBe(2);
  });
  it("supports closure-only legacy adapters as explicitly unverified connections, not human seats", () => {
    expect(counts([], { game: "clever", members: [{ deviceId: "A", socketId: "1", data: {}, code: "AAAA" }] })).toBe(1);
  });
  it("excludes known spectators in Boss Fighters using the actual seat list and nested spectator bindings", () => {
    const bf = { file: { players: [{ playerId: "h", token: "h" }, { playerId: "o", token: "o" }], seats: [{ id: "h", bot: false }] } };
    expect(counts([], { game: "bf", room: bf, members: [{ deviceId: "A", socketId: "x", code: "AAAA", data: { bfRoom: bf, bfSeat: "h", bfToken: "h" } }, { deviceId: "B", socketId: "y", code: "AAAA", data: { bfRoom: bf, bfSeat: "o", bfToken: "o" } }] })).toBe(1);
    expect(counts([], { game: "ek", members: [{ deviceId: "A", socketId: "x", code: "AAAA", data: { ek: { code: "AAAA" } } }] })).toBe(0);
  });
});

it("scopes activity to its game channel; party, voice, join, reload and passive events never renew the clock", () => {
  expect(isTableActivityEvent("un", "un:command", {})).toBe(true);
  expect(isTableActivityEvent("dbd", "game:command", {})).toBe(true);
  expect(isTableActivityEvent("rose", "rose", { type: "move" })).toBe(true);
  for (const e of ["party:chat", "voice:signal", "un:join", "un:claim", "un:create", "un:ping", "un:emote", "room:version:un", "cn:command"]) expect(isTableActivityEvent("un", e, {})).toBe(false);
  expect(isTableActivityEvent("rose", "rose", { type: "chat" })).toBe(false);
});
