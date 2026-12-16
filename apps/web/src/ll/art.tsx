import {useId,useState} from "react";
import {names,type Rank} from "../../../../packages/love-letter/src/engine.ts";
const marks=[
 "M10 27q6-7 13-3 6-4 13 3l-3 11q-5 6-10-1-5 7-10 1zM15 30l5 2m6 0 5-2M12 23q1-11 11-16 10 5 11 16",
 "M23 7l6 16-4 3-.5 8h4v4h-3v6h-5v-6h-3v-4h4l-.5-8-4-3zM12 18q-5 14 1 19m21-19q5 14-1 19",
 "M9 32V14q9-2 14 4 5-6 14-4v18q-9-2-14 4-5-6-14-4zM23 18v18M13 20q5 0 7 2m-7 4q5 0 7 2m6-6q2-2 7-2m-7 8q2-2 7-2",
 "M23 8l12 7v11q-2 10-12 16-10-6-12-16V15zM23 14l2 8 8 1-6 5 2 7-6-4-6 4 2-7-6-5 8-1z",
 "M17 39l10 3 5-12-2-10-4 1 1-8q0-3-3-2l-2 10-3-12q-2-1-3 2l1 12-5-6q-3-1-3 3l5 9zM17 36l12 3",
 "M23 9q-7 8 0 17 7-9 0-17zm-9 9q-8 2-3 9 6 0 8 4m13-13q8 2 3 9-6 0-8 4m-11 2h14m-7-8v16m-5 1q5-9 10 0",
 "M8 41l23-24m-4 20q-8 0-13-5 5-19 25-24-3 21-12 29zM21 26l7-1m-9 6 10-1m-4-10 8-2M11 39h20",
 "M8 16l7 8 8-15 8 15 7-8-4 17H12zm4 22h22M23 12v7m-4 5h8",
 "M24 33q-12-4-12-12 0-5 6-7 1-6 8-4 4 0 6 6 5 3 2 10-3 5-10 7zm0-3q-3 6-1 12m0-7q-6-4-11-1 3 7 11 5m1-13q-5 0-5-5 1-5 7-4 5 1 3 6-2 3-5 1",
 "M8 35q4-5 7-10l2 5q3-4 6-13 4 9 6 13l2-5 7 10zM12 39h22M23 10v4m-8 1v4m16-4v4M10 21v3m26-3v3",
];
const tones=["#495675","#5b475c","#406c63","#855951","#69784e","#845442","#466e74","#753b49","#7f5475","#a84158"];
export function CourtMark({rank}:{rank:Rank}){return <svg className="ll-court-mark" viewBox="0 0 46 49" aria-hidden="true"><path d="M23 2Q4 10 4 26t19 21q19-8 19-21T23 2Z" fill={tones[rank]} stroke="#ad8059"/><path d="M23 5Q7 12 7 26t16 18q16-7 16-18T23 5Z" fill="none" stroke="#edc991" strokeOpacity=".5"/><path d={marks[rank]} fill="none" stroke="#fff0c6" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round"/><path d="M5 9h4m-2-2v4m29 28h4m-2-2v4" stroke="#d7a36b" strokeWidth=".9"/></svg>}
export function LetterSeal({className=""}:{className?:string}){return <svg className={className} viewBox="0 0 132 100" aria-hidden="true"><path d="M15 29l99-11 5 61-98 9z" fill="#382329" opacity=".2"/><path d="M12 22l99-11 8 62-99 12z" fill="#f1d3a3" stroke="#955b45" strokeWidth="1.6"/><path d="M13 24l56 28 43-39m-91 68 35-37m62 27L82 43" fill="none" stroke="#b98b62" strokeWidth="1.1"/><path d="M70 40c8-2 13 5 12 10s-1 11-8 14-14-1-14-8 2-14 10-16z" fill="#a83c4e" stroke="#761e33"/><path d="M74 45q-4-2-4 3 0 0-4 2-2 7 5 8 5-3 5-8z" fill="none" stroke="#e58c7b" strokeWidth="1.4"/><path d="M3 64l3 3l3-3-3-3zm119-23 3 3 3-3-3-3z" fill="#d5a66f"/></svg>}
export const roleRules=[
 "亮出这张牌无即时效果。到轮末，若你是仍留场且唯一打出或弃过间谍的人，额外得一枚好感。",
 "选一名没有受保护的对手，猜一个不是侍卫的角色；猜中就让对方出局。",
 "秘密看一名对手的手牌，只你看见。",
 "与一名对手私下比手牌，点数低的人出局；相等都留场。",
 "保护你直到自己的下一手开始，其他人的牌不能选你。",
 "让一位玩家（可以是自己）弃手牌，再摸一张。牌堆空时摸暗置牌，弃出公主不再摸。",
 "再看牌堆顶最多两张，秘密留一张，剩下的按照所选顺序压到牌堆底。",
 "与一名没有受保护的对手交换手牌。",
 "与国王或王子同时留在你手中时，必须打出她，但不用说明原因。",
 "打出或因效果弃掉都会让你本轮出局。",
] as const;
export const roleLabel=(c:Rank)=>`${names[c]} · ${c}`;

// Original flat-ink cameos: faces, costumes and silhouette shapes were drawn for this web
// edition. The retail rules/art informed readability and tone, not these illustrations.
const court=[
 {skin:"#bd8c68",hair:"#30252e",coat:"#53657b",linen:"#d8be96",dark:"#352f4a",brow:"#4e3543",arch:"#bba299"},
 {skin:"#deb595",hair:"#634138",coat:"#607783",linen:"#e8ca98",dark:"#3b495e",brow:"#68404a",arch:"#c8bec2"},
 {skin:"#bf8b6e",hair:"#5c4238",coat:"#4e7c66",linen:"#e5cf9d",dark:"#3d635c",brow:"#573a42",arch:"#bfc7a6"},
 {skin:"#b07b64",hair:"#44323b",coat:"#996751",linen:"#e9bf88",dark:"#704350",brow:"#553a4d",arch:"#d5b194"},
 {skin:"#d9b292",hair:"#79574b",coat:"#778654",linen:"#f0d8ab",dark:"#50523e",brow:"#66464b",arch:"#c7c396"},
 {skin:"#a97763",hair:"#432e34",coat:"#a65b57",linen:"#edc092",dark:"#743d51",brow:"#593c43",arch:"#d6ae8d"},
 {skin:"#d1a27c",hair:"#62504d",coat:"#4f7881",linen:"#edc895",dark:"#3f5265",brow:"#62454a",arch:"#bbc8c1"},
 {skin:"#b77f63",hair:"#4f3740",coat:"#833a50",linen:"#deb879",dark:"#673144",brow:"#583849",arch:"#d9ae95"},
 {skin:"#dfad8a",hair:"#4a3143",coat:"#966280",linen:"#ebc294",dark:"#75435e",brow:"#634356",arch:"#d8bac5"},
 {skin:"#c18a70",hair:"#4c3745",coat:"#a85768",linen:"#f3cf9d",dark:"#813b52",brow:"#60414c",arch:"#e0b6aa"},
];
const hats=[
 "M21 42l5-20 17-12 20 5 13 22-12-6-9-10-16 4-7 12z",
 "M24 36q4-20 26-23 20 1 25 23l-11-8H34zM21 36l51-1 3 6-54 2z",
 "M30 31l20-21 20 22-8 4-15-10-13 11z",
 "M22 32l6-14 14 4 13-10 23 13-3 9-17-9-26 15z",
 "M25 35q1-17 22-21 20 1 26 22l-14-9-12-2-10 8-6 14z",
 "M23 29l7-13 30-2 15 12-12 4-18-6-13 13z",
 "M24 29l17-16 24-1 10 19-7 4-15-10-22 10z",
 "M20 23l9 1 8-12 11 9 13-15 7 15 11-2-7 16-46 2z",
 "M24 31l12-8 31-4 8 10-26-3-19 10z",
 "M26 29l6-5 9 1 10-13 7 12 15-2-4 9-25 3z",
];
export function WaxToken({filled=false}:{filled?:boolean}){return <svg className="ll-wax-token" viewBox="0 0 44 44" aria-hidden="true">
 <path d="M19 4q6-3 11 3 8 2 9 8 4 5 .4 11-1 8-8 9-4 6-11 3-6 3-10-3-7-3-7-9-4-6 1-10 1-8 8-8z" fill={filled?"#a83e54":"#715265"} stroke={filled?"#571b32":"#392a44"} strokeWidth="1.8"/>
 <circle cx="21.5" cy="21" r="13.9" fill="none" stroke={filled?"#eeb7a0":"#c4a18f"} strokeOpacity=".8"/>
 <path d="M22 12v17m-6 1h12M13 17h18m-15 0-4 7h8l-4-7m12 0-4 7h8l-4-7m-8-9h4" fill="none" stroke={filled?"#f9dbac":"#f4d5b0"} strokeWidth="1.6" strokeLinecap="round"/>
 <path d="M16 12q5-2 11 0m6 12q0 5-6 8" stroke="#fff2ce" opacity=".25" fill="none"/>
 </svg>}
export function DeskEtching(){return <svg className="ll-cloth-engraving" viewBox="0 0 640 370" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
 <path fill="none" stroke="#c79275" opacity=".54" d="M14 18h612v333H14zm11 12h590v308H25z"/>
 <path fill="none" stroke="#dbad89" opacity=".45" d="M36 75V44h39m490 0h39v31M36 297v31h39m490 0h39v-31M292 44h56m-56 284h56"/>
 <path fill="none" stroke="#ceb28c" strokeWidth="1" opacity=".32" d="M56 185c18-91 87-122 264-122s246 31 264 122c-18 91-87 122-264 122S74 276 56 185Zm13 0c18-81 75-111 251-111s233 30 251 111c-18 81-75 111-251 111S87 266 69 185Z"/>
 <path fill="none" stroke="#e0ba93" strokeWidth="1.25" opacity=".52" d="m320 34 8 10-8 10-8-10zM320 316l8 10-8 10-8-10zM88 173l7 12-7 12-7-12zM552 173l7 12-7 12-7-12z"/>
 <path d="M50 85c17-31 37-42 67-46-10 9-21 11-36 9 11 0 20 3 27 9-13 2-25 0-35-4m517 32c-17-31-37-42-67-46 10 9 21 11 36 9-11 0-20 3-27 9 13 2 25 0 35-4M50 285c17 31 37 42 67 46-10-9-21-11-36-9 11 0 20-3 27-9-13-2-25 0-35 4m517-32c-17 31-37 42-67 46 10-9 21-11 36-9-11 0-20-3-27-9 13-2 25 0 35 4" fill="none" stroke="#d8a583" opacity=".38"/>
 </svg>}
const premiumPalettes=[
 {coat:"#5a586b",arch:"#928590",dark:"#323044"}, {coat:"#804f73",arch:"#dab38f",dark:"#672449"},
 {coat:"#9c594b",arch:"#cfaf9c",dark:"#7a3c4b"}, {coat:"#577868",arch:"#aabc9a",dark:"#315b51"},
 {coat:"#a1814e",arch:"#cbb398",dark:"#64553b"}, {coat:"#5b6286",arch:"#b4abc4",dark:"#3d485e"},
 {coat:"#727963",arch:"#b4b8aa",dark:"#4c5b4e"}, {coat:"#845478",arch:"#c0a5b5",dark:"#5d3150"},
 {coat:"#97735b",arch:"#d2c296",dark:"#785139"},
];
function CourtPortraitVector({rank,variant}:{rank:Rank;variant?:number}){
 const color=variant===undefined?null:premiumPalettes[variant-10];
 const c={...court[rank],...color},isWoman=rank===4||rank===8||rank===9,uid=useId();
 const veil=rank===4||rank===9;
 return <svg className="ll-portrait" viewBox="0 0 144 118" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
  <defs><pattern id={uid} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(24)"><path d="M0 0v4" stroke="#3e2833" strokeWidth=".65" opacity=".25"/></pattern></defs>
  <path d="M0 0h144v118H0Z" fill={c.arch}/>
  <path d="M0 23h144M0 91h144M7 24v67m6-67v67M131 24v67m6-67v67" fill="none" stroke="#fbe2be" opacity=".45"/>
  <path d="M26 109V52C26 25 44 9 72 9s46 16 46 43v57Z" fill={c.dark} opacity=".13"/>
  <path d="M28 109V52C28 28 45 12 72 12s44 16 44 40v57M34 107V52c0-21 15-34 38-34s38 13 38 34v55" fill="none" stroke="#f8e0ba" strokeWidth="1.15" opacity=".8"/>
  <path d="M9 61q17-19 22-39m104 39q-17-19-22-39M18 84l-8 12 11 10m105-22 8 12-11 10" stroke={c.brow} fill="none" strokeWidth=".8" opacity=".35"/>
  <g transform={rank%2===1?"translate(127 2) scale(-1.1 1.25)":"translate(17 2) scale(1.1 1.25)"}>
   <path d="M3 96q1-16 15-26l24-13 19 0 25 14q11 10 12 25Z" fill={c.coat} stroke={c.dark} strokeWidth="1.2"/>
   <path d="M3 96q1-16 15-26l24-13 19 0 25 14q11 10 12 25Z" fill={'url(#'+uid+')'}/>
   <path d="M15 95l10-23 19-10 7 34m34 0L75 73 60 63 50 96" fill="none" stroke={c.dark} strokeWidth="2"/>
   <path d="M21 94l7-19 13-7 8 25m31 0-8-18-11-7-8 25" fill="none" stroke={c.linen} strokeWidth="1" opacity=".7"/>
   {isWoman&&<path d="M17 78l5-41 13-15 25-3 12 17 6 42-17-14-22 3-9 11z" fill={c.hair}/>}
   {veil&&<path d="M20 75l4-35 12-20 10 1-12 15-2 34m30-48 11 16 4 34-10-7-2-29-8-12" fill={c.linen} opacity=".65" stroke={c.brow} strokeWidth=".7"/>}
   <path d="M41 48v13l9 10 12-11-3-15z" fill={c.skin} stroke={c.brow} strokeWidth="1"/>
   <path d="M32 43l2-16 18-7 16 9-2 17-4 10-10 5-11-5-5-8z" fill={c.skin} stroke={c.brow} strokeWidth="1"/>
   <path d="M34 33l-1-8 11-10 18 4 10 11-3 10-5-9-13-2-8 4-7 12-5-2z" fill={c.hair}/>
   <path d="M34 33l-1-8 11-10 18 4 10 11-3 10-5-9-13-2-8 4-7 12-5-2z" fill={'url(#'+uid+')'}/>
   {variant===11&&<path d="M27 32l-7-20 22 12 10-20 9 20 20-9-9 20z" fill="#844862" stroke="#eed19c"/>}
   {variant===17&&<path d="M22 72l3-34 16-17 22 1 13 18-5 36-12-12-19 1-8 10z" fill="#ad8296" opacity=".45" stroke="#d1ab98"/>}
   <path d={hats[rank]} fill={[7,9].includes(rank)?c.linen:c.dark} stroke={c.brow} strokeWidth=".9"/>
   <path d="M40 40q4-2 7 0m9-2q4-2 6 0m-16 3h.2m12-1h.2m-8 3-1 5 4 1m-7 3q5 1 9-2" fill="none" stroke={c.brow} strokeWidth="1.15" strokeLinecap="round"/>
   <path d="M40 46l3 5m-2-6 3 5m16-6-2 5m3-5-2 5" stroke={c.brow} opacity=".35" fill="none" strokeWidth=".65"/>
   {rank===0&&<path d="M35 36q9 1 15 1 7-5 16-3l-3 10-7 2-5-4-6 5-8-3z" fill="#41394d" stroke="#93819a"/>}
   {rank===7&&<path d="M39 47l7 4 11-2 8-5-4 12-9 5-10-4z" fill={c.hair}/>}
   <path d="M31 65l10-5 9 9 10-9 10 5-10 10-10-4-11 5Z" fill={c.linen} stroke={c.brow} strokeWidth=".8"/>
   <path d="M50 73l4 7-4 7-4-7z" fill="#f4cd86" stroke={c.brow} strokeWidth=".7"/>
   {(rank===1||rank===3)&&<path d="M64 81l19-9 6 7-5 14-14 5-9-7z" fill={c.dark} stroke={c.linen} strokeWidth="1.2"/>}
   {(rank===2||rank===6||rank===9)&&<path d="M65 85l19-4 3 11-19 4z" fill="#efd3a3" stroke="#79485b" strokeWidth=".75"/>}
  </g>
  <path d="M0 107h144v11H0z" fill={c.dark} opacity=".16"/>
 </svg>;
}


// One original 320×320 tile per role. Vite emits separate hashed URLs; the
// browser fetches only portraits mounted in actual hands or public reveals.
const localPortraits=import.meta.glob<string>("./portraits/*.jpg",{eager:true,import:"default",query:"?url"});
export function CourtPortrait({rank,variant}:{rank:Rank;variant?:number}){
 const [fallback,setFallback]=useState(false);
 const extra=variant!==undefined&&variant>=10&&variant<=18,index=extra?variant-10:rank;
 const url=localPortraits[`./portraits/court-${extra?"premium":"original"}-${index}.jpg`];
 if(fallback||!url)return <CourtPortraitVector rank={rank} variant={variant}/>;
 return <svg className="ll-portrait ll-portrait-painting" data-art-resolution="320" viewBox="2 2 316 316" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
  <rect width="320" height="320" fill={court[rank].arch}/>
  <image href={url} width="320" height="320" onError={()=>setFallback(true)}/>
 </svg>;
}
