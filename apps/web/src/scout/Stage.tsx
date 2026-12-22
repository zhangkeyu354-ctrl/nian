import React,{useEffect,useLayoutEffect,useRef,useState} from "react";
import type {useScoutRoom} from "./net.ts";
import {rank,beats,shows,turnHand,scoutPreview,winners,type Card} from "../../../../packages/scout/src/index.ts";
import type {ScoutAction} from "../../../../packages/shared/src/scout-protocol.ts";
import {Badge,CardFace,Confetti,Icon,StageSet,themes} from "./art.tsx";
import {boxOf,calm,cue,floatText,ghost,hideUntil,slideFrom,type Box} from "./fx.ts";
import {Particles} from "./particles.ts";
import {scoutSound} from "./sfx.ts";

type Conn=ReturnType<typeof useScoutRoom>;
type Range=[number,number];
type End="left"|"right";
/** both 分两步：先放好挖来的牌（placed=false），再从新手牌里选要演出的一组。 */
type Draft={kind:"scout"|"both";end?:End;flip:boolean;slot?:number;placed?:boolean};
type Banner={id:number;text:string;sub?:string;tone:"show"|"beat"|"scout"|"end";tier?:number};

/** 落幕停留：看完最后一手 → 横幅 → 幕布合上，再进结算 */
const HOLD_MS=2100;
/** 手牌窄于这个宽度就改成左右滑动，不再继续压窄 */
const MIN_CARD=23.5;
const PAPER=[themes[0]!,themes[3]!,"#fff3d8",themes[6]!,themes[9]!];
const GOLD=["#ffc94a","#fff3d8","#f39c2d"];
const SHOUT=["","","","好戏！","满堂彩！","轰动全场！"];

/** 数字从 from 滚到 to；减少动态时直接显示终值。 */
function Count({to,from=0,sign=false,delay=0}:{to:number;from?:number;sign?:boolean;delay?:number}){
 const [shown,setShown]=useState(()=>calm()?to:from);
 useEffect(()=>{
  if(calm()||from===to){setShown(to);return}
  let raf=0;const start=performance.now()+delay;
  const step=(now:number)=>{
   const k=Math.min(1,Math.max(0,(now-start)/520)),e=1-(1-k)**3;
   setShown(Math.round(from+(to-from)*e));
   if(k<1)raf=requestAnimationFrame(step);
  };
  raf=requestAnimationFrame(step);return()=>cancelAnimationFrame(raf);
 },[to,from,delay]);
 return <>{sign&&shown>0?"+":shown<0?"−":""}{Math.abs(shown)}</>
}
type History={rows:{delta:number}[]}[];
const signed=(n:number)=>(n>0?"+":n<0?"−":"")+Math.abs(n);
const placeOf=(points:number[],p:number)=>1+points.filter(x=>x>p).length;

/** 领奖台：第三、第二、第一依次升起，冠军最后揭晓。 */
function Podium({points,chair}:{points:number[];chair:(n:number)=>string}){
 const top=points.map((p,i)=>({p,i,place:placeOf(points,p)})).sort((a,b)=>b.p-a.p||a.i-b.i).slice(0,3);
 const order=top.length===3?[top[1]!,top[0]!,top[2]!]:[...top].reverse();
 return <div className="mc-podium" aria-hidden="true">{order.map(({p,i,place})=><div key={i} data-place={place} style={{"--d":[0,1350,700,150][place]+"ms"} as React.CSSProperties}>
  {place===1&&<svg className="mc-crown" viewBox="0 0 48 32"><path d="M4 28 1 7l13 9L24 2l10 14 13-9-3 21Z" fill="#ffc94a" stroke="#2a1636" strokeWidth="2.5" strokeLinejoin="round"/></svg>}
  <Badge name={chair(i)} num={i}/><strong>{chair(i)}</strong><span className="mc-block"><b>{place}</b><small>{signed(p).replace("+","")} 分</small></span>
 </div>)}</div>
}
/** 整局结算：按总分排名次（同分同名次），每幕得分逐列列出。 */
function FinalBoard({points,history,chair,me}:{points:number[];history:History;chair:(n:number)=>string;me:number|null}){
 const order=points.map((p,i)=>({p,i})).sort((a,b)=>b.p-a.p||a.i-b.i);
 return <div className="mc-score-table mc-final-board" role="region" aria-label="整局排名">
  <table><thead><tr><th className="mc-place-h">名次</th><th>玩家</th>{history.map((_,r)=><th key={r}>第{r+1}幕</th>)}<th>总分</th></tr></thead>
  <tbody>{order.map(({p,i},row)=><tr key={i} className={(i===me?"mine":"")+(placeOf(points,p)===1?" champion":"")} style={{"--i":row} as React.CSSProperties}>
   <td className="mc-place"><span>{placeOf(points,p)}</span></td><th>{chair(i)}</th>
   {history.map((h,r)=><td key={r}>{signed(h.rows[i]!.delta)}</td>)}
   <td>{signed(p).replace("+","")}</td></tr>)}</tbody></table>
 </div>
}

