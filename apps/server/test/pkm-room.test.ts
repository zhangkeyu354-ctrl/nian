import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Server } from "socket.io";
import { io as openSocket, type Socket } from "socket.io-client";
import { afterEach, describe, expect, it } from "vitest";
import { RETURN_MS } from "../src/empty-table.ts";
import { attachPkm, PKM_TIMERS } from "../src/pkm-rooms.ts";
import { pkmParty } from "../src/party-adapters/pkm.ts";
import { attachParty } from "../src/party.ts";
import * as engine from "../../../packages/splendor-pokemon/src/index.ts";
import type { PkmClientAction } from "../../../packages/splendor-pokemon/src/index.ts";
import type { PkmRoomAck, PkmRoomAction } from "../../../packages/shared/src/pkm-protocol.ts";

const cleanup: (() => Promise<void>)[] = [];
afterEach(async () => { for (const action of cleanup.splice(0).reverse()) await action(); });
const pause = () => new Promise(r => setTimeout(r, 10));

async function lab(maxRooms = 20, idleMs = 120_000, seed = 17) {
  const root = mkdtempSync(join(tmpdir(), "pkm-func-"));
  const http = createServer();
  const io = new Server(http);
  const clients = new Set<Socket>();
  const clock = { now: 1_000_000 };
  const pkm = attachPkm(io, join(root, "pkm"), { maxRooms, idleMs, clock: () => clock.now }, {
    ...engine,
    createPkmGame: (ids, options) => engine.createPkmGame(ids, { ...options, seed }),
  });
  const party = attachParty(io, join(root, "party"), [pkmParty(pkm)]);
  await new Promise<void>(resolve => http.listen(0, "127.0.0.1", resolve));
  const address = http.address();
  if (typeof address !== "object" || !address) throw new Error("测试端口无效");
  const url = "http://127.0.0.1:" + address.port;
  const dial = async () => {
    const socket = openSocket(url, { transports: ["websocket"], forceNew: true, reconnection: false });
    clients.add(socket);
    await new Promise<void>((resolve, reject) => { socket.once("connect", resolve); socket.once("connect_error", reject); });
    return socket;
  };
  cleanup.push(async () => {
    for (const socket of clients) socket.disconnect();
    await new Promise<void>(resolve => io.close(() => resolve()));
    rmSync(root, { recursive: true, force: true });
  });
  return { pkm, party, dial, clock };
}
function ack<T = PkmRoomAck>(socket: Socket, event: string, body: object): Promise<T> {
  return socket.timeout(2500).emitWithAck(event, body);
}
function okay<T extends { ok: boolean; error?: string }>(reply: T) {
  expect(reply.ok, reply.error).toBe(true);
  return reply;
}
type Seat = { code: string; token: string; playerId: string; game?: string };
function seat(reply: PkmRoomAck): Seat {
  okay(reply); expect(reply.code && reply.token && reply.playerId).toBeTruthy();
  return { code: reply.code!, token: reply.token!, playerId: reply.playerId! };
}
async function status(sock: Socket, player: Seat) {
  return okay(await ack(sock, "pkm:join", player)).snapshot!;
}
async function move(sock: Socket, player: Seat, action: PkmRoomAction) {
  const found = await status(sock, player);
  return ack(sock, "pkm:act", { ...player, version: found.version, seq: found.nextSeq, action });
}

