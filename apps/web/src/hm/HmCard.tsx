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
          <polygon points={hexPts(p.x, p.y, 12.5 * k)} fill="#f3ead0" stroke="#cdbd8e" strokeWidth={k} />
          <Stack stack={p.st[0] === 0 ? [3, 6] : p.st} x={p.x} y={p.y + 3 * k} size={size} />
          {p.cube && <rect x={p.x - 4.5 * k} y={p.y - 8 * k - (p.st.length - 1) * 3.6 * k} width={9 * k} height={9 * k} rx={1.8 * k} fill="#ff9b3d" stroke="#7a4a1a" strokeWidth={0.9 * k} />}
        </g>
      ))}
    </svg>
  );
}

function Scene({ id }: { id: number }) {
  const [art, setArt] = useState(true);
  const c = HM_CARDS[id], col = TOP[cubeColor(id)];
  return (
    <span className="hm-scene" style={{ background: `linear-gradient(160deg, ${col[0]}55, ${col[1]}cc)` }}>
      {art && <img src={`/assets/hm/cards/${id}.webp`} alt="" loading="lazy" onError={() => setArt(false)} />}
      {!art && <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 30 Q20 18 40 26 T80 22 T100 26 V40 H0Z" fill="#ffffff2a" /><path d="M0 34 Q30 26 60 32 T100 30 V40 H0Z" fill="#00000014" />
        {c.spirit && <circle cx="78" cy="12" r="6" fill="#ffffff55" />}
      </svg>}
    </span>
  );
}

export function Card({ id, placed = 0, onClick, active, mini, hint, lit, label }: {
  id: number; placed?: number; onClick?: () => void; active?: boolean; mini?: boolean; hint?: string; lit?: boolean; label?: string;
}) {
  const c = HM_CARDS[id], band = TOP[cubeColor(id)][1];
  return (
    <button className={`hm-card${c.spirit ? " spirit" : ""}${active ? " active" : ""}${mini ? " mini" : ""}${lit ? " lit" : ""}`}
      onClick={onClick} disabled={!onClick} data-card={id} aria-label={label ?? `${c.zh}${c.spirit ? "（自然之灵）" : ""}`} style={{ ["--band" as string]: band }}>
      <Scene id={id} />
      <span className="hm-card-name">{c.zh}</span>
      <span className="hm-card-body">
        <Pattern id={id} />
        {!c.spirit && (
          <span className="hm-ladder" aria-label="分数阶梯">
            {[...c.points].reverse().map((v, ri) => { const i = c.points.length - 1 - ri; return (
              <span key={i} className={i < placed - 1 ? "past" : i === placed - 1 ? "now" : ""}>{v}</span>); })}
          </span>
        )}
      </span>
      {c.spirit && <span className="hm-card-rule">{SPIRIT_TEXT[c.en]}</span>}
      {hint && <span className="hm-card-hint">{hint}</span>}
    </button>
  );
}
