import { useLayoutEffect, useRef, type RefObject } from "react";
import type { View } from "../../../../packages/the-gang/src/engine.ts";
import { chipHtml } from "./bits.tsx";
import { calm } from "./parts.tsx";
import { cue } from "./sfx.ts";

type Hold = { r: number; id: number; star: number; dark?: boolean; from: number | null; to: number | null };
/** 前后两次画面里，哪些筹码换了地方。r = 0 是撤退筹码 */
export function moved(a: View, b: View): Hold[] {
  if (a.heist !== b.heist || a.round < 1) return []; const r = a.round, out: Hold[] = [];
  if (!b.dark.includes(r)) (b.chips[r] ?? []).forEach((c, id) => { const old = a.chips[r]?.[id]; if (old && old.hold !== c.hold) out.push({ r, id, star: c.star, dark: c.dark, from: old.hold, to: c.hold }); });
  b.exits.forEach((c, id) => { const old = a.exits[id]; if (old && old.hold !== c.hold) out.push({ r: 0, id, star: 0, from: old.hold, to: c.hold }); });
  return out;
}
/** 筹码从一个地方飞到另一个地方：落点那枚先藏着，飞到了再露出来。skip 是自己刚用手拖过去的那枚 */
export function useFly(root: RefObject<HTMLElement | null>, v: View, me: number, skip: RefObject<string>) {
  const last = useRef(v), spots = useRef(new Map<string, DOMRect>());
  useLayoutEffect(() => {
    const el = root.current, prev = last.current; last.current = v; if (!el) return;
    const find = (k: string) => el.querySelector<HTMLElement>(`[data-spot="${k}"]`), old = spots.current, layer = el.querySelector<HTMLElement>(".tg-air")!, base = el.getBoundingClientRect();
    const place = (h: Hold, who: number | null) => who === null ? `pool-${h.r}-${h.id}` : `seat-${who}${h.r ? "" : "-x"}`;
    if (prev !== v) for (const h of moved(prev, v)) {
      const drag = skip.current === `${h.r}-${h.id}` && h.to === me; if (drag) skip.current = "";
      cue(h.to === null ? "put" : h.from === null ? "chip" : "steal"); if (calm() || drag || document.hidden) continue;
      const a = old.get(place(h, h.from)) ?? find(place(h, h.from))?.getBoundingClientRect() ?? (h.from !== null ? find(`seat-${h.from}`)?.getBoundingClientRect() : undefined), dest = find(place(h, h.to)) ?? (h.to !== null ? find(`seat-${h.to}`) : null), b = dest?.getBoundingClientRect(); if (!a || !b || !a.width || !b.width) continue;
      const d = document.createElement("div"), w = Math.min(Math.max(a.width, b.width), 60); d.className = "tg-fly"; d.innerHTML = chipHtml(h.r, h.star, h.dark); d.style.setProperty("--c", w + "px"); layer.append(d);
      const at = (x: DOMRect, k: number, lift = 0) => `translate(${x.left + x.width / 2 - base.left - w / 2}px, ${x.top + x.height / 2 - base.top - w / 2 - lift}px) scale(${k})`, mid = { left: (a.left + b.left) / 2, top: (a.top + b.top) / 2, width: (a.width + b.width) / 2, height: (a.height + b.height) / 2 } as DOMRect, far = Math.hypot(a.left - b.left, a.top - b.top);
      const live = dest?.firstElementChild as HTMLElement | null; if (live) live.style.visibility = "hidden";
      const run = d.animate([{ transform: at(a, a.width / w) }, { transform: at(mid, 1.16, 26), offset: .5 }, { transform: at(b, b.width / w) }], { duration: 260 + Math.min(220, far * .5), easing: "cubic-bezier(.4,0,.25,1)" });
      const done = () => { d.remove(); if (live) { live.style.visibility = ""; live.animate([{ transform: "scale(1.14)" }, { transform: "scale(1)" }], { duration: 130 }); } }; run.onfinish = done; run.oncancel = done;
    }
    const next = new Map<string, DOMRect>(); el.querySelectorAll<HTMLElement>("[data-spot]").forEach(x => next.set(x.dataset.spot!, x.getBoundingClientRect())); spots.current = next;
  });
}
