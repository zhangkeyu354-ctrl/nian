import React from "react";
/* ---------- 标记：照实物还原的厚木片（顶面印花、侧面木色、略带磨砂）。 ----------
 * 颜色与图案对照实物照片：水=湖蓝白色水纹，山=灰色白色岩块+小三角，树干=深红棕素面，
 * 树叶=橄榄绿浅色叶片，田野=芥末黄浅色四叶花，建筑=玫红浅色小窗。 */
export const TOP: Record<number, [string, string]> = {
  1: ["#2f9bb4", "#1c7690"], 2: ["#9a9ca3", "#7b7d85"], 3: ["#86503d", "#6a3a2b"],
  4: ["#9cb041", "#7e912c"], 5: ["#f1c133", "#dca21c"], 6: ["#d23f6b", "#ae2b55"],
};
export const SIDE: Record<number, [string, string]> = {
  1: ["#176579", "#0f4a5a"], 2: ["#686a71", "#4f5157"], 3: ["#5a3024", "#43231a"],
  4: ["#687a22", "#4e5c18"], 5: ["#b88412", "#93670c"], 6: ["#8f2045", "#701733"],
};
function Motif({ c, s }: { c: number; s: number }) {
  const k = s / 20, ink = SIDE[c][0];
  switch (c) {
    case 1: return (
      <g stroke={ink} strokeWidth={1.2 * k} fill="none" strokeLinecap="round">
        <path d={`M${-12 * k} ${-6 * k}c${4 * k} ${-4 * k} ${7 * k} ${4 * k} ${11 * k} 0s${7 * k} ${4 * k} ${11 * k} 0`} />
        <path d={`M${-14 * k} ${0}c${4 * k} ${-4 * k} ${7 * k} ${4 * k} ${11 * k} 0s${7 * k} ${4 * k} ${11 * k} 0s${5 * k} ${3 * k} ${6 * k} ${1 * k}`} />
        <path d={`M${-10 * k} ${6 * k}c${4 * k} ${-4 * k} ${7 * k} ${4 * k} ${11 * k} 0s${6 * k} ${3 * k} ${9 * k} ${0}`} />
      </g>);
    case 2: return (
      <g fill={ink}>
        <path d={`M${-7 * k} ${-5 * k}l${6 * k} ${-3 * k}l${5 * k} ${2 * k}l${4 * k} ${-1 * k}l${2 * k} ${5 * k}l${-4 * k} ${4 * k}l${-6 * k} ${1 * k}l${-5 * k} ${-3 * k}z`} />
        <path d={`M${-13 * k} ${2 * k}l${3 * k} ${-4 * k}l${1 * k} ${4 * k}z`} /><path d={`M${10 * k} ${6 * k}l${3 * k} ${-3 * k}l${1 * k} ${4 * k}z`} />
        <path d={`M${-4 * k} ${8 * k}l${2 * k} ${-3 * k}l${2 * k} ${3 * k}z`} />
      </g>);
    case 3: return <ellipse rx={13 * k} ry={13 * k} fill="none" stroke={ink} strokeOpacity=".35" strokeWidth={1 * k} />;
    case 4: {
      const leaf = (x: number, y: number, r: number, sz: number) =>
        <path key={`${x},${y}`} transform={`translate(${x * k},${y * k}) rotate(${r}) scale(${sz * k})`} d="M0 -5C3 -3 3 3 0 5C-3 3 -3 -3 0 -5Z" />;
      return <g fill={ink}>{leaf(0, 0, 0, 1.5)}{leaf(-8, -5, -40, 1)}{leaf(8, -5, 40, 1)}{leaf(-8, 6, 40, .9)}{leaf(8, 6, -40, .9)}</g>;
    }
    case 5: {
      const clover = (x: number, y: number, sz: number) => (
        <g key={`${x},${y}`} transform={`translate(${x * k},${y * k}) scale(${sz * k})`}>
          {[0, 90, 180, 270].map(a => <circle key={a} cx={Math.cos(a * Math.PI / 180) * 2.4} cy={Math.sin(a * Math.PI / 180) * 2.4} r={2.4} />)}
        </g>);
      return <g fill={ink}>{clover(-4, -3, 1.3)}{clover(7, 2, 1)}{clover(-7, 7, .8)}{clover(5, -9, .7)}</g>;
    }
    case 6: return (
      <g fill={ink}>
        <rect x={-6 * k} y={-8 * k} width={7 * k} height={8 * k} rx={1 * k} />
        <rect x={4 * k} y={-3 * k} width={4 * k} height={2.5 * k} rx={.6 * k} /><rect x={-10 * k} y={4 * k} width={4 * k} height={2.5 * k} rx={.6 * k} />
        <rect x={2 * k} y={6 * k} width={3 * k} height={2 * k} rx={.6 * k} />
      </g>);
  }
  return null;
}
/** 每层厚度（size=20 时的像素），木片明显有厚度，叠高一眼能看出层数。 */
export const V = 0.74;
export const LAYER = 6;
export function Stack({ stack, x, y, size = 20, drop }: { stack: number[]; x: number; y: number; size?: number; drop?: boolean }) {
  const h = LAYER * (size / 20), ry = size * V;
  return (
    <g className="hm-stack" transform={`translate(${x},${y})`}>
      <ellipse className="hm-stack-base" cy={h} rx={size} ry={ry} fill="#1d1b18" opacity={0.28} />
      {stack.map((c, i) => {
        const yy = -i * h, last = i === stack.length - 1;
        return (
          <g key={i} transform={`translate(0,${yy})`} >
            <g className={last && drop ? "hm-drop" : undefined}>
            <path d={`M${-size} 0 v${h} a${size} ${ry} 0 0 0 ${size * 2} 0 v${-h}`} fill={`url(#hm-side-${c})`} />
            {[-0.72, -0.38, 0.6].map(f => (
              <path key={f} d={`M${size*f} ${ry*Math.sqrt(1-f*f)} v${h}`} stroke="#432617" strokeOpacity=".11" strokeWidth=".65" />
            ))}
            <path d={`M${-size} ${h - 0.6} a${size} ${ry} 0 0 0 ${size * 2} 0`} fill="none" stroke="#000" strokeOpacity=".32" strokeWidth="1" />
            <ellipse rx={size} ry={ry} fill={`url(#hm-top-${c})`} />
            {last && <g transform={`scale(1,${ry / size})`} opacity=".82" style={{filter:"drop-shadow(0 .5px 0 #fff6)"}}><Motif c={c} s={size} /></g>}
            <path d={`M${-size} 0 A${size} ${ry} 0 0 0 ${size} 0`} fill="none" stroke="#492a16" strokeOpacity=".28" strokeWidth="1"/>
            <ellipse rx={size - 0.6} ry={ry - 0.6} fill="none" stroke="#fff" strokeOpacity=".22" strokeWidth="1" />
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
      {Object.entries(TOP).map(([c, [a, b]]) => (
        <radialGradient key={c} id={`hm-top-${c}`} cx="38%" cy="32%" r="80%"><stop offset="0" stopColor={a} /><stop offset="1" stopColor={b} /></radialGradient>
      ))}
      {Object.entries(SIDE).map(([c, [a, b]]) => (
        <linearGradient key={c} id={`hm-side-${c}`} x1="0" x2="1" y1="0" y2="0"><stop offset="0" stopColor={b} /><stop offset=".35" stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient>
      ))}
      <radialGradient id="hm-cell" cx="50%" cy="40%" r="75%"><stop offset="0" stopColor="#f3ead6" /><stop offset="1" stopColor="#dccfb1" /></radialGradient>
    </defs>
  );
}
