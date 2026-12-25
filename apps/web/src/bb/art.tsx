import type { CSSProperties } from "react";
import { GEARS, RED, ROLES, YEL, type GearId, type Role, type WireView } from "../../../../packages/bomb-busters/src/engine.ts";
import { tagSay, tagText } from "./words.ts";

const at = "/assets/bb/";
export const pic = (id: string) => `${at}${id}.webp`, gearPic = (id: GearId) => pic("g" + id);
const ROLE_PIC: Record<Role, string> = { double: "double", radar: "g8", triple: "g3", walkie: "g2", xy: "g10" };
export const rolePic = (r: Role) => pic(ROLE_PIC[r]);
/** 五个座位的头盔颜色 */
export const COLORS = ["#c8432d", "#2b6ca6", "#c78d12", "#357f56", "#7a4f92"];
export const seatStyle = (i: number) => ({ "--c": COLORS[i % 5] }) as CSSProperties;
export const short = (name: string) => name.replace(/^电脑·/, "");
export const Pic = ({ src, className = "", alt = "" }: { src: string; className?: string; alt?: string }) => <img className={className} src={src} alt={alt} draggable={false} decoding="async"/>;
export const Hat = ({ i, className = "" }: { i: number; className?: string }) => <Pic className={"bb-hat " + className} src={pic("h" + i % 5)}/>;
export const gearName = (id: GearId) => GEARS[id].name, roleName = (r: Role) => ROLES[r].name;
export const wireVal = (w: { c?: "b" | "r" | "y"; v?: number }) => w.c === undefined ? 0 : w.c === "b" ? w.v! : w.c === "y" ? YEL : RED;
const label = (w: WireView) => w.c === undefined ? "盖着" : w.c === "b" ? `蓝线 ${w.v}` : w.c === "y" ? "黄线" : "红线";
/** 一个接线端子。tall 是自己手里的，高一截，看得见整段线。 */
export function Tile({ w, tall, state, pos, danger, press }: { w: WireView; tall?: boolean; state?: "ok" | "on" | "dim" | "same"; pos: number; danger?: boolean; /** 键盘按下时才用；手指和鼠标由整排来管 */ press?: () => void }) {
  const k = w.c ?? "h", src = pic(`${tall ? "w" : "s"}-${k}${w.cut ? "c" : ""}`), bad = danger && w.c === "b";
  return <button type="button" className="bb-tile" data-wire={w.id} data-k={k} data-cut={w.cut || undefined} data-tall={tall || undefined} data-state={state} data-flip={w.flip || undefined} tabIndex={state === "ok" || state === "on" ? 0 : -1} aria-pressed={state === "on"} aria-label={`第 ${pos + 1} 根，${label(w)}${w.cut ? "，剪过了" : ""}${w.tags.map(t => "，提示" + tagSay(t)).join("")}${w.x ? "，带 X" : ""}`} onClick={e => { if (!e.detail) press?.(); }}>
    <span className="bb-body"><Pic src={src}/>{w.c === "b" && <b>{w.v}</b>}{bad && <Pic className="bb-danger" src={pic("bang")}/>}{w.x && <i className="bb-x">×</i>}{w.flip && w.c === undefined && <i className="bb-eye">反</i>}</span>
    {w.tags.length > 0 && <span className="bb-tags" data-n={w.tags.length}>{w.tags.map((t, i) => <i key={i} data-k={t.k} data-y={t.v === YEL && t.k === "n" || undefined}>{tagText(t)}</i>)}</span>}
  </button>;
}
