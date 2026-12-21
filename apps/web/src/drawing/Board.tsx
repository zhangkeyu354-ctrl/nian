import { createPortal } from "react-dom";
import React, { useEffect, useRef, useState } from "react";
import {
  emptyDrawing,
  COLORS,
  type Drawing,
  type Chunk,
  type Point,
  type Stroke,
} from "../../../../packages/drawing-party/src/index.ts";
import { PaintBrush } from "./StudioArt.tsx";
import { drawingId } from "./id.ts";
import { paint, paintTail, paintAppended, downloadDrawing } from "./render.ts";
import { readDraft, saveDraft } from "./drafts.ts";
import { feel } from "./feel.ts";
interface Props {
  drawing: Drawing;
  docKey: string;
  canDraw: boolean;
  connected: boolean;
  single?: boolean;
  strokeId?: string;
  color?: number;
  send?: (c: Chunk) => Promise<void>;
  edit?: (kind: string, revision: number) => Promise<void>;
  onBusy?: (busy: boolean) => void;
  onFocus?: () => void;
  focused?: boolean;
  /** 只读展示（传话本翻页）：不读本机草稿、不开同步计时器 */
  readOnly?: boolean;
}
export function Board(p: Props) {
  const [palettePosition, setPalettePosition] = useState({ left: 8, top: 8 });
  const canvas = useRef<HTMLCanvasElement>(null),
    model = useRef<Drawing>(null as unknown as Drawing),
    pending = useRef<Chunk[]>([]),
    active = useRef<{
      pointer: number;
      stroke: Stroke;
      sent: number;
      seq: number;
      start: number;
      base: number;
    } | null>(null),
    brushEl = useRef<HTMLDivElement>(null),
    props = useRef(p),
    alive = useRef(true),
    sending = useRef(false),
    ready = useRef(false),
    saving = useRef(false),
    dirty = useRef(false),
    savedAt = useRef(0),
    saveTimer = useRef(0),
    rect = useRef<DOMRect | null>(null);
  // 初值只在首次渲染复制一次（useRef(structuredClone(...)) 会在每次渲染都整幅复制）
  if (!model.current) model.current = structuredClone(p.drawing);
  props.current = p;
  const [status, setStatus] = useState("正在读取画布"),
    [color, setColor] = useState(p.color ?? 0),
    [width, setWidth] = useState(8),
    [replay, setReplay] = useState(false),
    [focus, setFocus] = useState(false),
    [toolsOpen, setToolsOpen] = useState(false),
    [brush, setBrush] = useState({ x: 0, y: 0, color: 0, visible: false });
  const redraw = () => {
    if (canvas.current) paint(canvas.current, model.current);
  };
  const busy = () =>
    props.current.onBusy?.(!!active.current || pending.current.length > 0);
  // 本机草稿：同一时间只写一份，写完再写最新的；作画中最多约每秒一次，抬笔/隐藏页面时立即写
  function persist(now = false) {
    dirty.current = true;
    if (saving.current) return;
    const wait = now ? 0 : Math.max(0, 900 - (Date.now() - savedAt.current));
    if (wait > 0) {
      if (!saveTimer.current)
        saveTimer.current = window.setTimeout(() => {
          saveTimer.current = 0;
          persist(true);
        }, wait);
      return;
    }
    window.clearTimeout(saveTimer.current);
    saveTimer.current = 0;
    saving.current = true;
    dirty.current = false;
    savedAt.current = Date.now();
    const key = p.docKey,
      copy = {
        drawing: structuredClone(model.current),
        pending: structuredClone(pending.current),
      };
    void saveDraft(key, copy)
      .catch(() => {
        if (alive.current) setStatus("本机保存失败，请保持页面开启");
      })
      .finally(() => {
        saving.current = false;
        if (dirty.current) persist(!alive.current);
      });
  }
  async function flush() {
    if (
      sending.current ||
      !ready.current ||
      !props.current.connected ||
      !props.current.send
    )
      return;
    sending.current = true;
    try {
      // 连发：一次最多 6 片同时在路上（同一连接按顺序送达，服务器对重复分片幂等），
      // 网络往返慢时不再“发一片等一片”越积越多
      while (
        alive.current &&
        pending.current.length &&
        props.current.connected
      ) {
        const batch = pending.current.slice(0, 6),
          send = props.current.send;
        const results = await Promise.allSettled(batch.map((c) => send(c)));
        let ok = 0;
        while (ok < results.length && results[ok].status === "fulfilled") ok++;
        if (pending.current[0] === batch[0]) pending.current.splice(0, ok);
        if (ok) persist();
        if (ok < results.length)
          throw (results[ok] as PromiseRejectedResult).reason;
        if (alive.current)
          setStatus(
            pending.current.length ? "正在同步…" : "服务器已收到并存档",
          );
      }
    } catch (e) {
      if (alive.current)
        setStatus(e instanceof Error ? e.message : "暂未同步，正在重试");
    } finally {
      sending.current = false;
      if (alive.current) busy();
    }
  }
  function packet(end: boolean) {
    const a = active.current;
    if (!a) return;
    const pts = a.stroke.points.slice(a.sent);
    if (!pts.length && !end) return;
    const chunk: Chunk = {
      id: a.stroke.id,
      seq: a.seq++,
      points: structuredClone(pts),
      color: a.stroke.color,
      width: a.stroke.width,
      end,
    };
    a.stroke.chunks.push({ from: a.sent, count: pts.length, end });
    a.sent = a.stroke.points.length;
    a.stroke.closed = end;
    model.current.revision++;
    pending.current.push(chunk);
    persist();
    setStatus("草稿保存在本机，正在同步");
    busy();
    void flush();
  }
  const finish = () => {
    if (active.current) {
      packet(true);
      active.current = null;
      rect.current = null;
      persist(true);
      redraw();
      setBrush((b) => ({ ...b, visible: false }));
      busy();
    }
  };
  useEffect(() => {
    alive.current = true;
    ready.current = false;
    if (p.readOnly) {
      ready.current = true;
      const obs = new ResizeObserver(() => {
        const c = canvas.current;
        if (!c) return;
        const r = c.getBoundingClientRect(),
          dpr = Math.min(devicePixelRatio || 1, 2);
        c.width = Math.max(1, Math.round(r.width * dpr));
        c.height = Math.max(1, Math.round(r.height * dpr));
        redraw();
      });
      if (canvas.current) obs.observe(canvas.current);
      return () => {
        alive.current = false;
        obs.disconnect();
      };
    }
    void readDraft(p.docKey)
      .then((d) => {
        if (!alive.current) return;
        if (
          d &&
          (d.pending.length || d.drawing.revision >= model.current.revision)
        ) {
          model.current = d.drawing;
          pending.current = d.pending;
          for (const s of model.current.strokes)
            if (!s.closed) {
              const seq = s.chunks.length;
              const from = s.chunks.at(-1);
              const sent = from ? from.from + from.count : 0;
              pending.current.push({
                id: s.id,
                seq,
                points: s.points.slice(sent),
                color: s.color,
                width: s.width,
                end: true,
              });
              s.closed = true;
              s.chunks.push({
                from: sent,
                count: s.points.length - sent,
                end: true,
              });
              model.current.revision++;
            }
        }
        setStatus(
          pending.current.length ? "恢复本机草稿，正在补传" : "画布已就绪",
        );
      })
      .catch(() => {
        if (alive.current) setStatus("本机存储不可用，请勿关闭页面");
      })
      .finally(() => {
        if (alive.current) {
          ready.current = true;
          redraw();
          busy();
          void flush();
        }
      });
    const obs = new ResizeObserver(() => {
      const c = canvas.current;
      if (!c) return;
      const r = c.getBoundingClientRect(),
        dpr = Math.min(devicePixelRatio || 1, 2);
      c.width = Math.max(1, Math.round(r.width * dpr));
      c.height = Math.max(1, Math.round(r.height * dpr));
      redraw();
    });
    if (canvas.current) obs.observe(canvas.current);
    const timer = setInterval(() => {
      packet(false);
      void flush();
    }, 200);
    const hide = () => finish();
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", hide);
    return () => {
      finish();
      alive.current = false;
      ready.current = false;
      obs.disconnect();
      clearInterval(timer);
      if (saveTimer.current) {
        window.clearTimeout(saveTimer.current);
        saveTimer.current = 0;
        if (dirty.current && !saving.current) persist(true);
      }
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", hide);
    };
  }, [p.docKey]);
  useEffect(() => {
    if (!active.current && !pending.current.length) {
      const old = model.current;
      // 观看别人作画：只追加了点/笔画时只补画新的一段，不整幅重画；抬笔时整幅校正一次
      const grown =
        canvas.current && !replay ? paintAppended(canvas.current, old, p.drawing) : false;
      model.current = props.current.canDraw ? structuredClone(p.drawing) : p.drawing;
      if (!grown) redraw();
    }
    if (!active.current) {
      const last = p.drawing.strokes.at(-1),
        pt = last?.points.at(-1);
      if (pt)
        setBrush({
          x: pt[0] / 10.24,
          y: pt[1] / 10.24,
          color: last!.color,
          visible: !last!.closed,
        });
    }
  }, [p.drawing]);
  useEffect(() => {
    if (!p.canDraw) finish();
    void flush();
  }, [p.connected, p.canDraw]);
  useEffect(() => {
    if (!replay) return;
    const count = model.current.strokes.reduce(
        (n, s) => n + s.points.length,
        0,
      ),
      start = performance.now();
    let raf = 0;
    const frame = () => {
      if (!canvas.current) return;
      const t = Math.min(1, (performance.now() - start) / 3000);
      paint(canvas.current, model.current, Math.ceil(count * t));
      if (t < 1) raf = requestAnimationFrame(frame);
      else setReplay(false);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [replay]);
  const point = (
    e: { clientX: number; clientY: number },
    elapsed: number,
  ): Point => {
    // 落笔时量一次画布位置，作画中复用，避免每次移动都强制浏览器重新排版
    const r = rect.current ?? canvas.current!.getBoundingClientRect();
    return [
      Math.round(
        Math.max(0, Math.min(1024, ((e.clientX - r.left) * 1024) / r.width)),
      ),
      Math.round(
        Math.max(0, Math.min(1024, ((e.clientY - r.top) * 1024) / r.height)),
      ),
      Math.min(180000, Math.max(0, Math.round(elapsed))),
    ];
  };
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (
      !ready.current ||
      !props.current.canDraw ||
      active.current ||
      replay ||
      e.button !== 0
    )
      return;
    const stroke: Stroke = {
      id: p.strokeId ?? drawingId(),
      color: p.color ?? color,
      width: p.single ? 8 : width,
      points: [point(e, 0)],
      closed: false,
      chunks: [],
    };
    if (model.current.strokes.length >= 150) return;
    rect.current = e.currentTarget.getBoundingClientRect();
    // 观看时直接引用了服务器画作，开始自己画前先换成私有副本
    if (model.current === props.current.drawing)
      model.current = structuredClone(model.current);
    model.current.strokes.push(stroke);
    active.current = {
      pointer: e.pointerId,
      stroke,
      sent: 0,
      seq: 0,
      start: performance.now(),
      base: model.current.strokes.reduce((n, s) => n + s.points.length, 0) - stroke.points.length,
    };
    setBrush({
      x: stroke.points[0][0] / 10.24,
      y: stroke.points[0][1] / 10.24,
      color: stroke.color,
      visible: true,
    });
    e.currentTarget.setPointerCapture(e.pointerId);
    feel("pen");
    if (toolsOpen) setToolsOpen(false);
    redraw();
    busy();
    persist();
  };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const a = active.current;
    if (!a || a.pointer !== e.pointerId) return;
    const last = a.stroke.points.at(-1)!;
    const t = performance.now() - a.start;
    if (t - last[2] < 16) return;
    const pt = point(e, t);
    if (a.stroke.points.length >= 1800 && p.single) return;
    if (a.base + a.stroke.points.length >= 12000) return;
    if (pt[0] === last[0] && pt[1] === last[1]) return;
    a.stroke.points.push(pt);
    // 只画新增的一小段，不再每次移动都把整幅画从头重画；抬笔时再整幅重画一次校正
    if (canvas.current) paintTail(canvas.current, a.stroke);
    const b = brushEl.current;
    if (b) {
      b.style.left = pt[0] / 10.24 + "%";
      b.style.top = pt[1] / 10.24 + "%";
    }
  };
  const edit = async (kind: string) => {
    if (active.current || pending.current.length || !p.edit) return;
    if (kind === "clear" && !confirm("清空这张画？")) return;
    try {
      await p.edit(kind, model.current.revision);
      setStatus("画作已更新");
    } catch (e) {
      setStatus(String(e));
    }
  };
  return (
    <section
      style={{ "--paper-ratio": p.drawing.aspect ?? 2 } as React.CSSProperties}
      className={
        "dp-board " +
        (focus ? "dp-focus " : "") +
        (p.canDraw && !p.single ? "has-dock" : "")
      }
    >
      <div className="dp-paper">
        <canvas
          ref={canvas}
          aria-label={p.canDraw ? "绘画画布" : "作品画布"}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={(e) => {
            if (active.current?.pointer === e.pointerId) finish();
          }}
          onPointerCancel={(e) => {
            if (active.current?.pointer === e.pointerId) finish();
          }}
          onLostPointerCapture={finish}
        />
        <div
          ref={brushEl}
          className={"st-brush-cursor " + (!p.canDraw ? "is-remote" : "")}
          aria-hidden="true"
          style={{
            left: brush.x + "%",
            top: brush.y + "%",
            opacity: brush.visible ? 1 : 0,
          }}
        >
          <PaintBrush cursor index={brush.color} />
        </div>
        {!p.canDraw && <span className="dp-readonly">观看作品</span>}
      </div>
      {p.canDraw && !p.single && (
        <div className="dp-dock" aria-label="画笔">
          <button
            className="st-tool-toggle"
            aria-label="画笔工具"
            aria-expanded={toolsOpen}
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect(),
                w = 252,
                h = 116;
              // 面板 portal 到 .st-world；外层若有 transform（如派对房的游戏区），position:fixed 会以它为基准，
              // 先量出这个基准相对屏幕的偏移，再换算，保证面板出现在按钮旁边、不被裁掉
              const host = (document.querySelector(".st-world") ?? document.body) as HTMLElement;
              const probe = document.createElement("div");
              probe.style.cssText = "position:fixed;left:0;top:0;width:0;height:0;visibility:hidden";
              host.appendChild(probe);
              const origin = probe.getBoundingClientRect();
              probe.remove();
              setPalettePosition({
                left: Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) - origin.left,
                top:
                  (r.bottom + 10 + h <= innerHeight
                    ? r.bottom + 10
                    : Math.max(8, r.top - h - 10)) - origin.top,
              });
              feel("tap");
              setToolsOpen(!toolsOpen);
            }}
          >
            <i style={{ background: COLORS[color] }} />
          </button>
          <div className="dp-sizes">
            {[4, 8, 16, 28].map((w) => (
              <button
                key={w}
                aria-label={"粗细" + w}
                aria-pressed={width === w}
                onClick={() => {
                  feel("tap");
                  setWidth(w);
                }}
              >
                <i
                  style={{
                    width: Math.max(4, w * 0.7),
                    height: Math.max(4, w * 0.7),
                    background: COLORS[color],
                  }}
                />
              </button>
            ))}
          </div>
          <button
            className="dp-dock-edit"
            aria-label="撤销"
            onClick={() => {
              feel("tap");
              void edit("undo");
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" />
            </svg>
          </button>
          <button
            className="dp-dock-edit"
            aria-label="清空"
            onClick={() => {
              feel("tap");
              void edit("clear");
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
            </svg>
          </button>
          {toolsOpen &&
            createPortal(
              <div
                className="dp-tools dp-floating-tools"
                style={{
                  position: "fixed",
                  left: palettePosition.left,
                  top: palettePosition.top,
                  right: "auto",
                  bottom: "auto",
                  width: 252,
                  transform: "none",
                }}
                role="dialog"
                aria-label="选择颜色"
              >
                <div className="dp-palette">
                  {COLORS.map((c, i) => (
                    <button
                      key={c}
                      aria-label={"颜色" + (i + 1)}
                      aria-pressed={color === i}
                      style={{ background: c }}
                      onClick={() => {
                        feel("select");
                        setColor(i);
                        setToolsOpen(false);
                      }}
                    />
                  ))}
                </div>
              </div>,
              document.querySelector(".st-world") ?? document.body,
            )}
        </div>
      )}
      <div className="dp-board-footer">
        <span role="status">{p.canDraw ? status : "只读画作"}</span>
        <button
          className="st-local-focus"
          onClick={() => (p.onFocus ? p.onFocus() : setFocus(!focus))}
        >
          {(p.onFocus ? p.focused : focus) ? "退出专注" : "专注"}
        </button>
        {!p.canDraw && (
          <>
            <button onClick={() => setReplay(true)}>
              <span aria-hidden="true">▶ </span>逐笔回放
            </button>
            <button onClick={() => downloadDrawing(model.current)}>
              保存图
            </button>
          </>
        )}
      </div>
    </section>
  );
}
