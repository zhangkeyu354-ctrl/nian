/** 胡闹咖啡厅的画：全部是矢量图，照大厅封面的画风（平涂、少描边、墨绿奶油橘红）。 */
import {useId,type ReactNode} from "react";
import {count,ingredients,type Count,type Ingredient} from "../../../../packages/coffee/src/engine.ts";

export const names:Record<Ingredient,string>={coffee:"咖啡豆",milk:"牛奶",steam:"蒸汽",ice:"冰块",chocolate:"巧克力",caramel:"焦糖",tea:"茶叶",water:"水"};
/** 每家的围裙颜色 */
export const SEAT=["#e15b3c","#2b7a9e","#dd9422","#84569c"];
const FUR=[["#fff6e4","#f3b9a4"],["#8f9ba6","#e8b9b4"],["#5a3a32","#d99a86"],["#f2ae63","#f6d3b0"]];

const BEAN=(x:number,y:number,r:number,s=1)=><g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}><ellipse rx="9.5" ry="12.5" fill="#4b2c28"/><path d="M-7-8A9.5 12.5 0 0 1 4-11.5Q-9 0-3 11.6A9.5 12.5 0 0 1-7-8" fill="#7a4636"/><path d="M1.5-11.5Q-5-3 1 0t-1.5 11.8" fill="none" stroke="#fdeccb" strokeWidth="2.2" strokeLinecap="round"/></g>;
const ING:Record<Ingredient,ReactNode>={
 coffee:<>{BEAN(17,28,-28)}{BEAN(33,22,24,.96)}</>,
 milk:<><path d="M18 6h12v7l5 8v19a4 4 0 0 1-4 4H17a4 4 0 0 1-4-4V21l5-8Z" fill="#fffaf0" stroke="#b9ac94" strokeWidth="1.6"/><path d="M13 26h22v11H13Z" fill="#e15b3c"/><path d="M24 28.5c3 3 3 6.500 0 6.500s-3-3.500 0-6.500" fill="#fffaf0"/><rect x="16.500" y="3" width="15" height="6" rx="2" fill="#17604d"/></>,
 steam:<g fill="none" stroke="#c9775a" strokeWidth="5.4" strokeLinecap="round"><path d="M12 41q-7-8 0-16t0-16"/><path d="M25 43q-7-9 0-18t0-19" stroke="#e39a78"/><path d="M38 41q-7-8 0-16t0-16"/></g>,
 ice:<><g transform="rotate(-10 17 30)"><rect x="5" y="19" width="22" height="22" rx="4.500" fill="#7fbcc9"/><path d="M9 22h13l-14 13V24q0-2 1-2" fill="#c9e9ee"/></g><g transform="rotate(12 32 18)"><rect x="21" y="6" width="21" height="21" rx="4.500" fill="#a4d6de"/><path d="M25 9h12L24 21V11q0-2 1-2" fill="#eefafb"/></g></>,
 chocolate:<g transform="rotate(-14 24 24)"><rect x="8" y="5" width="32" height="38" rx="3.500" fill="#4e2a22"/><path d="M11.500 8.500h11v9h-11zM25.500 8.500h11v9h-11zM11.500 20.500h11v6h-11zM25.500 20.500h11v6h-11z" fill="#834b39"/><path d="M7 27h34v13a4 4 0 0 1-4 4H11a4 4 0 0 1-4-4Z" fill="#e15b3c"/><path d="M7 27l4.300 3 4.200-3 4.300 3 4.200-3 4.300 3 4.200-3 4.300 3 4.200-3v4H7Z" fill="#fdeccb"/></g>,
 caramel:<><path d="M5 20 14 24 5 30l3-5ZM43 18l-9 5 9 5-2-5Z" fill="#c26c17" stroke="#c26c17" strokeWidth="2.500" strokeLinejoin="round"/><rect x="10" y="11" width="28" height="27" rx="7" fill="#e8992b"/><path d="M15 14h17q3 0 3 3L14 32V17q0-3 1-3" fill="#f8c667"/><path d="M22 38q0 7 3.500 7t3.500-7" fill="#e8992b"/></>,
 tea:<><path d="M24 44Q2 38 5 12q20 0 21 22Z" fill="#17604d"/><path d="M24 44Q20 16 43 5q6 27-19 39" fill="#5fa06c"/><path d="M24 44Q26 25 38 13M24 44Q19 27 10 18" fill="none" stroke="#fdf1d6" strokeWidth="1.900" strokeLinecap="round"/></>,
 water:<><path d="M24 3c8 11 15 18 15 27a15 15 0 0 1-30 0C9 21 16 14 24 3Z" fill="#3d8fb5"/><path d="M24 3c-2 8-8 16-8 26 0 7 4 13 8 16a15 15 0 0 1-15-15C9 21 16 14 24 3Z" fill="#79bcd6"/><path d="M31 30q0 7-6 8.500" fill="none" stroke="#eaf7fb" strokeWidth="2.800" strokeLinecap="round"/></>,
};
export function Ingr({k,className=""}:{k:Ingredient;className?:string}){return <svg className={"cr-ing "+className} viewBox="0 0 48 48" aria-hidden="true">{ING[k]}</svg>;}
/** 一把原料，几份画几个 */
export function Bag({bag}:{bag:Count}){return <span className="cr-bag">{ingredients.flatMap(k=>Array.from({length:Math.min(count(bag,k),12)},(_,i)=><Ingr key={k+i} k={k}/>))}</span>;}
export const bagText=(bag:Count)=>ingredients.flatMap(k=>count(bag,k)?[names[k]+(count(bag,k)>1?"×"+count(bag,k):"")]:[]).join("、");