describe("宝可梦普通房", () => {
  it("全桌掉线后先回来的人不会触发代走，这一步至少再留 25 秒；时间本来就够的不变", async () => {
    const { pkm, clock } = await lab();
    const { room, seats } = pkm.create(false, ["甲", "乙"]), [a, b] = seats.map(x => x.playerId) as [string, string];
    room.presence(a, 1); room.presence(b, 1);
    const act = (i: number, action: PkmRoomAction) => room.act(seats[i]!.token, room.file.version, (room.file.seq[seats[i]!.playerId] ?? 0) + 1, action);
    act(0, { type: "READY" }); act(1, { type: "READY" }); act(0, { type: "START", firstPlayerId: b });
    const full = room.file.deadline!;
    room.presence(a, -1); room.presence(b, -1); clock.now += 10_000; room.presence(a, 1); expect(room.file.deadline).toBe(full);
    room.presence(a, -1); clock.now += 120_000; expect(room.tick()).toBe(false);
    room.presence(a, 1); expect(room.tick()).toBe(false); clock.now += RETURN_MS - 1; expect(room.tick()).toBe(false);
    clock.now += 1; expect(room.tick()).toBe(true);
  });
  it("真实房号、在线确认、短房拒开局、两位准备、回座、暗抽与私有札记", async () => {
    const { pkm, dial } = await lab();
    const h = await dial(), g = await dial();
    const host = seat(await ack(h, "pkm:create", { name: "安安" }));
    expect(pkm.findOrdinary(host.code)).toBe(true);
    expect(pkm.locate(host.code, host.token)).toBe(true);
    expect((await move(h, host, { type: "START", firstPlayerId: host.playerId })).error).toContain("至少需要");
    okay(await ack(g, "pkm:join", { code: host.code }));
    const guest = seat(await ack(g, "pkm:claim", { code: host.code, name: "明明" }));
    okay(await move(h, host, { type: "READY" }));
    expect((await move(h, host, { type: "START", firstPlayerId: guest.playerId })).error).toContain("在线并准备");
    okay(await move(g, guest, { type: "READY" }));
    const started = okay(await move(h, host, { type: "START", firstPlayerId: guest.playerId })).snapshot!;
    expect(started.view?.firstPlayerId).toBe(guest.playerId);
    const kept = okay(await move(g, guest, { type: "PLAY", move: { type: "reserve", source: { kind: "deck", stage: 1 } } })).snapshot!;
    const privateCard = kept.view!.own!.reserved[0];
    expect(privateCard).toBeTruthy();
    const publicSide = await status(h, host);
    expect(JSON.stringify(publicSide)).not.toContain(privateCard.id);
    expect(publicSide.notes.at(-1)?.text).toBe("预订了一张牌");
    g.disconnect();
    const anotherTab = await dial();
    const restored = await status(anotherTab, guest);
    expect(restored.players).toHaveLength(2);
    expect(restored.mySeat).toBe(guest.playerId);
    expect(restored.view!.own!.reserved[0]).toEqual(privateCard);
  });

  it("离线房主自动转交，走到超时时系统替离席玩家正常取球", async () => {
    const { pkm, clock, dial } = await lab();
    const h = await dial(), g = await dial();
    const host = seat(await ack(h, "pkm:create", { name: "离线房主" }));
    const guest = seat(await ack(g, "pkm:claim", { code: host.code, name: "在线朋友" }));
    okay(await move(h, host, { type: "READY" }));
    okay(await move(g, guest, { type: "READY" }));
    okay(await move(h, host, { type: "START", firstPlayerId: host.playerId }));
    h.disconnect();
    for (let i = 0; i < 25 && pkm.rooms.get(host.code)!.isOnline(host.playerId); i++) await pause();
    expect(pkm.rooms.get(host.code)!.isOnline(host.playerId)).toBe(false);
    clock.now += PKM_TIMERS.hostHandover + 1;
    pkm.tick();
    const handed = await status(g, guest);
    expect(handed.hostId).toBe(guest.playerId);
    expect(handed.view!.turnPlayerId).toBe(host.playerId);
    clock.now = handed.deadline! + 1;
    pkm.tick();
    const progressed = await status(g, guest);
    expect(progressed.view!.turnPlayerId).toBe(guest.playerId);
    expect(progressed.lastAutomatic?.source).toBe("timeout");
  });

  it("人机可增减，不是房主；把普通房打完后使用同一房号、同一座位重开", async () => {
    const { pkm, clock, dial } = await lab();
    const h = await dial();
    const host = seat(await ack(h, "pkm:create", { name: "单人带搭档" }));
    const firstBot = okay(await move(h, host, { type: "ADD_BOT" })).snapshot!.players[1];
    expect(firstBot.bot).toBe(true);
    okay(await move(h, host, { type: "REMOVE_BOT", playerId: firstBot.id }));
    const rival = okay(await move(h, host, { type: "ADD_BOT" })).snapshot!.players[1];
    expect(rival.id).not.toBe(firstBot.id);
    okay(await move(h, host, { type: "READY" }));
    expect((await move(h, host, { type: "START", firstPlayerId: rival.id })).error).toContain("真人");
    okay(await move(h, host, { type: "START", firstPlayerId: host.playerId }));
    const room = pkm.rooms.get(host.code)!;
    for (let i = 0; i < 500 && room.phase !== "finished"; i++) {
      const actor = room.state!.turnPlayerId!;
      const next = engine.choosePkmAutoAction(room.state!, actor)!;
      if (actor === host.playerId && next.type !== "pass") {
        okay(await move(h, host, { type: "PLAY", move: next as PkmClientAction }));
      } else {
        clock.now = room.file.deadline! + 1;
        pkm.tick();
      }
    }
    const finished = await status(h, host);
    expect(finished.phase).toBe("finished");
    expect(finished.view!.ranking).toHaveLength(2);
    expect(finished.view!.ranking[0].score).toBeGreaterThanOrEqual(18);
    const again = okay(await move(h, host, { type: "REMATCH" })).snapshot!;
    expect(again.code).toBe(host.code);
    expect(again.mySeat).toBe(host.playerId);
    expect(again.phase).toBe("waiting");
    expect(again.players[1].bot && again.players[1].ready).toBe(true);
  });

  it("满额优先回收旧空房，不挤掉在线房，再按闲置期清理", async () => {
    const { pkm, clock, dial } = await lab(2, 25 * 60_000);
    const a = await dial(), b = await dial(), c = await dial();
    const old = seat(await ack(a, "pkm:create", { name: "旧房主" }));
    const active = seat(await ack(b, "pkm:create", { name: "在玩的房主" }));
    a.disconnect();
    for (let i = 0; i < 25 && pkm.rooms.get(old.code)?.isOnline(old.playerId); i++) await pause();
    clock.now += 11 * 60_000;
    const fresh = seat(await ack(c, "pkm:create", { name: "新桌" }));
    expect(pkm.rooms.has(old.code)).toBe(false);
    expect(pkm.rooms.has(active.code)).toBe(true);
    expect(pkm.rooms.has(fresh.code)).toBe(true);
    c.disconnect();
    for (let i = 0; i < 25 && pkm.rooms.get(fresh.code)?.isOnline(fresh.playerId); i++) await pause();
    clock.now += 25 * 60_000 + 1;
    pkm.prune(25 * 60_000, code => code === active.code, clock.now);
    expect(pkm.rooms.has(fresh.code)).toBe(false);
    expect(pkm.rooms.has(active.code)).toBe(true);
  });
});

