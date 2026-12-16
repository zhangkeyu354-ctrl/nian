/** Real Socket.IO fan-out and restart test, with normal-rate input, on an isolated localhost server. */
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Server } from "socket.io";
import { io as connect, type Socket } from "socket.io-client";
import { attachDrawingImpostor } from "../apps/server/src/di-rooms.ts";
import { DI, type EnterReply, type InkDelivery, type RoomSnapshot } from "../packages/shared/src/di-protocol.ts";

const data = mkdtempSync(join(tmpdir(),"di-live-proof-")), sockets: Socket[] = [];
const http = createServer();
const net = new Server(http);
const store = attachDrawingImpostor(net, data, { maxRooms:4, idleMs:60_000 });
await new Promise<void>(r=>http.listen(0,"127.0.0.1",r));
let address = "http://127.0.0.1:" + (http.address() as {port:number}).port;
const wait=(ms:number)=>new Promise<void>(r=>setTimeout(r,ms));
const rpc = async <T,>(s:Socket,event:string,data:object={})=>{
  const res=await s.timeout(5_000).emitWithAck(event,data) as T & {ok:boolean,error?:string};
  assert(res.ok,res.error ?? "room operation failed");
  return res;
};
async function client() {
  const s=connect(address,{forceNew:true,transports:["websocket"],reconnection:false});
  sockets.push(s);
  await new Promise<void>((r,j)=>s.once("connect",r).once("connect_error",j));
  return s;
}
async function until(test:()=>boolean,name:string){
  for(let i=0;i<150;i++){if(test())return;await wait(20);}
  throw Error(name);
}
let n = 12;
let proof: Record<string,unknown>={};
try {
  const peers = await Promise.all(Array.from({length:n},()=>client()));
  const news:RoomSnapshot[] = [];
  peers.forEach((s,i)=>s.on(DI.update,snap=>{news[i]=snap;}));
  const {snapshot:first,token}=await rpc<EnterReply>(peers[0]!,DI.create,{name:"测试00",settings:{capacity:n,impostors:3,draw:45,publicRoom:true}});
  const code=first.code,tokens=[token!];
  const observer=await client();
  let observed:RoomSnapshot|undefined;
  observer.on(DI.update,v=>observed=v);
  const open=await rpc<{rooms:{code:string}[]}>(observer,DI.list);
  assert(open.rooms.some(r=>r.code===code));
  await rpc(observer,DI.enter,{code});
  for(let i=1;i<n;i++){
    await rpc(peers[i]!,DI.enter,{code});
    const p=await rpc<EnterReply>(peers[i]!,DI.claim,{code,name:"测试"+i});
    tokens[i]=p.token!;
  }
  await Promise.all(peers.slice(1).map((s,i)=>rpc(s,DI.action,{code,token:tokens[i+1],action:{type:"READY",ready:true}})));
  await rpc(peers[0]!,DI.action,{code,token:tokens[0],action:{type:"START"}});
  const r=store.rooms.get(code)!;
  const m=r.file.game!;
  assert.equal(m.phase,"ROLE");
  m.until=Date.now()-1; // fixture server only; the real page honors its regular timer
  await until(()=>news.filter(s=>s?.view?.phase==="DRAW").length===n&& observed?.view?.phase==="DRAW","everyone sees draw");
  const views=news.map(s=>s.view!);
  assert.equal(views.filter(v=>v.role==="impostor").length,3);
  assert.equal(views.filter(v=>v.role==="crew").length,9);
  assert.equal(views.filter(v=>v.prompt).length,9);
  assert.equal(views.filter(v=>v.team.length===2).length,3);
  assert.equal(observed?.view?.prompt,null);
  assert(!JSON.stringify(observed).includes('"deck"'));
  const sent = new Map<string,number>(), delays:number[]=[];
  const received = new Map<string,Set<string>>();
  peers.forEach((s,i)=>{
    const own=news[i]!.me!;
    const seen=new Set<string>();received.set(own,seen);
    s.on(DI.inkEvent,(batch:InkDelivery[])=>{
      for(const j of batch){
        assert.equal(j.code,code);
        if(j.seat!==own){
          seen.add(j.ink.id);
          const at=sent.get(j.ink.id);if(at!==undefined)delays.push(performance.now()-at);
        }
      }
    });
  });
  const start=performance.now();
  for(let part=0;part<15;part++){
    await Promise.all(peers.map((s,i)=>{
      const id=i+"-"+part;sent.set(id,performance.now());
      return rpc(s,DI.ink,{code,token:tokens[i],scope:news[i]!.view!.scope,action:{
        id, type:"stroke",stroke:"line-"+i,pen:"brush",color:"#292138",width:9,part,done:part===14,points:[[180+part*40,170+i*25+part*11]],
      }});
    }));
    await wait(75);
  }
  await until(()=>[...received.values()].every(v=>v.size===15*(n-1)),"all clients see all eleven partners");
  delays.sort((x,y)=>x-y);
  const own0=news[0]!.me!, old=news[2]!.me!;
  const erase={id:"undo1",type:"undo"};
  await rpc(peers[0]!,DI.ink,{code,token:tokens[0],scope:news[0]!.view!.scope,action:erase});
  let remote:BookReply=await rpc(peers[2]!,DI.page,{code,match:m.id,round:1,seat:own0});
  assert.equal(remote.page.ops.at(-1)?.type,"undo");
  peers[2]!.disconnect();
  const back=await client();
  const restored=await rpc<EnterReply>(back,DI.enter,{code,token:tokens[2]});
  assert.equal(restored.snapshot.me,old);
  assert.equal(restored.book[own0]?.ops.at(-1)?.type,"undo");
  assert.equal(restored.book[old]?.ops.length,15);
  r.flushInk();
  for(const s of sockets)s.disconnect();
  await new Promise<void>(r=>net.close(()=>r()));
  const recoveredHttp=createServer(), recoveredNet=new Server(recoveredHttp);
  const recovered=attachDrawingImpostor(recoveredNet,data);
  try {
    await new Promise<void>(r=>recoveredHttp.listen(0,"127.0.0.1",r));
    address="http://127.0.0.1:"+(recoveredHttp.address() as {port:number}).port;
    const s=await client();
    const again=await rpc<EnterReply>(s,DI.enter,{code,token:tokens[2]});
    assert.equal(again.snapshot.me,old);
    assert.equal(again.book[own0]?.ops.at(-1)?.type,"undo");
    assert.equal(again.book[old]?.ops.length,15);
    assert.equal(recovered.rooms.get(code)?.file.players.length,12);
    proof={players:n,rateHz:1000/75,clientReceipts:delays.length,expectedReceipts:n*(n-1)*15,roundsInProof:1,network:"localhost, normal ink input, no internet simulation",
      p95Millis:Math.round(delays[Math.floor(delays.length*.95)]!),peakMillis:Math.round(delays.at(-1)!),durationMs:Math.round(performance.now()-start),
      seenUndo:true,sameSeatAfterRefresh:true,sameInkAfterServerRestart:true,publicList:true,secretsScoped:true,deckSize:store.rooms.get(code)?.pack.prompts.length};
    assert.equal(delays.length, n*(n-1)*15);
    assert(Number(proof.p95Millis)<400);
    console.log(JSON.stringify(proof,null,2));
    if(process.env.DI_NET_REPORT) writeFileSync(process.env.DI_NET_REPORT,JSON.stringify(proof,null,2));
  } finally { for(const s of sockets)s.disconnect();await new Promise<void>(r=>recoveredNet.close(()=>r())); }
} finally {
  for(const s of sockets)s.disconnect();
  if(http.listening) await new Promise<void>(r=>net.close(()=>r()));
}
type BookReply={page:{ops:{type:string}[]}};
