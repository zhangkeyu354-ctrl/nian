import type { CSSProperties } from "react";
import { CARDS, type Role } from "../../../../packages/mascarade/src/data.ts";
export const A = "/assets/mq/";
export const mask = (r: Role) => `${A}mask-${r}.webp`;
export const guest = (i: number) => `${A}guest-${i % 12 + 1}.webp`;
export const images = (roles: Role[], n: number) => [...["back", "coin", "tray", "kerchief"].map(x => A + x + ".webp"), ...Array.from({ length: n }, (_, i) => guest(i)), ...new Set(roles.map(mask))];
/** 一张面具牌。role 是 null 就是盖着的 */
export function Card({ role, hot, tone }: { role: Role | null; hot?: boolean; tone?: "true" | "false" }) {
  return <span className="mq-card" data-up={role ? "" : undefined} data-hot={hot || undefined} data-tone={tone} aria-label={role ? CARDS[role].name : "盖着的面具"}><span className="mq-turn"><span className="mq-back"><img src={A + "back.webp"} alt=""/></span><span className="mq-front">{role && <><img src={mask(role)} alt=""/><b>{CARDS[role].name}</b></>}</span></span></span>;
}
/** 一摞硬币，在 10 枚和 13 枚的高度各有一道刻度 */
export function Stack({ n }: { n: number }) { const show = Math.min(n, 18); return <span className="mq-stack" style={{ "--n": show } as CSSProperties} aria-hidden="true"><i className="ten"/><i className="goal"/>{Array.from({ length: show }, (_, i) => <span key={i} style={{ "--i": i } as CSSProperties}/>)}</span>; }
