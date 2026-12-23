import { useEffect, type RefObject } from "react";
import { cue } from "./sfx.ts";

/** 桌上的拖拽：带 data-drag 的东西可以拖到带 data-drop 的地方。点按能做到同样的事，拖只是更顺手。 */
export function useTableDrag(root: RefObject<HTMLElement | null>, drop: RefObject<(from: string, to: string) => void>) {
  useEffect(() => {
    const el = root.current; if (!el) return;
    let st: { from: string; x: number; y: number; src: HTMLElement; ghost: HTMLElement | null; id: number; over: HTMLElement | null } | null = null, skip = false;
    const hover = (x: number, y: number) => {
      const next = (document.elementsFromPoint(x, y).find(n => n instanceof HTMLElement && !!n.closest("[data-drop]") && !n.closest(".gh-ghost"))?.closest("[data-drop]") ?? null) as HTMLElement | null;
      if (next !== st!.over) { st!.over?.removeAttribute("data-over"); next?.setAttribute("data-over", ""); st!.over = next; }
    };
    const down = (e: PointerEvent) => {
      if (st || e.button !== 0) return; const src = (e.target as HTMLElement).closest<HTMLElement>("[data-drag]"); if (!src || !el.contains(src)) return;
      st = { from: src.dataset.drag!, x: e.clientX, y: e.clientY, src, ghost: null, id: e.pointerId, over: null };
    };
    const move = (e: PointerEvent) => {
      if (!st || e.pointerId !== st.id) return;
      if (!st.ghost) {
        if (Math.hypot(e.clientX - st.x, e.clientY - st.y) < 9) return;
        const r = st.src.getBoundingClientRect(), g = st.src.cloneNode(true) as HTMLElement; g.classList.add("gh-ghost"); g.removeAttribute("data-drag"); g.removeAttribute("data-drop");
        Object.assign(g.style, { width: r.width + "px", height: r.height + "px", left: r.left + "px", top: r.top + "px" });
        el.append(g); st.ghost = g; st.src.setAttribute("data-lifted", ""); el.dataset.dragging = st.from.split(":")[0]; cue("card");
        try { el.setPointerCapture(e.pointerId); } catch { /* 指针已经松开 */ }
      }
      e.preventDefault(); st.ghost.style.transform = `translate(${e.clientX - st.x}px,${e.clientY - st.y}px) scale(1.08) rotate(${Math.max(-6, Math.min(6, (e.clientX - st.x) / 14))}deg)`; hover(e.clientX, e.clientY);
    };
    const end = (e: PointerEvent, ok: boolean) => {
      if (!st || e.pointerId !== st.id) return; const s = st; st = null; if (!s.ghost) return;
      const to = s.over?.dataset.drop; s.over?.removeAttribute("data-over"); s.src.removeAttribute("data-lifted"); delete el.dataset.dragging; skip = true; setTimeout(() => { skip = false; }, 50);
      if (ok && to) { s.ghost.remove(); drop.current?.(s.from, to); }
      else { const g = s.ghost, a = g.animate([{ transform: g.style.transform }, { transform: "none", opacity: .4 }], { duration: 200, easing: "cubic-bezier(.2,.8,.3,1)" }); a.onfinish = a.oncancel = () => g.remove(); }
    };
    const up = (e: PointerEvent) => end(e, true), cancel = (e: PointerEvent) => end(e, false), click = (e: MouseEvent) => { if (skip) { e.stopPropagation(); e.preventDefault(); } };
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", cancel); el.addEventListener("click", click, true);
    return () => { el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", cancel); el.removeEventListener("click", click, true); el.querySelectorAll(".gh-ghost").forEach(n => n.remove()); };
  }, []);
}
