import type { CSSProperties, ReactNode } from "react";
import { GUESTS, STAFF, type Fx } from "../../../../packages/grand-hotel/src/cards.ts";
import { ITEM_NAME } from "../../../../packages/grand-hotel/src/engine.ts";
import { fxChips, type Chip } from "../../../../packages/grand-hotel/src/text.ts";

type K = "S" | "C" | "W" | "K" | "H";
const INK = "#3a2a1c";
const HEX = "M12 1.2 21.6 6.6v10.8L12 22.8 2.4 17.4V6.6z";
const FILL: Record<K, string> = { S: "#e2b26b", C: "#fffaf0", W: "#c23b3f", K: "#3b3431", H: "#f0c53a" };
const GLYPH: Record<K, ReactNode> = {
  S: <><path d="M5.6 13.9c.4-3 2.9-4.9 6.6-4.9 3.5 0 5.9 1.8 6.2 4.7.1 1.1-.6 1.8-1.7 1.8H7.3c-1.1 0-1.8-.6-1.7-1.6z" fill="#fbe6b4" stroke={INK} strokeWidth="1"/><path d="m8.6 13.3 1.3-2.3m1.7 2.3 1.2-2.7m1.9 2.7 1-2.2" stroke={INK} strokeWidth="1" strokeLinecap="round"/></>,
  C: <><path d="M5.6 11.6 15.8 7.8l2.6 3.8v4.7H5.6z" fill="#f7d9d2" stroke={INK} strokeWidth="1" strokeLinejoin="round"/><path d="M5.6 11.6h12.8M5.6 14h12.8" stroke={INK} strokeWidth="1"/><circle cx="13.6" cy="7.6" r="1.5" fill="#c23b3f"/></>,
  W: <><path d="M8.3 6h7.4c.4 3.6-.8 6-3.7 6S7.9 9.6 8.3 6z" fill="#fff3ea" stroke="#fff3ea" strokeWidth=".6"/><path d="M8.5 8.3h7c-.2 2-1.4 3.1-3.5 3.1S8.7 10.3 8.5 8.3z" fill="#7e1f2c"/><path d="M12 12v4.7m-2.6.4h5.2" stroke="#fff3ea" strokeWidth="1.3" strokeLinecap="round"/></>,
  K: <><path d="M6.9 9.4h8.6v2.9c0 2.3-1.5 3.6-4.3 3.6s-4.3-1.3-4.3-3.6z" fill="#fff8e8"/><path d="M15.5 10.3h1.1c1.9 0 1.9 3.2-1.6 3.2" fill="none" stroke="#fff8e8" strokeWidth="1.2"/><path d="M9.3 5.7c-.8.9.8 1.5 0 2.4m3.6-2.4c-.8.9.8 1.5 0 2.4" fill="none" stroke="#e8d9bb" strokeWidth=".9" strokeLinecap="round"/></>,
  H: <><path d="M10.7 4.6h2.6v3.1c0 1 1.6 1.7 1.6 3.7v6.9H9.1v-6.9c0-2 1.6-2.7 1.6-3.7z" fill="#3f7a45" stroke={INK} strokeWidth=".8"/><path d="M9.1 12.2h5.8v3.3H9.1z" fill="#fff6d9"/><path d="M10.7 4.6h2.6v2.5h-2.6z" fill="#d9a520"/></>,
};
/** 六角餐饮块，和实体版的木块一个样子。 */
export function ItemToken({ k, size = 20, dim }: { k: K; size?: number; dim?: boolean }) {
  return <svg className="gh-item" data-item={k} data-dim={dim || undefined} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><path d={HEX} fill={FILL[k]} stroke={INK} strokeWidth="1.3" strokeLinejoin="round"/>{GLYPH[k]}</svg>;
}
export function Icon({ k, size = 18 }: { k: Chip["icon"]; size?: number }) {
  if (k === "S" || k === "C" || k === "W" || k === "K" || k === "H") return <ItemToken k={k} size={size}/>;
  const body: Record<string, ReactNode> = {
    any: <><path d="M12 1.2 21.6 6.6v10.8L12 22.8 2.4 17.4V6.6z" fill="#fffaf0"/><path d="M12 1.2v21.6L2.4 17.4V6.6z" fill="#c23b3f"/><path d="M16.8 3.9v16.2l4.8-2.7V6.6z" fill="#3b3431"/><path d={HEX} fill="none" stroke={INK} strokeWidth="1.3" strokeLinejoin="round"/></>,
    coin: <><rect x="1.5" y="5.5" width="21" height="13" rx="1.5" fill="#8fbe57" stroke="#3f5f22" strokeWidth="1.3"/><circle cx="12" cy="12" r="3.9" fill="#dcebbd" stroke="#3f5f22" strokeWidth="1"/><path d="M11 9.8v4.4m2.3-4.4L11 12l2.3 2.2M4.5 8v1.8M19.5 14.2V16" stroke="#3f5f22" strokeWidth="1.1" strokeLinecap="round"/></>,
    emperor: <><path d="M7.2 22.5h9.6l-1.3-2.6h-7zM5.4 19.9c.2-3.9 2.7-5.4 6.6-5.4s6.4 1.5 6.6 5.4z" fill="#a5814d" stroke={INK} strokeWidth="1"/><path d="M8.3 6.8C8.3 3.7 9.7 2 12 2s3.7 1.7 3.7 4.8c0 3.7-1.4 6.3-3.7 6.3S8.3 10.5 8.3 6.8z" fill="#c9a56c" stroke={INK} strokeWidth="1"/><path d="M7.9 8.2c-.6 2.5.4 4.3 2 4.5.2-1.3 1-2.2 2.1-2.2s1.9.9 2.1 2.2c1.6-.2 2.6-2 2-4.5-1 1.5-2.3 1.6-4.1 1.1-1.8.5-3.1.4-4.1-1.1z" fill="#7a5a30"/><path d="m9.3 17.4 2.7 1.3 2.7-1.3" fill="none" stroke={INK} strokeWidth="1"/></>,
    vp: <><path d="M4.5 3.5h15v17h-15z" fill="#eec052" stroke={INK} strokeWidth="1.2"/><path d="M12 6.3l1.6 3.5 3.8.4-2.8 2.5.8 3.8-3.4-2-3.4 2 .8-3.8-2.8-2.5 3.8-.4z" fill="#8a5a12"/></>,
    card: <><rect x="4" y="4" width="13" height="17" rx="1.5" fill="#c08a4c" stroke={INK} strokeWidth="1.2"/><rect x="6" y="6.5" width="9" height="12.5" fill="#fff8e6"/><path d="M8 3h5v3H8z" fill="#5c4632"/><path d="M7.5 10h6m-6 3h6m-6 3h4" stroke="#8a7355" strokeWidth="1"/><path d="M19.5 8v6m-3-3h6" stroke="#2f7d4f" strokeWidth="2.2" strokeLinecap="round"/></>,
    hire: <><rect x="4" y="2.5" width="14" height="15" rx="1.5" fill="#c08a4c" stroke={INK} strokeWidth="1.2"/><rect x="6" y="5" width="10" height="10.5" fill="#fff8e6"/><circle cx="11" cy="8.7" r="2" fill="#8a7355"/><path d="M7.6 14c.3-2 1.5-2.9 3.4-2.9s3.1.9 3.4 2.9z" fill="#8a7355"/><path d="M13.5 16.5h4v3H20l-4.5 4-4.5-4h2.5z" fill="#c23b3f" stroke={INK} strokeWidth=".8"/></>,
    room: <><path d="M4 2.5h16v19H4z" fill="#8d6b43" stroke={INK} strokeWidth="1.2"/><path d="M6.5 5h11v16.5h-11z" fill="#fff1c4"/><path d="M6.5 5 13 7.5v16l-6.5-2z" fill="#d9b071" stroke={INK} strokeWidth="1"/><circle cx="11.3" cy="15" r=".9" fill={INK}/></>,
    occ: <><path d="M4 2.5h16v19H4z" fill="#8d6b43" stroke={INK} strokeWidth="1.2"/><path d="M6.5 5h11v16.5h-11z" fill="#b98a50"/><circle cx="15.3" cy="13" r="1" fill="#f0c53a"/><path d="M8.3 8h5v7.5h-5z" fill="#c23b3f" stroke={INK} strokeWidth=".8"/><circle cx="10.8" cy="9.8" r=".8" fill="#fff"/><path d="M9.3 12.5h3" stroke="#fff" strokeWidth="1"/></>,
    guest: <><circle cx="12" cy="5.5" r="3.5" fill="#f0cda2" stroke={INK} strokeWidth="1"/><path d="M6.5 13c.4-2.6 2.3-3.7 5.5-3.7s5.1 1.1 5.5 3.7z" fill="#58657a" stroke={INK} strokeWidth="1"/><path d="M2.5 12.5h19l-1.8 8.5c-1 1-2 .1-2.9-.2-1 .9-2 .9-3 0-1 .9-2.1.9-3.1 0-1 .9-2 .9-3 0-.9.3-1.9 1.2-2.9.2z" fill="#fffaf0" stroke={INK} strokeWidth="1.1"/></>,
    dance: <><circle cx="9" cy="4" r="2.3" fill="#3b3431"/><path d="M6.6 7h4.6l1 7-1.4 8H9.6L9 15.5 7.2 22H5.8z" fill="#3b3431"/><circle cx="15.2" cy="5.3" r="2.1" fill="#e2b26b" stroke={INK} strokeWidth=".8"/><path d="M13.5 8h3l.8 4.5 4.2 8.2c-3 1.6-7.2 1.6-9.5 0l1.8-8z" fill="#f4c6cb" stroke={INK} strokeWidth=".9"/><path d="M10.5 8.3 15 9.5" stroke="#3b3431" strokeWidth="1.7" strokeLinecap="round"/></>,
    die: <><rect x="3" y="3" width="18" height="18" rx="3.5" fill="#fffdf6" stroke={INK} strokeWidth="1.3"/><circle cx="8" cy="8" r="1.7" fill={INK}/><circle cx="12" cy="12" r="1.7" fill={INK}/><circle cx="16" cy="16" r="1.7" fill={INK}/></>,
    fill: <><path d="M3 13h18l-2 8.5H5z" fill="#fffaf0" stroke={INK} strokeWidth="1.2"/><path d="m7.5 6.5 3.3 3.5L17 3" fill="none" stroke="#2f7d4f" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"/></>,
  };
  return <svg className="gh-icon" data-icon={k} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">{body[k]}</svg>;
}
export function Chips({ fx, size = 16 }: { fx: Fx[]; size?: number }) {
  return <span className="gh-chips" aria-hidden="true">{fxChips(fx).map((c, i) => <span key={i}><Icon k={c.icon} size={size}/>{c.n && <b>{c.n}</b>}</span>)}</span>;
}
export const Plaque = ({ n }: { n: number }) => <span className="gh-plaque" data-neg={n < 0 || undefined} aria-hidden="true">{n < 0 ? "−" + -n : n}</span>;

