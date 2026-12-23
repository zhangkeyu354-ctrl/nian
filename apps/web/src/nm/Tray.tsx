/** 桌子下半部：平时是手牌，翻牌放牌时手牌收成一条、让出地方摆大家的牌。位置全部按实际大小算，任何屏幕都放得下。 */
import { useLayoutEffect, useRef, useState } from "react";
import { BUFFALO, type NMView, type Play } from "../../../../packages/six-nimmt/src/index.ts";
import { feel } from "../drawing/feel.ts";
import { Card, CardBack, Pic } from "./art.tsx";
import { cue } from "./sfx.ts";

const R = 1.36;
function useBox() {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current!;
    const f = () => setBox((b) => (b.w === el.clientWidth && b.h === el.clientHeight ? b : { w: el.clientWidth, h: el.clientHeight }));
    f();
    const ro = new ResizeObserver(f);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, box] as const;
}
/** 把 n 张牌排成最大的样子：试 1 到 max 行，返回牌宽和每张的中心 */
function pack(n: number, w: number, h: number, o: { gap: number; label?: number; cap: number; max?: number }) {
  let best = { size: 0, lines: 1 };
  for (let lines = 1; lines <= (o.max ?? 2); lines++) {
    const cols = Math.ceil(n / lines), size = Math.min((w - o.gap * (cols - 1)) / cols, ((h - o.gap * (lines - 1)) / lines - (o.label ?? 0)) / R, o.cap);
    if (size > best.size + 0.5) best = { size, lines };
  }
  return best;
}
function spots(n: number, lines: number, size: number, cx: number, cy: number, gap: number, label = 0) {
  const cellH = size * R + label, per = Math.ceil(n / lines), out: { x: number; y: number }[] = [];
  for (let i = 0; i < n; i++) {
    const l = Math.floor(i / per), inLine = l === lines - 1 ? n - per * (lines - 1) : per, k = i - l * per;
    out.push({ x: cx + (k - (inLine - 1) / 2) * (size + gap), y: cy + (l - (lines - 1) / 2) * (cellH + gap) });
  }
  return out;
}

