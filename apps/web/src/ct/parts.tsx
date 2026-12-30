import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
const ICON = { ship: "M3 16h18l-3 4H6zM12 3v13M12 4c4 2 6 5 6 9h-6", cloth: "M5 5h11a3 3 0 0 1 3 3v11H8a3 3 0 0 1-3-3zM5 9h11M9 5v11", lair: "M4 20V9l3 2V7l5 3 5-3v4l3-2v11zM10 20v-4h4v4", tower: "M8 21V9h8v12M6 9h12M9 9V5h6v4M12 5V2M10 21v-4h4v4", fit: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5", card: "M7 3h10v18H7zM10 8h4", hand: "M8 5h11v14H8zM5 7v14h11", sword: "M5 19l3-3M6.500 14.500l3 3M9 15L19 5V3h-2L7 13", road: "M8 21l2-18M16 21L14 3M12 5v3M12 11v3M12 17v3", crown: "M4 18h16M4 18L3 8l5 4 4-7 4 7 5-4-1 10", swap: "M4 8h14l-4-4M20 16H6l4 4", dice: "M5 5h14v14H5zM9 9h.01M15 15h.01M12 12h.01M15 9h.01M9 15h.01", back: "M15 5l-7 7 7 7", log: "M5 4h11l3 3v13H5zM9 11h6M9 15h6", menu: "M4 7h16M4 12h16M4 17h16", close: "M6 6l12 12M18 6L6 18", say: "M4 5h16v11H11l-5 4v-4H4z", minus: "M6 12h12", plus: "M12 6v12M6 12h12" };
export const Icon = ({ k }: { k: keyof typeof ICON }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICON[k]}/></svg>;
export function Sheet({ title, close, children, wide }: { title: string; close?: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const old = document.activeElement as HTMLElement | null; ref.current?.focus({ preventScroll: true }); const key = (e: KeyboardEvent) => { if (e.key === "Escape") close?.(); }; addEventListener("keydown", key); return () => { removeEventListener("keydown", key); old?.focus?.({ preventScroll: true }); }; }, []);
  return <div className="ct-mask" onClick={e => { if (e.target === e.currentTarget) close?.(); }}><div className="ct-sheet" data-wide={wide || undefined} role="dialog" aria-modal="true" aria-label={title} ref={ref} tabIndex={-1}><header><h2>{title}</h2>{close && <button type="button" className="ct-round" aria-label="关闭" onClick={close}><Icon k="close"/></button>}</header><div className="ct-body">{children}</div></div></div>;
}
/** 服务器给的秒数，自己往下数 */
export function useSeconds(from: number | undefined, key: string) {
  const [now, setNow] = useState(from ?? 0);
  useEffect(() => { if (from === undefined) return; setNow(from); const end = Date.now() + from * 1000, t = setInterval(() => setNow(Math.max(0, Math.ceil((end - Date.now()) / 1000))), 250); return () => clearInterval(t); }, [from, key]);
  return now;
}
export const Fuse = ({ left, total }: { left: number; total: number }) => <div className="ct-fuse" role="timer" aria-label={`还剩 ${left} 秒`} data-hot={left <= 5 || undefined}><b>{left}</b><i style={{ transform: `scaleX(${total ? Math.max(0, left - 1) / total : 0})` }}/></div>;
export const Seg = <T extends string | number>({ list, on, set, off, label }: { list: [T, string][]; on: T | undefined; set: (v: T) => void; off?: boolean; label: string }) => <div className="ct-seg" role="group" aria-label={label} style={{ "--n": Math.min(4, list.length) } as CSSProperties}>{list.map(([k, t]) => <button type="button" key={k} aria-pressed={on === k} disabled={off} onClick={() => set(k)}>{t}</button>)}</div>;
