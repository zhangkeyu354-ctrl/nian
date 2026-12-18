import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Server } from "socket.io";
import { io as dial, type Socket } from "socket.io-client";
import { describe, expect, it } from "vitest";
import { attachCascadia } from "../src/ca-rooms.ts";
import { BASE_CATALOG } from "../../../packages/shared/src/ca/ca-catalog.ts";
import { CA_EVENTS as E, CA_OFFLINE_MS, type CaAck, type CaCommand } from "../../../packages/shared/src/ca-protocol.ts";
import { chooseCaAutoAction, chooseCaQuickAutoAction } from "../../../packages/shared/src/ca/engine.ts";

type Seat = { code:string; token:string; playerId:string };
const ack = (s:Socket,e:string,d:object):Promise<CaAck> => s.timeout(3000).emitWithAck(e,d);
function ok(x:CaAck) { expect(x.ok,x.error).toBe(true); return x; }
function seat(a:CaAck):Seat {ok(a); return {code:a.code!,token:a.token!,playerId:a.playerId!};}
async function rig(path:string,clock:{now:number}){
  const h=createServer(),server=new Server(h),sockets:Socket[]=[];
  const store=attachCascadia(server,path,{maxRooms:12,idleMs:24*3600_000,clock:()=>clock.now},BASE_CATALOG);
  store.restore();
  await new Promise<void>(r=>h.listen(0,"127.0.0.1",r));
  return {
    store, connect: async()=>{const url="http://127.0.0.1:"+(h.address() as {port:number}).port;
      const s=dial(url,{transports:["websocket"],forceNew:true,reconnection:false});sockets.push(s);
      await new Promise<void>((r,e)=>{s.once("connect",r);s.once("connect_error",e)});return s;},
    close:async()=>{for(const s of sockets)s.disconnect();await new Promise<void>(r=>server.close(()=>r()));},
  };
}
const snap=async(s:Socket,p:Seat)=>ok(await ack(s,E.join,p)).snapshot!;
const create=async(s:Socket)=>seat(await ack(s,E.create,{name:"房主",requestId:randomBytes(24).toString("hex")}));
async function claim(s:Socket,c:string,name:string){ok(await ack(s,E.join,{code:c}));return seat(await ack(s,E.claim,{code:c,name}));}
async function command(s:Socket,p:Seat,c:CaCommand){const v=await snap(s,p);return ack(s,E.act,{...p,version:v.version,match:v.match,command:c});}
async function eventually(f:()=>boolean){for(let i=0;i<100&&!f();i++)await new Promise(r=>setTimeout(r,10));expect(f()).toBe(true);}
const options={mode:"standard",quick:true} as const;

