import { useId, useState } from "react";
import "./ca-owner-art.css";
import illustrationIndex from "./ca-illustration-index.json" with {type:"json"};

// Only files inspected and installed in the release tree appear in this manifest.
// The logical edges and creature slots always come from the server tile, never the picture.
const availableLands=new Set<string>(illustrationIndex.terrain), availableBeasts=new Set<string>(illustrationIndex.wildlife);
// Fingerprinted user-supplied illustrations. No geometry, animal slots or rules come from these pixels.
const terrainVersions:Readonly<Partial<Record<string,string>>>=illustrationIndex.terrainVersions;
const terrainBrightness:Readonly<Partial<Record<string,number>>>=illustrationIndex.terrainBrightness;
const wildlifeVersions:Readonly<Partial<Record<string,string>>>=illustrationIndex.wildlifeVersions;
export const artUrl=(kind:"terrain"|"wildlife",id:string)=>{
 const version=(kind==="terrain"?terrainVersions:wildlifeVersions)[id];
 return "/assets/ca/"+kind+"/"+id+".webp"+(version?"?v="+version:"");
};
export type Beast="bear"|"elk"|"salmon"|"hawk"|"fox";
export type Land="mountain"|"forest"|"prairie"|"wetland"|"river";
export type Point={q:number;r:number};
export type Face={id:string;edges:readonly Land[];allows:readonly Beast[];keystone:boolean};
export type Site=Point&{tile:Face;rotation:number;animal:Beast|null};
export const fauna:Record<Beast,string>={bear:"灰熊",elk:"马鹿",salmon:"鲑鱼",hawk:"鵟鹰",fox:"赤狐"};
export const lands:Record<Land,string>={forest:"森林",mountain:"山地",river:"河流",prairie:"草原",wetland:"湿地"};
export const ink:Record<Land,string>={forest:"#4f7643",mountain:"#abbdc5",river:"#367ea1",prairie:"#e3bd51",wetland:"#adbd61"};
export const tokenFields:Record<Beast,string>={bear:"#81553c",elk:"#b78938",salmon:"#bb617b",hawk:"#558fa9",fox:"#d9803d"};
const tokenPaper:Record<Beast,string>={bear:"#ead4b1",elk:"#f4e2ac",salmon:"#efd3db",hawk:"#d9ebef",fox:"#f3d29b"};
const tones:Record<Beast,[string,string,string]>={bear:["#eadab8","#664941","#c18e59"],elk:["#e6c09b","#6b3d33","#bc714a"],salmon:["#f1c0a2","#385d63","#cb6b58"],hawk:["#c4d5d2","#354d5b","#a87d50"],fox:["#f3d29b","#9d452f","#e28f47"]};
const eligibilityInk:Record<Beast,string>={bear:"#49291d",elk:"#4a3219",salmon:"#203b37",hawk:"#263c41",fox:"#592e1e"};
export function BeastMark({animal,eligibility=false}:{animal:Beast;eligibility?:boolean}){
 // Printed allowed-animal badges and the mini scoring table need the clearer small glyphs.
 const [,baseInk,m]=tones[animal],d=eligibility?eligibilityInk[animal]:baseInk;return <g strokeLinejoin="round" strokeLinecap="round">
 {animal==="bear"&&<><path fill={d} d="M8 36q0-9 5-13 3-9 14-10 12-1 17 6l7 1q3-4 5-1l1 5 4 5-1 4-6 1-4-3-3 2-1 13h-6l-2-11-7 1-6 11h-6l3-13-5-2-3 9H9z"/><path fill={m} d="M12 27q6-14 17-13 8 0 12 4l-3 5-8 1-8 4-8 2zm37-5 6 2 3 3-6-1-4-1z"/><circle fill="#fcf2ce" cx="54" cy="26" r="1.15"/></>}
 {animal==="elk"&&<><path d="m44 24-2-8-8-6 7 1-3-6m5 12 1-10 4 4 2-8m2 19 3-7 5-3-2-5" fill="none" stroke={d} strokeWidth="2.2"/><path fill={d} d="m6 30 5-6 8-4 13 3 8-2 5-6 4 2 2 7 8 4-1 3-8 1-5-4-6 9 3 13h-4l-6-12-5 1-5 11h-4l3-13-3-3-5 14H8l2-13z"/><path fill={m} d="m9 26 10-4 14 2 8-3-5 10-12 1-8-4-6 2z"/><path fill="#f6dfb0" d="m45 17 4 3-5 2-4-1z"/><circle cx="52" cy="26" r="1" fill="#f9efcf"/></>}
 {animal==="salmon"&&<><path fill={d} d="M4 24q6 5 12 6 7-11 18-12l-2-6 11 5q10 2 17 10l-1 5q-9 8-22 7l-5 5-1-6-13-5-12 8 3-10z"/><path fill="#ccd0ae" d="M17 31q11 1 21 0t19-5l2 3q-11 9-25 7z"/><path fill={m} d="M16 30q15-10 34-8l6 3q-17 0-28 6l-8 1z"/><path d="m39 25 3 7-5 5m10-16-3 4 1 6" fill="none" stroke={d} strokeWidth="1.8"/><circle cx="53" cy="25.5" r="1.5" fill={d}/></>}
 {animal==="hawk"&&<><path fill={d} d="m2 12 14 5 10 2 9 8 5-3 5 2 10-6 7-7-2 10-6 7-12 4-3 5-10 7 3-8-8 5 4-9-8-3-8-7-7-3 4-1-6-5 5 1z"/><path fill={m} d="m8 17 16 5 10 7-3 4-9-5-4-5zm33 11 14-6-4 5-10 5-3-1z"/><path d="m34 29 5-3 5 1-2 3-5 2z" fill="#f6e2b3"/><path d="m42 27 6 2-4 2z" fill="#cb9346"/></>}
 {animal==="fox"&&<><path fill={d} d="M3 33q10-12 22-8 3-7 12-7l8 2 4-12 6 8 5-4-1 12 3 5-5 4-8-1-5 3-4 12h-5l2-12-8 1-8 11h-5l6-15q-9-3-18 4z"/><path fill={m} d="M7 32q9-8 18-5 5-8 16-6l5 1 4-9 4 8 3-4-1 7 4 3-6 3-7-3-8 5-13-2q-12-3-19 3z"/><path fill="#fbebc4" d="m3 33 5-5 4-1-2 4 4-1-4 3-6 3zm43-9 6 3 7-1 1 2-4 3-7-2z"/><circle cx="54" cy="24" r="1" fill={d}/></>}
 </g>;
}
export function Token({animal,x=0,y=0,size=38}:{animal:Beast;x?:number;y?:number;size?:number}){
 const [p,d]=tones[animal],cid="catok"+useId().replace(/[^a-zA-Z0-9_-]/g,""),paint=size>=24&&availableBeasts.has(animal);
 const [loaded,setLoaded]=useState<Beast|null>(null),ready=paint&&loaded===animal;
 return <g transform={`translate(${x-size/2} ${y-size/2}) scale(${size/64})`} data-ca-wildlife={ready?animal:undefined}
  data-ca-fallback={!ready?animal:undefined} className={paint?"ca-owner-medallion":undefined}>
  <ellipse cx="33" cy="36.6" rx="30" ry="28.6" fill="#1f2b20" opacity=".28"/>
  {/* 木片厚度：侧边略深的木色，让圆章像放在地块上的实体木片 */}
  <circle cx="32" cy="34.4" r="29" fill={d}/>
  <circle cx="32" cy="34.4" r="29" fill="#2a1c10" opacity=".22"/>
  <circle cx="32" cy="31.3" r="29" fill={paint?tokenFields[animal]:p} stroke={d} strokeWidth="2.2"/>
  <circle cx="32" cy="31.3" r="27.6" fill="none" stroke="#fff" strokeOpacity=".16" strokeWidth="1.2" strokeDasharray="7 3 13 4 5 6"/>
  {paint&&<>
    <defs><clipPath id={cid}><circle cx="32" cy="31.3" r="25.9"/></clipPath></defs>
    <circle cx="32" cy="31.3" r="26" fill={tokenPaper[animal]}/>
    <image className="ca-owner-ink" href={artUrl("wildlife",animal)} x="5" y="4.3" width="54" height="54"
      clipPath={`url(#${cid})`} opacity={ready?1:0} onLoad={()=>setLoaded(animal)} onError={()=>setLoaded(null)}/>
  </>}
  <circle cx="32" cy="31.3" r={paint?26:25.6} fill="none" stroke={d} strokeWidth=".75" opacity=".58"/>
  <path d="M10.5 20.5A25 25 0 0 1 40 6.8" fill="none" stroke="#fff" strokeOpacity=".38" strokeWidth="1.6" strokeLinecap="round"/>
  {!ready&&<g transform="translate(3 6) scale(.9)"><BeastMark animal={animal}/></g>}
 </g>;
}
export function AnimalIcon({animal}:{animal:Beast}){return <svg viewBox="-1 -1 66 66" aria-hidden="true"><Token animal={animal} x={32} y={32} size={64}/></svg>}
export function Cone(){return <path stroke="currentColor" strokeWidth="2" strokeLinejoin="round" fill="none" d="m12 2-2 4m1 0q6 0 8 6c2 5-1 10-6 11-5-1-9-5-8-10q0-5 6-7zm-4 5 4 3 4-3m-9 5 6 3 6-4m-6 4v3M10 8l2 2 3-3"/>}
export function Pine({x=0,y=0,s=1,fill="currentColor"}:{x?:number;y?:number;s?:number;fill?:string}){return <path fill={fill} transform={`translate(${x} ${y}) scale(${s})`} d="m0-27 5 10-2-1 6 10-4-2 6 10H2v5h-4V0h-9l6-10-4 2 6-10-2 1z"/>}
function Landscape({land}:{land:Land}){switch(land){
 case 'mountain':return <g><path fill="#6f838b" d="m-18 7 10-12 3 3 6-13 17 22z"/><path fill="#eef2dd" d="m1-15 6 8-4-1-2 3-2-3-5 4z"/><path fill="#98a9a8" d="M2-10 18 7H8z"/></g>;
 case 'forest':return <g><Pine x={-6} y={6} s={.61} fill="#44694c"/><Pine x={4} y={7} s={.78} fill="#325642"/><Pine x={12} y={8} s={.44} fill="#78985d"/></g>;
 case 'river':return <g fill="none" strokeLinecap="round"><path d="M-18-5q9-4 16 1t15-1m-27 6q6-3 13 1t17-1m-24 6q5-1 10 1t9-1" stroke="#4e94a4" strokeWidth="2.3"/><path d="M-16-7q7-3 12 0" stroke="#d7ece4" strokeWidth="1.4"/></g>;
 case 'prairie':return <g stroke="#a07c3d" strokeWidth="1.6" strokeLinecap="round" fill="none"><path d="M-13 8q2-9 0-13m0 7-4-4m4 2 3-7m7 14q0-11 4-17m-4 12-3-6m6-1 2-4m3 16 4-9m-2 4 5-3"/><path stroke="#b99b4b" d="m-18 11 8-1m12 0 14-1"/></g>;
 case 'wetland':return <g stroke="#51775a" strokeWidth="1.4" strokeLinecap="round" fill="none"><path d="m-6 5 1-14m5 14 3-17M7 5q1-4 5-8m-17 8q-2-5-7-8m-4 12 10-1m6-1 15 1M-9 12l8-1"/><path stroke="#a67946" strokeWidth="3.5" d="m-5-11 0 4m9-6-1 4"/></g>;}
}
export const vertices=Array.from({length:6},(_,i)=>[Math.cos((i*60-30)*Math.PI/180)*32,Math.sin((i*60-30)*Math.PI/180)*32]);
export const hex=vertices.map(([x,y])=>x.toFixed(2)+","+y.toFixed(2)).join(" ");
// Printed eligibility is not an occupied animal. Use brighter stock and a darker,
 // sharply printed silhouette without borrowing the large, illustrated token face.
