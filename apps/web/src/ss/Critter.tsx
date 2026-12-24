/** 过海关的八种动物和缉私警长，画法照官方封面那只猞猁：粗墨线、平涂、排线。长相只跟座位走。 */
import type { CSSProperties, ReactNode } from "react";

export type Mood = "calm" | "sweat" | "smug" | "caught";
const INK = "#35200f";
type Kind = "lynx" | "fox" | "frog" | "raccoon" | "rabbit" | "bear" | "pig" | "duck";
const CAST: { kind: Kind; fur: string; pale: string; coat: string; dark: string; hat: ReactNode }[] = [
  { kind: "lynx", fur: "#b8923e", pale: "#efe0a2", coat: "#6b34a5", dark: "#4d2080", hat: fedora("#5b2b92", "#b9307f") },
  { kind: "fox", fur: "#e8752a", pale: "#fff0d4", coat: "#2f8f83", dark: "#1f6a62", hat: beret("#c83349") },
  { kind: "frog", fur: "#7fb63b", pale: "#d9ec9a", coat: "#e0a51c", dark: "#b07c0c", hat: null },
  { kind: "raccoon", fur: "#8d929e", pale: "#eceef2", coat: "#cf4038", dark: "#9d2a26", hat: beanie("#2f6fb2", "#f3c33a") },
  { kind: "rabbit", fur: "#f0dfc6", pale: "#fffaf0", coat: "#d8568e", dark: "#a83a69", hat: null },
  { kind: "bear", fur: "#8a5630", pale: "#d9ac76", coat: "#3c74ba", dark: "#28548c", hat: straw() },
  { kind: "pig", fur: "#f3a3a3", pale: "#f7c3bd", coat: "#5d7f35", dark: "#435e24", hat: fedora("#6d4a2a", "#e6b23a") },
  { kind: "duck", fur: "#f7cf3f", pale: "#fff3b8", coat: "#345094", dark: "#23386d", hat: sailor() },
];

function fedora(c: string, band: string) {
  return <g stroke={INK} strokeWidth="3" strokeLinejoin="round" transform="rotate(-6 60 30)">
    <path d="M37 30C36 12 42 6 50 9c6-4 14-4 19 0 9-3 14 4 13 21z" fill={c} />
    <path d="M37 30l45 0 0-8H37z" fill={band} />
    <path d="M15 33c14-6 30-7 45-7s32 1 46 7c-14 6-30 7-46 7s-31-1-45-7z" fill={c} />
  </g>;
}
function beret(c: string) {
  return <g stroke={INK} strokeWidth="3" strokeLinejoin="round"><path d="M32 33C22 18 44 8 64 11c22 2 32 14 24 21-14-6-40-6-56 1z" fill={c} /><path d="M62 11l2-7" fill="none" strokeLinecap="round" /></g>;
}
function beanie(c: string, trim: string) {
  return <g stroke={INK} strokeWidth="3" strokeLinejoin="round"><path d="M33 34C33 8 87 8 87 34z" fill={c} /><path d="M30 28h60v10H30z" fill={trim} /><circle cx="60" cy="10" r="6" fill={trim} /><path d="M42 29v8M52 29v8M62 29v8M72 29v8M81 29v8" strokeWidth="1.6" /></g>;
}
function straw() {
  return <g stroke={INK} strokeWidth="3" strokeLinejoin="round"><path d="M39 30c0-20 42-20 42 0z" fill="#f0cf72" /><path d="M39 30h42v-7H39z" fill="#c83349" /><ellipse cx="60" cy="32" rx="42" ry="7" fill="#f0cf72" /><path d="M26 32h20M52 35h26M84 31h10" strokeWidth="1.4" fill="none" /></g>;
}
function sailor() {
  return <g stroke={INK} strokeWidth="3" strokeLinejoin="round" transform="rotate(8 60 24)"><path d="M40 24c2-14 38-14 40 0z" fill="#fff" /><path d="M36 22c14-5 34-5 48 0l-2 12c-12-4-32-4-44 0z" fill="#fff" /></g>;
}
const cap = <g stroke={INK} strokeWidth="3" strokeLinejoin="round">
  <path d="M26 24C28 8 44 4 60 4s32 4 34 20c-8 6-60 6-68 0z" fill="#2c4a9a" />
  <path d="M33 27h54v8H33z" fill="#1b2f68" /><path d="M31 35c16-6 42-6 58 0-10 9-48 9-58 0z" fill="#16254f" />
  <path d="M60 9l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" fill="#f6c62f" strokeWidth="2" />
</g>;

