import type { CSSProperties } from "react";
import type { CaLastPlacement } from "../../../../packages/shared/src/ca-protocol.ts";
import type { CaView, Habitat } from "../../../../packages/shared/src/ca/types.ts";
import { corridorGroups } from "../../../../packages/shared/src/ca/landmark-scoring.ts";
import { fauna, lands } from "./ca-art.tsx";
import "./ca-landmark-trail.css";

export type LandmarkDraftPin = { seatId: string; cardId: string; q: number; r: number; rotation: number };
export type LandmarkBeats = { stamp: number; wildlife: number };
export type LandmarkFeedback = {
  receipt: CaLastPlacement;
  habitat: Habitat;
  corridor: Set<string>;
  motion: LandmarkBeats | null;
};
const key=(point:{q:number;r:number})=>point.q+","+point.r;

/** Only a matching current local intent and a real occupied map cell can create this story. */
export function confirmLandmarkFeedback(game:CaView,receipt:CaLastPlacement,pin:LandmarkDraftPin):LandmarkFeedback | undefined {
  if(receipt.seatId!==pin.seatId||receipt.position.q!==pin.q||receipt.position.r!==pin.r||receipt.rotation!==pin.rotation)return;
  const board=game.players.find(p=>p.seatId===pin.seatId)?.board;
  const landed=board?.find(c=>key(c)===key(receipt.position)&&c.tile.id===receipt.tileId);
  if(!board||landed?.landmark?.id!==pin.cardId)return;
  const at=receipt.wildlifeAt;
  if(at&&!board.some(c=>key(c)===key(at)&&c.animal===receipt.animal))return;
  const habitat=landed.landmark.habitat;
  const component=corridorGroups(board,habitat).find(cells=>cells.includes(landed));
  if(!component||component.length<5)return;
  return {receipt,habitat,corridor:new Set(component.map(key)),motion:null};
}

export function LandmarkTrail({story}:{story:LandmarkFeedback}){
  const land=lands[story.habitat], animal=fauna[story.receipt.animal];
  const wildlife=animal+(story.receipt.wildlifeAt?"入住":"放归");
  const count=story.corridor.size;
  const intro=land+"连成 "+count+" 块";
  const style=story.motion?{"--ca-stamp-after":story.motion.stamp+"ms","--ca-wildlife-after":story.motion.wildlife+"ms"} as CSSProperties:undefined;
  return <span className="ca-landmark-trail" data-ca-landmark-trail={story.receipt.turn}
    data-animated={story.motion?true:undefined} style={style}
    aria-label={intro+"，建成"+land+"地标，"+wildlife+(story.receipt.earnedNature?"，收获一枚松果":"")}>
    <span data-ca-beat="corridor">{intro}</span>
    <span data-ca-beat="stamp">建成地标</span>
    <span data-ca-beat="wildlife" data-release-anchor={story.receipt.wildlifeAt?undefined:""}>
      {wildlife}{story.receipt.earnedNature?" · 松果+1":""}
    </span>
  </span>;
}
