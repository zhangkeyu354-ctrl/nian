/** 小立牌：从我们自己的卡牌插画里抠出的动物、自然之灵和精灵，米白边外再描一圈深色边。
 * 图片在 /assets/hm/animals/<卡号>.webp，与卡面同一只动物、同一画风。 */
import React from "react";
import { card, isSprite } from "../../../../packages/shared/src/hm/engine.ts";
import { moveOf } from "./board-life.ts";

/** 每张图的显示宽高（以 44 个版图单位为 1）。细长的动物放大一些，让每只看起来差不多重。 */
const SIZE: Record<number, [number, number]> = {
  0:[1.37,.74],1:[1.37,.92],2:[1.37,.49],3:[1.37,.77],4:[1.06,.87],5:[1.37,.77],6:[1.29,1.05],7:[1.12,1.37],8:[1.21,1.28],
  9:[.98,.95],10:[1.37,.83],11:[.98,.74],12:[1.05,1.07],13:[.98,.83],14:[1.37,.87],15:[.85,1.37],16:[1.19,.79],17:[.79,.99],
  18:[1.0,1.04],19:[1.2,1.03],20:[.79,1.18],21:[1.37,.78],22:[1.25,1.04],23:[1.0,1.34],24:[.98,1.12],25:[.63,1.37],26:[1.28,1.11],
  27:[.99,1.22],28:[1.28,.9],29:[1.3,.77],30:[1.23,.86],31:[1.37,.68],32:[1.18,.81],33:[1.24,1.04],34:[1.32,1.37],35:[1.13,1.06],
  36:[1.35,.93],37:[1.37,.83],38:[.95,1.02],39:[1.08,.93],40:[1.37,.87],41:[1.32,.83],42:[1.37,.63],100:[1.12,.77],101:[1.37,1.01],
  102:[1.17,1.04],103:[1.36,1.12],104:[1.06,.68],105:[.9,.98],106:[1.17,.98],107:[1.06,.72],108:[.92,.98],109:[1.1,.78],110:[1.0,.78],
  111:[1.03,.73],112:[1.06,.83],113:[1.2,.98],114:[1.23,.86],115:[1.14,.84],116:[1.23,1.02],117:[1.07,.97],118:[1.05,1.01],119:[1.24,.9],
};
export const animalSrc = (id: number) => `/assets/hm/animals/${id}.webp`;
export const hasAnimal = (id: number) => id in SIZE;
/** 限制在一格以内：不挡住左右邻格，也不完全遮住后排。 */
function fit(id: number, unit: number): [number, number] {
  const [w, h] = SIZE[id] ?? [1, 1];
  const k = Math.min(1, 1.2 / w, 1.05 / h);
  return [w * k * unit, h * k * unit];
}

/** 版图上的动物：脚踩在木片顶面中间偏前，(x, y) 是木片顶面中心。 */
export function AnimalPiece({ id, x, y, unit = 44, drop, cheer }: { id: number; x: number; y: number; unit?: number; drop?: boolean; cheer?: boolean }) {
  const [w, h] = fit(id, unit), s = unit / 44, spirit = card(id).spirit, sprite = isSprite(id);
  return (
    <g className={`hm-animal${spirit ? " spirit" : ""}`} transform={`translate(${x} ${y})`}>
      <title>{card(id).zh}</title>
      {(spirit || sprite) && <ellipse cy={3 * s} rx={19 * s} ry={13.5 * s} fill={sprite ? "#d9a8ff" : "#fff6c8"} opacity={sprite ? ".62" : ".5"} />}
      <ellipse cx={1.5 * s} cy={7 * s} rx={Math.min(17 * s, w * 0.42)} ry={5 * s} fill="#2a1a0e" opacity=".34" />
      <g className={drop ? "hm-animal-land" : cheer ? "hm-animal-cheer" : undefined}>
        <g className="hm-animal-body" data-move={moveOf(id)}><image href={animalSrc(id)} x={-w / 2} y={10 * s - h} width={w} height={h} /></g>
      </g>
    </g>
  );
}
/** 页面里（非版图）的动物标。 */
export function AnimalBadge({ id, className = "" }: { id: number; className?: string }) {
  return <img className={`hm-badge ${className}`} src={animalSrc(id)} alt="" loading="lazy" />;
}
/** 卡面图案上的落点记号：爪印。橙色是动物，白色是自然之灵。 */
export function PawMark({ x, y, r = 5.4, spirit }: { x: number; y: number; r?: number; spirit?: boolean }) {
  return (
    <g className="hm-paw" transform={`translate(${x} ${y}) scale(${r / 5.4})`}>
      <circle r="5.4" fill={spirit ? "#fbf6ea" : "#ff9d1e"} stroke="#55351f" strokeWidth="1" />
      <path fill={spirit ? "#6b4a86" : "#fffaf0"} d="M0-.2C1.7-.2 3 1.5 2.7 2.8 2.4 4 1 3.3 0 3.3S-2.4 4-2.7 2.8C-3 1.5-1.7-.2 0-.2Z" />
      <g fill={spirit ? "#6b4a86" : "#fffaf0"}><circle cx="-3" cy="-.5" r=".95" /><circle cx="-1.15" cy="-2.2" r="1.05" /><circle cx="1.15" cy="-2.2" r="1.05" /><circle cx="3" cy="-.5" r=".95" /></g>
    </g>
  );
}
