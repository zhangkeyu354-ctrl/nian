import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { PointerEvent as PE } from "react";
import { HexFace, hex, fauna, lands, type Beast, type Point, type Site } from "./ca-art.tsx";

import {seamPath,type Join} from "./ca-experience.ts";
export const STEPS:readonly Point[]=[{q:1,r:0},{q:0,r:1},{q:-1,r:1},{q:-1,r:0},{q:0,r:-1},{q:1,r:-1}];
export const keyOf=(p:Point)=>p.q+","+p.r;
export function border(board:readonly Point[]):Point[]{const used=new Set(board.map(keyOf)), spots=new Map<string,Point>();for(const p of board)for(const n of STEPS){const v={q:p.q+n.q,r:p.r+n.r};if(!used.has(keyOf(v)))spots.set(keyOf(v),v)}return [...spots.values()].sort((a,b)=>a.r-b.r||a.q-b.q)}
export function inhabit(board:readonly Site[],a:Beast){return board.filter(s=>!s.animal&&s.tile.allows.includes(a))}
export const center=({q,r}:Point)=>({x:Math.sqrt(3)*32*(q+r/2),y:48*r});
const clamp=(v:number,min:number,max:number)=>Math.min(max,Math.max(min,v));
type XY={x:number;y:number};
type Cam={zoom:number;x:number;y:number};
const HOME={zoom:1,x:0,y:0};
const len=(a:XY,b:XY)=>Math.hypot(a.x-b.x,a.y-b.y);
const mid=(a:XY,b:XY)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
export function CaMap({board,candidates,tokenSpots,ghost,target,stage,showBoard,onPoint,focusName,label,onReset,note="",seamSite,seams=[],displaySeam,highlight,releaseCue=false}:{seamSite?:string;seams?:Join[];displaySeam?:"preview"|"accepted";highlight?:Set<string>;releaseCue?:boolean;board:readonly Site[];candidates:Point[];tokenSpots:Point[];ghost?:Site;target?:Point|null;stage:"choose"|"tile"|"animal"|"review"|"watch";showBoard:string;onPoint:(p:Point)=>void;focusName:string;label:string;onReset?:()=>void;note?:string}){
 const [expanded,setExpanded]=useState(false),[pickIndex,setPickIndex]=useState(0);
 const panel=useRef<HTMLDialogElement>(null),expander=useRef<HTMLButtonElement>(null);
 useLayoutEffect(()=>{if(!expanded||!panel.current)return;const el=panel.current;el.showModal();return()=>{el.close();requestAnimationFrame(()=>expander.current?.focus({preventScroll:true}))}},[expanded]);
 useEffect(()=>{setPickIndex(0)},[stage,showBoard]);
 const frame=useRef<HTMLDivElement>(null), svg=useRef<SVGSVGElement>(null), pointers=useRef(new Map<number,XY>()), drag=useRef<{start:XY;cam:Cam;pinch:number;anchor:XY}|null>(null),suppress=useRef(false);
 const [box,setBox]=useState({w:620,h:480}),[cam,setCam]=useState<Cam>(HOME);const current=useRef(cam);current.current=cam;
 const tid=useId().replace(/:/g,""), sel=target&&keyOf(target);
 useLayoutEffect(()=>{if(!frame.current)return;const ro=new ResizeObserver(([e])=>{const r=e.contentRect;if(r.width>0&&r.height>0)setBox(old=>old.w===r.width&&old.h===r.height?old:{w:r.width,h:r.height})});ro.observe(frame.current);return()=>ro.disconnect()},[expanded]);
 useEffect(()=>{setCam(HOME);pointers.current.clear()},[showBoard]);
 const visible=stage==="tile"?[...board,...candidates]:ghost?[...board,ghost]:[...board]; const coords=visible.map(center);
 const maxX=Math.max(32,...coords.map(p=>p.x)),minX=Math.min(-32,...coords.map(p=>p.x)),maxY=Math.max(32,...coords.map(p=>p.y)),minY=Math.min(-32,...coords.map(p=>p.y));
 const boxW=Math.max(30,box.w),boxH=Math.max(30,box.h), fit=Math.max(.1,Math.min(boxW>600?3.1:2.35,(boxW-18)/(maxX-minX+74),(boxH-18)/(maxY-minY+82)));
 const action=stage==="tile"||stage==="animal", lot=stage==="tile"?candidates:tokenSpots;
 const bx=(maxX+minX)/2,by=(maxY+minY)/2;
 const first=action&&lot.length?[...lot].sort((a,b)=>{const x=center(a),y=center(b);return Math.hypot(x.x-bx,x.y-by)-Math.hypot(y.x-bx,y.y-by)})[0]:null;
 const ordered=first?[first,...lot.filter(x=>keyOf(x)!==keyOf(first))]:[];
 const cursor=ordered.length?ordered[pickIndex%ordered.length]:null;
 const minScale=action ? .855 : 0,baseScale=Math.max(fit,minScale),scale=baseScale*cam.zoom,needPan=baseScale>fit+0.001;
 const chosen=cursor?center(cursor):null, ax=action&&needPan&&chosen?chosen.x:bx,ay=action&&needPan&&chosen?chosen.y:by,tx=boxW/2-ax*scale+cam.x,ty=boxH/2-ay*scale+cam.y;
 const range=(nc:Cam):Cam=>{if(nc.zoom<=1&&!needPan)return HOME;const rx=(maxX-minX+70)*baseScale*nc.zoom,ry=(maxY-minY+70)*baseScale*nc.zoom;return {...nc,x:clamp(nc.x,-rx,rx),y:clamp(nc.y,-ry,ry)}};
 function magnify(factor:number,pos?:XY,start:Cam=current.current){const z=clamp(start.zoom*factor,1,4),ratio=z/start.zoom;const p=pos??{x:boxW/2,y:boxH/2};setCam(range({zoom:z,x:(p.x-boxW/2)*(1-ratio)+start.x*ratio,y:(p.y-boxH/2)*(1-ratio)+start.y*ratio}));}
 function local(e:{clientX:number;clientY:number}):XY{const b=svg.current!.getBoundingClientRect();return{x:e.clientX-b.left,y:e.clientY-b.top}}
 function begin(e:PE<SVGSVGElement>){if(e.button!==0&&e.pointerType!=="touch")return;const p=local(e);pointers.current.set(e.pointerId,p);const vs=[...pointers.current.values()];if(vs.length===1){drag.current={start:p,cam:current.current,pinch:0,anchor:p};suppress.current=false}else if(vs.length===2){drag.current={start:mid(vs[0],vs[1]),cam:current.current,pinch:len(vs[0],vs[1]),anchor:mid(vs[0],vs[1])};suppress.current=true}}
 function move(e:PE<SVGSVGElement>){const d=drag.current;if(!d||!pointers.current.has(e.pointerId))return;const p=local(e);pointers.current.set(e.pointerId,p);const vs=[...pointers.current.values()];if(vs.length>1&&d.pinch>1){magnify(len(vs[0],vs[1])/d.pinch,d.anchor,d.cam);suppress.current=true;return}if(len(d.start,p)>6){suppress.current=true;try{svg.current?.setPointerCapture(e.pointerId)}catch{}setCam(range({...d.cam,x:d.cam.x+p.x-d.start.x,y:d.cam.y+p.y-d.start.y}))}}
 function end(e:PE<SVGSVGElement>){pointers.current.delete(e.pointerId);const next=[...pointers.current.values()][0];drag.current=next?{start:next,cam:current.current,pinch:0,anchor:next}:null}
 const hit=(p:Point,keyboard=false)=>{if(!suppress.current||keyboard){onPoint(p);if(expanded)setExpanded(false)}};
 function cell(p:Site,preview=false){const k=keyOf(p),c=center(p),can=stage==="animal"&&tokenSpots.some(s=>keyOf(s)===k),chosen=!!sel&&sel===k;
 const desc=(preview?"新拼块，":"")+[...new Set(p.tile.edges)].map(l=>lands[l]).join("和")+"，"+(p.animal?"住着"+fauna[p.animal]:"可住"+p.tile.allows.map(a=>fauna[a]).join("、"));
 return <g key={k} transform={`translate(${c.x} ${c.y})`} role={can?"button":"img"} aria-label={(can?"放置动物：":"")+desc+`，坐标 ${p.q}，${p.r}`} tabIndex={can?0:undefined} data-point={k} data-target={can||undefined} onClick={can?()=>hit(p):undefined} onKeyDown={can?e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();hit(p,true)}}:undefined}>
 <title>{desc}</title><g data-ca-piece-face=""><HexFace tile={p.tile} rotation={p.rotation} animal={p.animal} emphasis={preview}/></g>
 {highlight?.has(k)&&<polygon className="ca-corridor-outline" points={hex} fill="none" aria-hidden="true"/>}
 {seamSite===k&&seams.length>0&&<g className="ca-seams" data-kind={displaySeam} aria-hidden="true">{seams.map(j=><g key={j.side}><path d={seamPath(j.side)} className="ca-seam-ink"/><path d={seamPath(j.side)} className="ca-seam-light"/></g>)}</g>}
 {can&&<polygon points={hex} className="ca-halo" data-cursor={expanded&&cursor&&k===keyOf(cursor)||undefined} fill="none"/>}{chosen&&<polygon points={hex} fill="none" stroke="#9f441f" strokeWidth="3"/>}</g>}
 const map=<div className="ca-map">
 <div className="ca-map-head"><div><small>栖息地手记</small><strong>{focusName}的保护地</strong></div><span>{label}</span></div>
 <div className="ca-map-frame" ref={frame}>
 <svg role="group" aria-label={focusName+"的栖息地地图。点击虚线六边形选择位置；可双指缩放或用下方按钮。"} ref={svg} width="100%" height="100%" viewBox={`0 0 ${boxW} ${boxH}`} onPointerDown={begin} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onPointerLeave={e=>{if(!svg.current?.hasPointerCapture(e.pointerId))end(e)}} onWheel={e=>{if(e.ctrlKey||e.metaKey)magnify(e.deltaY>0?.88:1.12,local(e))}}>
 <defs><pattern id={tid+"grid"} width="24" height="24" patternUnits="userSpaceOnUse"><path d="M0 1h2M1 0v2" stroke="#628578" strokeWidth=".8" opacity=".36"/></pattern></defs>
 <rect width="100%" height="100%" fill={`url(#${tid}grid)`}/>
 <g transform={`translate(${tx} ${ty}) scale(${scale})`}>
 {stage==="tile"&&candidates.map(p=>{const v=center(p);return <g key={keyOf(p)} transform={`translate(${v.x} ${v.y})`} tabIndex={0} role="button" data-open={keyOf(p)} aria-label={`拼块放到 ${p.q}，${p.r}`} onClick={()=>hit(p)} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();hit(p,true)}}}><polygon points={hex} className="ca-vacancy" data-cursor={expanded&&cursor&&keyOf(p)===keyOf(cursor)||undefined}/><path d="M-4 0h8m-4-4v8" stroke="#587966" strokeWidth="1.6" pointerEvents="none"/></g>})}
 {board.map(s=>cell(s))}{ghost&&cell(ghost,true)}
 </g></svg>
 </div><div className="ca-map-foot"><span className="ca-north"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 5 18-5-4-5 4z" fill="none" stroke="currentColor"/><path d="m12 2 5 18-5-4z" fill="currentColor"/></svg>北</span><span className="ca-observation" aria-live="polite">{releaseCue?<><b data-release-anchor="">放归</b><span>{note}</span></>:note}</span><div className="ca-tools">{!expanded&&<button type="button" ref={expander} onClick={()=>setExpanded(true)} aria-label="展开大地图">展开</button>}
 <button type="button" aria-label="缩小地图" disabled={cam.zoom<=1.005} onClick={()=>magnify(.78)}>−</button><button type="button" onClick={()=>{setCam(HOME);setPickIndex(0);onReset?.()}}>{needPan?"居中":"全图"}</button><button type="button" aria-label="放大地图" disabled={cam.zoom>=3.99} onClick={()=>magnify(1.4)}>＋</button></div></div>
 </div>;
 if(!expanded)return map;
 function cycle(by:number){setCam(HOME);setPickIndex(index=>(index+by+ordered.length)%ordered.length)}
 return <dialog ref={panel} className="ca-immersive" aria-label="保护地大地图" onCancel={e=>{e.preventDefault();setExpanded(false)}}>
 <header><strong>{focusName}的保护地</strong><button type="button" onClick={()=>setExpanded(false)}>返回牌桌</button></header>{map}
 {action&&cursor&&<div className="ca-lens-choices"><button type="button" disabled={ordered.length<=1} onClick={()=>cycle(-1)} aria-label="上一个可选位置">上一格</button><button type="button" className="ca-primary" onClick={()=>hit(cursor,true)}>{stage==="tile"?"选这里拼地":"选这里安置"}{ordered.length===1?<small>唯一落点 · {cursor.q}，{cursor.r}</small>:<> · {pickIndex%ordered.length+1}/{ordered.length}</>}</button><button type="button" disabled={ordered.length<=1} onClick={()=>cycle(1)} aria-label="下一个可选位置">下一格</button></div>}
 </dialog>;
}
