import { nameInitial } from "../nickname.ts";
import React from "react";

const FALLBACK_COLORS = [
  "#c45d4c",
  "#3b7fb8",
  "#3f8f5b",
  "#7f55a6",
  "#c48d32",
  "#2f8c94",
  "#b54a73",
  "#5264b8",
];

export interface WaitingPlayer {
  id: string | number;
  name: string;
  done: boolean;
  color?: string;
}

export interface WaitingBannerProps {
  players: WaitingPlayer[];
  /** 正在等待的动作，例如「提交」「准备」「出牌」「投票」 */
  verb?: string;
  className?: string;
}

/** 通用等待状态：「等待 小明、小红 提交（2/5）」，已完成的人头像打勾。 */
export function WaitingBanner({
  players,
  verb = "",
  className = "",
}: WaitingBannerProps) {
  const total = players.length;
  const doneCount = players.filter((p) => p.done).length;
  const pending = players.filter((p) => !p.done);
  const names = pending.slice(0, 3).map((p) => p.name.replace(/^🤖/, ""));
  const nameText =
    pending.length === 0
      ? "全员已完成"
      : pending.length > 3
        ? `等待 ${names.join("、")} 等 ${pending.length} 人${verb ? ` ${verb}` : ""}`
        : `等待 ${names.join("、")}${verb ? ` ${verb}` : ""}`;

  return (
    <div
      className={`feel-waiting${className ? ` ${className}` : ""}`}
      role="status"
      aria-live="polite"
    >
      <span className="feel-waiting-text">
        {nameText}
        <span className="feel-waiting-count">
          （{doneCount}/{total}）
        </span>
      </span>
      <span className="feel-waiting-avatars" aria-hidden="true">
        {players.map((p, i) => {
          const clean = p.name.replace(/^🤖/, "").trim();
          const initial = nameInitial(clean) || "?";
          const color = p.color ?? FALLBACK_COLORS[i % FALLBACK_COLORS.length];
          return (
            <span
              key={p.id}
              className={`feel-waiting-av ${p.done ? "done" : "pending"}`}
              style={{ "--av-color": color } as React.CSSProperties}
              title={`${clean} · ${p.done ? "已完成" : "等待中"}`}
            >
              {initial}
              {p.done && <span className="feel-waiting-check">✓</span>}
            </span>
          );
        })}
      </span>
    </div>
  );
}
