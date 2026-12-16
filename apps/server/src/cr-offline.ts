import {apply,grid,preview,type CoffeeState,type Move} from "../../../packages/coffee/src/engine.ts";

/** Site house rule: no timer for connected humans. Only a fully observed offline turn. */
export const CR_OFFLINE_MS=90_000;

function freeRoute(s:CoffeeState):Extract<Move,{type:"ROUTE"}>|null{
 const order=grid.map((_,i)=>i), pawns=s.seats[s.turn]?.pawns??[];
 // 蛋糕扩展：用「帮手」定住的店员本回合不能动，托管也要跳过它，否则会一直选它卡住回合。
 const held=s.cake?.fx.held;
 let options=pawns.map((_,pawn)=>({pawn,cells:[] as number[]})).filter(o=>o.pawn!==held);
 for(let steps=1;steps<=3;steps++){
  const next:typeof options=[];
  for(const {pawn,cells} of options)for(const cell of order){
   const path=[...cells,cell];
   let route:ReturnType<typeof preview>;
   try{route=preview(s,pawn,path);}catch{continue;}
   if(!route.blocked&&route.cost===0)return {type:"ROUTE",pawn,cells:path};
   next.push({pawn,cells:path});
  }
  options=next;
 }
 return null;
}

/** Caller must persist these ordinary engine transitions as a single transaction. */
export function playCrOffline(s:CoffeeState):"place"|"turn"|null{
 const seat=s.turn;
 // 自选升级：离线托管就拿前几块（原版四种 + 新升级），算作开局准备的一步。
 if(s.cake?.choose?.length){apply(s,seat,{type:"TILES",picks:s.cake.tiles.slice(0,s.cake.slots)});return "place";}
 if(s.phase==="place"){
  const used=new Set(s.seats.flatMap(p=>p.pawns));
  const cell=grid.findIndex((_,i)=>!used.has(i));
  if(cell<0)return null;
  apply(s,seat,{type:"PLACE",cell,cup:0});
  return "place";
 }
 if(s.phase==="finished")return null;
 if(s.phase==="route"){
  const route=freeRoute(s);
  if(!route)return null;
  apply(s,seat,route);
 }
 if(s.phase==="pour")apply(s,seat,{type:"POUR",plan:[{},{},{}],empty:[false,false,false]});
 if(s.phase==="order")apply(s,seat,{type:"END"});
 // 蛋糕扩展：离线托管时手牌超过 3 张，弃最早拿到的几张。
 if(s.phase==="discard"){const hand=s.seats[seat].cakes??[];apply(s,seat,{type:"DISCARD",uids:hand.slice(0,hand.length-3).map(c=>c.uid)});}
 if(s.turn!==seat||(s.phase as string)==="finished")return "turn";
 return null;
}
