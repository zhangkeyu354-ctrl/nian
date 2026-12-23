/** 截码战的零件：接线板、线索纸条、按住确认、倒计时、抽屉。 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { toast } from "../feel/index.ts";
import type { DCSnapshot } from "../../../../packages/shared/src/dc-protocol.ts";
import type { Team } from "../../../../packages/decrypto/src/index.ts";
import type { useDCRoom } from "./dc-net.ts";
import { Agent } from "./Art.tsx";
import { buzz, cue } from "./sfx.ts";

export type Room = ReturnType<typeof useDCRoom>;
export type View = NonNullable<DCSnapshot["view"]>;
export type Guesses = readonly [string[], (i: number, val: string) => void];
export const other = (t: Team) => (1 - t) as Team;
export const TC = ["white", "black"] as const;
export const calm = () => document.documentElement.dataset.motion === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches;
export const listed = (a: string[], max = 3) => (a.length > max ? `${a.slice(0, max - 1).join("、")} 等 ${a.length} 人` : a.join("、"));
export const NO_CLUE = "没写";

/** 以前每个编号给过的线索 */
export function notesFor(v: View, team: Team, rounds = 99) {
  const cols: string[][] = [[], [], [], []];
  v.teams[team].log.slice(0, rounds).forEach((r) => r.code.forEach((d, i) => { const c = r.clues[i]?.trim(); if (c) cols[d - 1].push(c); }));
  return cols;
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

const units = (text: string) => [...text].map((c) => (c.charCodeAt(0) < 0x2e80 ? 0.62 : 1));
function linesOf(text: string, f: number, w: number) {
  let lines = 1, x = 0;
  for (const u of units(text)) { if ((x + u) * f > w) { lines++; x = 0; } x += u; }
  return lines;
}
/** 字放进 w×h 里能有多大，照浏览器的断行一个字一个字排 */
export function fitText(text: string, w: number, h: number, max = 22, min = 10) {
  for (let f = max; f > min; f--) if (f <= w && linesOf(text, f, w) * f * 1.22 <= h) return f;
  return min;
}
/** 自己量大小的一段字 */
export function Fit({ text, max = 20, min = 10, className = "" }: { text: string; max?: number; min?: number; className?: string }) {
  const [ref, box] = useBox<HTMLSpanElement>();
  return <span ref={ref} className={"dc-fit " + className}><b style={{ fontSize: box.w ? fitText(text, box.w - 1, box.h, max, min) : min }}>{text}</b></span>;
}

/** 以前的线索排成一片小标签；字先缩小，再不够就只留最近几条，写明还有几条 */
function flow(list: string[], f: number, w: number, pad = 4, PAD = 12, GAP = 4) {
  let y = 0, x = 0;
  const line = f * 1.25 + pad;
  for (const t of list) {
    const full = units(t).reduce((a, b) => a + b, 0) * f + PAD, n = full > w ? linesOf(t, f, w - PAD) : 1, cw = Math.min(full, w);
    if (x && x + cw > w) { y += line + GAP; x = 0; }
    if (n > 1) { y += (n - 1) * f * 1.25; }
    x += cw + GAP;
  }
  return y + line;
}
export function Past({ list, empty, max = 16 }: { list: string[]; empty?: string; max?: number }) {
  const [ref, box] = useBox<HTMLSpanElement>();
  const slim = box.h < 42, fit = (l: string[], f: number) => (slim ? flow(l, f, box.w, 2, 8, 3) : flow(l, f, box.w)) <= box.h, tag = (n: number) => (box.w < 150 ? `+${n}` : `还有 ${n} 条`);
  let f = max, show = list, more = 0;
  if (box.w && list.length) {
    while (f > 10 && !fit(list, f)) f--;
    while (show.length > 1 && !fit(more ? [tag(more), ...show] : show, f)) { show = show.slice(1); more++; }
  }
  const cut = show.length === 1 && box.h > 0 && !fit(more ? [tag(more), ...show] : show, f); // 一条都折不下：排成一行，尾巴省略，点开情报记录看全
  if (cut) f = Math.min(13, Math.max(10, Math.floor((box.h - 4) / 1.25)));
  return <span ref={ref} className={"dc-past" + (cut ? " cut" : "") + (slim ? " slim" : "")} style={{ fontSize: f }}>{more > 0 && box.h > 14 && <em aria-label={`还有 ${more} 条`}>{tag(more)}</em>}{box.w > 0 && box.h > 14 && show.map((t, i) => <i key={i}>{t}</i>)}{!list.length && empty && box.h > 14 && <small>{empty}</small>}</span>;
}

/** m:ss 倒计时；urgent 时最后 10 秒出声 */
export function Countdown({ deadline, offset, urgent }: { deadline: number | null; offset: number; urgent?: boolean }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!deadline) return; setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, [deadline]);
  const left = deadline ? Math.max(0, Math.ceil((deadline - now - offset) / 1000)) : 0;
  useEffect(() => { if (urgent && left > 0 && left <= 10) cue("tick"); }, [left, urgent]);
  if (!deadline) return null;
  return <span className={"dc-timer" + (left <= 20 ? " low" : "")} role="timer" aria-label={`剩 ${left} 秒`}>{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</span>;
}

