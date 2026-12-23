import React from "react";
import { ART } from "./StudioScene.tsx";
const S = { fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
const paths: Record<string, React.ReactNode> = {
  mic: <><rect x="8.5" y="2.5" width="7" height="12" rx="3.5" /><path d="M5 11.5a7 7 0 0 0 14 0M12 18.5V22M8 22h8" /></>,
  aim: <><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3" /><path d="M12 1.5V6M12 18v4.5M1.5 12H6M18 12h4.5" /></>,
  horn: <><path d="M3 10v4l3.5.6L17 20V4L6.5 9.4zM7 14.5 8.5 21h3L10 15.8" /><path d="M20 9c1.3 1.8 1.3 4.2 0 6" /></>,
  next: <path d="M4 5v14l9-7zM14 5v14l7-7z" />,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  eye: <><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  link: <path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3A4.5 4.5 0 0 0 13 4.6l-1 1M14 10a4.5 4.5 0 0 0-6.4 0l-3 3A4.5 4.5 0 0 0 11 19.4l1-1" />,
  crown: <path d="M3 18h18M4 15 3 6l5 4 4-6 4 6 5-4-1 9z" />,
  ask: <path d="M4 4h16v12h-8l-5 4.5V16H4zM9.5 8.2c.6-1.7 4.5-1.5 4.5.8 0 1.5-2 1.5-2 2.7M12 13.6v.1" />,
  swap: <path d="M4 8h14l-4-4M20 16H6l4 4" />,
};
export function Icon({ name }: { name: keyof typeof paths | string }) {
  return <svg className="xb-icon" viewBox="0 0 24 24" aria-hidden="true" {...S}>{paths[name]}</svg>;
}
export const hostSrc = (seat: number) => `${ART}host-${(seat % 10) + 1}.webp`;
export function HostPortrait({ seat }: { seat: number }) {
  return <img className="xb-host" src={hostSrc(seat)} alt="" aria-hidden="true" width="256" height="256" decoding="async" draggable={false} />;
}
/** 每位主持人的双眼和嘴在 400×400 画面里的位置 */
const FACE = [
  [192, 208, 283, 230, 222, 278], [175, 240, 260, 270, 205, 305], [175, 188, 270, 170, 232, 240], [160, 238, 260, 208, 232, 268], [185, 178, 262, 172, 212, 246],
  [198, 192, 292, 212, 228, 262], [196, 124, 276, 112, 246, 212], [185, 180, 283, 198, 230, 250], [165, 152, 280, 175, 215, 222], [175, 162, 255, 138, 236, 246],
];
const CLOTH = ["#3f6fb5", "#d2688c", "#4d8a5b", "#c25a37", "#5a5fae", "#c77b2b", "#3e8b8b", "#7a55a8", "#c9a227", "#b14a4a"];
/** 闭眼时戴的眼罩 */
export function SleepMask({ seat }: { seat: number }) {
  const f = FACE[seat % 10], w = Math.hypot(f[2] - f[0], f[3] - f[1]) + 92, a = (Math.atan2(f[3] - f[1], f[2] - f[0]) * 180) / Math.PI, e = (w - 92) / 2;
  return (
    <svg className="xb-mask" viewBox="0 0 400 400" aria-hidden="true">
      <g transform={`translate(${(f[0] + f[2]) / 2} ${(f[1] + f[3]) / 2}) rotate(${a})`} stroke="#17141c" strokeWidth="6" strokeLinejoin="round" strokeLinecap="round">
        <path d={`M${-w / 2} -8Q${-w / 2 - 4} -38 ${-e} -38Q0 -40 ${e} -38Q${w / 2 + 4} -38 ${w / 2} -8Q${w / 2 - 4} 36 ${e} 36Q14 36 0 16Q-14 36 ${-e} 36Q${-w / 2 + 4} 36 ${-w / 2} -8Z`} fill={CLOTH[seat % 10]} />
        <path d={`M${-w / 2 + 14} -14Q${-w / 2 + 16} -27 ${-e} -28L${e} -28`} fill="none" stroke="#fff" strokeOpacity=".35" strokeWidth="5" />
        {[-e, e].map((x) => <path key={x} d={`M${x - 20} 0q20 20 40 0M${x - 12} 9l-5 9M${x} 12v10M${x + 12} 9l5 9`} fill="none" />)}
      </g>
    </svg>
  );
}
/** 被喊「你在放屁！」之后贴住嘴的胶布 */
export function MouthTape({ seat }: { seat: number }) {
  const f = FACE[seat % 10];
  return (
    <svg className="xb-tape" viewBox="0 0 400 400" aria-hidden="true">
      <g transform={`translate(${f[4]} ${f[5]})`} fill="#e9dfc6" stroke="#17141c" strokeWidth="5" strokeLinejoin="round">
        <path d="M-64 -22l8 -8 120 30-6 9 6 9-8 8L-64 -4l6-8z" /><path d="M-60 18l-6-8 6-8 116-34 10 7-5 9 6 8L-52 26z" />
      </g>
    </svg>
  );
}
export function CutePoop() {
  return (
    <svg viewBox="0 0 72 72" className="xb-cute-poop" aria-hidden="true">
      <path d="M38 5q10 16-6 20 24-8 24 12 18 7 9 21-3 8-27 8H17q-17-2-11-16 2-6 13-8-8-13 8-19 14-5 11-18" fill="#B87851" stroke="#2a1c1a" strokeWidth="3.5" strokeLinejoin="round" />
      <path d="M20 42q17 5 34-2M16 55q23 6 44 0" stroke="#8A5039" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M30 24q8-3 9-9M23 34q-3 2-2 5" stroke="#e0a67c" strokeWidth="3" fill="none" strokeLinecap="round" />
      <ellipse cx="28" cy="44" rx="4.5" ry="6.5" fill="white" /><ellipse cx="46" cy="44" rx="4.5" ry="6.5" fill="white" />
      <circle cx="29" cy="45" r="2.3" fill="#242436" /><circle cx="45" cy="45" r="2.3" fill="#242436" />
      <path d="M30 55q8 8 15-1" stroke="#2a1c1a" strokeWidth="3" fill="none" strokeLinecap="round" />
    </svg>
  );
}
