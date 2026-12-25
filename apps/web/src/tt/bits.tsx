import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { Clock, Rule, Suit } from "../../../../packages/take-time/src/engine.ts";
import { calm } from "./parts.tsx";

export const A = "/assets/tt/";
export const Pic = ({ n, className, style }: { n: string; className?: string; style?: CSSProperties }) => <img src={`${A}${n}.webp`} alt="" draggable={false} className={className} style={style}/>;
/** 四个座位的颜色，牌、名牌、讨论里的字都用它认人 */
export const HUE = ["#b4512f", "#1f7f74", "#c38a1e", "#6b4a86"];
export const seatHue = (i: number) => ({ "--hue": HUE[i % 4] }) as CSSProperties;

/** 一张牌。v 是 null 就只有牌背；mine 是自己暗放的，牌背上夹一张只有自己看得到的小纸条 */
export function Card({ suit, v, up, mine, by, className, style, label }: { suit: Suit; v: number | null; up: boolean; mine?: boolean; by?: number; className?: string; style?: CSSProperties; label?: string }) {
  const s = suit === "S" ? "sun" : "moon";
  return <span className={"tt-card " + (className ?? "")} data-suit={suit} data-up={up || undefined} style={by === undefined ? style : { ...seatHue(by), ...style }} role={label ? "img" : undefined} aria-label={label}><span className="tt-flip">
    <span className="tt-side back"><Pic n={`card-${s}-back`}/>{mine && v !== null && <em>{v}</em>}</span><span className="tt-side face"><Pic n={`card-${s}`}/>{v !== null && <><i>{v}</i><b>{v}</b></>}</span></span>{by !== undefined && <u aria-hidden="true"/>}</span>;
}

const Mini = ({ s }: { s?: Suit }) => <i className="tt-mini" data-s={s}/>;
/** 印在时段上的记号：能用字说清的就用字 */
export function Mark({ r }: { r: Rule }): ReactNode {
  switch (r.k) {
    case "n": return <span className="tt-mark" data-k="n">{Array.from({ length: r.n }, (_, i) => <Mini key={i}/>)}</span>;
    case "mix": return <span className="tt-mark" data-k="n" data-many={r.s + r.m > 3 || undefined}>{Array.from({ length: r.s }, (_, i) => <Mini key={"s" + i} s="S"/>)}{Array.from({ length: r.m }, (_, i) => <Mini key={"m" + i} s="M"/>)}</span>;
    case "near": return <span className="tt-mark" data-k="near"><small>靠近</small><b>{r.t}</b></span>;
    case "ban": return <span className="tt-mark" data-k="ban"><b>{r.v[0]}<s>–</s>{r.v[r.v.length - 1]}</b></span>;
    case "ext": return <span className="tt-mark" data-k="ext">{r.suit && <Mini s={r.suit}/>}<strong><q>最</q>{r.hi ? "大" : "小"}</strong></span>;
    case "nth": return r.at === "last" ? <span className="tt-mark" data-k="near"><small>最后</small><small>一张</small></span> : <span className="tt-mark" data-k={r.at.length > 1 ? "nths" : "nth"}><span><small>第</small><b>{r.at.join("·")}</b></span><small>张</small></span>;
    case "sum": return <span className="tt-mark" data-k="sum"><b>{r.lo}–{r.hi}</b></span>;
    case "draw": return <span className="tt-mark" data-k="draw"><strong>补牌</strong></span>;
    case "spin": return <span className="tt-mark" data-k="spin"><svg viewBox="0 0 32 32" style={r.d < 0 ? { transform: "scaleX(-1)" } : undefined}><path d="M7 20A10 10 0 1 1 24 21" fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round"/><path d="M29.500 17.500 23.500 27 17.500 18z" fill="currentColor"/></svg></span>;
    case "no": return <span className="tt-mark" data-k="no"><svg viewBox="0 0 32 32"><circle cx="16" cy="16" r="11.500" fill="none" stroke="currentColor" strokeWidth="3.600"/><path d="M8 24 24 8" stroke="currentColor" strokeWidth="3.600"/></svg></span>;
    case "bird": return <span className="tt-mark" data-k="bird"><strong>雀</strong><b>{r.d > 0 ? "+" : "−"}{Math.abs(r.d)}</b></span>;
  }
}
/** 一直往前加的角度，免得 5 走到 0 时倒着转一大圈。dir 指定往哪边走 */
export function useTurn(at: number, dir = 0) {
  const total = useRef(at), last = useRef(at);
  if (last.current !== at) { let d = ((at - last.current) % 6 + 6) % 6; if (dir ? dir < 0 && d : d > 3) d -= 6; total.current += d; last.current = at; }
  return total.current * 60;
}
/** 数字往上跳到位 */
export function Num({ to, ms = 420 }: { to: number; ms?: number }) {
  const [n, set] = useState(calm() ? to : 0);
  useEffect(() => { if (calm()) { set(to); return; } const t0 = performance.now(); let id = 0; const go = () => { const k = Math.min(1, (performance.now() - t0) / ms); set(Math.round(to * (1 - (1 - k) ** 2))); if (k < 1) id = requestAnimationFrame(go); }; go(); return () => cancelAnimationFrame(id); }, [to]);
  return <>{n}</>;
}
export const isTwoMin = (c: Clock) => c.rules.flat().filter(r => r.k === "ext" && !r.hi && !r.suit).length === 2;
