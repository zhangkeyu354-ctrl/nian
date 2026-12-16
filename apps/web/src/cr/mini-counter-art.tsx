import {useId,type ReactNode} from "react";
import type {Ingredient,Count} from "../../../../packages/coffee/src/engine.ts";

const art:Record<Ingredient,ReactNode>={
 coffee:<><ellipse cx="26" cy="39" rx="17" ry="5" fill="#574034" opacity=".2"/><path d="M11 32C7 23 17 9 28 8c12-2 19 6 15 17-3 11-15 17-23 16-4-1-7-4-9-9Z" fill="#693323"/><path d="M11 29C8 20 18 7 29 7c10 0 15 5 13 14-3 11-14 17-23 15-3-1-7-3-8-7Z" fill="#975033"/><path d="M13 32q4-8 12-11c6-2 9-6 11-12" fill="none" stroke="#4b251d" strokeWidth="2.7" strokeLinecap="round"/><path d="M15 23c2-5 7-11 14-13" fill="none" stroke="#d18961" strokeWidth="1.6" strokeLinecap="round"/><path d="M25 23c-1 5-4 8-8 10" fill="none" stroke="#bc6f51" strokeWidth="1.2"/></>,
 ice:<><ellipse cx="26" cy="40" rx="20" ry="5" opacity=".17" fill="#336879"/><path d="m6 19 19-11 20 8-4 21-18 9-16-11Z" fill="#7aa6ad"/><path d="m6 18 18 9-1 16L8 35Z" fill="#a6ccd0"/><path d="m24 27 20-11-3 20-18 7Z" fill="#81b5c1"/><path d="m7 18 18-10 19 8-20 11Z" fill="#daeddf"/><path d="m12 18 12-7 12 5-12 7Zm1 8 5 4-1 6m11-5 9-5-2 7" fill="none" stroke="#f1fbec" strokeWidth="1.5" strokeLinecap="round"/><path d="m22 25 2 3-1 12M7 19l17 8 20-11" fill="none" stroke="#527e87" strokeOpacity=".6"/></>,
 milk:<><ellipse cx="25" cy="40" rx="15" ry="4" fill="#5a5140" opacity=".15"/><path d="M12 29c2-8 6-9 13-21 1-2 3-2 4 1 4 10 11 13 11 22 0 7-5 11-14 11-9 0-16-5-14-13Z" fill="#ac9270"/><path d="M12 28C14 20 20 15 25 7c1-2 3-2 4 1 4 10 9 14 9 21 0 7-7 10-13 10s-16-3-13-11Z" fill="#fff1ce"/><path d="M17 28c1-5 4-8 7-11" stroke="#fffdf0" fill="none" strokeWidth="3.2" strokeLinecap="round"/><path d="M15 33q9 5 18 0" fill="none" stroke="#e4cca1" strokeWidth="1.2"/></>,
 water:<><ellipse cx="27" cy="42" rx="15" ry="4" fill="#336879" opacity=".17"/><path d="M12 31C13 22 24 18 30 6c0 0 3 13 8 20 4 7-1 16-11 17-9 0-16-5-15-12Z" fill="#3c7887"/><path d="M13 30c1-8 10-13 17-22 1 6 3 12 7 18 4 7-2 13-11 13-7 0-14-3-13-9Z" fill="#68a9ba"/><path d="M17 30c1-3 4-5 7-7m-6 11 5 2" stroke="#c8ece7" strokeWidth="2" fill="none" strokeLinecap="round"/><path d="M29 38q8-3 8-8" stroke="#83beca" fill="none" strokeWidth="2"/></>,
 tea:<><ellipse cx="25" cy="39" rx="20" ry="4" fill="#354e37" opacity=".2"/><path d="M8 38q18-26 37-27-3 11-8 18-11 11-29 9Z" fill="#365b46"/><path d="M9 36c6-15 18-23 34-24-4 12-13 23-34 24Z" fill="#759665"/><path d="M9 36q12-7 24-16m-14 9 2-8m-2 8 9-1m-1-5 2-5" stroke="#c9cf84" strokeWidth="1.25" fill="none" strokeLinecap="round"/><path d="M11 36c-1-9-3-15 7-24 0 6 6 12-6 23Z" fill="#528052"/><path d="M13 32q4-6 4-14" stroke="#c0c77c" fill="none"/></>,
 caramel:<><ellipse cx="25" cy="40" rx="19" ry="4" fill="#7a5534" opacity=".24"/><path d="m9 19 23-9 11 9-2 16-23 8-9-11Z" fill="#aa5d34"/><path d="m9 19 23-10 11 10-24 9Z" fill="#e5a750"/><path d="m9 19 10 9-1 14-9-10" fill="#c87b39"/><path d="m15 19 16-7 7 6-18 7Z" fill="#f6c567"/><path d="m22 30 15-5" stroke="#e29355" strokeWidth="2" fill="none"/></>,
 chocolate:<><ellipse cx="24" cy="39" rx="18" ry="4" fill="#4b3027" opacity=".22"/><path d="m8 18 25-10 12 19-1 5-25 10L8 22Z" fill="#40291f"/><path d="m8 18 25-10 12 19-26 10Z" fill="#87503a"/><path d="m10 19 24-9m-19 16 24-10m-19 17 23-9m-24-9 11 16m-5-19 11 17" stroke="#503125" fill="none" strokeWidth="1.45"/><path d="m12 20 6-3m-2 10 6-2" stroke="#bc7553" strokeWidth="1.5" fill="none"/></>,
 steam:<><ellipse cx="26" cy="41" rx="22" ry="4" fill="#8c674e" opacity=".17"/><path d="M8 37a7 7 0 0 1-3-11 8 8 0 0 1 9-3 9 9 0 0 1 14-7 10 10 0 0 1 13 9 6 6 0 0 1 1 12c-9 6-26 5-34 0Z" fill="#b17f69"/><path d="M8 34a7 6 0 0 1 6-11 9 8 0 0 1 14-8 10 9 0 0 1 13 9 6 5 0 0 1 0 10c-10 6-25 5-33 0Z" fill="#f1cbb1"/><path d="M9 29c3-2 5-2 8 0m1-7q3-7 10-5m5 5q4 0 6 4" stroke="#fff2d9" fill="none" strokeWidth="1.6" strokeLinecap="round"/><path d="M29 10q-4-3 1-7" stroke="#b17f69" strokeWidth="1.6" fill="none"/></>
};
export function MiniIngredient({kind}:{kind:Ingredient}) {
 return <svg className="cr-icon mc-ingredient" viewBox="0 0 50 50" aria-hidden="true">{art[kind]}</svg>;
}
export function ApronPiece({tone,number}:{tone:string;number?:number}){
 return <svg viewBox="0 0 38 45" className="mc-apron" style={{color:tone}} aria-hidden="true">
 <ellipse cx="19" cy="39" rx="16" ry="5.6" fill="#4e392b" opacity=".3"/><path d="M4 33h30v5a15 6 0 1 1-30 0Z" fill="#4f4230"/><ellipse cx="19" cy="33" rx="15" ry="5" fill="#d3b88f"/><path d="m13 17-7 6 1 9 5 1 1-4h12l1 4 5-1 1-9-7-6Z" fill="currentColor" stroke="#39312a" strokeWidth="1.2"/><path d="M14 18h10l2 13q-7 3-14 0Z" fill="#fff0c9"/><path d="m16 27 6-1v4h-6z" fill="currentColor"/><ellipse cx="19" cy="13" rx="6" ry="6.8" fill="#cca279" stroke="#47382e" strokeWidth="1"/><path d="M10 11c0-5 1-7 5-7h9c4 0 5 3 5 6-4 3-11 3-19 1Z" fill="currentColor" stroke="#443528" strokeWidth="1.1"/>{number!==undefined&&<text x="19" y="40" textAnchor="middle" fill="#fff0cc" fontWeight="800" fontSize="7">{number}</text>}</svg>;
}
/** Stacking order inside a cup, bottom to top. Ice floats on top as countable cubes. */
const liquidOrder:Ingredient[]=["coffee","chocolate","caramel","tea","water","milk","steam"];
const liquidTone:Record<Ingredient,string>={coffee:"#5a3522",chocolate:"#7b4a2c",caramel:"#d39a3a",tea:"#8c9f57",water:"#a9cbd6",milk:"#fffdf7",steam:"#e6d3ad",ice:"#dcecef"};
/** Flat white porcelain cup. Each ingredient unit is one visible band, so the contents can be counted. */
export function LayeredCup({bag,fresh,className="mc-layered-cup"}:{bag:Count;fresh?:{key:number;k:Ingredient};className?:string}){
 const clip=useId().replace(/[^a-zA-Z0-9_-]/g,"");
 const amount=(k:Ingredient)=>Math.max(0,bag[k]??0);
 const units=liquidOrder.flatMap(k=>Array.from({length:amount(k)},()=>k));
 const ice=amount("ice");
 const unit=units.length?Math.min(10,52/units.length):0;
 let y=80;
 const lastIndex=fresh&&fresh.k!=="ice"?units.lastIndexOf(fresh.k):-1;
 return <svg className={className} viewBox="0 0 112 92" aria-hidden="true">
  <ellipse cx="52" cy="84" rx="46" ry="6.5" fill="#efe2c6" stroke="#2e2a24" strokeWidth="2.2"/>
  <path d="M82 32q20-2 18 17-2 14-21 12" fill="none" stroke="#2e2a24" strokeWidth="6" strokeLinecap="round"/>
  <path d="M82 32q20-2 18 17-2 14-21 12" fill="none" stroke="#fbf6ea" strokeWidth="2.6" strokeLinecap="round"/>
  <clipPath id={clip}><path d="M18 22h68l-7 52q-1 8-10 8H35q-9 0-10-8Z"/></clipPath>
  <path d="M18 22h68l-7 52q-1 8-10 8H35q-9 0-10-8Z" fill="#e7d9bb"/>
  <g clipPath={`url(#${clip})`}>
   {units.map((k,i)=>{const top=y-unit;y=top;return <g key={i} className={i===lastIndex?"mc-band-new":undefined} data-band={k}>
    <rect x="10" y={top} width="84" height={unit+.4} fill={liquidTone[k]}/>
    {i>0&&units[i-1]!==k?<path d={`M10 ${top+unit}h84`} stroke="#2e2a24" strokeOpacity=".28" strokeWidth="1"/>:<path d={`M10 ${top+unit}h84`} stroke="#2e2a24" strokeOpacity=".1" strokeWidth=".8"/>}
    {k==="steam"&&i===units.length-1?<path d={`M10 ${top+1}q8-5 16 0t16 0 16 0 16 0 16 0 16 0`} fill="#f4e7c8" stroke="#2e2a24" strokeOpacity=".3"/>:null}
   </g>;})}
   {Array.from({length:Math.min(ice,6)},(_,i)=>{const col=i%3,row=Math.floor(i/3),top=Math.max(26,y-12)-row*12;return <rect key={"ice"+i} className={fresh?.k==="ice"&&i===Math.min(ice,6)-1?"mc-band-new":undefined} data-band="ice" x={30+col*16+(row%2)*7} y={top} width="12" height="12" rx="2" fill={liquidTone.ice} stroke="#2e2a24" strokeWidth="1.6" transform={`rotate(${(i%2?8:-6)} ${36+col*16} ${top+6})`}/>;})}
  </g>
  <path d="M18 22h68l-7 52q-1 8-10 8H35q-9 0-10-8Z" fill="none" stroke="#2e2a24" strokeWidth="2.8" strokeLinejoin="round"/>
  <path d="M16 22h72" stroke="#2e2a24" strokeWidth="3" strokeLinecap="round"/>
 </svg>;
}
export function DrinkProof({needs}:{needs:Count}){
 return <LayeredCup bag={needs} className="mc-drink-proof"/>;
}

