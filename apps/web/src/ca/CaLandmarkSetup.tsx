import { useRef, useState, type ReactNode } from "react";
import type { CaAction, CaPlayer, Tile } from "../../../../packages/shared/src/ca/types.ts";
import { fauna, lands, TileIcon, type Point } from "./ca-art.tsx";
import { border, CaMap, keyOf } from "./CaMap.tsx";
import { describeSeams, matchingSeams } from "./ca-experience.ts";
import type {PlacementEcho} from "./ca-placement-echo.ts";

type Props = {
  tiles: readonly Tile[]; player: CaPlayer; activeSeatId: string; firstSeatId: string; seats: number;
  mine: string | null; name: (id: string) => string; changeSeat: (id: string) => void;
  move: (action: CaAction) => Promise<boolean>; pending: boolean; online: boolean; onCue: () => void;
  offlineWait: string; controls?: ReactNode; feedback?:PlacementEcho|null; motion?:boolean; firstTip?: ReactNode; dismissFirstTip?: () => void; onGoals: () => void;
};
const terrain = (tile: Tile) => [...new Set(tile.edges)].map(h => lands[h]).join("、");

export function LandmarkSetup({tiles,player,activeSeatId,firstSeatId,seats,mine,name,changeSeat,move,pending,online,onCue,offlineWait,controls,firstTip,dismissFirstTip,onGoals,feedback,motion}: Props) {
  const [tileIndex, select] = useState<number | null>(null);
  const [loc, setLoc] = useState<Point>();
  const [rotation, rotate] = useState(0);
  const inFlight = useRef(false);
  const active = activeSeatId === mine;
  const own = player.seatId === mine;
  const can = active && online && !pending && !offlineWait;
  const tile = tileIndex === null ? undefined : tiles[tileIndex];
  const board = player.board;
  const choices = active && own && tile ? border(board) : [];
  const ghost = loc && tile && own && active ? { ...loc, tile, rotation, animal: null } : undefined;
  const joins = matchingSeams(board, ghost);
  const stage = active && own && tile ? "tile" : "watch";

  function pick(index: number) {
    if (!can || inFlight.current) return;
    dismissFirstTip?.(); select(index); setLoc(undefined); rotate(0);
    if (mine && !own) changeSeat(mine);
    onCue();
  }
  function tap(p: Point) {
    if (!can || !choices.some(c => keyOf(c) === keyOf(p)) || inFlight.current) return;
    setLoc(p); onCue();
  }
  async function submit() {
    if (!can || !own || tileIndex === null || !loc || inFlight.current) return;
    inFlight.current = true;
    try { await move({type:"setup-keystone",tileIndex,...loc,rotation}); }
    finally { inFlight.current = false; }
  }
  const status = offlineWait || (!active ? "等" + name(activeSeatId) + "先选一块地" :
    !own ? "回到自己的保护地即可试拼" : !tile ? "从下方选一块额外原生地" :
      !loc ? "点虚线空格试拼，可旋转" : describeSeams(joins));
  return <div className="ca-desk ca-landmark-setup" data-ca-stage={stage} data-ca-setup="true">
    <CaMap tabletop mineHead={own} onTwist={can&&ghost?()=>{rotate(n=>(n+1)%6);onCue()}:undefined} motion={motion} feedback={own?feedback:null} board={board} candidates={choices} tokenSpots={[]} ghost={ghost}
      stage={stage} showBoard={player.seatId} onPoint={tap} focusName={name(player.seatId)}
      label={board.length + " 块地"} seamSite={ghost && keyOf(ghost)} seams={joins}
      displaySeam="preview" note={ghost ? "确认后才算拼好" : firstTip ?? "这一步不占回合"}/>
    <aside className="ca-field">
      {controls}
      <div className="ca-field-head ca-setup-head">
        <div><small>开局准备 · {seats - tiles.length}/{seats}</small><h2>先拼原生地</h2></div>
        <button className="ca-smallbtn" type="button" onClick={onGoals}>计分卡</button>
      </div>
      <div className="ca-instruction ca-setup-status" aria-live="polite"><span>{active ? "轮到你" : "等伙伴"}</span><strong>{status}</strong></div>
      {!tile || !own || !active ? <>
        <div className="ca-setup-tiles" aria-label="待选的额外原生地">
          {tiles.map((item,i) => <button key={item.id} className="ca-setup-tile" type="button"
            data-ca-setup-tile={i} disabled={!can} onClick={()=>pick(i)}
            aria-label={`第 ${i+1} 块原生地：${terrain(item)}，可住${fauna[item.allows[0]]}`}>
            <TileIcon tile={item}/><b>{terrain(item)}</b><small>{fauna[item.allows[0]]}</small>
          </button>)}
        </div>
        <p className="ca-setup-guide">现在从末位倒着选；选完由{name(firstSeatId)}走第一回合。</p>
      </> : <>
        <div className="ca-setup-kept"><TileIcon tile={tile} rotation={rotation}/>
          <span><b>{terrain(tile)}</b><small>可住{fauna[tile.allows[0]]} · {rotation * 60}°</small></span>
          <small>现在不放动物</small>
        </div>
        <div className="ca-actions ca-setup-actions">
          <button type="button" disabled={!can} onClick={()=>{select(null);setLoc(undefined);rotate(0);onCue()}}>重选</button>
          <button type="button" disabled={!can} onClick={()=>{rotate(n=>(n+1)%6);onCue()}} aria-label={`顺时针旋转六十度，当前${rotation*60}度`}>↻ 旋转</button>
          <button type="button" className="ca-primary" data-ca-setup-submit="true" disabled={!loc||!can} onClick={()=>void submit()}>
            {pending ? "正在记录…" : loc ? "确认拼好" : "先选拼地位置"}
          </button>
        </div>
      </>}
    </aside>
  </div>;
}
