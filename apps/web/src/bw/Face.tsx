import type { CSSProperties } from "react";
import { ROLES, type Edition, type Role } from "../../../../packages/millions/src/data.ts";
import { COLOR } from "./colors.ts";
export const A = "/assets/bw/";
export const art = (r: Role) => `${A}role-${r}.webp`;
/** 玩家头像；oh 是露馅的表情，撞身份、被点名、赔钱时换上 */
export const gang = (i: number, oh = false) => `${A}gang-${i % 9 + 1}${oh ? "-oh" : ""}.webp`;
export const scene = (id: string) => `${A}target-${id}.webp`;
export const images = (roles: Role[], n: number, targets: string[]) => [`${A}back.webp`, `${A}wad.webp`, ...roles.map(art), ...Array.from({ length: n }, (_, i) => [gang(i), gang(i, true)]).flat(), ...targets.map(scene)];
/** 一张身份牌。role 是 null 就是盖着的 */
export const Card = ({ role, plain, tone }: { role: Role | null; plain?: boolean; tone?: string }) => <span className="bw-card" data-up={role ? "" : undefined} data-tone={tone} aria-label={role ? ROLES[role].name : "盖着的身份"}><span className="bw-flip"><span className="bw-back"><img src={A + "back.webp"} alt=""/></span><span className="bw-front" style={role ? { background: COLOR[role] } : undefined}>{role && <><img src={art(role)} alt=""/>{!plain && <b>{ROLES[role].name}</b>}</>}</span></span></span>;
export const Chip = ({ role, children }: { role: Role; children?: React.ReactNode }) => <span className="bw-chip" style={{ "--c": COLOR[role] } as CSSProperties}>{children ?? ROLES[role].name}</span>;
export const skill = (r: Role, e: Edition) => ROLES[r][e] ?? "";