function ears(kind: Kind, fur: string, pale: string) {
  const p = { stroke: INK, strokeWidth: 3, strokeLinejoin: "round" as const };
  switch (kind) {
    case "lynx": return <g {...p}><path d="M33 40L12 16l27 7z" fill={fur} /><path d="M87 40l21-24-27 7z" fill={fur} /><path d="M12 16L5 6M108 16l7-10" strokeLinecap="round" /><path d="M31 34L20 22l12 4zM89 34l11-12-12 4z" fill={pale} stroke="none" /></g>;
    case "fox": return <g {...p}><path d="M31 44L20 8l28 20z" fill={fur} /><path d="M89 44l11-36-28 20z" fill={fur} /><path d="M30 34l-5-18 14 11zM90 34l5-18-14 11z" fill={INK} stroke="none" /></g>;
    case "raccoon": return <g {...p}><path d="M33 42C14 32 18 14 40 24z" fill={fur} /><path d="M87 42c19-10 15-28-7-18z" fill={fur} /></g>;
    case "rabbit": return <g {...p}><path d="M44 38C24 14 28-6 38 0c10 5 14 22 16 34z" fill={fur} /><path d="M76 38c14-16 34-14 30-24-3-9-28-4-40 18z" fill={fur} /><path d="M46 30C35 14 34 4 38 6c5 3 8 15 9 24z" fill="#f0a9a9" stroke="none" /></g>;
    case "bear": return <g {...p}><circle cx="30" cy="32" r="12" fill={fur} /><circle cx="90" cy="32" r="12" fill={fur} /><circle cx="30" cy="32" r="5" fill={pale} strokeWidth="1.5" /><circle cx="90" cy="32" r="5" fill={pale} strokeWidth="1.5" /></g>;
    case "pig": return <g {...p}><path d="M36 40L14 30c4-10 16-14 28-6z" fill={fur} /><path d="M84 40l22-10c-4-10-16-14-28-6z" fill={fur} /></g>;
    case "frog": return <g {...p}><circle cx="41" cy="33" r="15" fill={fur} /><circle cx="79" cy="33" r="15" fill={fur} /></g>;
    default: return null;
  }
}
function face(kind: Kind, fur: string, pale: string) {
  const p = { stroke: INK, strokeWidth: 3, strokeLinejoin: "round" as const };
  const head = kind === "frog" ? <path d="M22 60c0-22 18-30 38-30s38 8 38 30-18 30-38 30-38-8-38-30z" fill={fur} {...p} />
    : <path d="M28 54c0-18 14-28 32-28s32 10 32 28c0 20-14 34-32 34S28 74 28 54z" fill={fur} {...p} />;
  switch (kind) {
    case "lynx": return <>{head}<path d="M30 62l-12 8 14 1-6 10 14-6M90 62l12 8-14 1 6 10-14-6" fill={fur} {...p} /><path d="M40 68c4-8 14-8 20-4 6-4 16-4 20 4 2 10-8 18-20 18s-22-8-20-18z" fill={pale} stroke={INK} strokeWidth="2" /></>;
    case "fox": return <>{head}<path d="M30 62c10-4 20 0 30 12 10-12 20-16 30-12-4 16-16 26-30 26S34 78 30 62z" fill={pale} stroke={INK} strokeWidth="2" /></>;
    case "raccoon": return <>{head}<path d="M29 52c8-8 22-6 31 2 9-8 23-10 31-2 2 12-14 16-31 6-17 10-33 6-31-6z" fill="#3a3d47" /><path d="M44 68c6-8 26-8 32 0 0 10-6 18-16 18s-16-8-16-18z" fill={pale} stroke={INK} strokeWidth="2" /></>;
    case "bear": case "rabbit": return <>{head}<ellipse cx="60" cy="72" rx="17" ry="14" fill={pale} stroke={INK} strokeWidth="2" /></>;
    default: return head;
  }
}
function mouth(kind: Kind, mood: Mood) {
  const line = { fill: "none", stroke: INK, strokeWidth: 3, strokeLinecap: "round" as const };
  if (kind === "duck") return <g stroke={INK} strokeWidth="3" strokeLinejoin="round"><path d={mood === "caught" ? "M40 68c10-8 30-8 40 0-4 14-36 14-40 0z" : "M38 66c12-8 32-8 44 0-6 9-38 9-44 0z"} fill="#ef7d22" /><path d={mood === "smug" ? "M44 71c10 12 26 10 34-4" : "M44 70c10 6 22 6 32 0"} fill="none" /></g>;
  const nose = kind === "pig"
    ? <g stroke={INK} strokeWidth="2.6"><ellipse cx="60" cy="65" rx="12" ry="8" fill="#e98585" /><path d="M56 63v4M64 63v4" strokeLinecap="round" /></g>
    : kind === "frog" ? <path d="M56 58v2M64 58v2" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
    : <path d="M53 62h14c0 5-4 8-7 8s-7-3-7-8z" fill={kind === "lynx" || kind === "rabbit" ? "#ef9aa0" : INK} stroke={INK} strokeWidth="2" />;
  const y = kind === "frog" ? 70 : 76;
  return <>{nose}{mood === "smug"
    ? <g stroke={INK} strokeWidth="2.6" strokeLinejoin="round"><path d={`M44 ${y - 2}c10 6 24 6 34-4-2 12-10 16-18 16s-14-4-16-12z`} fill="#fff" /><path d={`M52 ${y + 1}v8M60 ${y + 2}v10M68 ${y}v9`} strokeWidth="1.6" /></g>
    : mood === "caught" ? <ellipse cx="60" cy={y + 4} rx="6" ry="7" fill="#7a1f2b" stroke={INK} strokeWidth="2.6" />
    : mood === "sweat" ? <path d={`M48 ${y + 3}q4 -5 8 0t8 0t8 0`} {...line} />
    : <path d={`M50 ${y}c6 5 15 5 21-1`} {...line} />}</>;
}
function eyes(kind: Kind, mood: Mood) {
  const y = kind === "frog" ? 32 : 50, x1 = kind === "frog" ? 41 : 47, x2 = kind === "frog" ? 79 : 73, wide = mood === "caught" || mood === "sweat";
  const one = (x: number, s: number) => <g key={x}>
    <ellipse cx={x} cy={y} rx="8.5" ry={wide ? 9 : 7} fill="#fffef2" stroke={INK} strokeWidth="2.6" />
    <circle className="ssc-iris" cx={x + (mood === "caught" ? 0 : 2.5)} cy={y + .5} r={mood === "caught" ? 2.4 : 4} fill="#6fae2e" stroke={INK} strokeWidth="2.4" />
    {mood === "smug" && <path d={`M${x - 9} ${y - 3 + s}h18v-7h-18z`} fill={INK} opacity=".85" />}
    <path d={mood === "caught" ? `M${x - 8} ${y - 13 - s}l16 ${s * 2}` : mood === "sweat" ? `M${x - 8} ${y - 11 + s * 2}l16 ${-s * 4}` : `M${x - 9} ${y - 10 - s}l17 ${s * 2}`} stroke={INK} strokeWidth="4" strokeLinecap="round" />
  </g>;
  return <g className="ssc-eyes">{one(x1, 1)}{one(x2, -1)}</g>;
}

