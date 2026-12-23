import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { PointerEvent as PE, ReactNode } from "react";
import type { Cell } from "../../../../packages/shared/src/ca/types.ts";
import { Cone, HexFace, hex, vertices, fauna, lands, type Beast, type Point, type Site } from "./ca-art.tsx";

import type { PlacementEcho } from "./ca-placement-echo.ts";
import "./ca-placement-echo.css";
import {seamPath,type Join} from "./ca-experience.ts";
import "./ca-landmark-map.css";
import "./ca-field-composition.css";
import {useDrawerClearance} from "./ca-drawer-clearance.ts";

type MapSite = Site & Pick<Cell,"landmark">;
type LandTrace = {at:Point;land:Site["tile"]["edges"][number];count:number;run:boolean};
function traceSeams(board:readonly MapSite[],trace:LandTrace) {
 const cells=new Map(board.map(c=>[keyOf(c),c]));
 const first=cells.get(keyOf(trace.at));
 if(!first)return [];
 const seen=new Set([keyOf(first)]),walk=[first],lines:{from:MapSite;edge:number}[]=[];
 const side=(c:MapSite,d:number)=>c.tile.edges[(d-c.rotation+6)%6];
 for(const c of walk)for(const [d,n] of STEPS.entries()){
  const k=keyOf({q:c.q+n.q,r:c.r+n.r});
  const next=cells.get(k);
  if(next&&!seen.has(k)&&side(c,d)===trace.land&&side(next,(d+3)%6)===trace.land){
   seen.add(k);walk.push(next);lines.push({from:c,edge:d});
  }
 }
 return lines;
}
type Landmark = NonNullable<Cell["landmark"]>;
export type SpotGain = {points:number;cone:boolean};
const focusPath = "M"+hex.split(" ").join("L")+"Z";

function MapFocus(){
 return <g className="ca-map-focus" transform="scale(.85)" aria-hidden="true">
  <path d={focusPath} className="ca-map-focus-paper"/>
  <path d={focusPath} className="ca-map-focus-ink"/>
 </g>;
}

/** An original map symbol, not card art. The tile remains the pointer target. */
function MapLandmark({card,besideAnimal}:{card:Landmark;besideAnimal:boolean}){
 const shape=card.habitat==="mountain"?<>
  <path d="M-12 8-5-4-1 1 5-11 13 8z"/>
  <path className="ca-landmark-cut" d="m1-4 4-7 4 9-3-2-2 2-1-2z"/>
  <path className="ca-landmark-detail" d="m-8 6 3-5 3 3m4 3 3-6 3 6"/>
 </>:card.habitat==="forest"?<>
  <path d="M-2-12 3-5H1l4 5H2l4 5H0v5h-3V5h-6l4-5h-3l4-5h-3zM7-6l4 5H9l4 6H9v4H7V5H3l4-6H5z"/>
  <path className="ca-landmark-detail" d="M-2-4v7M-11 10H1m4 0h7"/>
 </>:card.habitat==="prairie"?<>
  <path d="M-1 10C-1 2-4-7-8-11-2-9 0-4 1 2 3-6 7-9 11-10 7-7 5-1 4 6 7 2 10 1 13 1 9 3 7 6 6 10zM-4 10c-3-6-5-9-9-11 5 0 9 3 12 11z"/>
  <path className="ca-landmark-detail" d="M-10 11H9"/>
 </>:card.habitat==="wetland"?<>
  <path d="M-8 6h2V-3c3 0 3-7 0-7h-2c-2 0-2 7 0 7zm10 0h2V-5c3 0 3-7 0-7H2c-2 0-2 7 0 7zM5 6l6-8c-1 5-2 7-3 8zM-10 6-13 0l5 6z"/>
  <path className="ca-landmark-detail" d="M-12 8q4-2 8 0t8 0 8 0m-18 4q3-2 6 0t6 0"/>
 </>:<>
  <path d="M-12-9H5l2 4-1 3 1 2 5 2v4H-7V3l4-2 1-4-2-2h-8z"/>
  <path className="ca-landmark-cut" d="M-10-7h9l3 3-1 4-3 4h-3l4-4 1-4-3-1h-7z"/>
  <path className="ca-landmark-detail" d="M-11 9q3-2 6 0t6 0 6 0 5 0"/>
 </>;
 return <g className="ca-map-landmark" data-ca-landmark={card.habitat} data-ca-landmark-id={card.id} transform={besideAnimal?"translate(9 -13) scale(.49)":"translate(0 1)"} aria-hidden="true" pointerEvents="none">
  <path className="ca-landmark-imprint" d="M0-21 16-12 19-2 14 14 0 20-14 14-19-2-16-12Z"/>
  <path className="ca-landmark-rim" d="M0-19 15-11 17-2 13 12 0 18-13 12-17-2-15-11Z"/>
  <path className="ca-landmark-inlay" d="M0-15 11-9 13-2 10 9 0 14-10 9-13-2-11-9Z"/>
  <g className="ca-landmark-symbol">{shape}</g>
  <path className="ca-landmark-pulse" d="M0-24 19-14 22-2 16 17 0 22-16 17-22-2-19-14Z"/>
 </g>;
}

