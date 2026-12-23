/** 牌桌上的飞牌：只改显示。data-tid 相同的是同一张牌，换了地方就滑过去；新落桌的牌从台上（或牌堆）飞来。 */
import { reducedMotion } from "./staged.ts";

export interface Box { x: number; y: number; w: number }
export const boxOf = (el: Element | null | undefined): Box | null => { const r = el?.getBoundingClientRect(); return r && r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2, w: (el as HTMLElement).offsetWidth * (r.height / Math.max(1, (el as HTMLElement).offsetHeight)) } : null; };
const ease = (u: number) => 1 - (1 - u) ** 3;

/** 从 a 沿弧线飞到 el 自己的位置 */
export function flyIn(el: HTMLElement, a: Box, o: { dur: number; arc?: number; spin?: number; delay?: number }) {
  const b = boxOf(el);
  if (!b || reducedMotion()) return null;
  const dx = a.x - b.x, dy = a.y - b.y, k = a.w / b.w, N = 14, f: Keyframe[] = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N, e = ease(u), up = Math.sin(Math.PI * u);
    f.push({ offset: u, zIndex: 30, transform: `translate(${(dx * (1 - e)).toFixed(1)}px,${(dy * (1 - e) - (o.arc ?? 20) * up).toFixed(1)}px) rotate(${((o.spin ?? 0) * up).toFixed(1)}deg) scale(${(k + (1 - k) * e).toFixed(3)})` });
  }
  return el.animate(f, { duration: o.dur, delay: o.delay ?? 0, fill: "backwards" });
}
/** el 从现在的位置飞到 b，停在那里 */
export function flyTo(el: HTMLElement, b: Box, o: { dur: number; easing?: string; k?: number; spin?: number }) {
  // 还捏在手里的牌，从松手的位置接着飞
  const held = el.style.transform;
  el.style.transform = "";
  const a = boxOf(el);
  if (!a || reducedMotion()) return null;
  return el.animate([{ transform: held || "none" }, { transform: `translate(${b.x - a.x}px,${b.y - a.y}px) rotate(${o.spin ?? 0}deg) scale(${((o.k ?? 1) * b.w) / a.w})` }], { duration: o.dur, easing: o.easing ?? "cubic-bezier(.5,-.1,.7,.6)", fill: "forwards" });
}
export type Shot = Map<string, Box>;
export function shoot(root: HTMLElement): Shot {
  const m: Shot = new Map();
  for (const el of Array.from(root.querySelectorAll<HTMLElement>("[data-tid]"))) { const b = boxOf(el); if (b) m.set(el.dataset.tid!, b); }
  return m;
}
export function shake(el: Element | null | undefined, px: number, dur = 420) {
  if (!el || reducedMotion()) return;
  const f: Keyframe[] = [];
  for (let i = 0; i <= 8; i++) { const k = px * (1 - i / 8); f.push({ transform: i === 8 ? "none" : `translate(${(i % 2 ? k : -k).toFixed(1)}px,${(((i * 7) % 3) - 1) * k * 0.4}px)` }); }
  el.animate(f, { duration: dur });
}
