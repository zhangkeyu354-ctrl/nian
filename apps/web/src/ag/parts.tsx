import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import type { Goods as Amounts } from "../../../../packages/agricola/engine/index.mjs";
import { cardName, maybe, metaOf, Rich, say, type CardMeta } from "./words.ts";

/** 五、六人局才用到后两种颜色。 */
/** 两人一队时两队的名字 */
export const TEAM = ["甲", "乙"];
export const SEAT = ["#c8372d", "#2f7fbd", "#3d3a38", "#d6a11d", "#3f8f3a", "#7a4aa3"];
export const COLORS: Record<string, string> = { red: SEAT[0], blue: SEAT[1], black: SEAT[2], yellow: SEAT[3], green: SEAT[4], purple: SEAT[5] };
export const tint = (color: string | undefined) => ({ "--seat": COLORS[color ?? ""] ?? "#666" }) as CSSProperties;

export const Bit = ({ k, size = 22 }: { k: string; size?: number }) => <i className="ag-bit" data-bit={k} style={{ width: size, height: size }} aria-hidden="true"/>;
export const wood = (k: string, color?: string) => `url("/assets/agricola/stage/${k}-${COLORS[color ?? ""] ? color : "natural"}.webp")`;
/** 玩家颜色的木人、畜栏。 */
export const Piece = ({ k, color, size = 24, baby, n = 0 }: { k: "farmer" | "stable"; color?: string; size?: number; baby?: boolean; n?: number }) => <i className="ag-piece" data-piece={k} data-baby={baby || undefined} style={{ ...tint(color), "--n": n, width: size, height: size, backgroundImage: wood(k, color) } as CSSProperties} aria-hidden="true"/>;
export const GOODS = ["food", "wood", "clay", "reed", "stone", "grain", "vegetable", "sheep", "boar", "cattle", "horse", "fuel", "fruit", "cider", "begging"] as const;
/** 一排货物。amount 大于 many 时写数字，不然一个个画。 */
export function Pile({ of, size = 20, many = 0 }: { of: Amounts; size?: number; many?: number }) {
  const list = GOODS.filter(k => of[k]); if (!list.length) return null;
  return <span className="ag-pile" role="img" aria-label={list.map(k => of[k] + " " + say("resources." + k)).join("，")}>{list.map(k => of[k]! <= many ? Array.from({ length: of[k]! }, (_, i) => <Bit key={k + i} k={k} size={size}/>) : <span key={k}><Bit k={k} size={size}/><b>{of[k]}</b></span>)}</span>;
}

export function Sheet({ title, close, children, wide, note }: { title: string; close: () => void; children: ReactNode; wide?: boolean; note?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const old = document.activeElement as HTMLElement | null; ref.current?.focus(); const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(); }; addEventListener("keydown", key); return () => { removeEventListener("keydown", key); old?.focus?.(); }; }, []);
  return <div className="ag-mask" onClick={e => { if (e.target === e.currentTarget) close(); }}>
    <div className="ag-sheet" data-wide={wide || undefined} role="dialog" aria-modal="true" aria-label={title} ref={ref} tabIndex={-1}>
      <header><h2>{title}</h2>{note}<button type="button" className="ag-btn quiet" onClick={close}>关闭</button></header><div className="ag-sheet-body">{children}</div>
    </div></div>;
}

const MAJOR: Record<string, number> = { Fireplace1: 0, Fireplace2: 1, Fireplace3: 1, CookingHearth1: 2, CookingHearth2: 3, CookingHearth3: 3, ClayOven: 4, ClayOven2: 4, StoneOven: 5, StoneOven2: 5, Joinery: 6, Joinery2: 6, Pottery: 7, Pottery2: 7, Basket: 8, Basket2: 8, Well: 9, Well2: 9 };
/** 两张灌溉大改良没有清楚的原图，借用旧牌里的蒸馏器和酒桶。 */
const LEND: Record<string, string> = { Major_Water_FoodPress: "C059", Major_Water_FermentationVat: "A062" };
export const art = (c: CardMeta) => LEND[c.id] ?? (c.id.startsWith("Major_Mill_") ? "water-" + c.id.slice(6) : c.deck === "major" ? c.number > 100 ? `mj-M${String(c.number - 100).padStart(3, "0")}` : "major-" + (MAJOR[c.id.slice(6)] ?? 0) : c.deck + String(c.number).padStart(3, "0"));
const kindOf = (c: CardMeta) => c.type === "playerAction" ? c.playerActionCardType ?? "minor" : c.type ?? "minor";
export const KIND = { occupation: "职业", minor: "小改良", major: "主要改良" } as const;
/** 牌价可能是一份材料，也可能是「材料，或者交回一张旧牌」，还可能几种价任选。 */
export function prices(c: CardMeta): Amounts[] {
  const raw = c.cost as (Amounts & { fee?: Amounts }) | undefined, main = raw?.fee ?? raw ?? {};
  return [...(Object.values(main).some(Boolean) ? [main as Amounts] : []), ...(c.altCosts ?? [])];
}
const returns = (c: CardMeta) => (c.cost as { cards?: { list: string[] } } | undefined)?.cards?.list ?? [];

