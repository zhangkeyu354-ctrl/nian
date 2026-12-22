import { memo } from "react";
import type { LCRoomSnapshot } from "../../../../packages/shared/src/lc-protocol.ts";

/** 桌边的 8 个客人：同一套粗线条，脸会跟着局面变 */
export type Mood = "calm" | "happy" | "worry" | "shock" | "broke";
const INK = "#2b1510";
const skin = ["#f3c29a", "#e2a273", "#f7cfa9", "#b97a4f", "#efb98c", "#8f5a3a", "#f5c8a2", "#d9986a"];
const cloth = ["#c8452f", "#2f7f70", "#c98a1e", "#6d56a8", "#2f68a6", "#b5406c", "#5d7f35", "#8a5637"];
/** 头发和配饰画在脸后面、脸前面两层 */
const BACK: Record<number, React.ReactNode> = {
  1: <path d="M12 30Q9 6 32 6t20 24q3 18-2 24H14q-5-6-2-24z" fill="#4a2417" />,
  3: <path d="M11 26Q6 10 20 9 26 2 36 6 50 4 53 18q6 8-2 16H13q-6-2-2-8z" fill="#211512" />,
  5: <><circle cx="14" cy="14" r="8" fill="#1d1210" /><circle cx="50" cy="14" r="8" fill="#1d1210" /></>,
  6: <path d="M11 32Q7 5 32 5t21 27l2 22H9z" fill="#d8873a" />,
};
const FRONT: Record<number, React.ReactNode> = {
  // 红鼻子老板：小胡子、背头
  0: <><path d="M15 25Q14 9 32 9t17 16q-4-8-12-9-10 1-15 1-5 2-7 8z" fill="#33201a" /><path d="M23 40q5-5 9-1 4-4 9 1-5 4-9 2-4 2-9-2z" fill="#33201a" strokeWidth="1.5" /></>,
  1: <><path d="M14 27Q14 10 32 10t18 17q-6-3-9-9-10 8-27 9z" fill="#4a2417" /><circle cx="15" cy="39" r="2.6" fill="#ffc94d" /><circle cx="49" cy="39" r="2.6" fill="#ffc94d" /></>,
  // 贝雷帽
  2: <><path d="M10 20Q12 4 34 5t20 13q-2 6-22 5T10 20z" fill="#b5352a" /><path d="M33 5l2-4" fill="none" /><path d="M15 26v6M49 26v6" stroke="#8a5a2c" strokeWidth="4" /></>,
  // 圆眼镜、卷发
  3: <><circle cx="24" cy="31" r="6.5" fill="#ffffff3d" /><circle cx="40" cy="31" r="6.5" fill="#ffffff3d" /><path d="M30.5 31h3" fill="none" /></>,
  // 秃顶大胡子
  4: <path d="M15 32q0 24 17 24t17-24q-2 8-8 7-9-4-18 0-6 1-8-7z" fill="#a4582a" />,
  5: <path d="M15 26Q15 10 32 10t17 16q-8-2-17-9-9 7-17 9z" fill="#1d1210" />,
  // 刘海加花
  6: <><path d="M14 28Q13 9 32 9t18 19q-5-7-18-7-12 0-18 7z" fill="#d8873a" /><g strokeWidth="1.5"><circle cx="48" cy="14" r="6" fill="#e34d62" /><circle cx="48" cy="14" r="2.2" fill="#ffd35c" /></g></>,
  // 草帽
  7: <><path d="M17 20Q18 5 32 5t15 15z" fill="#e9c069" /><path d="M5 21q27-8 54 0-2 5-27 4-25 1-27-4z" fill="#f0cd7c" /><path d="M17 17q15-4 30 0" stroke="#b5352a" strokeWidth="4" /></>,
};
const eye = (x: number, mood: Mood) =>
  mood === "broke" ? <path key={x} d={`M${x - 2.5} 28.500l5 5m0-5l-5 5`} fill="none" strokeWidth="2.2" />
    : mood === "happy" ? <path key={x} d={`M${x - 3} 32q3-4.5 6 0`} fill="none" strokeWidth="2.2" />
    : mood === "shock" ? <g key={x}><circle cx={x} cy="31" r="4.3" fill="#fff" strokeWidth="1.6" /><circle cx={x} cy="31" r="1.5" fill={INK} stroke="none" /></g>
    : <ellipse key={x} className="lc-eye" cx={x} cy="31" rx="2" ry="2.6" fill={INK} stroke="none" />;

