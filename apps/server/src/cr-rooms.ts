import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, writeFileSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { setup, apply, readState, compare, type CoffeeState, type Move } from "../../../packages/coffee/src/engine.ts";
import { CR_EVENTS, type CrAction, type CrSnapshot, type CrSettings, type CrCakeSettings } from "../../../packages/coffee/src/protocol.ts";
const CR_MAX=4;
import { onEngineClose } from "./engine-close.ts";
import { tokenRoomLifecycle, partyOwnsRoom } from "./token-room-lifecycle.ts";
import { CR_OFFLINE_MS, playCrOffline } from "./cr-offline.ts";
import { coffeeBotMove } from "../../../packages/coffee/src/bot.ts";
import { FINAL_MS, showMs } from "../../../packages/coffee/src/show.ts";
/** 人机每一步之间停一下；上一步的演出更长就等它演完，让真人看清它走了哪、配了什么。 */
export const CR_BOT_MS=1_000;

type Seat={id:string;name:string;token:string;bot?:true};
type OfflineWait={id:string;key:string;at:number};
type OfflineResult={seat:number;match:number;version:number;kind:"place"|"turn"};
type CrFile={schema:1;code:string;createdAt:number;updatedAt:number;version:number;hostId:string|null;players:Seat[];state:CoffeeState|null;settings:CrSettings;match:number;offlineLast?:OfflineResult};
type Options={clock?:()=>number;maxRooms?:number;idleMs?:number};
const CHARS="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE=/^[A-HJ-NP-Z2-9]{4}$/;
const channel=(code:string)=>"cr:"+code;
const fail=(message:string):never=>{throw Error(message);};
const cleanName=(v:unknown)=>typeof v==="string"?Array.from(v.trim().replace(/[\p{Cc}\p{Cf}]/gu,"")).slice(0,12).join(""):"";
export class CrRoom{
  connections=new Map<string,number>();
  partyHostId:string|null=null;
  /** 打烊结账演完之前，派对房先不弹总结算 */
  showUntil=0;
  private offlineWait:OfflineWait|null=null;
  private botClock:{key:string;at:number}|null=null;
  live(p:Seat|undefined){return !!p&&(!!p.bot||!!this.connections.get(p.id));}
  humansHere(){return this.file.players.some(p=>!p.bot&&!!this.connections.get(p.id));}
  private newBot(){
    let n=1;while(this.file.players.some(p=>p.name==="人机"+n))n++;
    this.file.players.push({id:"bot-"+randomBytes(10).toString("hex"),token:randomBytes(24).toString("hex"),name:"人机"+n,bot:true});
  }
  /** 派对房开局时补人机。 */
  addBots(n:number){for(let i=0;i<n&&this.playerCount<CR_MAX;i++)this.transact(()=>this.newBot());}
  /** 轮到人机就替它走一步；真人都不在时先停着。 */
  tickBots(delay=CR_BOT_MS){
    const f=this.file,s=f.state,seat=s&&(s.cake?.choose?.length?f.players[s.cake.choose[0]]:f.players[s.turn]);
    if(!s||s.phase==="finished"||!seat?.bot||!this.humansHere()){this.botClock=null;return false;}
    const key=f.match+":"+f.version;
    if(this.botClock?.key!==key)this.botClock={key,at:this.now()+(delay?Math.max(delay,showMs(s.plays?.at(-1))+450):0)};
    if(this.now()<this.botClock.at)return false;
    const index=f.players.indexOf(seat),move=coffeeBotMove(s,index);
    this.botClock=null;
    if(!move){
      // 理论上不会走到这里；万一人机想不出合法步，用断线托管兜底，免得整桌卡住。
      const trial=structuredClone(s);if(!playCrOffline(trial))return false;
      this.transact(()=>{f.state=trial;});return true;
    }
    this.transact(()=>apply(f.state!,index,move));
    return true;
  }
  constructor(public file:CrFile,readonly directory:string,readonly now:()=>number){}
  get code(){return this.file.code;}
  get phase(){return this.file.state?.phase??"lobby";}
  get playerCount(){return this.file.players.length;}
  winnerSeats(){
    const outcomes=this.file.state?.outcomes??[];
    const best=[...outcomes].sort(compare)[0];
    return best?outcomes.flatMap((o,i)=>compare(o,best)===0?[i]:[]):[];
  }
  me(token:unknown){return typeof token==="string"?this.file.players.find(x=>x.token===token&&!x.bot):undefined;}
  save(){
    const f=this.file, target=join(this.directory,f.code+".json");
    f.updatedAt=this.now();mkdirSync(this.directory,{recursive:true});
    try{writeFileSync(target+".tmp",JSON.stringify(f),{mode:0o600});renameSync(target+".tmp",target);}
    catch{try{rmSync(target+".tmp",{force:true});}catch{}fail("保存房间失败，请重试");}
  }
  transact<T>(apply:()=>T):T{
    const old=structuredClone(this.file);
    try{const result=apply();this.file.version++;this.save();
      if(this.phase!=="finished")this.showUntil=0;
      else if(old.state?.phase!=="finished")this.showUntil=this.now()+showMs(this.file.state?.plays?.at(-1))+FINAL_MS;
      return result;}
    catch(err){this.file=old;throw err;}
  }
  claim(raw:unknown){
    if(this.phase!=="lobby")fail("本局已开始，请等待下一局");
    if(this.playerCount>=CR_MAX)fail("房间座位已满");
    const name=cleanName(raw)||fail("请填写昵称");
    return this.transact(()=>{
      const seat={id:randomBytes(12).toString("hex"),token:randomBytes(24).toString("hex"),name};
      this.file.players.push(seat);this.file.hostId??=seat.id;return {token:seat.token,playerId:seat.id};
    });
  }
  command(id:string,action:CrAction,party:boolean){
    const f=this.file, isHost=id===(party?this.partyHostId:f.hostId);
    if(!action||typeof action!=="object")fail("请求格式错误");
    this.transact(()=>{
      if(action.type==="START"){
        if(!isHost||this.phase!=="lobby")fail("仅房主可以开局");
        if(f.players.some(p=>!this.live(p)))fail("请等所有玩家进入房间再开局");
        const selected=f.settings.starterId==null?0:f.players.findIndex(p=>p.id===f.settings.starterId);
        if(selected<0)fail("起始玩家不在房间，请重新选择");
        f.state=setup(f.players.length,f.settings.fair,randomInt,selected,f.settings.cake??null);
        f.match++;
      }else if(action.type==="RESTART"){
        if(party)fail("请回到房间开始下一局");
        if(!isHost||this.phase!=="finished")fail("仅房主可以重开");
        f.state=null;
      }else if(action.type==="ADD_BOT"){
        if(!isHost||this.phase!=="lobby")fail("只有房主可以在开局前加人机");
        if(this.playerCount>=CR_MAX)fail("房间座位已满");
        this.newBot();
      }else if(action.type==="REMOVE_BOT"){
        if(!isHost||this.phase!=="lobby")fail("开局后不能移出人机");
        if(!f.players.some(p=>p.id===action.target&&p.bot))fail("这个座位不是人机");
        f.players=f.players.filter(p=>p.id!==action.target);
        if(f.settings.starterId===action.target)f.settings.starterId=null;
      }else if(action.type==="TRANSFER_HOST"){
        if(party||!isHost||(this.phase!=="lobby"&&this.phase!=="finished"))fail("只可在普通房候场或结算时转让房主");
        if(action.target===id||!f.players.some(p=>p.id===action.target&&!p.bot)||!this.connections.get(action.target))fail("只能转给在线的其他座位");
        f.hostId=action.target;
      }else if(action.type==="KICK_OFFLINE"){
        if(party||!isHost||this.phase!=="lobby"||action.target===id)fail("只能在普通房准备阶段移出离线成员");
        if(this.connections.get(action.target))fail("该玩家已重新连接");
        if(!f.players.some(p=>p.id===action.target))fail("该玩家已离开房间");
        f.players=f.players.filter(p=>p.id!==action.target);
        if(f.settings.starterId===action.target)f.settings.starterId=null;
      }else if(action.type==="SETTINGS"){
        if(!isHost||this.phase!=="lobby"||typeof action.fair!=="boolean")fail("仅房主可调整开局选项");
        const starterId=action.starterId===undefined?f.settings.starterId:action.starterId;
        if(starterId!=null&&(typeof starterId!=="string"||!f.players.some(p=>p.id===starterId)))fail("只能选择已经入座的咖啡师");
        const cake=action.cake===undefined?f.settings.cake??null:cleanCake(action.cake);
        f.settings={fair:action.fair,starterId:starterId??null,cake};
      }else{
        if(!f.state)fail("请先开局");
        apply(f.state!,f.players.findIndex(p=>p.id===id),action as Move);
      }
    });
  }
  /** Any reconnection/current-turn transition invalidates a previous offline deadline. */
  observeOffline(){
    const f=this.file,s=f.state,seat=s&&f.players[s.turn];
    if(!s||!seat||seat.bot||s.phase==="finished"||this.connections.get(seat.id)||
      !f.players.some(p=>p.id!==seat.id&&!p.bot&&!!this.connections.get(p.id))){
      this.offlineWait=null;return null;
    }
    const key=[f.match,f.version,s.round,s.turn,s.phase,s.placeQueue.length].join(":");
    if(this.offlineWait?.key!==key||this.offlineWait.id!==seat.id){
      this.offlineWait={id:seat.id,key,at:this.now()+CR_OFFLINE_MS};
    }
    return this.offlineWait;
  }
  tickOffline(){
    const wait=this.observeOffline();
    if(!wait||this.now()<wait.at)return false;
    // State/phase/revision and online humans were checked above; JS cannot interleave an event inside this transaction.
    const s=this.file.state!;
    const trial=structuredClone(s),kind=playCrOffline(trial);
    if(!kind)return false;
    this.transact(()=>{
      this.file.state=trial;
      this.file.offlineLast={seat:s.turn,match:this.file.match,version:this.file.version+1,kind};
    });
    this.offlineWait=null;
    return true;
  }
  snapshot(p?:Seat):CrSnapshot{
    const f=this.file;
    const view=f.state?readState(f.state,p?f.players.findIndex(x=>x.id===p.id):-1):null,wait=this.offlineWait;
    const last=f.offlineLast;
    const offline=wait?{waiting:true as const,seat: f.players.findIndex(x=>x.id===wait.id),seconds:Math.max(0,Math.ceil((wait.at-this.now())/1000))}:last&&last.match===f.match&&last.version===f.version?{waiting:false as const,seat:last.seat,kind:last.kind}:undefined;
    return {code:f.code,version:f.version,mySeat:p?.id??null,match:f.match,settings:f.settings,offline,
      players:f.players.map(x=>({id:x.id,name:x.name,online:this.live(x),host:x.id===(this.partyHostId??f.hostId),...(x.bot?{bot:true}:{})})),view};
  }
}
function cleanCake(v:unknown):CrCakeSettings|null{
  if(v==null)return null;
  const c=v as Partial<CrCakeSettings>;
  if(typeof v!=="object"||typeof c.pairs!=="boolean"||typeof c.long!=="boolean"||(c.slots!==4&&c.slots!==5)||c.choose!==undefined&&typeof c.choose!=="boolean")fail("蛋糕扩展选项无效");
  return {pairs:c.pairs!,long:c.long!,slots:c.slots!,choose:!!c.choose};
}
export class CrRooms{
  readonly rooms=new Map<string,CrRoom>();
  onPartyHostChanged?:(room:CrRoom)=>void;
  setPartyHost(code:string,id:string|null){const room=this.get(code);if(!room||room.partyHostId===id)return;room.partyHostId=id;this.onPartyHostChanged?.(room);}
  private intents=new Map<string,{code:string;at:number}>();
  constructor(readonly directory:string,readonly now:()=>number=Date.now,readonly maxRooms=300,readonly idleMs=6*60*60*1000,
    private readonly protectedRoom: (code: string) => boolean = () => false){
    mkdirSync(directory,{recursive:true});
    for(const file of readdirSync(directory)){
      if(!CODE.test(file.replace(/\.json$/,""))||!file.endsWith(".json"))continue;
      try{
        const data=JSON.parse(readFileSync(join(directory,file),"utf8")) as CrFile;
        if(data.schema===1&&file===data.code+".json"&&Array.isArray(data.players))
          this.rooms.set(data.code,new CrRoom(data,directory,now));
      }catch{}
    }
    this.prune();
  }
  get(code:unknown){return typeof code==="string"?this.rooms.get(code.toUpperCase()):undefined;}
  prune(){
    const now=this.now();
    for(const [k,v] of this.intents)if(now-v.at>600000||!this.get(v.code))this.intents.delete(k);
    for(const [code,room] of this.rooms)if(!room.connections.size&&now-room.file.updatedAt>this.idleMs&&!this.protectedRoom(code))this.drop(code);
  }
  create(requestId?:unknown){
    const intent=typeof requestId==="string"&&/^[a-f0-9]{32}$/.test(requestId)?requestId:null;
    if(intent){const old=this.intents.get(intent);if(old&&this.get(old.code))return this.get(old.code)!;}
    if(this.rooms.size>=this.maxRooms)this.prune();
    if(this.rooms.size>=this.maxRooms){
      // 还是满：腾出没人连着、10 分钟没动过的旧房（最久没动的先走），不让废弃房间把新房堵死。
      const now=this.now();
      const idle=[...this.rooms.values()].filter(r=>!r.connections.size&&now-r.file.updatedAt>=10*60_000&&!this.protectedRoom(r.code)).sort((a,b)=>a.file.updatedAt-b.file.updatedAt);
      for(const r of idle){if(this.rooms.size<this.maxRooms)break;this.drop(r.file.code);}
    }
    if(this.rooms.size>=this.maxRooms)fail("房间已满，请稍后再试");
    let code:string;
    do{code=Array.from({length:4},()=>CHARS[randomInt(CHARS.length)]).join("");}while(this.rooms.has(code));
    const now=this.now(), room=new CrRoom({schema:1,code,createdAt:now,updatedAt:now,version:0,hostId:null,players:[],state:null,settings:{fair:false},match:0},this.directory,this.now);
    room.save();this.rooms.set(code,room);
    if(intent)this.intents.set(intent,{code,at:now});
    return room;
  }
  createParty(names:string[],hostIndex:number,bots=0){
    const room=this.create();
    try{
      const seats=names.map(n=>room.claim(n));
      room.addBots(bots);
      room.file.hostId=seats[hostIndex]?.playerId??seats[0]?.playerId??null;room.save();
      return { code:room.code, seats,tokens:seats.map(p=>p.token) };
    }catch(e){this.drop(room.code);throw e;}
  }
  joinParty(code:string,name:string){
    const room=this.get(code);
    return room?.phase==="lobby"&&room.playerCount<CR_MAX?room.claim(name):null;
  }
  drop(code:string){
    if(this.rooms.delete(code))rmSync(join(this.directory,code+".json"),{force:true});
  }
}
export function attachCr(io:Server,directory:string,options:Options={}){
  // 正在选座的连接和还没打开子桌的派对成员不在座位连接计数中。
  const store=new CrRooms(directory,options.clock,options.maxRooms,options.idleMs,
    code => !!io.sockets.adapter.rooms.get(channel(code))?.size || partyOwnsRoom(io, "cr", code));
  const life=tokenRoomLifecycle(io,"cr",store.rooms,directory,channel,{socketPrefix:"cr",remove:r=>store.drop(r.code)});
  const broadcast=(r:CrRoom)=>{
    r.observeOffline();
    for(const id of io.sockets.adapter.rooms.get(channel(r.code))??[]){
      const socket=io.sockets.sockets.get(id);
      if(socket?.data.crRoom===r)socket.emit(CR_EVENTS.update,r.snapshot(r.me(socket.data.crToken)));
    }
  };
  store.onPartyHostChanged=broadcast;
  let nextPrune=0;
  const loop=setInterval(()=>{
    for(const r of store.rooms.values()){
      try{if(r.tickOffline()||r.tickBots())broadcast(r);}
      catch(error){console.error("cr offline turn",error instanceof Error?error.message:"offline turn failed");}
    }
    try{
      if(Date.now()>=nextPrune){store.prune();nextPrune=Date.now()+60000;}
    }catch(error){console.error("cr cleanup",error instanceof Error?error.message:"timer failed");}
  },500);
  loop.unref();onEngineClose(io,()=>clearInterval(loop));
  io.on("connection",(socket:Socket)=>{
    const find=(code:unknown)=>store.get(code)??fail("没有找到房间");
    const leave=()=>{
      const previous=socket.data.crRoom as CrRoom|undefined;
      if(!previous)return;
      const id=previous.me(socket.data.crToken)?.id;
      if(id){const n=previous.connections.get(id)??0;if(n<=1)previous.connections.delete(id);else previous.connections.set(id,n-1);}
      socket.leave(channel(previous.code));socket.data.crRoom=null;socket.data.crToken=null;socket.data.crPlayerId=null;
      broadcast(previous);
    };
    const attach=(r:CrRoom,token:string|null)=>{
      if(socket.data.crRoom===r&&socket.data.crToken===token)return;
      leave();socket.data.crRoom=r;socket.data.crToken=token;socket.join(channel(r.code));
      const id=r.me(token)?.id??null;socket.data.crPlayerId=id;
      if(id){r.connections.set(id,(r.connections.get(id)??0)+1);}
      broadcast(r);
    };
    const on=(event:string,fn:(req:Record<string,unknown>)=>object)=>{
      socket.on(event,(raw:unknown,ack:unknown)=>{
        if(typeof ack!=="function")return;
        try{ack({ok:true,...fn(raw&&typeof raw==="object"?raw as Record<string,unknown>:{})});}
        catch(e){const error=e instanceof Error?e.message:"操作未完成，请重试";ack({ok:false,error:/^\p{Script=Han}/u.test(error)?error:"操作未完成，请重试"});}
      });
    };
    life.attach(socket,broadcast);
    on(CR_EVENTS.create,req=>({code:store.create(req.requestId).code}));
    on(CR_EVENTS.join,req=>{
      const r=find(req.code);
      const p=r.me(req.token);
      attach(r,p?.token??null);
      return {snapshot:r.snapshot(p),replaced:!!req.token&&!p};
    });
    on("cr:leave",req=>{if(socket.data.crRoom?.code===req.code)leave();return {};});
    on(CR_EVENTS.claim,req=>{
      const r=find(req.code);
      if(partyOwnsRoom(io,"cr",r.code))fail("请从房间进入");
      const seated=socket.data.crRoom===r?r.me(socket.data.crToken):null;
      if(seated)return {token:seated.token};
      const name=cleanName(req.name);
      if(name&&life.forRoom(r).request(name,socket))return {pending:true};
      const {token}=r.claim(name);attach(r,token);return {token};
    });
    on(CR_EVENTS.act,req=>{
      const r=find(req.code),p=r.me(req.token);
      if(!p||socket.data.crRoom!==r||socket.data.crToken!==p.token)fail("请先重新确认座位");
      if(req.version!==r.file.version)fail("桌面已更新，请确认最新回合");
      r.command(p!.id,req.action as CrAction,partyOwnsRoom(io,"cr",r.code));broadcast(r);return {};
    });
    socket.on("disconnect",leave);
  });
  return store;
}
