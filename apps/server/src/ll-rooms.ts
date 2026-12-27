import { randomBytes,randomInt } from "node:crypto";
import { mkdirSync,readFileSync,readdirSync,renameSync,rmSync,writeFileSync } from "node:fs";
import {join} from "node:path";
import type {Server,Socket} from "socket.io";
import {apply,nextRound,ownView,publicView,setup,type Move} from "../../../packages/love-letter/src/engine.ts";
import {llEvents as E,type LLAction,type LLRoomData,type LLSnapshot} from "../../../packages/love-letter/src/protocol.ts";
import {editions,eligible,isEdition,validSizes,type Edition} from "../../../packages/love-letter/src/modes.ts";
import {premiumApply,premiumNextRound,premiumOwnView,premiumPublicView,premiumSetup,type PremiumMove} from "../../../packages/love-letter/src/premium.ts";
import {onEngineClose} from "./engine-close.ts";
import {loveLetterBotMove,premiumBotMove} from "../../../packages/love-letter/src/bot.ts";
/** 人机出牌前停一下，等牌桌上的演出放完，让真人看清上一张牌。 */
export const LL_BOT_MS=1_800;
/** 猜牌、看牌、比牌、弃牌、换牌的演出更长；一轮刚发牌也要多等。 */
const LL_SLOW_CARDS=new Set([1,2,3,5,7,12,13,17,18]);
export function llBotPause(g:NonNullable<LLRoomData["state"]>){
 const last=g.log.filter(e=>e.kind==="played").at(-1);
 if(!last)return 2_000+g.seats.length*110;
 return last.card!==undefined&&LL_SLOW_CARDS.has(last.card)?2_900:LL_BOT_MS;
}
/** 轮到的真人离线这么久后由系统代出。 */
export const LL_OFFLINE_MS=90_000;
import {partyOwnsRoom,partyOwnsSeat,tokenRoomLifecycle} from "./token-room-lifecycle.ts";
import {loveLetterParty} from "./party-adapters/ll.ts";
const codePattern=/^[A-HJ-NP-Z2-9]{4}$/;
const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
type Player=LLRoomData["players"][number];
function ensure(ok:unknown,msg:string): asserts ok{if(!ok)throw Error(msg);}
export class LoveLetterRoom{
 readonly connections=new Map<string,number>();
 private botClock:{key:string;at:number}|null=null;
 live(p:Player|undefined){return !!p&&(!!p.bot||(this.connections.get(p.id)??0)>0);}
 humansHere(){return this.file.players.some(p=>!p.bot&&(this.connections.get(p.id)??0)>0);}
 private static newBot(d:LLRoomData){
  let n=1;while(d.players.some(p=>p.name==="人机"+n))n++;
  d.players.push({id:"bot-"+randomBytes(8).toString("hex"),name:"人机"+n,token:randomBytes(24).toString("base64url"),bot:true});
 }
 /** 派对房开局时补人机。 */
 addBots(n:number){for(let i=0;i<n&&this.file.players.length<editions[this.edition].max;i++)this.change(d=>LoveLetterRoom.newBot(d));}
 /** 现在该谁动手：出牌、大臣留牌、豪华版回应。没有人要动手时为 -1。 */
 actingSeat(){
  const g=this.file.state;
  return !g?-1:g.mode==="premium"?(g.phase==="reply"?g.reply?.seat??-1:g.phase==="play"?g.turn:-1):g.phase==="play"||g.phase==="chancellor"?g.turn:-1;
 }
 private robotStep(seat:number,completeOwnChancellor=false){
  this.change(d=>{
   const s=d.state!;
   if(s.mode==="premium"){const m=premiumBotMove(s,seat,randomInt);ensure(m,"人机没有可走的牌");premiumApply(s,seat,m);}
   else{
    const m=loveLetterBotMove(s,seat,randomInt);ensure(m,"人机没有可走的牌");apply(s,seat,m);
    // 大臣的留牌是同一回合的必做动作，已超时的人不再让整桌多等一次。
    if(completeOwnChancellor&&m.type==="PLAY"&&m.card===6&&s.phase==="chancellor"&&s.turn===seat){
     const keep=loveLetterBotMove(s,seat,randomInt);ensure(keep?.type==="KEEP","人机无法保留大臣的牌");apply(s,seat,keep);
    }
   }
  });
 }
 /** 轮到人机（出牌、大臣留牌、豪华版回应）就替它走一步；真人都不在时先停着。 */
 tickBots(now=Date.now(),pace?:number){
  const g=this.file.state,seat=this.actingSeat();
  if(!g||seat<0||!this.file.players[seat]?.bot||!this.humansHere()){this.botClock=null;return false;}
  const key=this.file.match+":"+this.file.version,delay=pace??llBotPause(g);
  if(this.botClock?.key!==key)this.botClock={key,at:now+(g.phase==="chancellor"?Math.min(delay,700):delay)};
  if(now<this.botClock.at)return false;
  this.botClock=null;
  this.robotStep(seat);
  return true;
 }
 private awayClock:{key:string;seat:number;at:number}|null=null;
 playerConnected(playerId:string){
  this.connections.set(playerId,(this.connections.get(playerId)??0)+1);
  // Clear the old absence immediately on an authenticated rejoin, even when the next disconnect beats the timer.
  const waiting=this.awayClock;
  if(waiting&&this.file.players[waiting.seat]?.id===playerId)this.awayClock=null;
 }
 /** 轮到的真人离线太久（关了页面、退出了派对房），就按人机的打法替他走一步，免得整桌卡死。 */
 tickOffline(now=Date.now(),wait=LL_OFFLINE_MS){
  const seat=this.actingSeat(),p=this.file.players[seat];
  if(seat<0||!p||p.bot||this.live(p)||!this.humansHere()){this.awayClock=null;return false;}
  const key=this.file.match+":"+this.file.version+":"+seat;
  if(this.awayClock?.key!==key)this.awayClock={key,seat,at:now+wait};
  if(now<this.awayClock.at)return false;
  this.awayClock=null;
  this.robotStep(seat,true);
  return true;
 }
 /** 正在等的离线座位和代出时间，给牌桌提示用。 */
 awayWait(){const w=this.awayClock,seat=this.actingSeat();return w&&w.seat===seat&&!this.live(this.file.players[seat])?{seat,deadline:w.at}:null;}
 constructor(public file:LLRoomData,private directory:string){}
 get code(){return this.file.code;}
 get edition(){return this.file.edition??this.file.state?.mode??"modern";}
 save(){
  const path=join(this.directory,this.code+".json");
  writeFileSync(path+".tmp",JSON.stringify(this.file),{mode:0o600});
  renameSync(path+".tmp",path);
 }
 me(token:unknown){return typeof token==="string"&&token?this.file.players.find(p=>p.token===token&&!p.bot):undefined;}
 change(fn:(d:LLRoomData)=>void){
  const old=this.file,n=structuredClone(old);fn(n);n.version++;n.updatedAt=Date.now();this.file=n;
  try{this.save();}catch(e){this.file=old;throw e;}
 }
 syncHost(id:string){
  if(this.file.hostId===id||!this.file.players.some(p=>p.id===id))return false;
  this.change(d=>{d.hostId=id;});return true;
 }
 claim(raw:string){
  const name=Array.from(raw.trim()).slice(0,12).join("");
  ensure(name,"请填写昵称");ensure(!this.file.state,"这封信已在路上，可以先旁观");
  ensure(this.file.players.length<editions[this.edition].max,"当前版本最多 "+editions[this.edition].max+" 位玩家");
  ensure(!this.file.players.some(p=>p.name===name),"这个昵称已经有人使用，请换一个");
  const id=randomBytes(8).toString("hex"),token=randomBytes(24).toString("base64url");
  this.change(d=>{d.players.push({id,name,token});d.hostId??=id;});return {playerId:id,token};
 }
 snap(token?:string):LLSnapshot{
  const me=this.me(token),d=this.file;
  const mySeat=d.players.findIndex(p=>p.id===me?.id);
  return {code:this.code,version:d.version,match:d.match,party:d.party,mySeat,host:d.players.findIndex(p=>p.id===d.hostId),edition:this.edition,showGuessCounts:d.showGuessCounts!==false,
   players:d.players.map(p=>({id:p.id,name:p.name,online:this.live(p),...(p.bot?{bot:true}:{})})),away:this.awayWait(),serverNow:Date.now(),
   table:d.state?d.state.mode==="premium"?premiumPublicView(d.state):publicView(d.state):null,
   self:d.state&&mySeat>=0?d.state.mode==="premium"?premiumOwnView(d.state,mySeat):ownView(d.state,mySeat):null};
 }
 action(player:Player,version:unknown,move:unknown){
  ensure(version===this.file.version,"牌桌刚刚更新，请按当前牌面操作");
  ensure(move&&typeof move==="object"&&!Array.isArray(move)&&"type" in move,"操作无效");
  const a=move as LLAction;
  this.change(d=>{
   const who=d.players.findIndex(p=>p.id===player.id),host=player.id===d.hostId,g=d.state;
   ensure(who>=0,"请先入座");
   if(a.type==="PLAY"||a.type==="KEEP"||a.type==="PREMIUM_REPLY"){
    ensure(g,"还未发牌");
    if(g.mode==="premium"){
      ensure(a.type!=="KEEP","此版本无大臣留牌");premiumApply(g,who,a as PremiumMove);
    }else{
      ensure(a.type!=="PREMIUM_REPLY"&&!("targets" in a),"此版本不接受该效果");apply(g,who,a as Move);
    }
    return;
   }
   ensure(host,"此操作仅房主可用");
   if(a.type==="ADD_BOT"){
    ensure(!g,"开局后不能再加人机");
    ensure(d.players.length<editions[this.edition].max,"当前版本最多 "+editions[this.edition].max+" 位玩家");
    LoveLetterRoom.newBot(d);return;
   }
   if(a.type==="REMOVE_BOT"){
    ensure(!g,"请等比赛结束并回到准备区后再移出人机");
    const i=d.players.findIndex(p=>p.id===a.target&&p.bot);ensure(i>=0,"这个座位不是人机");
    d.players.splice(i,1);return;
   }
   if(a.type==="EDITION"){
    ensure(!g&&isEdition(a.edition),"只能在候场切换可用版本");
    ensure(d.players.length<=editions[a.edition].max,"该版本最多 "+editions[a.edition].max+" 人，先调整座位再切换");
    d.edition=a.edition;return;
   }
   if(a.type==="GUESS_COUNTS"){
    ensure(!g&&typeof a.enabled==="boolean","只能在候场设置剩余牌数提示");
    d.showGuessCounts=a.enabled;return;
   }
   if(a.type==="START"){
    const edition=this.edition;
    ensure(!g&&eligible(edition,d.players.length),"这个版本需要 "+validSizes(edition)+"才能发牌");
    ensure(d.players.every(p=>this.live(p)),"等所有玩家回到牌桌再开始");
    ensure(a.starter===undefined||Number.isInteger(a.starter)&&a.starter>=0&&a.starter<d.players.length,"先手必须已入座");
    d.match++;d.state=edition==="premium"?premiumSetup(d.players.length,a.starter??who,randomInt):setup(d.players.length,a.starter??who,randomInt,undefined,edition);return;
   }
   if(a.type==="NEXT"){ensure(g?.phase==="round-end","本轮尚未结算");d.state=g.mode==="premium"?premiumNextRound(g,randomInt,a.starter):nextRound(g,randomInt,a.starter);return;}
   if(a.type==="REMATCH"){ensure(g?.phase==="finished","整局结束后才能重开");ensure(!d.party,"请用房间的再来一局");d.state=null;return;}
   if(a.type==="TRANSFER"||a.type==="KICK"){
    ensure(!d.party,"请从房间管理玩家");
    const i=d.players.findIndex(p=>p.id===a.target);ensure(i>=0&&i!==who,"不能操作这个座位");
    if(a.type==="TRANSFER"){ensure(!d.players[i].bot&&(this.connections.get(a.target)??0)>0,"接手房主的人须在线");d.hostId=a.target;return;}
    ensure(!g,"请等比赛结束并回到准备区后再移除座位");d.players.splice(i,1);return;
   }
   throw Error("操作无效");
  });
 }
}
export function attachLoveLetter(io:Server,dir:string,opts:{maxRooms:number;idleMs:number;hostGraceMs?:number}){
 mkdirSync(dir,{recursive:true});
 const rooms=new Map<string,LoveLetterRoom>(),recent=new Map<string,{code:string;at:number}>();
 for(const file of readdirSync(dir))if(file.endsWith(".json")&&codePattern.test(file.slice(0,-5))){
  try{const x=JSON.parse(readFileSync(join(dir,file),"utf8")) as LLRoomData;
   ensure(x.schema===1&&file===x.code+".json"&&Array.isArray(x.players)&&x.players.length<=8&&(!x.edition||isEdition(x.edition)),"情书存档无效");
   rooms.set(x.code,new LoveLetterRoom(x,dir));
  }catch{console.warn("情书：跳过无效存档",file);}
 }
 const channel=(code:string)=>"ll:"+code,lifecycle=tokenRoomLifecycle(io,"ll",rooms,dir,channel);
 const credential=(r:LoveLetterRoom,t:unknown)=>{const p=r.me(t);return p&&(!r.file.party||partyOwnsSeat(io,"ll",r.code,p.id,p.token))?p:undefined;};
 const find=(c:unknown)=>{
  ensure(typeof c==="string"&&codePattern.test(c.toUpperCase()),"房号不正确");
  const r=rooms.get(c.toUpperCase());ensure(r,"这个房间已不存在");ensure(!r.file.party||partyOwnsRoom(io,"ll",r.code),"请回到原房间");return r;
 };
 // 房间满了就先腾出没人连着、10 分钟没动过的旧房（最久没动的先走），不让废弃房间把新房堵死。
 const makeRoomFor=(now=Date.now())=>{
  if(rooms.size<opts.maxRooms)return;
  const idle=[...rooms.values()].filter(r=>now-r.file.updatedAt>=10*60_000&&!io.sockets.adapter.rooms.get(channel(r.code))?.size&&!(r.file.party&&partyOwnsRoom(io,"ll",r.code)&&now-r.file.updatedAt<2*3600_000)).sort((a,b)=>a.file.updatedAt-b.file.updatedAt);
  for(const r of idle){if(rooms.size<opts.maxRooms)break;try{expire(r);discard(r);}catch{console.warn("情书：腾房失败",r.code);}}
 };
 const create=(party:boolean,edition:Edition="modern")=>{
  makeRoomFor();
  ensure(rooms.size<opts.maxRooms,"当前房间数已满");
  let code:string;do code=Array.from({length:4},()=>alphabet[randomInt(alphabet.length)]).join("");while(rooms.has(code));
  const room=new LoveLetterRoom({schema:1,code,version:0,match:0,updatedAt:Date.now(),party,edition,players:[],state:null,hostId:null},dir);
  room.save();rooms.set(code,room);return room;
 };
 const discard=(r:LoveLetterRoom)=>{rmSync(join(dir,r.code+".json"),{force:true});rooms.delete(r.code);};
 const broadcast=(r:LoveLetterRoom)=>{
  lifecycle.refresh(r);
  for(const sid of io.sockets.adapter.rooms.get(channel(r.code))??[]){
   const s=io.sockets.sockets.get(sid);if(s)s.emit(E.update,r.snap(credential(r,s.data.llToken)?.token));
  }
 };
 const expire=(r:LoveLetterRoom,target?:string)=>{
  for(const sid of [...(io.sockets.adapter.rooms.get(channel(r.code))??[])]){
   const s=io.sockets.sockets.get(sid);if(!s||target&&s.data.llPlayerId!==target)continue;
   delete s.data.llRoom;delete s.data.llToken;delete s.data.llPlayerId;
   s.leave(channel(r.code));s.emit(E.removed,{code:r.code,party:r.file.party});
  }
  if(target)r.connections.delete(target);else r.connections.clear();
 };
 // 普通房房主离线超过宽限期，自动交给第一位在线玩家，免得其他人卡在「等待房主发下一轮」。派对房由派对房自己管房主。
 const hostGrace=opts.hostGraceMs??45_000,hostAway=new Map<string,number>();
 const handover=(r:LoveLetterRoom,now=Date.now())=>{
  const h=r.file.hostId;if(r.file.party||!h)return false;
  const key=r.code+":"+h;
  if((r.connections.get(h)??0)>0){hostAway.delete(key);return false;}
  const since=hostAway.get(key);if(since===undefined){hostAway.set(key,now);return false;}
  if(now-since<hostGrace)return false;
  const next=r.file.players.find(p=>p.id!==h&&!p.bot&&(r.connections.get(p.id)??0)>0);if(!next)return false;
  r.change(d=>{d.hostId=next.id;});hostAway.delete(key);return true;
 };
 const handoverTimer=setInterval(()=>{
  for(const r of rooms.values()){try{if(handover(r))broadcast(r);}catch{console.warn("情书：房主接任失败");}}
 },Math.max(100,Math.min(5_000,Math.floor(hostGrace/3))));handoverTimer.unref();onEngineClose(io,()=>clearInterval(handoverTimer));
 // 派对房开局前，已经退出派对的人不会再回这个座位；把这种空座拿掉，免得剩下的人一直「等大家回到牌桌」。
 const dropLeavers=(r:LoveLetterRoom)=>{
  if(!r.file.party||r.file.state)return false;
  const gone=r.file.players.filter(x=>!x.bot&&!r.live(x)&&!partyOwnsSeat(io,"ll",r.code,x.id,x.token)).map(x=>x.id);
  if(!gone.length)return false;
  r.change(d=>{d.players=d.players.filter(x=>!gone.includes(x.id));if(d.hostId&&gone.includes(d.hostId))d.hostId=d.players.find(x=>!x.bot)?.id??null;});
  for(const id of gone)r.connections.delete(id);
  return true;
 };
 const botTimer=setInterval(()=>{
  for(const r of rooms.values()){
   if(r.file.party&&!partyOwnsRoom(io,"ll",r.code))continue;
   try{if(dropLeavers(r))broadcast(r);}catch{console.warn("情书：清理退出房间的座位失败",r.code);}
   try{const before=r.awayWait()?.deadline;if(r.tickOffline()||r.tickBots()||r.awayWait()?.deadline!==before)broadcast(r);}catch(e){console.warn("情书：人机出牌失败",r.code,e instanceof Error?e.message:"");}
  }
 },250);botTimer.unref();onEngineClose(io,()=>clearInterval(botTimer));
 const timer=setInterval(()=>{
   const now=Date.now();
   for(const [k,v] of recent)if(now-v.at>45_000||!rooms.has(v.code))recent.delete(k);
   for(const r of rooms.values())if(now-r.file.updatedAt>opts.idleMs&&!io.sockets.adapter.rooms.get(channel(r.code))?.size){
    try{discard(r);}catch{console.warn("情书：旧房清理失败");}
   }
 },15_000);timer.unref();onEngineClose(io,()=>clearInterval(timer));
 io.on("connection",(s:Socket)=>{
  lifecycle.attach(s,broadcast);
  const leave=()=>{
   const r=s.data.llRoom as LoveLetterRoom|undefined,p=s.data.llPlayerId as string|undefined;
   delete s.data.llRoom;delete s.data.llPlayerId;delete s.data.llToken;
   if(!r)return;
   if(p){const n=(r.connections.get(p)??1)-1;if(n>0)r.connections.set(p,n);else{r.connections.delete(p);if(p===r.file.hostId)hostAway.set(r.code+":"+p,Date.now());}}
   s.leave(channel(r.code));broadcast(r);
  };
  const connect=(r:LoveLetterRoom,p?:Player)=>{
   if(s.data.llRoom===r&&s.data.llToken===p?.token)return;
   leave();s.data.llRoom=r;s.data.llPlayerId=p?.id;s.data.llToken=p?.token;
   if(p){r.playerConnected(p.id);hostAway.delete(r.code+":"+p.id);}s.join(channel(r.code));
  };
  const listen=(name:string,act:(req:Record<string,unknown>)=>object)=>{
   s.on(name,(raw:unknown,ack:unknown)=>{
    if(typeof ack!=="function")return;
    try{ensure(raw&&typeof raw==="object"&&!Array.isArray(raw),"操作参数无效");ack({ok:true,...act(raw as Record<string,unknown>)});}
    catch(e){const r=s.data.llRoom as LoveLetterRoom|undefined;ack({ok:false,error:e instanceof Error?e.message:"操作失败",...(r?{snapshot:r.snap(credential(r,s.data.llToken)?.token)}:{})});}
   });
  };
  listen(E.create,req=>{
   const nonce=req.requestId;
   // The doorway can also accept the generic test/room creation request without a nonce.
   ensure(nonce===undefined||typeof nonce==="string"&&/^[0-9a-f]{32}$/.test(nonce),"开房请求无效");
   if(typeof nonce==="string"){
    const old=recent.get(nonce);if(old&&Date.now()-old.at<45_000&&rooms.has(old.code))return {code:old.code};
   }
   const room=create(false);if(typeof nonce==="string")recent.set(nonce,{code:room.code,at:Date.now()});return {code:room.code};
  });
  listen(E.join,req=>{
   const r=find(req.code),p=credential(r,req.token);
   ensure(req.token===undefined||p,"席位已失效，请重新接回");
   connect(r,p);broadcast(r);return {snapshot:r.snap(p?.token)};
  });
  listen(E.claim,req=>{
   const r=find(req.code);ensure(!r.file.party,"请从房间入座");
   ensure(!(s.data.llRoom===r&&r.me(s.data.llToken)),"已经入座");
   const name=typeof req.name==="string"?req.name.trim():"";
   if(name&&lifecycle.forRoom(r).request(name,s))return {pending:true};
   const seat=r.claim(name);connect(r,r.me(seat.token));broadcast(r);return {...seat,snapshot:r.snap(seat.token)};
  });
  listen(E.act,req=>{
   const r=find(req.code),p=credential(r,req.token);
   ensure(p&&s.data.llRoom===r&&s.data.llToken===req.token,"请用原座位回到牌桌");
   const a=req.action as LLAction;
   r.action(p,req.version,req.action);if(a.type==="KICK")expire(r,a.target);
   broadcast(r);return {snapshot:r.snap(p.token)};
  });
  s.on("disconnect",leave);
 });
 return {rooms,adapter:loveLetterParty(rooms,edition=>create(true,edition),discard,broadcast,expire)};
}