const PIPS: Record<number, [number, number][]> = { 1: [[12, 12]], 2: [[7.5, 7.5], [16.5, 16.5]], 3: [[7, 7], [12, 12], [17, 17]], 4: [[7.5, 7.5], [16.5, 7.5], [7.5, 16.5], [16.5, 16.5]], 5: [[7, 7], [17, 7], [12, 12], [7, 17], [17, 17]], 6: [[7.5, 6.5], [16.5, 6.5], [7.5, 12], [16.5, 12], [7.5, 17.5], [16.5, 17.5]] };
export const CELEB_COLOR = ["#c8492f", "#d9a520", "#3c74b8"], CELEB_COLOR_NAME = ["红", "黄", "蓝"];
export function Die({ v, c, size = 24 }: { v: number; c?: number | null; size?: number }) {
  const tone = c == null ? "#fffdf6" : CELEB_COLOR[c], dot = c == null || c === 1 ? INK : "#fffdf6";
  return <svg className="gh-die" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true"><rect x="1.5" y="2.5" width="21" height="20.5" rx="4" fill="#00000026"/><rect x="1.5" y="1" width="21" height="20.5" rx="4" fill={tone} stroke={INK} strokeWidth="1.3"/>{(PIPS[v] ?? []).map(([x, y]) => <circle key={x + "," + y} cx={x} cy={y - .7} r="2" fill={dot}/>)}</svg>;
}