describe("官方快速局 · 实际 Socket.IO 与磁盘回座",()=>{
  it("同一桌版本两个不同玩家同时补放均成交；重复、错局与重启后旧票不能再用",async()=>{
    const path=mkdtempSync(join(tmpdir(),"ca-quick-parallel-")),time={now:800_000};
    let host=await rig(path,time);
    try{
      const sockets=await Promise.all(Array.from({length:3},()=>host.connect()));
      const h=await create(sockets[0]);
      ok(await command(sockets[0],h,{type:"SET_CONFIG",options}));
      expect((await snap(sockets[0],h)).startGate).toMatchObject({minimum:2,ready:false});
      expect((await command(sockets[0],h,{type:"START"})).error).toMatch(/至少两席/);
      const seats=[h,await claim(sockets[1],h.code,"甲"),await claim(sockets[2],h.code,"乙")];
      let v=ok(await command(sockets[0],h,{type:"START"})).snapshot!;
      const actors:number[]=[];
      for(let i=0;i<2;i++){
        const at=seats.findIndex(p=>p.playerId===v.info!.activeSeatId);
        actors.push(at);
        v=ok(await command(sockets[at],seats[at],{type:"ACT",input:chooseCaAutoAction(v.info!)})).snapshot!;
      }
      const market=structuredClone(v.info!.market), current=v.info!.activeSeatId;
      const packets=actors.map(at=>({...seats[at],version:v.version,match:v.match,
        command:{type:"ACT",input:chooseCaQuickAutoAction(v.info!,seats[at].playerId)!}}));
      expect(packets.every(p=>p.command.input?.type==="quick-place")).toBe(true);
      const replies=await Promise.all(packets.map((p,i)=>ack(sockets[actors[i]],E.act,p)));
      expect(replies.every(r=>r.ok)).toBe(true);
      const fresh=await snap(sockets[0],h);
      expect(fresh.info).toMatchObject({turn:3,activeSeatId:current,market});
      expect(fresh.info!.quick!.seats.map(p=>p.pairs.length).sort()).toEqual([4,4,5]);
      expect((await ack(sockets[actors[0]],E.act,packets[0])).ok).toBe(false);
      expect((await ack(sockets[actors[0]],E.act,{...packets[0],match:v.match-1})).error).toMatch(/不属于当前对局/);
      const original=fresh.info!.quick;
      const noSecrets=JSON.stringify(fresh);
      for(const field of ['"quickStock"','"deck"','"bag"','"retiring"']) expect(noSecrets).not.toContain(field);
      await host.close();host=await rig(path,time);
      const reconnected=await Promise.all(seats.map(()=>host.connect()));
      for(let i=0;i<3;i++)expect((await snap(reconnected[i],seats[i])).seats[i].id).toBe(seats[i].playerId);
      expect((await snap(reconnected[0],h)).info!.quick).toEqual(original);
      expect((await ack(reconnected[actors[0]],E.act,packets[0])).ok).toBe(false);
    }finally{await host.close();rmSync(path,{force:true,recursive:true});}
  });

  it("离线90秒只代走市场，不自动消费额外配对；回座拿原许可，轮到自己时旧选点自然失效",async()=>{
    const path=mkdtempSync(join(tmpdir(),"ca-quick-disconnect-")),time={now:800_000},host=await rig(path,time);
    try{
      const sockets=await Promise.all([host.connect(),host.connect()]);
      const h=await create(sockets[0]),seats=[h,await claim(sockets[1],h.code,"访客")];
      const v=ok(await command(sockets[0],h,{type:"START",options})).snapshot!;
      const at=seats.findIndex(p=>p.playerId===v.info!.activeSeatId),other=1-at,room=host.store.rooms.get(h.code)!;
      sockets[at].disconnect();
      await eventually(()=>!room.online(seats[at].playerId));
      expect(room.view().deadline).toBe(time.now+CA_OFFLINE_MS);
      time.now+=CA_OFFLINE_MS;host.store.tick(time.now);
      const after=room.view();
      expect(after.systemMove?.source).toBe("timeout");
      expect(after.info!.turn).toBe(2);
      expect(after.info!.quick!.seats.map(p=>p.pairs.length)).toEqual([5,5]);
      const back=await host.connect(),returned=await snap(back,seats[at]);
      expect(returned.seats[returned.me].id).toBe(seats[at].playerId);
      const move=chooseCaQuickAutoAction(returned.info!,seats[at].playerId)!;
      expect(move.ticket.afterMarket).toBe(1);
      const next=ok(await command(sockets[other],seats[other],{type:"ACT",input:chooseCaAutoAction(returned.info!)})).snapshot!;
      expect(next.info!.activeSeatId).toBe(seats[at].playerId);
      const denied=await ack(back,E.act,{...seats[at],match:returned.match,version:returned.version,command:{type:"ACT",input:move}});
      expect(denied.ok).toBe(false);expect(denied.error).toMatch(/空档已结束/);
      expect(denied.snapshot!.info!.quick!.seats.map(p=>p.pairs.length)).toEqual([5,5]);
    }finally{await host.close();rmSync(path,{force:true,recursive:true});}
  });
});
