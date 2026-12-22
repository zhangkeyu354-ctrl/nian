/**
 * 璀璨宝石 / 对决的演出：宝石碎光、贵族（皇室）登场、跟着回合走的灯光。
 * 碎光画在一张画布上，只在有粒子时跑帧；系统设了「减少动态」时全部跳过。
 */
import { useLayoutEffect, type RefObject } from "react";
import { center, fxLayer, reduced } from "./fx.ts";

/** 每种筹码的碎光颜色 */
export const GLINT: Record<string, string> = {
  white: "#f4fbff", blue: "#74adff", green: "#66e29b", red: "#ff8a78", black: "#cbb8ad",
  gold: "#ffd766", pearl: "#ffe6f4", glass: "#8ff5ea",
};

interface P { x: number; y: number; vx: number; vy: number; s: number; r: number; vr: number; c: string; t: number; life: number; g: number; k: "glint" | "ring" | "shard" }
const MAX = 240;
let canvas: HTMLCanvasElement | null = null;
let ps: P[] = [];
let raf = 0;
let last = 0;

function surface() {
  const layer = fxLayer();
  if (!canvas || !canvas.isConnected) {
    canvas = document.createElement("canvas");
    canvas.className = "gm-glints";
    layer.appendChild(canvas);
  }
  const d = Math.min(2, devicePixelRatio || 1);
  const w = Math.round(innerWidth * d), h = Math.round(innerHeight * d);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const g = canvas.getContext("2d");
  g?.setTransform(d, 0, 0, d, 0, 0);
  return g;
}
function frame(now: number) {
  const g = surface();
  if (!g) { raf = 0; ps = []; return; }
  const ms = Math.min(40, now - last), dt = ms / 1000;
  last = now;
  g.clearRect(0, 0, innerWidth, innerHeight);
  ps = ps.filter((p) => (p.t += ms) < p.life);
  g.globalCompositeOperation = "lighter";
  for (const p of ps) {
    if (p.t < 0) continue;
    const f = p.t / p.life;
    if (p.k === "ring") {
      g.globalAlpha = 0.8 * (1 - f) ** 1.5;
      g.strokeStyle = p.c;
      g.lineWidth = 3 * (1 - f) + 0.5;
      g.beginPath();
      g.arc(p.x, p.y, p.s * (0.35 + 0.95 * (1 - (1 - f) ** 3)), 0, 6.283);
      g.stroke();
      continue;
    }
    const drag = Math.exp(-2.6 * dt);
    p.vx *= drag;
    p.vy = p.vy * drag + p.g * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.r += p.vr * dt;
    g.save();
    g.translate(p.x, p.y);
    g.fillStyle = p.c;
    if (p.k === "glint") {
      // 四角星芒，闪两下再灭
      const tw = 0.55 + 0.45 * Math.sin(p.t / 55 + p.r * 3);
      g.globalAlpha = (f > 0.6 ? (1 - f) / 0.4 : 1) * tw;
      const L = p.s, n = p.s * 0.16;
      g.beginPath();
      g.moveTo(0, -L); g.lineTo(n, -n); g.lineTo(L, 0); g.lineTo(n, n); g.lineTo(0, L); g.lineTo(-n, n); g.lineTo(-L, 0); g.lineTo(-n, -n);
      g.fill();
    } else {
      // 小切面宝石碎片
      g.rotate(p.r);
      g.scale(1, 0.55 + 0.45 * Math.abs(Math.cos(p.t / 110)));
      g.globalAlpha = f > 0.65 ? (1 - f) / 0.35 : 0.95;
      const L = p.s * 0.6;
      g.beginPath();
      g.moveTo(-L, 0); g.lineTo(-L * 0.4, -L * 0.7); g.lineTo(L * 0.5, -L * 0.7); g.lineTo(L, 0); g.lineTo(0, L);
      g.fill();
    }
    g.restore();
  }
  g.globalAlpha = 1;
  g.globalCompositeOperation = "source-over";
  raf = ps.length ? requestAnimationFrame(frame) : 0;
}
function start() {
  if (raf) return;
  last = performance.now();
  raf = requestAnimationFrame(frame);
}

