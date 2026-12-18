import {key,neighbor,groups,edge} from "../../../../packages/shared/src/ca/hex.ts";
import type {Cell,Habitat} from "../../../../packages/shared/src/ca/types.ts";
import {lands,type Site,type Land,vertices} from "./ca-art.tsx";
export type Join={side:number;land:Land};
const sideOf=(c:Site,d:number)=>c.tile.edges[(d-c.rotation+6)%6];
export function matchingSeams(board:readonly Site[],site?:Site):Join[]{
 if(!site)return [];const cells=new Map(board.map(c=>[key(c),c]));const out:Join[]=[];
 for(let side=0;side<6;side++){const adj=cells.get(key(neighbor(site,side))),land=sideOf(site,side);
 if(adj&&sideOf(adj,(side+3)%6)===land)out.push({side,land})}return out;
}
export function describeSeams(js:Join[]){
 if(!js.length)return "可以拼在这里；没有相同地形接通";
 const counts=new Map<Land,number>();for(const j of js)counts.set(j.land,(counts.get(j.land)??0)+1);
 const s=[...counts.keys()].map(k=>lands[k]).join("、");return s+"接通"+js.length+"条边";
}
export function seamPath(side:number){const [x1,y1]=vertices[side],[x2,y2]=vertices[(side+1)%6];
 return "M"+(x1*.73+x2*.27)+" "+(y1*.73+y2*.27)+"L"+(x1*.27+x2*.73)+" "+(y1*.27+y2*.73);}
export function corridor(board:Cell[],land:Habitat){
 const patches=groups(board.filter(c=>c.tile.edges.includes(land)),(a,d,b)=>edge(a,d)===land&&edge(b,(d+3)%6)===land).sort((a,b)=>b.length-a.length||key(a[0]).localeCompare(key(b[0])));
 const n=patches[0]?.length??0;return {keys:new Set((patches[0]??[]).map(key)),size:n,tied:n>0&&patches.filter(p=>p.length===n).length>1};
}