export const Bust = memo(function Bust({ who, mood = "calm", className = "" }: { who: number; mood?: Mood; className?: string }) {
  const i = ((who % 8) + 8) % 8, beard = i === 4, stache = i === 0;
  const my = stache || beard ? 46 : 43;
  return (
    <svg className={`lc-bust-svg ${className}`} viewBox="0 0 64 72" aria-hidden="true" stroke={INK} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
      {BACK[i]}
      <path d="M5 74q0-19 17-20h20q17 1 17 20z" fill={cloth[i]} />
      <path d="M24 48v8q8 7 16 0v-8z" fill={skin[i]} />
      <path d="M22 54l10 9 10-9" fill="none" stroke="#fff3dc" strokeWidth="3" />
      <path d="M14 27Q14 11 32 11t18 16q1 25-18 25T14 27z" fill={skin[i]} />
      <path d="M17 38q2 9 9 12" fill="none" stroke="#00000022" strokeWidth="4" />
      <g className="lc-eyes">{eye(24, mood)}{eye(40, mood)}</g>
      {mood === "worry" && <path d="M20 25l6-2.500M44 25l-6-2.5" fill="none" />}
      {mood === "shock" && <path d="M20 23q4-3 7-1M44 23q-4-3-7-1" fill="none" />}
      <path d="M32 33q3 4 0 5" fill="none" strokeWidth="1.8" />
      <g fill="#e2543f" stroke="none" opacity=".3"><circle cx="19.5" cy="38" r="3.2" /><circle cx="44.5" cy="38" r="3.2" /></g>
      {FRONT[i]}
      {mood === "happy" ? <path d={`M26 ${my - 1}q6 7 12 0z`} fill="#7c1d1d" strokeWidth="1.8" />
        : mood === "shock" ? <ellipse cx="32" cy={my + 1} rx="3.2" ry="4.2" fill="#7c1d1d" strokeWidth="1.8" />
        : mood === "worry" ? <path d={`M27 ${my + 1}q2.5-3 5 0t5 0`} fill="none" strokeWidth="2" />
        : mood === "broke" ? <path d={`M27 ${my + 2}q5-5 10 0`} fill="none" strokeWidth="2" />
        : <path d={`M28 ${my}q4 3 8 0`} fill="none" strokeWidth="2" />}
      {(mood === "worry" || mood === "broke") && <path className="lc-sweat" d="M52 20q5 7 0 9-5-2 0-9z" fill="#9fdcf5" strokeWidth="1.5" />}
    </svg>
  );
});
/** 同一个人从等人页到结算都是同一张脸：按入座先后定 */
export const facesOf = (snap: Pick<LCRoomSnapshot, "players" | "seats">): number[] =>
  snap.seats.map((id, i) => { const k = snap.players.findIndex((p) => p.playerId === id); return k < 0 ? i : k; });

/** 一家店一套布景；只是装饰，和规则无关 */
export const SHOPS = [
  { name: "番茄酒馆", wall: "#8f2f26", dark: "#4b1412", cloth: "#a83a2d", stripe: "#d8513c" },
  { name: "橄榄小馆", wall: "#5b6a2c", dark: "#2b3416", cloth: "#6d7d33", stripe: "#8ba23c" },
  { name: "海风小店", wall: "#23587f", dark: "#102f47", cloth: "#2f6f9c", stripe: "#3f8cc4" },
  { name: "阳光餐吧", wall: "#9a5a1c", dark: "#50290c", cloth: "#b8701f", stripe: "#eba42f" },
  { name: "月亮酒窖", wall: "#5b3570", dark: "#2c1738", cloth: "#70458a", stripe: "#9459b3" },
  { name: "码头食堂", wall: "#1f665c", dark: "#0d352f", cloth: "#2a7f72", stripe: "#35a08f" },
] as const;
export const shopOf = (round: number) => (Math.max(1, round) - 1) % SHOPS.length;
export const shopStyle = (round: number) => {
  const k = shopOf(round), s = SHOPS[k];
  return { "--wall": s.wall, "--dark": s.dark, "--cloth": s.cloth, "--stripe": s.stripe, "--tile": `url(/assets/lc/tile${k}.webp)` } as React.CSSProperties;
};
