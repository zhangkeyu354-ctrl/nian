/** JinxO 的美术，全是平涂矢量图，图形取自封面：八个座位徽章、飞碟、爆炸框、彩带和纸屑。 */
import type { CSSProperties, ReactNode } from "react";

const INK = "#2b1030", PINK = "#ec1e79", YEL = "#ffd21c", ORG = "#ff8a1e", TEAL = "#0fa28c", RED = "#e5322d", BLUE = "#5cc3f5";
/** 座位底色 */
export const SEAT_COLORS = ["#ffd21c", "#5cc3f5", "#ec1e79", "#0fa28c", "#7b2a8c", "#2b1030", "#ff8a1e", "#f7a8c4"];

const EMBLEMS: ReactNode[] = [
  /* 仙人掌 */ <g key="0"><path d="M24 42V15" stroke="#1f8a4c" strokeWidth="11" strokeLinecap="round" /><path d="M24 32H13v-8M24 28h11v-9" stroke="#1f8a4c" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" fill="none" /><path d="M22 20v5M27 25v5M22 32v5" stroke="#d9f2c4" strokeWidth="1.8" strokeLinecap="round" /><g fill={PINK}><circle cx="24" cy="6.5" r="3.6" /><circle cx="19" cy="10" r="3.6" /><circle cx="29" cy="10" r="3.6" /><circle cx="21" cy="14" r="3.4" /><circle cx="27" cy="14" r="3.4" /></g><circle cx="24" cy="10.6" r="2.4" fill="#fff" /></g>,
  /* 红唇 */ <g key="1"><path d="M4 23c7-3 11-9 15-9 2 0 3 2 5 2s3-2 5-2c4 0 8 6 15 9-6 9-13 13-20 13S10 32 4 23Z" fill={RED} /><path d="M11 23c5-1 9-2 13-2s8 1 13 2c-4 5-8 6-13 6s-9-1-13-6Z" fill={INK} /><path d="M13 23c4-1 7-2 11-2s7 1 11 2l-2 2.6H15Z" fill="#fff" /><path d="M20 21.3v4M24 21v4.4M28 21.3v4" stroke="#e4d9e2" strokeWidth="1" /></g>,
  /* 塔可 */ <g key="2"><path d="M7 34C5 18 17 9 27 11c10 1 15 11 14 22" fill="#3fae49" /><g fill={RED}><circle cx="14" cy="18" r="3.4" /><circle cx="22" cy="12.5" r="3.4" /><circle cx="32" cy="13.5" r="3.4" /></g><path d="M8 38c0-14 7-23 17-23s17 9 17 23Z" fill={YEL} /><g fill={ORG}><circle cx="19" cy="25" r="1.6" /><circle cx="28" cy="22" r="1.6" /><circle cx="33" cy="30" r="1.6" /><circle cx="23" cy="33" r="1.6" /></g></g>,
  /* 骰子 */ <g key="3" transform="rotate(-12 24 24)"><path d="m24 6 16 8.5v18L24 42 8 32.5v-18Z" fill="#fff" /><path d="m24 6 16 8.5L24 23 8 14.5Z" fill="#ffe9f2" /><path d="M24 23v19l16-9.500V14.5Z" fill="#f3b9d1" /><g fill={PINK}><ellipse cx="24" cy="14.500" rx="3.200" ry="2" /><circle cx="12.500" cy="21.500" r="2" /><circle cx="19.500" cy="34" r="2" /><circle cx="16" cy="28" r="2" /><circle cx="28.500" cy="35" r="2" /><circle cx="35.500" cy="22" r="2" /></g></g>,
  /* 墨镜太阳 */ <g key="4"><path d={burst(24, 24, 20, 14, 12)} fill={ORG} /><circle cx="24" cy="24" r="13" fill={YEL} /><path d="M10.500 19.500h27l-1.500 5.500c-1 3-8 3-9.500-.5l-1-2.500h-3l-1 2.500C20 28 13 28 12 25Z" fill={INK} /><path d="M19 31c3 3 7 3 10 0" stroke={INK} strokeWidth="2.200" fill="none" strokeLinecap="round" /></g>,
  /* 火箭 */ <g key="5" transform="rotate(28 24 24)"><path d="M19 36h10l-5 10Z" fill={ORG} /><path d="M15 26 8 37l9-2ZM33 26l7 11-9-2Z" fill={PINK} /><path d="M24 3c8 8 10 18 7 32H17C14 21 16 11 24 3Z" fill="#fff" /><path d="M24 3c3.500 3.500 5.500 6.500 6.800 10H17.200C18.500 9.500 20.500 6.500 24 3Z" fill={PINK} /><circle cx="24" cy="21" r="4.600" fill={BLUE} /></g>,
  /* 樱桃棒棒糖 */ <g key="6"><path d="M24 30v15" stroke="#fff" strokeWidth="4" strokeLinecap="round" /><circle cx="24" cy="19" r="14.500" fill={PINK} /><path d="M24 19c0-4 6-4 6 1s-9 8-13 2 1-14 9-13" stroke="#fff" strokeWidth="3.200" fill="none" strokeLinecap="round" /></g>,
  /* 喇叭球 */ <g key="7"><path d="m26 24 14-14 3 20-12 3Z" fill={YEL} /><ellipse cx="41" cy="20" rx="3.600" ry="10.500" transform="rotate(-9 41 20)" fill={ORG} /><circle cx="17" cy="28" r="12.500" fill={TEAL} /><path d="M10 24c1-4 4-6 7-6" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" /></g>,
];

