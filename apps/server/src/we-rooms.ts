import { afterEmpty } from "./empty-table.ts";
import { randomBytes, randomInt } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, writeFileSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { Server, Socket } from "socket.io";
import { WE_CUSTOM_MIN, WE_DEFAULTS, WE_EVENTS, WE_MAX, WE_MIN, WE_SPEED_LEN, type WeAction, type WeSettings, type WeSnapshot } from "../../../packages/werewords/src/protocol.ts";
import { abortWe, applyWe, buildDeck, cleanSettings, drawMayor, elders, maskOf, parseCustom, secretFor, startWe, tickWe, wolvesOf, type WeState } from "../../../packages/werewords/src/engine.ts";
import { chooseCustom, chooseWords, wordLength } from "../../../packages/werewords/src/words.ts";
import { onEngineClose } from "./engine-close.ts";
import { tokenRoomLifecycle, partyOwnsRoom } from "./token-room-lifecycle.ts";

type Seat={id:string;name:string;token:string};
type WeFile={schema:1;code:string;createdAt:number;updatedAt:number;version:number;hostId:string|null;players:Seat[];state:WeState|null;settings:WeSettings;custom:string[];used:string[];match:number;mayor:string|null;order:string[]};
type Options={clock?:()=>number;maxRooms?:number;idleMs?:number};
const CHARS="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE=/^[A-HJ-NP-Z2-9]{4}$/;
const channel=(code:string)=>"we:"+code;
const fail=(message:string):never=>{throw Error(message);};
const cleanName=(v:unknown)=>typeof v==="string"?Array.from(v.trim().replace(/[\p{Cc}\p{Cf}]/gu,"")).slice(0,12).join(""):"";
const WE_SHOW=8_000;
export class WeRoom{
  connections=new Map<string,number>();
  partyHostId:string|null=null;
  /** 这一局打完的时刻；重启后为 0，直接算演完 */
  private overAt=0;
  constructor(public file:WeFile,readonly directory:string,readonly now:()=>number){}
  get code(){return this.file.code;}
  get phase(){return this.file.state?.phase??"lobby";}
  get playerCount(){return this.file.players.length;}
  /** 开票、爪痕和翻牌都演完了，派对房可以弹总结算 */
  get settled(){return this.phase==="finished"&&(this.file.state?.outcome?.reason==="abort"||this.now()-this.overAt>=WE_SHOW);}
  winnerSeats(){
    const winners=this.file.state?.outcome?.winners??[];
    return this.file.players.flatMap((p,i)=>winners.includes(p.id)?[i]:[]);
  }
  me(token:unknown){return typeof token==="string"?this.file.players.find(x=>x.token===token):undefined;}
  save(){
    const f=this.file, target=join(this.directory,f.code+".json");
    f.updatedAt=this.now();mkdirSync(this.directory,{recursive:true});
    try{writeFileSync(target+".tmp",JSON.stringify(f),{mode:0o600});renameSync(target+".tmp",target);}
    catch{try{rmSync(target+".tmp",{force:true});}catch{}fail("保存房间失败，请重试");}
  }
  transact<T>(apply:()=>T):T{
    const old=structuredClone(this.file), before=this.phase;
    try{const result=apply();this.file.version++;this.save();if(before!=="finished"&&this.phase==="finished")this.overAt=this.now();return result;}
    catch(err){this.file=old;throw err;}
  }
  claim(raw:unknown){
    if(this.phase!=="lobby")fail("这一局已经开始，等下一局再加入");
    if(this.playerCount>=WE_MAX)fail("房间座位已满");
    const name=cleanName(raw)||fail("请填写昵称");
    return this.transact(()=>{
      const seat={id:randomBytes(12).toString("hex"),token:randomBytes(24).toString("hex"),name};
      this.file.players.push(seat);this.file.hostId??=seat.id;return {token:seat.token,playerId:seat.id};
    });
  }
  command(id:string,action:WeAction,party:boolean){
    const f=this.file, isHost=id===f.hostId;
    if(!action||typeof action!=="object")fail("请求格式错误");
    this.transact(()=>{
      switch(action.type){
        case "START":{
          if(!isHost||this.phase!=="lobby")fail("只有房主可以开局");
          if(f.players.some(p=>!this.connections.get(p.id)))fail("有人掉线了，等他回来或者先请他离开");
          if(f.players.length<WE_MIN)fail(`至少 ${WE_MIN} 人才能开局`);
          const {problem}=buildDeck(f.players.length,f.settings);
          if(problem)fail(problem);
          const min=f.settings.speed?WE_SPEED_LEN:1, custom=f.custom.filter(w=>wordLength(w)>=min);
          if(f.settings.custom&&custom.length<WE_CUSTOM_MIN)fail(min>1?`极速局只用 ${min} 个字以上的词，自己写的里至少要有 ${WE_CUSTOM_MIN} 个`:`自己写的词至少要 ${WE_CUSTOM_MIN} 个`);
          const ids=f.players.map(p=>p.id), mayor=drawMayor(ids,f.settings,f.mayor,f.order,randomInt);
          const words=(role:Parameters<typeof chooseWords>[1])=>f.settings.custom?chooseCustom(custom,f.used,randomInt):chooseWords(f.settings.level,role,f.used,randomInt,min);
          f.match++;f.state=startWe(ids,f.settings,f.match,mayor,words,this.now(),randomInt);
          f.mayor=mayor;f.order=ids;
          return;
        }
        case "RESTART":
          if(party)fail("请回到房间开始下一局");
          if(!isHost||this.phase!=="finished")fail("只有房主可以再开一局");
          f.state=null;return;
        case "ABORT":
          if(!(isHost||(party&&this.partyHostId===id))||!f.state)fail("只有房主可以作废这一局");
          abortWe(f.state!);return;
        case "KICK":
          if(party||!isHost||this.phase!=="lobby"||action.target===id)fail("只能在开局前请人离开");
          if(!f.players.some(p=>p.id===action.target))fail("这位玩家已经离开");
          f.players=f.players.filter(p=>p.id!==action.target);return;
        case "SETTINGS":
          if(!isHost||this.phase!=="lobby")fail("只有房主能在开局前改设置");
          f.settings=cleanSettings(action.settings);return;
        case "CUSTOM":
          if(!isHost||this.phase!=="lobby")fail("只有房主能在开局前改词库");
          f.custom=parseCustom(action.words);return;
        default:
          if(!f.state)fail("还没开局");
          applyWe(f.state!,id,action,this.now(),randomInt);
      }
    });
    this.remember();
  }
  /** 出过的词记下来，之后尽量不重复 */
  private remember(){
    const f=this.file, w=f.state?.word;
    if(w&&f.used[f.used.length-1]!==w){f.used=[...f.used.filter(x=>x!==w),w].slice(-400);this.save();}
  }
  /** 全桌都掉线后第一个人回来：倒计时已经过点的，先别替还没连上的人跳过。 */
  welcomeBack(){
    const s=this.file.state;if(!s||s.deadline===null)return;
    const deadline=afterEmpty(s.deadline,this.now());if(deadline===s.deadline)return;
    this.transact(()=>{s.deadline=deadline;});
  }
  tick(){
    const s=this.file.state,now=this.now();
    if(!s||s.deadline===null||s.deadline>now)return false;
    const moved=this.transact(()=>tickWe(s,now,randomInt));
    this.remember();
    return moved;
  }
  snapshot(p?:Seat,party=false):WeSnapshot{
    const f=this.file,s=f.state,me=p?.id??null,mine=!!s&&!!me&&!!s.roles[me];
    const over=s?.phase==="finished", open=!!s&&(s.phase==="hunt"||s.phase==="vote"||over);
    const host=me!==null&&me===f.hostId;
    // 牌堆组成是公开的（纸牌版大家也都知道放了哪些牌），但谁拿了哪张不公开
    const deck=(s?[...Object.values(s.roles),...(s.extra?[s.extra]:[])]:buildDeck(f.players.length<WE_MIN?3:f.players.length,f.settings).deck).sort();
    const secret=mine?secretFor(s!,me!):null;
    return {
      code:f.code,version:f.version,serverNow:this.now(),mySeat:me,
      players:f.players.map(x=>({id:x.id,name:x.name,online:!!this.connections.get(x.id),host:x.id===(party?this.partyHostId??f.hostId:f.hostId)})),
      settings:s?.settings??f.settings,customCount:f.custom.length,customWords:host&&!s?f.custom:null,
      phase:this.phase,match:f.match,deadline:s?.deadline??null,
      seats:s?.seats??f.players.map(x=>x.id),mayor:s?.mayor??null,deck,
      candidates:mine&&s!.phase==="word"&&s!.mayor===me&&!s!.word&&(s!.roles[me!]!=="doppel"||s!.copy)?s!.candidates:null,wordPicked:!!s?.word,
      secret,myTurnDone:!mine||(s!.phase==="word"?(s!.mayor!==me||!!s!.word)&&(s!.roles[me!]!=="doppel"||!!s!.copy)&&(!secret!.neighbours||!!secret!.tapped):s!.phase==="night"?s!.ready.includes(me!):!!s!.picks[me!]),
      ready:s?.phase==="night"?s.ready:[],
      mask:s&&s.phase==="day"?maskOf(s):null,
      lines:s?.lines??[],stock:s?.stock??{yesno:36,maybe:10,close:1,far:1},farUsed:s?.stock.far===0,
      word:open?s!.word:null,guesser:s?.guesser??null,endedBy:s?.endedBy??null,
      elders:s&&s.phase!=="word"?elders(s):[],
      wolves:s?.phase==="hunt"?wolvesOf(s):[],huntDone:s?.phase==="hunt"?Object.keys(s.picks):[],voted:s?.phase==="vote"?Object.keys(s.picks):[],
      myPick:mine?s!.picks[me!]??null:null,lateUntil:s?.phase==="vote"&&s.mayor===me?s.lateUntil:null,
      outcome:s?.outcome??null,
    };
  }
}
export class WeRooms{
  readonly rooms=new Map<string,WeRoom>();
  onPartyHostChanged?:(room:WeRoom)=>void;
  setPartyHost(code:string,id:string|null){const room=this.get(code);if(!room||room.partyHostId===id)return;room.partyHostId=id;this.onPartyHostChanged?.(room);}
  private intents=new Map<string,{code:string;at:number}>();
  constructor(readonly directory:string,readonly now:()=>number=Date.now,readonly maxRooms=300,readonly idleMs=6*60*60*1000){
    mkdirSync(directory,{recursive:true});
    for(const file of readdirSync(directory)){
      if(!CODE.test(file.replace(/\.json$/,""))||!file.endsWith(".json"))continue;
      try{
        const data=JSON.parse(readFileSync(join(directory,file),"utf8")) as WeFile;
        if(data.schema===1&&file===data.code+".json"&&Array.isArray(data.players))
          this.rooms.set(data.code,new WeRoom(data,directory,now));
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
    const now=this.now(), room=new WeRoom({schema:1,code,createdAt:now,updatedAt:now,version:0,hostId:null,players:[],state:null,settings:{...WE_DEFAULTS},custom:[],used:[],match:0,mayor:null,order:[]},this.directory,this.now);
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
    return room?.phase==="lobby"&&room.playerCount<WE_MAX?room.claim(name):null;
  }
  drop(code:string){
    if(this.rooms.delete(code))rmSync(join(this.directory,code+".json"),{force:true});
  }
}
export function attachWe(io:Server,directory:string,options:Options={}){
  const store=new WeRooms(directory,options.clock,options.maxRooms,options.idleMs);
  const life=tokenRoomLifecycle(io,"we",store.rooms,directory,channel,{socketPrefix:"we",remove:r=>store.drop(r.code)});
  const broadcast=(r:WeRoom)=>{
    for(const id of io.sockets.adapter.rooms.get(channel(r.code))??[]){
      const socket=io.sockets.sockets.get(id);
      if(socket?.data.weRoom===r)socket.emit(WE_EVENTS.update,r.snapshot(r.me(socket.data.weToken),partyOwnsRoom(io,"we",r.code)));
    }
  };
  store.onPartyHostChanged=broadcast;
  let nextPrune=0;
  const loop=setInterval(()=>{
    try{
      if(Date.now()>=nextPrune){store.prune();nextPrune=Date.now()+60000;}
      for(const r of store.rooms.values())if(r.connections.size&&r.tick())broadcast(r);
    }catch(error){console.error("we timer",error instanceof Error?error.message:"timer failed");}
  },500);
  loop.unref();onEngineClose(io,()=>clearInterval(loop));
  io.on("connection",(socket:Socket)=>{
    const find=(code:unknown)=>store.get(code)??fail("没有找到房间");
    const leave=()=>{
      const previous=socket.data.weRoom as WeRoom|undefined;
      if(!previous)return;
      const id=previous.me(socket.data.weToken)?.id;
      if(id){const n=previous.connections.get(id)??0;if(n<=1)previous.connections.delete(id);else previous.connections.set(id,n-1);}
      socket.leave(channel(previous.code));socket.data.weRoom=null;socket.data.weToken=null;socket.data.wePlayerId=null;
      broadcast(previous);
    };
    const attach=(r:WeRoom,token:string|null)=>{
      if(socket.data.weRoom===r&&socket.data.weToken===token)return;
      leave();socket.data.weRoom=r;socket.data.weToken=token;socket.join(channel(r.code));
      const id=r.me(token)?.id??null;socket.data.wePlayerId=id;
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
    on(WE_EVENTS.create,req=>({code:store.create(req.requestId).code}));
    on(WE_EVENTS.join,req=>{
      const r=find(req.code);
      const p=r.me(req.token);
      attach(r,p?.token??null);if(r.connections.size&&r.tick())broadcast(r);
      return {snapshot:r.snapshot(p,partyOwnsRoom(io,"we",r.code)),replaced:!!req.token&&!p};
    });
    on("we:leave",req=>{if(socket.data.weRoom?.code===req.code)leave();return {};});
    on(WE_EVENTS.claim,req=>{
      const r=find(req.code);
      if(partyOwnsRoom(io,"we",r.code))fail("请从房间进入");
      const seated=socket.data.weRoom===r?r.me(socket.data.weToken):null;
      if(seated)return {token:seated.token};
      const name=cleanName(req.name);
      if(name&&life.forRoom(r).request(name,socket))return {pending:true};
      const {token}=r.claim(name);attach(r,token);return {token};
    });
    on(WE_EVENTS.act,req=>{
      const r=find(req.code),p=r.me(req.token);
      if(!p||socket.data.weRoom!==r||socket.data.weToken!==p.token)fail("请先重新确认座位");
      if(r.tick())broadcast(r);
      r.command(p!.id,req.action as WeAction,partyOwnsRoom(io,"we",r.code));broadcast(r);return {};
    });
    socket.on("disconnect",leave);
  });
  return store;
}
