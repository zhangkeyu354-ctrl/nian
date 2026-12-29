import { afterEach, expect, it } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Server } from "socket.io";
import { io as clientIo, type Socket } from "socket.io-client";
import { attachParty, PartyStore, type PartyAdapter } from "../src/party.ts";
import { withWinnerPoints } from "../src/party-adapters/action.ts";

const resources: Array<() => void | Promise<void>> = [];
afterEach(async () => { for (const close of resources.splice(0).reverse()) await close(); });

async function setup(overrides: Partial<PartyAdapter> = {}) {
  const dir = mkdtempSync(join(tmpdir(), "party-test-"));
  const http = createServer();
  const io = new Server(http);
  const adapter: PartyAdapter = {
    game: "test", min: 2, max: 2, bots: false,
    start(members) { return { code: "GAME", seats: members.map((_, i) => ({ token: `private-${i}`, playerId: `seat-${i}` })) }; },
    result() { return { finished: true, ranking: [0, 1] }; },
    ...overrides,
  };
  const store = attachParty(io, dir, [adapter]);
  await new Promise<void>(resolve => http.listen(0, "127.0.0.1", resolve));
  const port = (http.address() as { port: number }).port;
  const clients: Socket[] = [];
  const client = async () => {
    const socket = clientIo(`http://127.0.0.1:${port}`, { transports: ["websocket"] }); clients.push(socket);
    await new Promise<void>(resolve => socket.once("connect", resolve)); return socket;
  };
  resources.push(async () => { clients.forEach(c => c.disconnect()); await new Promise<void>(resolve => io.close(() => resolve())); rmSync(dir, { recursive: true, force: true }); });
  return { client, store };
}

const emit = (socket: Socket, event: string, data: unknown) => socket.timeout(2000).emitWithAck(event, data) as Promise<any>;
type PartyMemberView = ReturnType<PartyStore["publicView"]>["members"][number];

it("creates, joins, sends only each member's credential, and returns to lobby", async () => {
  const { client } = await setup(); const a = await client(), b = await client(), c = await client();
  const first = await emit(a, "party:create", { name: "甲" });
  const second = await emit(b, "party:join", { code: first.code, name: "乙" });
  const third = await emit(c, "party:join", { code: first.code, name: "丙" });
  expect(first.code).toMatch(/^[A-HJ-NP-Z2-9]{4}$/);
  const enterA = new Promise<any>(resolve => a.once("party:enter", resolve));
  const enterB = new Promise<any>(resolve => b.once("party:enter", resolve));
  const waiting = new Promise<any>(resolve => c.once("party:spectate", resolve));
  expect((await emit(a, "party:start", { code: first.code, token: first.token, game: "test" })).ok).toBe(true);
  expect((await enterA).token).toBe("private-0");
  expect((await enterB).token).toBe("private-1");
  expect((await waiting).message).toContain("下局优先");
  expect(second.snapshot.members[0]).not.toHaveProperty("token");
  expect(third.snapshot.members[1]).not.toHaveProperty("token");
  expect((await emit(b, "party:back", { code: first.code, token: second.token })).ok).toBe(true);
  const nextC = new Promise<any>(resolve => c.once("party:enter", resolve));
  expect((await emit(a, "party:start", { code: first.code, token: first.token, game: "test" })).ok).toBe(true);
  expect((await nextC).token).toBe("private-0");
});

it("keeps the game seat while one party member steps away and resumes", async () => {
  const { client } = await setup(); const a = await client(), b = await client();
  const first = await emit(a, "party:create", { name: "甲" });
  const second = await emit(b, "party:join", { code: first.code, name: "乙" });
  await emit(a, "party:start", { code: first.code, token: first.token, game: "test" });
  const before = await emit(b, "party:sync", { code: first.code, token: second.token });
  expect(before.enter.playerId).toBe("seat-1");
  expect((await emit(b, "party:pause", { code: first.code, token: second.token })).ok).toBe(true);
  const paused = await emit(b, "party:sync", { code: first.code, token: second.token });
  expect(paused.enter).toBeNull();
  expect(paused.snapshot.members[1].away).toBe(true);
  const resumed = await emit(b, "party:resume", { code: first.code, token: second.token });
  expect(resumed.enter).toEqual(before.enter);
  const after = await emit(b, "party:sync", { code: first.code, token: second.token });
  expect(after.snapshot.members[1].away).toBe(false);
  expect((await emit(a, "party:resume", { code: first.code, token: second.token })).ok).toBe(false);
});

