import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { src } from "./Card.tsx";
export const grow = (n: number) => n >= 10 ? 4 : n >= 8 ? 3 : n >= 5 ? 2 : n >= 3 ? 1 : 0;
/** 松饼小人：第几个座位就是第几种口味，手牌越多胀得越高，张数印在纸杯上 */
export const Puff = ({ i, n, at }: { i: number; n?: number; at?: string }) => <span className="mt-puff" data-at={at} data-cup={i % 8}><img key={grow(n ?? 5)} src={src(`m${i % 8}${grow(n ?? 5)}`)} alt="" draggable={false}/>{n !== undefined && <b key={"n" + n}>{n}</b>}</span>;
const ICON = { back: "M15 5l-7 7 7 7", log: "M5 4h11l3 3v13H5zM9 11h6M9 15h6", menu: "M4 7h16M4 12h16M4 17h16", close: "M6 6l12 12M18 6L6 18", say: "M4 5h16v11H11l-5 4v-4H4z", minus: "M6 12h12", plus: "M12 6v12M6 12h12" };
export const Icon = ({ k }: { k: keyof typeof ICON }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICON[k]}/></svg>;
export function Sheet({ title, close, children, wide }: { title: string; close?: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const old = document.activeElement as HTMLElement | null; ref.current?.focus({ preventScroll: true }); const key = (e: KeyboardEvent) => { if (e.key === "Escape") close?.(); }; addEventListener("keydown", key); return () => { removeEventListener("keydown", key); old?.focus?.({ preventScroll: true }); }; }, []);
  return <div className="mt-mask" onClick={e => { if (e.target === e.currentTarget) close?.(); }}><div className="mt-sheet" data-wide={wide || undefined} role="dialog" aria-modal="true" aria-label={title} ref={ref} tabIndex={-1}><header><h2>{title}</h2>{close && <button type="button" className="mt-round" aria-label="关闭" onClick={close}><Icon k="close"/></button>}</header><div className="mt-body">{children}</div></div></div>;
}
/** 服务器给的秒数，自己往下数 */
export function useSeconds(from: number | undefined, key: string) {
  const [now, setNow] = useState(from ?? 0);
  useLayoutEffect(() => { if (from === undefined) return; setNow(from); const end = Date.now() + from * 1000, t = setInterval(() => setNow(Math.max(0, Math.ceil((end - Date.now()) / 1000))), 250); return () => clearInterval(t); }, [from, key]);
  return now;
}
export const Fuse = ({ left, total }: { left: number; total: number }) => <div className="mt-timer" role="timer" aria-label={`还剩 ${left} 秒`} data-hot={left <= 4 || undefined}><span className="mt-fuse" data-hot={left <= 4 || undefined}><i style={{ transform: `scaleX(${total ? Math.max(0, left - 1) / total : 0})` }}/></span>{total > 0 && <b>{Math.max(0, left)} 秒</b>}</div>;
export const Seg = <T extends string | number>({ list, on, set, off, label }: { list: [T, string][]; on: T | undefined; set: (v: T) => void; off?: boolean; label: string }) => <div className="mt-seg" role="group" aria-label={label} style={{ "--n": Math.min(4, list.length) } as CSSProperties}>{list.map(([k, t]) => <button type="button" key={k} aria-pressed={on === k} disabled={off} onClick={() => set(k)}>{t}</button>)}</div>;
