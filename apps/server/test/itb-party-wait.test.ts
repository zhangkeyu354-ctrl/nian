import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Server } from "socket.io";
import { io as connect, type Socket } from "socket.io-client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { attachImTheBoss } from "../src/itb-rooms.ts";
import { imTheBossParty } from "../src/party-adapters/itb.ts";
import { attachParty } from "../src/party.ts";

type Auth = { code: string; token: string };
type Seat = Auth & { game: "itb"; playerId: string };
type Reply = {
  ok: boolean;
  error?: string;
  code: string;
  token: string;
  memberId: string;
  enter: Seat | null;
  snapshot: { hostId: string; status: { seatMemberIds: string[] } };
};
type Child = {
  code: string;
  self: string;
  host: string;
  started: boolean;
  players: { id: string; name: string; ready: boolean; bot: boolean }[];
  state: { phase: string } | null;
};

const stop: (() => Promise<void>)[] = [];
afterEach(async () => {
  vi.useRealTimers();
  for (const close of stop.splice(0)) await close();
});

const send = (socket: Socket, event: string, args: object): Promise<Reply> => socket.timeout(3000).emitWithAck(event, args);

async function setup() {
  const dir = mkdtempSync(join(tmpdir(), "itb-party-wait-"));
  const http = createServer();
  const io = new Server(http);
  const clients: Socket[] = [];
  stop.push(async () => {
    clients.forEach(s => s.disconnect());
    await io.close();
    rmSync(dir, { recursive: true, force: true });
  });
  // 每项都靠正常联机操作推进，不等待后台轮询修复房间。
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  const game = attachImTheBoss(io, join(dir, "itb"), { fixedSeed: 1, botDelayMs: 1 });
  const adapter = imTheBossParty(game);
  const parties = attachParty(io, join(dir, "party"), [adapter]);
  vi.useRealTimers();
  await new Promise<void>(resolve => http.listen(0, "127.0.0.1", resolve));
  const address = http.address() as { port: number };

  const open = async () => {
    const s = connect("http://127.0.0.1:" + address.port, { transports: ["websocket"], reconnection: false });
    clients.push(s);
    await new Promise<void>((resolve, reject) => {
      s.once("connect", resolve);
      s.once("connect_error", reject);
    });
    return s;
  };

  const parent = async (name: string, code?: string) => {
    const socket = await open();
    const result = await send(socket, code ? "party:join" : "party:create", { code, name });
    expect(result.ok, result.error).toBe(true);
    const auth = { code: result.code, token: result.token };
    return {
      auth, id: result.memberId, entry: result.enter,
      launch: (addBots = false) => send(socket, "party:start", { ...auth, game: "itb", addBots }),
      sync: () => send(socket, "party:sync", auth),
      leave: () => send(socket, "party:leave", auth),
    };
  };

  const child = async (seat: Seat) => {
    expect(seat.game).toBe("itb");
    const socket = await open();
    const auth = { code: seat.code, token: seat.token };
    let current: Child | undefined;
    socket.on("itb:snapshot", (s: Child) => { if (s.code === seat.code) current = s; });
    const reply = await send(socket, "itb:join", auth);
    expect(reply.ok, reply.error).toBe(true);
    await vi.waitFor(() => expect(current?.self).toBe(seat.playerId));
    return {
      id: seat.playerId,
      view: () => current!,
      start: () => send(socket, "itb:start", auth),
      ready: (ready: boolean) => send(socket, "itb:ready", { ...auth, ready }),
    };
  };
  return { game, parties, adapter, parent, child };
}