it("preserves the exact EK child through pause and refresh; only a fresh host confirmation closes it", async () => {
  const { client } = await setup({ game: "ek", result: () => null });
  const host = await client(), guest = await client();
  const a = await emit(host, "party:create", { name: "房主" });
  const b = await emit(guest, "party:join", { code: a.code, name: "成员" });
  const owner = { code: a.code, token: a.token }, player = { code: b.code, token: b.token };
  expect((await emit(host, "party:start", {...owner, game: "ek"})).ok).toBe(true);
  const old = await emit(guest, "party:sync", player);
  const gameCode = old.enter.code;
  expect((await emit(guest, "party:pause", {...player, gameCode: "OLDR"})).ok).toBe(false);
  expect((await emit(guest, "party:pause", {...player, gameCode})).ok).toBe(true);
  guest.disconnect();
  const refreshed = await client();
  const rejoined = await emit(refreshed, "party:join", player);
  expect(rejoined.enter).toBeNull();
  expect(rejoined.memberId).toBe(b.memberId);
  expect(rejoined.snapshot.members.find((m: PartyMemberView) => m.id === b.memberId).away).toBe(true);
  expect(rejoined.snapshot.status.code).toBe(gameCode);
  expect((await emit(refreshed, "party:resume", {...player, gameCode})).enter).toEqual(old.enter);
  expect((await emit(host, "party:back", owner)).ok).toBe(false);
  expect((await emit(refreshed, "party:back", {...player, endEkCode: gameCode})).ok).toBe(false);
  expect((await emit(host, "party:back", {...owner, endEkCode: "OLDR"})).ok).toBe(false);
  expect((await emit(host, "party:sync", owner)).snapshot.status.code).toBe(gameCode);
  expect((await emit(host, "party:back", {...owner, endEkCode: gameCode})).ok).toBe(true);
  const ended = await emit(refreshed, "party:sync", player);
  expect(ended.snapshot.status).toEqual({ type: "LOBBY" });
  expect(ended.enter).toBeNull();
  expect(ended.snapshot.members.every((m: PartyMemberView) => !m.away && m.points === 0)).toBe(true);
});

it("moves into an empty lobby seat and swaps occupied seats only after approval", async () => {
  const { client, store } = await setup(); const a = await client(), b = await client();
  const first = await emit(a, "party:create", { name: "甲" });
  const second = await emit(b, "party:join", { code: first.code, name: "乙" });
  expect((await emit(b, "party:seat-move", { code: first.code, token: second.token, seat: 3 })).ok).toBe(true);
  expect(store.get(first.code).members.map(m => m.seat)).toEqual([0, 3]);
  expect((await emit(a, "party:seat-move", { code: first.code, token: first.token, seat: 3 })).ok).toBe(false);
  const offer = new Promise<any>(resolve => b.once("party:swap-offer", resolve));
  expect((await emit(a, "party:swap-request", { code: first.code, token: first.token, memberId: second.memberId })).ok).toBe(true);
  const request = await offer;
  expect(request.from).toBe("甲");
  expect((await emit(a, "party:swap-decide", { code: first.code, token: first.token, id: request.id, allow: true })).ok).toBe(false);
  expect((await emit(b, "party:swap-decide", { code: first.code, token: second.token, id: request.id, allow: true })).ok).toBe(true);
  expect(store.get(first.code).members.map(m => [m.id, m.seat])).toEqual([[second.memberId, 0], [first.memberId, 3]]);
});

