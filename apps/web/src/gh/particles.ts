/** 彩纸、金币、水汽、酒花、灰尘，画在一张画布上；没有粒子时不跑帧。平涂，不发光。 */
export type Bit = "paper" | "coin" | "steam" | "drop" | "dust" | "star" | "petal";
interface P { k: Bit; x: number; y: number; vx: number; vy: number; r: number; vr: number; s: number; c: string; t: number; life: number; g: number; drag: number; w: number }
export interface Burst { count: number; colors: string[]; speed?: number; angle?: number; spread?: number; size?: number; life?: number; gravity?: number; width?: number; drag?: number; delay?: number }
const MAX = 260, INK = "#3a2a1c";
export class Particles {
  private ps: P[] = []; private raf = 0; private last = 0; private g: CanvasRenderingContext2D | null;
  constructor(private canvas: HTMLCanvasElement) { this.g = canvas.getContext("2d"); }
  /** x、y 是屏幕坐标。 */
  burst(k: Bit, x: number, y: number, o: Burst) {
    if (!this.g) return; const at = this.canvas.getBoundingClientRect(), speed = o.speed ?? 180, angle = o.angle ?? -Math.PI / 2, spread = o.spread ?? Math.PI * 2;
    for (let i = 0; i < o.count && this.ps.length < MAX; i++) {
      const a = angle + (Math.random() - .5) * spread, v = speed * (.4 + Math.random() * .8);
      this.ps.push({ k, x: x - at.left + (Math.random() - .5) * (o.width ?? 0), y: y - at.top, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 6.3, vr: (Math.random() - .5) * 11, s: (o.size ?? 6) * (.7 + Math.random() * .6), c: o.colors[i % o.colors.length], t: -(o.delay ?? 0), life: (o.life ?? 900) * (.7 + Math.random() * .6), g: o.gravity ?? (k === "steam" ? -26 : k === "paper" || k === "petal" ? 150 : k === "dust" ? 30 : 620), drag: o.drag ?? (k === "paper" || k === "petal" ? 1.7 : k === "dust" || k === "steam" ? 3 : 1), w: Math.random() * 6.3 });
    }
    this.start();
  }
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; this.ps = []; this.g?.clearRect(0, 0, this.canvas.width, this.canvas.height); }
  private start() {
    if (this.raf) return; const d = Math.min(2, devicePixelRatio || 1), w = Math.round(this.canvas.clientWidth * d), h = Math.round(this.canvas.clientHeight * d);
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.g!.setTransform(d, 0, 0, d, 0, 0); this.last = performance.now(); this.raf = requestAnimationFrame(this.frame);
  }
  private frame = (now: number) => {
    const g = this.g!, ms = Math.min(40, now - this.last), dt = ms / 1000; this.last = now;
    g.clearRect(0, 0, this.canvas.clientWidth, this.canvas.clientHeight); this.ps = this.ps.filter(p => (p.t += ms) < p.life);
    for (const p of this.ps) {
      if (p.t < 0) continue; const f = p.t / p.life, k = Math.exp(-p.drag * dt);
      p.vx = p.vx * k + (p.k === "paper" || p.k === "petal" ? Math.sin(p.t / 240 + p.w) * 60 * dt : 0); p.vy = p.vy * k + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
      g.globalAlpha = f > .7 ? (1 - f) / .3 : 1; g.fillStyle = p.c; g.strokeStyle = INK; g.lineWidth = 1; g.save(); g.translate(p.x, p.y);
      if (p.k === "steam") { g.globalAlpha = .5 * Math.sin(Math.PI * f); g.strokeStyle = p.c; g.lineWidth = 2; g.lineCap = "round"; const w = p.s; g.beginPath(); g.moveTo(0, w); g.bezierCurveTo(-w * .7, w * .3, w * .7, -w * .3, 0, -w); g.stroke(); }
      else if (p.k === "dust") { g.globalAlpha *= .55; g.beginPath(); g.arc(0, 0, p.s * (.5 + f * .7), 0, 7); g.fill(); }
      else if (p.k === "drop") { g.beginPath(); g.arc(0, 0, p.s * .5, 0, 7); g.fill(); g.stroke(); }
      else { g.rotate(p.r); if (p.k !== "star") g.scale(1, Math.cos(p.t / 95 + p.w));
        if (p.k === "coin") { g.beginPath(); g.ellipse(0, 0, p.s * .7, p.s * .7, 0, 0, 7); g.fill(); g.stroke(); }
        else if (p.k === "star") { g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, r = i % 2 ? p.s * .38 : p.s * .85; g.lineTo(Math.sin(a) * r, -Math.cos(a) * r); } g.closePath(); g.fill(); g.stroke(); }
        else if (p.k === "petal") { g.beginPath(); g.ellipse(0, 0, p.s * .75, p.s * .45, 0, 0, 7); g.fill(); }
        else g.fillRect(-p.s * .6, -p.s * .4, p.s * 1.2, p.s * .8);
      }
      g.restore();
    }
    g.globalAlpha = 1; this.raf = this.ps.length ? requestAnimationFrame(this.frame) : 0;
  };
}
export const CONFETTI = ["#8c2f34", "#e2b044", "#3c74b8", "#2f6b4a", "#fff6e2", "#c9692a"];
