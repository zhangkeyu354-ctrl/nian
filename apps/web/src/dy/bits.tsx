import type { CSSProperties } from "react";
import { CRAB, HERMIT, isWild, kindOf, LION, nameOf, OCTO, poolOf, type Opts } from "../../../../packages/collect/src/data.ts";
import { proofs, type Way } from "../../../../packages/collect/src/engine.ts";

export const A = "/assets/dy/";
/** 五个座位五种颜色；两两一队时只用两种，同队同色 */
export const HUE = ["#e0644c", "#3d94cc", "#c85f8e", "#6aa34c", "#8a73d6"];
export const hue = (i: number, team = false) => ({ "--hue": HUE[team ? i % 2 : (i + 5) % 5] }) as CSSProperties;
export const Head = ({ k, className }: { k: number; className?: string }) => <img className={"dy-head " + (className ?? "")} src={`${A}k${k}.webp`} alt="" draggable={false}/>;
export const src = (c: number) => `${A}c${c}.webp`;
export const short = (name: string) => name.replace(/^电脑·/, "");

/** 一张牌，大小由 --w 决定 */
export function Card({ c, className, style, name }: { c: number; className?: string; style?: CSSProperties; name?: boolean }) {
  return <span className={"dy-card " + (className ?? "")} data-k={kindOf(c)} style={style} role="img" aria-label={nameOf(kindOf(c))}><img src={src(c)} alt="" draggable={false}/>{name && <b>{nameOf(kindOf(c))}</b>}</span>;
}
/** 半冠：两枚拼成一顶。full 是整冠 */
export function Crowns({ halves, full, spot }: { halves: number; full?: boolean; spot?: string }) {
  return <span className="dy-crowns" data-spot={spot} role="img" aria-label={full ? "整冠" : `半冠 ${halves} 枚`}>{full ? <i className="dy-crown" data-full/> : [0, 1].map(i => <i key={i} className="dy-crown" data-half={i ? "r" : "l"} data-has={halves > i || undefined}/>)}</span>;
}
export const WAY: Record<Way, string> = { four: "四连", lion: "狮子七种", octopus: "章鱼三对" };
export const wayText = (row: readonly number[]) => proofs(row).map(p => WAY[p.way]).join("、");

/** 再从两头添一张就能凑成。给别人标“差一张”，提醒大家该拦了 */
export function oneAway(row: readonly number[], o: Opts) { return row.length >= 3 && !proofs(row).length && poolOf(o).some(k => proofs([k * 8, ...row]).length || proofs([...row, k * 8]).length); }
/** 最多能圈出几对挨着的、各不相同的动物 */
export function pairsOf(row: readonly number[]) {
  const k = row.map(kindOf); let best = 0;
  const go = (i: number, used: number[]) => { best = Math.max(best, used.length); if (best >= 3 || i + 1 >= k.length) return; const a = k[i], b = k[i + 1]; if (a === b || isWild(a) || isWild(b)) for (const x of isWild(a) && isWild(b) ? [0, 1, CRAB, LION, 4, HERMIT, OCTO] : [isWild(a) ? b : a]) if (!used.includes(x)) go(i + 2, [...used, x]); go(i + 1, used); };
  go(0, []); return Math.min(3, best);
}
/** 狮子、章鱼这两条赢法走到哪一步了 */
export function track(row: readonly number[]) {
  const k = row.map(kindOf), out: string[] = [], wild = k.filter(isWild).length;
  if (k.includes(LION)) out.push(`狮子 ${Math.min(7, new Set(k.filter(x => !isWild(x))).size + wild)}/7 种`);
  if (k.includes(OCTO)) out.push(`章鱼 ${pairsOf(row)}/3 对`); return out;
}
