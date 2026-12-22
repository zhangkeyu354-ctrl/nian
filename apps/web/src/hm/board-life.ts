/** 版图上的小动静：隔一会儿让一只动物动一下，或让一圈圈涟漪顺着河流走。
 * 每次只动一处、动完就停，中间画面完全静止，所以不会一直重画版图、拖慢手机。 */
import { useEffect, type RefObject } from "react";

const FLY = new Set([12, 21, 30, 33, 35, 36, 37, 40]);
const SWIM = new Set([0, 1, 2, 3, 5, 41, 100, 101]);
export type Move = "fly" | "swim" | "sway" | "hop";
/** 飞的盘旋、水里的起伏、植物和石头轻轻晃，其余的蹦一下。 */
export const moveOf = (id: number): Move => FLY.has(id) ? "fly" : SWIM.has(id) ? "swim" : id >= 110 ? "sway" : "hop";

const MOVES: Record<Move, { frames: Keyframe[][]; ms: number }> = {
  fly: { ms: 1900, frames: [[
    { transform: "none" }, { transform: "translate(2px,-6px) rotate(-3deg)", offset: .3 },
    { transform: "translate(-2px,-4px) rotate(2deg)", offset: .65 }, { transform: "none" }]] },
  swim: { ms: 2000, frames: [[
    { transform: "none" }, { transform: "translate(1.5px,1.6px) rotate(2deg)", offset: .3 },
    { transform: "translate(-1.5px,-1.2px) rotate(-2deg)", offset: .7 }, { transform: "none" }]] },
  sway: { ms: 1800, frames: [[
    { transform: "none" }, { transform: "rotate(-3deg)", offset: .3 }, { transform: "rotate(2.4deg)", offset: .65 }, { transform: "none" }]] },
  hop: { ms: 760, frames: [
    [{ transform: "none" }, { transform: "scale(1.05,.93)", offset: .2 }, { transform: "translateY(-6px) scale(.98,1.03)", offset: .5 },
      { transform: "scale(1.04,.95)", offset: .8 }, { transform: "none" }],
    [{ transform: "none" }, { transform: "rotate(-4deg)", offset: .3 }, { transform: "rotate(3deg)", offset: .7 }, { transform: "none" }]] },
};

/** river：最长河流从源头到尽头的格号。 */
export function useBoardLife(wrap: RefObject<HTMLElement | null>, on: boolean, river: number[]) {
  const key = river.join(",");
  useEffect(() => {
    if (!on || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let beat = 0, last = -1;
    const timer = setInterval(() => {
      const root = wrap.current;
      if (!root || document.hidden) return;
      beat++;
      const path = key ? key.split(",") : [];
      if (beat % 3 === 1 && path.length > 1) {
        path.forEach((cell, k) => root.querySelector(`[data-flow="${cell}"]`)?.animate(
          [{ transform: "scale(.72)", opacity: 0 }, { opacity: .95, offset: .35 }, { transform: "scale(1.16)", opacity: 0 }],
          { duration: 950, delay: k * 150, easing: "ease-out" }));
        return;
      }
      const all = [...root.querySelectorAll<SVGGElement>(".hm-animal-body")];
      if (!all.length) return;
      let pick = Math.floor(Math.random() * all.length);
      if (pick === last) pick = (pick + 1) % all.length;
      last = pick;
      const move = MOVES[(all[pick].dataset.move as Move) ?? "hop"];
      all[pick].animate(move.frames[Math.floor(Math.random() * move.frames.length)], { duration: move.ms, easing: "ease-in-out" });
    }, 2300);
    return () => clearInterval(timer);
  }, [on, key, wrap]);
}
