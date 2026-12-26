import type { Page } from "playwright";
/** 量一遍：溢出、点不到、字太小、字被切、该分开的压在一起 */
export const measure = (p: Page) => p.evaluate(() => {
  const bad: string[] = [], W = innerWidth, H = innerHeight, app = document.querySelector<HTMLElement>(".fn-app")!, sheet = app.querySelector(".fn-mask"), seen = (e: Element) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.opacity !== "0"; };
  if (document.documentElement.scrollWidth > W + 1) bad.push("页面能横着滑");
  const table = !!app.querySelector(".fn-table"), scope = sheet ?? app;
  for (const b of scope.querySelectorAll<HTMLElement>("button, a, input, .fn-card, .fn-foes > li")) {
    if (!seen(b) || b.closest(".fn-show, .fn-air, .fn-poster, .fn-drag")) continue; const r = b.getBoundingClientRect(), what = (b.getAttribute("aria-label") || b.textContent || b.className).slice(0, 18);
    if (r.left < -1 || r.right > W + 1 || table && !sheet && (r.top < -1 || r.bottom > H + 1)) bad.push(`出屏：${what} ${Math.round(r.left)},${Math.round(r.top)}`);
    if ((b instanceof HTMLButtonElement && !b.disabled || b instanceof HTMLAnchorElement) && r.top >= 0 && r.bottom <= Math.min(H, b.closest(".fn-lobby, .fn-entry, .fn-finale, .fn-sheet-body")?.getBoundingClientRect().bottom ?? H)) { const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (!hit || !b.contains(hit) && !hit.closest(".fn-top, .fn-lobby > footer, .fn-finale > footer") && !b.closest(".fn-fan")) bad.push(`点不到：${what}（被 ${(hit as HTMLElement | null)?.className || hit?.tagName} 挡住）`); if (Math.min(r.width, r.height) < 32) bad.push(`太小：${what} ${Math.round(r.width)}×${Math.round(r.height)}`); }
  }
  for (const e of scope.querySelectorAll<HTMLElement>("*")) {
    if (!seen(e) || e.closest("svg, .fn-air, .fn-card, .fn-show")) continue; if (![...e.childNodes].some(n => n.nodeType === 3 && n.textContent!.trim())) continue; const s = getComputedStyle(e), what = e.textContent!.trim().slice(0, 16); if (parseFloat(s.fontSize) < 12) bad.push(`字太小：${what} ${s.fontSize}`);
    if (s.display !== "inline" && (e.scrollWidth > e.clientWidth + 2 || e.scrollHeight > e.clientHeight + 6 && s.overflow === "hidden") && s.textOverflow !== "ellipsis" && !s.webkitLineClamp.match(/\d/)) bad.push(`字放不下：${what}`);
  }
  const box = (q: string) => { const e = app.querySelector(q); return e && seen(e) ? e.getBoundingClientRect() : null; }, cross = (a: DOMRect | null, b: DOMRect | null) => a && b && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 3 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 3;
  if (!sheet) { const parts = [".fn-top", ".fn-foes", ".fn-strip", ".fn-fence", ".fn-mine", ".fn-hand", ".fn-dock"]; parts.forEach((a, i) => parts.slice(i + 1).forEach(b => { if (cross(box(a), box(b))) bad.push(`${a} 压住 ${b}`); })); }
  // 手牌各堆不能互相压；每张牌至少露出一条边
  const st = [...app.querySelectorAll(".fn-stack")].map(e => e.getBoundingClientRect()); st.forEach((r, i) => { if (i && r.top < st[i - 1].bottom - 4 && r.left < st[i - 1].right - 1) bad.push("两堆手牌压在一起"); });
  for (const row of app.querySelectorAll(".fn-row")) { const x = [...row.querySelectorAll(":scope > .fn-card")].map(e => e.getBoundingClientRect().left); x.forEach((v, i) => { if (i && v - x[i - 1] < 6) bad.push(`第 ${(row as HTMLElement).dataset.row} 排挤得看不清 ${Math.round(v - x[i - 1])}`); }); }
  return [...new Set(bad)];
});
