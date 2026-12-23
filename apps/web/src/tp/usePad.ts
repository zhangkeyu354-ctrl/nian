/** 画板：落笔、撤销、重做、清空都先在本机生效，再排队同步给服务器；画到一半刷新或断线，本机草稿还在。 */
import { useEffect, useRef, useState, type PointerEvent as RPointer } from "react";
import { emptyDrawing, ERASER, ERASER_WIDTHS, PEN_WIDTHS, type Chunk, type Drawing, type Point, type Stroke } from "../../../../packages/drawing-party/src/index.ts";
import { readDraft, saveDraft } from "../drawing/drafts.ts";
import { drawingId } from "../drawing/id.ts";
import { paint, paintTail } from "../drawing/render.ts";
import { toast } from "../feel/index.ts";
import { Rejected, type Room } from "./tp-net.ts";
import { cue, scratch } from "./sfx.ts";

type Item = { chunk: Chunk } | { edit: "undo" | "clear"; revision: number; op: string };
export interface Tool { color: number; size: number }
export const MAX_STROKES = 150, MAX_POINTS = 12000;
const count = (d: Drawing) => d.strokes.reduce((n, s) => n + s.points.length, 0);

export function usePad(o: { room: Room; scope: string; docKey: string; drawing?: Drawing; aspect: number; on: boolean; tool: Tool }) {
  const canvas = useRef<HTMLCanvasElement>(null), ring = useRef<HTMLDivElement>(null), opt = useRef(o); opt.current = o;
  const [, bump] = useState(0), tell = () => bump((n) => n + 1);
  const m = useRef({ d: null as Drawing | null, queue: [] as Item[], redo: [] as Stroke[], live: null as null | { id: number; s: Stroke; sent: number; seq: number; t0: number; base: number }, sending: false, ready: false, fails: 0, box: null as DOMRect | null, dead: false, savedAt: 0, saving: false });
  const S = m.current;
  if (!S.d) S.d = structuredClone(o.drawing ?? emptyDrawing(o.aspect));

  const redraw = () => { if (canvas.current) paint(canvas.current, S.d!); };
  const keep = (now = false) => {
    if (S.saving || (!now && Date.now() - S.savedAt < 900)) return;
    S.saving = true; S.savedAt = Date.now();
    void saveDraft(o.docKey, { drawing: structuredClone(S.d!), pending: structuredClone(S.queue) as never }).catch(() => {}).finally(() => { S.saving = false; });
  };
  /** 一次最多六片在路上；撤销和清空要单独发，前后顺序不能乱 */
  const flush = async () => {
    const { room, scope } = opt.current;
    if (S.sending || !S.ready || !room.online || !S.queue.length) return;
    S.sending = true;
    try {
      while (!S.dead && S.queue.length && opt.current.room.online) {
        const cut = S.queue.findIndex((x) => "edit" in x), batch = S.queue.slice(0, cut === 0 ? 1 : Math.min(6, cut < 0 ? 6 : cut));
        const res = await Promise.allSettled(batch.map((x) => ("chunk" in x ? room.stroke(scope, x.chunk) : room.edit(scope, x.edit, x.revision, x.op))));
        let ok = 0; while (ok < res.length && res[ok].status === "fulfilled") ok++;
        if (S.queue[0] === batch[0]) S.queue.splice(0, ok);
        if (ok) { S.fails = 0; keep(); }
        if (ok < res.length) throw (res[ok] as PromiseRejectedResult).reason;
      }
    } catch (e) {
      // 服务器连着三次不认：以服务器上的画为准，免得一直卡着交不了
      if (e instanceof Rejected && !/过快|重新连接|接管/.test(e.message) && ++S.fails >= 3 && !S.dead) {
        S.fails = 0; S.queue = []; S.redo = [];
        await room.refresh().catch(() => {});
        S.d = structuredClone(opt.current.drawing ?? emptyDrawing(o.aspect)); redraw(); keep(true); toast("有几笔没存上，已换回存好的样子");
      }
    } finally { S.sending = false; if (!S.dead) tell(); }
  };
  const packet = (end: boolean) => {
    const a = S.live; if (!a) return;
    const all = a.s.points.slice(a.sent); if (!all.length && !end) return;
    // 每片最多 128 个点
    do {
      const pts = all.splice(0, 120), stop = end && !all.length;
      S.queue.push({ chunk: { id: a.s.id, seq: a.seq++, points: pts, color: a.s.color, width: a.s.width, end: stop } });
      a.s.chunks.push({ from: a.sent, count: pts.length, end: stop }); a.sent += pts.length; S.d!.revision++;
    } while (all.length);
    a.s.closed = end; keep(); void flush();
  };
  const finish = () => { if (!S.live) return; packet(true); S.live = null; S.box = null; redraw(); keep(true); if (!S.dead) tell(); };

  useEffect(() => {
    S.dead = false;
    void readDraft(o.docKey).then((x) => {
      if (S.dead || !x || S.live) return;
      if (x.pending.length || x.drawing.revision >= S.d!.revision) {
        S.d = x.drawing; S.queue = x.pending as never;
        // 上次抬笔前就断了：把这一笔收尾
        for (const s of S.d.strokes) if (!s.closed) { const c = s.chunks.at(-1), sent = c ? c.from + c.count : 0; S.live = { id: -1, s, sent, seq: s.chunks.length, t0: 0, base: 0 }; packet(true); S.live = null; }
      }
    }).catch(() => {}).finally(() => { if (S.dead) return; S.ready = true; redraw(); tell(); void flush(); });
    const c = canvas.current!, ro = new ResizeObserver(() => {
      const r = c.getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, 2), w = Math.max(1, Math.round(c.clientWidth * k)), h = Math.max(1, Math.round(c.clientHeight * k));
      if (r.width && (c.width !== w || c.height !== h)) { c.width = w; c.height = h; redraw(); }
      S.box = null;
    }); ro.observe(c);
    const t = setInterval(() => { packet(false); void flush(); }, 200), hide = () => { finish(); };
    document.addEventListener("visibilitychange", hide); addEventListener("pagehide", hide);
    return () => { finish(); S.dead = true; keep(true); ro.disconnect(); clearInterval(t); document.removeEventListener("visibilitychange", hide); removeEventListener("pagehide", hide); };
  }, []);
  useEffect(() => { if (!o.on) finish(); void flush(); }, [o.on, o.room.online]);
  // 换设备回来：服务器上的比本机新，就用服务器的
  useEffect(() => { if (S.ready && !S.live && !S.queue.length && o.drawing && o.drawing.revision > S.d!.revision) { S.d = structuredClone(o.drawing); redraw(); tell(); } }, [o.drawing]);

  const spot = (e: { clientX: number; clientY: number }, t: number): Point => {
    const r = (S.box ??= canvas.current!.getBoundingClientRect()), f = (a: number) => Math.round(Math.max(0, Math.min(1024, a)));
    return [f(((e.clientX - r.left) * 1024) / r.width), f(((e.clientY - r.top) * 1024) / r.height), Math.min(180000, Math.max(0, Math.round(t)))];
  };
  const width = () => (opt.current.tool.color === ERASER ? ERASER_WIDTHS : PEN_WIDTHS)[opt.current.tool.size];
  const cursor = (e: RPointer) => {
    const r = ring.current, c = canvas.current; if (!r || !c) return;
    const b = (S.box ??= c.getBoundingClientRect()), d = Math.max(6, (width() * b.width) / 1024);
    r.style.cssText = `opacity:${e.pointerType === "mouse" || opt.current.tool.color === ERASER ? 1 : 0};width:${d}px;height:${d}px;left:${e.clientX - b.left}px;top:${e.clientY - b.top}px`;
  };
  const down = (e: RPointer<HTMLCanvasElement>) => {
    if (!S.ready || !opt.current.on || S.live || e.button) return;
    if (S.d!.strokes.length >= MAX_STROKES || count(S.d!) >= MAX_POINTS) { toast("这张纸画满了，擦掉几笔再画"); return; }
    e.preventDefault(); S.box = null;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    const s: Stroke = { id: drawingId(), color: opt.current.tool.color, width: width(), points: [spot(e, 0)], closed: false, chunks: [] };
    S.d!.strokes.push(s); S.redo = [];
    S.live = { id: e.pointerId, s, sent: 0, seq: 0, t0: performance.now(), base: count(S.d!) };
    cursor(e); redraw(); scratch(s.color === ERASER); tell();
  };
  const move = (e: RPointer<HTMLCanvasElement>) => {
    cursor(e);
    const a = S.live; if (!a || a.id !== e.pointerId) return;
    const t = performance.now() - a.t0, list = e.nativeEvent.getCoalescedEvents?.() ?? [], evs = list.length ? list : [e.nativeEvent];
    for (const [i, ev] of evs.entries()) {
      const p = spot(ev, t), q = a.s.points.at(-1)!;
      if (Math.hypot(p[0] - q[0], (p[1] - q[1]) / opt.current.aspect) < (i === evs.length - 1 ? 2.5 : 5) || a.base + a.s.points.length >= MAX_POINTS) continue;
      a.s.points.push(p); if (canvas.current) paintTail(canvas.current, a.s);
    }
  };
  const up = (e: RPointer) => { if (S.live?.id === e.pointerId) finish(); if (ring.current && e.pointerType !== "mouse") ring.current.style.opacity = "0"; };
  const edit = (kind: "undo" | "clear") => {
    finish(); if (!opt.current.on || !S.d!.strokes.length) return;
    const gone = kind === "undo" ? S.d!.strokes.pop()! : null;
    if (gone) S.redo.push(gone); else { S.d!.strokes = []; S.redo = []; }
    S.queue.push({ edit: kind, revision: S.d!.revision++, op: drawingId() });
    cue(kind === "undo" ? "undo" : "clear"); redraw(); keep(true); tell(); void flush();
  };
  const redo = () => {
    finish(); const g = S.redo.pop(); if (!g || !opt.current.on) return;
    const s: Stroke = { ...g, id: drawingId(), chunks: [], closed: false };
    S.d!.strokes.push(s); S.live = { id: -1, s, sent: 0, seq: 0, t0: 0, base: 0 }; packet(true); S.live = null;
    cue("paper"); redraw(); keep(true); tell();
  };
  /** 等画都存好，最多五秒 */
  const settle = async () => { finish(); for (let i = 0; i < 50 && S.queue.length; i++) { void flush(); await new Promise((r) => setTimeout(r, 100)); } return !S.queue.length; };
  return {
    canvas, ring, strokes: S.d.strokes.length, canRedo: S.redo.length > 0, saving: S.queue.length > 0,
    undo: () => edit("undo"), clear: () => edit("clear"), redo, settle,
    on: { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up, onLostPointerCapture: up, onPointerLeave: () => { if (ring.current) ring.current.style.opacity = "0"; } },
  };
}
