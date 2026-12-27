import type {PartyAdapter} from "../party.ts";
import {editions,isEdition,type Edition} from "../../../../packages/love-letter/src/modes.ts";
import type {LoveLetterRoom} from "../ll-rooms.ts";
export function loveLetterParty(
 rooms:Map<string,LoveLetterRoom>,create:(edition:Edition)=>LoveLetterRoom,
 discard:(r:LoveLetterRoom)=>void,publish:(r:LoveLetterRoom)=>void,expire:(r:LoveLetterRoom,target?:string)=>void,
):PartyAdapter{
 return {game: "ll",min:2,max:8,bots:true,
  start(members,opts){
   const total=members.length+opts.addBots;
   if(!members.length||total>8||!opts.short&&total<2)throw Error("情书最多 8 位玩家");
   const requested=opts.settings&&typeof opts.settings==="object"&&"edition" in opts.settings?opts.settings.edition:undefined;
   if(requested!==undefined&&!isEdition(requested))throw Error("情书版本无效");
   const edition:Edition=isEdition(requested)?requested:total>6?"big":"modern";
   if(total>editions[edition].max)throw Error("这个版本容纳不了现有座位，请先调整人数");
   const counts=opts.settings&&typeof opts.settings==="object"&&"showGuessCounts" in opts.settings?opts.settings.showGuessCounts:undefined;
   if(counts!==undefined&&typeof counts!=="boolean")throw Error("剩余牌数设置无效");
   const room=create(edition);try{if(counts===false)room.change(d=>{d.showGuessCounts=false;});const seats=members.map(p=>room.claim(p.name));room.addBots(opts.addBots);return {code:room.code,seats};}catch(e){discard(room);throw e;}
  },
  join(code,name){const r=rooms.get(code);return r&&!r.file.state&&r.file.players.length<editions[r.edition].max?r.claim(name):null;},
  replaySettings(code){const r=rooms.get(code);return {edition:r?.edition,showGuessCounts:r?.file.showGuessCounts!==false};},
  syncHostSeat(code,id){const r=rooms.get(code);if(id&&r?.syncHost(id))publish(r);},
  prepareWaitingLeave(seat) {
    const room = rooms.get(seat.code);
    if (!room || room.file.state || room.me(seat.token)?.id !== seat.playerId) return;
    return this.preparePartyKick!(seat, false);
  },
  preparePartyKick(seat){
   const r=rooms.get(seat.code);if(!r)return {commit(){},rollback(){}};
   if(r.file.state)return {returnToLobby:true,commit(){expire(r);discard(r);},rollback(){}};
   const previous=structuredClone(r.file);
   r.change(d=>{d.players=d.players.filter(p=>p.id!==seat.playerId);if(d.hostId===seat.playerId)d.hostId=d.players[0]?.id??null;});
   return {commit(){expire(r,seat.playerId);publish(r);},rollback(){r.file=previous;r.save();}};
  },
  result(code){
   const g=rooms.get(code)?.file.state;if(!g||g.phase!=="finished"||!g.result)return null;
   const scores=g.seats.map(p=>p.favor),winners=new Set(g.result.winners);
   return {finished:true,ranking:scores.map((_,i)=>i).sort((a,b)=>Number(winners.has(b))-Number(winners.has(a))||scores[b]-scores[a]||a-b),
    points:scores.map((s,i)=>winners.has(i)?scores.length:Math.max(0,scores.length-scores.filter(x=>x>=s).length))};
  },
 };
}
