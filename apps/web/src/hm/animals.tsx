/** 动物标：从我们自己的卡牌插画里抠出的动物，加一圈米白边，像立在木片上的小木牌。
 * 图片在 /assets/hm/animals/<卡号>.webp，与卡面同一只动物、同一画风。 */
import React from "react";
import { card } from "../../../../packages/shared/src/hm/engine.ts";

/** 每张图的显示宽高（以 44 个版图单位为 1）。细长的动物放大一些，让每只看起来差不多重。 */
const SIZE: Record<number, [number, number]> = {
  0:[1.28,.65],1:[1.28,.83],2:[1.28,.4],3:[1.28,.68],4:[.99,.8],5:[1.28,.68],6:[1.21,.97],7:[1.03,1.28],8:[1.12,1.2],
  9:[.92,.88],10:[1.28,.74],11:[.92,.67],12:[.98,1.0],13:[.92,.77],14:[1.28,.78],15:[.76,1.28],16:[1.12,.71],17:[.73,.93],
  18:[.93,.97],19:[1.13,.95],20:[.71,1.1],21:[1.28,.69],22:[1.17,.96],23:[.91,1.25],24:[.91,1.05],25:[.54,1.28],26:[1.2,1.02],
  27:[.91,1.14],28:[1.19,.82],29:[1.22,.68],30:[1.15,.78],31:[1.28,.6],32:[1.11,.73],33:[1.16,.95],34:[1.23,1.28],35:[1.05,.98],
  36:[1.26,.84],37:[1.28,.74],38:[.89,.95],39:[1.01,.86],40:[1.28,.78],41:[1.24,.75],42:[1.28,.54],100:[1.05,.7],101:[1.28,.92],
  102:[1.1,.96],103:[1.27,1.03],104:[.99,.61],105:[.83,.92],106:[1.09,.9],107:[.99,.65],108:[.86,.92],109:[1.02,.71],
};
export const animalSrc = (id: number) => `/assets/hm/animals/${id}.webp`;
export const hasAnimal = (id: number) => id in SIZE;
/** 限制在一格以内：不挡住左右邻格，也不完全遮住后排。 */
function fit(id: number, unit: number): [number, number] {
  const [w, h] = SIZE[id] ?? [1, 1];
  const k = Math.min(1, 1.12 / w, 0.98 / h);
  return [w * k * unit, h * k * unit];
}

/** 版图上的动物：脚踩在木片顶面中间偏前，(x, y) 是木片顶面中心。 */
export function AnimalPiece({ id, x, y, unit = 44, drop, cheer }: { id: number; x: number; y: number; unit?: number; drop?: boolean; cheer?: boolean }) {
  const [w, h] = fit(id, unit), s = unit / 44, spirit = card(id).spirit;
  return (
    <g className={`hm-animal${spirit ? " spirit" : ""}`} transform={`translate(${x} ${y})`}>
      <title>{card(id).zh}</title>
      {spirit && <ellipse cy={3 * s} rx={19 * s} ry={13.5 * s} fill="#fff6c8" opacity=".5" />}
      <ellipse cx={1.5 * s} cy={7 * s} rx={Math.min(17 * s, w * 0.42)} ry={5 * s} fill="#2a1a0e" opacity=".34" />
      <g className={drop ? "hm-animal-land" : cheer ? "hm-animal-cheer" : undefined}>
        <image href={animalSrc(id)} x={-w / 2} y={10 * s - h} width={w} height={h} />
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
