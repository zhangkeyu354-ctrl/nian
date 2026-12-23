/** 案件板：完整的六块板（专家在这里放标记、换板），以及手机上一直露着的线索条。 */
import { useEffect, useRef, useState } from "react";
import { stage } from "./parts.tsx";
import { TILE, type Board } from "./types.ts";

export const optionOf = (tile: string, i: number | undefined) => (i === undefined ? undefined : TILE.get(tile)?.options?.[i]);

/** 刚换上来的板、刚落下的标记，拿来播一次动画。第一次看到时不播 */
export function useFresh(board: Board | null) {
  const seen = useRef<{ round: number; tiles: Set<string>; marks: Set<string> } | null>(null), [fresh, setFresh] = useState<Set<string>>(new Set());
  const sig = board ? board.tiles.join() + JSON.stringify(board.markers) : "";
  useEffect(() => {
    if (!board) { seen.current = null; return; }
    const tiles = new Set(board.tiles), marks = new Set(Object.entries(board.markers).map((m) => m.join(":"))), old = seen.current;
    seen.current = { round: board.round, tiles, marks };
    if (!old) return;
    const f = new Set([...tiles].filter((t) => !old.tiles.has(t)).concat([...marks].filter((m) => !old.marks.has(m))));
    if (!f.size) return;
    setFresh(f); const t = setTimeout(() => setFresh(new Set()), 1400); return () => clearTimeout(t);
  }, [sig]);
  return fresh;
}

export function ClueStrip({ board, fresh, onOpen }: { board: Board; fresh: Set<string>; onOpen: () => void }) {
  return <button type="button" className="cs-strip" onClick={onOpen} aria-label="线索条，点开看完整的案件板">
    {board.tiles.map((id) => { const o = optionOf(id, board.markers[id]), t = TILE.get(id); return <span key={id} className={`cs-note ${t?.kind}${o ? "" : " empty"}${fresh.has(id) ? " new" : ""}${fresh.has(`${id}:${board.markers[id]}`) ? " hit" : ""}`}><small>{t?.title}</small><b>{o ?? "还没标"}</b></span>; })}
  </button>;
}

/** onOption 放标记（move 时是把已有标记挪到别的选项）；onTile 选要换掉的板，any 表示死因和地点也能换 */
export function FullBoard({ board, fresh, draft, onOption, move, onTile, any, targets = [] }: { board: Board; fresh: Set<string>; draft?: Record<string, number>; onOption?: (tile: string, i: number) => void; move?: boolean; onTile?: (tile: string) => void; any?: boolean; targets?: string[] }) {
  return <div className={"cs-board" + (onTile ? " swapping" : "")}>
    {board.tiles.map((id) => {
      const t = TILE.get(id)!, mark = board.markers[id], can = !!onOption && (mark !== undefined) === !!move, pickable = !!onTile && (any || t.kind === "scene");
      const body = <><h3>{t.title}</h3><div className="cs-opts">{t.options?.map((label, i) => {
        const cls = `cs-opt${mark === i ? " marked" : ""}${mark !== undefined && mark !== i ? " dim" : ""}${draft?.[id] === i ? " draft" : ""}`, pin = (mark === i || draft?.[id] === i) && <img className={"cs-pin" + (fresh.has(`${id}:${i}`) ? " hit" : "")} src={stage("marker")} alt="" draggable={false} />;
        return can && mark !== i ? <button type="button" key={i} className={cls} data-tile={id} data-option={i} aria-pressed={draft?.[id] === i} aria-label={`${t.title}：${label}`} onClick={() => onOption!(id, i)}>{pin}{label}</button> : <span key={i} className={cls}>{pin}{label}{mark === i && <span className="sr-only">（已标记）</span>}</span>;
      })}</div></>;
      const cls = `cs-tile ${t.kind}${fresh.has(id) ? " new" : ""}${targets.includes(id) ? " target" : ""}${can ? " open" : ""}${onTile && !pickable ? " locked" : ""}`;
      return pickable ? <button type="button" key={id} className={cls} data-swap={id} aria-pressed={targets.includes(id)} aria-label={`换掉${t.title}`} onClick={() => onTile!(id)}>{body}</button> : <section key={id} className={cls} aria-label={t.title}>{body}</section>;
    })}
  </div>;
}