it("transfers host after timeout and rejects a kicked member", async () => {
  const { client, store } = await setup(); const a = await client(), b = await client();
  const first = await emit(a, "party:create", { name: "甲" });
  const second = await emit(b, "party:join", { code: first.code, name: "乙" });
  a.disconnect();
  await new Promise(resolve => setTimeout(resolve, 20));
  expect(store.publicView(store.get(first.code)).members[0].offlineAt).toBeTypeOf("number");
  store.transfer(store.get(first.code), Date.now() + 61_000);
  expect(store.get(first.code).hostId).toBe(second.memberId);
  expect((await emit(b, "party:kick", { code: first.code, token: second.token, memberId: first.memberId })).ok).toBe(true);
  expect((await emit(b, "party:join", { code: first.code, token: first.token })).ok).toBe(false);
});

it("lets the host explicitly transfer ownership to an online member", async () => {
  const { client, store } = await setup(); const a = await client(), b = await client(), c = await client();
  const first = await emit(a, "party:create", { name: "甲" });
  const second = await emit(b, "party:join", { code: first.code, name: "乙" });
  const third = await emit(c, "party:join", { code: first.code, name: "丙" });
  expect((await emit(b, "party:transfer-host", { code: first.code, token: second.token, memberId: third.memberId })).ok).toBe(false);
  expect((await emit(a, "party:transfer-host", { code: first.code, token: first.token, memberId: second.memberId })).ok).toBe(true);
  expect(store.get(first.code).hostId).toBe(second.memberId);
  expect((await emit(a, "party:kick", { code: first.code, token: first.token, memberId: third.memberId })).ok).toBe(false);
  expect((await emit(b, "party:kick", { code: first.code, token: second.token, memberId: third.memberId })).ok).toBe(true);
});

it("assigns a new host immediately when the last host left", async () => {
  const { client, store } = await setup(); const a = await client(), b = await client();
  const first = await emit(a, "party:create", { name: "甲" });
  expect((await emit(a, "party:leave", { code: first.code, token: first.token })).ok).toBe(true);
  const second = await emit(b, "party:join", { code: first.code, name: "乙" });
  expect(second.snapshot.hostId).toBe(second.memberId);
  expect(store.get(first.code).hostId).toBe(second.memberId);
});

it("sends only changed party fields and individual members after the initial snapshot", async () => {
  const { client } = await setup(); const a = await client(), b = await client();
  const first = await emit(a, "party:create", { name: "甲" });
  const memberChange = new Promise<any>(resolve => a.once("party:member", resolve));
  await emit(b, "party:join", { code: first.code, name: "乙" });
  const joined = await memberChange;
  expect(joined).toMatchObject({ action: "upsert", index: 1, member: { name: "乙" } });
  expect(joined.member).not.toHaveProperty("token");
  const chatPatch = new Promise<any>(resolve => a.once("party:patch", resolve));
  await emit(a, "party:chat", { code: first.code, token: first.token, text: "你好" });
  expect(Object.keys(await chatPatch)).toEqual(["version", "chat"]);
  const version = await emit(a, "room:version:party", { code: first.code, token: first.token });
  expect(version).toEqual({ ok: true, version: expect.any(Number) });
  const recovered = await emit(a, "party:sync", { code: first.code, token: first.token });
  expect(recovered.snapshot.chat.at(-1).text).toBe("你好");
  expect(recovered.snapshot.version).toBe(version.version);
});