describe("宝可梦游戏子桌", () => {
  type PartyReply = { ok: boolean; error?: string; code: string; token: string; memberId: string; enter?: Seat };
  function entered(socket: Socket) {
    return new Promise<Seat>(resolve => socket.once("party:enter", resolve));
  }
  async function twoPlayerWaiting(dial: Awaited<ReturnType<typeof lab>>["dial"]) {
    const h = await dial(), g = await dial();
    const host = okay(await ack<PartyReply>(h, "party:create", { name: "先发训练家" }));
    const guest = okay(await ack<PartyReply>(g, "party:join", { code: host.code, name: "等人的朋友" }));
    const hostEnter = entered(h), guestEnter = entered(g);
    okay(await ack(h, "party:start", { code: host.code, token: host.token, game: "pkm" }));
    const [hSeat, gSeat] = await Promise.all([hostEnter, guestEnter]);
    expect((await status(h, hSeat)).phase).toBe("waiting");
    expect((await status(g, gSeat)).phase).toBe("waiting");
    return { h, g, host, guest, hSeat, gSeat };
  }

  it.each(["人机", "真人"] as const)("候场客人主动离开才释放座位，补%s在同牌桌确实开局", async replacement => {
    const { pkm, party, dial } = await lab();
    const { h, g, host, guest, hSeat, gSeat } = await twoPlayerWaiting(dial);
    const guestRequest = { code: host.code, token: guest.token };
    expect((await ack(g, "party:back", guestRequest)).error).toContain("只有房主");
    // Closing the page is not consent to give up the seat. Reconnect with the same party identity.
    g.disconnect();
    for (let i = 0; i < 25 && pkm.rooms.get(hSeat.code)!.isOnline(gSeat.playerId); i++) await pause();
    const off = (await status(h, hSeat)).players.find(p => p.id === gSeat.playerId);
    expect(off).toMatchObject({ connected: false });
    const next = await dial();
    expect(okay(await ack<PartyReply>(next, "party:join", guestRequest)).enter).toEqual(gSeat);
    await status(next, gSeat);

    okay(await ack(next, "party:leave", { ...guestRequest, pkmWaitingCode: hSeat.code }));
    expect((await status(h, hSeat)).players.map(p => p.id)).toEqual([hSeat.playerId]);
    expect(party.rooms.get(host.code)?.members.map(p => p.id)).toEqual([host.memberId]);
    const remaining = party.rooms.get(host.code)?.status;
    expect(remaining).toMatchObject({ code: hSeat.code, seatMemberIds: [host.memberId] });
    expect((await move(h, hSeat, { type: "START", firstPlayerId: hSeat.playerId })).error).toContain("至少需要");

    let newGuestSeat: Seat | undefined;
    if (replacement === "真人") {
      const newGuest = okay(await ack<PartyReply>(next, "party:join", { code: host.code, name: "等人的朋友" }));
      newGuestSeat = newGuest.enter!;
      expect(newGuestSeat.code).toBe(hSeat.code);
      expect(newGuestSeat.playerId).not.toBe(gSeat.playerId);
      await status(next, newGuestSeat);
    } else {
      okay(await move(h, hSeat, { type: "ADD_BOT" }));
    }
    const started = okay(await move(h, hSeat, { type: "START", firstPlayerId: hSeat.playerId })).snapshot!;
    expect(started).toMatchObject({ phase: "playing", code: hSeat.code, view: { round: 1, turnPlayerId: hSeat.playerId } });
    expect(started.players).toHaveLength(2);
    expect(started.players[1].bot === true).toBe(replacement === "人机");
    if (newGuestSeat) expect((await status(next, newGuestSeat)).phase).toBe("playing");
  });

  it("点击退席后如果房主先开局或已切换牌桌则保留房间成员；房主仍可带全桌返回", async () => {
    const { party, dial } = await lab();
    const { h, g, host, guest, hSeat, gSeat } = await twoPlayerWaiting(dial);
    const hostAuth = { code: host.code, token: host.token };
    const guestAuth = { code: host.code, token: guest.token };
    okay(await move(h, hSeat, { type: "START", firstPlayerId: hSeat.playerId }));
    const locked = await ack(g, "party:leave", { ...guestAuth, pkmWaitingCode: hSeat.code });
    expect(locked).toMatchObject({ ok: false, error: "本桌已开局或座位已变化，你没有离开房间" });
    expect((await status(g, gSeat)).phase).toBe("playing");
    expect(party.rooms.get(host.code)?.members.map(p => p.id)).toEqual([host.memberId, guest.memberId]);
    okay(await ack(h, "party:back", hostAuth));
    expect(party.rooms.get(host.code)?.status).toEqual({ type: "LOBBY" });
    const newHost = entered(h), newGuest = entered(g);
    okay(await ack(h, "party:start", { ...hostAuth, game: "pkm" }));
    const [nextHost, nextGuest] = await Promise.all([newHost, newGuest]);
    expect(nextHost.code).not.toBe(hSeat.code);
    const stale = await ack(g, "party:leave", { ...guestAuth, pkmWaitingCode: hSeat.code });
    expect(stale).toMatchObject({ ok: false, error: "原牌桌已变化，你没有离开房间" });
    expect((await status(g, nextGuest)).phase).toBe("waiting");
    expect(party.rooms.get(host.code)?.members.map(p => p.id)).toEqual([host.memberId, guest.memberId]);
  });

  it("先候场、补人机、晚到真人座序稳定，真人同分按名次取房间积分", async () => {
    const { pkm, party, dial, clock } = await lab();
    const h = await dial(), g = await dial();
    type PReply = { ok: boolean; error?: string; code: string; token: string; memberId: string; enter?: Seat };
    const host = okay(await ack<PReply>(h, "party:create", { name: "派对主持" }));
    let hostInside: Seat | undefined, guestInside: Seat | undefined;
    h.on("party:enter", (s: Seat) => { hostInside = s; });
    g.on("party:enter", (s: Seat) => { guestInside = s; });
    okay(await ack(h, "party:start", { code: host.code, token: host.token, game: "pkm", addBots: true }));
    for (let i = 0; i < 25 && !hostInside; i++) await pause();
    expect(hostInside?.game).toBe("pkm");
    expect((await status(h, hostInside!)).phase).toBe("waiting");
    const guest = okay(await ack<PReply>(g, "party:join", { code: host.code, name: "晚到朋友" }));
    guestInside ??= guest.enter;
    expect(guestInside?.code).toBe(hostInside!.code);
    const joined = await status(g, guestInside!);
    expect(joined.players).toHaveLength(3);
    expect(joined.players[1].bot).toBe(true);
    expect(joined.players[2].id).toBe(guestInside!.playerId);
    okay(await move(h, hostInside!, { type: "START", firstPlayerId: hostInside!.playerId }));
    const sub = pkm.rooms.get(hostInside!.code)!;
    for (let i = 0; i < 500 && sub.phase !== "finished"; i++) {
      clock.now = sub.file.deadline! + 1;
      pkm.tick();
    }
    const result = sub.partyResult();
    expect(result?.ranking).toHaveLength(2);
    expect(new Set(result?.ranking)).toEqual(new Set([0, 1]));
    expect(result?.points).toHaveLength(2);
    expect(party.rooms.get(host.code)?.members.map(p => p.id)).toEqual([host.memberId, guest.memberId]);
    okay(await ack(h, "party:back", { code: host.code, token: host.token }));
    expect(party.rooms.get(host.code)?.members.map(p => p.points)).toEqual(result?.points);
  });
});

