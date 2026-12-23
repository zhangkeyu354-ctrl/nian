import { useEffect,useState,useRef,useLayoutEffect } from "react";
import { SeatReclaimDialog } from "../SeatReclaimDialog.tsx";
import { playFxSound } from "../game-sound.ts";
import { useCaNet } from "./ca-net.ts";
import type { CaConfig } from "../../../../packages/shared/src/ca/engine.ts";
import {caAchievementRound} from "../../../../packages/shared/src/ca/achievements.ts";
import {CaAchievementNotebook} from "./CaAchievementNotebook.tsx";
import { fauna, Cone, ParkArt, AnimalIcon } from "./ca-art.tsx";
import { StewardBanner,StewardPanel } from "./CaSteward.tsx";
import { Table } from "./CaTable.tsx";
import { CaMap } from "./CaMap.tsx";
import {useMotionSetting} from "./ca-motion.ts";
import {auxPlacementStage,captureAuxPlacement,confirmAuxPlacement} from "./ca-aux-placement-echo.ts";
import type {CaAction} from "../../../../packages/shared/src/ca/types.ts";
import type {PlacementEcho} from "./ca-placement-echo.ts";
import {corridor} from "./ca-experience.ts";
import {Results} from "./CaResults.tsx";
import { CaFirstTip, useCaFirstTip } from "./CaFirstTip.tsx";
import {lands,type Land} from "./ca-art.tsx";
import "./ca-motion.css";
import { Rules,Sheet,beasts } from "./CaPanels.tsx";
import { CA_DEFAULT_CONFIG, CaRoomSettings, caModeLabel, caSeatsFor } from "./CaRoomSettings.tsx";
import { Clearing, hourAt, type Hour } from "./CaClearing.tsx";
import { fxLeaves } from "./ca-fx.ts";
import { sfxEnd, sfxTurn, sfxTurnTile } from "./ca-sfx.ts";
import "./cascadia.css";
import "./ca-wild.css";
type Tab="menu"|"rules"|"settings"|"members"|"leave"|"close"|"notes"|"maps"|"achievements";
function Brand(){return <span className="ca-brand"><svg viewBox="0 0 40 40" aria-hidden="true"><path fill="#da9a52" d="M20 2 36 11v18l-16 9-16-9V11z"/><path fill="#2c5845" d="m4 25 9-12 5 8 5-12 13 16v4l-16 9-16-9z"/><path fill="#f5e9c9" d="m23 9 6 9-4-2-2 2-2-3-2 2z"/><path d="m6 27 8-5 5 3 10-4 6 4" fill="none" stroke="#9dbca3" strokeWidth="2"/></svg><b>卡斯卡迪亚之旅</b></span>}
function hear(){try{return !document.hidden&&localStorage.getItem("dp-sound")!=="0"}catch{return !document.hidden}}
function storedSound(){try{return localStorage.getItem("ca:sound")!=="off"}catch{return true}}
export function Cascadia({code,token}:{code?:string;token?:string}){
 const net=useCaNet(code&&token?{code,token}:undefined),r=net.room,game=r?.info,me=r?.seats[r.me],host=!!me&&me.id===r?.hostId,phase=r?.phase;
 const [nickname,nick]=useState(()=>net.defaultName()),[joinCode,setJoin]=useState(()=>new URLSearchParams(location.search).get("room")??""),[panel,open]=useState<Tab|null>(null),[seat,setSeat]=useState(""),[sound,setSound]=useState(storedSound),[config,setConfig]=useState<CaConfig>(CA_DEFAULT_CONFIG),[settingError,setSettingError]=useState(""),[hint,setHint]=useState(""),[summaryMap,setSummaryMap]=useState<{id:string;land?:Land}>(),[history,setHistory]=useState<string[]>([]);
 const motion=useMotionSetting();
 const [beat,setBeat]=useState("");
 const histKey=r?"ca:field-notes:"+r.code+":"+r.match:"";
 function addNote(text:string){setHistory(rows=>{const next=[text,...rows].slice(0,30);if(histKey)try{sessionStorage.setItem(histKey,JSON.stringify(next))}catch{}return next})}
 useEffect(()=>{let rows:string[]=[];if(histKey)try{const v:unknown=JSON.parse(sessionStorage.getItem(histKey)??"[]");if(Array.isArray(v))rows=v.filter((x):x is string=>typeof x==="string").slice(0,30)}catch{}setHistory(rows);setBeat("")},[histKey]);
 const [countdown,setCountdown]=useState<number|null>(null);
 useEffect(()=>{if(!r?.waitingForReconnect||r.deadline==null){setCountdown(null);return}
 const start=performance.now(),duration=Math.max(0,r.deadline-r.serverNow),tick=()=>setCountdown(Math.max(0,Math.ceil((duration-(performance.now()-start))/1000)));tick();const t=setInterval(tick,400);return()=>clearInterval(t)},[r?.waitingForReconnect,r?.deadline,r?.serverNow]);
 const quietReconnect=useRef(false);useEffect(()=>{if(!net.online)quietReconnect.current=true},[net.online]);
 const trace=useRef<{match:string;view:NonNullable<typeof game>;players:Map<string,{turns:number;filled:number}>}|null>(null);
 useEffect(()=>{
  if(!r||!game){trace.current=null;setBeat("");return}
  const match=r.code+":"+r.match,prev=trace.current;
  if(prev?.match===match&&prev.view===game)return;
  const reconnecting=!net.online||quietReconnect.current;
  if(net.online)quietReconnect.current=false;
  const counts=new Map(game.players.map(p=>[p.seatId,{turns:p.turns,filled:p.board.filter(c=>c.animal).length}]));
  trace.current={match,view:game,players:counts};
  // The first snapshot (also after reconnect) is a baseline, not a new move.
  if(reconnecting||prev?.match!==match)return;
  const advanced=game.players.filter(p=>(prev.players.get(p.seatId)?.turns??p.turns)+1===p.turns);
  if(advanced.length!==1)return;
  const p=advanced[0],old=prev.players.get(p.seatId)!,now=counts.get(p.seatId)!;
  const z=r.lastPlacement;
  const confirmed=z?.seatId===p.seatId&&z.match===r.match&&z.turn===prev.view.turn&&z.turn===game.turn-(game.phase==="ended"?0:1)?z:undefined;
  const placed=confirmed&&p.board.find(c=>c.q===confirmed.position.q&&c.r===confirmed.position.r&&c.tile.id===confirmed.tileId);
  const landmark=placed?.landmark;
  const target=confirmed?.wildlifeAt;
  const places=target&&p.board.find(c=>c.q===target.q&&c.r===target.r);
  const wildlife=confirmed?(target?fauna[confirmed.animal]+"入住"+(places?[...new Set(places.tile.edges)].map(l=>lands[l]).join("与"):"保护地"):"放归了"+fauna[confirmed.animal]):(now.filled>old.filled?"安置了一只动物":"拼起地块，放归了动物");
  const line=(r.seats.find(s=>s.id===p.seatId)?.name??"伙伴")+"："+(landmark?"建成"+lands[landmark.habitat]+"地标，":"")+wildlife+(confirmed?.earnedNature?"，获得一枚松果":"");
  setBeat(line);addNote(line);
  if(!motion.enabled&&sound&&hear())playFxSound(confirmed&&!target?"card_slide":"card_place",true);
 },[r?.code,r?.match,game,sound,net.online]);
 const previousPhase=useRef<string|undefined>(undefined),deal=useRef<Animation[]>([]);
 useLayoutEffect(()=>{const from=previousPhase.current;previousPhase.current=phase;
 if(from==="waiting"&&phase==="playing"&&motion.enabled&&net.online&&!document.hidden&&!document.querySelector("dialog[open]")){
 deal.current=Array.from(viewport.current?.querySelectorAll(".ca-offer")??[],(el,i)=>el.animate(
 [{transform:"translateY(-6px) rotate(-1deg)",opacity:.66},{transform:"translateY(0) rotate(0)",opacity:1}],
 {duration:145,delay:i*27,easing:"cubic-bezier(.2,.7,.3,1)",fill:"backwards"}));}
 return()=>{for(const a of deal.current)a.cancel();deal.current=[]};
 },[phase,motion.enabled,net.online]);
 const viewport=useRef<HTMLDivElement>(null);
 // 供给区补牌与动物重洗：新地块从“袋子”落下；地块没变而动物换了，就翻面换新并提示
 const lastMarket=useRef<{key:string;offers:Map<string,string>}|null>(null),swaps=useRef<Animation[]>([]);
 useLayoutEffect(()=>{
  const market=game?.market,key=(r?.code??"")+"|"+(r?.match??"");
  if(!market||phase!=="playing"){lastMarket.current=null;return}
  const prev=lastMarket.current;lastMarket.current={key,offers:new Map(market.map(o=>[o.tile.id,o.animal]))};
  if(!prev||prev.key!==key||!motion.enabled||!net.online||document.hidden)return;
  const root=viewport.current;if(!root)return;
  const fresh:number[]=[],turned:number[]=[];
  market.forEach((o,i)=>{const was=prev.offers.get(o.tile.id);if(was===undefined)fresh.push(i);else if(was!==o.animal)turned.push(i)});
  if(!fresh.length&&!turned.length)return;
  const slot=(i:number,part:string)=>root.querySelector(`.ca-offer[data-slot="${i}"] ${part}`);
  const run:Animation[]=[];
  fresh.forEach((i,k)=>{
   const t=slot(i,".ca-offer-tile"),a=slot(i,".ca-offer-animal"),d=300+k*60;
   if(t)run.push(t.animate([{transform:"translateY(-26px) scale(.62) rotate(-14deg)",opacity:0},{transform:"translateY(3px) scale(1.06) rotate(2deg)",opacity:1,offset:.7},{transform:"none",opacity:1}],{duration:380,delay:d,easing:"cubic-bezier(.2,.75,.3,1)",fill:"backwards"}));
   if(a)run.push(a.animate([{transform:"translateY(-18px) scale(.4)",opacity:0},{transform:"scale(1.15)",opacity:1,offset:.68},{transform:"none",opacity:1}],{duration:320,delay:d+120,easing:"ease-out",fill:"backwards"}));
  });
  turned.forEach((i,k)=>{
   const a=slot(i,".ca-offer-animal");
   if(a)run.push(a.animate([{transform:"rotateY(90deg) scale(.85)",opacity:.3},{transform:"rotateY(-12deg) scale(1.1)",opacity:1,offset:.65},{transform:"none",opacity:1}],{duration:360,delay:fresh.length?560+k*80:k*80,easing:"ease-out",fill:"backwards"}));
  });
  if(turned.length)sfxTurnTile();
  if(turned.length>=3)setHint(turned.length>=4?"四只动物相同，整批放回、重新抽":"三只同类放回，换了一批动物");
  else if(turned.length)setHint("换了 "+turned.length+" 只动物");
  swaps.current.push(...run);
 },[game?.market,phase,r?.code,r?.match,motion.enabled,net.online]);
 useEffect(()=>()=>{for(const a of swaps.current)a.cancel();swaps.current=[]},[]);
 useLayoutEffect(()=>{const el=viewport.current;if(!el||!r?.party||phase!=="playing")return;const frame=el.closest(".party-game-frame"),vv=window.visualViewport;let raf=0,prev=-1;const measure=()=>{const h=Math.floor(Math.min(vv?vv.height+vv.offsetTop:innerHeight,frame?.getBoundingClientRect().bottom??Infinity)-el.getBoundingClientRect().top);if(h>0&&h!==prev){el.style.setProperty("--ca-party-h",h+"px");prev=h}};const next=()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(measure)};measure();const obs=new ResizeObserver(next);if(frame)obs.observe(frame);addEventListener("resize",next);vv?.addEventListener("resize",next);return()=>{cancelAnimationFrame(raf);obs.disconnect();removeEventListener("resize",next);vv?.removeEventListener("resize",next);el.style.removeProperty("--ca-party-h")}},[phase,r?.party]);
 useEffect(()=>{if(r?.vote&&me?.id===r.vote.targetId)open("members")},[r?.vote?.expiresAt,me?.id,r?.vote?.targetId]);
 const close=()=>open(null),name=(id:string)=>r?.seats.find(p=>p.id===id)?.name??"探访者",focus=game?.players.find(p=>p.seatId===seat)?.seatId??me?.id??game?.players[0]?.seatId??"";
 useEffect(()=>{setConfig(r?.config??CA_DEFAULT_CONFIG);setSettingError("");setSeat("");setSummaryMap(undefined);setHint("");open(null)},[r?.code,r?.match,phase]);
 useEffect(()=>{if(!hint)return;const h=setTimeout(()=>setHint(""),2800);return()=>clearTimeout(h)},[hint]);
 const cue=()=>{if(sound&&hear())playFxSound("click",true)};
 // 轮到自己：木琴两声；一局结束：满屏落叶
 const myTurn=phase==="playing"&&!!me&&!me.managed&&game?.activeSeatId===me.id,wasMine=useRef(myTurn),wasEnd=useRef(phase);
 useEffect(()=>{if(myTurn&&!wasMine.current&&net.online)sfxTurn();wasMine.current=myTurn},[myTurn]);
 useEffect(()=>{if(phase==="finished"&&wasEnd.current==="playing"){sfxEnd();if(motion.enabled)fxLeaves(innerWidth,0)}wasEnd.current=phase},[phase]);
 async function copyCode(){if(!r)return;try{await navigator.clipboard.writeText(r.code);setHint("房号已复制")}catch{setHint("房间号："+r.code)}}
 const resolvedMap=game?.players.find(p=>p.seatId===summaryMap?.id),highlight=resolvedMap&&summaryMap?.land?corridor(resolvedMap.board,summaryMap.land):undefined,lobby=phase==="waiting",observer=!!r&&r.me<0;
 const settingUp=game?.landmarks?.setupTiles != null;
 const firstTip=useCaFirstTip(phase==="playing"&&game?.phase==="playing"&&!!me&&!me.bot&&!me.managed&&net.online);
 const openMenu=()=>{firstTip.dismiss();open("menu")};
 const absent=r?.startGate?.absent??0;
 const achievementRound=phase==="finished"&&game&&me&&!me.bot&&r?caAchievementRound(game,me.id,new Set(r.seats.filter(s=>!s.bot).map(s=>s.id))):null;
 const achievementKey=achievementRound&&me&&r?me.id+":"+r.match:undefined;
 const marketLimit=game?.quick?.marketLimit??20;
 const hour:Hour=phase==="finished"?"night":phase==="playing"&&game?hourAt(Math.min(marketLimit,Math.min(...game.players.map(p=>p.turns))+1),marketLimit):"day";
 const needsQuickPartner=!!(r?.config.quick&&r.seats.length<(r.startGate?.minimum??2));
 const waitWhy=!net.online?"正在重连，连好后才能开始。":absent>0?`有 ${absent} 位已入座的伙伴离线，等他们回到原座。`:"";
 const seatLimit=r?.seatLimit??4;
 const setupDone=settingUp?game!.players.filter(p=>p.board.length===4).length:0;
 const editConfig=()=>{if(r&&host&&lobby){setConfig(r.config);setSettingError("");open("settings")}};
 const compactGroup=!!r?.party&&phase==="playing"&&(game?.players.length??0)>=3;
 const focusedIndex=game?.players.findIndex(p=>p.seatId===focus)??0,focusedPlayer=game?.players[focusedIndex];
 function log(text:string){addNote(text);setBeat(text)}
 // The authenticated ACK, not the public turn number, identifies these two
 // local actions. A view change/room transition or hidden tab retires the intent.
 const auxScope=r&&phase==="playing"&&net.online&&motion.enabled&&me&&me.id===focus&&!me.managed&&!panel
  ?r.code+":"+r.match+":"+focus:"";
 const auxScopeRef=useRef({key:auxScope});
 if(auxScopeRef.current.key!==auxScope)auxScopeRef.current={key:auxScope};
 const [aux,setAux]=useState<{scope:typeof auxScopeRef.current;stage:string;feedback:PlacementEcho}|null>(null);
 useEffect(()=>{
  const hide=()=>{if(document.hidden){auxScopeRef.current={key:auxScopeRef.current.key};setAux(null)}};
  document.addEventListener("visibilitychange",hide);
  return()=>document.removeEventListener("visibilitychange",hide);
 },[]);
 useEffect(()=>{if(!aux)return;const id=setTimeout(()=>setAux(null),1100);return()=>clearTimeout(id)},[aux]);
 const auxFeedback=auxScope&&aux?.scope===auxScopeRef.current&&aux.stage===auxPlacementStage(game)?aux.feedback:null;
 async function move(a:CaAction){
  if(!r)return false;
  const owner=auxScopeRef.current;
  const intent=auxScope&&!document.hidden?captureAuxPlacement(r,focus,a):null;
  const res=await net.move(a,r);
  if(!res.ok)return false;
  if(intent&&auxScopeRef.current===owner&&!document.hidden){
   const feedback=confirmAuxPlacement(intent,res);
   if(feedback)setAux({scope:owner,stage:auxPlacementStage(res.snapshot?.info),feedback});
  }
  if(a.type==="setup-keystone"){cue();log(name(me?.id??"")+"拼好了一块原生地")}
  else if(a.type==="quick-place"){cue();log(name(me?.id??"")+"从个人供应补放了一组")}
  else if(a.type==="quick-swap"){cue();log(name(me?.id??"")+"交换了个人供应中的两只动物")}
  else if(a.type!=="place"){cue();log("供应区的动物已更新")}
  return true;
 }
 return <div ref={viewport} data-own-click-sound="1" className="ca-world ca-wild" data-hour={hour} data-motion={motion.enabled?"on":"off"} data-compact-group={compactGroup||undefined} data-party={r?.party||undefined} data-phase={phase??"entry"}>
 <Clearing hour={hour} busy={(r?.code??"")+(phase??"")}/>
 {(!r||phase!=="finished")&&<header className="ca-top"><Brand/>{compactGroup&&focusedPlayer&&<button type="button" className="ca-compact-switch" aria-haspopup="dialog" aria-label={"切换保护地，当前查看"+name(focus)} onClick={()=>open("maps")}><AnimalIcon animal={beasts[focusedIndex%5]}/><span><strong>{focus===me?.id?"我的保护地":"第"+(focusedIndex+1)+"席的保护地"} ▾</strong><small>{focusedPlayer.board.length} 块地 · {focusedPlayer.board.filter(s=>s.animal).length} 只动物</small></span></button>}<div className="ca-top-end">{game?.phase==="playing"&&<span className="ca-round">{settingUp?`选原生地 · ${setupDone}/${game.players.length}`:`第 ${Math.min(marketLimit,Math.min(...game.players.map(p=>p.turns))+1)} / ${marketLimit} ${game.quick?"市场轮":"轮"}`}</span>}{r&&!game&&<button type="button" className="ca-code" onClick={copyCode}>{r.code} · 复制</button>}<button type="button" className="ca-menu" onClick={openMenu}>更多</button></div></header>}
 {!r&&!net.code?<main className="ca-entry"><div className="ca-poster"><ParkArt/><div><small>西北山野 · 栖息地拼图</small><h1>卡斯卡迪亚<br/>之旅</h1><p>拼起山川森林，让野生动物各得其所。</p></div></div><form className="ca-journey" onSubmit={e=>{e.preventDefault();if(net.online&&!net.busy)void net.create(nickname)}}><small id="ca-entry-connection" role="status" aria-live="polite">{net.online?"准备出发":"正在连接，连上后即可开房或加入"}</small><h2>开启你的保护地</h2><label>怎么称呼你<input maxLength={16} value={nickname} placeholder="输入昵称" onChange={e=>nick(e.target.value)}/></label><button type="submit" aria-describedby={!net.online?"ca-entry-connection":undefined} disabled={!net.online||net.busy||!nickname.trim()} className="ca-primary">创建房间</button><div className="ca-join"><label>已有房间号<input maxLength={4} value={joinCode} autoCapitalize="characters" placeholder="四位房号" onChange={e=>setJoin(e.target.value.toUpperCase())}/></label><button type="button" aria-describedby={!net.online?"ca-entry-connection":undefined} disabled={!net.online||net.busy||joinCode.trim().length!==4||!nickname.trim()} onClick={()=>void net.go(joinCode,nickname)}>加入房间</button></div><button type="button" className="ca-link" onClick={()=>open("rules")}>第一次玩？看看怎么玩</button></form></main>
 :!r?<div className="ca-empty" role="status">{net.error||"正在进入保护地…"}</div>
 :lobby?<main className="ca-camp"><div className="ca-poster"><ParkArt/><div><small>保护地 · 候场营地</small><h1>山谷集合</h1><p>{r.party?"这桌朋友来自同一个房间。":"把房号告诉朋友，或一个人出发。"}</p></div></div>
 <div className="ca-camp-body"><div className="ca-camp-title"><div><small>一起探访</small><h2>营地里的伙伴</h2></div><span data-ca-seat-limit={seatLimit}>{r.seats.length} / {seatLimit} 人</span></div>
 <div className="ca-seats">{r.seats.map((s,i)=><div key={s.id}><AnimalIcon animal={beasts[i%5]}/><span><b>{s.name}</b><small>{s.id===r.hostId?"房主":s.bot?"练习搭档":"队员"}{s.id===me?.id?" · 你":""}{!s.online&&!s.bot?" · 离线":""}</small></span>{s.bot&&host&&<button onClick={()=>void net.act({type:"REMOVE_BOT",playerId:s.id})}>移除</button>}</div>)}</div>
 {observer&&!r.party&&<form className="ca-seat-form" onSubmit={e=>{e.preventDefault();void net.claim(nickname)}}><label>你的昵称<input value={nickname} maxLength={16} onChange={e=>nick(e.target.value)}/></label><button className="ca-primary" disabled={net.busy||!nickname.trim()}>加入座位</button>{net.duplicateName&&<button type="button" disabled={net.pendingClaim} onClick={()=>void net.claim(nickname,true)}>{net.pendingClaim?"等待确认…":"找回我的座位"}</button>}</form>}
 {host?<><div className="ca-camp-actions"><button type="button" onClick={editConfig} data-ca-open-settings>{caModeLabel(r.config)} · 调整</button>{r.seats.length<seatLimit&&<button disabled={net.busy||!net.online} onClick={()=>void net.act({type:"ADD_BOT"})}>加练习搭档</button>}</div>
 {r.readyToDeal&&waitWhy&&<p id="ca-start-reason" className="ca-callout ca-wait-reason" role="status">{waitWhy}</p>}
 <button type="button" className="ca-primary" aria-describedby={r.readyToDeal&&waitWhy?"ca-start-reason":undefined} disabled={net.busy||!net.online||!r.readyToDeal||!r.startGate?.ready} onClick={()=>void net.act({type:"START"},r)}>{!r.readyToDeal?"等待地块核对":!net.online?"正在重连":absent>0?"等待伙伴回座":needsQuickPartner?"快速局至少两席":r.startGate?.ready?"开始探访":"等待伙伴入座"}</button></>:<p className="ca-callout">{caModeLabel(r.config)}。{observer?"候场时有空位就能参与。":"等待房主开始。"}</p>}{!r.readyToDeal&&<p className="ca-callout">{r.catalogNotice??"正在核对基础版地块，暂不能开始正式对局。"}</p>}<div className="ca-field-note"><div><small>本地野生动物</small><span>地块上的图案告诉你，谁能在这里安家。</span></div><div className="ca-fauna-line">{beasts.map(a=><span key={a}><AnimalIcon animal={a}/><b>{fauna[a]}</b></span>)}</div><button type="button" className="ca-link" onClick={()=>open("rules")}>查看探访指南</button></div></div></main>:
 game&&phase==="finished"?<><div className="ca-finishbar"><Brand/><button onClick={()=>open("menu")}>更多</button></div><Results view={game} name={name} mySeatId={me?.id??null} openAchievements={achievementRound?()=>open("achievements"):undefined} party={r.party} host={host} pending={net.busy} replay={()=>void net.act({type:"REMATCH"})} lastPlay={r.lastPlacement?name(r.lastPlacement.seatId)+(r.lastPlacement.wildlifeAt?"安置了":"放归了")+fauna[r.lastPlacement.animal]:undefined} motion={motion.enabled} map={(id,land)=>setSummaryMap({id,land})}/></>:
 game&&<><div className="ca-players" aria-label="选择要查看的保护地">{game.players.map((p,i)=><button type="button" key={p.seatId} data-ca-seat={p.seatId} onClick={()=>setSeat(p.seatId)} aria-pressed={p.seatId===focus} data-turn={p.seatId===game.activeSeatId||undefined}>
 <span className="ca-person-icon"><AnimalIcon animal={beasts[i%5]}/></span><span className="ca-person-name">{name(p.seatId)}{p.seatId===me?.id&&<small>我</small>}</span>
 <span className="ca-cones"><svg viewBox="0 0 24 26" aria-label="自然标记"><Cone/></svg>{p.nature}</span></button>)}</div>
 <Table game={game} auxFeedback={auxFeedback} firstTip={firstTip.visible&&!panel?<CaFirstTip settingUp={settingUp} dismiss={firstTip.dismiss} pause={firstTip.pause}/>:undefined} dismissFirstTip={firstTip.dismiss} motion={motion.enabled} matchKey={r.code+":"+r.match} receipt={r.lastPlacement} mine={me?.managed?null:me?.id??null} name={name} viewSeat={focus} changeSeat={setSeat} pending={net.busy} online={net.online} onCue={cue} controls={<StewardBanner room={r} act={net.act} busy={net.busy} open={()=>open("members")}/>} beat={beat} offlineWait={r.waitingForReconnect?(countdown===null?"等待掉线伙伴回座":name(game.activeSeatId??"")+"掉线，"+countdown+"秒后"+(settingUp?"代选原生地":"自动代走")):""} move={move}/></>}
 {(net.error||hint||(!net.online&&r))&&<div role="status" className="ca-toast">{net.error||hint||"正在重连，稍后会回到原座位。"}</div>}
 {r&&!r.party&&<SeatReclaimDialog socket={net.socket} game="ca" code={net.code}/>}
 {panel&&<Sheet title={{menu:"营地手册",maps:"查看哪座保护地？",rules:"玩法与出处",settings:"选择玩法",members:"营地成员",leave:"离开房间",close:"解散房间",notes:"行动记录",achievements:"成就手册"}[panel]} close={close}>
 {panel==="maps"&&game?<div className="ca-switch-list">{game.players.map((p,i)=><button type="button" key={p.seatId} aria-pressed={focus===p.seatId} onClick={()=>{setSeat(p.seatId);close()}}><AnimalIcon animal={beasts[i%5]}/><span><strong>{name(p.seatId)}{p.seatId===me?.id?" · 我":""}</strong><small>第{i+1}席 · 自然标记 {p.nature} · {game.activeSeatId===p.seatId?"正要行动":"观察中"}</small></span></button>)}</div>:panel==="achievements"?<CaAchievementNotebook round={achievementRound} matchKey={achievementKey}/>:panel==="rules"?<Rules game={game}/>:panel==="menu"?<div className="ca-menu-grid">
 <button onClick={()=>open("rules")}>规则速览</button><button onClick={()=>open("achievements")}>成就手册</button>{r&&<button onClick={()=>open("members")}>营地成员</button>}{game&&<button onClick={()=>open("notes")}>行动记录</button>}
 <button aria-pressed={motion.wanted} onClick={motion.toggle}>动作效果：{motion.wanted?"开":"关"}{motion.wanted&&motion.reduced?"（系统已减弱）":""}</button>
 <button aria-pressed={sound} onClick={()=>{const v=!sound;setSound(v);try{localStorage.setItem("ca:sound",v?"on":"off")}catch{}if(v&&hear())playFxSound("turn",true)}}>音效{sound?"：开":"：关"}</button>
 {r&&!r.party&&host&&<button className="ca-danger" onClick={()=>open("close")}>解散房间</button>}{r&&!r.party&&<button onClick={()=>open("leave")}>离开房间</button>}{!r&&<a href="/">回游戏大厅</a>}</div>:
 panel==="notes"?<>{history.length?<><p className="ca-log-info">本设备保存最近三十条，刷新仍可查看。</p><ol>{history.map((h,i)=><li key={i}>{h}</li>)}</ol></>:<p>还没有记下这一局的行动。</p>}</>:
 panel==="settings"&&r&&host&&lobby?<>
 <CaRoomSettings value={config} change={v=>{setConfig(v);setSettingError("")}} seated={r.seats.length} disabled={!net.online||net.busy}
  expansionReady={r.expansionReady} expansionWildlifeReady={r.expansionWildlifeReady} expansionNotice={r.expansionNotice} expansionWildlifeNotice={r.expansionWildlifeNotice}/>
 {r.party&&r.seatLimit===4&&<p className="ca-rs-note">已有朋友在房间候场？请返回房间，在进入游戏之前开启扩展地块，才能把第 5、6 位一起带进来。</p>}
 {settingError&&<p className="ca-rs-note" role="alert">{settingError}</p>}
 <button type="button" data-ca-save-settings className="ca-primary" disabled={net.busy||!net.online||r.seats.length>caSeatsFor(config)}
  onClick={async()=>{const res=await net.act({type:"SET_CONFIG",options:config});if(res.ok)close();else setSettingError(res.error??"玩法没有保存，请重试。")}}>{net.busy?"正在保存…":"使用这个玩法"}</button>
 </>:
 panel==="members"&&r?<div className="ca-setting-list"><StewardPanel room={r} act={net.act} busy={net.busy}/>{observer&&!r.party&&phase!=="waiting"&&<form className="ca-return-seat" onSubmit={e=>{e.preventDefault();void net.claim(nickname,true)}}><label>原座位的昵称<input maxLength={16} value={nickname} onChange={e=>nick(e.target.value)}/></label><button disabled={net.pendingClaim||!nickname.trim()||net.busy}>{net.pendingClaim?"等待确认…":"找回原座位"}</button></form>}{r.seats.map(s=><div key={s.id}><b>{s.name}</b><span>{s.managed?"托管中":s.id===r.hostId?"房主":s.bot?"搭档":s.online?"在线":"离线"}</span>{!r.party&&host&&s.id!==me?.id&&!s.bot&&(s.online?<button onClick={()=>void net.act({type:"TRANSFER",playerId:s.id})}>转让房主</button>:phase==="waiting"?<button onClick={()=>void net.act({type:"KICK_OFFLINE",playerId:s.id})}>移除离线玩家</button>:null)}</div>)}</div>:
 panel==="close"||panel==="leave"?<><p>{panel==="close"?"所有人都会离开营地，本局无法继续。":"将离开这间营地。"}</p><div className="ca-actions"><button onClick={close}>留下</button><button className="ca-danger" onClick={async()=>{const res=await(panel==="close"?net.dissolve():net.leave());if(res.ok)close()}}>{panel==="close"?"确认解散":"确认离开"}</button></div></>:null}</Sheet>}
 {resolvedMap&&<Sheet title={name(resolvedMap.seatId)+"的最终保护地"} close={()=>setSummaryMap(undefined)}><div className="ca-final-map">{highlight&&summaryMap?.land&&<p className="ca-corridor-caption">{lands[summaryMap.land]} · 最大连片 {highlight.size} 块{highlight.tied?"（并列最大之一）":""}。双线圈出的地块互相连通。</p>}<CaMap highlight={highlight?.keys} board={resolvedMap.board} candidates={[]} tokenSpots={[]} stage="watch" showBoard={resolvedMap.seatId} onPoint={()=>{}} focusName={name(resolvedMap.seatId)} label={resolvedMap.board.length+" 块地"}/></div></Sheet>}
 </div>
}
