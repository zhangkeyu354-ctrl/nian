import React, { memo, useLayoutEffect, useRef } from "react";
import { INK_WIDTHS, PAPER_HEIGHT, PAPER_WIDTH, visibleOps, type InkAction, type Point } from "../../../../packages/drawing-impostor/src/ink.ts";
import { diId } from "./net.ts";

type Pen = "brush" | "eraser" | "fill";
const PAPER = "#fffdf8";
const px = (p: Point) => [p[0] * PAPER_WIDTH / 1024, p[1] * PAPER_HEIGHT / 1024] as const;

function fillWithin(g: CanvasRenderingContext2D, pos: Point, rgb: string) {
  const [x, y] = px(pos);
  const w = PAPER_WIDTH, h = PAPER_HEIGHT;
  const origin = Math.min(h - 1, Math.floor(y)) * w + Math.min(w - 1, Math.floor(x));
  const image = g.getImageData(0, 0, w, h), data = image.data;
  const base = [data[origin * 4]!, data[origin * 4 + 1]!, data[origin * 4 + 2]!];
  const color = [1, 3, 5].map(i => parseInt(rgb.slice(i, i + 2), 16));
  if (base.every((n, i) => n === color[i])) return;
  const queue = new Uint32Array(w * h), seen = new Uint8Array(w * h);
  let head = 0, tail = 1;
  queue[0] = origin; seen[origin] = 1;
  for (; head < tail; head++) {
    const n = queue[head]!, o = n * 4;
    if (Math.abs(data[o]! - base[0]!) + Math.abs(data[o + 1]! - base[1]!) + Math.abs(data[o + 2]! - base[2]!) > 42) continue;
    data[o] = color[0]!; data[o + 1] = color[1]!; data[o + 2] = color[2]!;
    if (n % w && !seen[n - 1]) { seen[n - 1] = 1; queue[tail++] = n - 1; }
    if (n % w < w - 1 && !seen[n + 1]) { seen[n + 1] = 1; queue[tail++] = n + 1; }
    if (n >= w && !seen[n - w]) { seen[n - w] = 1; queue[tail++] = n - w; }
    if (n < w * (h - 1) && !seen[n + w]) { seen[n + w] = 1; queue[tail++] = n + w; }
  }
  g.putImageData(image, 0, 0);
}
const clear = (g: CanvasRenderingContext2D) => {
  g.fillStyle = PAPER; g.fillRect(0, 0, PAPER_WIDTH, PAPER_HEIGHT);
};
function paint(g: CanvasRenderingContext2D, op: InkAction, tracks: Map<string, Point>) {
  if (op.type === "fill") { fillWithin(g, op.point, op.color); return; }
  if (op.type !== "stroke") return;
  const p = op.points;
  if (!p.length) return;
  const last = tracks.get(op.stroke), first = last ?? p[0]!;
  const color = op.pen === "eraser" ? PAPER : op.color;
  g.strokeStyle = color; g.fillStyle = color; g.lineWidth = op.width;
  g.lineCap = "round"; g.lineJoin = "round";
  if (p.length === 1 && !last) {
    const [x, y] = px(first);
    g.beginPath(); g.arc(x, y, op.width / 2, 0, 2 * Math.PI); g.fill();
  } else {
    g.beginPath(); g.moveTo(...px(first));
    for (const point of p) g.lineTo(...px(point));
    g.stroke();
  }
  tracks.set(op.stroke, p.at(-1)!);
}
export const EmptyOps: InkAction[] = [];
type Active = { id: string; pointer: number; pen: "brush" | "eraser"; color: string; width: number; part: number; points: Point[]; last?: Point };
export function Paper({ ops = EmptyOps, local = EmptyOps, editable = false, blocked = false, label, color = "#292138", pen = "brush", width = INK_WIDTHS[1], submit }: {
  ops?: InkAction[]; local?: InkAction[]; editable?: boolean; blocked?: boolean; label: string;
  color?: string; pen?: Pen; width?: number; submit?: (a: InkAction) => boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null), overlay = useRef<HTMLCanvasElement>(null);
  const live = useRef<Active | null>(null);
  const tracks = useRef(new Map<string, Point>()), drawn = useRef<string[]>([]);
  // 落笔时量一次画纸位置，作画中复用：每次移动都量会在别人笔画刷新画面后强制浏览器重新排版
  const rect = useRef<DOMRect | null>(null);
  const latest = useRef({ editable, blocked, color, pen, width, submit });
  latest.current = { editable, blocked, color, pen, width, submit };
  useLayoutEffect(() => {
    const g = canvas.current?.getContext("2d", { willReadFrequently: true });
    if (!g) return;
    const seen = new Set(ops.map(x => x.id));
    const all = local.length ? [...ops, ...local.filter(o => !seen.has(o.id))] : ops;
    const prev = drawn.current;
    const extend = prev.length > 0 && prev.length <= all.length && prev.every((id, i) => all[i]?.id === id);
    const fresh = extend ? all.slice(prev.length) : all;
    if (!extend || fresh.some(x => x.type === "undo" || x.type === "clear")) {
      tracks.current.clear();
      clear(g);
      for (const op of visibleOps(all)) paint(g, op, tracks.current);
    } else for (const op of fresh) paint(g, op, tracks.current);
    drawn.current = all.map(o => o.id);
  }, [ops, local]);

  function point(e: { clientX: number; clientY: number }): Point {
    const box = rect.current ?? canvas.current!.getBoundingClientRect();
    const axis = (n: number) => Math.max(0, Math.min(1024, Math.round(n * 1024)));
    return [axis((e.clientX - box.left) / box.width), axis((e.clientY - box.top) / box.height)];
  }
  const clearOverlay = () => overlay.current?.getContext("2d")?.clearRect(0, 0, PAPER_WIDTH, PAPER_HEIGHT);
  function emit(done: boolean) {
    const s = live.current;
    if (!s) return;
    const send = latest.current.submit;
    if (!s.points.length && (!done || s.part === 0)) return;
    const action: InkAction = { type: "stroke", id: s.id + ":" + s.part,
      stroke: s.id, pen: s.pen, part: s.part, points: s.points.splice(0, 70), color: s.color, width: s.width, done: false };
    action.done = done && s.points.length === 0;
    if (send?.(action)) {
      s.part++;
      if (done && s.points.length) emit(true);
    }
    clearOverlay();
  }
  function finish() {
    if (live.current) { emit(true); live.current = null; clearOverlay(); }
    rect.current = null;
  }
  useLayoutEffect(() => {
    const task = window.setInterval(() => emit(false), 68);
    const hide = () => finish();
    window.addEventListener("pagehide", hide);
    return () => { window.clearInterval(task); window.removeEventListener("pagehide", hide); finish(); };
  }, []);
  useLayoutEffect(() => { if (!editable || blocked) finish(); }, [editable, blocked]);
  function down(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!editable || blocked || !e.isPrimary || e.button > 0 || live.current) return;
    e.preventDefault();
    rect.current = null;
    const p = point(e);
    if (pen === "fill") { submit?.({ id: diId(), type: "fill", color, point: p }); return; }
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* certain touch browsers capture implicitly */ }
    live.current = { id: diId(), pointer: e.pointerId, pen, color, width, part: 0, points: [p], last: p };
    rect.current = e.currentTarget.getBoundingClientRect();
    const g = overlay.current?.getContext("2d");
    if (g) {
      g.fillStyle = pen === "eraser" ? PAPER : color;
      g.beginPath(); g.arc(...px(p), width / 2, 0, 2 * Math.PI); g.fill();
    }
  }
  function move(e: React.PointerEvent<HTMLCanvasElement>) {
    const s = live.current;
    if (!s || s.pointer !== e.pointerId || !editable || blocked) return;
    e.preventDefault();
    const native = e.nativeEvent, merged = native.getCoalescedEvents?.();
    const events = merged?.length ? merged : [native];
    const g = overlay.current?.getContext("2d");
    for (const sample of events.slice(-16)) {
      const p = point(sample), last = s.last;
      if (last && p[0] === last[0] && p[1] === last[1]) continue;
      if (g && last) {
        g.strokeStyle = s.pen === "eraser" ? PAPER : s.color; g.lineWidth = s.width;
        g.lineJoin = "round"; g.lineCap = "round";
        g.beginPath(); g.moveTo(...px(last)); g.lineTo(...px(p)); g.stroke();
      }
      s.last = p; s.points.push(p);
      if (s.points.length >= 64) emit(false);
    }
  }
  return <div className={"di-paper-surface " + (editable && !blocked ? "di-editable" : "")} data-pen={pen}>
    <canvas ref={canvas} width={PAPER_WIDTH} height={PAPER_HEIGHT} aria-label={label}
      className="di-canvas" data-testid={editable ? "di-draw-canvas" : undefined} onPointerDown={down} onPointerMove={move}
      onPointerUp={e => { if (live.current?.pointer === e.pointerId) finish(); }} onPointerCancel={e => { if (live.current?.pointer === e.pointerId) finish(); }} onLostPointerCapture={e => { if (live.current?.pointer === e.pointerId) finish(); }} onContextMenu={e => { if (editable) e.preventDefault(); }}/>
    {editable && <canvas ref={overlay} width={PAPER_WIDTH} height={PAPER_HEIGHT} className="di-preview-ink" aria-hidden="true"/>}
  </div>;
}
export const StillPaper = memo(function StillPaper({ ops, label }: { ops?: InkAction[]; label: string }) {
  return <Paper ops={ops} label={label}/>;
});
