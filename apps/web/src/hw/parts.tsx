/** 画物语的零件：卡牌、大图、排版和飞行动画。 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { CARD_BY_ID } from "../../../../packages/hua-wu-yu/src/index.ts";
import { cue } from "./sfx.ts";

/** 玩家颜色：头像、选票都用它 */
const INKS = ["#d2483f", "#3b78cf", "#d98f12", "#2f9a63", "#8d57c4", "#e0702c", "#1f97a8", "#c74f86", "#7b8f2c", "#5a63d8", "#a8683a", "#269f8c"];
export const ink = (i: number) => INKS[i % INKS.length];
export const pc = (i: number) => ({ "--pc": ink(i) }) as CSSProperties;
export const calm = () => document.documentElement.dataset.motion === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches;
export const artUrl = (id: string) => `/assets/hua-wu-yu/cards/${id}-512.webp`;

/** 一张图：有插画显示插画，图坏了显示题材文字 */
export function Card({ id, tag, className = "", children, ...rest }: { id: string; tag?: ReactNode; className?: string; children?: ReactNode } & Omit<React.HTMLAttributes<HTMLElement>, "id">) {
  const info = CARD_BY_ID.get(id);
  const [broken, setBroken] = useState(false);
  const body = (
    <>
      {info?.art && !broken
        ? <img src={artUrl(id)} alt={info.concept || "画物语卡牌"} draggable={false} onError={() => setBroken(true)} />
        : <span className="hw-textcard"><q>{info?.concept ?? "（未知的卡）"}</q></span>}
      {tag && <span className="hw-card-tag">{tag}</span>}
      {children}
    </>
  );
  return rest.onClick || rest.onPointerDown
    ? <button type="button" className={"hw-card " + className} data-card={id} {...rest}>{body}</button>
    : <div className={"hw-card " + className} data-card={id} {...rest}>{body}</div>;
}
export const Back = ({ className = "" }: { className?: string }) => <span className={"hw-cardback " + className} aria-hidden="true" />;
export function Face({ i, name, small }: { i: number; name: string; small?: boolean }) {
  return <span className={"hw-face" + (small ? " small" : "")} style={pc(i)}>{[...name][0] ?? "?"}</span>;
}

/** n 张 2:3 的牌放进 W×H，below 是每张牌下面要留的高度；取让牌最大的列数 */
export function pack(n: number, W: number, H: number, gap = 8, below = 0, max = 400) {
  let best = { cols: 1, w: 0 };
  for (let c = 1; c <= n; c++) {
    const rows = Math.ceil(n / c);
    const w = Math.min((W - (c - 1) * gap) / c, ((H - (rows - 1) * gap) / rows - below) / 1.5, max);
    if (w > best.w + 0.5) best = { cols: c, w };
  }
  return { cols: best.cols, w: Math.max(26, Math.floor(best.w)) };
}
/** 元素的内框大小，跟着窗口和键盘变 */
export function useBox<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setBox((b) => (b.w === el.clientWidth && b.h === el.clientHeight ? b : { w: el.clientWidth, h: el.clientHeight }));
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, box] as const;
}