/** 按住才算数：条走满就执行，中途松手就算了。键盘按住回车或空格也行 */
export function HoldButton({ label, digits, disabled, onDone, ms = 600 }: { label: string; digits?: string; disabled?: boolean; onDone: () => void; ms?: number }) {
  const [on, setOn] = useState(false), [hint, setHint] = useState(false);
  const t = useRef<ReturnType<typeof setTimeout>[]>([]), done = useRef(onDone); done.current = onDone;
  const clear = () => { t.current.forEach(clearTimeout); t.current = []; };
  useEffect(() => clear, []);
  useEffect(() => { if (disabled) { clear(); setOn(false); setHint(false); } }, [disabled]);
  const start = () => {
    if (disabled || on) return;
    clear(); setOn(true); setHint(false);
    for (let i = 0; i < 5; i++) t.current.push(setTimeout(() => { cue("hold", i); buzz(8); }, (i * ms) / 5));
    t.current.push(setTimeout(() => { setOn(false); cue("lock"); buzz([20, 40, 60]); done.current(); }, ms));
  };
  const stop = () => { if (!on) return; clear(); setOn(false); setHint(true); t.current.push(setTimeout(() => setHint(false), 1600)); };
  return (
    <button type="button" className={"dc-primary dc-hold" + (on ? " on" : "")} disabled={disabled} style={{ "--hold": ms + "ms" } as CSSProperties}
      onPointerDown={(e) => { if (!e.button) { try { e.currentTarget.setPointerCapture(e.pointerId); } catch {} start(); } }} onPointerUp={stop} onPointerCancel={stop} onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && !e.repeat) { e.preventDefault(); start(); } }} onKeyUp={stop} onBlur={stop}>
      <i aria-hidden="true" /><b>{hint ? "按住别松手" : label}</b>{digits && !hint && <span className="dc-digits">{digits}</span>}
    </button>
  );
}

