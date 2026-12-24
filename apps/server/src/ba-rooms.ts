import { cutName } from "./name.ts";
import { onEngineClose } from "./engine-close.ts";
import { partyOwnsRoom, tokenRoomLifecycle } from "./token-room-lifecycle.ts";
import { randomBytes,randomInt,randomUUID } from 'node:crypto';
import { mkdirSync,readFileSync,readdirSync,renameSync,rmSync,writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Server,Socket } from 'socket.io';
import { createDeck,enumerateLegalPlays } from '../../../packages/black-a-510k/src/rules.js';
import { applyAction,startRound,type RoundOptions,type RoundState } from '../../../packages/black-a-510k/src/round.js';
import { createExchangePlan,deterministicAutoReturn,drawByIndices,prepareFaceDownPool,returnCards,startExchange,type ExchangeLogEntry,type ExchangePair,type ExchangeState } from '../../../packages/black-a-510k/src/exchange.js';
import { chooseBotAction,timeoutLeadCard } from '../../../packages/black-a-510k/src/bot.js';
import { viewExchange,viewExchangeLogs,viewRound } from '../../../packages/black-a-510k/src/privacy.js';

interface Player {id:string;token:string;name:string;ready:boolean;bot?:boolean}
interface Options extends RoundOptions {advanceExchange:boolean;turnSeconds:0|15|30|45|60;returnSeconds:30|45|60}
interface Receipt {digest:string;version:number}
interface BAVoteState {target:number;by:number;yes:number[];need:number;expiresAt:number}
export interface BAFile {
  schema:1;game:'black-a-510k';code:string;seriesId:string;roundId:number;version:number;
  phase:'LOBBY'|'PLAY'|'EXCHANGE'|'RESULT'|'ABORTED';hostId:string|null;
  players:Player[];options:Options;round:RoundState|null;exchange:ExchangeState|null;
  nextPlan:ExchangePair[]|null;exchangeLogs?:ExchangeLogEntry[];receipts:Record<string,Receipt>;deadline:number|null;
  history:{roundId:number;options:Options;result:NonNullable<RoundState['result']>;finishedOrder:number[]}[];
  vote?:BAVoteState|null;kicked?:string[];
  createdAt:number;updatedAt:number;
}
const VOTE_MS=60_000;
type GameRequest={roundId:number;actionId:string;expectedVersion:number;turnId?:number;transactionIndex?:number;action:{kind:'PLAY';cards:string[]}|{kind:'PASS'}|{kind:'DRAW';indices:number[]}|{kind:'RETURN';cards:string[]}};
const validCode=(code:string)=>/^[A-Z2-9]{4}$/.test(code);
function assert(ok:unknown,msg:string):asserts ok{if(!ok)throw new Error(msg)}
const defaultOptions:Options={firstLead:'CONTAINS_D3',soloScoreBasis:'FINAL',advanceExchange:true,turnSeconds:45,returnSeconds:45};
function shuffleDeal(){const d=createDeck().map(c=>c.id);for(let i=d.length-1;i>0;i--){const j=randomInt(i+1);[d[i],d[j]]=[d[j],d[i]]}return [d.slice(0,13),d.slice(13,26),d.slice(26,39),d.slice(39,52)];}
const canonical=(req:GameRequest)=>JSON.stringify({roundId:req.roundId,expectedVersion:req.expectedVersion,turnId:req.turnId??null,transactionIndex:req.transactionIndex??null,kind:req.action.kind,cards:'cards'in req.action?[...req.action.cards].sort():[],indices:'indices'in req.action?[...req.action.indices].sort((a,b)=>a-b):[]});