describe("宝可梦局中挂机托管", () => {
  async function ordinary(dial: Awaited<ReturnType<typeof lab>>["dial"], names: string[]) {
    const clients = await Promise.all(names.map(() => dial()));
    const h = seat(await ack(clients[0], "pkm:create", { name: names[0] }));
    const seats = [h];
    for (let i = 1; i < clients.length; i++) {
      seats.push(seat(await ack(clients[i], "pkm:claim", { code: h.code, name: names[i] })));
    }
    for (let i = 0; i < clients.length; i++) okay(await move(clients[i], seats[i], { type: "READY" }));
    return { clients, seats };
  }

  it("房主直接托管当前回合，保留原牌局但撤销被移出的凭证、暗牌及认领权限", async () => {
    const { pkm, dial, clock } = await lab();
    const { clients: [h, g], seats: [host, guest] } = await ordinary(dial, ["训练家", "暂离玩家"]);
    expect((await move(h, host, { type: "TAKEOVER", playerId: guest.playerId })).ok).toBe(false);
    okay(await move(h, host, { type: "START", firstPlayerId: guest.playerId }));
    const reserved = okay(await move(g, guest, { type: "PLAY", move: { type: "reserve", source: { kind: "deck", stage: 1 } } })).snapshot!.view!.own!.reserved[0];
    expect(reserved).toBeTruthy();
    okay(await move(h, host, { type: "PLAY", move: { type: "take", balls: { red: 1, blue: 1, black: 1, pink: 0, yellow: 0, master: 0 } } }));
    const room = pkm.rooms.get(host.code)!;
    expect(room.state!.turnPlayerId).toBe(guest.playerId);
    const updates = new Promise<NonNullable<PkmRoomAck["snapshot"]>>(resolve => {
      g.on("pkm:update", value => { if (value.kicked) resolve(value); });
    });
    const set = okay(await move(h, host, { type: "TAKEOVER", playerId: guest.playerId })).snapshot!;
    const deniedView = await updates;
    expect(deniedView).toMatchObject({ mySeat: null, view: null, kicked: true });
    expect(deniedView.nextSeq).toBeUndefined();
    expect(JSON.stringify(deniedView)).not.toContain(reserved.id);
    expect(set.players[1]).toMatchObject({ id: guest.playerId, bot: true });
    expect(room.state!.players[1].reserved).toContain(reserved.id);
    expect(room.connections.has(guest.playerId)).toBe(false);
    expect(room.file.deadline).toBe(clock.now + PKM_TIMERS.bot);
    const forced = await ack(g, "pkm:act", { ...guest, version: set.version, seq: 100, action: { type: "PLAY", move: { type: "reserve", source: { kind: "deck", stage: 1 } } } });
    expect(forced).toMatchObject({ ok: false, error: "本局座位已交给人机，不能再次入座" });

    const newDevice = await dial();
    const restored = await status(newDevice, guest);
    expect(restored).toMatchObject({ mySeat: null, view: null, kicked: true });
    expect(restored.nextSeq).toBeUndefined();
    expect(JSON.stringify(restored)).not.toContain(reserved.id);
    expect((await ack(newDevice, "pkm:claim", { code: host.code, name: "暂离玩家", reclaim: true })).error).toContain("由人机在打");
    clock.now += PKM_TIMERS.bot + 1;
    pkm.tick();
    expect((await status(h, host)).lastAutomatic).toEqual({ playerId: guest.playerId, source: "bot" });

    for (let i = 0; i < 500 && room.phase !== "finished"; i++) {
      clock.now = room.file.deadline! + 1;
      pkm.tick();
    }
    expect(room.phase).toBe("finished");
    okay(await move(h, host, { type: "REMATCH" }));
    okay(await move(h, host, { type: "REMOVE_BOT", playerId: guest.playerId }));
    const fresh = seat(await ack(newDevice, "pkm:claim", { code: host.code, name: "暂离玩家" }));
    expect(fresh.playerId).not.toBe(guest.playerId);
    expect(fresh.token).not.toBe(guest.token);
    expect((await status(newDevice, fresh)).mySeat).toBe(fresh.playerId);
    expect((await status(g, guest)).view).toBeNull();
  });

  it("真人过半、不可冒充房主、同一人不能重复计票、支持取消和一分钟过期", async () => {
    const { pkm, dial, clock } = await lab();
    const { clients: [h, a, b, c], seats: [host, one, two, three] } = await ordinary(dial, ["房主", "春山", "青叶", "海风"]);
    okay(await move(h, host, { type: "START", firstPlayerId: host.playerId }));
    expect((await move(a, one, { type: "TAKEOVER", playerId: host.playerId })).error).toContain("只有房主");
    expect((await move(a, one, { type: "VOTE_KICK", playerId: one.playerId })).ok).toBe(false);
    expect(okay(await move(a, one, { type: "VOTE_KICK", playerId: host.playerId })).snapshot?.vote?.need).toBe(2);
    expect(okay(await move(a, one, { type: "VOTE_KICK", playerId: host.playerId })).snapshot?.vote?.yes).toEqual([one.playerId]);
    expect((await move(b, two, { type: "VOTE_KICK", playerId: three.playerId })).error).toContain("已有一项投票");
    expect(okay(await move(h, host, { type: "VOTE_NO" })).snapshot?.vote).toBeUndefined();

    okay(await move(a, one, { type: "VOTE_KICK", playerId: host.playerId }));
    clock.now += PKM_TIMERS.takeoverVote;
    pkm.tick();
    expect((await status(a, one)).vote).toBeUndefined();
    expect((await status(a, one)).hostId).toBe(host.playerId);
    okay(await move(a, one, { type: "VOTE_KICK", playerId: host.playerId }));
    const passed = okay(await move(c, three, { type: "VOTE_KICK", playerId: host.playerId })).snapshot!;
    expect(passed.vote).toBeUndefined();
    expect(passed.hostId).toBe(one.playerId);
    expect(passed.players[0]).toMatchObject({ id: host.playerId, bot: true });
    expect((await status(h, host)).kicked).toBe(true);
  });

  it("游戏子桌转托管不挪动原积分席，下一局正常重新发凭证", async () => {
    const { pkm, party, dial, clock } = await lab();
    type PartyInfo = { ok: boolean; code: string; token: string; memberId: string; enter?: Seat };
    const entered = (socket: Socket) => new Promise<Seat>(resolve => socket.once("party:enter", resolve));
    const [h, g, l] = await Promise.all([dial(), dial(), dial()]);
    const [host, guests] = await (async () => {
      const host = okay(await ack<PartyInfo>(h, "party:create", { name: "主持" }));
      const middle = okay(await ack<PartyInfo>(g, "party:join", { code: host.code, name: "暂停训练家" }));
      const last = okay(await ack<PartyInfo>(l, "party:join", { code: host.code, name: "后来训练家" }));
      return [host, [middle, last]] as const;
    })();
    const hostAuth = { code: host.code, token: host.token };
    const enteredAt = Promise.all([entered(h), entered(g), entered(l)]);
    okay(await ack(h, "party:start", { ...hostAuth, game: "pkm" }));
    const child = await enteredAt;
    await status(h, child[0]); await status(g, child[1]); await status(l, child[2]);
    okay(await move(h, child[0], { type: "ADD_BOT" }));
    okay(await move(h, child[0], { type: "START", firstPlayerId: child[1].playerId }));
    okay(await move(l, child[2], { type: "VOTE_KICK", playerId: child[1].playerId }));
    okay(await move(h, child[0], { type: "VOTE_KICK", playerId: child[1].playerId }));
    const secondTab = await dial();
    expect(await status(secondTab, child[1])).toMatchObject({ kicked: true, view: null, mySeat: null });
    expect((await ack<PartyInfo>(secondTab, "party:join", { code: host.code, token: guests[0].token })).enter).toEqual(child[1]);
    expect((await status(secondTab, child[1])).nextSeq).toBeUndefined();
    const r = pkm.rooms.get(child[0].code)!;
    for (let i = 0; i < 500 && r.phase !== "finished"; i++) {
      clock.now = r.file.deadline! + 1;
      pkm.tick();
    }
    expect(r.phase).toBe("finished");
    const standing = (await status(h, child[0])).view!.ranking;
    const expectedPoints = child.map(seat => 5 - standing.find(line => line.id === seat.playerId)!.rank);
    const result = r.partyResult()!;
    expect(result.points).toEqual(expectedPoints);
    expect(new Set(result.ranking)).toEqual(new Set([0, 1, 2]));
    const newChild = Promise.all([entered(h), entered(secondTab), entered(l)]);
    okay(await ack(h, "party:again", hostAuth));
    const next = await newChild;
    expect(next[1].token).not.toBe(child[1].token);
    expect((await status(secondTab, next[1])).mySeat).toBe(next[1].playerId);
    expect(party.rooms.get(host.code)?.members.map(p => p.points)).toEqual(expectedPoints);
  });
});