/* ---------- 接线板：左边三条线索，右边四个插口，用电缆连起来 ---------- */
export const WIRES = [["#e0503c", "#a8301f"], ["#3f7fd6", "#26549a"], ["#8d5bc4", "#5f3791"]] as const;
const L_MAX = 52;
/** 一根电缆：插头追着目标走，带一点弹性 */
function Cable({ i, x1, y1, tx, ty, plugged, held }: { i: number; x1: number; y1: number; tx: number; ty: number; plugged: boolean; held: boolean }) {
  const p = useRef({ x: tx, y: ty, vx: 0, vy: 0, a: plugged ? 0 : 72, raf: 0, on: false }), lines = useRef<SVGGElement>(null), head = useRef<SVGGElement>(null);
  useLayoutEffect(() => {
    const s = p.current, want = plugged ? 0 : held ? -14 : 72;
    const draw = () => {
      // 从线索这头平着出来，顺着插头的方向接上去，接好的再往下垂一点
      const c = Math.cos((s.a * Math.PI) / 180), n = Math.sin((s.a * Math.PI) / 180), ex = s.x - c * 12, ey = s.y - n * 12, len = Math.max(14, Math.min(L_MAX, Math.hypot(ex - x1, ey - y1) * 0.5)), sag = plugged ? 9 : 0;
      const d = `M${x1} ${y1}C${x1 + len} ${y1 + sag} ${ex - c * len} ${ey - n * len + sag} ${ex} ${ey}`;
      lines.current?.childNodes.forEach((n) => (n as SVGPathElement).setAttribute("d", d));
      head.current?.setAttribute("transform", `translate(${s.x} ${s.y}) rotate(${s.a})`);
    };
    if (!s.on || calm()) { s.on = true; s.x = tx; s.y = ty; s.a = want; draw(); return; }
    const k = held ? 0.5 : 0.17, damp = held ? 0.4 : 0.7;
    let last = performance.now(), acc = 0;
    const step = (now: number) => {
      acc = Math.min(100, acc + now - last); last = now;
      for (; acc >= 16; acc -= 16) { s.vx = (s.vx + (tx - s.x) * k) * damp; s.vy = (s.vy + (ty - s.y) * k) * damp; s.x += s.vx; s.y += s.vy; s.a += (want - s.a) * 0.25; }
      if (Math.abs(tx - s.x) + Math.abs(ty - s.y) + Math.abs(s.vx) + Math.abs(s.vy) + Math.abs(want - s.a) < 0.4) { s.x = tx; s.y = ty; s.a = want; s.vx = s.vy = 0; draw(); return; }
      draw(); s.raf = requestAnimationFrame(step);
    };
    draw(); s.raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(s.raf);
  }, [x1, y1, tx, ty, plugged, held]);
  const [c, d] = WIRES[i];
  return (
    <g>
      <g ref={lines} fill="none" strokeLinecap="round"><path stroke={d} strokeWidth="9" /><path stroke={c} strokeWidth="5.500" /></g>
      <g ref={head}><rect x="-13" y="-8" width="17" height="16" rx="4" fill={d} /><rect x="-13" y="-8" width="17" height="11" rx="4" fill={c} /><rect x="4" y="-4" width="9" height="8" rx="2" fill="#c9c2b2" /></g>
    </g>
  );
}