export class BARoom {
  get code() { return this.file.code; }
  connections=new Map<string,number>();
  constructor(public file:BAFile,public directory:string){}
  static create(code:string,directory:string){
    assert(validCode(code),'invalid room code');
    const now=Date.now();
    return new BARoom({schema:1,game:'black-a-510k',code,seriesId:randomUUID(),roundId:0,version:0,phase:'LOBBY',hostId:null,players:[],options:{...defaultOptions},round:null,exchange:null,nextPlan:null,receipts:{},deadline:null,history:[],createdAt:now,updatedAt:now},directory);
  }
  private player(token:unknown){const p=typeof token==='string'?this.file.players.find(p=>p.token===token):undefined;assert(p,'invalid seat token');return p;}
  seat(token:unknown){return this.file.players.indexOf(this.player(token));}
  hostId():string|null{return this.file.players.find(p=>!p.bot)?.id??null;}
  isKicked(token:unknown):boolean{return typeof token==='string'&&!!this.file.kicked?.includes(token);}
  private voteNeed(target:number):number{const humans=this.file.players.filter((p,i)=>i!==target&&!p.bot).length;return Math.max(1,Math.floor(humans/2)+1);}
  private pruneVote(now=Date.now()):boolean{const v=this.file.vote;if(!v)return false;if(now>=v.expiresAt||(this.file.phase!=='PLAY'&&this.file.phase!=='EXCHANGE')){this.file.vote=null;return true;}return false;}
  private doTakeover(target:number){
    const p=this.file.players[target];assert(p&&!p.bot,'already bot');
    if(p.token)this.file.kicked=[...(this.file.kicked??[]).filter(t=>t!==p.token),p.token].slice(-40);
    p.bot=true;p.token='bot:'+randomBytes(16).toString('hex');
    this.connections.delete(p.id);this.file.vote=null;this.file.hostId=this.hostId();
  }
  afk(token:string,action:{type:'TAKEOVER';seat:number}|{type:'VOTE_KICK';seat:number}|{type:'VOTE_NO'},now=Date.now()){
    return this.mutate(()=>{
      const p=this.player(token);const seat=this.file.players.indexOf(p);
      assert(this.file.phase==='PLAY'||this.file.phase==='EXCHANGE','not in game');
      this.pruneVote(now);
      if(action.type==='TAKEOVER'){
        assert(p.id===this.hostId(),'host only');
        assert(Number.isInteger(action.seat)&&action.seat>=0&&action.seat<this.file.players.length&&action.seat!==seat,'bad seat');
        this.doTakeover(action.seat);
      }else if(action.type==='VOTE_KICK'){
        assert(Number.isInteger(action.seat)&&action.seat>=0&&action.seat<this.file.players.length&&action.seat!==seat,'bad seat');
        assert(!this.file.players[action.seat]?.bot,'cannot vote bot');
        const cur=this.file.vote;assert(!cur||cur.target===action.seat,'vote busy');
        if(!cur){
          const need=this.voteNeed(action.seat);
          if(need<=1)this.doTakeover(action.seat);
          else this.file.vote={target:action.seat,by:seat,yes:[seat],need,expiresAt:now+VOTE_MS};
        }else{
          if(!cur.yes.includes(seat))cur.yes.push(seat);
          if(cur.yes.length>=cur.need)this.doTakeover(action.seat);
        }
      }else{
        const cur=this.file.vote;
        if(cur){
          if(cur.target===seat||cur.by===seat)this.file.vote=null;
          else{cur.yes=cur.yes.filter(s=>s!==seat);if(!cur.yes.length)this.file.vote=null;}
        }
      }
      this.file.version++;
    });
  }
  save(){this.file.updatedAt=Date.now();mkdirSync(this.directory,{recursive:true});const path=join(this.directory,this.file.code+'.json');writeFileSync(path+'.tmp',JSON.stringify(this.file),{mode:0o600});renameSync(path+'.tmp',path);}
  private mutate<T>(fn:()=>T):T{const old=structuredClone(this.file);try{const x=fn();this.save();return x}catch(error){this.file=old;throw error}}
  claim(name:string){return this.mutate(()=>{
    assert(this.file.phase==='LOBBY'&&this.file.roundId===0,'cannot claim seat during series');
    assert(this.file.players.length<4,'room full');const clean=cutName(String(name), 16);assert(clean,'name required');
    const p:Player={id:randomUUID(),token:randomBytes(24).toString('base64url'),name:clean,ready:false};
    this.file.players.push(p);this.file.hostId??=p.id;this.file.version++;
    return {token:p.token,playerId:p.id,seat:this.file.players.length-1};
  })}
  addBot(token:string){return this.mutate(()=>{
    const host=this.player(token);assert(host.id===this.file.hostId,'host only');
    assert(this.file.phase==='LOBBY'&&this.file.roundId===0,'bots can only join before first round');
    assert(this.file.players.length<4,'room full');
    const used=new Set(this.file.players.map(p=>p.name));let number=1;while(used.has('人机'+number))number++;
    this.file.players.push({id:randomUUID(),token:randomBytes(24).toString('base64url'),name:'人机'+number,ready:true,bot:true});
    this.file.version++;
  })}
  kick(token:string,targetId:string){return this.mutate(()=>{
    const host=this.player(token);assert(host.id===this.file.hostId,'host only');
    assert(this.file.phase==='LOBBY'&&this.file.roundId===0,'kick only before first round');
    assert(targetId!==host.id,'host cannot kick self');
    const target=this.file.players.find(p=>p.id===targetId);assert(target,'player not found');
    this.file.players=this.file.players.filter(p=>p.id!==targetId);
    this.file.version++;
    return target.id;
  })}
  configure(token:string,patch:Partial<Options>){return this.mutate(()=>{
    const p=this.player(token);assert(p.id===this.file.hostId,'host only');
    assert(this.file.phase==='LOBBY'&&this.file.roundId===0,'rules locked for series');
    const o={...this.file.options,...patch};
    assert(['CONTAINS_D3','OWNER_ANY'].includes(o.firstLead)&&['FINAL','BASE'].includes(o.soloScoreBasis)&&typeof o.advanceExchange==='boolean'&&[0,15,30,45,60].includes(o.turnSeconds)&&[30,45,60].includes(o.returnSeconds),'unsupported rules');
    this.file.options=o;this.file.version++;
  })}
  ready(token:string,ready:boolean,actionId:string){return this.mutate(()=>{
    const p=this.player(token);assert(!p.bot,'bot actions are server only');
    assert(typeof ready==='boolean'&&typeof actionId==='string'&&actionId.length>0,'bad ready action');
    const key=`${this.file.code}|${this.file.seriesId}|${p.id}|ready|${actionId}`;
    const digest=JSON.stringify({ready});
    const prior=this.file.receipts[key];
    if(prior){assert(prior.digest===digest,'action ID conflict');return}
    assert(this.file.phase==='LOBBY'||this.file.phase==='RESULT','not ready phase');
    p.ready=ready;this.file.version++;
    if(this.file.players.length===4&&this.file.players.every(p=>p.ready))this.startNext();
    this.file.receipts[key]={digest,version:this.file.version};
  })}
  leavePermanent(token:string){return this.mutate(()=>{
    const p=this.player(token);
    if(this.file.phase==='PLAY'){
      this.connections.set(p.id,0);this.protectDisconnectedTurn(p.id);
      return {seatLocked:true};
    }
    if(this.file.phase==='RESULT'&&this.file.round?.result)this.file.history.push({roundId:this.file.roundId,options:{...this.file.options},result:this.file.round.result,finishedOrder:[...this.file.round.finishedOrder]});
    this.file.players=this.file.players.filter(x=>x.id!==p.id);
    if(!this.file.players.some(x=>!x.bot))this.file.players=[];
    this.file.hostId=this.file.players.find(x=>!x.bot)?.id??null;
    this.file.players.forEach(x=>x.ready=!!x.bot);
    this.file.phase='LOBBY';this.file.round=null;this.file.exchange=null;this.file.nextPlan=null;this.file.exchangeLogs=[];
    this.file.deadline=null;this.file.roundId=0;this.file.seriesId=randomUUID();this.file.receipts={};
    this.file.version++;
    return {seatLocked:false};
  })}
  private startNext(){
    if(this.file.phase==='RESULT'&&this.file.round?.result)this.file.history.push({roundId:this.file.roundId,options:{...this.file.options},result:this.file.round.result,finishedOrder:[...this.file.round.finishedOrder]});
    this.file.roundId++;this.file.players.forEach(p=>p.ready=false);
    this.file.vote=null;
    this.file.round=null;this.file.exchange=null;this.file.exchangeLogs=[];
    const dealt=shuffleDeal();
    if(this.file.nextPlan&&this.file.options.advanceExchange){
      this.file.exchange=startExchange(dealt,this.file.nextPlan);
      this.file.phase='EXCHANGE';this.prepareDraw();
    }else{this.file.round=startRound(dealt,this.file.options);this.file.phase='PLAY';this.setDeadline()}
    this.file.nextPlan=null;this.file.version++;
  }
  private afterExchangeStep(){
    const e=this.file.exchange!;
    if(e.phase==='DRAW_PENDING'){this.prepareDraw();return}
    this.file.deadline=Date.now()+this.file.options.returnSeconds*1000;
  }
  private prepareDraw(){
    const e=this.file.exchange!;const pair=e.plan[e.transactionIndex];const pool=[...e.hands[pair.loser]];
    for(let i=pool.length-1;i>0;i--){const j=randomInt(i+1);[pool[i],pool[j]]=[pool[j],pool[i]]}
    this.file.exchange=prepareFaceDownPool(e,pool);
    this.file.deadline=Date.now()+30_000;
  }
  private setDeadline(){
    if(this.file.options.turnSeconds){this.file.deadline=Date.now()+this.file.options.turnSeconds*1000;return}
    const actor=this.file.round?.currentActor;
    const id=actor===null||actor===undefined?null:this.file.players[actor]?.id;
    this.file.deadline=id&&(this.connections.get(id)??0)===0?Date.now()+45000:null;
  }
  protectDisconnectedTurn(playerId:string){
    const actor=this.file.round?.currentActor;
    if(this.file.phase!=='PLAY'||actor===null||actor===undefined||this.file.players[actor]?.id!==playerId||(this.connections.get(playerId)??0)>0)return;
    const fallback=Date.now()+45000;
    if(this.file.deadline===null||fallback<this.file.deadline){this.file.deadline=fallback;this.save()}
  }
  act(token:string,req:GameRequest){return this.mutate(()=>{
    const seat=this.seat(token);const p=this.file.players[seat];
    assert(req&&Number.isInteger(req.roundId)&&req.roundId===this.file.roundId,'stale round');
    assert(typeof req.actionId==='string'&&req.actionId.length>=1&&req.actionId.length<=100,'invalid action ID');
    const key=`${this.file.code}|${this.file.seriesId}|${req.roundId}|${p.id}|${req.actionId}`;
    const digest=canonical(req),prior=this.file.receipts[key];
    if(prior){assert(prior.digest===digest,'action ID conflict');return {applied:true,version:prior.version,replayed:true};}
    assert(req.expectedVersion===this.file.version,'stale version');
    if(this.file.phase==='PLAY'){
      const state=this.file.round!;assert(req.turnId===state.turnId,'stale turn');
      assert(req.action.kind==='PLAY'||req.action.kind==='PASS','wrong action for phase');
      this.file.round=applyAction(state,req.action.kind==='PLAY'?{kind:'PLAY',actor:seat,cards:req.action.cards}:{kind:'PASS',actor:seat});
      if(this.file.round.phase==='RESULT'){
        this.file.phase='RESULT';this.file.deadline=null;this.file.players.forEach(x=>{if(x.bot)x.ready=true});
        const result=this.file.round.result!;
        const shaved=result.winningTeam==='BLACK_A'?result.shavedPenalty[1]:result.shavedPenalty[0];
        this.file.nextPlan=this.file.options.advanceExchange?createExchangePlan(result.winnerIds,result.loserIds,shaved):null;
      }else this.setDeadline();
    }else if(this.file.phase==='EXCHANGE'){
      const e=this.file.exchange!;const pair=e.plan[e.transactionIndex];
      assert(seat===pair.winner&&req.transactionIndex===e.transactionIndex,'wrong exchange action');
      if(req.action.kind==='DRAW'){
        assert(e.phase==='DRAW_PENDING','not waiting for draw');
        assert(Array.isArray(req.action.indices),'invalid draw indices');
        this.file.exchange=drawByIndices(e,req.action.indices);
        this.file.exchangeLogs=[...(this.file.exchange.logs??[])];
        this.afterExchangeStep();
      }else if(req.action.kind==='RETURN'){
        assert(e.phase==='RETURN_PENDING','not waiting for return');
        this.file.exchange=returnCards(e,req.action.cards);
        this.file.exchangeLogs=[...(this.file.exchange.logs??[])];
        if(this.file.exchange.phase==='COMPLETE'){
          this.file.round=startRound(this.file.exchange.hands,this.file.options);
          this.file.exchange=null;this.file.phase='PLAY';this.setDeadline();
        }else this.afterExchangeStep();
      }else throw new Error('wrong exchange action');
    }else throw new Error('wrong phase');
    this.file.version++;
    const receipt={applied:true,version:this.file.version,replayed:false};
    this.file.receipts[key]={digest,version:this.file.version};
    return receipt;
  })}
  tick(now=Date.now()){
    if(this.file.vote&&now>=this.file.vote.expiresAt){return this.mutate(()=>{this.file.vote=null;this.file.version++;return true;});}
    const botTurn=this.file.phase==='PLAY'&&this.file.round?.currentActor!==null&&!!this.file.players[this.file.round!.currentActor!]?.bot;
    const pair=this.file.phase==='EXCHANGE'?this.file.exchange?.plan[this.file.exchange.transactionIndex]:null;
    const botExchange=!!pair&&!!this.file.players[pair.winner]?.bot;
    if(!botTurn&&!botExchange&&(this.file.deadline===null||now<this.file.deadline))return false;
    return this.mutate(()=>{
      if(this.file.phase==='PLAY'){
        const s=this.file.round!,actor=s.currentActor!;
        const pick=botTurn?chooseBotAction(s,actor,s.rules):null;
        const leadCard=timeoutLeadCard(s.hands[actor],s.firstLeadPending&&s.options.firstLead==='CONTAINS_D3');
        const action=botTurn?(pick?{kind:'PLAY' as const,actor,cards:pick}:s.lastPlay?{kind:'PASS' as const,actor}:{kind:'PLAY' as const,actor,cards:[leadCard]}):s.lastPlay?{kind:'PASS' as const,actor}:{kind:'PLAY' as const,actor,cards:[leadCard]};
        this.file.round=applyAction(s,action);
        if(this.file.round.phase==='RESULT'){
          this.file.phase='RESULT';const result=this.file.round.result!;
          const shaved=result.winningTeam==='BLACK_A'?result.shavedPenalty[1]:result.shavedPenalty[0];
          this.file.nextPlan=this.file.options.advanceExchange?createExchangePlan(result.winnerIds,result.loserIds,shaved):null;
          this.file.deadline=null;this.file.players.forEach(x=>{if(x.bot)x.ready=true});
        }else this.setDeadline();
      }else if(this.file.phase==='EXCHANGE'){
        const e=this.file.exchange!;const currentPair=e.plan[e.transactionIndex];
        if(e.phase==='DRAW_PENDING'){
          const poolLen=e.faceDownPool?.length??e.hands[currentPair.loser].length;
          const all=Array.from({length:poolLen},(_,i)=>i);
          for(let i=all.length-1;i>0;i--){const j=randomInt(i+1);[all[i],all[j]]=[all[j],all[i]]}
          this.file.exchange=drawByIndices(e,all.slice(0,currentPair.count));
          this.file.exchangeLogs=[...(this.file.exchange.logs??[])];
          this.afterExchangeStep();
        }else{
          this.file.exchange=returnCards(e,deterministicAutoReturn(e));
          this.file.exchangeLogs=[...(this.file.exchange.logs??[])];
          if(this.file.exchange.phase==='COMPLETE'){
            this.file.round=startRound(this.file.exchange.hands,this.file.options);this.file.exchange=null;this.file.phase='PLAY';this.setDeadline();
          }else this.afterExchangeStep();
        }
      }else{this.file.deadline=null;return false}
      this.file.version++;return true;
    });
  }
  snapshot(token:string|null,now=Date.now()){
    const p=token?this.file.players.find(x=>x.token===token):null;const seat=p?this.file.players.indexOf(p):null;
    const kicked=!p&&this.isKicked(token);
    const vote=this.file.vote&&now<this.file.vote.expiresAt&&(this.file.phase==='PLAY'||this.file.phase==='EXCHANGE')?this.file.vote:null;
    return {code:this.file.code,seriesId:this.file.seriesId,roundId:this.file.roundId,version:this.file.version,phase:this.file.phase,
      self:kicked?null:seat,hostId:this.hostId(),players:this.file.players.map((x,i)=>({id:x.id,name:x.name,seat:i,ready:x.ready,online:!!x.bot||(this.connections.get(x.id)??0)>0,bot:!!x.bot})),
      options:{...this.file.options},deadline:this.file.deadline,serverNow:now,
      round:kicked?null:(this.file.round?viewRound(this.file.round,seat):null),exchange:kicked?null:(this.file.exchange?viewExchange(this.file.exchange,seat):null),
      exchangeLogs:kicked?[]:viewExchangeLogs(this.file.exchangeLogs??[],seat),
      history:this.file.history??[],
      vote:kicked?null:vote,
      ...(kicked?{kicked:true}:{})};
  }
}

