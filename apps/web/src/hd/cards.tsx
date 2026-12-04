import React from "react";
import "./cards.css";
import { KIND_NAME, KIND_TEXT, type Kind } from "../../../../packages/criminal-dance/src/index.ts";

/** 原版风格插画到位后改成 true，牌面会换成 /assets/criminal-dance/cards/<kind>.webp */
export const ART_READY = false;

/** 每种牌的主色（取自原版牌面的色块） */
export const TONE: Record<Kind, { bg: string; ink: string }> = {
  first: { bg: "#e9a23b", ink: "#4a2a06" },
  culprit: { bg: "#c8323c", ink: "#fff6ee" },
  detective: { bg: "#2f6fb2", ink: "#f3f8ff" },
  alibi: { bg: "#7aa64a", ink: "#1f3209" },
  accomplice: { bg: "#8b3f9e", ink: "#fbf2ff" },
  dog: { bg: "#b5763e", ink: "#fff6ec" },
  witness: { bg: "#3e9a9a", ink: "#f0ffff" },
  normal: { bg: "#9a9389", ink: "#fffdf8" },
  info: { bg: "#e07a5f", ink: "#fff5f0" },
  rumor: { bg: "#d4a72c", ink: "#3b2c03" },
  trade: { bg: "#4c8f6b", ink: "#f2fff8" },
  boy: { bg: "#5a7bd8", ink: "#f4f6ff" },
};

const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 3.2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
/** 简洁线描图标：没有插画时作牌面主图 */
export function Glyph({ kind }: { kind: Kind }) {
  const g: Record<Kind, React.ReactNode> = {
    first: (<g {...stroke}><path d="M18 50 l14-8 14 8" /><circle cx="32" cy="22" r="8" /><path d="M32 30 v12 M24 36 h16" /><path d="M10 54 h44" /><path d="M46 14 l6-6 M50 22 h8 M14 14 l-6-6" /></g>),
    culprit: (<g {...stroke}><path d="M14 30 q18-16 36 0 q-18 14 -36 0z" /><circle cx="24" cy="30" r="3.2" fill="currentColor" /><circle cx="40" cy="30" r="3.2" fill="currentColor" /><path d="M22 44 q10 8 20 0" /><path d="M20 12 q12-6 24 0 l2 8 h-28z" /></g>),
    detective: (<g {...stroke}><circle cx="27" cy="27" r="13" /><path d="M37 37 l14 14" strokeWidth="5" /><path d="M21 24 q3-5 8-5" /></g>),
    alibi: (<g {...stroke}><rect x="14" y="10" width="36" height="44" rx="4" /><path d="M22 22 h20 M22 30 h20 M22 38 h12" /><path d="M34 46 l5 5 9-12" strokeWidth="4" /></g>),
    accomplice: (<g {...stroke}><circle cx="23" cy="22" r="7" /><circle cx="41" cy="22" r="7" /><path d="M10 50 q13-18 26 0 M28 50 q13-18 26 0" /><path d="M29 18 h6" /></g>),
    dog: (<g {...stroke}><path d="M16 22 l-4 14 8 2 M48 22 l4 14 -8 2" /><path d="M20 20 q12-8 24 0 l2 20 q-14 12 -28 0z" /><circle cx="26" cy="30" r="2.4" fill="currentColor" /><circle cx="38" cy="30" r="2.4" fill="currentColor" /><path d="M29 38 h6 l-3 3z" fill="currentColor" /></g>),
    witness: (<g {...stroke}><path d="M6 32 q26-26 52 0 q-26 26 -52 0z" /><circle cx="32" cy="32" r="8" /><circle cx="32" cy="32" r="3" fill="currentColor" /></g>),
    normal: (<g {...stroke}><circle cx="32" cy="22" r="9" /><path d="M14 54 q18-26 36 0" /></g>),
    info: (<g {...stroke}><rect x="8" y="18" width="20" height="26" rx="3" /><rect x="36" y="18" width="20" height="26" rx="3" /><path d="M24 12 q8-6 16 0 l-4-4 M40 52 q-8 6 -16 0 l4 4" /></g>),
    rumor: (<g {...stroke}><path d="M10 16 h30 a6 6 0 0 1 6 6 v12 a6 6 0 0 1 -6 6 h-18 l-8 8 v-8 h-4 a6 6 0 0 1 -6 -6 v-12 a6 6 0 0 1 6 -6z" /><path d="M50 26 h4 a4 4 0 0 1 4 4 v10 a4 4 0 0 1 -4 4 v6 l-6-6 h-10" /><path d="M18 26 h16" /></g>),
    trade: (<g {...stroke}><path d="M12 24 h36 l-8-8 M52 40 h-36 l8 8" /></g>),
    boy: (<g {...stroke}><circle cx="32" cy="26" r="10" /><path d="M22 22 q10-12 20 0" /><path d="M14 54 q18-20 36 0" /><path d="M28 27 h1 M35 27 h1" strokeWidth="4" /></g>),
  };
  return <svg viewBox="0 0 64 64" aria-hidden="true">{g[kind]}</svg>;
}

export function Card({ kind, size = "md", ok, dim, selected, onClick, note }: { kind: Kind; size?: "sm" | "md" | "lg"; ok?: boolean; dim?: boolean; selected?: boolean; onClick?: () => void; note?: string }) {
  const t = TONE[kind];
  const cls = "hd-card s-" + size + (ok ? " ok" : "") + (dim ? " dim" : "") + (selected ? " on" : "") + (onClick ? " tap" : "");
  const body = (
    <>
      <span className="hd-card-band" style={{ background: t.bg, color: t.ink }}>{KIND_NAME[kind]}</span>
      {ART_READY ? <img className="hd-card-art" src={`/assets/criminal-dance/cards/${kind}.webp`} alt="" draggable={false} /> : <span className="hd-card-glyph" style={{ color: t.bg }}><Glyph kind={kind} /></span>}
      {size !== "sm" && <span className="hd-card-text">{KIND_TEXT[kind]}</span>}
      {note && <span className="hd-card-note">{note}</span>}
    </>
  );
  return onClick ? <button type="button" className={cls} onClick={onClick} aria-label={KIND_NAME[kind]}>{body}</button> : <span className={cls}>{body}</span>;
}

export function CardBack({ size = "sm" }: { size?: "sm" | "md" }) {
  return (
    <span className={"hd-back s-" + size} aria-hidden="true">
      <svg viewBox="0 0 40 56"><rect x="3" y="3" width="34" height="50" rx="3" fill="none" stroke="currentColor" strokeWidth="1.4" /><path d="M20 14 l8 14 -8 14 -8 -14z" fill="none" stroke="currentColor" strokeWidth="1.4" /><circle cx="20" cy="28" r="3" fill="currentColor" /></svg>
    </span>
  );
}

/** 大厅封面（正式插画到位前）：三张牌在舞池灯光下摆开 */
export function CriminalDanceCover() {
  return (
    <div className="hd-cover" aria-hidden="true">
      <div className="hd-cover-cards">
        {(["detective", "culprit", "dog"] as Kind[]).map((k, i) => <span key={k} style={{ transform: `rotate(${(i - 1) * 14}deg) translateY(${i === 1 ? -6 : 4}px)` }}><Card kind={k} size="md" /></span>)}
      </div>
    </div>
  );
}
