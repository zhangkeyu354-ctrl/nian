import type { ReactNode } from "react";
import type { WeRole } from "../../../../packages/werewords/src/protocol.ts";

/** 全部手绘矢量：少色平涂，不用渐变和描边。颜色固定，跟着夜色走的只有外层场景。 */
const INK = "#1d2446", CREAM = "#f7e6c0", RED = "#d5523a", GOLD = "#e9aa3f", GREEN = "#3c7a63", SKIN = "#f0c39a", SKIN2 = "#c98a5e", FUR = "#6f7796", FUR2 = "#4b5376", TEAL = "#2f6f7e", PLUM = "#7a3f63";

const Eyes = ({ y = 47, gap = 9, r = 2.4, c = INK }) => <><circle cx={50 - gap} cy={y} r={r} fill={c} /><circle cx={50 + gap} cy={y} r={r} fill={c} /></>;
const Body = ({ c }: { c: string }) => <path d="M14 100c2-22 14-32 36-32s34 10 36 32Z" fill={c} />;
const Head = ({ c = SKIN }: { c?: string }) => <path d="M32 44c0-14 8-20 18-20s18 6 18 20c0 16-8 26-18 26S32 60 32 44Z" fill={c} />;

const FIGURES: Record<WeRole | "mayor", [bg: string, art: ReactNode]> = {
  villager: ["#8fb08a", <><Body c={GREEN} /><path d="M38 70h24l-12 14Z" fill={CREAM} /><Head /><path d="M20 36c10-6 50-6 60 0-4 6-56 6-60 0Z" fill={GOLD} /><path d="M34 34c0-14 6-20 16-20s16 6 16 20c-8 3-24 3-32 0Z" fill={GOLD} /><path d="M34 30c10 3 22 3 32 0v4c-10 3-22 3-32 0Z" fill={RED} /><Eyes /><path d="M44 58c4 3 8 3 12 0" stroke={INK} strokeWidth="2.4" fill="none" strokeLinecap="round" /></>],
  werewolf: ["#b8433a", <><path d="M10 100c2-26 16-34 40-34s38 8 40 34Z" fill={FUR2} /><path d="M24 14 40 28h20L76 14c4 18 4 34-4 46L58 74H42L28 60c-8-12-8-28-4-46Z" fill={FUR} /><path d="m28 22 9 10-8 8c-2-6-2-12-1-18Zm44 0-9 10 8 8c2-6 2-12 1-18Z" fill={INK} /><path d="M38 52c4-4 20-4 24 0l-5 18H43Z" fill="#d8d6d2" /><path d="M44 52h12l-6 7Z" fill={INK} /><path d="m43 65 4 6 3-5 3 5 4-6Z" fill="#fff" /><path d="m32 42 12 4-3 4c-4 0-8-3-9-8Zm36 0-12 4 3 4c4 0 8-3 9-8Z" fill={GOLD} /></>],
  seer: ["#3d5a94", <><path d="M12 100c0-50 12-84 38-84s38 34 38 84Z" fill="#e7dcc6" /><path d="M29 48c0-18 8-24 21-24s21 6 21 24c0 16-9 26-21 26S29 64 29 48Z" fill={INK} /><Head /><path d="M40 48c3-3 6-3 8 0m4 0c3-3 6-3 8 0" stroke={INK} strokeWidth="2.4" fill="none" strokeLinecap="round" /><path d="M41 32c4-6 14-6 18 0-4 6-14 6-18 0Z" fill={CREAM} /><circle cx="50" cy="32" r="3" fill={TEAL} /><path d="M45 60h10" stroke={INK} strokeWidth="2.4" strokeLinecap="round" /></>],
  fortune: ["#7a3f63", <><Body c={TEAL} /><Head c={SKIN2} /><path d="M27 38c-3-18 8-26 23-26s26 8 23 26c-12-7-34-7-46 0Z" fill={GOLD} /><path d="M28 34c8-9 26-14 40-14M36 16c10 2 26 8 36 18" stroke={RED} strokeWidth="3" fill="none" /><circle cx="50" cy="28" r="4" fill={RED} /><Eyes /><path d="M45 58c3 2 7 2 10 0" stroke={INK} strokeWidth="2.4" fill="none" strokeLinecap="round" /><circle cx="50" cy="86" r="13" fill="#bfe0dc" /><path d="M42 84c2-5 6-7 10-7" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" /></>],
  minion: ["#4b5376", <><path d="M14 100c0-24 6-36 14-42-4-24 8-46 24-48 12 6 24 24 20 48 8 6 14 18 14 42Z" fill={RED} /><path d="M33 50c0-14 8-20 17-20s17 6 17 20c0 14-8 22-17 22s-17-8-17-22Z" fill={INK} /><path d="m38 46 10 3-4 4c-3 0-5-3-6-7Zm24 0-10 3 4 4c3 0 5-3 6-7Z" fill={GOLD} /><path d="M40 59c6 6 14 6 20 0l-3 7H43Z" fill={CREAM} /></>],
  beholder: ["#e9aa3f", <><Body c={PLUM} /><path d="M24 46c0-20 10-32 26-32s26 12 26 32-10 30-26 30-26-10-26-30Z" fill={PLUM} /><path d="M26 45c12-18 36-18 48 0-12 18-36 18-48 0Z" fill={CREAM} /><circle cx="50" cy="45" r="11" fill={GREEN} /><circle cx="50" cy="45" r="5" fill={INK} /><circle cx="54" cy="41" r="2.4" fill="#fff" /><path d="M42 66h16" stroke={INK} strokeWidth="2.6" strokeLinecap="round" /></>],
  apprentice: ["#d98f6a", <><Body c="#3d5a94" /><Head /><path d="M31 40c-2-14 6-22 19-22s21 8 19 22c-4-6-8-8-12-8-6 0-18 0-26 8Z" fill="#8c4a2c" /><path d="M30 26c8-12 32-12 40 0l-4 4c-8-4-24-4-32 0Z" fill={TEAL} /><Eyes /><path d="M46 58c3 2 5 2 8 0" stroke={INK} strokeWidth="2.4" fill="none" strokeLinecap="round" /><path d="M28 80c8-3 16-3 22 2 6-5 14-5 22-2v18H28Z" fill={CREAM} /><path d="M50 82v18" stroke={INK} strokeWidth="2" /></>],
  mason: ["#a7b2c4", <><Body c={RED} /><path d="M34 70h8v30h-8Zm24 0h8v30h-8Z" fill={INK} /><Head c={SKIN2} /><path d="M33 52c2 14 9 20 17 20s15-6 17-20c-6 6-10 6-17 6s-11 0-17-6Z" fill="#5b3524" /><path d="M29 34c0-12 8-19 21-19s21 7 21 19Z" fill={GOLD} /><path d="M24 34h52v5H24Z" fill={GOLD} /><path d="M46 14h8v20h-8Z" fill={CREAM} /><Eyes y={46} /><path d="M46 60h8" stroke={CREAM} strokeWidth="2.4" strokeLinecap="round" /></>],
  thing: ["#2f6f7e", <><path d="M12 100c-2-28 2-60 12-70 2 4 4 5 6 5 2-10 8-18 12-20 1 5 3 8 6 9 4-6 8-9 12-10 0 6 1 9 4 12 5 1 8 3 12 8 8 12 14 38 12 66Z" fill={GREEN} /><path d="M32 46c0-6 5-9 9-9s8 4 8 9-4 9-8 9-9-3-9-9Zm20 1c0-5 4-8 7-8s7 3 7 8-3 8-7 8-7-3-7-8Z" fill={CREAM} /><circle cx="42" cy="47" r="3.4" fill={INK} /><circle cx="59" cy="48" r="3.2" fill={INK} /><path d="M36 64c8 8 20 8 28 0-2 12-8 16-14 16s-12-4-14-16Z" fill={INK} /><path d="m41 67 3 5 3-4Zm12 1 3 4 3-5Z" fill="#fff" /></>],
  doppel: ["#5b8f8a", <><path d="M14 100c2-22 14-32 36-32v32Z" fill={RED} /><path d="M86 100c-2-22-14-32-36-32v32Z" fill={INK} /><path d="M50 12C30 12 24 28 26 48c1 16 10 26 24 26Z" fill={RED} /><path d="M50 12c20 0 26 16 24 36-1 16-10 26-24 26Z" fill={INK} /><path d="M50 22c-12 0-17 8-17 21 0 15 7 25 17 25Z" fill={SKIN} /><path d="M50 22c12 0 17 8 17 21 0 15-7 25-17 25Z" fill={CREAM} /><circle cx="41" cy="45" r="2.6" fill={INK} /><path d="M55 46c2-4 7-4 9 0-2 4-7 4-9 0Z" fill={RED} /><path d="M42 57c3 3 5 4 8 4" stroke={INK} strokeWidth="2.4" fill="none" strokeLinecap="round" /><path d="M50 61c4 0 6-3 8-6" stroke={RED} strokeWidth="2.4" fill="none" strokeLinecap="round" /></>],
  jester: ["#b8433a", <><Body c={PLUM} /><path d="M50 68c18 0 34 10 36 32H50Z" fill={GOLD} /><path d="M26 70 34 82 42 70 50 82 58 70 66 82 74 70 70 66H30Z" fill={CREAM} /><Head c={CREAM} /><path d="M31 42C20 40 8 30 10 14c10 2 14 8 18 12 4-8 12-14 22-14v24c-8 0-14 2-19 6Z" fill={PLUM} /><path d="M69 42c11-2 23-12 21-28-10 2-14 8-18 12-4-8-12-14-22-14v24c8 0 14 2 19 6Z" fill={GOLD} /><circle cx="10" cy="14" r="5" fill={INK} /><circle cx="90" cy="14" r="5" fill={INK} /><Eyes y={48} /><circle cx="50" cy="54" r="4.500" fill={RED} /><path d="M39 59c6 8 16 8 22 0-3 2-19 2-22 0Z" fill={RED} /></>],
  elder: ["#3c7a63", <><Body c="#e8e2d4" /><Head /><path d="M31 48c-3 26 6 44 19 48 13-4 22-22 19-48-5 6-11 8-19 8s-14-2-19-8Z" fill="#fff8e8" /><path d="M32 40c-2-16 6-24 18-24s20 8 18 24c-5-7-10-9-18-9s-13 2-18 9Z" fill="#fff8e8" /><path d="M37 42h9M54 42h9" stroke="#cfc6b2" strokeWidth="3.400" strokeLinecap="round" /><Eyes y={48} r={2.2} /><path d="M45 61h10" stroke={INK} strokeWidth="2.400" strokeLinecap="round" /><path d="M82 40v60" stroke="#8c4a2c" strokeWidth="5" /><circle cx="82" cy="36" r="7" fill={GOLD} /></>],
  mutant: ["#e9aa3f", <><Body c={TEAL} /><path d="M50 18c-12 0-18 8-18 24 0 16 8 28 18 28Z" fill={SKIN} /><path d="M50 18c-10-4-20 2-19 18 4-6 10-8 19-8Z" fill="#5b3524" /><path d="M50 14 60 24 74 10c4 14 4 30-2 42L58 74h-8Z" fill={FUR} /><path d="m71 18-7 9 6 7c2-5 2-11 1-16Z" fill={INK} /><path d="M50 50h9l3 14-5 8h-7Z" fill="#d8d6d2" /><path d="M50 50h6l-6 7Z" fill={INK} /><circle cx="42" cy="46" r="2.500" fill={INK} /><path d="m67 41-11 4 3 4c4 0 7-3 8-8Z" fill="#fff8e8" /><path d="M42 60c3 2 5 3 8 3" stroke={INK} strokeWidth="2.400" fill="none" strokeLinecap="round" /><path d="m50 63 3 5 3-5Z" fill="#fff" /></>],
  whisperer: ["#2f6f7e", <><Body c={INK} /><Head c={SKIN2} /><path d="M27 52c-3-24 6-36 23-36s26 12 23 36c-4-8-6-16-9-22-8 4-20 4-28 0-3 6-5 14-9 22Z" fill={RED} /><path d="M38 47c3-3 6-3 8 0m8 0c3-3 6-3 8 0" stroke={INK} strokeWidth="2.400" fill="none" strokeLinecap="round" /><circle cx="50" cy="59" r="3" fill={INK} /><path d="M54 88V62c0-6 7-6 7 0v12l10 3c5 2 6 5 5 10l-3 13H56Z" fill={SKIN} /></>],
  mayor: ["#e9aa3f", <><Body c={INK} /><path d="M40 69h20l-10 16Z" fill={CREAM} /><path d="M22 78 62 100H46L18 86Z" fill={RED} /><Head /><path d="M34 38c-1-6 0-10 2-12h28c2 2 3 6 2 12-8-4-24-4-32 0Z" fill="#e8e2d4" /><path d="M24 28h52v6H24Z" fill={INK} /><path d="M33 4h34v25H33Z" fill={INK} /><path d="M33 21h34v7H33Z" fill={RED} /><Eyes /><path d="M37 56c5-4 9-4 13 0 4-4 8-4 13 0-4 6-9 6-13 3-4 3-9 3-13-3Z" fill="#e8e2d4" /></>],
};
export function RoleArt({ role }: { role: WeRole | "mayor" }) {
  const [bg, art] = FIGURES[role];
  return <svg className="we-art" viewBox="0 0 100 100" aria-hidden="true"><rect width="100" height="100" fill={bg} /><path d="M0 74c18-8 34-4 50-6s34-8 50-2v34H0Z" fill="#0b10261f" />{art}</svg>;
}

const ROOFS = ["#d5523a", "#2f6f7e", "#e9aa3f", "#7a3f63", "#3c7a63", "#b8643c"];
/** 每位玩家一栋小屋；窗里亮不亮由外层的 data 属性决定 */
export function House({ i, mayor }: { i: number; mayor: boolean }) {
  const roof = ROOFS[i % ROOFS.length];
  if (mayor) return <svg className="we-house-art" viewBox="0 0 64 72" aria-hidden="true">
    <path className="wall" d="M18 24h28v48H18Z" /><path className="shade" d="M36 24h10v48H36Z" /><path d="M14 26 32 4l18 22Z" fill={INK} /><path className="flag" d="M32 6V-6l14 4-14 5" fill={RED} /><path d="M32 6V-6" stroke={INK} strokeWidth="1.6" />
    <circle cx="32" cy="36" r="8.5" fill={CREAM} /><path d="M32 31v5l4 2" stroke={INK} strokeWidth="1.8" fill="none" strokeLinecap="round" /><path className="lamp" d="M26 72V58c0-8 12-8 12 0v14Z" />
  </svg>;
  const shape = i % 3;
  return <svg className="we-house-art" viewBox="0 0 64 72" aria-hidden="true">
    {shape === 0 && <><path className="wall" d="M10 38h44v34H10Z" /><path className="shade" d="M40 38h14v34H40Z" /><path d="M44 14h6v14h-6Z" fill={INK} /><path d="M4 42 32 14l28 28-4 3H8Z" fill={roof} /></>}
    {shape === 1 && <><path className="wall" d="M8 44h48v28H8Z" /><path className="shade" d="M42 44h14v28H42Z" /><path d="M4 46 14 24h36l10 22Z" fill={roof} /><path d="M16 16h6v12h-6Z" fill={INK} /></>}
    {shape === 2 && <><path className="wall" d="M14 34h36v38H14Z" /><path className="shade" d="M38 34h12v38H38Z" /><path d="M8 38C10 20 22 12 32 8c10 4 22 12 24 30Z" fill={roof} /></>}
    <path className="lamp" d={shape === 1 ? "M16 52h10v9H16Z" : "M20 48h10v10H20Z"} /><path className="door" d={shape === 1 ? "M34 72V58c0-6 10-6 10 0v14Z" : "M35 72V59c0-6 9-6 9 0v13Z"} />
  </svg>;
}
/** 双人局扣在桌上的那张牌 */
export function TableCard() {
  return <svg className="we-house-art" viewBox="0 0 64 72" aria-hidden="true"><path d="M8 68h48v4H8Z" fill="#0b10262e" /><g transform="rotate(-5 32 38)"><rect x="13" y="8" width="38" height="58" rx="6" fill={CREAM} /><rect x="17" y="12" width="30" height="50" rx="4" fill={RED} /><path d="M26 31c0-8 12-8 12 0 0 5-6 5-6 10m0 6v1" stroke={CREAM} strokeWidth="4" fill="none" strokeLinecap="round" /></g></svg>;
}
/** 远处的山、树和天 */
export function Hills() {
  return <svg className="we-hills" viewBox="0 0 800 300" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <g className="stars">{[[60, 40], [140, 90], [230, 30], [330, 70], [420, 26], [520, 84], [610, 36], [700, 78], [760, 30], [280, 120], [480, 130], [90, 140], [660, 130]].map(([x, y], i) => <path key={i} style={{ animationDelay: `${(i % 5) * 0.7}s` }} d={`M${x} ${y - 4}l1.300 2.700 2.700 1.300-2.700 1.300-1.300 2.700-1.300-2.700-2.700-1.300 2.700-1.300Z`} />)}</g>
    <g className="clouds"><path d="M90 82c4-12 20-14 28-6 8-10 26-6 28 6 12 0 16 12 6 16H82c-12-2-8-16 8-16Z" /><path d="M560 60c4-10 18-12 24-4 8-8 24-4 24 6 10 0 14 10 4 14h-60c-10-2-6-16 8-16Z" /></g>
    <path className="far" d="M0 190c70-50 120-60 190-22 60-60 130-70 210-6 70-52 140-46 200 4 70-46 130-40 200 8v126H0Z" />
    <path className="mid" d="M0 226c90-34 170-30 260-6 100-34 190-30 280 2 90-28 180-24 260 4v74H0Z" />
    <g className="trees">{[30, 66, 96, 706, 744, 778, 250, 548].map((x, i) => <path key={x} d={`M${x} ${236 - (i % 3) * 5}l-14 38h28Z`} />)}</g>
    <path className="near" d="M0 262c130-22 270-20 400-6 130 14 270 12 400-6v50H0Z" />
  </svg>;
}
