import { useCallback, useLayoutEffect, useRef, type RefObject } from "react";
import { src } from "./bits.tsx";
import { calm } from "./parts.tsx";
import type { Frame } from "./stage.ts";

const EASE = "cubic-bezier(.3,.05,.2,1)";
type Box = { x: number; y: number; w: number; h: number };
const box = (e: Element): Box => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
/** 每张牌都有自己的号码。换画面前记下它在哪，换完让它从旧位置飞到新位置。看不见了的牌，补一张影子飞去该去的地方。 */
export function useFlip(root: RefObject<HTMLElement | null>, frame: Frame | null, key: unknown) {
  const was = useRef(new Map<number, Box>());
  /** 换画面之前调用 */
  const mark = useCallback(() => { const m = new Map<number, Box>(); root.current?.querySelectorAll<HTMLElement>("[data-c]").forEach(e => { if (!e.dataset.ghost) m.set(+e.dataset.c!, box(e)); }); was.current = m; }, []);
  useLayoutEffect(() => { try { fly(); } catch { /* 牌飞不起来就直接到位，不能让整桌停下 */ }
    function fly() {
    const el = root.current, old = was.current; was.current = new Map(); if (!el || calm() || document.hidden) return;
    const base = el.getBoundingClientRect(), air = el.querySelector<HTMLElement>(".fn-air"), spot = (k?: string) => { const e = k && el.querySelector(`[data-spot="${k}"]`); return e ? box(e) : null; }, seen = new Set<number>(); let born = 0;
    el.querySelectorAll<HTMLElement>("[data-c]").forEach(e => {
      if (e.dataset.ghost) return; const c = +e.dataset.c!, b = box(e), known = old.get(c); seen.add(c); const a = known ?? (old.size || frame?.from ? spot(frame?.from) : null); if (!a || !b.w || Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1 && Math.abs(a.w - b.w) < 1) return;
      const k = a.w / b.w, dx = a.x + a.w / 2 - b.x - b.w / 2, dy = a.y + a.h / 2 - b.y - b.h / 2, far = Math.hypot(dx, dy), hop = far > 90 ? Math.min(46, far * .16) : 0, wait = known ? 0 : Math.min(born++, 14) * 45, mid = 1 + (k - 1) * .45;
      e.style.zIndex = far > 60 ? "30" : ""; const run = e.animate([{ transform: `translate(${dx}px,${dy}px) scale(${known ? k : Math.max(.25, k)})`, ...(known ? {} : { opacity: 0 }) }, { transform: `translate(${dx * .42}px,${dy * .42 - hop}px) scale(${mid + (hop ? .08 : 0)}) rotate(${hop ? Math.sign(dx || 1) * -5 : 0}deg)`, offset: .5, opacity: 1 }, { transform: "none" }], { duration: 260 + Math.min(260, far * .55), delay: wait, easing: EASE, fill: "backwards" }); run.onfinish = run.oncancel = () => { e.style.zIndex = ""; };
    });
    if (!air || !frame) return;
    const toss = (a: Box, b: Box, img: string | null, i: number) => { const d = document.createElement("span"), w = Math.min(Math.max(a.w, 30), 92); d.className = "fn-fly"; d.style.width = w + "px"; if (img) d.style.backgroundImage = `url(${img})`; else d.dataset.back = "1"; air.append(d); const at = (x: number, y: number, s: number, r = 0) => `translate(${x - base.left - w / 2}px,${y - base.top - w * .7}px) scale(${s}) rotate(${r}deg)`, ax = a.x + a.w / 2, ay = a.y + a.h / 2, bx = b.x + b.w / 2, by = b.y + b.h / 2, end = Math.max(.22, Math.min(1, b.w / w)); const run = d.animate([{ transform: at(ax, ay, 1), opacity: 1 }, { transform: at((ax + bx) / 2, (ay + by) / 2 - 34, .92, (i % 2 ? 1 : -1) * 9), offset: .5, opacity: 1 }, { transform: at(bx, by, end), opacity: .2 }], { duration: 480, delay: i * 45, easing: EASE, fill: "both" }); run.onfinish = run.oncancel = () => d.remove(); };
    let i = 0; for (const [c, a] of old) if (!seen.has(c)) { const b = spot(frame.toFor?.[c] ?? frame.to); if (b) toss(a, b, src(c), i++); }
    for (const x of frame.blind ?? []) { const a = spot(x.from), b = spot(x.to); if (a && b) for (let j = 0; j < x.n; j++) toss(a, b, null, j * 1.6); }
    }
  }, [key]);
  return mark;
}
