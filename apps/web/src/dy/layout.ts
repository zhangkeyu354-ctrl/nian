/** 牌面宽高比：420×644 */
export const TALL = 644 / 420;
/** 一列牌怎么摆：先按高度放大，放不下就缩小，缩到 min 还放不下就叠起来。at 是每张的左边，整列居中 */
export function fit(n: number, W: number, H: number, min: number, max = 180) {
  const gap = 5, top = Math.max(24, Math.min(max, H / TALL)); if (!n || W <= 0) return { w: top, step: 0, at: [] as number[], width: 0 };
  let w = Math.min(top, (W - gap * (n - 1)) / n), step = w + gap;
  if (w < Math.min(min, top)) { w = Math.min(min, top, W); step = n > 1 ? Math.min(w + gap, (W - w) / (n - 1)) : 0; }
  const width = step * (n - 1) + w, x = (W - width) / 2; return { w, step, width, at: Array.from({ length: n }, (_, i) => x + step * i) };
}
