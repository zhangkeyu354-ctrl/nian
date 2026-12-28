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
 const party=deepSeaParty(attachDeepSea(server,20,60000,dir));
 const port=server.httpServer.address().port;
 async function enter(msg:object){
  const s=io("http://127.0.0.1:"+port+"/deep-sea",{reconnection:false});
  const update=once(s,"table");
  const ack=await s.timeout(3000).emitWithAck("enter",msg);
  return {s,ack,state:ack.error?null:(await update)[0]};
 }
 return {server,party,enter};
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
await app.server.close();
console.log("PASS: seat transfer, revoked keys, party seats, two restarts around trick capture");
