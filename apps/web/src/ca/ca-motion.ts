import {useEffect,useLayoutEffect,useRef,useState} from "react";
import type {CaView} from "../../../../packages/shared/src/ca/engine.ts";
import {placementEcho,type PlacementEcho} from "./ca-placement-echo.ts";
import type {CaLastPlacement} from "../../../../packages/shared/src/ca-protocol.ts";
import {confirmLandmarkFeedback,type LandmarkDraftPin,type LandmarkFeedback} from "./CaLandmarkTrail.tsx";
type Sprite={box:DOMRect;svg:SVGSVGElement};
type Pair={tile?:Sprite;animal?:Sprite};
type Stock={tiles:Map<string,Sprite>;animals:Map<string,Sprite>};
const empty=():Stock=>({tiles:new Map(),animals:new Map()});
const noMotion=()=>document.visibilityState==="hidden"||window.matchMedia("(prefers-reduced-motion: reduce)").matches;
function rect(el:Element|null|undefined,ignoreHold=false){
 if(!el||!el.isConnected)return;const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
 if(r.width<4||r.height<4||x<1||y<1||x>=innerWidth-1||y>=innerHeight-1)return;
 for(let a:Element|null=el;a&&a!==document.body;a=a.parentElement){const s=getComputedStyle(a);
 if(s.display==="none"||s.visibility==="hidden"||(!ignoreHold&&s.opacity==="0"))return;
 if(a===el)continue;const clip=a.getBoundingClientRect();
 if(s.overflowX!=="visible"&&(x<=clip.left||x>=clip.right))return;
 if(s.overflowY!=="visible"&&(y<=clip.top||y>=clip.bottom))return;
 }return r;
}
let serial=0;
function picture(el:SVGSVGElement|null|undefined):Sprite|undefined{
 const box=rect(el);if(!box||!el)return;
 const svg=el.cloneNode(true) as SVGSVGElement;const ids=new Map<string,string>(),prefix="cafly"+(++serial)+"-";
 for(const node of svg.querySelectorAll("[id]")){const old=node.id;ids.set(old,prefix+old);node.id=prefix+old}
 for(const node of svg.querySelectorAll("*"))for(const att of [...node.attributes])if(att.value.includes("#")){
 const value=att.value.replace(/url\(#([^)]+)\)/g,(all,id:string)=>ids.has(id)?"url(#"+ids.get(id)+")":all);
 if(att.value!==value)node.setAttribute(att.name,value);
 }svg.removeAttribute("class");return {box,svg};
}
function watchStock(el:HTMLElement|null):Stock{
 const stock=empty();for(const offer of el?.querySelectorAll<HTMLElement>(".ca-offer[data-tile]")??[]){
 const t=picture(offer.querySelector(".ca-offer-tile svg")),a=picture(offer.querySelector(".ca-offer-animal svg"));
 if(t)stock.tiles.set(offer.dataset.tile!,t);if(a)stock.animals.set(offer.dataset.slot+"|"+offer.dataset.beast,a);
 }return stock;
}
export function useMotionSetting(){
 const [wanted,setWanted]=useState(()=>{try{return localStorage.getItem("ca:motion")!=="off"}catch{return true}});
 const [reduced,setReduced]=useState(()=>window.matchMedia("(prefers-reduced-motion: reduce)").matches);
 useEffect(()=>{const mq=window.matchMedia("(prefers-reduced-motion: reduce)"),onChange=()=>setReduced(mq.matches);mq.addEventListener("change",onChange);return()=>mq.removeEventListener("change",onChange)},[]);
 const toggle=()=>setWanted(w=>{try{localStorage.setItem("ca:motion",w?"off":"on")}catch{}return !w});
 return {wanted,reduced,enabled:wanted&&!reduced,toggle};
}
export function usePlacedPieces(game:CaView,seat:string,mine:string|null,matchKey:string,receipt:CaLastPlacement|undefined,enabled:boolean,online:boolean){
 const root=useRef<HTMLDivElement>(null),pool=useRef<Stock>(empty()),pinned=useRef<{tileId:string;turn:number;pieces:Pair}|null>(null);
 const localLandmark=useRef<(LandmarkDraftPin&{matchKey:string;turn:number;tileId:string})|null>(null);
 const last=useRef<{match:string;turn:number;stamp:number;online:boolean;own?:CaView["players"][number]["board"]} | null>(null);
 const jobs=useRef(new Set<()=>void>()),afterReconnect=useRef(false),showing=useRef(seat),allow=useRef(enabled&&online);
 const [recent,setRecent]=useState<CaLastPlacement|null>(null);
 const [echo,setEcho]=useState<PlacementEcho|null>(null);
 const [landmarkFeedback,setLandmarkFeedback]=useState<LandmarkFeedback|null>(null);showing.current=seat;allow.current=enabled&&online;
 const quietLandmark=()=>setLandmarkFeedback(current=>current?.motion?{...current,motion:null}:current);
 const clear=()=>{for(const j of [...jobs.current])j();jobs.current.clear()};
 function later(fn:()=>void,ms:number){const id=setTimeout(()=>{jobs.current.delete(stop);fn()},ms);const stop=()=>clearTimeout(id);jobs.current.add(stop)}
 function next(fn:()=>void){const id=requestAnimationFrame(()=>{jobs.current.delete(stop);fn()});const stop=()=>cancelAnimationFrame(id);jobs.current.add(stop)}
 function pin(tileId:string,landmark?:LandmarkDraftPin){
 localLandmark.current=landmark?{...landmark,matchKey,turn:game.turn,tileId}:null;const el=root.current;pinned.current={tileId,turn:game.turn,pieces:{
   tile:picture(el?.querySelector("[data-ca-market-tile] svg")),
   animal:picture(el?.querySelector("[data-ca-market-animal] svg")),
 }}}
 const unpin=()=>{pinned.current=null;localLandmark.current=null};
 function allowed(actor:string){return allow.current&&!!root.current&&showing.current===actor&&!noMotion()&&!document.querySelector("dialog[open]")}
 function hold(el:Element|null|undefined,ms?:number){
  if(!el)return ()=>{};
  const a=el.animate([{opacity:0},{opacity:0}],{duration:ms??1,fill:ms===undefined?"both":"none"});
  const end=()=>{a.cancel();jobs.current.delete(end)};
  jobs.current.add(end);if(ms!==undefined)a.onfinish=end;
  a.oncancel=()=>jobs.current.delete(end);
  return end;
 }
 function pulse(el:Element|null|undefined,frames:Keyframe[],duration:number){
  if(!el)return;
  const a=el.animate(frames,{duration,easing:"ease-out",fill:"backwards"});
  const end=()=>{a.cancel();jobs.current.delete(end)};
  jobs.current.add(end);a.onfinish=end;a.oncancel=()=>jobs.current.delete(end);
 }
 function cueText(desk:HTMLElement,part:"stamp"|"wildlife"){
  pulse(desk.querySelector('[data-ca-beat="'+part+'"]'),[
   {backgroundColor:"transparent"},{backgroundColor:"#dfce9e",offset:.36},{backgroundColor:"transparent"}
  ],190);
 }
 function fly(source:Sprite|undefined,target:Element|null|undefined,part:"tile"|"animal"|"release",who:CaLastPlacement,local:boolean){
 const dest=rect(target,part==="animal");if(!source||!dest||!allowed(who.seatId))return false;
 const f=source.box,sx=f.x+f.width/2,sy=f.y+f.height/2;if(sx<1||sy<1||sx>=innerWidth-1||sy>=innerHeight-1)return false;
 const dx=dest.x+dest.width/2-sx,dy=dest.y+dest.height/2-sy;
 const released=part==="release";const end=released?0.50:Math.max(.28,Math.min(3.2,Math.min(dest.width/f.width,dest.height/f.height)));
 const node=document.createElement("span");node.className="ca-flight-piece";node.dataset.part=part;node.dataset.seat=who.seatId;node.dataset.owner=local?"self":"other";node.dataset.turn=String(who.turn);
 const right=dest.x+dest.width/2,bottom=dest.y+dest.height/2;node.dataset.from=Math.round(sx)+","+Math.round(sy);node.dataset.to=Math.round(right)+","+Math.round(bottom);
 node.setAttribute("aria-hidden","true");Object.assign(node.style,{left:f.left+"px",top:f.top+"px",width:f.width+"px",height:f.height+"px"});
 node.append(source.svg);document.body.append(node);
 const track=part==="tile"?235:released?200:193, bend=Math.min(released?17:12,Math.hypot(dx,dy)*.09);
 const anim=node.animate([{transform:"translate(0,0) scale(1)",opacity:.97},
 {transform:"translate("+dx*.53+"px,"+(dy*.53-bend)+"px) scale("+((1+end)/2)+")",opacity:1,offset:.53},
 {transform:"translate("+dx+"px,"+dy+"px) scale("+end+")",opacity:released?0:.55}],
 {duration:track,easing:"cubic-bezier(.22,.69,.28,1)",fill:"both"});
 const stop=()=>{anim.cancel();node.remove();jobs.current.delete(stop)};jobs.current.add(stop);anim.onfinish=stop;anim.oncancel=()=>{node.remove();jobs.current.delete(stop)};
 return true;
 }
 // Keep the last visible supply geometry. Do not "remember" an offscreen actor's board.
 useLayoutEffect(()=>{const el=root.current;const prev=last.current,stamp=receipt?.turn??0;
 const fresh=!!prev&&prev.match===matchKey&&prev.online&&online&&receipt?.turn===prev.turn&&receipt.turn>prev.stamp&&game.turn===prev.turn+1;
 const pair=receipt&&pinned.current?.turn===receipt.turn&&pinned.current.tileId===receipt.tileId?pinned.current.pieces:undefined;
 const stock=pool.current;const recovered=afterReconnect.current;
 if(!online){afterReconnect.current=true;clear();unpin();setRecent(null);setLandmarkFeedback(null);setEcho(null)}
 if(online&&prev?.online&&game.turn!==prev.turn)afterReconnect.current=false;
 if(prev?.match!==matchKey){afterReconnect.current=false;clear();unpin();setLandmarkFeedback(null);setEcho(null)}
 if(fresh&&receipt){
 const intent=localLandmark.current;
 const story=intent&&!recovered&&seat===receipt.seatId&&intent.matchKey===matchKey&&intent.turn===receipt.turn&&intent.tileId===receipt.tileId
   ?confirmLandmarkFeedback(game,receipt,intent):undefined;
 unpin();setLandmarkFeedback(story??null);
 if(enabled&&!recovered&&!noMotion()){
 clear();const actor=receipt.seatId;

 if(seat===actor){const tile=pair?.tile??stock.tiles.get(receipt.tileId),animal=pair?.animal??stock.animals.get(receipt.tokenIndex+"|"+receipt.animal);
 next(()=>next(()=>{if(!allowed(actor))return;const desk=root.current!;
 const at=(p:{q:number;r:number})=>desk.querySelector('[data-point="'+p.q+','+p.r+'"]');
 const targetTile=at(receipt.position),tileLanded=fly(tile,targetTile,"tile",receipt,!!pair);
 if(tileLanded)hold(targetTile?.querySelector("[data-ca-piece-face]"),215);
 const targetAnimal=receipt.wildlifeAt?at(receipt.wildlifeAt)?.querySelector("[data-ca-board-token]"):null;
 const animalVisible=animal&&targetAnimal&&rect(targetAnimal,true)?targetAnimal:null;
 const sendAnimal=()=>receipt.wildlifeAt?fly(animal,targetAnimal,"animal",receipt,!!pair):
  fly(animal,desk.querySelector("[data-release-anchor]"),"release",receipt,!!pair);
 if(story){
  const wood=targetTile?.querySelector(".ca-map-landmark"),woodFace=wood?.querySelector(".ca-landmark-pulse");
  // If the important mark is offscreen, show the server result without a
  // detached animal animation. No sprite should pretend to land by itself.
  if(!wood||!woodFace||!rect(wood,true))return;
  const beats=tileLanded?{stamp:218,wildlife:315}:{stamp:80,wildlife:155};
  const began=performance.now();
  setLandmarkFeedback(current=>current?.receipt===receipt?{...story,motion:beats}:current);
  const revealWood=hold(wood),revealAnimal=hold(animalVisible);
  later(()=>{
   revealWood();
   if(!allowed(actor)||!rect(wood,true)){revealAnimal();quietLandmark();return;}
   // Reveal the real SVG and start its pulse in this task, not in a delayed
   // React effect. The animal cannot start until the stamp has been revealed.
   pulse(woodFace,[{opacity:.43},{opacity:.95,offset:.34},{opacity:0}],270);
   cueText(desk,"stamp");
   setRecent(receipt);
   const launchAnimal=()=>{
    if(!allowed(actor)){revealAnimal();quietLandmark();return;}
    if(sendAnimal())later(revealAnimal,175);else revealAnimal();
    cueText(desk,"wildlife");
    later(quietLandmark,240);
    later(()=>setRecent(null),300);
   };
   // Use the stamp's render opportunity; keep the normal cadence only if
   // budget remains. Under load, co-display beats rather than stacking delays.
   next(()=>{
    const left=beats.wildlife-(performance.now()-began);
    if(left>6)later(launchAnimal,left);else launchAnimal();
   });
  },beats.stamp);
  return;
 }
 if(animalVisible)hold(animalVisible,tileLanded?385:175);
 later(()=>{if(!allowed(actor))return;setRecent(receipt);sendAnimal();later(()=>setRecent(null),375)},tileLanded?180:0);
 }))}
 else {const chip=el?.closest(".ca-world")?.querySelector<HTMLElement>('[data-ca-seat="'+CSS.escape(actor)+'"]');if(chip&&rect(chip)&&!document.querySelector("dialog[open]")){
 const a=chip.animate([{boxShadow:"inset 0 -3px #a55e2e",offset:0},{boxShadow:"inset 0 -1px transparent",offset:1}],{duration:370});const stop=()=>a.cancel();jobs.current.add(stop);a.onfinish=()=>jobs.current.delete(stop);
 }}
 }
 // A fresh confirmed action pinned by this screen can play even after
 // reconnect. Restoring the room has no local pin and cannot play it.
 const current=seat===mine&&mine===receipt.seatId&&prev?.own&&pair&&allowed(receipt.seatId)
   ?game.players.find(p=>p.seatId===receipt.seatId):undefined;
 const nextEcho=current&&prev?.own?placementEcho(prev.own,current.board,receipt,game):null;
 setEcho(nextEcho);
 if(nextEcho)later(()=>setEcho(shown=>shown===nextEcho?null:shown),1100);
 }
 last.current={match:matchKey,turn:game.turn,stamp,online,own:online&&enabled&&mine===seat&&game.activeSeatId===mine?game.players.find(p=>p.seatId===mine)?.board:undefined};
 });
 useLayoutEffect(()=>{const el=root.current;if(!el)return;let frame=0;const snap=()=>{pool.current=watchStock(el)};snap();
 const changed=()=>{clear();pinned.current=null;setRecent(null);setEcho(null);quietLandmark();cancelAnimationFrame(frame);frame=requestAnimationFrame(snap)};
 const ob=new ResizeObserver(()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(snap)});ob.observe(el);
 const visible=()=>{if(document.hidden){afterReconnect.current=true;changed()}};
 const interrupt=(e:Event)=>{if(jobs.current.size&&e.target instanceof Element&&e.target.closest(".ca-map,.ca-field,.ca-players,.ca-top")){clear();setRecent(null);setEcho(null);quietLandmark()}};
 addEventListener("resize",changed);document.addEventListener("pointerdown",interrupt,true);document.addEventListener("wheel",interrupt,true);document.addEventListener("scroll",changed,true);document.addEventListener("visibilitychange",visible);
 return()=>{cancelAnimationFrame(frame);ob.disconnect();removeEventListener("resize",changed);document.removeEventListener("pointerdown",interrupt,true);document.removeEventListener("wheel",interrupt,true);document.removeEventListener("scroll",changed,true);document.removeEventListener("visibilitychange",visible)};
 },[game.market,game.turn,seat]);
 useEffect(()=>{clear();setRecent(null);setEcho(null);pinned.current=null;quietLandmark();return clear},[enabled,online,seat,mine,matchKey]);
 const story=online&&landmarkFeedback?.receipt.turn===receipt?.turn&&landmarkFeedback?.receipt.match===receipt?.match&&landmarkFeedback?.receipt.seatId===seat?landmarkFeedback:null;
 const feedback=online&&enabled&&mine===seat&&receipt?.seatId===mine&&echo?.turn===receipt?.turn?echo:null;
 return {root,pin,unpin,recent,story,feedback};
}
