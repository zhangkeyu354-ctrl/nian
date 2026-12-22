/** 花砖：每块都是三维建模、打光渲染出来的实物图（厚度、倒角、釉面反光），影子单独一层，抬起时影子会拉开。 */
import React from "react";
export type Sheet = "base" | "pav" | "duel" | "sin" | "gar";
export interface Sprite { s: Sheet; i: number; sh: number }
/** cols × rows：图集里的格数 */
export const GRID: Record<Sheet, [number, number]> = { base: [6, 4], pav: [6, 4], duel: [4, 2], sin: [4, 2], gar: [8, 5] };
/** 图幅是砖宽的几倍；砖面中心比图心高多少（和 az-settings.css 里的 --fr、--off 一致） */
export const METRIC: Record<Sheet, { fr: number; off: number }> = { base: { fr: 1.25, off: .084 }, pav: { fr: 2, off: .084 }, duel: { fr: 1.25, off: .07 }, sin: { fr: 1.25, off: .058 }, gar: { fr: 1.4, off: .065 } };
const spot = (s: Sheet, i: number) => { const [c, r] = GRID[s]; return `${(i % c) / (c - 1) * 100}% ${Math.floor(i / c) / (r - 1) * 100}%`; };
export const spriteStyle = (t: Sprite) => ({ "--b": spot(t.s, t.i), "--h": spot(t.s, t.sh) }) as React.CSSProperties;
/** 基础版：0–4 五色，5 百搭，6（或 -1）先手。同色有三种反光，别让整桌一模一样 */
export const baseTile = (c: number, seed = 0): Sprite => ({ s: "base", i: (c < 0 ? 6 : c) * 3 + (seed * 7 + 1) % 3, sh: 21 });
export const pavTile = (c: number, turn = 0): Sprite => ({ s: "pav", i: c * 3 + (turn % 3), sh: 18 + (turn % 3) });
export const duelTile = (c: number): Sprite => ({ s: "duel", i: c < 0 ? 7 : c, sh: 5 });
export const sinTile = (c: number): Sprite => ({ s: "sin", i: c < 0 ? 7 : c, sh: 6 });
export const garTile = (h: number): Sprite => ({ s: "gar", i: h < 0 ? 36 : h, sh: 37 });
export function Tile({ t, k, cls = "", style }: { t: Sprite; k?: string; cls?: string; style?: React.CSSProperties }) {
  return <i className={`az-t az-s-${t.s} ${cls}`} data-k={k} style={{ ...spriteStyle(t), ...style }} />;
}