export function Critter({ seat, guard = false, mood = "calm", className = "", style }: { seat: number; guard?: boolean; mood?: Mood; className?: string; style?: CSSProperties }) {
  const c = CAST[seat % CAST.length], coat = guard ? "#2c4a9a" : c.coat, dark = guard ? "#1b2f68" : c.dark;
  return <svg viewBox="-4 -6 128 136" className={`ssc ${className}`} style={style} aria-hidden="true">
    <g stroke={INK} strokeWidth="3" strokeLinejoin="round">
      <path d="M8 132c0-26 14-42 34-46h36c20 4 34 20 34 46z" fill={coat} />
      <path d="M44 84l16 26 16-26c-8 6-24 6-32 0z" fill="#fffaf0" />
      <path d="M44 84L30 98l14 6-4 6 20 22M76 84l14 14-14 6 4 6-20 22" fill={dark} />
      <path d="M56 94h8l4 28-8 10-8-10z" fill={guard ? "#16254f" : "#83b23c"} strokeWidth="2.4" />
      {!guard && <path d="M54 104l11-4M54 114l13-5M56 123l10-4" stroke="#5d8427" strokeWidth="2" />}
    </g>
    <path d="M17 118l8-8M20 126l12-12M28 128l9-9M96 112l8 8M92 116l10 10M86 120l8 8" stroke={dark} strokeWidth="2.4" strokeLinecap="round" />
    {guard && <g stroke={INK} strokeWidth="2"><path d="M26 98l3.500 6 7 1-5 5 1 7-6.500-3-6 3 1-7-5-5 7-1z" fill="#f6c62f" /></g>}
    <g className="ssc-head">
      {ears(c.kind, c.fur, c.pale)}
      {face(c.kind, c.fur, c.pale)}
      {mouth(c.kind, mood)}
      {c.kind === "frog" && guard ? null : eyes(c.kind, mood)}
      {c.kind === "frog" ? guard && <g transform="translate(17 -4) scale(.72)">{cap}</g> : guard ? <g transform="translate(0 2)">{cap}</g> : c.hat}
      {c.kind === "frog" && guard && eyes(c.kind, mood)}
      {mood === "sweat" && <path className="ssc-drop" d="M100 40c6 9 7 15 0 16-7-1-6-7 0-16z" fill="#8fd8f5" stroke={INK} strokeWidth="2.4" />}
    </g>
  </svg>;
}
