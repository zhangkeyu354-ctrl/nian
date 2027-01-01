import { createPortal } from "react-dom";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
const ICON = { back: "M15 5l-7 7 7 7", log: "M5 4h11l3 3v13H5zM9 11h6M9 15h6", menu: "M4 7h16M4 12h16M4 17h16", close: "M6 6l12 12M18 6L6 18", say: "M4 5h16v11H11l-5 4v-4H4z", minus: "M6 12h12", plus: "M12 6v12M6 12h12", eye: "M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6zM12 9.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z", swap: "M7 7h11l-3-3M17 17H6l3 3", sound: "M4 10v4h4l5 4V6L8 10zM16.5 9a4 4 0 0 1 0 6", quiet: "M4 10v4h4l5 4V6L8 10zM17 10l4 4M21 10l-4 4", book: "M5 5h6l1 1 1-1h6v13h-6l-1 1-1-1H5zM12 6v12", check: "M5 12.5l4.5 4.5L19 7.5", warn: "M12 4l9 16H3zM12 10v5M12 17.6v.1", two: "M4 8h13l-3-3M20 16H7l3 3" };
export const Icon = ({ k }: { k: keyof typeof ICON }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICON[k]}/></svg>;
export function Sheet({ title, close, children, wide }: { title: string; close?: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const old = document.activeElement as HTMLElement | null; ref.current?.focus({ preventScroll: true }); const key = (e: KeyboardEvent) => { if (e.key === "Escape") close?.(); }; addEventListener("keydown", key); return () => { removeEventListener("keydown", key); old?.focus?.({ preventScroll: true }); }; }, []);
  // 挂在最外层：候场页自己会滚，挂在里面会跟着滚走
  return createPortal(<div className="sky-mask" onClick={e => { if (e.target === e.currentTarget) close?.(); }}><div className="sky-sheet" data-wide={wide || undefined} role="dialog" aria-modal="true" aria-label={title} ref={ref} tabIndex={-1}><header><h2>{title}</h2>{close && <button type="button" className="sky-round" aria-label="关闭" onClick={close}><Icon k="close"/></button>}</header><div className="sky-body">{children}</div></div></div>, document.querySelector(".sky") ?? document.body);
}
/** 服务器给的秒数，自己往下数 */
export function useSeconds(from: number | undefined, key: string) {
  const [now, setNow] = useState(from ?? 0);
  useEffect(() => { if (from === undefined) return; setNow(from); const end = Date.now() + from * 1000, t = setInterval(() => setNow(Math.max(0, Math.ceil((end - Date.now()) / 1000))), 250); return () => clearInterval(t); }, [from, key]);
  return now;
}
export const Fuse = ({ left, total }: { left: number; total: number }) => <div className="sky-fuse" role="timer" aria-label={`还剩 ${left} 秒`} data-hot={left <= 4 || undefined}><i style={{ transform: `scaleX(${total ? Math.max(0, left - 1) / total : 0})` }}/></div>;
export const Seg = <T extends string | number>({ list, on, set, off, label }: { list: [T, string][]; on: T | undefined; set: (v: T) => void; off?: boolean; label: string }) => <div className="sky-seg" role="group" aria-label={label} style={{ "--n": Math.min(4, list.length) } as CSSProperties}>{list.map(([k, t]) => <button type="button" key={k} aria-pressed={on === k} disabled={off} onClick={() => set(k)}>{t}</button>)}</div>;