/** 在某处炸开一把碎光。power 大约 0.4（一枚宝石落袋）到 2（贵族来访） */
export function sparkle(at: DOMRect | { x: number; y: number } | null | undefined, colors: string | string[], power = 0.5) {
  if (!at || reduced()) return;
  const c = "width" in at ? center(at) : at;
  const list = Array.isArray(colors) ? colors : [colors];
  const n = Math.round(12 * power);
  for (let i = 0; i < n && ps.length < MAX; i++) {
    const a = Math.random() * 6.283, v = (90 + Math.random() * 190) * Math.sqrt(power);
    const shard = power > 0.8 && i % 3 === 0;
    ps.push({
      x: c.x, y: c.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 50 * power, r: Math.random() * 6, vr: (Math.random() - 0.5) * 12,
      s: (shard ? 8 : 6) + Math.random() * 5 * Math.min(1.6, power + 0.5), c: list[i % list.length], t: 0, life: 420 + Math.random() * 420 * Math.min(1.5, 0.6 + power), g: shard ? 420 : 120, k: shard ? "shard" : "glint",
    });
  }
  if (power >= 0.8) ps.push({ x: c.x, y: c.y, vx: 0, vy: 0, s: 46 * power, r: 0, vr: 0, c: list[0], t: 0, life: 520, g: 0, k: "ring" });
  start();
}

/** 胜利时从两侧喷出的宝石碎片 */
export function fanfare() {
  if (reduced()) return;
  const colors = Object.values(GLINT);
  for (const [k, side] of [[0, 0], [1, 1], [2, 0], [3, 1]]) {
    window.setTimeout(() => {
      for (let i = 0; i < 34 && ps.length < MAX; i++) {
        const a = (side ? Math.PI : 0) + (side ? 1 : -1) * (0.75 + Math.random() * 0.6);
        const v = 520 + Math.random() * 620;
        ps.push({ x: side ? innerWidth + 8 : -8, y: innerHeight * 0.72, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 6, vr: (Math.random() - 0.5) * 14, s: 9 + Math.random() * 9, c: colors[i % colors.length], t: 0, life: 1500 + Math.random() * 900, g: 560, k: i % 4 ? "shard" : "glint" });
      }
      start();
    }, k * 280);
  }
}

let sceneUntil = 0;
/** 登场还剩多久：后面的动作等它演完再开始，免得在暗场里飞牌 */
export const sceneLeft = () => Math.max(0, Math.min(2200, sceneUntil - performance.now() - 200));
/**
 * 登场：全场暗下来，一束光追着肖像到台前，停一拍亮出名目，再送到得主那里。
 * 多位接连来时自动排队。返回从现在起到落座的毫秒数（没播就是 0）。
 */