/* ---------- 猫店员 ---------- */
function CatHead({seat,sleepy,happy}:{seat:number;sleepy?:boolean;happy?:boolean}){
 const [fur,pink]=FUR[seat%4],ink=seat%4===2?"#fdf1d6":"#3b2422";
 return <g><path d="M12 25 14 6q1-2 3 0l9 9M52 25 50 6q-1-2-3 0l-9 9" fill={fur}/><path d="m16 18 1-7 6 5M48 18l-1-7-6 5" fill={pink}/><path d="M32 12c14 0 23 8 23 20s-9 18-23 18S9 44 9 32s9-20 23-20Z" fill={fur}/>
  {seat%4===3&&<path d="M29 12h6l-1 8h-4zM20 14l4-1 1 6-3 1zM44 14l-4-1-1 6 3 1z" fill="#c9762c"/>}{seat%4===1&&<path d="M9 33q0-9 6-15 9 4 8 15-6 7-13 5" fill="#6f7c88"/>}
  {sleepy||happy?<path d={happy?"M18 33q4-6 8 0M38 33q4-6 8 0":"M18 31q4 5 8 0M38 31q4 5 8 0"} fill="none" stroke={ink} strokeWidth="2.800" strokeLinecap="round"/>:<><ellipse cx="22" cy="31" rx="3" ry="4" fill={ink}/><ellipse cx="42" cy="31" rx="3" ry="4" fill={ink}/><circle cx="23" cy="29.500" r="1.100" fill={fur}/><circle cx="43" cy="29.500" r="1.100" fill={fur}/></>}
  <path d="M29.500 36h5L32 39Z" fill={ink}/><path d="M32 39q-3 5-7 2m7-2q3 5 7 2" fill="none" stroke={ink} strokeWidth="2" strokeLinecap="round"/><ellipse cx="15" cy="39" rx="4" ry="2.600" fill="#e15b3c" opacity=".55"/><ellipse cx="49" cy="39" rx="4" ry="2.600" fill="#e15b3c" opacity=".55"/></g>;
}
export function CatFace({seat,sleepy,happy}:{seat:number;sleepy?:boolean;happy?:boolean}){
 return <svg className="cr-cat" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="31" fill={SEAT[seat%4]}/><g transform="translate(5 9) scale(.85)"><CatHead seat={seat} sleepy={sleepy} happy={happy}/></g></svg>;
}
/** 货架上的棋子 */
export function CatPawn({seat,number}:{seat:number;number?:number}){
 const [fur]=FUR[seat%4],c=SEAT[seat%4];
 return <svg className="cr-cat-pawn" viewBox="0 0 64 86" aria-hidden="true"><ellipse cx="32" cy="80" rx="24" ry="5" fill="#2c1a16" opacity=".32"/><path d="M52 72q12-2 8-15" fill="none" stroke={fur} strokeWidth="6" strokeLinecap="round"/>
  <path d="M17 49h30l6 27q0 4-4 4H15q-4 0-4-4Z" fill={fur}/><path d="M20 49h24l5 31H15Z" fill={c}/><path d="M24 60h16v8a4 4 0 0 1-4 4h-8a4 4 0 0 1-4-4Z" fill="#fdf1d6"/>
  {number?<text x="32" y="70.500" textAnchor="middle" fontSize="12" fontWeight="800" fill={c}>{number}</text>:null}<CatHead seat={seat}/></svg>;
}