function EligibilityBadge({animal,x,y,size}:{animal:Beast;x:number;y:number;size:number}){
 return <g data-ca-allowed-species={animal} transform={`translate(${x} ${y}) scale(${size/64})`}>
  <circle r="29.3" cy="1.4" fill="#263a2c" opacity=".32"/>
  <circle r="28.8" fill="#fff0cf" stroke={eligibilityInk[animal]} strokeWidth="3.7"/>
  <circle r="24.5" fill={tokenPaper[animal]}/>
  <g transform="translate(-30 -28) scale(.92)"><BeastMark animal={animal} eligibility/></g>
 </g>;
}
export function HexFace({tile,rotation=0,animal,emphasis,quietTokens=false}:{tile:Face;rotation?:number;animal?:Beast|null;emphasis?:boolean;quietTokens?:boolean}){
 const uid="cahab"+useId().replace(/[^a-zA-Z0-9_-]/g,""),edges=Array.from({length:6},(_,i)=>tile.edges[(i-rotation+6)%6]);
 const kinds=[...new Set(edges)],paint=kinds.every(land=>availableLands.has(land));return <g data-ca-painted={paint||undefined}>
 <polygon points={hex} transform="translate(0 1.6)" fill="#405f50" stroke="#405f50" strokeWidth="1.3" strokeLinejoin="round"/>
 <polygon points={hex} fill={ink[edges[0]]}/>
 {edges.map((l,i)=><path key={i} d={`M0 0 L${vertices[i]} L${vertices[(i+1)%6]}Z`} fill={ink[l]} stroke={ink[l]} strokeWidth=".38"/>)}
 {paint&&kinds.map(l=>{const clip=uid+"-"+l,outline=edges.flatMap((edge,i)=>edge===l?[`M0 0 L${vertices[i]} L${vertices[(i+1)%6]}Z`]:[]).join(" ");
 return <g key={l} data-ca-terrain={l}><defs><clipPath id={clip}><path d={outline}/></clipPath></defs><g clipPath={`url(#${clip})`}><image href={artUrl("terrain",l)} style={terrainBrightness[l]!==undefined?{filter:"brightness("+terrainBrightness[l]+")"}:undefined} x="-32.5" y="-32.5" width="65" height="65" preserveAspectRatio="xMidYMid slice" transform={`rotate(${rotation*60})`}/></g></g>})}
 {paint&&edges.map((l,i)=><path key={"edge"+i} d={`M${vertices[i]} L${vertices[(i+1)%6]}`} stroke={ink[l]} strokeWidth="2.5" opacity=".92" pointerEvents="none"/>)}
 {!paint&&edges.map((l,i)=>{if(i%2||kinds.length===1&&i===0)return null;const x=Math.cos(i*Math.PI/3)*23,y=Math.sin(i*Math.PI/3)*23;return <g key={"relief"+i} transform={`translate(${x} ${y}) scale(.31)`} opacity=".67">{l==="forest"?<><Pine x={-3} y={2} s={.8} fill="#527b55"/><Pine x={6} y={3} s={.62} fill="#79945d"/></>:l==="river"?<path d="M-10-2q5-3 10-1t10 0m-16 5q5-2 10 0" fill="none" stroke="#427b8d" strokeWidth="1.8"/>:l==="mountain"?<path d="m-11 4 7-8 3 2 4-7 9 13z" fill="#82949a"/>:l==="prairie"?<path d="m-7 3 1-5m0 4 3-4m4 8 1-9m0 5 3-3" stroke="#a5823d" strokeWidth="1.7"/>:<path d="m-8 6 5-1m4-3 1-10m-2 9-4-4m9 7 6-1" stroke="#638c73" strokeWidth="1.8"/>}</g>})}
 {!paint&&kinds.map(l=>{let x=0,y=0,k=0;edges.forEach((e,i)=>{if(e===l){x+=Math.cos(i*Math.PI/3);y+=Math.sin(i*Math.PI/3);k++}});const sign=kinds.length===1;return <g key={l} transform={`translate(${sign?0:x/k*22} ${sign?-11:y/k*22}) scale(${sign?.84:.62})`}><Landscape land={l}/></g>})}
 {tile.keystone&&<g transform={paint?"translate(-6 -26) scale(.5)":"translate(-8 16) scale(.65)"} color={paint?"#fff0c1":"#674826"}>{paint&&<circle cx="12" cy="13" r="14" fill="#36664b" stroke="#244b38" strokeWidth="1.5"/>}<Cone/></g>}
 {animal?<g data-ca-board-token=""><Token animal={animal} y={quietTokens?3:1.5} size={quietTokens?35:paint?42:41}/></g>:
   <g data-ca-eligibility="" aria-hidden="true" pointerEvents="none">{tile.allows.map((a,i)=>{
     const n=tile.allows.length,compact=quietTokens?1:0;
     const size=(n===1?22:n===2?20.5:18.5)-compact*3.5;
     const x=(i-(n-1)/2)*(n===3?18.55:22-compact*2);
     const y=(paint?13.5:4)+(quietTokens?1:0)-(n===3&&i!==1?5:0);
     return <EligibilityBadge key={a} animal={a} x={x} y={y} size={size}/>;
   })}</g>}
 <polygon points={hex} fill="none" stroke={emphasis?"#e58140":"#657566"} strokeWidth={emphasis?2.8:1} strokeLinejoin="round"/>
 </g>
}
export function TileIcon({tile,rotation=0}:{tile:Face;rotation?:number}){return <svg viewBox="-34 -35 68 73" aria-hidden="true"><HexFace tile={tile} rotation={rotation}/></svg>}
export function ParkArt({className}:{className?:string}){if(illustrationIndex.park)return <svg className={className} aria-hidden="true" data-ca-park-paint viewBox="0 0 1536 768" preserveAspectRatio="xMidYMid slice"><image href={"/assets/ca/park.webp?v="+illustrationIndex.parkVersion} width="1536" height="768"/></svg>;return <svg className={className} aria-hidden="true" viewBox="0 0 640 252" preserveAspectRatio="xMidYMid slice">
 <rect width="640" height="252" fill="#eee0bc"/><circle cx="470" cy="57" r="35" fill="#ecc482"/>
 <path d="m0 128 54-39 27 8 44-40 31 22 54-41 23 14 37-32 12-12 49 59 29-17 35 33 31-11 30 4 32-36 40 43 20-8 92 54v123H0z" fill="#a5bbb2"/>
 <path d="m117 67 8-10 12 10-9-3-8 6zm116-15 37-32 12-12 36 44-18-9-10 2-7-13-9 8-4-4-14 13-9-1zM477 56l11-16 17 18-12-4-4-6-4 7z" fill="#f8f0d9"/>
 <path fill="#72968c" d="m0 145 63-30 43 4 75-27 60 11 47-22 48 29 46-14 42 18 69-20 82 17 65-30v171H0z"/>
 <path fill="#547b69" d="M0 145q90-45 162-15t152 5q67-29 141-23t185 12v128H0z"/>
 {Array.from({length:31},(_,i)=><Pine key={i} x={i*23-8} y={142+Math.sin(i*.7)*12} s={.45+((i*7)%9)/18} fill="#547b69"/>)}
 <path fill="#b9c79e" d="M0 166q111-22 203-6t157-17q64-21 147-13t133 24v98H0z"/>
 <path fill="#8cb4b3" d="M640 145q-68-7-151 14t-46 32q18 9-26 20t-152 41h-88q83-24 160-38 63-10 62-24-13-17 56-32 53-11 121-13z"/>
 <path fill="#e1d8a9" d="M0 182q112-54 236-10t-22 80H0z"/>
 <g fill="#345b4d"><Pine x={60} y={202} s={2.9}/><Pine x={23} y={207} s={2.3}/><Pine x={623} y={228} s={3.35}/><Pine x={589} y={219} s={2.28}/></g>
 <path fill="#587958" d="M0 215q80-18 134 1t102 7l-84 29H0zm640-19q-49 4-84 27t-81 29h165z"/>
 <g transform="translate(395 145) scale(.95)"><BeastMark animal="bear"/></g>
 </svg>}
