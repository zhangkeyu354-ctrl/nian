import { useEffect, useRef, type ReactNode } from "react";

export function Sheet({ title, close, children }: { title: string; /** 不给就是必须选，关不掉 */ close?: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const old = document.activeElement as HTMLElement | null; ref.current?.focus(); const key = (e: KeyboardEvent) => { if (e.key === "Escape") close?.(); }; addEventListener("keydown", key); return () => { removeEventListener("keydown", key); old?.focus?.(); }; }, []);
  return <div className="bw-mask" onClick={e => { if (e.target === e.currentTarget) close?.(); }}><div className="bw-sheet" role="dialog" aria-modal="true" aria-label={title} ref={ref} tabIndex={-1}><header><h2>{title}</h2>{close && <button type="button" className="bw-btn quiet" onClick={close}>关闭</button>}</header><div className="bw-sheet-body">{children}</div></div></div>;
}
export function Confirm({ title, text, yes, no, ok }: { title: string; text: string; yes: string; no: () => void; ok: () => void }) {
  return <Sheet title={title} close={no}><p>{text}</p><div className="bw-two"><button type="button" className="bw-btn" onClick={no}>先不</button><button type="button" className="bw-btn main" onClick={ok}>{yes}</button></div></Sheet>;
}
/** 标题字只带了界面用的字，名字里的字多半没有，单独用系统字，免得一半一半 */
export function Named({ text, names }: { text: string; names: string[] }) {
  const list = [...new Set(names)].filter(n => n && n !== "你").sort((a, b) => b.length - a.length); if (!list.length) return <>{text}</>;
  return <>{text.split(new RegExp(`(${list.map(n => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`)).map((x, i) => i % 2 ? <span key={i} className="bw-nm">{x}</span> : x)}</>;
}
export const calm = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
