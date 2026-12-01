import React from "react";
import "./cards.css";
import { KIND_NAMES } from "../../../../packages/tucano/src/index.ts";

/** 卡背在官方卡面整图里的位置 */
export const BACK = 17;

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
      <span className="tc-art" style={{ backgroundPosition: `${x * 20}% ${y * 50}%` }} />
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