export interface Slot { title: string; ghost?: boolean; past: string[] }
export function PlugBoard({ clues, writer, slots, guess, onChange, truth, locked, onLook, look }: {
  /** 还没有线索时传 null，左边显示加密者在写 */
  clues: string[] | null; writer: { seat: number; team: Team; text: string };
  slots: Slot[]; guess: number[]; onChange?: (g: number[]) => void;
  /** 加密者自己看：每条线索的正确编号 */
  truth?: number[] | null;
  locked?: boolean;
  /** 不能接线的时候，点插口做什么 */
  onLook: () => void; look: string;
}) {
  const [ref, { w, h }] = useBox<HTMLDivElement>();
  const [cur, setCur] = useState<number | null>(null), [drag, setDrag] = useState<{ i: number; x: number; y: number } | null>(null), [over, setOver] = useState<number | null>(null);
  const live = !!onChange && !!clues, G = h < 200 ? 4 : h < 300 ? 6 : 8, zone = Math.max(46, Math.min(150, w * 0.17)), L = (w - zone) * (w > 520 ? 0.42 : 0.45), R = w - zone - L;
  const th = (h - G * 2) / 3, sh = (h - G * 3) / 4, tapeY = (i: number) => th * (i + 0.5) + G * i, slotY = (j: number) => sh * (j + 0.5) + G * j;
  useEffect(() => { if (!live) { setCur(null); setDrag(null); setOver(null); } }, [live]);
  const free = guess.findIndex((x) => !x), sel = !live ? null : cur ?? (free < 0 ? null : free);
  const shake = (el: Element | null) => { cue("no"); el?.animate([{ transform: "translateX(-4px)" }, { transform: "translateX(4px)" }, { transform: "none" }], 160); };
  /** 把第 i 条插到 d 号；那里已经有别的线就换过来 */
  const plug = (i: number, d: number) => {
    if (guess[i] === d) return setCur(null);
    const g = guess.slice(), was = g.indexOf(d);
    if (was >= 0) g[was] = g[i];
    g[i] = d; cue("plug", i); buzz(14); setCur(null); onChange!(g);
  };
  const pull = (i: number) => { const g = guess.slice(); g[i] = 0; cue("pull"); buzz(8); setCur(i); onChange!(g); };
  const tapTape = (i: number) => { if (!live) return; cue("pick"); setCur(cur === i ? null : i); };
  const tapSlot = (d: number, el: Element) => {
    if (!live) return onLook();
    const on = guess.indexOf(d);
    if (cur !== null) return on === cur ? pull(on) : plug(cur, d);
    if (on >= 0) return pull(on);
    if (free >= 0) return plug(free, d);
    shake(el); toast("三条都接好了，先点一条线索再换插口", "info");
  };
  const g = useRef<{ i: number; x: number; y: number; id: number; drag: boolean } | null>(null), skip = useRef(false);
  const local = (e: React.PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const slotAt = (x: number, y: number) => (x < L + zone * 0.45 || x > w + 30 || y < -20 || y > h + 20 ? null : Math.max(0, Math.min(3, Math.floor(y / (sh + G)))) + 1);
  const down = (e: React.PointerEvent) => {
    skip.current = false;
    if (!live || e.button || g.current) return;
    const el = (e.target as Element).closest<HTMLElement>("[data-tape],[data-slot]");
    if (!el) return;
    const i = el.dataset.tape !== undefined ? +el.dataset.tape : guess.indexOf(+el.dataset.slot!);
    if (i < 0) return;
    g.current = { i, x: e.clientX, y: e.clientY, id: e.pointerId, drag: false };
  };
  const move = (e: React.PointerEvent) => {
    const s = g.current;
    if (!s || s.id !== e.pointerId) return;
    if (!s.drag) { if (Math.hypot(e.clientX - s.x, e.clientY - s.y) < 8) return; s.drag = true; skip.current = true; try { ref.current!.setPointerCapture(e.pointerId); } catch {} cue("pull"); setCur(s.i); }
    const p = local(e);
    setDrag({ i: s.i, ...p }); setOver(slotAt(p.x, p.y));
  };
  const up = (e: React.PointerEvent) => {
    const s = g.current;
    if (!s || s.id !== e.pointerId) return;
    g.current = null;
    if (!s.drag) return;
    const p = local(e), d = slotAt(p.x, p.y);
    setDrag(null); setOver(null);
    if (!live) return;
    if (d) plug(s.i, d); else if (guess[s.i]) { pull(s.i); setCur(null); } else { cue("safe"); setCur(null); }
  };
  const cancel = () => { g.current = null; setDrag(null); setOver(null); };
  return (
    <div ref={ref} className={"dc-board" + (live ? " live" : "") + (locked ? " locked" : "") + (drag ? " dragging" : "")} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel}
      onClickCapture={(e) => { if (skip.current) { skip.current = false; e.stopPropagation(); } }}>
      {w > 0 && <>
        {clues ? clues.map((c, i) => (
          <button type="button" key={i} data-tape={i} className={"dc-tape" + (sel === i ? " sel" : "") + (c.trim() ? "" : " blank")} tabIndex={live ? 0 : -1} aria-pressed={live ? sel === i : undefined} aria-label={`第 ${i + 1} 条线索：${c.trim() || NO_CLUE}${guess[i] ? `，接在 ${guess[i]} 号` : ""}`}
            style={{ left: 0, top: tapeY(i) - th / 2, width: L, height: th, animationDelay: i * 110 + "ms", "--wire": WIRES[i][0] } as CSSProperties} onClick={() => tapTape(i)}>
            <Fit text={c.trim() || NO_CLUE} max={w > 520 ? 32 : 26} />
            {truth && <span className="dc-truth"><span className="dc-digits">{truth[i]}</span></span>}
          </button>
        )) : (
          <div className="dc-writing" style={{ width: L, height: h }}>
            <Agent i={writer.seat} team={writer.team} /><p>{writer.text}</p><span aria-hidden="true"><i /><i /><i /></span>
          </div>
        )}
        {slots.map((s, j) => {
          const i = guess.indexOf(j + 1);
          return (
            <button type="button" key={j} data-slot={j + 1} className={"dc-slot" + (i >= 0 && clues ? " on" : "") + (over === j + 1 ? " over" : "") + (live && cur !== null && i < 0 ? " open" : "")} aria-label={`${j + 1} 号${s.ghost ? "" : `，${s.title}`}${live ? "" : `，${look}`}`}
              style={{ left: L + zone, top: slotY(j) - sh / 2, width: R, height: sh, "--wire": i >= 0 && clues ? WIRES[i][0] : undefined } as CSSProperties} onClick={(e) => tapSlot(j + 1, e.currentTarget)}>
              <span className="n dc-digits">{j + 1}</span>
              <span className={"body" + (s.past.length ? "" : " solo") + (sh < 58 && R > 200 ? " row" : sh < 76 ? " tight" : "")}><span className={"word" + (s.ghost ? " ghost" : "")} style={{ height: s.past.length ? (sh < 58 && R > 200 ? sh - 8 : sh < 76 ? Math.max(17, sh * 0.32) : Math.min(36, sh * 0.42)) : Math.min(60, sh * 0.7) }}><Fit text={s.title} max={w > 520 ? 30 : 24} /></span>{s.past.length > 0 && <Past list={s.past} />}</span>
            </button>
          );
        })}
        {clues && (
          <svg className="dc-wires" width={w} height={h} aria-hidden="true">
            {[0, 1, 2].map((i) => <circle key={i} cx={L} cy={tapeY(i)} r="7" fill={WIRES[i][1]} />)}
            {[0, 1, 2, 3].map((j) => <circle key={j} className="jack" cx={L + zone} cy={slotY(j)} r={over === j + 1 ? 12 : 9} />)}
            {(live || locked || guess.some(Boolean)) && [0, 1, 2].map((i) => {
              const d = guess[i], held = drag?.i === i, up = !held && sel === i && !d;
              const at = held ? { tx: drag!.x, ty: drag!.y } : d ? { tx: L + zone - 11, ty: slotY(d - 1) } : { tx: L + (up ? Math.min(zone * 0.62, 46) : Math.min(zone * 0.45, 32)), ty: tapeY(i) + (up ? -4 : 36) };
              return <Cable key={i} i={i} x1={L} y1={tapeY(i)} {...at} plugged={!!d && !held} held={held || up} />;
            })}
          </svg>
        )}
      </>}
    </div>
  );
}

export function Sheet({ title, onClose, children, className = "" }: { title: ReactNode; onClose: () => void; children: ReactNode; className?: string }) {
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === "Escape" && onClose(); addEventListener("keydown", k); return () => removeEventListener("keydown", k); });
  return (
    <div className="dc-sheet" role="dialog" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={"dc-sheet-body " + className}>
        <div className="dc-row"><h2>{title}</h2><button type="button" className="dc-quiet" onClick={onClose}>关闭</button></div>
        {children}
      </div>
    </div>
  );
}
