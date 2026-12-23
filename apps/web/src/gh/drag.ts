import { useEffect, type RefObject } from "react";
import { haptic } from "../feel/index.ts";
import { cue } from "./sfx.ts";

let landed: { rect: { left: number; top: number; width: number; height: number }; at: number } | null = null;
/** 刚才松手的地方：演出从手指放下的位置接着飞，不跳回原处。用过就清掉。 */
export function dropped(ms: number) { const d = landed; landed = null; return d && performance.now() - d.at < ms ? d.rect : null; }

/**
 * 桌上的拖拽：带 data-drag 的东西可以拖到带 data-drop 的地方。点按能做到同样的事，拖只是更顺手。
 * 拿起来的东西跟着手指走，有一点惯性和倾斜；靠近能放的地方会吸过去。lift 在拿起来那一刻告诉牌桌，好亮出能放哪。
 */
export function useTableDrag(root: RefObject<HTMLElement | null>, drop: RefObject<(from: string, to: string) => void>, lift: RefObject<(from: string | null) => void>) {
  useEffect(() => {
    const el = root.current; if (!el) return;
    let st: { from: string; x: number; y: number; px: number; py: number; vx: number; cx: number; cy: number; r: DOMRect; src: HTMLElement; ghost: HTMLElement | null; id: number; over: HTMLElement | null; raf: number } | null = null, skip = false;
    const layer = () => el.closest(".gh-app")?.querySelector<HTMLElement>(".gh-layer") ?? el;
    const hover = (x: number, y: number) => {
      const next = (document.elementsFromPoint(x, y).find(n => n instanceof HTMLElement && el.contains(n) && !!n.closest("[data-drop]"))?.closest("[data-drop]") ?? null) as HTMLElement | null;
      if (next !== st!.over) { st!.over?.removeAttribute("data-over"); next?.setAttribute("data-over", ""); st!.over = next; if (next) haptic("tap"); }
    };
    const frame = () => {
      if (!st?.ghost) return; const s = st, dx = s.px - s.x, dy = s.py - s.y; let tx = dx, ty = dy;
      if (s.over) { const o = s.over.getBoundingClientRect(); tx += (o.left + o.width / 2 - s.px) * .22; ty += (o.top + o.height / 2 - s.py) * .22; }
      const ox = s.cx; s.cx += (tx - s.cx) * .42; s.cy += (ty - s.cy) * .42; s.vx = s.vx * .8 + (s.cx - ox) * .2;
      s.ghost!.style.transform = `translate(${s.cx}px,${s.cy - 8}px) rotate(${Math.max(-12, Math.min(12, s.vx * 1.4))}deg) scale(1.1)`; s.raf = requestAnimationFrame(frame);
    };
    const down = (e: PointerEvent) => {
      if (st || e.button !== 0) return; const src = (e.target as HTMLElement).closest<HTMLElement>("[data-drag]"); if (!src || !el.contains(src)) return;
      st = { from: src.dataset.drag!, x: e.clientX, y: e.clientY, px: e.clientX, py: e.clientY, vx: 0, cx: 0, cy: 0, r: src.getBoundingClientRect(), src, ghost: null, id: e.pointerId, over: null, raf: 0 };
    };
    const move = (e: PointerEvent) => {
      if (!st || e.pointerId !== st.id) return; st.px = e.clientX; st.py = e.clientY;
      if (!st.ghost) {
        if (Math.hypot(e.clientX - st.x, e.clientY - st.y) < 8) return;
        const r = st.r, box = layer().getBoundingClientRect(), g = st.src.cloneNode(true) as HTMLElement; g.classList.add("gh-ghost", "held"); g.removeAttribute("data-drag"); g.removeAttribute("data-drop"); g.querySelectorAll("[data-drop]").forEach(n => n.removeAttribute("data-drop"));
        Object.assign(g.style, { width: r.width + "px", height: r.height + "px", left: r.left - box.left + "px", top: r.top - box.top + "px" });
        layer().append(g); st.ghost = g; st.src.setAttribute("data-lifted", ""); el.dataset.dragging = st.from.split(":")[0]; cue("card"); haptic("tap"); lift.current?.(st.from);
        try { el.setPointerCapture(e.pointerId); } catch { /* 指针已经松开 */ }
        st.raf = requestAnimationFrame(frame);
      }
      e.preventDefault(); hover(e.clientX, e.clientY);
    };
    const end = (e: PointerEvent, ok: boolean) => {
      if (!st || e.pointerId !== st.id) return; const s = st; st = null; if (!s.ghost) return; cancelAnimationFrame(s.raf);
      const to = s.over?.dataset.drop, g = s.ghost, r = g.getBoundingClientRect(); s.over?.removeAttribute("data-over"); delete el.dataset.dragging; skip = true; setTimeout(() => { skip = false; }, 50);
      if (ok && to) { s.src.removeAttribute("data-lifted"); landed = { rect: { left: r.left, top: r.top, width: r.width, height: r.height }, at: performance.now() }; g.remove(); drop.current?.(s.from, to); }
      else { const a = g.animate([{ transform: g.style.transform }, { transform: "none" }], { duration: 260, easing: "cubic-bezier(.2,1.3,.4,1)" }); a.onfinish = a.oncancel = () => { g.remove(); s.src.removeAttribute("data-lifted"); }; }
      lift.current?.(null);
    };
    const up = (e: PointerEvent) => end(e, true), cancel = (e: PointerEvent) => end(e, false), click = (e: MouseEvent) => { if (skip) { e.stopPropagation(); e.preventDefault(); } };
    el.addEventListener("pointerdown", down); el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", cancel); el.addEventListener("click", click, true);
    return () => { if (st) { cancelAnimationFrame(st.raf); st.ghost?.remove(); } el.removeEventListener("pointerdown", down); el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", cancel); el.removeEventListener("click", click, true); };
  }, []);
}
