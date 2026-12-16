import React from "react";
export type IconName = "pen" | "eraser" | "fill" | "undo" | "clear" | "vote" | "chat" | "back" | "close" | "eye" | "zoom" | "arrow" | "rules" | "copy" | "sound" | "mute" | "paper" | "crown" | "moon" | "grid" | "play" | "pause" | "check" | "more";
const icons: Record<IconName, React.ReactNode> = {
  pen: <><path d="m4 16-1 5 5-1L21 7l-4-4L4 16Z"/><path d="m14 6 4 4M4 16l4 4"/></>,
  eraser: <><path d="m4 13 9-9a2 2 0 0 1 3 0l5 5a2 2 0 0 1 0 3l-8 8H9l-5-5a1.5 1.5 0 0 1 0-2Z"/><path d="m9 9 8 8M13 20h8"/></>,
  fill: <><path d="m4 12 8-8 7 7-8 8-7-7ZM4 12h14M7 3l4 4"/><path d="M20 15s-2 2.5-2 4a2 2 0 0 0 4 0c0-1.5-2-4-2-4Z"/></>,
  undo: <><path d="M6 8h8a5 5 0 0 1 0 10h-3M9 5 6 8l3 3"/></>,
  clear: <><path d="M4 7h16M7 7l1 13h8l1-13M9 7V4h6v3M10 11v5m4-5v5"/></>,
  vote: <><path d="M7 3h10v8H7zM5 11h14l2 5v4H3v-4l2-5Zm-2 5h18"/><path d="m9 6 2 2 4-4"/></>,
  chat: <><path d="M4 5h16v12H9l-4 3v-3H4zM8 9h8m-8 4h5"/></>,
  back: <path d="m11 5-7 7 7 7M5 12h15"/>,
  close: <path d="m6 6 12 12M6 18 18 6"/>,
  eye: <><path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.8"/></>,
  zoom: <><circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5M8 10.5h5m-2.5-2.5v5"/></>,
  arrow: <path d="m14 5 7 7-7 7M3 12h17"/>,
  rules: <><path d="M12 5C8 3 6 3 3 4v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-5-1-9 1Zm0 0v15"/></>,
  copy: <><rect x="7" y="7" width="13" height="13" rx="2"/><path d="M16 7V4H4v12h3"/></>,
  sound: <><path d="m3 9 4 0 5-4v14l-5-4H3Zm12 0a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/></>,
  mute: <><path d="m3 9 4 0 5-4v14l-5-4H3Zm12 0 6 6m0-6-6 6"/></>,
  paper: <><path d="M5 3h10l4 4v14H5zM15 3v5h4M8 12h8m-8 4h5"/></>,
  crown: <><path d="m3 7 5 4 4-7 4 7 5-4-2 11H5zM5 21h14"/></>,
  moon: <path d="M19 15a8 8 0 0 1-10-10 8 8 0 1 0 10 10Z"/>,
  grid: <><rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/></>,
  play: <path d="m7 4 13 8-13 8z"/>,
  pause: <path d="M9 4v16m6-16v16"/>,
  check: <path d="m4 12 5 5L20 6"/>,
  more: <><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></>,
};
export const Icon = ({ name, size = 18 }: { name: IconName; size?: number }) =>
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icons[name]}</svg>;
const colors = ["#f0b264", "#80c8ad", "#df89ac", "#a599ee", "#92bee6", "#f29a83", "#c2d78c", "#e4c5f1", "#edb3a5", "#85ced0", "#f1cc77", "#b4a0c7"];
export function Avatar({ style, size = 36 }: { style: number; size?: number }) {
  const variant = style % 4;
  return <svg className="di-avatar" width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
    <rect x="1.3" y="1.3" width="45.4" height="45.4" rx="13" fill={colors[style % colors.length]} stroke="#352844" strokeOpacity=".13" strokeWidth="2"/>
    <g stroke="#352844" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
      {variant === 0 ? <path d="M12 25V17l7 4 10-1 7-5 1 10c2 8-4 12-13 13-8 0-14-4-12-13Z" fill="#fff1cc"/>
        : variant === 1 ? <path d="M11 23c0-5 4-8 8-9l-1-5 5 2 3 3c6 0 10 4 10 9v6c0 7-4 10-12 10-8 0-13-3-13-10Z" fill="#eaf6e3"/>
          : variant === 2 ? <path d="M13 15c7-5 17-5 23 2l1 16c-5 5-16 6-24 2l-2-9 2-11Z" fill="#fff2e3"/>
            : <path d="M10 25c0-9 7-14 14-14s14 5 14 14-7 13-14 13-14-4-14-13Z" fill="#f6e4ff"/>}
      <path d={variant === 3 ? "m18 24 2 1m8-1 2-1m-9 8 3 2 3-2" : "M19 25v1m10-1v1m-8 5c2 2 4 2 6 0"}/>
    </g>
    <path d="M15 30h3m12 0h3" stroke="#ef957e" strokeWidth="2.4" strokeLinecap="round"/>
    <path d="M8 11v4m-2-2h4m27 23v3m-1.5-1.5h3" stroke="#fff8e4" strokeWidth="1.6" strokeLinecap="round"/>
  </svg>;
}
export function Mascot({ kind = "brush" }: { kind?: "brush" | "night" | "award" }) {
  if (kind === "night") return <svg className="di-mascot" viewBox="0 0 240 180" fill="none" aria-hidden="true">
    <ellipse cx="120" cy="152" rx="78" ry="11" fill="#0a0913" opacity=".43"/>
    <circle cx="120" cy="88" r="58" fill="#b577e6" opacity=".15"/>
    <path d="M55 86c-14-3-23-17-24-27 11 11 24 11 30 4-4 9-5 15-6 23Z" fill="#ffe594"/>
    <g transform="rotate(-14 120 127)" stroke="#292136" strokeWidth="4" strokeLinejoin="round">
      <path d="M67 67h99v69l-24 18-75-7Z" fill="#f28d83"/>
      <path d="m67 67 23-19 75 5 1 14Z" fill="#ffd2ac"/>
      <path d="m119 67 47-1v70l-23 18-24-8Z" fill="#ad8be3"/>
      <path d="M67 117c24 5 38 6 52 4v26l-52-1Z" fill="#fff5db"/>
      <path d="M83 101h3m21 0h3m-19 11c6 4 8 4 14 0" strokeLinecap="round"/>
    </g>
    <g stroke="#f5a187" strokeWidth="3" strokeLinecap="round"><path d="M186 69h14m-7-7v14M58 131l-10 5M190 109l10-4"/></g>
    <circle cx="151" cy="19" r="3" fill="#ffe594"/><circle cx="36" cy="115" r="2" fill="#cfa7ed"/>
  </svg>;
  return <svg className="di-mascot" viewBox="0 0 310 210" fill="none" aria-hidden="true">
    <ellipse cx="158" cy="185" rx="114" ry="14" fill="#402566" opacity=".16"/>
    {kind === "award" ? <><path d="m118 56-6-24 26 12 16-30 14 29 30-13-9 27Z" fill="#ffd277" stroke="#3b2e4d" strokeWidth="4" strokeLinejoin="round"/><path d="M54 68v16m-8-8h16m190-22v18m-9-9h18" stroke="#ffc264" strokeWidth="4" strokeLinecap="round"/></> :
      <path d="M35 114h17m-8.5-8.5v17m219-65v19m-9-9.5h18M84 40l-10 8m148 107 13 9" stroke="#e27972" strokeWidth="3" strokeLinecap="round"/>}
    <g transform="rotate(-10 131 109)" stroke="#413154" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
      <path d="M74 77 173 70l9 77-16 17-88 4Z" fill="#fff4d9"/>
      <path d="m166 164-2-15 18-2" fill="#e4caa8"/>
      <path d="M96 98c3-10 14-16 30-16s27 7 29 18v23c-5 16-14 21-29 21s-26-5-31-19Z" fill="#94caae"/>
      <path d="M107 111c4-5 8-5 11 0m14 0c4-5 8-5 11 0m-26 17c6 5 12 4 17-1"/>
      <path d="M77 138c-13 8-19 5-22-1m124-16c11 1 15-3 18-10"/>
    </g>
    <g transform="rotate(23 225 105)" stroke="#413154" strokeWidth="4" strokeLinejoin="round">
      <path d="M211 32h24v112l-12 24-12-24Z" fill="#f6be63"/>
      <path d="M211 32h24v18h-24Z" fill="#f29b93"/><path d="m211 143 24 1-12 24Z" fill="#fff0c9"/>
      <path d="m219 159 8 1-4 8Z" fill="#413154"/><path d="M220 52v87" stroke="#dd8549"/>
    </g>
    <path d="M37 169c7-11 17-15 25-13m178 15 18-10" stroke="#9370c6" strokeWidth="3" strokeLinecap="round"/>
  </svg>;
}
