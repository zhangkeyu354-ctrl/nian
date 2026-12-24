import { cutName } from "./name.ts";
import {randomBytes,randomInt} from "node:crypto";
import {mkdirSync,readdirSync,readFileSync,renameSync,rmSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import type {Server,Socket} from "socket.io";
import {apply,start,privateView,type Match} from "../../../packages/scout/src/index.ts";
import {SCOUT_EVENTS as E,type ScoutAction,type ScoutSnapshot,type ScoutAutoNotice} from "../../../packages/shared/src/scout-protocol.ts";
import {onEngineClose} from "./engine-close.ts";
import {partyOwnsRoom,partyOwnsSeat,tokenRoomLifecycle} from "./token-room-lifecycle.ts";
import { scoutParty } from "./party-adapters/scout.ts";
import {scoutOfflineMove,scoutOfflineWaits,type ArmedScoutWait} from "./scout-offline.ts";
import {scoutBotMove} from "../../../packages/scout/src/bot.ts";
import type {PartyGameSeat} from "./reclaim.ts";

type Seat={id:string;token:string;name:string;ready:boolean;disconnectedAt:number|null;bot?:true}
/** 人机每步之间停一下，让真人看得清。 */
export const SCOUT_BOT_MS=1_600;
type Saved={schema:1;code:string;version:number;gameEpoch:number;party:boolean;hostId?:string;players:Seat[];state:Match|null;seq:Record<string,number>;updatedAt:number;automatic?:ScoutAutoNotice}
const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const codePattern=/^[A-HJ-NP-Z2-9]{4}$/;
function ensure(v:unknown,why:string):asserts v{if(!v)throw Error(why)}
const fields:Record<ScoutAction["type"],string[]>={
 READY_LOBBY:[],ADD_BOT:[],REMOVE_BOT:["target"],START:[],REMATCH:[],LEAVE:[],TRANSFER:["target"],REMOVE:["target"],NEXT:[],LOCK:["flip"],SHOW:["from","to"],
 SCOUT:["end","slot","flip"],BOTH:["end","slot","flip","from","to"]
};
export class ScoutRoom{
 connections=new Map<string,number>();
 private waits:ArmedScoutWait[]=[];
 private botClock:{key:string;at:number}|null=null;
 private live(p:Seat|undefined){return !!p&&(!!p.bot||(this.connections.get(p.id)??0)>0)}
 private online(i:number){return this.live(this.file.players[i])}
 private humansHere(){return this.file.players.some(p=>!p.bot&&(this.connections.get(p.id)??0)>0)}
 /** 轮到人机就按节奏替它出一步；返回是否动过。 */
 tickBots(now=Date.now(),delay=SCOUT_BOT_MS){
  const s=this.file.state;
  if(!s||!this.file.players.some(p=>p.bot)||!this.humansHere()){this.botClock=null;return false}
  const seat=s.phase==="orient"?this.file.players.findIndex((p,i)=>p.bot&&!s.ready[i]):s.phase==="play"&&this.file.players[s.active]?.bot?s.active:-1;
  if(seat<0){this.botClock=null;return false}
  const key=[this.file.gameEpoch,s.revision,seat].join(":");
  if(this.botClock?.key!==key)this.botClock={key,at:now+(s.phase==="orient"?Math.min(delay,400):delay)};
  if(now<this.botClock.at)return false;
  const move=scoutBotMove(s,seat);
  if(!move){this.botClock=null;return false}
  this.change(()=>{this.file.state=apply(s,seat,move)});
  this.botClock=null;return true
 }
 syncWaits(now=Date.now()){
  // 真人全都不在时不托管、人机也停手，等有人回来再继续。
  this.waits=this.humansHere()?scoutOfflineWaits(this.file.state,this.file.gameEpoch,i=>this.online(i),this.waits,now):[];
 }
 tickOffline(now=Date.now()){
  this.syncWaits(now);
  const due=this.waits.filter(w=>w.deadline<=now);
  let didPlay=false;
  for(const pending of due){
   // Re-check at commit for a new connection, round/phase, or a newly advanced turn.
   this.syncWaits(now);
   const w=this.waits.find(x=>x.key===pending.key&&x.deadline<=now);
   const current=this.file.state;
   if(!w||!current||this.online(w.seat))continue;
   const action=scoutOfflineMove(current,w);
   if(!action)continue;
   this.change(()=>{
    const state=apply(current,w.seat,action);
    this.file.state=state;
    this.file.automatic={epoch:this.file.gameEpoch,round:state.round,revision:state.revision,seat:w.seat,kind:action.type as ScoutAutoNotice["kind"]};
   });
   didPlay=true;
  }
  this.syncWaits(now);
  return didPlay;
 }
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
 private cutSeat(id:string){
  const f=this.file,index=f.players.findIndex(p=>p.id===id);
  ensure(index>=0,"这个座位已改变");
  f.players.splice(index,1);delete f.seq[id];
  if(f.hostId===id)f.hostId=(f.players.find(x=>!x.bot)??f.players[0])?.id;
 }
 preparePartyKick(seat:PartyGameSeat,awardsRecorded:boolean){
  ensure(this.file.party&&seat.code===this.code&&this.me(seat.token)?.id===seat.playerId,"房间座位已变化");
  const phase=this.file.state?.phase;
  ensure(!phase||phase==="over","马戏正在演出，不能移出本局玩家；请先结束或返回房间");
  if(phase==="over"){
   ensure(awardsRecorded,"正在同步结算，等分数入账后再移出");
   return {returnToLobby:true,rollback:()=>{}};
  }
  const before=structuredClone(this.file);
  this.change(()=>this.cutSeat(seat.playerId));
  return {returnToLobby:false,rollback:()=>{this.file=before;this.save()}};
 }
 me(token:unknown){return typeof token==="string"?this.file.players.find(p=>p.token===token&&!p.bot):undefined}
 /** 派对房开局时补人机。 */
 addBots(n:number){
  for(let i=0;i<n&&this.file.players.length<5;i++)this.change(()=>{
   let k=1;while(this.file.players.some(x=>x.name==="人机"+k))k++;
   const id="bot-"+randomBytes(10).toString("hex");
   this.file.players.push({id,token:randomBytes(32).toString("hex"),name:"人机"+k,ready:true,disconnectedAt:null,bot:true});this.file.seq[id]=0;
  })
 }
 claim(name:unknown){
  ensure(typeof name==="string"&&name.trim(),"请输入昵称");
  const n=cutName(name, 16);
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
   players:this.file.players.map((p,i)=>({id:p.id,name:p.name,seat:i,ready:p.ready||!!p.bot,connected:this.live(p),...(p.bot?{bot:true}:{})})),
   view:this.file.state?privateView(this.file.state,seat):null,
   waits:this.waits.map(({seat,mode,deadline})=>({seat,mode,deadline})),
   automatic:this.file.automatic?.revision===this.file.state?.revision&&this.file.automatic?.epoch===this.file.gameEpoch?(this.file.automatic??null):null,
   ...(me?{nextSeq:this.file.seq[me.id]!+1}:{})}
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
     ensure(!f.party&&!f.state,"对局已开始或请从房间离开");
     this.cutSeat(p.id);return true
    }
    case "TRANSFER":{
     ensure(host&&!f.party,"只有普通房房主可以转让；房间请用房间成员菜单");
     const target=f.players.find(x=>x.id===raw.target&&x.id!==p.id&&!x.bot);
     ensure(target&&(this.connections.get(target.id)??0)>0,"请选择在线的其他成员");
     f.hostId=target.id;break
    }
    case "REMOVE":{
     ensure(host&&!f.party,"只有普通房房主可以移出成员");
     ensure(!f.state||f.state.phase==="over","马戏正在演出，不能移出本局玩家");
     ensure(typeof raw.target==="string"&&raw.target!==p.id,"不能移出自己的座位");
     if(f.state){f.state=null;f.gameEpoch++;for(const x of f.players)x.ready=false}
     this.cutSeat(raw.target);break
    }
    case "READY_LOBBY":ensure(!f.state,"对局已经开始");p.ready=!p.ready;break;
    case "ADD_BOT":{
     ensure(host&&!f.state,"只有房主可以在开局前加人机");ensure(f.players.length<5,"这桌已坐满");
     let n=1;while(f.players.some(x=>x.name==="人机"+n))n++;
     const id="bot-"+randomBytes(10).toString("hex");
     f.players.push({id,token:randomBytes(32).toString("hex"),name:"人机"+n,ready:true,disconnectedAt:null,bot:true});f.seq[id]=0;break
    }
    case "REMOVE_BOT":{
     ensure(host&&(!f.state||f.state.phase==="over"),"开局后不能移出人机");
     const target=f.players.find(x=>x.id===raw.target&&x.bot);ensure(target,"这个座位不是人机");
     if(f.state){f.state=null;f.gameEpoch++;for(const x of f.players)x.ready=false}
     this.cutSeat(target.id);break
    }
    case "START":{
     ensure(!f.state&&host,"请房主开场");ensure(f.players.length>=2,"至少需要两位玩家");
     ensure(f.players.every(x=>x===p||x.ready||x.bot),"请等所有玩家准备");
     ensure(f.players.every(x=>this.live(x)),"请等玩家回到牌桌");
     f.state=start(f.players.length,randomInt(0x100000000),randomInt(f.players.length));f.gameEpoch++;break
    }
    case "REMATCH":{
     ensure(host&&f.state?.phase==="over"&&!f.party,"普通房房主可以在整局后重开");
     f.state=null;for(const x of f.players)x.ready=!!x.bot;break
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
 // 房间满了就先腾出没人连着、10 分钟没动过的旧房（最久没动的先走），不让废弃房间把新房堵死。
 const makeRoomFor=(now=Date.now())=>{
  if(rooms.size<opts.maxRooms)return;
  const idle=[...rooms.values()].filter(r=>now-r.file.updatedAt>=10*60_000&&!io.sockets.adapter.rooms.get(channel(r.code))?.size&&!(r.file.party&&partyOwnsRoom(io,"scout",r.code)&&now-r.file.updatedAt<2*3600_000)).sort((a,b)=>a.file.updatedAt-b.file.updatedAt);
  for(const r of idle){if(rooms.size<opts.maxRooms)break;try{expired(r);rmSync(join(dir,r.code+".json"),{force:true});rooms.delete(r.code)}catch{console.warn("马戏星探：腾房失败",r.code)}}
 };
 const create=(party=false)=>{
  makeRoomFor();
  ensure(rooms.size<opts.maxRooms,"房间已满");let code:string;
  do{code=Array.from({length:4},()=>alphabet[randomInt(alphabet.length)]).join("")}while(rooms.has(code));
  const room=ScoutRoom.create(code,dir,party);room.save();rooms.set(code,room);return room
 };
 const channel=(code:string)=>"scout:"+code;
 const lifecycle=tokenRoomLifecycle(io,"scout",rooms,dir,channel);
 const credential=(r:ScoutRoom,token:unknown)=>{
  const p=r.me(token);
  return p&&(!r.file.party||partyOwnsSeat(io,"scout",r.code,p.id,p.token))?p:undefined;
 };
 const broadcast=(r:ScoutRoom)=>{
  r.syncWaits();lifecycle.refresh(r);
  for(const id of io.sockets.adapter.rooms.get(channel(r.code))??[]){
   const s=io.sockets.sockets.get(id);
   if(s)s.emit(E.update,r.snap(credential(r,s.data.scoutToken)?.token))
  }
 };
 const expired=(r:ScoutRoom,playerId?:string)=>{
  for(const sid of [...(io.sockets.adapter.rooms.get(channel(r.code))??[])]){
   const socket=io.sockets.sockets.get(sid);
   if(!socket||playerId&&socket.data.scoutPlayerId!==playerId)continue;
   socket.emit(E.removed,{code:r.code,party:r.file.party});
   delete socket.data.scoutRoom;delete socket.data.scoutPlayerId;delete socket.data.scoutToken;
   socket.leave(channel(r.code));
  }
  if(playerId)r.connections.delete(playerId);else r.connections.clear();
 };
 const tick=()=>{for(const [code,r] of rooms)if(Date.now()-r.file.updatedAt>opts.idleMs&&!io.sockets.adapter.rooms.get(channel(code))?.size){
  try{rmSync(join(dir,code+".json"),{force:true});rooms.delete(code)}catch{console.warn("马戏星探：旧房清理失败")}
 }};
 const timer=setInterval(tick,15000);timer.unref();
 const autoTimer=setInterval(()=>{
  const now=Date.now();
  for(const room of rooms.values()){
   if(room.file.party&&!partyOwnsRoom(io,"scout",room.code)||!room.file.state)continue;
   try{if(room.tickOffline(now)||room.tickBots(now))broadcast(room)}
   catch(e){console.warn("马戏星探：断线代行动作未能保存",e instanceof Error?e.message:"未知问题");}
  }
 },250);
 autoTimer.unref();onEngineClose(io,()=>{clearInterval(timer);clearInterval(autoTimer)});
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
   const r=rooms.get(code.toUpperCase());ensure(r,"这个房间已不存在");
   ensure(!r.file.party||partyOwnsRoom(io,"scout",r.code),"原房间牌桌已结束，请回房间");return r
  };
  const listen=(event:string,fn:(e:any)=>object)=>s.on(event,(req:unknown,ack:unknown)=>{
   if(typeof ack!=="function")return;
   try{ensure(req&&typeof req==="object"&&!Array.isArray(req),"操作参数无效");ack({ok:true,...fn(req)})}
   catch(e){const r=s.data.scoutRoom as ScoutRoom|undefined;ack({ok:false,error:e instanceof Error?e.message:"操作失败",...(r?{snapshot:r.snap(credential(r,s.data.scoutToken)?.token)}:{})})}
  });
  listen(E.create,()=>({code:create().code}));
  listen(E.join,req=>{const r=find(req.code),p=credential(r,req.token);ensure(req.token===undefined||p,"入座凭证已失效，请回原房号接回座位");connect(r,p);broadcast(r);return {snapshot:r.snap(p?.token)}});
  listen(E.claim,req=>{
   const r=find(req.code);ensure(!(s.data.scoutRoom===r&&r.me(s.data.scoutToken)),"已经入座");
   const name=typeof req.name==="string"?cutName(req.name, 16):"";
   if(name&&lifecycle.forRoom(r).request(name,s))return {pending:true};
   ensure(!r.file.party,"请从房间入口入座");
   const seat=r.claim(name);connect(r,r.me(seat.token));broadcast(r);return {...seat,snapshot:r.snap(seat.token)}
  });
  listen(E.action,req=>{
   const r=find(req.code),p=credential(r,req.token);
   ensure(p&&s.data.scoutRoom===r&&s.data.scoutToken===req.token,"请以原席位回到牌桌");
   const changed=r.action(p,req.seq,req.version,req.epoch,req.round,req.action);
   if(!r.me(req.token))leave();
   else if(changed){
    if(req.action.type==="REMOVE")expired(r,req.action.target);
    broadcast(r);
   }
   return {changed,snapshot:r.snap(req.token)}
  });
  s.on("disconnect",leave)
 });
 const discard=(r:ScoutRoom)=>{rooms.delete(r.code);rmSync(join(dir,r.code+".json"),{force:true})};
 return {rooms,adapter:scoutParty(rooms,()=>create(true),discard,broadcast,expired)}
}
