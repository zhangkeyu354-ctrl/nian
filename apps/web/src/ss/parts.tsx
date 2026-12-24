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
/** 海关大厅：夜里和天亮两张画叠着，收工时天亮。 */
export function Hall({ mood = "" }: { mood?: string }) {
  const shot = (time: string) => <picture className={`ss-hall-${time}`}><source media="(orientation: landscape)" srcSet={`${A}hall-${time}-wide.webp`} /><img src={`${A}hall-${time}-tall.webp`} alt="" draggable={false} /></picture>;
  return <div className={`ss-hall ${mood}`} aria-hidden="true">{shot("night")}{shot("dawn")}<i className="ss-siren" /></div>;
}
