/** 复仇版牌面：奶油卡纸配粗壮数字；特殊数字牌、减分牌、行动牌都是整张深色底，一眼就和普通数字分得开。 */
import React from "react";
import "../fl/cards.css";
import "./title-font.css";
import "../ab/title-font.css"; // 名字里的字从这套按需下载
import "./cards.css";
import { cardName, isAction, isMod, isNumber, isSpecial, modValue, numValue, type ActionCard, type Card } from "../../../../packages/flip7-vengeance/src/index.ts";

export const NUM_COLOR = ["#2a2226", "#8a6242", "#a97a12", "#cf5a1c", "#c9382f", "#b52a5c", "#7f3ca6", "#4350b8", "#22749f", "#13828a", "#2f8546", "#647f18", "#a05a1e", "#8e1f2f"];
export type Size = "xs" | "sm" | "md" | "lg";

/** 长角、带尾巴的 7，和舞台尽头那块招牌是同一个 */
export function Horned7({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 50 60" className={className} aria-hidden="true">
      <path d="M12 17C5 15 3 8 7 2c1 6 5 9 12 9l1 6ZM38 17c7-2 9-9 5-15-1 6-5 9-12 9l-1 6Z" />
      <path d="M9 18h32v8L28 49H16l12-22H9Z" />
      <path d="M20 47c0 9 14 11 20 1l-4-1 9-9 2 12-4-1C36 63 14 60 14 47Z" />
    </svg>
  );
}

const C = ({ x, y, r, w = 15, h = 21, k = "a" }: { x: number; y: number; r: number; w?: number; h?: number; k?: string }) => <rect className={k} x={-w / 2} y={-h / 2} width={w} height={h} rx="2.4" transform={`translate(${x} ${y}) rotate(${r})`} />;
/** 行动牌的画：a 是亮面，b 是牌底色加深，c 是点缀 */
const ART: Record<ActionCard, React.ReactNode> = {
  // 被逼着再掀一张，掀完就锁上
  one: <><C x={21} y={27} r={-9} k="b" /><C x={27} y={22} r={9} w={18} h={25} /><path className="c" d="M27 13.5 34 21h-4v8.5h-6V21h-4Z" /></>,
  four: <>{[-27, -9, 9, 27].map((r, i) => <g key={r} transform={`rotate(${r} 25 46)`}><rect className={i % 2 ? "a" : "e"} x="17.5" y="7" width="15" height="23" rx="2.4" /><circle className="c" cx="25" cy="13.5" r="2.7" /></g>)}</>,
  swap: <><C x={16} y={26} r={-12} /><C x={34} y={22} r={12} k="e" /><path className="c" d="M11 10.5C17 4 26 3.5 32 7l1.8-3.4L38 12l-9.2.6L30.5 10C26 7.6 19.5 8.2 15 12.500ZM39 37.500C33 44 24 44.5 18 41l-1.8 3.400L12 36l9.2-.6L19.5 38c4.5 2.4 11 1.8 15.5-2.500Z" /></>,
  // 从上面伸下来的手，捏走一张
  steal: <><C x={24} y={33} r={-8} w={17} h={23} /><path className="c" d="M20 0h16v9.500c0 2-.5 3.4-1.4 5L33 24.500c-.6 2.6-4.6 2.3-4.6-.6l.4-5.900h-1.600l-.6 9.400c-.2 2.8-4.7 2.8-4.8 0l-.2-9.600h-1.500l-1.3 7c-.6 2.8-4.7 2.2-4.4-.7L16.2 12C16.6 9 20 7.5 20 4.500Z" /><path className="b" d="M18.5 0h19v5h-19Z" /></>,
  // 撕成两半
  toss: <><g transform="translate(-3.5 2) rotate(-13 18 24)"><path className="a" d="M12.5 10h12l-3.5 6 4 5-4.5 6 3.5 5-2 6h-9.500a2.4 2.4 0 0 1-2.4-2.400V12.400A2.4 2.4 0 0 1 12.5 10Z" /></g><g transform="translate(4 -1) rotate(14 32 24)"><path className="e" d="M27.5 10h9a2.4 2.4 0 0 1 2.4 2.400v23.200a2.4 2.4 0 0 1-2.4 2.400H25l2-6-3.5-5 4.5-6-4-5Z" /></g><path className="c" d="m24 3 1.6 4L24 10l-1.8-3ZM10 41l3.6-1.500L15 43l-3.5 1.200ZM38 39.500l3.4 1.3-1 3.2-3.3-1Z" /></>,
};
const CLOVER = <svg viewBox="0 0 40 40" className="fv-clover" aria-hidden="true">{[0, 90, 180, 270].map((r) => <path key={r} transform={`rotate(${r + 45} 20 20)`} d="M20 20C9 16 10 3 16 3c2.5 0 4 2 4 3.500C20 5 21.5 3 24 3c6 0 7 13-4 17Z" />)}</svg>;
const CRACK = <svg viewBox="0 0 50 70" className="fv-crack" aria-hidden="true" preserveAspectRatio="none"><path d="m50 6-13 9-3 11-9 5 3 10-8 8 1 9L10 70M34 26l12 7M28 41l14 6M37 15l-9-4-4-11M20 49 8 46" /></svg>;

/** 一张牌（正面）。xs 用于对手行里的小牌，只留最要紧的字 */
export function CardFace({ card, size = "md", className = "", tid }: { card: Card; size?: Size; className?: string; /** 牌桌上用来跟踪同一张牌 */ tid?: string }) {
  const kind = isNumber(card) ? (isSpecial(card) ? "spec" : "num") : isMod(card) ? "mod" : "act", v = numValue(card), small = size === "xs";
  return (
    <span className={`fl-card fv-card ${size} k-${kind} c-${card} ${className}`} style={kind === "num" ? ({ "--n": NUM_COLOR[v] } as React.CSSProperties) : undefined} data-tid={tid} aria-label={isAction(card) || isSpecial(card) ? cardName(card) : "牌 " + cardName(card)}>
      {isNumber(card) && !small && <><i className="fl-corner tl">{v}</i>{kind === "num" && <i className="fl-corner br">{v}</i>}</>}
      {card === "l13" && CLOVER}
      {card === "u7" ? <>{CRACK}<Horned7 className="fl-num fv-h7" /></> : isNumber(card) ? <b className="fl-num">{v}</b> : null}
      {isMod(card) && <><svg viewBox="0 0 50 70" className="fv-down" aria-hidden="true" preserveAspectRatio="none">{card === "d2" ? <path d="M0 52 50 18v52H0Z" /> : <path d="M9 0h32v43h9L25 66 0 43h9Z" />}</svg><b className="fl-mod">{card === "d2" ? "÷2" : <><i>−</i>{modValue(card)}</>}</b></>}
      {isAction(card) && <svg viewBox="0 0 50 46" className="fl-art fv-art" aria-hidden="true">{ART[card]}</svg>}
      {!small && (isAction(card) || isSpecial(card)) && <small className="fl-act-name">{isSpecial(card) ? cardName(card).replace(/ \d+$/, "") : cardName(card)}</small>}
    </span>
  );
}

export function CardBack({ size = "md", className = "", style }: { size?: Size; className?: string; style?: React.CSSProperties }) {
  return <span className={`fl-card fv-card back ${size} ${className}`} style={style} aria-hidden="true"><span className="fl-back-burst" /><Horned7 className="fv-back7" /></span>;
}
