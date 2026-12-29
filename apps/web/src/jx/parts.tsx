/** JinxO 的零件：答题板、格子手势、排版测量和飞行动画。 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ROW_BONUS, COL_BONUS } from "../../../../packages/jinxo/src/index.ts";
import type { JXSnapshot } from "../../../../packages/shared/src/jx-protocol.ts";
import type { useJXRoom } from "./jx-net.ts";
import { StarBadge } from "./Art.tsx";
import { cue } from "./sfx.ts";

export type Room = ReturnType<typeof useJXRoom>;
export type View = NonNullable<JXSnapshot["view"]>;
export type Cell = View["boards"][number][number];
export type NameOf = (i: number) => string;

export const calm = () => document.documentElement.dataset.motion === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches;
export const listed = (a: string[], max = 3) => (a.length > max ? `${a.slice(0, max - 1).join("、")} 等 ${a.length} 人` : a.join("、"));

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

/** 字放进 w×h 的格子里最大能多大：照着浏览器的断行一个字一个字排，汉字一格宽，字母数字约 0.64 格 */
export function fitText(text: string, w: number, h: number, max = 26, min = 9) {
  const units = [...text].map((c) => (c.charCodeAt(0) < 0x2e80 ? 0.64 : 1));
  for (let f = max; f > min; f--) {
    let lines = 1, x = 0;
    for (const u of units) { if ((x + u) * f > w) { lines++; x = 0; } x += u; }
    if (f <= w && lines * f * 1.16 <= h) return f;
  }
  return min;
}
/** 马克笔画的圈，按格子的实际大小算，两端错开一点才像手画的 */
function ringPath(w: number, h: number) {
  const x = (k: number) => (k * w).toFixed(1), y = (k: number) => (k * h).toFixed(1);
  return `M${x(0.6)} ${y(0.05)}C${x(0.28)} ${y(-0.01)} ${x(0.03)} ${y(0.2)} ${x(0.03)} ${y(0.5)}S${x(0.27)} ${y(0.96)} ${x(0.52)} ${y(0.96)}S${x(0.98)} ${y(0.78)} ${x(0.97)} ${y(0.48)}S${x(0.72)} ${y(0.05)} ${x(0.42)} ${y(0.1)}`;
}

/** 答题板外框占的地方：格子之外还要留多少宽和高（右边、下边是加分圆牌） */
export const FRAME = { x: 54, y: 52 };
/** W×H 里能放多大的格子 */
export function boardSize(W: number, H: number, maxW = 168, compact = false) {
  let cw = Math.min(maxW, (W - FRAME.x) / 3), ch = Math.min(cw * 0.92, (H - FRAME.y) / 3);
  if (!compact) cw = Math.min(cw, ch * 1.9);
  return { cw: Math.max(40, Math.floor(cw)), ch: Math.max(28, Math.floor(ch)) };
}

