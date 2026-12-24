/** 牌桌零件：箱子、瓶盖、海关大厅背景、弹出纸页。 */
import type { CSSProperties, ReactNode } from "react";
import type { EventId } from "../../../../packages/soda-smugglers/src/index.ts";
import { eventCopy } from "./ui-model.ts";
export const A = "/assets/soda-smugglers/";
const BOTTLES = ["pow", "granny", "gorilla"];

/** 官方手提箱：合着，或打开露出汽水。汽水从箱里冒出来。 */
export function Case({ bottles, open = false, className = "", style }: { bottles?: number; open?: boolean; className?: string; style?: CSSProperties }) {
  return <span className={`ss-case ${open ? "is-open" : ""} ${className}`} style={style} role="img" aria-label={open ? `打开的手提箱，${bottles} 瓶汽水` : "合着的手提箱"}>
    {open ? <>
      <img className="ss-case-back" src={`${A}case-open.webp`} alt="" draggable={false} />
      <span className={`ss-bottles n${bottles}`}>{BOTTLES.slice(0, bottles).map((b, i) => <img key={b} src={`${A}bottle-${b}.webp`} alt="" draggable={false} style={{ "--i": i } as CSSProperties} />)}</span>
      <img className="ss-case-front" src={`${A}case-open.webp`} alt="" draggable={false} />
    </> : <img className="ss-case-shut" src={`${A}suitcase-closed.webp`} alt="" draggable={false} />}
  </span>;
}
export function Caps({ n, sign = false, className = "" }: { n: number; sign?: boolean; className?: string }) {
  return <span className={`ss-caps ${className}`} aria-label={`${sign && n > 0 ? "加 " : ""}${n} 瓶盖`}><img src={`${A}cap-1.webp`} alt="" draggable={false} /><b>{sign && n > 0 ? "+" : ""}{n}</b></span>;
}
export function EventStrip({ event, onOpen }: { event: EventId; onOpen: () => void }) {
  const e = eventCopy[event];
  return <button type="button" className="ss-event" data-testid="ss-event-banner" onClick={onOpen}>
    <img src={`${A}event-${event}.webp`} alt="" /><b>{e.title}</b><span>{e.summary}</span>
  </button>;
}
export function Sheet({ title, onClose, children, className = "" }: { title: string; onClose: () => void; children: ReactNode; className?: string }) {
  return <div className="ss-modal" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
    <div className={`ss-sheet ${className}`} onClick={(e) => e.stopPropagation()}>
      <header><h2>{title}</h2><button type="button" className="ss-x" aria-label={`关闭${title}`} onClick={onClose}>✕</button></header>
      {children}
    </div>
  </div>;
}
/** 海关大厅。墙上的气泡和藤蔓照官方封面。 */
export function Hall({ mood = "" }: { mood?: string }) {
  return <div className={`ss-hall ${mood}`} aria-hidden="true">
    <svg viewBox="0 0 800 900" preserveAspectRatio="xMidYMin slice">
      <defs>
        <pattern id="ssb" width="150" height="150" patternUnits="userSpaceOnUse">
          <g fill="none" stroke="#5f3a86" strokeWidth="3" opacity=".55"><circle cx="22" cy="28" r="11" /><circle cx="50" cy="52" r="6" /><circle cx="86" cy="22" r="16" /><circle cx="126" cy="58" r="8" /><circle cx="34" cy="96" r="15" /><circle cx="78" cy="82" r="5" /><circle cx="104" cy="112" r="12" /><circle cx="136" cy="132" r="6" /><circle cx="64" cy="134" r="8" /></g>
        </pattern>
        <linearGradient id="sswall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#6f479a" /><stop offset=".5" stopColor="#9169b4" /><stop offset="1" stopColor="#6a4295" /></linearGradient>
      </defs>
      <rect width="800" height="900" fill="url(#sswall)" /><rect width="800" height="900" fill="url(#ssb)" />
      <g fill="none" stroke="#5f3a86" strokeWidth="7" opacity=".5"><path d="M60-10C20 160 130 260 70 460S40 760 100 910" /><path d="M740-10c60 200-60 300-10 480s30 300-20 440" /></g>
      {[150, 400, 650].map((x) => <g key={x} transform={`translate(${x} 70)`} stroke="#35200f" strokeWidth="5" strokeLinejoin="round">
        <path d="M-88 240V70C-88-30 88-30 88 70v170z" fill="#f3e9c6" /><path className="ss-sky" d="M-74 228V72C-74-14 74-14 74 72v156z" fill="#27385f" />
        <g stroke="none"><circle className="ss-moon" cx="34" cy="60" r="20" fill="#fdf2b8" /><path d="M-74 188c40-14 100-14 148 0v40H-74z" fill="#1c5a68" /><path d="M-60 206h24M-10 200h30M30 214h26" stroke="#7fc3b7" strokeWidth="4" strokeLinecap="round" />
          <path d="M-38 190c2-40 4-60 14-84" fill="none" stroke="#1a1430" strokeWidth="8" /><path d="M-24 106c-22-16-40-6-46 10 14-10 30-10 46-10zM-24 106c-10-24-30-26-42-18 18 2 30 8 42 18zM-24 106c18-18 38-10 44 4-14-8-30-8-44-4zM-24 106c4-24 22-30 34-24-16 4-26 12-34 24z" fill="#1a1430" /></g>
        <path d="M0-4v232M-74 110H74" fill="none" />
      </g>)}
      <path d="M0 640h800v270H0z" fill="#412265" /><path d="M0 640h800" stroke="#35200f" strokeWidth="7" />
      <g stroke="#56308a" strokeWidth="4"><path d="M400 640v270M250 640L60 910M550 640l190 270M100 640l-250 270M700 640l250 270M0 720h800M0 820h800" /></g>
    </svg>
    <i className="ss-siren" />
  </div>;
}
