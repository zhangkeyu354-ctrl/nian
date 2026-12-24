import { memo, useEffect, useState, type CSSProperties } from "react";
import { FACES, type FaceName } from "./faces.ts";
import { ICONS, type IconName } from "./icons.ts";
import { landing } from "./num.tsx";

/** 五位客人和亚瑟的毛色。脸都是奶白的，所以毛色都要够深。 */
const COATS = { plum: "#451c28", leaf: "#1f6b45", rust: "#c4371f", sea: "#2b6c8f", cocoa: "#8a4b1d", arthur: "#6b3a78" } as const;
/** 围巾：颜色和花样，一人一条，五只挤在一起也分得清。 */
const SCARF: Record<keyof typeof COATS, [string, string, "dot" | "line" | "none"]> = { plum: ["#f2a922", "#fbefd5", "dot"], leaf: ["#d93a2b", "#fbefd5", "line"], rust: ["#fbefd5", "#3b1d2c", "dot"], sea: ["#d93a2b", "#f7bb48", "none"], cocoa: ["#2b6c8f", "#fbefd5", "line"], arthur: ["#d93a2b", "#f2a922", "dot"] };
const Scarf = ({ fur }: { fur: keyof typeof COATS }) => { const [a, b, k] = SCARF[fur]; return <g className="h-scarf"><path d="M126 366Q220 414 314 366l5 26Q276 424 238 430l-18 27-18-27Q164 424 121 392Z" fill={a}/>
  {k === "dot" && <g fill={b}>{[[146, 397], [174, 410], [266, 410], [294, 397], [208, 421], [232, 421]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="5"/>)}</g>}
  {k === "line" && <path d="M121 392Q164 424 202 430l18 27 18-27Q276 424 319 392" fill="none" stroke={b} strokeWidth="5" transform="translate(0 -9)"/>}</g>; };
export type Coat = keyof typeof COATS;
const FURS = ["plum", "leaf", "rust", "sea", "cocoa"] as const;
export const furOf = (i: number, arthur = false): Coat => arthur ? "arthur" : FURS[i % 5];
export type Pose = FaceName;
const POSES = Object.keys(FACES) as Pose[];
/** 腮帮子里塞着什么：左右轮着添，吃得越多塞得越满。 */
const STUFF: [IconName, "l" | "r", number, number][] = [["strawberry", "l", 92, 246], ["orange", "r", 350, 250], ["kiwi", "l", 58, 308], ["blackberry", "r", 384, 308], ["watermelon", "l", 122, 316], ["strawberry", "r", 318, 312]];
/** 六个表情的形状整页只放一份，每只仓鼠引用它。 */
export const HamShapes = () => <svg width="0" height="0" aria-hidden="true" style={{ position: "absolute" }}><defs>{POSES.flatMap(k => (["fur", "milk", "ink", "eyes", "paws"] as const).map(x => <path key={k + x} id={`mi-${k}-${x}`} fillRule="evenodd" d={FACES[k][x]}/>))}</defs></svg>;
const Layer = ({ x }: { x: "fur" | "milk" | "ink" | "eyes" | "paws" }) => <g className={"h-" + x}>{POSES.map(k => <use key={k} data-k={k} href={`#mi-${k}-${x}`}/>)}</g>;
const Side = ({ side, r }: { side: "l" | "r"; r: number }) => <ellipse cx={side === "l" ? 92 : 348} cy="292" rx={r} ry={r - 2}/>;
/** 仓鼠：表情是画好的六张脸，腮帮子另外盖一层。full 是 0 到 1，腮帮子跟着爱心鼓起来，里面的水果看得见。 */
export const Ham = memo(({ fur, pose = "idle", full = 0, flip }: { fur: Coat; pose?: Pose; full?: number; flip?: boolean }) => {
  const stuffed = Math.ceil(full * 6 - .2), sides = ["l", "r"] as const;
  return <svg className="mi-ham" data-pose={pose} viewBox="-34 0 508 460" aria-hidden="true" style={{ "--fat": .74 + full * .5, "--fur": COATS[fur] } as CSSProperties}><g className="h-all" data-flip={flip || undefined}>
    {full > 0 && <g className="h-rim">{sides.map(x => <g key={x} className={"h-cheek " + x}><Side side={x} r={89}/></g>)}</g>}
    <Layer x="fur"/><Scarf fur={fur}/><Layer x="milk"/>
    {full > 0 && <g className="h-pouch">{sides.map(x => <g key={x} className={"h-cheek " + x}><Side side={x} r={80}/>{STUFF.slice(0, stuffed).filter(s => s[1] === x).map(([k, , cx, cy]) => <svg key={k + cx} x={cx - 33} y={cy - 33} width="66" height="66" viewBox="0 0 64 64" dangerouslySetInnerHTML={{ __html: ICONS[k] }}/>)}</g>)}</g>}
    <Layer x="ink"/><Layer x="eyes"/><Layer x="paws"/>
    {fur === "arthur" && <path className="h-crown" d="M152 96 140 24l42 28 38-46 38 46 42-28-12 72q-68-22-136 0Z"/>}
  </g></svg>;
});
/** 牌桌上的仓鼠：爱心飞到了腮帮子才鼓。 */
export function Eater({ hearts, seat, ...p }: { fur: Coat; pose?: Pose; hearts: number; seat: number; flip?: boolean }) {
  const [now, setNow] = useState(hearts); useEffect(() => { const t = setTimeout(() => setNow(hearts), landing[seat + ":hearts"] ?? 0); return () => clearTimeout(t); }, [hearts]);
  return <Ham {...p} full={Math.min(1, now / 45)}/>;
}
