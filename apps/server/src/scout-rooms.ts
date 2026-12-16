import {randomBytes,randomInt} from "node:crypto";
import {mkdirSync,readdirSync,readFileSync,renameSync,rmSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import type {Server,Socket} from "socket.io";
import {apply,start,privateView,type Match} from "../../../packages/scout/src/index.ts";
import {SCOUT_EVENTS as E,type ScoutAction,type ScoutSnapshot} from "../../../packages/shared/src/scout-protocol.ts";
import {onEngineClose} from "./engine-close.ts";
import {tokenRoomLifecycle} from "./token-room-lifecycle.ts";
import { scoutParty } from "./party-adapters/scout.ts";

type Seat={id:string;token:string;name:string;ready:boolean;disconnectedAt:number|null}
type Saved={schema:1;code:string;version:number;gameEpoch:number;party:boolean;hostId?:string;players:Seat[];state:Match|null;seq:Record<string,number>;updatedAt:number}
const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const codePattern=/^[A-HJ-NP-Z2-9]{4}$/;
function ensure(v:unknown,why:string):asserts v{if(!v)throw Error(why)}
const fields:Record<ScoutAction["type"],string[]>={
 READY_LOBBY:[],START:[],REMATCH:[],LEAVE:[],NEXT:[],LOCK:["flip"],SHOW:["from","to"],
 SCOUT:["end","slot","flip"],BOTH:["end","slot","flip","from","to"]
};
export class ScoutRoom{
 connections=new Map<string,number>();
 constructor(public file:Saved,public dir:string){}
 get code(){return this.file.code}
 static create(code:string,dir:string,party=false){
  return new ScoutRoom({schema:1,code,version:0,gameEpoch:0,party,players:[],state:null,seq:{},updatedAt:Date.now()},dir)
 }
 save(){
  const name=join(this.dir,this.code+".json");mkdirSync(this.dir,{recursive:true});
  this.file.updatedAt=Date.now();
  try{writeFileSync(name+".tmp",JSON.stringify(this.file),{mode:0o600});renameSync(name+".tmp",name)}
  catch(e){rmSync(name+".tmp",{force:true});throw e}
 }
 private change<T>(fn:()=>T):T{
  const old=structuredClone(this.file);try{const r=fn();this.file.version++;this.save();return r}catch(e){this.file=old;throw e}
 }
 syncHost(id:string|null|undefined){
  if(!id||id===this.file.hostId||!this.file.players.some(p=>p.id===id))return false;
  return this.change(()=>{this.file.hostId=id;return true})
 }
 me(token:unknown){return typeof token==="string"?this.file.players.find(p=>p.token===token):undefined}
 claim(name:unknown){
  ensure(typeof name==="string"&&name.trim(),"请输入昵称");
  const n=name.trim().slice(0,16);
  ensure(!this.file.state,"牌局已开始，请以原席位回来");ensure(this.file.players.length<5,"这桌已坐满");
  ensure(!this.file.players.some(p=>p.name===n),"这个昵称已有人使用");
  return this.change(()=>{
   const p={id:randomBytes(12).toString("hex"),token:randomBytes(32).toString("hex"),name:n,ready:false,disconnectedAt:null};
   this.file.players.push(p);this.file.seq[p.id]=0;this.file.hostId??=p.id;
   return {playerId:p.id,token:p.token}
  })
 }
 snap(token?:string):ScoutSnapshot{
  const me=this.me(token),seat=me?this.file.players.indexOf(me):-1;
  return {code:this.code,version:this.file.version,gameEpoch:this.file.gameEpoch,party:this.file.party,hostId:this.file.hostId??null,mySeat:seat>=0?seat:null,serverNow:Date.now(),
   players:this.file.players.map((p,i)=>({id:p.id,name:p.name,seat:i,ready:p.ready,connected:(this.connections.get(p.id)??0)>0})),
   view:this.file.state?privateView(this.file.state,seat):null,...(me?{nextSeq:this.file.seq[me.id]!+1}:{})}
 }
 action(p:Seat,seq:unknown,version:unknown,epoch:unknown,round:unknown,raw:ScoutAction){
  ensure(Number.isSafeInteger(seq)&&(seq as number)>0,"操作序号无效");
  const last=this.file.seq[p.id]!;
  if((seq as number)<=last)return false;
  ensure(seq===last+1,"操作序号已改变");
  ensure(raw&&typeof raw==="object"&&typeof raw.type==="string"&&Object.hasOwn(fields,raw.type),"未知操作");
  ensure(Object.keys(raw).every(k=>k==="type"||fields[raw.type].includes(k)),"操作参数无效");
  // Everyone may lock or ready starting from the same view. Actions involving live card positions must be exact.
  ensure(version===this.file.version||raw.type==="LOCK"||raw.type==="READY_LOBBY","牌桌已经变化，请按新位置重选");
  ensure(epoch===this.file.gameEpoch&&round===(this.file.state?.round??0),"已进入另一局或另一轮");
  const f=this.file,seat=f.players.indexOf(p),host=p.id===f.hostId;
  return this.change(()=>{
   switch(raw.type){
    case "LEAVE":{
     ensure(!f.party&&!f.state,"对局已开始或请从派对离开");
     f.players.splice(seat,1);delete f.seq[p.id];if(host)f.hostId=f.players[0]?.id;return true
    }
    case "READY_LOBBY":ensure(!f.state,"对局已经开始");p.ready=!p.ready;break;
    case "START":{
     ensure(!f.state&&host,"请房主开场");ensure(f.players.length>=2,"至少需要两位玩家");
     ensure(f.players.every(x=>x===p||x.ready),"请等所有玩家准备");
     ensure(f.players.every(x=>(this.connections.get(x.id)??0)>0),"请等玩家回到牌桌");
     f.state=start(f.players.length,randomInt(0x100000000),randomInt(f.players.length));f.gameEpoch++;break
    }
    case "REMATCH":{
     ensure(host&&f.state?.phase==="over"&&!f.party,"普通房房主可以在整局后重开");
     f.state=null;for(const x of f.players)x.ready=false;break
    }
    default:{
     ensure(f.state,"对局尚未开始");if(raw.type==="NEXT")ensure(host,"请房主发下一轮");
     f.state=apply(f.state,seat,raw);
    }
   }
   f.seq[p.id]=seq as number;return true
  })
 }
}
export function attachScout(io:Server,dir:string,opts:{idleMs:number;maxRooms:number}){
 mkdirSync(dir,{recursive:true});const rooms=new Map<string,ScoutRoom>();
 for(const name of readdirSync(dir)){
  if(!name.endsWith(".json")||!codePattern.test(name.slice(0,-5)))continue;
  try{
   const f=JSON.parse(readFileSync(join(dir,name),"utf8")) as Saved;
   ensure(f.schema===1&&name===f.code+".json"&&Array.isArray(f.players)&&f.players.length<=5,"存档异常");
   rooms.set(f.code,new ScoutRoom(f,dir));
  }catch{console.warn("马戏星探：无法读房间存档",name)}
 }
 const create=(party=false)=>{
  ensure(rooms.size<opts.maxRooms,"房间已满");let code:string;
  do{code=Array.from({length:4},()=>alphabet[randomInt(alphabet.length)]).join("")}while(rooms.has(code));
  const room=ScoutRoom.create(code,dir,party);room.save();rooms.set(code,room);return room
 };
 const channel=(code:string)=>"scout:"+code;
 const lifecycle=tokenRoomLifecycle(io,"scout",rooms,dir,channel);
 const broadcast=(r:ScoutRoom)=>{
  lifecycle.refresh(r);
  for(const id of io.sockets.adapter.rooms.get(channel(r.code))??[]){
   const s=io.sockets.sockets.get(id);
   if(s)s.emit(E.update,r.snap(s.data.scoutToken))
  }
 };
 const tick=()=>{for(const [code,r] of rooms)if(Date.now()-r.file.updatedAt>opts.idleMs&&!io.sockets.adapter.rooms.get(channel(code))?.size){
  try{rmSync(join(dir,code+".json"),{force:true});rooms.delete(code)}catch{console.warn("马戏星探：旧房清理失败")}
 }};
 const timer=setInterval(tick,15000);timer.unref();onEngineClose(io,()=>clearInterval(timer));
 io.on("connection",(s:Socket)=>{
  lifecycle.attach(s,broadcast);
  const leave=()=>{
   const r=s.data.scoutRoom as ScoutRoom|undefined, id=s.data.scoutPlayerId as string|undefined;
   delete s.data.scoutRoom;delete s.data.scoutPlayerId;delete s.data.scoutToken;
   if(!r)return;s.leave(channel(r.code));
   if(id){
    const count=(r.connections.get(id)??1)-1;
    if(count>0)r.connections.set(id,count);else{
     r.connections.delete(id);const p=r.file.players.find(x=>x.id===id);if(p)p.disconnectedAt=Date.now();
    }
   }
   broadcast(r)
  };
  const connect=(r:ScoutRoom,p?:Seat)=>{
   if(s.data.scoutRoom===r&&s.data.scoutToken===p?.token)return;
   leave();s.data.scoutRoom=r;s.data.scoutPlayerId=p?.id;s.data.scoutToken=p?.token;
   if(p){r.connections.set(p.id,(r.connections.get(p.id)??0)+1);p.disconnectedAt=null} s.join(channel(r.code))
  };
  const find=(code:unknown)=>{
   ensure(typeof code==="string"&&codePattern.test(code.toUpperCase()),"房号不正确");
   const r=rooms.get(code.toUpperCase());ensure(r,"这个房间已不存在");return r
  };
  const listen=(event:string,fn:(e:any)=>object)=>s.on(event,(req:unknown,ack:unknown)=>{
   if(typeof ack!=="function")return;
   try{ensure(req&&typeof req==="object"&&!Array.isArray(req),"操作参数无效");ack({ok:true,...fn(req)})}
   catch(e){const r=s.data.scoutRoom as ScoutRoom|undefined;ack({ok:false,error:e instanceof Error?e.message:"操作失败",...(r?{snapshot:r.snap(s.data.scoutToken)}:{})})}
  });
  listen(E.create,()=>({code:create().code}));
  listen(E.join,req=>{const r=find(req.code),p=r.me(req.token);ensure(req.token===undefined||p,"入座凭证已失效，请回原房号接回座位");connect(r,p);broadcast(r);return {snapshot:r.snap(p?.token)}});
  listen(E.claim,req=>{
   const r=find(req.code);ensure(!(s.data.scoutRoom===r&&r.me(s.data.scoutToken)),"已经入座");
   const name=typeof req.name==="string"?req.name.trim().slice(0,16):"";
   if(name&&lifecycle.forRoom(r).request(name,s))return {pending:true};
   ensure(!r.file.party,"请从派对房入口入座");
   const seat=r.claim(name);connect(r,r.me(seat.token));broadcast(r);return {...seat,snapshot:r.snap(seat.token)}
  });
  listen(E.action,req=>{
   const r=find(req.code),p=r.me(req.token);
   ensure(p&&s.data.scoutRoom===r&&s.data.scoutToken===req.token,"请以原席位回到牌桌");
   const changed=r.action(p,req.seq,req.version,req.epoch,req.round,req.action);
   if(!r.me(req.token))leave();else if(changed)broadcast(r);
   return {changed,snapshot:r.snap(req.token)}
  });
  s.on("disconnect",leave)
 });
 const discard=(r:ScoutRoom)=>{rooms.delete(r.code);rmSync(join(dir,r.code+".json"),{force:true})};
 return {rooms,adapter:scoutParty(rooms,()=>create(true),discard,broadcast)}
}