export function CounterMachine(){return <svg className="mc-machine" viewBox="0 0 216 108" aria-hidden="true">
 <path d="M7 94h202l-13 11H18Z" fill="#725342" opacity=".42"/>
 <path d="M24 18h158l12 13v57H23Z" fill="#69463a" stroke="#4b352c" strokeWidth="1.3"/>
 <path d="M24 18h158l12 13H24Z" fill="#a56d52"/>
 <path d="M28 34h157v30H28Z" fill="#d8c49d"/>
 <path d="M37 41h97v12H37Z" fill="#514a3d"/><path d="M42 46h31m4 0h15m4 0h30" stroke="#beac85" strokeWidth="1.3"/>
 <circle cx="154" cy="48" r="11" fill="#374b42" stroke="#80644c" strokeWidth="1"/>
 <path d="M154 48l5-4m-10 8 3 2" stroke="#f8e9c4" strokeWidth="1.2"/>
 <path d="M29 66h158v22H29Z" fill="#241d1b"/><path d="M48 68v8h15m91-8v11l-16 7" stroke="#cfbd9b" strokeWidth="2" fill="none"/>
 <path d="M19 88h180v9H19Z" fill="#b99d75"/><path d="M40 91h120m-109 3h110" stroke="#745845" strokeWidth=".8"/>
 <path d="M80 74h31l-4 12H84z" fill="#f1ddad" stroke="#a68a60"/><path d="M110 76c10-2 9 7-3 7" fill="none" stroke="#eacf9f" strokeWidth="2"/>
 <path d="M102 10h30l-3 7h-24zM145 10h23l-2 7h-20z" fill="#ceb993" stroke="#785e4b"/>
 </svg>;}

