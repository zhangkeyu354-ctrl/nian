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
/** 钱从买家滚到卖家。手机上贴着座位上沿走，电脑上贴着座位左边走，不压画名和字；付给银行的从边上滚出去 */
export function pay(from: string, dest: string, n: number, delay: number) {
  const host = root(), a = spot(from)?.getBoundingClientRect(); if (!host || !a || calm() || !n) return; const r = host.getBoundingClientRect(), side = r.width > r.height, b = spot(dest)?.getBoundingClientRect(), count = Math.min(10, 3 + Math.ceil(n / 8));
  const at = (q: DOMRect) => side ? [q.left - r.left - 16, q.top - r.top + q.height / 2] : [q.left - r.left + q.width / 2, q.top - r.top - 3], [x, y] = at(a), [tx, ty] = b ? at(b) : side ? [x, -30] : [r.width + 30, y], dx = tx - x, dy = ty - y;
  for (let i = 0; i < count; i++) {
    const c = document.createElement("i"); c.className = "moa-coin"; c.style.left = x + "px"; c.style.top = y + "px"; c.style.animationDelay = -i * 90 + "ms"; host.append(c);
    const t = (k: number, z: number) => `translate(calc(-50% + ${dx * k}px), calc(-50% + ${dy * k}px)) scale(${z})`, seat = side ? "translate(40%,-50%) scale(.4)" : "translate(-50%,60%) scale(.4)";
    c.animate([{ transform: seat, opacity: 0, easing: "cubic-bezier(.2,1.4,.5,1)" }, { transform: t(0, 1), opacity: 1, offset: .22, easing: "cubic-bezier(.5,0,.4,1)" }, { transform: t(1, 1), opacity: 1, offset: .82 }, { transform: t(1, .4), opacity: 0 }], { duration: 900, delay: delay + i * 70, fill: "both" }).finished.then(() => c.remove(), () => c.remove());
  }
}
/** 有人出价：手机上座位整块翻成一面竞拍牌，不挡画名；电脑上在座位左边举起来 */
export function paddle(seat: string, who: string, n: number) {
  const host = root(), a = spot(seat)?.getBoundingClientRect(); if (!host || !a || calm()) return; const r = host.getBoundingClientRect(), side = r.width > r.height; host.querySelectorAll(".moa-paddle").forEach(x => x.remove());
  const c = document.createElement("i"), num = document.createElement("b"); c.className = "moa-paddle"; c.setAttribute("aria-hidden", "true"); num.textContent = String(n); c.append(num); host.append(c); let at = "";
  if (side) { c.style.left = a.left - r.left - 6 + "px"; c.style.top = a.top - r.top + a.height / 2 + "px"; at = "translate(-100%, -62%)"; c.style.transformOrigin = "100% 100%"; }
  else { const t = document.createElement("span"); t.textContent = who; c.prepend(t); c.dataset.seat = ""; c.style.left = a.left - r.left + "px"; c.style.top = a.top - r.top + "px"; c.style.width = a.width + "px"; c.style.height = a.height + "px"; }
  c.animate(side ? [{ transform: `${at} rotate(50deg) scale(.4)`, opacity: 0, easing: "cubic-bezier(.2,1.5,.4,1)" }, { transform: `${at} rotate(-5deg)`, opacity: 1, offset: .22 }, { transform: `${at} rotate(3deg)`, offset: .34 }, { transform: at, opacity: 1, offset: .8 }, { transform: `${at} translateY(20%) scale(.8)`, opacity: 0 }]
    : [{ transform: "perspective(300px) rotateX(85deg)", opacity: 0, easing: "cubic-bezier(.2,1.5,.4,1)" }, { transform: "perspective(300px) rotateX(-8deg) scale(1.07)", opacity: 1, offset: .22 }, { transform: "none", offset: .36 }, { transform: "none", opacity: 1, offset: .86 }, { transform: "none", opacity: 0 }], { duration: 1200, fill: "both" }).finished.then(() => c.remove(), () => c.remove());
}
/** 有人写好了暗标：信封落到那个人的座位上。自己的从操作条飞过去 */
export function post(seat: string, mine: boolean) {
  const host = root(), a = spot(seat)?.getBoundingClientRect(), f = host?.querySelector(".moa-act")?.getBoundingClientRect(); if (!host || !a || !f || calm()) return; const r = host.getBoundingClientRect();
  const c = document.createElement("i"); c.className = "moa-mail fly"; c.dataset.on = ""; c.innerHTML = '<i class="bk"></i><i class="ft"></i><i class="fl"></i><img src="/assets/moa/seal.webp" alt="">'; c.style.left = a.left - r.left + a.width / 2 + "px"; c.style.top = a.top - r.top + a.height / 2 + "px"; host.append(c);
  const x = mine ? f.left + f.width / 2 - a.left - a.width / 2 : 0, y = mine ? f.top + f.height / 2 - a.top - a.height / 2 : 0;
  c.animate([{ transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) scale(${mine ? 2.2 : 1.5}) rotate(-8deg)`, opacity: 0 }, { transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) scale(${mine ? 2.2 : 1.5}) rotate(-5deg)`, opacity: 1, offset: .25, easing: "cubic-bezier(.5,0,.3,1)" }, { transform: "translate(-50%,-50%) scale(1)", opacity: 1, offset: .75 }, { transform: "translate(-50%,-50%) scale(.6)", opacity: 0 }], { duration: mine ? 900 : 620, fill: "both" }).finished.then(() => { c.remove(); pulse(seat); }, () => c.remove());
}
export function pulse(name: string, kind: "good" | "bad" = "good") { const el = spot(name); if (!el || calm()) return; el.animate(kind === "good" ? [{ transform: "scale(1)" }, { transform: "scale(1.09)" }, { transform: "scale(1)" }] : [{ transform: "none" }, { transform: "translateX(-5px)" }, { transform: "translateX(5px)" }, { transform: "none" }], { duration: 320, easing: "ease-out" }); }