/** 一张牌。small 只有画、名字和价钱；点开才有全文。 */
export function Card({ id, big, picked, off, able, onClick, badge, children }: { id: string; /** 现在就能打出 */ able?: boolean; big?: boolean; picked?: boolean; off?: boolean; onClick?: () => void; badge?: ReactNode; children?: ReactNode }) {
  const c = metaOf(id); if (!c) return <span className="ag-card back" data-card={id}>牌</span>;
  const kind = kindOf(c), cost = prices(c), name = cardName(id), need = maybe(`cardFaces.${id}.prerequisite`), Tag = onClick ? "button" : "article";
  return <Tag type={onClick ? "button" : undefined} className="ag-card" data-kind={kind} data-big={big || undefined} data-picked={picked || undefined} data-off={off || undefined} data-able={able || undefined} data-card={id} aria-pressed={onClick && picked !== undefined ? picked : undefined} onClick={onClick} aria-label={onClick ? `${KIND[kind]}：${name}` : undefined}>
    <span className="ag-card-top">{need && (big ? <em>{need}</em> : <em data-need title={need}>条件</em>)}<span className="ag-cost">{cost.map((g, i) => <span key={i}>{i > 0 && <small>或</small>}<Pile of={g} size={big ? 22 : 15} many={big ? 5 : 0}/></span>)}{big && returns(c).length > 0 && <small>或交回火炉</small>}</span></span>
    <span className="ag-card-art" style={{ backgroundImage: `url("/assets/agricola/card/${art(c)}.webp")` }}/>
    {!!c.vp && <b className="ag-vp" aria-label={c.vp + " 分"}>{c.vp}</b>}
    <strong>{name}</strong>
    {big && <span className="ag-card-text"><Rich text={maybe(`cardFaces.${id}.description`).trim()}/>{maybe(`cardFaces.${id}.rules`) && <small><Rich text={maybe(`cardFaces.${id}.rules`)}/></small>}</span>}
    {big && <footer><span>{KIND[kind]}{c.players ? ` · ${c.players} 人` : ""}{c.passing ? " · 打出后传给左手玩家" : ""}</span><span>{c.deck === "major" ? "" : c.deck + " " + String(c.number).padStart(3, "0")}</span></footer>}
    {badge && <span className="ag-badge">{badge}</span>}{children}
  </Tag>;
}
export function ParentCard({ id, picked, onClick }: { id: string; picked?: boolean; onClick?: () => void }) {
  const father = id.startsWith("PS"), Tag = onClick ? "button" : "article";
  return <Tag type={onClick ? "button" : undefined} className="ag-parent" data-picked={picked || undefined} aria-pressed={onClick ? !!picked : undefined} onClick={onClick}>
    <span className="ag-parent-art" style={{ backgroundImage: `url("/assets/agricola/card/${id}.webp")` }}/><strong>{father ? "父亲" : "母亲"}</strong>
    <span className="ag-card-text">{father ? [1, 2, 3].map(t => { const need = maybe(`parentFaces.${id}.rewards.${t}.requirement`); return need && <span key={t} className="ag-tier"><b>{t}</b><span>{need}<br/><small>{maybe(`parentFaces.${id}.rewards.${t}.reward`)}</small></span></span>; }) : <Rich text={maybe(`parentFaces.${id}.text`)}/>}</span>
  </Tag>;
}