const GUEST_AT = new Map(GUESTS.map((g, i) => [g.id, i])), STAFF_AT = new Map(STAFF.map((g, i) => [g.id, i]));
/** 画像在大图里的位置。 */
export function faceAt(kind: "guest" | "staff", id: number) {
  const i = (kind === "guest" ? GUEST_AT : STAFF_AT).get(id) ?? 0, rows = Math.ceil((kind === "guest" ? GUESTS.length : STAFF.length) / 10);
  return { backgroundPosition: `${(i % 10) / 9 * 100}% ${Math.floor(i / 10) / (rows - 1) * 100}%`, backgroundSize: `1000% ${rows * 100}%` } satisfies CSSProperties;
}
/** 人物画像，合在两张大图里，只下载一次。 */
export function Face({ kind, id, className = "" }: { kind: "guest" | "staff"; id: number; className?: string }) {
  return <span className={`gh-face ${className}`} data-kind={kind} aria-hidden="true"><i style={faceAt(kind, id)}/></span>;
}
export const SEAT_COLOR = ["#7b4a86", "#1d807c", "#c9692a", "#46515f"];
export const orderText = (order: string) => { const n: Record<string, number> = {}; for (const c of order) n[c] = (n[c] ?? 0) + 1; return Object.entries(n).map(([k, x]) => `${ITEM_NAME[k as K]}${x > 1 ? "×" + x : ""}`).join("、"); };

