import { memo, type CSSProperties, type ReactNode } from "react";
import type { Color } from "../../../../packages/first-contact/src/data.ts";
export const A = "/assets/fc/", pic = (i: number) => `${A}i${String(i).padStart(2, "0")}.webp`, face = (c: Color) => `${A}face_${c}.webp`;
export type Mood = "idle" | "talk" | "think" | "yes" | "love" | "no" | "eek" | "win";
/** 外星人：一格一格的小图册，CSS 里按 12 格一秒翻 */
export const Alien = memo(function Alien({ c, mood, spot, hold, lag = 0 }: { c: Color; mood: Mood; /** 站哪儿 */ spot: string; hold?: number | null; lag?: number }) {
  return <div className="fc-alien" data-c={c} data-spot={spot} data-mood={mood} style={{ "--lag": lag + "ms" } as CSSProperties}><i key={mood} style={{ backgroundImage: `url(${A}al_${c}.webp)` }}/>{hold != null && <img className="held" src={pic(hold)} alt=""/>}</div>;
});
export const Human = memo(function Human({ who, mood = 0, className = "" }: { who: number; /** 0 平常 1 高兴 2 失望 */ mood?: 0 | 1 | 2; className?: string }) {
  return <i className={"fc-human " + className} data-mood={mood} style={{ backgroundImage: `url(${A}people.webp)`, backgroundPosition: `${mood * 50}% ${who * 100 / 3}%` }}/>;
});
export type Time = "day" | "dusk" | "night";
const TIMES: Time[] = ["day", "dusk", "night"];
/** 小舞台的布景：天、金字塔、前面的沙地三层，中间夹着演员 */
export const Scene = memo(function Scene({ time, children, over }: { time: Time; children?: ReactNode; over?: ReactNode }) {
  const at = TIMES.indexOf(time), layer = (n: string) => TIMES.map((t, i) => i <= at + 1 && <img key={t} className={n} src={`${A}${n}_${t}.webp`} alt="" data-on={i <= at || undefined}/>);
  return <div className="fc-set" data-time={time}>{layer("back")}<i className="moon"/><i className="sun"/>{layer("mid")}{children}{layer("front")}{over}</div>;
});
