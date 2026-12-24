import { useEffect, useRef, type RefObject } from "react";
import { haptic, rejectFeedback } from "../feel/index.ts";
import { hand } from "./num.tsx";
import { cue } from "./sfx.ts";

/** 把自己的小人拖到行动格上。小人可以从「轮到你」旁边拿，也可以直接从自家门口拿。松手就算派过去，走错了能撤销。 */
export function useSend(root: RefObject<HTMLElement | null>, on: boolean, me: string | undefined, send: (id: string) => Promise<boolean>, why?: (id: string) => string | null) {
  const go = useRef(send); go.current = send; const ask = useRef(why); ask.current = why;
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
      else { if (to) { cue("bad"); rejectFeedback(to.dataset.taken !== undefined ? "这格已经有人了" : ask.current?.(to.dataset.space!) ?? "现在去不了这格"); } back(); }
    };
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move); el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
    return () => { man?.remove(); if (src) delete src.dataset.away; delete app.dataset.dragging; el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", end); el.removeEventListener("pointercancel", end); };
  }, [on, me]);
}

/** 安置牲口：从托盘或围栏里拖一群，松手在哪一格就住哪一格；从围栏拖到外面就是先放回托盘。 */
export function useDrove(root: RefObject<HTMLElement | null>, on: boolean, move: ((kind: string, from: string | null, to: string | null) => void) | undefined) {
  const go = useRef(move); go.current = move;
  useEffect(() => {
    const el = root.current; if (!el || !on) return; const app = el.closest<HTMLElement>(".ag-app")!;
    let kind = "", from: string | null = null, ghost: HTMLElement | null = null, over: HTMLElement | null = null, x0 = 0, y0 = 0, id = -1, size = 42;
    const tile = (e: PointerEvent) => { for (const n of document.elementsFromPoint(e.clientX, e.clientY)) { const t = n.closest<HTMLElement>(".ag-farm [data-tile]"); if (t) return t; } return null; };
    const drop = () => { id = -1; ghost?.remove(); ghost = null; over?.removeAttribute("data-over"); over = null; delete app.dataset.dragging; };
    const down = (e: PointerEvent) => {
      if (e.button || id >= 0) return; const chip = (e.target as Element).closest<HTMLElement>("[data-drove]"), at = chip ? null : tile(e); kind = chip?.dataset.drove ?? at?.querySelector<HTMLElement>("[data-beast]")?.dataset.beast ?? ""; if (!kind) return;
      from = at?.dataset.tile ?? null; id = e.pointerId; x0 = e.clientX; y0 = e.clientY; size = Math.max(42, (at?.getBoundingClientRect().width ?? 0) * .6);
    };
    const moving = (e: PointerEvent) => {
      if (e.pointerId !== id || !ghost && Math.hypot(e.clientX - x0, e.clientY - y0) < 7) return;
      if (!ghost) { try { el.setPointerCapture(id); } catch { /* 已经松手 */ } ghost = document.createElement("i"); ghost.className = "ag-bit ag-held"; ghost.dataset.bit = kind; ghost.style.width = ghost.style.height = size + "px"; app.querySelector(".ag-layer")!.append(ghost); app.dataset.dragging = "herd"; cue("pick"); }
      const o = app.getBoundingClientRect(); ghost.style.transform = `translate(${e.clientX - o.left - size / 2}px,${e.clientY - o.top - size * .8}px) rotate(${Math.max(-12, Math.min(12, (e.movementX || 0) * 1.5))}deg)`;
      const t = tile(e); if (t !== over) { over?.removeAttribute("data-over"); over = t; if (t?.dataset.mark) { t.dataset.over = "yes"; haptic("tap"); } }
    };
    const up = (e: PointerEvent) => { if (e.pointerId !== id) return; const was = ghost, to = tile(e)?.dataset.tile ?? null; drop(); if (was && e.type === "pointerup") go.current?.(kind, from, to); };
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", moving); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    return () => { drop(); el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", moving); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); };
  }, [on]);
}
