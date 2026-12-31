/** Focused room allocation check: every published game, ordinary and party entry.
 * Run only against an isolated localhost server, never the live site. */
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { io, type Socket } from "socket.io-client";
import { isRoomAllocation } from "../apps/server/src/room-admission.ts";
const base = process.env.ENTRY_TEST_URL ?? "http://127.0.0.1:36481";
assert(["127.0.0.1","localhost","[::1]"].includes(new URL(base).hostname), "local only");
const source=readFileSync("apps/web/src/GameHall.tsx","utf8").split("export const GAMES: Game[] = [")[1].split("\n];")[0];
const ids=[...source.matchAll(/\{\s*id:\s*"([^"]+)"/g)].map(x=>x[1]);
const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
const newId=()=>randomBytes(16).toString("hex");
const sockets:Socket[]=[];
async function open(ns="") {
  // Each simulated visitor is a distinct cookie/device, like real participants.
  const s=io(base+ns,{transports:["websocket"],forceNew:true,reconnection:false,extraHeaders:{Cookie:"zl_d="+newId()+".2026-12-31"}});
  sockets.push(s);
  await new Promise<void>((resolve,reject)=>{s.once("connect",resolve);s.once("connect_error",reject);});
  return s;
}
function closeAll(){for(const s of sockets.splice(0))s.close();}
const ask=(s:Socket,event:string,payload:object)=>s.timeout(6000).emitWithAck(event,payload);
const results:{game:string;entry:string;ok:boolean;error?:string}[]=[];
const check=(r:any)=>{assert(r && r.ok!==false&&!r.error,JSON.stringify(r));return r;};
const codeOf=(r:any)=>r.code??r.data?.code??r.snapshot?.code??r.snapshot?.room?.code;
async function individual(game:string) {
  const ns=game==="clever"?"/clever":game==="ds"?"/deep-sea":"";
  const s=await open(ns); let event=game+":create", payload:any={name:"容量测试",requestId:newId()};
  if(["tw","jx","md","hw","ww","nd","dc","sc","avalon","quest"].includes(game))payload={};
  if(game==="dbd"){event="room:create";payload={playerCount:5};}
  if(game==="crime-scene")event="cs:create";
  if(game==="wt")payload={capacity:4};
  if(game==="tp"||game==="fa"){event="dp:create";payload={mode:game,count:4};}
  if(game==="ca"||game==="ek")payload.requestId=randomBytes(24).toString("hex");
  if(game==="clever"){event="command";payload={op:"create",id:0,n:2,name:"容量测试"};}
  if(game==="ds"){event="enter";payload={code:"",n:2};}
  if(game==="rose"){event="rose";payload={type:"create",name:"容量测试"};}
  if(game==="camel"){event="camel:command";payload={kind:"enter",code:"",name:"容量测试"};}
  assert(isRoomAllocation(ns||"/",event,payload),"未被统一开房保护识别："+event);
  let r:any;
  if(game==="camel") r=await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error("camel timeout")),6000);s.once("camel:table",x=>{clearTimeout(t);resolve(x)});s.once("camel:notice",x=>{clearTimeout(t);reject(Error(x))});s.emit(event,payload)});
  else r=check(await ask(s,event,payload));
  const code=codeOf(r);assert.equal(typeof code,"string",JSON.stringify(r).slice(0,500));
}
const index=await open();const seed=check(await ask(index,"party:create",{name:"容量索引"}));const games=seed.snapshot.games as {game:string,min:number,max:number,bots:boolean}[];
closeAll();
assert.deepEqual(games.map(g=>g.game).sort(),ids.map(id=>id==="crime-scene"?"cs":id).sort());
for(const [i,g] of games.entries()){
  if(process.env.ADMISSION_GAMES && !process.env.ADMISSION_GAMES.split(",").includes(g.game)) continue;
  for(const entry of ["ordinary","party"]){
    if(process.env.ADMISSION_ENTRY&&process.env.ADMISSION_ENTRY!==entry)continue;
    try{
      if(entry==="ordinary")await individual(g.game);
      else {
        const h=await open(), mode=i%2?"voice":"text", publicRoom=i%4>=2;
        const p=check(await ask(h,"party:create",{name:"测试房主",mode,publicRoom,game:g.game}));
        for(let k=1;k<g.min;k++){const guest=await open();check(await ask(guest,"party:join",{code:p.code,name:"队友"+k}));}
        const entered=new Promise<any>((resolve,reject)=>{const timer=setTimeout(()=>reject(Error("party enter timeout")),6000);h.once("party:enter",x=>{clearTimeout(timer);resolve(x)});});
        check(await ask(h,"party:start",{code:p.code,token:p.token,game:g.game}));
        const seat=await entered;assert.equal(seat.game,g.game);assert.equal(typeof seat.code,"string");
        const sync=check(await ask(h,"party:sync",{code:p.code,token:p.token}));assert.equal(sync.enter.code,seat.code);
      }
      results.push({game:g.game,entry,ok:true});
    }catch(e){results.push({game:g.game,entry,ok:false,error:String(e)});}
    finally{closeAll();await sleep(125);}
    console.log(JSON.stringify(results.at(-1)));
  }
}
writeFileSync(process.env.ENTRY_REPORT??"/tmp/room-admission-all.json",JSON.stringify(results,null,2));
const bad=results.filter(x=>!x.ok);console.log(JSON.stringify({games:games.length,entries:results.length,passed:results.length-bad.length,bad},null,2));if(bad.length)process.exitCode=1;