it.each(["text", "voice"] as const)("pushes every consecutive chat message to sender and peer in %s rooms, including rollover and reconnect", async mode => {
  const { client } = await setup({result: () => null}); const a = await client(), b = await client();
  const first = await emit(a, "party:create", { name: "甲", mode });
  await emit(b, "party:entry-mode", { code: first.code });
  const second = await emit(b, "party:join", { code: first.code, name: "乙", expectedMode: mode, expectedModeVersion: first.snapshot.modeVersion });
  expect(second.ok).toBe(true);
  const messages: string[] = [];
  const patchesA: any[] = [], patchesB: any[] = [];
  a.on("party:patch", patch => patchesA.push(patch));
  b.on("party:patch", patch => patchesB.push(patch));
  for (let i = 1; i <= 52; i++) {
    const sender = i % 2 ? a : b, token = i % 2 ? first.token : second.token;
    const text = `消息 ${i}`;
    messages.push(text);
    expect((await emit(sender, "party:chat", { code: first.code, token, text })).ok).toBe(true);
    await expect.poll(() => patchesA.filter(p => p.chat).length, { timeout: 1000 }).toBe(i);
    await expect.poll(() => patchesB.filter(p => p.chat).length, { timeout: 1000 }).toBe(i);
    const latestA = patchesA.filter(p => p.chat).at(-1), latestB = patchesB.filter(p => p.chat).at(-1);
    expect(latestA).toEqual(latestB);
    expect(latestA.chat.map((m: {text: string}) => m.text)).toEqual(messages.slice(-50));
    expect(latestA.chat.at(-1).memberId).toBe(i % 2 ? first.memberId : second.memberId);
  }
  b.disconnect();
  const offlineText = "断线期间消息";
  expect((await emit(a, "party:chat", { code: first.code, token: first.token, text: offlineText })).ok).toBe(true);
  const c = await client();
  const recovered = await emit(c, "party:join", { code: first.code, token: second.token, expectedMode: mode, expectedModeVersion: first.snapshot.modeVersion });
  expect(recovered.ok).toBe(true);
  expect(recovered.memberId).toBe(second.memberId);
  expect(recovered.snapshot.chat.map((m: {text: string}) => m.text)).toEqual([...messages, offlineText].slice(-50));
  const received = new Promise<any>(resolve => c.once("party:patch", resolve));
  expect((await emit(a, "party:chat", { code: first.code, token: first.token, text: "重连成功" })).ok).toBe(true);
  expect((await received).chat.at(-1).text).toBe("重连成功");
  expect((await emit(a, "party:start", { code: first.code, token: first.token, game: "test" })).ok).toBe(true);
  const inGame = new Promise<any>(resolve => {
    const onPatch = (patch: any) => { if (patch.chat?.at(-1)?.text === "游戏中消息") { c.off("party:patch", onPatch); resolve(patch); } };
    c.on("party:patch", onPatch);
  });
  expect((await emit(c, "party:chat", {code: first.code, token: second.token, text: "游戏中消息"})).ok).toBe(true);
  expect((await inGame).chat.at(-1).text).toBe("游戏中消息");
}, 20_000);

it("shares the host's game preview without changing the room snapshot", async () => {
  const { client, store } = await setup(); const a = await client(), b = await client();
  const first = await emit(a, "party:create", { name: "甲" });
  const second = await emit(b, "party:join", { code: first.code, name: "乙" });
  const preview = new Promise<any>(resolve => b.once("party:looking", resolve));
  expect((await emit(a, "party:looking", { code: first.code, token: first.token, game: "test" })).ok).toBe(true);
  expect(await preview).toEqual({ game: "test" });
  expect((await emit(b, "party:looking", { code: first.code, token: second.token, game: "test" })).ok).toBe(false);
  expect(store.get(first.code).status.type).toBe("LOBBY");
});