/** n 个角的爆炸框 */
export function burst(cx: number, cy: number, R: number, r: number, n: number, wob = 0) {
  let d = "";
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2, k = (i % 2 ? r : R) * (1 + (wob ? Math.sin(i * 2.7) * wob : 0));
    d += (i ? "L" : "M") + (cx + Math.cos(a) * k).toFixed(1) + " " + (cy + Math.sin(a) * k).toFixed(1);
  }
  return d + "Z";
}

export function Emblem({ i, className = "" }: { i: number; className?: string }) {
  return (
    <svg className={"jx-emb " + className} viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="24" r="24" fill={SEAT_COLORS[i % 8]} />
      <g transform="translate(24 24) scale(.8) translate(-24 -24)">{EMBLEMS[i % 8]}</g>
    </svg>
  );
}

export function Ufo({ className = "", style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg className={"jx-ufo " + className} style={style} viewBox="0 0 160 230" aria-hidden="true">
      <path className="beam" d="M52 58h56l34 172H18Z" fill="#fff3a6" opacity=".72" />
      <path d="M50 38C50 15 64 5 80 5s30 10 30 33Z" fill={BLUE} />
      <path d="M62 27c2-7 6-11 12-13" stroke="#fff" strokeWidth="5" fill="none" strokeLinecap="round" />
      <path d="M4 46c0-12 34-18 76-18s76 6 76 18-34 24-76 24S4 58 4 46Z" fill={INK} />
      <g className="lamps" fill={YEL}><circle cx="20" cy="47" r="4.500" /><circle cx="48" cy="55" r="4.500" /><circle cx="80" cy="58" r="4.500" /><circle cx="112" cy="55" r="4.500" /><circle cx="140" cy="47" r="4.500" /></g>
    </svg>
  );
}

export const Logo = ({ small }: { small?: boolean }) => <h1 className={"jx-logo" + (small ? " small" : "")}><img src="/assets/jinxo/logo.webp" alt="JinxO" width={684} height={323} draggable={false} /></h1>;