/* ---------- 客人：越等越急 ---------- */
const GUEST=[
 {c:"#a5693f",in:"#e8c9a0",ear:"round"},{c:"#fff2dc",in:"#f3b0a0",ear:"long"},{c:"#e07a35",in:"#fff2dc",ear:"point"},
 {c:"#f7f0e2",in:"#2d2a2a",ear:"panda"},{c:"#79b060",in:"#fdf1d6",ear:"frog"},{c:"#f0a7a0",in:"#d9766f",ear:"pig"},
] as const;
/** mood：0 开心 1 等着 2 不耐烦 3 要发火了 */
export function Guest({uid,mood}:{uid:number;mood:number}){
 const g=GUEST[(uid*7)%GUEST.length],ink="#33211f",hot=mood>=3;
 const ears=g.ear==="round"?<><circle cx="14" cy="18" r="8" fill={g.c}/><circle cx="50" cy="18" r="8" fill={g.c}/><circle cx="14" cy="18" r="4" fill={g.in}/><circle cx="50" cy="18" r="4" fill={g.in}/></>
  :g.ear==="long"?<><path d="M17 26Q8 2 17 1t11 21M47 26Q56 2 47 1T36 22" fill={g.c}/><path d="M19 20Q14 6 18 5t6 15M45 20Q50 6 46 5t-6 15" fill={g.in}/></>
  :g.ear==="point"?<><path d="M9 30 10 5l17 12M55 30 54 5 37 17" fill={g.c}/><path d="m13 18 1-7 7 6M51 18l-1-7-7 6" fill="#4b2c28"/></>
  :g.ear==="panda"?<><circle cx="13" cy="17" r="8.500" fill={g.in}/><circle cx="51" cy="17" r="8.500" fill={g.in}/></>
  :g.ear==="frog"?<><circle cx="18" cy="16" r="10" fill={g.c}/><circle cx="46" cy="16" r="10" fill={g.c}/></>
  :<path d="M12 24Q6 8 12 8t14 9M52 24q6-16 0-16t-14 9" fill={g.in}/>;
 const eye=(x:number)=>{const y=g.ear==="frog"?18:32;
  if(mood===0)return <path key={x} d={`M${x-4.500} ${y+2}q4.500-6 9 0`} fill="none" stroke={ink} strokeWidth="2.800" strokeLinecap="round"/>;
  return <g key={x}>{g.ear==="frog"&&<circle cx={x} cy={y} r="6.500" fill="#fffdf6"/>}{g.ear==="panda"&&<ellipse cx={x} cy={y} rx="7" ry="8" fill={g.in}/>}<circle cx={x} cy={y} r={mood===1?3.300:2.700} fill={g.ear==="panda"?"#fff":ink}/></g>;};
 const l=g.ear==="frog"?18:22,r=g.ear==="frog"?46:42;
 return <svg className="cr-guest" data-mood={mood} viewBox="0 0 64 64" aria-hidden="true">{ears}<path d="M32 13c15 0 24 9 24 23S47 58 32 58 8 50 8 36s9-23 24-23Z" fill={g.c}/>
  {g.ear==="point"&&<path d="M8 38q10-2 24 9 14-11 24-9-1 20-24 20T8 38" fill={g.in}/>}{g.ear==="round"&&<ellipse cx="32" cy="46" rx="12" ry="9" fill={g.in}/>}
  {hot&&<path d="M8 32q0-19 24-19t24 19q-24-8-48 0" fill="#d8341d" opacity=".45"/>}
  {eye(l)}{eye(r)}
  {mood>=2&&<path d={g.ear==="frog"?"M9 8 25 13M55 8 39 13":mood===2?"M16 25l10 1M48 25l-10 1":"M15 21l12 7M49 21l-12 7"} stroke={ink} strokeWidth="3" strokeLinecap="round"/>}
  {g.ear==="pig"?<><ellipse cx="32" cy="42" rx="8" ry="5.500" fill={g.in}/><path d="M29.500 40.500v3m5-3v3" stroke={ink} strokeWidth="2.200" strokeLinecap="round"/></>:g.ear!=="frog"&&<ellipse cx="32" cy="40" rx="3.500" ry="2.500" fill={g.ear==="long"?"#e15b3c":ink}/>}
  <path d={["M25 46q7 9 14 0","M27 48q5 4 10 0","M27 50h10","M25 52q7-7 14 0"][mood]} fill={mood===0?"#c2412a":"none"} stroke={ink} strokeWidth="2.600" strokeLinecap="round" strokeLinejoin="round"/>
  {mood<2&&<><circle cx="14" cy="42" r="3.500" fill="#e15b3c" opacity=".45"/><circle cx="50" cy="42" r="3.500" fill="#e15b3c" opacity=".45"/></>}
  {hot&&<g className="cr-huff" fill="none" stroke="#fdf1d6" strokeWidth="3.400" strokeLinecap="round"><path d="M3 20q-3-4 0-8t0-8M61 20q3-4 0-8t0-8"/></g>}</svg>;
}

