import { useId, type ReactNode } from "react";
import { spell, typeOf, type SpellId } from "../../../../packages/wandering-towers/src/data.ts";

export const A = "/assets/wft/";
/** 牌号决定画哪座塔、哪位巫师，同样的牌看着也不一样 */
const which = (card: number) => ({ t: card * 5 % 9, w: card * 7 % 6 });
export const Die = ({ n, className = "" }: { n?: number | undefined; className?: string }) => { const P: Record<number, number[][]> = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, 1], [-1, 1], [1, -1]], 5: [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]], 6: [[-1, -1], [1, 1], [-1, 1], [1, -1], [-1, 0], [1, 0]] }; return <svg className={"wft-die " + className} viewBox="-12 -12 24 24" aria-hidden="true"><rect x="-10" y="-10" width="20" height="20" rx="4.6"/>{n ? P[n].map(([x, y], i) => <circle key={i} cx={x * 5} cy={y * 5} r="2"/>) : <text y="5.2" textAnchor="middle">?</text>}</svg>; };
/** 四角的金花和双线边框 */
const Frame = () => <svg className="wft-frame" viewBox="0 0 100 150" preserveAspectRatio="none" aria-hidden="true"><path d="M12 5H88Q89 12 95 13V137Q89 138 88 145H12Q11 138 5 137V13Q11 12 12 5Z"/><path className="in" d="M14 8H86Q88 14 92 16V134Q88 136 86 142H14Q12 136 8 134V16Q12 14 14 8Z"/></svg>;
const pace = (v: number | "d", roll?: number) => v === "d" ? <Die n={roll}/> : <b>{roll ?? v}</b>;
/** 一张移动牌：只走塔、只走人、二选一 */
export function Card({ card, roll, roll2 }: { card: number; roll?: number | undefined; roll2?: number | undefined }) {
  const T = typeOf(card), w = which(card), both = T.t !== 0 && T.w !== 0, same = both && T.t === T.w;
  return <span className="wft-card" data-kind={both ? "both" : T.t !== 0 ? "t" : "w"}><Frame/>
    {T.t !== 0 && <span className="half t"><img src={`${A}i-t${w.t}.webp`} alt="" draggable={false}/><i className="n">{pace(T.t, roll)}</i></span>}
    {both && <svg className="cut" viewBox="0 0 100 150" preserveAspectRatio="none" aria-hidden="true"><path d="M8 97 92 53"/></svg>}
    {T.w !== 0 && <span className="half w"><img src={`${A}i-w${w.w}.webp`} alt="" draggable={false}/><i className="n">{pace(T.w, roll2 ?? roll)}</i></span>}
    <em>{both ? same ? "塔或人" : "塔 或 人" : T.t !== 0 ? "塔走" : "人走"}{T.rolls > 1 && <small>最多掷 {T.rolls} 次</small>}</em></span>;
}
export const cardName = (card: number) => { const T = typeOf(card), n = (v: number | "d") => v === "d" ? "骰子步数" : `${v} 步`; return T.t !== 0 && T.w !== 0 ? `塔走 ${n(T.t)}，或人走 ${n(T.w)}` : T.t !== 0 ? `塔走 ${n(T.t)}` : `人走 ${n(T.w)}`; };

