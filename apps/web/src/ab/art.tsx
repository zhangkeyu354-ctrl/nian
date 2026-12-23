/** 出包魔法师的原创矢量画：法术、魔法师、石头、爱心。套色版画的画法：大色块、不描边、不用渐变，整套只用下面这些颜色。 */
import { memo, type CSSProperties, type ReactNode } from "react";

export const INK = "#1d2149", CREAM = "#fff0d2";
const RED = "#e5432f", DEEP = "#a9231f", YEL = "#f9bd31", ORG = "#f2762a", PINK = "#f48da0", ROSE = "#d95673", TEAL = "#14817d", MOSS = "#3f9a5f", SKY = "#9dd5df", BLUE = "#3a57b7", VIO = "#6d4db3", LILAC = "#c3b1ea";
/** 每种法术：底色、暗边、点缀 */
export const TINT: Record<number, [string, string, string]> = {
  1: [RED, "#971d1b", YEL], 2: [VIO, "#43307a", LILAC], 3: [BLUE, "#24377f", YEL], 4: [YEL, "#c07f0f", RED],
  5: [TEAL, "#0b5250", YEL], 6: [SKY, "#4f97ab", CREAM], 7: [ORG, "#b0470f", YEL], 8: [PINK, "#b9526b", MOSS],
};
const spell: Record<number, ReactNode> = {
  // 巨龙：侧脸占满，下巴往左张开，火从嘴里卷出来
  1: <>
    <path d="M100 100V34C97 22 90 14 80 10l4-12-17 9C56 5 47 9 41 17L15 28C7 31 4 37 6 43l3 6 34 3-3 7-22 5c-3 7 1 12 8 14l22 1c8 5 11 12 11 21z" fill={INK}/>
    <path d="M100 34c-7 1-11 5-13 11 6 0 10 2 13 5zM100 58c-7 0-12 3-15 9 6 1 11 4 15 8zM84-2L67 7l11 6z" fill={YEL}/>
    <path d="M12 49l4 9 5-8 5 9 5-8 4 8 5-7zM20 64l3-8 5 7 4-8 4 7z" fill={CREAM}/>
    <path d="M44 27c8-7 19-5 23 4-8 6-18 5-23-4z" fill={YEL}/><path d="M56 24c4 2 5 8 1 12-4-2-5-8-1-12z" fill={INK}/><path d="M41 24c9-9 22-9 29 2l-3 3c-7-8-16-8-24-2z" fill={RED}/><circle cx="14" cy="36" r="2.6" fill={RED}/>
    <path d="M20 70C8 71-2 78-4 92c5-4 9-5 13-3-2 6 0 11 5 15 1-6 4-9 8-10 1 5 5 8 10 9 2-13 1-25-12-32z" fill={YEL}/><path d="M20 78c-6 1-10 5-11 11 5-2 9-1 12 3 3 1 5 3 7 5 0-9-2-15-8-19z" fill={CREAM}/>
  </>,
  // 幽灵：从下边冒出来，歪着身子喊
  2: <>
    <path d="M15 104c4-16 2-30 3-46C19 26 34 6 57 7c22 1 32 19 31 44-1 20-2 34 4 53l-15-9-12 10-14-10-13 10-11-9z" fill={CREAM}/>
    <path d="M57 7c22 1 32 19 31 44-1 20-2 34 4 53l-15-9-9 7c10-30 11-72-11-95z" fill={LILAC}/>
    <path d="M20 57C8 54 0 45-2 34c9 3 18 6 23 9zM87 55c10-3 15-11 15-21-7 1-12 5-15 10z" fill={CREAM}/>
    <path d="M30 34c0-9 5-14 10-14s8 6 7 14-5 13-10 13-7-5-7-13zM57 36c0-9 5-14 10-13s8 7 6 14-5 12-10 11-6-5-6-12z" fill={INK}/><circle cx="40" cy="28" r="3" fill={CREAM}/><circle cx="67" cy="31" r="3" fill={CREAM}/>
    <path d="M37 60c2-7 24-7 26 2 1 12-3 25-13 25S35 72 37 60z" fill={INK}/><path d="M43 79c3-6 11-6 14 0-2 5-4 8-7 8s-5-3-7-8z" fill={RED}/>
  </>,
  // 甜梦：月亮抱着云睡着了
  3: <>
    <path d="M62 6C30 4 7 26 8 54c1 28 24 48 51 45 11-1 21-6 28-13-24 0-42-11-44-30-1-9 3-17 9-21l-8-6c4-13 10-19 18-23z" fill={YEL}/>
    <path d="M20 26C28 6 50-4 70 4c12 5 19 14 21 26l-9 5C74 22 62 17 48 21c-10 2-19 4-28 5z" fill={RED}/><path d="M12 33C16 18 30 14 45 15l9 1-2 11c-15-1-28 1-38 12z" fill={CREAM}/><circle cx="88" cy="36" r="9" fill={CREAM}/>
    <path d="M20 51c5 6 13 6 18 0" fill="none" stroke={INK} strokeWidth="4.5" strokeLinecap="round"/><path d="M31 71c4 4 9 3 12-1" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round"/><circle cx="20" cy="66" r="6" fill={ORG}/>
    <path d="M54 104c-6-13 3-22 13-20 3-12 22-13 26-1 9-1 14 7 11 21z" fill={CREAM}/><path d="M60 48h17v6L67 66h10v7H58v-6l10-12h-8z" fill={CREAM}/>
  </>,
  // 猫头鹰：两只大眼睛，斜眼看着旁边的石头
  4: <>
    <path d="M10 104C4 74 2 44 10 6l22 13c11-4 25-4 36 0L90 6c8 38 6 68 0 98z" fill={INK}/>
    <path d="M10 104C4 84 3 66 4 50c12 8 19 26 18 54zM90 104c6-20 7-38 6-54-12 8-19 26-18 54z" fill={RED}/>
    <circle cx="30" cy="42" r="21" fill={CREAM}/><circle cx="70" cy="42" r="21" fill={CREAM}/><circle cx="37" cy="44" r="11" fill={INK}/><circle cx="77" cy="44" r="11" fill={INK}/><circle cx="41" cy="40" r="3.6" fill={CREAM}/><circle cx="81" cy="40" r="3.6" fill={CREAM}/>
    <path d="M50 46l9 11-9 16-9-16z" fill={ORG}/><path d="M8 20l34 12-32-3zM92 20L58 32l32-3z" fill={YEL}/>
    <path d="M28 76l8 8 8-8zM56 76l8 8 8-8zM42 87l8 8 8-8zM28 98l8 8 8-8zM56 98l8 8 8-8z" fill={YEL}/>
  </>,
  // 闪电：一朵发脾气的云，牙缝里劈下来
  5: <>
    <path d="M56 42L24 74h17l-13 32 46-42H55l19-22z" fill={YEL}/>
    <path d="M17 60C1 59-4 43 5 33c-3-14 11-24 23-18C35 2 56-2 67 11c14-6 30 4 27 20 10 11 4 27-11 29z" fill={CREAM}/>
    <path d="M17 60C5 59-1 50 1 41c8 7 19 8 28 2 9 8 24 8 32-1 11 7 25 4 35-7 6 12-1 24-13 25z" fill={SKY}/>
    <path d="M24 23l20 9-3 6-20-9zM77 23l-20 9 3 6 20-9z" fill={INK}/><circle cx="37" cy="39" r="4.5" fill={INK}/><circle cx="64" cy="39" r="4.5" fill={INK}/><path d="M37 52c6-7 21-7 27 0-3 4-24 4-27 0z" fill={INK}/>
  </>,
  // 暴风雪：北风老头鼓着腮帮子往左吹
  6: <>
    <path d="M104-4H70C54 2 46 14 45 29l-9 10c-4 4-2 8 3 9-5 4-5 10 0 13-3 15 7 26 22 25 8 8 24 14 43 18z" fill={CREAM}/>
    <path d="M104-4H76c12 5 10 13 1 16 13 2 15 11 5 16 14 0 18 9 9 17 9 0 13 6 9 13l4 2zM61 86c11 1 20-4 24-13 3 10 9 17 19 20v11c-19-4-35-10-43-18z" fill={INK}/>
    <circle cx="70" cy="62" r="14" fill={PINK}/><path d="M52 34c5-5 12-5 16 0" fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round"/><path d="M50 24c6-7 15-8 21-3l-2 5c-6-3-12-2-17 2z" fill={INK}/><ellipse cx="42" cy="55" rx="5" ry="6" fill={INK}/>
    <g fill="none" strokeLinecap="round"><path d="M31 54H8c-9 0-9-13 0-12 5 1 5 7 1 8" stroke={BLUE} strokeWidth="5.5"/><path d="M31 63H-2M29 72H14c-8 1-8 12 0 12 5 0 6-6 2-8" stroke={CREAM} strokeWidth="5.5"/></g>
    <g fill={CREAM}><circle cx="13" cy="22" r="6"/><circle cx="30" cy="10" r="4"/><circle cx="32" cy="92" r="5"/><circle cx="33" cy="29" r="3"/></g>
  </>,
  // 火球：滚过来的坏笑
  7: <>
    <path d="M104-4C84-3 74 8 72 14c0-8-3-13-8-18-3 13-12 17-25 19C14 19 0 36 1 58c1 27 22 45 47 44 28-1 46-21 45-47 6-3 9-8 11-15-6 3-10 3-14 1 9-10 13-24 14-45z" fill={RED}/>
    <path d="M84 20c-7 3-12 8-14 13-1-6-3-9-7-11-3 6-9 7-17 8C26 33 14 44 14 60c0 19 15 32 34 32 20 0 34-14 33-33 5-2 8-5 9-10-5 1-8 0-10-2 5-8 6-17 4-27z" fill={YEL}/>
    <path d="M17 49l22 9c-4 11-20 9-22-9zM69 49l-20 9c4 11 18 9 20-9z" fill={INK}/><circle cx="31" cy="58" r="3" fill={CREAM}/><circle cx="58" cy="58" r="3" fill={CREAM}/>
    <path d="M20 70c14 6 34 6 49-1-2 13-12 20-25 20S22 82 20 70z" fill={INK}/><path d="M26 72l5 7 6-5 6 7 6-6 6 5 6-9c-12 4-24 4-35 1z" fill={CREAM}/>
  </>,
  // 药水：圆肚瓶，里头泡着一颗心
  8: <>
    <path d="M36 4h29v27c18 6 30 21 30 39 0 21-19 36-44 36S7 91 7 70c0-18 11-33 29-39z" fill={CREAM}/><path d="M32 0h37v13H32z" fill={INK}/><path d="M36-8h29V4H36z" fill={ORG}/>
    <path d="M13 62c12-8 22 6 38 0 14-6 24-7 38 0 5 24-12 38-38 38S9 86 13 62z" fill={MOSS}/>
    <path d="M51 95C35 85 30 78 30 70c0-11 15-15 21-4 6-11 21-7 21 4 0 8-5 15-21 25z" fill={RED}/><path d="M36 70c0-4 3-7 7-7" fill="none" stroke={CREAM} strokeWidth="4" strokeLinecap="round"/>
    <circle cx="25" cy="52" r="5" fill={MOSS}/><circle cx="66" cy="46" r="6.5" fill={MOSS}/><circle cx="50" cy="38" r="4" fill={MOSS}/><path d="M56 13h9v18c-5-2-9-3-9-3z" fill={YEL}/>
  </>,
};
export const SpellArt = memo(({ n, size }: { n: number; size?: number | string }) => <svg className="ab-spell-art" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" width={size} height={size} style={{ "--c": TINT[n]![0] } as CSSProperties} aria-hidden="true">{spell[n]}</svg>);

/** 一颗法术石。n 是 null 就只看得到背面。 */
export function StoneFace({ n, className = "", children, style, id }: { n: number | null; className?: string; children?: ReactNode; style?: CSSProperties; id?: number }) {
  const t = n ? TINT[n]! : null;
  return <span className={"ab-stone " + className} data-n={n ?? "?"} data-stone={id} style={{ ...style, ...(t ? { "--c": t[0], "--d": t[1], "--l": t[2] } : {}) } as CSSProperties}>
    <span className="ab-stone-in">{n ? <><SpellArt n={n}/><b>{n}</b></> : <StoneBack/>}</span>{children}
  </span>;
}
/** 石头背面：六芒星里一只闭着的眼睛 */
const StoneBack = memo(() => <svg viewBox="0 0 100 100" className="ab-back-art" aria-hidden="true"><path d="M50 8l12 21h25L74 50l13 21H62L50 92 38 71H13l13-21-13-21h25z" fill="#f9bd31"/><circle cx="50" cy="50" r="19" fill={INK}/><path d="M38 48c5 9 19 9 24 0M43 55l-3 5M50 57v6M57 55l3 5" stroke={CREAM} strokeWidth="4" strokeLinecap="round" fill="none"/></svg>);

/** 眼睛：大眼白，瞳孔偏向一边 */
const Eye = ({ x, y, r = 11, dx = 3, dy = 1 }: { x: number; y: number; r?: number; dx?: number; dy?: number }) => <><circle cx={x} cy={y} r={r} fill={CREAM}/><circle cx={x + dx} cy={y + dy} r={r * .54} fill={INK}/></>;
/** 六顶帽子各歪各的 */
const Hat = ({ c, b, flip, k = 0 }: { c: string; b: string; flip?: boolean; k?: number }) => <g transform={(flip ? "translate(100 0) scale(-1 1) " : "") + `rotate(${k} 50 40)`}>
  <path d="M22 42C26 20 36 2 60-10c10-5 24-4 32 4-14 0-20 7-15 17 6 11 6 20 5 31z" fill={c}/><path d="M25 27c16-6 40-6 56 0l1 14H21z" fill={b}/><path d="M-3 46c10-9 30-12 54-12s44 3 53 12c-13 7-33 9-53 9S9 53-3 46z" fill={c}/>
</g>;
/** 六位魔法师，座位号决定是谁 */
export const heads: { bg: string; name: string; art: ReactNode }[] = [
  { bg: SKY, name: "黑猫", art: <><path d="M10 52L6 30l22 14h44l22-14-4 22c8 18 6 36-4 54H14C4 88 2 70 10 52z" fill={INK}/><Eye x={31} y={67} r={14} dx={4} dy={-1}/><Eye x={69} y={67} r={14} dx={4} dy={-1}/><path d="M44 80h12l-6 7z" fill={PINK}/><path d="M50 86c-3 6-9 6-12 2M50 86c3 6 9 6 12 2" fill="none" stroke={CREAM} strokeWidth="3" strokeLinecap="round"/><Hat c={RED} b={CREAM} k={-6}/></> },
  { bg: TEAL, name: "狐狸", art: <><path d="M4 28l26 16h40l26-16c4 30-6 50-22 64L50 110 26 92C10 78 0 58 4 28z" fill={ORG}/><path d="M7 62c20-2 36 10 43 28 7-18 23-30 43-28-3 12-10 22-19 30L50 110 26 92C17 84 10 74 7 62z" fill={CREAM}/><path d="M22 64c6-7 15-7 20 1zM78 64c-6-7-15-7-20 1z" fill={INK}/><path d="M40 84h20c0 8-5 12-10 12s-10-4-10-12z" fill={INK}/><Hat c={INK} b={YEL} flip k={4}/></> },
  { bg: PINK, name: "青蛙", art: <><path d="M4 82c0-20 18-30 46-30s46 10 46 30-18 28-46 28S4 102 4 82z" fill={MOSS}/><circle cx="24" cy="58" r="18" fill={MOSS}/><circle cx="76" cy="58" r="18" fill={MOSS}/><Eye x={24} y={60} r={13} dx={-4}/><Eye x={76} y={60} r={13} dx={-4}/><path d="M12 82c20 10 56 10 76 0-4 14-18 20-38 20S16 96 12 82z" fill={INK}/><path d="M36 97c6-8 22-8 28 0-8 6-20 6-28 0z" fill={RED}/><Hat c={VIO} b={YEL} k={-3}/></> },
  { bg: RED, name: "兔子", art: <><path d="M20 44C0 48-12 66-8 98c14-2 22-12 26-28zM80 44c20 4 32 22 28 54-14-2-22-12-26-28z" fill={CREAM}/><path d="M13 56C3 62-2 74-2 88c6-4 11-12 13-22zM87 56c10 6 15 18 15 32-6-4-11-12-13-22z" fill={PINK}/><ellipse cx="50" cy="78" rx="34" ry="32" fill={CREAM}/><circle cx="35" cy="70" r="5.5" fill={INK}/><circle cx="65" cy="70" r="5.5" fill={INK}/><circle cx="29" cy="83" r="6" fill={PINK}/><circle cx="71" cy="83" r="6" fill={PINK}/><path d="M43 78h14l-7 8z" fill={RED}/><path d="M42 88h16v11c0 2-16 2-16 0z" fill="#fff"/><path d="M49 88h2v11h-2zM38 87h24v3H38z" fill={INK}/><Hat c={MOSS} b={INK} flip k={-4}/></> },
  { bg: ORG, name: "老头", art: <><path d="M18 50h64v28H18z" fill="#f3b183"/><path d="M8 58c6 8 14 10 22 10 8-6 32-6 40 0 8 0 16-2 22-10 8 20 2 40-8 50H16C6 98 0 78 8 58z" fill={CREAM}/><path d="M50 74c-8-8-24-8-32 4 10 6 24 6 32 0 8 6 22 6 32 0-8-12-24-12-32-4z" fill="#fff"/><path d="M41 86c5-3 13-3 18 0-2 8-16 8-18 0z" fill={INK}/><circle cx="50" cy="68" r="9" fill={RED}/><circle cx="33" cy="60" r="4.5" fill={INK}/><circle cx="67" cy="60" r="4.5" fill={INK}/><Hat c={BLUE} b={YEL} k={3}/></> },
  { bg: VIO, name: "女巫", art: <><path d="M8 44h84l8 62H0z" fill={ORG}/><path d="M20 48h60v26c0 18-14 28-30 28S20 92 20 74z" fill="#9ccf8d"/><path d="M20 48h30L20 78zM80 48H50l30 30z" fill={ORG}/><path d="M50 66l12 16c-4 4-9 4-13 0z" fill="#5fa35f"/><circle cx="36" cy="71" r="4.8" fill={INK}/><circle cx="66" cy="69" r="4.8" fill={INK}/><path d="M36 90c10 5 20 4 27-4" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round"/><path d="M48 90h7v6h-7z" fill={CREAM}/><Hat c={INK} b={RED} flip k={2}/></> },
];
export const SEAT = heads.map(h => h.bg);
/** mood：平常、出包（灰头土脸）、得意 */
export const Wizard = memo(({ i, mood, size }: { i: number; mood?: "out" | "win"; size?: number }) => { const h = heads[i % 6]!; return <svg className="ab-wizard" data-mood={mood} viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
  <rect width="100" height="100" fill={h.bg}/><g transform="translate(7 14) scale(.86)">{h.art}</g>
  <g className="soot" transform="translate(7 14) scale(.86)"><circle cx="31" cy="67" r="15" fill={INK}/><circle cx="69" cy="67" r="15" fill={INK}/><path d="M24 60l14 14M38 60L24 74M62 60l14 14M76 60L62 74" stroke={CREAM} strokeWidth="5.5" strokeLinecap="round"/></g>
</svg>; });
export const Heart = ({ on }: { on: boolean }) => <svg className="ab-heart" data-on={on || undefined} viewBox="0 0 24 22" aria-hidden="true"><path className="u" d="M12 21C4 15 1 11 1 7c0-7 8-8 11-2 3-6 11-5 11 2 0 4-3 8-11 14z"/></svg>;
export const Hearts = ({ hp, max }: { hp: number; max: number }) => <span className="ab-hearts" role="img" aria-label={`${hp} 点生命`}>{Array.from({ length: max }, (_, i) => <Heart key={i} on={i < hp}/>)}</span>;
/** 骰子只有 1、2、3 三种点数 */
export const DIE = [[], [[50, 50]], [[29, 29], [71, 71]], [[26, 26], [50, 50], [74, 74]]];
export const Die = ({ n }: { n: number }) => <svg className="ab-die-face" viewBox="0 0 100 100" aria-hidden="true">{DIE[n]!.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="11" fill={RED}/>)}</svg>;
/** 爆炸星形：封面、念错的时候、领奖台都用它 */
export const spikes = (n: number, r: number, k: number, seed: number) => Array.from({ length: n * 2 }, (_, i) => { const a = i * Math.PI / n + seed, w = i % 2 ? r * k : r * (1 + .17 * Math.sin(i * 2.3 + seed * 9)); return `${(Math.cos(a) * w).toFixed(1)},${(Math.sin(a) * w).toFixed(1)}`; }).join(" ");
export const Burst = ({ className, a, b }: { className?: string; a: string; b?: string }) => <svg className={className} viewBox="-100 -100 200 200" aria-hidden="true"><polygon points={spikes(13, 86, .7, .3)} fill={a}/>{b && <polygon points={spikes(13, 62, .72, .16)} fill={b}/>}</svg>;
