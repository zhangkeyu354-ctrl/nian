import { useMemo } from "react";
import { makeBoard, type Hex } from "../../../../packages/catan/src/board.ts";
import { makeSea, MAP_IDS, SCENE, type MapId } from "../../../../packages/catan/src/sea.ts";
import { Icon, Sheet } from "./parts.tsx";
import { STORY } from "./words.ts";
const TONE: Record<string, string> = { W: "#2f7a43", H: "#bf5a30", P: "#93c14a", F: "#e8b235", M: "#8290a3", D: "#e2cb95", S: "", G: "#ffd84f", X: "#e3ebf6" };
/** 固定的随机数：同一个剧本的小图每次都一样 */
const dice = (seed: number) => (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 2147483648 * n); };
/** 剧本的小地图：照着真的地图画，不是示意 */
export function MapPic({ id, n }: { id: MapId; n: number }) {
  const hexes = useMemo(() => { const k = Math.max(3, n), r = dice(7); if (id === "base") return makeBoard(k > 4 ? "big" : "small", false, r).hexes as Hex[]; return makeSea(id, k, false, r).board.hexes; }, [id, n > 4 ? 6 : n]);
  const R = 10, W = R * Math.sqrt(3) / 2, pos = (h: Hex) => [h.x * W, h.y * R * 1.5 * .84], xs = hexes.map(h => pos(h)[0]), ys = hexes.map(h => pos(h)[1]), x0 = Math.min(...xs) - W - 3, y0 = Math.min(...ys) - R - 3, w = Math.max(...xs) + W + 3 - x0, h = Math.max(...ys) + R + 5 - y0, poly = (cx: number, cy: number, r: number) => Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 6 + i * Math.PI / 3; return `${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r * .84).toFixed(1)}`; }).join(" "), land = hexes.filter(q => q.t !== "S");
  return <svg className="ct-mini" viewBox={`${x0} ${y0} ${w} ${h}`} aria-hidden="true">{land.map((q, i) => <polygon key={"f" + i} points={poly(...pos(q) as [number, number], R * 1.24)} fill="#7fd0cf" opacity=".5"/>)}{land.map((q, i) => { const [a, b] = pos(q); return <polygon key={"s" + i} points={poly(a, b + 2.4, R * 1.02)} fill={q.t === "X" ? "#a9b8cd" : "#8a6a3c"}/>; })}{land.map((q, i) => <polygon key={i} points={poly(...pos(q) as [number, number], R * .97)} fill={TONE[q.t]}/>)}{land.filter(q => q.t === "X").map((q, i) => { const [a, b] = pos(q); return <text key={"x" + i} x={a} y={b + 3.6} textAnchor="middle" fontSize="11" fontWeight="800" fill="#7f92ad">?</text>; })}</svg>;
}
export function ScenePick({ on, n, set, close }: { on: MapId; n: number; set: (m: MapId) => void; close: () => void }) {
  return <Sheet title="选剧本" close={close} wide><p className="ct-hint">第一次玩先选卡坦岛。后面九个是航海家：能造船出海，还有金矿和海盗船。</p><div className="ct-scenes">{MAP_IDS.map(k => <button type="button" key={k} data-testid={"ct-map-" + k} aria-pressed={on === k} onClick={() => set(k)}><MapPic id={k} n={n}/><span><b>{SCENE[k].name}</b><em>{SCENE[k].goal} 分</em></span><small>{STORY[k].blurb}</small></button>)}</div></Sheet>;
}
/** 候场里显示现在选的剧本 */
export const SceneCard = ({ id, n, off, open }: { id: MapId; n: number; off: boolean; open: () => void }) => <button type="button" className="ct-scene-card" data-testid="ct-scene" disabled={off} onClick={open}><MapPic id={id} n={n}/><span><b>{SCENE[id].name}</b><small>{STORY[id].blurb}</small></span>{!off && <i>换<Icon k="back"/></i>}</button>;