describe("宝可梦两端同版本的末轮回执", () => {
  it.each([
    ["普通房捕捉", false, 12, "capture"],
    ["普通房进化", false, 145, "evolve"],
    ["游戏子桌捕捉", true, 12, "capture"],
    ["游戏子桌进化", true, 145, "evolve"],
    ["末步预订不向其他座位公开", false, 53, "reserve"],
  ] as const)("%s", async (_label, inParty, gameSeed, endKind) => {
    const { pkm, dial } = await lab(20, 120_000, gameSeed);
    const h = await dial(), g = await dial();
    let host: Seat, guest: Seat;
    if (inParty) {
      type PartyInfo = { ok: boolean; code: string; token: string };
      const parent = okay(await ack<PartyInfo>(h, "party:create", { name: "先手" }));
      okay(await ack(g, "party:join", { code: parent.code, name: "后手" }));
      const inside = (s: Socket) => new Promise<Seat>(resolve => s.once("party:enter", resolve));
      const seats = Promise.all([inside(h), inside(g)]);
      okay(await ack(h, "party:start", { game: "pkm", code: parent.code, token: parent.token, addBots: false }));
      [host, guest] = await seats;
      await status(h, host); await status(g, guest);
    } else {
      host = seat(await ack(h, "pkm:create", { name: "先手" }));
      guest = seat(await ack(g, "pkm:claim", { code: host.code, name: "后手" }));
      okay(await move(h, host, { type: "READY" }));
      okay(await move(g, guest, { type: "READY" }));
    }
    const start = okay(await move(h, host, { type: "START", firstPlayerId: host.playerId })).snapshot!;
    expect(start.finalAction).toBeUndefined();
    const room = pkm.rooms.get(host.code)!;
    let lastActor: Seat | undefined, lastAction: ReturnType<typeof engine.choosePkmAutoAction> = null;
    let lastBefore: engine.PkmGameState | undefined;
    for (let step = 0; step < 150 && room.phase !== "finished"; step++) {
      lastBefore = room.state!;
      const actor = lastBefore.turnPlayerId!;
      lastAction = engine.choosePkmAutoAction(lastBefore, actor);
      expect(lastAction).toBeTruthy();
      expect(lastAction?.type).not.toBe("pass");
      lastActor = actor === host.playerId ? host : guest;
      okay(await move(actor === host.playerId ? h : g, lastActor, { type: "PLAY", move: lastAction as PkmClientAction }));
    }
    expect(lastAction?.type).toBe(endKind);
    const a = await status(h, host), b = await status(g, guest);
    expect(a.phase).toBe("finished");
    expect(b.phase).toBe("finished");
    expect(a.finalAction).toEqual(b.finalAction);
    expect(a.finalAction).toMatchObject({ version: a.version, kind: endKind, playerId: lastActor!.playerId });
    expect(a.version).toBe(b.version);
    expect(a.notes.at(-1)?.version).toBe(a.version);
    expect(a.view?.ranking).toEqual(b.view?.ranking);
    if (lastAction?.type === "evolve") {
      expect(a.finalAction?.reveal).toMatchObject({ card: { id: lastAction.toId }, from: { id: lastAction.fromId } });
      expect(a.finalAction?.reveal?.paid).toBeUndefined();
    } else if (lastAction?.type === "capture") {
      expect(a.finalAction?.reveal).toMatchObject({ card: { id: lastAction.cardId } });
      const was = lastBefore?.players.find(p => p.id === lastActor?.playerId)?.balls;
      const now = a.view?.players.find(p => p.id === lastActor?.playerId)?.balls;
      expect(a.finalAction?.reveal?.paid).toEqual(Object.fromEntries(engine.PKM_BALLS.map(c => [c, was![c] - now![c]])));
    } else expect(a.finalAction?.reveal).toBeUndefined();

    // Rejoin with the same credential stitches the same version and does not consume/create a seat.
    const secondTab = await dial();
    const restored = await status(secondTab, guest);
    expect(restored.mySeat).toBe(guest.playerId);
    expect(restored.finalAction).toEqual(a.finalAction);
    if (!inParty) {
      const publicView = okay(await ack(h, "pkm:join", { code: host.code })).snapshot!;
      expect(publicView.view).toBeNull();
      expect(publicView.finalAction).toBeUndefined();
      const next = okay(await move(h, host, { type: "REMATCH" })).snapshot!;
      expect(next.finalAction).toBeUndefined();
    }
  });
});
