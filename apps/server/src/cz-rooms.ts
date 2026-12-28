import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, writeFileSync, renameSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { partyOwnsRoom,tokenRoomLifecycle } from "./token-room-lifecycle.ts";
import { CZ_EVENTS, CZ_EMOTES, CZ_MIN, CZ_MAX, CZ_DEFAULT_TIMING, isCzTiming, type CzTiming, type CzCommand, type CzLobby, type CzSnapshot } from "../../../packages/shared/src/cz-protocol.ts";
import { type CzState, type CzCard, actCz, newCzRound, timeoutCz, validateDeck, viewCz } from "./cz-engine.ts";

type Player = {playerId:string;token:string;name:string};
type File = {game:"cz";schema:1;code:string;hostId:string|null;players:Player[];match:number;version:number;used:string[];deckScope?:string;timing?:CzTiming;state:CzState|null};
const fail=(message:string):never=>{throw Error(message);};
const chars="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const deck=validateDeck(JSON.parse(readFileSync(new URL("./cz-cards.json",import.meta.url),"utf8")));
export class CzRoom {
  connections = new Map<string,number>();
  timer: NodeJS.Timeout|null=null;
  constructor(public file:File, private cards:CzCard[]=deck, private drawScoped?:(scope:string,cards:CzCard[])=>CzCard){}
  get code(){return this.file.code;}
  get state(){return this.file.state;}
  get timing():CzTiming{return {...(this.file.timing??this.state?.timing??CZ_DEFAULT_TIMING)};}
  idByToken(token?:unknown){return typeof token==="string"&&token?this.file.players.find(p=>p.token===token)?.playerId??null:null;}
  claim(names:unknown, partySeat=false){
    if(this.state&&this.state.phase!=="FINISHED")fail("游戏已开始，请等待下一场。");
    if(this.file.players.length>=CZ_MAX)fail("房间已满。");
    const name=Array.from(typeof names==="string"?names.trim():"").slice(0,partySeat?16:12).join("");
    if(!name)fail("请输入昵称。");
    if(this.file.players.some(p=>p.name===name))fail("昵称已有人使用，请换一个。");
    const playerId=randomBytes(8).toString("hex"), token=randomBytes(24).toString("hex");
    this.file.players.push({playerId,token,name});
    this.file.hostId??=playerId; this.file.state=null; this.file.version++;
    return token;
  }
  private draw(previous?:string){
    const selected=this.file.deckScope
      ? (this.drawScoped??fail("无法读取本房间的题卡进度。"))(this.file.deckScope,this.cards)
      : drawCzCard(this.cards,this.file.used,previous);
    if(!this.file.deckScope) {
      if(this.file.used.length>=this.cards.length)this.file.used=[];
      this.file.used.push(selected.id);
    }
    // Card ID stays private. Randomize slot allocation; fewer than six assigned seats use a random subset.
    const shuffled=[...selected.seats];
    for(let i=shuffled.length-1;i>0;i--){const j=randomInt(i+1);[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];}
    return {...selected,seats:shuffled};
  }
  lobby(token:string,action:CzLobby,now=Date.now()){
    if(!this.file.hostId||this.idByToken(token)!==this.file.hostId)fail("只有房主可以这样做。");
    if(this.state&&this.state.phase!=="FINISHED")fail("游戏已开始，请等待下一场。");
    if(action?.type==="START"){
      if(this.file.players.length<CZ_MIN||this.file.players.length>CZ_MAX)fail("本模式需要 3–6 人。");
      const card=this.draw(this.state?.card.id);
      this.file.state=newCzRound(card,1,this.file.players.map(()=>0),now,[],this.timing);this.file.match++;
    }else if(action?.type==="SET_TIMING"){
      if(!isCzTiming(action.timing))fail("提示和猜字时间只能选择 60、90、120 或 180 秒。");
      this.file.timing={clueSeconds:action.timing.clueSeconds,guessSeconds:action.timing.guessSeconds};
    }else if(action?.type==="KICK"){
      if(action.playerId===this.file.hostId||!this.file.players.some(p=>p.playerId===action.playerId))fail("找不到可移除的座位。");
      this.file.players=this.file.players.filter(p=>p.playerId!==action.playerId);
      this.file.state=null;
    }else fail("操作无效。");
    this.file.version++;
  }
  command(token:string,command:CzCommand,now=Date.now()){
    const id=this.idByToken(token), at=this.file.players.findIndex(p=>p.playerId===id);
    if(at<0)fail("请先入座。");
    const s=this.state??fail("游戏还未开始。");
    if(command?.match!==this.file.match)fail("这一场已变化，请查看牌桌。");
    this.file.state=actCz(s,at,command,now,()=>this.draw(s.card.id));this.file.version++;
  }
  tick(now=Date.now()){
    const s=this.state;
    if(!s||s.deadline===null||now<s.deadline)return false;
    this.file.state=timeoutCz(s,now,()=>this.draw(s.card.id));this.file.version++;
    return true;
  }
  snapshot(id:string|null,now=Date.now()):CzSnapshot{
    const at=this.file.players.findIndex(p=>p.playerId===id);
    return {code:this.code,match:this.file.match,version:this.file.version,mySeat:at<0?null:id,serverNow:now,
      players:this.file.players.map(({playerId,name})=>({playerId,name,host:playerId===this.file.hostId})),
      stage:this.state?"game":"lobby",timing:this.timing,view:this.state?viewCz(this.state,at):null};
  }
}
function drawCzCard(cards:CzCard[],used:string[],last?:string){
  const unused=cards.filter(c=>!used.includes(c.id));
  const pool=unused.length?unused:cards.filter(c=>c.id!==last);
  return pool[randomInt(pool.length)];
}
export class CzRoomStore{
  private drawPartyCard=(scope:string,cards:CzCard[]):CzCard=>{
    if(!/^[a-f0-9]{32}$/.test(scope))fail("房间题卡标识无效。");
    const dir=join(this.dir,"party-decks"),path=join(dir,scope+".json");
    mkdirSync(dir,{recursive:true});
    let used:string[]=[];
    try{
      const raw:unknown=JSON.parse(readFileSync(path,"utf8"));
      const valid=new Set(cards.map(c=>c.id));
      if(!Array.isArray(raw)||raw.length>cards.length||new Set(raw).size!==raw.length||raw.some(id=>!valid.has(id)))
        fail("房间题卡进度无法恢复。");
      used=raw as string[];
    }catch(e){
      if((e as NodeJS.ErrnoException)?.code!=="ENOENT")throw e;
    }
    const selected=drawCzCard(cards,used,used.at(-1));
    const next=used.length===cards.length?[selected.id]:[...used,selected.id];
    // Socket handlers/timers use one Node process. Synchronous read-to-rename
    // serializes concurrent child draws made for the same party.
    writeFileSync(path+".tmp",JSON.stringify(next));renameSync(path+".tmp",path);
    return selected;
  };
  onSaved?:(r:CzRoom)=>void;
  onWaitingHostChanged?:(r:CzRoom)=>void;
  rooms=new Map<string,CzRoom>();
  touched=new Map<string,number>();
  constructor(private dir:string){
    mkdirSync(dir,{recursive:true});
    for(const f of readdirSync(dir).filter(x=>/^[A-Z2-9]{4}\.json$/.test(x))){
      try{
        const p=join(dir,f), data:File=JSON.parse(readFileSync(p,"utf8"));
        if(data.game!=="cz"||data.schema!==1||data.code+".json"!==f) continue;
        this.rooms.set(data.code,new CzRoom(data,deck,this.drawPartyCard)); this.touched.set(data.code,statSync(p).mtimeMs);
      }catch(e){console.warn("跳过无法恢复的猜字解底房间",f,e);}
    }
  }
  // Store only an opaque creation intent; never a player token. Legacy callers
  // and the Party adapter continue creating fresh unnamed rooms as before.
  private creationIds = new Map<string, CzRoom>();
  createOnce(requestId:unknown, maxRooms:number, prune:()=>void) {
    if (requestId !== undefined && (typeof requestId !== "string" || !/^[a-f0-9]{32}$/.test(requestId)))
      fail("开房标识无效，请刷新后重试。");
    const key = typeof requestId === "string" ? requestId : "";
    const prior = key && this.creationIds.get(key);
    if (prior && this.rooms.get(prior.code) === prior) return prior;
    if (this.rooms.size >= maxRooms) prune();
    if (this.rooms.size >= maxRooms) fail("房间数量已满，请稍后再试。");
    const room = this.create();
    if (key) this.creationIds.set(key, room);
    return room;
  }
  create(){
    let code:string;do{code=Array.from({length:4},()=>chars[randomInt(chars.length)]).join("");}while(this.rooms.has(code));
    const r=new CzRoom({game:"cz",schema:1,code,hostId:null,players:[],match:0,version:0,used:[],state:null},deck,this.drawPartyCard);
    this.save(r);this.rooms.set(code,r);return r;
  }
  save(r:CzRoom){
    const path=join(this.dir,r.code+".json");
    writeFileSync(path+".tmp",JSON.stringify(r.file));renameSync(path+".tmp",path);this.touched.set(r.code,Date.now());this.onSaved?.(r);
  }
  syncWaitingHost(code: string, seat: {playerId: string; token: string}) {
    const room = this.rooms.get(code);
    if (!room || room.state || room.file.hostId === seat.playerId || room.idByToken(seat.token) !== seat.playerId)
      return;
    const previous = room.file.hostId;
    room.file.hostId = seat.playerId;
    room.file.version++;
    try { this.save(room); }
    catch (error) {
      room.file.hostId = previous;
      room.file.version--;
      throw error;
    }
    this.onWaitingHostChanged?.(room);
  }
  remove(r:CzRoom){
    if(r.timer)clearTimeout(r.timer);
    this.touched.delete(r.code);this.rooms.delete(r.code);
    for (const [key, room] of this.creationIds) if (r === room) this.creationIds.delete(key);
    rmSync(join(this.dir,r.code+".json"),{force:true});
  }
  prune(ms:number,busy:(code:string)=>boolean){
    const now=Date.now();
    for(const room of this.rooms.values())if(!busy(room.code)&&now-(this.touched.get(room.code)??now)>=ms)this.remove(room);
  }
}
const channel=(code:string)=>"cz:"+code;
export function attachCz(io:Server,dataDir:string,opts:{maxRooms:number;idleMs:number}):CzRoomStore{
  const store=new CzRoomStore(dataDir);
  const busy=(code:string)=>(io.sockets.adapter.rooms.get(channel(code))?.size??0)>0;
  setInterval(()=>store.prune(opts.idleMs,busy),30*60_000).unref();
  const life=tokenRoomLifecycle(io,"cz",store.rooms,dataDir,channel,{save:r=>store.save(r),remove:r=>store.remove(r)});
  const broadcast=(r:CzRoom)=>{
    life.refresh(r);
    for(const sid of io.sockets.adapter.rooms.get(channel(r.code))??[]){
      const socket=io.sockets.sockets.get(sid);
      if(socket)socket.emit(CZ_EVENTS.update,r.snapshot(r.idByToken(socket.data.czToken)));
    }
  };
  const schedule=(r:CzRoom)=>{
    if(r.timer)clearTimeout(r.timer);
    r.timer=null;
    const deadline=r.state?.deadline;
    if(deadline==null)return;
    r.timer=setTimeout(()=>{
      if(!store.rooms.has(r.code))return;
      try{if(r.tick()){store.save(r);broadcast(r);}schedule(r);}
      catch(e){console.warn("猜字解底房间定时更新失败",r.code,e);}
    },Math.max(0,deadline-Date.now())).unref();
  };
  store.onSaved=schedule;
  store.onWaitingHostChanged=broadcast;
  const update=(r:CzRoom)=>{store.save(r);broadcast(r);};
  for(const r of store.rooms.values())schedule(r);
  const find=(code:unknown)=>store.rooms.get(typeof code==="string"?code.toUpperCase():"")??fail("没有找到这个房间，请检查房号。");
  io.on("connection",(socket:Socket)=>{
    const leave=()=>{
      const r:CzRoom|undefined=socket.data.czRoom;
      if(!r)return;
      const id=r.idByToken(socket.data.czToken);
      if(id){
        const n=(r.connections.get(id)??1)-1;
        if(n>0)r.connections.set(id,n);else r.connections.delete(id);
      }
      socket.leave(channel(r.code));socket.data.czRoom=null;socket.data.czToken=null;
    };
    const attach=(r:CzRoom,t:string|null)=>{
      if(socket.data.czRoom===r&&socket.data.czToken===t)return;
      leave();socket.data.czRoom=r;socket.data.czToken=t;socket.join(channel(r.code));
      const id=r.idByToken(t);
      if(id)r.connections.set(id,(r.connections.get(id)??0)+1);
    };
    const own=(r:CzRoom,requestToken:unknown)=>{
      if(typeof requestToken!=="string"||socket.data.czRoom!==r||socket.data.czToken!==requestToken||!r.idByToken(requestToken))throw Error("请重新进入房间确认座位。");
      return requestToken;
    };
    const on=(event:string,fn:(req:Record<string,unknown>)=>object)=>{
      socket.on(event,(raw:unknown,ack:unknown)=>{
        if(typeof ack!=="function")return;
        try{ack({ok:true,...fn(raw&&typeof raw==="object"?raw as Record<string,unknown>:{})});}
        catch(e){const message=e instanceof Error?e.message:"操作未完成，请重试。";ack({ok:false,error:/^(?:\p{Script=Han}|「[^」]{1,16}」正在线上)/u.test(message)?message:"操作未完成，请重试。"});}
      });
    };
    life.attach(socket,broadcast);
    on(CZ_EVENTS.create,req=>({
      code:store.createOnce(req.requestId,opts.maxRooms,()=>store.prune(opts.idleMs,busy)).code
    }));
    on(CZ_EVENTS.join,req=>{
      const r=find(req.code), id=r.idByToken(req.token);
      attach(r,id?req.token as string:null);
      return {snapshot:r.snapshot(id),replaced:!!req.token&&!id};
    });
    on(CZ_EVENTS.claim,req=>{
      const r=find(req.code);
      if(socket.data.czRoom===r&&r.idByToken(socket.data.czToken))return {token:socket.data.czToken as string};
      if(partyOwnsRoom(io,"cz",r.code))fail("请在房间中进入本局。");
      const name=Array.from(typeof req.name==="string"?req.name.trim():"").slice(0,12).join("");
      if(life.forRoom(r).request(name,socket))return {pending:true};
      const token=r.claim(name);attach(r,token);update(r);return {token};
    });
    on(CZ_EVENTS.lobby,req=>{
      const r=find(req.code), token=own(r,req.token);
      if(partyOwnsRoom(io,"cz",r.code)&&(req.action as CzLobby)?.type!=="START"&&(req.action as CzLobby)?.type!=="SET_TIMING")fail("请回房间管理本局。");
      r.lobby(token,req.action as CzLobby);update(r);return {};
    });
    on(CZ_EVENTS.command,req=>{
      const r=find(req.code),token=own(r,req.token);
      if(r.tick())update(r);
      r.command(token,req.command as CzCommand);update(r);return {};
    });
    let last=0;
    on(CZ_EVENTS.emote,req=>{
      const r:CzRoom=socket.data.czRoom??fail("请先进入房间。");
      const id=r.idByToken(socket.data.czToken), author=r.file.players.find(p=>p.playerId===id);
      if(!author)throw Error("请先入座。");
      if(!(CZ_EMOTES as readonly unknown[]).includes(req.emoji))fail("表情无效。");
      if(Date.now()-last<1200)fail("发送太快了。");
      last=Date.now();io.to(channel(r.code)).emit(CZ_EVENTS.emoted,{name:author.name,emoji:req.emoji,at:last});return {};
    });
    socket.on("disconnect",leave);
  });
  return store;
}
