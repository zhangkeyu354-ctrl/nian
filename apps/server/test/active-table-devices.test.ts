import { describe, expect, it } from "vitest";
import { countActiveTableDevices, eligibleTableConnection, isTableActivityEvent } from "../src/active-table-devices.ts";
import { GAME_NAMES } from "../src/game-names.ts";
import { readFileSync } from "node:fs";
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

// Audited against each server adapter and its protocol. Aliases tp/fa use dp;
// party is not a playable table. A new registered game must choose a binding and
// real operation event here instead of silently losing this metric.
const adapterBindings = {
  player: "ab aw ag avalon quest bb bw fc ca cr ct dc di dy ed fn gc gd gh hg hw jx ld ll lv mb md mi mq mz moa nd pkm pq rt sc scout sky mt tg tt tw uc we wft wl ww",
  seat: "bf cb cn gm kb lc lt ma nm rr sd ta un wm dbd",
  token: "az ba cs cz dd dm dp du fl fv hd hm nn ps rk sk sp ss tc xb",
  nested: "ek itb", closure: "camel clever ds rose", internal: "wt",
};
const actionGroups = {
  command: "ma cn rr xb kb nm lt wm cb gm sd cz un lc bf ta cs itb",
  action: "dm rk ss du tc hm az sp dd ps sk nn hd fl fv dp scout rt di nd jx tw avalon quest dc sc md hw ww ba wt",
  act: "mb gd ed ll ek pkm cr gh mi gc tt wl bb mt tg dy fn hg mz moa wft mq bw fc pq lv ld ab aw ag uc we ca ct sky",
};
const specialActivity: Record<string, [string, object]> = { dbd: ["game:command", {}], camel: ["camel:command", { kind: "play" }], clever: ["command", { op: "play" }], ds: ["act", { type: "play" }], rose: ["rose", { type: "move" }] };
const activities = Object.fromEntries(Object.entries(actionGroups).flatMap(([suffix, games]) => games.split(" ").map(g => [g, [`${g}:${suffix}`, {}] as [string, object]])));
const bindingMode = Object.fromEntries(Object.entries(adapterBindings).flatMap(([mode, games]) => games.split(" ").map(g => [g, mode])));
it("audited binding and activity map covers every registered game, with shared drawing aliases", () => {
  const games = Object.keys(GAME_NAMES).filter(g => !["tp", "fa", "party"].includes(g)).sort();
  const main = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8").split("function allStores() {")[1].split("function roomMaps()")[0];
  const registered = [...main.matchAll(/\b([a-z]+):\s*\w+/g)].map(m => m[1]).filter(g => g !== "party").sort();
  expect(Object.keys(bindingMode).sort()).toEqual(games);
  expect([...Object.keys(activities), ...Object.keys(specialActivity)].sort()).toEqual(games);
  expect(registered).toEqual(games);
});
for (const [game, mode] of Object.entries(bindingMode)) {
  it(`${game}: audited ${mode} binding and gameplay activity`, () => {
    const [event, body] = activities[game] ?? specialActivity[game];
    expect(isTableActivityEvent(game, event, body)).toBe(true);
    expect(isTableActivityEvent(game, `${game}:join`, {})).toBe(false);
    expect(isTableActivityEvent(game, "party:launch", {})).toBe(false);
    expect(isTableActivityEvent(game, "room:version:" + game, {})).toBe(false);
    if (mode === "internal") return; // actual WT internal binding tested in real-server fixture
    if (mode === "closure") {
      expect(eligibleTableConnection(game, "AAAA", room, {})).toBe(true); return;
    }
    const data: Record<string, unknown> = mode === "nested" ? { [game]: { code: "AAAA", id: "host", token: "h" } }
      : { [game === "dbd" ? "room" : game + "Room"]: room, ...(mode === "seat" ? { [game === "dbd" ? "seatId" : game + "Seat"]: "host" } : { [game + "Token"]: "h" }), ...(mode === "player" ? { [game + "PlayerId"]: "host" } : {}) };
    expect(eligibleTableConnection(game, "AAAA", room, data)).toBe(true);
  });
}
it("only rejects credentials if the roster format is actually comparable", () => {
  const unknown = { file: { players: [1, 2, 3], lineup: [{ opaque: 1 }] } };
  expect(eligibleTableConnection("un", "AAAA", unknown, { unRoom: "AAAA", unToken: "x" })).toBe(true);
  expect(eligibleTableConnection("un", "AAAA", unknown, { unRoom: "BBBB", unToken: "x" })).toBe(false);
  const partial = { file: { players: [{ playerKey: "host", auth: "hidden" }, { playerKey: "guest", auth: "hidden" }] } };
  expect(eligibleTableConnection("un", "AAAA", partial, { unRoom: partial, unToken: "x", unPlayerId: "host" })).toBe(true);
  expect(eligibleTableConnection("un", "AAAA", partial, { unRoom: partial, unToken: "x", unPlayerId: "gone" })).toBe(false);
  const primitive = { file: { players: ["opaque", "strings"] } };
  expect(eligibleTableConnection("un", "AAAA", primitive, { unRoom: primitive, unPlayerId: "host", unToken: "x" })).toBe(true);
  const nullable = { file: { players: [{ id: "host", token: null }, { id: "guest", token: "other" }] } };
  expect(eligibleTableConnection("un", "AAAA", nullable, { unRoom: nullable, unPlayerId: "host", unToken: "x" })).toBe(true);
  const mixed = { file: { players: [{ token: "known" }, { unknownKey: "opaque" }] } };
  expect(eligibleTableConnection("un", "AAAA", mixed, { unRoom: mixed, unToken: "x" })).toBe(true);
});
it("EK's private roster uses its authoritative seat accessor and not any inferred token shape", () => {
  const privateRoom = { phase: "playing", seat: (t: string) => t === "human" ? 0 : -1 };
  expect(eligibleTableConnection("ek", "AAAA", privateRoom, { ek: { code: "AAAA", token: "human" } })).toBe(true);
  expect(eligibleTableConnection("ek", "AAAA", privateRoom, { ek: { code: "AAAA", token: "old" } })).toBe(false);
  expect(eligibleTableConnection("ek", "AAAA", privateRoom, { ek: { code: "AAAA" } })).toBe(false);
});
it("special operations, camera-friendly ink batch, and alternate start events are covered without passive events", () => {
  for (const event of ["ink", "ink:batch", "action"]) expect(isTableActivityEvent("di", "di:" + event, {})).toBe(true);
  for (const event of ["enter", "page", "list", "replay"]) expect(isTableActivityEvent("di", "di:" + event, {})).toBe(false);
  expect(isTableActivityEvent("itb", "itb:start", {})).toBe(true);
  expect(isTableActivityEvent("rt", "rt:play", {})).toBe(true);
  expect(isTableActivityEvent("rt", "rt:mini", {})).toBe(true);
  expect(isTableActivityEvent("clever", "command", { op: "start" })).toBe(true);
  expect(isTableActivityEvent("clever", "command", { op: "resume" })).toBe(false);
  expect(isTableActivityEvent("di", "di:action", { action: { type: "CHAT" } })).toBe(false);
});
