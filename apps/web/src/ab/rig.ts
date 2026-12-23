/** 演出的底子：一步一步排队演，外加飞行、弹字、摇晃这些两款共用的小动作。 */
import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { RoomSnapshot } from "../../../../packages/abraca/src/protocol.ts";
import { Bits } from "./bits.ts";

export type Box = { x: number; y: number; w: number; h: number };
export const calm = () => typeof matchMedia !== "function" || matchMedia("(prefers-reduced-motion: reduce)").matches || typeof Element.prototype.animate !== "function";
export abstract class Rig<S> {
  private live = new Set<Animation>(); private timers = new Set<() => void>(); private dust: Bits | null = null; protected speed = 1;
  constructor(readonly root: () => HTMLElement | null) {}
  /** 换局面前演的；show 可以先把演到一半的局面摆上桌 */
  abstract before(old: S, next: S, show: (s: S) => void): Promise<void>;
  /** 换好局面以后演的，第一次进桌时 old 是 null */
  abstract after(old: S | null, next: S): Promise<void>;
  ready() { const r = this.root(); return !!r && r.offsetWidth > 0 && !document.hidden && !calm(); }
  rush(on: boolean) { this.speed = on ? 2.4 : 1; }
  reset() { this.live.forEach(a => a.cancel()); this.live.clear(); this.timers.forEach(f => f()); this.timers.clear(); this.layer?.replaceChildren(); this.dust?.stop(); const r = this.root(); if (r) delete r.dataset.dim; }
  dispose() { this.reset(); this.dust = null; }
  q<T extends HTMLElement>(sel: string) { return this.root()?.querySelector<T>(sel) ?? null; }
  protected get layer() { return this.q(".ab-layer"); }
  get bits() { if (!this.dust) { const c = this.q<HTMLCanvasElement>(".ab-bits"); if (c) this.dust = new Bits(c); } return this.dust; }
  box(el: Element | string | null | undefined): Box | null {
    const n = typeof el === "string" ? this.q(el) : el, r = this.root(); if (!n || !r) return null; const a = n.getBoundingClientRect(), b = r.getBoundingClientRect();
    return a.width ? { x: a.left + a.width / 2 - b.left, y: a.top + a.height / 2 - b.top, w: a.width, h: a.height } : null;
  }
  wait(ms: number) { return new Promise<void>(ok => { const done = () => { clearTimeout(t); this.timers.delete(done); ok(); }, t = setTimeout(done, ms / this.speed); this.timers.add(done); }); }
  play(el: Element | null | undefined, frames: Keyframe[], ms: number, o: KeyframeAnimationOptions = {}) {
    if (!el) return Promise.resolve(); const a = el.animate(frames, { duration: ms, fill: "both", easing: "ease-out", ...o }); a.playbackRate = this.speed; this.live.add(a);
    return new Promise<void>(ok => { a.onfinish = a.oncancel = () => { this.live.delete(a); ok(); }; });
  }
  /** 在演出层放一个东西，中心对准 b */
  put(html: string | HTMLElement, cls: string, b: { x: number; y: number }, w?: number) {
    const n = document.createElement("div"); n.className = "ab-prop " + cls; if (typeof html === "string") n.innerHTML = html; else n.append(html);
    n.style.left = b.x + "px"; n.style.top = b.y + "px"; if (w) n.style.width = w + "px"; this.layer?.append(n); return n;
  }
  copy(sel: string) { return this.root()?.querySelector(sel)?.cloneNode(true) as HTMLElement | undefined; }
  /** 沿弧线飞，飞完就停在终点；东西先放在起点，大小按起点算 */
  fly(n: HTMLElement, from: Box, to: Box, o: { ms?: number; arc?: number; spin?: number; k0?: number; k1?: number; fade?: boolean; ease?: string } = {}) {
    const dx = to.x - from.x, dy = to.y - from.y, lift = o.arc ?? 30, k0 = o.k0 ?? 1, k1 = o.k1 ?? 1, frames = Array.from({ length: 17 }, (_, i) => { const t = i / 16, e = t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
      return { transform: `translate(-50%,-50%) translate(${dx * e}px,${dy * e - Math.sin(Math.PI * e) * lift}px) rotate(${(o.spin ?? 0) * e}deg) scale(${k0 + (k1 - k0) * e})`, opacity: o.fade ? 1 - e ** 4 : 1 }; });
    return this.play(n, frames, o.ms ?? 420, { easing: o.ease ?? "linear" }).then(() => { n.style.left = to.x + "px"; n.style.top = to.y + "px"; n.style.transform = `translate(-50%,-50%) rotate(${o.spin ?? 0}deg) scale(${k1})`; n.style.opacity = o.fade ? "0" : ""; n.getAnimations().forEach(a => a.cancel()); });
  }
  /** 冒一下字：−1、+2、出包 */
  float(b: Box | null, text: string, tone: "bad" | "good" | "gold" | "plain", big = false) {
    if (!b) return; const n = this.put("", "ab-float", b); n.dataset.tone = tone; n.dataset.big = String(big); n.textContent = text; const half = n.offsetWidth / 2 + 6, w = this.root()?.clientWidth ?? 390; n.style.left = Math.max(half, Math.min(w - half, b.x)) + "px";
    void this.play(n, [{ transform: "translate(-50%,-20%) scale(.5)", opacity: 0 }, { transform: "translate(-50%,-60%) scale(1.2)", opacity: 1, offset: .18 }, { transform: "translate(-50%,-60%) scale(1)", opacity: 1, offset: .72 }, { transform: "translate(-50%,-110%) scale(1)", opacity: 0 }], big ? 1200 : 1000).then(() => n.remove());
  }
  shake(el: Element | null, px = 6, ms = 300) { void this.play(el, [0, 1, -1, .7, -.6, .3, 0].map(k => ({ transform: `translate(${k * px}px,${k * px * .25}px)` })), ms, { fill: "none", easing: "linear" }); }
  pop(el: Element | null, k = 1.14, ms = 320) { void this.play(el, [{ transform: "scale(1)" }, { transform: `scale(${k})`, offset: .4 }, { transform: "scale(1)" }], ms, { fill: "none" }); }
  dim(on: boolean) { const r = this.root(); if (r) { if (on) r.dataset.dim = ""; else delete r.dataset.dim; } }
}

