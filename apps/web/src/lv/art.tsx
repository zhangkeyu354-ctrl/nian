import type { CSSProperties, ReactNode } from "react";
import type { Die as DieT, State } from "../../../../packages/las-vegas/src/engine.ts";

/** 每个座位的骰子颜色。骰子只放在米白底上，招牌的颜色都压暗一档，不抢骰子。 */
export const COLORS = ["#d2352b", "#2a60b4", "#2b8748", "#edae1c", "#8246a6", "#23202e", "#e8792a", "#4fb0d4"];
export const colorOf = (o: number) => o === -1 ? "#fffaf0" : o === -2 ? "#a7a0a8" : COLORS[o];
export const pipOf = (o: number) => o === -1 ? "#2a2145" : o === -2 ? "#5d5663" : o === 3 || o === 7 ? "#2a2145" : "#fff6e2";
const SPOT: Record<number, [number, number][]> = { 1: [[50, 50]], 2: [[27, 27], [73, 73]], 3: [[25, 25], [50, 50], [75, 75]], 4: [[28, 28], [72, 28], [28, 72], [72, 72]], 5: [[26, 26], [74, 26], [50, 50], [26, 74], [74, 74]], 6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]] };
export const pipsHtml = (f: number, fill: string) => `<svg viewBox="0 0 100 100" width="100%" height="100%">${SPOT[f].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${f === 1 ? 14 : 10.5}" fill="${fill}"/>`).join("")}</svg>`;
/** 踢人骰背后印一只鞋。 */
const BOOT = "M30 14h26v40c0 5 3 8 9 10l16 6c6 2 8 6 8 12v4H24c-2-10 6-18 6-32z";
export function Pips({ f, fill }: { f: number; fill: string }) { return <svg viewBox="0 0 100 100" aria-hidden="true">{SPOT[f].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={f === 1 ? 14 : 10.5} fill={fill}/>)}</svg>; }
export function Dice({ d, f = d.f ?? 5, style, blank }: { d: Pick<DieT, "o" | "big" | "kick" | "black" | "f"> & { id?: number }; f?: number; style?: CSSProperties; blank?: boolean }) {
  return <span className="lv-die" data-die={d.id} data-o={d.o} data-f={f} data-big={d.big} data-kick={d.kick} data-black={d.black} style={{ "--c": d.black ? "#23202e" : colorOf(d.o), "--p": d.black ? "#fff6e2" : pipOf(d.o), "--r": (d.black ? 5 : d.o === -1 ? 8 : d.o === -2 ? 9 : d.o) * 2 + (d.big ? 1 : 0), "--f": f - 1, ...style } as CSSProperties}>{blank ? <svg viewBox="0 0 100 100" aria-hidden="true"/> : <Pips f={f} fill="var(--p)"/>}{d.kick && <svg className="lv-boot" viewBox="0 0 100 100" aria-hidden="true"><path d={BOOT} fill="var(--p)"/></svg>}{d.black && <i style={{ background: colorOf(d.o) }}/>}</span>;
}
/** 钞票。万元为单位，0 是彩虹钞。 */
export function Bill({ v, small, ...rest }: { v: number; small?: boolean } & Record<`data-${string}`, string | number | undefined>) { return <span className="lv-bill" data-v={v} data-gold={v >= 10 || undefined} data-high={v >= 7 && v < 10 || undefined} data-small={small || undefined} {...rest}>{v ? <><b>{v}</b><small>万</small></> : <b>?</b>}</span>; }
export const billHtml = (v: number) => v ? `<b>${v}</b><small>万</small>` : "<b>?</b>";
export const Chip = ({ size = 16 }: { size?: number }) => <i className="lv-chip" style={{ width: size, height: size }} aria-hidden="true"/>;
export const chipHtml = '<i class="lv-chip" style="width:100%;height:100%"></i>';

const K = "#3a1d14", W = "#fbf0d4", M = "#e0a326", R = "#c62f24", T = "#1c6f66";
/** 禁止牌 */
export const NoEntry = () => <i className="lv-noentry" aria-hidden="true"/>;
/** 拳印：猜拳头用。 */
export const Fist = ({ n = 1, size = 26 }: { n?: number; size?: number }) => <span className="lv-fists">{Array.from({ length: n }, (_, i) => <svg key={i} viewBox="0 0 48 48" width={size} height={size} aria-hidden="true"><path d="M9 20c0-4 5-5 6-2 0-6 8-6 8-1 1-5 8-4 8 1 2-3 8-2 8 3v11c0 8-6 12-15 12S9 40 9 32z" fill="#f3dcae"/><path d="M15 18v8M23 17v9M31 18v8M9 30c5-4 12-3 17 0" fill="none" stroke={K} strokeWidth="2.600" strokeLinecap="round"/></svg>)}</span>;
export const Card = ({ id, name, text, small }: { id: number; name: string; text?: string; small?: boolean }) => <span className="lv-card" data-small={small || undefined}><i>{CARD_PIC[id]}</i><b>{name}</b>{text && <span>{text}</span>}</span>;
const pic = (d: ReactNode) => <svg viewBox="0 0 48 48" aria-hidden="true">{d}</svg>, sq = (x: number, y: number, c = R, r = 0, s = 16) => <rect x={x} y={y} width={s} height={s} rx="3" fill={c} transform={r ? `rotate(${r} ${x + s / 2} ${y + s / 2})` : undefined}/>, arrow = (d: string, h: string) => <><path d={d} fill="none" stroke={K} strokeWidth="4.500" strokeLinecap="round"/><path d={h} fill={K}/></>;
const CARD_PIC: Record<number, ReactNode> = {
  1: pic(<>{sq(26, 24)}{arrow("M34 18C31 7 16 7 13 20", "M5 18h16l-8 12z")}</>), 2: pic(<>{sq(3, 5, T)}{sq(29, 5, R)}{arrow("M11 25v9M37 25v9", "M4 32h14l-7 11zM30 32h14l-7 11z")}</>), 3: pic(<><path d="M24 6a18 18 0 1 0 18 18" fill="none" stroke={K} strokeWidth="5"/><path d="M27 8h15L30 22h12v5H23L35 13h-8z" fill={R}/></>),
  4: pic(<>{sq(2, 22, T, 0, 19)}{sq(27, 22, R, 0, 19)}<path d="m24 2 2.600 6 6.600.6-5 4.300 1.600 6.500L24 16l-5.800 3.400 1.600-6.500-5-4.300 6.600-.6z" fill={M}/></>), 5: pic(<>{sq(15, 15, R, 14, 18)}{arrow("M7 30A18 18 0 0 1 33 8", "M29 1l13 9-15 6z")}</>), 6: pic(<><path d="M4 16h30v18H4z" fill="#cfe0ae"/><circle cx="19" cy="25" r="5" fill={T}/><path d="M36 26v18M27 35h18" stroke={R} strokeWidth="6"/></>),
  7: pic(<>{sq(3, 6, R)}{sq(12, 13, R)}{arrow("M26 34h10", "M34 26l12 8-12 8z")}</>), 8: pic(<><path d="M3 8h26v15H3z" fill="#cfe0ae"/><path d="M19 27h26v15H19z" fill={M}/>{arrow("M36 12c5 1 6 4 6 8", "M36 18h12l-6 8z")}</>), 9: pic(<>{sq(3, 26, R)}{sq(21, 26, R)}{sq(12, 9, R)}<path d="M39 5v16M31 13h16" stroke={K} strokeWidth="5"/></>), 10: pic(<><circle cx="21" cy="27" r="17" fill={K}/><path d="M21 16v11l7 5" fill="none" stroke={W} strokeWidth="4" strokeLinecap="round"/><path d="M27 1h18L37 9h8L30 21l5-10h-9z" fill={M}/></>),
};
export const seatStyle = (i: number) => ({ "--c": colorOf(i), "--p": pipOf(i) }) as CSSProperties;
/** 名字里拿一个字当记号，电脑跳过「电脑·」。 */
export const initial = (name: string) => Array.from(name.replace(/^电脑·/, ""))[0] ?? "?";
export type { State };
