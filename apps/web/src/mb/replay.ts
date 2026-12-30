import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { Beat, News, View } from "../../../../packages/mindbug/src/engine.ts";
import { spanOf } from "../../../../packages/mindbug/src/protocol.ts";
import { cue, type Cue } from "./sfx.ts";
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const SOUND: Partial<Record<News["k"], Cue>> = { play: "play", bug: "bug", enter: "land", fx: "fx", mute: "mute", attack: "attack", clash: "clash", hit: "hit", lose: "lose", heal: "heal", hurt: "hurt", dead: "dead", take: "take", drop: "drop", steal: "draw", give: "draw", back: "draw", revive: "play" };
/** 服务器一次发来好几条动静，这里一条一条演：演到哪条，桌面就停在哪条的样子。演完才轮到人操作 */
export function useReplay(v: View): { at: Beat; q: News | null; done: boolean } {
  const [cur, setCur] = useState<{ at: Beat; q: News | null }>({ at: v.now, q: null }), queue = useRef<News[]>([]), seen = useRef<number | null>(null), timer = useRef(0), last = useRef(v); last.current = v;
  const step = () => { const q = queue.current.shift(); if (!q) { timer.current = 0; setCur({ at: last.current.now, q: null }); return; } setCur({ at: q.b, q }); const s = q.k === "turn" && q.by === last.current.me ? "turn" : SOUND[q.k]; if (s) cue(s); timer.current = window.setTimeout(step, spanOf(q) * (queue.current.length > 9 ? .6 : 1)); };
  useEffect(() => {
    // 刚开局从翻牌比大小演起；中途进来的直接看现在的桌面
    if (seen.current === null) seen.current = v.seq <= 3 ? 0 : v.seq; const fresh = v.news.filter(q => q.id > seen.current!); seen.current = v.seq;
    if (calm() || document.hidden) { queue.current = []; clearTimeout(timer.current); timer.current = 0; setCur({ at: v.now, q: null }); return; }
    queue.current.push(...fresh); if (!timer.current) step();
  }, [v.seq, v.asks, v.win]);
  useEffect(() => () => { clearTimeout(timer.current); timer.current = 0; queue.current = []; }, []);
  return { ...cur, done: !cur.q };
}
const mid = (r: DOMRect) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
/** 牌换了地方就自己滑过去：量旧位置，再从旧位置动到新位置。第一次露面的从它该来的地方出来 */
export function useGlide(root: RefObject<HTMLElement | null>, at: Beat, q: News | null) {
  const was = useRef(new Map<string, DOMRect>()), first = useRef(true), size = useRef("");
  useLayoutEffect(() => {
    const box = root.current; if (!box) return; const now = new Map<string, DOMRect>(), spot = (k: string) => box.querySelector(`[data-at="${k}"]`)?.getBoundingClientRect(), wh = `${box.clientWidth}x${box.clientHeight}`, turned = size.current !== wh, quiet = calm() || first.current || turned; first.current = false; size.current = wh; // 转屏、拉窗口：旧位置作废，直接就位
    for (const e of box.querySelectorAll<HTMLElement>("[data-c]")) {
      // 正在动的牌量到的是半路上的大小，拿来当落点会越算越大：先停下来量真正的位置，没挪窝就接着原来的动
      const c = e.dataset.c!, runs = e.getAnimations().filter(a => a.constructor === Animation && a.playState === "running"), seen = runs.length ? e.getBoundingClientRect() : undefined, at = runs.map(a => a.currentTime); for (const a of runs) a.cancel();
      const to = e.getBoundingClientRect(); if (!to.width) continue; now.set(c, to); const last = was.current.get(c);
      if (turned) continue; if (runs.length && (quiet || last && Math.abs(last.x - to.x) + Math.abs(last.y - to.y) + Math.abs(last.width - to.width) < 3)) { runs.forEach((a, i) => { a.play(); a.currentTime = at[i]; }); continue; } if (quiet) continue;
      const old = last && (seen ?? last), from = old ?? (q?.k === "revive" ? spot("pile" + q.by) : e.dataset.from ? spot(e.dataset.from) : undefined); if (!from || !from.width) continue; const a = mid(from), b = mid(to), dx = a.x - b.x, dy = a.y - b.y, k = old ? Math.min(3, Math.max(.3, old.width / to.width)) : .45; if (Math.abs(dx) + Math.abs(dy) < 3 && Math.abs(k - 1) < .03) continue;
      const far = Math.hypot(dx, dy); e.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${k})`, zIndex: 6 }, { transform: `translate(${dx * .3}px, ${dy * .3 - Math.min(26, far * .1)}px) scale(${(k + 1) / 2 + .1})`, zIndex: 6, offset: .55 }, { transform: "none", zIndex: 6 }], { duration: Math.min(620, 280 + far * .5), easing: "cubic-bezier(.3, .1, .2, 1)" });
    }
    was.current = now;
  });
  // 冲出去、撞上、挨打：只动那一张牌和它的生物
  useEffect(() => {
    const box = root.current; if (!box || !q || calm()) return; const el = (c: number | undefined) => c === undefined ? null : box.querySelector<HTMLElement>(`[data-c="${c}"]`), spot = (k: string) => box.querySelector<HTMLElement>(`[data-at="${k}"]`);
    const rush = (e: HTMLElement | null, to: HTMLElement | null, far: number, ms: number) => { if (!e || !to) return; const a = mid(e.getBoundingClientRect()), b = mid(to.getBoundingClientRect()), dx = (b.x - a.x) * far, dy = (b.y - a.y) * far, tilt = Math.max(-9, Math.min(9, dx * .06)); e.animate([{ transform: "none", zIndex: 7 }, { transform: `translate(${-dx * .1}px, ${-dy * .13}px) scale(1.06) rotate(${-tilt * .5}deg)`, zIndex: 7, offset: .26, easing: "cubic-bezier(.6, 0, .9, .4)" }, { transform: `translate(${dx}px, ${dy}px) scale(1.1) rotate(${tilt}deg)`, zIndex: 7, offset: .46, easing: "cubic-bezier(.1, .8, .3, 1)" }, { transform: `translate(${dx * .86}px, ${dy * .86}px) scale(1.04)`, zIndex: 7, offset: .58 }, { transform: "none", zIndex: 7 }], { duration: ms }); };
    const shake = (e: HTMLElement | null, delay: number, big = 1) => e?.animate([0, -8, 7, -5, 3, 0].map(x => ({ transform: `translate(${x * big}px, ${Math.abs(x) * .4 * big}px)` })), { duration: 360, delay });
    if (q.k === "clash") { rush(el(q.c), el(q.to), .62, 900); shake(el(q.to), 410); shake(box.querySelector(".mb-field"), 410, .45); } else if (q.k === "hit") { rush(el(q.c), spot("life" + q.by), .74, 920); shake(spot("life" + q.by), 420, 1.3); shake(box.querySelector(".mb-field"), 420, .5); } else if (q.k === "lose") shake(spot("life" + q.by), 60);
  }, [q?.id]);
}
