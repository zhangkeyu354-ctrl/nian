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
      <g className="cab" key={t}><g stroke="#2d241c" strokeWidth="1.2" strokeLinejoin="round" strokeLinecap="round"><path d="M0 90h13l3-9h13v10H2z" fill="#8c2f34"/><path d="M15 81l3-8h10l2 8z" fill="#3b3431"/><path d="M29 87l11-1" fill="none"/><path d="M38 84c3-3 10-3 13-1l3-7 4-1 3 4-4 2-2 7h-14z" fill="#6b4a30"/><path className="legs" d="M41 88l-2 7M44 88l1 7M52 88l-2 7M54 88l3 6" fill="none" strokeWidth="1.6"/><g fill="none"><circle cx="7" cy="92" r="3.6"/><circle cx="24" cy="91" r="4.6"/></g><path d="M8 82h5v6H8z" fill="#2d3a52"/><circle cx="10.5" cy="79.5" r="2.2" fill="#f1cfa6"/><path d="M8 78h5M9 78v-3h3v3" fill="#2d241c"/></g></g>
    </svg>{children}
  </div>;
}

/** 老皇帝：秃顶、白鬓角连着胡子、白军装、红绶带。影子用排线画，和客人的画风靠近。 */
export const Emperor = ({ className = "" }: { className?: string }) => <svg className={"gh-emperor " + className} viewBox="0 0 150 140" aria-hidden="true" stroke="#3a2a1c" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round">
  <path d="M10 142c-1-30 16-42 42-46l23 9 23-9c26 4 43 16 42 46z" fill="#fbf4e2"/>
  <path d="M98 97c26 4 42 16 42 45h-34c4-16 2-31-8-45z" fill="#e6d9ba" stroke="none"/>
  <path d="M49 98l62 44H82L39 103z" fill="#b93d2a"/><path d="M45 100l57 42M52 98l62 44" stroke="#f0c98a" strokeWidth="1.3"/>
  <path d="M75 106v36" strokeWidth="1.2"/><g fill="#e2b044" strokeWidth="1">{[114, 124, 134].map(y => <circle key={y} cx="80" cy={y} r="2.2"/>)}</g>
  <g fill="#e2b044"><path d="M8 124c-2-13 8-24 25-26 4 3 5 7 4 11-10 1-17 6-19 15z"/><path d="M142 124c2-13-8-24-25-26-4 3-5 7-4 11 10 1 17 6 19 15z"/></g><path d="M9 124v9M13 123v9M17 122v8M21 117v8M141 124v9M137 123v9M133 122v8M129 117v8" stroke="#b07f22" strokeWidth="2.2"/>
  <path d="M56 86h38l3 13-22 11-22-11z" fill="#b93d2a"/><path d="M57 92l18 9 18-9" fill="none" stroke="#f0c53a" strokeWidth="2"/><path d="M75 101v9" strokeWidth="1.2"/>
  <path d="M46 48c0-24 11-37 29-37s29 13 29 37c0 27-11 46-29 46S46 75 46 48z" fill="#f1cfa6"/><path d="M92 20c8 6 12 16 12 28 0 12-2 22-6 30 2-20 2-40-6-58z" fill="#dcae7f" stroke="none"/>
  <path d="M46 50c-5 0-6 11 1 13M104 50c5 0 6 11-1 13" fill="#f1cfa6"/>
  <path d="M46 52c-3-9-2-18 3-24 1 8 0 14 0 22zM104 52c3-9 2-18-3-24-1 8 0 14 0 22z" fill="#fbf6ea"/>
  <path d="M63 21c7-3 17-3 24 0M65 27c6-2 14-2 20 0" fill="none" stroke="#b98558" strokeWidth="1.1"/>
  <path d="M46 50c-9 14-8 34 9 46 3-10 7-14 12-15l8-2 8 2c5 1 9 5 12 15 17-12 18-32 9-46-1 9-5 16-12 19-4-4-11-5-17-2-6-3-13-2-17 2-7-3-11-10-12-19z" fill="#fbf6ea"/>
  <path d="M49 60c0 9 3 18 8 25M52 66c2 7 5 12 9 16M46 66c1 9 5 17 10 23M101 60c0 9-3 18-8 25M98 66c-2 7-5 12-9 16M104 66c-1 9-5 17-10 23M61 70c3-1 7-1 10 1M89 70c-3-1-7-1-10 1" fill="none" stroke="#a89877" strokeWidth="1"/>
  <path d="M57 45c3-3 9-3 13-1M80 44c4-2 10-2 13 1" fill="none" stroke="#fbf6ea" strokeWidth="4"/><path d="M57 43.500c3-3 9-3 13-1M80 42.500c4-2 10-2 13 1" fill="none" strokeWidth="1.1"/>
  <path d="M59 52c2-2 7-2 9 0-2 2.5-7 2.5-9 0zM82 52c2-2 7-2 9 0-2 2.5-7 2.5-9 0z" fill="#fff" strokeWidth="1.2"/><g className="gh-eyes" fill="#3f5f74" strokeWidth=".8"><circle cx="63.5" cy="52" r="1.9"/><circle cx="86.5" cy="52" r="1.9"/></g><path d="M59 56.500c3 1.5 6 1.5 8 .5M83 57c2 1 5 1 8-.5" fill="none" stroke="#b98558" strokeWidth="1"/>
  <path d="M75 49c-1 6-4 10-4 13 1 2.5 7 2.5 8 0" fill="none"/><path d="M78 50c1 5 3 8 2 11" fill="none" stroke="#b98558" strokeWidth="1"/><path d="M69 76c4 2.5 8 2.5 12 0" fill="none"/>
  <g fill="#e2b044" strokeWidth="1.2"><path d="M112 113l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z"/><path d="M96 124h8l-1 6h-6z" fill="#3c74b8"/><circle cx="100" cy="133" r="3.5"/></g>
