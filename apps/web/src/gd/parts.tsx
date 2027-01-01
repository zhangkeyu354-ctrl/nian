import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
const ICON = { back: "M15 5l-7 7 7 7", log: "M5 4h11l3 3v13H5zM9 11h6M9 15h6", menu: "M4 7h16M4 12h16M4 17h16", close: "M6 6l12 12M18 6L6 18", say: "M4 5h16v11H11l-5 4v-4H4z", minus: "M6 12h12", plus: "M12 6v12M6 12h12", turn: "M7 3h10v18H7zM3 8c-1.500 4-.5 8 2 11M21 16c1.500-4 .5-8-2-11", swap: "M4 8h13l-4-4M20 16H7l4 4", bot: "M5 9h14v10H5zM12 9V5M9 13v2M15 13v2", memo: "M4 5h16v14H4zM4 10h16M9 5v14", sort: "M5 6h14M5 12h9M5 18h5", group: "M4 7h7v12H4zM13 5h7v14h-7", sound: "M4 9h4l5-4v14l-5-4H4zM17 9c1.500 2 1.500 4 0 6" };
export const Icon = ({ k }: { k: keyof typeof ICON }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICON[k]}/></svg>;
export function Sheet({ title, close, children, wide }: { title: string; close?: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const old = document.activeElement as HTMLElement | null; ref.current?.focus({ preventScroll: true }); const key = (e: KeyboardEvent) => { if (e.key === "Escape") close?.(); }; addEventListener("keydown", key); return () => { removeEventListener("keydown", key); old?.focus?.({ preventScroll: true }); }; }, []);
  return <div className="gd-mask" onClick={e => { if (e.target === e.currentTarget) close?.(); }}><div className="gd-sheet" data-wide={wide || undefined} role="dialog" aria-modal="true" aria-label={title} ref={ref} tabIndex={-1}><header><h2>{title}</h2>{close && <button type="button" className="gd-round" aria-label="关闭" onClick={close}><Icon k="close"/></button>}</header><div className="gd-body">{children}</div></div></div>;
}
/** 服务器给的秒数，自己往下数 */
export function useSeconds(from: number | undefined, key: string) {
  const [now, setNow] = useState(from ?? 0);
  useEffect(() => { if (from === undefined) return; setNow(from); const end = Date.now() + from * 1000, t = setInterval(() => setNow(Math.max(0, Math.ceil((end - Date.now()) / 1000))), 250); return () => clearInterval(t); }, [from, key]);
  return now;
}
export const Fuse = ({ left, total }: { left: number; total: number }) => <div className="gd-fuse" role="timer" aria-label={`还剩 ${left} 秒`} data-hot={left <= 4 || undefined}><i style={{ transform: `scaleX(${total ? Math.max(0, left - 1) / total : 0})` }}/></div>;
export const Seg = <T extends string | number>({ list, on, set, off, label }: { list: [T, string][]; on: T | undefined; set: (v: T) => void; off?: boolean; label: string }) => <div className="gd-seg" role="group" aria-label={label} style={{ "--n": Math.min(5, list.length) } as CSSProperties}>{list.map(([k, t]) => <button type="button" key={k} aria-pressed={on === k} disabled={off} onClick={() => set(k)}>{t}</button>)}</div>;
