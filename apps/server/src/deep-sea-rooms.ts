import * as fs from "node:fs";
import {join} from "node:path";

import { randomBytes, randomInt } from "node:crypto";
import type { Server } from "socket.io";
import { collect, duo, deal, deck, expire as timeUp, move, redeal, view, type Count, type Setup, type Table } from "../../../packages/deep-sea/table.ts";
import { draw, drawTutorial, rule, LAST } from "../../../packages/deep-sea/missions.ts";
/** 航海日志的一行：第几关、试了几次（求救另加一次） */
type Entry={mission:number;attempts:number;rescue:boolean;won:boolean};
export type Room={mission?:Table["mission"];code:string;names?:string[];recovery?:string[];n:Count|2;practice:boolean;keys:string[];connections:string[];game?:Table;version:number;seen:number;
  /** 大家同时表态的这一步从哪个版本开始；同一步里别人先点了不算过期 */
  step?:number;
  /** 双人局开房时选的：能不能求救换牌 */
  swap?:boolean;
  timed?:boolean; log?:Entry[]; ids?:number[]; used?:number[]; deadline?:number; host?:number};
/** 几个人会同时点的步骤 */
const TOGETHER:Record<string,string[]>={vote:["agree","cancel"],exchange:["give"],share:["ready"]};
function shuffled(){
  const a=deck.slice();
  for(let i=a.length-1;i>0;i--){const j=randomInt(i+1);[a[i],a[j]]=[a[j],a[i]]}
  return a;
}
const isMission=(m:unknown):m is number=>Number.isInteger(m)&&(m as number)>=1&&(m as number)<=LAST;
function startRound(r:Room,keep=false){
  const n=(r.n===2?3:r.n) as Count;
  let setup:Setup|undefined;
  if(r.mission){
    const x=rule(r.mission,r.timed);
    if(!keep||!r.ids){
      r.ids=draw(r.mission,n,k=>randomInt(k),r.timed,r.used);
      r.used=[...(r.used??[]),...r.ids].slice(-40);
    }
    setup={ids:r.ids,alloc:x.alloc,comm:x.comm,need:x.need,seconds:x.seconds};
  }else if(!r.practice){
    if(!keep||!r.ids)r.ids=drawTutorial(n,k=>randomInt(k));
    setup={ids:r.ids,alloc:"turns"};
  }
  r.deadline=undefined;
  // manual_EN p20: independent uniform color rank, return it before shuffling.
  const rank=randomInt(1,10);
  for(;;){
    const t=r.n===2?duo(shuffled(),randomInt(26),r.practice,r.mission,rank,setup):deal(r.n,shuffled(),r.practice,r.mission,rank,setup);
    if(!setup||!redeal(t,setup.ids)){if(r.n===2&&r.swap)t.swap=true;return t}
  }
}
/** 一局结束时记进航海日志；同一关只留一行 */
function record(r:Room){
  const g=r.game;
  if(!r.mission||!g||g.phase!=="won"&&g.phase!=="lost")return;
  const log=r.log??=[],e:Entry={mission:r.mission,attempts:g.attempt,rescue:g.rescue,won:g.phase==="won"},last=log.at(-1);
  if(last&&last.mission===e.mission&&!last.won)log[log.length-1]=e;else log.push(e);
  r.log=log.slice(-60);
}
export function attachDeepSea(io:Server,limit:number,ttl:number,dir:string,activity?:(name:string)=>void){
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
    if(r.game?.phase==="take"){collect(r.game);record(r);r.version++;save(r)}
  }
  const timers=new Map<string,NodeJS.Timeout>();
  /** 限时关卡到点：先收完桌上打满的一墩，再判超时 */
  function arm(r:Room){
    clearTimeout(timers.get(r.code));timers.delete(r.code);
    if(!r.deadline||!r.game||["won","lost"].includes(r.game.phase))return;
    const game=r.game;
    timers.set(r.code,setTimeout(()=>{
      if(r.game!==game||rooms.get(r.code)!==r)return;
      finish(r);
      if(["won","lost"].includes(game.phase)){publish(r);return}
      timeUp(game);record(r);r.version++;save(r);publish(r);
    },Math.max(0,r.deadline-Date.now())).unref());
  }
  for(const name of fs.readdirSync(dir)){
    if(!/^[a-f0-9]{24}\.json$/.test(name))continue;
    try{
      const r:Room=JSON.parse(fs.readFileSync(join(dir,name),"utf8"));
      if(name!==r.code+".json"||!Array.isArray(r.keys))throw Error("invalid snapshot");
      if(Date.now()-r.seen>ttl){fs.unlinkSync(file(r.code));continue}
      r.connections=r.keys.map(()=>"");
      finish(r);rooms.set(r.code,r);arm(r);
    }catch{console.warn("深海任务存档无法加载",name)}
  }
  const publish=(r:Room)=>{
    r.connections.forEach((id,i)=>ns.sockets.get(id)?.emit("table",{
      names:r.names,host:r.host??0,mission:r.mission,timed:!!r.timed,log:r.log??[],left:r.deadline?Math.max(0,r.deadline-Date.now()):null,version:r.version,step:r.step,n:r.n,online:r.connections.map(Boolean),seat:i,practice:r.practice,swap:!!r.swap,
      game:r.game?view(r.game,i):null
    }));
  };
  const expire=setInterval(()=>{
    for(const [code,r] of rooms)if(!r.connections.some(Boolean)&&Date.now()-r.seen>ttl){rooms.delete(code);try{fs.unlinkSync(file(code))}catch{console.warn("清理存档失败",code)}}
  },60000);
  expire.unref();
  io.httpServer.once("close",()=>{clearInterval(expire);timers.forEach(t=>clearTimeout(t))});
  ns.on("connection",socket=>{
    let room:Room|undefined,seat=-1;
    socket.on("enter",(msg,reply)=>{
      if(typeof reply!=="function"||!msg||room)return;
      let code=msg.code,r:Room|undefined;
      if(!code){
        if(![2,3,4,5].includes(msg.n)||rooms.size>=limit)return reply({error:"无法创建房间"});
        code=randomBytes(12).toString("hex");
        r={code,mission:isMission(msg.mission)?msg.mission:undefined,timed:msg.timed===true,swap:msg.n===2&&msg.swap===true||undefined,n:msg.n,practice:msg.practice===true,keys:[],connections:[],version:0,seen:Date.now()};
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
      socket.join("ds:"+code);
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
      if(!r?.game||r.connections[seat]!==socket.id||!msg)return reply(false);
      const phase=r.game.phase,together=TOGETHER[phase]?.includes(msg.action)??false;
      if(msg.version!==r.version&&!(together&&r.step!==undefined&&msg.step===r.step))return reply(false);
      const over=phase==="won"||phase==="lost";
      if(msg.action==="again"||msg.action==="redraw"){
        if(r.names||seat||!over)return reply(false);
        const prev=r.game;
        r.game=startRound(r,msg.action==="again"&&phase==="lost");
        if(phase==="lost"){r.game.rescue=prev.rescue;r.game.attempt=prev.attempt+1}
      }else if(msg.action==="mission"){
        // 换关：打完以后，或还没出第一张牌。派对里打完要回派对结算，不能在桌上直接续
        const fresh=!r.game.history.length&&!r.game.trick.length&&!r.game.clock;
        if(seat!==(r.host??0)||!isMission(msg.mission)||!(over&&!r.names||fresh&&!over))return reply(false);
        r.mission=msg.mission;r.timed=msg.timed===true;r.practice=false;r.ids=undefined;r.game=startRound(r);
      }else if(msg.partner===true){
        if(!r.game.partner||seat!==r.game.cap||!view(r.game,seat).partner?.controls||!["play","pass","accept","yes","no","take","back","forecast","give"].includes(msg.action)
           ||!move(r.game,2,msg.action,typeof msg.card==="string"?msg.card:""))return reply(false);
      }else if(!move(r.game,seat,msg.action,typeof msg.card==="string"?msg.card:""))return reply(false);
      if(msg.action==="clock")r.deadline=Date.now()+r.game.seconds!*1000;
      if(["clock","again","redraw","mission"].includes(msg.action))arm(r);
      r.version++;if(!together||r.game.phase!==phase)r.step=r.version;
      save(r);activity?.("ds:"+r.code);reply(true);publish(r);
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
  return {rooms,limit,save,startRound};
}
