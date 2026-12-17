import {useState,useEffect,useRef,useMemo,type ReactNode,type CSSProperties} from "react";
import {io,type Socket} from "socket.io-client";
import {compare,count,equal,grid,ingredients,preview,score,upgrades,type Ingredient,type Upgrade,type Count,type Order} from "../../../../packages/coffee/src/engine.ts";
import type {CrAction,CrSnapshot} from "../../../../packages/coffee/src/protocol.ts";
import type {Ack} from "../../../../packages/shared/src/protocol.ts";
import {TokenRoomLifecycle,bindTokenReclaim} from "../TokenRoomLifecycle.tsx";
import {roomSyncGuard} from "../room-sync-guard.ts";
import "./coffee.css";
import "./cafe-art.css";
import "./mini-counter.css";
import "./service-bar.css";
import "./storybook.css";
import "./app-shell.css";
import {CakeHand,CakeDiscard,TilePicker,CakeSettings,CakeGlyph,cakePayment,payText,payOptions,UpgradePay,cakeImprove,cakeRules} from "./cake-ui.tsx";
import "./polish.css";
import {playCounterSound,type CounterSound} from "./counter-sound.ts";
import {MiniIngredient,ApronPiece,DrinkProof,CounterMachine,VesselProof,CounterLantern,LayeredCup} from "./mini-counter-art.tsx";

