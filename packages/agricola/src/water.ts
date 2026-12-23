import type { Tile, WaterFarm } from "../engine/index.mjs";

/** 灌溉：网页和电脑玩家用的几样算法。对错由规则程序判，这里只用来提示和挑位置。 */
export const around = ({ row, col }: Tile) => [`H-${row}-${col}`, `H-${row + 1}-${col}`, `V-${row}-${col}`, `V-${row}-${col + 1}`];
export const tileKey = ({ row, col }: Tile) => row + "-" + col;
export const keyTile = (key: string): Tile => { const [row, col] = key.split("-").map(Number); return { row, col }; };
export const beside = (a: Tile, b: Tile) => Math.abs(a.row - b.row) + Math.abs(a.col - b.col) === 1;
/** 挨着几条水：每段水渠算 1，最右边的河总共算 1。 */
export function wet(canals: Iterable<string>, tiles: Tile[]) {
  const dug = new Set(canals), edges = new Set(tiles.flatMap(around));
  return [...edges].filter(e => dug.has(e)).length + (tiles.some(t => t.col === 4) ? 1 : 0);
}
const ends = (edge: string) => { const [k, r, c] = edge.split("-"), row = +r, col = +c; return k === "H" ? [row + ":" + col, row + ":" + (col + 1)] : [row + ":" + col, (row + 1) + ":" + col]; };
/** 接得上河或已有水渠的那几段。 */
export function reach(canals: Iterable<string>, free: string[]) {
  const points = new Set([...canals].flatMap(ends)), dug = new Set(canals);
  return free.filter(e => !dug.has(e) && ends(e).some(p => p.endsWith(":5") || points.has(p)));
}
/** 去掉一段以后，后面选的几段里还接得上的留下。 */
export function keep(canals: string[], picks: string[]) {
  const out: string[] = []; let rest = picks;
  for (;;) { const ok = reach([...canals, ...out], rest); if (!ok.length) return out; out.push(...ok); rest = rest.filter(e => !ok.includes(e)); }
}
/** 这棵树能不能种在这里：第一棵随便，以后要挨着已有的树。 */
export const roots = (trees: WaterFarm["trees"], picks: Tile[], tile: Tile) => { const all = [...Object.keys(trees).map(keyTile), ...picks]; return !all.length || all.some(t => beside(t, tile)); };
/** 磨坊几级：最多 4 级。 */
export const millLevel = (farm: WaterFarm, key: string) => Math.min(4, wet(farm.canals, [keyTile(key)]));
