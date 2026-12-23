import type { CSSProperties } from "react";
import type { AgSnapshot, AgView, Space } from "../../../../packages/agricola/src/protocol.ts";
import { Bit, Card, Piece, Pile, tint } from "./parts.tsx";
import { millOn } from "./water.ts";
import { cardIdIn, goodsOf, spaceBrief, spaceName } from "./words.ts";

const ORDER = ["farm-expansion", "meeting-place", "grain-seeds", "farmland", "lessons", "day-laborer", "forest", "clay-pit", "reed-bank", "fishing", "copse", "grove", "resource-market", "hollow", "lessons-4", "traveling-players", "fencing", "sheep-market", "grain-utilization", "major-improvement", "western-quarry", "pig-market", "vegetable-seeds", "eastern-quarry", "cattle-market", "wish-children", "urgent-wish-children", "cultivation", "house-redevelopment", "farm-redevelopment"];
const SAME: Record<string, string> = { "team-market": "traveling-players", "lessons-3": "lessons-4", "lessons-56-2f": "lessons-4", "lessons-56-variable": "lessons-4", "animal-market-56": "sheep-market", "house-building-56": "farm-expansion", "modest-wish-children-56": "wish-children", "riverbank-forest-56": "grove", "farm-supplies-6": "farmland", "corral-6": "cattle-market", "side-job-6": "day-laborer", "improvement-6": "major-improvement", "resource-trade-6": "resource-market", "moor-resource-market-12": "resource-market", "moor-infirmary": "day-laborer", "season-spring-animal-and-fruit": "sheep-market", "season-summer-farmers-market": "grain-utilization", "season-autumn-thanksgiving": "vegetable-seeds", "season-winter-romantic-evening": "urgent-wish-children" };
const WATER = ["side-job", "water-irrigation", "water-seeds", "water-fruit", "water-trench"];
export function picture(id: string) { const w = WATER.indexOf(id); if (w >= 0) return { background: `${w * 25}% 0 / 500% 100% url("/assets/agricola/water-spaces.webp")` } as CSSProperties; const n = ORDER.indexOf(ORDER.includes(id) ? id : SAME[id] ?? id.replace(/-(4|56|6|3)$/, "")); return { "--sx": n < 0 ? 0 : n % 6, "--sy": n < 0 ? 0 : Math.floor(n / 6) } as CSSProperties; }
export const HARVESTS = [4, 7, 9, 11, 13, 14];
export const stageOf = (round: number) => HARVESTS.findIndex(h => round <= h) + 1;

/** 一格行动：画、名字、堆着的货、站着的人。 */
function SpaceTile({ s, view, open, picked, onPick }: { s: Space; view: AgView; open: boolean; picked: boolean; onPick: (id: string) => void }) {
  const card = cardIdIn(s.id), who = (id: string) => view.players.find(p => p.id === id)?.color as string | undefined, goods = Object.keys(s.resources).length ? s.resources : goodsOf(s.id, view), mill = millOn(view, s.id), brief = spaceBrief(s.id, view), cider = open && s.takenBy.length > 0 && !!view.water, blocked = !!(s.blockedBy as unknown[] | undefined)?.length;
  return <button type="button" className="ag-space" data-space={s.id} data-open={open || undefined} data-picked={picked || undefined} data-taken={s.takenBy.length > 0 || undefined} data-blocked={blocked || undefined} data-late={s.opened > 0 || undefined} style={picture(s.id)} onClick={() => onPick(s.id)} aria-pressed={picked}
    aria-label={`${spaceName(s.id)}${s.takenBy.length ? "，" + s.takenBy.map(t => view.players.find(p => p.id === t.playerId)?.name).join("、") + "在这里" : open ? "，可以去" : ""}${cider ? "，可以花 1 苹果酒挤进去" : ""}`}>
    <span className="ag-space-name">{spaceName(s.id)}</span>
    {card && <i className="ag-space-card"/>}
    <span className="ag-space-goods">{goods ? <Pile of={goods} size={22} many={3}/> : null}{brief && <small>{brief}</small>}</span>
    {mill && <i className="ag-mill-flag" style={tint(who(mill.owner!))}><Bit k="mill" size={18}/></i>}{cider && <i className="ag-cider"><Bit k="cider" size={24}/></i>}
    {s.takenBy.length > 0 && <span className="ag-space-people">{s.takenBy.map((t, i) => <Piece key={i} k="farmer" color={who(t.playerId)} size={27}/>)}</span>}
  </button>;
}

export function Board({ snap, picked, onPick }: { snap: AgSnapshot; picked: string | null; onPick: (id: string) => void }) {
  const view = snap.view!, open = new Set(view.open), list = view.spaces.filter(s => !view.bare || !s.id.startsWith("lessons")).sort((a, b) => a.opened - b.opened);
  // 固定格在前，回合牌按翻开的先后排在后面，最新的那张最显眼
  return <div className="ag-board" role="list" aria-label="行动格">
    {list.map(s => <SpaceTile key={s.id} s={s} view={view} open={open.has(s.id)} picked={picked === s.id} onPick={onPick}/>)}
    {Array.from({ length: Math.min(4, 14 - view.round) }, (_, i) => { const r = view.round + 1 + i; return <span key={r} className="ag-space future" aria-hidden="true"><b>第 {r} 轮</b><small>第 {stageOf(r)} 阶段{HARVESTS.includes(r) ? "，收获" : ""}</small></span>; })}
  </div>;
}
/** 十四轮的进度，收获的那几轮画丰收角。 */
export function Rounds({ view }: { view: AgView }) {
  const next = HARVESTS.find(h => h >= view.round) ?? 14;
  return <div className="ag-rounds" role="img" aria-label={`第 ${view.round} 轮，${next === view.round ? "这一轮结束后收获" : "再过 " + (next - view.round) + " 轮收获"}`}>
    {Array.from({ length: 14 }, (_, i) => <i key={i} data-past={i + 1 < view.round || undefined} data-now={i + 1 === view.round || undefined} data-harvest={HARVESTS.includes(i + 1) || undefined}>{i + 1 === view.round ? view.round : ""}</i>)}
  </div>;
}
export { Card };
