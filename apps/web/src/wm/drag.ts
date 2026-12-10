/**
 * 文字麻将：拖动排序（手牌、胡牌摆牌共用）。
 * 按住一张牌移动超过几个像素就开始拖，经过别的牌时实时换位；其余牌用 FLIP 平滑滑到新位置。
 * 没有拖动就当作点击，交给牌自己的 onClick。
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { feel } from "../drawing/feel.ts";
import { reducedMotion } from "./fx.ts";

const START_PX = 6;
/** 两次换位之间至少隔这么久，避免手指停在两张牌交界处来回抖 */
const SWAP_GAP_MS = 70;

export function useReorder(order: number[], setOrder: (next: number[]) => void, opts: { group: string; enabled?: boolean }) {
  const enabled = opts.enabled ?? true;
  const els = useRef(new Map<number, HTMLElement>());
  const before = useRef<Map<number, DOMRect> | null>(null);
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean; at: number } | null>(null);
  const justDragged = useRef(false);
  const detach = useRef<(() => void) | null>(null);
  useEffect(() => () => detach.current?.(), []);
  const orderRef = useRef(order);
  orderRef.current = order;
  const [dragId, setDragId] = useState<number | null>(null);

  // FLIP：换位后，从旧位置滑到新位置
  const key = order.join(",");
  useLayoutEffect(() => {
    const prev = before.current;
    before.current = null;
    if (!prev || reducedMotion()) return;
    for (const [id, el] of els.current) {
      const a = prev.get(id);
      if (!a) continue;
      const b = el.getBoundingClientRect();
      const dx = a.left - b.left;
      const dy = a.top - b.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
      el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "translate(0, 0)" }], { duration: 220, easing: "cubic-bezier(.2,.9,.25,1.08)" });
    }
  }, [key]);

  const snapshot = () => {
    const m = new Map<number, DOMRect>();
    for (const [id, el] of els.current) m.set(id, el.getBoundingClientRect());
    before.current = m;
  };

  /** 换位：把 id 放到 to 位置（外部也能用，比如点选换位） */
  const move = (id: number, to: number) => {
    const o = orderRef.current;
    const from = o.indexOf(id);
    if (from < 0 || from === to || to < 0 || to >= o.length) return;
    snapshot();
    const next = o.filter((x) => x !== id);
    next.splice(to, 0, id);
    setOrder(next);
  };

  const bind = (id: number) => ({
    ref: (el: HTMLElement | null) => { if (el) els.current.set(id, el); else els.current.delete(id); },
    "data-drag-group": opts.group,
    "data-drag-id": id,
    onPointerDown: (e: React.PointerEvent) => {
      if (!enabled || (e.pointerType === "mouse" && e.button !== 0)) return;
      drag.current = { id, x: e.clientX, y: e.clientY, moved: false, at: 0 };
      // 不让鼠标拖动时顺带选中文字（选中会把牌涂成深色）
      if (e.pointerType === "mouse") e.preventDefault();
      // 换位时 React 会挪动 DOM 节点，元素上的指针捕获会丢；所以拖动过程听整个窗口
      const pid = e.pointerId;
      const onMove = (ev: PointerEvent) => {
        if (ev.pointerId !== pid) return;
        const d = drag.current;
        if (!d) return;
        if (!d.moved) {
          if (Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < START_PX) return;
          d.moved = true;
          setDragId(d.id);
          feel("select", { sound: false });
        }
        ev.preventDefault();
        tryMove(d.id, ev.clientX, ev.clientY, false);
      };
      const onUp = (ev: PointerEvent) => {
        if (ev.pointerId !== pid) return;
        const d = drag.current;
        if (d?.moved && ev.type === "pointerup") tryMove(d.id, ev.clientX, ev.clientY, true);
        stop();
        end();
      };
      const stop = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        detach.current = null;
      };
      detach.current?.();
      detach.current = stop;
      window.addEventListener("pointermove", onMove, { passive: false });
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    },
    onClickCapture: (e: React.MouseEvent) => {
      // 刚拖完松手会触发一次点击，吞掉它，免得误选
      if (justDragged.current) { e.stopPropagation(); e.preventDefault(); justDragged.current = false; }
    },
    className: dragId === id ? "wm-drag on" : "wm-drag",
  });

  /** 手指下面是哪张牌就换到哪：跳过正在拖的这张（它浮在上面、还可能在滑动动画里） */
  const tryMove = (id: number, x: number, y: number, force: boolean) => {
    const d = drag.current;
    if (!d) return;
    const now = performance.now();
    if (!force && now - d.at < SWAP_GAP_MS) return;
    const hit = document.elementsFromPoint(x, y)
      .map((el) => el.closest<HTMLElement>(`[data-drag-group="${opts.group}"]`))
      .find((el) => el && Number(el.dataset.dragId) !== id);
    if (!hit) return;
    const to = orderRef.current.indexOf(Number(hit.dataset.dragId));
    if (to < 0) return;
    d.at = now;
    feel("tap", { sound: false });
    move(id, to);
  };

  const end = () => {
    const d = drag.current;
    drag.current = null;
    if (d?.moved) {
      justDragged.current = true;
      setTimeout(() => { justDragged.current = false; }, 250);
      const el = els.current.get(d.id);
      if (el && !reducedMotion()) el.animate([{ transform: "scale(1.08)" }, { transform: "scale(.96)" }, { transform: "scale(1)" }], { duration: 260, easing: "ease-out" });
    }
    setDragId(null);
  };

  /** 整体换顺序（比如「整理」），也带滑动动画 */
  const setAll = (next: number[]) => { snapshot(); setOrder(next); };

  return { bind, move, setAll, dragId };
}