/** 让 el 从 from 的位置和大小飞到自己现在的位置 */
export function flyIn(el: HTMLElement | null, from: DOMRect | undefined, o: { ms?: number; delay?: number; turn?: number; lift?: number } = {}) {
  if (!el || !from || !from.width || calm()) return;
  const to = el.getBoundingClientRect();
  if (!to.width) return;
  const x = from.left + from.width / 2 - to.left - to.width / 2, y = from.top + from.height / 2 - to.top - to.height / 2, k = from.width / to.width;
  el.animate(
    [
      { transform: `translate(${x}px,${y}px) scale(${k}) rotate(${o.turn ?? 0}deg)`, zIndex: 30 },
      { transform: `translate(${x * 0.36}px,${y * 0.36 - (o.lift ?? 26)}px) scale(${(k + 1) / 2 + 0.06}) rotate(${(o.turn ?? 0) * -0.3}deg)`, zIndex: 30, offset: 0.6 },
      { transform: "none", zIndex: 30 },
    ],
    { duration: o.ms ?? 420, delay: o.delay ?? 0, easing: "cubic-bezier(.3,.6,.3,1)", fill: "backwards" },
  );
}
/** 在 host 里放一个临时小东西，从 a 抛到 b */
export function toss(host: HTMLElement | null, cls: string, a: DOMRect | undefined, b: DOMRect | undefined, o: { ms?: number; delay?: number; html?: string; color?: string; k0?: number; k1?: number; spin?: number; done?: () => void } = {}) {
  if (!host || !a || !b || calm()) return o.done?.();
  const h = host.getBoundingClientRect(), el = document.createElement("i");
  el.className = "hw-toss " + cls; el.textContent = o.html ?? ""; if (o.color) el.style.setProperty("--pc", o.color);
  host.append(el);
  const p = (r: DOMRect) => [r.left - h.left + r.width / 2, r.top - h.top + r.height / 2], [ax, ay] = p(a), [bx, by] = p(b);
  const at = (x: number, y: number, k: number, r: number) => `translate(-50%,-50%) translate(${x}px,${y}px) scale(${k}) rotate(${r}deg)`;
  const s = o.spin ?? 0, up = Math.min(90, 24 + Math.hypot(bx - ax, by - ay) * 0.18);
  el.animate(
    [
      { transform: at(ax, ay, o.k0 ?? 0.4, -s), opacity: 0 },
      { transform: at(ax + (bx - ax) * 0.15, ay + (by - ay) * 0.15 - up * 0.6, 1.2, -s * 0.7), opacity: 1, offset: 0.2 },
      { transform: at(ax + (bx - ax) * 0.62, ay + (by - ay) * 0.62 - up, 1.15, -s * 0.2), opacity: 1, offset: 0.62 },
      { transform: at(bx, by, o.k1 ?? 1, 0), opacity: 1 },
    ],
    { duration: o.ms ?? 560, delay: o.delay ?? 0, easing: "cubic-bezier(.4,.1,.5,1)", fill: "both" },
  ).finished.then(() => { el.remove(); o.done?.(); }, () => el.remove());
}
export const rectOf = (sel: string, root: ParentNode | null = document) => root?.querySelector(sel)?.getBoundingClientRect();

export interface PreviewAction { label: string; disabled?: string; run?: () => void }
/** 看大图：从牌的位置放大出来，左右滑着换，往下拉或点空白关掉 */
export function Preview({ ids, index, onIndex, onClose, action, tags, clue }: { ids: string[]; index: number; onIndex: (i: number) => void; onClose: () => void; action?: (i: number) => PreviewAction; tags?: (i: number) => ReactNode; clue?: string }) {
  const a = action?.(index);
  const card = useRef<HTMLDivElement>(null), root = useRef<HTMLDivElement>(null), start = useRef<{ x: number; y: number } | null>(null);
  const go = (d: number) => { if (ids[index + d] !== undefined) { cue("back"); onIndex(index + d); } };
  useLayoutEffect(() => {
    flyIn(card.current, Array.from(document.querySelectorAll<HTMLElement>(".hw-app .hw-card")).find((c) => c.dataset.card === ids[index] && !root.current?.contains(c))?.getBoundingClientRect(), { ms: 300, lift: 0 });
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); if (e.key === "ArrowLeft") go(-1); if (e.key === "ArrowRight") go(1); };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  });
  const move = (x: number, y: number) => { if (card.current) card.current.style.transform = x || y ? `translate(${x}px,${Math.max(0, y)}px) rotate(${x / 26}deg)` : ""; };
  return (
    <div ref={root} className="hw-preview" role="dialog" aria-label="看大图" onClick={(e) => e.target === e.currentTarget && onClose()}
      onPointerDown={(e) => { if (!(e.target as Element).closest("button")) start.current = { x: e.clientX, y: e.clientY }; }}
      onPointerMove={(e) => { const s = start.current; if (s) { const x = e.clientX - s.x, y = e.clientY - s.y; Math.abs(x) > Math.abs(y) ? move(x, 0) : move(0, y); } }}
      onPointerCancel={() => { start.current = null; move(0, 0); }}
      onPointerUp={(e) => {
        const s = start.current; start.current = null; move(0, 0);
        if (!s) return;
        const x = e.clientX - s.x, y = e.clientY - s.y;
        if (Math.abs(x) > 50 && Math.abs(x) > Math.abs(y)) go(x > 0 ? -1 : 1); else if (y > 90) onClose();
      }}>
      {clue && <q className="hw-preview-clue">{clue}</q>}
      <div className="hw-preview-card" ref={card}><Card key={ids[index]} id={ids[index]} className="big" tag={tags?.(index)} /></div>
      {ids.length > 1 && <div className="hw-preview-bar">
        <button type="button" className="hw-ghost" disabled={index === 0} onClick={() => go(-1)}>‹ 上一张</button>
        <span>{index + 1} / {ids.length}</span>
        <button type="button" className="hw-ghost" disabled={index === ids.length - 1} onClick={() => go(1)}>下一张 ›</button>
      </div>}
      <div className="hw-preview-actions">
        {a && <button type="button" className="hw-primary" disabled={!!a.disabled || !a.run} onClick={() => { onClose(); a.run?.(); }}>{a.disabled ?? a.label}</button>}
        <button type="button" className="hw-secondary" onClick={onClose}>关闭大图</button>
      </div>
    </div>
  );
}

