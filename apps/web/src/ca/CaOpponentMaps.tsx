import type { CaPlayer } from "../../../../packages/shared/src/ca/types.ts";
import { CaBoardMiniature } from "./CaBoardMiniature.tsx";
import "./ca-field-journal.css";

type Props = {
  players:readonly CaPlayer[]; mine:string|null; viewSeat:string;
  name:(id:string)=>string; onView:(id:string)=>void;
};
export function CaOpponentMaps({players,mine,viewSeat,name,onView}:Props) {
  const opponents=players.filter(p=>p.seatId!==mine);
  if (!opponents.length) return null;
  return <section className="ca-opponent-maps" aria-label="伙伴的保护地">
    <header><h2>伙伴地图</h2><small>点开查看</small></header>
    <div className="ca-opponent-thumbs" data-dense={opponents.length>=3||undefined}>
      {opponents.map(p=><button className="ca-opponent-thumb" type="button" key={p.seatId} data-ca-opponent-map={p.seatId}
        aria-label={"查看"+name(p.seatId)+"的保护地"} aria-pressed={viewSeat===p.seatId} onClick={()=>onView(p.seatId)}>
        <CaBoardMiniature board={p.board}/>
        <span title={name(p.seatId)}>{name(p.seatId)}</span>
      </button>)}
    </div>
  </section>;
}