/** 骰子的图，给掷骰演出直接拼成文字用；和 Die 画的一样。 */
export function dieMarkup(v: number, c?: number | null) {
  const tone = c == null ? "#fffdf6" : CELEB_COLOR[c], dot = c == null || c === 1 ? INK : "#fffdf6";
  return `<svg viewBox="0 0 24 24"><rect x="1.5" y="2.5" width="21" height="20.5" rx="4" fill="#00000026"/><rect x="1.5" y="1" width="21" height="20.5" rx="4" fill="${tone}" stroke="${INK}" stroke-width="1.3"/>${PIPS[v].map(([x, y]) => `<circle cx="${x}" cy="${y - .7}" r="2" fill="${dot}"/>`).join("")}</svg>`;
}
/** 一间房：没准备的是搭着脚手架的空框，准备好的开着门铺好床，住了人的关着门、窗里看得见客人。 */
export function RoomArt({ state, guestId }: { state: number; guestId?: number }) {
  if (!state) return <svg className="gh-room-art" viewBox="0 0 40 44" aria-hidden="true"><path d="M8 41V17c0-8 5-12 12-12s12 4 12 12v24z" fill="none" stroke="#3a2a1c" strokeOpacity=".5" strokeWidth="1.5" strokeDasharray="3 2.5"/></svg>;
  if (state === 1) return <svg className="gh-room-art" data-open viewBox="0 0 40 44" aria-hidden="true" stroke={INK} strokeWidth="1.5" strokeLinejoin="round"><path d="M7 42V16C7 8 12 4 20 4s13 4 13 12v26z" fill="#fff1c4"/><path d="M13 35V25h3v5h14v5z" fill="#fffdf6"/><path d="M16 30c0-3 2-4 5-4h9v4z" fill="#b93d2a"/><path d="M14 35v4M30 35v4" fill="none"/><path className="leaf" d="M7 42V16C7 10 9 7 13 5.5V46z" fill="#a97b45"/><circle cx="11" cy="28" r="1" fill="#f0c53a" stroke="none"/></svg>;
  return <span className="gh-room-in">{guestId ? <><Face kind="guest" id={guestId}/><svg viewBox="0 0 40 44" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0h40v44H0z" fill="none" stroke={INK} strokeWidth="3"/></svg></>
    : <svg className="gh-room-art" viewBox="0 0 40 44" aria-hidden="true" stroke={INK} strokeWidth="1.5" strokeLinejoin="round"><path d="M7 42V16C7 8 12 4 20 4s13 4 13 12v26z" fill="#7a4d2b"/><path d="M12 38V27h16v11zM12 23v-7c0-4 3-7 8-7s8 3 8 7v7z" fill="#8f5f38"/><circle cx="29.5" cy="25" r="1.5" fill="#f0c53a"/><path d="M15 14h10v13H15z" fill="#b93d2a"/><path d="M17.5 20.5l2 2 3.5-4" fill="none" stroke="#fff6e2" strokeWidth="2"/></svg>}</span>;
}

/** 藏在页面里的一套图标，演出要飞什么就从这里复制。 */
export const Sprites = () => <div className="gh-sprites" hidden>{(["coin", "vp", "emperor", "card", "hire", "S", "C", "W", "K", "H"] as const).map(k => <span key={k} data-sprite={k}><Icon k={k} size={26}/></span>)}</div>;
