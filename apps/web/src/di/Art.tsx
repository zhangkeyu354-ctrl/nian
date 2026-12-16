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
// Small original nameplate sketches. Each one has a distinct silhouette even at 20px.
const motifs = [
  <><path fill="#ffad62" d="M6 28 8 9l10 6q6-2 12 0l10-6 2 19c0 17-36 17-36 0Z"/><path d="m19 15 1 5m5-6v5m5-4-1 5M5 28l6 1m-5 4 5-1m26-3 6-1m-6 4 5 1"/></>,
  <><path fill="#8ec88a" d="M23 16Q10 16 10 5q11-2 14 9Q28 3 38 5q-1 10-15 11Z"/><path fill="#e4efb4" d="M6 28c0-18 36-18 36 0 0 16-36 16-36 0Z"/></>,
  <path fill="#ffe5ed" d="M12 20C3 1 18-3 21 17l6-1C31-4 44 3 36 20 51 45-2 45 12 20Z"/>,
  <><path fill="#ffc751" d="m22 4 6 6 8-2 1 8 8 4-5 7 2 8-8 1-5 7-7-4-8 2-2-7-8-3 4-8-3-7 8-2 3-8Z"/><circle cx="24" cy="25" r="13" fill="#fff0a6"/></>,
  <><path fill="#a5dcfb" d="M9 34C1 33 1 20 10 20c1-12 18-15 23-3 10-2 15 14 5 17Z"/><path d="m16 39-1 3m11-3-1 3m10-3-1 3" stroke="#538cb5"/></>,
  <><path fill="#85d0a3" d="M6 27Q2 11 15 11q6 0 9 5 11-12 16 1c9 30-41 28-34 10Z"/><path fill="#f9f2c2" d="M12 34q11-5 24 0-11 11-24 0Z"/></>,
  <><path fill="#ff98a2" d="M7 22c1-14 33-14 34 0 0 9-11 20-17 20S6 31 7 22Z"/><path fill="#80c583" d="M13 8q8 0 11 5 1-6 10-7l-4 7 7 4-10 1-4 5-4-6-9-1 7-3Z"/></>,
  <><path fill="#8274aa" d="M24 6c16 0 21 29 12 33s-19 4-25 0S8 6 24 6Z"/><path fill="#f9f0de" d="M10 31c0-8 4-16 14-10 12-6 17 6 13 15-7 7-24 6-27-5Z"/></>,
  <><path fill="#fff3d7" d="M14 20h20l3 15c0 9-25 9-25 0Z"/><path fill="#fc8061" d="M5 23C2 8 24 1 35 10q9 6 8 13Z"/><path stroke="white" strokeWidth="5" d="M15 16v.3m11-5v.3m8 6v.3"/></>,
  <><path fill="#e8a863" d="M9 23c-13-20 40-20 30 0v15H9Z"/><path d="M14 21c-9-13 30-13 20 0v13H14Z" fill="#fff2cc" stroke="none"/></>,
  <path fill="#fbd45e" d="M21 8q3-6 6 0l4 9 10 1q7 1 2 6l-8 7 2 9q0 5-5 2l-8-5-9 5q-4 2-4-3l2-9-8-7q-3-4 2-5l10-1Z"/>,
  <><path fill="#ffe782" d="M32 6C-2 1-3 44 27 42q14-1 16-18Q27 29 32 6Z"/><path fill="#ffc278" d="m39 5 2 5 5 2-5 1-2 5-2-5-4-1 4-2Z"/></>,
];
export function Avatar({ style, size = 36 }: { style: number; size?: number }) {
  const i = style % motifs.length;
  const dy = i===8 ? 4 : i===5 ? -5 : i===4 ? -2 : 0;
  return <svg className="di-avatar" width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
    <g stroke="#382e43" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
      {motifs[i]}
      <g transform={"translate("+(i===11 ? -4 : 0)+" "+dy+")"}>
        <path stroke="#f59089" strokeWidth="3.3" d="M13 29h2m17 0h2"/>
        <path strokeWidth="2.8" d={i%4===2 ? "M16 26v1m12-1 4-1" : i%4===3 ? "M15 26q2-4 4 0m9 0q2-4 4 0" : "M17 25v2m13-2v2"}/>
        <path d={i%3===0 ? "M20 30q2 3 4 0 2 3 4 0" : i%3===1 ? "M21 30q3 4 6 0" : "M22 31q2-2 4 0"}/>
      </g>
    </g>
  </svg>;
}

/** Three collectible enamel pins for the post-game awards. */
export function Medal({kind}:{kind:"hunter"|"blamed"|"unnoticed"}) {
  return <svg className="di-medal" viewBox="0 0 88 62" fill="none" aria-hidden="true">
    <g stroke="#21192e" strokeWidth="2.8" strokeLinejoin="round" strokeLinecap="round">
      <path fill="#f8aa86" d="m27 30 13 6-7 22-5-9-10 1Zm33 0-13 6 7 22 5-9 10 1Z"/>
      <circle cx="44" cy="27" r="22" fill="#ffc35f"/><circle cx="44" cy="27" r="17" fill="#fff4cc" stroke="#a86231" strokeWidth="1.8"/>
      {kind==="hunter" ? <><circle cx="41" cy="24" r="8" fill="#a6deeb"/><path d="m48 30 7 7m-18-12 3-4" /></> :
      kind==="blamed" ? <><path d="m34 20 6-2m8 0 6 2M38 25v2m12-2v2m-10 8q4-5 8 0"/><path d="M32 28q-6 8 0 8t0-8Z" fill="#a6deeb"/></> :
      <><path fill="#8d7bb3" d="m31 24 13 2 13-2-3 9-10-2-10 2Z"/><path d="M37 28h2m10 0h2" stroke="white"/></>}
    </g><path d="M9 16v9m-4-5h8m62 13h8m-4-4v8M16 8l3 3m56 0-3 3" stroke="#ffd992" strokeWidth="2.5" strokeLinecap="round"/>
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
