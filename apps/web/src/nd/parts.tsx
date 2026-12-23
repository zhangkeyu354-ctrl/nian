/** 脑洞量表的零件：试管、头像、题目条、按住确认、倒计时圈、抽屉、飞牌。 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { NDQuestion } from "../../../../packages/naodong-scale/src/index.ts";
import { buzz, cue } from "./sfx.ts";

export const stage = (n: string) => `/assets/naodong-scale/stage/${n}.webp`;
export const calm = () => document.documentElement.dataset.motion === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches;

/** 1 到 10 的颜色，和 scripts/nd-stage/scene.py 的试管一致 */
const HUES = ["#3d7be0", "#2fa7d8", "#25b8a0", "#63c05a", "#b5cf3c", "#f3cf3a", "#f8a934", "#f27f3b", "#e6554a", "#d0367c"];
/** 色块上的字：蓝、红、紫红用白字，其余用深色 */
export const hue = (n: number) => ({ "--n": HUES[n - 1] ?? "#8d7f76", "--on-n": [1, 9, 10].includes(n) ? "#fff" : "#2e2022" }) as CSSProperties;

/** 座位颜色 */
const INKS = ["#c4473c", "#2f6fc0", "#b87708", "#2b8558", "#7f4fb8", "#c75a1e", "#17808f", "#b83f77", "#6a7a22"];
export const pc = (i: number) => ({ "--pc": INKS[i % INKS.length] }) as CSSProperties;
export const Face = ({ i, name }: { i: number; name: string }) => <span className="nd-face" style={pc(i)} aria-hidden="true">{[...name][0] ?? "?"}</span>;

/** 一支试管，n 是液面（0 是空的） */
export function Vial({ n, className = "" }: { n: number; className?: string }) {
  return <span className={"nd-vial " + className}><img src={stage(`vial-${n}`)} alt="" draggable={false} /></span>;
}
let warmed = false;
/** 先把十支试管和灯泡下载好，涨起来才不会闪 */
export function warm() {
  if (warmed) return; warmed = true;
  for (const n of [...Array.from({ length: 11 }, (_, i) => `vial-${i}`), "bulb-on", "bulb-off"]) { const im = new Image(); im.src = stage(n); }
}
/** 液面从 0 一格一格涨到 n */
export function useRise(n: number, o: { at: number; step: number; key: string; sound?: boolean; skip?: boolean }) {
  const [v, setV] = useState(o.skip ? n : 0);
  useEffect(() => {
    if (o.skip || calm()) { setV(n); return; }
    setV(0);
    const t = Array.from({ length: n }, (_, i) => setTimeout(() => { setV(i + 1); if (o.sound) cue("fill", i + 1); }, o.at + i * o.step));
    return () => t.forEach(clearTimeout);
  }, [o.key, n, o.skip]);
  return v;
}

/** 题目和两端的意思；mark 是只有自己看得到的刻度 */
export function Topic({ q, mark }: { q: NDQuestion; mark?: number | null }) {
  return (
    <section className={"nd-topic" + ([...q.text].length > 26 ? " long" : "")} aria-label="本轮题目">
      <h2>{q.text}</h2>
      <div className="nd-ends"><span><b>1</b>{q.low}</span><span>{q.high}<b>10</b></span></div>
      <div className="nd-bar">{HUES.map((c, i) => <i key={c} className={mark === i + 1 ? "mark" : ""} style={{ background: c }} />)}</div>
    </section>
  );
}

