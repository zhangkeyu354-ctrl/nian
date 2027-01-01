import { memo, type CSSProperties } from "react";
import { label, order, rank } from "../../../../packages/guandan/src/cards.ts";
export const src = (name: string) => `/assets/gd/${name}.webp`;
const PIP = ["M50 6C38 27 10 40 10 63c0 14 10 22 21 22 6 0 11-3 14-7-1 8-4 13-9 17h28c-5-4-8-9-9-17 3 4 8 7 14 7 11 0 21-8 21-22C90 40 62 27 50 6z", "M50 92C36 74 8 58 8 34 8 19 19 9 31 9c9 0 16 5 19 13C53 14 60 9 69 9c12 0 23 10 23 25 0 24-28 40-42 58z", "M50 7a20 20 0 0 1 17 31 20 20 0 1 1-11 35c1 10 4 16 9 21H35c5-5 8-11 9-21a20 20 0 1 1-11-35A20 20 0 0 1 50 7z", "M50 4C59 22 70 37 84 50 70 63 59 78 50 96 41 78 30 63 16 50 30 37 41 22 50 4z"];
export const Pip = ({ s, className }: { s: number; className?: string }) => <svg className={className} viewBox="0 0 100 100" data-red={s === 1 || s === 3 || undefined} aria-hidden="true"><path d={PIP[s]}/></svg>;
/** 牌心的大花色：墨线勾边，里面刻一圈细线，和人头牌一个刻法 */
const Big = ({ s }: { s: number }) => <svg className="gd-pip" viewBox="-5 -5 110 110" data-s={"SHCD"[s]} aria-hidden="true"><path d={PIP[s]}/><path d={PIP[s]} transform="translate(50 52) scale(.7) translate(-50 -52)"/></svg>;
const SUIT = ["黑桃", "红桃", "梅花", "方块"];
export const nameOf = (k: number) => { const r = rank(k); return r > 14 ? label(r) : SUIT[k & 3] + label(r); };
/** 一张牌。kind 是牌面，as 是逢人配当成了什么 */
export const Face = memo(function Face({ kind, as, lv, big }: { kind: number; as?: number; lv: number; big?: boolean }) {
  const show = as ?? kind, r = rank(show), joker = r > 14, s = show & 3, own = rank(kind), wild = !joker && own === lv && (kind & 3) === 1, person = r > 10 && r < 14, red = joker ? r === 17 : s === 1 || s === 3;
  return <span className="gd-face" data-red={red || undefined} data-level={!joker && order(own, lv) === 15 || undefined} data-wild={wild || undefined} data-as={as !== undefined && as !== kind || undefined} data-joker={joker || undefined} data-big={big || undefined}>
    {joker ? <><b className="gd-ix gd-king"><i>{r === 17 ? "大" : "小"}</i><i>王</i></b><img className="gd-man" src={src(r === 17 ? "joker-b" : "joker-s")} alt="" draggable={false}/></>
      : <><b className="gd-ix" data-ten={r === 10 || undefined}><i>{label(r)}</i><Pip s={s}/></b>{person ? <img className="gd-man" src={src("jqk"[r - 11] + "SHCD"[s])} alt="" draggable={false}/> : <Big s={s}/>}</>}
    {wild && <em>配</em>}</span>;
});
export const Back = ({ style }: { style?: CSSProperties }) => <span className="gd-face gd-back" style={style} aria-hidden="true"/>;
