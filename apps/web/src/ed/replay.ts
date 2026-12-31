import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { Ev } from "../../../../packages/eternal-decks/src/engine.ts";
import type { EdSnapshot } from "../../../../packages/eternal-decks/src/protocol.ts";
import { beatOf } from "../../../../packages/eternal-decks/src/show.ts";
import type { Frame, View } from "../../../../packages/eternal-decks/src/view.ts";
import { cue } from "./sfx.ts";
import { SOUND } from "./words.ts";
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** 服务器一次发来好几件事，这里一件一件演：演到哪件，桌面就停在哪件的样子，演完才轮到人操作 */
export function useFilm(snap: EdSnapshot, my: number): { v: View; e: Ev | null; skip: () => void } {
  const [cur, setCur] = useState<{ v: View; e: Ev | null }>({ v: snap.view!, e: null }), queue = useRef<Frame[]>([]), seen = useRef<number | null>(null), timer = useRef(0), at = useRef(snap.view!), last = useRef(snap); last.current = snap;
  const rest = () => { timer.current = 0; at.current = last.current.view!; setCur({ v: at.current, e: null }); };
  const step = () => {
    const f = queue.current.shift(); if (!f) { rest(); return; } at.current = { ...at.current, ...f.d }; setCur({ v: at.current, e: f.e }); const e = f.e;
    if (e.t === "turn") { if (e.seat === my || last.current.view!.cfg.solo) cue("turn"); } else if (e.t === "play" && e.v) cue("cover"); else if (SOUND[e.t]) cue(SOUND[e.t]);
    const long = queue.current.length > 14; timer.current = window.setTimeout(step, (e.t === "draw" && queue.current[0]?.e.t === "draw" ? 130 : beatOf(e)) * (long ? .6 : 1));
  };
  useEffect(() => {
    const seq = snap.view!.seq, film = snap.film ?? [], first = seen.current === null; if (first) seen.current = seq; const fresh = film.filter(f => f.e.n > seen.current!); seen.current = Math.max(seen.current!, seq);
    if (calm() || document.hidden) { queue.current = []; clearTimeout(timer.current); rest(); return; }
    queue.current.push(...fresh); if (!timer.current) { if (queue.current.length) step(); else rest(); }
  }, [snap]);
  useEffect(() => () => { clearTimeout(timer.current); timer.current = 0; queue.current = []; }, []);
  return { ...cur, skip: () => { queue.current = []; clearTimeout(timer.current); rest(); } };
}
const mid = (r: DOMRect) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
/** 牌换了地方就自己滑过去。第一次露面的从它该来的地方出来，没了的飞去弃牌堆 */
export function useGlide(root: RefObject<HTMLElement | null>, v: View, e: Ev | null) {
  const was = useRef(new Map<string, { r: DOMRect; el: HTMLElement }>()), first = useRef(true), size = useRef(""), gem = useRef(0);
  useLayoutEffect(() => {
    const box = root.current; if (!box) return; const wh = `${box.clientWidth}x${box.clientHeight}${box.querySelector(".ed-ask") ? "a" : ""}`, turned = size.current !== wh, still = calm() || first.current || turned; first.current = false; size.current = wh;
    const spot = (k: string) => box.querySelector(`[data-at="${k}"]`)?.getBoundingClientRect(), now = new Map<string, { r: DOMRect; el: HTMLElement }>(), moves: (() => void)[] = [];
    const from = !e ? undefined : e.t === "draw" ? spot("d" + (e.seat2 ?? e.seat)) : e.t === "play" || e.t === "river" || e.t === "craft" || e.t === "swap" || e.t === "give" ? spot("d" + e.seat) : e.t.startsWith("gk") ? spot("gk") : e.t === "take" || e.t === "medusa" ? spot("v") : e.t === "prize" ? spot("goal") : e.t === "kraken" ? spot("v") : undefined;
    for (const el of box.querySelectorAll<HTMLElement>("[data-c]")) {
      // 正在动的牌量到的是半路上的大小：先停下来量真正的位置，没挪窝就接着原来的动
      const c = el.dataset.c!, runs = el.getAnimations().filter(a => a.constructor === Animation && a.playState === "running"), half = runs.length ? el.getBoundingClientRect() : undefined, times = runs.map(a => a.currentTime); for (const a of runs) a.cancel();
      const to = el.getBoundingClientRect(); if (!to.width) continue; now.set(c, { r: to, el }); const old = was.current.get(c)?.r; if (turned) continue;
      if (runs.length && (still || old && Math.abs(old.x - to.x) + Math.abs(old.y - to.y) + Math.abs(old.width - to.width) < 3)) { runs.forEach((a, i) => { a.play(); a.currentTime = times[i]; }); continue; } if (still) continue;
      const src = old ? half ?? old : from; if (!src?.width) continue; const a = mid(src), b = mid(to), dx = a.x - b.x, dy = a.y - b.y, k = old ? Math.min(3, Math.max(.3, src.width / to.width)) : .5; if (Math.abs(dx) + Math.abs(dy) < 3 && Math.abs(k - 1) < .03) continue;
      const far = Math.hypot(dx, dy); moves.push(() => el.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${k})`, zIndex: 8 }, { transform: `translate(${dx * .25}px, ${dy * .25 - Math.min(24, far * .1)}px) scale(${(k + 1) / 2 + .12})`, zIndex: 8, offset: .55 }, { transform: "none", zIndex: 8 }], { duration: Math.min(560, 260 + far * .5), easing: "cubic-bezier(.3, .1, .2, 1)" }));
    }
    for (const go of moves) go();
    if (!still && e && ["clear", "drain", "wreck", "ability", "kappa", "mill"].includes(e.t)) {
      const to = spot("x"), layer = box.querySelector<HTMLElement>(".ed-fx"), base = layer?.getBoundingClientRect(); let i = 0;
      if (to && layer && base) for (const [c, o] of was.current) if (!now.has(c)) {
        const g = o.el.cloneNode(true) as HTMLElement; g.removeAttribute("data-c"); g.removeAttribute("data-at"); g.removeAttribute("data-testid"); g.className = "ed-ghost"; Object.assign(g.style, { left: o.r.left - base.left + "px", top: o.r.top - base.top + "px", width: o.r.width + "px", height: o.r.height + "px" }); layer.append(g);
        const a = mid(o.r), b = mid(to); g.animate([{ transform: "none", opacity: 1 }, { transform: `translate(${(b.x - a.x) * .4}px, ${(b.y - a.y) * .4 - 20}px) scale(.9) rotate(${i % 2 ? 6 : -6}deg)`, opacity: 1, offset: .5 }, { transform: `translate(${b.x - a.x}px, ${b.y - a.y}px) scale(.45)`, opacity: .2 }], { duration: 460, delay: i++ * 45, easing: "cubic-bezier(.4, 0, .5, 1)", fill: "both" }).finished.finally(() => g.remove());
      }
    }
    if (!still && e?.t === "jewel" && gem.current !== e.n) {
      // 宝石从桌子中间飞到那一族身上
      gem.current = e.n; const to = spot("e:" + e.e), layer = box.querySelector<HTMLElement>(".ed-fx"), base = layer?.getBoundingClientRect(); if (to && layer && base) { const g = document.createElement("img"); g.src = "/assets/ed/t/gem.webp"; g.className = "ed-ghost"; Object.assign(g.style, { width: "110px", height: "110px", left: base.width / 2 - 55 + "px", top: base.height * .46 - 55 + "px" }); layer.append(g); const b = mid(to), dx = b.x - base.left - base.width / 2, dy = b.y - base.top - base.height * .46;
        g.animate([{ transform: "scale(.2) rotate(-40deg)", opacity: 0 }, { transform: "scale(1.15)", opacity: 1, offset: .3 }, { transform: "scale(1)", opacity: 1, offset: .5, easing: "cubic-bezier(.5, 0, .7, .4)" }, { transform: `translate(${dx}px, ${dy}px) scale(.22)`, opacity: 1 }], { duration: 820, fill: "both" }).finished.finally(() => g.remove()); }
    }
    was.current = now;
  });
  // 打守门人、反击、弃场：抖一下，幅度很小
  useEffect(() => { const box = root.current; if (!box || !e || calm()) return; const el = box.querySelector<HTMLElement>(e.t === "hurt" ? ".ed-boss" : e.t === "attack" || e.t === "wreck" ? ".ed-field-area" : ".ed-none"); el?.animate([0, -5, 4, -3, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: 320 }); }, [e?.n]);
  void v;
}
