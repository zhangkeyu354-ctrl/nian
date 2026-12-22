import {useCallback,useEffect,useRef,useState} from "react";
import {flushSync} from "react-dom";
import type {LLSnapshot} from "../../../../packages/love-letter/src/protocol.ts";

/** 演出导演：换到下一张桌面之前演完出牌，换完之后演摸牌和发牌。 */
export type Show={ready:()=>boolean;before:(old:LLSnapshot,next:LLSnapshot)=>Promise<void>;after:(old:LLSnapshot,next:LLSnapshot)=>Promise<void>;rush:(on:boolean)=>void;reset:()=>void;deal:(s:LLSnapshot)=>Promise<void>};
const mark=(s:LLSnapshot)=>s.match+":"+s.version;

/**
 * 服务器一口气发来的几步按顺序演，不让牌桌直接跳到结果。
 * 本人还没收起私函（hold）时先停在那一步。不能演的时候（减少动态、页面在后台、刚重连）直接显示最新一步；积压太多时加速。
 */
export function useStaged(latest:LLSnapshot,show:Show,hold=false){
 const [shown,setShown]=useState(latest),[playing,setPlaying]=useState(false);
 const queue=useRef<LLSnapshot[]>([]),current=useRef(latest),running=useRef(false),alive=useRef(true),newest=useRef(latest),actor=useRef(show);
 const held=useRef(hold);held.current=hold;actor.current=show;newest.current=latest;
 const commit=useCallback((s:LLSnapshot)=>{current.current=s;flushSync(()=>setShown(s));},[]);
 const run=useCallback(async()=>{
  if(running.current||held.current||!queue.current.length)return;running.current=true;setPlaying(true);
  while(queue.current.length&&alive.current&&!held.current){
   if(!actor.current.ready()){actor.current.reset();commit(newest.current);queue.current=[];break;}
   const next=queue.current.shift()!,old=current.current;actor.current.rush(queue.current.length>1);
   try{await actor.current.before(old,next);}catch{actor.current.reset();}
   if(!alive.current)return;
   commit(next);
   try{await actor.current.after(old,next);}catch{actor.current.reset();}
  }
  running.current=false;if(alive.current){setPlaying(false);if(mark(current.current)===mark(newest.current)&&current.current!==newest.current)commit(newest.current);}
 },[commit]);
 useEffect(()=>{
  alive.current=true;const first=current.current;
  // 刚开局坐到牌桌前：先发牌，发完才能出牌
  if(first.table?.phase==="play"&&!first.table.log.length&&actor.current.ready()){
   running.current=true;setPlaying(true);
   void actor.current.deal(first).catch(()=>actor.current.reset()).then(()=>{running.current=false;if(!alive.current)return;setPlaying(false);void run();});
  }
  return()=>{alive.current=false;actor.current.reset();};
 },[]);
 useEffect(()=>{if(!hold)void run();},[hold,run]);
 useEffect(()=>{
  const last=queue.current.at(-1)??current.current;
  if(latest===last)return;
  if(mark(latest)===mark(last)){                                   // 只是有人上线、离线
   if(queue.current.length)queue.current[queue.current.length-1]=latest;else if(!running.current){current.current=latest;setShown(latest);}
   return;
  }
  queue.current.push(latest);queueMicrotask(()=>void run());
 },[latest,run]);
 return {shown,playing};
}
