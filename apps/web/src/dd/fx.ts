/** 秒懂的演出层：墨点、彩纸、光圈画在一张画布上（没有粒子时不跑帧）；筹码飞向得分的人。 */
type Kind = "ink" | "paper" | "ring" | "dust" | "star";
interface Bit { k: Kind; x: number; y: number; vx: number; vy: number; r: number; vr: number; s: number; c: string; t: number; life: number; w: number }
export interface Burst { count: number; colors: readonly string[]; speed?: number; angle?: number; spread?: number; size?: number; life?: number; width?: number; height?: number }
const GRAVITY: Record<Kind, number> = { ink: 900, paper: 260, ring: 0, dust: -30, star: 120 };
const DRAG: Record<Kind, number> = { ink: 1.2, paper: 1.9, ring: 0, dust: 2.4, star: 2.2 };
const MAX = 260;
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export class Fx {
  private bits: Bit[] = [];
  private raf = 0;
  private last = 0;
  constructor(private canvas: HTMLCanvasElement) {}
  /** 元素中心在画布里的位置 */
  at(el: Element | null, fx = 0.5, fy = 0.5) {
    const c = this.canvas.getBoundingClientRect(),
      r = el?.getBoundingClientRect() ?? c;
    return { x: r.left - c.left + r.width * fx, y: r.top - c.top + r.height * fy, w: r.width, h: r.height };
  }
  burst(k: Kind, x: number, y: number, o: Burst) {
    if (calm()) return;
    const { speed = 320, angle = -Math.PI / 2, spread = Math.PI * 2, size = 7, life = 1000 } = o;
    for (let i = 0; i < o.count && this.bits.length < MAX; i++) {
      const a = angle + (Math.random() - 0.5) * spread,
        v = speed * (0.35 + Math.random() * 0.85);
      this.bits.push({ k, x: x + (Math.random() - 0.5) * (o.width ?? 0), y: y + (Math.random() - 0.5) * (o.height ?? 0), vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 6.3, vr: (Math.random() - 0.5) * 11, s: size * (0.55 + Math.random() * 0.9), c: o.colors[i % o.colors.length], t: 0, life: life * (0.7 + Math.random() * 0.6), w: Math.random() * 6.3 });
    }
    this.start();
  }
  ring(x: number, y: number, size: number, color: string, life = 560) {
    if (calm()) return;
    this.bits.push({ k: "ring", x, y, vx: 0, vy: 0, r: 0, vr: 0, s: size, c: color, t: 0, life, w: 0 });
    this.start();
  }
  /** 从 from 往 to 抛一枚筹码；落地时叫 done */
  chip(from: Element | null, to: Element | null, delay: number, done?: () => void) {
    const host = this.canvas.parentElement;
    if (!host || !to || calm()) return done?.();
    const a = this.at(from),
      b = this.at(to);
    const el = document.createElement("img");
    el.src = "/assets/doodle-dash/chip.webp";
    el.className = "dd-fly-chip";
    el.alt = "";
    host.append(el);
    const mid = { x: (a.x + b.x) / 2 + (Math.random() - 0.5) * 80, y: Math.min(a.y, b.y) - 60 };
    const at = (x: number, y: number, s: number, r: number) => `translate(${x - 22}px,${y - 22}px) scale(${s}) rotate(${r}deg)`;
    const run = el.animate(
      [
        { transform: at(a.x, a.y, 0.2, 0), opacity: 0 },
        { transform: at(a.x, a.y - 30, 1.35, 90), opacity: 1, offset: 0.22 },
        { transform: at(mid.x, mid.y, 1.1, 300), opacity: 1, offset: 0.62 },
        { transform: at(b.x, b.y, 0.5, 540), opacity: 1 },
      ],
      { duration: 900, delay, easing: "cubic-bezier(.4,.1,.5,1)", fill: "both" },
    );
    const end = () => {
      el.remove();
      this.burst("star", b.x, b.y, { count: 8, colors: ["#ffd23f", "#fff4c7"], speed: 150, size: 5, life: 480 });
      done?.();
    };
    run.finished.then(end, () => el.remove());
  }
  stop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.bits = [];
  }
  private start() {
    if (this.raf) return;
    const d = Math.min(2, devicePixelRatio || 1),
      w = Math.round(this.canvas.clientWidth * d),
      h = Math.round(this.canvas.clientHeight * d);
    if (this.canvas.width !== w || this.canvas.height !== h) (this.canvas.width = w), (this.canvas.height = h);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }
  private frame = (now: number) => {
    const g = this.canvas.getContext("2d")!;
    const d = this.canvas.width / Math.max(1, this.canvas.clientWidth);
    const ms = Math.min(40, now - this.last),
      dt = ms / 1000;
    this.last = now;
    g.setTransform(d, 0, 0, d, 0, 0);
    g.clearRect(0, 0, this.canvas.clientWidth, this.canvas.clientHeight);
    this.bits = this.bits.filter((p) => (p.t += ms) < p.life);
    for (const p of this.bits) {
      const f = p.t / p.life,
        k = Math.exp(-DRAG[p.k] * dt);
      p.vx = p.vx * k + (p.k === "paper" ? Math.sin(p.t / 210 + p.w) * 130 * dt : 0);
      p.vy = p.vy * k + GRAVITY[p.k] * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.r += p.vr * dt;
      g.globalAlpha = f > 0.7 ? (1 - f) / 0.3 : 1;
      g.fillStyle = g.strokeStyle = p.c;
      if (p.k === "ring") {
        const e = 1 - (1 - f) ** 3;
        g.globalAlpha = (1 - f) ** 1.4;
        g.lineWidth = p.s * 0.12 * (1 - f) + 1;
        g.beginPath();
        g.arc(p.x, p.y, p.s * (0.3 + e * 0.8), 0, 7);
        g.stroke();
        continue;
      }
      g.save();
      g.translate(p.x, p.y);
      if (p.k === "ink") {
        // 飞得快时拉成水滴
        const v = Math.min(1.8, 1 + Math.hypot(p.vx, p.vy) / 500);
        g.rotate(Math.atan2(p.vy, p.vx));
        g.beginPath();
        g.ellipse(0, 0, p.s * v * 0.6, (p.s / v) * 0.6, 0, 0, 7);
        g.fill();
      } else if (p.k === "dust") {
        g.globalAlpha *= 0.35;
        g.beginPath();
        g.arc(0, 0, p.s * (1 + f), 0, 7);
        g.fill();
      } else if (p.k === "star") {
        g.rotate(p.r);
        g.beginPath();
        for (let i = 0; i < 8; i++) {
          const q = i % 2 ? p.s * 0.32 : p.s,
            a = (i / 8) * Math.PI * 2;
          g.lineTo(Math.cos(a) * q, Math.sin(a) * q);
        }
        g.fill();
      } else {
        g.rotate(p.r);
        g.scale(1, Math.cos(p.t / 95 + p.w));
        g.fillRect(-p.s * 0.7, -p.s * 0.42, p.s * 1.4, p.s * 0.84);
      }
      g.restore();
    }
    g.globalAlpha = 1;
    if (this.bits.length) this.raf = requestAnimationFrame(this.frame);
    else {
      this.raf = 0;
      g.clearRect(0, 0, this.canvas.clientWidth, this.canvas.clientHeight);
    }
  };
}
