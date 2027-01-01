import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ARTISTS, artistOf, titleOf, TYPE_NAME, typeOf, type Type } from "../../../../packages/modern-art/src/data.ts";

export const A = "/assets/moa/";
export const SEASON = ["第一季", "第二季", "第三季", "第四季"];
export const short = (name: string) => name.replace(/^电脑·/, "");
export const painter = (a: number) => ARTISTS[a].name;
export const tint = (a: number) => ({ "--c": ARTISTS[a].color }) as CSSProperties;
export const nameOf = (id: number) => `${painter(artistOf(id))}《${titleOf(id)}》`;
export const src = (id: number, big = false) => `${A}${big ? "c" : "s"}${id}.webp`;
export const HOW: Record<Type, string> = {
  open: "谁都能随时加价，没人再加就落槌", once: "从卖家左边起，每人只能出一次价，卖家最后", sealed: "每人悄悄写一个价，同时揭开，最高的拿走",
  fixed: "卖家定一个价，从左边起谁先要谁买走", double: "再配一幅同一位画家的画，两幅一起卖",
};
const PATH: Record<Type, ReactNode> = {
  open: <><path d="M9 14.5 4.5 19"/><path d="m8 7 7 7M11 4l7 7"/><path d="m9 8 3-3M14 13l3-3"/><path d="M12 21h9"/></>, once: <><path d="M20 12a8 8 0 1 1-3-6.2"/><path d="M20 3v5h-5"/></>,
  sealed: <><rect x="3" y="6" width="18" height="13" rx="1"/><path d="m3.5 7 8.5 7 8.5-7"/></>, fixed: <><path d="M3 4v8l9 9 8-8-9-9z"/><circle cx="8" cy="9" r="1.3"/></>, double: <><rect x="3" y="3" width="11" height="14"/><path d="M17.5 7H21v14H10v-1"/></>,
};
export const Icon = ({ t }: { t: Type }) => <svg viewBox="0 0 24 24" aria-hidden="true">{PATH[t]}</svg>;
export const Tag = ({ t }: { t: Type }) => <span className="moa-ty"><Icon t={t}/>{TYPE_NAME[t]}</span>;
/** 一幅画。big 是大图，先垫着小图，大图好了再换上 */
export function Art({ id, big, alt = true }: { id: number; big?: boolean; alt?: boolean }) {
  return <span className="moa-art" style={big ? { backgroundImage: `url(${src(id)})` } : undefined}><img src={src(id, big)} alt={alt ? `${nameOf(id)}，${TYPE_NAME[typeOf(id)]}` : ""} draggable={false}/></span>;
}
export const Num = ({ children, className = "" }: { children: ReactNode; className?: string }) => <b className={"moa-n " + className}>{children}</b>;
export const calm = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
/** 数字滚到新的数。from 给了就先从它开始 */
export function Roll({ to, from, wait = 0, ms = 700, className }: { to: number; from?: number; wait?: number; ms?: number; className?: string }) {
  const [n, set] = useState(from ?? to), now = useRef(from ?? to);
  useEffect(() => {
    const a = now.current; if (a === to) return; if (calm()) { now.current = to; set(to); return; } let id = 0, t0 = 0;
    const go = (t: number) => { t0 ||= t; const k = Math.min(1, Math.max(0, (t - t0 - wait) / ms)), v = Math.round(a + (to - a) * (1 - (1 - k) ** 3)); now.current = v; set(v); if (k < 1) id = requestAnimationFrame(go); };
    id = requestAnimationFrame(go); return () => cancelAnimationFrame(id);
  }, [to]);
  return <Num className={className}>{n}</Num>;
}
export function Sheet({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const old = document.activeElement as HTMLElement | null; ref.current?.focus(); const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(); }; addEventListener("keydown", key); return () => { removeEventListener("keydown", key); old?.focus?.(); }; }, []);
  return <div className="moa-mask" onClick={e => { if (e.target === e.currentTarget) close(); }}><div className="moa-sheet" role="dialog" aria-modal="true" aria-label={title} ref={ref} tabIndex={-1}><header><h2>{title}</h2><button type="button" className="moa-btn" onClick={close}>关闭</button></header><div className="moa-body">{children}</div></div></div>;
}
/** 剩下多少毫秒，每 200 毫秒数一次 */
export function useLeft(left: number, key: string | number) {
  const [now, set] = useState(left), end = useRef(0);
  useLayoutEffect(() => { end.current = performance.now() + left; set(left); const t = setInterval(() => set(Math.max(0, end.current - performance.now())), 200); return () => clearInterval(t); }, [left, key]);
  return now;
}
/** 大图：点画、点手牌都能看 */
export function Zoom({ id, note, close }: { id: number; note?: ReactNode; close: () => void }) {
  const t = typeOf(id);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") close(); }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, []);
  return <div className="moa-zoom" role="dialog" aria-label={nameOf(id)} onClick={close}><div className="im"><Art id={id} big/></div><div className="tx"><h2>{nameOf(id)}</h2><p className="ex">{ARTISTS[artistOf(id)].size} 幅里的一幅</p><Tag t={t}/><p className="ex">{HOW[t]}。</p>{note}<button type="button" className="moa-btn inv">看好了</button></div></div>;
}