/** JinxO 的大爆炸：白色（自己中了是黄色）尖角框，里面一个 O */
export function Boom() {
  return (
    <svg className="jx-boom-star" viewBox="0 0 400 400" aria-hidden="true">
      <path d={burst(207, 212, 186, 132, 15, 0.09)} fill={INK} />
      <path className="face" d={burst(200, 200, 186, 132, 15, 0.09)} />
    </svg>
  );
}
/** 答对连星时盖在格子角上的小爆炸 O */
export const StarBadge = () => (
  <svg className="jx-badge" viewBox="0 0 40 40" aria-label="JinxO"><path d={burst(20, 20, 19.500, 14, 12, 0.06)} fill="#fff" /><circle cx="20" cy="20" r="6.800" fill="none" stroke={PINK} strokeWidth="5.200" /></svg>
);

/* ---------- 背景 ---------- */
/** 三条并排的彩带，沿同一条曲线错开 */
function Ribbon({ d, w, dx, dy }: { d: string; w: number; dx: number; dy: number }) {
  return <g className="jx-ribbon" fill="none" strokeWidth={w + 1}>{["a", "b", "c"].map((c, i) => <path key={c} className={c} d={d} transform={`translate(${dx * i} ${dy * i})`} />)}</g>;
}
const Zig = ({ x, y, c, r = 0, s = 1 }: { x: number; y: number; c: string; r?: number; s?: number }) => <path d="m-18 7 9-14 9 14 9-14 9 14" transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`} fill="none" stroke={c} strokeWidth="5" strokeLinejoin="miter" />;
const Tri = ({ x, y, c, r = 0, s = 1 }: { x: number; y: number; c: string; r?: number; s?: number }) => <path d="M0-11 11 9-11 9Z" transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`} fill={c} />;

/** round 决定底色：第一轮黄、第二轮青、第三轮紫；wide 换横版构图 */
export function Scene({ round = 1, wide }: { round?: number; wide?: boolean }) {
  return (
    <div className="jx-scene" data-round={round} aria-hidden="true">
      {wide ? (
        <svg viewBox="0 0 1200 700" preserveAspectRatio="xMidYMid slice">
          <Ribbon d="M-60 330C120 330 130 120 90 -60" w={46} dx={-46} dy={-30} />
          <Ribbon d="M700 780C760 560 960 640 1040 470S1130 200 1290 220" w={52} dx={36} dy={42} />
          <Zig x={330} y={52} c="var(--jx-c)" r={18} /><Tri x={560} y={34} c="var(--jx-a)" r={20} /><Zig x={860} y={60} c="var(--jx-a)" r={-20} /><Tri x={1090} y={90} c="var(--jx-c)" r={-14} s={1.3} /><Tri x={50} y={470} c="var(--jx-b)" r={30} s={1.3} /><Zig x={100} y={600} c="var(--jx-a)" r={-24} s={1.3} /><Tri x={420} y={664} c="var(--jx-c)" r={8} s={1.200} /><Zig x={600} y={650} c="var(--jx-b)" r={12} />
        </svg>
      ) : (
        <svg viewBox="0 0 400 860" preserveAspectRatio="xMidYMid slice">
          <Ribbon d="M-40 210C70 200 60 90 20 -40" w={34} dx={-34} dy={-22} />
          <Ribbon d="M150 920C170 760 330 800 350 650S390 470 460 480" w={40} dx={28} dy={34} />
          <Zig x={150} y={34} c="var(--jx-c)" r={16} /><Tri x={250} y={24} c="var(--jx-a)" r={20} /><Zig x={352} y={150} c="var(--jx-a)" r={-32} /><Tri x={378} y={300} c="var(--jx-c)" r={-14} /><Tri x={22} y={420} c="var(--jx-b)" r={30} /><Zig x={30} y={590} c="var(--jx-a)" r={-62} /><Tri x={60} y={760} c="var(--jx-c)" r={8} s={1.200} /><Zig x={120} y={826} c="var(--jx-b)" r={12} />
        </svg>
      )}
    </div>
  );
}
