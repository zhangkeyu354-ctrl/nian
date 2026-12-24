import { useEffect, useRef, useState, type ReactNode } from "react";
import { card, KIND_TEXT } from "../../../../packages/miams/src/cards.ts";
import { CardFace } from "./art.tsx";

export function Sheet({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const old = document.activeElement as HTMLElement | null; ref.current?.focus(); const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(); }; addEventListener("keydown", key); return () => { removeEventListener("keydown", key); old?.focus?.(); }; }, []);
  return <div className="mi-mask" onClick={e => { if (e.target === e.currentTarget) close(); }}><div className="mi-sheet" role="dialog" aria-modal="true" aria-label={title} ref={ref} tabIndex={-1}><header><h2>{title}</h2><button type="button" className="mi-btn quiet" onClick={close}>关闭</button></header><div className="mi-sheet-body">{children}</div></div></div>;
}
/** 牌面加一段话。 */
export const CardLine = ({ id, note, children }: { id: number; note?: string; children?: ReactNode }) => <div className="mi-line"><CardFace id={id}/><div><p>{card(id).text}</p><small>{note ?? KIND_TEXT[card(id).kind]}</small>{children}</div></div>;
/** 服务器给的秒数，自己往下数。 */
export function useSeconds(from: number | undefined, key: string) {
  const [now, setNow] = useState(from ?? 0);
  useEffect(() => { if (from === undefined) return; setNow(from); const end = Date.now() + from * 1000, t = setInterval(() => setNow(Math.max(0, Math.ceil((end - Date.now()) / 1000))), 500); return () => clearInterval(t); }, [from, key]);
  return now;
}