const timeout="请求超时，请稍后重试。";
const validCode=(s:string)=>/^[A-Z0-9]{4,8}$/.test(s);
const seatKey=(c:string)=>"cr-seat-"+c;
function read(k:string){try{return localStorage.getItem(k)??"";}catch{return "";}}
function write(k:string,v:string){try{if(v)localStorage.setItem(k,v);else localStorage.removeItem(k);}catch{}}
const seatCookie=(code:string)=>"zl_s_"+seatKey(code).replace(/[^A-Za-z0-9]/g,"_");
function readSeat(code:string){
  const saved=read(seatKey(code));if(saved)return saved;
  try{
    const prefix=seatCookie(code)+"=";
    const cookie=document.cookie.split(";").map(value=>value.trim()).find(value=>value.startsWith(prefix));
    return cookie?decodeURIComponent(cookie.slice(prefix.length)):"";
  }catch{return "";}
}
function writeSeat(code:string,token:string){
  write(seatKey(code),token);
  try{document.cookie=`${seatCookie(code)}=${encodeURIComponent(token)}; Path=/; Max-Age=${token?86400:0}; SameSite=Lax${location.protocol==="https:"?"; Secure":""}`;}catch{}
}
function request<T extends object>(s:Socket,event:string,data:object):Promise<Ack<T>> {
  return new Promise(resolve=>s.timeout(6500).emit(event,data,(err:unknown,result?:Ack<T>)=>resolve(!err&&result?result:{ok:false,error:timeout})));
}
const newSocket=()=>io({transports:["websocket","polling"]});
const route=(code:string)=>"/?game=cr&room="+encodeURIComponent(code);
const creations=new Map<string,Promise<Ack<{code:string}>>>();
let memoryIntent="";
const directKey="cr-create-intent";
const validNonce=(nonce:string)=>/^[a-f0-9]{32}$/.test(nonce);
const launchCookie="zl_cr_launches";
type LaunchEntry={nonce:string;code:string;expiry:number};
function launchHistory():LaunchEntry[]{
  try{
    const raw=document.cookie.split(";").map(v=>v.trim()).find(v=>v.startsWith(launchCookie+"="));
    const entries:unknown=raw?JSON.parse(decodeURIComponent(raw.slice(launchCookie.length+1))):[];
    return Array.isArray(entries)?entries.filter((e):e is LaunchEntry=>e&&typeof e.nonce==="string"&&validNonce(e.nonce)&&typeof e.code==="string"&&validCode(e.code)&&typeof e.expiry==="number"&&e.expiry>Date.now()):[];
  }catch{return [];}
}
function rememberLaunch(nonce:string,code:string){
  const expiry=Date.now()+43200000;
  const entries=[{nonce,code,expiry},...launchHistory().filter(e=>e.nonce!==nonce)].slice(0,8);
  try{document.cookie=`${launchCookie}=${encodeURIComponent(JSON.stringify(entries))}; Path=/; Max-Age=43200; SameSite=Lax${location.protocol==="https:"?"; Secure":""}`;}catch{}
}
function createRoom(launchNonce:string){
  const resolved=launchNonce&&launchHistory().find(e=>e.nonce===launchNonce)?.code;
  if(resolved)return Promise.resolve({ok:true,code:resolved} as const);
  if(!launchNonce){
    try{memoryIntent ||= sessionStorage.getItem(directKey)??"";}catch{}
    if(!validNonce(memoryIntent))memoryIntent=Array.from(crypto.getRandomValues(new Uint8Array(16)), byte=>byte.toString(16).padStart(2,"0")).join("");
    try{sessionStorage.setItem(directKey,memoryIntent);}catch{}
  }
  const requestId=launchNonce||memoryIntent;
  const pending=creations.get(requestId);
  if(pending)return pending;
  const s=newSocket();
  const p=request<{code:string}>(s,"cr:create",{requestId}).finally(()=>{creations.delete(requestId);s.disconnect();});
  creations.set(requestId,p);
  return p;
}
function useRoom(code:string,partyToken?:string){
  const [snap,setSnap]=useState<CrSnapshot|null>(null),[synced,setSynced]=useState(false),[error,setError]=useState(""),[recentService,setRecentService]=useState("");
  const sref=useRef<Socket|null>(null), latest=useRef<CrSnapshot|null>(null),offset=useRef(0),syncRef=useRef<()=>Promise<void>>(async()=>{}),tokenRef=useRef("");
  useEffect(()=>{
    const s=newSocket();sref.current=s;latest.current=null;setSnap(null);setSynced(false);setError("");
    tokenRef.current=partyToken??readSeat(code);
    let active=true, generation=0, watchingLive=false;
    let joining:Promise<void>|null=null;
    const accept=(n:CrSnapshot,live=false)=>{
      const old=latest.current;
      if(!active||n.code!==code||(old&&n.version<old.version))return;
      const r=n.view?.turnReport;
      if(live&&watchingLive&&r?.served&&r.dispatch.length&&old?.match===n.match&&old.view?.phase==="order"&&old.view.turn===r.source&&old.view.round===r.round){
        setRecentService(serviceId(n.match,r));
      }
      latest.current=n;setSnap(n);
    };
    const onUpdate=(n:CrSnapshot)=>accept(n,true);
    const resetService=()=>{watchingLive=false;setRecentService("");};
    const sync=()=>{
      if(!s.connected||!active)return Promise.resolve();
      if(joining)return joining;
      const epoch=++generation;
      const attempt=async()=>{
        const go=()=>request<{snapshot:CrSnapshot;replaced?:boolean}>(s,"cr:join",{code,token:tokenRef.current||undefined});
        let r=await go();
        if(active&&epoch===generation&&s.connected&&!r.ok&&r.error===timeout)r=await go();
        if(!active||epoch!==generation||!s.connected)return;
        if(!r.ok){setError(r.error);return;}
        if(r.replaced&&!partyToken){writeSeat(code,"");tokenRef.current="";}
        accept(r.snapshot);watchingLive=true;setSynced(true);setError(r.replaced?"座位已在其他设备登录。":"");
      };
      joining=attempt().finally(()=>{if(epoch===generation)joining=null;});
      return joining;
    };
    syncRef.current=sync;
    const connected=()=>{void sync();}, disconnected=()=>{generation++;joining=null;resetService();setSynced(false);};
    const repair=()=>{if(document.visibilityState==="visible")void sync();};
    s.on("connect",connected);s.on("disconnect",disconnected);s.on("cr:update",onUpdate);
    const guard=roomSyncGuard(s,"cr",()=>code,()=>latest.current?.version,sync);
    const unbind=bindTokenReclaim(s,"cr",()=>code,fresh=>{
      if(partyToken)return;
      tokenRef.current=fresh;writeSeat(code,fresh);
      generation++;joining=null;resetService();setSynced(false);setError("");void sync();
    },setError,()=>{
      if(partyToken)return;
      tokenRef.current="";writeSeat(code,"");
      latest.current=null;setSnap(null);generation++;joining=null;resetService();setSynced(false);void sync();
    });
    window.addEventListener("online",repair);document.addEventListener("visibilitychange",repair);
    const reconcile=window.setInterval(()=>{if(s.connected&&!latest.current)void sync();},12000);
    if(s.connected)connected();
    return ()=>{active=false;generation++;guard();unbind();window.clearInterval(reconcile);s.off("connect",connected);s.off("disconnect",disconnected);s.off("cr:update",onUpdate);s.disconnect();sref.current=null;window.removeEventListener("online",repair);document.removeEventListener("visibilitychange",repair);};
  },[code,partyToken]);
  async function claim(name:string) {
    const s=sref.current;if(!s?.connected)return "等待网络恢复。";
    const r=await request<{token?:string;pending?:boolean}>(s,"cr:claim",{code,name});
    if(!r.ok)return r.error;
    if(r.pending)return "正在等待房主确认回座。";
    if(!r.token)return "未能确认座位。";
    tokenRef.current=r.token;writeSeat(code,r.token);write("zl:nickname",name);
    await syncRef.current();
    if(!latest.current?.mySeat)await syncRef.current();
    return latest.current?.mySeat?null:"未确认座位，请重试。";
  }
  async function act(action:CrAction){
    const socket=sref.current;
    if(!socket?.connected||!synced)return "等待恢复原座位。";
    const r=await request(socket,"cr:act",{code,token:tokenRef.current,version:latest.current?.version,action});
    if(r.ok)return null;
    if(r.error===timeout&&socket.connected){await syncRef.current();return "连接延迟，桌面已重新同步。请确认当前步骤。";}
    return r.error;
  }
  return {snap,synced,error,claim,act,recentService,socket:sref.current,now:()=>Date.now()+offset.current, retry:()=>syncRef.current()};
}
const names:Record<Ingredient,string>={coffee:"咖啡豆",milk:"牛奶",steam:"蒸汽",ice:"冰块",chocolate:"巧克力",caramel:"焦糖",tea:"茶叶",water:"水"};
const palette=["#bc685c","#4e8297","#619070","#bb8e45"];
const improve:Record<Upgrade,string>=cakeImprove;
const Glyph={
 back:<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/></svg>,
 rules:<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h10l4 4v12H5z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/><path d="M8.5 11h7M8.5 14.5h7M8.5 18h4" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>,
 sound:<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h4l5-4v13l-5-4H4z" fill="currentColor"/><path d="M16.5 9a4 4 0 010 6M19 6.5a7.5 7.5 0 010 11" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>,
 mute:<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h4l5-4v13l-5-4H4z" fill="currentColor"/><path d="M16.5 9.5l5 5m0-5l-5 5" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/></svg>,
};
function Icon({k}:{k:Ingredient}){return <MiniIngredient kind={k}/>;}
function Mark(){return <svg width="56" height="52" viewBox="0 0 56 52" aria-hidden="true"><path fill="#f8eed6" stroke="#4c5e48" strokeWidth="2" d="M10 26h30l-5 16H16zM40 28h4c8 0 6 10-6 10"/><path d="M13 45h28M20 21c-9-6 6-7 0-15m9 15c-9-6 6-7 0-15" fill="none" stroke="#538366" strokeWidth="2" strokeLinecap="round"/></svg>;}
const shortNames:Record<Ingredient,string>={coffee:"豆",milk:"奶",steam:"蒸汽",ice:"冰",chocolate:"巧克力",caramel:"焦糖",tea:"茶",water:"水"};
function Cup({bag,i,active,click,drop,ticket}:{bag:Count;i:number;active:boolean;click:()=>void;drop?:{key:number;k:Ingredient;total:number};ticket?:string}){
 const shown=ingredients.filter(k=>count(bag,k));
 return <button type="button" className="cr-cup" data-ticket-bound={!!ticket} aria-label={("杯 "+(i+1)+" · "+shown.map(k=>names[k]+count(bag,k)).join("、")+(ticket?" · "+ticket:""))} aria-pressed={active} onClick={click}>
 {ticket&&<small className="mc-cup-ticket" aria-hidden="true">{ticket}</small>}
 <span className="mc-cup-stage"><LayeredCup bag={bag} fresh={drop?{key:drop.key,k:drop.k}:undefined}/>{drop&&<span className="mc-piece-flight" key={drop.key} aria-hidden="true"><Icon k={drop.k}/></span>}</span><strong>杯 {i+1}</strong><small className="mc-cup-manifest" aria-hidden="true">{shown.length?shown.map(k=><span key={k}>{shortNames[k]}{count(bag,k)>1?"×"+count(bag,k):""}</span>):<span>空杯</span>}</small></button>;
}
const stepName={place:"选起始位置",route:"走格取料",pour:"把原料分进杯",order:"核对并出餐",discard:"弃蛋糕卡",finished:"今日账单"};
type RackWalk={match:number;round:number;seat:number;pawn:number;cells:number[]};
type ServiceEvent=NonNullable<NonNullable<CrSnapshot["view"]>["turnReport"]>;
const serviceId=(match:number,r:ServiceEvent)=>match+":"+r.round+":"+r.source;
function ServiceBar({players,turn,report,recent}:{players:CrSnapshot["players"];turn:number;report:ServiceEvent|undefined;recent:boolean}){
 const source=report?.source??turn;
 // Slots reflect public, authoritative round results. Animation is only from a live transition.
 return <section className="mc-service-bar" aria-label="传菜台">
  <header><b>传菜台</b>{report?<span>{players[source]?.name} {report.served?"完成 "+report.served+" 单":"本手未出单"}</span>:<span>等第一张出餐小票</span>}</header>
  <div className="mc-service-slots" aria-live="polite">{recent&&report?.dispatch.length?<svg className="mc-delivered-slips" viewBox="0 0 100 54" preserveAspectRatio="none" aria-hidden="true">
   {report.dispatch.map((d,i)=>{
    const slot=(d.seat-source+players.length)%players.length,x=(slot+.5)*100/players.length;
    return <g key={d.seat}><animateMotion dur=".42s" begin={i*.065+"s"} path={`M 6 7 Q ${x*.6} -8 ${x} 22`} fill="freeze"/><g><path d="M-2-3h4v8l-1-.8L0 5l-1-.8-1 .8z" fill="currentColor"/><path d="M-1-1h2m-2 2h2" stroke="#6c805d" strokeWidth=".4"/></g></g>;
   })}
  </svg>:null}{players.map((_,i)=>{
   const seat=(source+i)%players.length;
   const n=report?.dispatch.find(x=>x.seat===seat)?.count??0;
   const refill=report&&seat===source?report.refill:0;
   return <div className="mc-service-slot" key={players[seat].id} data-service-seat={seat} data-delivered={n||undefined} data-refilled={refill||undefined} data-live-slip={recent&&n>0||undefined}>
    <span className="mc-slot-hook" aria-hidden="true">{(n>0||refill>0)&&<svg viewBox="0 0 28 25"><path d="M6 3h16v17l-3-2-3 2-2-2-2 2-2-2-4 2z" fill="#f4ecd1" stroke="#927554"/><path d="M9 7h10M9 11h10m-10 4h6" stroke="#62806b" strokeWidth="1.2"/></svg>}</span>
    <strong>{players[seat].name}</strong><small>{n?"收到 "+n+" 单":refill?"自己补 "+refill+" 单":seat===turn?"当值":report?.served?"未接新单":"待命"}</small>
   </div>;
  })}</div>
 </section>;
}
function Table({s,me,go,busy,walk,sound,receipt,recentService}:{s:CrSnapshot;me:number;go:(a:CrAction)=>void;busy:boolean;walk:RackWalk|null;sound:(kind:CounterSound)=>void;receipt:string;recentService:string}){
 const marching=s.view?.phase==="pour"&&walk?.match===s.match&&s.view.round===walk.round&&s.view.turn===walk.seat&&s.view.seats[walk.seat]?.pawns[walk.pawn]===walk.cells.at(-1)?walk:null;

 const [peek,setPeek]=useState<number|null>(null);
 const game=s.view!, p=game.seats[me], live=me===game.turn&&game.phase!=="finished", [pawn,setPawn]=useState(0),[path,setPath]=useState<number[]>([]),[cup,setCup]=useState(0),[plan,setPlan]=useState<Count[]>([{},{},{}]),[emptied,setEmptied]=useState([false,false,false]),[selections,setSelections]=useState<(number|null)[]>([null,null,null]),[full,setFull]=useState(false),[hint,setHint]=useState(""),[ticketNotice,setTicketNotice]=useState<{id:number;text:string}|null>(null),[drop,setDrop]=useState<{key:number;k:Ingredient;total:number;i:number}|null>(null),[payFor,setPayFor]=useState<Upgrade|null>(null),[store,setStore]=useState<Count>({}),[toStore,setToStore]=useState(false);
 // 帮手卡定住的店员本回合不能动：自动换成另一名。
 const pinned=game.cake?.fx.held;
 useEffect(()=>{if(pinned!==undefined&&pinned===pawn&&p?.pawns.length===2){setPawn(1-pinned);setPath([]);}},[pinned,pawn,p?.pawns.length]);
 const held=useMemo(()=>{try{return preview(game,pawn,path);}catch{return null;}},[game,pawn,path]);
 const done=game.phase==="finished", pour=game.phase==="pour", order=game.phase==="order";
 const stored=pour&&live?p?.storage??{}:{}, canStore=!!p?.upgrades.includes("storage")&&pour&&live, storeTotal=ingredients.reduce((n,k)=>n+count(store,k),0);
 const left={...game.tray};for(const k of ingredients)left[k]=count(left,k)+count(stored,k)-plan.reduce((n,b)=>n+count(b,k),0)-count(store,k);
 const cups=p?.cups.map((b,i)=>pour&&live?Object.fromEntries(ingredients.map(k=>[k,count(plan[i],k)+(emptied[i]?0:count(b,k))])):b)??[];
 const orderMatch=(o:Order,i=cup)=>!!p&&equal(o.needs,p.cups[i]);
 const next=(c:number)=>{if(!live||busy)return;if(game.phase==="place"){go({type:"PLACE",cell:c,cup});return;}try{preview(game,pawn,[...path,c]);setPath([...path,c]);setHint("");sound("tap");}catch(e){setHint((e as Error).message);}};
 const hold=(k:Ingredient)=>{
  if(!pour||!live||busy||count(left,k)<=0)return;
  if(toStore){if(storeTotal>=2){setHint("储物格最多 2 份");sound("reject");return;}setStore(b=>({...b,[k]:count(b,k)+1}));sound("tap");return;}
  sound(k==="water"?"water":"pour");
  setDrop(d=>({key:(d?.key??0)+1,k,i:cup,total:count(cups[cup],k)+1}));
  setPlan(prev=>prev.map((b,i)=>i===cup?{...b,[k]:count(b,k)+1}:b));
 };
 const matches=(o:Order)=>p?.cups.flatMap((_,i)=>orderMatch(o,i)?[i]:[])??[];
 const select=(o:Order)=>{
  if(!live||!order||busy)return;
  const possible=matches(o), target=possible.includes(cup)?cup:possible.length===1?possible[0]:undefined;
  if(target===undefined){
   const dif=ingredients.flatMap(k=>{const delta=count(o.needs,k)-count(p.cups[cup],k);return delta?[names[k]+(delta>0?" 缺 ":" 多 ")+Math.abs(delta)]:[];});
   setTicketNotice({id:o.uid,text:possible.length?"先选杯 "+possible.map(i=>i+1).join(" 或 "):"杯 "+(cup+1)+"："+dif.join("、")});sound("reject");return;
  }
  setCup(target);setHint("");setTicketNotice(null);sound("tap");
  setSelections(prev=>prev.map((n,i)=>i===target?n===o.uid?null:o.uid:n===o.uid?null:n));
 };
 if(done){
  const ordering=s.players.map((_,i)=>i).sort((a,b)=>compare(game.outcomes[a],game.outcomes[b])), winner=game.outcomes[ordering[0]];
  return <section className="cr-close mc-closing"><div className="mc-closing-wall"><CounterLantern/><CounterMachine/><div><small>咖啡吧台 · 收工</small><span>今日营业结束</span><h2>最后一杯，辛苦了。</h2></div></div><article className="mc-closing-bill"><h3>今日账单</h3><p>{game.closed==="deck"?"最后一批订单已经发完。":"有咖啡师积累了至少 5 张逾期订单。"}</p>{ordering.map(i=>{const rank=1+ordering.filter(j=>compare(game.outcomes[j],game.outcomes[i])<0).length;return <div className="cr-result" key={s.players[i].id} data-winner={compare(game.outcomes[i],winner)===0}><em className="cr-rank" style={{backgroundColor:palette[i]}}>{rank}</em><span><strong>{s.players[i].name}</strong>{compare(game.outcomes[i],winner)===0&&<small>胜出</small>}<small>完成 {game.seats[i].done.length} · 升级 {game.seats[i].upgrades.length} · 逾期 {game.seats[i].lost} · 冲刺币 {game.outcomes[i].rush}</small></span><b>{game.outcomes[i].score} 分</b></div>;})}<p>同分先比剩余完成单，再比冲刺币；仍相同则并列。</p></article><ServiceBar players={s.players} turn={game.turn} report={game.turnReport} recent={!!game.turnReport&&recentService===serviceId(s.match,game.turnReport)}/></section>;
 }
 const target=(p??game.seats[game.turn]);
 const r=game.turnReport;
 const dispatch=r?.dispatch.map(d=>s.players[d.seat].name+" 收到 "+d.count+" 单").join("、");
 const report=r&&[s.players[r.source].name+(r.served?"完成 "+r.served+" 单":"本手未出单"),dispatch,r.expired?"逾期 "+r.expired+" 单":"",r.refill?s.players[r.source].name+"自己补 "+r.refill+" 单":"",r.rescue?"大家都没小票，"+s.players[game.turn]?.name+"从牌堆补 "+r.rescue+" 单":""].filter(Boolean).join(" · ");
 const projected=report||game.last;
 const potential=live&&order&&p?p.cups.flatMap((b,i)=>p.orders.flat().flatMap(o=>equal(b,o.needs)?[{cup:i,id:o.uid,name:o.name}]:[])):[];
 const numSelected=selections.filter(id=>id!==null).length;
 const suggested=potential.length===1?potential[0]:undefined;
 const propose=()=>{
   if(numSelected){go({type:"SERVE",orders:selections});return;}
   if(suggested){go({type:"SERVE",orders:selections.map((_,i)=>i===suggested.cup?suggested.id:null)});return;}
   const choice=potential.find(x=>x.cup===cup)??potential[0];
   if(choice){setCup(choice.cup);setFull(true);setHint("已选杯 "+(choice.cup+1)+"：请从标色小票中确认。");requestAnimationFrame(()=>document.querySelector<HTMLButtonElement>('.cr-ticket[data-fits-active="true"]')?.focus());}
 };
 const arrival=marching?.cells.slice(1);
 const collectedTotal=ingredients.reduce((sum,k)=>sum+count(game.tray,k),0);
 // 蛋糕卡先拿到的原料，走完路线会并进托盘：预览里一起算上。
 const bonus=game.cake&&live?game.cake.fx.bonus:{};
 const routeTray=held?Object.fromEntries(ingredients.map(k=>[k,count(held.tray,k)+count(bonus,k)]).filter(([,n])=>n)) as Count:undefined;
 const tally=game.phase==="route"?routeTray:pour?left:null;
 const trayEl=p&&<div className="cr-tray" data-arrival={!!arrival&&collectedTotal>0} data-idle={!pour&&!(game.phase==="route"&&live)||undefined}><b>{pour&&!live?s.players[game.turn]?.name+" 的托盘":pour?(ingredients.some(k=>count(stored,k))?"托盘+储物":"托盘")+" · 点原料放到"+(toStore?"储物格":"杯 "+(cup+1)):game.phase==="route"?"本路预计收获":game.last}</b><div>{tally&&ingredients.filter(k=>count(tally,k)>0).map(k=><button type="button" key={k} disabled={!pour||busy||!live} aria-label={"加一份"+names[k]} onClick={()=>hold(k)}><span className="mc-tray-object"><Icon k={k}/></span><strong>×{count(tally,k)}</strong></button>)}{!tally||!ingredients.some(k=>tally&&count(tally,k)>0)?<small>{pour?"已分完，也可以撤销重分。":game.phase==="route"?"点亮的相邻格可走。":""}</small>:null}{canStore&&<button type="button" className="cr-store-box" aria-pressed={toStore} onClick={()=>{setToStore(!toStore);sound("tap");}}><b>储物 {storeTotal}/2</b>{storeTotal>0&&<span>{ingredients.flatMap(k=>count(store,k)?[names[k]+count(store,k)]:[]).join(" ")}</span>}</button>}{canStore&&storeTotal>0&&<button type="button" className="cr-store-clear" onClick={()=>setStore({})}>清空</button>}</div></div>;
 const tickets=[3,2,1,0].flatMap(i=>target.orders[i].map(o=>({i,o})));
 const pickedNames=selections.flatMap((id,i)=>id===null?[]:[{i,name:tickets.find(x=>x.o.uid===id)?.o.name??""}]);
 const orderButton=numSelected===1?"送出 杯"+(pickedNames[0].i+1)+" · "+pickedNames[0].name:numSelected?"送出 "+numSelected+" 杯":suggested?"送出 杯"+(suggested.cup+1)+" · "+suggested.name:"选要送的小票";
 const readyTicket=order&&live?tickets.find(x=>selections[cup]===x.o.uid)??tickets.find(x=>orderMatch(x.o))??tickets.find(x=>matches(x.o).length>0):undefined;
 const currentTicket=tickets.find(x=>x.o.uid===selections[cup]);
 const receiptLine=ingredients.flatMap(k=>tally&&count(tally,k)>0?[names[k]+(count(tally,k)>1?" ×"+count(tally,k):"")]:[]).join("、");
 const trayAction=game.phase==="route"&&live;
 const routeReason=!path.length?"先选路线":held?.blocked?"只能经过，不能停":receiptLine?"取 "+receiptLine:"确认走格 · 本路无取料";
 const urgentTicket=tickets.find(x=>x.i===3&&x.o.uid!==readyTicket?.o.uid);
 const priority=readyTicket?[readyTicket,...urgentTicket?[urgentTicket]:[]]:[];
 const ticketOrder=priority.length?[...priority,...tickets.filter(x=>!priority.includes(x))]:tickets;
 return <><section className="cr-status" aria-live="polite" style={{"--turn":palette[game.turn]} as CSSProperties}><div><small>{game.closed?"已打烊 · 本轮完成后结算":"第 "+game.round+" 轮 · "+game.remaining+" 张待派"}</small><h2>{live?"轮到你了":s.players[game.turn].name+" 的回合"}<span>{game.cake?.choose?.length?"自选升级":stepName[game.phase]}</span></h2></div><div className="mc-status-side">{game.cake&&me>=0&&<CakeHand game={game} me={me} live={live} busy={busy} go={go} tray={game.tray}/>}{receipt?<output className="mc-on-bar-receipt" role="status">{receipt}</output>:null}<em>{game.phase==="route"&&live?(path.length<3?3-path.length+" 步免费":"冲刺 "+(held?.cost??0)+" 枚"):""}</em></div></section>
 <div className="cr-table"><aside className="cr-guests"><div className="mc-machine-station"><CounterLantern/><CounterMachine/><span>咖啡吧台</span></div><h3>同桌咖啡师</h3>{s.players.map((x,i)=><div key={x.id} className={game.turn===i?"active":""} data-peek={peek===i||undefined} title={x.name} onClick={()=>setPeek(peek===i?null:i)}><i style={{backgroundColor:palette[i]}}/><strong>{x.name}</strong>{game.turn===i&&<b className="mc-current">当值</b>}<small>{x.online?"":"离线 · "}{score(game.seats[i])} 分{game.seats[i].lost?" · 逾期 "+game.seats[i].lost:""}{game.cake?" · 蛋糕卡 "+(game.seats[i].cakeCount??0):""}</small>{game.turnReport?.dispatch.some(d=>d.seat===i)&&<span key={game.turnReport.source+":"+game.turnReport.round} className="mc-delivery-slip" data-live={!!r&&recentService===serviceId(s.match,r)||undefined}>+{game.turnReport.dispatch.find(d=>d.seat===i)?.count} 新单</span>}{game.turnReport?.source===i&&game.turnReport.refill>0&&<span className="mc-delivery-slip self">自补 {game.turnReport.refill} 单</span>}</div>)}{p&&<section className="cr-upgrades" data-ready={p.done.length>=3||p.upgrades.length>0||(!!game.cake&&!!cakePayment(p,true))||undefined}><h3>吧台升级{!game.cake&&p.done.length<3?<small className="cr-upgrade-need">还差 {3-p.done.length} 单</small>:game.cake&&!cakePayment(p,true)?<small className="cr-upgrade-need">攒够再升</small>:null}</h3>{game.cake?(p.tiles?.length?p.tiles:game.cake.tiles.slice(0,game.cake.choose===null?undefined:0)).map(u=>{const pay=cakePayment(p,true);const can=live&&!busy&&game.phase==="route"&&!p.upgrades.includes(u)&&!game.locked&&!!pay;
  return <button key={u} data-owned={p.upgrades.includes(u)||undefined} disabled={!can} title={pay?"可用 "+payOptions(p).map(payText).join(" 或 "):"需要 3 张完成单，蛋糕卡可顶替"} onClick={()=>{const o=payOptions(p);if(o.length===1)go({type:"UPGRADE",pick:u,triples:o[0].triples,assorted:o[0].assorted});else if(o.length)setPayFor(u);}}>{improve[u]} <span>{p.upgrades.includes(u)?"已获得":"3 单"}</span></button>;})
  :upgrades.map(u=><button key={u} data-owned={p.upgrades.includes(u)||undefined} disabled={!live||busy||game.phase!=="route"||p.done.length<3||p.upgrades.includes(u)||game.locked} onClick={()=>go({type:"UPGRADE",pick:u})}>{improve[u]} <span>{p.upgrades.includes(u)?"已获得":"3 单"}</span></button>)}{payFor&&live&&<UpgradePay name={improve[payFor]} p={p} busy={busy} close={()=>setPayFor(null)} pay={x=>go({type:"UPGRADE",pick:payFor,triples:x.triples,assorted:x.assorted})}/>}{p.storage&&ingredients.some(k=>count(p.storage!,k))&&<small className="cr-store-note">储物：{ingredients.flatMap(k=>count(p.storage!,k)?[names[k]+count(p.storage!,k)]:[]).join("、")}</small>}</section>}</aside>
 <section className="cr-work"><div className="cr-boardtop"><b>共享原料台</b><small>{game.phase==="route"&&live&&p?.pawns.length===2?<>移动店员 {p.pawns.map((c,i)=><button key={i} aria-pressed={pawn===i} disabled={pinned===i} title={pinned===i?"本回合用来帮手，不能动":undefined} onClick={()=>{setPawn(i);setPath([]);}}>{i+1}</button>)}</>:p?("冲刺币 "+p.rush):""}</small></div><div className="cr-board" aria-label="共享原料台 4 × 4">{grid.map((k,c)=>{
 const step=path.map((v,i)=>v===c?i+1:0).filter(Boolean), pawnHere=game.seats.flatMap((pp,i)=>pp.pawns.map((n,a)=>n===c?{i,a}:null)).filter(Boolean)[0];
 let valid=false;if(live&&game.phase==="place")valid=!pawnHere;else if(live&&game.phase==="route"){try{preview(game,pawn,[...path,c]);valid=true;}catch{}}
 return <button type="button" key={c} data-ingredient={k} data-landing={game.phase==="route"&&path.at(-1)===c?(held?.blocked?"pass":"stop"):undefined} className={"cr-cell"+(valid?" available":"")+(step.length?" trail":"")} aria-label={names[k]+" · 第 "+(Math.floor(c/4)+1)+" 行第 "+(c%4+1)+" 列 · 余 "+count(game.supply,k)} disabled={busy||!valid} onClick={()=>next(c)}><VesselProof kind={k} empty={count(game.supply,k)===0}/><span className="mc-vessel-label">{names[k]}{count(game.supply,k)===0&&<small>已空</small>}</span>{pawnHere&&<span className={marching?.seat===pawnHere.i&&marching.pawn===pawnHere.a?"mc-arrive":"mc-still-figure"}><ApronPiece tone={palette[pawnHere.i]} number={game.seats.length===2?pawnHere.a+1:undefined}/>{pawnHere.i===game.turn&&<i className="mc-pawn-mark"/>}</span>}{step.length>0&&<b aria-label={(path.at(-1)===c?(held?.blocked?"只能经过，":"可停，"):"")+"第 "+step.join("、")+" 步"}>{step.join("·")}{path.at(-1)===c&&<u>{held?.blocked?"过":"停"}</u>}</b>}</button>;
 })}{marching&&<svg className="mc-walk-overlay" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><g><animateMotion dur={Math.min(.58,.19+.085*(marching.cells.length-1))+"s"} path={marching.cells.map((c,i)=>(i?"L":"M")+((c%4)*25+12.5)+" "+(Math.floor(c/4)*25+12.5)).join(" ")} fill="freeze"/><svg x="-3.8" y="-7.5" width="7.6" height="12"><ApronPiece tone={palette[marching.seat]}/></svg></g></svg>}{path.length>0&&live&&game.phase==="route"&&<svg className="mc-route-overlay" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points={[p.pawns[pawn],...path].map(c=>[(c%4)*25+12.5,Math.floor(c/4)*25+12.5].join(",")).join(" ")}/></svg>}</div>
 <CakeDiscard game={game} me={me} busy={busy} go={go}/><TilePicker game={game} me={me} busy={busy} go={go} names={s.players.map(x=>x.name)}/>
 {arrival&&<div className="mc-mobile-arrival" role="status"><div aria-hidden="true" className="mc-arrival-steps" style={{gridTemplateColumns:`repeat(${arrival.length},minmax(0,1fr))`}}>{arrival.map((c,i)=><span key={i} title={"第 "+(i+1)+" 步 · "+names[grid[c]]} style={{animationDelay:`${i*68}ms`}}><i>{i+1}</i></span>)}</div><strong>路线已确认<br/><small>{collectedTotal?"托盘收到 "+collectedTotal+" 份":"本次未取到原料"}</small></strong></div>}
 {!pour&&trayEl}
 {trayAction&&<div className="mc-pickup-action"><span role="status">{!path.length?"点相邻灯亮的格子":held?.blocked?"换个可停下的位置":"终点 · "+names[grid[path.at(-1)!]]}</span><button type="button" disabled={!path.length||busy} onClick={()=>setPath(path.slice(0,-1))}>退一步</button><button className="primary" aria-label={busy?"取料中…":"走这条路"} aria-describedby="cr-pickup-detail" disabled={!path.length||!!held?.blocked||busy} onClick={()=>go({type:"ROUTE",pawn,cells:path})}><strong>{busy?"取料中…":"走这条路"}</strong><small id="cr-pickup-detail">{routeReason}</small></button></div>}
 {report&&<p className="cr-service-note" data-served={r?.served} data-source={r?.source} data-dispatch={r?.dispatch.length} data-refill={r?.refill} aria-live="polite">{r?.served?<span className="mc-served-item"><DrinkProof needs={{}}/></span>:null}<span>上一手</span> {report}</p>}
 </section>
 <section data-stage={game.phase} className={"cr-orders"+(full?" cr-full":"")}><div className="cr-boardtop"><b>{me>=0?"我的点单":"当前点单"}</b><button type="button" onClick={()=>setFull(!full)}>{full?"收起订单":"查看全部"}</button></div>
 <div className="cr-aging">{target.orders.map((v,i)=><span key={i} className={i===3?"urgent":""}>{i===3?"本轮逾期":i+1+" 格"} <b>{v.length}</b></span>)}</div>
 <div className="cr-tickets">{ticketOrder.map(({i,o},idx)=>{
  const fits=order&&live?matches(o):[], chosenCup=selections.indexOf(o.uid), offered=order&&live&&fits.length>0;
  const showLink=chosenCup>=0||fits.length===1||fits.includes(cup);
  const related=chosenCup>=0?chosenCup:fits.includes(cup)?cup:fits.length===1?fits[0]:null;
  const notice=ticketNotice?.id===o.uid?ticketNotice.text:"";
  return <button type="button" key={o.uid} data-matching={live&&(pour||order)?true:undefined} className={"cr-ticket"+(idx>1?" cr-more":"")+(selections.includes(o.uid)?" picked":"")} disabled={!live||!order||busy} data-urgent={i===3} data-match-available={offered} data-fits-active={fits.includes(cup)||undefined} aria-pressed={order&&live?chosenCup>=0:undefined} onClick={()=>select(o)}><DrinkProof needs={o.needs}/>
 <span className="cr-ticket-copy"><small><em>{i===3?"这手到期":"还有 "+(4-i)+" 手"}</em>{o.feature?<span className="cr-special-stamp">特色</span>:null}{o.cake?<span className="cr-cake-stamp" aria-label="带蛋糕：做完抽 1 张蛋糕卡"><CakeGlyph size={13}/>蛋糕</span>:null}</small><strong>{o.name}</strong></span><span className="cr-recipe">{ingredients.flatMap(k=>count(o.needs,k)?[<span key={k} data-met={live&&(pour||order)?count(cups[cup],k)>=count(o.needs,k):undefined} aria-label={names[k]+count(o.needs,k)}><Icon k={k}/><b>{count(o.needs,k)}</b></span>]:[])}</span>{live&&(pour||order)&&<span className="cr-match-line" data-exact={showLink||equal(cups[cup],o.needs)} data-blocked={!!notice||undefined}>{notice?<span role="status">{notice}</span>:related!==null?<><b className="mc-ticket-cup">杯 {related+1}</b> {chosenCup>=0?"已选出餐":related===cup?"可出餐":"已配好"}</>:fits.length>1?"先选杯 "+fits.map(i=>i+1).join(" 或 "):equal(cups[cup],o.needs)?"杯 "+(cup+1)+" 已配好":ingredients.flatMap(k=>{const delta=count(o.needs,k)-count(cups[cup],k);return delta?[names[k]+(delta>0?"缺 ":"多 ")+Math.abs(delta)]:[];}).join(" · ")}</span>}</button>;
 })}{/* physical paper rail */}</div>{ticketOrder.length>2&&<small className="mc-rail-hint">横滑还有 {ticketOrder.length-2} 张小票</small>}<ServiceBar players={s.players} turn={game.turn} report={r} recent={!!r&&recentService===serviceId(s.match,r)}/></section>
 {p&&<section className="cr-counter" aria-label="分杯与操作">{pour&&trayEl}{(pour||order)&&<div className="mc-bench-note" aria-label="杯台摘要"><b>{pour?"放料台":"出餐台"}</b><span>杯 {cup+1} · {ingredients.reduce((n,k)=>n+count(cups[cup],k),0)} 份原料</span><small>{!live?"等待当值玩家":pour?("托盘余 "+ingredients.reduce((n,k)=>n+count(left,k),0)+" 份"):potential.length?("匹配 "+new Set(potential.map(x=>x.id)).size+" 张票"):"暂无匹配"}</small></div>}<div className="cr-cups">{cups.map((b,i)=><Cup key={i} bag={b} i={i} active={cup===i} ticket={order&&live&&selections[i]!==null?tickets.find(x=>x.o.uid===selections[i])?.o.name:undefined} drop={drop?.i===i&&count(b,drop.k)>=drop.total?drop:undefined} click={()=>{setCup(i);setToStore(false);setHint("");setTicketNotice(null);sound("tap");}} />)}</div><div className="cr-actions"><p role="status">{hint|| (live?(held?.blocked&&path.length?"可以经过这个格，不能在这里停下。":game.phase==="order"?(currentTicket?"杯 "+(cup+1)+" · "+currentTicket.o.name+"，已选出餐。":suggested?"杯 "+(suggested.cup+1)+" 已配好「"+suggested.name+"」。":potential.length?"先选杯，再点能送出的票；一张票只交一次。":"没有配好的杯：小票下方列出缺料或多料。"):game.phase==="pour"?"剩下没装的原料将回到供给区。":game.phase==="place"?"选一个空格，拿一份原料入杯。":path.length?"可以在「"+names[grid[path.at(-1)!]]+"」停下。":"点相邻格规划路线，可折返。"):projected+" · 等待对方操作。")}</p>
 {live&&pour&&<div><button disabled={busy} aria-pressed={emptied[cup]} onClick={()=>setEmptied(emptied.map((b,i)=>i===cup?!b:b))}>{emptied[cup]?"保留旧原料":"倒空旧原料"}</button><button disabled={busy||!ingredients.some(k=>count(plan[cup],k))} onClick={()=>setPlan(plan.map((b,i)=>i===cup?{}:b))}>撤回本杯新料</button><button className="primary" disabled={busy} onClick={()=>go({type:"POUR",plan,empty:emptied,...(canStore?{store}:{})})}>{busy?"确认中…":"完成分杯"}</button></div>}
 {live&&order&&<div><button type="button" className={potential.length?"mc-secondary":"primary"} disabled={busy} onClick={()=>go({type:"SERVE",orders:[null,null,null]})}>不出单并结束回合</button>{potential.length>0&&<button type="button" className="primary" disabled={busy} onClick={propose}>{busy?"出单中…":orderButton}</button>}</div>}</div></section>}</div></>;
}

