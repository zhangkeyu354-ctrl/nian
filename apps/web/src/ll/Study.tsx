import {useEffect,useRef} from "react";
import studyP from "./props/study-p.webp";
import studyW from "./props/study-w.webp";
import glowP from "./props/glow-p.webp";
import glowW from "./props/glow-w.webp";

/** 烛火位置，百分比来自渲染脚本（scripts/ll-stage/scene.py 打印的 FLAMES） */
const FLAMES={p:[[20.6,22.5],[79.02,24.23]],w:[[15.57,15.09],[21.77,19.26],[84.12,17.13]]} as const;

/** 夜书房背景：整间房一张图，烛光单独一层，跟着演出忽明忽暗。 */
export function Study(){
 return <div className="ll-study" aria-hidden="true">{(["p","w"] as const).map(k=><div key={k} className="ll-study-room" data-room={k}>
  <div className="ll-study-base" style={{backgroundImage:`url(${k==="p"?studyP:studyW})`}}/>
  <div className="ll-study-glow"><div className="ll-study-flicker" style={{backgroundImage:`url(${k==="p"?glowP:glowW})`}}/></div>
  {FLAMES[k].map(([x,y],i)=><i key={i} className="ll-flame" style={{left:x+"%",top:y+"%",animationDelay:-i*.7+"s"}}/>)}
 </div>)}<div className="ll-study-shade"/></div>;
}

/** 手牌手势：按住拖动，拖到人身上或桌面上松手；轻点照常选牌。 */
export type Drop={seat:number|null;table:boolean};
export function useCardDrag(o:{enabled:boolean;over:(d:Drop|null,card:number)=>void;drop:(d:Drop,card:number,index:number)=>boolean}){
 const live=useRef(o);live.current=o;
 const state=useRef<{id:number;el:HTMLElement;x:number;y:number;moved:boolean;last:number;tilt:number}|null>(null),suppress=useRef(false);
 useEffect(()=>()=>{state.current=null;},[]);
 const find=(x:number,y:number,el:HTMLElement):Drop=>{
  const table=el.closest(".ll-table"),hits=document.elementsFromPoint(x,y).filter(e=>!el.contains(e));
  const seat=hits.map(e=>e.closest<HTMLElement>("[data-seat-index]")).find(Boolean);
  const hand=table?.querySelector(".ll-hand")?.getBoundingClientRect();
  return {seat:seat?Number(seat.dataset.seatIndex):null,table:!!hand&&y<hand.top-6};
 };
 const end=(e:React.PointerEvent,cancel:boolean)=>{
  const s=state.current;if(!s||s.id!==e.pointerId)return;state.current=null;live.current.over(null,-1);
  if(!s.moved)return;
  suppress.current=true;setTimeout(()=>{suppress.current=false;},0);
  const card=Number(s.el.dataset.llCard),index=Number(s.el.dataset.index),took=!cancel&&live.current.drop(find(e.clientX,e.clientY,s.el),card,index);
  s.el.classList.remove("is-dragging");
  const from=s.el.style.transform;
  // 打出去的牌停在松手的地方，由演出从那里接着飞；服务器没收下就回到手里
  if(took){setTimeout(()=>{if(s.el.style.visibility!=="hidden")s.el.style.transform="";},1600);return;}
  s.el.style.transform="";
  if(s.el.animate)s.el.animate([{transform:from},{transform:"none"}],{duration:260,easing:"cubic-bezier(.2,1.2,.3,1)"});
 };
 return {
  onPointerDown:(e:React.PointerEvent<HTMLElement>)=>{if(!live.current.enabled||e.button)return;state.current={id:e.pointerId,el:e.currentTarget,x:e.clientX,y:e.clientY,moved:false,last:e.clientX,tilt:0};},
  onPointerMove:(e:React.PointerEvent<HTMLElement>)=>{
   const s=state.current;if(!s||s.id!==e.pointerId)return;const dx=e.clientX-s.x,dy=e.clientY-s.y;
   if(!s.moved){if(Math.hypot(dx,dy)<9)return;s.moved=true;s.el.setPointerCapture?.(e.pointerId);s.el.classList.add("is-dragging");}
   s.tilt=s.tilt*.8+Math.max(-14,Math.min(14,(e.clientX-s.last)*1.1))*.2;s.last=e.clientX;
   s.el.style.transform=`translate(${dx}px,${dy}px) rotate(${s.tilt.toFixed(2)}deg) scale(${Math.max(.62,1-Math.max(0,-dy)/620)})`;
   live.current.over(find(e.clientX,e.clientY,s.el),Number(s.el.dataset.llCard));
  },
  onPointerUp:(e:React.PointerEvent<HTMLElement>)=>end(e,false),
  onPointerCancel:(e:React.PointerEvent<HTMLElement>)=>end(e,true),
  /** 拖完松手时浏览器还会补一次点击，吞掉它 */
  swallow:()=>suppress.current,
 };
}
