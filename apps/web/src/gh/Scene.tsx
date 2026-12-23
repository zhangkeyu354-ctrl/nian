import type { ReactNode } from "react";

/** 每一轮是一天里的一段时间：开局清晨，第七轮已经深夜。 */
export const TIME = ["清晨", "清晨", "上午", "正午", "午后", "黄昏", "入夜", "深夜"];
/** 太阳（后两轮是月亮）沿着弧线走。 */
const LIGHT: [number, number][] = [[255, 46], [255, 46], [318, 26], [392, 15], [462, 24], [528, 47], [330, 24], [430, 15]];

const W = (x: number, y: number, w = 4, h = 6) => <rect key={x + "," + y} x={x} y={y} width={w} height={h}/>;
/** 一栋带窗的楼。 */
function House({ x, w, top, roof = 7, cols, rows, tone }: { x: number; w: number; top: number; roof?: number; cols: number; rows: number; tone: number }) {
  const gap = w / cols;
  return <g><path className={"wall" + tone} d={`M${x} 96V${top}h${w}V96z`}/><path className="roof" d={`M${x - 2} ${top}l5 ${-roof}h${w - 6}l5 ${roof}z`}/>
    <g className="win">{Array.from({ length: cols * rows }, (_, i) => W(x + gap * (i % cols) + gap / 2 - 2, top + 5 + Math.floor(i / cols) * 11))}</g></g>;
}
/** 维也纳的天际线：市政厅、斯特凡大教堂、卡尔教堂、摩天轮。平涂，颜色跟着时间换。 */
export function Scene({ round, className = "", children }: { round: number; className?: string; children?: ReactNode }) {
  const t = Math.max(1, Math.min(7, round)), [x, y] = LIGHT[t];
  return <div className={"gh-scene " + className} data-t={t}>
    <svg viewBox="0 0 780 96" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <rect className="sky" width="780" height="96"/>
      <g className="star" fill="#f7ecd0">{[[212, 14], [246, 30], [281, 9], [352, 20], [402, 34], [468, 11], [515, 27], [560, 14], [604, 33], [150, 25], [90, 12], [690, 18]].map(([a, b]) => <path key={a} d={`M${a} ${b - 2.4}l.8 1.6 1.7.8-1.7.8-.8 1.6-.8-1.6-1.7-.8 1.7-.8z`}/>)}</g>
      <g className="orb" style={{ transform: `translate(${x}px,${y}px)` }}>{t < 6 ? <circle r="10" className="sun"/> : <path className="moon" d="M3 -9.5A10 10 0 1 0 9.5 4 8 8 0 0 1 3 -9.5z"/>}</g>
      <g className="cloud"><path d="M250 34c0-4 5-6 9-4 2-6 12-7 15-1 5-2 11 0 11 5z"/><path d="M455 25c0-3 4-5 8-3 2-6 11-6 14 0 5-2 10 0 10 3z"/><path d="M80 30c0-3 4-5 8-3 2-6 11-6 14 0 5-2 10 0 10 3z"/><path d="M640 38c0-3 4-5 8-3 2-6 11-6 14 0 5-2 10 0 10 3z"/></g>
      <g className="far">
        <path d="M168 96V58h7V44l3-8 3 8v14h10V38l4-14 4 14v20h10V44l3-8 3 8v14h7v38z"/>
        <path d="M300 96V62l5-3V44l3-3 5-33 5 33 3 3v15l22-15 20 18v34z"/>
        <path d="M470 96V63h8V52h-1l3-12 3 12h-1v7c4-15 13-21 21-22l1.5-7 1.5 7c8 1 17 7 21 22v-7h-1l3-12 3 12h-1v11h8v33z"/>
        <circle cx="622" cy="55" r="24" fill="none" strokeWidth="2.6"/><path d="M622 31v48M598 55h48M605 38l34 34M639 38l-34 34" fill="none" strokeWidth="1"/><path d="M620 55l-11 41h4l9-34 9 34h4l-11-41z"/>
      </g>
      <House x={-6} w={70} top={62} cols={6} rows={3} tone={1}/><House x={66} w={52} top={54} cols={4} rows={4} tone={2}/><House x={120} w={60} top={66} cols={5} rows={3} tone={3}/>
      <House x={182} w={46} top={60} cols={4} rows={3} tone={1}/><House x={230} w={58} top={68} cols={5} rows={2} tone={2}/><House x={290} w={44} top={72} cols={4} rows={2} tone={3}/>
      <House x={336} w={66} top={66} cols={6} rows={3} tone={1}/><House x={404} w={50} top={71} cols={4} rows={2} tone={2}/><House x={456} w={60} top={68} cols={5} rows={2} tone={3}/>
      <House x={518} w={48} top={61} cols={4} rows={3} tone={1}/><House x={568} w={64} top={69} cols={5} rows={2} tone={2}/><House x={634} w={54} top={58} cols={4} rows={3} tone={3}/><House x={690} w={96} top={64} cols={8} rows={3} tone={1}/>
      <g className="lamp">{[205, 275, 372, 440, 505, 590].map(a => <g key={a}><path d={`M${a} 96V80`}/><circle cx={a} cy="78" r="3"/></g>)}</g>
    </svg>{children}
  </div>;
}

