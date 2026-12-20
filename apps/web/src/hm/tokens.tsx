import React from "react";
/* ---------- 标记：照实物还原的厚木片（顶面印花、侧面木色、略带磨砂）。 ----------
 * 颜色与图案对照实物照片：水=湖蓝白色水纹，山=灰色白色岩块+小三角，树干=深红棕素面，
 * 树叶=橄榄绿浅色叶片，田野=芥末黄浅色四叶花，建筑=玫红浅色小窗。 */
export const TOP: Record<number, [string, string]> = {
  1: ["#358f98", "#216a78"], 2: ["#89828c", "#686171"], 3: ["#94583b", "#663628"],
  4: ["#91a347", "#627d2c"], 5: ["#e4a537", "#c87b18"], 6: ["#c15145", "#9d303b"],
};
export const SIDE: Record<number, [string, string]> = {
  1: ["#217889", "#103d50"], 2: ["#736977", "#3c3542"], 3: ["#824529", "#40201e"],
  4: ["#758b32", "#394618"], 5: ["#d7891c", "#864315"], 6: ["#b13f36", "#641d2a"],
};

// 所有刻印使用半径 20 的圆面坐标，随木片一起投影。
export function Motif({ c }: { c: number }) {
  switch (c) {
    case 1:
      return <g transform="rotate(-13)">
        <path d="M-13-4 Q-9-11-3-7 C4-2 4-13 12-8 C6-9 4-1-3-4 Q-9-8-13-4 M-15 3 Q-10-5-4-1 C3 4 5-8 15-2 C7-4 5 6-4 2 Q-9-1-15 3 M-11 9 Q-7 4-2 6 C4 9 6 2 12 5 C7 5 5 12-2 9 Q-7 7-11 9"/>
      </g>;
    case 2:
      return <g>
        <path d="M-16 8 Q-11 2-6-11 L1-1 6-8 16 7 Q4 6-16 8" opacity=".55"/>
        <path d="M-16 8 Q-11 2-6-11 L1-1-4-4-6-2-7-5Z M-6-11-4 3-9 7-16 8Z M-3 7 6-8 16 7 7-2 5 0 5-3 2 6Z"/>
      </g>;
    case 3:
      return <g fill="none" stroke="currentColor" strokeWidth="1.55" opacity=".83">
        <path d="M-2 3 C-8 0 -3-7 3-4 S5 7 -2 7 C-15 6 -12-12 1-11 S17 7 5 12 M9-9 5-5"/>
      </g>;
    case 4:
      return <g>{[5,79,149,217,284].map((a,i) =>
        <g key={a} transform={`rotate(${a}) scale(${i%2 ? .88 : 1})`}>
          <path d="M0-1 C-7-5-5-12 2-16 Q1-13 3-10 Q6-5 0-1" opacity=".67"/>
          <path d="M0-1 C-7-5-5-12 2-16 Q-1-10 0-1 M1-2 Q0-7 2-10 Q1-6 3-5Z"/>
        </g>)}</g>;
    case 5:
      return <g transform="rotate(23)">{[0,95,182,267].map(a =>
        <g key={a} transform={`rotate(${a})`}>
          <path d="M0-3 C-10-5-8-17-1-12 C3-19 12-8 0-3"/>
          <path fill="#e59929" opacity=".55" d="M0-3-3-10 0-6 3-10Z"/>
        </g>)}
        <circle r="1.9"/></g>;
    case 6:
      return <path fillRule="evenodd" d="M-15 0 Q-8-5-1-13 L6-7 6-10 9-10 9-5 15 0 10-1 9 10 Q1 9-10 10 L-10-1Z M-6-2-1-3-1 2-6 2Z M1-3 5-2 6 2 1 2Z M-6 4-1 3-1 8-6 8Z M1 4 6 4 6 8 1 8Z"/>;
    default: return null;
  }
}

