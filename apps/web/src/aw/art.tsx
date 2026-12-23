/** 幽灵宅邸里的六个人，原创矢量画。画法和 ab/art.tsx 一样；六张脸的眼睛、嘴在同一条线上，封面把它们横着切开重新拼。 */
import { memo, type CSSProperties, type ReactNode } from "react";
import { CREAM, INK } from "../ab/art.tsx";
const RED = "#e5432f", YEL = "#f9bd31", ORG = "#f2762a", PINK = "#f48da0", TEAL = "#14817d", MOSS = "#3f9a5f", SKY = "#9dd5df", BLUE = "#3a57b7", VIO = "#6d4db3", LILAC = "#c3b1ea", SKIN = "#f6b98a", TAN = "#d98a5b";
/** 牌面、暗边、点缀 */
export const HUE: Record<number, [string, string, string]> = { 1: [YEL, "#c07f0f", TEAL], 2: [ORG, "#b0470f", CREAM], 3: [MOSS, "#23623a", CREAM], 4: [SKY, "#4f97ab", RED], 5: [RED, "#971d1b", INK], 6: [VIO, "#43307a", LILAC] };
const Neck = ({ c }: { c: string }) => <path d="M38 84h24v22H38z" fill={c}/>;
export const face: Record<number, ReactNode> = {
  // 清洁工：波点头巾，抱着扫帚
  1: <>
    <path d="M84 132L78-4" stroke={INK} strokeWidth="6"/><path d="M64-8h30l8 36c-14 6-32 6-46 0z" fill={ORG}/><path d="M63 2h32v7H63z" fill={RED}/>
    <Neck c={TAN}/><path d="M4 124c0-20 16-28 34-30l12 12 12-12c18 2 34 10 34 30z" fill={TEAL}/><path d="M30 96l20 14 20-14 4 28H26z" fill={CREAM}/>
    <path d="M22 44h56v26c0 18-13 28-28 28S22 88 22 70z" fill={SKIN}/><path d="M16 50C10 22 26 8 50 8s40 14 34 42c-18-12-50-12-68 0z" fill={RED}/><path d="M80 38l20-8-6 14 8 12-22-6z" fill={RED}/>
    <g fill={CREAM}><circle cx="34" cy="24" r="5"/><circle cx="53" cy="17" r="5"/><circle cx="70" cy="28" r="5"/><circle cx="26" cy="38" r="3.5"/><circle cx="50" cy="34" r="4"/></g>
    <circle cx="37" cy="56" r="5" fill={INK}/><circle cx="63" cy="56" r="5" fill={INK}/><circle cx="29" cy="68" r="6.5" fill={PINK}/><circle cx="71" cy="68" r="6.5" fill={PINK}/><path d="M50 58l5 11h-9z" fill={TAN}/><path d="M36 74h28c0 9-6 14-14 14s-14-5-14-14z" fill={INK}/><path d="M39 74h22v4H39z" fill={CREAM}/>
  </>,
  // 厨师：高帽子压到眉毛，两撇大胡子
  2: <>
    <path d="M2 124c0-22 18-30 48-30s48 8 48 30z" fill={CREAM}/><path d="M28 92l22 16 22-16 4 12-26 14-26-14z" fill={RED}/>
    <path d="M23 42h54v30c0 17-12 27-27 27S23 89 23 72z" fill={SKIN}/><path d="M24 46C2 44-2 14 20 10 26-8 74-8 80 10c22 4 18 34-4 36z" fill={CREAM}/><path d="M22 36h56v13H22z" fill={INK}/><path d="M36 10v20M50 6v24M64 10v20" stroke="#ecd3a4" strokeWidth="4" strokeLinecap="round"/>
    <circle cx="37" cy="58" r="4.5" fill={INK}/><circle cx="63" cy="58" r="4.5" fill={INK}/><path d="M50 73C40 64 18 68 8 86c16 6 34 4 42-5 8 9 26 11 42 5-10-18-32-22-42-13z" fill={INK}/><ellipse cx="50" cy="66" rx="10" ry="8" fill={RED}/><path d="M43 86h14c0 6-3 9-7 9s-7-3-7-9z" fill={RED}/>
  </>,
  // 管家：长脸，单片眼镜，眼皮都懒得抬
  3: <>
    <Neck c={TAN}/><path d="M4 124c0-20 16-28 46-28s46 8 46 28z" fill={INK}/><path d="M34 94h32l-16 34z" fill={CREAM}/><path d="M50 104l-18-9v18zM50 104l18-9v18z" fill={RED}/><circle cx="50" cy="104" r="4.5" fill={RED}/>
    <path d="M26 30h48v44c0 16-10 25-24 25S26 90 26 74z" fill={SKIN}/><path d="M20 64C14 26 26 8 50 8s36 18 30 56l-7-2c0-14 1-26-5-33-12 4-26 2-36 0-6 7-5 19-5 33z" fill={CREAM}/><path d="M50 8c24 0 36 18 30 56l-7-2c0-14 1-26-5-33C60 24 56 16 50 8z" fill="#e0c594"/>
    <path d="M29 49c4-5 11-5 15 0M56 47c4-5 11-5 15 0" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round"/><path d="M29 55h16c0 5-3 8-8 8s-8-3-8-8z" fill={CREAM}/><path d="M35 55h9c0 4-2 6-4.5 6S35 59 35 55z" fill={INK}/><circle cx="63" cy="58" r="12" fill={CREAM}/><circle cx="63" cy="58" r="12" fill="none" stroke={YEL} strokeWidth="4.5"/><path d="M52 57h22c0 7-22 7-22 0z" fill={INK}/><path d="M74 64c6 14 4 26 0 38" fill="none" stroke={YEL} strokeWidth="2.6"/>
    <path d="M50 54l7 18H45z" fill={TAN}/><path d="M38 84c6-5 18-5 24 0" fill="none" stroke={INK} strokeWidth="4.5" strokeLinecap="round"/>
  </>,
  // 活铠甲：头盔里没有人，只有两只眼睛
  4: <>
    <path d="M-2 124c0-24 20-32 52-32s52 8 52 32z" fill={BLUE}/><circle cx="14" cy="112" r="15" fill={INK}/><circle cx="86" cy="112" r="15" fill={INK}/><circle cx="14" cy="112" r="5" fill={YEL}/><circle cx="86" cy="112" r="5" fill={YEL}/>
    <path d="M46 14C34-8 66-20 104 2c-12 0-18 6-14 20-14-10-28-10-40-6z" fill={RED}/><path d="M18 46c0-24 12-36 32-36s32 12 32 36v28c0 14-14 24-32 32-18-8-32-18-32-32z" fill={CREAM}/><path d="M50 10c20 0 32 12 32 36v28c0 14-14 24-32 32z" fill={LILAC}/>
    <path d="M14 44h72v24H14z" fill={INK}/><circle cx="35" cy="56" r="9" fill={YEL}/><circle cx="65" cy="56" r="9" fill={YEL}/><circle cx="38" cy="57" r="4" fill={INK}/><circle cx="68" cy="57" r="4" fill={INK}/><path d="M47 10h6v96l-3 2-3-2z" fill={BLUE}/><path d="M30 77v12M39 78v16M61 78v16M70 77v12" stroke={INK} strokeWidth="5" strokeLinecap="round"/>
  </>,
  // 吸血鬼：尖尖的发际线，领子竖到耳朵
  5: <>
    <path d="M-4 124C-6 84 2 56 14 42l24 56h24l24-56c12 14 20 42 18 82z" fill={INK}/><path d="M14 42c-2 24 6 42 24 58l12 24 12-24c18-16 26-34 24-58L62 98H38z" fill={VIO}/><path d="M40 98h20l-10 20z" fill={CREAM}/><circle cx="50" cy="104" r="6" fill={YEL}/>
    <path d="M14 46l12 6v16c-8-2-13-10-12-22zM86 46l-12 6v16c8-2 13-10 12-22z" fill={CREAM}/><path d="M23 38h54v30c0 16-14 28-27 34-13-6-27-18-27-34z" fill={CREAM}/><path d="M20 52C12 18 26 4 50 4s38 14 30 48c-4-10-8-16-14-20L50 44 34 32c-6 4-10 10-14 20z" fill={INK}/>
    <path d="M27 49l18 7c-1 8-16 8-18-7zM73 49l-18 7c1 8 16 8 18-7z" fill={RED}/><circle cx="38" cy="56" r="2.8" fill={INK}/><circle cx="62" cy="56" r="2.8" fill={INK}/><path d="M50 58l4 12h-8z" fill={LILAC}/><path d="M35 77c10 4 20 4 30 0-2 10-8 14-15 14s-13-4-15-14z" fill={INK}/><path d="M39 78l4 10 4-9zM61 78l-4 10-4-9z" fill="#fff"/>
  </>,
  // 幽灵：披着床单，举着蜡烛
  6: <>
    <path d="M12 128c4-20 2-36 3-60C16 32 28 8 52 8s36 24 36 58c0 24-2 40 6 62l-16-8-12 8-14-8-14 8-12-8z" fill={CREAM}/><path d="M52 8c24 0 36 24 36 58 0 24-2 40 6 62l-16-8-8 5C82 90 80 30 52 8z" fill={LILAC}/>
    <path d="M27 54c0-10 5-15 11-14s8 7 7 15-5 13-10 13-8-5-8-14zM56 55c-1-10 4-15 10-14s9 7 8 15-5 12-10 12-7-5-8-13z" fill={INK}/><path d="M38 80c4-6 20-6 24 0 1 12-4 22-12 22s-13-10-12-22z" fill={INK}/><path d="M43 95c3-5 11-5 14 0-2 5-4 7-7 7s-5-2-7-7z" fill={RED}/>
    <path d="M18 84C6 84-2 76-4 66c10 2 18 4 24 8z" fill={CREAM}/><path d="M80 78c8 2 14 0 18-6l8 10c-6 8-16 10-26 6z" fill={LILAC}/><path d="M88 48h13v30H88z" fill={RED}/><path d="M94 44c-9-7-3-14 0-22 5 7 10 15 0 22z" fill={YEL}/>
  </>,
};
export const RoleArt = memo(({ n, size }: { n: number; size?: number | string }) => <svg className="aw-art" viewBox="0 0 100 120" preserveAspectRatio="xMidYMid slice" width={size} style={{ "--c": HUE[n]![0] } as CSSProperties} aria-hidden="true">{face[n]}</svg>);
export const tint = (n: number) => ({ "--c": HUE[n]![0], "--d": HUE[n]![1], "--l": HUE[n]![2] }) as CSSProperties;
/** 牌背：宅邸的大门，门缝里有人往外看 */
const Back = memo(() => <svg className="aw-back" viewBox="0 0 100 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="100" height="120" fill={TEAL}/><path d="M14 126V54a36 36 0 0 1 72 0v72z" fill={CREAM}/><path d="M22 126V55a28 28 0 0 1 56 0v71z" fill={INK}/><path d="M22 126V55c0-14 9-24 20-27v98zM78 126V55c0-14-9-24-20-27v98z" fill={RED}/><circle cx="37" cy="84" r="3.4" fill={YEL}/><circle cx="63" cy="84" r="3.4" fill={YEL}/><circle cx="50" cy="60" r="7" fill={CREAM}/><circle cx="51" cy="61" r="3.6" fill={INK}/><circle cx="50" cy="78" r="7" fill={CREAM}/><circle cx="49" cy="79" r="3.6" fill={INK}/></svg>);
/** 一张身份牌；n 是 0 或 null 就是牌背 */
export function Card({ n, name, className = "", children }: { n: number | null; name?: string; className?: string; children?: ReactNode }) {
  return <span className={"aw-card " + className} data-n={n || "?"} style={n ? tint(n) : undefined}><span className="aw-card-in">{n ? <><RoleArt n={n}/><b>{n}</b>{name && <strong>{name}</strong>}</> : <Back/>}</span>{children}</span>;
}
export const Candles = ({ hp, max }: { hp: number; max: number }) => <span className="ab-hearts aw-candles" role="img" aria-label={`${hp} 点生命`}>{Array.from({ length: max }, (_, i) => <svg key={i} className="aw-candle" data-on={i < hp || undefined} viewBox="0 0 16 26" aria-hidden="true"><path className="f" d="M8 11c-6-3-3-7 0-11 3 4 6 8 0 11z" fill={YEL}/><rect x="4" y="11" width="8" height="14" rx="1.5" className="w" fill={CREAM}/></svg>)}</span>;
export const Gem = ({ on = true }: { on?: boolean }) => <svg className="aw-gem" data-on={on || undefined} viewBox="0 0 24 22" aria-hidden="true"><path className="g" d="M6 1h12l5 7-11 13L1 8z" fill={RED}/>{on && <path d="M6 1h6L9 8H1z" fill={PINK}/>}</svg>;