export const BA_EVENTS={create:'ba:create',join:'ba:join',claim:'ba:claim',ready:'ba:ready',configure:'ba:configure',addBot:'ba:add-bot',kick:'ba:kick',action:'ba:action',afk:'ba:afk',leave:'ba:leave',update:'ba:update',kicked:'ba:kicked'} as const;
export function attachBlackA510K(io:Server,directory:string,opts:{maxRooms:number;idleMs:number}){
  mkdirSync(directory,{recursive:true});const rooms=new Map<string,BARoom>();
  for(const name of readdirSync(directory)){
    if(!/^[A-Z2-9]{4}\.json$/.test(name))continue;
    try{const file=JSON.parse(readFileSync(join(directory,name),'utf8')) as BAFile;
      assert(file.schema===1&&file.game==='black-a-510k'&&file.code+'.json'===name&&file.players.length<=4,'bad save');
      file.history??=[];
      rooms.set(file.code,new BARoom(file,directory));
    }catch{console.warn('black A room recovery failed',name)}
  }
  const channel=(code:string)=>'ba:'+code;
  const lifecycle = tokenRoomLifecycle(io, "ba", rooms, directory, channel, { hostId: (r) => r.hostId() });
  const broadcast=(r:BARoom)=>{lifecycle.refresh(r);for(const id of io.sockets.adapter.rooms.get(channel(r.file.code))??[]){const s=io.sockets.sockets.get(id);if(s)s.emit(BA_EVENTS.update,r.snapshot(s.data.baToken??null));}};
  const timer=setInterval(()=>{for(const r of rooms.values()){try{if(r.tick())broadcast(r)}catch(e){console.warn('black A room timer failed',r.file.code,e instanceof Error?e.message:'error')}}},250);timer.unref();
  // 仅清到期的候场/结束房；不能因短暂掉线或派对停留在规则页而丢桌。
  const detached = new WeakMap<BARoom, number>();
  const prune = () => {
    const now = Date.now();
    if (!Number.isFinite(opts.idleMs) || opts.idleMs <= 0) return;
    for (const [code, room] of rooms) {
      if (room.file.phase === 'PLAY' || room.file.phase === 'EXCHANGE') continue;
      const last = Math.max(room.file.updatedAt, detached.get(room) ?? 0);
      if (!Number.isFinite(last) || now - last < opts.idleMs) continue;
      if (io.sockets.adapter.rooms.get(channel(code))?.size || partyOwnsRoom(io, "ba", code)) continue;
      try {
        rmSync(join(directory, code + ".json"), { force: true });
        rooms.delete(code);
      } catch { console.warn("双黑A：清理过期房间失败", code); }
    }
  };
  const cleanup = setInterval(prune, 60_000);
  cleanup.unref();
  const close = () => { clearInterval(timer); clearInterval(cleanup); };
  onEngineClose(io, close);
  io.on('connection',(socket:Socket)=>{
    const leave=()=>{const r=socket.data.baRoom as BARoom|undefined;if(r){const token=socket.data.baToken as string|undefined;const p=r.file.players.find(p=>p.token===token);if(p){r.connections.set(p.id,Math.max(0,(r.connections.get(p.id)??1)-1));r.protectDisconnectedTurn(p.id)}socket.leave(channel(r.file.code));detached.set(r,Date.now());broadcast(r)}socket.data.baRoom=undefined;socket.data.baToken=undefined};
    const attach=(r:BARoom,token?:string)=>{leave();socket.data.baRoom=r;socket.data.baToken=token;const p=r.file.players.find(p=>p.token===token);if(p)r.connections.set(p.id,(r.connections.get(p.id)??0)+1);socket.join(channel(r.file.code))};
    const handle=(event:string,fn:(req:any)=>object)=>socket.on(event,(req:any,ack:any)=>{if(typeof ack!=='function')return;try{ack({ok:true,...fn(req??{})})}catch(e){ack({ok:false,error:e instanceof Error?e.message:'action failed'})}});
    const find=(code:unknown)=>{const r=typeof code==='string'?rooms.get(code.toUpperCase()):undefined;assert(r,'room not found');return r};
    handle(BA_EVENTS.create,()=>{
      if (rooms.size >= opts.maxRooms) prune();
      assert(rooms.size < opts.maxRooms, '房间已满，请稍后再试');
      let code='';do{code=Array.from({length:4},()=> 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomInt(32)]).join('')}while(rooms.has(code));const r=BARoom.create(code,directory);r.save();rooms.set(code,r);return {code}});
    lifecycle.attach(socket, broadcast);
    handle(BA_EVENTS.join,req=>{const r=find(req.code);const token=typeof req.token==='string'&&r.file.players.some(p=>p.token===req.token)?req.token:undefined;const raw=typeof req.token==='string'?req.token:undefined;const isK=!token&&r.isKicked(raw);attach(r,isK?raw:token);broadcast(r);return {snapshot:r.snapshot((isK?raw:token)??null),replaced:!!req.token&&!token&&!isK}});
    handle(BA_EVENTS.claim, req => {
      const room = find(req.code);
      const name = cutName(String(req.name ?? ""), 16);
      if (lifecycle.forRoom(room).request(name, socket)) return { pending: true };
      const claim = room.claim(name);
      attach(room, claim.token);
      broadcast(room);
      return { ...claim, snapshot: room.snapshot(claim.token) };
    });
    const authenticated=(req:any)=>{const r=find(req.code);assert(socket.data.baRoom===r&&socket.data.baToken===req.token&&r.file.players.some(p=>p.token===req.token),'reconnect required');return r};
    handle(BA_EVENTS.ready,req=>{const r=authenticated(req);r.ready(req.token,req.ready,req.actionId);broadcast(r);return {snapshot:r.snapshot(req.token)}});
    handle(BA_EVENTS.configure,req=>{const r=authenticated(req);r.configure(req.token,req.options);broadcast(r);return {snapshot:r.snapshot(req.token)}});
    handle(BA_EVENTS.addBot,req=>{const r=authenticated(req);r.addBot(req.token);broadcast(r);return {snapshot:r.snapshot(req.token)}});
    handle(BA_EVENTS.kick,req=>{const r=authenticated(req);const targetId=r.kick(req.token,req.playerId);r.connections.delete(targetId);for(const id of io.sockets.adapter.rooms.get(channel(r.file.code))??[]){const peer=io.sockets.sockets.get(id);if(peer?.data.baToken&&peer.data.baToken!==req.token&&!r.file.players.some(p=>p.token===peer.data.baToken)){peer.data.baToken=undefined;peer.data.baRoom=undefined;peer.leave(channel(r.file.code));peer.emit(BA_EVENTS.kicked,{code:r.file.code})}}broadcast(r);return {snapshot:r.snapshot(req.token),targetId}});
    handle(BA_EVENTS.leave,req=>{const r=authenticated(req);const result=r.leavePermanent(req.token);attach(r);broadcast(r);return {result,snapshot:r.snapshot(null)}});
    handle(BA_EVENTS.action,req=>{const r=authenticated(req);const result=r.act(req.token,req);broadcast(r);return {...result,snapshot:r.snapshot(req.token)}});
    handle(BA_EVENTS.afk,req=>{const r=authenticated(req);r.afk(req.token,req.action);broadcast(r);return {snapshot:r.snapshot(req.token)}});
    socket.on('disconnect',leave);
  });
  return {rooms,close};
}
