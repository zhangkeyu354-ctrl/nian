// 只在演出里用到的小图：骰子、纸屑、箭头、乌云、飞碟的光。
import { BLU, E, INK, L, O, PAPER, R, RED, S, YEL, fill, ink, c, ln, seg, sh, type Pt } from "./pen.ts";
const PIP: Record<number, [number, number][]> = { 1: [[0, 0]], 2: [[-17, 17], [17, -17]], 3: [[-19, 19], [0, 0], [19, -19]], 4: [[-18, -18], [18, 18], [-18, 18], [18, -18]], 5: [[-19, -19], [19, 19], [-19, 19], [19, -19], [0, 0]], 6: [[-17, -21], [-17, 0], [-17, 21], [17, -21], [17, 0], [17, 21]] };
/** 骰子：正面就是点数，一眼看清。 */
export const die = (n: number) => () => { const v = Math.min(6, Math.max(1, n)); sh(L([-38, -38], [-14, -60], [58, -60], [38, -38]), PAPER, 5.4); const r = L([38, -38], [58, -60], [58, 14], [38, 38]); fill(r, "#dcd7ea"); ink(r, 5.4); sh(R(-38, -38, 76, 76, 9), PAPER, 6); for (const [x, y] of PIP[v]) fill(E(x, y, v === 1 ? 15 : 7.6), v === 1 || v === 4 ? RED : INK); };
/** 纸屑：小方片、小圈、小星星 */
export const bit = (k: number, col: string) => () => { if (k === 0) sh(L([-9, -5], [7, -9], [9, 4], [-6, 8]), col, 3, { s: 0 }); else if (k === 1) sh(E(0, 0, 8, 8), col, 3, { s: 0 }); else { const p: Pt[] = []; for (let i = 0; i < 10; i++) { const a = i * 0.6283 - 1.57, r = i % 2 ? 6 : 13; p.push([Math.cos(a) * r, Math.sin(a) * r]); } sh(seg(p, 4, true), col, 3, { s: 0 }); } };
export const arrow = (col: string) => () => sh(seg([[0, 0], [-46, -50], [-21, -50], [-21, -104], [21, -104], [21, -50], [46, -50]], 6, true), col, 6.4, { n: 3 });
export const gloom = () => { sh(S([[-62, -8], [-70, -34], [-40, -46], [-22, -68], [14, -64], [32, -46], [62, -42], [66, -10], [24, 2], [-20, 2]]), "#8d93a8", 5.4, { n: 4 }); ln([[-40, -20], [-20, -36], [0, -18], [20, -38], [40, -22]], 4.4); for (const [x, y] of [[-40, 18], [-8, 26], [26, 18], [46, 34]]) ink(O([x, y], [x - 7, y + 20]), 5, BLU); };
export const light = () => { c.globalAlpha = 0.5; fill(L([-40, -300], [40, -300], [92, 0], [-92, 0]), "#fff3a8"); c.globalAlpha = 1; for (const d of [-1, 1]) ink(O([d * 40, -300], [d * 92, 0]), 4, "#f0b02a"); };
export const shine = () => { for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, r = i % 2 ? 150 : 172; ink(O([Math.cos(a) * 118, Math.sin(a) * 118], [Math.cos(a) * r, Math.sin(a) * r]), 10, YEL); } };
