/** 卡波的水花、火星和气泡：一张铺满牌桌的画布，只有粒子活着时才跑帧；「减少动态效果」时不画。坐标是屏幕坐标。 */
import { reducedMotion } from "./fx.ts";

type Kind = "drop" | "spark" | "ring" | "sand" | "leaf";
interface P { x: number; y: number; vx: number; vy: number; r: number; vr: number; s: number; c: string; k: Kind; t: number; life: number; g: number; drag: number }
export interface Burst { n: number; colors: string[]; kind?: Kind; speed?: number; up?: number; spread?: number; size?: number; life?: number; g?: number; width?: number }
const MAX = 240;

export class Splash {
  private ps: P[] = [];
  private raf = 0;
  private last = 0;
  private readonly g: CanvasRenderingContext2D | null;
  constructor(private readonly cv: HTMLCanvasElement) { this.g = cv.getContext("2d"); }

  burst(x: number, y: number, o: Burst) {
    if (!this.g || reducedMotion()) return;
    const speed = o.speed ?? 220, spread = o.spread ?? Math.PI * 2, angle = o.up ?? -Math.PI / 2, life = o.life ?? 700;
    for (let i = 0; i < o.n && this.ps.length < MAX; i++) {
      const a = angle + (Math.random() - 0.5) * spread, v = speed * (0.4 + Math.random() * 0.8);
      this.ps.push({
        x: x + (Math.random() - 0.5) * (o.width ?? 0), y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 9,
        s: (o.size ?? 5) * (0.6 + Math.random() * 0.8), c: o.colors[i % o.colors.length], k: o.kind ?? "drop", t: 0, life: life * (0.7 + Math.random() * 0.6), g: o.g ?? 700, drag: 1.6,
      });
    }
    this.start();
  }
  /** 水面上散开的一圈波纹 */
  ring(x: number, y: number, size: number, c = "#e9fbff", delay = 0) {
    if (!this.g || reducedMotion()) return;
    this.ps.push({ x, y, vx: 0, vy: 0, r: 0, vr: 0, s: size, c, k: "ring", t: -delay, life: 620, g: 0, drag: 0 });
    this.start();
  }
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; this.ps = []; }

  private start() {
    if (this.raf) return;
    const d = Math.min(2, devicePixelRatio || 1), w = this.cv.clientWidth, h = this.cv.clientHeight;
    if (this.cv.width !== Math.round(w * d) || this.cv.height !== Math.round(h * d)) { this.cv.width = Math.round(w * d); this.cv.height = Math.round(h * d); }
    const b = this.cv.getBoundingClientRect();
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
      g.globalAlpha = f > 0.65 ? (1 - f) / 0.35 : 1;
      g.fillStyle = g.strokeStyle = p.c;
      if (p.k === "ring") {
        const e = 1 - (1 - f) ** 3;
        g.globalAlpha = 0.75 * (1 - f); g.lineWidth = 3.5 * (1 - f) + 0.6;
        g.beginPath(); g.ellipse(p.x, p.y, p.s * (0.55 + e * 0.75), p.s * (0.34 + e * 0.5), 0, 0, 6.29); g.stroke();
        continue;
      }
      g.save(); g.translate(p.x, p.y);
      if (p.k === "drop") {
        // 水滴顺着飞行方向拉长
        const v = Math.hypot(p.vx, p.vy); g.rotate(Math.atan2(p.vy, p.vx));
        g.beginPath(); g.ellipse(0, 0, p.s * (0.5 + Math.min(0.7, v / 600)), p.s * 0.46, 0, 0, 6.29); g.fill();
      } else if (p.k === "spark") {
        g.rotate(p.r); g.beginPath();
        for (let i = 0; i < 8; i++) { const q = (i * Math.PI) / 4, r = i % 2 ? p.s * 0.32 : p.s; g.lineTo(Math.cos(q) * r, Math.sin(q) * r); }
        g.closePath(); g.fill();
      } else if (p.k === "leaf") {
        g.rotate(p.r); g.scale(1, Math.cos(p.t / 120 + p.s)); g.beginPath(); g.ellipse(0, 0, p.s, p.s * 0.45, 0, 0, 6.29); g.fill();
      } else { g.beginPath(); g.arc(0, 0, p.s * 0.4, 0, 6.29); g.fill(); }
      g.restore();
    }
    g.globalAlpha = 1;
    this.raf = this.ps.length ? requestAnimationFrame(this.frame) : 0;
  };
}
