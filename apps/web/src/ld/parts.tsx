import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { Kind, Team } from "../../../../packages/landmarks/src/engine.ts";

/** items.webp 里的次序，和 scripts/ld-stage/convert.py 一致 */
const ITEMS = ["treasure", "green", "blue", "water", "trap", "curse", "amulet", "exit", "full", "dry", "gone"] as const;
export type ItemId = (typeof ITEMS)[number];
export const Item = ({ id, size, className, title }: { id: ItemId; size?: number; className?: string; title?: string }) => <i className={"ld-item" + (className ? " " + className : "")} data-item={id} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true} style={{ "--x": ITEMS.indexOf(id) % 6, "--y": Math.floor(ITEMS.indexOf(id) / 6), ...(size ? { width: size, height: size } : {}) } as CSSProperties}/>;
/** land.webp 里第几张：0–7 树丛，8 空地，9 凶地，10 木牌，11 出发点，12 绿队，13 蓝队 */
export const land = (i: number) => ({ "--x": i % 7, "--y": Math.floor(i / 7) }) as CSSProperties;
export const isItem = (k: Kind | null): k is Exclude<Kind, "start" | "empty"> => !!k && k !== "start" && k !== "empty";
export const NAMES: Record<Kind, string> = { start: "出发点", empty: "空地", treasure: "宝藏", green: "绿队宝藏", blue: "蓝队宝藏", water: "水源", trap: "陷阱", curse: "诅咒", amulet: "护身符", exit: "出口" };
export const TEAMS = ["绿队", "蓝队"] as const;
/** 每个人一种颜色，标记和头像用同一种 */
const COLORS = ["#d9482e", "#e8a21c", "#7a4fb0", "#1f7f8c", "#d2598c", "#5b7f1f", "#3a5fb5", "#a8602a", "#4a4f5c", "#0f9a6a"];
export const Face = ({ seat, name, off, small }: { seat: number; name: string; off?: boolean; small?: boolean }) => <i className="ld-face" data-off={off || undefined} data-small={small || undefined} style={{ background: COLORS[seat % COLORS.length] }}>{Array.from(name)[0]}</i>;
export const Compass = ({ size = 18 }: { size?: number }) => <svg className="ld-compass" viewBox="0 0 24 24" width={size} height={size} aria-hidden="true"><circle cx="12" cy="12" r="10.500" fill="#fff8e6" stroke="#8a5a34" strokeWidth="2.600"/><path d="M12 4.500 15 12H9Z" fill="#d9482e"/><path d="M12 19.500 9 12h6Z" fill="#46606a"/></svg>;
export const teamStyle = (t: Team | undefined) => t === undefined ? undefined : { "--team": t ? "#2f6fae" : "#3f8a3a" } as CSSProperties;

export function Sheet({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const old = document.activeElement as HTMLElement | null; ref.current?.focus(); const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(); }; addEventListener("keydown", key); return () => { removeEventListener("keydown", key); old?.focus?.(); }; }, []);
  return <div className="ld-mask" onClick={e => { if (e.target === e.currentTarget) close(); }}><div className="ld-sheet" role="dialog" aria-modal="true" aria-label={title} ref={ref} tabIndex={-1}><header><h2>{title}</h2><button type="button" className="ld-btn quiet" onClick={close}>关闭</button></header><div className="ld-sheet-body">{children}</div></div></div>;
}
export interface Ask { title: string; text: string; yes: string; run: () => void }
export const Confirm = ({ ask, close }: { ask: Ask; close: () => void }) => <div className="ld-mask" onClick={e => { if (e.target === e.currentTarget) close(); }}><div className="ld-sheet small" role="alertdialog" aria-modal="true" aria-label={ask.title}><h2>{ask.title}</h2><p>{ask.text}</p><div className="ld-row"><button type="button" className="ld-btn" data-testid="ld-cancel" onClick={close}>先不</button><button type="button" className="ld-btn main" data-testid="ld-confirm" onClick={() => { close(); ask.run(); }}>{ask.yes}</button></div></div></div>;
/** 服务器给的秒数，自己往下数。 */
export function useSeconds(from: number | undefined, key: string) {
  const [now, setNow] = useState(from ?? 0);
  useEffect(() => { if (from === undefined) return; setNow(from); const end = Date.now() + from * 1000, t = setInterval(() => setNow(Math.max(0, Math.ceil((end - Date.now()) / 1000))), 500); return () => clearInterval(t); }, [from, key]);
  return now;
}
