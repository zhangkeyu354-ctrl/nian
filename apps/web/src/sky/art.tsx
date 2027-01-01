import { scenario, type Seat } from "../../../../packages/sky-team/src/engine.ts";
export const A = (p: string) => `/assets/sky/${p}.webp`;
export const Img = ({ s, className, alt = "" }: { s: string; className?: string; alt?: string }) => <img src={A(s)} className={className} alt={alt} draggable={false} decoding={s === "panel" || s === "horizon" ? "sync" : "async"}/>;
/** 窗外的景色一共 8 张，0 离得最远，6 就在跑道口，7 是落地以后 */
export const land = (air: string, stage: number) => A(`land/${air.toLowerCase()}-${stage}`);
export const stageOf = (id: string, pos: number, over = false) => { const n = scenario(id).track.length - 1; return over ? 6 : pos >= n ? 5 : Math.min(4, Math.round(pos / n * 5)); };
export const Die = ({ v, seat, black, className }: { v: number; seat: Seat; black?: boolean; className?: string }) => <Img s={`die-${black ? "k" : seat ? "o" : "b"}${v}`} className={"sky-die " + (className ?? "")} alt={v ? `${v} 点` : "没亮出来的骰子"}/>;
export const short = (s: string) => s.replace(/^电脑·/, "").slice(0, 6);
/** 候场时先把驾驶舱要的图拿到手，起飞时不会一块块冒出来 */
const held = new Map<string, HTMLImageElement>();
export function warm(air: string) { for (const u of [...["panel", "horizon", "switch0", "switch1", "coffee", "reroll", "jet", "plane", "bay-fuel", "bay-alarm", "bay-intern", "ice"].map(A), ...[0, 1, 2, 3, 4, 5, 6].flatMap(v => [A("die-b" + v), A("die-o" + v)]), land(air, 0), land(air, 1)]) if (!held.has(u)) { const m = new Image(); m.src = u; held.set(u, m); } }
