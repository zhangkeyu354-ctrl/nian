import { RollingNumber } from "../feel/index.ts";

/** 爆牌指针：普通版和复仇版共用 */
export function Dial({ value, safe, label, note, onOpen }: { value: number; safe: boolean; label: string; note: string; onOpen: () => void }) {
  const arc = (a: number, b: number, r: number) => { const p = (x: number) => [60 + r * Math.cos(Math.PI * (1 - x)), 60 - r * Math.sin(Math.PI * (1 - x))].map((n) => n.toFixed(1)).join(" "); return `M${p(a)}A${r} ${r} 0 0 1 ${p(b)}`; };
  // 指针按爆牌机会走，六成就打到头
  const at = Math.min(1, value / 0.6);
  return (
    <button className={"fl-dial" + (safe ? " safe" : value >= 0.4 ? " high" : value >= 0.2 ? " mid" : "")} onClick={onOpen} aria-label={`${label}再翻一张，爆牌机会 ${Math.round(value * 100)}%，点开看剩余牌`}>
      <svg viewBox="0 0 120 70" aria-hidden="true">
        <path d={arc(0, 1, 48)} className="rim" />
        {Array.from({ length: 12 }, (_, i) => <path key={i} d={arc(i / 12 + 0.012, (i + 1) / 12 - 0.012, 48)} stroke={i < 4 ? "#5fd08a" : i < 8 ? "#ffc53d" : "#ff5a48"} className={"seg" + ((i + 0.5) / 12 <= at && !safe ? " on" : "")} />)}
        <g className="needle" style={{ transform: `rotate(${(safe ? 0 : at) * 180}deg)` }}><path d="M60 57 20 60 60 63Z" /><circle cx="60" cy="60" r="6.5" /></g>
      </svg>
      <b>{safe ? "不会爆" : <><RollingNumber value={Math.round(value * 100)} />%</>}</b>
      <span>{label}</span>
      <small>{note}</small>
    </button>
  );
}
