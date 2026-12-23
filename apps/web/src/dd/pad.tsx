/**
 * 秒懂的画板：Canvas 2D + Pointer Events。
 * 坐标存成 0..1000 的整数（正方形纸），与屏幕大小、像素密度、横竖屏无关。
 * 画作只在本机实时渲染；草稿定时整份上传给服务器存档（服务器不会转发给别人）。
 */
import React, { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef } from "react";
import { PAPER_W, PAPER_H, MAX_POINTS, MAX_STROKES, INK_COLORS, type Drawing, type Stroke } from "../../../../packages/doodle-dash/src/index.ts";

export const INK = "#1d1b1a";
export const PAPER = "#fffdf6";
const inkOf = (s: Stroke) => (s.e ? PAPER : INK_COLORS[s.c ?? 0] ?? INK);

function trace(g: CanvasRenderingContext2D, p: number[]) {
  const n = p.length / 2;
  g.beginPath();
  if (n === 1) {
    g.moveTo(p[0], p[1]);
    g.lineTo(p[0] + 0.01, p[1]);
    return;
  }
  g.moveTo(p[0], p[1]);
  for (let i = 1; i < n - 1; i++) {
    const x = p[i * 2],
      y = p[i * 2 + 1];
    g.quadraticCurveTo(x, y, (x + p[i * 2 + 2]) / 2, (y + p[i * 2 + 3]) / 2);
  }
  g.lineTo(p[n * 2 - 2], p[n * 2 - 1]);
}
export function strokeOn(g: CanvasRenderingContext2D, s: Stroke) {
  g.strokeStyle = inkOf(s);
  g.lineWidth = s.w;
  g.lineCap = "round";
  g.lineJoin = "round";
  trace(g, s.p);
  g.stroke();
}
/** 把一幅画整张画到 canvas 上（canvas 的像素尺寸任意，正方形） */
export function paintDrawing(c: HTMLCanvasElement, d: Drawing | null | undefined) {
  const g = c.getContext("2d");
  if (!g) return;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = PAPER;
  g.fillRect(0, 0, c.width, c.height);
  g.setTransform(c.width / PAPER_W, 0, 0, c.height / PAPER_H, 0, 0);
  for (const s of d?.strokes ?? []) strokeOn(g, s);
}
/** 一幅画重现一遍要多久：画得多的久一点 */
export const replayMs = (d: Drawing | null | undefined) => {
  const n = d?.strokes.reduce((a, s) => a + s.p.length / 2, 0) ?? 0;
  return n ? Math.min(1900, 650 + n * 5) : 0;
};
/** 只画出前 part（0..1）的笔迹 */
function paintPart(c: HTMLCanvasElement, d: Drawing, part: number) {
  let left = Math.ceil(d.strokes.reduce((a, s) => a + s.p.length / 2, 0) * part);
  const strokes: Stroke[] = [];
  for (const s of d.strokes) {
    if (left <= 0) break;
    const n = Math.min(left, s.p.length / 2);
    strokes.push(n * 2 === s.p.length ? s : { ...s, p: s.p.slice(0, n * 2) });
    left -= n;
  }
  paintDrawing(c, { rev: 0, strokes });
}
/** 只读的画（揭画、结算、回顾用）。replay 是开始重现前等的毫秒数：给了就按作画顺序一笔一笔画出来 */
export function Sketch({ drawing, className, label, replay }: { drawing: Drawing | null | undefined; className?: string; label?: string; replay?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ms = replay === undefined || matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : replayMs(drawing);
    let raf = 0,
      part = ms ? 0 : 1;
    const draw = () => {
      const w = Math.max(64, Math.round(c.clientWidth * Math.min(2, window.devicePixelRatio || 1)));
      if (c.width !== w) c.width = c.height = w;
      if (part >= 1 || !drawing) paintDrawing(c, drawing);
      else paintPart(c, drawing, part);
    };
    draw();
    if (ms) {
      const from = performance.now() + replay!;
      const step = (t: number) => {
        const f = Math.max(0, Math.min(1, (t - from) / ms));
        if (f > part) (part = f), draw();
        if (f < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }
    const ro = new ResizeObserver(draw);
    ro.observe(c);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
    // 画的内容不变就不重来（每次同步都会换一个新对象，靠 rev 认）
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawing?.rev, drawing?.strokes.length, replay]);
  return <canvas ref={ref} className={"dd-sketch " + (className ?? "")} aria-label={label ?? "画作"} role="img" />;
}
export function downloadDrawing(d: Drawing, name: string) {
  const c = document.createElement("canvas");
  c.width = c.height = 1200;
  paintDrawing(c, d);
  c.toBlob((b) => {
    if (!b) return;
    const url = URL.createObjectURL(b),
      a = document.createElement("a");
    a.href = url;
    a.download = name + ".png";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }, "image/png");
}

/** 电脑上的鼠标指针：和笔一样粗的圆点，橡皮是空心圈 */
function penCursor(width: number, color: string | null, paper: number) {
  const r = Math.max(2.5, Math.min(30, (width / PAPER_W) * paper) / 2),
    s = Math.ceil(r * 2 + 6),
    m = s / 2;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}"><circle cx="${m}" cy="${m}" r="${r}" fill="${color ?? "#ffffff99"}" stroke="${color ? "#fff" : "#333"}" stroke-width="1.2"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${m} ${m}, crosshair`;
}

