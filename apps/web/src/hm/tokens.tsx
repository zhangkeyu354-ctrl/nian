import React from "react";
/* ---------- 标记：有厚度的木片，顶面插画 ---------- */
export const TOP: Record<number, [string, string]> = { 1: ["#7cc6dd", "#3f8fb3"], 2: ["#b9b6b0", "#8a8680"], 3: ["#a9774d", "#7c5232"], 4: ["#9ccd5a", "#5f9a37"], 5: ["#f4cf58", "#d9a72a"], 6: ["#e46a52", "#b4402f"] };
export const SIDE: Record<number, string> = { 1: "#2f6e8c", 2: "#6c6863", 3: "#5e3c22", 4: "#44752a", 5: "#a77d16", 6: "#8a2e22" };
function Motif({ c, s }: { c: number; s: number }) {
  const k = s / 20;
  switch (c) {
    case 1: return <g stroke="#e9f8ff" strokeWidth={1.6 * k} fill="none" strokeLinecap="round" opacity=".85"><path d={`M${-9 * k} ${-2 * k}q${3 * k} ${-3 * k} ${6 * k} 0t${6 * k} 0t${6 * k} 0`} /><path d={`M${-6 * k} ${3 * k}q${3 * k} ${-3 * k} ${6 * k} 0t${6 * k} 0`} /></g>;
    case 2: return <g fill="#e2e0dc" opacity=".9"><path d={`M${-9 * k} ${4 * k}L${-2 * k} ${-6 * k}L${2 * k} ${-1 * k}L${5 * k} ${-4 * k}L${10 * k} ${4 * k}Z`} /><path d={`M${-2 * k} ${-6 * k}L${0} ${-2 * k}L${2 * k} ${-1 * k}Z`} fill="#fff" /></g>;
    case 3: return <g fill="none" stroke="#d6a77c" strokeWidth={1.2 * k} opacity=".8"><circle r={7 * k} /><circle r={3.5 * k} /></g>;
    case 4: return <g fill="#c7ea86" opacity=".9"><circle cx={-4 * k} cy={1 * k} r={4.5 * k} /><circle cx={3.5 * k} cy={-2 * k} r={5 * k} /><circle cx={2 * k} cy={4 * k} r={3.5 * k} /></g>;
    case 5: return <g stroke="#fff3c0" strokeWidth={1.3 * k} strokeLinecap="round" opacity=".9">{[-6, -2, 2, 6].map(x => <path key={x} d={`M${x * k} ${5 * k}L${(x + 1.5) * k} ${-5 * k}`} />)}</g>;
    case 6: return <g><path d={`M${-8 * k} ${1 * k}L0 ${-7 * k}L${8 * k} ${1 * k}Z`} fill="#f6a089" /><rect x={-5 * k} y={1 * k} width={10 * k} height={6 * k} fill="#f9e1c8" rx={1 * k} /><rect x={-1.5 * k} y={3 * k} width={3 * k} height={4 * k} fill="#9b4a35" /></g>;
  }
  return null;
}
export const LAYER = 7;
export function Stack({ stack, x, y, size = 20, drop }: { stack: number[]; x: number; y: number; size?: number; drop?: boolean }) {
  const h = LAYER * (size / 20);
  return (
    <g className="hm-stack" transform={`translate(${x},${y + (stack.length - 1) * h * 0.45})`}>
      <ellipse cx={0} cy={size * 0.42} rx={size * 1.02} ry={size * 0.5} fill="#2b2a1e" opacity={0.18 + stack.length * 0.06} />
      {stack.map((c, i) => {
        const yy = -i * h, last = i === stack.length - 1;
        return (
          <g key={i} transform={`translate(0,${yy})`} className={last && drop ? "hm-drop" : undefined}>
            <path d={`M${-size} 0 v${h * 0.55} a${size} ${size * 0.5} 0 0 0 ${size * 2} 0 v${-h * 0.55}`} fill={SIDE[c]} />
            <ellipse rx={size} ry={size * 0.5} fill={`url(#hm-top-${c})`} />
            <ellipse rx={size} ry={size * 0.5} fill="none" stroke="#fff" strokeOpacity=".28" strokeWidth="1" />
            {last && <g transform="scale(1,0.5)"><Motif c={c} s={size} /></g>}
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
        <radialGradient key={c} id={`hm-top-${c}`} cx="40%" cy="35%" r="75%"><stop offset="0" stopColor={a} /><stop offset="1" stopColor={b} /></radialGradient>
      ))}
      <radialGradient id="hm-cell" cx="50%" cy="40%" r="70%"><stop offset="0" stopColor="#f3ecd2" /><stop offset="1" stopColor="#dfd3ae" /></radialGradient>
    </defs>
  );
}
