import React from "react";
import "../fv/title-font.css"; // 牌背的招牌字和复仇版共用
import "./cards.css";
import { cardName, isAction, isModifier, isNumber, numValue, type Card } from "../../../../packages/flip7/src/index.ts";

/** 每个数字一种颜色（原版每个数字也是不同颜色的复古粗体字） */
export const NUM_COLOR = [
  "#6b6b6b", // 0
  "#8a6a4a", // 1
  "#c99a2e", // 2
  "#e07a2c", // 3
  "#d6493a", // 4
  "#c23a6b", // 5
  "#8d4cb0", // 6
  "#4f5fc4", // 7
  "#2f86c8", // 8
  "#1f9aa0", // 9
  "#3c9a52", // 10
  "#7a9a2a", // 11
  "#b0702a", // 12
];

export type Size = "xs" | "sm" | "md" | "lg";

function ActionArt({ card }: { card: Card }) {
  if (card === "freeze")
    return (
      <svg viewBox="0 0 40 40" className="fl-art" aria-hidden="true">
        <g stroke="currentColor" strokeWidth="3" strokeLinecap="round" fill="none">
          {[0, 60, 120].map((r) => (
            <g key={r} transform={`rotate(${r} 20 20)`}>
              <path d="M20 4v32" />
              <path d="M14 8l6 5 6-5M14 32l6-5 6 5" />
            </g>
          ))}
        </g>
      </svg>
    );
  if (card === "flip3")
    return (
      <svg viewBox="0 0 40 40" className="fl-art" aria-hidden="true">
        {[0, 1, 2].map((k) => (
          <rect key={k} x={7 + k * 6} y={6 + k * 4} width="16" height="22" rx="3" fill={k === 2 ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2.6" transform={`rotate(${(k - 1) * 10} 20 22)`} />
        ))}
      </svg>
    );
  return (
    <svg viewBox="0 0 40 40" className="fl-art" aria-hidden="true">
      <path d="M20 33s-12-7.5-12-16a7 7 0 0 1 12-4.8A7 7 0 0 1 32 17c0 8.5-12 16-12 16z" fill="currentColor" />
      <path d="M15 18h10M20 13v10" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/** 一张牌（正面）。xs 用于对手行里的小牌，只显示数字 */
export function CardFace({ card, size = "md", glow, dim, className = "", tid }: { card: Card; size?: Size; glow?: boolean; dim?: boolean; className?: string; /** 牌桌上用来跟踪同一张牌 */ tid?: string }) {
  const kind = isNumber(card) ? "num" : isModifier(card) ? "mod" : "act";
  const color = isNumber(card) ? NUM_COLOR[numValue(card)] : undefined;
  return (
    <span
      className={`fl-card ${size} k-${kind} c-${card}${glow ? " glow" : ""}${dim ? " dim" : ""} ${className}`}
      style={color ? ({ "--n": color } as React.CSSProperties) : undefined}
      data-tid={tid}
      aria-label={isAction(card) ? cardName(card) : "牌 " + cardName(card)}
    >
      {kind === "num" && (
        <>
          {size !== "xs" && <i className="fl-corner tl">{numValue(card)}</i>}
          <b className="fl-num">{numValue(card)}</b>
          {size !== "xs" && <i className="fl-corner br">{numValue(card)}</i>}
        </>
      )}
      {kind === "mod" && <b className="fl-mod">{card === "x2" ? "×2" : cardName(card)}</b>}
      {kind === "act" && (
        <>
          <ActionArt card={card} />
          {size !== "xs" && <small className="fl-act-name">{cardName(card)}</small>}
        </>
      )}
    </span>
  );
}

export function CardBack({ size = "md", className = "", style }: { size?: Size; className?: string; style?: React.CSSProperties }) {
  return (
    <span className={`fl-card back ${size} ${className}`} style={style} aria-hidden="true">
      <span className="fl-back-burst" />
      <span className="fl-back-band"><i>FLIP</i><b>7</b></span>
    </span>
  );
}

/** 大厅卡带封面：一把扇形展开的数字牌 + 标题 */
export function Flip7Cover() {
  const fan: Card[] = ["n3", "n7", "n12", "n5", "n9"];
  return (
    <div className="fl-cover" aria-hidden="true">
      <span className="fl-cover-sun" />
      <div className="fl-cover-fan">
        {fan.map((c, i) => (
          <span key={c} style={{ "--i": i - 2 } as React.CSSProperties}>
            <CardFace card={c} size="md" />
          </span>
        ))}
      </div>
      <b className="fl-cover-title">
        FLIP <em>7</em>
      </b>
    </div>
  );
}
