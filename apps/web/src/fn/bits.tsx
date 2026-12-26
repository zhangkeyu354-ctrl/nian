import type { CSSProperties } from "react";
import { kindOf, SPECIES } from "../../../../packages/cubirds/src/data.ts";
import { tally } from "../../../../packages/cubirds/src/engine.ts";

export const A = "/assets/fn/";
/** 五个座位对应五间鸟屋 */
export const HUE = ["#d8503f", "#2f7fc4", "#d99a16", "#3b9a5c", "#8a62c8"];
export const hue = (i: number) => ({ "--hue": HUE[(i + 5) % 5] }) as CSSProperties;
export const House = ({ i, className }: { i: number; className?: string }) => <img className={"fn-house " + (className ?? "")} src={`${A}h${(i + 5) % 5}.webp`} alt="" draggable={false}/>;
export const Head = ({ k, className }: { k: number; className?: string }) => <img className={"fn-head " + (className ?? "")} src={`${A}k${k}.webp`} alt="" draggable={false}/>;
export const src = (c: number) => `${A}b${c}.webp`;
export const bird = (k: number) => SPECIES[k].name;

/** 一张鸟牌，大小由 --w 决定。左上角是小群张数，右上角是大群张数 */
export function Card({ c, className, style, ...rest }: { c: number; className?: string; style?: CSSProperties; "data-c"?: number; "data-grab"?: true; "data-ghost"?: true; "data-top"?: true }) {
  const s = SPECIES[kindOf(c)];
  return <span className={"fn-card " + (className ?? "")} data-k={kindOf(c)} style={style} role="img" aria-label={s.name} {...rest}><img src={src(c)} alt="" draggable={false}/><b className="fn-lo">{s.small}</b><b className="fn-hi">{s.big}</b></span>;
}
/** 收藏：八种鸟各几只。收到的亮着，满三只的描金边 */
export function Nest({ kept, seat, onPick, can }: { kept: number[]; seat: number; onPick?: (kind: number) => void; can?: boolean }) {
  const n = tally(kept);
  return <span className="fn-nest" role="group" aria-label="收藏">{n.map((x, k) => { const body = <><Head k={k}/>{/* 亮着就是有一只，两只起才写数字，免得数字盖住鸟 */}{x > 1 && <b key={x}>{x}</b>}</>, p = { "data-spot": `kept-${seat}-${k}`, "data-has": x > 0 || undefined, "data-three": x >= 3 || undefined, "aria-label": `${bird(k)} ${x} 只` }; return onPick ? <button type="button" key={k} {...p} data-can={can && x > 0 || undefined} onClick={() => onPick(k)}>{body}</button> : <span key={k} role="img" {...p}>{body}</span>; })}</span>;
}
/** 离两条赢法各有多远 */
export const goals = (kept: number[]) => { const n = tally(kept); return { kinds: n.filter(x => x > 0).length, threes: n.filter(x => x >= 3).length }; };
export const short = (name: string) => name.replace(/^电脑·/, "");
