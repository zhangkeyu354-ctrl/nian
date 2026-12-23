/** 直播间的彩带、火花和粑粑点：铺满画面的一张画布，有粒子活着才跑帧。坐标是屏幕坐标。 */
type Kind = "spark" | "strip" | "puff" | "blob" | "note";
interface P { x: number; y: number; vx: number; vy: number; r: number; vr: number; s: number; c: string; k: Kind; t: number; life: number; g: number; drag: number }
export interface Burst { n: number; colors: string[]; kind?: Kind; speed?: number; angle?: number; spread?: number; size?: number; life?: number; g?: number; width?: number; drag?: number; delay?: number }
const MAX = 260;
const NOTE = typeof Path2D === "undefined" ? null : new Path2D("M-3 6a3.4 2.6 0 1 1 0-.1V-7L6-9V3.4a3.4 2.6 0 1 1-1.6-2.2V-5.6L-1.4-4.4V6z");
export class Sparks {
  private ps: P[] = []; private raf = 0; private last = 0; private readonly g: CanvasRenderingContext2D | null; enabled = true;
  constructor(private readonly cv: HTMLCanvasElement) { this.g = cv.getContext("2d"); }
  burst(x: number, y: number, o: Burst) {
    if (!this.g || !this.enabled) return;
    const speed = o.speed ?? 240, spread = o.spread ?? Math.PI * 2, angle = o.angle ?? -Math.PI / 2, life = o.life ?? 800;
    for (let i = 0; i < o.n && this.ps.length < MAX; i++) {
      const a = angle + (Math.random() - 0.5) * spread, v = speed * (0.35 + Math.random() * 0.85);
      this.ps.push({ x: x + (Math.random() - 0.5) * (o.width ?? 0), y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 10, s: (o.size ?? 6) * (0.6 + Math.random() * 0.8), c: o.colors[i % o.colors.length], k: o.kind ?? "spark", t: -Math.random() * (o.delay ?? 0), life: life * (0.7 + Math.random() * 0.6), g: o.g ?? 600, drag: o.drag ?? 1.6 });
    }
    this.start();
  }
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; this.ps = []; this.g?.clearRect(-9999, -9999, 19999, 19999); }
  private start() {
    if (this.raf) return;
    const d = Math.min(2, devicePixelRatio || 1), b = this.cv.getBoundingClientRect(), w = Math.round(b.width * d), h = Math.round(b.height * d);
    if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; }
    this.g!.setTransform(d, 0, 0, d, -b.left * d, -b.top * d);
    this.last = performance.now(); this.raf = requestAnimationFrame(this.frame);
  }
  private readonly frame = (now: number) => {
    const g = this.g!, ms = Math.min(40, now - this.last), dt = ms / 1000; this.last = now;
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.cv.width, this.cv.height); g.restore();
    this.ps = this.ps.filter((p) => (p.t += ms) < p.life);
    for (const p of this.ps) {
      if (p.t < 0) continue;
      const f = p.t / p.life, k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vy = p.vy * k + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
      g.globalAlpha = f > 0.6 ? (1 - f) / 0.4 : 1; g.fillStyle = p.c;
      g.save(); g.translate(p.x, p.y);
      if (p.k === "strip") { g.rotate(p.r); g.scale(1, Math.cos(p.t / 110 + p.s)); g.fillRect(-p.s, -p.s * 0.42, p.s * 2, p.s * 0.84); }
      else if (p.k === "puff") { g.globalAlpha = 0.5 * (1 - f) * Math.min(1, f * 8); g.beginPath(); g.arc(0, 0, p.s * (0.6 + f * 1.7), 0, 6.29); g.fill(); }
      else if (p.k === "blob") { g.beginPath(); g.ellipse(0, 0, p.s * 0.62, p.s * 0.5, p.r, 0, 6.29); g.fill(); }
      else if (p.k === "note" && NOTE) { g.rotate(Math.sin(p.t / 200 + p.s) * 0.35); g.scale(p.s / 9, p.s / 9); g.fill(NOTE); }
      else { g.rotate(p.r); g.beginPath(); for (let i = 0; i < 8; i++) { const q = (i * Math.PI) / 4, r = i % 2 ? p.s * 0.3 : p.s; g.lineTo(Math.cos(q) * r, Math.sin(q) * r); } g.closePath(); g.fill(); }
      g.restore();
    }
    g.globalAlpha = 1; this.raf = this.ps.length ? requestAnimationFrame(this.frame) : 0;
  };
}
