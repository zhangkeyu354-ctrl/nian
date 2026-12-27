/** 量化妆舞会的版式：出屏、互相压住、字没写全、图没出来、点的地方太小 */
import type { Page } from "playwright";
export const measure = (p: Page) => p.evaluate(() => {
  const bad: string[] = [], W = innerWidth, H = innerHeight, q = (s: string) => [...document.querySelectorAll<HTMLElement>(s)], box = (e: Element) => e.getBoundingClientRect(), app = q(".mq-app")[0], short = (e: HTMLElement) => (e.className || e.tagName) + " " + (e.textContent ?? "").slice(0, 12);
  if (document.documentElement.scrollWidth > W + 1) bad.push("能左右拖动"); if (box(app).bottom > H + 1) bad.push("比屏幕高");
  const open = q(".mq-round .mq-seat[data-open]").length > 0, names = q(".mq-name").map((e, i) => [`第 ${i} 个名字`, e] as const), guests = q(".mq-round .mq-person").map((e, i) => [`第 ${i} 位客人`, e] as const), mid = [...q(".mq-say > b, .mq-say > span").map((e, i) => [`中间的话${i}`, e] as const), ...q(".mq-court").map(e => ["法院", e] as const), ...q(".mq-mid").map((e, i) => [`中间面具${i}`, e] as const)], own = q(".mq-panel > *, .mq-mine .mq-person").map(e => [`我的 ${short(e)}`, e] as const);
  const blocks = [...names, ...guests, ...mid, ...own];
  for (const [n, e] of blocks) { const r = box(e); if (r.width && (r.left < -2 || r.top < -2 || r.right > W + 2 || r.bottom > H + 2)) bad.push(`${n}出屏 ${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}`); }
  const hit = (a: Element, b: Element) => { const x = box(a), y = box(b); return [Math.min(x.right, y.right) - Math.max(x.left, y.left), Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top)]; };
  blocks.forEach(([n, a], i) => blocks.slice(i + 1).forEach(([m, b]) => { if (a.contains(b) || b.contains(a) || a.parentElement === b.parentElement && a.closest(".mq-seat")) return; const [w, h] = hit(a, b); if (w > 4 && h > 4) bad.push(`${n}和${m}叠了 ${Math.round(w)}×${Math.round(h)}`); }));
  if (open) for (const c of q(".mq-round .mq-seat[data-open] > .mq-card")) { const r = box(c); if (r.left < -2 || r.right > W + 2 || r.top < 0) bad.push("亮出来的面具出屏"); for (const [n, e] of names) if (c.parentElement !== e.parentElement) { const [w, h] = hit(c, e); if (w > 8 && h > 6) bad.push(`亮出来的面具盖住${n}`); } for (const [n, e] of mid) if (/话/.test(n)) { const [w, h] = hit(c, e); if (w > 4 && h > 4) bad.push(`亮出来的面具盖住${n}`); } }
  for (const e of q(".mq-btn, .mq-seg button, .mq-roles b, .mq-choose b, .mq-front b")) if (e.scrollWidth > e.clientWidth + 2 && e.clientWidth) bad.push("字没写全：" + short(e));
  for (const e of q("button")) { const r = box(e); if (e.closest(".mq-app") && r.width && (r.width < 40 || r.height < 32)) bad.push(`按钮太小 ${Math.round(r.width)}×${Math.round(r.height)} ${short(e)}`); }
  for (const e of q(".mq-app :is(b, span, small, p, em, li, button)")) if (!e.closest(".mq-card") && e.childElementCount === 0 && e.textContent?.trim() && parseFloat(getComputedStyle(e).fontSize) < 12) bad.push("字太小：" + short(e));
  for (const i of q(".mq-app img") as HTMLImageElement[]) if (i.complete && !i.naturalWidth) bad.push("图没出来 " + i.src.split("/").pop());
  return [...new Set(bad)];
});
