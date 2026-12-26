import { memo, type CSSProperties } from "react";
import { DECKS, FRUIT_NAME, type Card, type Mode } from "../../../../packages/halli-galli/src/data.ts";
import { ANIMAL, COLOR, HUE, PLAYS } from "./words.ts";

export const A = "/assets/hg/";
/** 1 到 5 个水果各摆在哪里、多大，都是牌面的百分比 */
const PIP: Record<number, [number, number, number][]> = { 1: [[50, 50, 80]], 2: [[32, 28, 58], [68, 72, 58]], 3: [[28, 22, 49], [50, 50, 49], [72, 78, 49]], 4: [[27, 27, 49], [73, 27, 49], [27, 73, 49], [73, 73, 49]], 5: [[25, 22, 44], [75, 22, 44], [50, 50, 44], [25, 78, 44], [75, 78, 44]] };
/** 极限：同样的水果在每张牌上摆法不一样，考眼力 */
const MIX: Record<number, [number, number, number][][]> = { 1: [[[50, 50, 80]]], 2: [[[32, 28, 58], [68, 72, 58]], [[68, 28, 58], [32, 72, 58]]], 3: [[[30, 24, 52], [70, 40, 52], [38, 76, 52]], [[70, 24, 52], [30, 42, 52], [62, 76, 52]], [[50, 21, 50], [28, 70, 50], [72, 70, 50]], [[28, 30, 50], [72, 30, 50], [50, 77, 50]]] };
const tilt = (i: number, k: number) => ((i * 37 + k * 13) % 17) - 8;
/** 一张牌上摆哪些图：名字、左、上、宽、歪几度 */
export function pictures(mode: Mode, id: number): [string, number, number, number, number][] {
  const c = DECKS[mode][id];
  switch (c.kind) {
    case "count": return PIP[c.n].map(([x, y, w], i) => [c.fruit, x, y, w, tilt(i, c.n)]);
    case "mix": { const n = c.fruits.length, spots = MIX[n][(id * 7 + 3) % MIX[n].length], turn = id % n; return spots.map(([x, y, w], i) => [c.fruits[(i + turn) % n], x, y, w, tilt(i, id)]); }
    case "clown": return [[`clown${c.color}${c.happy ? "h" : "s"}`, 50, 50, 96, 0]];
    case "animal": return [[c.animal, 50, 50, 96, 0]];
    case "band": return [[`${c.fruit}-${c.hue}-${c.instrument}`, 50, 50, 98, 0]];
    case "singer": return [["singer", 50, 50, 98, 0]];
  }
}
export function cardName(c: Card): string {
  switch (c.kind) { case "count": return `${c.n} 个${FRUIT_NAME[c.fruit]}`; case "clown": return `${COLOR[c.color]}${c.happy ? "笑" : "哭"}脸小丑`; case "mix": return c.fruits.map(f => FRUIT_NAME[f]).join("、"); case "animal": return ANIMAL[c.animal]; case "band": return `${HUE[c.hue]}${FRUIT_NAME[c.fruit]}拿${PLAYS[c.instrument]}`; case "singer": return "唱歌的李子"; }
}
/** 这种玩法会用到的图，进房后先取下来 */
export const images = (mode: Mode) => [...new Set(DECKS[mode].flatMap((_, i) => pictures(mode, i).map(p => `${A}${p[0]}.webp`)))];

/** 一张翻开的牌。count 给出从几开始数，就在水果上依次弹出数字 */
export const Face = memo(function Face({ mode, id, count, fresh, tag }: { mode: Mode; id: number; count?: number; /** 刚翻出来，要演翻牌 */ fresh?: boolean; tag?: string }) {
  const pics = pictures(mode, id);
  return <div className="hg-card" data-fresh={fresh || undefined} style={{ "--lean": `${((id * 29) % 33 - 16) / 15}deg` } as CSSProperties} role="img" aria-label={cardName(DECKS[mode][id])}><div className="hg-f">{pics.map(([n, x, y, w, r], i) => <img key={i} src={`${A}${n}.webp`} alt="" draggable={false} style={{ left: x + "%", top: y + "%", width: w + "%", rotate: r + "deg" }}/>)}
    {count !== undefined && pics.map(([, x, y], i) => <b key={i} className="hg-num" style={{ left: x + "%", top: y + "%", "--i": count + i } as CSSProperties}>{count + i + 1}</b>)}{tag && <em className="hg-tag">{tag}</em>}</div><div className="hg-b"/></div>;
});
export const Back = ({ className = "" }: { className?: string }) => <div className={"hg-back " + className}/>;
