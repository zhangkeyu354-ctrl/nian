/** 牌在桌上飞。只用位移、旋转、缩放和透明度，演完自己收掉。哪里出错都只是少一段动画，不影响接着玩。 */
export const calm = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
export type Point = { x: number; y: number };
/** air：飞的那一层。from、to 是牌中心。big、small 是起止大小。face 给了就从牌面翻成牌背 */
export function fly(air: HTMLElement, o: { from: Point; to: Point; w: number; face?: Element | null; from0?: number; to0?: number; delay?: number; ms?: number; lift?: number }) {
  const { from, to, w, face, from0 = 1, to0 = .42, delay = 0, ms = 420, lift = 40 } = o, h = w * 1.2, el = document.createElement("div");
  el.className = "hg-fly"; el.style.cssText = `width:${w}px;height:${h}px;--w:${w}px;--h:${h}px`;
  if (face) { const c = face.cloneNode(true) as HTMLElement; c.removeAttribute("data-fresh"); c.querySelectorAll(".hg-num,.hg-tag").forEach(x => x.remove()); el.append(c); } else { const b = document.createElement("div"); b.className = "hg-back"; el.append(b); }
  air.append(el); const at = (p: Point, k: number, turn: number) => `translate(${p.x - w / 2}px,${p.y - h / 2}px) scale(${k}) rotateY(${turn}deg)`, mid = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - lift + Math.abs(from.y - to.y) * .25 };
  let a: Animation; try { a = el.animate(calm() ? [{ opacity: 1, transform: at(from, from0, 0) }, { opacity: 0, transform: at(from, from0, 0) }] : [{ transform: at(from, from0, 0) }, { transform: at(mid, (from0 + to0) / 2 + .06, face ? 90 : 0), offset: .5 }, { transform: at(to, to0, face ? 180 : 0), opacity: 1, offset: .96 }, { transform: at(to, to0, face ? 180 : 0), opacity: 0 }], { duration: ms, delay, fill: "both", easing: "cubic-bezier(.45,.05,.3,1)" }); } catch (e) { el.remove(); throw e; }
  const done = () => el.remove(); a.onfinish = done; a.oncancel = done; setTimeout(done, delay + ms + 400);
}
/** 声波：从铃往外散两圈 */
export function wave(air: HTMLElement, c: Point, size: number) {
  if (calm()) return; for (const delay of [0, 90]) { const r = document.createElement("i"); r.className = "hg-wave"; r.style.cssText = `left:${c.x - size / 2}px;top:${c.y - size / 2}px;width:${size}px;height:${size}px`; setTimeout(() => r.remove(), 900); air.append(r); const a = r.animate([{ transform: "scale(.8)", opacity: .9 }, { transform: "scale(1.9)", opacity: 0 }], { duration: 460, delay, fill: "both", easing: "ease-out" }); a.onfinish = () => r.remove(); }
}