const inks = ["","#bfdfcf","#e8dcc9","#e0aa73","#dfe4a8","#ffe3a0","#f3d5ac"];
/** 每层厚度（size=20 时的像素），木片明显有厚度，叠高一眼能看出层数。 */
export const V = 0.74;
export const LAYER = 6;
export function Stack({ stack, x, y, size = 20, drop }: { stack: number[]; x: number; y: number; size?: number; drop?: boolean }) {
  const h = LAYER * (size / 20), ry = size * V;
  return (
    <g className="hm-stack" transform={`translate(${x},${y})`}>
      <ellipse cx={size*.07} cy={h+size*.11} rx={size*1.19} ry={ry*1.21} fill="url(#hm-wood-shadow)"/>
      <ellipse className="hm-stack-base" cy={h} rx={size} ry={ry} fill="#392112" />
      {stack.map((c, i) => {
        const yy = -i * h, last = i === stack.length - 1;
        return (
          <g key={i} transform={`translate(0,${yy})`} >
            <g className={last && drop ? "hm-drop" : undefined}>
            {/* Keep the footprint fixed while the carved rim and brush strokes vary inside it. */}
            <g transform={`scale(${size/20} ${ry/20})`}>
              <path fill={`url(#hm-side-${c})`} d="M-20 0 L-19.8 8 C-19 20-10 28 0 28 S19.6 20 19.8 8 L20 0Z"/>
              <use href="#hm-edge"/>
              <path fill={`url(#hm-top-${c})`} d="M-20 0 C-20-10-12-20-1-20 Q7-20 13-15 Q20-9 20 0 C20 11 11 20 1 20 Q-8 20-14 14 Q-20 8-20 0"/>
              <use href="#hm-bevel"/>
              {last && <>
                <use href="#hm-grain" transform={`rotate(${c*8-34})`} />
                <g color="#522715" fill="currentColor" opacity=".17" transform="translate(0 -.45)">
                  <Motif c={c}/>
                </g>
                <g color={inks[c]} fill="currentColor"><Motif c={c}/></g>
              </>}
            </g>
            </g>
          </g>
        );
      })}
    </g>
  );
}
export function Defs() {
  return (
    <defs>
      <radialGradient id="hm-wood-shadow">
        <stop offset=".62" stopColor="#382212" stopOpacity=".62"/>
        <stop offset="1" stopColor="#382212" stopOpacity="0"/>
      </radialGradient>
      <g id="hm-edge">
        <path fill="#efb778" opacity=".10" d="M-17 9 Q-15 16-11 22 Q-16 19-17 9 M-9 15 L-8 24-10 22Z M3 18 4 26 3 27Z"/>
        <path fill="#472322" opacity=".18" d="M-14 11 Q-13 19-10 23 L-12 21Z M-4 17-3 27-4 26Z M8 16 10 15 8 25Z M13 13 14 12 12 23Z"/>
        <path fill="#33191b" opacity=".38" d="M-19 12 Q-14 25-2 25 Q14 26 19 12 C13 34-13 34-19 12"/>
      </g>
      <g id="hm-bevel">
        <path fill="#50242a" opacity=".19" d="M-20 0 Q-16 18 0 17 Q14 17 20-2 C21 11 11 20 1 20 Q-8 20-14 14 Q-20 8-20 0"/>
        <path fill="#edc893" opacity=".14" d="M-20 1 Q-19-18-2-20 Q8-20 14-14 Q5-19-2-17 Q-16-15-20 1"/>
      </g>
      <g id="hm-grain" fill="none" strokeWidth=".48" strokeLinecap="round">
        <path stroke="#f3d6ac" opacity=".14" d="M-12-13 Q-6-9 1-11 T13-11 M-17-5 C-5 1 4-10 17-5 M-17 4 Q-9 7 0 4 T17 3 M-11 13 Q-4 14 4 12 L13 10"/>
        <path stroke="#462218" opacity=".15" d="M-14-11 Q-6-7 1-9 T15-9 M-18-1 C-5 4 3-7 18-2 M-16 8 Q-8 10 2 7 T16 6 M-8 16 Q1 13 10 14"/>
      </g>
      {Object.entries(TOP).map(([c, [a, b]]) => (
        <radialGradient key={c} id={`hm-top-${c}`} cx="38%" cy="32%" r="80%"><stop offset="0" stopColor={a} /><stop offset="1" stopColor={b} /></radialGradient>
      ))}
      {Object.entries(SIDE).map(([c, [a, b]]) => (
        <linearGradient key={c} id={`hm-side-${c}`} x1="0" x2="1" y1="0" y2="0"><stop offset="0" stopColor={b} /><stop offset=".42" stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient>
      ))}
      <radialGradient id="hm-cell" cx="50%" cy="40%" r="75%"><stop offset="0" stopColor="#eadab5" /><stop offset="1" stopColor="#c9ae80" /></radialGradient>
    </defs>
  );
}