/* ---------- 杯子 ---------- */
const TONE:Record<Ingredient,string>={coffee:"#6b3a2a",chocolate:"#94553b",caramel:"#e8a33d",tea:"#a9b25a",water:"#8cc7dc",milk:"#fffaf0",steam:"#efd3b2",ice:"#c9e9ee"};
const ORDER:Ingredient[]=["water","coffee","chocolate","caramel","tea","milk","steam"];
const MUG="M12 28h64l-4 40q-2 20-22 20H38q-20 0-22-20Z",GLASS="M20 16h52l-6 68q-.5 5-6 5H32q-5.500 0-6-5Z";
/** 一杯东西。shape：客人要的样子按冷热分玻璃杯和马克杯；自己的三只杯子一律是马克杯 */
export function Cup({bag,shape="mug",cat,seat=0,fresh}:{bag:Count;shape?:"mug"|"glass";cat?:boolean;seat?:number;fresh?:number}){
 const id=useId().replace(/\W/g,""),glass=shape==="glass",ice=count(bag,"ice");
 const units=ORDER.flatMap(k=>Array.from({length:count(bag,k)},()=>k)),n=units.length;
 const bottom=glass?89:88,top=glass?26:36,h=n?Math.min(glass?17:15,(bottom-top)/(n+(ice?.6:0))):0;
 const level=bottom-n*h,path=glass?GLASS:MUG;
 return <svg className="cr-cup-art" viewBox="0 0 100 100" aria-hidden="true">
  {!glass&&<><ellipse cx="45" cy="91" rx="41" ry="6" fill="#fdf1d6"/><ellipse cx="45" cy="92.500" rx="41" ry="5" fill="#9fc79a"/><path d="M73 38h8q13 0 12 13t-22 17" fill="none" stroke="#fdf1d6" strokeWidth="8" strokeLinecap="round"/></>}
  {cat&&<g className="cr-pop" transform="translate(12 -11)"><CatHead seat={seat} happy/></g>}
  {glass&&<path d="M60 26 72 3l10 3" fill="none" stroke="#e15b3c" strokeWidth="6" strokeLinejoin="round"/>}
  <clipPath id={id}><path d={path}/></clipPath><path d={path} fill="#e4efe0" fillOpacity={cat?.82:1}/>
  <g clipPath={`url(#${id})`}>{units.map((k,i)=>{const y=bottom-(i+1)*h;return <path key={i} className={fresh===i?"cr-layer-new":undefined} d={`M0 ${y+2}q12-5 25 0t25 0 25 0 25 0v${h+6}H0Z`} fill={TONE[k]}/>;}).reverse()}
   {Array.from({length:Math.min(ice,6)},(_,i)=><g key={"i"+i} transform={`translate(${(glass?30:24)+(i%3)*(glass?13:17)} ${Math.min(bottom-14,Math.max(top-6,level-7)-Math.floor(i/3)*13)}) rotate(${[-12,9,-5][i%3]} 7 7)`}><rect width="14" height="14" rx="3" fill="#a4d6de"/><path d="M2.500 2.500h8l-8 8z" fill="#f4fcfd"/></g>)}
   <path d={glass?"M27 22h6l4 62h-5Z":"M19 34h7l5 44q-6-4-8-14Z"} fill="#fff" opacity=".42"/></g>
  <path d={path} fill="none" stroke="#fdf1d6" strokeWidth="5" strokeLinejoin="round"/>
  {!glass&&shape==="mug"&&count(bag,"steam")>0&&!cat&&<path className="cr-wisp" d="M36 22q-6-6 0-11t0-10M52 22q-6-6 0-11t0-10" fill="none" stroke="#fdf1d6" strokeWidth="4" strokeLinecap="round" opacity=".85"/>}</svg>;
}
export const Drink=({needs}:{needs:Count})=><Cup bag={needs} shape={count(needs,"ice")?"glass":"mug"}/>;

