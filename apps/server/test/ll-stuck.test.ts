import { afterEach, describe, expect, it } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Server } from "socket.io";
import { io as clientIo, type Socket } from "socket.io-client";
import { attachLoveLetter, LoveLetterRoom } from "../src/ll-rooms.ts";
import { attachParty } from "../src/party.ts";

const cleanup: Array<() => void | Promise<void>> = [];
afterEach(async () => { for (const f of cleanup.splice(0).reverse()) await f(); });
const temp = () => { const d = mkdtempSync(join(tmpdir(), "ll-off-")); cleanup.push(() => rmSync(d, { recursive: true, force: true })); return d; };
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

describe("情书：轮到的人离线", () => {
  const room = () => new LoveLetterRoom({ schema: 1, code: "OFFL", version: 0, match: 0, updatedAt: Date.now(), party: false, edition: "modern", players: [], state: null, hostId: null }, temp());
  it("离线满时限后由系统代出，牌局继续；没到时限或人回来了就不代出", () => {
    const r = room(), a = r.claim("甲"), b = r.claim("乙");
    const host = r.me(a.token)!, guest = r.me(b.token)!;
    r.connections.set(host.id, 1); r.connections.set(guest.id, 1);
    r.action(host, r.file.version, { type: "START", starter: 1 });
    r.connections.delete(guest.id);
    expect(r.tickOffline(1000, 500)).toBe(false);
    expect(r.snap(a.token).away).toEqual({ seat: 1, deadline: 1500 });
    expect(r.tickOffline(1400, 500)).toBe(false);
    r.connections.set(guest.id, 1);
    expect(r.tickOffline(1600, 500)).toBe(false);
    expect(r.snap(a.token).away).toBeNull();
    r.connections.delete(guest.id);
    expect(r.tickOffline(2000, 500)).toBe(false);
    const before = r.file.version;
    expect(r.tickOffline(2500, 500)).toBe(true);
    expect(r.file.version).toBe(before + 1);
    const g = r.file.state!;
    expect(g.phase === "round-end" || g.turn === 0).toBe(true);
  });
  it("离线代出大臣时，同一个回合的留牌不再多等一次", () => {
    const r=room(), a=r.claim("甲"), b=r.claim("乙");
    const host=r.me(a.token)!, guest=r.me(b.token)!;
    r.connections.set(host.id,1); r.connections.set(guest.id,1);
    r.action(host,r.file.version,{type:"START",starter:1});
    const g=r.file.state!;
    if(g.mode==="premium") throw Error("只测试新版大臣");
    // 一套合法牌序。6 大臣和 9 公主在手，托管会先选择低阶的 6。
    g.seats[0].hand=[2]; g.seats[1].hand=[6,9];
    g.deck=[1,1,4,1,7,2,3,8,1,1,0,6,5,0];
    g.reserve=4; g.exposed=[1,3,5];
    r.connections.delete(guest.id);
    const before=r.file.version;
    expect(r.tickOffline(1_000)).toBe(false);
    expect(r.awayWait()?.deadline).toBe(91_000);
    expect(r.tickOffline(90_999)).toBe(false);
    expect(r.tickOffline(91_000)).toBe(true);
    expect(r.file.version).toBe(before+1);
    expect(r.file.state?.phase).toBe("play");
    expect(r.actingSeat()).toBe(0);
    expect(r.file.state?.seats[1].hand).toEqual([9]);
    expect(r.file.state?.seats[1].discard).toEqual([6]);
    expect(r.tickOffline(91_250)).toBe(false);
    expect(r.awayWait()).toBeNull();
  });
  it("真人都不在时不代出", () => {
    const r = room(), a = r.claim("甲"), b = r.claim("乙");
    const host = r.me(a.token)!; r.connections.set(host.id, 1); r.connections.set(r.me(b.token)!.id, 1);
    r.action(host, r.file.version, { type: "START", starter: 1 });
    r.connections.clear();
    expect(r.tickOffline(0, 0)).toBe(false);
    expect(r.tickOffline(10, 0)).toBe(false);
  });
});