describe("我是大老板：游戏子桌先候场", () => {
  it("允许两人不加人机先入座，人数不足或有人未准备时不开始；第三人进原桌后可以开始", async () => {
    const { parent, child } = await setup();
    const a = await parent("甲"), b = await parent("乙", a.auth.code);
    expect((await a.launch()).ok).toBe(true);
    const e1 = (await a.sync()).enter!, e2 = (await b.sync()).enter!;
    expect(e1.code).toBe(e2.code);
    const h = await child(e1), g = await child(e2);
    expect(h.view().players.map(p => p.name)).toEqual(["甲", "乙"]);
    expect(g.view().players.map(p => p.id)).toEqual([h.id, g.id]);
    expect(h.view().state).toBeNull();
    expect((await h.start()).ok).toBe(false);
    expect(h.view().started).toBe(false);

    const late = await parent("丙", a.auth.code);
    expect(late.entry?.code).toBe(e1.code);
    const p = await child(late.entry!);
    await vi.waitFor(() => expect(h.view().players.map(s => s.id)).toEqual([h.id, g.id, p.id]));
    expect((await a.sync()).snapshot.status.seatMemberIds).toEqual([a.id, b.id, late.id]);
    expect(h.view().state).toBeNull();

    expect((await p.ready(false)).ok).toBe(true);
    expect((await h.start()).ok).toBe(false);
    expect((await p.ready(true)).ok).toBe(true);
    expect((await h.start()).ok).toBe(true);
    await vi.waitFor(() => {
      for (const seat of [h, g, p]) {
        expect(seat.view().started).toBe(true);
        expect(seat.view().state).toBeTruthy();
        expect(seat.view().players.map(s => s.id)).toEqual([h.id, g.id, p.id]);
      }
    });
    const next = await parent("丁", a.auth.code);
    expect(next.entry).toBeNull();
    expect((await a.sync()).snapshot.status.seatMemberIds).toEqual([a.id, b.id, late.id]);
  });

  it("候场主动离开退子桌座位，原房保留并转交房主；存档失败时不丢座", async () => {
    const { parent, child, parties } = await setup();
    const a = await parent("甲"), b = await parent("乙", a.auth.code);
    expect((await a.launch()).ok).toBe(true);
    const e1 = (await a.sync()).enter!, e2 = (await b.sync()).enter!;
    const h = await child(e1), g = await child(e2);
    const c = await parent("丙", a.auth.code), p = await child(c.entry!);

    const failedSave = vi.spyOn(parties, "save").mockImplementationOnce(() => { throw Error("模拟派对存档失败"); });
    expect((await a.leave()).ok).toBe(false);
    failedSave.mockRestore();
    expect((await b.sync()).snapshot.status.seatMemberIds).toEqual([a.id, b.id, c.id]);
    expect(parties.get(a.auth.code).hostId).toBe(a.id);

    expect((await a.leave()).ok).toBe(true);
    await vi.waitFor(() => {
      expect(g.view().host).toBe(g.id);
      expect(g.view().players.map(s => s.id)).toEqual([g.id, p.id]);
    });
    expect((await b.sync()).snapshot.status.seatMemberIds).toEqual([b.id, c.id]);
    expect((await g.start()).ok).toBe(false);
    const d = await parent("丁", a.auth.code);
    expect(d.entry?.code).toBe(e1.code);
    const q = await child(d.entry!);
    await vi.waitFor(() => expect(g.view().players.map(s => s.id)).toEqual([g.id, p.id, q.id]));
    expect((await g.start()).ok).toBe(true);
    await vi.waitFor(() => expect(g.view().started).toBe(true));
    expect(g.view().self).not.toBe(h.id);
  });

  it("保留不候场时的最少人数校验，以及补一个人机直接开局", async () => {
    const { adapter, game, parent, child } = await setup();
    expect(() => adapter.start([{ name: "甲" }, { name: "乙" }], { addBots: 0 })).toThrow(/人数不符合/);
    expect(game.count()).toBe(0);
    const a = await parent("甲"), b = await parent("乙", a.auth.code);
    expect((await a.launch(true)).ok).toBe(true);
    const h = await child((await a.sync()).enter!);
    const g = await child((await b.sync()).enter!);
    for (const c of [h, g]) {
      expect(c.view().started).toBe(true);
      expect(c.view().players).toHaveLength(3);
      expect(c.view().players.filter(p => p.bot)).toHaveLength(1);
    }
  });
});
