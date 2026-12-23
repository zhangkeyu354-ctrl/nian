/** UNO 粒子：彩纸、火花、光点、碎片、冲击环，全画在一张画布上；没有粒子时不跑帧。坐标相对牌桌左上角。 */
export type Bit = "confetti" | "spark" | "glow" | "shard" | "ring" | "smoke";
interface P { k: Bit; x: number; y: number; vx: number; vy: number; r: number; vr: number; s: number; c: string; t: number; life: number; g: number; drag: number; w: number }
export interface Burst { count: number; colors: string[]; speed?: number; angle?: number; spread?: number; size?: number; life?: number; gravity?: number; width?: number; height?: number; drag?: number }

const MAX = 260;
const sprites = new Map<string, HTMLCanvasElement>();
function soft(c: string, ring = false) {
  const key = c + ring;
  let s = sprites.get(key);
  if (s) return s;
  s = document.createElement("canvas");
  s.width = s.height = 64;
  const g = s.getContext("2d")!;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  const stops: [number, string][] = ring ? [[0, "00"], [0.66, "00"], [0.86, "ff"], [1, "00"]] : [[0, "ff"], [0.3, "9c"], [1, "00"]];
  for (const [at, a] of stops) r.addColorStop(at, c + a);
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  sprites.set(key, s);
  return s;
}

export class Particles {
  private ps: P[] = [];
  private raf = 0;
  private last = 0;
  private g: CanvasRenderingContext2D | null;
  constructor(private canvas: HTMLCanvasElement) { this.g = canvas.getContext("2d"); }

  burst(k: Bit, x: number, y: number, o: Burst) {
    if (!this.g) return;
    const speed = o.speed ?? 260, angle = o.angle ?? -Math.PI / 2, spread = o.spread ?? Math.PI * 2;
    for (let i = 0; i < o.count && this.ps.length < MAX; i++) {
      const a = angle + (Math.random() - 0.5) * spread, v = speed * (0.35 + Math.random() * 0.85);
      this.ps.push({
        k, x: x + (Math.random() - 0.5) * (o.width ?? 0), y: y + (Math.random() - 0.5) * (o.height ?? 0),
        vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 6.3, vr: (Math.random() - 0.5) * 14,
        s: (o.size ?? 6) * (0.65 + Math.random() * 0.7), c: o.colors[i % o.colors.length]!, t: 0, life: (o.life ?? 900) * (0.7 + Math.random() * 0.6),
        g: o.gravity ?? (k === "smoke" ? -50 : k === "glow" ? -20 : k === "confetti" ? 420 : 620), drag: o.drag ?? (k === "confetti" ? 1.8 : k === "spark" ? 3 : 2.2), w: Math.random() * 6.3,
      });
    }
    this.start();
  }
  ring(x: number, y: number, size: number, color: string, life = 560) {
    if (!this.g) return;
    this.ps.push({ k: "ring", x, y, vx: 0, vy: 0, r: 0, vr: 0, s: size, c: color, t: 0, life, g: 0, drag: 0, w: 0 });
    this.start();
  }
  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.ps = [];
    this.g?.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }
  private start() {
    if (this.raf) return;
    const d = Math.min(2, devicePixelRatio || 1), w = Math.round(this.canvas.clientWidth * d), h = Math.round(this.canvas.clientHeight * d);
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.g!.setTransform(d, 0, 0, d, 0, 0);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }
  private frame = (now: number) => {
    const g = this.g!, ms = Math.min(40, now - this.last), dt = ms / 1000;
    this.last = now;
    g.clearRect(0, 0, this.canvas.clientWidth, this.canvas.clientHeight);
    this.ps = this.ps.filter((p) => (p.t += ms) < p.life);
    for (const p of this.ps) {
      const f = p.t / p.life, k = Math.exp(-p.drag * dt);
      p.vx = p.vx * k + (p.k === "confetti" ? Math.sin(p.t / 180 + p.w) * 90 * dt : 0);
      p.vy = p.vy * k + p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
      g.globalAlpha = f > 0.65 ? (1 - f) / 0.35 : Math.min(1, p.t / 50);
      g.fillStyle = p.c;
      if (p.k === "ring") {
        const r = p.s * (0.25 + (1 - (1 - f) ** 3) * 1.05);
        g.globalAlpha = 0.9 * (1 - f) ** 1.4;
        g.drawImage(soft(p.c, true), p.x - r, p.y - r * 0.82, r * 2, r * 1.64);
        continue;
      }
      if (p.k === "smoke") {
        const r = p.s * (1 + f * 2.6);
        g.globalAlpha *= 0.36;
        g.drawImage(soft(p.c), p.x - r, p.y - r, r * 2, r * 2);
        continue;
      }
      if (p.k === "glow") {
        const r = p.s * (1.3 - f * 0.7);
        g.globalCompositeOperation = "lighter";
        g.drawImage(soft(p.c), p.x - r, p.y - r, r * 2, r * 2);
        g.globalCompositeOperation = "source-over";
        continue;
      }
      g.save();
      g.translate(p.x, p.y);
      if (p.k === "spark") {
        g.rotate(Math.atan2(p.vy, p.vx));
        g.globalCompositeOperation = "lighter";
        const l = p.s * (1 + Math.hypot(p.vx, p.vy) / 80);
        g.fillRect(-l, -p.s * 0.16, l * 2, p.s * 0.32);
      } else {
        g.rotate(p.r);
        if (p.k === "confetti") g.scale(1, Math.cos(p.t / 90 + p.w));
        if (p.k === "confetti") g.fillRect(-p.s * 0.5, -p.s * 0.8, p.s, p.s * 1.6);
        else { g.beginPath(); g.moveTo(-p.s * 0.7, p.s * 0.5); g.lineTo(p.s * 0.1, -p.s * 0.8); g.lineTo(p.s * 0.7, p.s * 0.4); g.fill(); }
      }
      g.restore();
    }
    g.globalAlpha = 1;
    this.raf = this.ps.length ? requestAnimationFrame(this.frame) : 0;
  };
}
