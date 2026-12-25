import type { CSSProperties, ReactNode } from "react";
import { ANIMALS, cardName, face, HATS } from "../../../../packages/petiquette/src/engine.ts";

export const src = (a: number, h: number, small = false) => `/assets/pq/${ANIMALS[a]}-${HATS[h]}${small ? "-s" : ""}.webp`;
export const short = (s: string) => s.replace(/^电脑·/, "");
/** 肖像牌的正面。没选全时数字或肖像可以先空着。 */
export function Face({ a, h, num, small }: { a: number | null; h: number | null; num: number | null; small?: boolean }) {
  return <span className="pq-face"><i className="pq-num" data-none={num === null || undefined}>{num ?? ""}</i><span className="pq-oval"/>{a !== null && h !== null ? <img key={`${a}${h}`} src={src(a, h, small)} alt="" draggable={false}/> : <b className="pq-ask">?</b>}</span>;
}
/** 一整张牌：正反两面，shown 决定哪面朝外 */
export function Card({ card, shown = true, w, small, style, className = "", label, children }: { card: number | null; shown?: boolean; w?: number; small?: boolean; style?: CSSProperties; className?: string; label?: string; children?: ReactNode }) {
  const f = card === null ? null : face(card);
  return <span className={"pq-card " + className} data-shown={shown || undefined} data-card={card ?? undefined} role="img" aria-label={label ?? (shown ? card === null ? "问号" : cardName(card) : "盖着的牌")} style={{ ...(w ? { "--w": w + "px" } : {}), ...style } as CSSProperties}>
    <span className="pq-turn"><span className="pq-side front">{f ? <Face a={f.a} h={f.h} num={f.num} small={small}/> : <span className="pq-face ask"><span className="pq-oval"/><b className="pq-ask">?</b></span>}</span><span className="pq-side back"><b>?</b></span></span>{children}
  </span>;
}
