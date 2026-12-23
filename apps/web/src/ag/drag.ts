import { useEffect, useRef, type RefObject } from "react";
import { haptic, rejectFeedback } from "../feel/index.ts";
import { hand } from "./num.tsx";
import { cue } from "./sfx.ts";

/** 把自己的小人拖到行动格上。小人可以从「轮到你」旁边拿，也可以直接从自家门口拿。松手就算派过去，走错了能撤销。 */
export function useSend(root: RefObject<HTMLElement | null>, on: boolean, me: string | undefined, send: (id: string) => Promise<boolean>) {
  const go = useRef(send); go.current = send;
  useEffect(() => {
    const el = root.current; if (!el || !on || !me) return; const app = el.closest<HTMLElement>(".ag-app")!;
    let man: HTMLElement | null = null, src: HTMLElement | null = null, over: HTMLElement | null = null, x0 = 0, y0 = 0, moved = false, id = -1;
    const grab = (e: PointerEvent) => {
      const token = (e.target as Element).closest<HTMLElement>("[data-grab]"); if (token) return token;
      for (const m of el.querySelectorAll<HTMLElement>(`.ag-farm[data-player="${me}"] .ag-people .ag-piece`)) { const r = m.getBoundingClientRect(); if (e.clientX > r.left - 8 && e.clientX < r.right + 8 && e.clientY > r.top - 8 && e.clientY < r.bottom + 10) return m; } return null;
    };
    const place = (e: PointerEvent) => { const o = app.getBoundingClientRect(); man!.style.transform = `translate(${e.clientX - o.left - 26}px,${e.clientY - o.top - 52}px) rotate(${Math.max(-14, Math.min(14, (e.movementX || 0) * 1.6))}deg)`; };
    const aim = (e: PointerEvent) => { const t = document.elementsFromPoint(e.clientX, e.clientY - 14).map(n => n.closest<HTMLElement>(".ag-space[data-space]")).find(Boolean) ?? null; if (t === over) return; over?.removeAttribute("data-over"); over = t; if (t) { t.dataset.over = t.dataset.open !== undefined ? "yes" : "no"; if (t.dataset.open !== undefined) { cue("tap"); haptic("tap"); } } };
    const down = (e: PointerEvent) => { if (e.button || id >= 0) return; src = grab(e); if (!src) return; id = e.pointerId; x0 = e.clientX; y0 = e.clientY; moved = false; };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== id || !src) return; if (!moved && Math.hypot(e.clientX - x0, e.clientY - y0) < 6) return;
      if (!moved) { moved = true; try { el.setPointerCapture(id); } catch { /* 已经松手 */ } man = document.createElement("i"); man.className = "ag-piece ag-held"; man.style.backgroundImage = getComputedStyle(src).backgroundImage.includes("farmer") ? getComputedStyle(src).backgroundImage : getComputedStyle(src.querySelector(".ag-piece") ?? src).backgroundImage; app.querySelector(".ag-layer")!.append(man); src.dataset.away = ""; app.dataset.dragging = ""; cue("pick"); }
      place(e); aim(e);
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId !== id) return; id = -1; const to = over, m = man, from = src; over?.removeAttribute("data-over"); over = man = src = null; delete app.dataset.dragging; if (!moved || !m) return;
      const back = () => { const r = from?.getBoundingClientRect(), o = app.getBoundingClientRect(); if (from) delete from.dataset.away; if (r?.width) m.animate([{ transform: m.style.transform }, { transform: `translate(${r.left - o.left + r.width / 2 - 26}px,${r.top - o.top + r.height / 2 - 26}px) scale(.6)` }], { duration: 220, easing: "ease-in" }).onfinish = () => m.remove(); else m.remove(); };
      if (e.type === "pointerup" && to?.dataset.open !== undefined) { const r = m.getBoundingClientRect(); hand.at = { left: r.left, top: r.top, width: r.width, height: r.height }; hand.off = () => { if (from) delete from.dataset.away; m.remove(); hand.off = null; }; void go.current(to.dataset.space!).then(ok => { if (!ok) { hand.at = hand.off = null; back(); } else setTimeout(() => hand.off?.(), 1500); }); }
      else { if (to) { cue("bad"); rejectFeedback(to.dataset.taken !== undefined ? "这格已经有人了" : "现在去不了这格"); } back(); }
    };
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move); el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
    return () => { man?.remove(); if (src) delete src.dataset.away; delete app.dataset.dragging; el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", end); el.removeEventListener("pointercancel", end); };
  }, [on, me]);
}
