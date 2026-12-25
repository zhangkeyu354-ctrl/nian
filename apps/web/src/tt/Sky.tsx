import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { calm } from "./parts.tsx";
import { Pic } from "./bits.tsx";

/** 桌面后面那片天，圆心就是钟。放一张牌，星图走一个时辰，十二张正好一圈；
 *  揭晓时跟着数；解开了，日光从钟心铺开；没解开，天往回一顿，停住。 */
export function Sky({ hours, beat, mood, still }: { hours: number; beat: number; mood: "night" | "wind" | "dawn" | "stuck"; /** 刷新回来，不用再亮一遍 */ still: boolean }) {
  const root = useRef<HTMLDivElement>(null), [at, setAt] = useState({ x: 0, y: 0, r: 0 });
  // 天只往前走：新的一局从零数，也接着上一局的角度转，不倒回去
  const past = useRef({ hours, turns: 0 }); if (hours < past.current.hours) past.current.turns += 1; past.current.hours = hours;
  const deg = (past.current.turns * 12 + hours) * 30 + beat * 20 + (mood === "wind" || mood === "dawn" ? 360 : mood === "stuck" ? -24 : 0);
  useLayoutEffect(() => {
    const app = root.current!.closest<HTMLElement>(".tt-app")!, el = app.querySelector<HTMLElement>(".tt-stage")!; const fit = () => { const a = app.getBoundingClientRect(), b = el.getBoundingClientRect(), x = b.left - a.left + b.width / 2, y = b.top - a.top + b.height / 2; if (b.width) setAt({ x, y, r: Math.ceil(Math.hypot(Math.max(x, a.width - x), Math.max(y, a.height - y))) }); };
    fit(); const o = new ResizeObserver(fit); o.observe(el); o.observe(app); return () => o.disconnect();
  }, []);
  // 每走一个时辰，从钟边荡开一圈
  const first = useRef(true); useEffect(() => { if (first.current) { first.current = false; return; } if (!hours || calm()) return; const a = root.current?.querySelector(".tt-wave")?.animate([{ transform: "scale(.2)", opacity: .75 }, { transform: "scale(1)", opacity: 0 }], { duration: 1700, easing: "cubic-bezier(.15,.6,.4,1)" }); return () => a?.cancel(); }, [hours]);
  return <div className="tt-sky" ref={root} data-mood={mood} data-still={still || undefined} aria-hidden="true" style={{ "--r": at.r + "px" } as CSSProperties}>{at.r > 0 && <div className="tt-heaven" style={{ transform: `translate(${at.x}px, ${at.y}px)` }}>
    <div className="tt-orb far"><Pic n="sky-far"/></div>
    <div className="tt-turn" style={{ transform: `rotate(${deg}deg)` }}><div className="tt-orb chart"><Pic n="sky-chart"/></div></div>
    <i className="tt-wave"/>
    <i className="tt-meteor"/><i className="tt-meteor late"/>
    <div className="tt-dawn"><div className="tt-orb sun"><Pic n="sky-dawn"/></div></div>
  </div>}</div>;
}