it("lists only opted-in online parties and limits settings to the host", async () => {
  const { client, store } = await setup(); const a = await client(), b = await client();
  const first = await emit(a, "party:create", { name: "甲" });
  const second = await emit(b, "party:join", { code: first.code, name: "乙" });
  expect(store.listPublic()).toEqual([]);
  expect((await emit(b, "party:settings", { code: first.code, token: second.token, publicRoom: true, mode: "text", description: "文字房" })).ok).toBe(false);
  expect((await emit(a, "party:settings", { code: first.code, token: first.token, publicRoom: true, mode: "text", description: "文字房" })).ok).toBe(true);
  expect(store.listPublic()).toEqual([{ code: first.code, description: "文字房", mode: "text", modeVersion: 1, online: 2, occupied: 2, capacity: 10, status: "LOBBY", game: null }]);
  const recovered = new PartyStore(store.directory, store.adapters);
  expect(recovered.get(first.code)).toMatchObject({ publicRoom: true, description: "文字房", mode: "text" });
  expect(recovered.listPublic()).toEqual([]);
  expect((await emit(a, "party:start", { code: first.code, token: first.token, game: "test" })).ok).toBe(true);
  expect(store.listPublic()[0].status).toBe("IN_GAME");
  expect((await emit(a, "party:settings", { code: first.code, token: first.token, publicRoom: false, mode: "voice", description: "" })).ok).toBe(false);
  expect(store.get(first.code).mode).toBe("text");
  expect((await emit(a, "party:settings", { code: first.code, token: first.token, publicRoom: false, mode: "text", description: "" })).ok).toBe(true);
  expect(store.listPublic()).toEqual([]);
});

it("awards equal points to teammates when an adapter reports shared points", async () => {
  const { client, store } = await setup(); const a = await client(), b = await client();
  const first = await emit(a, "party:create", { name: "甲" });
  const second = await emit(b, "party:join", { code: first.code, name: "乙" });
  store.adapters.get("test")!.result = () => ({ finished: true, ranking: [0, 1], points: [2, 2] });
  expect((await emit(a, "party:start", { code: first.code, token: first.token, game: "test" })).ok).toBe(true);
  expect((await emit(b, "party:back", { code: first.code, token: second.token })).ok).toBe(true);
  expect(store.get(first.code).members.map(m => m.points)).toEqual([2, 2]);
});

it("maps winning seat indices to shared team points", () => {
  const base: PartyAdapter = { game: "teams", min: 4, max: 4, bots: false, start: () => ({ code: "TEST", seats: [] }), result: () => ({ finished: true, ranking: [2, 0, 3, 1] }) };
  expect(withWinnerPoints(base, () => [0, 2]).result("TEST")?.points).toEqual([4, 0, 4, 0]);
});

it("同名加入先问本人：不自动发起认领，换名字加入或在线时拒绝认领", async () => {
  const { client } = await setup(); const a = await client(), b = await client(), c = await client();
  const first = await emit(a, "party:create", { name: "小熊" });
  let offered = false;
  a.on("seat:reclaim-offer", () => { offered = true; });
  const taken = await emit(b, "party:join", { code: first.code, name: "小熊" });
  expect(taken).toMatchObject({ ok: true, nameTaken: "小熊" });
  expect(taken.token).toBeUndefined();
  const renamed = await emit(b, "party:join", { code: first.code, name: "小熊", generatedName: true });
  expect(renamed.ok).toBe(true);
  expect(renamed.snapshot.members.map((m: { name: string }) => m.name)).toEqual(["小熊", "小熊2"]);
  const reclaim = await emit(c, "party:join", { code: first.code, name: "小熊", reclaim: true });
  expect(reclaim.ok).toBe(false);
  expect(reclaim.error).toContain("正在线上");
  await new Promise(resolve => setTimeout(resolve, 100));
  expect(offered).toBe(false);
});

it("leaving the party from a waiting EK child gives up that child seat so the rest can start", async () => {
  const removed: string[] = [];
  let live = false;
  const { client, store } = await setup({
    game: "ek", min: 2, max: 5, result: () => null,
    start(members) { return { code: "EKCH", seats: members.map((_, i) => ({ token: `ek-${i}`, playerId: `ek-seat-${i}` })) }; },
    preparePartyKick(seat) {
      if (live) throw Error("牌局进行中，暂不能移除已入座玩家");
      return { commit() { removed.push(seat.playerId); }, rollback() {} };
    },
  });
  const a = await client(), b = await client(), c = await client();
  const host = await emit(a, "party:create", { name: "甲" });
  const second = await emit(b, "party:join", { code: host.code, name: "乙" });
  const third = await emit(c, "party:join", { code: host.code, name: "丙" });
  expect((await emit(a, "party:start", { code: host.code, token: host.token, game: "ek" })).ok).toBe(true);
  expect((await emit(c, "party:pause", { code: host.code, token: third.token, gameCode: "EKCH" })).ok).toBe(true);
  expect((await emit(c, "party:leave", { code: host.code, token: third.token })).ok).toBe(true);
  expect(removed).toEqual(["ek-seat-2"]);
  const room = store.get(host.code);
  expect(room.members.map(m => m.name)).toEqual(["甲", "乙"]);
  expect(room.status).toMatchObject({ type: "IN_GAME", game: "ek", code: "EKCH", seatMemberIds: [host.memberId, second.memberId] });
  // 已开局：退出派对只离开派对，座位留给系统代打，不改子桌。
  live = true;
  expect((await emit(b, "party:leave", { code: host.code, token: second.token })).ok).toBe(true);
  expect(removed).toEqual(["ek-seat-2"]);
  expect(store.get(host.code).members.map(m => m.name)).toEqual(["甲"]);
});

