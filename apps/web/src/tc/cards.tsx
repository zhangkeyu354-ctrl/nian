import React from "react";
import "./cards.css";
import { KIND_NAMES } from "../../../../packages/tucano/src/index.ts";

/** 卡背在官方卡面整图里的位置 */
export const BACK = 17;


/** 卡牌顶部计分格（原图坐标，144×271）：[左, 上, 分数]。网页自己画清晰的白格和数字，盖在原图模糊的格子上 */
const SCORE_BOXES: Record<number, [number, number, number][]> = {
  0: [[42, 32, 1], [66, 32, 2], [90, 32, 3], [42, 71, 5], [66, 70, 8], [90, 70, 13]],
  3: [[44, 32, 1], [67, 32, 3], [91, 32, 6], [44, 70, 10], [67, 69, 15]],
  4: [[42, 32, 8], [66, 32, 6], [89, 31, 4], [42, 69, 2], [66, 69, 0], [89, 69, -2]],
  5: [[30, 31, -2], [54, 31, 0], [78, 32, 9], [101, 31, 16]],
  6: [[54, 32, -2], [77, 32, -8]],
  7: [[54, 32, 5], [77, 32, 12]],
  8: [[31, 32, 4], [54, 32, 8], [78, 32, 12], [101, 32, 0]],
  9: [[31, 32, 1], [54, 32, 1], [78, 32, 9], [101, 32, 20]],
  10: [[42, 32, 0], [66, 32, -2], [89, 32, -4]],
  12: [[42, 31, 3], [65, 31, 6], [89, 31, 9], [42, 69, 12], [66, 69, 15]],
};
const SCORE_INK: Record<number, string> = {"0": "#1a222d", "3": "#7a8c54", "4": "#463c30", "5": "#52465a", "6": "#2c6b4f", "7": "#662e25", "8": "#cc8a53", "9": "#bc6947", "10": "#917330", "12": "#672333"};

/** 多数水果顶部的「低分 / ◢ 高分 /」条：[低, 高, 底色, 字色] */
const MAJOR_BAR: Record<number, [number, number, string, string]> = {
  1: [1, 3, "#e1d9c2", "#4e4a19"],
  2: [0, 2, "#ffedad", "#8a7020"],
  11: [-1, 1, "#f3b3a2", "#921c1b"],
};

function ScoreBoxes({ kind }: { kind: number }) {
  const bar = MAJOR_BAR[kind];
  if (bar)
    return (
      <span className="tc-sbar" style={{ background: bar[2], color: bar[3] }}>
        <b>{bar[0]}/</b>
        <i />
        <svg viewBox="0 0 20 12" aria-hidden="true">
          <path d="M0 12 L20 0 L20 12 Z" fill="currentColor" />
        </svg>
        <b>{bar[1]}/</b>
        <i />
      </span>
    );
  const boxes = SCORE_BOXES[kind];
  if (!boxes) return null;
  return (
    <>
      {boxes.map(([x, y, n], i) => (
        <span key={i} className="tc-sbox" style={{ left: ((x - 0.5) / 144) * 100 + "%", top: ((y - 0.5) / 271) * 100 + "%", color: SCORE_INK[kind] }}>
          {n}
        </span>
      ))}
    </>
  );
}

/** 一张牌：官方卡面整图里裁出对应的位置；外面套一圈白边，像实体卡 */
export function Card({
  kind,
  className = "",
  onClick,
  title,
  ...rest
}: { kind: number; className?: string; onClick?: () => void; title?: string } & Record<string, unknown>) {
  const x = kind % 6,
    y = Math.floor(kind / 6);
  const El = onClick ? "button" : "span";
  return (
    <El
      {...(onClick ? { type: "button" as const, onClick } : {})}
      className={"tc-card " + className}
      aria-label={title ?? (kind === BACK ? "背面" : KIND_NAMES[kind])}
      {...rest}
    >
      <span className="tc-art" style={{ backgroundPosition: `${x * 20}% ${y * 50}%` }}>
        <ScoreBoxes kind={kind} />
      </span>
    </El>
  );
}

/** 大厅卡带封面：官方卡面摆成扇形 */
export function TucanoCover() {
  return (
    <div className="tc-cover" aria-hidden="true">
      <div className="tc-cover-fan">
        {[7, 9, 15, 0, 12].map((k, i) => (
          <Card key={k} kind={k} style={{ ["--i" as string]: i - 2 }} />
        ))}
      </div>
      <span className="tc-cover-word">TUCANO</span>
    </div>
  );
}

