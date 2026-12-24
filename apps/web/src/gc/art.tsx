import type { CSSProperties } from "react";
import { COVERS, EQUIPS, KINDS, PROMOS, type CardView, type CoverId, type EquipId, type Kind, type PromoId } from "../../../../packages/good-cop/src/engine.ts";

const at = "/assets/gc/";
export const item = (id: string) => `${at}i-${id}.webp`, person = (id: string) => `${at}p-${id}.webp`;
/** 八个座位的衣服颜色 */
export const COLORS = ["#2f62ad", "#b5382f", "#3f8a4e", "#c98f1f", "#7a4fa0", "#24797d", "#c9622a", "#4a5568"];
export const seatStyle = (i: number) => ({ "--c": COLORS[i % 8] }) as CSSProperties;
export const short = (name: string) => name.replace(/^电脑·/, "");
export const Pic = ({ src, className = "", alt = "" }: { src: string; className?: string; alt?: string }) => <img className={className} src={src} alt={alt} draggable={false} decoding="async"/>;
export const face = (k: Kind) => k === "agent" || k === "kingpin" ? person(k) : item(k);
const MARK: Record<Kind, string> = { honest: "忠", crooked: "变", agent: "探", kingpin: "头" };

/** 一张底细。big 是手里的大牌；小牌盖着时，看过的只在牌背上留一个记号。 */
export function Id({ c, at: i, seat, big, cover, open }: { c: CardView; at?: number; seat?: number; big?: boolean; cover?: CoverId | null; /** 不管盖没盖，正面朝我 */ open?: boolean }) {
  const shown = !!c.k && (c.up || !!open);
  return <span className="gc-id" data-card={seat === undefined ? undefined : `${seat}:${i}`} data-k={c.k ?? undefined} data-shown={shown || undefined} data-up={c.up || undefined} data-big={big || undefined}>
    <span className="gc-turn"><span className="gc-back"><Pic src={at + "badge.webp"}/>{!c.up && c.k && !shown && <i data-k={c.k}>{MARK[c.k]}</i>}</span>
      <span className="gc-front">{c.k && <><span className="gc-pic"><Pic src={face(c.k)}/></span><b>{big ? KINDS[c.k] : MARK[c.k]}</b></>}</span></span>
    {c.as && big && <em className="gc-as">算{KINDS[c.as]}</em>}{c.taint && <Pic className="gc-taint" src={item("TaintedEvidence")} alt="做了手脚"/>}{c.wound && <Pic className="gc-wound" src={at + "bandage.webp"} alt="受伤"/>}
    {cover && <span className="gc-lid"><Pic src={person(cover)} alt={"卧底：" + COVERS[cover].name}/>{big && <b>{COVERS[cover].name}</b>}</span>}</span>;
}
/** 一张装备牌 */
export const Gear = ({ id, big }: { id: EquipId | null; big?: boolean }) => <span className="gc-gear" data-big={big || undefined} data-back={id ? undefined : true}>{id ? <><span className="gc-pic"><Pic src={item(id)}/></span><b>{EQUIPS[id].name}</b></> : <Pic src={at + "badge.webp"}/>}</span>;
/** 弹出来看清楚的一张大牌 */
export function Big({ kind, id }: { kind: "gear" | "cover" | "promo" | "id"; id: string }) {
  const d = kind === "gear" ? EQUIPS[id as EquipId] : kind === "cover" ? COVERS[id as CoverId] : kind === "promo" ? PROMOS[id as PromoId] : { name: KINDS[id as Kind], text: "", en: "" };
  return <span className="gc-bigcard" data-kind={kind} data-k={kind === "id" ? id : undefined}><span className="gc-pic"><Pic src={kind === "gear" ? item(id) : kind === "id" ? face(id as Kind) : person(id)}/></span><b>{d.name}</b>{d.text && <p>{d.text}</p>}</span>;
}
export const Bust = ({ i, zombie, out, src }: { i: number; zombie?: boolean; out?: boolean; src?: string }) => <span className="gc-bust" data-out={out || undefined} data-zombie={zombie || undefined} style={seatStyle(i)}><Pic src={src ?? person((zombie ? "zom" : "cop") + i % 8)}/></span>;
