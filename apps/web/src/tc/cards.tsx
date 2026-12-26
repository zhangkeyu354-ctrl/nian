import React from "react";
import "./cards.css";
import { KIND_NAMES } from "../../../../packages/tucano/src/index.ts";

/** 卡背在官方卡面整图里的位置 */
export const BACK = 17;


/**
 * 卡牌顶部的计分表：集到第 1、2、3… 张时这一组值几分。原图里的格子又小又糊（玩家 2026-12-26 反馈数字看不清），
 * 网页在同一个位置盖一块白底大字的表，[几列, 分数…, 字色]。
 */
export const SCORES: Record<number, { cols: 2 | 3; pts: number[]; ink: string }> = {
  0: { cols: 3, pts: [1, 2, 3, 5, 8, 13], ink: "#1a222d" },
  3: { cols: 3, pts: [1, 3, 6, 10, 15], ink: "#4d6126" },
  4: { cols: 3, pts: [8, 6, 4, 2, 0, -2], ink: "#463c30" },
  5: { cols: 2, pts: [-2, 0, 9, 16], ink: "#52305f" },
  6: { cols: 2, pts: [-2, -8], ink: "#1f5a3e" },
  7: { cols: 2, pts: [5, 12], ink: "#7d2519" },
  8: { cols: 2, pts: [4, 8, 12, 0], ink: "#8f4a0c" },
  9: { cols: 2, pts: [1, 1, 9, 20], ink: "#96380f" },
  10: { cols: 3, pts: [0, -2, -4], ink: "#6e5210" },
  12: { cols: 3, pts: [3, 6, 9, 12, 15], ink: "#672333" },
};

/** 多数水果：[不是最多时每张几分, 独占最多时每张几分, 字色] */
export const MAJOR_BAR: Record<number, [number, number, string]> = {
  1: [1, 3, "#4e4a19"],
  2: [0, 2, "#6e5210"],
  11: [-1, 1, "#921c1b"],
};

function ScoreBoxes({ kind }: { kind: number }) {
  const bar = MAJOR_BAR[kind];
  if (bar)
    return (
      <span className="tc-sbar" style={{ color: bar[2] }}>
        <b>{bar[0]}</b>
        <i>/张</i>
        <svg viewBox="0 0 20 12" aria-hidden="true">
          <path d="M0 12 L20 0 L20 12 Z" fill="currentColor" />
        </svg>
        <b>{bar[1]}</b>
        <i>/张</i>
      </span>
    );
  const sc = SCORES[kind];
  if (!sc) return null;
  return (
    <span className={`tc-stab c${sc.cols}${sc.pts.length > sc.cols ? " two" : ""}`} style={{ color: sc.ink }}>
      {sc.pts.map((n, i) => (
        <b key={i}>{n}</b>
      ))}
    </span>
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

