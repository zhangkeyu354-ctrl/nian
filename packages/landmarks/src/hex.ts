/** 半径 3 的六边形岛，37 格。q 是列，同一列里 r 从上到下；平顶六边形。 */
export type Hex = readonly [q: number, r: number];
export const HEXES: readonly Hex[] = Array.from({ length: 49 }, (_, i) => [Math.floor(i / 7) - 3, i % 7 - 3] as const).filter(([q, r]) => Math.abs(q + r) <= 3);
export const SIZE = HEXES.length;
const INDEX = new Map(HEXES.map(([q, r], i) => [q * 10 + r, i]));
export const at = (q: number, r: number) => INDEX.get(q * 10 + r) ?? -1;
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]] as const;
export const NEAR: readonly (readonly number[])[] = HEXES.map(([q, r]) => STEPS.map(([a, b]) => at(q + a, r + b)).filter(i => i >= 0));
/** 格子中心，单位是六边形的边长。y 没有压扁。 */
export const center = (i: number) => { const [q, r] = HEXES[i]; return { x: 1.5 * q, y: Math.sqrt(3) * (r + q / 2) }; };
/** 同一张地形转 6 个方向、再照镜子，共 12 种摆法，规则上完全等价。返回：新位置 i 上放原来第几格。 */
export const TURNS: readonly (readonly number[])[] = Array.from({ length: 12 }, (_, t) => HEXES.map(([q0, r0]) => {
  let [q, r] = t >= 6 ? [r0, q0] : [q0, r0];
  for (let k = t % 6; k; k--) [q, r] = [-r, q + r];
  return at(q, r);
}));
