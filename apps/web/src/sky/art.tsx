import { scenario, type Seat } from "../../../../packages/sky-team/src/engine.ts";
export const A = (p: string) => `/assets/sky/${p}.webp`;
export const Img = ({ s, className, alt = "" }: { s: string; className?: string; alt?: string }) => <img src={A(s)} className={className} alt={alt} draggable={false} decoding="async"/>;
/** 窗外的景色一共 8 张，0 离得最远，6 就在跑道口，7 是落地以后 */
export const land = (air: string, stage: number) => A(`land/${air.toLowerCase()}-${stage}`);
export const stageOf = (id: string, pos: number, over = false) => { const n = scenario(id).track.length - 1; return over ? 6 : pos >= n ? 5 : Math.min(4, Math.round(pos / n * 5)); };
export const Die = ({ v, seat, black, className }: { v: number; seat: Seat; black?: boolean; className?: string }) => <Img s={`die-${black ? "k" : seat ? "o" : "b"}${v}`} className={"sky-die " + (className ?? "")} alt={v ? `${v} 点` : "没亮出来的骰子"}/>;
export const short = (s: string) => s.replace(/^电脑·/, "").slice(0, 6);
