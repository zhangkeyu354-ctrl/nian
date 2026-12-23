/** 幽灵宅邸里的六个人，原创矢量画。 */
import { memo, type CSSProperties, type ReactNode } from "react";
import { CREAM, INK } from "../ab/art.tsx";

/** 牌面、暗边、点缀 */
export const HUE: Record<number, [string, string, string]> = { 1: ["#4f8f8b", "#2c5b59", "#f0c04c"], 2: ["#d9843b", "#94500f", "#fff3d3"], 3: ["#6c7a48", "#424d27", "#e9d6a8"], 4: ["#6f8096", "#435266", "#c94a38"], 5: ["#a83a4a", "#6b1a29", "#f0c04c"], 6: ["#7a68a6", "#493a70", "#cfc3ea"] };
const SKIN = "#f1c9a0", HAIR = "#5b3a29", eyes = (y: number, dx = 11, c = INK) => <><circle cx={50 - dx} cy={y} r="3.2" fill={c}/><circle cx={50 + dx} cy={y} r="3.2" fill={c}/></>;
const face: Record<number, (c: [string, string, string]) => ReactNode> = {
  1: ([, d, l]) => <>
    <path d="M78 4l5 96" stroke="#8a5a30" strokeWidth="5" strokeLinecap="round"/><path d="M68 2h20l6 24H62z" fill={l}/><path d="M66 14h24" stroke="#a8702e" strokeWidth="3"/>
    <path d="M14 100c0-22 12-32 34-32s34 10 34 32z" fill={CREAM}/><path d="M36 70l12 14 12-14v30H36z" fill={d}/><path d="M22 52c-6-26 8-42 26-42s32 16 26 42c-4-10-12-16-26-16s-22 6-26 16z" fill={HAIR}/>
    <ellipse cx="48" cy="48" rx="22" ry="24" fill={SKIN}/><path d="M22 40C24 18 34 8 48 8s24 10 26 32c-14-10-38-10-52 0z" fill="#c94a38"/><path d="M70 30l16-6-4 14 6 10-16-4z" fill="#c94a38"/><circle cx="38" cy="24" r="3" fill={CREAM}/><circle cx="54" cy="20" r="3" fill={CREAM}/><circle cx="62" cy="30" r="2.6" fill={CREAM}/>
    <g transform="translate(-2 0)">{eyes(50, 10)}</g><path d="M38 60c5 7 15 7 20 0-4 2-16 2-20 0z" fill={INK}/><circle cx="32" cy="57" r="4" fill="#e59a7f"/><circle cx="64" cy="57" r="4" fill="#e59a7f"/>
  </>,
  2: ([, d]) => <>
    <path d="M12 100c0-20 14-30 38-30s38 10 38 30z" fill="#fff"/><path d="M34 72l16 12 16-12 2 8-18 10-18-10z" fill="#c94a38"/><circle cx="44" cy="95" r="2" fill={INK}/><circle cx="56" cy="95" r="2" fill={INK}/>
    <ellipse cx="50" cy="52" rx="26" ry="25" fill={SKIN}/><path d="M24 36C8 30 14 6 32 10 38-2 62-2 68 10c18-4 24 20 8 26l-2 8H26z" fill="#fff"/><path d="M26 38h48v8H26z" fill="#e4dac2"/><path d="M38 14v18M50 12v20M62 14v18" stroke="#e4dac2" strokeWidth="3" strokeLinecap="round"/>
    {eyes(54)}<ellipse cx="50" cy="61" rx="5" ry="4" fill="#e59a7f"/><path d="M50 65c-8-4-20 0-24 8 10 2 20 0 24-4 4 4 14 6 24 4-4-8-16-12-24-8z" fill={HAIR}/><path d="M34 47l8 1M66 47l-8 1" stroke={HAIR} strokeWidth="3" strokeLinecap="round"/><path d="M18 86l-10-34" stroke={d} strokeWidth="4" strokeLinecap="round"/><ellipse cx="7" cy="46" rx="7" ry="10" fill={d}/>
  </>,
  3: ([, d, l]) => <>
    <path d="M14 100c0-22 12-32 36-32s36 10 36 32z" fill={INK}/><path d="M36 70h28l-14 30z" fill="#fff"/><path d="M38 74l12 6 12-6v13l-12-5-12 5z" fill="#c94a38"/>
    <ellipse cx="50" cy="46" rx="22" ry="28" fill="#f3d3b0"/><path d="M27 44c-4-26 8-38 24-38s28 12 22 38c-2-10-4-14-8-18-10 2-22 0-28-6-4 8-8 14-10 24z" fill="#b9b4ae"/><path d="M27 44c-1 8 0 14 3 18l3-16zM73 44c1 8 0 14-3 18l-3-16z" fill="#b9b4ae"/>
    <path d="M34 42c3-3 8-3 11 0M56 40c3-3 8-3 11 0" stroke="#8d8880" strokeWidth="3" fill="none" strokeLinecap="round"/><path d="M36 48h8M57 48h8" stroke={INK} strokeWidth="3.2" strokeLinecap="round"/><circle cx="61" cy="48" r="9" fill="none" stroke={l} strokeWidth="2.6"/><path d="M68 54l4 22" stroke={l} strokeWidth="1.8"/><path d="M50 50l-3 9h6z" fill="#dba987"/><path d="M43 66h14" stroke={INK} strokeWidth="2.6" strokeLinecap="round"/><path d="M2 84h26l-3 6H5z" fill={l}/><path d="M6 84c0-12 18-12 18 0z" fill={CREAM}/><circle cx="15" cy="73" r="2.4" fill={d}/>
  </>,
  4: ([, d, l]) => <>
    <path d="M8 100c0-18 10-28 26-30h32c16 2 26 12 26 30z" fill="#aab6c4"/><path d="M50 70v30" stroke={d} strokeWidth="3"/><circle cx="22" cy="86" r="8" fill={d}/><circle cx="78" cy="86" r="8" fill={d}/>
    <path d="M46 14C40-2 62-6 82 6c-8 0-10 4-6 12-10-6-20-6-30-4z" fill={l}/><path d="M24 40c0-20 10-30 26-30s26 10 26 30v18c0 12-10 22-26 26-16-4-26-14-26-26z" fill="#cbd5df"/><path d="M50 10c16 0 26 10 26 30v18c0 12-10 22-26 26z" fill="#9aa8b8"/>
    <path d="M26 38h48v14H26z" fill={INK}/><ellipse cx="39" cy="45" rx="5" ry="3.6" fill="#ffe08a"/><ellipse cx="61" cy="45" rx="5" ry="3.6" fill="#ffe08a"/><path d="M50 34v48" stroke={d} strokeWidth="3"/><path d="M36 62v10M42 64v11M58 64v11M64 62v10" stroke={d} strokeWidth="3" strokeLinecap="round"/><circle cx="25" cy="45" r="4" fill={d}/><circle cx="75" cy="45" r="4" fill={d}/>
  </>,
  5: ([, d, l]) => <>
    <path d="M4 100C2 70 12 54 24 46l10 34h32l10-34c12 8 22 24 20 54z" fill={INK}/><path d="M24 46c-2 14 2 28 12 40l14 14 14-14c10-12 14-26 12-40l-14 28H38z" fill={d}/><path d="M42 80h16l-8 20z" fill="#fff"/><circle cx="50" cy="86" r="4.5" fill={l}/>
    <path d="M28 40c0-22 10-30 22-30s22 8 22 30c0 16-10 32-22 36-12-4-22-20-22-36z" fill="#e8e2ea"/><path d="M26 44c-6-28 8-40 24-40s30 12 24 40c-2-10-5-15-10-19L50 36 36 25c-5 4-8 9-10 19z" fill={INK}/><path d="M28 44l-8-6 2 14 7 4zM72 44l8-6-2 14-7 4z" fill="#e8e2ea"/>
    <path d="M34 42l12 4M66 42l-12 4" stroke={INK} strokeWidth="3" strokeLinecap="round"/><circle cx="41" cy="50" r="3.6" fill="#c9283a"/><circle cx="59" cy="50" r="3.6" fill="#c9283a"/><path d="M40 62c6 4 14 4 20 0-2 5-6 7-10 7s-8-2-10-7z" fill={INK}/><path d="M43 63l2 6 3-5zM57 63l-2 6-3-5z" fill="#fff"/>
  </>,
  6: ([, d, l]) => <>
    <path d="M50 4C30 4 22 20 22 40c0 20-4 38-14 52 8 2 14 0 18-4 2 6 6 10 12 10 4-2 6-6 12-6s8 4 12 6c6 0 10-4 12-10 4 4 10 6 18 4-10-14-14-32-14-52C78 20 70 4 50 4z" fill={CREAM}/><path d="M50 4c20 0 28 16 28 36 0 20 4 38 14 52-8 2-14 0-18-4-2 6-6 10-12 10-3-1-5-4-9-5 14-24 12-62-3-89z" fill={l}/>
    <path d="M34 32c5-7 13-2 11 8-2 8-11 7-13 0-1-3 0-6 2-8zM66 32c-5-7-13-2-11 8 2 8 11 7 13 0 1-3 0-6-2-8z" fill={INK}/><path d="M41 56c4-6 14-6 18 0 2 10-3 18-9 18s-11-8-9-18z" fill={d}/><path d="M22 62l-12-8M78 62l12-8" stroke={CREAM} strokeWidth="9" strokeLinecap="round"/><path d="M84 36h9v16h-9z" fill="#fff"/><path d="M88 34c-6-6-1-9 0-16 4 5 6 11 0 16z" fill="#f0a63c"/>
  </>,
};
export const RoleArt = memo(({ n, size }: { n: number; size?: number | string }) => <svg className="aw-art" viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">{face[n]!(HUE[n]!)}</svg>);
export const tint = (n: number) => ({ "--c": HUE[n]![0], "--d": HUE[n]![1], "--l": HUE[n]![2] }) as CSSProperties;
const Back = memo(() => <svg className="aw-back" viewBox="0 0 100 120" aria-hidden="true"><path d="M18 104V52l32-34 32 34v52z" fill="none" stroke="#c9b6e2" strokeWidth="4" strokeLinejoin="round"/><path d="M40 104V78c0-14 20-14 20 0v26z" fill="#c9b6e2"/><path d="M29 60h10v13H29zM61 60h10v13H61z" fill="#f0c04c"/><path d="M50 34c-9 0-11 7-11 13 0 5-2 9-4 12 4 1 6 0 8-2 2 4 12 4 14 0 2 2 4 3 8 2-2-3-4-7-4-12 0-6-2-13-11-13z" fill="#c9b6e2"/></svg>);
/** 一张身份牌；n 是 0 或 null 就是牌背 */
export function Card({ n, name, className = "", children }: { n: number | null; name?: string; className?: string; children?: ReactNode }) {
  return <span className={"aw-card " + className} data-n={n || "?"} style={n ? tint(n) : undefined}><span className="aw-card-in">{n ? <><RoleArt n={n}/><b>{n}</b>{name && <strong>{name}</strong>}</> : <Back/>}</span>{children}</span>;
}
export const Candles = ({ hp, max }: { hp: number; max: number }) => <span className="ab-hearts aw-candles" role="img" aria-label={`${hp} 点生命`}>{Array.from({ length: max }, (_, i) => <svg key={i} className="aw-candle" data-on={i < hp || undefined} viewBox="0 0 16 26" aria-hidden="true"><path className="f" d="M8 11c-6-3-3-7 0-11 3 4 6 8 0 11z" fill="#f5a52e"/><rect x="4" y="11" width="8" height="14" rx="1.5" fill={i < hp ? "#fbf0d6" : "#6f638a"}/><path d="M4 13h4v4c-2 1-4 0-4-2z" fill="#d9c79c" opacity={i < hp ? 1 : 0}/></svg>)}</span>;
export const Gem = ({ on = true }: { on?: boolean }) => <svg className="aw-gem" data-on={on || undefined} viewBox="0 0 24 22" aria-hidden="true"><path d="M6 1h12l5 7-11 13L1 8z" fill={on ? "#3fa3cf" : "rgba(255,255,255,.18)"}/>{on && <><path d="M6 1l3 7H1zM18 1l-3 7h8z" fill="#9adcf0"/><path d="M9 8h6l-3 13z" fill="#d6f3fb"/></>}</svg>;
