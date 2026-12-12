import type { Kind, Order } from "../../../../packages/liars-tavern/src/index.ts";

export const INK = "#2a211c";
export const PAPER = "#f3e6c9";
export const RED = "#c2452d";
export const OCHRE = "#d69a35";
export const TEAL = "#3f6b67";
export const BROWN = "#8a5631";

import { KIND_NAME as KIND_LABEL } from "../../../../packages/liars-tavern/src/index.ts";
export const LT_ART = "/assets/lt/";

/** 花色只是辨识标记，真假由目标点数与小丑决定。 */
export function CardFace({ kind, order, size = "md", devil = false }: { kind: Kind; order?: Order; size?: "sm" | "md" | "lg"; devil?: boolean }) {
  const truth = order ? kind === order || kind === "rat" : null;
  return (
    <span className={`lt-card lt-face ${size}` + (truth === true ? " truth" : truth === false ? " lie" : "") + (devil ? " devil" : "")} data-kind={kind}>
      <b className="lt-card-name">{KIND_LABEL[kind]}</b><span className="lt-suit">{{bread:"♠",cheese:"♦",apple:"♥",rat:"♛"}[kind]}</span>
      {kind === "rat" && !devil && <small className="lt-card-note">万能</small>}
      {devil && <DevilMark />}
    </span>
  );
}

/** 恶魔记号：小恶魔印章 + 「恶魔」二字 */
export function DevilMark({ label = "恶魔" }: { label?: string }) {
  return (
    <span className="lt-devil-mark">
      <img src={LT_ART + "devil-mark.webp"} alt="" width={120} height={120} />
      <b>{label}</b>
    </span>
  );
}

/** 牌背：红格纹 */
export function CardBack({ size = "md", className = "" }: { size?: "xs" | "sm" | "md" | "lg"; className?: string }) {
  return <span className={`lt-card lt-back ${size} ${className}`} aria-hidden="true" />;
}

/** 一只酒杯：full 满杯 / empty 喝过没毒 / poison 毒酒 */
export function Cup({ state, size = 22 }: { state: "full" | "empty" | "poison"; size?: number }) {
  return <img src={`${LT_ART}cup-${state}.webp`} alt="" width={size} height={Math.round(size * 1.25)} className={"lt-cup " + state} draggable={false} />;
}

/** 头像：平涂色块里的一个字 */
const AVATAR = [RED, TEAL, OCHRE, BROWN];
export function Avatar({ name, seat, size = 40, out = false }: { name: string; seat: number; size?: number; out?: boolean }) {
  return (
    <span className={"lt-avatar" + (out ? " out" : "")} style={{ width: size, height: size, fontSize: size * 0.48, background: AVATAR[seat % AVATAR.length] }} aria-hidden="true">
      {[...name][0] ?? "?"}
    </span>
  );
}

/** 「毒」字朱文印 */
export function Seal({ text, size = 56 }: { text: string; size?: number }) {
  return (
    <svg viewBox="0 0 60 60" width={size} height={size} className="lt-seal" aria-hidden="true">
      <rect x="4" y="4" width="52" height="52" rx="6" fill={RED} />
      <rect x="9" y="9" width="42" height="42" rx="3" fill="none" stroke={PAPER} strokeWidth="2.4" />
      <text x="30" y="41" textAnchor="middle" fontSize="30" fontWeight="900" fill={PAPER} fontFamily="'Songti SC','STSong','SimSun',serif">{text}</text>
    </svg>
  );
}

/** 大厅封面（GAMES 的内置 art；正式封面另有 webp） */
export function LiarsTavernCover() {
  return <img src="/assets/hall/lt-card.webp" alt="骗子酒馆" style={{width:"100%",height:"100%",objectFit:"cover"}} />;
}