it.each(["avalon", "quest"])("requires a current host confirmation to end an unfinished %s subtable", async (game) => {
  const { client } = await setup({ game, result: () => null });
  const host = await client(), guest = await client();
  const a = await emit(host, "party:create", { name: "房主" });
  const b = await emit(guest, "party:join", { code: a.code, name: "成员" });
  const owner = { code: a.code, token: a.token }, player = { code: a.code, token: b.token };
  expect((await emit(host, "party:start", { ...owner, game })).ok).toBe(true);
  const before = await emit(guest, "party:sync", player);
  const endArthurCode = before.enter.code;
  expect((await emit(host, "party:back", owner)).error).toContain("确认结束");
  expect((await emit(guest, "party:back", { ...player, endArthurCode })).ok).toBe(false);
  expect((await emit(host, "party:back", { ...owner, endArthurCode: "OLDR" })).ok).toBe(false);
  expect((await emit(guest, "party:sync", player)).enter).toEqual(before.enter);
  expect((await emit(host, "party:back", { ...owner, endArthurCode })).ok).toBe(true);
  const after = await emit(guest, "party:sync", player);
  expect(after.snapshot.status).toEqual({ type: "LOBBY" });
  expect(after.enter).toBeNull();
  expect(after.snapshot.members.every((m: PartyMemberView) => m.points === 0)).toBe(true);
  expect((await emit(host, "party:back", { ...owner, endArthurCode })).ok).toBe(false);
});

it("公开招人：大厅显示想玩的游戏，翻看别的游戏不变，名单变化会推给开着大厅的人", async () => {
  const { client, store } = await setup(); const watcher = await client(), a = await client(), b = await client();
  const pushes: any[] = []; watcher.on("party:public-changed", v => pushes.push(v)); watcher.emit("party:public-watch");
  const until = (check: () => boolean) => expect.poll(check, { timeout: 4000 }).toBe(true);
  const hidden = await emit(b, "party:create", { name: "乙", publicRoom: false, game: "test" });
  expect(store.get(hidden.code).recruitGame).toBeUndefined();
  const first = await emit(a, "party:create", { name: "甲", publicRoom: true, game: "test" });
  expect(first.snapshot.recruitGame).toBe("test");
  await until(() => pushes.at(-1)?.rooms.length === 1);
  expect(pushes.at(-1).rooms[0]).toMatchObject({ code: first.code, game: "test", min: 2, online: 1, recruit: true });
  const auth = { code: first.code, token: first.token };
  await emit(a, "party:looking", { ...auth, game: null });
  expect(store.listPublic()[0].game).toBe("test");
  expect((await emit(a, "party:recruit-stop", auth)).ok).toBe(true);
  expect(store.listPublic()[0]).not.toHaveProperty("recruit");
  a.disconnect();
  await until(() => pushes.at(-1)?.rooms.length === 0);
  const c = await client();
  const odd = await emit(c, "party:create", { name: "丙", publicRoom: true, game: "nope" });
  expect(odd.ok).toBe(true); expect(odd.snapshot.recruitGame).toBeNull();
});
