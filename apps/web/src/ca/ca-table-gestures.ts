import { useEffect,useRef,type RefObject } from "react";

/** Performed on the picked piece, not on a detached animation blocking the table. */
export function useTableGestures(root:RefObject<HTMLDivElement|null>,enabled:boolean,matchKey:string){
  const reduced=()=>document.hidden||window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const animations=useRef<Animation[]>([]), frame=useRef(0);
  const live=useRef(enabled);live.current=enabled;
  function cancel(){
    cancelAnimationFrame(frame.current);
    for(const a of animations.current)a.cancel();
    animations.current=[];
  }
  useEffect(()=>{
    const hidden=()=>{if(document.hidden)cancel()};
    document.addEventListener("visibilitychange",hidden);
    return()=>{cancel();document.removeEventListener("visibilitychange",hidden)};
  },[enabled,matchKey]);
  function play(selectors:string[],keys:Keyframe[],duration:number){
    cancel();
    if(!enabled||reduced())return;
    frame.current=requestAnimationFrame(()=>{
      if(!live.current||reduced()||!root.current)return;
      animations.current=selectors.flatMap(sel=>[...root.current!.querySelectorAll(sel)]).map(el=>
        el.animate(keys,{duration,easing:"cubic-bezier(.22,.68,.32,1)"}));
    });
  }
  return {
    take(tileSlot:number,animalSlot:number){
      play([`[data-slot="${tileSlot}"] .ca-offer-tile svg`,`[data-slot="${animalSlot}"] .ca-offer-animal svg`],
        [{transform:"translateY(0)"},{transform:"translateY(-5px)",offset:.44},{transform:"translateY(-2px)"}],215);
    },
    rotate(){
      play(["[data-ca-market-tile] svg","[data-ca-ghost] [data-ca-piece-face]"],
        [{transform:"rotate(-60deg) scale(1)"},{transform:"rotate(6deg) scale(1.07)",offset:.72},{transform:"rotate(0deg) scale(1)"}],240);
    },
    reject(){
      play(["[data-ca-submit]"],[{transform:"translateX(0)"},{transform:"translateX(-3px)",offset:.38},
        {transform:"translateX(2px)",offset:.72},{transform:"translateX(0)"}],140);
    },
  };
}
