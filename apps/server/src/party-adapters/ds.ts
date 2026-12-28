import type { PartyAdapter } from "../party.ts";
import type { Room } from "../deep-sea-rooms.ts";
import { randomBytes } from "node:crypto";
import { deal, type Count } from "../../../../packages/deep-sea/table.ts";

export function deepSeaParty({rooms,limit,save,shuffled}:{rooms:Map<string,Room>;limit:number;save:(room:Room)=>void;shuffled:()=>string[]}):PartyAdapter{
  return {
    game: "ds",min:3,max:5,bots:false,
    start(members){
      if(rooms.size>=limit||members.length<3||members.length>5)throw Error("无法创建深海任务牌桌");
      const n=members.length as Count,code=randomBytes(12).toString("hex");
      const keys=members.map(()=>randomBytes(24).toString("hex"));
      const names=members.map(({name},i)=>Array.from(name.replace(/[^\p{L}\p{N}]/gu,"")).slice(0,4).join("")||"队员"+(i+1));
      const r:Room={code,n,names,keys,connections:keys.map(()=>""),practice:true,version:1,seen:Date.now(),game:deal(n,shuffled(),true)};
      save(r);rooms.set(code,r);
      return {code,seats:keys.map((token,i)=>({token,playerId:String(i)}))};
    },
    result(code){
      const r=rooms.get(code),phase=r?.game?.phase;
      if(!r||(phase!=="won"&&phase!=="lost"))return null;
      return {finished:true,ranking:r.keys.map((_,i)=>i),points:r.keys.map(()=>phase==="won"?r.n:0)};
    }
  };
}
