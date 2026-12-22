import { useEffect, useRef } from "react";

/** 手牌手势：往上拖出手牌就拿起来，拖到人身上或桌面上松手；横着划还是滚动手牌，轻点照常选牌。 */
export type Drop = { seat: number | null; table: boolean };
type Hold = { id: number; el: HTMLElement; index: number; x: number; y: number; moved: boolean; last: number; tilt: number; ghost?: HTMLElement; box?: DOMRect };
export function useCardDrag(options: {
  enabled: (index: number) => boolean;
  start: (index: number) => void;
  over: (d: Drop | null) => void;
  drop: (d: Drop, index: number, from: DOMRect) => boolean;
}) {
  const live = useRef(options); live.current = options;
  const hold = useRef<Hold | null>(null), swallow = useRef(false);
  useEffect(() => () => { hold.current?.ghost?.remove(); hold.current = null; }, []);
  const find = (x: number, y: number, el: HTMLElement): Drop => {
    const seat = document.elementsFromPoint(x, y).filter(e => !el.contains(e)).map(e => e.closest<HTMLElement>("[data-seat]")).find(Boolean);
    const rail = el.closest(".ek-hand-rail")?.getBoundingClientRect();
    return { seat: seat ? Number(seat.dataset.seat) : null, table: !!rail && y < rail.top - 4 };
  };
  const end = (e: React.PointerEvent, cancel: boolean) => {
    const s = hold.current;
    if (!s || s.id !== e.pointerId) return;
    hold.current = null; live.current.over(null);
    if (!s.moved) return;
    swallow.current = true; setTimeout(() => { swallow.current = false; }, 0);
    const ghost = s.ghost!, took = !cancel && live.current.drop(find(e.clientX, e.clientY, s.el), s.index, ghost.getBoundingClientRect());
    const done = () => { ghost.remove(); s.el.classList.remove("is-dragging"); };
    // 打出去的由演出接着飞；没打成就飞回手里
    if (took || !ghost.animate) done();
    else ghost.animate([{ transform: ghost.style.transform }, { transform: "none" }], { duration: 260, easing: "cubic-bezier(.2,1.2,.3,1)" }).finished.then(done, done);
  };
  return {
    bind: (index: number) => ({
      onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
        if (e.button || !live.current.enabled(index)) return;
        hold.current = { id: e.pointerId, el: e.currentTarget, index, x: e.clientX, y: e.clientY, moved: false, last: e.clientX, tilt: 0 };
        // 触屏本来就锁在按下的那张牌上；鼠标甩得快会先滑到别的牌，也要锁住
        if (e.pointerType === "mouse") e.currentTarget.setPointerCapture?.(e.pointerId);
      },
      onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
        const s = hold.current;
        if (!s || s.id !== e.pointerId) return;
        const dx = e.clientX - s.x, dy = e.clientY - s.y;
        if (!s.moved) {
          if (dy > -10 || Math.abs(dx) > -dy * 1.4) { if (Math.abs(dx) > 14) hold.current = null; return; }
          s.moved = true; s.el.setPointerCapture?.(e.pointerId); s.box = s.el.getBoundingClientRect();
          // 手牌栏会裁掉伸出去的部分，所以拖的是一张盖在最上层的替身
          const img = s.el.querySelector("img"), g = document.createElement("div");
          g.className = "ek-ghost"; if (img) g.append(img.cloneNode());
          Object.assign(g.style, { left: s.box.left + "px", top: s.box.top + "px", width: s.box.width + "px" });
          document.body.append(g); s.ghost = g; s.el.classList.add("is-dragging"); live.current.start(s.index);
        }
        s.tilt = s.tilt * .8 + Math.max(-14, Math.min(14, (e.clientX - s.last) * 1.1)) * .2; s.last = e.clientX;
        s.ghost!.style.transform = `translate(${dx}px,${dy}px) rotate(${s.tilt.toFixed(2)}deg) scale(1.08)`;
        live.current.over(find(e.clientX, e.clientY, s.el));
      },
      onPointerUp: (e: React.PointerEvent<HTMLElement>) => end(e, false),
      onPointerCancel: (e: React.PointerEvent<HTMLElement>) => end(e, true),
    }),
    /** 拖完松手时浏览器还会补一次点击，吞掉它 */
    swallow: () => swallow.current,
  };
}