it("房间开局前有人退出房间，剩下的人不会卡在「等大家回到牌桌」", async () => {
  const dir = temp(), http = createServer(), io = new Server(http);
  const { adapter, rooms } = attachLoveLetter(io, join(dir, "ll"), { maxRooms: 4, idleMs: 60_000 });
  attachParty(io, join(dir, "party"), [adapter]);
  await new Promise<void>(resolve => http.listen(0, "127.0.0.1", resolve));
  const port = (http.address() as { port: number }).port, clients: Socket[] = [];
  cleanup.push(async () => { clients.forEach(c => c.disconnect()); await new Promise<void>(resolve => io.close(() => resolve())); });
  const client = async () => { const s = clientIo(`http://127.0.0.1:${port}`, { transports: ["websocket"] }); clients.push(s); await new Promise<void>(r => s.once("connect", r)); return s; };
  const emit = (s: Socket, e: string, d: unknown) => s.timeout(2000).emitWithAck(e, d) as Promise<any>;
  const a = await client(), b = await client(), c = await client();
  const pa = await emit(a, "party:create", { name: "甲" });
  const pb = await emit(b, "party:join", { code: pa.code, name: "乙" });
  const pc = await emit(c, "party:join", { code: pa.code, name: "丙" });
  const enter = new Promise<any>(r => a.once("party:enter", r)), enterB = new Promise<any>(r => b.once("party:enter", r));
  expect((await emit(a, "party:start", { code: pa.code, token: pa.token, game: "ll" })).ok).toBe(true);
  const seatA = await enter, seatB = await enterB;
  const ga = await client(), gb = await client();
  expect((await emit(ga, "ll:join", { code: seatA.code, token: seatA.token })).ok).toBe(true);
  expect((await emit(gb, "ll:join", { code: seatB.code, token: seatB.token })).ok).toBe(true);
  const r = rooms.get(seatA.code)!;
  expect(r.file.players).toHaveLength(3);
  // 丙没打开游戏页面就退出了派对
  expect((await emit(c, "party:leave", { code: pa.code, token: pc.token })).ok).toBe(true);
  void pb;
  await wait(600);
  expect(r.file.players.map(p => p.name)).toEqual(["甲", "乙"]);
  const snap = (await emit(ga, "ll:join", { code: seatA.code, token: seatA.token })).snapshot;
  const start = await emit(ga, "ll:act", { code: seatA.code, token: seatA.token, version: snap.version, action: { type: "START" } });
  expect(start.ok).toBe(true);
  expect(start.snapshot.table).not.toBeNull();
});

it("情书房间数满了时，腾掉没人连着、10 分钟没动的旧房，新房照样能开", async () => {
  const dir = temp(), http = createServer(), io = new Server(http);
  const { rooms } = attachLoveLetter(io, dir, { maxRooms: 2, idleMs: 24 * 3600_000 });
  await new Promise<void>(resolve => http.listen(0, "127.0.0.1", resolve));
  const port = (http.address() as { port: number }).port;
  const s = clientIo(`http://127.0.0.1:${port}`, { transports: ["websocket"] });
  cleanup.push(async () => { s.disconnect(); await new Promise<void>(resolve => io.close(() => resolve())); });
  await new Promise<void>(r => s.once("connect", r));
  const emit = (e: string, d: unknown) => s.timeout(2000).emitWithAck(e, d) as Promise<any>;
  const a = await emit("ll:create", {}), b = await emit("ll:create", {});
  expect((await emit("ll:create", {})).error).toBe("当前房间数已满");
  rooms.get(a.code)!.file.updatedAt -= 11 * 60_000;
  const c = await emit("ll:create", {});
  expect(c.ok).toBe(true);
  expect([...rooms.keys()].sort()).toEqual([b.code, c.code].sort());
});

it("胡闹咖啡厅房间数满了时，同样腾掉没人连着、10 分钟没动的旧房", async () => {
  const { CrRooms } = await import("../src/cr-rooms.ts");
  let now = 1_000_000;
  const store = new CrRooms(temp(), () => now, 2, 24 * 3600_000);
  const a = store.create(), b = store.create();
  expect(() => store.create()).toThrow("房间已满");
  now += 11 * 60_000; b.file.updatedAt = now;
  const c = store.create();
  expect([...store.rooms.keys()].sort()).toEqual([b.file.code, c.file.code].sort());
  void a;
});

