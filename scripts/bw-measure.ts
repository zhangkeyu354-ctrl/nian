/** 量百万美金的版式：出屏、互相压住、字没写全、图没出来、点的地方太小 */
import type { Page } from "playwright";
export const measure = (p: Page) => p.evaluate(() => {
  const bad: string[] = [], W = innerWidth, H = innerHeight, q = (s: string) => [...document.querySelectorAll<HTMLElement>(s)], box = (e: Element) => e.getBoundingClientRect(), app = q(".bw-app")[0], short = (e: HTMLElement) => (e.className || e.tagName) + " " + (e.textContent ?? "").slice(0, 12);
  if (document.documentElement.scrollWidth > W + 1) bad.push("能左右拖动"); if (box(app).bottom > H + 1) bad.push("比屏幕高");
  // 最上面那层才看得见
  const cover = q(".bw-opening, .bw-tally, .bw-pick, .bw-act, .bw-mask").at(-1), full = cover && !cover.matches(".bw-pick"), within = (e: Element) => !full || cover.contains(e), on = (s: string) => q(s).filter(within);
  const blocks = [...on(".bw-seat").map((e, i) => [`第 ${i} 个人`, e] as const), ...on(".bw-stage .bw-say b, .bw-stage .bw-say small").map(e => ["中间的话", e] as const), ...on(".bw-stage .bw-pool").map(e => ["赃款", e] as const), ...on(".bw-stage .bw-plate > *").map(e => [`目标 ${e.textContent?.slice(0, 6)}`, e] as const), ...on(".bw-line").map(e => ["翻开的身份", e] as const), ...on(".bw-panel > *, .bw-me").map(e => [`我的 ${short(e)}`, e] as const), ...on(".bw-pick li button, .bw-pick > header, .bw-pick > .bw-btn").map(e => [`挑 ${e.textContent?.slice(0, 5)}`, e] as const), ...on(".bw-opening > *").map(e => [`片头 ${e.textContent?.slice(0, 5)}`, e] as const)];
  for (const [n, e] of blocks) { const r = box(e); if (r.width && (r.left < -2 || r.top < -2 || r.right > W + 2 || r.bottom > H + 2)) bad.push(`${n}出屏 ${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}`); }
  const pick = q(".bw-pick").length > 0;
  blocks.forEach(([n, a], i) => blocks.slice(i + 1).forEach(([m, b]) => { if (a.contains(b) || b.contains(a) || pick && /^挑/.test(n) !== /^挑/.test(m)) return; const x = box(a), y = box(b), w = Math.min(x.right, y.right) - Math.max(x.left, y.left), h = Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top); if (w > 4 && h > 4) bad.push(`${n}和${m}叠了 ${Math.round(w)}×${Math.round(h)}`); }));
  if (pick) { const r = box(q(".bw-pick")[0]); if (r.top < box(app).top + 30) bad.push("挑身份太高"); }
  for (const e of on(".bw-btn, .bw-seg button, .bw-chip, .bw-front b")) if (e.scrollWidth > e.clientWidth + 2 && e.clientWidth) bad.push("字没写全：" + short(e));
  for (const e of on("button")) { const r = box(e); if (e.closest(".bw-app") && r.width && (r.width < 40 || r.height < 32)) bad.push(`按钮太小 ${Math.round(r.width)}×${Math.round(r.height)} ${short(e)}`); }
  for (const e of on(".bw-app :is(b, span, small, p, em, li, button)")) if (!e.closest(".bw-card") && e.childElementCount === 0 && e.textContent?.trim() && parseFloat(getComputedStyle(e).fontSize) < 12) bad.push("字太小：" + short(e));
  const panel = q(".bw-panel")[0]; if (panel && !cover && panel.scrollHeight > panel.clientHeight + 2) bad.push("我的操作放不下"); const say = q(".bw-scene")[0]; if (say && !full && !pick && box(say).height < 40) bad.push("目标图太小 " + Math.round(box(say).height));
  for (const i of q(".bw-app img") as HTMLImageElement[]) if (i.complete && !i.naturalWidth) bad.push("图没出来 " + i.src.split("/").pop());
  return [...new Set(bad)];
});
