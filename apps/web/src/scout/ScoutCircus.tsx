import React,{useEffect,useLayoutEffect,useRef,useState} from "react";
import {useScoutRoom} from "./net.ts";
import {TokenRoomLifecycle} from "../TokenRoomLifecycle.tsx";
import {getNickname,setNickname,NICKNAME_MAX} from "../nickname.ts";
import {rank,beats,shows,turnHand,turnCard,scoutPreview,winners,type Card} from "../../../../packages/scout/src/index.ts";
import type {ScoutAction} from "../../../../packages/shared/src/scout-protocol.ts";
import {scoutInvitation} from "./invitation.ts";
import {scoutSound} from "./sfx.ts";
import {boxOf,ghost,floatText,hideUntil,slideFrom,type Box} from "./fx.ts";
import "./circus.css";
type Conn=ReturnType<typeof useScoutRoom>;
const themes=["#f1aa78","#f0cf78","#9fd9c2","#70bacb","#bcace8","#ef9aa2","#d87899","#afca86","#ffca85","#f0926f"];
const words=["转伞","巡鼓","抛铃","走索","旋帽","小丑","飞环","暖场","彩带","群星"];
function Icon({kind}:{kind:"arrow"|"cards"|"ticket"|"rotate"|"sound"|"close"|"show"|"scout"|"rules"|"left"|"right"|"team"}){
 const p={arrow:"M5 12h13m-5-5 5 5-5 5",cards:"M6 4h11v15H6zM11 2h9v14",ticket:"M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4zM15 7v10",rotate:"M4 9a8 8 0 1 1 0 6M4 4v5h5",sound:"M3 9h4l5-4v14l-5-4H3zm12-1a5 5 0 0 1 0 8m3-11a9 9 0 0 1 0 14",close:"m6 6 12 12M18 6 6 18",show:"m12 2 2 6 6 2-6 2-2 6-2-6-6-2 6-2zm7 15v5m-2.5-2.5h5",scout:"m3 15 7-4m4-4 7-4M10 7h4v4h-4zM4 19h16",rules:"M4 5h7c2 0 2 2 2 2s1-2 3-2h4v14h-5c-2 0-2 1-2 1s-1-1-3-1H4zm9 2v13",left:"m15 5-7 7 7 7",right:"m9 5 7 7-7 7",team:"M8 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm8 0a3 3 0 1 0-1-6M2 20c0-8 12-8 12 0m2-6c4 0 6 2 6 6"};
 return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={p[kind]}/></svg>
}
const emblems=[
 "M4 15Q8 3 16 4q8 1 12 11H4Zm12 0v11q0 4 4 4l3-2M11 15q1-8 5-11m5 11q-1-8-5-11",
 "M7 10c0-2 4-4 9-4s9 2 9 4-4 4-9 4-9-2-9-4Zm0 0v13c0 2 4 4 9 4s9-2 9-4V10M7 21l5-7 4 11 4-11 5 7M3 5l8 3m18-4-8 4",
 "M9 5v2M3 17l3-3v-3a3 3 0 0 1 6 0v3l3 3H3Zm4 3q2 4 4 0m12-11v2m-6 10 3-3v-3a3 3 0 0 1 6 0v3l2 3H17Zm4 3q2 4 4 0",
 "M3 26q13-5 26-1M16 6v4m-2 2 2 1 7-3m-7 3v7l-3 4m3-4 5 4M4 17l24-7",
 "M10 8h13l3 13H8l2-13Zm-6 15q13-7 24 0l-1 3H5l-1-3Zm5-8h16",
 "M6 8q3 9 9 9l2-11 3 11 7-6-3 13q-8 3-16-1L6 8Zm2 15q8-7 16 1M6 5v3m11-5v3m10 2v3",
 "M19 16a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm12 0a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
 "M9 24V8l15-4v17M9 23q-7-4-7 1t7 0Zm15-3q-7-4-7 1t7 0ZM9 12l15-4",
 "M3 18q6 6 12-5t14 0M3 23q6 6 12-5t14 0M3 13q6 6 12-5t14 0",
 "m16 2 4 10 11 4-11 4-4 10-4-10L1 16l11-4 4-10Zm-9 4 3 3m15-3-3 3m3 16-3-3"
];
function Emblem({n}:{n:number}){return <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={emblems[n]}/></svg>}
function BackFan({count}:{count:number}){
 return <span className="mc-backfan" aria-hidden="true">
  {Array.from({length:Math.min(count,5)},(_,i)=><i key={i} style={{"--mc-n":i} as React.CSSProperties}/>)}<small>{count}</small>
 </span>
}
function CardFace({card,selected=false}:{card:Card;selected?:boolean}){
 const a=card.up-1,b=card.down-1;
 return <span className={"mc-card"+(selected?" chosen":"")} style={{"--mc-up":themes[a],"--mc-down":themes[b]} as React.CSSProperties} aria-hidden="true">
  <span className="mc-card-numbers"><strong>{card.up}</strong><span><small>备</small><b>{card.down}</b></span></span>
  <svg className="mc-seam" viewBox="0 0 84 100" preserveAspectRatio="none" aria-hidden="true">
   <path d="M0 61L84 46V100H0Z" fill="var(--mc-down)"/><path d="M0 64L84 49" fill="none" stroke="currentColor" opacity=".25" strokeWidth="1" strokeDasharray="2 2"/>
  </svg>
  <span className="mc-card-mark"><Emblem n={a}/></span>
  <span className="mc-card-foot"><strong>{words[a]}</strong><small>{words[b]}</small></span>
  <svg className="mc-card-ink" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
   <path d="M5.5 .8H94.5L99.2 5.6V48.5L93.1 54l6.1 6.4V94.5L94.5 99.2H5.5L.8 94.5V60.4L6.9 54 .8 48.5V5.6Z" vectorEffect="non-scaling-stroke" strokeLinejoin="round"/>
  </svg>
 </span>
}
function Badge({name,num}: {name:string;num:number}){
 return <span className="mc-avatar" style={{"--mc-badge":themes[(num*2+1)%10]} as React.CSSProperties}>{name.trim().at(0)||"席"}</span>
}
type XY={x:number;y:number};
const runningCues=new WeakMap<HTMLElement,Animation>();
function cue(node:HTMLElement|null|undefined,kind:string,keyframes:Keyframe[],ms:number,delay=0){
 if(!node||window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
 runningCues.get(node)?.cancel();
 node.dataset.scoutFx=kind;
 const a=node.animate(keyframes,{duration:ms,delay,fill:delay?"backwards":"auto",easing:"cubic-bezier(.21,.68,.21,1)"});
 runningCues.set(node,a);
}
function fly(node:HTMLElement|null,kind:string,from:XY,to:XY,ms=295){
 const p=(x:number,y:number,k:number,r:number)=>`translate(${x}px,${y}px) translate(-50%,-50%) rotate(${r}deg) scale(${k})`;
 cue(node,kind,[
  {visibility:"visible",opacity:.94,transform:p(from.x,from.y,1,-7)},
  {visibility:"visible",opacity:.88,offset:.72,transform:p(from.x+(to.x-from.x)*.78,from.y+(to.y-from.y)*.68-15,.84,7)},
  {visibility:"visible",opacity:0,transform:p(to.x,to.y,.57,0)},
 ],ms)
}
const calm=()=>window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/** 落幕停留：看完最后一手 → 横幅 → 幕布落下，再进结算 */
const HOLD_MS=1700;
/** 挖角飞牌：整张牌从台上飞进手牌（自己，翻面时转半圈）或对手座位（看台） */
function flyCard(node:HTMLElement|null,kind:string,from:Box,to:Box,o:{dur:number;k1:number;flip:boolean}){
 if(!node)return;
 const w=parseFloat(node.style.width)||to.w,h=node.getBoundingClientRect().height||w*1.4;
 const p=(x:number,y:number,k:number,r:number)=>`translate(${x-w/2}px,${y-h/2}px) rotate(${r}deg) scale(${k})`;
 const k0=from.w/w,end=o.flip?180:0;
 cue(node,kind,[
  {visibility:"visible",opacity:1,transform:p(from.x,from.y,k0,0)},
  {visibility:"visible",opacity:1,offset:.25,transform:p(from.x,from.y-14,k0*1.08,o.flip?20:-5)},
  {visibility:"visible",opacity:1,offset:.75,transform:p(from.x+(to.x-from.x)*.85,from.y+(to.y-from.y)*.8-16,o.k1*1.05,end*.85)},
  {visibility:"visible",opacity:o.k1<1?.2:1,transform:p(to.x,to.y,o.k1,end)},
 ],o.dur)
}
/** 数字从 from 滚到 to（约 420ms）；减少动态时直接显示终值。 */
function Count({to,from=0,sign=false,delay=0}:{to:number;from?:number;sign?:boolean;delay?:number}){
 const [shown,setShown]=useState(()=>calm()?to:from);
 useEffect(()=>{
  if(calm()||from===to){setShown(to);return}
  let raf=0;const start=performance.now()+delay;
  const step=(now:number)=>{
   const k=Math.min(1,Math.max(0,(now-start)/380)),e=1-(1-k)**3;
   setShown(Math.round(from+(to-from)*e));
   if(k<1)raf=requestAnimationFrame(step);
  };
  raf=requestAnimationFrame(step);return()=>cancelAnimationFrame(raf);
 },[to,from,delay]);
 return <>{sign&&shown>0?"+":shown<0?"−":""}{Math.abs(shown)}</>
}
function Rules({close}:{close:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const d=ref.current;d?.showModal();return()=>d?.close()},[]);
 return <dialog ref={ref} className="mc-rules" onCancel={close} onClick={e=>{if(e.target===e.currentTarget)close()}}>
  <article><header><small>开场须知</small><button className="mc-flat" aria-label="关闭规则" onClick={close}><Icon kind="close"/></button></header>
   <h2>怎样让你的演出抢尽风头？</h2>
   <p><strong>先定方向。</strong> 每张牌有两个数字，只有朝上的主数有效。每轮开场可整手掉转，确定后不能重排或翻单张。</p>
   <p><strong>演出。</strong> 只选相邻手牌；同数或顺着排的连号才可出。先比张数，再比同数或顺子，最后比最小的点数。压过舞台就收走旧牌。</p>
   <p><strong>挖角。</strong> 从舞台两端取一张，选择朝向，再插进手牌任意位置。三到五人时，原团长领一券，你可每轮一次挖完立刻演出。</p>
   <p><strong>双人。</strong> 两轮各发11张。每轮每人三张挖角券，自付一券，可继续挖或演出。没花完的券每张加一分。</p>
   <p><strong>分数。</strong> 收下的旧牌和得分券各加1，手中余牌每张扣1。若其他人只挖不出让本轮结束，最后演出者免余牌扣分。整局总分最高获胜，同分共享。</p>
   <p><strong>本站断线处理。</strong> 在线不限时。等待断线席满 90 秒才代一次动作：选向保留发牌方向；手番先试最小合法演出，不行才普通挖角。全桌没人在线时暂停，重新有人入座才重新等候。</p>
   <button className="mc-primary" onClick={close}>回到舞台 <Icon kind="arrow"/></button>
  </article>
 </dialog>
}
type History={rows:{delta:number}[]}[];
/** 整局谢幕：套色纸片从幕顶落下（一次，不循环） */
function Confetti({mine}:{mine:boolean}){
 if(calm())return null;
 return <div className="mc-confetti" data-mine={mine||undefined} aria-hidden="true">
  {Array.from({length:30},(_,i)=><i key={i} style={{"--k":i,"--c":themes[(i*3)%10],"--x":((i*37)%100)+"%","--d":((i*53)%9)*70+"ms","--r":((i*71)%5-2)*40+"deg"} as React.CSSProperties}/>)}
 </div>
}
/** 整局结算：按总分排名次（同分同名次），每幕得分逐列列出。 */
function FinalBoard({points,history,chair,me}:{points:number[];history:History;chair:(n:number)=>string;me:number|null}){
 const order=points.map((p,i)=>({p,i})).sort((a,b)=>b.p-a.p||a.i-b.i);
 const place=(p:number)=>1+points.filter(x=>x>p).length;
 return <div className="mc-score-table mc-final-board" role="region" aria-label="整局排名">
  <table><thead><tr><th className="mc-place-h">名次</th><th>玩家</th>{history.map((_,r)=><th key={r}>第{r+1}幕</th>)}<th>总分</th></tr></thead>
  <tbody>{order.map(({p,i},row)=><tr key={i} className={(i===me?"mine":"")+(place(p)===1?" champion":"")} style={{"--i":row} as React.CSSProperties}>
   <td className="mc-place"><span>{place(p)}</span></td><th>{chair(i)}</th>
   {history.map((h,r)=><td key={r}>{h.rows[i]!.delta>0?"+":h.rows[i]!.delta<0?"−":""}{Math.abs(h.rows[i]!.delta)}</td>)}
   <td><Count to={p} delay={180+row*70}/></td></tr>)}</tbody></table>
 </div>
}
function Stage({room,sound}:{room:Conn;sound:boolean}){
 const s=room.snapshot!,v=s.view!,me=s.mySeat,host=me!==null&&s.players[me]?.id===s.hostId;
 const yours=me===v.active&&v.phase==="play",enabled=yours&&room.online&&!room.pending;
 const [flip,setFlip]=useState(false),[focus,setFocus]=useState<number|null>(null);
 const [showFinal,setShowFinal]=useState(false),[wallTime,setWallTime]=useState(Date.now());
 const waitList=s.waits??[];
 useEffect(()=>{
  if(!waitList.length)return;
  const tick=()=>setWallTime(Date.now());tick();
  const timer=window.setInterval(tick,250);return()=>window.clearInterval(timer);
 },[waitList.length]);
 const left=(deadline:number)=>Math.max(0,Math.ceil((deadline-wallTime-room.offset.current)/1000));
 const autoNotice=s.automatic;
 const turnWait=waitList.find(w=>w.mode==="play");
 const directionWait=waitList.find(w=>w.mode==="orient");
 const [picked,pick]=useState<[number,number]|null>(null);
 const range: [number,number]|null=picked?[Math.min(...picked),Math.max(...picked)]:null;
 const [storedDraft,rememberDraft]=useState<{kind:"scout"|"both";end?:"left"|"right";flip:boolean;slot?:number;revision?:number}|null>(null);
 const draft=storedDraft?.revision===v.revision&&yours?storedDraft:null;
 const setDraft=(next:typeof storedDraft)=>rememberDraft(next?{...next,revision:v.revision}:null);
 const tableRef=useRef<HTMLDivElement>(null);const flightRef=useRef<HTMLDivElement>(null);
 const coinFlight=useRef<HTMLDivElement>(null);const fxRef=useRef<HTMLDivElement>(null);
 const stageStripRef=useRef<HTMLDivElement>(null);
 const snap=useRef<{rev:number;stage:(Box&Card&{face:HTMLElement})[];hand:Map<string,Box>}|null>(null);
 const [banner,setBanner]=useState<{id:number;text:string;sub?:string;tone:"show"|"beat"|"scout"|"end"}|null>(null);
 useEffect(()=>{if(!banner)return;const t=window.setTimeout(()=>setBanner(null),banner.tone==="end"?1600:1250);return()=>window.clearTimeout(t)},[banner]);
 // 一幕刚结束：先留在舞台上看完最后一手和「落幕」，再拉幕布进结算（刷新进来的直接看结算）
 const lastPlayRev=useRef<number|null>(null);
 const [heldRev,setHeldRev]=useState<number|null>(null);
 const justEnded=(v.phase==="score"||v.phase==="over")&&lastPlayRev.current===v.revision-1&&!calm();
 const hold=justEnded&&heldRev!==v.revision;
 const playing=v.phase==="play"||hold;
 useEffect(()=>{if(v.phase==="play")lastPlayRev.current=v.revision},[v.revision,v.phase]);
 useEffect(()=>{if(!hold)return;const t=window.setTimeout(()=>setHeldRev(v.revision),HOLD_MS);return()=>window.clearTimeout(t)},[hold,v.revision]);
 const [publicEdge,setPublicEdge]=useState<{rev:number;side:"左端"|"右端"}|null>(null);
 const previous=useRef(v.revision);const eventPhase=useRef(v.phase);
 const scrollRef=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  // Qualified author/round updates also close any positional preview, never preserve a stale slot.
  setDraft(null);
  // 自己刚出过手（包括挖来又立刻打出、手牌看起来没变的情况）也清掉旧选择
  if(v.event?.actor===me)pick(null)
 },[v.revision,s.gameEpoch,s.mySeat]);
 // 预选的牌只在自己手牌变了（出牌、挖角、换幕）时清掉，别人出牌不打断你提前挑好的组合。
 const handKey=v.hand.map(c=>c.id).join(",");
 useEffect(()=>{pick(null)},[handKey,v.round,v.phase,s.gameEpoch,s.mySeat]);
 useEffect(()=>{setFlip(false);setFocus(null);setShowFinal(false);if(scrollRef.current)scrollRef.current.scrollLeft=0},[v.round,s.gameEpoch]);
 useEffect(()=>{
  const timers:number[]=[];const later=(ms:number,f:()=>void)=>timers.push(window.setTimeout(f,ms));
  const ended=v.phase!==eventPhase.current&&(v.phase==="over"||v.phase==="score");
  if(v.revision!==previous.current&&v.event&&(v.phase==="play"||ended)){
   const e=v.event,t=e.kind==="both"?380:0;
   if(e.kind!=="show")scoutSound("scout",sound);
   // 演出声等牌落到台上再响
   if(e.kind!=="scout")later(t+250,()=>scoutSound("show",sound));
   if(e.captured)later(t+640,()=>scoutSound("collect",sound));
   else if(e.kind!=="show"&&e.original!==undefined&&v.n>2)later(260,()=>scoutSound("ticket",sound));
   if(v.phase==="play"&&v.active===me&&e.actor!==me)later(t+560,()=>{
    scoutSound("turn",sound);buzz(20);
    // 轮到你：手牌整排轻轻抬一下，不用盯着状态行也知道
    scrollRef.current?.querySelectorAll<HTMLElement>(".mc-hand-card .mc-card").forEach((card,i)=>cue(card,"turn-wave",[{transform:"none"},{transform:"translateY(-5px)",offset:.45},{transform:"none"}],280,Math.min(i,12)*24));
   });
  }
  if(ended){
   const r=v.history.at(-1);
   if(justEnded&&r)later(700,()=>setBanner({id:-v.revision,tone:"end",text:r.why==="wentOut"?(r.by===me?"你":chair(r.by))+" 出完了手牌":(r.by===me?"你":chair(r.by))+"的演出没人压得过",sub:"第 "+v.round+" 幕落幕"}));
   later(justEnded?HOLD_MS-480:0,()=>scoutSound(v.phase==="over"?"final":"round",sound));
  }
  previous.current=v.revision;eventPhase.current=v.phase;
  return()=>timers.forEach(t=>window.clearTimeout(t));
 },[v.revision,v.phase,sound]);
 // 一幕落幕后，房主的「开下一幕」稍等片刻，让大家先看清本幕结果。
 const [settled,setSettled]=useState(true);
 useEffect(()=>{
  if(v.phase!=="score")return;
  setSettled(false);const t=window.setTimeout(()=>setSettled(true),hold?HOLD_MS+1600:1600);return()=>window.clearTimeout(t);
 },[v.phase,v.round,hold]);
 // ── 演出：比较上一帧画面（台上牌、手牌位置）和这一帧，用真牌的复制件演出牌的去向 ──
 useLayoutEffect(()=>{
  const table=tableRef.current,layout=table?.closest<HTMLElement>(".mc-layout"),layer=fxRef.current;
  const before=snap.current;
  if(!table||!layout||!playing){
   for(const node of [flightRef.current,coinFlight.current])if(node)runningCues.get(node)?.cancel();
   return;
  }
  const e=v.event;
  if(!e||!before||before.rev===v.revision)return;
  const frame=layout.getBoundingClientRect();
  const at=(el:Element)=>boxOf(el,frame);
  const actorIsMine=e.actor===me,scouted=e.kind!=="show";
  const seat=(i:number)=>layout.querySelector<HTMLElement>('.mc-seat[data-seat="'+i+'"]');
  const actorSeat=seat(e.actor),stageBox=at(table),seatBox=actorSeat?at(actorSeat):stageBox;
  const fresh=before.rev+1===v.revision;
  const nowCards=[...table.querySelectorAll<HTMLElement>(".mc-stage-card[data-id]")];
  const nowIds=new Set(nowCards.map(n=>n.dataset.id!));
  const known=fresh?before.stage:[];
  // 只从相邻两版公开台面推断取了哪一端；挖角并演出会整组换掉台面，看台的人保持中性。
  const missing=e.kind==="scout"?known.filter(c=>!nowIds.has(c.id)):[];
  const sole=missing.length===1?missing[0]:undefined;
  if(sole&&known.length>1){
   if(sole.id===known[0]!.id)setPublicEdge({rev:v.revision,side:"左端"});
   else if(sole.id===known.at(-1)!.id)setPublicEdge({rev:v.revision,side:"右端"});
  }
  const taken=e.card&&actorIsMine?known.find(c=>c.id===e.card!.id):sole;
  const name=actorIsMine?"你":chair(e.actor);
  let t=0;// 下一段演出的起点（毫秒）
  if(scouted){
   const rail=scrollRef.current;
   const mineNode=e.card&&actorIsMine?rail?.querySelector<HTMLElement>('.mc-hand-card[data-id="'+e.card.id+'"]'):null;
   const dest=mineNode?at(mineNode):seatBox;
   if(mineNode&&rail){const r=rail.getBoundingClientRect();dest.x=Math.min(r.right-frame.left-dest.w/2,Math.max(r.left-frame.left+dest.w/2,dest.x))}
   const from=taken??{x:stageBox.x,y:stageBox.y,w:dest.w,h:dest.h};
   const slot=flightRef.current?.querySelector<HTMLElement>(".mc-flight-slot");
   if(slot&&flightRef.current){
    slot.replaceChildren();
    const face=taken?.face.cloneNode(true) as HTMLElement|undefined;
    if(face&&(actorIsMine||e.kind==="scout"))slot.appendChild(face);
    else{const back=document.createElement("span");back.className="mc-flight-back";slot.appendChild(back)}
    const w=mineNode?dest.w:Math.max(40,from.w);
    flightRef.current.style.width=w+"px";
    flyCard(flightRef.current,actorIsMine?"recruit-own":"recruit-public",from,dest,{dur:actorIsMine?420:460,k1:mineNode?1:.42,flip:actorIsMine&&!!e.flipped});
   }
   if(mineNode){
    hideUntil(mineNode.querySelector(".mc-card"),400);
    cue(mineNode.querySelector<HTMLElement>(".mc-card"),"recruit-settle",[{transform:"translateY(-10px)"},{transform:"translateY(2px)",offset:.6},{transform:"none"}],220,400);
   }
   // 台上剩下的牌顺势靠拢
   for(const n of nowCards){const old=known.find(c=>c.id===n.dataset.id);if(old){const b=at(n);slideFrom(n,old.x-b.x,old.y-b.y,300,120)}}
   const paid=e.original===undefined?undefined:seat(e.original);
   if(paid&&v.n>2){
    fly(coinFlight.current,"ticket-earned",taken??stageBox,at(paid),300);
    cue(paid.querySelector<HTMLElement>(".mc-inventory>i")??paid,"ticket-bump",[{transform:"scale(1)"},{transform:"scale(1.45)",offset:.4},{transform:"scale(1)"}],260,260);
   }else if(v.n===2)floatText(layer,seatBox,"−1 券","spend",120);
   if(e.kind==="scout")setBanner({id:v.revision,tone:"scout",text:name+" 挖走"+(taken?" "+(actorIsMine&&e.flipped?taken.down:taken.up):"一张"),sub:v.n===2?"花 1 券":e.original!==undefined?chair(e.original)+" 领 1 券":undefined});
   t=e.kind==="both"?380:0;
  }
  if(e.kind!=="scout"){
   // 旧演出被压下：先被顶起，再飞进出牌人的座位
   const capturedCards=known.filter(c=>!nowIds.has(c.id)&&!(actorIsMine&&e.card&&c.id===e.card.id));
   capturedCards.forEach((c,i)=>ghost(layer,c.face.cloneNode(true),c,seatBox,{kind:"collect-old-show",knock:true,dur:620,delay:t+150+i*50,to1:.34,rot:[i%2?7:-7,i%2?14:-14],fadeOut:true}));
   const landEnd=t+300+nowCards.length*55;
   // 新演出：真牌从手里（自己）或出牌人座位（别人）飞上台，一张接一张落下
   nowCards.forEach((n,i)=>{
    const face=n.querySelector(".mc-card");const dest=at(n);
    const own=actorIsMine?before.hand.get(n.dataset.id!):undefined;
    const from=own??seatBox;
    ghost(layer,face?.cloneNode(true),from,dest,{kind:"show-land",dur:actorIsMine?340:420,delay:t+i*55,from0:own?own.w/dest.w:.4,rot:[actorIsMine?-4:(i%2?-12:10),0],arc:actorIsMine?26:18});
    hideUntil(n,t+i*55+(actorIsMine?340:420));
   });
   cue(table.closest<HTMLElement>(".mc-table-well"),"stage-thump",[{transform:"none"},{transform:"scale(1.012,.982)",offset:.35},{transform:"none"}],240,landEnd-40);
   if(e.captured&&actorSeat){
    cue(actorSeat,"seat-collect",[{transform:"none"},{transform:"translateY(-2px) scale(1.04)",offset:.35},{transform:"none"}],320,t+640);
    floatText(layer,seatBox,"+"+e.captured,"gain",t+600);
   }
   const r=rank(v.stage);
   const what=r?r.n+" 张"+(r.n>1?(r.same?"同点":"顺连"):""):"";
   setBanner({id:v.revision,tone:e.captured?"beat":"show",text:e.kind==="both"?name+" 挖角并演出":e.captured?name+" 压过！":name+" 登台",sub:e.captured?what+" · 收下 "+e.captured+" 张":what});
   // 自己的手牌：剩下的牌合拢
   if(actorIsMine)scrollRef.current?.querySelectorAll<HTMLElement>(".mc-hand-card[data-id]").forEach(n=>{const old=before.hand.get(n.dataset.id!);if(old){const b=at(n);slideFrom(n,old.x-b.x,0,280,t+40)}});
  }
 },[v.revision,me,playing]);
 // 每次画完都记下台面牌面和手牌位置，下一次变化时用来演出（放在演出之后执行）
 useLayoutEffect(()=>{
  const table=tableRef.current,layout=table?.closest<HTMLElement>(".mc-layout");
  if(!table||!layout||!playing){snap.current=null;return}
  const frame=layout.getBoundingClientRect();
  snap.current={rev:v.revision,
   stage:[...table.querySelectorAll<HTMLElement>(".mc-stage-card[data-id]")].map(n=>({id:n.dataset.id!,up:+n.dataset.up!,down:+n.dataset.down!,face:n.querySelector(".mc-card")!.cloneNode(true) as HTMLElement,...boxOf(n,frame)})),
   hand:new Map([...scrollRef.current?.querySelectorAll<HTMLElement>(".mc-hand-card[data-id]")??[]].map(n=>[n.dataset.id!,boxOf(n,frame)]))};
 });
 const possible=!!v.stage.length&&v.owner!==me&&(v.n>2||me!==null&&v.tickets[me]!>0);
 const edge=draft?.end&&v.stage[draft.end==="left"?0:v.stage.length-1];
 const preview=draft&&draft.end&&v.stage.length&&draft.slot!==undefined?scoutPreview(v.hand,v.stage,draft.end,draft.slot,draft.flip):null;
 useLayoutEffect(()=>{
  const rail=scrollRef.current;if(!rail||!preview)return;
  const inserted=rail.querySelector<HTMLElement>(".mc-hand-card.inserted");
  if(!inserted)return;
  const a=rail.getBoundingClientRect(),b=inserted.getBoundingClientRect();
  if(b.left<a.left+6||b.right>a.right-6){
   rail.scrollLeft+=b.left+b.width/2-a.left-a.width/2;
  }
  cue(inserted.querySelector<HTMLElement>(".mc-card"),"slot-preview",[{transform:"translateY(-3px)",opacity:.78},{transform:"none",opacity:1}],167);
 },[draft?.slot,preview?.card.id]);
 useLayoutEffect(()=>{if(draft?.end&&scrollRef.current)scrollRef.current.scrollLeft=0},[draft?.end]);
 const hand=v.phase==="orient"&&flip&&me!==null&&!v.ready[me]?turnHand(v.hand):preview?.hand??v.hand;
 const selected=range?hand.slice(range[0],range[1]+1):[];
 const valid=selected.length>0&&beats(selected,preview?.rest??v.stage);
 // 压不过时帮玩家找出路：包含当前所选、最短的一组能压过的连续牌，在手牌上虚线标出来。
 const target=v.phase==="play"&&!draft&&range&&!valid&&rank(selected)?shows(hand,v.stage).filter(([a,b])=>a<=range[0]&&b>=range[1]).sort((x,y)=>x[1]-x[0]-(y[1]-y[0]))[0]:undefined;
 const anyShow=v.phase==="play"&&!draft&&range&&!valid?shows(hand,v.stage).length>0:false;
 const verdict=range?!rank(selected)?"选中的牌须同点数，或按顺序连续":valid?("可演出 "+selected.length+" 张"):
  target?"再点虚线框里的牌，连成 "+(target[1]-target[0]+1)+" 张就能压过":
  anyShow?"这组压不过。张数多的赢，一样多时同点赢顺连，再比大小":"手里没有能压过的组合"+(possible?"，这回挖角吧":""):
  draft?!draft.end?"先点舞台的左端或右端":!preview?"点手牌间的 ＋，也可以用左右按钮选插位":draft.kind==="scout"?"检查新牌的朝向和位次，再确认挖角":"选相邻手牌演出，或改为只挖角":
  "点牌选中，再点一下取消；点另一张连成一组"+(possible?"":!v.stage.length?" · 台上还没有牌，先演出":v.owner===me?" · 台上是你的演出，这回不能挖角":" · 挖角券用完了，只能演出");
 // 没轮到自己也能先挑牌，轮到时直接按「演出」；挖角流程里仍按原规则限制。
 const canPick=me!==null&&v.phase==="play"&&!room.pending&&(yours?!(draft?.kind==="scout"||draft?.kind==="both"&&!preview):!draft);
 const choose=(i:number,extend=false,from=i)=>{
  if(!canPick){
   // 不能选时也给一点回应，原因写在下方状态行
   if(me!==null&&v.phase==="play"){scoutSound("deny",sound);buzz(18);nudge()}
   return;
  }
  // 点选规则（和常见卡牌游戏一致）：
  // 没选时点一张 = 选中；点已选的牌 = 取消它（区间两端直接缩短，中间则保留较长的一侧）；
  // 点区间外的牌 = 把整组延伸到那张。Shift/方向键仍按锚点扩选。
  let next:[number,number]|null;
  if(extend)next=[picked?.[0]??from,i];
  else if(!range)next=[i,i];
  else if(i>=range[0]&&i<=range[1]){
   const [lo,hi]=range;
   next=lo===hi?null:i===lo?[lo+1,hi]:i===hi?[lo,hi-1]:hi-i>i-lo?[i+1,hi]:[lo,i-1];
  }
  else next=[Math.min(range[0],i),Math.max(range[1],i)];
  if(!next){scoutSound("unpick",sound);buzz(6);pick(null);return}
  const lo=Math.min(...next),hi=Math.max(...next),group=hand.slice(lo,hi+1);
  const shrank=!!range&&hi-lo<range[1]-range[0];
  scoutSound(shrank?"unpick":rank(group)?"pick":"deny",sound);buzz(rank(group)?8:18);
  pick(next);
  // 连不成组：选中的牌轻轻摇一下
  if(!rank(group))requestAnimationFrame(()=>scrollRef.current?.querySelectorAll<HTMLElement>(".mc-hand-card.selected .mc-card").forEach(c=>cue(c,"deny-shake",[{transform:"none"},{transform:"translateX(-3px) rotate(-2deg)"},{transform:"translateX(3px) rotate(2deg)"},{transform:"none"}],220)));
 };
 const buzz=(ms:number)=>{if(sound)try{navigator.vibrate?.(ms)}catch{}};
 const statusRef=useRef<HTMLParagraphElement>(null);
 const nudge=()=>cue(statusRef.current,"status-nudge",[{transform:"none"},{transform:"translateX(-4px)"},{transform:"translateX(3px)"},{transform:"none"}],220);
 const act=(a:ScoutAction)=>void room.act(a);
 const finishScout=(both:boolean)=>{
  if(!draft?.end||draft.slot===undefined)return;
  const data={end:draft.end,flip:draft.flip,slot:draft.slot};
  if(both){if(range&&valid)act({type:"BOTH",...data,from:range[0],to:range[1]})}
  else act({type:"SCOUT",...data})
 };
 const setSlot=(i:number)=>{
  if(!draft)return;const slot=Math.max(0,Math.min(v.hand.length,i));
  setDraft({...draft,slot});pick(null);
 };
 const loading=room.pending?"动作已发送 · 等牌桌确认…":!room.online?"正在恢复连接":null;
 const focusEdge=draft?.end&&edge;
 const twist=()=>{
  if(!draft)return;
  setDraft({...draft,flip:!draft.flip});pick(null);
  cue(stageStripRef.current?.querySelector<HTMLElement>(".mc-strip-value")??tableRef.current?.querySelector<HTMLElement>(".mc-stage-card.marked .mc-card"),"recruit-flip",[{transform:"rotateY(-32deg)",opacity:.75},{transform:"none",opacity:1}],190);
 };
 const roleReady=()=>{
  setFlip(x=>!x);
  cue(scrollRef.current,"whole-hand-flip",[{transform:"perspective(600px) rotateX(-15deg)",opacity:.78},{transform:"none",opacity:1}],225);
 };
 const result=v.history.at(-1);
 const finalView=v.phase==="over"&&showFinal;
 const lastRoundView=v.phase==="over"&&!showFinal;
 const chair=(n:number)=>s.players[n]?.name??"空座";
 const stageRank=rank(v.stage);
 return <div className="mc-layout" data-phase={v.phase} data-scout-draft={draft?.end?(preview?"preview":"slot"):draft?"edge":undefined} onKeyDown={e=>{
  if(e.key==="Escape"&&(yours&&draft||range)){e.preventDefault();setDraft(null);pick(null)}
 }} data-round={v.round} data-revision={v.revision}>
  <aside className="mc-roster" aria-label="玩家席位">
   <div className="mc-side-label"><Icon kind="team"/> 演出名单</div>
   {s.players.map((p,i)=><button type="button" key={p.id} data-seat={i} aria-expanded={focus===i} onClick={()=>setFocus(old=>old===i?null:i)} className={"mc-seat"+(v.active===i&&v.phase==="play"?" turn":"")+(i===me?" mine":"")} aria-label={p.name+"，"+v.counts[i]+"张牌，"+v.points[i]+"分"}>
    <Badge name={p.name} num={i}/><span><strong>{p.name}{i===me&&<em>你</em>}</strong><small>{!p.connected?"暂离":v.phase==="orient"?v.ready[i]?"已就绪":"选方向":i===v.active&&v.phase==="play"?"轮到演出":i===v.owner?"当前组主":"候场"}</small></span>
    <span className="mc-seat-num"><b key={v.points[i]} className="mc-pop">{v.points[i]}</b><small>{v.counts[i]} 张</small><span className="mc-inventory"><BackFan count={v.counts[i]!}/><i aria-hidden="true" title="挖角券">{v.tickets[i]}</i></span></span>
   </button>)}
   {focus!==null&&<div className="mc-seat-detail"><strong>{chair(focus)}</strong><span>手牌 {v.counts[focus]} · 收牌 {v.takes[focus]} · 券 {v.tickets[focus]} · 总分 {v.points[focus]}</span><button onClick={()=>setFocus(null)} aria-label="关闭席位详情"><Icon kind="close"/></button></div>}
  </aside>
  <main className="mc-main">
   {v.phase==="orient"&&<div className="mc-orient">
    <span className="mc-kicker">第 {v.round} 幕 · 朝向选择</span>
    <h1>今晚，用哪一面登台？</h1>
    <p>整叠转过来，手牌从另一端排起。确定后，本轮不能再翻整手或改序。</p>
    {directionWait&&<p className="mc-offline-note" role="status">{chair(directionWait.seat)} 断线 · {left(directionWait.deadline)} 秒后保留发牌方向</p>}
    <div className="mc-orient-controls">
     {me!==null&&!v.ready[me]?<><button className="mc-dark-btn" onClick={roleReady}><Icon kind="rotate"/> 整手掉转</button><button className="mc-primary" disabled={!room.online||room.pending} onClick={()=>act({type:"LOCK",flip})}>锁定方向 <Icon kind="arrow"/></button></>:<span role="status">等演员检查好手牌 · {v.ready.filter(Boolean).length}/{v.n}</span>}
    </div>
   </div>}
   {playing&&<div className={"mc-stage"+(yours?" yours":"")+(focusEdge?" compressed-draft":"")+(hold?" ending":"")}>
    {focusEdge&&draft&&<div className="mc-draft-stage-strip" ref={stageStripRef}>
     <div><small>已选舞台{draft.end==="left"?"左端":"右端"}</small><b className="mc-strip-value">主 {draft.flip?focusEdge.down:focusEdge.up} · 备 {draft.flip?focusEdge.up:focusEdge.down}</b></div>
     <button className="mc-dark-btn" type="button" onClick={()=>{setDraft({kind:draft.kind,flip:false});pick(null)}}>重选牌端</button>
    </div>}
    <div className="mc-stage-meta">
     <div><small>台上演出</small><h2 key={v.owner??"none"} className="mc-owner">{v.stage.length&&v.owner!==null?chair(v.owner):"舞台等开场"}</h2></div>
     <span className={"mc-turn"+(yours?" self":"")} key={v.active}>{yours?"轮到你":chair(v.active)+" 的回合"}{turnWait&&<small className="mc-offline-clock">断线 · {left(turnWait.deadline)} 秒</small>}</span>
    </div>
    <div className="mc-table-well" data-stage-density={v.stage.length>3?"many":"short"} style={{"--mc-stage-n":Math.max(1,v.stage.length)} as React.CSSProperties}>
    <div className="mc-table-cards" ref={tableRef} aria-label="当前演出组合">
     {v.stage.length?v.stage.map((card,i)=>{
      const side=i===0?"left":i===v.stage.length-1?"right":undefined;
      const chosen=draft?.end&&i===(draft.end==="left"?0:v.stage.length-1);
      return <button type="button" key={card.id} className={"mc-stage-card"+(chosen?" marked":"")} aria-label={(side==="left"?"挖左端":side==="right"?"挖右端":"台上")+ " " +card.up+"／"+card.down}
       data-end={side} data-id={card.id} data-up={card.up} data-down={card.down} disabled={!draft||!side||!enabled} onClick={()=>{if(side&&draft){setDraft({kind:draft.kind,end:side,flip:false});pick(null)}}}><CardFace card={card}/>{side&&draft&&<span className="mc-edge">{side==="left"?"左端":"右端"}</span>}</button>
     }):<div className="mc-stage-empty"><span>✶</span><strong>等待第一场演出</strong><small>空台可以演出任意合法组。</small></div>}
    </div>
    {stageRank&&<span className="mc-rank">{stageRank.n} 张{stageRank.n>1?" · "+(stageRank.same?"同点":"顺连"):"单牌"}</span>}
    </div>
    {v.event&&<div className="mc-event" key={v.revision} aria-live="polite">
     {autoNotice&&autoNotice.kind!=="LOCK"?"断线代行动 · ":""}{v.event.kind==="show"?"演出":v.event.kind==="scout"?"挖角":"挖角并演出"} · {chair(v.event.actor)} {publicEdge?.rev===v.revision?"从"+publicEdge.side+"取牌 · ":""}{v.event.played?.length?"上台 "+v.event.played.length+" 张":v.n===2?"花 1 券，还是同一人":v.event.original!==undefined?chair(v.event.original)+" +1 券":""}
     {!!v.event.captured&&<span className="mc-collect"><Icon kind="cards"/> 收下 {v.event.captured} 张</span>}
    </div>}
    {banner&&<div className="mc-banner" key={"banner"+banner.id} data-tone={banner.tone} aria-hidden="true"><b>{banner.text}</b>{banner.sub&&<small>{banner.sub}</small>}</div>}
    {hold&&<div className="mc-curtain drop" aria-hidden="true"><i/><i/></div>}
   </div>}
   <div className="mc-flight mc-recruit-flight" ref={flightRef} aria-hidden="true">
    {/* 牌面复制件由演出代码放进来；React 不管这个格子的内容 */}
    <span className="mc-flight-slot" data-motion={v.event&&v.event.kind!=="show"&&v.event.actor!==me?"public-recruit":undefined}/>
   </div>
   <div className="mc-fx" ref={fxRef} aria-hidden="true"/>
   <div className="mc-flight mc-ticket-flight" ref={coinFlight} aria-hidden="true"><span>+1</span></div>
   {(v.phase==="score"||v.phase==="over")&&!hold&&result&&<div className={"mc-score"+(justEnded?" curtained":"")} data-testid="scout-score">
    <span className="mc-kicker"><span aria-hidden="true">✦</span> 谢幕 · {v.round}/{v.n}</span>
    <h1 className={finalView?"mc-stamp":undefined} key={finalView?"final":"round"}>{finalView?(winners(v.points).length>1?"并列冠军":"今晚的冠军"):"第 "+v.round+" 幕落幕"}</h1>
    {finalView&&<strong className="mc-winner">{winners(v.points).map(chair).join("、")}</strong>}
    <p>{chair(result.by)}{result.why==="wentOut"?"演完了手中最后一张牌":"的演出没有被压过，本轮免扣余牌"}</p>
    {finalView?<FinalBoard points={v.points} history={v.history} chair={chair} me={me}/>:<div className="mc-score-table" role="region" aria-label="本轮记分">
     <table><thead><tr><th>玩家</th><th>收牌</th><th>{v.n===2?"余券":"领券"}</th><th>手罚</th><th>本轮</th>{!lastRoundView&&<th>总分</th>}</tr></thead>
     <tbody>{result.rows.map((x,i)=><tr key={i} className={i===me?"mine":""} style={{"--i":i} as React.CSSProperties}><th>{chair(i)}</th><td>+{x.takes}</td><td>+{x.chips}</td><td>{x.penalty?"−"+x.penalty:"0"}</td><td className={x.delta>0?"up":x.delta<0?"down":undefined}><Count to={x.delta} sign delay={(justEnded?560:120)+i*60}/></td>{!lastRoundView&&<td><Count from={x.total-x.delta} to={x.total} delay={(justEnded?660:220)+i*60}/></td>}</tr>)}</tbody></table>
     <small className="mc-score-key">收牌、券各 +1 · 手中余牌每张 −1</small>
    </div>}
    {lastRoundView?<button className="mc-primary" onClick={()=>setShowFinal(true)}>看整局结果 <Icon kind="arrow"/></button>:host&&v.phase==="score"?<button className="mc-primary" disabled={room.pending||!room.online||!settled} onClick={()=>act({type:"NEXT"})}>开下一幕 <Icon kind="arrow"/></button>
    :host&&v.phase==="over"&&!s.party?<button className="mc-primary" disabled={room.pending||!room.online} onClick={()=>act({type:"REMATCH"})}>原房号再来一局 <Icon kind="arrow"/></button>
    :<small>{v.phase==="score"?(s.players.find(p=>p.id===s.hostId)?.connected?"等房主发下一轮":"房主暂离，回来后可开下一幕"):s.party?"可点上方「派对房」返回，再开始一局":"这桌演出已经结束"}</small>}
    {justEnded&&<div className="mc-curtain open" aria-hidden="true"><i/><i/></div>}
    {finalView&&<Confetti mine={me!==null&&winners(v.points).includes(me)}/>}
   </div>}
   {me!==null&&(playing||v.phase==="orient")&&<div className="mc-shelf" style={{"--mc-hand-n":Math.max(1,hand.length)} as React.CSSProperties}>
    {draft&&<div className="mc-draft">
      <div><strong>{draft.kind==="both"?"挖角并演出":"挖角预览"}</strong><small>{!edge?"点舞台左端或右端":draft.slot===undefined?"可换朝向，接着点手牌间隔":"位置 "+(draft.slot+1)+" · 尚未提交"}{edge&&"　"+(draft.flip?edge.down:edge.up)+"／"+(draft.flip?edge.up:edge.down)}</small></div>
      {edge&&<button className="mc-dark-btn" onClick={twist}><Icon kind="rotate"/>换面</button>}
      {edge&&<button className="mc-dark-btn mc-low-reedge" aria-label="重选牌端" onClick={()=>{setDraft({kind:draft.kind,flip:false});pick(null)}}>牌端</button>}
      <button className="mc-dark-btn" aria-label="取消挖角" onClick={()=>{setDraft(null);pick(null)}}><Icon kind="close"/>取消</button>
    </div>}
    {draft?.end&&<div className="mc-gap-nav"><button aria-label="前一个插位" onClick={()=>setSlot((draft.slot??1)-1)}><Icon kind="left"/></button><span>插在第 {draft.slot===undefined?"–":draft.slot+1} / {v.hand.length+1} 个间隔</span><button aria-label="后一个插位" onClick={()=>setSlot((draft.slot??-1)+1)}><Icon kind="right"/></button></div>}
    <div className="mc-hand-tag"><span><Icon kind="cards"/> 我的手牌 <b>{hand.length}</b></span>{range?
     <button type="button" className={"mc-picked-count"+(valid?" legal":"")} aria-label={"已选 "+selected.length+" 张，点此全部取消"} onClick={()=>{pick(null);scoutSound("unpick",sound);buzz(6)}}>已选 {selected.length} 张 <Icon kind="close"/></button>:
     <small>左右滑看牌序 <span aria-hidden="true">⇆</span></small>}</div>
    <div className="mc-hand" ref={scrollRef} aria-label="我的手牌" data-testid="scout-hand" data-pick={range?(valid?"ok":"bad"):undefined} data-sending={room.pending&&range?"":undefined} data-waiting={!yours&&v.phase==="play"?"":undefined}>
     {(draft?.end&&!preview?v.hand:hand).map((card,i)=><React.Fragment key={card.id}>
      {draft?.end&&!preview&&<button className="mc-slot" type="button" data-gap={i} aria-label={"插在第 "+(i+1)+" 个间隔"} onClick={()=>setSlot(i)}>＋</button>}
      <button type="button" className={"mc-hand-card"+(range&&i>=range[0]&&i<=range[1]?" selected":target&&i>=target[0]&&i<=target[1]?" suggest":"")+(preview?.card.id===card.id?" inserted":"")}
       aria-label={"手牌 "+(i+1)+"：主数 "+card.up+"，备用 "+card.down} data-id={card.id} data-up={card.up} data-down={card.down}
       aria-pressed={!!range&&i>=range[0]&&i<=range[1]} onClick={e=>choose(i,e.shiftKey)}
       onKeyDown={e=>{
        if(e.key!=="ArrowRight"&&e.key!=="ArrowLeft")return;
        e.preventDefault();
        const next=Math.max(0,Math.min(hand.length-1,i+(e.key==="ArrowRight"?1:-1)));
        if(e.shiftKey)choose(next,true,i);
        const target=scrollRef.current?.querySelectorAll<HTMLButtonElement>(".mc-hand-card")[next];
        target?.focus({preventScroll:true});target?.scrollIntoView({block:"nearest",inline:"nearest",behavior:"instant"});
       }}>
       <CardFace card={card}/></button></React.Fragment>)}
     {draft?.end&&!preview&&<button className="mc-slot" type="button" data-gap={v.hand.length} aria-label={"插在第 "+(v.hand.length+1)+" 个间隔"} onClick={()=>setSlot(v.hand.length)}>＋</button>}
    </div>
   </div>}
   {me!==null&&v.phase==="play"&&<div className="mc-command" data-testid="scout-command">
     {draft&&preview&&<div className="mc-dock-preview" aria-live="polite">
      <span className="mc-preview-pair" aria-hidden="true"><b>{preview.card.up}</b><small>{preview.card.down}</small></span>
      <strong>插在第 {draft.slot!+1} 个间隔</strong>
      <span>主数 {preview.card.up} · 备数 {preview.card.down}</span>
     </div>}
     <p role="status" ref={statusRef} className={"mc-status"+(!loading&&range?(valid?" ok":" bad"):"")}>{loading??(yours?verdict:range?verdict+" · 等轮到你":chair(v.active)+" 正在操作 · 可以先挑好牌")}</p>
     {draft? <div className="mc-actions">
      {!!preview&&draft.kind==="both"&&<button className="mc-dark-btn" disabled={!enabled} onClick={()=>finishScout(false)}>改为只挖角</button>}
      {!!preview&&<button className="mc-dark-btn" onClick={()=>{setDraft({...draft,slot:undefined});pick(null)}}>重选插位</button>}
      <button className="mc-primary" disabled={!enabled||!preview||draft.kind==="both"&&!valid} onClick={()=>finishScout(draft.kind==="both")}>{draft.kind==="both"?"确认挖角并演出":"确认挖角"}</button>
     </div>:<div className="mc-actions">
      <button className="mc-primary" data-ready={enabled&&valid?"":undefined} disabled={!enabled||!valid} onClick={()=>range&&act({type:"SHOW",from:range[0],to:range[1]})}><Icon kind="show"/>演出</button>
      <button className="mc-dark-btn" disabled={!enabled||!possible} onClick={()=>{setDraft({kind:"scout",flip:false});pick(null)}}><Icon kind="scout"/>挖角{v.n===2&&<small>{v.tickets[me]}券</small>}</button>
      {v.n>2&&<button className="mc-dark-btn" aria-label="挖角并演出" aria-describedby={!v.both[me]?"mc-both-used":undefined} disabled={!enabled||!possible||!v.both[me]} onClick={()=>{setDraft({kind:"both",flip:false});pick(null)}}><Icon kind="ticket"/>挖角并演出{!v.both[me]&&<small id="mc-both-used">本幕已用</small>}</button>}
     </div>}
   </div>}
  </main>
 </div>
}
function ScoutInvite({code,party}:{code:string;party:boolean}) {
 const [manual,setManual]=useState<ReturnType<typeof scoutInvitation>|null>(null);
 const [status,setStatus]=useState("");
 const [copying,setCopying]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null);
 const value=useRef<HTMLInputElement>(null);
 const trigger=useRef<HTMLButtonElement>(null);
 useEffect(()=>{
  if(!manual)return;
  const d=dialog.current;d?.showModal();
  // iOS can select a read-only input through the explicit selection button or long press.
  return ()=>{if(d?.open)d.close()};
 },[manual]);
 const select=()=>{
  const input=value.current;if(!input)return;
  input.focus({preventScroll:true});input.select();input.setSelectionRange(0,input.value.length);
 };
 const dismiss=()=>dialog.current?.close();
 async function share(){
  const item=scoutInvitation(location.href,code,party);
  if(item.kind==="link"){
   setCopying(true);setStatus("");
   try{
    const clipboard=navigator.clipboard;
    if(typeof clipboard?.writeText==="function"){
     await clipboard.writeText(item.value);
     setStatus("入场链接已复制");return;
    }
   }catch{/* Restricted clipboard: offer the same safe link for manual copying. */}
   finally{setCopying(false)}
  }
  setStatus(item.kind==="link"?"无法自动复制，请手动复制":item.kind==="code"?"本机地址不能分享，请发送房号":"请使用派对房的邀请入口");
  setManual(item);
 }
 return <div className="mc-invite">
  <small>马戏房号</small><b data-testid="scout-code">{code}</b>
  <button ref={trigger} className="mc-dark-btn" type="button" disabled={copying} onClick={()=>void share()}>{copying?"正在复制…":"复制入场链接"}</button>
  <small className="mc-invite-status" role="status">{status}</small>
  {manual&&<dialog className="mc-rules mc-invite-dialog" ref={dialog} aria-label="手动分享邀请"
   onClose={()=>{setManual(null);setStatus("已关闭手动分享");trigger.current?.focus()}}
   onClick={e=>{if(e.currentTarget===e.target)dismiss()}}>
   <article><header><h2>手动分享邀请</h2><button type="button" className="mc-flat" onClick={dismiss} autoFocus>关闭</button></header>
    <p>{manual.kind==="link"?"此浏览器不能自动复制。可以先选中文本，再用 Ctrl／⌘ + C 或手机长按复制。":
        manual.kind==="code"?(party?"这个网址只在本机可用。请朋友用可访问的本站地址打开派对房，再输入下面的派对房号。":"这个网址只在本机可用。请朋友用可访问的本站地址打开，再在大厅输入下面的房号。"):
        "当前页面没有可供分享的派对房号。请回派对房，通过那里的邀请入口发送给朋友。"}</p>
    {manual.kind!=="party-help"&&<><label>{manual.kind==="link"?"入场链接":party?"派对房号":"房号"}
      <input ref={value} type="text" readOnly autoComplete="off" value={manual.value}/></label>
      <button type="button" className="mc-primary" onClick={select}>选中文本</button></>}
   </article>
  </dialog>}
 </div>;
}
export function ScoutCircus(credentials:{code?:string;token?:string}={}){
 const room=useScoutRoom(credentials),s=room.snapshot;
 const [name,changeName]=useState(getNickname()||""),[invite,setInvite]=useState("");
 const roomPanel=useRef<HTMLDialogElement>(null);
 const [roomMember,setRoomMember]=useState<string|null>(null);
 const [rules,setRules]=useState(false),[sound,setSound]=useState(()=>{try{const own=localStorage.getItem("scout-sound");return own?own!=="off":localStorage.getItem("dp-sound")!=="0"}catch{return true}});
 const host=s?.mySeat!==null&&s?.mySeat!==undefined&&s.players[s.mySeat]?.id===s.hostId;
 const chosen=()=>{setNickname(name);return name};
 useEffect(()=>{if(room.error)scoutSound("deny",sound)},[room.error]);
 const roomTarget=s?.players.find(p=>p.id===roomMember&&p.seat!==s.mySeat);
 const admin=async(type:"TRANSFER"|"REMOVE",target:string)=>{
  if(await room.act({type,target}))setRoomMember(null);
 };
 return <TokenRoomLifecycle socket={room.socketRef.current} game="scout" code={s?.code??""} host={!!host&&!s?.party} party={s?.party} tokenKey={"scout-seat-"+(s?.code??"")} buttonClass="mc-flat" actionTarget="#mc-shared-room-actions" mySeatId={s?.mySeat!=null?s.players[s.mySeat]?.id:null} players={s?.players} inGame={!!s?.view}><div className={"mc-app"+(credentials.code?" mc-party":"")}>
  <header className="mc-head">
   <div className="mc-brand"><span className="mc-star">✶</span><div><strong>马戏星探</strong><small>暖金剧场 · 今夜演出</small></div></div>
   {s?.view&&<span className="mc-round">第 <b>{s.view.round}</b> / {s.view.n} 幕</span>}
   <nav>
    <button className="mc-flat" aria-label={sound?"关闭音效":"开启音效"} aria-pressed={!sound} data-off={sound?undefined:""} onClick={()=>{const on=!sound;setSound(on);try{localStorage.setItem("scout-sound",on?"on":"off")}catch{};scoutSound("pick",on)}}><Icon kind="sound"/>{sound?"音效开":"音效关"}</button>
    <button className="mc-flat" onClick={()=>setRules(true)}><Icon kind="rules"/>规则</button>
    {!credentials.code&&(s?.mySeat!==null&&s?.mySeat!==undefined?
      <button className="mc-flat" type="button" aria-label="房间管理" onClick={()=>{setRoomMember(null);roomPanel.current?.showModal()}}>房间</button>:
      <a className="mc-flat" href="/" aria-label="返回大厅">大厅</a>)}
   </nav>
  </header>
  {s?.view&&s.mySeat===null&&!s.party&&<section className="mc-spectator">
    <label>接回座位的昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" onChange={e=>changeName(e.target.value)}/></label>
    <button className="mc-dark-btn" disabled={!name.trim()||room.pending||!room.online} onClick={()=>void room.claim(chosen())}>接回原座位</button>
  </section>}
  {!!room.error&&<p className="mc-error" role="alert" key={room.error}>{room.error}<button aria-label="关闭提示" onClick={()=>room.setError("")}>×</button></p>}
  {!s ? <main className="mc-home">
   <div className="mc-home-art" aria-hidden="true"><small>今夜开演</small><span>✷</span><div className="mc-home-fan"><CardFace card={{id:"1",up:2,down:8}}/><CardFace card={{id:"2",up:5,down:6}}/><CardFace card={{id:"3",up:9,down:4}}/></div></div>
   <section className="mc-doors"><span className="mc-kicker">2—5 人牌桌</span><h1>今晚谁登台？</h1><p>出一手漂亮的牌，或去对手那边挖走你缺的团员。</p>
   {!!room.notice&&<p className="mc-notice" role="status" data-testid="scout-notice">{room.notice}</p>}
   <label>你的昵称<input value={name} maxLength={NICKNAME_MAX} onChange={e=>changeName(e.target.value)} autoComplete="nickname" placeholder="在海报上签个名"/></label>
   <button className="mc-primary" disabled={!room.online||room.pending||!name.trim()} onClick={()=>void room.create(chosen())}>创建马戏房 <Icon kind="arrow"/></button>
   <label>已有房号<input value={invite} maxLength={4} onChange={e=>setInvite(e.target.value.toUpperCase())} placeholder="4 位房号"/></label>
   <button className="mc-dark-btn" disabled={!room.online||room.pending||!name.trim()||invite.length!==4} onClick={()=>void room.join(invite,chosen())}>按房号入场</button>
   </section>
  </main>:s.view?<Stage key={s.gameEpoch} room={room} sound={sound}/>:<main className="mc-lobby">
   <section className="mc-callboard"><span className="mc-kicker">候场区</span><h1>今晚的马戏团</h1>
    <ScoutInvite key={s.code} code={s.code} party={s.party}/>
    <p>2 人：双人挖角；3–5 人：经典演出。完整局每人做一次开场首家。</p>
   </section>
   <section className="mc-lobby-seats"><h2>已到场 <span>{s.players.length}/5</span></h2>
    {s.players.map((p,i)=><div className="mc-lobby-person" key={p.id} data-bot={p.bot?"":undefined}><Badge name={p.name} num={i}/><b>{p.name}</b>{p.bot&&<em className="mc-bot-tag">人机</em>}<small>{p.id===s.hostId?"房主":p.bot?"随时可开":p.ready?"已就绪":"等准备"}</small>{host&&p.bot&&<button type="button" className="mc-bot-remove" disabled={room.pending||!room.online} onClick={()=>void room.act({type:"REMOVE_BOT",target:p.id})}>移除</button>}</div>)}
    {host&&s.players.length<5&&<button type="button" className="mc-add-bot" data-testid="scout-add-bot" disabled={room.pending||!room.online} onClick={()=>void room.act({type:"ADD_BOT"})}>＋ 加一个人机</button>}
    {s.mySeat===null?<><label>入座昵称<input value={name} maxLength={NICKNAME_MAX} onChange={e=>changeName(e.target.value)}/></label><button className="mc-primary" disabled={!name.trim()||room.pending||!room.online||s.party} onClick={()=>void room.claim(chosen())}>加入本桌</button></>
    :host?<><small role="status">{s.players.length<2?"至少两位玩家才能开场，可以加人机":s.players.some(p=>!p.connected)?"等所有人回桌，或在房间管理移出空座":s.players.some(p=>p.id!==s.hostId&&!p.ready)?"等其他演员准备":"可以开始演出"}</small><button className="mc-primary" disabled={room.pending||!room.online||s.players.length<2||s.players.some(p=>p.id!==s.hostId&&!p.bot&&(!p.ready||!p.connected))} onClick={()=>void room.act({type:"START"})}>开始演出 <Icon kind="arrow"/></button></>
    :<button className="mc-primary" disabled={room.pending||!room.online} onClick={()=>void room.act({type:"READY_LOBBY"})}>{s.players[s.mySeat].ready?"取消准备":"我准备好了"}</button>}
   </section>
  </main>}
  {!credentials.code&&<dialog className="mc-rules mc-room-panel" ref={roomPanel} aria-label="房间管理">
   <article>
    <header><h2>房间管理</h2><button className="mc-flat" onClick={()=>roomPanel.current?.close()}>关闭</button></header>
    {room.pending?<p role="status">正在等待牌桌确认…</p>:room.error&&<p className="mc-room-note" role="alert">{room.error}</p>}
    <a className="mc-flat" href="/">回大厅（保留座位）</a>
    {s?.mySeat!=null&&!s.view&&<button className="mc-dark-btn" disabled={room.pending||!room.online} onClick={()=>{if(window.confirm("退出候场并让出座位？"))void room.act({type:"LEAVE"}).then(ok=>{if(ok)roomPanel.current?.close()})}}>退出候场并让座</button>}
    {host&&s&&!s.party&&s.players.some(p=>p.seat!==s.mySeat&&!p.bot)&&<section className="mc-host-menu">
     <strong>管理座位</strong>
     <div className="mc-host-names">{s.players.filter(p=>p.seat!==s.mySeat&&!p.bot).map(p=><button key={p.id} className="mc-dark-btn" type="button" aria-pressed={p.id===roomMember} onClick={()=>setRoomMember(p.id)}>{p.name}</button>)}</div>
     {roomTarget&&<div className="mc-host-confirm">
      <button className="mc-dark-btn" disabled={room.pending||!room.online||!roomTarget.connected} onClick={()=>{if(window.confirm("把房主交给「"+roomTarget.name+"」？座次与手牌不变。"))void admin("TRANSFER",roomTarget.id)}}>转让房主</button>
      <button className="mc-danger" disabled={room.pending||!room.online||!!s.view&&s.view.phase!=="over"} onClick={()=>{if(window.confirm("移出「"+roomTarget.name+"」？旧座位不能恢复。"+(s.view?"旧局将关闭并回到候场。":"")))void admin("REMOVE",roomTarget.id)}}>移出玩家</button>
      {!!s.view&&s.view.phase!=="over"&&<small>进行中不能移出玩家，以免破坏这场演出。</small>}
      {!roomTarget.connected&&<small>只能把房主交给在线玩家。</small>}
     </div>}
    </section>}
    <div id="mc-shared-room-actions" />
   </article>
  </dialog>}
  {rules&&<Rules close={()=>setRules(false)}/>}
 </div></TokenRoomLifecycle>
}