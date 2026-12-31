import { describe, expect, it } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Server } from "socket.io";
import { io as client, type Socket } from "socket.io-client";
import { emergencyRoomCap, createRoomAdmission, resourceBlock, isRoomAllocation, installRoomAdmission } from "../src/room-admission.ts";
import { attachLiarsTavern } from "../src/lt-rooms.ts";
import { attachDrawingParty, DrawingRoom } from "../src/drawing-rooms.ts";
import { attachParty } from "../src/party.ts";
import { liarsTavernParty } from "../src/party-adapters/lt.ts";
import { LT_EVENTS } from "../../../packages/shared/src/lt-protocol.ts";
const MB = 1024 * 1024;
const healthy = { available: 768 * MB, heapUsed: 300 * MB, heapLimit: 2048 * MB };
describe("统一开房资源保护", () => {
  it("默认无单游戏数量门槛；只接受显式应急上限", () => {
    for (const v of [undefined, "", "0", "-1", "NaN", "Infinity", "1.5"]) expect(emergencyRoomCap(v)).toBe(Infinity);
    expect(emergencyRoomCap("500")).toBe(500);
  });
  it("只认真正创建牌桌的协议，保留入房、重连、操作和语音", () => {
    for (const event of ["room:create", "dp:create", "lt:create", "avalon:create", "party:create", "party:start", "party:again", "ek:create"]) expect(isRoomAllocation("/", event, {})).toBe(true);
    expect(isRoomAllocation("/", "rose", { type: "create" })).toBe(true);
    expect(isRoomAllocation("/", "camel:command", { kind: "enter", code: "" })).toBe(true);
    expect(isRoomAllocation("/deep-sea", "enter", { code: "" })).toBe(true);
    expect(isRoomAllocation("/clever", "command", { op: "create" })).toBe(true);
    for (const event of ["lt:join", "lt:claim", "room:join", "party:join", "party:resume", "lt:lobby", "lt:command", "dp:stroke", "voice:join"]) expect(isRoomAllocation("/", event, {})).toBe(false);
    expect(isRoomAllocation("/", "rose", { type: "join" })).toBe(false);
    expect(isRoomAllocation("/", "camel:command", { kind: "enter", code: "123456" })).toBe(false);
    expect(isRoomAllocation("/deep-sea", "enter", { code: "old" })).toBe(false);
    expect(isRoomAllocation("/clever", "command", { op: "resume" })).toBe(false);
    expect(isRoomAllocation("/site", "room:create", {})).toBe(false);
  });
  it("真实内存或堆空间紧张才限开房；恢复后自动放行", () => {
    expect(resourceBlock(healthy)).toBe(false);
    expect(resourceBlock({ ...healthy, available: 100 * MB })).toBe(true);
    expect(resourceBlock({ ...healthy, availableDisk: 200 * MB })).toBe(true);
    expect(resourceBlock({ ...healthy, heapUsed: 2000 * MB })).toBe(true);
    let at = 0, sample = { ...healthy };
    const admit = createRoomAdmission({ now: () => at, sample: () => sample, perMinute: 2, globalPerSecond: 3 });
    expect(admit("a")).toBeNull(); expect(admit("a")).toBeNull();
    expect(admit("a")).toContain("频繁");
    expect(admit("b")).toBeNull(); expect(admit("c")).toContain("过多");
    at += 1000; expect(admit("c")).toBeNull();
    sample.available = 50 * MB; at += 300; expect(admit("d")).toContain("负载");
    sample = healthy; at += 60_000; expect(admit("a")).toBeNull();
  });
  it("实际已存201桌的骗子酒馆正常开第202桌；资源紧张时仍能接回原座，存档不被删除", async () => {
    const dir = mkdtempSync(join(tmpdir(), "capacity-real-"));
    const http = createServer(), io = new Server(http);
    let at = 0, sample = { ...healthy };
    installRoomAdmission(io, s => s.id, createRoomAdmission({ sample: () => sample, now: () => at }));
    const store = attachLiarsTavern(io, dir, { maxRooms: emergencyRoomCap(undefined), idleMs: 24 * 3600_000 });
    const old = store.create(), token = old.claim("老玩家"); store.save(old);
    for (let i = 0; i < 200; i++) store.create();
    expect(store.rooms.size).toBe(201);
    let c: Socket | undefined;
    try {
      await new Promise<void>(r => http.listen(0, "127.0.0.1", r));
      c = client("http://127.0.0.1:" + (http.address() as { port: number }).port, { transports: ["websocket"], forceNew: true });
      const req = (event: string, data: object) => c!.timeout(2500).emitWithAck(event, data);
      expect(await req(LT_EVENTS.create, {})).toMatchObject({ ok: true });
      expect(store.rooms.size).toBe(202);
      sample.available = 64 * MB; at += 300;
      expect(await req(LT_EVENTS.create, {})).toMatchObject({ ok: false, code: "SERVER_BUSY" });
      const ret = await req(LT_EVENTS.join, { code: old.code, token });
      expect(ret.ok).toBe(true); expect(ret.snapshot.mySeat).toBe(old.idByToken(token));
      expect(store.rooms.size).toBe(202); expect(existsSync(join(dir, old.code + ".json"))).toBe(true);
      sample = healthy; at += 300;
      expect(await req(LT_EVENTS.create, {})).toMatchObject({ ok: true });
      expect(store.rooms.size).toBe(203);
    } finally { c?.close(); await io.close(); rmSync(dir, { recursive: true, force: true }); }
  });
  it("绘画老上限60桌以上仍能开两个模式，不回收旧文件", async () => {
    const dir = mkdtempSync(join(tmpdir(), "capacity-draw-"));
    const http = createServer(), io = new Server(http);
    installRoomAdmission(io, s => s.id, createRoomAdmission({ sample: () => healthy }));
    for(let i=0;i<61;i++) DrawingRoom.create(dir, i%2 ? "tp" : "fa", 6, "AAA"+String(i).padStart(3,"0").replaceAll("0","Z").replaceAll("1","Y")).save();
    const store = attachDrawingParty(io, dir, emergencyRoomCap(undefined));
    let c: Socket | undefined;
    try {
      await new Promise<void>(r => http.listen(0,"127.0.0.1",r));
      c = client("http://127.0.0.1:"+(http.address() as {port:number}).port,{transports:["websocket"],forceNew:true});
      expect(store.rooms.size).toBe(61);
      for(const mode of ["tp","fa"]) expect(await c.timeout(2500).emitWithAck("dp:create",{mode,count:6})).toMatchObject({ok:true});
      expect(store.rooms.size).toBe(63);
      expect(existsSync(join(dir,"AAAZZZ.json"))).toBe(true);
    } finally { c?.close(); await io.close(); rmSync(dir,{recursive:true,force:true}); }
  });
  it("实测文字/语音、公开/私密派对：负载不足时能入旧房，恢复即能开子桌", async () => {
    const dir = mkdtempSync(join(tmpdir(),"capacity-party-"));
    const http=createServer(),io=new Server(http);
    let at=0, sample={...healthy};
    installRoomAdmission(io,s=>s.id,createRoomAdmission({sample:()=>sample,now:()=>at}));
    const lt=attachLiarsTavern(io,join(dir,"lt"),{maxRooms:Infinity,idleMs:24*3600_000});
    const party=attachParty(io,join(dir,"party"),[liarsTavernParty(lt)]);
    const clients:Socket[]=[];
    try {
      await new Promise<void>(r=>http.listen(0,"127.0.0.1",r));
      const open=()=>{const c=client("http://127.0.0.1:"+(http.address() as {port:number}).port,{transports:["websocket"],forceNew:true});clients.push(c);return c;};
      for(const mode of ["text","voice"]) for(const publicRoom of [false,true]) {
        const a=open(),b=open(),req=(c:Socket,e:string,d:object)=>c.timeout(2500).emitWithAck(e,d);
        sample=healthy;at+=300;
        const h=await req(a,"party:create",{name:"甲",mode,publicRoom,game:"lt"});
        expect(h.ok).toBe(true);
        sample={...healthy,available:64*MB};at+=300;
        expect(await req(a,"party:start",{code:h.code,token:h.token,game:"lt"})).toMatchObject({ok:false,code:"SERVER_BUSY"});
        expect(party.get(h.code).status.type).toBe("LOBBY");
        const g=await req(b,"party:join",{code:h.code,name:"乙"});
        expect(g.ok).toBe(true);
        sample=healthy;at+=300;
        expect(await req(a,"party:start",{code:h.code,token:h.token,game:"lt"})).toMatchObject({ok:true});
        expect(party.get(h.code).status.type).toBe("IN_GAME");
      }
      expect(lt.rooms.size).toBe(4);
    } finally {for(const c of clients)c.close();await io.close();rmSync(dir,{recursive:true,force:true});}
  });
  it("独立协议 Socket.IO 真实连接验证，压力时拦截创建但不拦重连", async () => {
    const http = createServer(), io = new Server(http);
    installRoomAdmission(io,s=>s.id,()=> "资源不足");
    for (const [ns,event] of [["/clever","command"],["/deep-sea","enter"],["/","rose"]]) {
      io.of(ns).on("connection",s=>s.on(event,(_data,ack)=>ack({ok:true})));
    }
    const clients:Socket[]=[];
    try {
      await new Promise<void>(r=>http.listen(0,"127.0.0.1",r));const base="http://127.0.0.1:"+(http.address() as {port:number}).port;
      for(const [ns,event,newBody,joinBody] of [
        ["/clever","command",{op:"create"},{op:"resume",code:"ABCDE"}],
        ["/deep-sea","enter",{code:""},{code:"existing"}],
        ["","rose",{type:"create"},{type:"join",code:"ABCD"}],
      ] as const){
        const c=client(base+ns,{transports:["websocket"],forceNew:true});clients.push(c);
        expect(await c.timeout(2500).emitWithAck(event,newBody)).toMatchObject({ok:false,code:"SERVER_BUSY"});
        expect(await c.timeout(2500).emitWithAck(event,joinBody)).toMatchObject({ok:true});
      }
    } finally { for(const c of clients)c.close();await io.close(); }
  });

});
