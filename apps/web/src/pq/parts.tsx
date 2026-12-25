import { useEffect, useRef, useState, type ReactNode } from "react";

export function Sheet({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const old = document.activeElement as HTMLElement | null; ref.current?.focus(); const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(); }; addEventListener("keydown", key); return () => { removeEventListener("keydown", key); old?.focus?.(); }; }, []);
  return <div className="pq-mask" onClick={e => { if (e.target === e.currentTarget) close(); }}><div className="pq-sheet" role="dialog" aria-modal="true" aria-label={title} ref={ref} tabIndex={-1}><header><h2>{title}</h2><button type="button" className="pq-btn quiet" onClick={close}>关闭</button></header><div className="pq-sheet-body">{children}</div></div></div>;
}
export function Confirm({ title, text, yes, no, ok }: { title: string; text: string; yes: string; no: () => void; ok: () => void }) {
  return <Sheet title={title} close={no}><p>{text}</p><div className="pq-two"><button type="button" className="pq-btn" onClick={no}>先不</button><button type="button" className="pq-btn main" onClick={ok}>{yes}</button></div></Sheet>;
}
/** 服务器给的倒计时，自己往下数；演出没播完时停在满格。没有倒计时返回 null。 */
export function useClock(clock: { seconds: number; total: number; hold: number } | null, key: string) {
  const [left, setLeft] = useState<number | null>(clock?.seconds ?? null), end = useRef({ key: "", at: 0 });
  useEffect(() => {
    if (!clock) { setLeft(null); return; } const at = Date.now() + clock.hold + clock.seconds * 1000;
    // 服务器的秒数取过整，差不到一秒半就别来回跳
    if (end.current.key !== key || Math.abs(end.current.at - at) > 1500) end.current = { key, at };
    const tick = () => setLeft(Math.min(clock.total, Math.max(0, Math.ceil((end.current.at - Date.now()) / 1000)))); tick(); const t = setInterval(tick, 200); return () => clearInterval(t);
  }, [clock, key]);
  return left;
}
export function useBox() {
  const ref = useRef<HTMLDivElement>(null), [box, setBox] = useState({ w: 0, h: 0 });
  useEffect(() => { const n = ref.current; if (!n) return; const go = () => setBox(b => b.w === n.clientWidth && b.h === n.clientHeight ? b : { w: n.clientWidth, h: n.clientHeight }), o = new ResizeObserver(go); go(); o.observe(n); return () => o.disconnect(); }, []);
  return [ref, box] as const;
}
export const calm = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
