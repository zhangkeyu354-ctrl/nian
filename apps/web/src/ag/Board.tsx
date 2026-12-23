import type { CSSProperties } from "react";
import type { AgSnapshot, AgView, Space } from "../../../../packages/agricola/src/protocol.ts";
import { Bit, Card, Piece, Pile, tint } from "./parts.tsx";
import { millOn } from "./water.ts";
import { cardIdIn, goodsOf, spaceBrief, spaceName } from "./words.ts";

/** spaces.webp 里的次序，scripts/ag-stage/convert.py 会打印。 */
const SCENES = "cattle-market clay-pit copse cultivation day-laborer eastern-quarry farm-expansion farm-redevelopment farmland fencing fishing forest grain-seeds grain-utilization grove hollow horse-market house-redevelopment infirmary lessons major-improvement market meeting-place pig-market reed-bank resource-market sheep-market side-job traveling-players urgent-wish-children vegetable-seeds water-fruit water-irrigation water-seeds water-trench western-quarry winter-evening wish-children".split(" "), ACROSS = 7;
const SAME: Record<string, string> = { "team-market": "traveling-players", "animal-market-56": "sheep-market", "house-building-56": "farm-expansion", "modest-wish-children-56": "wish-children", "riverbank-forest-56": "grove", "farm-supplies-6": "grain-seeds", "corral-6": "horse-market", "improvement-6": "major-improvement", "resource-trade-6": "resource-market", "moor-resource-market-12": "resource-market", "moor-infirmary": "infirmary", "season-spring-animal-and-fruit": "sheep-market", "season-summer-farmers-market": "market", "season-autumn-thanksgiving": "market", "season-winter-romantic-evening": "winter-evening" };
export function picture(id: string) { const name = [SAME[id], id, id.replace(/-(4|56|6|3|56-.*)$/, "")].find(x => x && SCENES.includes(x)) ?? "major-improvement", n = SCENES.indexOf(name), rows = Math.ceil(SCENES.length / ACROSS); return { background: `${n % ACROSS / (ACROSS - 1) * 100}% ${Math.floor(n / ACROSS) / (rows - 1) * 100}% / ${ACROSS * 100}% auto url("/assets/agricola/stage/spaces.webp")` } as CSSProperties; }
export const HARVESTS = [4, 7, 9, 11, 13, 14];
export const stageOf = (round: number) => HARVESTS.findIndex(h => round <= h) + 1;

/** 一格行动：小场景、名字、堆着的货、站着的人。 */
function SpaceTile({ s, view, open, picked, onPick }: { s: Space; view: AgView; open: boolean; picked: boolean; onPick: (id: string) => void }) {
  const card = cardIdIn(s.id), who = (id: string) => view.players.find(p => p.id === id)?.color as string | undefined, goods = Object.keys(s.resources).length ? s.resources : goodsOf(s.id, view), mill = millOn(view, s.id), brief = spaceBrief(s.id, view), cider = open && s.takenBy.length > 0 && !!view.water, blocked = !!(s.blockedBy as unknown[] | undefined)?.length;
  return <button type="button" className="ag-space" data-space={s.id} data-open={open || undefined} data-picked={picked || undefined} data-taken={s.takenBy.length > 0 || undefined} data-blocked={blocked || undefined} data-new={s.opened === view.round || undefined} onClick={() => onPick(s.id)} aria-pressed={picked}
    aria-label={`${spaceName(s.id)}${s.takenBy.length ? "，" + s.takenBy.map(t => view.players.find(p => p.id === t.playerId)?.name).join("、") + "在这里" : open ? "，可以去" : ""}${cider ? "，可以花 1 苹果酒挤进去" : ""}`}>
    <i className="ag-scene" style={picture(s.id)}/>{card && <i className="ag-space-card"/>}
    <span className="ag-space-name">{spaceName(s.id)}</span>
    <span className="ag-space-goods">{goods ? <Pile of={goods} size={21} many={2}/> : brief ? <small>{brief}</small> : null}</span>
    {mill && <i className="ag-mill-flag" style={tint(who(mill.owner!))}><Bit k="mill" size={18}/></i>}{cider && <i className="ag-cider"><Bit k="cider" size={24}/></i>}
    {s.takenBy.length > 0 && <span className="ag-space-people">{s.takenBy.map((t, i) => <Piece key={i} k="farmer" color={who(t.playerId)} size={40}/>)}</span>}
  </button>;
}

/** 固定格在前，十四张回合牌按翻开的先后在后。没翻开的扣着，位置从头到尾不变，一屏排完。 */
export function Board({ snap, picked, onPick }: { snap: AgSnapshot; picked: string | null; onPick: (id: string) => void }) {
  const view = snap.view!, open = new Set(view.open), list = view.spaces.filter(s => !view.bare || !s.id.startsWith("lessons")), fixed = list.filter(s => !s.opened), late = Array.from({ length: 14 }, (_, i) => list.filter(s => s.opened === i + 1)), n = fixed.length + late.reduce((a, x) => a + Math.max(1, x.length), 0), cols = n <= 30 ? 5 : 6;
  const tile = (s: Space) => <SpaceTile key={s.id} s={s} view={view} open={open.has(s.id)} picked={picked === s.id} onPick={onPick}/>;
  return <div className="ag-board" role="list" aria-label="行动格" style={{ "--cols": cols, "--rows": Math.ceil(n / cols), "--wide": n <= 24 ? 6 : 7, "--deep": Math.ceil(n / (n <= 24 ? 6 : 7)) } as CSSProperties}>
    {fixed.map(tile)}
    {late.map((x, i) => x.length ? x.map(tile) : <span key={i} className="ag-space future" data-harvest={HARVESTS.includes(i + 1) || undefined} aria-hidden="true"><b>{i + 1}</b>{HARVESTS.includes(i + 1) && <Bit k="harvest" size={20}/>}</span>)}
  </div>;
}
/** 十四轮的进度，收获的那几轮画麦捆。 */
export function Rounds({ view }: { view: AgView }) {
  const next = HARVESTS.find(h => h >= view.round) ?? 14;
  return <div className="ag-rounds" role="img" aria-label={`第 ${view.round} 轮，${next === view.round ? "这一轮结束后收获" : "再过 " + (next - view.round) + " 轮收获"}`}>
    {Array.from({ length: 14 }, (_, i) => <i key={i} data-past={i + 1 < view.round || undefined} data-now={i + 1 === view.round || undefined} data-harvest={HARVESTS.includes(i + 1) || undefined}>{i + 1 === view.round ? view.round : ""}</i>)}
  </div>;
}
export { Card };
