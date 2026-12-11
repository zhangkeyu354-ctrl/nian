/**
 * 吹牛酒馆原创美术：老绘本 / 套色版画风。
 * 只用五种平涂色（纸、墨、朱红、姜黄、青灰），不描粗边、不加噪点；
 * 第二层色块错开 1–2 像素，模仿套色印刷没对准的那一点点偏移。
 */
import type { Kind, Order } from "../../../../packages/liars-tavern/src/index.ts";

export const INK = "#2a211c";
export const PAPER = "#f3e6c9";
export const RED = "#c2452d";
export const OCHRE = "#d69a35";
export const TEAL = "#3f6b67";
export const BROWN = "#8a5631";

/** 每种货的插画（viewBox 0 0 100 100） */
export function Goods({ kind, size = 48 }: { kind: Kind; size?: number }) {
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" className="lt-goods">
      {kind === "bread" && (
        <g>
          <path d="M14 66c-4-20 12-36 36-36s40 16 36 36c-1 6-6 10-12 10H26c-6 0-11-4-12-10z" fill={OCHRE} transform="translate(2 2)" opacity=".55" />
          <path d="M14 66c-4-20 12-36 36-36s40 16 36 36c-1 6-6 10-12 10H26c-6 0-11-4-12-10z" fill={OCHRE} />
          <path d="M30 46l-6 14M46 41l-5 17M62 41l-4 17M76 46l-3 14" stroke={BROWN} strokeWidth="5" strokeLinecap="round" />
          <path d="M20 70h60" stroke={BROWN} strokeWidth="3" strokeLinecap="round" opacity=".5" />
        </g>
      )}
      {kind === "cheese" && (
        <g>
          <path d="M12 70L56 28l32 20v22z" fill={OCHRE} />
          <path d="M12 70h76v10H12z" fill={BROWN} opacity=".55" />
          <path d="M56 28l32 20H38z" fill="#e9bf5c" />
          <circle cx="34" cy="62" r="6" fill={PAPER} />
          <circle cx="58" cy="58" r="4" fill={PAPER} />
          <circle cx="74" cy="64" r="5" fill={PAPER} />
          <circle cx="48" cy="72" r="3" fill={PAPER} />
        </g>
      )}
      {kind === "apple" && (
        <g>
          <path d="M50 34c-10-8-34-6-34 18 0 18 14 32 26 32 4 0 6-2 8-2s4 2 8 2c12 0 26-14 26-32 0-24-24-26-34-18z" fill={RED} transform="translate(2 2)" opacity=".5" />
          <path d="M50 34c-10-8-34-6-34 18 0 18 14 32 26 32 4 0 6-2 8-2s4 2 8 2c12 0 26-14 26-32 0-24-24-26-34-18z" fill={RED} />
          <path d="M50 36c0-8 2-14 6-18" stroke={INK} strokeWidth="4" strokeLinecap="round" fill="none" />
          <path d="M56 22c6-8 16-8 20-4-6 6-14 8-20 4z" fill={TEAL} />
          <path d="M28 48c2-6 6-9 10-10" stroke={PAPER} strokeWidth="4" strokeLinecap="round" fill="none" opacity=".7" />
        </g>
      )}
      {kind === "rat" && (
        <g>
          <path d="M78 66c10 2 14 10 8 16" stroke={BROWN} strokeWidth="4" strokeLinecap="round" fill="none" />
          <path d="M18 64c0-16 16-28 34-28 16 0 28 12 28 26 0 8-6 14-14 14H30c-7 0-12-5-12-12z" fill="#7d7468" />
          <path d="M18 64c-6-2-10-8-8-12 6 0 12 2 16 6z" fill="#7d7468" />
          <circle cx="34" cy="38" r="9" fill="#7d7468" />
          <circle cx="34" cy="38" r="5" fill="#d99a8a" />
          <circle cx="20" cy="56" r="2.6" fill={INK} />
          <circle cx="10" cy="54" r="2.4" fill={RED} />
          <path d="M30 76v6M56 76v6" stroke={BROWN} strokeWidth="4" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
}

export const KIND_LABEL: Record<Kind, string> = { bread: "面包", cheese: "奶酪", apple: "苹果", rat: "老鼠" };
export const KIND_TINT: Record<Kind, string> = { bread: "#f6e3bd", cheese: "#f7e7b4", apple: "#f4d6c7", rat: "#e3ddd2" };

/** 正面朝上的一张牌 */
export function CardFace({ kind, order, size = "md", devil = false }: { kind: Kind; order?: Order; size?: "sm" | "md" | "lg"; devil?: boolean }) {
  const truth = order ? kind === order || kind === "rat" : null;
  return (
    <span className={`lt-card lt-face ${size}` + (truth === true ? " truth" : truth === false ? " lie" : "") + (devil ? " devil" : "")} style={{ ["--tint" as string]: KIND_TINT[kind] }} data-kind={kind}>
      <b className="lt-card-name">{KIND_LABEL[kind]}</b>
      <Goods kind={kind} size={size === "sm" ? 30 : size === "lg" ? 62 : 46} />
      {devil ? <DevilMark /> : kind === "rat" && <small className="lt-card-note">万能</small>}
    </span>
  );
}

/** 恶魔记号：带两只小角的墨色小牌子 */
export function DevilMark({ label = "恶魔" }: { label?: string }) {
  return (
    <span className="lt-devil-mark">
      <svg viewBox="0 0 40 10" width="34" height="8" aria-hidden="true"><path d="M8 10L4 0l9 8zM32 10l4-10-9 8z" fill={RED} /></svg>
      <b>{label}</b>
    </span>
  );
}

/** 牌背：朱红底、纸色菱格 */
export function CardBack({ size = "md", className = "" }: { size?: "xs" | "sm" | "md" | "lg"; className?: string }) {
  return <span className={`lt-card lt-back ${size} ${className}`} aria-hidden="true" />;
}

/** 一只酒杯：full 满杯 / empty 喝过没毒 / poison 毒酒 */
export function Cup({ state, size = 22 }: { state: "full" | "empty" | "poison"; size?: number }) {
  return (
    <svg viewBox="0 0 40 48" width={size} height={size * 1.2} aria-hidden="true" className={"lt-cup " + state}>
      {state === "empty" ? (
        <g opacity=".45">
          <path d="M8 8h24l-3 22c-1 5-5 8-9 8s-8-3-9-8z" fill="none" stroke={PAPER} strokeWidth="3" strokeLinejoin="round" />
          <path d="M20 38v5M13 45h14" stroke={PAPER} strokeWidth="3" strokeLinecap="round" />
        </g>
      ) : (
        <g>
          <path d="M8 8h24l-3 22c-1 5-5 8-9 8s-8-3-9-8z" fill={state === "poison" ? TEAL : OCHRE} />
          <path d="M9 14h22" stroke={state === "poison" ? "#8fb5ae" : "#f3d08a"} strokeWidth="3" />
          <path d="M20 38v5M13 45h14" stroke={state === "poison" ? TEAL : OCHRE} strokeWidth="3.4" strokeLinecap="round" />
          {state === "poison" && <path d="M14 20l12 10M26 20l-12 10" stroke={PAPER} strokeWidth="3" strokeLinecap="round" />}
        </g>
      )}
    </svg>
  );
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
  return (
    <svg viewBox="0 0 320 240" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="320" height="240" fill="#3a2a22" />
      <rect y="150" width="320" height="90" fill={TEAL} />
      <rect y="150" width="320" height="8" fill="#2f5450" />
      <g transform="translate(36 96) rotate(-10)"><rect width="60" height="84" rx="7" fill={PAPER} /><g transform="translate(6 18)"><Goods kind="bread" size={48} /></g></g>
      <g transform="translate(100 84) rotate(3)"><rect width="60" height="84" rx="7" fill={RED} /><rect x="6" y="6" width="48" height="72" rx="4" fill="none" stroke={PAPER} strokeWidth="2" opacity=".7" /></g>
      <g transform="translate(206 66)"><Cup state="full" size={44} /></g>
      <g transform="translate(250 84)"><Cup state="poison" size={36} /></g>
      <text x="160" y="52" textAnchor="middle" fontSize="40" fontWeight="900" fill={PAPER} fontFamily="'Songti SC','STSong','SimSun',serif">吹牛酒馆</text>
    </svg>
  );
}
