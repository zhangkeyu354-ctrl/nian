import { useEffect, useRef, type ReactNode } from "react";

export function Sheet({ title, close, children }: { title: string; /** 不给就是必须选，关不掉 */ close?: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const old = document.activeElement as HTMLElement | null; ref.current?.focus(); const key = (e: KeyboardEvent) => { if (e.key === "Escape") close?.(); }; addEventListener("keydown", key); return () => { removeEventListener("keydown", key); old?.focus?.(); }; }, []);
  return <div className="hg-mask" onClick={e => { if (e.target === e.currentTarget) close?.(); }}><div className="hg-sheet" role="dialog" aria-modal="true" aria-label={title} ref={ref} tabIndex={-1}><header><h2>{title}</h2>{close && <button type="button" className="hg-btn quiet" onClick={close}>关闭</button>}</header><div className="hg-sheet-body">{children}</div></div></div>;
}
export function Confirm({ title, text, yes, no, ok }: { title: string; text: string; yes: string; no: () => void; ok: () => void }) {
  return <Sheet title={title} close={no}><p>{text}</p><div className="hg-two"><button type="button" className="hg-btn" onClick={no}>先不</button><button type="button" className="hg-btn main" onClick={ok}>{yes}</button></div></Sheet>;
}
export const calm = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