export function Tray({ v, tucked, cells, left, open, active, busy, sel, onTap, onThrow, me, names, sp, onQueue, pickable, nextWho, pendingCard, label }: {
  v: NMView; tucked: boolean; cells: Play[]; left: Set<number>; open: number; active: boolean; busy: boolean; sel: number | null;
  onTap: (c: number) => void; onThrow: (c: number, from: DOMRect) => void; me: number; names: (who: number) => string;
  sp: number[] | null; onQueue: (p: Play) => void; pickable: boolean; nextWho: number | null; pendingCard: number | null; label: string;
}) {
  const [ref, { w: W, h: H }] = useBox();
  const n = v.hand.length;
  const top = 14, gap = W > 500 ? 10 : 6;
  // 手牌：按 10 张算出基准大小，牌少了适当变大
  const base = pack(10, W - 8, H - top - 4, { gap, cap: 128 });
  const now = n ? pack(n, W - 8, H - top - 4, { gap, cap: base.size * 1.22 }) : base;
  const small = Math.max(22, Math.min((W - 8 - 4 * 9) / 10, 50, H * 0.24 / R));
  const strip = tucked && cells.length > 0;
  const size = strip ? small : now.size;
  const pos = strip ? spots(n, 1, small, W / 2, H - (small * R) / 2 - 2, 4) : spots(n, now.lines, now.size, W / 2, top + (H - top) / 2, gap);
  const stripH = n ? H - small * R - 12 : H, st = pack(Math.max(cells.length, 3), W - 8, stripH - 4, { gap: 8, label: 20, cap: 104, max: 3 });
  // 牌很小时拉开距离，让名字写得下
  const stripLines = Math.min(st.lines, Math.max(1, cells.length)), stripCols = Math.max(1, Math.ceil(cells.length / stripLines));
  const stripGap = Math.max(8, Math.min(54 - st.size, (W - 8 - stripCols * st.size) / stripCols));
  const stripPos = spots(cells.length, stripLines, st.size, W / 2, stripH / 2, stripGap, 20);

  const drag = useRef<{ c: number; x: number; y: number; on: boolean; el: HTMLElement; t: number } | null>(null);
  const moved = useRef(false);
  const canDrag = active && !busy && !strip;
  const drop = (e: React.PointerEvent, cancel = false) => {
    const d = drag.current;
    drag.current = null;
    if (!d?.on) return;
    const dy = e.clientY - d.y, fast = dy / Math.max(1, e.timeStamp - d.t) < -0.5;
    const inner = d.el.firstElementChild as HTMLElement, r = inner.getBoundingClientRect();
    d.el.classList.remove("drag");
    document.querySelector(".nm-game")?.classList.remove("aim");
    inner.style.transform = "";
    setTimeout(() => { moved.current = false; }, 0);
    if (!cancel && (dy < -Math.max(56, size * 0.7) || (fast && dy < -24))) onThrow(d.c, r);
    else inner.animate([{ transform: `translate(${e.clientX - d.x}px,${dy}px) scale(1.12)` }, { transform: "none" }], { duration: 240, easing: "cubic-bezier(.2,.9,.3,1.2)" });
  };

  return (
    <div className={"nm-tray" + (strip ? " strip" : "")} ref={ref}>
      <div className={"nm-hand" + (active ? "" : " idle")} data-testid="nm-hand">
        {W > 0 && v.hand.map((c, i) => (
          <button key={c} className={"nm-handcard" + (sel === c ? " sel" : "") + (v.myPick === c ? " picked" : "") + (v.myPass === c ? " passed" : "")}
            style={{ ["--w" as string]: now.size + "px", ["--i" as string]: i, transform: `translate(${pos[i]!.x - now.size / 2}px,${pos[i]!.y - (now.size * R) / 2}px) scale(${size / now.size})` }}
            data-testid={"nm-hand-" + c} disabled={!active || busy || strip} aria-pressed={sel === c}
            onClick={() => { if (!moved.current) onTap(c); }}
            onPointerDown={(e) => { if (canDrag && e.isPrimary && e.button === 0) { drag.current = { c, x: e.clientX, y: e.clientY, on: false, el: e.currentTarget, t: e.timeStamp }; moved.current = false; } }}
            onPointerMove={(e) => {
              const d = drag.current;
              if (!d) return;
              const dx = e.clientX - d.x, dy = e.clientY - d.y;
              if (!d.on) {
                if (Math.hypot(dx, dy) < 9) return;
                d.on = moved.current = true;
                try { d.el.setPointerCapture(e.pointerId); } catch {}
                d.el.classList.add("drag");
                cue("lift");
              }
              (d.el.firstElementChild as HTMLElement).style.transform = `translate(${dx}px,${dy}px) rotate(${Math.max(-14, Math.min(14, dx / 9))}deg) scale(1.12)`;
              document.querySelector(".nm-game")?.classList.toggle("aim", dy < -Math.max(56, size * 0.7));
            }}
            onPointerUp={(e) => drop(e)} onPointerCancel={(e) => drop(e, true)}>
            <span className="nm-hc"><Card n={c} />
              {v.myPick === c && <i className="nm-tag">已出</i>}
              {v.myPass === c && <i className="nm-tag pass">传出</i>}
            </span>
          </button>
        ))}
        {!n && !strip && <p className="nm-note nm-empty">手牌出完了</p>}
      </div>
      {strip && W > 0 && (
        <div className="nm-queue" data-testid="nm-queue" aria-label={label}>
          {cells.map((p, i) => left.has(p.card) && (
            <button key={p.who + ":" + p.card} data-q={p.card} data-testid={"nm-q-" + p.who} disabled={!pickable && !sp} onClick={() => { feel("tap", { vibration: false }); onQueue(p); }}
              style={{ ["--w" as string]: st.size + "px", ["--g" as string]: stripGap + "px", left: stripPos[i]!.x, top: stripPos[i]!.y }}
              className={"nm-qitem" + (p.who === me ? " mine" : "") + (p.card === pendingCard ? " pending" : "") + (nextWho === p.who ? " next" : "") + (sp?.includes(p.who) ? " ordered" : "") + (pickable ? " pickable" : "")}>
              <small>{p.who === BUFFALO && <Pic name="buffalo" size={14} />}<span>{p.who === me ? "我" : names(p.who)}</span>{sp?.includes(p.who) ? ` #${sp.indexOf(p.who) + 1}` : ""}</small>
              <span className={"nm-flipcard" + (i < open ? " up" : "")}>
                <Card n={p.card} flipped={p.flipped ? p.key : undefined} />
                <CardBack className="nm-flipback" />
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
