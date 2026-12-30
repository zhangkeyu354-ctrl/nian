import { memo, type CSSProperties } from "react";
import { card, KW, WHEN, type Kw } from "../../../../packages/mindbug/src/cards.ts";
export const src = (name: string) => `/assets/mb/${name}.webp`;
/** 小牌的字条放不下全名的，用短名 */
const NICK: Record<number, string> = { 4: "变色龙", 9: "炸弹雪貂", 11: "狼人", 15: "袋鼠暴龙", 23: "鲨蟹狗章鱼", 27: "蜘蛛鸮", 31: "獠牙勒索", 36: "雪貂安抚", 37: "蛙人" };
export const nick = (id: number) => NICK[id] ?? card(id).name;
const ORDER: Kw[] = ["hunter", "sneaky", "frenzy", "poisonous", "tough"];
export const Pin = ({ k, off }: { k: Kw; off?: boolean }) => <img className="mb-pin" data-off={off || undefined} src={src("pin-" + k)} alt={KW[k].name + (off ? "（已经受伤）" : "")} draggable={false}/>;
const len = (s: string) => ({ "--len": Math.max(3.6, [...s].length) }) as CSSProperties;
const none = (e: { currentTarget: HTMLImageElement }) => { e.currentTarget.style.visibility = "hidden"; };
/** 一张牌分四层：背景（裁在框里）、铜边框、抠出来的生物（可以探出框外）、字条。p、kw 是场上算过加成以后的数 */
export const Card = memo(function Card({ id, big, p, kw, hurt, dim, on, stay }: { id: number; big?: boolean; p?: number; kw?: Kw[]; hurt?: boolean; dim?: boolean; on?: boolean; stay?: boolean }) {
  const d = card(id), now = p ?? d.power, ks = ORDER.filter(k => (kw ?? d.kw).includes(k)), tone = now > d.power ? "up" : now < d.power ? "down" : undefined;
  return <span className="mb-card" data-big={big || undefined} data-dim={dim || undefined} data-on={on || undefined} data-hurt={hurt || undefined} data-stay={stay || undefined} aria-label={`${d.name}，力量 ${now}${ks.length ? "，" + ks.map(k => KW[k].name).join("、") : ""}${hurt ? "，受伤了" : ""}${d.text ? "。" + (d.when ? WHEN[d.when] + "：" : "") + d.text : ""}`}>
    <span className="mb-pic"><img src={src(`c/${id}-bg`)} alt="" draggable={false} onError={none}/></span><img className="mb-ring" src={src(big ? "ring-b" : "ring-s")} alt="" draggable={false}/><img className="mb-beast" src={src(`c/${id}-fg`)} alt="" draggable={false} onError={none}/><img className="mb-plate" src={src(big ? "plate-b" : "plate-s")} alt="" draggable={false}/>
    <b className="mb-name" style={len(big ? d.name : nick(id))}>{big ? d.name : nick(id)}</b><span className="mb-gem" data-tone={tone}><img src={src("gem")} alt="" draggable={false}/><b key={now} data-two={now > 9 || undefined}>{now}</b></span>
    {big ? <span className="mb-text">{ks.length > 0 && <span className="mb-kws">{ks.map(k => <span key={k}><Pin k={k} off={hurt && k === "tough"}/>{KW[k].name}</span>)}</span>}{d.text ? <span>{d.when && <b>{WHEN[d.when]}：</b>}{d.text}</span> : !ks.length && <span className="mb-flat">没有特别的本事，就是力气大。</span>}</span> : <span className="mb-pins">{ks.map(k => <Pin key={k} k={k} off={hurt && k === "tough"}/>)}</span>}
  </span>;
});
export const Back = () => <span className="mb-card mb-back" aria-label="盖着的牌"><img src={src("back")} alt="" draggable={false}/></span>;