export function Board({ cells, cw, ch, bind, picked, hot, drafts, rows, cols, label, over, justMarked }: {
  cells: Cell[]; cw: number; ch: number;
  bind?: (i: number) => object;
  picked?: number | null; hot?: Set<number>; drafts?: Set<number>; over?: number | null;
  /** 已经连成的行、列（结算时逐条亮） */
  rows?: Set<number>; cols?: Set<number>;
  justMarked?: Set<number>;
  label?: string;
}) {
  return (
    <div className="jx-board" aria-label={label} style={{ "--cw": cw + "px", "--ch": ch + "px" } as CSSProperties}>
      <div className="jx-grid">
        {cells.map((c, i) => {
          const hidden = !!c && "hidden" in c && !!c.hidden, text = c && !hidden ? c.text : "";
          const lit = rows?.has(Math.floor(i / 3)) || cols?.has(i % 3);
          const cls = ["jx-cell", c ? "t" + c.topic : "empty", c?.mark ?? "", c?.star ? "star" : "", picked === i ? "picked" : "", hot ? (hot.has(i) ? "hot" : "dim") : "", drafts?.has(i) ? "draft" : "", over === i ? "over" : "", lit ? "lit" : "", justMarked?.has(i) ? "new" : ""].filter(Boolean).join(" ");
          const inner = (
            <>
              <span className="jx-word" style={{ fontSize: fitText(text || "　", cw - 14, ch - 10, cw > 150 ? 34 : 26) }}>{text}</span>
              {c?.mark === "circle" && <svg className="jx-ring" viewBox={`0 0 ${cw + 8} ${ch + 10}`} aria-label="圈"><path pathLength={1} d={ringPath(cw + 8, ch + 10)} /></svg>}
              {c?.star && <StarBadge />}
            </>
          );
          return bind
            ? <button type="button" key={i} data-cell={i} className={cls} aria-label={text || (c ? "写着答案" : `第 ${i + 1} 格，空着`)} {...bind(i)}>{inner}</button>
            : <div key={i} data-cell={i} className={cls}>{inner}</div>;
        })}
      </div>
      <div className="jx-bonus rows">{ROW_BONUS.map((b, i) => <b key={i} className={rows?.has(i) ? "lit" : ""} title={`这一行全圈加 ${b} 分`}>{rows?.has(i) ? "+" : ""}{b}</b>)}</div>
      <div className="jx-bonus cols">{COL_BONUS.map((b, i) => <b key={i} className={cols?.has(i) ? "lit" : ""} title={`这一列全圈加 ${b} 分`}>{cols?.has(i) ? "+" : ""}{b}</b>)}</div>
    </div>
  );
}
/** 别人的板缩成 9 个小方块：圈、叉、星一眼能看出来 */
export function MiniBoard({ cells }: { cells: Cell[] }) {
  return <span className="jx-mini" aria-hidden="true">{cells.map((c, i) => <i key={i} className={c ? (c.star ? "star" : c.mark === "open" ? "t" + c.topic : c.mark) : ""} />)}</span>;
}
export const fullLines = (b: Cell[]) => {
  const on = (i: number) => b[i]?.mark === "circle";
  return { rows: [0, 1, 2].filter((r) => [0, 1, 2].every((c) => on(r * 3 + c))), cols: [0, 1, 2].filter((c) => [0, 1, 2].every((r) => on(r * 3 + c))) };
};

/** 倒计时小圆牌；urgent 时最后 5 秒出声 */
export function Countdown({ deadline, offset, urgent }: { deadline: number | null; offset: number; urgent?: boolean }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!deadline) return; setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, [deadline]);
  const left = deadline ? Math.max(0, Math.ceil((deadline - now - offset) / 1000)) : 0;
  useEffect(() => { if (urgent && left > 0 && left <= 5) cue("tick"); }, [left, urgent]);
  if (!deadline) return null;
  return <span className={"jx-timer" + (left <= 8 ? " low" : "")} role="timer" aria-label={`剩 ${left} 秒`}>{left}</span>;
}

export const rectOf = (sel: string, root: ParentNode | null = document) => root?.querySelector(sel)?.getBoundingClientRect();
/** 在 host 里放一个临时小东西，从 a 抛到 b */
export function toss(host: HTMLElement | null, cls: string, text: string, a: DOMRect | undefined, b: DOMRect | undefined, o: { ms?: number; delay?: number; k0?: number; k1?: number; spin?: number; done?: () => void } = {}) {
  if (!host || !a || !b || calm()) return o.done?.();
  const h = host.getBoundingClientRect(), el = document.createElement("i");
  el.className = "jx-toss " + cls; el.textContent = text; el.setAttribute("aria-hidden", "true");
  host.append(el);
  const p = (r: DOMRect) => [r.left - h.left + r.width / 2, r.top - h.top + r.height / 2], [ax, ay] = p(a), [bx, by] = p(b);
  const at = (x: number, y: number, k: number, r: number) => `translate(-50%,-50%) translate(${x}px,${y}px) scale(${k}) rotate(${r}deg)`;
  const s = o.spin ?? 10, up = Math.min(80, 20 + Math.hypot(bx - ax, by - ay) * 0.16);
  el.animate(
    [
      { transform: at(ax, ay, o.k0 ?? 0.5, -s), opacity: 0 },
      { transform: at(ax + (bx - ax) * 0.12, ay + (by - ay) * 0.12 - up * 0.5, 1.12, -s * 0.8), opacity: 1, offset: 0.18 },
      { transform: at(ax + (bx - ax) * 0.6, ay + (by - ay) * 0.6 - up, 1.1, s * 0.4), opacity: 1, offset: 0.6 },
      { transform: at(bx, by, o.k1 ?? 1, 0), opacity: 1 },
    ],
    { duration: o.ms ?? 460, delay: o.delay ?? 0, easing: "cubic-bezier(.4,.1,.5,1)", fill: "both" },
  ).finished.then(() => { el.remove(); o.done?.(); }, () => el.remove());
}