export const STEPS:readonly Point[]=[{q:1,r:0},{q:0,r:1},{q:-1,r:1},{q:-1,r:0},{q:0,r:-1},{q:1,r:-1}];
export const keyOf=(p:Point)=>p.q+","+p.r;
export function border(board:readonly Point[]):Point[]{const used=new Set(board.map(keyOf)), spots=new Map<string,Point>();for(const p of board)for(const n of STEPS){const v={q:p.q+n.q,r:p.r+n.r};if(!used.has(keyOf(v)))spots.set(keyOf(v),v)}return [...spots.values()].sort((a,b)=>a.r-b.r||a.q-b.q)}
export function inhabit(board:readonly MapSite[],a:Beast){return board.filter(s=>!s.animal&&!s.landmark&&s.tile.allows.includes(a))}
export const center=({q,r}:Point)=>({x:Math.sqrt(3)*32*(q+r/2),y:48*r});
const clamp=(v:number,min:number,max:number)=>Math.min(max,Math.max(min,v));
type XY={x:number;y:number};
type Cam={zoom:number;x:number;y:number};
const HOME={zoom:1,x:0,y:0};
const len=(a:XY,b:XY)=>Math.hypot(a.x-b.x,a.y-b.y);
const mid=(a:XY,b:XY)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
export function CaMap({board,candidates,tokenSpots,ghost,target,stage,showBoard,onPoint,focusName,label,onReset,note="",seamSite,seams=[],displaySeam,highlight,releaseCue=false,tabletop=false,trace,motion=false,drawerOpen=false,feedback,gains,mineHead=false,quick,onQuick,onTwist,onGrab}:{gains?:ReadonlyMap<string,SpotGain>;mineHead?:boolean;quick?:readonly Point[];onQuick?:(p:Point)=>void;onTwist?:()=>void;onGrab?:(e:PE<SVGGElement>)=>void;feedback?:PlacementEcho|null;tabletop?:boolean;trace?:LandTrace;motion?:boolean;drawerOpen?:boolean;seamSite?:string;seams?:Join[];displaySeam?:"preview"|"accepted";highlight?:Set<string>;releaseCue?:boolean;board:readonly MapSite[];candidates:Point[];tokenSpots:Point[];ghost?:MapSite;target?:Point|null;stage:"choose"|"tile"|"animal"|"review"|"watch";showBoard:string;onPoint:(p:Point)=>void;focusName:string;label:string;onReset?:()=>void;note?:ReactNode}){
 const [expanded,setExpanded]=useState(false),[pickIndex,setPickIndex]=useState(0);
 const panel=useRef<HTMLDialogElement>(null),expander=useRef<HTMLButtonElement>(null);
 useLayoutEffect(()=>{if(!expanded||!panel.current)return;const el=panel.current;el.showModal();return()=>{el.close();requestAnimationFrame(()=>expander.current?.focus({preventScroll:true}))}},[expanded]);
 useEffect(()=>{setPickIndex(0)},[stage,showBoard]);
 const frame=useRef<HTMLDivElement>(null), svg=useRef<SVGSVGElement>(null), pointers=useRef(new Map<number,XY>()), drag=useRef<{start:XY;cam:Cam;pinch:number;anchor:XY}|null>(null),suppress=useRef(false);
 const [box,setBox]=useState({w:620,h:480}),[cam,setCam]=useState<Cam>(HOME);const current=useRef(cam);current.current=cam;
 const tid=useId().replace(/:/g,""), sel=target&&keyOf(target);
 const boardPivot=useRef<SVGGElement>(null),drawerShift=useRef<SVGGElement>(null),lensTween=useRef<Animation|null>(null);
 const previousView=useRef<{show:string;stage:typeof stage;size:number;w:number;h:number;x:number;y:number;z:number}>(undefined);
 useLayoutEffect(()=>{if(!frame.current)return;const ro=new ResizeObserver(([e])=>{const r=e.contentRect;if(r.width>0&&r.height>0)setBox(old=>old.w===r.width&&old.h===r.height?old:{w:r.width,h:r.height})});ro.observe(frame.current);return()=>ro.disconnect()},[expanded]);
 useEffect(()=>{setCam(HOME);pointers.current.clear()},[showBoard]);
 // In the tabletop view the same actual-board envelope is used for the entire hand.
 // Previewing a candidate does not resize/recenter the whole map. Leave breathing room
 // just beyond the settled piece edges, and keep the first three cells as the camera anchor.
 const settledTable=tabletop&&!expanded&&board.length>0;
 const fringe=settledTable?border(board):[];
 const visible=settledTable?[...board,...fringe]:stage==="tile"?[...board,...candidates]:ghost?[...board,ghost]:[...board];
 const coords=visible.map(center);
 const maxX=Math.max(32,...coords.map(p=>p.x)),minX=Math.min(-32,...coords.map(p=>p.x)),maxY=Math.max(32,...coords.map(p=>p.y)),minY=Math.min(-32,...coords.map(p=>p.y));
 const boxW=Math.max(30,box.w),boxH=Math.max(30,box.h), fit=Math.max(.1,Math.min(boxW>600?3.1:2.35,(boxW-18)/(maxX-minX+(settledTable?58:74)),(boxH-18)/(maxY-minY+(settledTable?66:82))));
 const action=stage==="tile"||stage==="animal";
 const freeToInhabit=new Set((ghost?[...board,ghost]:board).filter(p=>!p.landmark&&!p.animal).map(keyOf));
 const lot=stage==="tile"?candidates:tokenSpots.filter(p=>freeToInhabit.has(keyOf(p)));
 const pointChoices=new Set(lot.map(keyOf));
 const bx=(maxX+minX)/2,by=(maxY+minY)/2;
 const first=action&&lot.length?[...lot].sort((a,b)=>{const x=center(a),y=center(b);return Math.hypot(x.x-bx,x.y-by)-Math.hypot(y.x-bx,y.y-by)})[0]:null;
 const ordered=first?[first,...lot.filter(x=>keyOf(x)!==keyOf(first))]:[];
 const cursor=ordered.length?ordered[pickIndex%ordered.length]:null;
 const portraitTable=settledTable&&boxW<=560&&boxH>=boxW*.73;
 const near=settledTable?clamp((9-board.length)/6,0,1):0;
 // The reserve can read close while nothing is being placed. Once drafting,
 // the original fringe bounds take over immediately, before a cell is chosen.
 // Use the real occupied bounds, not a fixed crop: a long, thin reserve still fits.
 const idleTable=settledTable&&(stage==="choose"||stage==="watch");
 const opening=idleTable?clamp((13-board.length)/8,0,1):0;
 const weight=opening*opening*(3-2*opening);
 const footprint=weight>0?board.map(center):[];
 const mix=(x:number,y:number)=>x+(y-x)*weight;
 const restLeft=footprint.length?Math.min(...footprint.map(p=>p.x)):minX;
 const restRight=footprint.length?Math.max(...footprint.map(p=>p.x)):maxX;
 const restTop=footprint.length?Math.min(...footprint.map(p=>p.y)):minY;
 const restBottom=footprint.length?Math.max(...footprint.map(p=>p.y)):maxY;
 const wide=boxW>=680;
 const big=boxW>=1200&&boxH>=760; // 1920 等大屏：开局地块别缩在中间一小块
 const closeFit=Math.max(fit,Math.min(big?4.3:wide?3.24:2.48,
   (boxW-(wide?88:38))/(restRight-restLeft+58),(boxH-(wide?64:34))/(restBottom-restTop+66)));
 const left=mix(minX,restLeft),right=mix(maxX,restRight),top=mix(minY,restTop),bottom=mix(maxY,restBottom);
 const minScale=action?.855:0,baseScale=Math.max(mix(fit,closeFit),minScale),scale=baseScale*cam.zoom;
 const needPan=action&&baseScale>fit+.001;
 const chosen=cursor?center(cursor):null, ax=action&&needPan&&chosen?chosen.x:bx,ay=action&&needPan&&chosen?chosen.y:by;
 const start=board.slice(0,3).map(center);
 const sx=start.reduce((sum,p)=>sum+p.x,0)/(start.length||1),sy=start.reduce((sum,p)=>sum+p.y,0)/(start.length||1);
 function anchor(size:number,low:number,high:number,first:number,wanted:number){
  const lo=6-(low-32)*baseScale,hi=size-6-(high+32)*baseScale;
  return lo<=hi?clamp(wanted-first*baseScale,lo,hi):size/2-(low+high)/2*baseScale;
 }
 const wantX=boxW*mix(.5+(wide?.12:.01)*near,.5+(wide?.055:.01)*near);
 const wantY=boxH*mix(.5+(portraitTable?.22:wide?.025:-.04)*near,.51+.045*near);
 // 地图比画面大时对准可选的那格，但不越过地图边缘，别让一边空着、另一边被挡住。
 function follow(size:number,low:number,high:number,at:number){
  const a=6-(low-32)*baseScale,b=size-6-(high+32)*baseScale;
  return clamp(size/2-at*baseScale,Math.min(a,b),Math.max(a,b));
 }
 const homeX=!settledTable?boxW/2-ax*baseScale:needPan?follow(boxW,minX,maxX,ax):anchor(boxW,left,right,sx,wantX);
 const homeY=!settledTable?boxH/2-ay*baseScale:needPan?follow(boxH,minY,maxY,ay):anchor(boxH,top,bottom,sy,wantY);
 const tx=boxW/2+(homeX-boxW/2)*cam.zoom+cam.x,ty=boxH/2+(homeY-boxH/2)*cam.zoom+cam.y;
 useDrawerClearance(frame,svg,drawerShift,drawerOpen&&!expanded,motion,[ghost?.q,ghost?.r,tx,ty,scale,boxW,boxH].join("|"));
 useLayoutEffect(()=>{
  const now={show:showBoard,stage,size:board.length,w:boxW,h:boxH,x:tx,y:ty,z:scale};
  const prev=previousView.current;previousView.current=now;
  if(!motion||!portraitTable||!boardPivot.current||document.hidden||window.matchMedia("(prefers-reduced-motion: reduce)").matches){
   lensTween.current?.cancel();return;
  }
  if(!prev||prev.stage===stage)return;
  lensTween.current?.cancel();
  const isHand=prev.stage==="choose"&&stage==="tile"||prev.stage==="tile"&&stage==="choose";
  if(!isHand||prev.w!==boxW||prev.h!==boxH||prev.show!==showBoard||prev.size!==board.length||
   (Math.abs(prev.z-scale)<.025&&Math.hypot(prev.x-tx,prev.y-ty)<3))return;
  const pose=(v:{x:number;y:number;z:number})=>({transform:`translate(${v.x}px, ${v.y}px) scale(${v.z})`,transformOrigin:"0 0"});
  lensTween.current=boardPivot.current.animate([pose(prev),pose(now)],{duration:155,easing:"cubic-bezier(.2,.72,.29,1)"});
 },[motion,portraitTable,showBoard,stage,board.length,boxW,boxH,tx,ty,scale]);
 useEffect(()=>()=>{lensTween.current?.cancel()},[]);
 const range=(nc:Cam):Cam=>{if(nc.zoom<=1&&!needPan)return HOME;const rx=(maxX-minX+70)*baseScale*nc.zoom,ry=(maxY-minY+70)*baseScale*nc.zoom;return {...nc,x:clamp(nc.x,-rx,rx),y:clamp(nc.y,-ry,ry)}};
 function magnify(factor:number,pos?:XY,start:Cam=current.current){const z=clamp(start.zoom*factor,1,4),ratio=z/start.zoom;const p=pos??{x:boxW/2,y:boxH/2};setCam(range({zoom:z,x:(p.x-boxW/2)*(1-ratio)+start.x*ratio,y:(p.y-boxH/2)*(1-ratio)+start.y*ratio}));}
 function local(e:{clientX:number;clientY:number}):XY{const b=svg.current!.getBoundingClientRect();return{x:e.clientX-b.left,y:e.clientY-b.top}}
 function begin(e:PE<SVGSVGElement>){if(e.button!==0&&e.pointerType!=="touch")return;const p=local(e);pointers.current.set(e.pointerId,p);const vs=[...pointers.current.values()];if(vs.length===1){drag.current={start:p,cam:current.current,pinch:0,anchor:p};suppress.current=false}else if(vs.length===2){drag.current={start:mid(vs[0],vs[1]),cam:current.current,pinch:len(vs[0],vs[1]),anchor:mid(vs[0],vs[1])};suppress.current=true}}
 function move(e:PE<SVGSVGElement>){const d=drag.current;if(!d||!pointers.current.has(e.pointerId))return;const p=local(e);pointers.current.set(e.pointerId,p);const vs=[...pointers.current.values()];if(vs.length>1&&d.pinch>1){magnify(len(vs[0],vs[1])/d.pinch,d.anchor,d.cam);suppress.current=true;return}if(len(d.start,p)>6){suppress.current=true;try{svg.current?.setPointerCapture(e.pointerId)}catch{}setCam(range({...d.cam,x:d.cam.x+p.x-d.start.x,y:d.cam.y+p.y-d.start.y}))}}
 function end(e:PE<SVGSVGElement>){pointers.current.delete(e.pointerId);const next=[...pointers.current.values()][0];drag.current=next?{start:next,cam:current.current,pinch:0,anchor:next}:null}
 const hit=(p:Point,keyboard=false)=>{if(!suppress.current||keyboard){onPoint(p);if(expanded)setExpanded(false)}};
 const echo=motion&&!ghost&&!expanded&&!drawerOpen?feedback:null;
 const quickSpots=new Set(quick?.map(keyOf));
 const away=(p:Point)=>{const o=trace?.at??seamSite?.split(",").map(Number);const q=Array.isArray(o)?{q:o[0],r:o[1]}:o;return q?(Math.abs(p.q-q.q)+Math.abs(p.r-q.r)+Math.abs(p.q+p.r-q.q-q.r))/2:0};
 function cell(p:MapSite,preview=false){
 const fast=!preview&&quickSpots.has(keyOf(p)),twist=preview&&stage==="tile"&&!!onTwist,gain=gains?.get(keyOf(p));
 const k=keyOf(p),c=center(p),landmark=p.landmark;
 const can=stage==="animal"&&pointChoices.has(k),chosen=!!sel&&sel===k;
 const habitat=[...new Set(p.tile.edges)].map(l=>lands[l]).join("和");
 const resident=p.animal?"住着"+fauna[p.animal]:landmark?"不能再安置动物":"可住"+p.tile.allows.map(a=>fauna[a]).join("、");
 const desc=[(preview?"新拼块预览，":"")+habitat,resident,...(landmark?[lands[landmark.habitat]+"地标"+(landmark.title?"："+landmark.title:"")]:[])].join("，");
 const face=landmark&&!p.animal?{...p.tile,allows:[]}:p.tile;
 return <g key={k} transform={`translate(${c.x} ${c.y})`} role={can?"button":"img"} aria-label={(can?"放置动物：":"")+desc+`，坐标 ${p.q}，${p.r}`} tabIndex={can?0:undefined} data-point={k} data-ca-ghost={preview||undefined} data-target={can||undefined} data-ca-map-action={can?"animal":undefined} data-ca-fast={fast||undefined} data-ca-twist={twist||undefined} onPointerDown={twist&&!expanded?e=>{if(onGrab){e.stopPropagation();onGrab(e)}}:undefined} onClick={can?()=>hit(p):twist?()=>{if(!suppress.current)onTwist!()}:fast?()=>{if(!suppress.current)onQuick?.(p)}:undefined} onKeyDown={can?e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();hit(p,true)}}:undefined}>
 <title>{desc}</title><g data-ca-piece-face=""><HexFace tile={face} rotation={p.rotation} animal={p.animal} emphasis={preview&&!tabletop} quietTokens={tabletop}/></g>
 {!preview&&echo?.corridors.map(({land,cells})=>cells.has(k)&&<g key={land} className="ca-placement-regions" aria-hidden="true">
  {vertices.map(([x,y],i)=>{if(p.tile.edges[(i-p.rotation+6)%6]!==land)return null;
   const [u,v]=vertices[(i+1)%6];
   return <path key={i} data-ca-echo-region={land} data-land={land} className="ca-placement-region" style={{animationDelay:225+away(p)*95+"ms"}} d={`M ${x*.53} ${y*.53} L ${x*.94} ${y*.94} ${u*.94} ${v*.94} ${u*.53} ${v*.53} Z`}/>;
  })}
 </g>)}
 {tabletop&&preview&&<polygon className="ca-table-trial-edge" points={hex} fill="none" aria-hidden="true"/>}
 {landmark&&<MapLandmark card={landmark} besideAnimal={!!p.animal}/>}
 {highlight?.has(k)&&<polygon className="ca-corridor-outline" points={hex} fill="none" aria-hidden="true"/>}
 {seamSite===k&&seams.length>0&&<g className="ca-seams" data-kind={displaySeam} aria-hidden="true">{seams.map(j=><g key={j.side}><path d={seamPath(j.side)} className="ca-seam-ink"/><path d={seamPath(j.side)} className="ca-seam-light"/></g>)}</g>}
 {can&&<><polygon points={hex} className="ca-halo" data-cursor={expanded&&cursor&&k===keyOf(cursor)||undefined} fill="none"/><MapFocus/></>}{chosen&&<polygon points={hex} className="ca-chosen-ring" fill="none" stroke="#9f441f" strokeWidth="3"/>}
 {fast&&<polygon points={hex} className="ca-fast-ring" fill="none"/>}
 {(can||chosen||fast)&&gain&&(gain.points!==0||gain.cone)&&<g className="ca-gain" data-down={gain.points<0||undefined} transform="translate(0 -21)" aria-hidden="true">
  <rect x={gain.points&&gain.cone?-19:-13} y="-8" width={gain.points&&gain.cone?38:26} height="16" rx="8"/>
  {gain.points!==0&&<text x={gain.cone?-7:0} y="4.2" textAnchor="middle">{(gain.points>0?"+":"−")+Math.abs(gain.points)}</text>}
  {gain.cone&&<g className="ca-gain-cone" transform={`translate(${gain.points?3:-6} -6.6) scale(.5)`}><Cone/></g>}
 </g>}
 {twist&&<g className="ca-twist" transform="translate(19 -19)" aria-hidden="true"><circle r="8.4"/><path d="M-3.8 1.2A4 4 0 1 0-1-3.8M-1.4-6.6-.8-3.7-3.8-3"/></g>}</g>}
 const surface=ghost?[...board,ghost]:board;
 const outline=(()=>{
  if(!tabletop||!surface.length)return [];
  const tiles=new Set(surface.map(keyOf));
  return surface.flatMap(p=>STEPS.flatMap((n,d)=>{
   if(tiles.has(keyOf({q:p.q+n.q,r:p.r+n.r})))return [];
   const c=center(p),[a,b]=[vertices[d],vertices[(d+1)%6]];
   return [`M ${c.x+a[0]} ${c.y+a[1]} L ${c.x+b[0]} ${c.y+b[1]}`];
  }));
 })();
 const traced=trace?traceSeams(surface,trace):[];
 const tip=(()=>{
  if(!trace||!traced.length)return;
  const at=center(trace.at),occupied=new Set(surface.map(keyOf));
  const shifts=[STEPS[5],STEPS[4],STEPS[0],STEPS[3],STEPS[1],STEPS[2]]
    .filter(n=>!occupied.has(keyOf({q:trace.at.q+n.q,r:trace.at.r+n.r})))
    .map(n=>center(n));
  const where=shifts.map(p=>({x:at.x+p.x*.71,y:at.y+p.y*.76}))
    .find(p=>{const x=tx+p.x*scale,y=ty+p.y*scale;return x>42&&x<boxW-42&&y>12&&y<boxH-12});
  if(where)return where;
  const right=tx+at.x*scale+41<boxW;
  return {x:at.x+(right?1:-1)*(26+12/scale),y:at.y-22};
 })();
 const showingAnimal=echo?.animal;
 const animalCenter=showingAnimal&&center(showingAnimal.point);
 const animalX=animalCenter?tx+animalCenter.x*scale:-1,animalY=animalCenter?ty+animalCenter.y*scale:-1;
 function echoChip(x:number,y:number,w:number,kind:"terrain"|"points",text:string,negative=false){
  return <g key={kind+text} className="ca-placement-chip" data-kind={kind} data-negative={negative||undefined} transform={`translate(${x} ${y})`}>
   <rect width={w} height="22" rx="8"/><text x={w/2} y="15" textAnchor="middle">{text}</text>
  </g>;
 }
 const animalClearance=Math.max(28,18.5*scale+12);
 const animalLabelY=animalY-animalClearance-22>12+(echo?.corridors.length??0)*24?animalY-animalClearance-22:animalY+animalClearance;
 const map=<div className="ca-map">
 <div className="ca-map-head" data-mine={mineHead||undefined}><div><small>栖息地手记</small><strong>{focusName}的保护地</strong></div><span>{label}</span></div>
 <div className="ca-map-frame" ref={frame}>
 <svg role="group" aria-label={focusName+"的栖息地地图。"+(stage==="tile"?"点虚线格选择拼块位置。":stage==="animal"?"点高亮空格安置动物。":"")+"可双指缩放或用下方按钮。"} ref={svg} width="100%" height="100%" viewBox={`0 0 ${boxW} ${boxH}`} onPointerDown={begin} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onPointerLeave={e=>{if(!svg.current?.hasPointerCapture(e.pointerId))end(e)}} onWheel={e=>{if(e.ctrlKey||e.metaKey||!onTwist&&tabletop)magnify(e.deltaY>0?.88:1.12,local(e))}}>
 <defs><pattern id={tid+"grid"} width="24" height="24" patternUnits="userSpaceOnUse"><path d="M0 1h2M1 0v2" stroke="#628578" strokeWidth=".8" opacity=".36"/></pattern></defs>
 <rect width="100%" height="100%" fill={tabletop?"transparent":`url(#${tid}grid)`}/>
 <g ref={drawerShift} className="ca-map-drawer-clearance"><g ref={boardPivot} transform={`translate(${tx} ${ty}) scale(${scale})`}>
 {tabletop&&<g className="ca-sunfall" aria-hidden="true" pointerEvents="none">{surface.map(p=>{const v=center(p);return <polygon key={keyOf(p)} points={hex} transform={`translate(${v.x} ${v.y})`}/>})}</g>}
 {tabletop&&<g className="ca-tile-side" aria-hidden="true" pointerEvents="none">{surface.map(p=>{const v=center(p);return <polygon key={keyOf(p)} points={hex} transform={`translate(${v.x} ${v.y+4})`}/>})}</g>}
 {outline.length>0&&<path className="ca-table-footprint" transform="translate(0 1.6)" d={outline.join(" ")} aria-hidden="true" pointerEvents="none"/>}
 {stage==="tile"&&candidates.map(p=>{const v=center(p);return <g key={keyOf(p)} transform={`translate(${v.x} ${v.y})`} tabIndex={0} role="button" data-open={keyOf(p)} data-ca-map-action="tile" aria-label={`拼块放到 ${p.q}，${p.r}`} onClick={()=>hit(p)} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();hit(p,true)}}}><polygon points={hex} className="ca-vacancy" data-cursor={expanded&&cursor&&keyOf(p)===keyOf(cursor)||undefined}/><path d="M-4 0h8m-4-4v8" stroke="#587966" strokeWidth="1.6" pointerEvents="none"/><MapFocus/></g>})}
 {board.map(s=>cell(s))}{ghost&&cell(ghost,true)}
 {trace&&tip&&<g className="ca-live-stitches" data-ca-stitch={trace.land} data-run={trace.run||undefined} aria-hidden="true" pointerEvents="none">
  {traced.map(({from,edge},i)=>{const p=center(from);return <g key={keyOf(from)+":"+edge} transform={`translate(${p.x} ${p.y})`}>
   <path className="ca-live-stitch-bed" d={seamPath(edge)}/>
   <path className="ca-live-stitch-ink" d={seamPath(edge)} style={{animationDelay:Math.min(120,i*18)+"ms"}}/>
  </g>})}
  <g className="ca-live-stitch-note" data-ca-route-note={trace.count} transform={`translate(${tip.x} ${tip.y}) scale(${1/scale})`}>
   <rect x="-37" y="-10" width="74" height="20" rx="7"/>
   <text x="0" y="4" textAnchor="middle">{lands[trace.land]} {trace.count} 块</text>
  </g>
 </g>}
 </g></g>
 {echo&&<g key={echo.turn} className="ca-placement-labels" aria-hidden="true">
  {echo.corridors.map(({land,merged},i)=>echoChip(9,9+i*25,94,"terrain",lands[land]+" +"+merged+" 连片"))}
  {showingAnimal&&animalX>1&&animalX<boxW-1&&animalY>1&&animalY<boxH-1&&
   echoChip(clamp(animalX-37,4,boxW-78),clamp(animalLabelY,4,boxH-26),74,"points",
    fauna[showingAnimal.kind]+" "+(showingAnimal.delta>0?"+":"−")+Math.abs(showingAnimal.delta)+" 分",showingAnimal.delta<0)}
 </g>}
 </svg>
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
