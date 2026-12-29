import type { News } from "../../../../packages/muffin-time/src/engine.ts";
import { CARDS } from "../../../../packages/muffin-time/src/cards.ts";
import { src } from "./Card.tsx";
import { cue } from "./sfx.ts";
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const box = (root: HTMLElement, at: string) => { const e = root.querySelector(`[data-at="${at}"]`); if (!e) return null; const r = e.getBoundingClientRect(), o = root.getBoundingClientRect(); return r.width ? { x: r.left - o.left + r.width / 2, y: r.top - o.top + r.height * .55 } : null; };
let held: { x: number; y: number; w: number } | null = null;
/** 自己出牌前记下这张牌在手里的位置，飞的时候从那里起手 */
export const lift = (root: HTMLElement | null, c: number) => { const e = root?.querySelector(`[data-testid="mt-c${c}"]`); if (!root || !e) { held = null; return; } const r = e.getBoundingClientRect(), o = root.getBoundingClientRect(); held = { x: r.left - o.left + r.width / 2, y: r.top - o.top + r.height * .55, w: r.width }; };
/** 牌在台面上飞：一条动静一段，一段接一段，来不及就挤一挤 */
export function replay(root: HTMLElement, list: News[], me: number) {
  if (calm() || document.hidden) return; const layer = root.querySelector<HTMLElement>(".mt-fly"); if (!layer) return;
  const slot = Math.min(260, 1500 / Math.max(1, list.length)), seat = (i: number | undefined) => i === undefined ? null : box(root, i === me ? "me" : "s" + i), wide = Math.max(34, Math.min(64, root.clientWidth * .1, root.clientHeight * .12)); let at = 0;
  const send = (a: ReturnType<typeof seat>, b: ReturnType<typeof seat>, n: number, sound: () => void, face?: number[]) => {
    if (!a || !b || !n) return; const t0 = at; setTimeout(sound, t0 + 90); const k = Math.min(n, 6);
    for (let i = 0; i < k; i++) {
      const e = document.createElement("img"); const f = face?.[i]; e.src = src(f === undefined ? "back" : "c/" + CARDS[f].id); if (f !== undefined) e.dataset.face = CARDS[f].kind; e.alt = ""; e.style.width = wide + "px"; layer.append(e);
      const s = (i - (k - 1) / 2) * 9, up = Math.min(90, Math.hypot(b.x - a.x, b.y - a.y) * .28), p = (x: number, y: number, z: number, r: number) => `translate(${x - wide / 2}px, ${y - wide * .7}px) scale(${z}) rotate(${r}deg)`;
      const m = e.animate([{ transform: p(a.x + s, a.y, .55, s), opacity: 0 }, { transform: p(a.x + s, a.y - 16, 1, s * .6), opacity: 1, offset: .16, easing: "cubic-bezier(.4, 0, .3, 1)" }, { transform: p((a.x + b.x) / 2 + s, (a.y + b.y) / 2 - up, 1.12, 8 - s), opacity: 1, offset: .56, easing: "cubic-bezier(.4, 0, .5, 1)" }, { transform: p(b.x + s * .4, b.y, .62, -s), opacity: 1, offset: .94 }, { transform: p(b.x, b.y, .5, 0), opacity: 0 }], { duration: 520 + up, delay: t0 + i * 46, fill: "both" });
      m.onfinish = m.oncancel = () => e.remove();
    }
    at += slot;
  };
  const hit = (i: number | undefined, how: Keyframe[], delay = at) => { const e = i === undefined ? null : root.querySelector(`[data-at="${i === me ? "me" : "s" + i}"] img`); e?.animate(how, { duration: 420, delay, easing: "ease-out" }); };
  const shake = [{ transform: "none" }, { transform: "translateX(-7px) rotate(-5deg)" }, { transform: "translateX(6px) rotate(4deg)" }, { transform: "translateX(-3px)" }, { transform: "none" }], hop = [{ transform: "none" }, { transform: "scale(1.12, .84)" }, { transform: "translateY(-14%) scale(.92, 1.12)" }, { transform: "scale(1.05, .95)" }, { transform: "none" }];
  for (const x of list) {
    if (x.k === "draw") { send(box(root, "deck"), seat(x.w), x.n!, () => cue("draw")); hit(x.w, hop, at + 380); } else if (x.k === "steal") { send(seat(x.w), seat(x.t), x.n!, () => cue("grab")); hit(x.w, shake); } else if (x.k === "gift" || x.k === "scoop") send(seat(x.w), seat(x.t), x.n!, () => cue("grab"));
    else if (x.k === "drop") { send(seat(x.w), box(root, "heap"), x.cs?.length ?? 0, () => cue("drop"), x.cs); hit(x.w, shake); } else if (x.k === "swap" || x.k === "halves") { send(seat(x.w), seat(x.t), 3, () => cue("grab")); at -= slot; send(seat(x.t), seat(x.w), 3, () => cue("grab")); } else if (x.k === "bury") send(seat(x.w), box(root, "deck"), x.n!, () => cue("drop"));
    else if (x.k === "spin" || x.k === "pool") { const n = root.querySelectorAll("[data-at^='s']").length + 1; for (let i = 0; i < n; i++) { const t = at; send(seat(i), x.k === "pool" ? box(root, "deck") : seat((i + (x.n === 1 ? n - 1 : 1)) % n), 3, () => i || cue("grab")); at = t; } at += slot; }
    else if (x.k === "set") { // 自己的从手里放下去，别人的在名牌下面冒出来
      setTimeout(() => cue("trap"), at); const own = x.w === me, l = own ? root.querySelectorAll<HTMLElement>(".mt-traps button") : root.querySelector(`[data-at="s${x.w}"]`)?.closest(".mt-who")?.querySelectorAll<HTMLElement>(".mt-set > *"), e = l?.[l.length - 1], o = root.getBoundingClientRect(), r = e?.getBoundingClientRect();
      if (e && r?.width) e.animate(own && held ? [{ transform: `translate(${held.x - (r.left - o.left + r.width / 2)}px, ${held.y - (r.top - o.top + r.height * .55)}px) scale(${held.w / r.width})`, easing: "cubic-bezier(.4, 0, .5, 1)" }, { transform: "scale(.9)", offset: .84 }, { transform: "none" }] : [{ transform: "translateY(-26px) scale(1.7) rotate(-14deg)", opacity: 0 }, { transform: "scale(.88)", opacity: 1, offset: .75 }, { transform: "none" }], { duration: 440, delay: at, fill: "backwards" }); if (own) held = null; at += slot * .5;
    } else if (x.k === "play") { // 从出牌的人手里甩到台面正中，落下时压一下
      setTimeout(() => cue("play"), at + 200); const card = root.querySelector<HTMLElement>(".mt-land"), own = x.by === me ? held : null, a = own ?? seat(x.by), b = card && box(root, "now"), z = own && card ? own.w / card.clientWidth : .35; if (own) held = null; hit(x.by, hop, at);
      if (card && a && b) card.animate([{ transform: `translate(${a.x - b.x}px, ${a.y - b.y}px) scale(${z}) rotate(${own ? 0 : -26}deg)`, opacity: own ? 1 : .2, easing: "cubic-bezier(.3, .1, .3, 1)" }, { transform: `translate(${(a.x - b.x) * .3}px, ${(a.y - b.y) * .3 - 46}px) scale(1.28) rotate(9deg)`, opacity: 1, offset: .55, easing: "cubic-bezier(.6, 0, .9, .5)" }, { transform: "scale(.93, .9)", offset: .8 }, { transform: "scale(1.03)", offset: .9 }, { transform: "none" }], { duration: 520, delay: at, fill: "backwards" }); at += slot;
    } else if (x.k === "blocked") { setTimeout(() => cue("block"), at); root.querySelector(".mt-now")?.animate(shake, { duration: 420, delay: at }); at += slot; } else if (x.k === "slip" || x.k === "chase") { hit(x.w, shake); setTimeout(() => cue("bad"), at); }
  }
}
