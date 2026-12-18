import { useState } from "react";
import type { PkmBall, PkmCard } from "../../../../packages/splendor-pokemon/src/index.ts";
import { BALLS, BALL_NAME, COLOR } from "./pkm-view.ts";

export function ballSrc(color: PkmBall): string { return "/assets/pkm/balls/ball-" + color + ".webp"; }

export function BallMark({ color }: { color: PkmBall }) {
  const src = ballSrc(color);
  const [failed, setFailed] = useState("");
  if (src !== failed) {
    return <img className="pkm-ball-icon pkm-ball-photo" src={src} width={64} height={64} alt="" draggable={false}
      data-pkm-ball={color} data-pkm-ball-origin="korean-publisher-token-photo" onError={() => setFailed(src)}/>;
  }
  return <span className="pkm-ball-icon pkm-ball-code" data-color={color} data-pkm-ball={color}
    data-pkm-ball-origin="text-label" aria-hidden="true">{color === "master" ? "大" : COLOR[color]}</span>;
}
export function Badge({ color, count, label, showLabel = false, multiplier = false }: {
  color: PkmBall; count?: number; label?: string; showLabel?: boolean; multiplier?: boolean;
}) {
  const name = label ?? BALL_NAME[color] + (count === undefined ? "" : " " + count);
  return <span className="pkm-badge" data-color={color} data-count={count} title={name} role="img" aria-label={name}>
    <BallMark color={color}/>{showLabel && <span>{BALL_NAME[color]}</span>}{count !== undefined && <b>{multiplier ? "×" : ""}{count}</b>}
  </span>;
}
export function BallList({ balls, none = "无", showLabel = false }: { balls: Partial<Record<PkmBall, number>>; none?: string; showLabel?: boolean }) {
  return <span className="pkm-ball-list">
    {BALLS.some(c => !!balls[c]) ? BALLS.map(c => balls[c] ? <Badge key={c} color={c} count={balls[c]} showLabel={showLabel}/> : null) : <span>{none}</span>}
  </span>;
}

export function cardArtSrc(id: string, fanArt?: string | null): string {
  return fanArt ? "/assets/pkm/fan/" + fanArt + ".webp" : "/assets/pkm/cards/" + id + ".webp";
}

export function FieldSketch({ card }: { card: Pick<PkmCard, "id" | "fanArt"> }) {
  const src = cardArtSrc(card.id, card.fanArt);
  const [broken, setBroken] = useState("");
  if (broken === src) return <span className="pkm-art-frame pkm-no-print">插画未载入</span>;
  return <span className="pkm-art-frame pkm-art-fitted">
    <img className="pkm-print-sample" src={src} width={400} height={480} draggable={false} alt=""
      decoding="async" onError={() => setBroken(src)}/>
  </span>;
}
export function BoardSeal({ large = false }: { large?: boolean }) {
  return <svg className={large ? "pkm-seal large" : "pkm-seal"} viewBox="0 0 64 64" aria-hidden="true">
    <rect x="2" y="2" rx="14" width="60" height="60" fill="#ebcd8f"/>
    <path d="M32 8 51 20 55 43 32 56 9 43 13 20Z" fill="#365946"/>
    <path d="m32 13 14 12 1 17-15 9-15-9 1-17Z" fill="#f5e7c4"/>
    <path d="m32 13 14 12-14 10-14-10ZM32 35l15 7-15 9-15-9Z" fill="#b7684c"/>
    <path d="M32 14v35M18 25l29 17m-1-17L17 42" stroke="#365946" strokeWidth="1.5"/>
  </svg>;
}
