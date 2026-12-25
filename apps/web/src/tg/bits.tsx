import type { CSSProperties, ReactNode } from "react";
import { cardText, CATS, catOf, handText, isJoker, JACK, kickText, rankOf, rankText, suitOf, SUITS, type Card as C } from "../../../../packages/the-gang/src/poker.ts";
import { ROUNDS } from "../../../../packages/the-gang/src/data.ts";

export const A = "/assets/tg/";
export const Pic = ({ n, className, style }: { n: string; className?: string; style?: CSSProperties }) => <img src={`${A}${n}.webp`} alt="" draggable={false} className={className} style={style}/>;
/** 十个座位对应十位帮派成员，颜色跟着衣服走 */
export const HUE = ["#c23b34", "#d9a02a", "#2f6f9e", "#2f8a63", "#7a62ac", "#d06a2e", "#4a525a", "#3f9ab0", "#93703f", "#c9628a"];
export const hue = (i: number) => ({ "--hue": HUE[(i + 10) % 10] }) as CSSProperties;
export const Face = ({ i, className }: { i: number; className?: string }) => <span className={"tg-face " + (className ?? "")} style={hue(i)}><Pic n={"p" + (i + 10) % 10}/></span>;

export const PIP = ["M0-10C6-3 10 0 10 4.500 10 8 7 10 4.500 10 2.800 10 1.500 9.200.8 8L2.500 13H-2.500L-.8 8C-1.500 9.200-2.800 10-4.500 10-7 10-10 8-10 4.500-10 0-6-3 0-10Z", "M0 11C-6 5-10.500 1-10.500-4-10.500-7.500-8-9.500-5.300-9.500-2.800-9.500-.9-8.200 0-6 .9-8.200 2.800-9.500 5.300-9.500 8-9.500 10.500-7.500 10.500-4 10.500 1 6 5 0 11Z", "M0-11.500 8.500 0 0 11.500-8.500 0Z", "M0-10.500A4.800 4.800 0 0 1 4.300-3.600 4.800 4.800 0 1 1 1.200 4.800L2.600 12H-2.600L-1.200 4.800A4.800 4.800 0 1 1-4.300-3.600 4.800 4.800 0 0 1 0-10.500Z"];
export const Pip = ({ s, className }: { s: number; className?: string }) => <svg className={"tg-pip " + (className ?? "")} data-s={s} viewBox="-13 -13 26 27" aria-hidden="true"><path d={PIP[s]}/></svg>;

/** 牌面当中的大花色：外形、一圈留白的细线、里面再压一个小的，像刻版印出来的 */
export const BigPip = ({ s, ace }: { s: number; ace?: boolean }) => <svg className="tg-pip big" data-s={s} data-ace={ace || undefined} viewBox="-13 -13 26 27" aria-hidden="true"><path d={PIP[s]}/><path className="cut" d={PIP[s]} transform="translate(0 .2) scale(.8)"/><path className="eye" d={PIP[s]} transform={`translate(0 ${s === 0 ? 2.5 : s === 1 ? -.6 : s === 3 ? .6 : 0}) scale(.27)`}/><path className="shine" d={PIP[s]}/></svg>;

/** 一张牌，大小由 --w 决定。c 是 null 就是牌背；flip 是从背面翻过来（先等 wait 毫秒） */
export function Card({ c, flip, wait = 0, lit, dim, className, style }: { c: C | null; flip?: boolean; wait?: number; lit?: boolean; dim?: boolean; className?: string; style?: CSSProperties }) {
  const cls = "tg-card " + (className ?? ""), st = { ...style, "--wait": wait + "ms" } as CSSProperties;
  if (c === null) return <span className={cls} data-back style={st} role="img" aria-label="扣着的牌"/>;
  const s = suitOf(c), r = isJoker(c) ? 0 : rankOf(c);
  return <span className={cls} data-s={isJoker(c) ? "joker" : s} data-flip={flip || undefined} data-lit={lit || undefined} data-dim={dim || undefined} style={st} role="img" aria-label={cardText(c)}>
    <span className="tg-ix"><b data-ten={r === 10 || undefined}>{isJoker(c) ? "丑" : rankText(r)}</b>{s >= 0 && !isJoker(c) && <Pip s={s}/>}</span>
    {c === JACK ? <Pic n="s7" className="tg-jack"/> : isJoker(c) ? <Pic n="s9" className="tg-jack"/> : r >= 11 && r <= 13 ? <img className="tg-court" src={`${A}court-${"JQK"[r - 11]}${s}.svg`} alt="" draggable={false}/> : <BigPip s={s} ace={r === 14 || r === 1}/>}
  </span>;
}
/** 文字大小的小牌，写在人名旁边 */
export const Mini = ({ c, lit }: { c: C; lit?: boolean }) => <span className="tg-mini" data-s={suitOf(c)} data-lit={lit || undefined} role="img" aria-label={cardText(c)}>{rankText(rankOf(c))}{suitOf(c) >= 0 && <Pip s={suitOf(c)}/>}</span>;

export const RC = ["", "w", "y", "o", "r"];
export const starName = (r: number, star: number) => `${ROUNDS[r]}色 ${star} 星`;
export const Chip = ({ r, star, dark, className }: { r: number; star: number; dark?: boolean; className?: string }) => <span className={"tg-chip " + (className ?? "")} data-r={r} data-dark={dark || undefined} role="img" aria-label={starName(r, star) + (dark ? "，暗面" : "")}><Pic n={`c-${RC[r]}${dark ? "d" : ""}`}/><b>{star}</b><i aria-hidden="true">★</i></span>;
/** 飞过去的那枚筹码不归 React 管，直接拼出来 */
export const chipHtml = (r: number, star: number, dark?: boolean) => r ? `<span class="tg-chip" data-r="${r}"${dark ? " data-dark" : ""}><img src="${A}c-${RC[r]}${dark ? "d" : ""}.webp" alt=""><b>${star}</b><i>★</i></span>` : `<span class="tg-exit"><img src="${A}c-exit.webp" alt=""><b>撤退</b></span>`;
export const Exit = () => <span className="tg-exit" role="img" aria-label="撤退筹码"><Pic n="c-exit"/><b>撤退</b></span>;
/** 过去几轮拿过的筹码，缩成一枚小圆点 */
export const Dot = ({ r, star }: { r: number; star: number | null }) => <span className="tg-dot" data-r={r} data-none={star === null || undefined} aria-label={star === null ? "收走了" : starName(r, star)}>{star ?? "?"}</span>;

export const Hand = ({ k }: { k: number }) => { const kick = kickText(k); return <span className="tg-hand-name"><b>{handText(k)}</b>{kick && <small>带 {kick}</small>}</span>; };
export const catName = (k: number) => CATS[catOf(k)];
/** 句子里的牌，用自己的颜色 */
export const word = (c: C): ReactNode => c === JACK ? "没有花色的 J" : <span className="tg-word" data-s={suitOf(c)}>{SUITS[suitOf(c)]}{rankText(rankOf(c))}</span>;
