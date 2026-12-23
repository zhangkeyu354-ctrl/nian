import { useEffect, useRef, useState } from "react";

/** 导演台：每个数字要等东西飞到才变，这里记着各自等多久（毫秒）。 */
export const landing: Record<string, number> = {};
/** 玩家刚把小人拖到哪儿松的手：演出从那里接着走，不再从家里飞一遍。 */
export const hand: { at: { left: number; top: number; width: number; height: number } | null; off: (() => void) | null } = { at: null, off: null };
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** 会滚动的数字：等奖励飞到，再从旧数滚到新数，跳一下。 */
export function Num({ v, k }: { v: number; k: string }) {
  const [now, setNow] = useState(v), old = useRef(v), ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const from = old.current; if (from === v) return; old.current = v;
    if (calm()) { setNow(v); return; }
    const wait = landing[k] ?? 0, long = Math.min(520, 160 + Math.abs(v - from) * 34); let raf = 0, begin = 0;
    const step = (t: number) => {
      begin ||= t + wait; const p = Math.max(0, Math.min(1, (t - begin) / long)); setNow(Math.round(from + (v - from) * p));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    const hop = ref.current?.animate([{ transform: "none" }, { transform: `translateY(${v > from ? -5 : 3}px) scale(1.3)`, offset: .3 }, { transform: "none" }], { duration: 340, delay: wait, easing: "cubic-bezier(.3,1.5,.5,1)" });
    return () => { cancelAnimationFrame(raf); hop?.cancel(); setNow(v); };
  }, [v]);
  return <b ref={ref} className="ag-num">{String(now).replace("-", "−")}</b>;
}
