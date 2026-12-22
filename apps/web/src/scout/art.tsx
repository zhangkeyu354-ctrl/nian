import React from "react";
import type {Card} from "../../../../packages/scout/src/index.ts";

/** 1–10 按色轮排开：相邻点数颜色也相邻，顺连一眼就能看出来。 */
export const themes=["#e4494f","#ef7135","#f39c2d","#edc531","#93bf43","#3aa56d","#2aa7ab","#3b84d6","#7565d8","#cc56a8"];
export const words=["转伞","巡鼓","抛球","走索","礼帽","小丑","火圈","喇叭","彩带","群星"];
export type IconKind="arrow"|"cards"|"ticket"|"rotate"|"sound"|"close"|"show"|"scout"|"rules"|"left"|"right"|"room";
export function Icon({kind}:{kind:IconKind}){
 const p={arrow:"M5 12h13m-5-5 5 5-5 5",cards:"M6 4h11v15H6zM11 2h9v14",ticket:"M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4zM15 7v10",rotate:"M4 9a8 8 0 1 1 0 6M4 4v5h5",sound:"M3 9h4l5-4v14l-5-4H3zm12-1a5 5 0 0 1 0 8m3-11a9 9 0 0 1 0 14",close:"m6 6 12 12M18 6 6 18",show:"m12 3 2.7 5.8 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3.1 1.2-6.2L3 9.6l6.3-.8z",scout:"M12 14V3m-4 4 4-4 4 4M4 13v6h16v-6",rules:"M4 5h7c2 0 2 2 2 2s1-2 3-2h4v14h-5c-2 0-2 1-2 1s-1-1-3-1H4zm9 2v13",left:"m15 5-7 7 7 7",right:"m9 5 7 7-7 7",room:"M4 20V10l8-6 8 6v10h-5v-6H9v6z"};
 return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={p[kind]}/></svg>
}