export function scene(o: { html: string; from: DOMRect; to: DOMRect; title: string; note?: string; delay?: number; onShow?: () => void; onLand?: () => void }): number {
  if (reduced() || !o.from.width || !o.to.width) { o.onShow?.(); o.onLand?.(); return 0; }
  const now = performance.now();
  const wait = Math.max(o.delay ?? 0, sceneUntil - now);
  const IN = 520, HOLD = 950, OUT = 560, all = IN + HOLD + OUT;
  sceneUntil = now + wait + all;
  const size = Math.min(innerWidth * 0.46, innerHeight * 0.36, 240);
  const cx = innerWidth / 2, cy = innerHeight * 0.4;
  const a = center(o.from), b = center(o.to);
  const box = document.createElement("div");
  box.className = "gm-scene";
  box.innerHTML = `<div class="gm-scene-dark"></div><div class="gm-scene-star" style="width:${size}px;height:${size}px;left:${cx - size / 2}px;top:${cy - size / 2}px"><i class="gm-scene-rays"></i><div class="gm-scene-who">${o.html}</div></div><div class="gm-scene-text" style="top:${cy + size / 2 + 18}px"><b></b><span></span></div>`;
  box.querySelector(".gm-scene-text b")!.textContent = o.title;
  box.querySelector(".gm-scene-text span")!.textContent = o.note ?? "";
  const t = { delay: wait, duration: all, fill: "both" as const };
  const k1 = IN / all, k2 = (IN + HOLD) / all;
  const move = (dx: number, dy: number, s: number) => `translate(${dx}px,${dy}px) scale(${s})`;
  const s0 = o.from.width / size, s1 = Math.max(0.12, Math.min(0.4, o.to.height / size));
  const land = move(b.x - cx, b.y - cy, s1);
  const outEase = "cubic-bezier(.6,0,.7,.4)", inEase = "cubic-bezier(.2,.85,.25,1)";
  fxLayer().appendChild(box);
  const who = box.querySelector(".gm-scene-star")!.animate([
    { transform: move(a.x - cx, a.y - cy, s0), opacity: 1, offset: 0, easing: inEase },
    { transform: move(0, 0, 1), opacity: 1, offset: k1, easing: "linear" },
    { transform: move(0, -4, 1.03), opacity: 1, offset: k2, easing: outEase },
    { transform: land, opacity: 0.2, offset: 1 },
  ], t);
  // 暗场中间留一个亮洞，跟着肖像走
  box.querySelector(".gm-scene-dark")!.animate([
    { transform: move(a.x - cx, a.y - cy, 1), opacity: 0, offset: 0, easing: inEase },
    { transform: move(0, 0, 1), opacity: 1, offset: k1, easing: "linear" },
    { transform: move(0, 0, 1), opacity: 1, offset: k2, easing: outEase },
    { transform: move(b.x - cx, b.y - cy, 1), opacity: 0, offset: 1 },
  ], t);
  box.querySelector(".gm-scene-rays")!.animate([
    { opacity: 0, transform: "rotate(0deg) scale(.4)", offset: 0 }, { opacity: 0, transform: "rotate(12deg) scale(.6)", offset: k1 * 0.7 },
    { opacity: 1, transform: "rotate(30deg) scale(1)", offset: k1 + 0.1 }, { opacity: 1, transform: "rotate(58deg) scale(1.05)", offset: k2 - 0.04 },
    { opacity: 0, transform: "rotate(70deg) scale(.7)", offset: Math.min(1, k2 + 0.08) }, { opacity: 0, transform: "rotate(70deg) scale(.7)", offset: 1 },
  ], t);
  box.querySelector(".gm-scene-text")!.animate([
    { opacity: 0, transform: "translateY(14px)", offset: 0 }, { opacity: 0, transform: "translateY(14px)", offset: k1 * 0.75 },
    { opacity: 1, transform: "none", offset: k1 + 0.05 }, { opacity: 1, transform: "none", offset: k2 - 0.03 },
    { opacity: 0, transform: "translateY(-6px)", offset: Math.min(1, k2 + 0.05) }, { opacity: 0, transform: "none", offset: 1 },
  ], t);
  window.setTimeout(() => { sparkle({ x: cx, y: cy }, [GLINT.gold, "#fff3c4", "#ffffff"], 2); o.onShow?.(); }, wait + IN - 60);
  who.onfinish = who.oncancel = () => { box.remove(); sparkle(b, [GLINT.gold, "#fff3c4"], 1); o.onLand?.(); };
  return wait + all;
}

/** 台灯：光圈停在正在行动的人那里，换人时移过去 */
export function useTurnLight(root: RefObject<HTMLElement | null>, seat: number, on: boolean) {
  useLayoutEffect(() => {
    const el = root.current;
    const light = el?.querySelector<HTMLElement>(".gm-turnlight i");
    if (!el || !light) return;
    const place = () => {
      const r = el.querySelector(`[data-seat="${seat}"]`)?.getBoundingClientRect();
      const box = el.getBoundingClientRect();
      if (!r?.width) return;
      light.style.transform = `translate(${(r.left + r.width / 2 - box.left).toFixed(0)}px, ${(r.top + r.height / 2 - box.top).toFixed(0)}px) scale(${(Math.max(r.width, 240) / 300).toFixed(2)}, ${(Math.max(r.height * 2.2, 200) / 300).toFixed(2)})`;
      light.style.opacity = on ? "1" : "0";
    };
    place();
    addEventListener("resize", place);
    return () => removeEventListener("resize", place);
  }, [seat, on]);
}
