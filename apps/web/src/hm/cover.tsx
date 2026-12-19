/** 自然和弦大厅封面：用本站自绘的 2.5D 木片拼出一小片风景（河流、山、树林、村庄、田野），不使用原版美术。 */
import React from "react";
import { Stack, Defs } from "./tokens.tsx";

const R = 26, H = Math.sqrt(3) * R;
const hex = (x: number, y: number, s = R - 1.5) =>
  Array.from({ length: 6 }, (_, i) => { const a = (Math.PI / 3) * i; return `${(x + s * Math.cos(a)).toFixed(1)},${(y + s * Math.sin(a)).toFixed(1)}`; }).join(" ");
// [列, 行, 叠放]
const LAND: [number, number, number[]][] = [
  [0, 0, [1]], [0, 1, [1]], [1, 0, [5]], [1, 1, [1]], [2, 0, [2, 2, 2]], [2, 1, [1]], [3, 0, [2, 2]], [3, 1, [3, 3, 4]], [4, 0, [3, 4]], [4, 1, [1]],
  [0, 2, [5]], [1, 2, [5]], [2, 2, [3, 6]], [3, 2, [3, 3, 4]], [4, 2, [1]], [5, 0, [2]], [5, 1, [3, 4]], [5, 2, [1]], [6, 0, [5]], [6, 1, [2, 6]], [6, 2, [3, 4]],
];
export function HarmoniesCover({ wide = false }: { wide?: boolean }) {
  const w = wide ? 560 : 400, h = wide ? 315 : 300, ox = wide ? 150 : 70, oy = wide ? 70 : 74;
  const cells = LAND.map(([q, r, st]) => ({ x: ox + q * R * 1.5, y: oy + H * (r + (q % 2) / 2), st }));
  return (
    <svg viewBox={`0 0 ${w} ${h}`} aria-hidden="true" style={{ width: "100%", height: "100%", display: "block" }} preserveAspectRatio="xMidYMid slice">
      <Defs />
      <defs>
        <linearGradient id="hmc-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fdf4d6" /><stop offset=".55" stopColor="#f1e2b2" /><stop offset="1" stopColor="#d9c387" /></linearGradient>
        <radialGradient id="hmc-sun" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#fff6c8" /><stop offset="1" stopColor="#fff6c800" /></radialGradient>
        <radialGradient id="hmc-cell" cx="50%" cy="40%" r="70%"><stop offset="0" stopColor="#f6efd6" /><stop offset="1" stopColor="#e2d4a8" /></radialGradient>
      </defs>
      <rect width={w} height={h} fill="url(#hmc-sky)" />
      <circle cx={w * 0.82} cy={h * 0.2} r={h * 0.32} fill="url(#hmc-sun)" />
      <path d={`M0 ${h * 0.62} Q ${w * 0.25} ${h * 0.5} ${w * 0.5} ${h * 0.6} T ${w} ${h * 0.55} V ${h} H 0Z`} fill="#c9d88c" opacity=".45" />
      <path d={`M0 ${h * 0.78} Q ${w * 0.3} ${h * 0.68} ${w * 0.6} ${h * 0.78} T ${w} ${h * 0.72} V ${h} H 0Z`} fill="#a7c36a" opacity=".45" />
      {cells.map((c, i) => <polygon key={"h" + i} points={hex(c.x, c.y)} fill="url(#hmc-cell)" stroke="#cbb98a" strokeWidth="1.2" />)}
      {[...cells].sort((a, b) => a.y - b.y).map((c, i) => <Stack key={"s" + i} stack={c.st} x={c.x} y={c.y + 4} size={17} />)}
      <g transform={`translate(${ox + 3 * R * 1.5},${oy + H * 1.5 - 10})`}>
        <path d="M0 -12 L8 -8 L8 1 L0 5 L-8 1 L-8 -8Z" fill="#ff9b3d" /><path d="M0 -12 L8 -8 L0 -4 L-8 -8Z" fill="#ffffff66" /><path d="M0 -4 L8 -8 L8 1 L0 5Z" fill="#00000022" />
      </g>
      <text x={w / 2} y={h - (wide ? 30 : 34)} textAnchor="middle" fontSize={wide ? 40 : 38} fontWeight="900" letterSpacing="10" fill="#45602a"
        style={{ fontFamily: "'Noto Sans SC','PingFang SC','Microsoft YaHei',sans-serif", paintOrder: "stroke" }} stroke="#fdf6dc" strokeWidth="6">自然和弦</text>
    </svg>
  );
}