/* 十种马戏道具：海报套色画法，墨线 + 米白 + 朱红 + 金，四色统一。 */
const K="#2a1636",W="#fff3d8",R="#d8383f",G="#ffc94a";
const art:React.ReactNode[]=[
 <><path d="M24 23v17q0 4 4 4t4-4" fill="none"/><path d="M4 24Q5 6 24 5q19 1 20 19-5-4-10 0-5-4-10 0-5-4-10 0-5-4-10 0Z" fill={W}/><path d="M24 5q-9 7-10 19 5-4 10 0 5-4 10 0Q33 12 24 5Z" fill={R}/><path d="M24 2v3"/></>,
 <><path d="M7 17v19q0 7 17 7t17-7V17" fill={R}/><path d="m7 21 6 19 6-15 5 18 5-18 6 15 6-19" fill="none" stroke={G}/><path d="M7 17v19q0 7 17 7t17-7V17" fill="none"/><ellipse cx="24" cy="17" rx="17" ry="7" fill={W}/><path d="m6 4 15 11M42 4 27 15"/><circle cx="6" cy="4" r="2.6" fill={G}/><circle cx="42" cy="4" r="2.6" fill={G}/></>,
 <><path d="M8 34Q10 6 24 6t16 28" fill="none" strokeDasharray="1 5"/><circle cx="24" cy="9" r="7" fill={R}/><path d="M18 6q6 5 12 6" fill="none" stroke={W}/><circle cx="9" cy="33" r="7.5" fill={G}/><path d="M9 25.500v15M2 33h14" fill="none"/><circle cx="39" cy="33" r="7.500" fill={W}/><path d="M33 29q6 4 13 1M33 37q6-4 12 1" fill="none" stroke={R}/></>,
 <><path d="M1 38q23 6 46 0" fill="none"/><path d="m4 27 40-9" fill="none" stroke={W} strokeWidth="5"/><path d="m4 27 40-9" fill="none"/><path d="m19 16 9 0 3 11H17Z" fill={R}/><path d="M20 27 17 40m10-13 5 13" strokeWidth="4.500"/><path d="M20 27 17 40m10-13 5 13" stroke={G} strokeWidth="1.800"/><circle cx="23.500" cy="9.500" r="5.500" fill={W}/><path d="M18 8q1-6 7-5 4 1 4 6-5-3-11-1Z" fill={K}/></>,
 <><path d="M13 8q11-4 22 0l-3 27H16Z" fill={K}/><path d="M15.300 26h17.400l-1 9H16Z" fill={R}/><ellipse cx="24" cy="8.500" rx="11" ry="3.500" fill="#5b3a72"/><path d="M4 35q20-7 40 0 1 5-5 7-15 4-30 0-6-2-5-7Z" fill={K}/><path d="M8 37q16-5 32 0" fill="none" stroke={G}/><path d="m38 6 1.500 3.500L43 11l-3.500 1.500L38 16l-1.500-3.500L33 11l3.500-1.500Z" fill={G} strokeWidth="1"/></>,
 <><circle cx="9" cy="22" r="8" fill={G}/><circle cx="39" cy="22" r="8" fill={G}/><path d="M12 24q0-15 12-15t12 15-12 19-12-19Z" fill={W}/><path d="m18 12 7-11 6 11q-6-3-13 0Z" fill={R}/><circle cx="24.500" cy="3" r="2.500" fill={W}/><path d="M18 19v5m12-5v5"/><circle cx="24" cy="27.500" r="4.200" fill={R}/><path d="M17 33q7 8 14 0" fill={R}/></>,
 <><path d="M24 47v-7m-9 7h18" /><circle cx="24" cy="25" r="15" fill="none" strokeWidth="7"/><circle cx="24" cy="25" r="15" fill="none" stroke={W} strokeWidth="3"/><path d="M9 20Q2 13 9 5q1 5 4 5 1-8 9-9-2 5 3 7 2-5 8-6-1 5 3 7 4 1 4-4 5 8-1 15-6-10-15-10T9 20Z" fill={R}/><path d="M13 14q2-7 8-7 3 4 7 1 1 4 7 6-6-4-11-4t-11 4Z" fill={G} strokeWidth="1.200"/></>,
 <><path d="M5 20h12L37 7v32L17 27H5Z" fill={G}/><path d="M37 7q7 2 7 16t-7 16-6-16 6-16Z" fill={W}/><path d="M5 18H2v11h3Zm8 9 3 15h7l-4-14" fill={R}/><path d="M37 17q4 6 0 12" fill="none"/></>,
 <><path d="M10 44 25 12" strokeWidth="5"/><path d="M10 44 25 12" stroke={G} strokeWidth="2"/><path d="M25 12q12-11 19 0 3 9-10 11-14 1-12 9 3 8 20 2" fill="none" strokeWidth="8.500"/><path d="M25 12q12-11 19 0 3 9-10 11-14 1-12 9 3 8 20 2" fill="none" stroke={R} strokeWidth="5"/><path d="M27 11q10-7 15 1" fill="none" stroke={W} strokeWidth="1.600"/></>,
 <><path d="m24 2 6.500 14 15.500 2-11.500 10.500L37.500 44 24 36.300 10.500 44l3-15.500L2 18l15.500-2Z" fill={G}/><path d="M24 2v34.300L10.500 44l3-15.500L2 18l15.500-2Z" fill={W} strokeWidth="1"/><path d="m24 2 6.500 14 15.500 2-11.500 10.500L37.500 44 24 36.300 10.500 44l3-15.500L2 18l15.500-2Z" fill="none"/></>,
];
export function Emblem({n}:{n:number}){
 return <svg viewBox="-1 -1 50 50" stroke={K} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{art[n]}</svg>
}
/** 上半是生效的主数，下半换色带写备用数。窄到 28px 也只收插画，不收数字。 */
export function CardFace({card}:{card:Card}){
 const a=card.up-1,b=card.down-1;
 return <span className="mc-card" style={{"--mc-up":themes[a],"--mc-down":themes[b]} as React.CSSProperties} aria-hidden="true">
  <span className="mc-card-top"><strong>{card.up}</strong><Emblem n={a}/></span>
  <span className="mc-card-foot"><small>{words[b]}</small><b>{card.down}</b></span>
 </span>
}
export function Badge({name,num}:{name:string;num:number}){
 return <span className="mc-avatar" style={{"--mc-badge":themes[(num*3+3)%10]} as React.CSSProperties}>{[...name.trim()][0]||"席"}</span>
}
/** 舞台布景：幕布、檐幔、追光、木地板和脚灯。纯装饰，不接收点击。 */
export function StageSet(){
 return <div className="mc-set" aria-hidden="true">
  <div className="mc-set-wall"/>
  <svg className="mc-set-floor" viewBox="0 0 400 100" preserveAspectRatio="none">
   <path d="M0 0H400V100H0Z" fill="#a85f36"/>
   {Array.from({length:12},(_,i)=>{const t=(i-6)*34,b=(i-6)*66;return <path key={i} d={`M${200+t} 0H${234+t}L${266+b} 100H${200+b}Z`} fill={["#b56a3c","#a9613a","#bd7444"][i%3]}/>})}
   <path d="M0 0H400V5H0Z" fill="#6f3a2c"/>
  </svg>
  <i className="mc-pool"/>
  <i className="mc-beam l"/><i className="mc-beam r"/>
  <i className="mc-drape l"/><i className="mc-drape r"/>
  <svg className="mc-valance" width="100%" height="34"><defs><pattern id="mc-val" width="56" height="34" patternUnits="userSpaceOnUse">
   <path d="M0 0H56V12Q28 42 0 12Z" fill="#b3283f"/><path d="M14 0H28V27Q19 25 14 21Z" fill="#cf3b4c"/><path d="M42 0H56V12Q50 18 42 22Z" fill="#8f1d36"/>
   <path d="M0 12Q28 42 56 12" fill="none" stroke="#ffc94a" strokeWidth="3"/><circle cx="0" cy="13" r="4" fill="#ffc94a"/><circle cx="56" cy="13" r="4" fill="#ffc94a"/></pattern></defs>
   <rect width="100%" height="34" fill="url(#mc-val)"/></svg>
  <div className="mc-footlights">{Array.from({length:9},(_,i)=><i key={i} style={{"--k":i} as React.CSSProperties}/>)}</div>
 </div>
}
/** 整局谢幕：彩纸从幕顶落下（一次，不循环） */
export function Confetti(){
 return <div className="mc-confetti" aria-hidden="true">
  {Array.from({length:44},(_,i)=><i key={i} style={{"--c":themes[(i*3)%10],"--x":((i*37)%100)+"%","--d":((i*53)%11)*110+"ms","--r":((i*71)%5-2)*50+"deg"} as React.CSSProperties}/>)}
 </div>
}
