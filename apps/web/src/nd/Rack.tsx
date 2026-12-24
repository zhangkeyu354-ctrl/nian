/** 一排答题卡：队长拖着排、大家看着翻、专家玩法点着猜。每张卡的位置算好了用 transform 摆，换位时自己滑过去。 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { NDReveal } from "../../../../packages/naodong-scale/src/index.ts";
import { Face, hue, useBox, Vial } from "./parts.tsx";
import { buzz, cue } from "./sfx.ts";
import { moveSeat, swapSeats } from "./ui-model.ts";

export interface RackProps {
  seats: number[];
  names: string[];
  answers: (string | null)[];
  me: number | null;
  low: string; high: string;
  /** 队长能拖着排 */
  onOrder?: (next: number[]) => void;
  /** 专家玩法：点一张来猜 */
  picked?: number | null;
  onPick?: (seat: number) => void;
  /** 点名翻牌：没翻开的卡没有先后，号码处写问号 */
  blind?: boolean;
  revealed?: NDReveal[];
  /** 灯下正在揭晓的那张，原位留个空框 */
  lifted?: number | null;
  /** 没来得及翻开的数字 */
  late?: (number | null)[] | null;
}
/** n 张卡放进 W×H：竖着是一行一张，横着是一列一张 */
export function layout(n: number, W: number, H: number) {
  const flat = W > H * 1.25 && ((W - 10 * (n - 1)) / n >= 78 || H < n * 32), gap = flat ? 10 : H < n * 52 ? 5 : 8;
  const w = flat ? Math.min(230, (W - gap * (n - 1)) / n) : Math.min(W, 620), h = flat ? Math.min(H, w * 1.5, 300) : Math.min(108, (H - gap * (n - 1)) / n);
  const x0 = flat ? (W - n * w - (n - 1) * gap) / 2 : (W - w) / 2, y0 = flat ? (H - h) / 2 : Math.max(0, (H - n * h - (n - 1) * gap) / 2);
  return { flat, w, h, at: (i: number) => (flat ? { x: x0 + i * (w + gap), y: y0 } : { x: x0, y: y0 + i * (h + gap) }), index: (x: number, y: number) => Math.max(0, Math.min(n - 1, Math.floor(flat ? (x - x0 + gap / 2) / (w + gap) : (y - y0 + gap / 2) / (h + gap)))) };
}
export function Rack(p: RackProps) {
  const [ref, box] = useBox<HTMLDivElement>(), n = p.seats.length, L = layout(n, box.w, box.h);
  const [drag, setDrag] = useState<{ seat: number; x: number; y: number } | null>(null), [mark, setMark] = useState<number | null>(null);
  const [mine, setMine] = useState<number[] | null>(null); // 拖的时候只在自己屏幕上换，松手才告诉大家
  const g = useRef<{ seat: number; id: number; x: number; y: number; dx: number; dy: number; on: boolean; order: number[] } | null>(null), skip = useRef(false);
  const order = mine ?? p.seats, can = !!p.onOrder;
  // 别人看着队长排：顺序变了响一声
  const last = useRef(p.seats.join());
  useEffect(() => { const k = p.seats.join(); if (last.current !== k && !can && !p.blind && !p.revealed?.length) cue("swap"); last.current = k; }, [p.seats.join()]);
  useEffect(() => { if (!can) { g.current = null; setDrag(null); setMine(null); setMark(null); } }, [can]);
  const local = (e: React.PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const down = (e: React.PointerEvent<HTMLElement>, seat: number) => {
    if (!can || e.button || g.current) return;
    skip.current = false;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    const m = local(e), a = L.at(order.indexOf(seat)); g.current = { seat, id: e.pointerId, x: m.x, y: m.y, dx: m.x - a.x, dy: m.y - a.y, on: false, order: [...order] };
  };
  const move = (e: React.PointerEvent) => {
    const s = g.current; if (!s || s.id !== e.pointerId) return;
    const m = local(e);
    if (!s.on) { if (Math.hypot(m.x - s.x, m.y - s.y) < 7) return; s.on = true; skip.current = true; setMark(null); cue("pick"); buzz(8); }
    setDrag({ seat: s.seat, x: m.x - s.dx, y: m.y - s.dy });
    const to = L.index(m.x - s.dx + L.w / 2, m.y - s.dy + L.h / 2), now = s.order.indexOf(s.seat);
    if (to !== now) { s.order = moveSeat(s.order, s.seat, s.order[to]); setMine(s.order); cue("swap"); buzz(5); }
  };
  const up = (e: React.PointerEvent, ok: boolean) => {
    const s = g.current; if (!s || s.id !== e.pointerId) return;
    g.current = null; if (!s.on) return;
    setDrag(null); cue("drop");
    if (ok && s.order.join() !== p.seats.join()) p.onOrder?.(s.order);
    setMine(null);
  };
  const tap = (seat: number) => {
    if (skip.current) { skip.current = false; return; }
    if (p.onPick) return p.onPick(seat);
    if (!can) return;
    if (mark === null) { setMark(seat); cue("select"); }
    else { if (mark !== seat) { cue("drop"); p.onOrder!(swapSeats(p.seats, mark, seat)); } setMark(null); }
  };
  const key = (e: React.KeyboardEvent, seat: number) => {
    if (!can) return;
    const d = ["ArrowUp", "ArrowLeft"].includes(e.key) ? -1 : ["ArrowDown", "ArrowRight"].includes(e.key) ? 1 : 0, to = p.seats[p.seats.indexOf(seat) + d];
    if (d && to !== undefined) { e.preventDefault(); cue("swap"); p.onOrder!(moveSeat(p.seats, seat, to)); }
  };
  const small = L.flat ? L.w < 100 || L.h < 150 : L.h < 64;
  return (
    <div className={"nd-rack" + (L.flat ? " flat" : "") + (small ? " small" : "") + (!L.flat && L.h < 42 ? " tiny" : "") + (L.flat && L.h < 230 ? " low" : "") + (L.flat && L.w > 165 && L.h > 230 ? " big" : "") + (can ? " can" : "") + (drag ? " busy" : "")} ref={ref}>
      {box.w > 0 && [...p.seats].sort((a, b) => a - b).map((seat) => {
        const i = order.indexOf(seat), a = drag?.seat === seat ? drag : L.at(i), r = p.revealed?.find((x) => x.seat === seat), late = !r ? p.late?.[seat] ?? null : null, num = r?.number ?? late;
        const text = p.answers[seat] ?? "（没写）", len = [...text].length;
        const cls = ["nd-card", drag?.seat === seat && "drag", mark === seat && "mark", p.me === seat && "mine", p.lifted === seat && "lifted", r && (r.correct ? "right" : "wrong"), late !== null && "late", p.picked === seat && "picked", len > 20 ? "xlong" : len > 11 ? "long" : ""].filter(Boolean).join(" ");
        const body = <>
          <b className="nd-no">{num ?? (p.onPick || p.blind ? "?" : i + 1)}</b>
          <span className="nd-text"><strong>{text}</strong><small><Face i={seat} name={p.names[seat]} />{p.names[seat]}{p.me === seat ? "（我）" : ""}{r && <em>{r.guess !== undefined ? (r.correct ? "猜中了" : `猜的是 ${r.guess}`) : r.correct ? (p.blind ? "没点错" : "排对") : "比前一张小"}</em>}{late !== null && <em>没翻到</em>}</small></span>
          {num !== null && num !== undefined ? <Vial n={num} /> : can ? <i className="nd-grip" aria-hidden="true" /> : null}
        </>;
        const style = { "--h": L.h + "px", width: L.w, height: L.h, transform: `translate(${a.x}px,${a.y}px)${drag?.seat === seat ? " scale(1.04) rotate(-1.2deg)" : ""}`, ...(num ? hue(num) : {}) } as CSSProperties;
        const label = `${can || (!p.onPick && !p.blind) ? `第 ${i + 1} 张，` : ""}${p.names[seat]}：${text}${num ? `，数字 ${num}` : ""}`;
        return can || (p.onPick && !r)
          ? <button type="button" key={seat} data-seat={seat} className={cls} style={style} aria-label={label} aria-pressed={mark === seat || p.picked === seat} onPointerDown={(e) => down(e, seat)} onPointerMove={move} onPointerUp={(e) => up(e, true)} onPointerCancel={(e) => up(e, false)} onClick={() => tap(seat)} onKeyDown={(e) => key(e, seat)}>{body}</button>
          : <div key={seat} data-seat={seat} className={cls} style={style} aria-label={label}>{body}</div>;
      })}
    </div>
  );
}
