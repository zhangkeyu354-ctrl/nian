import { useLayoutEffect, useRef, type RefObject } from "react";
import type { Ev } from "../../../../packages/sky-team/src/engine.ts";
import type { View } from "../../../../packages/sky-team/src/view.ts";
import { A } from "./art.tsx";
type Box = { x: number; y: number; w: number };
const box = (e: Element | null | undefined): Box | null => { const r = e?.getBoundingClientRect(); return r && r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width } : null; };
/** 让一张图从 a 飞到 b：中间抬高放大，落下时压实。落地才让真的那颗露出来 */
function fly(root: HTMLElement, src: string, a: Box, b: Box, ms: number, o: { turn?: number; up?: number; big?: number; hide?: Element | null; fade?: boolean; land?: () => void } = {}) {
  const m = document.createElement("img"), R = root.getBoundingClientRect(); m.src = src; m.alt = ""; m.className = "sky-flyer"; m.style.width = b.w + "px"; m.style.left = b.x - R.x - b.w / 2 + "px"; m.style.top = b.y - R.y - b.w / 2 + "px"; root.append(m);
  const dx = a.x - b.x, dy = a.y - b.y, k = a.w / b.w, up = o.up ?? Math.min(70, 24 + Math.hypot(dx, dy) * .16), turn = o.turn ?? (dx < 0 ? -1 : 1) * 200, big = o.big ?? 1.4, l: Keyframe[] = [];
  for (let i = 0; i <= 10; i++) { const t = i / 10, q = 1 - (1 - t) ** 1.7, arc = Math.sin(Math.PI * t); l.push({ offset: t, transform: `translate(${dx * (1 - q)}px, ${dy * (1 - q) - up * arc}px) rotate(${turn * (1 - q)}deg) scale(${k + (1 - k) * q + (big - 1) * arc})`, opacity: o.fade ? Math.min(1, 3 - 3 * t) : 1, filter: `drop-shadow(0 ${3 + 13 * arc}px ${3 + 7 * arc}px rgba(0,0,0,${.45 - .2 * arc}))` }); }
  o.hide?.animate([{ opacity: 0 }, { opacity: 0 }], { duration: ms }); const w = m.animate(l, { duration: ms, easing: "linear", fill: "both" }), end = () => { m.remove(); }; w.onfinish = () => { end(); o.land?.(); }; w.oncancel = end; setTimeout(end, ms + 200);
}
const pulse = (root: HTMLElement, b: Box, c: string, size = 2.1) => { const m = document.createElement("i"), R = root.getBoundingClientRect(); m.className = "sky-ring"; m.style.cssText = `left:${b.x - R.x - b.w / 2}px;top:${b.y - R.y - b.w / 2}px;width:${b.w}px;height:${b.w}px;border-color:${c}`; root.append(m); m.animate([{ transform: "scale(.8)", opacity: .9 }, { transform: `scale(${size})`, opacity: 0 }], { duration: 520, easing: "cubic-bezier(.1,.7,.3,1)" }).onfinish = () => m.remove(); setTimeout(() => m.remove(), 800); };
/** 每件事自己的飞行演出：骰子从手里飞上仪表盘，飞机被请出航线，咖啡端到杯架 */
export function useFx(ref: RefObject<HTMLElement | null>, e: Ev | null, s: View, seat: number) {
  const from = useRef<Box | null>(null), done = useRef(0);
  useLayoutEffect(() => {
    const root = ref.current; if (!root || !e || e.n === done.current) return; done.current = e.n; const q = (x: string) => root.querySelector(x);
    if (e.t === "place" && e.at) {
      const put = q(`.sky-spot[data-at="${e.at}"] .sky-put`) as HTMLImageElement | null, b = box(put?.parentElement), p = s.spots[e.at], a = e.seat === seat && from.current || box(q(`.sky-pilot[data-seat="${e.seat}"] > span`)); from.current = null; if (!put || !b || !a || !p) return;
      put.style.animation = "none"; fly(root, put.src, { ...a, w: Math.min(a.w, b.w * 1.15) }, b, 400, { hide: put, land: () => { pulse(root, b, p.seat ? "#ff9a5c" : "#6d92ff", 1.55); put.animate([{ transform: "scale(1.07, .9)" }, { transform: "none" }], { duration: 130, easing: "ease-out" }); q(".sky-panel-box")?.animate([{ transform: "none" }, { transform: "translateY(2px)" }, { transform: "none" }], { duration: 140 }); } });
    } else if (e.t === "radio" && e.a !== undefined) {
      const cell = box(q(`[data-testid="sky-cell-${e.a}"] .sky-craft`)), win = q(".sky-out")?.getBoundingClientRect(); if (!cell || !win) return; const w = 24, left = cell.x < win.x + win.width / 2;
      pulse(root, { ...cell, w: 40 }, "#8fb2ff", 1.9); fly(root, A(s.cfg.id.startsWith("NZIR") ? "penguin" : "plane"), { x: cell.x, y: cell.y, w }, { x: win.x + win.width * (left ? .9 : .1), y: win.y + 10, w: 58 }, 820, { turn: left ? -38 : 38, up: 0, big: 1.1, fade: true });
    } else if (e.t === "gift" && e.k === "coffee") { const cups = root.querySelectorAll(".sky-cup[data-on] img"), cup = cups[cups.length - 1], b = box(cup), seats = root.querySelectorAll(".sky-spot[data-at^=focus][data-put]"), a = box(seats[seats.length - 1]); if (b && a && e.seat !== undefined) fly(root, A("coffee"), a, b, 380, { turn: 0, up: 22, hide: cup }); }
    else if (e.t === "roll") root.querySelectorAll<HTMLImageElement>(".sky-mine .sky-die").forEach((m, i) => { const last = m.src, c = seat === 1 ? "o" : "b", ms = 460 + i * 75; m.style.animation = "none"; m.animate([{ transform: `translate(${190 - i * 18}px, -26px) rotate(${620 + i * 70}deg) scale(1.25)`, opacity: 0 }, { opacity: 1, offset: .12 }, { transform: "translate(-7px, 0) rotate(-14deg) scale(1.04)", offset: .8, easing: "ease-in-out" }, { transform: "none" }], { duration: ms, easing: "cubic-bezier(.2,.6,.4,1)", fill: "backwards" }); for (let k = 1; k < 5; k++) setTimeout(() => { if (m.isConnected) m.src = k === 4 ? last : A(`die-${c}${1 + (i * 2 + k * 5) % 6}`); }, ms * .8 * k / 4); });
  }, [e]);
  return { /** 确认时记下手里那颗在哪 */ lift: () => { from.current = box(ref.current?.querySelector(".sky-mine[data-on] img")); } };
}
