/** 出包魔法师的原创矢量画：法术图案、小巫师、石头、爱心。全是平涂色块，不用图片。 */
import { memo, type CSSProperties, type ReactNode } from "react";

export const INK = "#2c2940", CREAM = "#fbf0d6";
/** 每种法术三个颜色：石头正面、侧面、图案里的亮色 */
export const TINT: Record<number, [string, string, string]> = {
  1: ["#b93b2b", "#7f2219", "#f6b54a"], 2: ["#6a5590", "#443563", "#cdbfe6"], 3: ["#d07a90", "#98495f", "#ffe3b0"], 4: ["#a56a35", "#6e421c", "#f3c877"],
  5: ["#5b6f86", "#394a5e", "#ffcf3f"], 6: ["#3f8fb0", "#23627e", "#dff3f7"], 7: ["#e0702a", "#a04512", "#ffd257"], 8: ["#5c8a4b", "#3a6030", "#ff8f77"],
};
const spell: Record<number, (c: [string, string, string]) => ReactNode> = {
  1: ([, d, l]) => <>
    <path d="M96 96c2-24-6-34-20-42 10 0 14 2 18 6-2-16-12-26-24-30l10-18-22 12C44 22 32 30 26 42L8 54c-3 2-3 7 0 9l6 4 18-2c8 0 12 4 12 12 0 8-4 13-8 19z" fill={CREAM}/>
    <path d="M70 30l10-18-22 12zM76 54c10 0 14 2 18 6-2-10-6-18-12-24zM96 96c1-14-1-23-6-30l-10 6 6 8-10 4 5 12z" fill={d}/>
    <path d="M58 24c-4-6-6-12-5-20 8 4 14 10 17 20z" fill={l}/>
    <path d="M46 38c6-3 12-1 14 4-5 5-12 4-14-4z" fill={INK}/><circle cx="53" cy="40" r="1.8" fill={l}/>
    <path d="M14 53a3 3 0 1 0 4-4z" fill={INK}/><path d="M12 66l4 7 4-8 4 6 4-6z" fill="#fff"/>
    <path d="M10 74c-8 4-10 12-5 20 2-5 5-6 8-5 0 5 3 8 7 9 6-7 4-17-10-24z" fill={l}/>
  </>,
  2: ([, d, l]) => <>
    <path d="M50 6C28 6 20 24 20 44c0 18-6 28-14 36 10 0 14-2 18-6 0 10 4 18 10 20 2-8 6-10 10-8 2 6 6 10 12 10 4 0 6-6 10-8 4 0 8 2 12 6 4-8 4-14 2-22 4 4 8 6 14 6-10-10-14-20-14-34C80 24 72 6 50 6z" fill={CREAM}/>
    <path d="M50 6c22 0 30 18 30 38 0 14 4 24 14 34-6 0-10-2-14-6 2 8 2 14-2 22-4-4-8-6-12-6 8-20 6-60-16-82z" fill={l}/>
    <path d="M34 34c6-6 12 0 10 10-2 6-10 6-12 0-1-4 0-8 2-10zM68 34c-6-6-12 0-10 10 2 6 10 6 12 0 1-4 0-8-2-10z" fill={INK}/>
    <path d="M42 58c4-4 14-4 18 0 0 10-4 16-9 16s-9-6-9-16z" fill={d}/>
    <path d="M20 46c-8 0-13 5-14 13 4-2 6-2 8 0 1-3 4-5 7-5zM80 46c8 0 13 5 14 13-4-2-6-2-8 0-1-3-4-5-7-5z" fill={CREAM}/>
  </>,
  3: ([, d, l]) => <>
    <path d="M60 10c-26 0-44 18-44 42 0 25 20 42 44 40 10-1 18-5 24-11-24 2-38-12-38-32 0-18 10-32 26-37-4-1-8-2-12-2z" fill={l}/>
    <path d="M22 34C24 14 44 2 66 8c10 3 18 9 22 18l-8 4c-10-6-20-8-30-4-12 0-20 4-28 8z" fill={CREAM}/><path d="M22 34c8-7 18-11 30-10l-4-11c-14 3-24 11-26 21z" fill={d}/><circle cx="87" cy="31" r="7" fill="#fff"/>
    <path d="M28 54c3 4 8 4 11 0" fill="none" stroke={INK} strokeWidth="3.6" strokeLinecap="round"/><path d="M34 69c3 3 7 3 9 1" fill="none" stroke={INK} strokeWidth="3.2" strokeLinecap="round"/><circle cx="25" cy="64" r="4.4" fill="#ee9f8d"/>
    <path d="M62 44h16v4L68 60h10v5H60v-4l10-12h-8zM82 62h12v3.4L87 74h7v4H81v-3.200L88 66h-6z" fill={CREAM}/>
    <path d="M58 92c-2-9 4-14 10-13 2-7 14-7 16 1 7-1 11 5 9 12z" fill="#fff"/>
  </>,
  4: ([, d, l]) => <>
    <path d="M18 10l14 9c10-5 26-5 36 0l14-9c4 14 4 22 3 32 5 24-6 48-35 50C21 90 10 66 15 42c-1-10-1-18 3-32z" fill={CREAM}/>
    <path d="M15 42C8 58 12 80 30 88c2-16-2-32-15-46zM85 42c7 16 3 38-15 46-2-16 2-32 15-46z" fill={d}/>
    <circle cx="34" cy="38" r="16" fill={l}/><circle cx="66" cy="38" r="16" fill={l}/><circle cx="35" cy="39" r="9" fill={INK}/><circle cx="65" cy="39" r="9" fill={INK}/><circle cx="38" cy="35" r="3" fill="#fff"/><circle cx="68" cy="35" r="3" fill="#fff"/>
    <path d="M50 44l7 9-7 11-7-11z" fill="#e0702a"/>
    <path d="M36 68l6 6 6-6 6 6 6-6 6 6M42 78l6 6 6-6 6 6" fill="none" stroke={d} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"/>
    <path d="M36 90l-4 8M43 91v8M58 91v8M64 90l4 8" stroke="#e0702a" strokeWidth="4" strokeLinecap="round"/>
  </>,
  5: ([, d, l]) => <>
    <path d="M28 54C12 56 6 44 11 34c3-6 9-9 15-8C28 12 42 4 56 9c7 2 12 7 14 13 12-3 22 5 22 16 0 10-8 17-19 16z" fill={CREAM}/>
    <path d="M28 54C16 55 9 49 9 41c8 5 18 5 26 1 8 6 20 6 27-1 9 5 21 3 29-6 3 11-6 20-18 19z" fill={d}/>
    <path d="M40 50L18 72h12L12 96l32-28H31l17-18zM60 50l22 22H70l18 24-32-28h13L52 50z" fill={l}/>
    <path d="M32 30c2-5 8-7 12-4" fill="none" stroke={d} strokeWidth="3.4" strokeLinecap="round"/>
  </>,
  6: ([, d, l]) => <>
    <path d="M94 20H46M96 34H64M94 78H48M96 64H70" stroke={l} strokeWidth="6" strokeLinecap="round"/><path d="M96 34H64M96 64H70" stroke={d} strokeWidth="6" strokeLinecap="round"/>
    <g stroke={CREAM} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" fill="none"><path d="M38 14v72M7 32l62 36M7 68l62-36"/><path d="M29 20l9 9 9-9M29 80l9-9 9 9M8 45l12-5-2-12M68 55l-12 5 2 12M8 55l12 5-2 12M68 45l-12-5 2-12" strokeWidth="5.5"/></g>
    <path d="M38 38l10.5 6v12L38 62l-10.5-6V44z" fill={d}/><circle cx="38" cy="50" r="5" fill="#fff"/>
  </>,
  7: ([, d, l]) => <>
    <path d="M4 26c16 6 24 4 34-6-2 6-2 10 0 14 6-8 16-14 28-14 20 0 32 14 32 32S84 86 64 86c-12 0-20-4-26-12-4 6-14 8-26 4 8-2 12-6 14-12-8 2-16 0-24-8 10 0 14-2 18-8-6-2-12-10-16-24z" fill={d}/>
    <path d="M18 38c10 2 18 0 26-8 4-4 12-8 20-8 18 0 30 13 30 30S82 82 64 82c-13 0-22-6-27-16-4 2-9 2-14 0 6-2 9-6 9-11-6 0-12-6-14-17z" fill={l}/>
    <circle cx="66" cy="52" r="24" fill="#fff3cf"/><path d="M52 44l11 5-10 6zM84 44l-11 5 10 6z" fill={INK}/><path d="M56 63c6 7 16 7 22 0l-3 9-4-4-4 5-4-5-4 4z" fill={INK}/>
  </>,
  8: ([, d, l]) => <>
    <path d="M38 8h24v8h-3v18c16 5 26 17 26 32 0 18-14 28-35 28S15 84 15 66c0-15 10-27 26-32V16h-3z" fill={CREAM}/><rect x="36" y="4" width="28" height="11" rx="4" fill="#a56a35"/>
    <path d="M22 62c8-6 16 4 26 0s18-6 30 0c3 16-8 26-28 26S20 78 22 62z" fill={l}/><circle cx="36" cy="56" r="4" fill={l}/><circle cx="62" cy="50" r="5.5" fill={l}/><circle cx="52" cy="42" r="3" fill={l}/>
    <path d="M50 84c-9-6-12-10-12-14 0-6 8-8 12-2 4-6 12-4 12 2 0 4-3 8-12 14z" fill="#fff"/><path d="M26 58c1-7 5-12 11-15" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round"/><path d="M59 16v18c5 2 9 4 13 7-2-9-3-17-3-25z" fill={d} opacity=".25"/>
  </>,
};
export const SpellArt = memo(({ n, size }: { n: number; size?: number | string }) => <svg className="ab-spell-art" viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">{spell[n]!(TINT[n]!)}</svg>);

/** 一颗法术石。n 是 null 就只看得到背面。 */
export function StoneFace({ n, className = "", children, style, id }: { n: number | null; className?: string; children?: ReactNode; style?: CSSProperties; id?: number }) {
  const t = n ? TINT[n]! : null;
  return <span className={"ab-stone " + className} data-n={n ?? "?"} data-stone={id} style={{ ...style, ...(t ? { "--c": t[0], "--d": t[1], "--l": t[2] } : {}) } as CSSProperties}>
    <span className="ab-stone-in">{n ? <><SpellArt n={n}/><b>{n}</b></> : <StoneBack/>}</span>{children}
  </span>;
}
const StoneBack = memo(() => <svg viewBox="0 0 100 100" className="ab-back-art" aria-hidden="true">
  <g fill="none" stroke="#e9d6a8" strokeWidth="4.5" strokeLinejoin="round"><circle cx="50" cy="50" r="33"/><path d="M50 21l25.2 43.500H24.800zM50 79L24.8 35.500h50.400z"/></g><circle cx="50" cy="50" r="8" fill="#e9d6a8"/>
</svg>);

const Eyes = ({ y = 56, dx = 13, r = 4.2, c = INK }) => <><circle cx={50 - dx} cy={y} r={r} fill={c}/><circle cx={50 + dx} cy={y} r={r} fill={c}/><circle cx={51.4 - dx} cy={y - 1.6} r={r * .32} fill="#fff"/><circle cx={51.4 + dx} cy={y - 1.6} r={r * .32} fill="#fff"/></>;
const Hat = ({ c, d, b, tip = "M72 6" }: { c: string; d: string; b: string; tip?: string }) => <>
  <path d={`${tip}C58 2 44 6 38 18 34 26 32 32 30 40h42c-3-8-6-13-6-19 0-6 2-9 8-10z`} fill={c}/><path d="M56 40c0-12-2-22 6-34C48 5 41 12 38 18c-4 8-6 14-8 22z" fill={d} opacity=".32"/>
  <path d="M30 34h41l3 8H28z" fill={b}/><path d="M12 45c4-6 16-8 38-8s34 2 38 8c-6 5-20 7-38 7s-32-2-38-7z" fill={d}/>
</>;
/** 六位小巫师。座位号决定是谁。 */
export const heads: { bg: string; name: string; art: ReactNode }[] = [
  { bg: "#d9a441", name: "猫", art: <><path d="M20 84c-6-18-2-42 4-54l16 12h20l16-12c6 12 10 36 4 54-8 12-52 12-60 0z" fill="#4a4660"/><path d="M34 100c0-10 6-14 16-14s16 4 16 14z" fill="#8c3a2c"/><path d="M50 62c-14 0-20 8-18 18 6 8 30 8 36 0 2-10-4-18-18-18z" fill="#f3e6cd"/><ellipse cx="36" cy="59" rx="7" ry="6.5" fill="#f5cf52"/><ellipse cx="64" cy="59" rx="7" ry="6.5" fill="#f5cf52"/><ellipse cx="36" cy="59" rx="2.4" ry="5.5" fill={INK}/><ellipse cx="64" cy="59" rx="2.4" ry="5.5" fill={INK}/><path d="M46 68h8l-4 5z" fill="#c25b4c"/><path d="M42 77c3 3 6 2 8-2 2 4 5 5 8 2M14 68l14 2M14 78l14-3M86 68l-14 2M86 78l-14-3" fill="none" stroke={INK} strokeWidth="2.2" strokeLinecap="round"/><Hat c="#b93b2b" d="#7f2219" b="#f0c04c"/></> },
  { bg: "#6f9fae", name: "狐狸", art: <><path d="M14 34l20 8h32l20-8c2 20-4 34-12 44L50 94 26 78C18 68 12 54 14 34z" fill="#d9692c"/><path d="M18 62c10-2 22 4 32 18 10-14 22-20 32-18-3 8-6 13-10 17L50 94 28 79c-4-4-7-9-10-17z" fill="#fbf0d6"/><Eyes y={62} dx={15}/><path d="M43 81c4-3 10-3 14 0-1 5-4 8-7 8s-6-3-7-8z" fill={INK}/><Hat c="#35507a" d="#20304f" b="#e8b64a"/></> },
  { bg: "#e3c98f", name: "青蛙", art: <><ellipse cx="50" cy="72" rx="37" ry="24" fill="#6d9a4c"/><circle cx="27" cy="54" r="13" fill="#6d9a4c"/><circle cx="73" cy="54" r="13" fill="#6d9a4c"/><circle cx="27" cy="55" r="8.5" fill="#fff6df"/><circle cx="73" cy="55" r="8.5" fill="#fff6df"/><circle cx="29" cy="56" r="4.6" fill={INK}/><circle cx="71" cy="56" r="4.6" fill={INK}/><path d="M20 82c8 16 52 16 60 0-10 6-50 6-60 0z" fill="#d8e0a0"/><path d="M22 74c12 10 44 10 56 0" fill="none" stroke="#38582a" strokeWidth="3.4" strokeLinecap="round"/><circle cx="46" cy="66" r="1.6" fill="#38582a"/><circle cx="54" cy="66" r="1.6" fill="#38582a"/><Hat c="#6a5590" d="#443563" b="#f0c04c"/></> },
  { bg: "#c47b6d", name: "兔子", art: <><path d="M22 44C8 52 2 66 6 86c8 2 14-2 18-12zM78 44c14 8 20 22 16 42-8 2-14-2-18-12z" fill="#e9dcc3"/><path d="M19 52c-8 6-10 16-9 26 4-1 7-5 9-12zM81 52c8 6 10 16 9 26-4-1-7-5-9-12z" fill="#dd9e92"/><ellipse cx="50" cy="69" rx="29" ry="26" fill="#fbf4e4"/><Eyes y={65} dx={13} r={4.6}/><path d="M46 73h8l-4 5z" fill="#d07a90"/><path d="M50 78v4M50 82c-3 3-6 3-8 1M50 82c3 3 6 3 8 1" fill="none" stroke={INK} strokeWidth="2.2" strokeLinecap="round"/><rect x="46.5" y="84" width="7" height="7" rx="1.5" fill="#fff" stroke={INK} strokeWidth="1.3"/><circle cx="29" cy="75" r="4.5" fill="#f0b5a5"/><circle cx="71" cy="75" r="4.5" fill="#f0b5a5"/><Hat c="#5c8a4b" d="#3a6030" b="#f3e6cd"/></> },
  { bg: "#8fa66b", name: "熊", art: <><circle cx="20" cy="52" r="12" fill="#7a4f30"/><circle cx="80" cy="52" r="12" fill="#7a4f30"/><circle cx="20" cy="52" r="6" fill="#c99768"/><circle cx="80" cy="52" r="6" fill="#c99768"/><ellipse cx="50" cy="69" rx="34" ry="28" fill="#7a4f30"/><ellipse cx="50" cy="80" rx="17" ry="13" fill="#e8cda0"/><Eyes y={63} dx={16}/><path d="M42 73h16c0 6-4 9-8 9s-8-3-8-9z" fill={INK}/><path d="M50 82v4M43 88c3 2 11 2 14 0" fill="none" stroke={INK} strokeWidth="2.4" strokeLinecap="round"/><Hat c="#d9a22b" d="#94660d" b="#b93b2b"/></> },
  { bg: "#a58bb5", name: "浣熊", art: <><path d="M14 40l18 6-10 18zM86 40l-18 6 10 18z" fill="#5a5863"/><path d="M12 72c2-20 18-30 38-30s36 10 38 30c-6 14-20 22-38 22S18 86 12 72z" fill="#aaa6a8"/><path d="M14 72c6-10 20-14 30-8l-2 14c-8 6-22 4-28-6zM86 72c-6-10-20-14-30-8l2 14c8 6 22 4 28-6z" fill="#3b3947"/><path d="M50 58c6 6 10 16 12 26-4 8-20 8-24 0 2-10 6-20 12-26z" fill="#f6eddc"/><circle cx="33" cy="70" r="5" fill="#fff"/><circle cx="67" cy="70" r="5" fill="#fff"/><circle cx="34" cy="70.5" r="3" fill={INK}/><circle cx="66" cy="70.5" r="3" fill={INK}/><path d="M45 78h10c0 4-2 6-5 6s-5-2-5-6z" fill={INK}/><Hat c="#3f8fb0" d="#23627e" b="#fbf0d6"/></> },
];
export const SEAT = heads.map(h => h.bg);
/** mood：平常、出包（灰头土脸）、得意 */
export const Wizard = memo(({ i, mood, size }: { i: number; mood?: "out" | "win"; size?: number }) => { const h = heads[i % 6]!; return <svg className="ab-wizard" data-mood={mood} viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
  <circle cx="50" cy="50" r="50" fill={h.bg}/><g transform="translate(0 2)">{h.art}</g>
  {mood === "out" && <><path d="M8 66c10-8 14 4 24-2s14 6 26 0 18 6 34-2c0 24-18 38-42 38S8 88 8 66z" fill={INK} opacity=".5"/><g stroke="#fff" strokeWidth="4.5" strokeLinecap="round"><path d="M31 56l10 10M41 56L31 66M59 56l10 10M69 56L59 66"/></g></>}
</svg>; });
export const Heart = ({ on }: { on: boolean }) => <svg className="ab-heart" data-on={on || undefined} viewBox="0 0 24 22" aria-hidden="true"><path className="u" d="M12 21C4 15 1 11 1 7c0-7 8-8 11-2 3-6 11-5 11 2 0 4-3 8-11 14z"/><path className="s" d="M5 7c0-2 1-3 3-3.2" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round"/></svg>;
export const Hearts = ({ hp, max }: { hp: number; max: number }) => <span className="ab-hearts" role="img" aria-label={`${hp} 点生命`}>{Array.from({ length: max }, (_, i) => <Heart key={i} on={i < hp}/>)}</span>;
/** 骰子只有 1、2、3 三种点数 */
export const DIE = [[], [[50, 50]], [[29, 29], [71, 71]], [[26, 26], [50, 50], [74, 74]]];
export const Die = ({ n }: { n: number }) => <svg className="ab-die-face" viewBox="0 0 100 100" aria-hidden="true">{DIE[n]!.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="11" fill="#b93b2b"/>)}</svg>;
