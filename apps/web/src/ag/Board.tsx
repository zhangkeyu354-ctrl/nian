import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { AgSnapshot, AgView, Space } from "../../../../packages/agricola/src/protocol.ts";
import { Bit, Card, Piece, Pile, tint } from "./parts.tsx";
import { millOn } from "./water.ts";
import { cardIdIn, goodsOf, spaceBrief, spaceName, spaceText } from "./words.ts";

/** spaces.webp 里的次序，scripts/ag-stage/convert.py 会打印。 */
const SCENES = "cattle-market clay-pit copse cultivation day-laborer eastern-quarry farm-expansion farm-redevelopment farmland fencing fishing forest grain-seeds grain-utilization grove hollow horse-market house-redevelopment infirmary lessons major-improvement market meeting-place pig-market reed-bank resource-market sheep-market side-job traveling-players urgent-wish-children vegetable-seeds water-fruit water-irrigation water-seeds water-trench western-quarry winter-evening wish-children".split(" "), ACROSS = 7;
const SAME: Record<string, string> = { "team-market": "traveling-players", "animal-market-56": "sheep-market", "house-building-56": "farm-expansion", "modest-wish-children-56": "wish-children", "riverbank-forest-56": "grove", "farm-supplies-6": "grain-seeds", "corral-6": "horse-market", "improvement-6": "major-improvement", "resource-trade-6": "resource-market", "moor-resource-market-12": "resource-market", "moor-infirmary": "infirmary", "season-spring-animal-and-fruit": "sheep-market", "season-summer-farmers-market": "market", "season-autumn-thanksgiving": "market", "season-winter-romantic-evening": "winter-evening" };
export function picture(id: string) { const name = [SAME[id], id, id.replace(/-(4|56|6|3|56-.*)$/, "")].find(x => x && SCENES.includes(x)) ?? "major-improvement", n = SCENES.indexOf(name), rows = Math.ceil(SCENES.length / ACROSS); return { background: `${n % ACROSS / (ACROSS - 1) * 100}% ${Math.floor(n / ACROSS) / (rows - 1) * 100}% / ${ACROSS * 100}% auto url("/assets/agricola/stage/spaces.webp")` } as CSSProperties; }
export const HARVESTS = [4, 7, 9, 11, 13, 14];
export const stageOf = (round: number) => HARVESTS.findIndex(h => round <= h) + 1;

/** 一格行动：小场景、名字、堆着的货、站着的人。 */
function SpaceTile({ s, n, view, open, picked, onPick }: { s: Space; n: number; view: AgView; open: boolean; picked: boolean; onPick: (id: string) => void }) {
  const card = cardIdIn(s.id), who = (id: string) => view.players.find(p => p.id === id)?.color as string | undefined, goods = Object.keys(s.resources).length ? s.resources : goodsOf(s.id, view), mill = millOn(view, s.id), brief = spaceBrief(s.id, view), cider = open && s.takenBy.length > 0 && !!view.water, blocked = !!(s.blockedBy as unknown[] | undefined)?.length, step = refill(s.id, view), rich = step > 0 && Math.max(0, ...Object.values(s.resources).map(x => x ?? 0)) >= step * 3;
  return <button type="button" className="ag-space" data-space={s.id} data-open={open || undefined} data-picked={picked || undefined} data-taken={s.takenBy.length > 0 || undefined} data-blocked={blocked || undefined} data-new={s.opened === view.round || undefined} data-rich={rich || undefined} style={{ "--n": n } as CSSProperties} onClick={() => onPick(s.id)} aria-pressed={picked}
    aria-label={`${spaceName(s.id)}${s.takenBy.length ? "，" + s.takenBy.map(t => view.players.find(p => p.id === t.playerId)?.name).join("、") + "在这里" : open ? "，可以去" : ""}${cider ? "，可以花 1 苹果酒挤进去" : ""}`}>
    <i className="ag-scene" style={picture(s.id)}/>{card && <i className="ag-space-card"/>}
    <span className="ag-space-name">{spaceName(s.id)}</span>
    <span className="ag-space-goods">{goods ? <Pile of={goods} size={21} many={2}/> : brief ? <small>{brief}</small> : null}</span>
    {mill && <i className="ag-mill-flag" style={tint(who(mill.owner!))}><Bit k="mill" size={18}/></i>}{cider && <i className="ag-cider"><Bit k="cider" size={24}/></i>}
    {s.takenBy.length > 0 && <span className="ag-space-people">{s.takenBy.map((t, i) => <Piece key={i} k="farmer" color={who(t.playerId)} size={40}/>)}</span>}
  </button>;
}

/** 每轮往这一格补多少，从说明里的「每轮补 N」读出来。 */
const refill = (id: string, v: AgView) => +(/每轮补 (\d+)/.exec(spaceText(id, v))?.[1] ?? 0);
const GAP = 5;
/** 给 n 个格子排行列：在现有的地方里让格子尽量大，名字又放得下。 */
export function fit(n: number, w: number, h: number) {
  let best = { cols: 5, rows: Math.ceil(n / 5), size: 0 };
  for (let cols = 3; cols <= 8; cols++) { const rows = Math.ceil(n / cols), x = (w - GAP * (cols - 1)) / cols, y = (h - GAP * (rows - 1)) / rows, size = x < 62 ? 0 : Math.min(x, y * 1.12); if (size > best.size) best = { cols, rows, size }; }
  return best;
}
/** 固定格在前，回合牌按翻开的先后在后，最后扣着下一轮要翻的那张。没翻开的不占地方，格子就能大一些。 */
export function Board({ snap, picked, onPick }: { snap: AgSnapshot; picked: string | null; onPick: (id: string) => void }) {
  const view = snap.view!, open = new Set(view.open), list = view.spaces.filter(s => !view.bare || !s.id.startsWith("lessons")), tiles = [...list.filter(s => !s.opened), ...list.filter(s => s.opened).sort((a, b) => a.opened - b.opened)], n = tiles.length;
  const ref = useRef<HTMLDivElement>(null), [room, setRoom] = useState({ w: 378, h: 400 });
  useLayoutEffect(() => {
    const el = ref.current!, read = () => { const s = getComputedStyle(el), w = el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight), h = el.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom); setRoom(o => Math.abs(o.w - w) < 2 && Math.abs(o.h - h) < 2 ? o : { w, h }); };
    read(); const eye = new ResizeObserver(read); eye.observe(el); return () => eye.disconnect();
  }, []);
  // 扣着的那张只补最后一排的空位，不为它多开一排
  const { cols, rows } = fit(n, room.w, room.h), next = view.round < 14 && n % cols ? view.round + 1 : 0;
  return <div className="ag-board" ref={ref} role="list" aria-label="行动格" style={{ "--cols": cols, "--rows": rows, "--tall": Math.round(room.w / cols * 1.1) + "px" } as CSSProperties}>
    {tiles.map((s, i) => <SpaceTile key={s.id} s={s} n={i} view={view} open={open.has(s.id)} picked={picked === s.id} onPick={onPick}/>)}
    {next > 0 && <span className="ag-space future" data-harvest={HARVESTS.includes(next) || undefined} aria-label={`下一张行动牌，第 ${next} 轮翻开`}><b>第 {next} 轮</b><small>翻开</small></span>}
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
