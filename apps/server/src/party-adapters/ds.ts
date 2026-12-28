import type { PartyAdapter } from "../party.ts";
import type { Room } from "../deep-sea-rooms.ts";
import { LAST } from "../../../../packages/deep-sea/missions.ts";
import { randomBytes } from "node:crypto";
import { type Count, type Table } from "../../../../packages/deep-sea/table.ts";

export function deepSeaParty({rooms,limit,save,startRound}:{rooms:Map<string,Room>;limit:number;save:(room:Room)=>void;startRound:(room:Room)=>Table}):PartyAdapter{
  // 只认服务端自己从上一桌带出来的进度，客户端传来的不算
  let previous:unknown;
  return {
    game: "ds",min:3,max:5,bots:false,
    start(members,{settings,hostIndex}){
      if(rooms.size>=limit||members.length<3||members.length>5)throw Error("无法创建深海任务牌桌");
      const n=members.length as Count,code=randomBytes(12).toString("hex");
      const keys=members.map(()=>randomBytes(24).toString("hex"));
      const names=members.map(({name},i)=>Array.from(name.replace(/[^\p{L}\p{N}]/gu,"")).slice(0,4).join("")||"队员"+(i+1));
      // 派对从第 1 关开始；“再开一局”接着日志往下打。开局前房主也能在牌桌上换关
      const from=settings as Partial<Pick<Room,"mission"|"timed"|"log"|"used"|"ids">>&{retry?:{rescue:boolean;attempt:number}}|undefined;
      const mission=Number.isInteger(from?.mission)&&from!.mission!>=1&&from!.mission!<=LAST?from!.mission!:1;
      const r:Room={code,n,names,keys,connections:keys.map(()=>""),practice:false,mission,timed:from?.timed===true,host:hostIndex??0,version:1,seen:Date.now()};
      if(from?.retry&&previous===from){r.log=from.log;r.used=from.used}
      r.game=startRound(r);
      if(from?.retry&&previous===from){r.game.rescue=from.retry.rescue;r.game.attempt=from.retry.attempt}
      previous=undefined;
      save(r);rooms.set(code,r);
      return {code,seats:keys.map((token,i)=>({token,playerId:String(i)}))};
    },
    replaySettings(code){
      const r=rooms.get(code),g=r?.game;
      if(!r?.mission||!g)return undefined;
      const won=g.phase==="won";
      return previous={mission:won?Math.min(LAST,r.mission+1):r.mission,timed:won?false:r.timed,log:r.log,used:r.used,retry:won?{rescue:false,attempt:1}:{rescue:g.rescue,attempt:g.attempt+1}};
    },
    result(code){
      const r=rooms.get(code),phase=r?.game?.phase;
      if(!r||(phase!=="won"&&phase!=="lost"))return null;
      return {finished:true,ranking:r.keys.map((_,i)=>i),points:r.keys.map(()=>phase==="won"?r.n:0)};
    }
  };
}
