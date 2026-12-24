import { afterEmpty } from "./empty-table.ts";
import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, writeFileSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { UC_EVENTS, UC_MAX, type UcAction, type UcSnapshot } from "../../../packages/undercover/src/protocol.ts";
import { canRedrawUc, redrawUc, lobby, startUc, applyUc, tickUc, privateView, type UcState } from "../../../packages/undercover/src/engine.ts";
import { chooseUnusedRedraw, chooseWord } from "../../../packages/undercover/src/words.ts";
import { onEngineClose } from "./engine-close.ts";
import { tokenRoomLifecycle, partyOwnsRoom } from "./token-room-lifecycle.ts";

type Seat={id:string;name:string;token:string};
type UcFile={schema:1;code:string;createdAt:number;updatedAt:number;version:number;hostId:string|null;players:Seat[];state:UcState|null;settings:UcState["settings"];used:string[];match:number};
type Options={clock?:()=>number;maxRooms?:number;idleMs?:number};
const CHARS="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE=/^[A-HJ-NP-Z2-9]{4}$/;
const channel=(code:string)=>"uc:"+code;
const fail=(message:string):never=>{throw Error(message);};
const cleanName=(v:unknown)=>typeof v==="string"?Array.from(v.trim().replace(/[\p{Cc}\p{Cf}]/gu,"")).slice(0,12).join(""):"";
export class UcRoom{
  connections=new Map<string,number>();
  partyHostId:string|null=null;
  constructor(public file:UcFile,readonly directory:string,readonly now:()=>number){}
  get code(){return this.file.code;}
  get phase(){return this.file.state?.phase??"lobby";}
  get playerCount(){return this.file.players.length;}
  winnerSeats(){
    const s=this.file.state;
    const winner=s?.winner;
    return this.file.players.flatMap((p,i)=>winner&&s?.roles[p.id]===winner?[i]:[]);
  }
  me(token:unknown){return typeof token==="string"?this.file.players.find(x=>x.token===token):undefined;}
  save(){
    const f=this.file, target=join(this.directory,f.code+".json");
    f.updatedAt=this.now();mkdirSync(this.directory,{recursive:true});
    try{writeFileSync(target+".tmp",JSON.stringify(f),{mode:0o600});renameSync(target+".tmp",target);}
    catch{try{rmSync(target+".tmp",{force:true});}catch{}fail("保存房间失败，请重试");}
  }
  transact<T>(apply:()=>T):T{
    const old=structuredClone(this.file);
    try{const result=apply();this.file.version++;this.save();return result;}
    catch(err){this.file=old;throw err;}
  }
  claim(raw:unknown){
    if(this.phase!=="lobby")fail("本局已开始，请等待下一局");
    if(this.playerCount>=UC_MAX)fail("房间座位已满");
    const name=cleanName(raw)||fail("请填写昵称");
    return this.transact(()=>{
      const seat={id:randomBytes(12).toString("hex"),token:randomBytes(24).toString("hex"),name};
      this.file.players.push(seat);this.file.hostId??=seat.id;return {token:seat.token,playerId:seat.id};
    });
  }
  command(id:string,action:UcAction,party:boolean){
    const f=this.file, isHost=id===f.hostId;
    if(!action||typeof action!=="object")fail("请求格式错误");
    if(action.type==="REDRAW_WORD"){
      const s=f.state;
      if((party?this.partyHostId!==id:!isHost))fail("只有当前房主可以换词");
      if(!s||s.phase!=="deal"||s.round!==1||s.clues.length)fail("只能在看词阶段换词");
      if(action.match!==s!.match||action.round!==s!.round)fail("这局已经更新");
      if(s!.redrawFromStep===action.step)return;
      if(action.step!==s!.step||!canRedrawUc(s!))fail("本局已经换过词或环节已更新");
      const pair=chooseUnusedRedraw(s!.settings.theme,f.used,s!.pair?.id??null,randomInt,s!.settings.white);
      if(!pair)fail("这个主题没有新的词对，原牌不变");
      this.transact(()=>{redrawUc(s!,pair!,this.now(),randomInt);f.used=[...f.used,pair!.id];});
      return;
    }
    this.transact(()=>{
      if(action.type==="START"){
        if(!isHost||this.phase!=="lobby")fail("仅房主可以开局");
        if(f.players.some(p=>!this.connections.get(p.id)))fail("请等所有玩家进入房间再开局");
        const {pair,used}=chooseWord(f.settings.theme,f.used,randomInt,f.settings.white);
        f.state=startUc(lobby(f.settings,f.match),f.players.map(p=>p.id),pair,this.now(),randomInt);
        f.match=f.state.match;f.used=used;
      }else if(action.type==="RESTART"){
        if(party)fail("请回到房间开始下一局");
        if(!isHost||this.phase!=="finished")fail("仅房主可以重开");
        f.state=null;
      }else if(action.type==="KICK_OFFLINE"){
        if(party||!isHost||this.phase!=="lobby"||action.target===id)fail("只能在普通房准备阶段移出离线成员");
        if(this.connections.get(action.target))fail("该玩家已重新连接");
        if(!f.players.some(p=>p.id===action.target))fail("该玩家已离开房间");
        f.players=f.players.filter(p=>p.id!==action.target);
      }else if(action.type==="SETTINGS"){
        const ls=lobby(f.settings,f.match);
        if(this.phase!=="lobby")fail("对局已经开始");
        applyUc(ls,id,action,this.now(),isHost);f.settings=ls.settings;
      }else{
        if(!f.state)fail("请先开局");
        applyUc(f.state!,id,action,this.now(),isHost);
      }
    });
  }
  /** 全桌都掉线后第一个人回来：倒计时已经过点的，先别替还没连上的人跳过。 */
  welcomeBack(){
    const s=this.file.state;if(!s||s.deadline===null||s.phase==="reveal")return;
    const deadline=afterEmpty(s.deadline,this.now());if(deadline===s.deadline)return;
    this.transact(()=>{s.deadline=deadline;});
  }
  tick(){
    const s=this.file.state,now=this.now();
    if(!s||s.deadline===null||s.deadline>now)return false;
    return this.transact(()=>tickUc(s,now));
  }
  snapshot(p?:Seat,party=false):UcSnapshot{
    const f=this.file,s=f.state??lobby(f.settings,f.match),mySeat=p?.id??null;
    const active=s.phase!=="lobby";
    return {
      code:f.code,version:f.version,serverNow:this.now(),mySeat,
      players:f.players.map(x=>({id:x.id,name:x.name,online:!!this.connections.get(x.id),host:x.id===f.hostId,alive:!active||s.alive.includes(x.id)})),
      phase:s.phase,settings:s.settings,canRedraw:!!mySeat&&mySeat===(party?this.partyHostId:f.hostId)&&canRedrawUc(s),redrawUsed:s.redrawFromStep!==undefined,match:s.match,round:s.round,step:s.step,deadline:s.deadline,
      turn:s.phase==="clue"?s.order[s.cursor]:null,order:s.order,ready:s.ready,clues:s.clues,pastClues:s.pastClues??[],candidates:s.candidates,
      voted:s.phase==="vote"?Object.keys(s.ballot):[],reveal:s.phase==="reveal"||s.phase==="white-guess"||s.phase==="finished"?s.reveal:null,
      ...privateView(s,mySeat),
    };
  }
}
export class UcRooms{
  readonly rooms=new Map<string,UcRoom>();
  onPartyHostChanged?:(room:UcRoom)=>void;
  setPartyHost(code:string,id:string|null){const room=this.get(code);if(!room||room.partyHostId===id)return;room.partyHostId=id;this.onPartyHostChanged?.(room);}
  private intents=new Map<string,{code:string;at:number}>();
  constructor(readonly directory:string,readonly now:()=>number=Date.now,readonly maxRooms=300,readonly idleMs=6*60*60*1000){
    mkdirSync(directory,{recursive:true});
    for(const file of readdirSync(directory)){
      if(!CODE.test(file.replace(/\.json$/,""))||!file.endsWith(".json"))continue;
      try{
        const data=JSON.parse(readFileSync(join(directory,file),"utf8")) as UcFile;
        if(data.schema===1&&file===data.code+".json"&&Array.isArray(data.players))
          this.rooms.set(data.code,new UcRoom(data,directory,now));
      }catch{}
    }
    this.prune();
  }
  get(code:unknown){return typeof code==="string"?this.rooms.get(code.toUpperCase()):undefined;}
  prune(){
    const now=this.now();
    for(const [k,v] of this.intents)if(now-v.at>600000||!this.get(v.code))this.intents.delete(k);
    for(const [code,room] of this.rooms)if(!room.connections.size&&now-room.file.updatedAt>this.idleMs)this.drop(code);
  }
  create(requestId?:unknown){
    const intent=typeof requestId==="string"&&/^[a-f0-9]{32}$/.test(requestId)?requestId:null;
    if(intent){const old=this.intents.get(intent);if(old&&this.get(old.code))return this.get(old.code)!;}
    if(this.rooms.size>=this.maxRooms)this.prune();
    if(this.rooms.size>=this.maxRooms)fail("房间已满，请稍后再试");
    let code:string;
    do{code=Array.from({length:4},()=>CHARS[randomInt(CHARS.length)]).join("");}while(this.rooms.has(code));
    const now=this.now(), room=new UcRoom({schema:1,code,createdAt:now,updatedAt:now,version:0,hostId:null,players:[],state:null,settings:{white:false,theme:"mixed"},used:[],match:0},this.directory,this.now);
    room.save();this.rooms.set(code,room);
    if(intent)this.intents.set(intent,{code,at:now});
    return room;
  }
  createParty(names:string[],hostIndex:number){
    const room=this.create();
    try{
      const seats=names.map(n=>room.claim(n));
      room.file.hostId=seats[hostIndex]?.playerId??seats[0]?.playerId??null;room.save();
      return { code:room.code, seats,tokens:seats.map(p=>p.token) };
    }catch(e){this.drop(room.code);throw e;}
  }
  joinParty(code:string,name:string){
    const room=this.get(code);
    return room?.phase==="lobby"&&room.playerCount<UC_MAX?room.claim(name):null;
  }
  drop(code:string){
    if(this.rooms.delete(code))rmSync(join(this.directory,code+".json"),{force:true});
  }
}
export function attachUc(io:Server,directory:string,options:Options={}){
  const store=new UcRooms(directory,options.clock,options.maxRooms,options.idleMs);
  const life=tokenRoomLifecycle(io,"uc",store.rooms,directory,channel,{socketPrefix:"uc",remove:r=>store.drop(r.code)});
  const broadcast=(r:UcRoom)=>{
    for(const id of io.sockets.adapter.rooms.get(channel(r.code))??[]){
      const socket=io.sockets.sockets.get(id);
      if(socket?.data.ucRoom===r)socket.emit(UC_EVENTS.update,r.snapshot(r.me(socket.data.ucToken),partyOwnsRoom(io,"uc",r.code)));
    }
  };
  store.onPartyHostChanged=broadcast;
  let nextPrune=0;
  const loop=setInterval(()=>{
    try{
      if(Date.now()>=nextPrune){store.prune();nextPrune=Date.now()+60000;}
      for(const r of store.rooms.values())if(r.connections.size&&r.tick())broadcast(r);
    }catch(error){console.error("uc timer",error instanceof Error?error.message:"timer failed");}
  },500);
  loop.unref();onEngineClose(io,()=>clearInterval(loop));
  io.on("connection",(socket:Socket)=>{
    const find=(code:unknown)=>store.get(code)??fail("没有找到房间");
    const leave=()=>{
      const previous=socket.data.ucRoom as UcRoom|undefined;
      if(!previous)return;
      const id=previous.me(socket.data.ucToken)?.id;
      if(id){const n=previous.connections.get(id)??0;if(n<=1)previous.connections.delete(id);else previous.connections.set(id,n-1);}
      socket.leave(channel(previous.code));socket.data.ucRoom=null;socket.data.ucToken=null;socket.data.ucPlayerId=null;
      broadcast(previous);
    };
    const attach=(r:UcRoom,token:string|null)=>{
      if(socket.data.ucRoom===r&&socket.data.ucToken===token)return;
      leave();socket.data.ucRoom=r;socket.data.ucToken=token;socket.join(channel(r.code));
      const id=r.me(token)?.id??null;socket.data.ucPlayerId=id;
      if(id){if(!r.connections.size)r.welcomeBack();r.connections.set(id,(r.connections.get(id)??0)+1);}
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
    on(UC_EVENTS.create,req=>({code:store.create(req.requestId).code}));
    on(UC_EVENTS.join,req=>{
      const r=find(req.code);
      const p=r.me(req.token);
      attach(r,p?.token??null);if(r.connections.size&&r.tick())broadcast(r);
      return {snapshot:r.snapshot(p,partyOwnsRoom(io,"uc",r.code)),replaced:!!req.token&&!p};
    });
    on("uc:leave",req=>{if(socket.data.ucRoom?.code===req.code)leave();return {};});
    on(UC_EVENTS.claim,req=>{
      const r=find(req.code);
      if(partyOwnsRoom(io,"uc",r.code))fail("请从房间进入");
      const seated=socket.data.ucRoom===r?r.me(socket.data.ucToken):null;
      if(seated)return {token:seated.token};
      const name=cleanName(req.name);
      if(name&&life.forRoom(r).request(name,socket))return {pending:true};
      const {token}=r.claim(name);attach(r,token);return {token};
    });
    on(UC_EVENTS.act,req=>{
      const r=find(req.code),p=r.me(req.token);
      if(!p||socket.data.ucRoom!==r||socket.data.ucToken!==p.token)fail("请先重新确认座位");
      if(r.tick())broadcast(r);
      r.command(p!.id,req.action as UcAction,partyOwnsRoom(io,"uc",r.code));broadcast(r);return {};
    });
    socket.on("disconnect",leave);
  });
  return store;
}