// ———— 法术卡：夜空底，用桌上同一批塔和巫师拼出这个法术在做什么 ————
const I = (n: string, x: number, y: number, s: number, o = 1, flip = false) => <image key={n + x + y} href={`${A}${n}.webp`} x={-s / 2} y={-s} width={s} height={s} opacity={o} transform={`translate(${x} ${y})${flip ? " scale(-1 1)" : ""}`}/>;
const W = (x: number, y: number, c = 1, s = 32, o = 1) => I("i-w" + c, x, y, s, o), H = (x: number, y: number, c = 3, s = 36, o = 1) => I("i-t" + c, x, y, s, o), K = (x: number, y: number, s = 46) => I("i-keep", x, y, s), P = (x: number, y: number, full = true, s = 24) => I(full ? "p1" : "pe", x, y, s);
/** 弯弯的金箭头，h 是拱多高 */
function Arc({ a, z, h = 20, dash, two }: { a: [number, number]; z: [number, number]; h?: number; dash?: boolean; two?: boolean }) {
  const c = [(a[0] + z[0]) / 2, (a[1] + z[1]) / 2 - h * 2], head = (p: [number, number], f: number[]) => { const t = Math.atan2(p[1] - f[1], p[0] - f[0]), q = (k: number, r: number) => `${p[0] + Math.cos(t + k) * r} ${p[1] + Math.sin(t + k) * r}`; return `M${q(0, 3.5)}L${q(2.5, 7)}L${q(Math.PI, 2.5)}L${q(-2.5, 7)}Z`; };
  return <g className="arc"><path d={`M${a}Q${c} ${z}`} strokeDasharray={dash ? "1 4.6" : undefined}/><path className="hd" d={head(z, c)}/>{two && <path className="hd" d={head(a, c)}/>}</g>;
}
const N = (x: number, y: number, t: string) => <g key={"n" + x + t} transform={`translate(${x} ${y})`} className="num"><circle r="9"/><text y="5" textAnchor="middle">{t}</text></g>;
const Ring = ({ x, y, r = 16 }: { x: number; y: number; r?: number }) => <g className="ring"><ellipse cx={x} cy={y} rx={r} ry={r * .36}/><ellipse cx={x} cy={y} rx={r * .68} ry={r * .24}/></g>;
const Web = ({ x, y, dark }: { x: number; y: number; dark?: boolean }) => <g className="web" transform={`translate(${x} ${y}) scale(1 .52)`}>{[20, 14, 8].map(r => <polygon key={r} fill={dark && r === 20 ? "#0c0920" : "none"} points={Array.from({ length: 8 }, (_, i) => `${Math.cos(i * .7854) * r},${Math.sin(i * .7854) * r}`).join(" ")}/>)}{Array.from({ length: 4 }, (_, i) => <path key={i} d={`M${Math.cos(i * .7854) * -22} ${Math.sin(i * .7854) * -22}L${Math.cos(i * .7854) * 22} ${Math.sin(i * .7854) * 22}`}/>)}</g>;
const Bird = ({ x, y }: { x: number; y: number }) => <path className="bird" transform={`translate(${x} ${y})`} d="M0 4C-4-4-12-9-22-9c5 3 7 6 8 10-4 0-7 1-10 3 7 1 12 3 16 6 2 4 5 6 9 6 5 0 9-3 10-7l8-3-8-2c-1-4-3-6-6-6 2-6 8-11 15-13C10-15 3-7 0 4Z"/>;
const Hag = ({ x, y }: { x: number; y: number }) => <g className="hag" transform={`translate(${x} ${y})`}><path d="M-13 0C-12-14-7-20 0-20S12-14 13 0Z"/><path className="hat" d="M-15-19Q0-25 15-19 8-22 6-30L10-42Q-2-38-6-22Z"/><circle cx="-4" cy="-14" r="1.7"/><circle cx="4" cy="-14" r="1.7"/></g>;
const Page = ({ x, y, r = 0 }: { x: number; y: number; r?: number }) => <g className="page" transform={`translate(${x} ${y}) rotate(${r})`}><rect x="-10" y="-15" width="20" height="30" rx="2.5"/><path d="M0-7 2-2 7-2 3 2 5 7 0 4-5 7-3 2-7-2-2-2Z"/></g>;
const ART: Record<SpellId, ReactNode> = {
  stepWizard: <><Ring x={28} y={80}/><Ring x={73} y={80}/>{W(28, 82, 2, 42)}<Arc a={[34, 42]} z={[72, 62]} h={12}/>{N(74, 82, "1")}</>, stepTower: <><Ring x={27} y={82} r={19}/>{H(27, 86, 4, 48)}<Arc a={[34, 40]} z={[77, 62]} h={14}/><Ring x={77} y={80} r={16}/>{N(77, 82, "2")}</>,
  swapTops: <>{H(25, 88, 0, 42)}{H(75, 88, 6, 42)}<Arc a={[27, 46]} z={[73, 46]} h={14} two/></>, backWizard: <><Ring x={27} y={80}/><Ring x={72} y={80}/>{W(72, 82, 4, 42)}<Arc a={[66, 42]} z={[28, 62]} h={12} dash/>{N(26, 82, "1")}</>, backTower: <><Ring x={73} y={82} r={19}/>{H(73, 86, 7, 48)}<Arc a={[66, 40]} z={[23, 62]} h={14} dash/><Ring x={23} y={80}/>{N(23, 82, "2")}</>,
  moveKeep: <>{K(50, 88, 62)}<Arc a={[32, 36]} z={[12, 60]} h={7}/><Arc a={[68, 36]} z={[88, 60]} h={7}/></>, carry: <>{W(30, 84, 0, 40)}{W(50, 74, 2, 38)}<Arc a={[46, 34]} z={[82, 60]} h={12}/><Ring x={82} y={80}/></>, rescue: <><g opacity=".5">{W(50, 92, 5, 34)}</g>{H(50, 70, 1, 46)}<Arc a={[78, 86]} z={[62, 20]} h={-9}/><path className="beam" d="M38 96 30 62H70L62 96Z"/></>,
  control: <>{W(50, 88, 3, 46)}<path className="str" d="M50 14 36 48M50 14 50 42M50 14 64 48"/><path className="bar" d="M34 14H66M50 8V20"/>{N(20, 84, "1")}{N(80, 84, "3")}</>, sprintWizard: <>{W(66, 84, 1, 46)}<path className="wind" d="M8 52H44M14 64H40M6 76H44"/>{N(20, 34, "6")}</>, sprintTower: <>{H(66, 88, 8, 52)}<path className="wind" d="M6 50H38M12 62H34M4 74H38"/>{N(20, 32, "6")}</>,
  drinkMore: <><path className="water" d="M50 30C40 48 34 52 34 62A16 16 0 0 0 66 62C66 52 60 48 50 30Z"/>{P(20, 92)}{P(80, 92)}</>, precise: <><Web x={50} y={78}/>{W(50, 74, 2, 38)}<Arc a={[62, 52]} z={[88, 66]} h={9}/></>, lureHag: <><Hag x={34} y={84}/><Arc a={[46, 42]} z={[80, 64]} h={12}/><Ring x={80} y={80}/></>, callRaven: <><Bird x={56} y={42}/>{W(30, 90, 4, 36)}<path className="str" d="M40 62Q54 66 58 56"/></>,
  fly: <>{H(68, 92, 9, 52)}{W(28, 58, 1, 34)}<Arc a={[34, 24]} z={[66, 38]} h={6}/></>, reuse: <><Page x={38} y={62} r={-14}/><Page x={52} y={58} r={6}/><Arc a={[74, 78]} z={[62, 30]} h={-12}/></>, trade: <>{H(26, 78, 2, 38)}{W(74, 78, 0, 38)}<Arc a={[30, 36]} z={[70, 36]} h={10} two/><path className="wind" d="M30 90H70"/></>, lock: <>{K(50, 84, 60)}<path className="chain" d="M14 56 86 82M14 82 86 56"/><g className="lockk"><path d="M44 66V60a6 6 0 0 1 12 0v6"/><rect x="40" y="65" width="20" height="16" rx="3"/></g></>,
  draw: <><Page x={38} y={60} r={-12}/><Page x={62} y={60} r={12}/>{N(50, 88, "2")}</>, refill: <>{P(50, 82, true, 46)}{P(18, 88, false, 24)}{P(82, 88, false, 24)}</>, dice: <><g transform="translate(50 56) rotate(-12) scale(2)" className="dd"><rect x="-10" y="-10" width="20" height="20" rx="4.6"/>{[[-5, -5], [5, 5], [0, 0], [-5, 5], [5, -5]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2"/>)}</g></>,
  skip: <>{W(50, 86, 5, 44, .55)}<path className="zz" d="M58 22H72L58 36H72M76 40H86L76 50H86"/></>, flipWeb: <><Web x={28} y={66}/><Web x={74} y={66} dark/><Arc a={[32, 44]} z={[70, 44]} h={10} two/></>, expel: <>{K(66, 80, 52)}{W(20, 88, 3, 32)}<Arc a={[52, 42]} z={[22, 54]} h={9}/></>, double: <>{W(36, 82, 0, 40)}{W(58, 82, 0, 40, .5)}<g className="big"><text x="80" y="42" textAnchor="middle">×2</text></g></>,
  both: <>{H(34, 84, 5, 44)}{W(72, 84, 2, 38)}<path className="wind" d="M14 92H86"/><g className="big"><text x="54" y="36" textAnchor="middle">+</text></g></>, spill: <><g transform="rotate(38 46 60)">{P(46, 78, true, 42)}</g><path className="crack" d="M60 30 52 46 62 52 50 70"/></>, swapHands: <><Page x={24} y={50} r={-10}/><Page x={76} y={70} r={10}/><Arc a={[32, 30]} z={[72, 48]} h={9}/><Arc a={[66, 90]} z={[28, 72]} h={-9}/></>,
};
const HUE: Record<string, [string, string]> = { base: ["#3b3f9e", "#14123f"], tower: ["#1f6f86", "#0d1f42"], mini: ["#7b3f9a", "#210f45"], promo: ["#9a4a63", "#2b0f35"], pl2: ["#3f7d5e", "#0d2438"] };
export function SpellArt({ id }: { id: SpellId }) {
  const u = useId(), s = spell(id), [a, z] = HUE[s.pack];
  return <svg className="wft-spart" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><radialGradient id={u} cx=".5" cy=".62" r=".75"><stop offset="0" stopColor={a}/><stop offset="1" stopColor={z}/></radialGradient></defs><rect width="100" height="100" fill={`url(#${u})`}/>
    <g className="rays">{Array.from({ length: 16 }, (_, i) => <path key={i} d="M50 62 46.6-40H53.4Z" transform={`rotate(${i * 22.5} 50 62)`}/>)}</g><g className="sky">{Array.from({ length: 13 }, (_, i) => { const x = (i * 37 + id.length * 11) % 96 + 2, y = (i * 23 + id.length * 7) % 46 + 2, r = i % 4 ? .7 : 1.5; return <path key={i} d={`M${x} ${y - r * 1.8}L${x + r * .4} ${y - r * .4}L${x + r * 1.8} ${y}L${x + r * .4} ${y + r * .4}L${x} ${y + r * 1.8}L${x - r * .4} ${y + r * .4}L${x - r * 1.8} ${y}L${x - r * .4} ${y - r * .4}Z`}/>; })}</g><path className="hill" d="M0 92Q24 80 50 86T100 82V100H0Z"/>{ART[id]}</svg>;
}
export const Cost = ({ n, tint = 0 }: { n: number; tint?: number }) => <span className="wft-cost">{Array.from({ length: n }, (_, i) => <img key={i} src={`${A}p${tint}.webp`} alt="" draggable={false}/>)}</span>;
/** 法术卡。big 带说明文字 */
export function SpellCard({ id, tint, big }: { id: SpellId; tint?: number; big?: boolean }) { const s = spell(id); return <span className="wft-spell" data-big={big || undefined}><span className="pic"><SpellArt id={id}/></span><Frame/><span className="nm">{s.name}</span><Cost n={s.cost} {...(tint === undefined ? {} : { tint })}/>{big && <span className="tx">{s.text}</span>}</span>; }
