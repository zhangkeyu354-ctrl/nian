import { useEffect, useRef, type ReactNode } from "react";
import { cue } from "./sfx.ts";
export const short = (name: string) => name.replace(/^电脑·/, "");
export function Sheet({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { cue("card"); const old = document.activeElement as HTMLElement | null; ref.current?.focus(); const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(); }; addEventListener("keydown", key); return () => { removeEventListener("keydown", key); old?.focus?.(); }; }, []);
  return <div className="wft-mask" onClick={e => { if (e.target === e.currentTarget) close(); }}><div className="wft-sheet" role="dialog" aria-modal="true" aria-label={title} ref={ref} tabIndex={-1}><header><h2>{title}</h2><button type="button" className="wft-btn" onClick={close}>关闭</button></header><div className="wft-body">{children}</div></div></div>;
}
/** 几选一。disabled 时只看不点 */
export function Seg<T extends string | number | boolean>({ of, list, now, off, set }: { of: string; list: [T, string, string?][]; now: T; off?: boolean; set: (v: T) => void }) {
  return <div className="wft-seg" data-n={list.length}>{list.map(([v, a, b]) => <button type="button" key={String(v)} data-testid={`wft-opt-${of}-${v}`} aria-pressed={now === v} disabled={off} onClick={() => set(v)}><b>{a}</b>{b && <small>{b}</small>}</button>)}</div>;
}
