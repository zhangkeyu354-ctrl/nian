/** 平涂的小碎片：火苗、雪花、星星、泡泡、烟团、彩纸。一张画布画完，没有碎片时不跑帧。坐标相对牌桌左上角。 */
export type Bit = "flame" | "snow" | "star" | "bubble" | "puff" | "chip" | "paper" | "heart";
type P = { k: Bit; x: number; y: number; vx: number; vy: number; r: number; vr: number; s: number; c: string; t: number; life: number; g: number; drag: number };
export interface Burst { count: number; colors: string[]; speed?: number; angle?: number; spread?: number; size?: number; life?: number; gravity?: number; drag?: number; width?: number; height?: number }
const GRAVITY: Record<Bit, number> = { flame: -160, snow: 60, star: 220, bubble: -120, puff: -40, chip: 700, paper: 260, heart: -90 }, MAX = 260;
const heart = (g: CanvasRenderingContext2D, s: number) => { g.beginPath(); g.moveTo(0, s); g.bezierCurveTo(-s * 1.5, -s * .1, -s * .8, -s * 1.1, 0, -s * .35); g.bezierCurveTo(s * .8, -s * 1.1, s * 1.5, -s * .1, 0, s); g.fill(); };
export class Bits {
  private list: P[] = []; private raf = 0; private last = 0; private g: CanvasRenderingContext2D | null;
  constructor(private canvas: HTMLCanvasElement) { this.g = canvas.getContext("2d"); }
  burst(k: Bit, x: number, y: number, o: Burst) {
    if (!this.g) return; const speed = o.speed ?? 180;
    for (let i = 0; i < o.count && this.list.length < MAX; i++) {
      const a = (o.angle ?? -Math.PI / 2) + (Math.random() - .5) * (o.spread ?? Math.PI * 2), v = speed * (.35 + Math.random() * .8);
      this.list.push({ k, x: x + (Math.random() - .5) * (o.width ?? 0), y: y + (Math.random() - .5) * (o.height ?? 0), vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 6.3, vr: (Math.random() - .5) * 9, s: (o.size ?? 7) * (.6 + Math.random() * .7), c: o.colors[i % o.colors.length]!, t: 0, life: (o.life ?? 700) * (.7 + Math.random() * .6), g: o.gravity ?? GRAVITY[k], drag: o.drag ?? 2 });
    }
    if (!this.raf) this.start();
  }
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; this.list = []; this.g?.clearRect(0, 0, this.canvas.width, this.canvas.height); }
  private start() {
    const d = Math.min(2, devicePixelRatio || 1), w = Math.round(this.canvas.clientWidth * d), h = Math.round(this.canvas.clientHeight * d);
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.g!.setTransform(d, 0, 0, d, 0, 0); this.last = performance.now(); this.raf = requestAnimationFrame(this.frame);
  }
  private frame = (now: number) => {
    const g = this.g!, ms = Math.min(40, now - this.last), dt = ms / 1000; this.last = now;
    g.clearRect(0, 0, this.canvas.clientWidth, this.canvas.clientHeight); this.list = this.list.filter(p => (p.t += ms) < p.life);
    for (const p of this.list) {
      const f = p.t / p.life, k = Math.exp(-p.drag * dt); p.vx *= k; p.vy = p.vy * k + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
      g.save(); g.translate(p.x, p.y); g.fillStyle = g.strokeStyle = p.c; const s = p.s * (p.k === "puff" ? .7 + f * .9 : 1) * (f > .6 ? (1 - f) / .4 : Math.min(1, p.t / 50));
      if (p.k === "flame") { g.rotate(Math.sin(p.r) * .4); g.beginPath(); g.moveTo(0, -s * 1.4); g.quadraticCurveTo(s * 1.1, 0, 0, s * .8); g.quadraticCurveTo(-s * 1.1, 0, 0, -s * 1.4); g.fill(); }
      else if (p.k === "snow") { g.rotate(p.r * .4); g.lineWidth = Math.max(1.4, s * .28); g.lineCap = "round"; g.beginPath(); for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; g.moveTo(Math.cos(a) * s, Math.sin(a) * s); g.lineTo(-Math.cos(a) * s, -Math.sin(a) * s); } g.stroke(); }
      else if (p.k === "star") { g.rotate(p.r); g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = i % 2 ? s * .4 : s; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.fill(); }
      else if (p.k === "bubble") { g.lineWidth = Math.max(1.4, s * .22); g.beginPath(); g.arc(0, 0, Math.max(.1, s * .8), 0, 7); g.stroke(); g.beginPath(); g.arc(-s * .3, -s * .3, Math.max(.1, s * .18), 0, 7); g.fill(); }
      else if (p.k === "puff") { for (const [x, y, q] of [[0, 0, 1], [-.8, .25, .65], [.8, .2, .7], [.1, -.6, .7]] as const) { g.beginPath(); g.arc(x * s, y * s, Math.max(.1, q * s), 0, 7); g.fill(); } }
      else if (p.k === "heart") heart(g, s);
      else { g.rotate(p.r); if (p.k === "paper") g.scale(1, Math.cos(p.t / 90 + p.r)); g.beginPath(); g.moveTo(-s * .6, -s * .4); g.lineTo(s * .6, -s * .5); g.lineTo(s * .5, s * .45); g.lineTo(-s * .4, s * .4); g.fill(); }
      g.restore();
    }
    this.raf = this.list.length ? requestAnimationFrame(this.frame) : 0;
  };
}