/* ---------- 小件 ---------- */
export function Coin(){return <svg className="cr-coin" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#c97b1c"/><circle cx="12" cy="11.200" r="9.800" fill="#f3b545"/><path d="M13.500 4.500 7.500 12.500h4l-1 6 6-8h-4Z" fill="#8a4a12"/></svg>;}
export function Slip(){return <svg className="cr-slip" viewBox="0 0 24 28" aria-hidden="true"><path d="M3 2h18v24l-3-2-3 2-3-2-3 2-3-2-3 2Z" fill="#fffaf0"/><path d="M7 8h10M7 12h10M7 16h6" stroke="#17604d" strokeWidth="2.200" strokeLinecap="round"/><path d="M8 0h8v5H8Z" fill="#e15b3c"/></svg>;}

/** 窗外：牌堆越少，天越晚。p 从 0（清早）到 1（打烊） */
const DAY=[["#cfe6c4","#fdf1d6"],["#a9d6d3","#fdf1d6"],["#f3a35c","#fbd9a0"],["#17344f","#3f5a7a"]].map(x=>x.map(h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16))));
const LIGHTS=[[42,64],[52,64],[98,54],[108,54],[98,66],[158,66],[172,66],[212,58],[224,58],[212,70],[284,68],[330,62],[344,62],[330,72]];
/** 默认铺满高度、往右一直接下去，多宽的屏幕都不会放大到只剩一栋楼；cover 用在店门口的高窗户 */
export function Sky({p,cover}:{p:number;cover?:boolean}){
 const t=Math.max(0,Math.min(1,p))*3,i=Math.min(2,Math.floor(t)),f=t-i;
 const mix=(j:number)=>"rgb("+DAY[i][j].map((v,c)=>Math.round(v+(DAY[i+1][j][c]-v)*f)).join()+")";
 const night=p>.8,sun={left:10+p*78+"%",top:64-Math.sin(Math.min(1,p*1.150)*Math.PI)*50+"%"};
 return <div className="cr-sky" data-night={night||undefined} style={{background:`linear-gradient(${mix(0)},${mix(1)})`}} aria-hidden="true">
  {night?<><svg className="cr-stars" viewBox="0 0 400 60" preserveAspectRatio="xMidYMin slice" fill="#fdf1d6">{[30,85,140,190,245,300,362].map((sx,k)=><circle key={sx} className="cr-star" cx={sx} cy={8+(k*17)%38} r={k%2?1.300:1.900}/>)}</svg><svg className="cr-moon" viewBox="0 0 34 34"><path d="M16 2a15 15 0 1 0 16 20A13 13 0 0 1 16 2" fill="#fbe3a6"/></svg></>:<i className="cr-sun" style={{...sun,background:p>.5?"#e9603a":"#f3b545"}}/>}
  <svg className="cr-town" viewBox="0 0 400 120" preserveAspectRatio={cover?"xMidYMax slice":"xMinYMax meet"}>{(cover?[0]:[0,1,2,3,4,5]).map(n=><g key={n} transform={`translate(${n*399} 0)`}>
   <path d="M0 78h34V58h30v20h22V46l18-14 18 14v32h26V60h42v18h20V50h34v28h24V62l20-12 20 12v16h30V54h38v24h24v44H0Z" fill={night?"#0f2a3d":"#7fb28a"} opacity={night?1:.8}/>
   <g fill={night?"#f7c65c":"#fdf1d6"} opacity={night?1:.7}>{LIGHTS.map(([a,b])=><rect key={a+"-"+b} x={a} y={b} width="6" height="7"/>)}</g></g>)}</svg></div>;
}
