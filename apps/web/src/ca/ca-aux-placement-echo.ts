import type { CaAck, CaRoomView } from "../../../../packages/shared/src/ca-protocol.ts";
import type { Animal, CaAction, CaView, Cell, Point } from "../../../../packages/shared/src/ca/types.ts";
import { placementEcho } from "./ca-placement-echo.ts";

type AuxRoom = Pick<CaRoomView,"code"|"match"|"version"|"phase"|"me"|"seats"|"info">;
type AuxAck = {ok:CaAck["ok"];snapshot?:AuxRoom};
type Pending = {
 code:string; match:number; version:number; seatId:string; before:Cell[];
 kind:"quick-place"|"setup-keystone"; position:Point; rotation:number;
 tileId:string; wildlifeAt:Point|null; animal?:Animal;
};

export function captureAuxPlacement(room:AuxRoom,focus:string,input:CaAction):Pending|null {
 if(room.phase!=="playing"||!room.info||(input.type!=="quick-place"&&input.type!=="setup-keystone"))return null;
 const seat=room.seats[room.me], player=room.info.players.find(p=>p.seatId===seat?.id);
 if(!seat||seat.bot||seat.managed||seat.id!==focus||!player)return null;
 const position={q:input.q,r:input.r};
 if(player.board.some(c=>c.q===position.q&&c.r===position.r))return null;
 const common={code:room.code,match:room.match,version:room.version,seatId:seat.id,before:player.board,position,rotation:input.rotation};
 if(input.type==="setup-keystone"){
  const tile=room.info.activeSeatId===seat.id?room.info.landmarks?.setupTiles?.[input.tileIndex]:undefined;
  return tile?{...common,kind:input.type,tileId:tile.id,wildlifeAt:null}:null;
 }
 const supply=room.info.quick?.seats.find(p=>p.seatId===seat.id), ticket=supply?.window.ticket;
 if(!ticket||ticket.afterMarket!==input.ticket.afterMarket||ticket.revision!==input.ticket.revision)return null;
 const pair=supply?.pairs.find(p=>p.tile.id===input.pairId);
 return pair?{...common,kind:input.type,tileId:pair.tile.id,animal:pair.animal,wildlifeAt:input.wildlifeAt}:null;
}

/** Setup map remounts after every reserve tile is taken; only the map at the
 * precise ACK's setup stage may display this effect. Keep final setup ACKs
 * in the main table's stage so the player who placed that tile still sees it. */
export function auxPlacementStage(view:Pick<CaView,"landmarks"|"activeSeatId">|null|undefined):string {
 const waiting=view?.landmarks?.setupTiles;
 return waiting?JSON.stringify([view.activeSeatId,waiting.map(tile=>tile.id)]):"market";
}

/** A local accepted command, never the last public market receipt or a reconnect projection. */
export function confirmAuxPlacement(intent:Pending,ack:AuxAck){
 const next=ack.snapshot;
 if(!ack.ok||!next||next.code!==intent.code||next.match!==intent.match||next.version<=intent.version
   ||next.phase!=="playing"||!next.info)return null;
 const seat=next.seats[next.me], player=next.info.players.find(p=>p.seatId===intent.seatId);
 if(seat?.id!==intent.seatId||seat.managed||seat.bot||!player)return null;
 if(intent.kind==="setup-keystone"){
  if(!next.info.landmarks||next.info.landmarks.setupTiles?.some(t=>t.id===intent.tileId))return null;
 }else{
  const supply=next.info.quick?.seats.find(p=>p.seatId===intent.seatId);
  if(!supply||supply.pairs.some(p=>p.tile.id===intent.tileId))return null;
 }
 return placementEcho(intent.before,player.board,{...intent,turn:next.version},next.info);
}
