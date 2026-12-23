/** 截码战的美术，全是平涂矢量图，照封面画：白队青绿目镜、黑队琥珀目镜、对开的机柜门、机房墙面。 */
import type { ReactNode } from "react";
import type { Team } from "../../../../packages/decrypto/src/index.ts";

/** 每个座位一样小装备，认得出谁是谁。S 是衣服色，G 是目镜色 */
const GEAR: ((S: string, G: string, H: string) => ReactNode)[] = [
  /* 耳机 */ (S) => <><path d="M11 23a13 13 0 0 1 26 0" fill="none" stroke={S} strokeWidth="3" /><rect x="8" y="20" width="6" height="10" rx="3" fill={S} /><rect x="34" y="20" width="6" height="10" rx="3" fill={S} /></>,
  /* 贝雷帽 */ (_, G) => <><path d="M10 15c1-8 9-11 17-10 8 1 13 5 11 9-8 2-19 3-28 1Z" fill={G} /><path d="M25 5l2-3" stroke={G} strokeWidth="2.500" strokeLinecap="round" /></>,
  /* 天线 */ (S, G) => <><path d="M33 13 39 3" stroke={S} strokeWidth="2.500" strokeLinecap="round" /><circle cx="39" cy="3.500" r="3" fill={G} /><rect x="34" y="19" width="6" height="9" rx="2" fill={S} /></>,
  /* 胡子 */ (S) => <path d="M24 32c-3-3-9-2-11 2 4 1 8 1 11-1 3 2 7 2 11 1-2-4-8-5-11-2Z" fill={S} />,
  /* 礼帽 */ (S, G) => <><path d="M8 15h32v3.500H8Z" fill={S} /><path d="M14 15 16 4h16l2 11Z" fill={S} /><path d="M14.500 11.500h19l.6 3.500H13.900Z" fill={G} /></>,
  /* 单筒镜 */ (S, _, H) => <><circle cx="31" cy="23" r="7" fill={S} /><circle cx="31" cy="23" r="3.800" fill={H} /><path d="M12 14c8-5 17-5 24 0" stroke={S} strokeWidth="2.500" fill="none" /></>,
  /* 绒线帽 */ (S, G) => <><path d="M11 16C11 7 17 4 24 4s13 3 13 12Z" fill={G} /><rect x="10" y="13.500" width="28" height="5" rx="2.500" fill={S} /><circle cx="24" cy="4" r="3.400" fill={S} /></>,
  /* 头巾 */ (S) => <><path d="M11.500 16C17 13 31 13 36.500 16l-.5-4C32 6 16 6 12 12Z" fill={S} /><path d="m36 14 8-3-2 5 3 4-9-3Z" fill={S} /></>,
];
export function Agent({ i, team, className = "" }: { i: number; team: Team; className?: string }) {
  const S = team ? "#4a4d57" : "#f3ecdc", G = team ? "#f2a22c" : "#2cc4a4", H = team ? "#131418" : "#16233d", back = team ? "#ffd891" : "#a9e3d4";
  return (
    <svg className={"dc-agent " + className} viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="24" r="24" fill={back} />
      <path d="M7 41c2-7 9-9 17-9s15 2 17 9a24 24 0 0 1-34 0Z" fill={S} />
      <path d="M19 33h10l-5 7Z" fill={G} />
      <path d="M24 6c8 0 13 6 13 14 0 9-5 16-13 16S11 29 11 20C11 12 16 6 24 6Z" fill={H} />
      <path d="M11.500 18.500h25l-1 6.500c-.5 3-7.500 3.500-10 .5h-3c-2.500 3-9.500 2.500-10-.5Z" fill={G} />
      <path d="m15 20.500 4 0-3 4.500h-1.500ZM28 20.500h2.500l-3 4.500h-1.200Z" fill="#fff" opacity=".55" />
      {GEAR[i % 8](S, G, H)}
    </svg>
  );
}
/** 队伍徽记：半开的门 */
export function Door({ t }: { t: Team }) {
  return <svg className="dc-door" viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="4" fill={t ? "#17181c" : "#16233d"} /><path d={t ? "M9 5h10v14H9l-3-2V7Z" : "M15 5H5v14h10l3-2V7Z"} fill={t ? "#4a4d57" : "#f3ecdc"} /><path d={t ? "M12 9h5" : "M7 9h5"} stroke={t ? "#f2a22c" : "#2cc4a4"} strokeWidth="2.600" strokeLinecap="round" /></svg>;
}
/** 机房墙面，颜色压得很暗，不抢前面的东西 */
export function Scene() {
  const rack = (x: number, y: number, k: number) => (
    <g key={x} transform={`translate(${x} ${y})`}>
      <rect width="150" height="420" rx="10" fill="#182a49" /><rect x="12" y="14" width="126" height="92" rx="6" fill="#101d36" /><rect x="12" y="120" width="126" height="70" rx="6" fill="#101d36" /><rect x="12" y="204" width="126" height="120" rx="6" fill="#101d36" />
      {[0, 1, 2].map((i) => <g key={i}><circle cx={36 + i * 39} cy="44" r="14" fill="#22385f" /><path d={`M${36 + i * 39} 44l${[-8, 6, 9][(i + k) % 3]}-8`} stroke="#5f7aa6" strokeWidth="2.500" strokeLinecap="round" /><rect x={24 + i * 39} y="76" width="24" height="8" rx="2" fill={["#22385f", "#1d6a63", "#8a5a1f"][(i + k) % 3]} /></g>)}
      {[0, 1, 2, 3].map((i) => <g key={i}><path d={`M${32 + i * 28} 134v42`} stroke="#22385f" strokeWidth="4" strokeLinecap="round" /><rect x={25 + i * 28} y={140 + ((i * 13 + k * 9) % 26)} width="14" height="8" rx="2" fill="#4a648f" /></g>)}
      {Array.from({ length: 20 }, (_, i) => <rect key={i} x={24 + (i % 5) * 22} y={216 + Math.floor(i / 5) * 26} width="14" height="14" rx="3" fill={(i * 7 + k * 3) % 11 === 0 ? "#1d6a63" : (i * 5 + k) % 13 === 0 ? "#8a5a1f" : "#22385f"} />)}
    </g>
  );
  return (
    <div className="dc-scene" aria-hidden="true">
      <svg viewBox="0 0 400 860" preserveAspectRatio="xMidYMid slice">
        <rect width="400" height="860" fill="#0f1b33" /><path d="M-400 0H800v96H-400Z" fill="#0c1629" />
        <path d="M-400 74H92q24 0 24 24v60M800 52H300q-26 0-26 26v90" fill="none" stroke="#1b2d4e" strokeWidth="14" />
        {[-330, -160, 10, 240, 410, 580].map((x, k) => rack(x, 160 + (k % 2) * 34, k))}
        <path d="M-400 640H800v220H-400Z" fill="#13223d" /><path d="M-400 640H800v12H-400Z" fill="#1f3459" />
      </svg>
    </div>
  );
}
/** 一扇机柜门，用在转场和终局 */
export function Gate({ t }: { t: Team }) {
  const a = t ? "#2b2d33" : "#f3ecdc", b = t ? "#1d1f24" : "#d3c8ae", c = t ? "#f2a22c" : "#2cc4a4";
  return (
    <svg className="dc-gate" viewBox="0 0 200 400" preserveAspectRatio="none" aria-hidden="true">
      <rect width="200" height="400" fill={a} /><path d={t ? "M0 0h16v400H0Z" : "M184 0h16v400h-16Z"} fill={b} />
      <g fill={b}>{[0, 1, 2, 3, 4].map((i) => <rect key={i} x={t ? 120 : 24} y={36 + i * 13} width="56" height="6" rx="3" />)}<path d={t ? "M200 300H96l-28 36v64h132Z" : "M0 300h104l28 36v64H0Z"} /></g>
      <rect x={t ? 120 : 24} y="112" width="38" height="8" rx="2" fill={c} />
    </svg>
  );
}
