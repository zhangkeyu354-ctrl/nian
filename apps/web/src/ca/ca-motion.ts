import {useEffect,useLayoutEffect,useRef,useState} from "react";
import type {CaView} from "../../../../packages/shared/src/ca/engine.ts";
import {placementEcho,type PlacementEcho} from "./ca-placement-echo.ts";
import type {CaLastPlacement} from "../../../../packages/shared/src/ca-protocol.ts";
import {fxAnimal,fxLand,fxSparkle} from "./ca-fx.ts";
import {sfxAnimal,sfxAway,sfxCone,sfxLand,sfxLink,sfxOther} from "./ca-sfx.ts";
import {confirmLandmarkFeedback,type LandmarkDraftPin,type LandmarkFeedback} from "./CaLandmarkTrail.tsx";
import {corridorGroups} from "../../../../packages/shared/src/ca/landmark-scoring.ts";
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
/** 飞行时长：地块慢一点看得清，动物随后跟上 */
const TILE_MS=440,ANIMAL_MS=400,AWAY_MS=520;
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
/** 这块地接上后，它所在的每种连片有多少块 */
function placementLinks(game:CaView,receipt:CaLastPlacement):number[]{
 const board=game.players.find(p=>p.seatId===receipt.seatId)?.board,cell=board?.find(c=>c.q===receipt.position.q&&c.r===receipt.position.r);
 return !board||!cell?[]:[...new Set(cell.tile.edges)].map(land=>corridorGroups(board,land).find(g=>g.includes(cell))?.length??0);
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
 const track=part==="tile"?TILE_MS:released?AWAY_MS:ANIMAL_MS, bend=Math.min(released?46:74,24+Math.hypot(dx,dy)*.2),tilt=(dx>0?1:-1)*(released?30:part==="tile"?9:16);
 const anim=node.animate([{transform:"translate(0,0) scale(1)",opacity:.97},
 {transform:"translate("+dx*.53+"px,"+(dy*.53-bend)+"px) scale("+Math.max(1,end)*1.2+") rotate("+tilt+"deg)",opacity:1,offset:.5},
 {transform:"translate("+dx+"px,"+dy+"px) scale("+end+")",opacity:released?0:1}],
 {duration:track,easing:"cubic-bezier(.42,.12,.4,1)",fill:"both"});
 const stop=()=>{anim.cancel();node.remove();jobs.current.delete(stop)};jobs.current.add(stop);anim.onfinish=stop;anim.oncancel=()=>{node.remove();jobs.current.delete(stop)};
 return true;
 }
 /** 松果从地块飞进名牌 */
 function cone(x:number,y:number,actor:string){
  const chip=root.current?.closest(".ca-world")?.querySelector('[data-ca-seat="'+CSS.escape(actor)+'"] .ca-cones'),to=rect(chip);
  sfxCone();fxSparkle(x,y,12);if(!to)return;
  const n=document.createElement("span");n.className="ca-flight-cone";n.innerHTML='<svg viewBox="0 0 24 26"><path stroke="currentColor" stroke-width="2.4" fill="none" d="m12 2-2 4m1 0q6 0 8 6c2 5-1 10-6 11-5-1-9-5-8-10q0-5 6-7zm-4 5 4 3 4-3m-9 5 6 3 6-4m-6 4v3M10 8l2 2 3-3"/></svg>';
  Object.assign(n.style,{left:x-17+"px",top:y-17+"px"});document.body.append(n);
  const dx=to.x+to.width/2-x,dy=to.y+to.height/2-y;
  const a=n.animate([{transform:"scale(.3)",opacity:0},{transform:"translateY(-26px) scale(1.35)",opacity:1,offset:.28},{transform:`translate(${dx}px,${dy}px) scale(.5) rotate(200deg)`,opacity:1}],{duration:820,easing:"cubic-bezier(.5,.05,.35,1)",fill:"both"});
  const stop=()=>{a.cancel();n.remove();jobs.current.delete(stop)};jobs.current.add(stop);
  a.onfinish=()=>{stop();fxSparkle(to.x+to.width/2,to.y+to.height/2,9);pulse(chip,[{transform:"scale(1.5)"},{transform:"none"}],360)};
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
 const targetTile=at(receipt.position),own=!!pair;
 // 自己放的：地块本来就摆在那儿，直接从手里按下去；别人放的才从供给区飞过来
 const tileLanded=!own&&fly(tile,targetTile,"tile",receipt,false);
 const face=targetTile?.querySelector("[data-ca-piece-face]"),sideOf=(el:Element|null|undefined)=>{const b=rect(el,true);return b?{x:b.x+b.width/2,y:b.y+b.height/2,size:b.width}:undefined};
 const placed=game.players.find(p=>p.seatId===actor)?.board.find(c=>c.q===receipt.position.q&&c.r===receipt.position.r);
 const kinds=placed?[...new Set(placed.tile.edges)]:[];
 const thud=()=>{const b=sideOf(targetTile?.querySelector("polygon"));sfxLand(kinds);if(b)fxLand(b.x,b.y,b.size,kinds)};
 if(own&&face)pulse(face,[{transform:"translateY(-13px) scale(1.17)"},{transform:"translateY(2px) scale(.965)",offset:.6},{transform:"none"}],330);
 const settle=own?195:tileLanded?TILE_MS-10:0;
 later(()=>{if(allowed(actor))thud()},settle);
 const links=placed?Math.max(0,...placementLinks(game,receipt)):0;
 if(links>1)later(()=>{if(allowed(actor))sfxLink(links)},settle+170);
 if(tileLanded)hold(targetTile?.querySelector("[data-ca-piece-face]"),TILE_MS-15);
 const targetAnimal=receipt.wildlifeAt?at(receipt.wildlifeAt)?.querySelector("[data-ca-board-token]"):null;
 const animalVisible=animal&&targetAnimal&&rect(targetAnimal,true)?targetAnimal:null;
 const sendAnimal=()=>receipt.wildlifeAt?fly(animal,targetAnimal,"animal",receipt,!!pair):
  fly(animal,desk.querySelector("[data-release-anchor]"),"release",receipt,!!pair);
 // 动物落定：压一下、溅出它自己的动静；住进有松果的地，松果飞到那个人的名牌上
 const welcome=()=>{
  if(!allowed(actor))return;
  if(!receipt.wildlifeAt){sfxAway();return}
  const b=sideOf(targetAnimal);sfxAnimal(receipt.animal);
  if(b){fxAnimal(b.x,b.y,b.size,receipt.animal,receipt.position.q===receipt.wildlifeAt.q&&receipt.position.r===receipt.wildlifeAt.r?undefined:sideOf(targetTile?.querySelector("polygon")));
   pulse(targetAnimal,[{transform:"scale(1.28)"},{transform:"scale(.93)",offset:.45},{transform:"none"}],380);
   if(receipt.earnedNature)later(()=>cone(b.x,b.y,actor),330)}
 };
 if(story){
  const wood=targetTile?.querySelector(".ca-map-landmark"),woodFace=wood?.querySelector(".ca-landmark-pulse");
  // If the important mark is offscreen, show the server result without a
  // detached animal animation. No sprite should pretend to land by itself.
  if(!wood||!woodFace||!rect(wood,true))return;
  const beats={stamp:settle+40,wildlife:settle+260};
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
    if(sendAnimal())later(()=>{revealAnimal();welcome()},ANIMAL_MS-15);else{revealAnimal();welcome()}
    cueText(desk,"wildlife");
    later(quietLandmark,ANIMAL_MS+120);
    later(()=>setRecent(null),ANIMAL_MS+180);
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
 const wait=settle+(own?70:60);
 const revealAnimal=hold(animalVisible);
 later(()=>{if(!allowed(actor)){revealAnimal();return}setRecent(receipt);
  if(sendAnimal())later(()=>{revealAnimal();welcome()},ANIMAL_MS-15);else{revealAnimal();welcome()}
  later(()=>setRecent(null),ANIMAL_MS+200)},wait);
 }))}
 else {const chip=el?.closest(".ca-world")?.querySelector<HTMLElement>('[data-ca-seat="'+CSS.escape(actor)+'"]');if(chip&&rect(chip)&&!document.querySelector("dialog[open]")){
 // 正看着自己的地图：对手拿走的地块和动物飞去他的小地图（没有就飞去名牌）
 const tile=stock.tiles.get(receipt.tileId),animal=stock.animals.get(receipt.tokenIndex+"|"+receipt.animal);
 const mini=el?.querySelector('[data-ca-opponent-map="'+CSS.escape(actor)+'"]'),goal=rect(mini)?mini!:chip,to=rect(goal)!;
 const go=(s:Sprite|undefined,delay:number,part:string)=>{if(!s)return;const n=document.createElement("span");n.className="ca-flight-away";n.dataset.part=part;n.append(s.svg);
  Object.assign(n.style,{left:s.box.left+"px",top:s.box.top+"px",width:s.box.width+"px",height:s.box.height+"px"});document.body.append(n);
  const dx=to.x+to.width/2-s.box.x-s.box.width/2,dy=to.y+to.height/2-s.box.y-s.box.height/2,z=Math.min(.6,to.height*.7/s.box.height);
  const a=n.animate([{transform:"none"},{transform:"translateY(-16px) scale(1.22)",offset:.26},{transform:`translate(${dx}px,${dy}px) scale(${z})`,opacity:1,offset:.94},{transform:`translate(${dx}px,${dy}px) scale(${z*.7})`,opacity:0}],{duration:760,delay,easing:"cubic-bezier(.45,.08,.3,1)",fill:"both"});
  const stop=()=>{a.cancel();n.remove();jobs.current.delete(stop)};jobs.current.add(stop);a.onfinish=stop};
 sfxOther();go(tile,0,"tile");go(animal,90,"animal");
 later(()=>{pulse(goal,[{transform:"scale(1.07)",filter:"brightness(1.35)"},{transform:"none",filter:"none"}],420);if(receipt.earnedNature){const c=rect(chip.querySelector(".ca-cones"));sfxCone();if(c){fxSparkle(c.x+c.width/2,c.y+c.height/2,9);pulse(chip.querySelector(".ca-cones"),[{transform:"scale(1.6)"},{transform:"none"}],420)}}},740);
 }}
 }
 // A fresh confirmed action pinned by this screen can play even after
 // reconnect. Restoring the room has no local pin and cannot play it.
 const current=seat===mine&&mine===receipt.seatId&&prev?.own&&pair&&allowed(receipt.seatId)
   ?game.players.find(p=>p.seatId===receipt.seatId):undefined;
 const nextEcho=current&&prev?.own?placementEcho(prev.own,current.board,receipt,game):null;
 setEcho(nextEcho);
 if(nextEcho)later(()=>setEcho(shown=>shown===nextEcho?null:shown),2300);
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
