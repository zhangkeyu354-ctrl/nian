import type { Page } from "playwright";
/** 量一遍：溢出、点不到、字太小、字被切、该分开的压在一起 */
export const measure = (p: Page) => p.evaluate(() => {
  const bad: string[] = [], W = innerWidth, H = innerHeight, app = document.querySelector<HTMLElement>(".dy-app")!, sheet = app.querySelector(".dy-mask"), seen = (e: Element) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.opacity !== "0"; };
  if (document.documentElement.scrollWidth > W + 1) bad.push("页面能横着滑");
  const table = !!app.querySelector(".dy-table"), scope = sheet ?? app;
  for (const b of scope.querySelectorAll<HTMLElement>("button, a, input, .dy-slot, .dy-foes > li")) {
    if (!seen(b) || b.closest(".dy-air, .dy-poster, .dy-drag")) continue; const r = b.getBoundingClientRect(), what = (b.getAttribute("aria-label") || b.textContent || b.className).slice(0, 18);
    if (r.left < -1 || r.right > W + 1 || table && !sheet && (r.top < -1 || r.bottom > H + 1)) bad.push(`出屏：${what} ${Math.round(r.left)},${Math.round(r.top)}`);
    if ((b instanceof HTMLButtonElement && !b.disabled || b instanceof HTMLAnchorElement) && r.top >= 0 && r.bottom <= Math.min(H, b.closest(".dy-lobby, .dy-entry, .dy-finale, .dy-sheet-body")?.getBoundingClientRect().bottom ?? H)) { const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (!hit || !b.contains(hit) && !hit.closest(".dy-top, .dy-lobby > footer, .dy-finale > footer") && !b.closest(".dy-row, .dy-held")) bad.push(`点不到：${what}（被 ${(hit as HTMLElement | null)?.className || hit?.tagName} 挡住）`); if (Math.min(r.width, r.height) < 32 && !b.closest(".dy-row")) bad.push(`太小：${what} ${Math.round(r.width)}×${Math.round(r.height)}`); }
  }
  for (const e of scope.querySelectorAll<HTMLElement>("*")) {
    if (!seen(e) || e.closest("svg, .dy-air, .dy-card, .dy-crowns, .dy-end")) continue; if (![...e.childNodes].some(n => n.nodeType === 3 && n.textContent!.trim())) continue; const s = getComputedStyle(e), what = e.textContent!.trim().slice(0, 16); if (parseFloat(s.fontSize) < 12) bad.push(`字太小：${what} ${s.fontSize}`);
    if (s.display !== "inline" && (e.scrollWidth > e.clientWidth + 2 || e.scrollHeight > e.clientHeight + 6 && s.overflow === "hidden") && s.textOverflow !== "ellipsis" && !s.webkitLineClamp.match(/\d/)) bad.push(`字放不下：${what}`);
  }
  const box = (q: string) => { const e = app.querySelector(q); return e && seen(e) ? e.getBoundingClientRect() : null; }, cross = (a: DOMRect | null, b: DOMRect | null) => a && b && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 3 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 3;
  if (!sheet) { const parts = [".dy-top", ".dy-foes", ".dy-mid", ".dy-mine", ".dy-dock"]; parts.forEach((a, i) => parts.slice(i + 1).forEach(b => { if (cross(box(a), box(b))) bad.push(`${a} 压住 ${b}`); })); }
  // 每张牌至少露出一条边；底下的按钮不能超出那一格
  for (const row of app.querySelectorAll(".dy-row")) { const x = [...row.querySelectorAll(":scope > .dy-slot")].map(e => (e as HTMLElement).offsetLeft); x.forEach((v, i) => { if (i && Math.abs(v - x[i - 1]) < 12) bad.push(`${(row as HTMLElement).dataset.row} 号那列挤得看不清 ${Math.round(v - x[i - 1])}`); }); }
  const dock = box(".dy-dock"); if (dock && !sheet) for (const e of app.querySelectorAll(".dy-dock > *")) { const r = e.getBoundingClientRect(); if (r.top < dock.top - 2 || r.bottom > dock.bottom + 2 || r.right > dock.right + 2) bad.push(`手边放不下：${(e.textContent ?? "").slice(0, 12)}`); }
  const mid = box(".dy-mid"); if (mid) for (const e of app.querySelectorAll(".dy-mid > *")) { const r = e.getBoundingClientRect(); if (r.top < mid.top - 9 || r.bottom > mid.bottom + 9) bad.push(`中间放不下：${e.className} ${Math.round(r.top - mid.top)},${Math.round(r.bottom - mid.bottom)}`); }
  return [...new Set(bad)];
});