export interface PadHandle {
  undo(): void;
  redo(): void;
  clear(): void;
  current(): Drawing;
}
export interface PadProps {
  initial: Drawing | null;
  /** 本机草稿键（刷新恢复） */
  draftKey: string;
  locked: boolean;
  tool: { eraser: boolean; width: number; color?: number };
  onChange?: (d: Drawing, info: { canUndo: boolean; canRedo: boolean }) => void;
  onStroke?: () => void;
  onLimit?: (reason: "strokes" | "points") => void;
}
const readDraft = (k: string): Drawing | null => {
  try {
    const t = localStorage.getItem(k);
    return t ? (JSON.parse(t) as Drawing) : null;
  } catch {
    return null;
  }
};
const writeDraft = (k: string, d: Drawing) => {
  try {
    localStorage.setItem(k, JSON.stringify(d));
  } catch {}
};
export function clearDrafts(prefix: string, keep?: string) {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k?.startsWith(prefix) && k !== keep) localStorage.removeItem(k);
    }
  } catch {}
}

export const Pad = forwardRef<PadHandle, PadProps>(function Pad(p, ref) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<Stroke[]>([]);
  const rev = useRef(0);
  const undoStack = useRef<Stroke[][]>([]);
  const redoStack = useRef<Stroke[][]>([]);
  const active = useRef<{ id: number; s: Stroke } | null>(null);
  const pointCount = useRef(0);
  const limitShown = useRef<"strokes" | "points" | null>(null);
  const props = useRef(p);
  props.current = p;
  // 落笔时量一次画布位置，作画中复用，避免每个采样点都强制浏览器重新排版
  const box = useRef<DOMRect | null>(null);

  const ctx = () => {
    const c = canvas.current!;
    const g = c.getContext("2d")!;
    g.setTransform(c.width / PAPER_W, 0, 0, c.height / PAPER_H, 0, 0);
    return g;
  };
  const redraw = () => {
    if (canvas.current) paintDrawing(canvas.current, { strokes: strokes.current, rev: 0 });
  };
  const emit = () => {
    const d = { strokes: strokes.current, rev: rev.current };
    writeDraft(props.current.draftKey, d);
    props.current.onChange?.(d, { canUndo: undoStack.current.length > 0, canRedo: redoStack.current.length > 0 });
  };
  const commit = (next: Stroke[]) => {
    undoStack.current.push(strokes.current);
    if (undoStack.current.length > 80) undoStack.current.shift();
    redoStack.current = [];
    strokes.current = next;
    pointCount.current = next.reduce((sum, stroke) => sum + stroke.p.length / 2, 0);
    limitShown.current = null;
    rev.current++;
    emit();
  };

  // 初始内容：服务器存档与本机草稿取较新的那份
  useEffect(() => {
    const local = readDraft(p.draftKey);
    const best = local && (!p.initial || local.rev > p.initial.rev) ? local : p.initial;
    strokes.current = best?.strokes ?? [];
    pointCount.current = strokes.current.reduce((sum, stroke) => sum + stroke.p.length / 2, 0);
    limitShown.current = null;
    rev.current = best?.rev ?? 0;
    undoStack.current = [];
    redoStack.current = [];
    redraw();
    emit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.draftKey]);

  // 按显示尺寸与像素密度设置画布分辨率（上限 2 倍，省内存）
  useLayoutEffect(() => {
    const c = canvas.current!;
    const fit = () => {
      const w = Math.round(c.clientWidth * Math.min(2, window.devicePixelRatio || 1));
      if (w > 0 && c.width !== w) {
        c.width = c.height = w;
        redraw();
      }
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(c);
    return () => ro.disconnect();
  }, []);

  useImperativeHandle(ref, () => ({
    undo() {
      const prev = undoStack.current.pop();
      if (!prev) return;
      redoStack.current.push(strokes.current);
      strokes.current = prev;
      pointCount.current = prev.reduce((sum, stroke) => sum + stroke.p.length / 2, 0);
      limitShown.current = null;
      rev.current++;
      redraw();
      emit();
    },
    redo() {
      const next = redoStack.current.pop();
      if (!next) return;
      undoStack.current.push(strokes.current);
      strokes.current = next;
      pointCount.current = next.reduce((sum, stroke) => sum + stroke.p.length / 2, 0);
      limitShown.current = null;
      rev.current++;
      redraw();
      emit();
    },
    clear() {
      if (!strokes.current.length) return;
      commit([]);
      redraw();
    },
    current: () => ({ strokes: strokes.current, rev: rev.current }),
  }));

  const point = (e: PointerEvent | React.PointerEvent) => {
    const r = box.current ?? canvas.current!.getBoundingClientRect();
    const x = Math.round(((e.clientX - r.left) / r.width) * PAPER_W);
    const y = Math.round(((e.clientY - r.top) / r.height) * PAPER_H);
    return [Math.max(0, Math.min(PAPER_W, x)), Math.max(0, Math.min(PAPER_H, y))] as const;
  };
  const extend = (e: PointerEvent) => {
    const a = active.current;
    if (!a) return;
    const list = (e as PointerEvent).getCoalescedEvents?.() ?? [e];
    const g = ctx();
    for (const ev of list.length ? list : [e]) {
      const [x, y] = point(ev);
      const pts = a.s.p;
      const lx = pts[pts.length - 2],
        ly = pts[pts.length - 1];
      if (Math.abs(x - lx) + Math.abs(y - ly) < 3) continue;
      if (pointCount.current + pts.length / 2 >= MAX_POINTS) {
        if (limitShown.current !== "points") {
          limitShown.current = "points";
          props.current.onLimit?.("points");
        }
        break;
      }
      // 增量绘制：从上个中点画到新中点
      const n = pts.length / 2;
      g.strokeStyle = inkOf(a.s);
      g.lineWidth = a.s.w;
      g.lineCap = "round";
      g.lineJoin = "round";
      g.beginPath();
      if (n === 1) g.moveTo(lx, ly);
      else g.moveTo((pts[pts.length - 4] + lx) / 2, (pts[pts.length - 3] + ly) / 2);
      g.quadraticCurveTo(lx, ly, (lx + x) / 2, (ly + y) / 2);
      g.stroke();
      pts.push(x, y);
    }
  };
  const end = () => {
    const a = active.current;
    if (!a) return;
    active.current = null;
    box.current = null;
    const pts = a.s.p;
    if (pts.length >= 4) {
      // 补上最后半段
      const g = ctx();
      g.strokeStyle = inkOf(a.s);
      g.lineWidth = a.s.w;
      g.lineCap = "round";
      g.beginPath();
      const n = pts.length;
      g.moveTo((pts[n - 4] + pts[n - 2]) / 2, (pts[n - 3] + pts[n - 1]) / 2);
      g.lineTo(pts[n - 2], pts[n - 1]);
      g.stroke();
    }
    commit([...strokes.current, a.s]);
    props.current.onStroke?.();
  };

  useEffect(() => {
    const c = canvas.current!;
    const move = (e: PointerEvent) => {
      if (active.current?.id === e.pointerId) {
        e.preventDefault();
        extend(e);
      }
    };
    const up = (e: PointerEvent) => {
      if (active.current?.id === e.pointerId) end();
    };
    c.addEventListener("pointermove", move, { passive: false });
    c.addEventListener("pointerup", up);
    c.addEventListener("pointercancel", up);
    c.addEventListener("lostpointercapture", up);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    window.addEventListener("blur", end);
    return () => {
      c.removeEventListener("pointermove", move);
      c.removeEventListener("pointerup", up);
      c.removeEventListener("pointercancel", up);
      c.removeEventListener("lostpointercapture", up);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      window.removeEventListener("blur", end);
    };
  }, []);
  useEffect(() => {
    if (p.locked && active.current) end();
  }, [p.locked]);

  return (
    <canvas
      ref={canvas}
      className={"dd-pad" + (p.locked ? " locked" : "")}
      style={p.locked ? undefined : { cursor: penCursor(p.tool.width, p.tool.eraser ? null : INK_COLORS[p.tool.color ?? 0], canvas.current?.clientWidth ?? 500) }}
      onPointerDown={(e) => {
        if (active.current && (active.current.id === e.pointerId || !canvas.current!.hasPointerCapture(active.current.id))) end();
        if (props.current.locked || active.current || (e.pointerType === "mouse" && e.button !== 0)) return;
        if (strokes.current.length >= MAX_STROKES || pointCount.current >= MAX_POINTS) {
          const reason = strokes.current.length >= MAX_STROKES ? "strokes" : "points";
          if (limitShown.current !== reason) {
            limitShown.current = reason;
            props.current.onLimit?.(reason);
          }
          return;
        }
        e.preventDefault();
        canvas.current!.setPointerCapture(e.pointerId);
        box.current = canvas.current!.getBoundingClientRect();
        const [x, y] = point(e);
        const t = props.current.tool; const s: Stroke = { w: t.width, ...(t.eraser ? { e: 1 as const } : t.color ? { c: t.color } : {}), p: [x, y] };
        active.current = { id: e.pointerId, s };
        // 点一下也要留下一个点
        const g = ctx();
        g.fillStyle = inkOf(s);
        g.beginPath();
        g.arc(x, y, s.w / 2, 0, Math.PI * 2);
        g.fill();
      }}
      onContextMenu={(e) => e.preventDefault()}
    />
  );
});
