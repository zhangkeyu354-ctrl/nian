/** 果汁、碎屑、爱心、星、彩纸，画在一张画布上；没有粒子时不跑帧。平涂，不发光。 */
export type Bit = "paper" | "juice" | "heart" | "star" | "dust";
interface P { k: Bit; x: number; y: number; vx: number; vy: number; r: number; vr: number; s: number; c: string; t: number; life: number; g: number; drag: number; w: number }
export interface Burst { count: number; colors: string[]; speed?: number; angle?: number; spread?: number; size?: number; life?: number; gravity?: number; width?: number; drag?: number; delay?: number }
const MAX = 260;
export class Particles {
  private ps: P[] = []; private raf = 0; private last = 0; private g: CanvasRenderingContext2D | null;
  constructor(private canvas: HTMLCanvasElement) { this.g = canvas.getContext("2d"); }
  /** x、y 是屏幕坐标。 */
  burst(k: Bit, x: number, y: number, o: Burst) {
    if (!this.g) return; const at = this.canvas.getBoundingClientRect(), speed = o.speed ?? 180, angle = o.angle ?? -Math.PI / 2, spread = o.spread ?? Math.PI * 2;
    for (let i = 0; i < o.count && this.ps.length < MAX; i++) {
      const a = angle + (Math.random() - .5) * spread, v = speed * (.4 + Math.random() * .8);
      this.ps.push({ k, x: x - at.left + (Math.random() - .5) * (o.width ?? 0), y: y - at.top, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 6.3, vr: (Math.random() - .5) * 11, s: (o.size ?? 6) * (.7 + Math.random() * .6), c: o.colors[i % o.colors.length], t: -(o.delay ?? 0), life: (o.life ?? 900) * (.7 + Math.random() * .6), g: o.gravity ?? (k === "paper" ? 150 : k === "dust" ? 30 : k === "heart" ? -40 : 620), drag: o.drag ?? (k === "paper" ? 1.7 : k === "dust" || k === "heart" ? 3 : 1), w: Math.random() * 6.3 });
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
      p.vx = p.vx * k + (p.k === "paper" ? Math.sin(p.t / 240 + p.w) * 60 * dt : 0); p.vy = p.vy * k + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
      g.globalAlpha = f > .7 ? (1 - f) / .3 : 1; g.fillStyle = p.c; g.save(); g.translate(p.x, p.y);
      if (p.k === "dust") { g.globalAlpha *= .6; g.beginPath(); g.arc(0, 0, p.s * (.5 + f * .7), 0, 7); g.fill(); }
      else if (p.k === "juice") { g.rotate(Math.atan2(p.vy, p.vx)); g.beginPath(); g.ellipse(0, 0, p.s * .62, p.s * .42, 0, 0, 7); g.fill(); }
      else if (p.k === "heart") { const s = p.s * (1 - f * .3) / 10; g.scale(s, s); g.rotate(Math.sin(p.w) * .4); g.beginPath(); g.moveTo(0, 9); g.bezierCurveTo(-14, -1, -9, -11, 0, -5); g.bezierCurveTo(9, -11, 14, -1, 0, 9); g.fill(); }
      else { g.rotate(p.r); if (p.k === "star") { g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, r = i % 2 ? p.s * .42 : p.s * .85; g.lineTo(Math.sin(a) * r, -Math.cos(a) * r); } g.closePath(); g.fill(); } else { g.scale(1, Math.cos(p.t / 95 + p.w)); g.fillRect(-p.s * .6, -p.s * .4, p.s * 1.2, p.s * .8); } }
      g.restore();
    }
    g.globalAlpha = 1; this.raf = this.ps.length ? requestAnimationFrame(this.frame) : 0;
  };
}
export const CONFETTI = ["#d93a2b", "#1f6b45", "#fbefd5", "#3b1d2c", "#2b6c8f"];
/** 每种水果溅出来的汁水颜色。 */
export const JUICE: Record<string, string[]> = { orange: ["#ff9a1f", "#ffc561"], watermelon: ["#f0374a", "#ff8a94"], kiwi: ["#7cc52a", "#b8e36a"], strawberry: ["#ee2f5b", "#ff8fa8"], blackberry: ["#6a49c9", "#a58af0"], wild: ["#ffc3da", "#ffffff"] };
