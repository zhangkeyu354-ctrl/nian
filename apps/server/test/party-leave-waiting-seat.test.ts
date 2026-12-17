import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Server } from "socket.io";
import { io as connect, type Socket } from "socket.io-client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { attachCr } from "../src/cr-rooms.ts";
import { attachCz } from "../src/cz-rooms.ts";
import { attachLoveLetter } from "../src/ll-rooms.ts";
import { attachParty } from "../src/party.ts";
import { coffeeParty } from "../src/party-adapters/cr.ts";
import { czParty } from "../src/party-adapters/cz.ts";
import { attachScout } from "../src/scout-rooms.ts";

const cleanups: Array<() => Promise<void>> = [];
afterEach(async () => { vi.useRealTimers(); for (const fn of cleanups.splice(0)) await fn(); });
type Game = "cr" | "scout" | "ll" | "cz";
const emit = (s: Socket, event: string, data: object) => s.timeout(3000).emitWithAck(event, data);

async function table(game: Game) {
  const dir = mkdtempSync(join(tmpdir(), "party-leave-"));
  const http = createServer(), io = new Server(http), sockets: Socket[] = [];
  cleanups.push(async () => {
    sockets.forEach(s => s.disconnect());
    await io.close();
    rmSync(dir, { force: true, recursive: true });
  });
  const child = join(dir, game), opts = { maxRooms: 200, idleMs: 86_400_000 };
  // 这些断言只针对单次请求的事务；不要让后台轮询恰好替测试清掉遗留座位。
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  const adapter = game === "cr" ? coffeeParty(attachCr(io, child, opts)) :
    game === "ll" ? attachLoveLetter(io, child, opts).adapter :
    game === "scout" ? attachScout(io, child, opts).adapter : czParty(attachCz(io, child, opts));
  const store = attachParty(io, join(dir, "party"), [adapter]);
  vi.useRealTimers();
  await new Promise<void>(resolve => http.listen(0, "127.0.0.1", resolve));
  const port = (http.address() as { port: number }).port;
  const open = async () => {
    const s = connect("http://127.0.0.1:" + port, { transports: ["websocket"], reconnection: false });
    sockets.push(s);
    await new Promise<void>((resolve, reject) => { s.once("connect", resolve); s.once("connect_error", reject); });
    return s;
  };
  const people = [];
  let code = "";
  for (const name of ["甲", "乙", "丙", "丁"].slice(0, adapter.min + 1)) {
    const parent = await open();
    const a = await emit(parent, code ? "party:join" : "party:create", { code, name });
    expect(a.ok).toBe(true);
    code = a.code;
    people.push({ parent, name, auth: { code, token: a.token }, id: a.memberId });
  }
  expect((await emit(people[0].parent, "party:start", { ...people[0].auth, game })).ok).toBe(true);
  const seats = await Promise.all(people.map(async p => {
    const { enter } = await emit(p.parent, "party:sync", p.auth);
    const socket = await open();
    const view = async () => (await emit(socket, game + ":join", enter)).snapshot;
    const act = async (type: string) => {
      const s = await view();
      const event = game === "scout" ? "scout:action" : game === "cz" ? "cz:lobby" : game + ":act";
      return emit(socket, event, { ...enter, version: s.version, seq: s.nextSeq, epoch: s.gameEpoch, round: 0, action: { type } });
    };
    return { ...p, view, act };
  }));
  return { store, code, seats };
}

describe.each(["cr", "scout", "ll", "cz"] as const)("%s 派对候场主动离开", game => {
  it.each([1, 0])("席位 %i 离开后只保留其余玩家，仍能开局且积分座次一一对应", async index => {
    const { seats } = await table(game);
    const gone = seats[index], retained = seats.filter(p => p !== gone);
    // 一种情况是还没下载完子桌就退派对；另一种是已经进入子桌的房主主动离开。
    for (const p of index === 0 ? seats : retained) await p.view();
    expect((await emit(gone.parent, "party:leave", gone.auth)).ok).toBe(true);
    const [host, guest] = retained;
    const sync = async () => (await emit(host.parent, "party:sync", host.auth)).snapshot;
    const party = await sync();
    expect(party.hostId).toBe(host.id);
    expect.soft(party.status.seatMemberIds).toEqual(retained.map(p => p.id));
    const lobby = await host.view();
    expect.soft(lobby.players.map((p: { name: string }) => p.name)).toEqual(retained.map(p => p.name));
    if (game === "scout") expect((await guest.act("READY_LOBBY")).ok).toBe(true);
    const start = await host.act("START");
    expect(start.ok, start.error).toBe(true);
    const match = await host.view();
    expect(game === "ll" ? match.table : match.view).toBeTruthy();
    // 局中同一操作不能删除已发牌座位或移动积分索引。
    expect((await emit(guest.parent, "party:leave", guest.auth)).ok).toBe(true);
    expect((await sync()).status.seatMemberIds).toEqual(retained.map(p => p.id));
    expect((await host.view()).players).toHaveLength(retained.length);
  });

  it("暂离与保存失败均不应丢席", async () => {
    const { store, seats, code } = await table(game);
    const [host, guest] = seats;
    await guest.view();
    const before = (await host.view()).players;
    expect((await emit(guest.parent, "party:pause", guest.auth)).ok).toBe(true);
    expect((await host.view()).players).toEqual(before);
    expect((await emit(guest.parent, "party:resume", guest.auth)).ok).toBe(true);
    const save = vi.spyOn(store, "save").mockImplementationOnce(() => { throw Error("模拟存档失败"); });
    try {
      const result = await emit(guest.parent, "party:leave", guest.auth);
      expect(result.ok).toBe(false);
      expect(store.get(code).members.map(m => m.id)).toEqual(seats.map(p => p.id));
      expect((await host.view()).players).toEqual(before);
      expect((await emit(guest.parent, "party:sync", guest.auth)).ok).toBe(true);
    } finally { save.mockRestore(); }
  });
});
