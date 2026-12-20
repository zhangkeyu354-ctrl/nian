/** 卡牌：仿实体卡版式——上方插画区（有授权插画时显示 /assets/hm/cards/<id>.webp，否则用自绘风景渐变），
 * 下方栖息地图示，右侧竖排分数阶梯。不使用原版美术。 */
import React, { useState } from "react";
import { HM_CARDS } from "../../../../packages/shared/src/hm/engine.ts";
import { Stack, Defs, TOP } from "./tokens.tsx";

const hexPts = (x: number, y: number, s: number) =>
  Array.from({ length: 6 }, (_, i) => { const a = (Math.PI / 3) * i; return `${(x + s * Math.cos(a)).toFixed(1)},${(y + s * Math.sin(a)).toFixed(1)}`; }).join(" ");

/** 方块放在哪种颜色上：决定卡边色带（实体卡同样有色带提示）。 */
export function cubeColor(id: number): number {
  const cell = HM_CARDS[id].pattern.find(([q, r]) => q === 0 && r === 0)!;
  const st = cell[2];
  return st.at(-1) === 6 ? 6 : st.at(-1)!;
}
export const SPIRIT_TEXT: Record<string, string> = {
  "Lion Spirit": "每组田野：1–2 格 2 分，3 格以上 10 分", "Butterfly Spirit": "每组田野（含单格）5 分", "Deer Spirit": "高 2、高 3 的树每棵 4 分",
  "Owl Spirit": "高 1、2 的树每棵 3 分，高 3 的 1 分", "Raven Spirit": "每组相连建筑（含单个）4 分", "Stork Spirit": "每组 2 个以上相连建筑 6 分",
  "Ram Spirit": "高 2、高 3 的山每座 4 分", "Marmot Spirit": "高 1、2 的山每座 3 分，高 3 的 1 分", "Dragonfly Spirit": "每组 2 格以上相连的水 7 分", "Turtle Spirit": "每格水 2 分",
};

export function Pattern({ id, size = 9 }: { id: number; size?: number }) {
  const c = HM_CARDS[id], k = size / 9;
  const pts = c.pattern.map(([q, r, st]) => ({ x: q * 0.75 * 26 * k, y: (r + q / 2) * 22.5 * k, st, cube: q === 0 && r === 0 }));
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y), pad = 15 * k;
  const minx = Math.min(...xs) - pad, miny = Math.min(...ys) - pad - 8 * k, w = Math.max(...xs) - minx + pad, h = Math.max(...ys) - miny + pad;
  return (
    <svg viewBox={`${minx} ${miny} ${w} ${h}`} className="hm-pattern" aria-label="栖息地图案"><Defs />
      {[...pts].sort((a, b) => a.y - b.y).map((p, i) => (
        <g key={i}>
          <polygon points={hexPts(p.x, p.y, 12.5 * k)} fill="#f4efe2" fillOpacity=".92" stroke="#fff" strokeOpacity=".6" strokeWidth={k} />
          <Stack stack={p.st[0] === 0 ? [3, 6] : p.st} x={p.x} y={p.y + 3 * k} size={size} />
          {p.cube && <rect x={p.x - 4.5 * k} y={p.y - 8 * k - (p.st.length - 1) * 3.6 * k} width={9 * k} height={9 * k} rx={1.8 * k} fill="#f0a325" stroke="#8a4a00" strokeWidth={0.7 * k} />}
        </g>
      ))}
    </svg>
  );
}

/** 插画区：有授权/临摹插画时显示图片；否则按方块颜色画一幅简化风景（远山、近坡、天光），不留空白。 */
const SCENE: Record<number, [string, string, string, string]> = {
  1: ["#cfe9ee", "#7fbfd0", "#3f8ea8", "#24607a"], 2: ["#e6e6ea", "#b3b6c0", "#7f838f", "#555965"], 3: ["#f2dcc8", "#c99a7a", "#8f5a43", "#5e3527"],
  4: ["#eef2c8", "#b8cc6e", "#7a9a36", "#4c6a22"], 5: ["#fff2c4", "#f4cf63", "#d99a2b", "#a86b1b"], 6: ["#f8dbe0", "#e79aa9", "#c45672", "#8e2f4c"],
};
function Scene({ id }: { id: number }) {
  const [art, setArt] = useState(true);
  const c = HM_CARDS[id], [sky, far, mid, near] = SCENE[cubeColor(id)];
  return (
    <span className="hm-art" aria-hidden="true">
      <svg viewBox="0 0 60 90" preserveAspectRatio="xMidYMid slice">
        <defs><linearGradient id={`hm-sky-${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={sky} /><stop offset="1" stopColor={far} /></linearGradient></defs>
        <rect width="60" height="90" fill={`url(#hm-sky-${id})`} />
        <circle cx={44 - (id % 5) * 6} cy={16 + (id % 3) * 3} r="7" fill="#fff" opacity=".45" />
        <path d={`M0 ${44 + (id % 4) * 2} Q15 ${34 + (id % 3) * 3} 30 ${42} T60 ${38 + (id % 5)} V90 H0Z`} fill={far} opacity=".9" />
        <path d={`M0 58 Q${18 + (id % 4) * 3} 46 34 56 T60 52 V90 H0Z`} fill={mid} />
        <path d={`M0 70 Q22 62 40 70 T60 68 V90 H0Z`} fill={near} />
        {c.spirit && <g fill="#fff" opacity=".6">{[8, 22, 47, 52, 15].map((x, i) => <circle key={i} cx={x} cy={10 + i * 7} r=".9" />)}</g>}
      </svg>
      {art && <img src={`/assets/hm/cards/${id}.webp`} alt="" loading="lazy" onError={() => setArt(false)} />}
    </span>
  );
}

export function Card({ id, placed = 0, onClick, active, mini, hint, lit, label }: {
  id: number; placed?: number; onClick?: () => void; active?: boolean; mini?: boolean; hint?: string; lit?: boolean; label?: string;
}) {
  const c = HM_CARDS[id], band = TOP[cubeColor(id)];
  return (
    <button className={`hm-card${c.spirit ? " spirit" : ""}${active ? " active" : ""}${mini ? " mini" : ""}${lit ? " lit" : ""}`}
      onClick={onClick} disabled={!onClick} data-card={id} aria-label={label ?? `${c.zh}${c.spirit ? "（自然之灵）" : ""}`}
      style={{ ["--band" as string]: band[1], ["--band2" as string]: band[0] }}>
      <Scene id={id} />
      <span className="hm-strip">
        {c.spirit ? <span className="hm-strip-spirit">灵</span> : [...c.points].reverse().map((v, ri) => {
          const i = c.points.length - 1 - ri;
          return <span key={i} className={i < placed - 1 ? "past" : i === placed - 1 ? "now" : ""}>{v}</span>;
        })}
      </span>
      <span className="hm-card-name">{c.zh}</span>
      <span className="hm-card-pat"><Pattern id={id} /></span>
      {c.spirit && !mini && <span className="hm-card-rule">{SPIRIT_TEXT[c.en]}</span>}
      {hint && <span className="hm-card-hint">{hint}</span>}
    </button>
  );
}
