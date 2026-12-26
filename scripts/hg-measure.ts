/** 量德国心脏病的版式：出屏、互相压住、牌太小、误触距离、字没写全、图没出来 */
import type { Page } from "playwright";

export const measure = (p: Page) => p.evaluate(() => {
  const bad: string[] = [], W = innerWidth, H = innerHeight, q = (s: string) => [...document.querySelectorAll<HTMLElement>(s)], box = (e: Element) => e.getBoundingClientRect(), app = q(".hg-app")[0], short = (e: HTMLElement) => (e.className || e.tagName) + " " + (e.textContent ?? "").slice(0, 12);
  if (document.documentElement.scrollWidth > W + 1) bad.push("能左右拖动"); if (box(app).bottom > H + 1) bad.push("比屏幕高");
  const blocks = [...q(".hg-pile").map((e, i) => [`第 ${i} 个牌堆`, e] as const), ...q(".hg-lab").map((e, i) => [`第 ${i} 个名字`, e] as const), ...q(".hg-bellbox").map(e => ["铃", e] as const), ...q(".hg-deck > span:first-of-type").map(e => ["暗牌", e] as const), ...q(".hg-deck > p").map(e => ["暗牌的字", e] as const), ...q(".hg-talk").map(e => ["说话", e] as const), ...q(".hg-zone > p").map(e => ["状态", e] as const)];
  for (const [n, e] of blocks) { const r = box(e); if (r.width && (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1)) bad.push(`${n}出屏 ${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}`); }
  blocks.forEach(([n, a], i) => blocks.slice(i + 1).forEach(([m, b]) => { const x = box(a), y = box(b), w = Math.min(x.right, y.right) - Math.max(x.left, y.left), h = Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top); if (w > 2 && h > 2) bad.push(`${n}和${m}叠了 ${Math.round(w)}×${Math.round(h)}`); }));
  const note = q(".hg-note")[0]; if (note) { const r = box(note); if (r.left < 0 || r.right > W + 1 || r.bottom > H + 1) bad.push("提示出屏"); for (const [n, e] of blocks) if (/牌堆/.test(n)) { const y = box(e); if (Math.min(r.right, y.right) - Math.max(r.left, y.left) > 6 && Math.min(r.bottom, y.bottom) - Math.max(r.top, y.top) > 12) bad.push(`提示盖住${n}`); } }
  const pile = q(".hg-pile")[0]; if (pile) { const w = box(pile).width, n = q(".hg-pile").length, least = W < H ? n >= 5 ? W >= 390 ? 135 : 100 : 120 : 88; if (w < least) bad.push(`牌只有 ${Math.round(w)} 宽`); const hot = box(q(".hg-hot")[0]), deck = q(".hg-deck")[0] && box(q(".hg-deck")[0]); if (deck) { const gap = Math.max(deck.left - 8 - hot.right, hot.left - deck.right - 8, deck.top - 8 - hot.bottom, hot.top - deck.bottom - 26); if (gap < 23) bad.push(`铃和暗牌的热区只隔 ${Math.round(gap)}`); } }
  for (const e of q(".hg-lab > span, .hg-lab > small, .hg-people b, .hg-prizes b, .hg-zone > p, .hg-rule > span, .hg-seg button, .hg-modes small, .hg-btn")) if (e.scrollWidth > e.clientWidth + 1 && !/站在门口|糯米团子/.test(e.textContent ?? "") && !e.closest(".hg-mask")) bad.push("字没写全：" + short(e));
  for (const i of q(".hg-app img") as HTMLImageElement[]) if (i.complete && !i.naturalWidth) bad.push("图没出来 " + i.src.split("/").pop());
  return [...new Set(bad)];
});
