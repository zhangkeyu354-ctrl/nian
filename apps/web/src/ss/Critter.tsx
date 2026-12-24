/** 过海关的八种动物和缉私警长。插画按官方封面的墨线画风画成，切图脚本是 scripts/ss-art/sheets.py。长相只跟座位走。 */
import { useEffect, type CSSProperties, type ReactNode } from "react";

export type Mood = "calm" | "sweat" | "smug" | "caught";
const CAST = ["lynx", "fox", "frog", "raccoon", "rabbit", "bear", "pig", "duck"];
const MOODS: Mood[] = ["calm", "sweat", "smug", "caught"];
/** 警长只有两张脸：板着脸和得意 */
const src = (seat: number, guard: boolean, mood: Mood) => `/assets/soda-smugglers/cast/${CAST[seat % CAST.length]}-${guard ? (mood === "smug" ? "guard-smug" : "guard") : mood}.webp`;

export function Critter({ seat, guard = false, mood = "calm", className = "", style }: { seat: number; guard?: boolean; mood?: Mood; className?: string; style?: CSSProperties }) {
  return <img className={`ssc is-${mood} ${className}`} style={style} src={src(seat, guard, mood)} width={480} height={510} alt="" aria-hidden="true" draggable={false} />;
}
/** 只有两只手，和上面同一个取景框，叠在箱子或台面前面 */
export function Hands({ seat, guard = false }: { seat: number; guard?: boolean }) {
  return <img className="ssc ss-hands" src={`/assets/soda-smugglers/cast/${CAST[seat % CAST.length]}-${guard ? "guard-" : ""}hands.webp`} width={480} height={510} alt="" aria-hidden="true" draggable={false} />;
}
/** 趴在柜台后面，两手搭着台面。台面从左到右贯通，名牌钉在台面上 */
export function Counter({ seat, guard = false, mood, desk = false, children }: { seat: number; guard?: boolean; mood?: Mood; desk?: boolean; children?: ReactNode }) {
  return <div className={`ss-counter ${desk ? "is-desk" : ""}`}><span><Critter seat={seat} guard={guard} mood={mood} /><i /><Hands seat={seat} guard={guard} />{desk && <img className="ss-props" src="/assets/soda-smugglers/props.webp" alt="" />}</span>{children}</div>;
}
/** 换表情时不能闪一下空白，进牌桌就先取好 */
export function useCast(players: number) {
  useEffect(() => {
    const keep: HTMLImageElement[] = [];
    const get = (url: string) => { const i = new Image(); i.src = url; keep.push(i); };
    for (let s = 0; s < players; s++) { for (const m of MOODS) get(src(s, false, m)); get(src(s, true, "calm")); get(src(s, true, "smug")); }
    return () => { keep.length = 0; };
  }, [players]);
}