/** 服务器连着发来的几步按顺序演，不让牌桌直接跳到结果。页面在后台、减少动态、刚重连时直接摆最新的；积压多了就加速。 */
export function useStaged<V, O>(latest: RoomSnapshot<V, O>, rig: Rig<RoomSnapshot<V, O>>) {
  type Snap = RoomSnapshot<V, O>; const mark = (s: Snap) => s.match + ":" + s.version;
  const [shown, setShown] = useState(latest), [playing, setPlaying] = useState(false);
  const queue = useRef<Snap[]>([]), current = useRef(latest), busy = useRef(false), alive = useRef(true), newest = useRef(latest); newest.current = latest;
  const commit = useCallback((s: Snap) => { current.current = s; flushSync(() => setShown(s)); }, []);
  const run = useCallback(async (first: boolean) => {
    if (busy.current || !first && !queue.current.length) return; busy.current = true; setPlaying(true);
    if (first && rig.ready()) try { await rig.after(null, current.current); } catch { rig.reset(); }
    while (queue.current.length && alive.current) {
      if (!rig.ready() || queue.current.length > 6) { rig.reset(); commit(newest.current); queue.current = []; break; }
      const next = queue.current.shift()!, old = current.current; rig.rush(queue.current.length > 1);
      try { await rig.before(old, next, commit); } catch (e) { console.warn("演出中断", e); rig.reset(); }
      if (!alive.current) return; commit(next);
      try { await rig.after(old, next); } catch (e) { console.warn("演出中断", e); rig.reset(); }
    }
    busy.current = false; if (!alive.current) return; setPlaying(false); if (current.current !== newest.current && mark(current.current) === mark(newest.current)) commit(newest.current);
  }, [commit, rig]);
  useEffect(() => { alive.current = true; void run(true); return () => { alive.current = false; rig.dispose(); }; }, []);
  useEffect(() => {
    const last = queue.current.at(-1) ?? current.current; if (latest === last) return;
    if (mark(latest) === mark(last)) { if (queue.current.length) queue.current[queue.current.length - 1] = latest; else if (!busy.current) { current.current = latest; setShown(latest); } return; }
    queue.current.push(latest); queueMicrotask(() => void run(false));
  }, [latest, run]);
  return { shown, playing };
}
