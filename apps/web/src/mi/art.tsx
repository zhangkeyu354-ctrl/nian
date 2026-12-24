import { memo, type ReactNode } from "react";
import { card, KIND_NAME, type Kind } from "../../../../packages/miams/src/cards.ts";
import { FRUIT_NAME, type Face, type Fruit } from "../../../../packages/miams/src/engine.ts";
import { ICONS, type IconName } from "./icons.ts";

export const Icon = memo(({ k, size = 18 }: { k: IconName; size?: number }) => <svg className="mi-icon" data-icon={k} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICONS[k] }}/>);

/** 牌背：一只探头的仓鼠。飞牌时 stage.ts 也用它，所以是字符串。 */
export const backHtml = `<svg class="mi-peek" viewBox="0 0 440 400" aria-hidden="true"><use href="#mi-wow-fur" fill="#f2a922"/><use href="#mi-wow-milk" fill="#fbefd5"/><use href="#mi-wow-ink" fill="#3b1d2c"/><use href="#mi-wow-eyes" fill="#fbefd5"/></svg>`;
export const Back = ({ n, big }: { n?: number; big?: boolean }) => <span className={"mi-back" + (big ? " big" : "")}><span dangerouslySetInnerHTML={{ __html: backHtml }}/>{n !== undefined && <small>剩 {n}</small>}</span>;
/** 桌上的摆设：一罐竹签。没掷骰子时放在砧板上。 */
export const Jar = () => <svg className="mi-jar" viewBox="0 0 90 100" aria-hidden="true"><g fill="none" stroke="#f7d79a" strokeWidth="4" strokeLinecap="round"><path d="M34 52 22 6M42 52 38 2M50 52 56 4M58 52 72 10"/></g><path d="M18 44h54l-5 52H23Z" fill="#1f6b45"/><path d="M20 60h50l-1.500 16h-47Z" fill="#fbefd5"/><path d="M15 38h60v10H15Z" fill="#d93a2b"/></svg>;
export { Ham, HamShapes, Eater, furOf, type Pose } from "./Ham.tsx";
const svg = (k: IconName) => `<svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">${ICONS[k]}</svg>`;
export const Fruit3 = ({ f }: { f: Face }) => <span className="mi-fruit" data-f={f} dangerouslySetInnerHTML={{ __html: svg(f) }}/>;
/** 骰子的一面。红骰的水果垫一块米白圆，红底上才看得清。滚动时由 stage.ts 临时拼出另外五面。 */
export const faceHtml = svg;
export const Cube = ({ face, red }: { face: Face; red?: boolean }) => <span className="mi-cube" data-face={face} data-red={red || undefined} data-sweet={!red && face === "wild" || undefined}><span className="mi-face" dangerouslySetInnerHTML={{ __html: svg(face) }}/></span>;

/** 每一行要什么：自己一根小竹签，一样的水果用一样的颜色。 */
const BEADS = [["a", "a"], ["a", "a", "a"], ["a", "a", "a", "b", "b"], ["a", "a", "a", "a"], ["orange", "watermelon", "kiwi", "strawberry", "blackberry"], ["a", "a", "a", "a", "a"]] as const;
export const Need = ({ row, faces }: { row: number; faces?: Fruit[] }) => <span className="mi-need" data-real={!!faces || undefined} aria-hidden="true">{faces ? faces.map((f, i) => <Icon key={i} k={f} size={19}/>) : BEADS[row].map((b, i) => b.length > 1 ? <Icon key={i} k={b as Fruit} size={16}/> : <i key={i} data-b={b}/>)}</span>;

/* ── 能力牌：一看图就懂 ── */
type Bit = IconName | `=${string}` | Kind;
const ART: Bit[][] = [
  ["=多", "watermelon"], ["=多", "orange"], ["watermelon", "=→", "strawberry"], ["strawberry", "=→", "kiwi"], ["cross", "=→", "star"], ["star", "=→", "reroll"], ["=2", "star", "=→", "red"], ["=少付", "star"], ["=串＋串"], ["red", "=＝", "reroll"], ["=任选", "cross"], ["red", "=×2"],
  ["star", "reroll", "=×2"], ["cross", "=×2"], ["yellow", "=×2"], ["pink", "=→3", "star"], ["=−", "die", "heart", "=×2"], ["=−", "reroll", "heart", "=×2"], ["=前2", "heart", "=×2"], ["=末", "heart", "=×2"], ["=多", "reroll"], ["yellow", "=免费"], ["pink", "=免费"], ["reroll", "=×2"],
  ["=抽", "green", "pink"], ["=种×2", "heart"], ["kiwi", "=→2", "star"], ["orange", "=→3", "heart"], ["strawberry", "blackberry", "watermelon"], ["red", "red"], ["reroll", "reroll", "reroll"], ["=多", "wild"], ["cross", "=→", "wild"], ["cross", "cross", "cross"], ["=每行", "cross"], ["=拿回", "pink"],
  ["kiwi", "=→", "heart"], ["blackberry", "=→", "heart"], ["orange", "=→", "star"], ["blackberry", "=→", "star"], ["=6→10", "star"], ["=串完", "cross"],
];
const Art = ({ id, size = 19 }: { id: number; size?: number }) => <span className="mi-card-art" data-n={ART[id - 1].length}>{ART[id - 1].map((b, i): ReactNode => b.startsWith("=") ? <b key={i}>{b.slice(1)}</b> : b === "green" || b === "pink" || b === "yellow" ? <i key={i} className="mi-tiny" data-kind={b}/> : <Icon key={i} k={b as IconName} size={ART[id - 1].length > 2 ? Math.min(size, 17) : size}/>)}</span>;
export const CardFace = memo(({ id, size }: { id: number; size?: number }) => { const c = card(id); return <span className="mi-card" data-kind={c.kind}><small>{KIND_NAME[c.kind]}</small><Art id={id} size={size}/><strong>{c.name}</strong></span>; });
/** 自己手边的牌：窄一点，只留图和名字。 */
export const Chip = ({ id }: { id: number }) => <span className="mi-chip" data-kind={card(id).kind}><Art id={id} size={17}/><strong>{card(id).name}</strong></span>;
export const faceName = (f: Face) => FRUIT_NAME[f];

/** 手画的圈和叉。 */
export const Ring = () => <svg className="mi-ring" viewBox="0 0 44 36" preserveAspectRatio="none" aria-hidden="true"><path pathLength={1} d="M30 4.500C18 1.500 4 7 4 18.500 4 29 15 33.500 25 32.500 35 31.500 41 25 40 16 39 7 28 2.500 17 6"/></svg>;
export const Slash = () => <svg className="mi-slash" viewBox="0 0 44 36" aria-hidden="true"><path pathLength={1} d="M12 7c6 7 13 15 20 22"/><path pathLength={1} d="M32 7c-7 7-13 14-20 22"/></svg>;
