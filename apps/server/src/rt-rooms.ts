import { cutName } from "./name.ts";
import {richReceipt,type RichReceipt} from "../../../packages/rich-town/src/receipt.ts";
import {createHash,randomBytes,randomInt} from "node:crypto";
import {mkdirSync,readdirSync,readFileSync,renameSync,rmSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import type {Server,Socket} from "socket.io";
import {LOOKS,MAPS,RULES,startingWorth,apply,autoTable,botAct,botMini,checkMini,cleanAction,create,diff,isTable,mindScores,openTable,peekTable,playTable,tableScores,tableWaits,teamCount,teamSeats,tickTable,tombFall,viewFor,waiting,worstMini,type Action,type Ev,type Pend,type State,type Table} from "../../../packages/rich-town/src/index.ts";
import {MAX_RICH_ROUNDS,RICH_EVENTS as E,RICH_LIMIT,type RichAction,type RichFull,type RichSettings,type RichSnapshot,type RichStep} from "../../../packages/shared/src/rich-town-protocol.ts";
import {onEngineClose} from "./engine-close.ts";
import {partyOwnsRoom,partyOwnsSeat,tokenRoomLifecycle} from "./token-room-lifecycle.ts";
import {richTownParty} from "./party-adapters/rt.ts";
import type {PartyGameSeat} from "./reclaim.ts";

const MAX=8;
type Seat={id:string;token:string;name:string;ready:boolean;disconnectedAt:number|null;bot?:true;/** 自己选的队 */team?:number;/** 自己选的人物 */look?:number}
type Saved={lastReport?:{epoch:number;seatIds:string[];value:RichReceipt};schema:1;code:string;version:number;gameEpoch:number;rev:number;party:boolean;hostId?:string;players:Seat[];settings:RichSettings;state:State|null;table:Table|null;seq:Record<string,number>;updatedAt:number}
/** 各种等待，毫秒。站长要改节奏只改这里。 */
export const RICH_PACE={bot:450,...RICH_LIMIT,offline:25_000,lag:20_000,show:2_300,intro:5_000,/** 被代走过的人，小游戏自动开始后还留几秒给他碰一下屏幕 */nap:15_000};
const alphabet="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const codePattern=/^[A-HJ-NP-Z2-9]{4}$/;
function ensure(v:unknown,why:string):asserts v{if(!v)throw Error(why)}
const fields:Record<RichAction["type"],string[]>={READY_LOBBY:[],SET:["settings"],ADD_BOT:[],REMOVE_BOT:["target"],START:[],REMATCH:[],LEAVE:[],TRANSFER:["target"],REMOVE:["target"],TEAM:["team","target"],LOOK:["look"]};
const SIDE=new Set(["stock","sell","mort","redeem","repay","say"]);
/** 等的是哪一件事；有人先交了选择不算换了一件。 */
const pendKey=(s:State)=>JSON.stringify([s.round,s.idx,s.pend],(k,v)=>k==="got"||k==="bets"?undefined:v);
type Mini=Extract<Pend,{k:"mini"}>;
export class RichRoom{
 connections=new Map<string,number>();
 onStep:(before:State,after:State,ev:Ev[],quiet:boolean)=>void=()=>{};onTable=()=>{};onSeats=()=>{};
 /** 每台设备播到第几步了；都播完才开始计时、才轮到电脑走 */
 private acks=new Map<string,number>();
 private stepAt=Date.now();/** 现在这件事是什么时候发给大家的；重启后不知道就是 0。核对小游戏成绩用它，不能用 openAt：那要等最慢的人画面跟上，先打完的人会被当成作弊。 */private bornAt=0;private readyAt=0;private openAt=0;private dirty=false;private saved=0;
 /** 太久没动的人：下一次只等几秒，自己一动就恢复 */
 private sleepy=new Set<string>();private left=new Map<string,number>();private missed=new Map<string,number>();private sleptAt=new Map<string,string>();/** 上次全桌没人是什么时候：大家陆续回来时，后到的人也有时间连上 */private emptyAt=0;private tableAt=0;
 constructor(public file:Saved,public dir:string){for(const p of file.players)if(!p.bot)this.left.set(p.id,Date.now())}
 get code(){return this.file.code}
 static create(code:string,dir:string,party=false){
  return new RichRoom({schema:1,code,version:0,gameEpoch:0,rev:0,party,players:[],settings:{map:0,len:party?"short":"normal",end:"round",team:false,roles:false,cash:RULES.cash},state:null,table:null,seq:{},updatedAt:Date.now()},dir)
 }
 private live(p:Seat|undefined){return !!p&&(!!p.bot||(this.connections.get(p.id)??0)>0)}
 private here(){return this.file.players.filter(p=>!p.bot&&(this.connections.get(p.id)??0)>0)}
 private away(p:Seat,now=Date.now()){return !p.bot&&!this.live(p)&&now-Math.max(this.left.get(p.id)??0,this.emptyAt)>=RICH_PACE.offline}
 offline(id:string){this.left.set(id,Date.now());this.acks.delete(id)}
 save(){
  const name=join(this.dir,this.code+".json");mkdirSync(this.dir,{recursive:true});
  this.file.updatedAt=Date.now();
  try{writeFileSync(name+".tmp",JSON.stringify(this.file),{mode:0o600});renameSync(name+".tmp",name);this.dirty=false;this.saved=Date.now()}
  catch(e){rmSync(name+".tmp",{force:true});throw e}
 }
 flush(){if(this.dirty)try{this.save()}catch{console.warn("大富翁：存档失败",this.code)}}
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
 private closeGame(){const f=this.file;if(f.state?.over)this.captureReport();f.state=null;f.table=null;f.gameEpoch++;for(const x of f.players)x.ready=!!x.bot}
 preparePartyKick(seat:PartyGameSeat,awardsRecorded:boolean){
  ensure(this.file.party&&seat.code===this.code&&this.me(seat.token)?.id===seat.playerId,"房间座位已变化");
  const s=this.file.state;
  ensure(!s||s.over,"这一局还没结束，不能移出玩家；请先结束或返回房间");
  if(s?.over){
   ensure(awardsRecorded,"正在同步结算，等分数入账后再移出");
   return {returnToLobby:true,rollback:()=>{}};
  }
  const before=structuredClone(this.file);
  this.change(()=>this.cutSeat(seat.playerId));
  return {returnToLobby:false,rollback:()=>{this.file=before;this.save()}};
 }
 me(token:unknown){return typeof token==="string"?this.file.players.find(p=>p.token===token&&!p.bot):undefined}
 private newBot(){
  let k=1;while(this.file.players.some(x=>x.name==="人机"+k))k++;
  const id="bot-"+randomBytes(10).toString("hex");
  this.file.players.push({id,token:randomBytes(32).toString("hex"),name:"人机"+k,ready:true,disconnectedAt:null,bot:true});this.file.seq[id]=0
 }
 addBots(n:number){if(n>0)this.change(()=>{for(let i=0;i<n&&this.file.players.length<MAX;i++)this.newBot()})}
 claim(name:unknown){
  ensure(typeof name==="string"&&name.trim(),"请输入昵称");
  const n=cutName(name, 16);
  ensure(!this.file.state,"这一局已经开始，请以原席位回来");ensure(this.file.players.length<MAX,"这桌已坐满");
  ensure(!this.file.players.some(p=>p.name===n),"这个昵称已有人使用");
  return this.change(()=>{
   const p={id:randomBytes(12).toString("hex"),token:randomBytes(32).toString("hex"),name:n,ready:false,disconnectedAt:null};
   this.file.players.push(p);this.file.seq[p.id]=0;this.file.hostId??=p.id;
   return {playerId:p.id,token:p.token}
  })
 }
 // One finished game only, bounded per room. The seat roster is server-only: a new
 // guest or a reused seat index must never receive somebody else's old result.
 private captureReport(){
  const f=this.file;if(!f.state?.over||f.lastReport?.epoch===f.gameEpoch)return;
  const seatIds=f.players.map(p=>p.id),id=createHash("sha256").update(JSON.stringify([this.code,f.gameEpoch,seatIds])).digest("hex").slice(0,24);
  f.lastReport={epoch:f.gameEpoch,seatIds,value:richReceipt(f.state,f.players.map(p=>p.name),id)!};
 }
 snap(token?:string,reconnect=false):RichSnapshot{
  const f=this.file,me=this.me(token),seat=me?f.players.indexOf(me):-1;
  if(me&&f.state?.over)this.captureReport();
  const report=me&&(f.state?.over||reconnect)?f.lastReport:undefined,oldSeat=me?report?.seatIds.indexOf(me.id)??-1:-1;
  return {...(report&&oldSeat>=0?{settlement:report.value,settlementSeat:oldSeat}:{}),code:this.code,version:f.version,gameEpoch:f.gameEpoch,party:f.party,hostId:f.hostId??null,mySeat:seat>=0?seat:null,serverNow:Date.now(),
   players:f.players.map((p,i)=>({id:p.id,name:p.name,seat:i,ready:p.ready||!!p.bot,connected:this.live(p),...(p.bot?{bot:true}:{}),...(p.team!==undefined?{team:p.team}:{}),...(p.look!==undefined?{look:p.look}:{}),...(!p.bot&&this.sleepy.has(p.id)?{away:true}:{}),...(this.missed.has(p.id)?{missed:this.missed.get(p.id)}:{})})),
   settings:f.settings,playing:!!f.state,over:!!f.state?.over,...(me?{nextSeq:f.seq[me.id]!+1}:{})}
 }
 full(seat:number):RichFull|null{const f=this.file;return f.state?{epoch:f.gameEpoch,rev:f.rev,view:viewFor(f.state,seat),table:this.peek(seat)}:null}
 peek(seat:number){const t=this.file.table,now=Date.now();return t?{...peekTable(t,seat,now),...(t.notes.length||now>=this.tableAt?{}:{wait:this.tableAt-now})}:null}
 action(p:Seat,seq:unknown,epoch:unknown,raw:RichAction){
  ensure(Number.isSafeInteger(seq)&&(seq as number)>0,"操作序号无效");
  const last=this.file.seq[p.id]!;
  if((seq as number)<=last)return false;
  ensure(seq===last+1,"操作序号已改变");
  ensure(raw&&typeof raw==="object"&&typeof raw.type==="string"&&Object.hasOwn(fields,raw.type),"未知操作");
  ensure(Object.keys(raw).every(k=>k==="type"||fields[raw.type].includes(k)),"操作参数无效");
  ensure(epoch===this.file.gameEpoch,"已进入另一局");
  const f=this.file,host=p.id===f.hostId;
  const done=this.change(()=>{
   switch(raw.type){
    case "LEAVE":ensure(!f.party&&!f.state,"对局已开始或请从房间离开");this.cutSeat(p.id);return true;
    case "TRANSFER":{
     ensure(host&&!f.party,"只有普通房房主可以转让；房间请用房间成员菜单");
     const target=f.players.find(x=>x.id===raw.target&&x.id!==p.id&&!x.bot);
     ensure(target&&(this.connections.get(target.id)??0)>0,"请选择在线的其他成员");f.hostId=target.id;break
    }
    case "REMOVE":
     ensure(host&&!f.party,"只有普通房房主可以移出成员");ensure(!f.state||f.state.over,"这一局还没结束，不能移出玩家");
     ensure(typeof raw.target==="string"&&raw.target!==p.id,"不能移出自己的座位");
     if(f.state)this.closeGame();this.cutSeat(raw.target);break;
    case "READY_LOBBY":ensure(!f.state,"对局已经开始");p.ready=!p.ready;break;
    case "SET":{
     ensure(host&&!f.state,"只有房主可以在开局前改设置");const v=raw.settings;ensure(v&&typeof v==="object","设置无效");const n={...f.settings};
     if(v.map!==undefined){ensure(Number.isInteger(v.map)&&MAPS[v.map],"没有这张地图");n.map=v.map}
     if(v.len!==undefined){ensure(["short","normal","long"].includes(v.len),"设置无效");n.len=v.len;n.rounds=null}
     if(v.end!==undefined){ensure(["round","goal","knock"].includes(v.end),"设置无效");n.end=v.end}
     if(v.rounds!==undefined){
      ensure(v.rounds===null||(Number.isSafeInteger(v.rounds)&&v.rounds>=1&&v.rounds<=MAX_RICH_ROUNDS),`轮数须为 1 到 ${MAX_RICH_ROUNDS} 的整数`);
      n.rounds=v.rounds
     }
     if(n.end!=="round")n.rounds=null;
     if(v.team!==undefined)n.team=v.team===true;if(v.roles!==undefined)n.roles=v.roles===true;if(v.exact!==undefined)n.exact=v.exact===true;
     if(v.cash!==undefined){ensure(RULES.cashes.includes(v.cash),"设置无效");n.cash=v.cash}
     if(v.garage!==undefined){ensure(typeof v.garage==="boolean","设置无效");n.garage=v.garage}
     if(v.target!==undefined)n.target=v.target;
     if(n.target!=null)ensure(Number.isSafeInteger(n.target)&&n.target>startingWorth(n),"达标金额必须是高于开局总资金的整数，请先调整达标金额或恢复自动");
     f.settings=n;break
    }
    case "TEAM":{
     ensure(!f.state&&f.settings.team,"现在不能选队");const who=raw.target===undefined||raw.target===p.id?p:host?f.players.find(x=>x.id===raw.target&&x.bot):undefined;ensure(who,"只能给自己选队，房主可以给电脑选");
     if(raw.team===null){delete who.team;break}
     ensure(Number.isInteger(raw.team)&&raw.team>=0&&raw.team<teamCount(f.players.length),"没有这一队");
     const mates=f.players.filter(x=>x!==who&&x.team===raw.team);
     // 真人优先：电脑占着位子就让出来
     if(mates.length>1){const bot=who.bot?undefined:mates.find(x=>x.bot);ensure(bot,"这队已经满了");delete bot.team}
     who.team=raw.team;break
    }
    case "LOOK":{
     ensure(!f.state,"对局已经开始，不能换人物");if(raw.look===null){delete p.look;break}
     ensure(Number.isInteger(raw.look)&&LOOKS[raw.look],"没有这个人物");ensure(!f.players.some(x=>x!==p&&x.look===raw.look),"这个人物已经被别人选了");p.look=raw.look;break
    }
    case "ADD_BOT":ensure(host&&!f.state,"只有房主可以在开局前加人机");ensure(f.players.length<MAX,"这桌已坐满");this.newBot();break;
    case "REMOVE_BOT":{
     ensure(host&&(!f.state||f.state.over),"开局后不能移出人机");
     const target=f.players.find(x=>x.id===raw.target&&x.bot);ensure(target,"这个座位不是人机");
     if(f.state)this.closeGame();this.cutSeat(target.id);break
    }
    case "START":{
     ensure(!f.state&&host,"请房主开始");const n=f.players.length;ensure(n>=2,"至少需要两位玩家，可以加人机");
     ensure(f.players.every(x=>x===p||x.ready||x.bot),"请等所有玩家准备");ensure(f.players.every(x=>this.live(x)),"请等玩家回到牌桌");
     const g=f.settings;ensure(!g.team||n>=4&&n%2===0,"两人一队要 4、6 或 8 个人");
     f.state=create(n,randomInt(1,0x7fffffff),{map:g.map,rounds:g.end==="round"?g.rounds??undefined:undefined,looks:f.players.map(x=>x.look),mode:{cash:g.cash??RULES.cash,len:g.len,garage:g.garage===true,goal:g.end==="goal",target:g.end==="goal"?g.target:undefined,knock:g.end==="knock",team:g.team,...(g.team?{teams:teamSeats(f.players.map(x=>x.team))}:{}),roles:g.roles,exact:g.exact===true}});f.state.ev=[];
     f.table=null;f.gameEpoch++;f.rev=1;this.acks.clear();this.sleepy.clear();this.missed.clear();this.stepAt=this.bornAt=Date.now();this.readyAt=0;break
    }
    case "REMATCH":ensure(host&&f.state?.over&&!f.party,"普通房房主可以在整局后重开");this.closeGame();break
   }
   f.seq[p.id]=seq as number;return true
  });
  return done
 }
 /* ---------- 棋盘 ---------- */
 /** 执行一步并发给大家。出错时整局保持原样。 */
 private step(seat:number,x:Action,/** 真人的回合被代走，告诉大家为什么 */auto=""):string|null{
  const f=this.file,before=structuredClone(f.state!);let e:string|null;
  try{e=apply(f.state!,seat,x)}catch(err){f.state=before;console.warn("大富翁：规则出错",x.a,before.pend?.k,err);return "这一步没成功，请换一个"}
  if(e){f.state=before;return e}
  const s=f.state!;if(auto)s.ev.unshift({k:"auto",p:seat,text:auto});const turned=pendKey(before)!==pendKey(s)||(s.ev.length>0&&!SIDE.has(x.a));
  if(s.pend?.k!=="mini")f.table=null;
  f.rev++;f.version++;f.updatedAt=Date.now();this.dirty=true;this.onStep(before,s,s.ev,!turned&&(!s.ev.length||SIDE.has(x.a)));
  if(turned){this.stepAt=this.bornAt=Date.now();this.readyAt=0;this.openAt=0;this.shown=0;this.picks={};this.pendRev=f.rev}
  if(s.over){this.captureReport();this.save();this.onSeats()}else if(Date.now()-this.saved>2000)this.save();
  return null
 }
 private woke(p:Seat){const a=this.sleepy.delete(p.id),b=this.missed.delete(p.id);if(a||b)this.onSeats()}
 play(p:Seat,rev:unknown,raw:unknown){
  const s=this.file.state;ensure(s&&!s.over,"这一局已经结束");const x=cleanAction(raw);ensure(x,"操作参数无效");
  const seat=this.file.players.indexOf(p),d=s.pend;
  // 小游戏的成绩只能从 rt:mini 交，这里只收旁观者的竞猜
  if(d?.k==="mini"&&x.a!=="bet"&&x.a!=="say")throw Error("先把小游戏比完");
  if(d?.k==="mini"&&x.a==="bet"&&d.who.includes(seat))throw Error("你在比赛里，不能竞猜");
  // 自己的画面还停在上一步时点的按钮不算数，免得点到下一件事上
  if(d&&d.p===seat&&x.a!=="say"&&typeof rev==="number"&&rev<this.pendRev)throw Error("局面刚变了，请再选一次");
  if(x.a==="say"){const now=Date.now();ensure(now-(this.saidAt.get(p.id)??0)>1200,"说慢一点");this.saidAt.set(p.id,now)}
  const e=this.step(seat,x);ensure(!e,e??"");this.woke(p)
 }
 /** 现在这件事是从第几步开始等的 */
 private pendRev=0;private saidAt=new Map<string,number>();
 caught(p:Seat,rev:unknown,wake=false){if(wake)this.woke(p);ensure(Number.isSafeInteger(rev),"参数无效");this.acks.set(p.id,rev as number);this.settle(Date.now())}
 private settle(now:number){
  if(this.readyAt)return true;
  if(this.here().every(p=>(this.acks.get(p.id)??-1)>=this.file.rev)||now-this.stepAt>RICH_PACE.lag){this.readyAt=now;return true}
  return false
 }
 private limit(){const d=this.file.state?.pend;return !d?0:d.k==="act"||d.k==="shop"?RICH_PACE.act:d.k==="mini"?this.file.table?RICH_PACE.table:RICH_PACE.mini:RICH_PACE.choose}
 /** 这个人该由电脑代走了吗 */
 private auto(p:Seat,since:number,limit:number,now:number,idle:number=RICH_PACE.idle){
  if(p.bot||this.away(p,now))return true;if(!this.live(p))return false;
  return now-since>=(this.sleepy.has(p.id)?Math.min(limit,idle):limit)
 }
 private doze(p:Seat){if(!p.bot&&this.live(p)&&!this.sleepy.has(p.id)){this.sleepy.add(p.id);this.onSeats()}}
 tick(now=Date.now()){
  const f=this.file,s=f.state;if(this.dirty&&now-this.saved>2000)this.flush();
  if(!s||s.over||!s.pend)return;
  if(!this.here().length){this.emptyAt=now;this.stepAt=now;this.readyAt=0;if(f.table){f.table=null;this.openAt=0}return}
  if(!this.settle(now))return;
  if(s.pend.k==="mini"){this.tickMini(s.pend,now);return}
  const wait=now-this.readyAt;if(wait<RICH_PACE.bot)return;const d=s.pend,key=f.rev;
  for(const seat of waiting(s)){
   const p=f.players[seat]!;if(!this.auto(p,this.readyAt,this.limit(),now))continue;
   /* 从哪一回合开始没动的：同一回合里代走好几步，也算这回合才开始 */ const turn=`${s.round}:${s.cur}`;if(!this.sleepy.has(p.id))this.sleptAt.set(p.id,turn);const before=this.sleptAt.get(p.id)!==turn;if(!p.bot)this.doze(p);
   this.byBot(seat,!!p.bot,before);
   if(d.p>=0||f.rev>key&&f.state!.pend?.k!==d.k)return
  }
 }
 private dozed(before:boolean){return before?`前面一直没动，这次等了 ${RICH_PACE.idle/1000} 秒，电脑替他走`:`${RICH_PACE.act/1000} 秒没动，电脑替他走这回合`}
 /** 电脑代走一步；代真人走的时候不动他的道具，也不替他谈生意。 */
 private byBot(seat:number,real:boolean,before=false){
  const s=this.file.state!,x=botAct(s,seat,real?{}:{cards:false,trade:false});
  const p=this.file.players[seat]!,why=real||s.pend?.k!=="act"||x.a!=="roll"?"":this.live(p)?this.dozed(before):"掉线了，电脑替他走这回合";
  if(why&&!this.live(p))this.missed.set(p.id,(this.missed.get(p.id)??0)+1);
  if(!this.step(seat,x,why))return;
  // 电脑想做的事不合规矩时，用最稳的选择兜底，不能让全桌卡住
  for(const y of fallback(s,seat))if(!this.step(seat,y,why))return;
  console.warn("大富翁：没有可用的代走",s.pend?.k)
 }
 /* ---------- 小游戏 ---------- */
 private tickMini(d:Mini,now:number){
  const f=this.file,s=f.state!;
  if(!this.openAt){this.openAt=now;if(isTable(d.game)){f.table=openTable(d.game,d.who,now+RICH_PACE.intro);this.tableAt=now+RICH_PACE.intro;this.onTable()}}
  // 没参加的人猜输赢：电脑马上猜，真人等到比赛结束
  for(const seat of waiting(s))if(!d.who.includes(seat)&&this.auto(f.players[seat]!,this.openAt,RICH_PACE.choose/3,now)){this.step(seat,botAct(s,seat));if(f.state!.pend?.k!=="mini")return}
  const t=f.table;
  if(!t){
   if(isTable(d.game))return;
   // 已经选好、在等别人的不能替他重选
   for(const seat of waiting(f.state!))if(d.who.includes(seat)&&!(seat in this.picks)&&this.auto(f.players[seat]!,this.openAt,RICH_PACE.mini,now,RICH_PACE.nap)){
    const p=f.players[seat]!,played=now-this.openAt;if(p.bot&&played<Math.min(9000,1500+seat*900))continue;
    if(!p.bot)this.doze(p);
    this.score(d,seat,p.bot||!this.live(p)?this.raw(d,seat):this.floor(d));if(f.state!.pend?.k!=="mini")return
   }
   return
  }
  const auto=(seat:number)=>{const p=f.players[seat]!;return !!p.bot||this.away(p,now)};
  if(t.over){if(now-this.tableAt<RICH_PACE.show)return;const r=tableScores(t);for(const seat of d.who){this.step(seat,{a:"score",score:r[seat]});if(f.state!.pend?.k!=="mini")return}return}
  if(now<this.tableAt&&(t.g==="pass"||t.g==="tug"))return;
  let moved=tickTable(t,now,auto);
  if(!moved&&t.g!=="pass"&&t.g!=="tug")for(const seat of tableWaits(t)){
   const p=f.players[seat]!,slow=t.g==="chest"||t.g==="liar"?1000:300,since=now-this.tableAt;
   if(auto(seat)?since<slow:!this.auto(p,this.tableAt,RICH_PACE.table,now))continue;
   if(!p.bot)this.doze(p);
   if(!playTable(t,seat,autoTable(t,seat),now))moved=true;break
  }
  if(moved)this.tableMoved(t,now)
 }
 private tableMoved(t:Table,now:number){
  const last=t.notes.length;const shown=this.shown!==last;this.shown=last;
  // 亮出结果的那一下，留时间给大家看
  this.tableAt=now+(shown&&t.g!=="pass"&&!t.over?(t.g==="chest"?500:1900):0);this.dirty=true;this.onTable()
 }
 private shown=0;
 private raw(d:Mini,seat:number){return d.game==="sealed"?Math.min(botMini.sealed(),this.file.state!.players[seat]!.pt):botMini[d.game]()}
 /** 在线但到时间没交的人 */
 private floor(d:Mini){return d.game==="unique"?1+randomInt(8):d.game==="boxes"?0:d.game==="tomb"?1:d.game==="sealed"?0:worstMini(d.game)}
 /** 一起选的几款先记下选择，人齐了再一起算分。 */
 private score(d:Mini,seat:number,v:number){
  if(d.game!=="unique"&&d.game!=="boxes"){const f=d.game==="tomb"?tombFall(d.seed||1):0;return this.step(seat,{a:"score",score:d.game==="tomb"?v<f?v:0:v})}
  this.picks[seat]=v;if(d.who.some(q=>!(q in this.picks)&&!(q in d.got)))return null;
  const r=mindScores(d.game,this.picks);const all=this.picks;this.picks={};
  for(const q of d.who)if(q in all){const e=this.step(q,{a:"score",score:r[q]});if(e)return e}
  return null
 }
 private picks:Record<number,number>={};
 mini(p:Seat,value:unknown){
  const f=this.file,s=f.state!,d=s.pend,seat=f.players.indexOf(p),now=Date.now();ensure(d?.k==="mini"&&d.who.includes(seat),"这场小游戏已经结束");
  if(isTable(d.game)){ensure(f.table,"马上开始");ensure(now>=this.tableAt||f.table.g==="pass"||f.table.g==="tug"||f.table.notes.length>0,"马上开始");const e=playTable(f.table,seat,value,now);ensure(!e,e??"");this.woke(p);this.tableMoved(f.table,now);return}
  ensure(!(seat in d.got)&&!(seat in this.picks),"已经交过成绩了");ensure(typeof value==="number"&&Number.isFinite(value),"成绩无效");
  const int=(a:number,b:number)=>{ensure(Number.isInteger(value)&&value>=a&&value<=b,"这个选择无效");return value};
  const v=d.game==="unique"?int(1,8):d.game==="boxes"?int(0,3):d.game==="tomb"?int(1,99):d.game==="sealed"?int(0,s.players[seat]!.pt):checkMini(d.game,value,now-this.bornAt);
  this.woke(p);const e=this.score(d,seat,v);ensure(!e,e??"")
 }
}
/** 每种局面都不会错的保底操作。 */
function fallback(s:State,p:number):Action[]{
 const d=s.pend!;
 switch(d.k){
  case "act":return [{a:"roll",dice:1}];case "fork":return d.options.map(to=>({a:"go",to}));case "shop":return [{a:"leave"}];case "rent":return [{a:"pay"}];
  case "chance":return [0,1,2].map(i=>({a:"pick",i}));case "magic":return d.ids.map(id=>({a:"cast",id,to:p}));case "duel":return s.players.flatMap((q,to)=>to!==p&&!q.out?[{a:"vs",to}]:[]);
  case "react":return [{a:"take"}];case "policy":return d.ids.map(id=>({a:"sign",id}));case "vote":return [{a:"vote",to:p}];case "fund":return [{a:"fund",yes:false}];case "gala":return [{a:"give",n:0}];case "horse":return [{a:"bet",h:0,n:0}];
  case "auction":return [{a:"bid",bid:0}];case "bj":return [{a:"stand"}];case "mini":return [{a:"bet",bet:d.who[0]}];default:return [{a:"ok"},{a:"no"}]
 }
}
export function attachRichTown(io:Server,dir:string,opts:{idleMs:number;maxRooms:number}){
 mkdirSync(dir,{recursive:true});const rooms=new Map<string,RichRoom>();
 // 房间满了就先腾出没人连着、10 分钟没动过的旧房（最久没动的先走），不让废弃房间把新房堵死。
 const makeRoomFor=(now=Date.now())=>{
  if(rooms.size<opts.maxRooms)return;
  const idle=[...rooms.values()].filter(r=>now-r.file.updatedAt>=10*60_000&&!io.sockets.adapter.rooms.get(channel(r.code))?.size&&!(r.file.party&&partyOwnsRoom(io,"rt",r.code)&&now-r.file.updatedAt<2*3600_000)).sort((a,b)=>a.file.updatedAt-b.file.updatedAt);
  for(const r of idle){if(rooms.size<opts.maxRooms)break;try{expired(r);rmSync(join(dir,r.code+".json"),{force:true});rooms.delete(r.code)}catch{console.warn("大富翁：腾房失败",r.code)}}
 };
 const create=(party=false)=>{
  makeRoomFor();
  ensure(rooms.size<opts.maxRooms,"房间已满");let code:string;
  do{code=Array.from({length:4},()=>alphabet[randomInt(alphabet.length)]).join("")}while(rooms.has(code));
  const room=wire(RichRoom.create(code,dir,party));room.save();rooms.set(code,room);return room
 };
 const channel=(code:string)=>"rt:"+code;
 const lifecycle=tokenRoomLifecycle(io,"rt",rooms,dir,channel);
 const credential=(r:RichRoom,token:unknown)=>{
  const p=r.me(token);
  return p&&(!r.file.party||partyOwnsSeat(io,"rt",r.code,p.id,p.token))?p:undefined;
 };
 const socketsOf=(r:RichRoom)=>[...io.sockets.adapter.rooms.get(channel(r.code))??[]].flatMap(id=>io.sockets.sockets.get(id)??[]);
 const seatOf=(r:RichRoom,s:Socket)=>{const p=credential(r,s.data.rtToken);return p?r.file.players.indexOf(p):-1};
 const wire=(r:RichRoom)=>{
  r.onStep=(before,after,ev,quiet)=>{
   const seats=new Map<number,RichStep>();
   for(const s of socketsOf(r)){
    const seat=seatOf(r,s);let m=seats.get(seat);
    if(!m)seats.set(seat,m={code:r.code,epoch:r.file.gameEpoch,base:r.file.rev-1,rev:r.file.rev,version:r.file.version,ev,...(quiet?{quiet}:{}),patch:diff(viewFor(before,seat),viewFor(after,seat))});
    s.emit(E.step,m)
   }
  };
  r.onTable=()=>{for(const s of socketsOf(r))s.emit(E.table,{code:r.code,epoch:r.file.gameEpoch,rev:r.file.rev,table:r.peek(seatOf(r,s))})};
  r.onSeats=()=>broadcast(r);
  return r
 };
 const broadcast=(r:RichRoom)=>{
  lifecycle.refresh(r);
  for(const id of io.sockets.adapter.rooms.get(channel(r.code))??[]){
   const s=io.sockets.sockets.get(id);
   if(s)s.emit(E.update,r.snap(credential(r,s.data.rtToken)?.token))
  }
 };
 const expired=(r:RichRoom,playerId?:string)=>{
  for(const sid of [...(io.sockets.adapter.rooms.get(channel(r.code))??[])]){
   const socket=io.sockets.sockets.get(sid);
   if(!socket||playerId&&socket.data.rtPlayerId!==playerId)continue;
   socket.emit(E.removed,{code:r.code,party:r.file.party});
   delete socket.data.rtRoom;delete socket.data.rtPlayerId;delete socket.data.rtToken;
   socket.leave(channel(r.code));
  }
  if(playerId)r.connections.delete(playerId);else r.connections.clear();
 };
 for(const name of readdirSync(dir)){
  if(!name.endsWith(".json")||!codePattern.test(name.slice(0,-5)))continue;
  try{
   const f=JSON.parse(readFileSync(join(dir,name),"utf8")) as Saved;
   ensure(f.schema===1&&name===f.code+".json"&&Array.isArray(f.players)&&f.players.length<=MAX,"存档异常");
   rooms.set(f.code,wire(new RichRoom(f,dir)));
  }catch{console.warn("大富翁：无法读房间存档",name)}
 }
 const tick=()=>{for(const [code,r] of rooms)if(Date.now()-r.file.updatedAt>opts.idleMs&&!io.sockets.adapter.rooms.get(channel(code))?.size){
  try{rmSync(join(dir,code+".json"),{force:true});rooms.delete(code)}catch{console.warn("大富翁：旧房清理失败")}
 }};
 const timer=setInterval(tick,15000);timer.unref();
 const autoTimer=setInterval(()=>{
  const now=Date.now();
  for(const room of rooms.values()){
   if(room.file.party&&!partyOwnsRoom(io,"rt",room.code)||!room.file.state)continue;
   try{room.tick(now)}
   catch(e){console.warn("大富翁：自动进行出错",room.code,e instanceof Error?e.message:"未知问题");}
  }
 },200);
 autoTimer.unref();onEngineClose(io,()=>{clearInterval(timer);clearInterval(autoTimer);for(const r of rooms.values())r.flush()});
 io.on("connection",(s:Socket)=>{
  lifecycle.attach(s,broadcast);
  const leave=()=>{
   const r=s.data.rtRoom as RichRoom|undefined, id=s.data.rtPlayerId as string|undefined;
   delete s.data.rtRoom;delete s.data.rtPlayerId;delete s.data.rtToken;
   if(!r)return;s.leave(channel(r.code));
   if(id){
    const count=(r.connections.get(id)??1)-1;
    if(count>0)r.connections.set(id,count);else{
     r.connections.delete(id);r.offline(id);const p=r.file.players.find(x=>x.id===id);if(p)p.disconnectedAt=Date.now();
    }
   }
   broadcast(r)
  };
  const connect=(r:RichRoom,p?:Seat)=>{
   if(s.data.rtRoom===r&&s.data.rtToken===p?.token)return;
   leave();s.data.rtRoom=r;s.data.rtPlayerId=p?.id;s.data.rtToken=p?.token;
   if(p){r.connections.set(p.id,(r.connections.get(p.id)??0)+1);p.disconnectedAt=null} s.join(channel(r.code))
  };
  const find=(code:unknown)=>{
   ensure(typeof code==="string"&&codePattern.test(code.toUpperCase()),"房号不正确");
   const r=rooms.get(code.toUpperCase());ensure(r,"这个房间已不存在");
   ensure(!r.file.party||partyOwnsRoom(io,"rt",r.code),"原房间牌桌已结束，请回房间");return r
  };
  const listen=(event:string,fn:(e:any)=>object)=>s.on(event,(req:unknown,ack:unknown)=>{
   if(typeof ack!=="function")return;
   try{ensure(req&&typeof req==="object"&&!Array.isArray(req),"操作参数无效");ack({ok:true,...fn(req)})}
   catch(e){const r=s.data.rtRoom as RichRoom|undefined;ack({ok:false,error:e instanceof Error?e.message:"操作失败",...(r?{snapshot:r.snap(credential(r,s.data.rtToken)?.token)}:{})})}
  });
  listen(E.create,()=>({code:create().code}));
  listen(E.join,req=>{const r=find(req.code),p=credential(r,req.token);ensure(req.token===undefined||p,"入座凭证已失效，请回原房号接回座位");connect(r,p);broadcast(r);return {snapshot:r.snap(p?.token,true),full:r.full(p?r.file.players.indexOf(p):-1)}});
  listen(E.claim,req=>{
   const r=find(req.code);ensure(!(s.data.rtRoom===r&&r.me(s.data.rtToken)),"已经入座");
   const name=typeof req.name==="string"?cutName(req.name, 16):"";
   if(name&&lifecycle.forRoom(r).request(name,s))return {pending:true};
   ensure(!r.file.party,"请从房间入口入座");
   const seat=r.claim(name);connect(r,r.me(seat.token));broadcast(r);return {...seat,snapshot:r.snap(seat.token),full:null}
  });
  listen(E.action,req=>{
   const r=find(req.code),p=credential(r,req.token);
   ensure(p&&s.data.rtRoom===r&&s.data.rtToken===req.token,"请以原席位回到牌桌");
   const changed=r.action(p,req.seq,req.epoch,req.action);
   if(!r.me(req.token))leave();
   else if(changed){
    if(req.action.type==="REMOVE")expired(r,req.action.target);
    broadcast(r);
   }
   return {changed,snapshot:r.snap(req.token)}
  });
  const seated=(req:any)=>{
   const r=find(req.code),p=credential(r,req.token);
   ensure(p&&s.data.rtRoom===r&&s.data.rtToken===req.token,"请以原席位回到牌桌");
   ensure(r.file.state&&req.epoch===r.file.gameEpoch,"这一局已经换了");
   return {r,p}
  };
  listen(E.play,req=>{const {r,p}=seated(req);r.play(p,req.rev,req.move);return {}});
  listen(E.mini,req=>{const {r,p}=seated(req);r.mini(p,req.value);return {}});
  listen(E.ack,req=>{const {r,p}=seated(req);r.caught(p,req.rev,req.wake===true);return {}});
  s.on("disconnect",leave)
 });
 const discard=(r:RichRoom)=>{rooms.delete(r.code);rmSync(join(dir,r.code+".json"),{force:true})};
 return {rooms,adapter:richTownParty(rooms,()=>create(true),discard,broadcast,expired)}
}