/**
 * 牌上的手势：点、长按看大图、拖。拖的时候牌跟着手走，放手时把落点交给 onDrop，返回 true 表示收下了。
 */
export function useCardGesture(o: { onTap: (i: number, el: HTMLElement) => void; onHold?: (i: number) => void; onDrag?: (on: boolean, over: Element | null) => void; onDrop?: (i: number, over: Element | null, dy: number, el: HTMLElement) => boolean; canDrag?: (i: number) => boolean }) {
  const now = useRef(o); now.current = o;
  const g = useRef<{ i: number; el: HTMLElement; x: number; y: number; id: number; drag: boolean; held: boolean; t: ReturnType<typeof setTimeout>; px: number } | null>(null);
  const skipClick = useRef(false);
  const under = (el: HTMLElement, x: number, y: number) => { el.style.pointerEvents = "none"; const r = document.elementFromPoint(x, y); el.style.pointerEvents = ""; return r; };
  const reset = (el: HTMLElement) => { el.classList.remove("drag"); el.style.transform = ""; el.style.transition = ""; };
  useEffect(() => () => { if (g.current) clearTimeout(g.current.t); }, []);
  return (i: number) => ({
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (e.button || g.current) return;
      skipClick.current = false;
      const el = e.currentTarget, id = e.pointerId;
      if (e.pointerType === "mouse") try { el.setPointerCapture(id); } catch {} // 鼠标甩得快会一步离开牌，先抓住才收得到后面的移动和松手
      g.current = { i, el, x: e.clientX, y: e.clientY, id, drag: false, held: false, px: e.clientX, t: setTimeout(() => { const s = g.current; if (s && !s.drag && now.current.onHold) { s.held = true; skipClick.current = true; now.current.onHold(i); } }, 420) };
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const s = g.current;
      if (!s || s.id !== e.pointerId || s.held) return;
      const x = e.clientX - s.x, y = e.clientY - s.y;
      if (!s.drag) {
        if (Math.hypot(x, y) < 9) return;
        clearTimeout(s.t);
        if (!now.current.onDrop || now.current.canDrag?.(i) === false) return;
        s.drag = true; skipClick.current = true;
        try { s.el.setPointerCapture(s.id); } catch {}
        s.el.classList.add("drag"); cue("pick");
      }
      const tilt = Math.max(-14, Math.min(14, (e.clientX - s.px) * 1.6)); s.px = e.clientX;
      s.el.style.transform = `translate(${x}px,${y}px) scale(1.08) rotate(${tilt}deg)`;
      now.current.onDrag?.(true, under(s.el, e.clientX, e.clientY));
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      const s = g.current;
      if (!s || s.id !== e.pointerId) return;
      g.current = null; clearTimeout(s.t);
      if (!s.drag) return;
      const over = under(s.el, e.clientX, e.clientY);
      now.current.onDrag?.(false, null);
      const from = s.el.style.transform, ok = now.current.onDrop!(i, over, e.clientY - s.y, s.el);
      reset(s.el);
      if (!ok && !calm()) { cue("back"); s.el.animate([{ transform: from, zIndex: 40 }, { transform: "none", zIndex: 40 }], { duration: 260, easing: "cubic-bezier(.2,.9,.3,1.15)" }); }
    },
    onPointerCancel: () => { const s = g.current; g.current = null; if (s) { clearTimeout(s.t); reset(s.el); now.current.onDrag?.(false, null); } },
    onClick: (e: React.MouseEvent<HTMLElement>) => { if (skipClick.current) { skipClick.current = false; return; } now.current.onTap(i, e.currentTarget); },
  });
}
