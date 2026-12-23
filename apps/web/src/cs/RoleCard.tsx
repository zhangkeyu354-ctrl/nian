/** 身份牌：按住才翻开，松手盖回。同伴、目击到的人也只在按住时显示，旁边的人瞄不到。 */
import { useState, type CSSProperties } from "react";
import RoleEmblem, { roleCamp, roleDuty } from "./RoleEmblem.tsx";
import { cue } from "./sfx.ts";
import { ROLE, isEvil, type View } from "./types.ts";

export function useHoldOpen() {
  const [open, setOpen] = useState(false);
  const on = () => { if (!open) { setOpen(true); cue("page"); } }, off = () => setOpen(false);
  return [open, { onPointerDown: (e: React.PointerEvent) => { if (!e.button) on(); }, onPointerUp: off, onPointerCancel: off, onPointerLeave: off, onContextMenu: (e: React.MouseEvent) => e.preventDefault(), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); on(); } }, onKeyUp: off, onBlur: off }] as const;
}
export function RoleCard({ v, open, name }: { v: View; open: boolean; name: (seat: number) => string }) {
  const show = open || v.myRole === "forensic";
  return <div className={"cs-role" + (show ? " open" : "") + (show && isEvil(v.myRole) ? " evil" : "")}>
    <div className="cs-role-in">
      <div className="cs-role-back" aria-hidden={show}><b>按住看身份</b><small>松手就盖回去，别让旁边的人看到</small></div>
      <div className="cs-role-front" aria-hidden={!show} style={show ? { "--role-art": `url(/assets/crime-scene/roles/role-${v.myRole}.webp)` } as CSSProperties : undefined}>{show && <>
        <RoleEmblem role={v.myRole} /><div><small>{roleCamp[v.myRole]}</small><b>{ROLE[v.myRole]}</b><span>{roleDuty[v.myRole]}</span>
          {v.evilPartnerSeat !== undefined && <em>你的同伴：{name(v.evilPartnerSeat)}{v.answer && `　真相：${v.answer.means} + ${v.answer.clue}`}</em>}
          {v.witnessCandidates && <em>你看到的两个坏人：{v.witnessCandidates.map(name).join("、")}（不知道谁是凶手）</em>}</div></>}</div>
    </div>
  </div>;
}