/** 老皇帝：白鬓角、白军装、红绶带。 */
export const Emperor = ({ className = "" }: { className?: string }) => <svg className={"gh-emperor " + className} viewBox="0 0 120 130" aria-hidden="true" stroke="#3a2a1c" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
  <path d="M8 130c0-26 14-37 34-41l18 8 18-8c20 4 34 15 34 41z" fill="#f7f0de"/>
  <path d="M10 118c2-9 7-15 14-18l5 6-8 24H8zM110 118c-2-9-7-15-14-18l-5 6 8 24h13z" fill="#e2b044"/><path d="M14 112h13M12 120h13M106 112H93M108 120H95" strokeWidth="1.2" fill="none"/>
  <path d="M34 92l54 38H66L28 103z" fill="#b93d2a"/>
  <path d="M46 84h28v13l-14 8-14-8z" fill="#b93d2a"/><path d="M47 90l13 7 13-7" fill="none" stroke="#e2b044"/>
  <path d="M36 44c0-20 9-31 24-31s24 11 24 31c0 24-9 42-24 42S36 68 36 44z" fill="#f0cda2"/>
  <path d="M35 47c-3-22 6-36 25-36s28 14 25 36c-2-9-4-14-6-17-10 0-28 0-38 0-2 3-4 8-6 17z" fill="#efe6d2" stroke="none"/><path d="M35 47c-3-22 6-36 25-36s28 14 25 36" fill="none"/><path d="M42 29c6-5 30-5 36 0" fill="#f0cda2" stroke="none"/>
  <path d="M35 44c-7 14-4 31 9 38 3-6 5-10 14-13h4c9 3 11 7 14 13 13-7 16-24 9-38-2 9-6 14-13 17-3-3-8-3-12-1-4-2-9-2-12 1-7-3-11-8-13-17z" fill="#fbf6ea"/>
  <path d="M46 43c3-2 7-2 9 0M65 43c2-2 6-2 9 0" fill="none"/><circle cx="51" cy="48" r="1.7" fill="#3a2a1c" stroke="none"/><circle cx="69" cy="48" r="1.7" fill="#3a2a1c" stroke="none"/><path d="M60 47l-3 10h5M54 71c4 2 8 2 12 0" fill="none"/>
  <g fill="#e2b044"><path d="M92 108l3 5 5 1-4 4 1 6-5-3-5 3 1-6-4-4 5-1z"/><circle cx="77" cy="115" r="4"/></g>
</svg>;

/** 一对跳华尔兹的人，裙子用座位颜色。 */
export const Couple = ({ color, delay = 0 }: { color: string; delay?: number }) => <span className="gh-couple" style={{ animationDelay: -delay + "ms" }}><svg viewBox="0 0 48 60" stroke="#3a2a1c" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
  <circle cx="18" cy="9" r="5" fill="#f0cda2"/><path d="M13 8c0-6 10-6 10 0-3-2-7-2-10 0z" fill="#3b3431"/><path d="M12 16h12l2 15-2 25h-5l-1-20-3 20h-5l1-25z" fill="#3b3431"/><path d="M15 16l3 5 3-5" fill="#fff"/>
  <circle cx="31" cy="12" r="4.5" fill="#f5d9b8"/><path d="M26.5 11c0-6 9-7 9.5 0 2 1 2 5 0 5-1-4-5-6-9.5-5z" fill="#a5672f"/><path d="M27 18h8l1 10c7 7 9 18 10 28-9 3-18 3-25 0 1-10 2-19 6-28z" fill={color}/><path d="M24 50c7 3 15 3 21 0" fill="none" stroke="#fff6e2"/><path d="M22 19l9 2M34 20l8-6" strokeWidth="3" stroke="#3a2a1c"/></svg></span>;
