/** 累计总分的框：底色按离目标还差多少往右涨，领先的人是金色。普通版和复仇版共用。 */
import React from "react";
import { RollingNumber } from "../feel/index.ts";

export function Total({ scores, seat, target, format, mine }: { scores: number[]; seat: number; target: number; format?: (n: number) => string; mine?: boolean }) {
  const score = scores[seat], lead = score > 0 && score === Math.max(...scores);
  const full = Math.max(0, Math.min(1, score / target));
  return (
    <span className={"fl-total" + (lead ? " lead" : "") + (mine ? " mine" : "")} style={{ "--full": full } as React.CSSProperties} data-testid={"total-" + seat} aria-label={`总分 ${score}，目标 ${target}${lead ? "，领先" : ""}`}>
      <em>总分</em><b><RollingNumber value={score} format={format} /></b>
    </span>
  );
}
