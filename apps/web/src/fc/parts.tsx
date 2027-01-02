import { useEffect, useRef, type ReactNode } from "react";

export function Sheet({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const old = document.activeElement as HTMLElement | null; ref.current?.focus(); const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(); }; addEventListener("keydown", key); return () => { removeEventListener("keydown", key); old?.focus?.(); }; }, []);
  return <div className="fc-mask" onClick={e => { if (e.target === e.currentTarget) close(); }}><div className="fc-sheet" role="dialog" aria-modal="true" aria-label={title} ref={ref} tabIndex={-1}><header><h2>{title}</h2><button type="button" className="fc-btn" onClick={close}>关闭</button></header><div className="fc-sheet-body">{children}</div></div></div>;
}
export const Seg = <T extends string | number | boolean>({ label, options, value, off, set }: { label: string; options: readonly (readonly [T, string])[]; value: T; off: boolean; set: (v: T) => void }) => <div className="fc-seg" role="group" aria-label={label}>{options.map(([v, text]) => <button type="button" key={text} data-testid={`fc-${label}-${String(v)}`} aria-pressed={value === v} disabled={off} onClick={() => set(v)}>{text}</button>)}</div>;
export const Switch = ({ label, text, on, off, set }: { label: string; text: string; on: boolean; off?: boolean; set: (v: boolean) => void }) => <button type="button" className="fc-switch" role="switch" aria-checked={on} disabled={off} onClick={() => set(!on)}><span><b>{label}</b><small>{text}</small></span><i/></button>;