/** 格子上的手势：点、拖。拖的时候跟着手走，松手把落点交给 onDrop，返回 true 表示收下了。 */
export function useCellGesture(o: { onTap: (i: number, el: HTMLElement) => void; canDrag?: (i: number) => boolean; onOver?: (el: Element | null) => void; onDrop?: (i: number, over: Element | null, dy: number) => boolean }) {
  const now = useRef(o); now.current = o;
  const g = useRef<{ i: number; el: HTMLElement; x: number; y: number; id: number; drag: boolean } | null>(null), skip = useRef(false);
  const under = (el: HTMLElement, x: number, y: number) => { el.style.pointerEvents = "none"; const r = document.elementFromPoint(x, y); el.style.pointerEvents = ""; return r; };
  const reset = (el: HTMLElement) => { el.classList.remove("drag"); el.style.transform = ""; };
  return (i: number) => ({
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      if (e.button || g.current) return;
      skip.current = false;
      if (e.pointerType === "mouse") try { e.currentTarget.setPointerCapture(e.pointerId); } catch {} // 鼠标甩得快会一步离开格子，先抓住
      g.current = { i, el: e.currentTarget, x: e.clientX, y: e.clientY, id: e.pointerId, drag: false };
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      const s = g.current;
      if (!s || s.id !== e.pointerId) return;
      const x = e.clientX - s.x, y = e.clientY - s.y;
      if (!s.drag) {
        if (Math.hypot(x, y) < 9 || !now.current.onDrop || !now.current.canDrag?.(i)) return;
        s.drag = true; skip.current = true;
        try { s.el.setPointerCapture(s.id); } catch {}
        s.el.classList.add("drag"); cue("pick");
      }
      s.el.style.transform = `translate(${x}px,${y}px) scale(1.08) rotate(${Math.max(-6, Math.min(6, x / 22))}deg)`;
      now.current.onOver?.(under(s.el, e.clientX, e.clientY));
    },
    onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
      const s = g.current;
      if (!s || s.id !== e.pointerId) return;
      g.current = null;
      if (!s.drag) return;
      const over = under(s.el, e.clientX, e.clientY), from = s.el.style.transform;
      now.current.onOver?.(null);
      const ok = now.current.onDrop!(i, over, e.clientY - s.y);
      reset(s.el);
      if (!ok && !calm()) { cue("back"); s.el.animate([{ transform: from, zIndex: 20 }, { transform: "none", zIndex: 20 }], { duration: 240, easing: "cubic-bezier(.2,.9,.3,1.15)" }); }
    },
    onPointerCancel: () => { const s = g.current; g.current = null; if (s) { reset(s.el); now.current.onOver?.(null); } },
    onClick: (e: React.MouseEvent<HTMLElement>) => { if (skip.current) { skip.current = false; return; } now.current.onTap(i, e.currentTarget); },
  });
}

export function Sheet({ title, onClose, children }: { title: ReactNode; onClose: () => void; children: ReactNode }) {
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && onClose(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); });
  return (
    <div className="jx-sheet" role="dialog" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="jx-sheet-body">
        <div className="jx-row"><h2>{title}</h2><button type="button" className="jx-quiet" onClick={onClose}>关闭</button></div>
        {children}
      </div>
    </div>
  );
}
