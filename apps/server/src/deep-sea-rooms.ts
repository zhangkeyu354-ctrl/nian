import * as fs from "node:fs";
import {join} from "node:path";
import type { PartyAdapter } from "./party.ts";
import { randomBytes, randomInt } from "node:crypto";
import type { Server } from "socket.io";
import { collect, duo, deal, deck, move, view, type Count, type Table } from "../../../packages/deep-sea/table.ts";
type Room={mission?:Table["mission"];code:string;names?:string[];recovery?:string[];n:Count|2;practice:boolean;keys:string[];connections:string[];game?:Table;version:number;seen:number};
function shuffled(){
  const a=deck.slice();
  for(let i=a.length-1;i>0;i--){const j=randomInt(i+1);[a[i],a[j]]=[a[j],a[i]]}
  return a;
}
function startRound(r:Room){
  return r.n===2?duo(shuffled(),randomInt(26),r.practice,r.mission):deal(r.n,shuffled(),r.practice,r.mission);
}
export function attachDeepSea(io:Server,limit:number,ttl:number,dir:string):PartyAdapter{
  const ns=io.of("/deep-sea"), rooms=new Map<string,Room>();
  fs.mkdirSync(dir,{recursive:true});
  const file=(code:string)=>join(dir,code+".json");
  function save(r:Room){
    r.seen=Date.now();
    const path=file(r.code);
    fs.writeFileSync(path+".tmp",JSON.stringify({...r,connections:undefined}),{mode:0o600});
    fs.renameSync(path+".tmp",path);
  }
  function finish(r:Room){
    if(r.game?.phase==="take"){collect(r.game);r.version++;save(r)}
  }
  for(const name of fs.readdirSync(dir)){
    if(!/^[a-f0-9]{24}\.json$/.test(name))continue;
    try{
      const r:Room=JSON.parse(fs.readFileSync(join(dir,name),"utf8"));
      if(name!==r.code+".json"||!Array.isArray(r.keys))throw Error("invalid snapshot");
      if(Date.now()-r.seen>ttl){fs.unlinkSync(file(r.code));continue}
      r.connections=r.keys.map(()=>"");
      finish(r);rooms.set(r.code,r);
    }catch{console.warn("深海任务存档无法加载",name)}
  }
  const publish=(r:Room)=>{
    r.connections.forEach((id,i)=>ns.sockets.get(id)?.emit("table",{
      names:r.names,mission:r.mission,version:r.version,n:r.n,online:r.connections.map(Boolean),seat:i,practice:r.practice,
      game:r.game?view(r.game,i):null
    }));
  };
  const expire=setInterval(()=>{
    for(const [code,r] of rooms)if(!r.connections.some(Boolean)&&Date.now()-r.seen>ttl){rooms.delete(code);try{fs.unlinkSync(file(code))}catch{console.warn("清理存档失败",code)}}
  },60000);
  expire.unref();
  io.httpServer.once("close",()=>clearInterval(expire));
  ns.on("connection",socket=>{
    let room:Room|undefined,seat=-1;
    socket.on("enter",(msg,reply)=>{
      if(typeof reply!=="function"||!msg||room)return;
      let code=msg.code,r:Room|undefined;
      if(!code){
        if(![2,3,4,5].includes(msg.n)||rooms.size>=limit)return reply({error:"无法创建房间"});
        code=randomBytes(12).toString("hex");
        r={code,mission:[8,12,32].includes(msg.mission)?msg.mission:undefined,n:msg.n,practice:msg.practice===true,keys:[],connections:[],version:0,seen:Date.now()};
        rooms.set(code,r);
      }else r=rooms.get(code);
      if(!r)return reply({error:"房间已失效"});
      seat=r.keys.indexOf(msg.key);
      if(msg.recover){
        seat=r.recovery?.indexOf(msg.recover)??-1;
        if(seat<0||r.names)return reply({error:"找回码无效"});
        r.keys[seat]=randomBytes(24).toString("hex");
        r.recovery![seat]=randomBytes(16).toString("hex");
      }
      if(seat<0){
        if(msg.key||r.keys.length>=r.n)return reply({error:"座位无效或已坐满"});
        seat=r.keys.push(randomBytes(24).toString("hex"))-1;
      }
      room=r;
      const old=r.connections[seat];
      r.connections[seat]=socket.id;
      if(old)ns.sockets.get(old)?.disconnect();
      if(!r.names){
        r.recovery??=r.keys.map(()=>"");
        r.recovery[seat] ||= randomBytes(16).toString("hex");
      }
      if(!r.game&&r.keys.length===r.n){r.game=startRound(r);r.version++}
      save(r);reply({code,key:r.keys[seat],seat,recovery:r.recovery?.[seat]});publish(r);
    });
    socket.on("act",(msg,reply)=>{
      if(typeof reply!=="function")return;
      const r=room;
      if(!r?.game||r.connections[seat]!==socket.id||msg?.version!==r.version)return reply(false);
      if(msg.action==="again"&&!r.names&&seat===0&&["won","lost"].includes(r.game.phase)){
        const prev=r.game;
        r.game=startRound(r);
        if(prev.phase==="lost"){r.game.rescue=prev.rescue;r.game.attempt=prev.attempt+1}
      }else if(msg.partner===true){
        if(!r.game.partner||seat!==r.game.cap||r.game.turn!==2||!["play","pass","accept"].includes(msg.action)
           ||!move(r.game,2,msg.action,typeof msg.card==="string"?msg.card:""))return reply(false);
      }else if(!move(r.game,seat,msg.action,typeof msg.card==="string"?msg.card:""))return reply(false);
      r.version++;save(r);reply(true);publish(r);
      if(r.game.phase==="take"){

        setTimeout(()=>{finish(r);publish(r)},2110).unref();
      }
    });
    socket.on("disconnect",()=>{
      if(room?.connections[seat]===socket.id){
        room.connections[seat]="";save(room);publish(room);
      }
    });
  });
  return {
    game:"ds",min:3,max:5,bots:false,
    start(members){
      if(rooms.size>=limit||members.length<3||members.length>5)throw Error("无法创建深海任务牌桌");
      const n=members.length as Count,code=randomBytes(12).toString("hex");
      const keys=members.map(()=>randomBytes(24).toString("hex"));
      const names=members.map(({name},i)=>Array.from(name.replace(/[^\p{L}\p{N}]/gu,"")).slice(0,4).join("")||"队员"+(i+1));
      const r:Room={code,n,names,keys,connections:keys.map(()=>""),practice:true,version:1,seen:Date.now(),game:deal(n,shuffled(),true)};
      save(r);rooms.set(code,r);
      return {code,seats:keys.map((token,i)=>({token,playerId:String(i)}))};
    },
    result(code){
      const r=rooms.get(code),phase=r?.game?.phase;
      if(!r||(phase!=="won"&&phase!=="lost"))return null;
      return {finished:true,ranking:r.keys.map((_,i)=>i),points:r.keys.map(()=>phase==="won"?r.n:0)};
    }
  };
}
