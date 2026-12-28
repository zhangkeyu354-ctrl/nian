import assert from "node:assert/strict";
import {io} from "socket.io-client";
import {setTimeout as pause} from "node:timers/promises";

const endpoint = new URL("/deep-sea",process.env.DS_URL??"http://127.0.0.1:3199").href;
const seats = Array.from({length:3},()=>io(endpoint,{autoConnect:false,forceNew:true}));
let code="";
const keys:string[]=[];
const states:any[]=[];
const until=async(test:()=>boolean)=>{
  for(let i=0;i<300;i++){if(test())return;await pause(50)}
  throw Error("state timeout");
};
for(const [i,s] of seats.entries()){
  s.on("table",data=>{states[i]=data});
}
async function enter(i:number){
  const s=seats[i];s.connect();
  const r=await s.timeout(12000).emitWithAck("enter",{code,key:keys[i],n:3});
  assert.equal(r.seat,i);if(code)assert.equal(r.code,code);
  code=r.code;if(keys[i])assert.equal(r.key,keys[i]);
  keys[i]=r.key;
}
const send=(i:number,version:number,action:string,card="")=>
 seats[i].timeout(10000).emitWithAck("act",{version,action,card});
try{
 for(const i of [0,1,2])await enter(i);
 await until(()=>states.filter(x=>x?.game).length===3);
 for(const [i,state] of states.entries()){
  const wire=JSON.stringify(state);
  for(const key of keys)assert(!wire.includes(key));
  for(const peer of states)if(peer.seat!==i)for(const card of peer.game.hand)assert(!wire.includes('"'+card+'"'));
 }
 const cap=states[0].game.cap,v=states[0].version;
 assert.equal(await send((cap+1)%3,v,"accept"),false);
 assert.equal(await send(cap,v,"accept"),true);
 assert.equal(await send(cap,v,"accept"),false);
 await until(()=>states.every(s=>s.version===v+1));
 const hands=states.map(s=>s.game.hand);
 const intruder=io(endpoint,{forceNew:true});
 try{assert((await intruder.timeout(10000).emitWithAck("enter",{code,key:"bad"})).error)}finally{intruder.disconnect()}
 seats[0].disconnect();await pause(3100);await enter(0);
 await until(()=>states.every(x=>x.online.every(Boolean)));
 seats.forEach(s=>s.disconnect());await pause(50200);
 for(const i of [1,2,0])await enter(i);
 await until(()=>states.every(x=>x.online.every(Boolean)));
 for(const [i,s] of states.entries()){
  assert.equal(s.version,v+1);assert.deepEqual(s.game.hand,hands[i]);assert.equal(s.game.turn,cap)
 }
 const start=Date.now();let rejected=0;
 do{
   const seat=rejected%3;
   assert.equal(await send(seat,v+1,"play",hands[(seat+1)%3][0]),false);
   rejected++;await pause(90);
 }while(Date.now()-start<25000);
 assert.equal(await send(cap,v+1,"play","s4"),true);
 console.log("PASS 3 seats, private hands, duplicate, forged seat, reconnect 3s/50s, invalid plays",rejected);
}finally{seats.forEach(s=>s.disconnect())}
