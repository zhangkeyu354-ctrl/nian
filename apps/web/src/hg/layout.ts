/** 牌桌怎么摆。只看容器有多大，不看屏幕，派对房外壳占掉一截也不会挤。
 * 手机把几种摆法都算一遍，选牌最大的；电脑和平板横屏真的围一圈，铃在正中。 */
export type Box = { x: number; y: number; w: number; h: number };
export type Layout = { kind: "tall" | "wide" | "desk"; w: number; h: number; lab: number; /** 每个位子左上角（名字那一行的左上角），0 是自己，顺时针数 */ seats: { x: number; y: number }[]; bell: Box; deck: Box; say: Box; /** 结果提示的中心和最多多宽。它只在铃锁住时出现，手机上盖在铃那一块，不盖牌 */ note: { x: number; y: number; w: number } };

const GAP = 12, RATIO = 1.2;
/** 每行从左到右坐谁。0 是自己，数字顺时针增加，屏幕上也是顺时针 */
const TALL: Record<number, string[][]> = { 2: [["1", "0"]], 3: [["12", "0"]], 4: [["12", "03"], ["2", "13", "0"]], 5: [["23", "14", "0"], ["234", "10"]], 6: [["23", "14", "05"], ["234", "105"]] };
const WIDE: Record<number, string[][]> = { 2: [["01"]], 3: [["012"], ["12", "0"]], 4: [["12", "03"], ["0123"]], 5: [["123", "04"]], 6: [["234", "105"]] };
const RING: Record<number, [number, number][]> = { 2: [[0, 1], [0, -1]], 3: [[0, 1], [-1, -.8], [1, -.8]], 4: [[0, 1], [-1, 0], [0, -1], [1, 0]], 5: [[0, 1], [-1.05, .35], [-.62, -1], [.62, -1], [1.05, .35]], 6: [[0, 1], [-1.05, .72], [-1.05, -.72], [0, -1], [1.05, -.72], [1.05, .72]] };

function rows(options: string[][], area: Box, lab: number, cap: number) {
  let best = { w: 0, h: 0, seats: [] as { x: number; y: number }[] };
  for (const g of options) {
    const cols = Math.max(...g.map(r => r.length)), w = Math.min((area.w - GAP * (cols - 1)) / cols, (area.h / g.length - lab - 6) / RATIO, cap); if (w <= best.w + .5) continue;
    const h = w * RATIO, RH = h + lab + 6, top = area.y + (area.h - RH * g.length) / 2, seats: { x: number; y: number }[] = [];
    g.forEach((row, j) => [...row].forEach((c, i) => { const rw = row.length * w + (row.length - 1) * GAP; seats[+c] = { x: area.x + (area.w - rw) / 2 + i * (w + GAP), y: top + j * RH }; }));
    best = { w, h, seats };
  }
  return best;
}
/** swap：铃左边的牌和右边的说话对调；横屏时铃换到左手边 */
export function layout(W: number, H: number, n: number, swap = false): Layout {
  const wide = W > H * 1.1, desk = wide && H > 560 && W > 900, lab = desk ? 28 : 24, flip = (b: Box): Box => swap ? { ...b, x: W - b.x - b.w } : b;
  if (desk) {
    const bh = Math.min(210, H * .24), w = Math.min(280, (H - 24 - bh - 2 * lab - 24) / 2 / RATIO, (W - 420) / 4.4), h = w * RATIO, cx = W / 2, cy = H / 2 - 2, dx = Math.max(w * 1.35, bh * .5 + w * .5 + 40), dy = (bh + h + lab) / 2 + 4, dw = Math.min(w * .55, 130), reach = cx + dx * (n < 3 ? 0 : n === 3 || n === 4 ? .5 : 1.05) + w / 2, full = cx + dx * (n < 3 ? 0 : n < 5 ? 1 : 1.05) + w / 2;
    const deck = flip({ x: Math.min(W - dw - 40, reach + 50), y: H - dw * RATIO - 58, w: dw, h: dw * RATIO });
    return { kind: "desk", w, h, lab, seats: RING[n].map(([x, y]) => ({ x: cx + x * dx - w / 2, y: cy + y * dy - (h + lab) / 2 })), bell: { x: cx - bh / 2, y: cy - bh / 2, w: bh, h: bh }, deck, say: flip({ x: 20, y: H - 136, w: 190, h: 126 }), note: { x: swap ? (W - full) / 2 : (W + full) / 2, y: H * .42, w: Math.min(380, W - full - 24) } };
  }
  if (wide) {
    const side = Math.min(W * .29, 240), b = Math.min(190, side - 24, H * .52), g = rows(WIDE[n], { x: swap ? side : 10, y: 2, w: W - side - 10, h: H - 6 }, lab, 210), dw = Math.min(58, H * .17);
    return { kind: "wide", ...g, lab, bell: flip({ x: W - side / 2 - b / 2, y: H - b - 10, w: b, h: b }), deck: flip({ x: W - side / 2 - dw - 14, y: 8, w: dw, h: dw * RATIO }), say: flip({ x: W - side / 2 - 2, y: 4, w: side / 2 - 4, h: dw * RATIO + 26 }), note: { x: swap ? side / 2 : W - side / 2, y: H * .56, w: side - 12 } };
  }
  const zone = Math.max(Math.min(150, H * .3), Math.min(200, H * .235)), b = Math.min(zone - 22, W * .46), g = rows(TALL[n], { x: 12, y: 2, w: W - 24, h: H - zone - 2 }, lab, 230), side = (W - b) / 2, dw = Math.min(62, side - 40), x = Math.max(10, (side - 16 - dw) / 2), top = H - zone;
  return { kind: "tall", ...g, lab, bell: { x: side, y: H - b - 8, w: b, h: b }, deck: flip({ x, y: top + (zone - dw * RATIO - 28) / 2, w: dw, h: dw * RATIO }), say: flip({ x: W / 2 + b / 2 + 10, y: top + 8, w: side - 16, h: zone - 16 }), note: { x: W / 2, y: top + zone / 2, w: W - 24 } };
}
/** 铃能按到的范围：比看见的大一圈，但离暗牌的范围至少 24 */
export function hot(l: Layout): Box {
  const e = 16, b = l.bell, d = l.deck; let x0 = b.x - e, x1 = b.x + b.w + e; const near = d.y < b.y + b.h + e && d.y + d.h + 28 > b.y - e;
  if (near && d.x < b.x) x0 = Math.max(x0, d.x + d.w + 8 + 24); if (near && d.x > b.x) x1 = Math.min(x1, d.x - 8 - 24);
  return { x: x0, y: b.y - e, w: x1 - x0, h: b.h + e + 8 };
}
