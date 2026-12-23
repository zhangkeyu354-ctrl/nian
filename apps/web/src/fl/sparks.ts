/** Flip 7 的火花、彩纸、冰碴、爱心：一张画布，只有东西在飞时才跑帧。坐标是屏幕坐标。 */
import { reducedMotion } from "./staged.ts";

type Kind = "spark" | "paper" | "ice" | "heart" | "star" | "ring";
interface P { x: number; y: number; vx: number; vy: number; r: number; vr: number; s: number; c: string; k: Kind; t: number; life: number; g: number; drag: number }
export interface Burst { n: number; colors: string[]; kind?: Kind; speed?: number; up?: number; spread?: number; size?: number; life?: number; g?: number; w?: number; h?: number; delay?: number; drag?: number }
const MAX = 320;

export class Sparks {
  private ps: P[] = [];
  private raf = 0;
  private last = 0;
  private readonly g: CanvasRenderingContext2D | null;
  constructor(private readonly cv: HTMLCanvasElement) { this.g = cv.getContext("2d"); }
  burst(x: number, y: number, o: Burst) {
    if (!this.g || reducedMotion()) return;
    const speed = o.speed ?? 260, spread = o.spread ?? Math.PI * 2, up = o.up ?? -Math.PI / 2, life = o.life ?? 700;
    for (let i = 0; i < o.n && this.ps.length < MAX; i++) {
      const a = up + (Math.random() - 0.5) * spread, v = speed * (0.35 + Math.random() * 0.85);
      this.ps.push({ x: x + (Math.random() - 0.5) * (o.w ?? 0), y: y + (Math.random() - 0.5) * (o.h ?? 0), vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 12, s: (o.size ?? 5) * (0.6 + Math.random() * 0.8), c: o.colors[i % o.colors.length], k: o.kind ?? "spark", t: -(o.delay ?? 0) * Math.random(), life: life * (0.7 + Math.random() * 0.6), g: o.g ?? 700, drag: o.drag ?? 1.8 });
    }
    this.start();
  }
  ring(x: number, y: number, size: number, c: string) {
    if (!this.g || reducedMotion()) return;
    this.ps.push({ x, y, vx: 0, vy: 0, r: 0, vr: 0, s: size, c, k: "ring", t: 0, life: 520, g: 0, drag: 0 });
    this.start();
  }
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; this.ps = []; }
  private start() {
    if (this.raf) return;
    const d = Math.min(2, devicePixelRatio || 1), b = this.cv.getBoundingClientRect(), w = Math.round(b.width * d), h = Math.round(b.height * d);
    if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; }
    this.g!.setTransform(d, 0, 0, d, -b.left * d, -b.top * d);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }
  private readonly frame = (now: number) => {
    const g = this.g!, ms = Math.min(40, now - this.last), dt = ms / 1000;
    this.last = now;
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.cv.width, this.cv.height); g.restore();
    this.ps = this.ps.filter((p) => (p.t += ms) < p.life);
    for (const p of this.ps) {
      if (p.t < 0) continue;
      const f = p.t / p.life, k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vy = p.vy * k + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
      g.globalAlpha = f > 0.6 ? (1 - f) / 0.4 : 1; g.fillStyle = g.strokeStyle = p.c;
      if (p.k === "ring") { const e = 1 - (1 - f) ** 3; g.globalAlpha = 0.9 * (1 - f); g.lineWidth = 7 * (1 - f) + 0.5; g.beginPath(); g.arc(p.x, p.y, p.s * e, 0, 6.29); g.stroke(); continue; }
      if (p.k === "spark") { const v = Math.hypot(p.vx, p.vy) || 1, l = Math.min(26, v * 0.055) + 2; g.lineCap = "round"; g.lineWidth = p.s * 0.55 * (1 - f * 0.6); g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - (p.vx / v) * l, p.y - (p.vy / v) * l); g.stroke(); continue; }
      g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.beginPath();
      if (p.k === "paper") { g.scale(1, Math.cos(p.t / 90 + p.s)); g.rect(-p.s * 0.6, -p.s, p.s * 1.2, p.s * 2); }
      else if (p.k === "ice") { g.moveTo(0, -p.s * 1.5); g.lineTo(p.s * 0.7, 0); g.lineTo(0, p.s * 1.1); g.lineTo(-p.s * 0.5, p.s * 0.1); }
      else if (p.k === "heart") { g.rotate(-p.r + Math.sin(p.t / 160) * 0.3); const s = p.s; g.moveTo(0, s * 0.9); g.bezierCurveTo(-s * 1.6, -s * 0.2, -s * 0.7, -s * 1.3, 0, -s * 0.4); g.bezierCurveTo(s * 0.7, -s * 1.3, s * 1.6, -s * 0.2, 0, s * 0.9); }
      else for (let i = 0; i < 10; i++) { const q = (i * Math.PI) / 5, r = i % 2 ? p.s * 0.42 : p.s; g.lineTo(Math.cos(q) * r, Math.sin(q) * r); }
      g.closePath(); g.fill(); g.restore();
    }
    g.globalAlpha = 1;
    this.raf = this.ps.length ? requestAnimationFrame(this.frame) : 0;
  };
}
