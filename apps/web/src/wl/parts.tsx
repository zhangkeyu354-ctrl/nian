import { useEffect, useRef, useState, type ReactNode } from "react";

export function Sheet({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const old = document.activeElement as HTMLElement | null; ref.current?.focus(); const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(); }; addEventListener("keydown", key); return () => { removeEventListener("keydown", key); old?.focus?.(); }; }, []);
  return <div className="wl-mask" onClick={e => { if (e.target === e.currentTarget) close(); }}><div className="wl-sheet" role="dialog" aria-modal="true" aria-label={title} ref={ref} tabIndex={-1}><header><h2>{title}</h2><button type="button" className="wl-btn quiet" onClick={close}>关闭</button></header><div className="wl-sheet-body">{children}</div></div></div>;
}
export function Confirm({ title, text, yes, no, ok }: { title: string; text: string; yes: string; no: () => void; ok: () => void }) {
  return <Sheet title={title} close={no}><p>{text}</p><div className="wl-two"><button type="button" className="wl-btn" onClick={no}>先不</button><button type="button" className="wl-btn main" onClick={ok}>{yes}</button></div></Sheet>;
}
/** 服务器给的秒数，自己往下数。 */
export function useSeconds(from: number | undefined, key: string) {
  const [now, setNow] = useState(from ?? 0);
  useEffect(() => { if (from === undefined) return; setNow(from); const end = Date.now() + from * 1000, t = setInterval(() => setNow(Math.max(0, Math.ceil((end - Date.now()) / 1000))), 250); return () => clearInterval(t); }, [from, key]);
  return now;
}
export const calm = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
