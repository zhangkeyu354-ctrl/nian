import { memo, type CSSProperties } from "react";
import { CARDS, type Kind } from "../../../../packages/muffin-time/src/cards.ts";

export const KIND_NAME: Record<Kind, string> = { action: "行动", trap: "陷阱", counter: "反击" };
export const src = (name: string) => `/assets/mt/${name}.webp`;
/** 三种牌各有一枚珐琅章，不靠颜色也分得清：行动是闪电，陷阱是捕兽夹，反击是盾 */
export const Pin = ({ kind }: { kind: Kind }) => <img className="mt-pin" src={src("pin-" + kind[0])} alt={KIND_NAME[kind]} draggable={false}/>;

/** c 是牌在牌表里的序号。big 才写完整效果；小牌只写一句短的 */
export const Card = memo(function Card({ c, big, dim, on, style }: { c: number; big?: boolean; dim?: boolean; on?: boolean; style?: CSSProperties }) {
  const f = CARDS[c], len = [...f.name].reduce((n, x) => n + (/[ -~…]/.test(x) ? .6 : 1), 0);
  return <span className="mt-card" data-kind={f.kind} data-big={big || undefined} data-long={big && f.text.length > 32 || undefined} data-dim={dim || undefined} data-on={on || undefined} style={style} aria-label={`${KIND_NAME[f.kind]}：${f.name}。${f.text}`}>
    <img className="mt-art" src={src("c/" + f.id)} alt="" loading="lazy" draggable={false} onError={e => { e.currentTarget.src = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=="; }}/>
    <b className="mt-title" style={{ "--len": Math.max(4.4, len) } as CSSProperties}>{f.name}</b>
    <span className="mt-cup" style={{ backgroundImage: `url(${src("band-" + f.kind[0])})` }}>{big ? <em>{f.text}</em> : <i style={{ "--len": Math.max(4.6, [...f.tag].length) } as CSSProperties}>{f.tag}</i>}<Pin kind={f.kind}/></span>
  </span>;
});
export const Back = ({ style }: { style?: CSSProperties }) => <span className="mt-card mt-back" style={style} aria-label="盖着的牌"><img src={src("back")} alt="" draggable={false}/></span>;
