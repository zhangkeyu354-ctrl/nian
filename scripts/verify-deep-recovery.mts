import {deepSeaParty} from "../apps/server/src/party-adapters/ds.ts";
import assert from "node:assert/strict";
import {mkdtempSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {Server} from "socket.io";
import {io} from "socket.io-client";
import {attachDeepSea} from "../apps/server/src/deep-sea-rooms.ts";
import {once} from "node:events";
const dir=mkdtempSync(join(tmpdir(),"ds-check-"));
async function launch(){
 const server=new Server(0);
 const store=attachDeepSea(server,20,60000,dir),party=deepSeaParty(store);
 const port=server.httpServer.address().port;
 async function enter(msg:object){
  const s=io("http://127.0.0.1:"+port+"/deep-sea",{reconnection:false});
  const update=once(s,"table");
  const ack=await s.timeout(3000).emitWithAck("enter",msg);
  return {s,ack,state:ack.error?null:(await update)[0]};
 }
 return {server,store,party,enter};
}
let app=await launch();
const first=await app.enter({n:3});
const {code,key,recovery}=first.ack;
const second=await app.enter({code});
const last=await app.enter({code});
assert(!JSON.stringify(last.state).includes(recovery));
const seats=[first,second,last];
let state=last.state;
for(let i=0;i<4;i++){
 const actor=seats[state.game.turn].s;
 const next=seats.map(async({s})=>{
   for(;;){
     const update=await once(s,"table",{signal:AbortSignal.timeout(4000)});
     if(update[0].version>state.version)return update;
   }
 });
 const own=seats[state.game.turn].state.game;
 assert(await actor.timeout(3000).emitWithAck("act",{version:state.version,action:i?"play":"accept",card:i?own.legal[0]:""}));
 (await Promise.all(next)).forEach(([v],j)=>seats[j].state=v);
 state=seats[0].state;
}
assert.equal(state.game.phase,"take");
const party=app.party.start([{name:"甲"},{name:"乙"},{name:"丙"}],{addBots:0});
await app.server.close();
app=await launch();
const moved=await app.enter({code,recover:recovery});
assert.deepEqual(moved.state.game.hand,state.game.hand);
assert.equal(moved.state.game.history.length,1);
assert.notEqual(moved.ack.recovery,recovery);
assert((await app.enter({code,key})).ack.error);
assert((await app.enter({code,recover:recovery})).ack.error);
const mate=await app.enter({code:party.code,key:party.seats[1].token});
assert.equal(mate.state.names[1],"乙");
assert.equal(mate.state.seat,1);
assert(!mate.ack.recovery);
await app.server.close();
app=await launch();
assert.equal((await app.enter({code,key:moved.ack.key})).state.game.history.length,1);
// 派对：第 1 关起步，过关后“再开一局”接第 2 关，没过则保留求救和次数；客户端伪造的进度不算
const table=app.store.rooms.get(party.code)!,crew=[{name:"甲"},{name:"乙"},{name:"丙"}];
assert.equal(table.mission,1);
table.log=[{mission:1,attempts:1,rescue:false,won:true}];table.game!.phase="won";
const second_=app.store.rooms.get(app.party.start(crew,{addBots:0,settings:app.party.replaySettings!(party.code)}).code)!;
assert.equal(second_.mission,2);assert.equal(second_.log!.length,1);
second_.game!.phase="lost";second_.game!.rescue=true;
const third=app.store.rooms.get(app.party.start(crew,{addBots:0,settings:app.party.replaySettings!(second_.code)}).code)!;
assert.equal(third.mission,2);assert.equal(third.game!.attempt,2);assert.equal(third.game!.rescue,true);
const forged=app.store.rooms.get(app.party.start(crew,{addBots:0,settings:{mission:5,log:[{}],retry:{attempt:9,rescue:true}}}).code)!;
assert.equal(forged.mission,5);assert.equal(forged.log,undefined);assert.equal(forged.game!.attempt,1);
// 限时关卡：开始计时后服务器重启，到点仍判失败并写进日志
const solo=await app.enter({n:3,mission:16,timed:true}),mates=[solo,await app.enter({code:solo.ack.code}),await app.enter({code:solo.ack.code})];
const timed=app.store.rooms.get(solo.ack.code)!;
let ver=timed.version;const act=async(p:number,action:string)=>{assert(await mates[p].s.timeout(3000).emitWithAck("act",{version:ver,action,card:""}),action);ver=timed.version};
await act(timed.game!.turn,"yes");
while(timed.game!.objectives.some(o=>(o[1]===90||o[1]===91)&&timed.game!.forecasts?.[o[1]]===undefined)){const o=timed.game!.objectives.find(o=>(o[1]===90||o[1]===91)&&timed.game!.forecasts?.[o[1]]===undefined)!;assert(await mates[o[0]].s.timeout(3000).emitWithAck("act",{version:ver,action:"forecast",card:o[1]+":1"}));ver=timed.version}
await act(timed.game!.cap,"clock");
assert(timed.deadline!-Date.now()>149000);
timed.deadline=Date.now()+1500;app.store.save(timed);
await app.server.close();
app=await launch();
const late=await app.enter({code:solo.ack.code,key:solo.ack.key});
assert(late.state.left<=1500);
const [ended]=await once(late.s,"table",{signal:AbortSignal.timeout(4000)});
assert.equal(ended.game.phase,"lost");assert.equal(ended.game.timeout,true);assert.equal(ended.log.at(-1).won,false);
await app.server.close();
console.log("PASS: seat transfer, revoked keys, party seats and campaign, two restarts around trick capture, timer across a restart");
