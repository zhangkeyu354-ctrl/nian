import React from "react";
import type {Card} from "../../../../packages/scout/src/index.ts";

/** 1–10 各一色：暖调粉彩，墨字压在上面都看得清。 */
export const themes=["#f1aa78","#f0cf78","#9fd9c2","#70bacb","#bcace8","#ef9aa2","#d87899","#afca86","#ffca85","#f0926f"];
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
/** w 是牌宽，决定字号和版式；由外面算好传入，牌自己不做容器查询（几十张牌一起查会拖慢排版）。
 * 票券牌面：斜缝两色、两侧撕口。宽牌右上角写备用数，窄牌把备用数放到下半的颜色里，数字始终不被挡。 */
export const CardFace=React.memo(function CardFace({card,w}:{card:Card;w:number|string}){
 const a=card.up-1,b=card.down-1;
 return <span className={"mc-card"+(typeof w==="string"||w>=88?" mid full":w>=56?" mid":"")} style={{"--cw":typeof w==="number"?w+"px":w,"--mc-up":themes[a],"--mc-down":themes[b]} as React.CSSProperties} aria-hidden="true">
  <span className="mc-card-face">
   <svg className="mc-seam" viewBox="0 0 84 100" preserveAspectRatio="none"><path d="M0 61L84 46V100H0Z" fill="var(--mc-down)"/><path d="M0 64L84 49" fill="none" stroke="#311e32" opacity=".32" strokeWidth="1.2" strokeDasharray="3 3" vectorEffect="non-scaling-stroke"/></svg>
   <strong>{card.up}</strong><span className="mc-card-back"><small>备</small><b>{card.down}</b></span>
   <span className="mc-card-mark"><Emblem n={a}/></span>
   <span className="mc-card-foot"><small>{words[a]}</small><small>{words[b]}</small></span>
   <span className="mc-card-rim"/>
  </span>
 </span>
})
export function Badge({name,num}:{name:string;num:number}){
 return <span className="mc-avatar" style={{"--mc-badge":themes[(num*3+3)%10]} as React.CSSProperties}>{[...name.trim()][0]||"席"}</span>
}
/**
 * 舞台布景：背幕、木地板、边幕、垂花檐口和台口都是三维渲染图（脚本在 scripts/scout-stage）。
 * 灯光是单独的几层，平时只有一片柔光，追光由 Stage 跟着演出调度。纯装饰，不接收点击。
 */
export function StageSet(){
 return <div className="mc-set" aria-hidden="true">
  <i className="mc-back"/><i className="mc-wash"/><i className="mc-dim"/>
  <i className="mc-pool"/><i className="mc-beam l"/><i className="mc-beam r"/>
  <i className="mc-drape l"/><i className="mc-drape r"/>
  <i className="mc-valance"/><i className="mc-marquee"/>
  <i className="mc-apron"/><i className="mc-lamps"/>
 </div>
}
/** 整局谢幕：彩纸从幕顶落下（一次，不循环） */
export function Confetti(){
 return <div className="mc-confetti" aria-hidden="true">
  {Array.from({length:44},(_,i)=><i key={i} style={{"--c":themes[(i*3)%10],"--x":((i*37)%100)+"%","--d":((i*53)%11)*110+"ms","--r":((i*71)%5-2)*50+"deg"} as React.CSSProperties}/>)}
 </div>
}
