/** 别人坐哪：从我的左邻起，左边一列往上、上面一排、右边一列往下，绕一圈。 */
export type Spot = { x: number; y: number };
export type Plan = { w: number; h: number; spots: Spot[]; center: { x: number; y: number; w: number; h: number } };
/** 座位高 = 半身像 + 名字 */
export const tall = (w: number) => Math.round(w * .98 + (w > 110 ? 30 : 22));
export function arrange(m: number, W: number, H: number): Plan {
  const cap = Math.min(172, Math.max(96, H * .36, W * .11)); let best = { w: 0, k: 0 }, top0 = 0;
  const low = W > H * 1.5 ? 96 : 150;
  for (let k = 0; k <= 4 && 2 * k <= m; k++) { const t = m - 2 * k; for (let w = cap; w >= 50; w--) { const h = tall(w); if ((t + (k ? 2 : 0)) * w > W - 6 || k * h > H || W - (k ? 2 * w : 0) < Math.max(150, W * .38) || H - (t ? h : 0) < low) continue; const score = w * (k ? 1.06 : 1) * (t ? 1 : .86) - Math.abs(t - k) * .5; if (score > top0) { top0 = score; best = { w, k }; } break; } }
  const w = Math.floor(best.w || 50), k = best.k, t = m - 2 * k, h = tall(w), pad = Math.min(14, (W - (t + (k ? 2 : 0)) * w) / 3), spots: Spot[] = [];
  const start = k > 1 ? Math.min(H - k * h, t ? h * .28 : 0) : t ? Math.min(H - h, Math.max(h * .55, (H - h) * .5)) : (H - h) * .4, gap = k > 1 ? Math.min(h * 1.5, (H - h - start) / (k - 1)) : 0, x0 = k ? pad + w : pad, room = W - 2 * x0, each = t ? Math.min(room / t, w * 1.7) : 0;
  for (let i = k - 1; i >= 0; i--) spots.push({ x: pad, y: start + i * gap });
  for (let i = 0; i < t; i++) spots.push({ x: W / 2 + (i - (t - 1) / 2) * each - w / 2, y: 0 });
  for (let i = 0; i < k; i++) spots.push({ x: W - pad - w, y: start + i * gap });
  const side = k ? pad + w + 4 : 8, top = t ? h + 4 : 4;
  return { w, h, spots, center: { x: side, y: top, w: W - 2 * side, h: H - top } };
}
