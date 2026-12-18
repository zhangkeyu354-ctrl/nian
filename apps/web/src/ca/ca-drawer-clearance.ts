import {useLayoutEffect,type RefObject} from "react";

type Bounds=Pick<DOMRect,"left"|"right"|"top"|"bottom">;
type Shift={x:number;y:number};
const zero:Shift={x:0,y:0};
const hits=(a:Bounds,b:Bounds)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
const shifted=(b:Bounds,{x,y}:Shift)=>({left:b.left+x,right:b.right+x,top:b.top+y,bottom:b.bottom+y});
const within=(b:Bounds,f:Bounds)=>b.left>=f.left&&b.right<=f.right&&b.top>=f.top&&b.bottom<=f.bottom;
const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value));

/** Move only when actually covered, without scaling the hex or changing its coordinates. */
export function findDrawerShift(piece:Bounds,drawer:Bounds,frame:Bounds):Shift{
 if(!hits(piece,drawer))return zero;
 const safe={left:frame.left+4,right:frame.right-4,top:frame.top+4,bottom:frame.bottom-4};
 const pad=8;
 const around={left:drawer.left-pad,right:drawer.right+pad,top:drawer.top-pad,bottom:drawer.bottom+pad};
 const x=clamp(0,safe.left-piece.left,safe.right-piece.right);
 const y=clamp(0,safe.top-piece.top,safe.bottom-piece.bottom);
 const choices=[
  {x,y:Math.floor(around.top-piece.bottom)},
  {x:Math.floor(around.left-piece.right),y},
  {x:Math.ceil(around.right-piece.left),y},
  {x,y:Math.ceil(around.bottom-piece.top)},
 ];
 return choices.filter(move=>{const end=shifted(piece,move);return within(end,safe)&&!hits(end,around)})
  .sort((a,b)=>Math.hypot(a.x,a.y)-Math.hypot(b.x,b.y))[0]??zero;
}

export function useDrawerClearance(
 root:RefObject<HTMLDivElement|null>,svg:RefObject<SVGSVGElement|null>,layer:RefObject<SVGGElement|null>,
 open:boolean,motion:boolean,geometry:string,
){
 useLayoutEffect(()=>{
  const frame=root.current,canvas=svg.current,slide=layer.current;
  if(!frame||!canvas||!slide)return;
  const reduce=matchMedia("(prefers-reduced-motion: reduce)");
  const transform=motion&&!reduce.matches?"transform 150ms cubic-bezier(.19,.7,.25,1)":"none";
  const place=(x:number,y:number)=>{
   const css=x||y?`translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`:"";
   if(slide.style.transition!==transform)slide.style.transition=transform;
   if(slide.style.transform!==css)slide.style.transform=css;
  };
  if(!open){place(0,0);return;}
  let id=0,retry=0,dialog:HTMLDialogElement|null=null;
  const observer=new ResizeObserver(schedule);
  const table=frame.closest(".ca-desk");
  function update(){
   if(!frame||!canvas||!slide)return;
   const current=table?.querySelector<HTMLDialogElement>(".ca-sheet[open]:has(.ca-landmark-book[data-picking=true])")??null;
   const point=frame.querySelector<SVGGElement>("[data-ca-ghost]");
   if(!current||!point){if(++retry<=4)schedule();else place(0,0);return;}
   if(dialog!==current){if(dialog)observer.unobserve(dialog);dialog=current;observer.observe(dialog);}
   const start=canvas.getScreenCTM(), moved=slide.getScreenCTM();
   if(!start||!moved)return;
   // Measure the page-space ghost with the current easing offset subtracted.
   // Re-measuring during a resize cannot alternate between two shifted answers.
   const raw=shifted(point.getBoundingClientRect(),{x:start.e-moved.e,y:start.f-moved.f});
   const offset=findDrawerShift(raw,current.getBoundingClientRect(),frame.getBoundingClientRect());
   place(offset.x/Math.max(.01,Math.hypot(start.a,start.b)),offset.y/Math.max(.01,Math.hypot(start.c,start.d)));
  }
  function schedule(){cancelAnimationFrame(id);id=requestAnimationFrame(update);}
  observer.observe(frame);
  schedule();
  return ()=>{cancelAnimationFrame(id);observer.disconnect()};
 },[root,svg,layer,open,motion,geometry]);
}