function Rules({open=false,cake=false,pairs=false,choose=false}:{open?:boolean;cake?:boolean;pairs?:boolean;choose?:boolean}={}){return <details open={open} className="cr-rules"><summary>怎么经营咖啡厅</summary><p>按路线取原料，把它们放进自己的三只杯子，每放一份杯里就多一层。出单时杯里的原料和数量必须正好相同。出单越多，后面的咖啡师收到的订单越多。仅自己的回合结束时订单变老，第 4 格没做完会逾期。</p><p>双人各有两名店员，每回合只能走一个；自己回合结束还会多拿一单。牌堆用尽或有人拿到五张罚单就打烊，先完成当前这一轮。</p><p>本站房规：在线不限时；仅当值玩家断线且同桌还有人时才计 90 秒，满时只代当前一次落棋或回合，不花冲刺币、不升级、不出餐。三到四人时如果所有人手上都没有小票，轮到的人从牌堆补 1 单，免得卡住。</p>{cake&&<p>{cakeRules(pairs,choose)}</p>}</details>}
function Entry({direct=false,launchNonce=""}:{direct?:boolean;launchNonce?:string}){
 const [code,setCode]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const lock=useRef(false);
 const launch=async()=>{if(lock.current)return;lock.current=true;setBusy(true);const r=await createRoom(launchNonce);if(r.ok){if(launchNonce)rememberLaunch(launchNonce,r.code);if(direct)location.replace(route(r.code));else location.assign(route(r.code));return;}lock.current=false;setError(r.error);setBusy(false);};
 useEffect(()=>{if(direct)void launch();},[direct]);
 return <main className="cr-app cr-entry"><section><Mark/><small>2–4 人 · 抢单经营</small><h1>胡闹咖啡厅</h1><p>把刚好的咖啡端给还愿意等的客人。</p><button className="primary" onClick={()=>void launch()} disabled={busy}>{busy?"正在开店…":"创建普通房"}</button><form onSubmit={e=>{e.preventDefault();if(validCode(code))location.assign(route(code));}}><label>房间号<input value={code} onChange={e=>setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,4))} autoCapitalize="characters" maxLength={4}/></label><button disabled={!validCode(code)}>加入店铺</button></form><p role="alert">{error}</p><Rules/><a href="/">返回大厅</a></section></main>;
}
function Board({code,token}:{code:string;token?:string}){
 const net=useRoom(code,token), s=net.snap, [name,setName]=useState(()=>read("zl:nickname")),[busy,setBusy]=useState(false),[error,setError]=useState(""),[muted,setMuted]=useState(()=>read("cr-muted")==="yes"),[copied,setCopied]=useState(false),[rulesOpen,setRulesOpen]=useState(false);
 const lock=useRef(false),audio=useRef<AudioContext|null>(null),quiet=useRef(muted);
 const [receipt,setReceipt]=useState("");
 const activate=()=>{
   if(quiet.current)return null;
   try{const a=audio.current??=new AudioContext();if(a.state==="suspended")void a.resume().catch(()=>{});return a;}catch{return null;}
 };
 const sound=(kind:CounterSound)=>{const a=activate();if(a)playCounterSound(a,kind);};
 useEffect(()=>()=>{const a=audio.current;audio.current=null;if(a&&a.state!=="closed")void a.close().catch(()=>{});},[]);
 useEffect(()=>{if(!receipt)return;const id=window.setTimeout(()=>setReceipt(""),1800);return()=>window.clearTimeout(id);},[receipt]);
 const run=async(fn:()=>Promise<string|null>,note?:CounterSound,success?:string)=>{
  if(lock.current)return;lock.current=true;setBusy(true);setError("");setReceipt("");
  const a=activate();
  try{
    const err=await fn();setError(err??"");
    if(!err&&success)setReceipt(success);
    if(a&&!quiet.current)playCounterSound(a,err?"reject":note??"tap");
    if(!quiet.current)try{navigator.vibrate?.(err?[24,40,24]:note==="serve"?[14,30,20]:10);}catch{}
  }catch{setError("操作未完成，请重试");if(a&&!quiet.current)playCounterSound(a,"reject");}
  finally{lock.current=false;setBusy(false);}
 };
 const me=s?.players.findIndex(p=>p.id===s.mySeat)??-1,host=!!s?.players[me]?.host;
 const [walk,setWalk]=useState<RackWalk|null>(null);
 const [hostPick,setHostPick]=useState("");
 // 手机一屏布局用实际可见高度：iOS 微信内置浏览器等的 100dvh 会比可见区域高，底部按钮被挡且滑不动。派对房由派对外壳给 --app-h。
 const shell=useRef<HTMLElement|null>(null);
 useEffect(()=>{
  if(token)return;
  const set=()=>{const h=Math.round(window.innerHeight);if(h>0)shell.current?.style.setProperty("--app-h",h+"px");};
  set();const late=window.setTimeout(set,400);
  addEventListener("resize",set);addEventListener("orientationchange",set);window.visualViewport?.addEventListener("resize",set);
  return()=>{window.clearTimeout(late);removeEventListener("resize",set);removeEventListener("orientationchange",set);window.visualViewport?.removeEventListener("resize",set);};
 },[token]);
 const canTransfer=!token&&host&&(!s?.view||s.view.phase==="finished");
 const go=(a:CrAction)=>{
   if(a.type==="ROUTE"&&s?.view&&s.mySeat){
     const seat=s.players.findIndex(x=>x.id===s.mySeat);
     if(seat>=0){const from=s.view.seats[seat]?.pawns[a.pawn];if(from!==undefined)setWalk({match:s.match,round:s.view.round,seat,pawn:a.pawn,cells:[from,...a.cells]});}
   }
   const note: CounterSound=a.type==="SERVE"&&a.orders.some(id=>id!==null)?"serve":a.type==="POUR"?"pour":a.type==="ROUTE"?"route":a.type==="START"||a.type==="RESTART"?"close":"tap";
   const success=a.type==="SERVE"&&a.orders.some(id=>id!==null)?"完成 "+a.orders.filter(id=>id!==null).length+" 单":a.type==="POUR"?"已确认分杯":a.type==="ROUTE"?"路线已确认":a.type==="UPGRADE"?"升级已领取":a.type==="TRANSFER_HOST"?"房主已转让":undefined;
   void run(()=>net.act(a),note,success);
 };
 return <TokenRoomLifecycle socket={net.socket} game="cr" code={code} host={!token&&host} party={!!token} tokenKey={seatKey(code)} buttonClass="cr-tool" actionTarget=".cr-room-tools"><main ref={shell} className={"cr-app"+(token?" cr-party":"")} data-testid="cr-room" data-cr-stage={s?.view?.phase??"lobby"}>
 <header className="cr-head"><div>{!token&&<a className="cr-icon-btn cr-back" href="/" aria-label="大厅" title="回大厅">{Glyph.back}<span>大厅</span></a>}<Mark/><span><small>{token?"派对房":"房间 "+code}</small><h1>胡闹咖啡厅</h1></span></div><div className="cr-room-tools"><button type="button" className="cr-icon-btn" aria-label="规则" title="规则" aria-expanded={rulesOpen} onClick={()=>setRulesOpen(!rulesOpen)}>{Glyph.rules}<span>规则</span></button><button className="cr-icon-btn" aria-label={muted?"音效关":"音效开"} title={muted?"音效关":"音效开"} aria-pressed={muted} onClick={()=>{const next=!muted;quiet.current=next;write("cr-muted",next?"yes":"");setMuted(next);if(!next)sound("tap");}}>{muted?Glyph.mute:Glyph.sound}<span>{muted?"音效关":"音效开"}</span></button></div></header>
 {rulesOpen&&<><div className="cr-sheet-backdrop" aria-hidden="true" onClick={()=>setRulesOpen(false)}/><section className="cr-rule-panel" role="dialog" aria-label="规则"><button type="button" className="cr-sheet-close" onClick={()=>setRulesOpen(false)}>收起</button><Rules open cake={!!s?.settings.cake} pairs={!!(s?.view?.cake?.pairs??s?.settings.cake?.pairs)} choose={!!s?.settings.cake?.choose}/></section></>}
 {s?.offline&&<p className="cr-offline-note" role="status">{s.players[s.offline.seat]?.name??"咖啡师"}{s.offline.waiting?" 已断线。仍有玩家在桌时，断线当值满 90 秒才代操作；回来即可继续。":s.offline.kind==="place"?" 断线满 90 秒，已代放一枚棋子。":" 断线满 90 秒，已代结束当前回合，未出餐。"}</p>}
 {!net.synced&&<p className="cr-info" role="status">连接中，回到原座位后可操作。{net.error&&<button onClick={()=>void net.retry()}>重试连接</button>}</p>}
 {(net.error||error)&&<p role="alert" className="cr-error">{error||net.error}</p>}

 {s&&!s.view?<section className="cr-lobby"><div><small>2–4 人 · 抢单经营</small><h2>门铃响了。</h2><p>{s.players.length} 位咖啡师已就位</p>
 {me===-1&&!token?<form onSubmit={e=>{e.preventDefault();if(name.trim())void run(()=>net.claim(name.trim()));}}><label>昵称<input value={name} onChange={e=>setName(e.target.value)} maxLength={12} autoComplete="nickname" /></label><button className="primary" disabled={busy||!net.synced}>加入房间</button></form>:host?<><label><input type="checkbox" checked={s.settings.fair} disabled={busy||!net.synced} onChange={e=>go({type:"SETTINGS",fair:e.currentTarget.checked})}/> 公平起手：每位咖啡师先拿一张简单订单</label><CakeSettings settings={s.settings} disabled={busy||!net.synced} set={cake=>go({type:"SETTINGS",fair:s.settings.fair,cake})}/><label className="cr-start-picker">先手咖啡师<select value={s.settings.starterId??""} disabled={busy||!net.synced} onChange={e=>go({type:"SETTINGS",fair:s.settings.fair,starterId:e.currentTarget.value||null})}><option value="">默认：{s.players[0]?.name??"首位入座的玩家"}</option>{s.players.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label><button className="primary" disabled={!net.synced||busy||s.players.length<2||s.players.some(x=>!x.online)} onClick={()=>go({type:"START"})}>{s.players.length<2?"还差一名咖啡师（可加人机）":"开门营业"}</button></>:<p>等待房主开始营业。先手：{s.players.find(x=>x.id===s.settings.starterId)?.name??s.players[0]?.name??"待选"}{s.settings.cake?" · 已开蛋糕扩展"+(s.settings.cake.pairs?"（两杯一蛋糕）":"")+(s.settings.cake.long?"（长局）":"")+(s.settings.cake.choose?"（自选升级）":""):""}</p>}
 {!token&&<><button onClick={()=>void navigator.clipboard?.writeText(location.href).then(()=>setCopied(true)).catch(()=>setCopied(false))}>{copied?"邀请地址已复制":"复制邀请地址"}</button><input readOnly value={location.href} aria-label="邀请地址" onFocus={e=>e.currentTarget.select()} /></>}<Rules/></div><aside>{s.players.map((x,i)=><p key={x.id} data-bot={x.bot?"":undefined}><i style={{backgroundColor:palette[i]}}/>{x.name}{x.bot?"":" · "+(x.host?"房主":"店员")}{!x.online?" · 离线":""}{!token&&host&&!x.online&&!x.host&&<button disabled={busy} onClick={()=>go({type:"KICK_OFFLINE",target:x.id})}>移出离线席</button>}{host&&x.bot&&<button className="cr-bot-remove" disabled={busy||!net.synced} onClick={()=>go({type:"REMOVE_BOT",target:x.id})}>移除</button>}</p>)}{host&&s.players.length<4&&<button className="cr-add-bot" data-testid="cr-add-bot" disabled={busy||!net.synced} onClick={()=>go({type:"ADD_BOT"})}>＋ 加一个人机</button>}</aside></section>:
 s?.view&&<><Table key={`${s.match}:${s.view.round}:${s.view.turn}:${s.view.phase}:${s.view.seats.map(p=>p.pawns.length).join(",")}`} s={s} me={me} go={go} busy={busy||!net.synced} walk={walk} sound={sound} receipt={receipt} recentService={net.recentService}/>{s.view.phase==="finished"&&host&&!token&&<button className="primary cr-rematch" disabled={busy||!net.synced} onClick={()=>go({type:"RESTART"})}>留在这家店，再来一局</button>}</>}
 {canTransfer&&s&&s.players.some(x=>x.online&&!x.host)&&<details className="cr-host-transfer"><summary>转让房主</summary><form onSubmit={e=>{e.preventDefault();if(s.players.some(x=>x.id===hostPick&&x.online&&!x.host))go({type:"TRANSFER_HOST",target:hostPick});}}><label>接手咖啡师<select value={hostPick} onChange={e=>setHostPick(e.currentTarget.value)}><option value="">选择在线玩家</option>{s.players.filter(x=>x.online&&!x.host).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label><button disabled={busy||!net.synced||!s.players.some(x=>x.id===hostPick&&x.online&&!x.host)}>确认转让房主</button></form></details>}
 </main></TokenRoomLifecycle>;
}
export function CoffeeRush(props:{code?:string;token?:string}={}){
 const q=new URLSearchParams(location.search), code=props.code??q.get("room")?.toUpperCase();
 return code&&validCode(code)?<Board code={code} token={props.token}/>:<Entry direct={q.get("new")==="1"} launchNonce={q.get("launch")??""}/>;
}
