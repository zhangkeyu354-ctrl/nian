import { useState } from "react";
import type { PkmBall, PkmCard } from "../../../../packages/splendor-pokemon/src/index.ts";
import { BALLS, BALL_NAME, COLOR } from "./pkm-view.ts";

const PALETTE = {
  red: ["#bb6750", "#efd0b1", "#723930"],
  blue: ["#5f8189", "#d6e2da", "#294e56"],
  black: ["#797468", "#e1d6bd", "#3d3c36"],
  pink: ["#ac7580", "#ead4d4", "#674753"],
  yellow: ["#ba8b44", "#eddfb4", "#704e27"],
} as const;
type LocalBallArt = Readonly<{ src: string; source: "korean-publisher-token-photo"; width: 64; height: 64 }>;
type LocalBallWindow = Window & { __PKM_PRIVATE_BALLS__?: Readonly<Partial<Record<PkmBall, LocalBallArt>>> };

/** Original Korean-edition ball icons, cropped from the publisher's product photo. */
function localBallArt(color: PkmBall): LocalBallArt {
  return { src: "/assets/pkm/balls/ball-" + color + ".webp", source: "korean-publisher-token-photo", width: 64, height: 64 };
}

export function BallMark({ color }: { color: PkmBall }) {
  const art = localBallArt(color);
  const [failed, setFailed] = useState("");
  if (art && art.src !== failed) {
    return <img className="pkm-ball-icon pkm-ball-photo" src={art.src} width={64} height={64} alt="" draggable={false}
      data-pkm-ball={color} data-pkm-ball-origin={art.source} onError={() => setFailed(art.src)}
/>;
  }
  /* Explicit text fallback, not a redrawn version of the original printed ball. */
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

/** Generic cut-paper wildlife; these silhouettes deliberately do not depict the named IP characters. */
const motes = [
  "M35 32 54 25 61 33 77 26 114 21 108 28 129 29 112 38 89 35 76 45 60 48 62 40 45 40 31 47 39 35Z",
  "M38 45 50 35 69 36 79 25 90 26 95 32 113 26 122 30 115 36 98 40 88 52 73 55 67 49 57 53 52 49 43 55 33 52Z",
  "M37 51 45 33 53 27 73 25 88 30 95 44 110 43 119 35 121 42 110 52 93 57 78 54 70 58 58 52 50 56 37 56Z",
  "M39 39 55 41 73 36 92 25 105 27 123 21 118 29 112 31 115 37 100 35 91 44 73 47 53 53 44 49 32 51 29 44Z",
  "M37 53 49 48 50 34 57 27 70 29 81 28 92 39 107 42 114 48 128 45 123 55 105 60 90 56 83 58 71 55 55 57 38 60Z",
  "M38 52 50 39 63 39 61 30 68 22 77 23 88 31 96 33 109 29 123 19 121 32 112 40 96 47 84 47 71 56 54 54 47 60 31 61Z",
] as const;
type LocalPrintArt = { src: string; width: 600; height: 720; source: "korean-crop" | "korean-role-reference" | "official-dex" };
type LocalPrintWindow = Window & { __PKM_PRIVATE_PRINT__?: Record<string, LocalPrintArt> };

/** Card illustrations ship with the site (owner obtained permission, 2026-12-18). */
export function hasLocalPrintArt(): boolean { return true; }

function localPrintArt(id: string): LocalPrintArt | undefined {
  if (!/^pkm-\d{3}-\d+$/.test(id)) return undefined;
  return { src: "/assets/pkm/cards/" + id + ".webp", width: 600, height: 720, source: "korean-crop" };
}

export function cardArtSrc(id: string, fanArt?: string | null): string { return fanArt ? "/assets/pkm/fan/" + fanArt + ".webp" : "/assets/pkm/cards/" + id + ".webp"; }
export function ballSrc(color: PkmBall): string { return "/assets/pkm/balls/ball-" + color + ".webp"; }

export function FieldSketch({ card }: { card: Pick<PkmCard, "id" | "bonus" | "dex" | "stage" | "fanArt"> }) {
  const sample = localPrintArt(card.id);
  const [broken, setBroken] = useState("");
  if(card.fanArt&&/^(mg-(0[1-9]|1[0-5])|lg-(dia|zer)|shop-(tm|dex|potion|candy|stone|spray))$/.test(card.fanArt)){
    const src="/assets/pkm/fan/"+card.fanArt+".webp";
    if(broken===src)return <span className="pkm-art-frame pkm-no-print">同人插画未载入</span>;
    return <span className="pkm-art-frame pkm-art-fitted"><img className="pkm-print-sample" width={600} height={720} src={src} alt="同人扩展本机插画" onError={()=>setBroken(src)}/></span>;
  }
  if (sample && sample.src !== broken) {
    return <span className="pkm-art-frame pkm-art-fitted">
      <img className="pkm-print-sample" src={sample.src} width={600} height={720} draggable={false} data-art-origin={sample.source}
        alt="" decoding="async" onError={() => setBroken(sample.src)}/>
    </span>;
  }
  if (hasLocalPrintArt()) return <span className="pkm-art-frame pkm-no-print">{broken ? "画幅待核" : "原图待补"}</span>;
  const [paint, sky, shade] = PALETTE[card.bonus.color];
  const n = Math.abs(card.dex) % motes.length;
  return <span className="pkm-art-frame"><svg className="pkm-sketch" viewBox="0 0 160 80" preserveAspectRatio="xMidYMid slice"
    xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <rect width="160" height="80" fill={sky}/>
    <circle cx={31 + n * 17} cy={19 + n % 2 * 14} r={13 + n % 3 * 3} fill="#fff7dc"/>
    <path d={card.stage === 3 || card.stage === "legendary" ? "M0 58 30 25 58 65 98 38 128 52 160 28V80H0Z" : "M0 54Q37 36 60 51T109 51 160 47V80H0Z"} fill={paint}/>
    <path d="M0 65Q36 54 73 63T160 57V80H0Z" fill={shade}/>
    <path d={motes[n]} fill={shade}/>
    <path d="M3 60h20m108-2h19M9 14l9-4m126 11 7-4" stroke={shade} opacity=".52" strokeWidth="1.5" fill="none"/>
  </svg></span>;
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