/** 按住才算数：条走满就执行，中途松手就算了。键盘按住回车或空格也行 */
export function HoldButton({ label, disabled, onDone, ms = 650 }: { label: string; disabled?: boolean; onDone: () => void; ms?: number }) {
  const [on, setOn] = useState(false), [hint, setHint] = useState(false);
  const t = useRef<ReturnType<typeof setTimeout>[]>([]), done = useRef(onDone); done.current = onDone;
  const clear = () => { t.current.forEach(clearTimeout); t.current = []; };
  useEffect(() => clear, []);
  useEffect(() => { if (disabled) { clear(); setOn(false); } }, [disabled]);
  const start = () => {
    if (disabled || on) return;
    clear(); setOn(true); setHint(false);
    for (let i = 0; i < 5; i++) t.current.push(setTimeout(() => { cue("hold", i); buzz(8); }, (i * ms) / 5));
    t.current.push(setTimeout(() => { setOn(false); buzz([20, 40, 60]); done.current(); }, ms));
  };
  const stop = () => { if (!on) return; clear(); setOn(false); setHint(true); t.current.push(setTimeout(() => setHint(false), 1600)); };
  return (
    <button type="button" className={"nd-primary nd-hold" + (on ? " on" : "")} disabled={disabled} style={{ "--hold": ms + "ms" } as CSSProperties}
      onPointerDown={(e) => { if (!e.button) { try { e.currentTarget.setPointerCapture(e.pointerId); } catch {} start(); } }} onPointerUp={stop} onPointerCancel={stop} onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && !e.repeat) { e.preventDefault(); start(); } }} onKeyUp={stop} onBlur={stop}>
      <i aria-hidden="true" /><b>{hint ? "按住别松手" : label}</b>
    </button>
  );
}

/** 倒计时圈，left 是秒 */
export function Ring({ left, total }: { left: number; total: number }) {
  const C = 2 * Math.PI * 16;
  return (
    <span className={"nd-ring" + (left <= 10 ? " low" : "")} role="timer" aria-label={`剩余 ${left} 秒`}>
      <svg viewBox="0 0 38 38" aria-hidden="true"><circle cx="19" cy="19" r="16" /><circle className="fg" cx="19" cy="19" r="16" strokeDasharray={C} strokeDashoffset={C * (1 - Math.min(1, left / total))} /></svg>
      <b>{left}</b>
    </span>
  );
}

/** 元素的内框大小，跟着窗口和键盘变 */
export function useBox<T extends HTMLElement>() {
  const ref = useRef<T>(null), [box, setBox] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const read = () => setBox((b) => (b.w === el.clientWidth && b.h === el.clientHeight ? b : { w: el.clientWidth, h: el.clientHeight }));
    read(); const ro = new ResizeObserver(read); ro.observe(el); return () => ro.disconnect();
  }, []);
  return [ref, box] as const;
}
/** 让 el 从 from 飞到自己现在的位置 */
export function flyIn(el: Element | null | undefined, from: DOMRect | undefined | null, o: { ms?: number; delay?: number; turn?: number; lift?: number } = {}) {
  if (!el || !from?.width || calm()) return;
  const to = el.getBoundingClientRect(); if (!to.width) return;
  const x = from.left + from.width / 2 - to.left - to.width / 2, y = from.top + from.height / 2 - to.top - to.height / 2, k = Math.min(3, from.width / to.width), r = o.turn ?? 0;
  el.animate([{ transform: `translate(${x}px,${y}px) scale(${k}) rotate(${r}deg)` }, { transform: `translate(${x * 0.36}px,${y * 0.36 - (o.lift ?? 20)}px) scale(${(k + 1) / 2 + 0.05}) rotate(${r * -0.3}deg)`, offset: 0.6 }, { transform: "none" }],
    { duration: o.ms ?? 420, delay: o.delay ?? 0, easing: "cubic-bezier(.3,.6,.3,1)", fill: "backwards" });
}

/** 从下面升上来的一张纸 */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const y0 = useRef<number | null>(null);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); });
  return (
    <div className="nd-sheet-wrap" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="nd-sheet" role="dialog" aria-modal="true" aria-label={title}>
        <header onPointerDown={(e) => { y0.current = e.clientY; }} onPointerUp={(e) => { if (y0.current !== null && e.clientY - y0.current > 45) onClose(); y0.current = null; }}><h2>{title}</h2><button type="button" className="nd-chip" onClick={onClose}>关闭</button></header>
        <div className="nd-sheet-body">{children}</div>
      </section>
    </div>
  );
}