export function Stage({room,sound}:{room:Conn;sound:boolean}){
 const s=room.snapshot!,v=s.view!,me=s.mySeat,host=me!==null&&s.players[me]?.id===s.hostId;
 const yours=me===v.active&&v.phase==="play",enabled=yours&&room.online&&!room.pending;
 const chair=(n:number)=>s.players[n]?.name??"空座";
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
 const turnWait=waitList.find(w=>w.mode==="play"),directionWait=waitList.find(w=>w.mode==="orient");
 const [picked,pick]=useState<Range|null>(null);
 const range:Range|null=picked?[Math.min(...picked),Math.max(...picked)]:null;
 const [storedDraft,rememberDraft]=useState<(Draft&{revision:number})|null>(null);
 const draft=storedDraft?.revision===v.revision&&yours?storedDraft:null;
 const setDraft=(next:Draft|null)=>rememberDraft(next?{...next,revision:v.revision}:null);

 const layoutRef=useRef<HTMLDivElement>(null),stageRef=useRef<HTMLDivElement>(null),tableRef=useRef<HTMLDivElement>(null);
 const railRef=useRef<HTMLDivElement>(null),fxRef=useRef<HTMLDivElement>(null),statusRef=useRef<HTMLParagraphElement>(null);
 const canvasRef=useRef<HTMLCanvasElement>(null),dust=useRef<Particles|null>(null);
 useEffect(()=>{const p=canvasRef.current?new Particles(canvasRef.current):null;dust.current=p;return()=>{p?.stop();dust.current=null}},[]);

 const [banner,setBanner]=useState<Banner|null>(null);
 useEffect(()=>{if(!banner)return;const t=window.setTimeout(()=>setBanner(null),banner.tone==="end"?1700:banner.tier?1600:1300);return()=>window.clearTimeout(t)},[banner]);
 // 一幕刚结束：先留在舞台上看完最后一手和「落幕」，再合上幕布进结算（刷新进来的直接看结算）
 const lastPlayRev=useRef<number|null>(null);
 const [heldRev,setHeldRev]=useState<number|null>(null);
 const justEnded=(v.phase==="score"||v.phase==="over")&&lastPlayRev.current===v.revision-1&&!calm();
 const hold=justEnded&&heldRev!==v.revision;
 const playing=v.phase==="play"||hold;
 useEffect(()=>{if(v.phase==="play")lastPlayRev.current=v.revision},[v.revision,v.phase]);
 useEffect(()=>{if(!hold)return;const t=window.setTimeout(()=>setHeldRev(v.revision),HOLD_MS);return()=>window.clearTimeout(t)},[hold,v.revision]);
 const [publicEdge,setPublicEdge]=useState<{rev:number;side:"左端"|"右端"}|null>(null);
 const previous=useRef(v.revision),eventPhase=useRef(v.phase);

 // 发牌：每幕开场把手牌一张张发下来
 const [dealing,setDealing]=useState(()=>v.phase==="orient"&&!calm());
 useEffect(()=>{
  if(v.phase!=="orient"||calm())return;
  setDealing(true);
  const n=v.hand.length,timers=Array.from({length:n},(_,i)=>window.setTimeout(()=>scoutSound("deal",sound),120+i*55));
  timers.push(window.setTimeout(()=>setDealing(false),n*55+620));
  return()=>timers.forEach(t=>window.clearTimeout(t));
 },[v.round,s.gameEpoch]);

 useEffect(()=>{
  setDraft(null);
  // 自己刚出过手（包括挖来又立刻打出、手牌看起来没变的情况）也清掉旧选择
  if(v.event?.actor===me)pick(null)
 },[v.revision,s.gameEpoch,s.mySeat]);
 // 预选的牌只在自己手牌变了（出牌、挖角、换幕）时清掉，别人出牌不打断你提前挑好的组合。
 const handKey=v.hand.map(c=>c.id).join(",");
 useEffect(()=>{pick(null)},[handKey,v.round,v.phase,s.gameEpoch,s.mySeat]);
 useEffect(()=>{setFlip(false);setFocus(null);setShowFinal(false);if(railRef.current)railRef.current.scrollLeft=0},[v.round,s.gameEpoch]);

 const buzz=(ms:number|number[])=>{if(sound)try{navigator.vibrate?.(ms)}catch{/* 不支持震动 */}};
 // ── 声音和提示跟着演出的节拍走 ──
 useEffect(()=>{
  const timers:number[]=[];const later=(ms:number,f:()=>void)=>timers.push(window.setTimeout(f,ms));
  const ended=v.phase!==eventPhase.current&&(v.phase==="over"||v.phase==="score");
  if(v.revision!==previous.current&&v.event&&(v.phase==="play"||ended)){
   const e=v.event,t=e.kind==="both"?520:0,n=e.played?.length??0;
   if(e.kind!=="show")scoutSound("scout",sound);
   if(e.kind!=="scout"){
    for(let i=0;i<n;i++)later(t+300+i*70,()=>scoutSound("show",sound));
    if(n>=3)later(t+300+n*70,()=>{scoutSound(n>=4?"cheer":"big",sound);if(e.actor===me)buzz([20,40,30])});
   }
   if(e.captured)later(t+760,()=>scoutSound("collect",sound));
   else if(e.kind==="scout"&&v.n>2)later(420,()=>scoutSound("ticket",sound));
   if(v.phase==="play"&&v.active===me&&e.actor!==me)later(t+760,()=>{
    scoutSound("turn",sound);buzz(20);
    // 轮到你：手牌从左到右掀起一道波浪
    railRef.current?.querySelectorAll<HTMLElement>(".mc-hand-card:not(.selected) .mc-card").forEach((card,i)=>cue(card,"turn-wave",[{transform:"none"},{transform:"translateY(-9px)",offset:.45},{transform:"none"}],340,Math.min(i,14)*28));
   });
  }
  if(ended){
   const r=v.history.at(-1);
   if(justEnded&&r)later(850,()=>setBanner({id:-v.revision,tone:"end",text:"第 "+v.round+" 幕落幕",sub:(r.by===me?"你":chair(r.by))+(r.why==="wentOut"?"出完了手牌":"的演出没人压得过")}));
   later(justEnded?HOLD_MS-650:0,()=>scoutSound("round",sound));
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

 const possible=v.phase==="play"&&!!v.stage.length&&v.owner!==me&&me!==null&&(v.n>2||v.tickets[me]!>0);
 const edge=draft?.end?v.stage[draft.end==="left"?0:v.stage.length-1]:undefined;
 const preview=draft?.end&&edge&&draft.slot!==undefined?scoutPreview(v.hand,v.stage,draft.end,draft.slot,draft.flip):null;
 /** 正在给挖来的牌找位置：点牌是挪位置，不是选牌 */
 const placing=!!preview&&!draft?.placed;
 const hand=v.phase==="orient"&&flip&&me!==null&&!v.ready[me]?turnHand(v.hand):preview?.hand??v.hand;
 const selected=range?hand.slice(range[0],range[1]+1):[];
 const valid=selected.length>0&&beats(selected,preview?.rest??v.stage);
 // 压不过时帮玩家找出路：包含当前所选、最短的一组能压过的连续牌，在手牌上虚线标出来。
 const legalShows=range&&!valid&&v.phase==="play"&&!draft?shows(hand,v.stage):[];
 const target=range&&rank(selected)?legalShows.filter(([a,b])=>a<=range[0]&&b>=range[1]).sort((x,y)=>x[1]-x[0]-(y[1]-y[0]))[0]:undefined;
 const verdict=range?!rank(selected)?"选中的牌须同点数，或按顺序连续":valid?"可演出 "+selected.length+" 张 · 往上一甩也能出":
  target?"再点虚线框里的牌，连成 "+(target[1]-target[0]+1)+" 张就能压过":
  legalShows.length?"这组压不过。张数多的赢，一样多时同点赢顺连，再比大小":draft?"这组压不过台上剩下的牌":"手里没有能压过的组合"+(possible?"，这回挖角吧":""):
  draft?!draft.end?"点台上左端或右端的牌，也可以直接拖下来":placing?"点哪张就插到哪，点新牌换面":!preview?"拖到手牌里要插的位置再松手":"选相邻手牌一起演出":
  "点牌或横滑手牌，选出一组"+(!v.stage.length?" · 台上还没有牌，先演出":possible?" · 也能拖走台上两端的牌":v.owner===me?" · 台上是你的演出，这回不能挖角":" · 挖角券用完了，只能演出");
 const loading=room.pending?"动作已发送 · 等牌桌确认…":!room.online?"正在恢复连接":null;
 // 没轮到自己也能先挑牌，轮到时直接按「演出」。
 const canPick=me!==null&&v.phase==="play"&&!room.pending&&!placing&&(!draft||!!draft.placed);
 const nudge=()=>cue(statusRef.current,"status-nudge",[{transform:"none"},{transform:"translateX(-4px)"},{transform:"translateX(3px)"},{transform:"none"}],220);
 const refuse=()=>{if(me!==null&&v.phase==="play"){scoutSound("deny",sound);buzz(18);nudge()}};
 const shakeSelected=()=>requestAnimationFrame(()=>railRef.current?.querySelectorAll<HTMLElement>(".mc-hand-card.selected .mc-card").forEach(c=>cue(c,"deny-shake",[{transform:"translateY(-12px)"},{transform:"translate(-3px,-12px) rotate(-2deg)"},{transform:"translate(3px,-12px) rotate(2deg)"},{transform:"translateY(-12px)"}],220)));
 const setRange=(next:Range|null,quiet=false)=>{
  if(!next){scoutSound("unpick",sound);buzz(6);pick(null);return}
  const lo=Math.min(...next),hi=Math.max(...next),good=!!rank(hand.slice(lo,hi+1));
  const shrank=!!range&&hi-lo<range[1]-range[0];
  scoutSound(shrank?"unpick":good||quiet?"pick":"deny",sound);buzz(good?8:14);
  pick(next);
  if(!good&&!quiet)shakeSelected();
 };
 const choose=(i:number,extend=false,from=i)=>{
  if(!canPick){refuse();return}
  // 没选时点一张 = 选中；点已选的牌 = 取消它（两端直接缩短，中间则保留较长的一侧）；
  // 点区间外的牌 = 把整组延伸到那张。Shift/方向键仍按锚点扩选。
  let next:Range|null;
  if(extend)next=[picked?.[0]??from,i];
  else if(!range)next=[i,i];
  else if(i>=range[0]&&i<=range[1]){
   const [lo,hi]=range;
   next=lo===hi?null:i===lo?[lo+1,hi]:i===hi?[lo,hi-1]:hi-i>i-lo?[i+1,hi]:[lo,i-1];
  }
  else next=[Math.min(range[0],i),Math.max(range[1],i)];
  setRange(next);
 };
 const act=(a:ScoutAction)=>room.act(a);
 const playSelected=()=>{
  if(!enabled||!range||!valid)return null;
  if(!draft)return act({type:"SHOW",from:range[0],to:range[1]});
  if(!draft.end||draft.slot===undefined)return null;
  return act({type:"BOTH",end:draft.end,flip:draft.flip,slot:draft.slot,from:range[0],to:range[1]});
 };
 const confirmScout=()=>{if(draft?.end&&draft.slot!==undefined)void act({type:"SCOUT",end:draft.end,flip:draft.flip,slot:draft.slot})};
 const beginScout=(kind:Draft["kind"],end?:End)=>{
  const only=v.stage.length===1?"left":undefined,at=end??only;
  setDraft({kind,flip:false,end:at,slot:at?v.hand.length:undefined});pick(null);
  scoutSound("pick",sound);buzz(8);
 };
 const setSlot=(i:number)=>{
  if(!draft)return;const slot=Math.max(0,Math.min(v.hand.length,i));
  if(slot===draft.slot)return;
  setDraft({...draft,slot});scoutSound("place",sound);buzz(6);
 };
 const twist=()=>{
  if(!draft)return;
  setDraft({...draft,flip:!draft.flip});pick(null);scoutSound("flip",sound);buzz(8);
  requestAnimationFrame(()=>cue(railRef.current?.querySelector<HTMLElement>(".mc-hand-card.inserted .mc-card"),"recruit-flip",[{transform:"translateY(-12px) rotate(-180deg)"},{transform:"translateY(-12px)"}],320));
 };
 /** 放位置时点一张手牌：新牌就挪到那张牌现在的位置，不用瞄准缝隙；点新牌自己是换面。 */
 const placeAt=(k:number)=>{if(k===draft?.slot)twist();else setSlot(k)};
 const flipping=useRef(false);
 const flipHand=()=>{flipping.current=true;setDealing(false);setFlip(x=>!x);scoutSound("flip",sound);buzz(12)};

 // ── 手势：手牌上横滑选一组、上甩演出；拖挖来的牌换位置；从台上直接拖牌下来 ──
 const [railWidth,setRailWidth]=useState(0),[railHeight,setRailHeight]=useState(0);
 const wellRef=useRef<HTMLDivElement>(null),[well,setWell]=useState({w:360,h:260,gap:6,spare:50,max:152});
 useLayoutEffect(()=>{
  const el=wellRef.current;if(!el)return;
  const read=()=>{const c=getComputedStyle(el),v=(k:string)=>+c.getPropertyValue(k);setWell({w:el.clientWidth,h:el.clientHeight,gap:v("--wg"),spare:v("--wd"),max:v("--wm")})};read();
  const ro=new ResizeObserver(read);ro.observe(el);return()=>ro.disconnect();
 },[playing]);
 /** 台上每张牌的宽度：放得下整组，又不顶到幕布 */
 const stageW=Math.max(22,Math.round(Math.min((well.w-6)/Math.max(1,v.stage.length)-well.gap,(well.h-well.spare)*.715,well.max)*10)/10);
 const railShown=me!==null&&(playing||v.phase==="orient");
 useLayoutEffect(()=>{
  const rail=railRef.current;if(!rail)return;
  const read=()=>{setRailWidth(rail.clientWidth);setRailHeight(rail.clientHeight)};read();
  const ro=new ResizeObserver(read);ro.observe(rail);return()=>ro.disconnect();
 },[railShown]);
 const scrolls=railWidth>0&&(railWidth-8)/Math.max(1,hand.length)<MIN_CARD;
 const handW=scrolls?28:Math.max(22,Math.round(Math.min(railWidth/Math.max(1,hand.length),(railHeight-14)*.68+5)-4));
 const live=useRef({canPick,placing,range,valid,enabled,hand,setRange,setSlot,playSelected,beginScout,setDraft,pick,draft,refuse});
 live.current={canPick,placing,range,valid,enabled,hand,setRange,setSlot,playSelected,beginScout,setDraft,pick,draft,refuse};
 const dragged=useRef(0),stopDrag=useRef<(()=>void)|null>(null);
 useEffect(()=>()=>stopDrag.current?.(),[]);
 const track=(id:number,move:(e:PointerEvent)=>void,end:(e:PointerEvent,ok:boolean)=>void)=>{
  stopDrag.current?.();
  const onMove=(e:PointerEvent)=>{if(e.pointerId===id)move(e)};
  const finish=(e:PointerEvent)=>{if(e.pointerId!==id)return;stop();end(e,e.type==="pointerup")};
  const stop=()=>{window.removeEventListener("pointermove",onMove);window.removeEventListener("pointerup",finish);window.removeEventListener("pointercancel",finish);stopDrag.current=null};
  window.addEventListener("pointermove",onMove);window.addEventListener("pointerup",finish);window.addEventListener("pointercancel",finish);
  stopDrag.current=stop;
 };
 const indexAt=(x:number)=>{
  let best=-1,gap=Infinity;
  railRef.current?.querySelectorAll(".mc-hand-card").forEach((el,i)=>{const r=el.getBoundingClientRect(),d=Math.abs(r.left+r.width/2-x);if(d<gap){gap=d;best=i}});
  return best;
 };
 const slotAt=(x:number)=>[...railRef.current?.querySelectorAll(".mc-hand-card:not(.inserted)")??[]].filter(el=>{const r=el.getBoundingClientRect();return r.left+r.width/2<x}).length;
 const releaseHand=()=>{const rail=railRef.current;if(!rail)return;delete rail.dataset.drag;rail.style.removeProperty("--dx");rail.style.removeProperty("--dy")};
 const onHandDown=(e:React.PointerEvent)=>{
  if(e.button||scrolls||v.phase!=="play")return;
  const x0=e.clientX,y0=e.clientY,from=indexAt(x0);if(from<0)return;
  let mode:""|"range"|"play"|"move"|"dead"="",last=from;
  track(e.pointerId,ev=>{
   const L=live.current,dx=ev.clientX-x0,dy=ev.clientY-y0,rail=railRef.current;if(!rail)return;
   if(!mode){
    if(Math.hypot(dx,dy)<9)return;
    if(L.placing)mode="move";
    else if(!L.canPick)mode="dead";
    else if(dy<-8&&-dy>Math.abs(dx)){
     mode="play";
     if(!L.range||from<L.range[0]||from>L.range[1])L.setRange([from,from],true);
    }else if(Math.abs(dx)>=Math.abs(dy)){mode="range";L.setRange([from,from],true)}
    else return;
    if(mode==="dead"){L.refuse();return}
   }
   if(mode==="range"){const i=indexAt(ev.clientX);if(i!==last){last=i;L.setRange([from,i],true)}}
   else if(mode==="move"){const k=slotAt(ev.clientX);L.setSlot(k)}
   else if(mode==="play"){
    rail.dataset.drag=L.valid&&L.enabled&&dy<-54?"go":"lift";
    rail.style.setProperty("--dx",dx*.9+"px");rail.style.setProperty("--dy",Math.min(0,dy)+"px");
   }
  },(ev,ok)=>{
   if(!mode)return;
   dragged.current=performance.now();
   if(mode!=="play")return;
   const L=live.current,sent=ok&&ev.clientY-y0<-54?L.playSelected():null;
   // 出手后牌留在松手的地方，等牌桌确认再从那里飞上台；没成功就弹回手里
   if(sent)void sent.finally(releaseHand);
   else{releaseHand();if(ok&&ev.clientY-y0<-54)L.refuse()}
  });
 };
 const onStageDown=(e:React.PointerEvent<HTMLButtonElement>,end:End|undefined)=>{
  if(e.button||!end||!enabled||!possible||draft?.placed)return;
  const node=e.currentTarget,x0=e.clientX,y0=e.clientY,kind=draft?.kind??"scout";
  let g:HTMLElement|null=null,ox=0,oy=0;
  track(e.pointerId,ev=>{
   const layout=layoutRef.current,rail=railRef.current;if(!layout||!rail)return;
   if(!g){
    if(Math.hypot(ev.clientX-x0,ev.clientY-y0)<9)return;
    const r=node.getBoundingClientRect();ox=r.left-x0;oy=r.top-y0;
    g=document.createElement("div");g.className="mc-ghost held";g.style.width=r.width+"px";
    g.appendChild(node.querySelector(".mc-card")!.cloneNode(true));fxRef.current?.appendChild(g);
    live.current.setDraft({kind,end,flip:false});live.current.pick(null);scoutSound("scout",sound);buzz(8);
   }
   const f=layout.getBoundingClientRect(),over=ev.clientY>rail.getBoundingClientRect().top-34;
   g.style.transform=`translate(${ev.clientX+ox-f.left}px,${ev.clientY+oy-f.top}px) rotate(4deg)`;
   g.style.opacity=over?"0":"1";
   const d=live.current.draft;if(!d)return;
   if(over)live.current.setSlot(slotAt(ev.clientX));
   else if(d.slot!==undefined)live.current.setDraft({...d,slot:undefined});
  },()=>{
   if(!g)return;
   g.remove();dragged.current=performance.now();
   // 没拖进手牌就松手 = 放回台上
   if(live.current.draft?.slot===undefined)live.current.setDraft(null);
  });
 };

 // ── 演出：比较上一帧画面（台上牌、手牌位置）和这一帧，用真牌的复制件演出牌的去向 ──
 const snap=useRef<{rev:number;stage:(Box&Card&{face:HTMLElement})[];hand:Map<string,Box>}|null>(null);
 useLayoutEffect(()=>{
  const table=tableRef.current,layout=layoutRef.current,stage=stageRef.current,layer=fxRef.current,before=snap.current,e=v.event;
  if(!table||!layout||!stage||!playing||!e||!before||before.rev===v.revision)return;
  const frame=layout.getBoundingClientRect(),P=dust.current;
  // 位置先一次量完再动手改画面，免得边改边量反复重排
  const boxes=new Map<Element,Box>(),at=(el:Element)=>{let b=boxes.get(el);if(!b)boxes.set(el,b=boxOf(el,frame));return b};
  layout.querySelectorAll(".mc-seat,.mc-stage-card[data-id],.mc-set,.mc-table-cards,.mc-hand-card[data-id]").forEach(at);
  // 写入放到本次提交的读数都结束之后（仍在绘制前），一次出牌只排一次版
  queueMicrotask(()=>{
  const mine=e.actor===me,seat=(i:number)=>layout.querySelector<HTMLElement>('.mc-seat[data-seat="'+i+'"]');
  const actorSeat=seat(e.actor),stageBox=at(table),seatBox=actorSeat?at(actorSeat):stageBox;
  const nowCards=[...table.querySelectorAll<HTMLElement>(".mc-stage-card[data-id]")],nowIds=new Set(nowCards.map(n=>n.dataset.id!));
  const known=before.rev+1===v.revision?before.stage:[];
  // 只从相邻两版公开台面推断取了哪一端；挖角并演出会整组换掉台面，看台的人保持中性。
  const missing=e.kind==="scout"?known.filter(c=>!nowIds.has(c.id)):[],sole=missing.length===1?missing[0]:undefined;
  if(sole&&known.length>1){
   if(sole.id===known[0]!.id)setPublicEdge({rev:v.revision,side:"左端"});
   else if(sole.id===known.at(-1)!.id)setPublicEdge({rev:v.revision,side:"右端"});
  }
  const taken=e.card&&mine?known.find(c=>c.id===e.card!.id):sole,name=mine?"你":chair(e.actor);
  // ── 灯光：追光从出牌人那侧扫进来，跟着牌落点走，演完收暗。平时两束都是灭的。 ──
  const set=stage.querySelector<HTMLElement>(".mc-set"),setBox=set?at(set):stageBox;
  const lamp=(q:string)=>set?.querySelector<HTMLElement>(q);
  const follow=(points:number[],o:{start:number;step:number;hold:number;tier:number;y:number;color:string})=>{
   if(!set)return;
   const L=setBox.x-setBox.w/2,T=setBox.y-setBox.h/2,enter=300,leave=520,total=enter+(points.length-1)*o.step+o.hold+leave,k=(ms:number)=>Math.min(1,ms/total);
   const soft="cubic-bezier(.35,0,.25,1)",from=seatBox.x<stageBox.x?-1:1,mid=(points[0]!+points.at(-1)!)/2;
   [".mc-beam.l",".mc-beam.r"].forEach((q,i)=>{
    const beam=lamp(q);if(!beam)return;
    const bx=L+setBox.w*(i?.8:.2),aim=(x:number)=>-Math.atan2(x-bx,o.y-T)*57.3,side=i?1:-1;
    const frames:Keyframe[]=[{transform:`rotate(${aim(stageBox.x+(from===side?from*stageBox.w*.75:side*stageBox.w*.95))}deg)`,opacity:0,easing:soft}];
    points.forEach((x,n)=>frames.push({transform:`rotate(${aim(x)}deg)`,opacity:1,offset:k(enter+n*o.step),easing:soft}));
    const landed=enter+(points.length-1)*o.step;
    if(o.tier)for(let n=1;n<=o.tier;n++)frames.push({transform:`rotate(${aim(mid+(n%2?side:-side)*stageBox.w*(.16+o.tier*.05))}deg)`,opacity:1,offset:k(landed+o.hold*n/(o.tier+1)),easing:soft});
    frames.push({transform:`rotate(${aim(mid)}deg)`,opacity:.9,offset:k(landed+o.hold),easing:soft},{transform:`rotate(${aim(mid)}deg)`,opacity:0});
    cue(beam,"follow-spot",frames,total,o.start,"linear");
   });
   const px=setBox.x;
   cue(lamp(".mc-pool"),"pool",[{transform:`translateX(${(seatBox.x-px)*.6}px) scale(.55)`,opacity:0,easing:soft},...points.map((x,n)=>({transform:`translateX(${x-px}px) scale(.8)`,opacity:1,offset:k(enter+n*o.step),easing:soft})),
    {transform:`translateX(${mid-px}px) scale(${1.05+o.tier*.12})`,opacity:1,offset:k(enter+(points.length-1)*o.step+o.hold*.6),easing:soft},{transform:`translateX(${mid-px}px) scale(1)`,opacity:0}],total,o.start,"linear");
   cue(lamp(".mc-dim"),"house-dim",[{opacity:0,easing:soft},{opacity:.62+o.tier*.08,offset:k(enter),easing:"linear"},{opacity:.62+o.tier*.08,offset:k(enter+(points.length-1)*o.step+o.hold*.7),easing:soft},{opacity:0}],total,o.start,"linear");
   if(o.tier){
    const wash=lamp(".mc-wash");wash?.style.setProperty("--c",o.color);
    cue(wash,"wash",[{opacity:0},{opacity:.5+o.tier*.15,offset:.18},{opacity:.25,offset:.5},{opacity:.4+o.tier*.12,offset:.68},{opacity:0}],o.hold+leave,o.start+enter+(points.length-1)*o.step,"ease-in-out");
   }
  };
  let t=0;// 下一段演出的起点（毫秒）
  if(e.kind!=="show"){
   const node=e.card&&mine?railRef.current?.querySelector<HTMLElement>('.mc-hand-card[data-id="'+e.card.id+'"]'):null;
   const dest=node?at(node):{...seatBox,w:44,h:64};
   const from=taken??{...stageBox,w:dest.w,h:dest.h};
   let face:HTMLElement;
   if(taken&&(mine||e.kind==="scout"))face=taken.face.cloneNode(true) as HTMLElement;
   else{face=document.createElement("span");face.className="mc-card mc-back"}
   const g=ghost(layer,face,from,dest,{kind:mine?"recruit-own":"recruit-public",dur:mine?520:600,base:"from",to1:dest.w/from.w,arc:46,rot:[mine?-6:8,mine&&e.flipped?180:mine?0:14],fadeOut:!mine});
   if(!mine&&g)g.dataset.motion="public-recruit";
   if(e.kind==="scout")follow([from.x],{start:0,step:0,hold:260,tier:0,y:from.y,color:themes[0]!});
   if(node&&e.kind==="scout")hideUntil(node,480);
   P?.burst(from.x,from.y,{count:10,kind:"star",colors:GOLD,speed:170,size:6,life:600,gravity:260});
   P?.later(mine?500:560,()=>P.burst(dest.x,dest.y,{count:mine?14:8,kind:"star",colors:GOLD,speed:190,size:6,life:650}));
   const paid=e.original===undefined?undefined:seat(e.original);
   if(paid&&v.n>2){
    const coin=document.createElement("span");coin.className="mc-coin";coin.textContent="+1";
    ghost(layer,coin,{...from,w:30,h:30},{...at(paid),w:30,h:30},{kind:"ticket-earned",dur:480,delay:80,rot:[0,360],arc:30,to1:.8});
    cue(paid.querySelector<HTMLElement>(".mc-tickets"),"ticket-bump",[{transform:"scale(1)"},{transform:"scale(1.7)",offset:.4},{transform:"scale(1)"}],340,520);
   }else if(v.n===2)floatText(layer,seatBox,"−1 券","spend",120);
   if(e.kind==="scout")setBanner({id:v.revision,tone:"scout",text:name+" 挖走"+(taken?" "+(mine&&e.flipped?taken.down:taken.up):"一张"),sub:v.n===2?"花 1 券":e.original!==undefined?chair(e.original)+" 领 1 券":undefined});
   for(const n of nowCards){const old=known.find(c=>c.id===n.dataset.id);if(old){const b=at(n);slideFrom(n,old.x-b.x,old.y-b.y,360,120)}}
   t=e.kind==="both"?520:0;
  }
  if(e.kind!=="scout"){
   const n=nowCards.length,tier=Math.min(3,Math.max(0,n-2));
   // 旧演出被压下：先被顶起，再打着旋飞进出牌人的座位
   known.filter(c=>!nowIds.has(c.id)&&!(mine&&e.card&&c.id===e.card.id)).forEach((c,i)=>ghost(layer,c.face.cloneNode(true),c,seatBox,{kind:"collect-old-show",knock:true,dur:640,delay:t+40+i*45,to1:.3,rot:[i%2?9:-9,i%2?200:-200],fadeOut:true}));
   const flight=mine?380:460,gap=70,landEnd=t+flight+(n-1)*gap;
   // 新演出：真牌从手里（自己）或出牌人座位（别人）飞上台，一张接一张拍下
   nowCards.forEach((node,i)=>{
    const dest=at(node),own=mine?before.hand.get(node.dataset.id!):undefined,start=t+i*gap;
    ghost(layer,node.querySelector(".mc-card")?.cloneNode(true),own??seatBox,dest,{kind:"show-land",dur:flight,delay:start,from0:own?own.w/dest.w:.35,rot:[own?-5:(i%2?-24:20),0],arc:own?40:26,slam:true});
    hideUntil(node,start+flight);
    cue(node.querySelector<HTMLElement>(".mc-card"),"land-squash",[{transform:"scale(1.1,.9)"},{transform:"scale(.97,1.04)",offset:.45},{transform:"none"}],240,start+flight);
    P?.later(start+flight-20,()=>{
     const foot=dest.y+dest.h/2;
     P.burst(dest.x,foot,{count:6,kind:"dust",colors:["#ffe9c4"],speed:120,spread:2.6,size:6,life:480,gravity:-30,width:dest.w});
     if(tier)P.burst(dest.x,dest.y,{count:6+tier*5,colors:PAPER,speed:230+tier*70,size:7,width:dest.w*.6});
    });
   });
   P?.later(landEnd,()=>P.ring(stageBox.x,(nowCards[0]?at(nowCards[0]).y+at(nowCards[0]).h/2:stageBox.y),70+n*34,"#ffe2a0"));
   cue(stage,"stage-thump",[{transform:"none"},{transform:`translateY(${2+tier*2}px) scale(${1+tier*.004})`,offset:.25},{transform:`translateY(${-1-tier}px)`,offset:.55},{transform:"none"}],260+tier*60,landEnd-30);
   follow(nowCards.map(node=>at(node).x),{start:Math.max(0,t+flight-300),step:gap,hold:420+tier*330,tier,y:nowCards[0]?at(nowCards[0]).y:stageBox.y,color:themes[(v.stage[0]?.up??1)-1]!});
   [".mc-lamps",".mc-marquee"].forEach((q,i)=>cue(lamp(q),"lamps",tier?[{opacity:.55},{opacity:1,offset:.1},{opacity:.35,offset:.28},{opacity:1,offset:.46},{opacity:.4,offset:.64},{opacity:1,offset:.8},{opacity:.55}]:[{opacity:.55},{opacity:1,offset:.25},{opacity:.55}],tier?700+tier*260:520,landEnd+i*90,"ease-in-out"));
   if(tier)nowCards.forEach((node,i)=>cue(node.querySelector<HTMLElement>(".mc-glint i"),"glint",[{transform:"translateX(-70%)",opacity:1},{transform:"translateX(70%)",opacity:1}],620,landEnd+180+i*90,"ease-in-out"));
   if(tier>=2)P?.later(landEnd+40,()=>{
    const w=stageBox.w/2,top=stageBox.y-stageBox.h*.1;
    for(const side of [-1,1])P.burst(stageBox.x+side*w,top+stageBox.h*.5,{count:tier===3?26:14,kind:tier===3?"streamer":"paper",colors:PAPER,angle:-Math.PI/2-side*.6,spread:.9,speed:tier===3?620:480,size:8,life:1500});
    P.burst(stageBox.x,top,{count:16,kind:"star",colors:GOLD,speed:330,size:8,life:1000});
   });
   if(e.captured&&actorSeat){
    cue(actorSeat,"seat-collect",[{transform:"none"},{transform:"translateY(-3px) scale(1.09)",offset:.35},{transform:"none"}],360,t+800);
    floatText(layer,seatBox,"+"+e.captured,"gain",t+780);
    P?.later(t+800,()=>P.burst(seatBox.x,seatBox.y,{count:12,kind:"star",colors:GOLD,speed:190,size:6,life:600}));
   }
   const r=rank(v.stage),what=r?r.n>1?r.n+" 张"+(r.same?"同点":"顺连"):"单张 "+r.low:"";
   const did=e.kind==="both"?name+" 挖角并演出":e.captured?name+" 压过！":name+" 登台";
   const shout=SHOUT[Math.min(5,n)]||"";
   setBanner({id:v.revision,tone:e.captured?"beat":"show",tier:shout?tier:0,text:shout||did,sub:[shout?did:"",what,e.captured?"收下 "+e.captured+" 张":""].filter(Boolean).join(" · ")});
  }
  });
 },[v.revision,me,playing]);
 useLayoutEffect(()=>{
  const table=tableRef.current,layout=layoutRef.current;
  if(!table||!layout||!playing){snap.current=null;return}
  const frame=layout.getBoundingClientRect();
  snap.current={rev:v.revision,
   stage:[...table.querySelectorAll<HTMLElement>(".mc-stage-card[data-id]")].map(n=>({id:n.dataset.id!,up:+n.dataset.up!,down:+n.dataset.down!,face:n.querySelector<HTMLElement>(".mc-card")!,...boxOf(n,frame)})),
   hand:new Map([...railRef.current?.querySelectorAll<HTMLElement>(".mc-hand-card[data-id]")??[]].map(n=>[n.dataset.id!,boxOf(n.querySelector(".mc-card")!,frame)]))};
 });
 // 手牌只要换了位置就滑过去：合拢、让位、挪插位、整手掉转都走这里
 const spots=useRef(new Map<string,number>()),spotsWidth=useRef(0);
 const order=hand.map(c=>c.id).join(",");
 useLayoutEffect(()=>{
  const old=spots.current,now=new Map<string,number>(),turned=flipping.current;flipping.current=false;
  // 转屏或窗口变宽时直接归位，不拿旧屏幕的位置来滑
  const resized=spotsWidth.current!==railWidth;spotsWidth.current=railWidth;
  railRef.current?.querySelectorAll<HTMLElement>(".mc-hand-card[data-id]").forEach(n=>{
   const x=n.offsetLeft;now.set(n.dataset.id!,x);
   const was=old.get(n.dataset.id!);
   if(was===undefined||resized||calm())return;
   if(turned)n.animate([{transform:`translateX(${was-x}px) rotate(-180deg)`},{transform:`translate(${(was-x)/2}px,-26px) rotate(-90deg)`,offset:.5},{transform:"none"}],{duration:520,easing:"cubic-bezier(.45,.05,.25,1)"});
   else slideFrom(n,was-x,0,230);
  });
  spots.current=now;
 },[order,railWidth]);
 useLayoutEffect(()=>{
  // 手牌多到要滑动时，让新插入的牌保持在视野里
  const rail=railRef.current,node=rail?.querySelector<HTMLElement>(".mc-hand-card.inserted");
  if(rail&&node&&scrolls)rail.scrollLeft=node.offsetLeft-rail.clientWidth/2+node.offsetWidth/2;
 },[draft?.slot,scrolls]);

 const result=v.history.at(-1);
 // 落幕停留时席位上还是旧总分，新分数留到结算页揭晓
 const pointsOf=(i:number)=>v.points[i]!-(hold?result?.rows[i]?.delta??0:0);
 const finalView=v.phase==="over"&&showFinal,lastRoundView=v.phase==="over"&&!showFinal;
 // 冠军揭晓：鼓点跟着名次升起，冠军亮相时撒花
 const openFinal=()=>{
  setShowFinal(true);
  if(calm()){scoutSound("final",sound);return}
  scoutSound("drum",sound);
  const P=dust.current;
  P?.later(1450,()=>{
   scoutSound("final",sound);scoutSound("cheer",sound);buzz([30,60,60]);
   const w=canvasRef.current?.clientWidth??0,h=canvasRef.current?.clientHeight??0;
   for(const x of [.08,.92])P.burst(w*x,h*.62,{count:46,kind:"paper",colors:themes,angle:-Math.PI/2+(x<.5?.45:-.45),spread:.8,speed:820,size:9,life:2000});
   P.burst(w/2,h*.3,{count:26,kind:"star",colors:GOLD,speed:420,size:9,life:1300});
  });
 };
 // 谢幕追光：两束光各自寻人，冠军升起时一起锁定，随后只轻轻呼吸
 useEffect(()=>{
  const set=stageRef.current?.querySelector<HTMLElement>(".mc-set"),champ=stageRef.current?.querySelector<HTMLElement>('.mc-podium [data-place="1"]');
  if(!finalView||!set||!champ||calm())return;
  const f=set.getBoundingClientRect(),c=boxOf(champ,f),soft="cubic-bezier(.45,0,.3,1)",running:Animation[]=[];
  // 冠军这时还没升起，量到的位置带着入场位移，用高度的一半抵掉
  const x=f.width/2,y=Math.min(c.y,f.height*.5);
  set.querySelectorAll<HTMLElement>(".mc-beam").forEach((beam,i)=>{
   const s=i?1:-1,aim=s*Math.atan2(f.width*.3,y)*57.3,at=(d:number,o:number,offset?:number):Keyframe=>({transform:`rotate(${aim+d}deg)`,opacity:o,offset,easing:soft});
   running.push(beam.animate([at(-s*46,0,0),at(-s*30,.8,.15),at(s*16,.8,.45),at(-s*22,.8,.72),at(0,1,1)],{duration:1650,fill:"both"}),
    beam.animate([{transform:`rotate(${aim}deg)`,opacity:1},{transform:`rotate(${aim+s*3}deg)`,opacity:.72}],{duration:2600,delay:1650,iterations:Infinity,direction:"alternate",easing:"ease-in-out"}));
  });
  return()=>running.forEach(a=>a.cancel());
 },[finalView]);
 const stageRank=rank(v.stage);
 const edgeOf=(i:number):End|undefined=>i===0?"left":i===v.stage.length-1?"right":undefined;
 const canBoth=v.n>2&&me!==null&&!!v.both[me];
 const cancel=()=>{setDraft(null);pick(null);scoutSound("unpick",sound)};

 return <div className="mc-layout" ref={layoutRef} data-phase={v.phase} data-scout-draft={draft?preview?placing?"slot":"preview":"edge":undefined} data-yours={yours?"":undefined} data-hand={railShown?"":undefined} onKeyDown={e=>{
  if(e.key==="Escape"&&(yours&&draft||range)){e.preventDefault();setDraft(null);pick(null)}
 }} data-round={v.round} data-revision={v.revision}>
  <aside className="mc-roster" aria-label="玩家席位">
   {s.players.map((p,i)=><button type="button" key={p.id} data-seat={i} aria-expanded={focus===i} onClick={()=>setFocus(old=>old===i?null:i)} className={"mc-seat"+(v.active===i&&v.phase==="play"?" turn":"")+(i===me?" mine":"")+(p.connected?"":" away")} aria-label={p.name+"，"+v.counts[i]+"张牌，"+v.tickets[i]+"张券，"+v.points[i]+"分"}>
    <Badge name={p.name} num={i}/>
    <span className="mc-seat-name"><strong>{p.name}{i===me&&<em>你</em>}</strong><small>{!p.connected?"暂离":v.phase==="orient"?v.ready[i]?"已就绪":"选方向":i===v.active&&v.phase==="play"?"轮到演出":i===v.owner&&playing?"台上演出":"候场"}</small></span>
    <span className="mc-seat-num"><b key={pointsOf(i)} className="mc-pop">{pointsOf(i)}</b><small>分</small></span>
    <span className="mc-seat-stock" aria-hidden="true"><i className="mc-cards-left">{v.counts[i]}</i><i className="mc-tickets">{v.tickets[i]}</i></span>
   </button>)}
   {focus!==null&&<div className="mc-seat-detail"><strong>{chair(focus)}</strong><span>手牌 {v.counts[focus]} · 收牌 {v.takes[focus]} · 券 {v.tickets[focus]} · 总分 {v.points[focus]}</span><button onClick={()=>setFocus(null)} aria-label="关闭席位详情"><Icon kind="close"/></button></div>}
  </aside>
  <main className="mc-stage" ref={stageRef}>
   <StageSet/>
   {v.phase==="orient"&&<div className="mc-orient" key={"o"+v.round}>
    <span className="mc-kicker">第 {v.round} 幕 · 共 {v.n} 幕</span>
    <h1>今晚用哪一面登台？</h1>
    <p>左上角的大数字才算数。整手可以掉头一次，锁定后这一幕不能再翻，也不能换顺序。</p>
    {directionWait&&<p className="mc-offline-note" role="status">{chair(directionWait.seat)} 断线 · {left(directionWait.deadline)} 秒后保留发牌方向</p>}
    <div className="mc-orient-controls">
     {me!==null&&!v.ready[me]?<><button className="mc-dark-btn" onClick={flipHand}><Icon kind="rotate"/> 整手掉转</button><button className="mc-primary" disabled={!room.online||room.pending} onClick={()=>void act({type:"LOCK",flip})}>锁定方向 <Icon kind="arrow"/></button></>:<span role="status">等演员检查好手牌 · {v.ready.filter(Boolean).length}/{v.n}</span>}
    </div>
   </div>}
   {playing&&<div className="mc-show">
    <div className="mc-stage-meta">
     <h2 key={v.owner??"none"} className="mc-owner">{v.stage.length&&v.owner!==null?<><Badge name={chair(v.owner)} num={v.owner}/>{chair(v.owner)}<small>的演出</small></>:v.event?"台上空了":"舞台等开场"}</h2>
     <span className={"mc-turn"+(yours?" self":"")} key={v.active}>{hold?"落幕":yours?"轮到你":chair(v.active)+" 的回合"}{turnWait&&<small className="mc-offline-clock">断线 · {left(turnWait.deadline)} 秒</small>}</span>
    </div>
    <div className="mc-table-well" ref={wellRef} style={{"--cw":stageW+"px"} as React.CSSProperties}>
     <div className="mc-table-cards" ref={tableRef} aria-label="当前演出组合">
      {v.stage.length?v.stage.map((card,i)=>{
       const side=edgeOf(i),chosen=draft?.end&&i===(draft.end==="left"?0:v.stage.length-1);
       return <button type="button" key={card.id} className={"mc-stage-card"+(chosen?" marked":"")} aria-label={(side==="left"?"挖左端":side==="right"?"挖右端":"台上")+" "+card.up+"／"+card.down}
        data-end={side} data-id={card.id} data-up={card.up} data-down={card.down} disabled={!side||!enabled||!possible}
        onPointerDown={e=>onStageDown(e,side)} onClick={e=>{if(!side||e.detail&&performance.now()-dragged.current<120)return;beginScout(draft?.kind??"scout",side)}}>
        <CardFace card={card} w={stageW}/><span className="mc-glint" aria-hidden="true"><i/></span>{side&&draft&&!draft.end&&<span className="mc-edge">{side==="left"?"左端":"右端"}</span>}</button>
      }):<div className="mc-stage-empty"><strong>{v.event?"台上空了":"等待第一场演出"}</strong><small>空台可以演出任意合法组</small></div>}
     </div>
     {stageRank&&<span className="mc-rank">{stageRank.n>1?stageRank.n+" 张"+(stageRank.same?"同点":"顺连"):"单张"}</span>}
    </div>
    <div className="mc-event" key={"e"+v.revision} aria-live="polite">{v.event?<>
     {autoNotice&&autoNotice.kind!=="LOCK"?"断线代行动 · ":""}{v.event.kind==="show"?"演出":v.event.kind==="scout"?"挖角":"挖角并演出"} · {chair(v.event.actor)} {publicEdge?.rev===v.revision?"从"+publicEdge.side+"取牌 · ":""}{v.event.played?.length?"上台 "+v.event.played.length+" 张":v.n===2?"花 1 券，还是同一人":v.event.original!==undefined?chair(v.event.original)+" +1 券":""}
     {!!v.event.captured&&" · 收下 "+v.event.captured+" 张"}</>:null}
    </div>
   </div>}
   {(v.phase==="score"||v.phase==="over")&&!hold&&result&&<div className={"mc-score"+(finalView?" final":justEnded?" curtained":"")} key={finalView?"final":"round"} data-testid="scout-score">
    <span className="mc-kicker">{finalView?"整局谢幕":"谢幕 · "+v.round+"/"+v.n}</span>
    <h1>{finalView?(winners(v.points).length>1?"并列冠军":"今晚的冠军"):"第 "+v.round+" 幕落幕"}</h1>
    {finalView?<><strong className="mc-winner">{winners(v.points).map(chair).join("、")}</strong><Podium points={v.points} chair={chair}/></>:
     <p>{chair(result.by)}{result.why==="wentOut"?"演完了手中最后一张牌":"的演出没有被压过，本轮免扣余牌"}</p>}
    {finalView?<FinalBoard points={v.points} history={v.history} chair={chair} me={me}/>:<div className="mc-score-table" role="region" aria-label="本轮记分">
     <table><thead><tr><th>玩家</th><th>收牌</th><th>{v.n===2?"余券":"领券"}</th><th>手罚</th><th>本轮</th>{!lastRoundView&&<th>总分</th>}</tr></thead>
     <tbody>{result.rows.map((x,i)=><tr key={i} className={(i===me?"mine":"")+(x.delta===Math.max(...result.rows.map(r=>r.delta))?" best":"")} style={{"--i":i} as React.CSSProperties}><th>{chair(i)}</th><td>+{x.takes}</td><td>+{x.chips}</td><td>{x.penalty?"−"+x.penalty:"0"}</td><td className={x.delta>0?"up":x.delta<0?"down":undefined}><Count to={x.delta} sign delay={(justEnded?760:220)+i*110}/></td>{!lastRoundView&&<td><Count from={x.total-x.delta} to={x.total} delay={(justEnded?1000:460)+i*110}/></td>}</tr>)}</tbody></table>
     <small className="mc-score-key">收牌、券各 +1 · 手中余牌每张 −1</small>
    </div>}
    {lastRoundView?<button className="mc-primary" onClick={openFinal}>看整局结果 <Icon kind="arrow"/></button>:host&&v.phase==="score"?<button className="mc-primary" disabled={room.pending||!room.online||!settled} onClick={()=>void act({type:"NEXT"})}>开下一幕 <Icon kind="arrow"/></button>
    :host&&v.phase==="over"&&!s.party?<button className="mc-primary" disabled={room.pending||!room.online} onClick={()=>void act({type:"REMATCH"})}>原房号再来一局 <Icon kind="arrow"/></button>
    :<small className="mc-wait-host">{v.phase==="score"?(s.players.find(p=>p.id===s.hostId)?.connected?"等房主发下一轮":"房主暂离，回来后可开下一幕"):s.party?"可点上方「房间」返回，再开始一局":"这桌演出已经结束"}</small>}
   </div>}
   {finalView&&!calm()&&<Confetti/>}
   {banner&&<div className="mc-banner" key={"banner"+banner.id} data-tone={banner.tone} data-tier={banner.tier||undefined} aria-hidden="true"><b>{banner.text}</b>{banner.sub&&<small>{banner.sub}</small>}</div>}
   {(hold||justEnded&&!finalView||v.phase==="orient"&&dealing)&&<div className={"mc-curtain "+(hold?"close":"open")} key={(hold?"close":"open")+v.phase} aria-hidden="true"><i/><i/><b className="mc-valance"/></div>}
  </main>
  {railShown&&<div className="mc-shelf" style={{"--n":Math.max(1,hand.length)} as React.CSSProperties}>
   <div className="mc-hand-tag"><span><Icon kind="cards"/> 我的手牌 <b>{hand.length}</b></span>
    {placing?<div className="mc-gap-nav"><button type="button" aria-label="前一个插位" disabled={draft!.slot===0} onClick={()=>setSlot(draft!.slot!-1)}><Icon kind="left"/></button><span>插在第 {draft!.slot!+1} / {v.hand.length+1} 位</span><button type="button" aria-label="后一个插位" disabled={draft!.slot===v.hand.length} onClick={()=>setSlot(draft!.slot!+1)}><Icon kind="right"/></button></div>
    :range?<button type="button" className={"mc-picked-count"+(valid?" legal":"")} aria-label={"已选 "+selected.length+" 张，点此全部取消"} onClick={()=>setRange(null)}>已选 {selected.length} 张 <Icon kind="close"/></button>
    :scrolls?<small>左右滑看牌序</small>:null}</div>
   <div className="mc-hand" ref={railRef} aria-label="我的手牌" data-testid="scout-hand" data-scroll={scrolls?"":undefined} data-dealing={dealing&&v.phase==="orient"?"":undefined} data-placing={placing?"":undefined}
    data-pick={range?(valid?"ok":"bad"):undefined} data-sending={room.pending&&range?"":undefined} data-waiting={!yours&&v.phase==="play"?"":undefined} onPointerDown={onHandDown}>
    {hand.map((card,i)=><button type="button" key={card.id} className={"mc-hand-card"+(range&&i>=range[0]&&i<=range[1]?" selected":target&&i>=target[0]&&i<=target[1]?" suggest":"")+(preview?.card.id===card.id?" inserted":"")} style={{"--i":i} as React.CSSProperties}
      aria-label={"手牌 "+(i+1)+"：主数 "+card.up+"，备用 "+card.down} data-id={card.id} data-up={card.up} data-down={card.down}
      aria-pressed={!!range&&i>=range[0]&&i<=range[1]} onClick={e=>{
       if(e.detail&&performance.now()-dragged.current<120)return;
       if(placing)placeAt(i);
       else if(v.phase==="play")choose(i,e.shiftKey);
      }}
      onKeyDown={e=>{
       if(e.key!=="ArrowRight"&&e.key!=="ArrowLeft")return;
       e.preventDefault();
       const step=e.key==="ArrowRight"?1:-1;
       if(placing){setSlot(draft!.slot!+step);return}
       const next=Math.max(0,Math.min(hand.length-1,i+step));
       if(e.shiftKey)choose(next,true,i);
       const other=railRef.current?.querySelectorAll<HTMLButtonElement>(".mc-hand-card")[next];
       other?.focus({preventScroll:true});other?.scrollIntoView({block:"nearest",inline:"nearest",behavior:"instant"});
      }}><CardFace card={card} w={handW}/></button>)}
   </div>
  </div>}
  {me!==null&&playing&&<div className="mc-command" data-testid="scout-command">
   <p role="status" ref={statusRef} className={"mc-status"+(!loading&&range?(valid?" ok":" bad"):"")}>{loading??(yours?verdict:v.phase!=="play"?"这一幕结束了":range?verdict+" · 等轮到你":chair(v.active)+" 正在操作 · 可以先挑好牌")}</p>
   {draft?<div className="mc-actions">
    <button className="mc-dark-btn slim" aria-label="取消挖角" onClick={cancel}><Icon kind="close"/>取消</button>
    {preview&&placing&&<button className="mc-dark-btn slim" onClick={twist}><Icon kind="rotate"/>换面</button>}
    {preview&&!placing&&<button className="mc-dark-btn" onClick={()=>{setDraft({...draft,placed:false});pick(null)}}>重选插位</button>}
    {draft.kind==="scout"&&preview&&canBoth&&<button className="mc-dark-btn" disabled={!enabled} onClick={()=>setDraft({...draft,kind:"both",placed:true})}>顺便演出</button>}
    {draft.kind==="both"&&placing?<button className="mc-primary" onClick={()=>setDraft({...draft,placed:true})}>放这里，去选牌</button>
    :draft.kind==="both"?<button className="mc-primary" data-ready={enabled&&valid?"":undefined} disabled={!enabled||!preview||!valid} onClick={()=>void playSelected()}>确认挖角并演出</button>
    :<button className="mc-primary" disabled={!enabled||!preview} onClick={confirmScout}>确认挖角</button>}
   </div>:<div className="mc-actions">
    <button className="mc-primary" data-ready={enabled&&valid?"":undefined} disabled={!enabled||!valid} onClick={()=>void playSelected()}><Icon kind="show"/>演出</button>
    <button className="mc-dark-btn" disabled={!enabled||!possible} onClick={()=>beginScout("scout")}><Icon kind="scout"/>挖角{v.n===2&&<small>{v.tickets[me]}券</small>}</button>
    {v.n>2&&<button className="mc-dark-btn" aria-label="挖角并演出" aria-describedby={!v.both[me]?"mc-both-used":undefined} disabled={!enabled||!possible||!v.both[me]} onClick={()=>beginScout("both")}><Icon kind="ticket"/><span>挖角并演出{!v.both[me]&&<small id="mc-both-used">本幕已用</small>}</span></button>}
   </div>}
  </div>}
  <div className="mc-fx" ref={fxRef} aria-hidden="true"><canvas ref={canvasRef}/></div>
 </div>
}
