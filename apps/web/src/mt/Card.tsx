import { memo, type CSSProperties } from "react";
import { sceneOf, muffin, TONE, type Kind } from "./art.ts";
import { FACE, KIND_NAME } from "./names.ts";

/** 三种牌各有一个记号，不靠颜色也分得清：行动是闪电，陷阱是捕鼠夹的齿，反击是盾 */
const MARK: Record<Kind, string> = { action: "M13.500 2 5 13.400h5.600L9.200 22 19 9.800h-6z", trap: "M2.500 5h19v4l-3 5-3.200-5-3.300 5-3.300-5L5.500 14l-3-5zM2.500 17h19v3.500h-19z", counter: "M12 2l8.500 3v6.500c0 5.200-3.600 8.700-8.500 10.500-4.900-1.800-8.500-5.300-8.500-10.500V5z" };
export const Mark = ({ kind }: { kind: Kind }) => <svg className="mt-mark" viewBox="0 0 24 24" aria-hidden="true"><path d={MARK[kind]} fill="currentColor"/></svg>;
const cache = new Map<string, string>();
const art = (id: string, kind: Kind) => { const k = id + kind; if (!cache.has(k)) cache.set(k, sceneOf(id, kind)); return cache.get(k)!; };

export const Card = memo(function Card({ id, big, dim, on, style }: { id: string; big?: boolean; dim?: boolean; on?: boolean; style?: CSSProperties }) {
  const f = FACE[id], t = TONE[f.kind], len = [...f.name].length;
  return <span className="mt-card" data-kind={f.kind} data-big={big || undefined} data-dim={dim || undefined} data-on={on || undefined} style={{ "--a": t.a, "--b": t.b, "--c": t.c, ...style } as CSSProperties} aria-label={`${KIND_NAME[f.kind]}：${f.name}。${f.text}`}>
    <span className="mt-top"><b style={{ "--len": Math.max(4, len) } as CSSProperties}>{f.name}</b></span>
    <svg className="mt-art" viewBox="0 0 200 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true" dangerouslySetInnerHTML={{ __html: art(id, f.kind) }}/>
    <span className="mt-foot"><svg viewBox="0 0 126 8" preserveAspectRatio="none" aria-hidden="true"><path d={"M0 8" + Array.from({ length: 14 }, (_, i) => `L${i * 9 + 4.5} 0L${i * 9 + 9} 8`).join("") + "Z"}/></svg><span className="mt-say"><Mark kind={f.kind}/>{big ? <em>{f.text}</em> : <em>{f.tag}</em>}</span></span>
  </span>;
});
const BACK = Array.from({ length: 5 }, (_, r) => Array.from({ length: 4 }, (_, c) => `<g opacity="${(r + c) % 2 ? .9 : .32}">${muffin(c * 36 + (r % 2 ? 26 : 8), r * 42 + 22, .44, (r + c) % 2 ? { top: "#f6c02f", cup: "#e2492f" } : { top: "#5a6480", cup: "#465070", ink: "#0002" })}</g>`).join("")).join("");
export const Back = ({ style }: { style?: CSSProperties }) => <span className="mt-card mt-back" style={style} aria-label="盖着的牌"><svg viewBox="0 0 126 176" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="126" height="176" fill="#2b3350"/><g dangerouslySetInnerHTML={{ __html: BACK }}/><rect x="22" y="58" width="82" height="60" rx="30" fill="#2b3350"/><g dangerouslySetInnerHTML={{ __html: muffin(63, 114, .92, { top: "#f6c02f", cup: "#e2492f", face: ["happy", "open"] }) }}/></svg></span>;
