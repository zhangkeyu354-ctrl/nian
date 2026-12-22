/** 手里的牌可以直接拖：往上一甩＝打出；拖到座位上＝对他发动。点按钮能做同样的事。 */
import { useRef, type PointerEvent } from "react";
import { cue } from "./sfx.ts";

const reach = 58;
export function useFlick(onFlick: (id: number) => void, enabled: boolean) {
  const st = useRef<{ id: number; x: number; y: number; el: HTMLElement; on: boolean } | null>(null);
  const skip = useRef(false);
  const end = (e: PointerEvent<HTMLElement>, cancel = false) => {
    const s = st.current; st.current = null;
    if (!s?.on) return;
    skip.current = true; setTimeout(() => (skip.current = false), 60);
    const dy = e.clientY - s.y;
    s.el.classList.remove("dragging");
    if (!cancel && dy < -reach) { onFlick(s.id); setTimeout(() => { s.el.style.transform = ""; }, 500); }
    else { s.el.animate([{ transform: s.el.style.transform }, { transform: "none" }], { duration: 260, easing: "cubic-bezier(.2,1.5,.4,1)" }); s.el.style.transform = ""; }
  };
  return {
    /** 刚拖完的那一下不算点击 */
    dragged: () => skip.current,
    bind: (id: number) => ({
      onPointerDown: (e: PointerEvent<HTMLElement>) => { if (enabled && e.button === 0) st.current = { id, x: e.clientX, y: e.clientY, el: e.currentTarget, on: false }; },
      onPointerMove: (e: PointerEvent<HTMLElement>) => {
        const s = st.current; if (!s) return;
        const dx = e.clientX - s.x, dy = e.clientY - s.y;
        if (!s.on) { if (Math.hypot(dx, dy) < 9) return; s.on = true; cue("lift"); try { s.el.setPointerCapture(e.pointerId); } catch {} s.el.classList.add("dragging"); }
        s.el.style.transform = `translate(${dx * 0.8}px,${dy > 0 ? dy * 0.3 : dy}px) rotate(${dx * 0.05}deg) scale(1.04)`;
        s.el.classList.toggle("armed", dy < -reach);
      },
      onPointerUp: (e: PointerEvent<HTMLElement>) => { e.currentTarget.classList.remove("armed"); end(e); },
      onPointerCancel: (e: PointerEvent<HTMLElement>) => { e.currentTarget.classList.remove("armed"); end(e, true); },
    }),
  };
}
