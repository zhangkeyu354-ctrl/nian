import { calm } from "./bits.tsx";
/** 刚从手里拿出去的画在哪儿，上墙时从那里飞过去 */
let taken: { id: number; rect: DOMRect } | null = null;
export const take = (id: number, el: Element | null) => { if (el) taken = { id, rect: el.getBoundingClientRect() }; };
const root = () => document.querySelector(".moa-table");
export const spot = (name: string) => root()?.querySelector<HTMLElement>(`[data-spot="${name}"]`) ?? null;
const to = (a: DOMRect, b: DOMRect) => `translate(${a.left + a.width / 2 - b.left - b.width / 2}px, ${a.top + a.height / 2 - b.top - b.height / 2}px) scale(${Math.max(.04, a.width / b.width)})`;
/** 画从手牌或者卖家那里飞上墙，挂上钉子晃两下 */
export function hang(el: HTMLElement, id: number, seat: number) {
  if (calm()) return; const b = el.getBoundingClientRect(), from = taken?.id === id ? taken.rect : spot("seat-" + seat)?.getBoundingClientRect(); taken = null; if (!b.width) return;
  const a = from ? to(from, b) : "translateY(-60px)";
  el.animate([{ transform: a + " rotate(-3deg)", opacity: from ? .9 : 0, offset: 0, easing: "cubic-bezier(.3,.7,.3,1)" }, { transform: "translateY(-14px) scale(1.03)", opacity: 1, offset: .5, easing: "cubic-bezier(.5,0,.8,.5)" }, { transform: "none", offset: .62 }, { transform: "rotate(-1.5deg)", offset: .72 }, { transform: "rotate(1deg)", offset: .83 }, { transform: "rotate(-.4deg)", offset: .92 }, { transform: "none", offset: 1 }], { duration: 1050, fill: "backwards" });
}
/** 卖出去的画飞到买家那里 */
export function carry(el: HTMLElement, seat: number, delay: number) {
  const s = spot("seat-" + seat); if (calm() || !s) return () => {}; let run: Animation | undefined;
  const t = setTimeout(() => { const b = el.getBoundingClientRect(); run = el.animate([{ transform: "none", opacity: 1 }, { transform: "scale(1.04) rotate(1deg)", opacity: 1, offset: .25 }, { transform: to(s.getBoundingClientRect(), b), opacity: .15 }], { duration: 620, easing: "cubic-bezier(.6,0,.3,1)", fill: "forwards" }); }, delay);
  return () => { clearTimeout(t); run?.cancel(); };
}
/** 钱从买家飞到卖家，或者飞进银行 */
export function pay(from: string, dest: string, n: number, delay: number) {
  const host = root(), a = spot(from)?.getBoundingClientRect(), b = spot(dest)?.getBoundingClientRect(); if (!host || !a || !b || calm() || !n) return; const r = host.getBoundingClientRect(), count = Math.min(12, 3 + Math.ceil(n / 6));
  for (let i = 0; i < count; i++) {
    const c = document.createElement("i"); c.className = "moa-coin"; c.style.left = a.left - r.left + a.width / 2 + "px"; c.style.top = a.top - r.top + a.height / 2 + "px"; host.append(c);
    const x = b.left + b.width / 2 - a.left - a.width / 2, y = b.top + b.height / 2 - a.top - a.height / 2, k = (i % 2 ? 1 : -1) * (14 + i * 3);
    c.animate([{ transform: "translate(-50%,-50%) scale(.3)", opacity: 0 }, { transform: `translate(calc(-50% + ${k}px), calc(-50% - ${26 + i * 2}px)) scale(1)`, opacity: 1, offset: .3 }, { transform: `translate(calc(-50% + ${x * .6 + k * .6}px), calc(-50% + ${y * .55 - 40}px)) scale(1)`, opacity: 1, offset: .7 }, { transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) scale(.5)`, opacity: 0 }], { duration: 820, delay: delay + i * 55, easing: "ease-in-out", fill: "both" }).finished.then(() => c.remove(), () => c.remove());
  }
}
export function pulse(name: string, kind: "good" | "bad" = "good") { const el = spot(name); if (!el || calm()) return; el.animate(kind === "good" ? [{ transform: "scale(1)" }, { transform: "scale(1.09)" }, { transform: "scale(1)" }] : [{ transform: "none" }, { transform: "translateX(-5px)" }, { transform: "translateX(5px)" }, { transform: "none" }], { duration: 320, easing: "ease-out" }); }
