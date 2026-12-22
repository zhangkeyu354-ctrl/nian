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

const still = () => document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches;

/** 一阵风：枝叶一起弯一下，几片叶子从左到右掠过桌面。 */
export function gust(sky: HTMLElement | null, board: HTMLElement | null) {
  if (!sky || still()) return;
  board?.querySelectorAll(".hm-flora").forEach((el, k) => el.animate(
    [{ rotate: "0deg" }, { rotate: "5deg", offset: .25 }, { rotate: "-2.5deg", offset: .6 }, { rotate: "0deg" }],
    { duration: 2200, delay: k * 90, easing: "ease-in-out" }));
  const w = sky.clientWidth, h = sky.clientHeight;
  for (let k = 0; k < 9; k++) {
    const el = document.createElement("em"), y = h * (.12 + Math.random() * .7), size = .7 + Math.random() * .7;
    el.style.top = y + "px";
    sky.append(el);
    el.animate([
      { transform: `translate(-30px,0) rotate(0deg) scale(${size})`, opacity: 0 },
      { opacity: .95, offset: .12 },
      { transform: `translate(${w * .45}px,${-30 - Math.random() * 50}px) rotate(260deg) scale(${size})`, offset: .5 },
      { opacity: .9, offset: .88 },
      { transform: `translate(${w + 30}px,${20 + Math.random() * 70}px) rotate(560deg) scale(${size})`, opacity: 0 },
    ], { duration: 1700 + Math.random() * 900, delay: k * 85, easing: "cubic-bezier(.45,.1,.6,.95)", fill: "both" }).finished.then(() => el.remove(), () => el.remove());
  }
}

/** 一只蝴蝶：每隔二三十秒飞进来，在版图边的花上歇一会儿再飞走。 */
export function useButterfly(sky: RefObject<HTMLElement | null>, board: RefObject<HTMLElement | null>, on: boolean) {
  useEffect(() => {
    if (!on) return;
    let timer = 0, live = true;
    const wait = (ms: number) => { timer = window.setTimeout(() => void visit(), ms); };
    async function visit() {
      const fly = sky.current?.querySelector<HTMLElement>(".hm-fly"), spot = board.current?.querySelector(".hm-flora.f" + (Math.random() < .5 ? 0 : 1) + " image")?.getBoundingClientRect();
      if (!fly || !spot || still()) { if (live) wait(20000); return; }
      const w = innerWidth, h = innerHeight, side = Math.random() < .5 ? -40 : w + 40;
      const perch = { x: Math.max(26, Math.min(w - 26, spot.x + spot.width * .5)), y: spot.y + spot.height * .52 };
      const route = (ax: number, ay: number, bx: number, by: number) => {
        const cx = (ax + bx) / 2, cy = Math.min(ay, by) - h * .16;
        return Array.from({ length: 25 }, (_, k) => {
          const t = k / 24, q = 1 - t, bob = Math.sin(t * Math.PI * 7) * 11 * Math.sin(Math.PI * t);
          const x = q * q * ax + 2 * q * t * cx + t * t * bx, y = q * q * ay + 2 * q * t * cy + t * t * by + bob;
          const turn = Math.atan2(2 * q * (cy - ay) + 2 * t * (by - cy), 2 * q * (cx - ax) + 2 * t * (bx - cx)) * 180 / Math.PI + 90;
          return { transform: `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${turn.toFixed(1)}deg)` };
        });
      };
      const go = async (frames: Keyframe[], ms: number) => { await fly.animate(frames, { duration: ms, easing: "ease-in-out", fill: "forwards" }).finished; };
      try {
        fly.className = "hm-fly up";
        const inward = route(side, h * (.25 + Math.random() * .3), perch.x, perch.y);
        await go(inward, 5200);
        if (!live) return;
        fly.className = "hm-fly rest";
        await go([inward.at(-1)!, inward.at(-1)!], 5000);
        if (!live) return;
        fly.className = "hm-fly up";
        await go(route(perch.x, perch.y, w - side, h * (.1 + Math.random() * .3)), 5200);
        fly.className = "hm-fly";
      } catch { /* 组件已卸下 */ }
      if (live) wait(20000 + Math.random() * 12000);
    }
    wait(6000);
    return () => { live = false; clearTimeout(timer); };
  }, [on, sky, board]);
}