</svg>;
/** 站岗的卫兵。 */
export const Guard = ({ className = "" }: { className?: string }) => <svg className={"gh-guard " + className} viewBox="0 0 44 100" aria-hidden="true" stroke="#3a2a1c" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round">
  <path d="M38 8v92" stroke="#8a5630" strokeWidth="2.5"/><path d="M38 1l3 8h-6z" fill="#dfe3df"/><path d="M13 66h16v32H13z" fill="#3c4c66"/><path d="M21 68v30" strokeWidth="1"/><path d="M11 96h9v4h-9zM22 96h9v4h-9z" fill="#2b2521"/>
  <path d="M10 40c0-4 4-6 11-6s11 2 11 6l1 28H9z" fill="#fbf4e2"/><path d="M12 38l17 28M29 38L12 66" stroke="#b93d2a" strokeWidth="3"/><path d="M9 64h24v5H9z" fill="#e2b044"/><path d="M31 41c4 3 6 7 7 13M10 41c-3 6-4 14-2 21" fill="none" strokeWidth="4.5"/><path d="M31 41c4 3 6 7 7 13M10 41c-3 6-4 14-2 21" fill="none" stroke="#fbf4e2" strokeWidth="2.4"/>
  <path d="M15 22h12v8c0 4-2 6-6 6s-6-2-6-6z" fill="#f1cfa6"/><path d="M16 31c2-2 8-2 10 0" fill="none" strokeWidth="1.8"/><path d="M13 24V9c0-6 16-6 16 0v15z" fill="#3b3431"/><path d="M13 23h16" stroke="#e2b044" strokeWidth="2"/><circle cx="21" cy="14" r="3" fill="#e2b044"/></svg>;

/** 一对跳华尔兹的人，裙子用座位颜色。 */
export const Couple = ({ color, delay = 0 }: { color: string; delay?: number }) => <span className="gh-couple" style={{ animationDelay: -delay + "ms" }}><svg viewBox="0 0 48 60" stroke="#3a2a1c" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
  <circle cx="18" cy="9" r="5" fill="#f0cda2"/><path d="M13 8c0-6 10-6 10 0-3-2-7-2-10 0z" fill="#3b3431"/><path d="M12 16h12l2 15-2 25h-5l-1-20-3 20h-5l1-25z" fill="#3b3431"/><path d="M15 16l3 5 3-5" fill="#fff"/>
  <circle cx="31" cy="12" r="4.5" fill="#f5d9b8"/><path d="M26.5 11c0-6 9-7 9.5 0 2 1 2 5 0 5-1-4-5-6-9.5-5z" fill="#a5672f"/><path d="M27 18h8l1 10c7 7 9 18 10 28-9 3-18 3-25 0 1-10 2-19 6-28z" fill={color}/><path d="M24 50c7 3 15 3 21 0" fill="none" stroke="#fff6e2"/><path d="M22 19l9 2M34 20l8-6" strokeWidth="3" stroke="#3a2a1c"/></svg></span>;
