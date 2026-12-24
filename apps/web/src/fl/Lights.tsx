/** 七道灯拱门：凑到几张不同数字就亮几道，越近越热。图由 scripts/flip7-stage 渲染，一张没开灯的底图加八层灯光，在画布上按亮度相加。 */
import { useEffect, useRef } from "react";
import { reducedMotion } from "./staged.ts";

/** 灯光图放在哪；复仇版传自己的目录 */
const DIR = "/assets/fl/stage/";
const N = 8; // 七道门 + 尽头的 7
/** 每张底图的宽高，和尽头那个 7 的中心在画面里的高度 */
const PLATE = { tall: { w: 900, h: 1950, cy: 0.405 }, wide: { w: 1920, h: 1200, cy: 0.44 } };
export type Mood = "play" | "idle" | "bust" | "freeze" | "flip3" | "flip7" | "win";
export const ARCH = ["#5fe0cf", "#a6e36a", "#ffd23f", "#ffab2e", "#ff7a2e", "#ff4440", "#ffdf9a"];

const cache = new Map<string, HTMLImageElement>();
const load = (src: string, on: () => void) => {
  let im = cache.get(src);
  if (!im) { im = new Image(); im.src = src; cache.set(src, im); }
  if (!im.complete) im.addEventListener("load", on, { once: true });
  return im;
};

/** 第 i 盏（0–6 门，7 是尽头的字）在 t 毫秒时该多亮 */
function want(mood: Mood, lit: number, i: number, t: number): number {
  const door = i < 7;
  switch (mood) {
    case "idle": return door ? 0.16 + 0.84 * Math.max(0, Math.cos(((t / 420 - i) / 7) * Math.PI * 2)) ** 3 : 0.8;
    case "win": case "flip7": {
      if (!door) return 1;
      if (t < 1100) return t > i * 110 ? 1 : 0.1;
      return (Math.floor(t / 130) + i) % 3 === 0 ? 0.35 : 1;
    }
    case "bust": {
      // 先乱闪，再从最近的一道往里一道道跳闸
      const off = 380 + (6 - i) * 55;
      if (t > off) return 0;
      return (door ? i < lit : true) ? (Math.sin(t * 0.09 + i * 2.1) > 0 ? 1 : 0.12) : 0;
    }
    case "freeze": return door ? (i < lit ? 0.95 : 0.22) : 0.7;
    case "flip3": return door ? (i < lit ? 1 : 0.28 * Math.max(0, Math.sin(t / 130 - i * 0.8))) : 0.6 + 0.4 * Math.sin(t / 90);
    default: return door ? (i < lit ? 1 : 0) : 0.55;
  }
}
const TINT: Partial<Record<Mood, string>> = { freeze: "#7cc8ff", bust: "#ff8d7a" };
/** 这些灯光一直在动；其余亮到位就停，不占电 */
const LIVE = new Set<Mood>(["idle", "flip3", "flip7", "win", "bust"]);

export function Lights({ mood, lit = 0, anchor, tick = 0, dir = DIR }: { dir?: string; mood: Mood; lit?: number; /** 尽头的 7 对准这个元素的中心 */ anchor?: string; /** 变一次就从头播这种灯光 */ tick?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const now = useRef({ mood, lit, at: 0 });
  const level = useRef<number[]>(Array(N).fill(0));
  const wake = useRef<() => void>(() => {});
  useEffect(() => { now.current = { mood, lit, at: performance.now() }; wake.current(); }, [mood, lit, tick]);
  useEffect(() => {
    const cv = ref.current!, el = box.current!, g = cv.getContext("2d");
    if (!g) return;
    let raf = 0, prev = 0, kind: "tall" | "wide" = "tall", tint = 0, tintC = "#7cc8ff";
    const calm = reducedMotion(), pic = (n: string, on: () => void) => load(`${dir}${n}.webp`, on);
    const draw = (time: number) => {
      raf = 0;
      const { mood, lit, at } = now.current, slow = mood === "idle";
      // 待机的跑马灯一秒二十来帧就够
      if (slow && time - prev < 42 && prev) { raf = requestAnimationFrame(draw); return; }
      const dt = Math.min(60, time - (prev || time - 16)); prev = time;
      const base = pic(kind + "-base", kick);
      let moving = false;
      const L = level.current;
      for (let i = 0; i < N; i++) {
        const w = calm ? (mood === "bust" ? 0 : mood === "play" || mood === "freeze" ? want(mood, lit, i, 9e5) : i < 7 && mood !== "idle" ? 1 : 0.6) : want(mood, lit, i, time - at);
        const k = 1 - Math.exp(-dt / (mood === "bust" ? 26 : w > L[i] ? 70 : 150));
        L[i] += (w - L[i]) * k;
        if (Math.abs(w - L[i]) > 0.01) moving = true; else L[i] = w;
      }
      const tw = TINT[mood] ? (mood === "bust" ? 0.5 : 0.85) : 0;
      if (TINT[mood]) tintC = TINT[mood]!;
      tint += (tw - tint) * (1 - Math.exp(-dt / 120)); if (Math.abs(tw - tint) > 0.01) moving = true; else tint = tw;
      g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
      if (base.complete && base.naturalWidth) g.drawImage(base, 0, 0, cv.width, cv.height);
      g.globalCompositeOperation = "lighter";
      for (let i = 0; i < N; i++) {
        if (L[i] < 0.01) continue;
        const im = pic(`${kind}-${i < 7 ? i + 1 : "sign"}`, kick);
        if (!im.complete || !im.naturalWidth) continue;
        g.globalAlpha = Math.min(1, L[i]); g.drawImage(im, 0, 0, cv.width, cv.height);
      }
      if (tint > 0.01) { g.globalCompositeOperation = "multiply"; g.globalAlpha = tint; g.fillStyle = tintC; g.fillRect(0, 0, cv.width, cv.height); }
      if (moving || (!calm && LIVE.has(mood) && !(mood === "bust" && time - at > 1200))) raf = requestAnimationFrame(draw); else prev = 0;
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(draw); };
    wake.current = kick;
    const fit = () => {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return;
      kind = w / h > 0.9 ? "wide" : "tall";
      const p = PLATE[kind], s = Math.max(w / p.w, h / p.h), W = p.w * s, H = p.h * s;
      const cw = kind === "tall" ? 720 : 1440, ch = Math.round((cw * p.h) / p.w);
      if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
      const a = anchor ? el.parentElement?.parentElement?.querySelector(anchor)?.getBoundingClientRect() : null;
      const y = a?.height ? a.top + a.height / 2 - el.getBoundingClientRect().top : h * 0.4;
      Object.assign(cv.style, { width: W + "px", height: H + "px", left: (w - W) / 2 + "px", top: Math.min(0, Math.max(h - H, y - p.cy * H)) + "px" });
      kick();
    };
    fit();
    for (let i = 1; i <= 7; i++) pic(`${kind}-${i}`, kick);
    const ro = new ResizeObserver(fit); ro.observe(el);
    const a = anchor ? el.parentElement?.parentElement?.querySelector(anchor) : null;
    if (a) ro.observe(a);
    const vis = () => { if (!document.hidden) kick(); };
    document.addEventListener("visibilitychange", vis);
    return () => { cancelAnimationFrame(raf); raf = 0; ro.disconnect(); document.removeEventListener("visibilitychange", vis); };
  }, [anchor]);
  return <div className="fl-hold" aria-hidden="true"><div className="fl-lights" ref={box}><canvas ref={ref} /></div></div>;
}