/** The rack's utensils share one front edge and one raised rear rim. Loose ingredients remain distinct. */
const vessel:Record<Ingredient,ReactNode>={
 ice:<><path d="M26 31c-10-14 8-22 29-22s39 8 29 22" fill="none" stroke="#b1c6bd" strokeWidth="4"/><path d="M21 30h68l-8 29c-2 5-12 8-26 8s-24-3-26-8Z" fill="#6e9695" stroke="#385657" strokeWidth="2"/><path d="M29 41h51l-6 17q-15 5-34 0l-5-12" fill="#9ab9ae"/><ellipse cx="55" cy="30" rx="34" ry="13" fill="#477277" stroke="#d5e6ca" strokeWidth="2"/><path d="m33 28 10-8 13 5-10 9Zm19 7 12-15 13 5-9 12Zm-10 4 8-7 9 5-9 4Z" fill="#d7eadc" stroke="#a2c4c0" strokeWidth="1.6"/><path d="M23 34q31 14 65 0" fill="none" stroke="#cbe1d0" strokeWidth="2.4"/></>,
 milk:<><path d="M78 28c27-10 29 24 1 23M78 33c17-5 17 15 0 13" fill="#b29873" stroke="#715c48" strokeWidth="2"/><path d="M24 28 15 20l11 1 5-4h44l8 16-4 23q-5 10-29 10-19 0-25-10Z" fill="#f4e4b8" stroke="#967958" strokeWidth="2"/><path d="M33 33q22 7 43 0l-6 22q-13 7-29 3Z" fill="#e6d0a0"/><path d="M24 24q28-17 55 0-13 17-42 9Z" fill="#967956" stroke="#fbedd0" strokeWidth="2.6"/><ellipse cx="52" cy="25" rx="20" ry="6" fill="#fff7e0"/><path d="M35 34l4 19" stroke="#fff4d5" strokeWidth="3" strokeLinecap="round"/></>,
 coffee:<><path d="M28 26h54l4 30q1 9-13 10H39q-15-1-14-11Z" fill="#996343" stroke="#65402c" strokeWidth="2"/><path d="M34 44q20 4 42 0l-2 11q-20 5-38 0Z" fill="#ecd0a0"/><path d="M45 50q5-5 11-4t8 4q-7 5-17 2" fill="#674331"/><path d="M30 25q24-16 49 0v5q-22 15-50 0z" fill="#6a4634"/><ellipse cx="55" cy="25" rx="26" ry="13" fill="#442d28" stroke="#b18357" strokeWidth="3"/><path d="m37 24 4-6 9 2 3 6-10 3Zm20-4 6-4 9 3 2 7-10 3-5-3Zm-7 13 6-8 8 4-1 6-8 1Z" fill="#ad6b47" stroke="#35251c" strokeWidth="1"/><path d="m41 25 7-3m14 3 7-5m-14 13 4-4" stroke="#e2a878" strokeWidth="1.3"/></>,
 steam:<><path d="M83 34h18L88 42h-6M37 32c-22-8-24 23-5 21" fill="none" stroke="#844e36" strokeWidth="6"/><path d="M28 34q27-21 55 0l-5 25q-22 12-45 0Z" fill="#b37556" stroke="#674332" strokeWidth="2"/><path d="M32 40q25 10 47 1l-5 14q-18 9-36 1Z" fill="#d08c61"/><ellipse cx="55" cy="34" rx="27" ry="11" fill="#e5ae77" stroke="#714732" strokeWidth="2"/><path d="M46 28q11-11 20 0m-12-10c-9-6 8-9 0-15m11 17c-9-7 8-11 1-17" fill="none" stroke="#f4e3c2" strokeWidth="2.4" strokeLinecap="round"/></>,
 caramel:<><path d="m37 26 4-12h26l6 12 5 31q0 10-23 10t-23-10Z" fill="#c38949" stroke="#805138" strokeWidth="2"/><path d="M39 44h32v12q-15 6-32 0z" fill="#f3d798"/><path d="m45 48 12 4 9-5" fill="none" stroke="#ad6437" strokeWidth="1.5"/><path d="M38 24q17 7 34-1v6q-17 7-34 0Z" fill="#9d5c3d"/><ellipse cx="55" cy="16" rx="15" ry="5" fill="#e3bc73" stroke="#9e6c45" strokeWidth="2"/><path d="m52 14 7-10 4 2-4 10" fill="#784832"/><path d="M39 35l-2 10m36 7 2 7" stroke="#edd49c" strokeWidth="2" strokeLinecap="round"/></>,
 chocolate:<><path d="m20 32 16-14 50 2 9 10-8 27-15 7-46-4Z" fill="#87573d" stroke="#52372d" strokeWidth="2"/><path d="m20 32 52 12 23-14-23 13-46-8Z" fill="#cda273"/><path d="m22 30 14-10 49 2 9 8-21 11Z" fill="#57382c" stroke="#cca675" strokeWidth="2"/><path d="m36 27 20-4 13 8-13 6-23-5Zm25-1 16-3 10 7-13 4Z" fill="#a3644a" stroke="#583a2d" strokeWidth="2"/><path d="m43 28 12 5m-8-8 13 5m8-3 9 4" stroke="#d08c6a" strokeWidth="1.4"/><path d="m30 46 29 7 1 6-28-6Z" fill="#ebcc99"/></>,
 tea:<><path d="M31 29h47l3 29q0 9-26 9t-26-9Z" fill="#6d7c51" stroke="#3e4e35" strokeWidth="2"/><path d="M36 39q19 8 39 0l-3 19q-16 6-32 0Z" fill="#93a26c"/><ellipse cx="55" cy="28" rx="27" ry="11" fill="#465a3f" stroke="#b2b77d" strokeWidth="2.4"/><path d="M34 30q10-15 23-9-6 11-23 9Zm19 6q11-16 24-12-4 11-24 12Z" fill="#9bb273"/><path d="m39 28 11-4m8 9 14-6" stroke="#d6d58e" strokeWidth="1.5" fill="none"/><path d="M30 47q24 12 50 0" fill="none" stroke="#b6b77d" strokeWidth="1.4"/></>,
 water:<><path d="M80 27c27-8 28 26-1 24m0-18c17-6 20 16 0 13" fill="none" stroke="#83a9a4" strokeWidth="3.2"/><path d="M25 25 16 17l15 4 8-5h34l6 9 7 29q-3 12-29 13t-33-13Z" fill="#a1c8ba" fillOpacity=".76" stroke="#5e8881" strokeWidth="2"/><ellipse cx="52" cy="24" rx="26" ry="9" fill="#a8bfaa" stroke="#dbedcf" strokeWidth="2"/><path d="M28 44q29 10 55-1l2 11q-13 14-44 9l-14-8Z" fill="#72a4a0" fillOpacity=".83"/><path d="M28 44q26 9 54-1m-48-7 3 15m19 9 13-2" fill="none" stroke="#d6e7cf" strokeWidth="2" strokeLinecap="round"/></>,
};
export function VesselProof({kind,empty}:{kind:Ingredient;empty:boolean}){
 return <svg className="mc-vessel" viewBox="0 0 110 78" aria-hidden="true" data-empty={empty}>
  <path d="M17 63Q40 55 93 60l8 7-13 8H26l-13-5Z" fill="#3b2c26" opacity=".23"/>
  <path d="m22 58 64 1 10 9-9 4H24l-9-5Z" fill="#ae8861" stroke="#6d4c38" strokeWidth="1.2"/>
  <path d="M26 66h57" stroke="#d9b588" opacity=".8"/>
  <g className="mc-vessel-body">{vessel[kind]}</g>
  {empty&&<path d="m87 45 11 11m0-11L87 56" stroke="#8f4838" strokeWidth="2.6" strokeLinecap="round"/>}
 </svg>;
}
export function CounterLantern(){return <svg className="mc-counter-lantern" viewBox="0 0 64 62" aria-hidden="true"><path d="M31 1v18" stroke="#463b2c" strokeWidth="3"/><path d="M22 17h18l14 24H9Z" fill="#5f7051" stroke="#3e4835" strokeWidth="2"/><ellipse cx="31" cy="41" rx="23" ry="5" fill="#e8c981" stroke="#5d533b" strokeWidth="1.5"/><path d="M25 45q6 9 12 0" fill="#ffedb5"/></svg>}