it("马戏星探房间数满了时，同样腾掉没人连着、10 分钟没动的旧房", async () => {
  const { attachScout } = await import("../src/scout-rooms.ts");
  const http = createServer(), io = new Server(http);
  const store = attachScout(io, temp(), { maxRooms: 2, idleMs: 24 * 3600_000 }) as any;
  await new Promise<void>(resolve => http.listen(0, "127.0.0.1", resolve));
  const port = (http.address() as { port: number }).port;
  const s = clientIo(`http://127.0.0.1:${port}`, { transports: ["websocket"] });
  cleanup.push(async () => { s.disconnect(); await new Promise<void>(resolve => io.close(() => resolve())); });
  await new Promise<void>(r => s.once("connect", r));
  const emit = (e: string, d: unknown) => s.timeout(2000).emitWithAck(e, d) as Promise<any>;
  const a = await emit("scout:create", {}), b = await emit("scout:create", {});
  expect((await emit("scout:create", {})).ok).toBe(false);
  store.rooms.get(a.code).file.updatedAt -= 11 * 60_000;
  const c = await emit("scout:create", {});
  expect(c.ok).toBe(true);
  expect([...store.rooms.keys()].sort()).toEqual([b.code, c.code].sort());
});

it("情书：回到原座后立即再断线，重新等满九十秒才代出", async () => {
  const dir = temp(), http = createServer(), io = new Server(http);
  const { adapter, rooms } = attachLoveLetter(io, join(dir, "ll"), { maxRooms: 4, idleMs: 60_000 });
  attachParty(io, join(dir, "party"), [adapter]);
  await new Promise<void>(done => http.listen(0, "127.0.0.1", done));
  const port = (http.address() as {port:number}).port, clients: Socket[] = [];
  cleanup.push(async () => { clients.forEach(s => s.disconnect()); await new Promise<void>(done => io.close(() => done())); });
  const connect = async () => {
    const s = clientIo(`http://127.0.0.1:${port}`, {transports:["websocket"]});
    clients.push(s); await new Promise<void>(done => s.once("connect",done)); return s;
  };
  const call = (s:Socket,event:string,req:object) => s.timeout(2500).emitWithAck(event,req);
  const host=await connect(), guest=await connect();
  const parent=await call(host,"party:create",{name:"房主"});
  const member=await call(guest,"party:join",{code:parent.code,name:"玩家"});
  expect((await call(host,"party:start",{code:parent.code,token:parent.token,game:"ll"})).ok).toBe(true);
  const a=(await call(host,"party:sync",{code:parent.code,token:parent.token})).enter;
  const b=(await call(guest,"party:sync",{code:parent.code,token:member.token})).enter;
  const childHost=await connect(), childGuest=await connect(), room=rooms.get(a.code)!;
  const joinedA=await call(childHost,"ll:join",{code:a.code,token:a.token});
  const joinedB=await call(childGuest,"ll:join",{code:b.code,token:b.token});
  expect(joinedA.snapshot.mySeat).toBe(0); expect(joinedB.snapshot.mySeat).toBe(1);
  expect((await call(childHost,"ll:act",{code:a.code,token:a.token,version:joinedB.snapshot.version,action:{type:"START",starter:1}})).ok).toBe(true);
  expect(room.actingSeat()).toBe(1);
  const tick=room.tickOffline.bind(room), before=room.file.version;
  room.tickOffline=()=>false; // Drive the scheduler deterministically; the joins/disconnects are real sockets.
  const absent=async()=>{for(let i=0;i<120&&room.live(room.file.players[1]);i++)await wait(10);expect(room.live(room.file.players[1])).toBe(false);};
  childGuest.disconnect(); await absent();
  expect(tick(1000)).toBe(false); expect(room.awayWait()?.deadline).toBe(91_000);
  const quick=await connect();
  const rejoined=await call(quick,"ll:join",{code:b.code,token:b.token});
  expect(rejoined.ok).toBe(true); expect(rejoined.snapshot.mySeat).toBe(1); expect(rejoined.snapshot.version).toBe(before);
  expect(room.live(room.file.players[1])).toBe(true);
  quick.disconnect(); await absent();
  expect(tick(3250)).toBe(false); expect(room.awayWait()?.deadline).toBe(93_250);
  expect(tick(91_000)).toBe(false); expect(room.file.version).toBe(before);
  expect(tick(93_249)).toBe(false); expect(tick(93_250)).toBe(true); expect(room.file.version).toBe(before+1);
});
