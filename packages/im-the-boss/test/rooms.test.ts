import { afterAll, describe, expect, it } from "vitest";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Server } from "socket.io";
import { io as connect, type Socket } from "socket.io-client";
import { attachImTheBoss } from "../../../apps/server/src/itb-rooms.ts";

type Reply={ok:boolean;error?:string;code?:string;token?:string;id?:string};
const dir=mkdtempSync(join(tmpdir(),"itb-test-"));const http=createServer();const server=new Server(http);attachImTheBoss(server,dir);const clients:Socket[]=[];
const call=(s:Socket,event:string,payload:object)=>new Promise<Reply>(resolve=>s.emit(event,payload,resolve));
afterAll(async()=>{for(const c of clients)c.disconnect();await new Promise<void>(done=>server.close(()=>done()));rmSync(dir,{recursive:true,force:true});});

describe("我是大老板联机协议",()=>{
  it("三人房间开始、私有视图、非法座位与重复提交",async()=>{
    await new Promise<void>(done=>http.listen(0,"127.0.0.1",done));const port=(http.address() as {port:number}).port;
    for(let i=0;i<3;i++)clients.push(connect(`http://127.0.0.1:${port}`,{transports:["websocket"]}));
    await Promise.all(clients.map(c=>new Promise<void>(done=>c.on("connect",done))));
    const a=await call(clients[0],"itb:create",{name:"甲"});expect(a.ok).toBe(true);const code=a.code!;
    const b=await call(clients[1],"itb:join",{code,name:"乙"});const c=await call(clients[2],"itb:join",{code,name:"丙"});expect(b.ok&&c.ok).toBe(true);
    await call(clients[1],"itb:ready",{code,token:b.token,ready:true});await call(clients[2],"itb:ready",{code,token:c.token,ready:true});
    const start=await call(clients[0],"itb:start",{code,token:a.token});expect(start.ok).toBe(true);
    const seen=await new Promise<any>(resolve=>{clients[1].on("itb:snapshot",resolve);clients[1].emit("itb:join",{code,token:b.token},()=>{});});
    expect(seen.state.seats.filter((p:{hand:unknown[]})=>p.hand.length>0)).toHaveLength(1);expect(seen.state.deck).toEqual([]);expect(seen.state.seed).toBe(0);
    const spoof=await call(clients[2],"itb:command",{code,token:"wrong",version:1,requestId:"spoof-0001",command:{type:"ROLL"}});expect(spoof.ok).toBe(false);
    const placer=seen.state.seats[(seen.state.seats.findIndex((p:{id:string})=>p.id===seen.state.turn)+2)%3];const credentials=new Map([[a.id,a.token],[b.id,b.token],[c.id,c.token]]);
    const valid=await call(clients[0],"itb:command",{code,token:credentials.get(placer.id),version:1,requestId:"place-0001",command:{type:"PLACE",space:9}});expect(valid.ok).toBe(true);
    const duplicate=await call(clients[0],"itb:command",{code,token:credentials.get(placer.id),version:1,requestId:"place-0001",command:{type:"PLACE",space:0}});expect(duplicate.ok).toBe(true);
    const stale=await call(clients[0],"itb:command",{code,token:credentials.get(placer.id),version:1,requestId:"place-0002",command:{type:"PLACE",space:0}});expect(stale.ok).toBe(false);
  });
});
