import {ANIMALS,HABITATS,type Animal,type Cell,type Habitat,type Letter,type Score} from "./types.ts";
import {groups,key,neighbors} from "./hex.ts";
import {wildlifeScore} from "./scoring.ts";
import {bestDisjoint} from "./scoring-packing.ts";
import type {CaScenario,ScenarioGoal} from "./scenario-catalog.ts";
import {describeScenarioGoal} from "./scenario-text.ts";

export type ScenarioCheck={description:string; actual:number; needed:number; compare:"at-least"|"zero"; met:boolean};
export type CaScenarioResult={seatId:string; passed:boolean; checks:ScenarioCheck[]};
const sum=(values:readonly number[])=>values.reduce((a,b)=>a+b,0);
const landPoints=(score:Score,land:Habitat)=>score.corridors[land]+score.majorities[land]+(score.corridorBonuses?.[land]??0);

function fullScorings(board:Cell[],animal:Animal,letter:Letter,byPoint:Map<string,Cell>):number{
 const cells=board.filter(c=>c.animal===animal);
 if(animal==="fox"&&(letter==="B"||letter==="G")){
  const max=letter==="B"?7:5;
  return cells.filter(chosen=>wildlifeScore(
   board.map(c=>c.animal==="fox"&&c!==chosen?{...c,animal:null}:c),animal,letter,
  )===max).length;
 }
 if(animal==="salmon"&&(letter==="A"||letter==="E")){
  const runs=groups(cells.filter(c=>neighbors(c).filter(n=>byPoint.get(key(n))?.animal===animal).length<3));
  return runs.filter(run=>letter==="A"?run.length>=7:wildlifeScore(run,animal,letter)===21).length;
 }
 if(animal==="elk"&&letter==="C")return groups(cells).filter(c=>c.length>=8).length;
 if(animal==="elk"&&letter==="D"){
  const lookup=new Map(cells.map((c,i)=>[key(c),i])),masks=new Map<number,number>();
  for(const c of cells)for(const center of neighbors(c)){
   const ring=neighbors(center).map(p=>lookup.get(key(p)));
   if(ring.every(i=>i!==undefined))masks.set(ring.reduce<number>((acc,i)=>acc|(1<<i!),0),1);
  }
  return bestDisjoint(cells.length,masks);
 }
 throw Error("剧本满档项目未核对");
}

function values(board:Cell[],s:Score,g:ScenarioGoal,index:Map<string,Cell>):[number,number,"at-least"|"zero"]{
 const atLeast=(actual:number,needed:number):[number,number,"at-least"]=>[actual,needed,"at-least"];
 const zero=(actual:number):[number,number,"zero"]=>[actual,0,"zero"];
 const near=(c:Cell,a:Animal)=>neighbors(c).some(p=>index.get(key(p))?.animal===a);
 switch(g.kind){
  case "nature": return atLeast(s.nature,g.points);
  case "animals": return atLeast(Math.min(...g.animals.map(a=>board.filter(c=>c.animal===a).length)),g.count);
  case "wildlife": return g.animals.length===1?atLeast(s.wildlife[g.animals[0]],g.points):
       atLeast(g.animals.filter(a=>s.wildlife[a]>=g.points).length,g.count);
  case "habitats": return g.habitats.length===1?atLeast(landPoints(s,g.habitats[0]),g.points):
       atLeast(g.habitats.filter(h=>landPoints(s,h)>=g.points).length,g.count);
  case "sum": return atLeast(g.category==="wildlife"?sum(ANIMALS.map(a=>s.wildlife[a])):sum(HABITATS.map(h=>landPoints(s,h))),g.points);
  case "fully": return atLeast(fullScorings(board,g.animal,g.letter,index),g.count);
  case "not-near": return zero(board.filter(c=>c.animal===g.a&&near(c,g.b)).length);
  case "must-near": return zero(board.filter(c=>c.animal===g.a&&!near(c,g.b)).length);
  case "not-on": return zero(board.filter(c=>c.animal===g.animal&&c.tile.edges.includes(g.habitat)).length);
  // Present in the catalog but not playable while the starting-board exemption is unknown.
  case "habitats-apart": throw Error("禁止地形相接的起始地裁定尚未核对");
  case "landmarks": return atLeast(s.landmarks?.length??0,g.count);
  case "landmark-points": return atLeast(sum((s.landmarks??[]).filter(r=>g.habitats.includes(r.habitat)).map(r=>r.points)),g.points);
  case "landmarks-each": return atLeast((s.landmarks??[]).filter(r=>r.points>=g.points).length,g.count);
 }
}

export function scoreScenario(scenario:CaScenario,board:Cell[],score:Score):CaScenarioResult{
 if(scenario.checkRequired)throw Error(scenario.checkRequired);
 const index=new Map(board.map(c=>[key(c),c]));
 const checks:ScenarioCheck[]=[{description:"总分至少 "+scenario.minimum+" 分",actual:score.total,needed:scenario.minimum,compare:"at-least",met:score.total>=scenario.minimum}];
 for(const goal of scenario.goals){
  const [actual,needed,compare]=values(board,score,goal,index);
  checks.push({description:describeScenarioGoal(goal),actual,needed,compare,met:compare==="zero"?actual===0:actual>=needed});
 }
 return {seatId:score.seatId,passed:checks.every(c=>c.met),checks};
}
