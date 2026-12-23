/** 服务器一有新局面就发来，这里排队：先把刚发生的事演完，再换成新局面。 */
import {useEffect,useRef,useState} from "react";
import {count,ingredients,type Count,type Play} from "../../../../packages/coffee/src/engine.ts";
import {showMs} from "../../../../packages/coffee/src/show.ts";
import type {CrSnapshot} from "../../../../packages/coffee/src/protocol.ts";

export const calm=()=>document.documentElement.dataset.motion==="off"||matchMedia("(prefers-reduced-motion: reduce)").matches;
const lastPlay=(s:CrSnapshot)=>s.view?.plays?.at(-1);
export function useStaged(snap:CrSnapshot){
 const [shown,setShown]=useState(snap),[play,setPlay]=useState<Play|null>(null);
 const cur=useRef(snap),queue=useRef<CrSnapshot[]>([]),timer=useRef(0);
 useEffect(()=>()=>{window.clearTimeout(timer.current);timer.current=0;},[]);
 useEffect(()=>{
  if(snap===cur.current)return;
  queue.current.push(snap);
  const commit=()=>{timer.current=0;cur.current=queue.current.shift()!;setShown(cur.current);setPlay(null);if(queue.current.length)next();};
  const next=()=>{
   const to=queue.current[0],from=cur.current,p=lastPlay(to),me=to.players.findIndex(x=>x.id===to.mySeat);
   const fresh=!!p&&!!from.view&&from.match===to.match&&p.n>(lastPlay(from)?.n??0);
   const ms=fresh&&!calm()&&!document.hidden&&queue.current.length<5?showMs(p,p!.seat===me):0;
   if(!ms)return commit();
   setPlay(p!);timer.current=window.setTimeout(commit,ms);
  };
  if(!timer.current)next();
 },[snap]);
 return {s:shown,play,fresh:shown===snap&&!play};
}

/** 把一个图从这里飞到那里，飞完就没了 */
export function fly(from:Element|null|undefined,to:Element|null|undefined,o:{ms?:number;delay?:number;end?:number;arc?:number;size?:number;done?:()=>void}={}){
 if(!from||!to||calm())return o.done?.();
 const a=from.getBoundingClientRect(),b=to.getBoundingClientRect();if(!a.width||!b.width)return o.done?.();
 const w=o.size??a.width,h=o.size??a.height,g=document.createElement("div");
 g.className="cr-ghost";g.style.cssText=`left:${a.left+a.width/2-w/2}px;top:${a.top+a.height/2-h/2}px;width:${w}px;height:${h}px`;
 g.append(from.cloneNode(true));document.body.append(g);
 const x=b.left+b.width/2-a.left-a.width/2,y=b.top+b.height/2-a.top-a.height/2,end=o.end??.55;
 const move=g.animate([{transform:"none",opacity:1},{transform:`translate(${x*.5}px,${y*.5-(o.arc??34)}px) scale(${1.080})`,opacity:1,offset:.5},{transform:`translate(${x}px,${y}px) scale(${end})`,opacity:.9}],{duration:o.ms??360,delay:o.delay??0,easing:"cubic-bezier(.45,.05,.55,.95)",fill:"both"});
 const over=()=>{g.remove();o.done?.();};
 move.onfinish=over;move.oncancel=over;
}
export const addBags=(...list:(Count|undefined)[])=>{const out:Count={};for(const b of list)for(const k of ingredients)if(b&&count(b,k))out[k]=count(out,k)+count(b,k);return out;};
export const size=(b:Count)=>ingredients.reduce((n,k)=>n+count(b,k),0);
export const inside=(cup:Count,needs:Count)=>ingredients.every(k=>count(cup,k)<=count(needs,k));
