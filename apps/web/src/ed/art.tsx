import type { CSSProperties } from "react";
import { FIELDS, INFO, type AnyRecipe, type Card as C, type Cell, type Col, type Eid, type FieldId, type Seatcol, type Stage, type StarSrc } from "../../../../packages/eternal-decks/src/engine.ts";
export const A = (p: string) => `/assets/ed/${p}.webp`;
export const HUE: Record<Seatcol, string> = { R: "#e2606a", B: "#5aa4dc", G: "#55bd84", Y: "#efbf42" };
export const seatStyle = (c: Seatcol | undefined) => ({ "--me": c ? HUE[c] : "#b8a8e4" }) as CSSProperties;
export const Img = ({ s, className, alt = "" }: { s: string; className?: string; alt?: string }) => <img src={A(s)} className={className} alt={alt} draggable={false} decoding="async"/>;
/** 能力牌下边那行短字 */
export const SHORT: Record<string, string> = { A: "拿星星", B1: "全桌亮牌", B2: "恢复爱心", B3: "做颗宝石", C1: "捡稀有牌", C2: "换场上牌", C3: "从河里拿", C4: "抽三张", KJ: "三同宝石", KS: "重新发牌", KH: "爱心回满" };
export const shortOf = (a: string | undefined) => !a ? "没有效果" : SHORT[a] ?? SHORT[a[0]] ?? "";
const NAMES: Record<string, string> = { R: "红", B: "蓝", G: "绿", Y: "黄", P: "紫", RG: "红绿", BY: "蓝黄" };
export const cardName = (c: C) => c.k === "n" ? `${NAMES[c.c!]} ${c.n}` : c.k === "r" ? "稀有牌" : c.k === "s" ? `${NAMES[c.c!]}骷髅` : c.k === "w" ? "白骷髅" : c.k === "a" ? `能力牌「${shortOf(c.a)}」` : "盖着的牌";
const isE = (o: string) => /^[A-F][1-4]$/.test(o);
/** 牌背。E、F 两族的牌都是随机牌 */
export const backSrc = (o: string) => "m/b-" + (o[0] === "k" ? "k" : o === "p" ? "P" : isE(o) && o[0] > "D" ? "x" : o);
function face(c: C, big: boolean, lr?: [Col, Col]) {
  const p = big ? "k/" : "m/";
  if (c.k === "n") { const s = lr ? lr[0] === lr[1] ? lr[0] : lr.join("") : c.c!; return `${p}n-${s}${c.n}`; }
  if (c.k === "r") return p + "r"; if (c.k === "s") return `${p}s-${c.c}`; if (c.k === "w") return p + "s-W"; if (c.k === "a") return `${p}a-${c.a ?? "K0"}`; return backSrc(c.o);
}
/** big 是手牌、详情用的大图，场上用数字更大的小图 */
export function Card({ c, lr, big, down }: { c: C; lr?: [Col, Col]; big?: boolean; down?: boolean }) {
  if (down) return <span className="ed-card" role="img" aria-label="盖着当稀有牌"><Img s={big ? "k/r" : "m/r"}/></span>;
  return <span className="ed-card" data-k={c.k} data-big={big || undefined} role="img" aria-label={cardName(c)}><Img s={face(c, !!big, lr)}/>{c.k === "a" && big && <b>{shortOf(c.a)}</b>}</span>;
}
/** 场上一格 */
export const Laid = ({ x }: { x: Cell }) => x.camp ? <span className="ed-card" role="img" aria-label="营地牌"><Img s="m/camp"/></span> : x.card ? <Card c={x.card} lr={x.lr} down={x.face}/> : null;
export const Field = ({ f }: { f: FieldId }) => <span className="ed-field" role="img" aria-label={`${FIELDS[f].name}，${FIELDS[f].rule}`}><Img s={"m/f-" + f}/><b>{f === "LOST" ? "迷途林" : FIELDS[f].name}</b></span>;
/** 诅咒的一眼看懂版：禁什么，或者是什么本事 */
export const SIGN: Partial<Record<Eid, { no?: string; col?: string; yes?: string }>> = { A1: { no: "1" }, A2: { no: "4" }, A3: { no: "6" }, A4: { no: "9" }, B1: { no: "5 7" }, B2: { no: "2 8" }, B3: { no: "稀有" }, B4: { col: "P" }, C1: { col: "R" }, C2: { col: "B" }, C3: { col: "G" }, C4: { col: "Y" }, D1: { yes: "出两张" }, D2: { yes: "同色" }, D3: { yes: "补四张" }, D4: { yes: "同数" } };
export function Sign({ e, off }: { e: Eid; off?: boolean }) { const s = SIGN[e]; return s ? <span className="ed-sign" data-yes={s.yes || s.no === "稀有" ? true : undefined} data-bar={s.no === "稀有" || undefined} data-off={off || undefined}>{s.col ? <i data-col={s.col}/> : s.no ?? s.yes}</span> : null; }
export const RSHORT: Record<string, string> = { any2: "任意两张", any3: "任意三张", same3: "三张同色", diff3: "三张异色", one: "一张1或9", pair: "两张同数", trio: "三张同数", r159: "1、5、9", four: "一张4", town2: "任意两张", v1: "四色", v2: "五色", v3: "红蓝", v4: "绿黄", key: "五张5/7", star: "绿3加8", disc: "三紫" };
export const nameOf = (e: Eid) => INFO[e].name;
export const short = (n: string) => n.replace(/^电脑·/, "");
export const STAGE_PIC: Record<Stage, string> = { P: "A4", A: "A1", B: "B1", C: "C4", D: "keeper", E: "E4", F: "dragon" };
export const STAR_FROM: Record<StarSrc, string> = { j1: "前三个醒来的族都戴上宝石", j2: "第四到六个醒来的族都戴上宝石", nine: "九个族都醒来", r159: "做成 1、5、9 那颗宝石", lap4: "下面一行走完第四圈", abil: "用掉三张自然族的能力牌", river: "在河里凑出两张绿 3 和三张 8", dragon: "叫醒龙" };
