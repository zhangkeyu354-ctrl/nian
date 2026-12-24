/** 飞行和碎屑：都画在牌桌最上面一层，不碰真的牌和骰子。藏真身用动画，动画一停就自己恢复，不会有东西一直看不见。 */
import { art } from "./parts.tsx";

export const calm = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
type Bit = "clod" | "dust" | "bone" | "paper" | "star";
interface P { k: Bit; x: number; y: number; vx: number; vy: number; r: number; vr: number; s: number; c: string; t: number; life: number; g: number }
export interface Fly { ms?: number; arc?: number; spin?: number; delay?: number; hide?: boolean; fade?: boolean; land?: () => void; ease?: string; card?: boolean }
const INK = "#1f1a17";
export const DIRT = ["#8a5230", "#6f3f22", "#a3683d", "#54301a"], CONFETTI = ["#e8623c", "#e8ad1c", "#4fa356", "#3d86cf", "#8a5cc4"];

export class Fx {
  private ps: P[] = []; private raf = 0; private last = 0; private bone = new Image();
  constructor(private layer: HTMLElement, private canvas: HTMLCanvasElement) { this.bone.src = art("icon-bone"); }
  /** el 已经在新位置上，让它看起来是从 from 飞过来的 */
  fly(el: Element | null | undefined, from: DOMRect | undefined, o: Fly = {}) {
    if (!el || !from) return;
    const to = el.getBoundingClientRect();
    if (!to.width || !from.width || (Math.abs(to.x - from.x) < 2 && Math.abs(to.y - from.y) < 2)) return;
    if (o.hide !== false) el.animate([{ opacity: 0 }, { opacity: 0 }], { duration: (o.ms ?? 380) + (o.delay ?? 0) });
    this.move(el, from, to, o);
  }
  /** 从 from 飞到 to 的替身，到了就消失 */
  move(el: Element, from: DOMRect, to: DOMRect, o: Fly = {}) {
    if (calm() || !this.layer.isConnected) { o.land?.(); return; }
    const c = el.cloneNode(true) as HTMLElement, base = this.layer.getBoundingClientRect(), ms = o.ms ?? 380;
    c.removeAttribute("data-testid"); c.removeAttribute("data-die"); c.classList.add("sp-flyer");
    c.querySelectorAll("[data-testid]").forEach((x) => x.removeAttribute("data-testid"));
    Object.assign(c.style, { left: from.left - base.left + "px", top: from.top - base.top + "px", width: from.width + "px", height: from.height + "px" });
    // 整张狗卡按落地时的大小画再缩小，里面的骰子和字才不会走样
    if (o.card) {
      Object.assign(c.style, { left: from.left + (from.width - to.width) / 2 - base.left + "px", top: from.top + (from.height - to.height) / 2 - base.top + "px", width: to.width + "px", height: to.height + "px" });
      c.style.setProperty("--cw", to.width + "px"); c.style.setProperty("--ch", to.height + "px");
    }
    const k0 = o.card ? from.width / to.width : 1, k1 = o.card ? 1 : to.width / from.width;
    this.layer.appendChild(c);
    const dx = to.left + to.width / 2 - from.left - from.width / 2, dy = to.top + to.height / 2 - from.top - from.height / 2, arc = o.arc ?? Math.min(90, 24 + Math.hypot(dx, dy) * 0.18), spin = o.spin ?? 0;
    const at = (f: number) => `translate(${dx * f}px, ${dy * f - arc * 4 * f * (1 - f)}px) rotate(${spin * f}deg) scale(${k0 + (k1 - k0) * f + (o.card ? 0.06 : 0.18) * 4 * f * (1 - f)})`;
    const a = c.animate([0, 0.2, 0.4, 0.6, 0.8, 1].map((f) => ({ transform: at(f), opacity: o.fade && f === 1 ? 0 : 1 })), { duration: ms, delay: o.delay ?? 0, easing: o.ease ?? "cubic-bezier(.45,.05,.55,.95)", fill: "both" });
    let over = false;
    const done = () => { if (over) return; over = true; c.remove(); o.land?.(); };
    a.onfinish = done; setTimeout(done, ms + (o.delay ?? 0) + 250);
  }
  /** 炸飞出去，掉到画面外 */
  toss(el: Element, i: number) {
    if (calm()) return;
    const c = el.cloneNode(true) as HTMLElement, r = el.getBoundingClientRect(), base = this.layer.getBoundingClientRect();
    c.classList.add("sp-flyer"); c.removeAttribute("data-testid");
    Object.assign(c.style, { left: r.left - base.left + "px", top: r.top - base.top + "px", width: r.width + "px", height: r.height + "px" });
    this.layer.appendChild(c);
    const vx = (i % 2 ? 1 : -1) * (60 + ((i * 53) % 130)), up = 190 + ((i * 71) % 150);
    c.animate(Array.from({ length: 9 }, (_, n) => { const f = n / 8; return { transform: `translate(${vx * f * 1.5}px, ${-up * 4 * f * (1 - f * 1.25) + f * f * f * 260}px) rotate(${(i % 2 ? 1 : -1) * 620 * f}deg)`, opacity: f > 0.85 ? 0 : 1 }; }), { duration: 1050 + (i % 3) * 90, easing: "linear", fill: "both" });
    setTimeout(() => c.remove(), 1400);
  }
  burst(k: Bit, r: DOMRect | undefined, n: number, o: { speed?: number; size?: number; colors?: string[]; up?: boolean; life?: number } = {}) {
    if (calm() || !r) return;
    const base = this.canvas.getBoundingClientRect(), sp = o.speed ?? 220, cs = o.colors ?? (k === "clod" ? DIRT : k === "dust" ? ["#b98a5f"] : CONFETTI);
    for (let i = 0; i < n && this.ps.length < 260; i++) {
      const a = o.up === false ? Math.random() * 6.3 : -Math.PI / 2 + (Math.random() - 0.5) * 2.2, v = sp * (0.35 + Math.random() * 0.85);
      this.ps.push({ k, x: r.left - base.left + r.width * (0.15 + Math.random() * 0.7), y: r.top - base.top + r.height * (0.3 + Math.random() * 0.4), vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 6.3, vr: (Math.random() - 0.5) * 12, s: (o.size ?? 7) * (0.6 + Math.random() * 0.8), c: cs[i % cs.length], t: 0, life: (o.life ?? 900) * (0.7 + Math.random() * 0.5), g: k === "dust" ? -20 : k === "paper" ? 190 : 760 });
    }
    if (this.raf) return;
    const d = Math.min(2, devicePixelRatio || 1);
    this.canvas.width = Math.round(base.width * d); this.canvas.height = Math.round(base.height * d);
    this.canvas.getContext("2d")?.setTransform(d, 0, 0, d, 0, 0);
    this.last = performance.now(); this.raf = requestAnimationFrame(this.frame);
  }
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; this.ps = []; this.layer.querySelectorAll(".sp-flyer").forEach((x) => x.remove()); }
  private frame = (now: number) => {
    const g = this.canvas.getContext("2d"); if (!g) return;
    const ms = Math.min(40, now - this.last), dt = ms / 1000; this.last = now;
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.ps = this.ps.filter((p) => (p.t += ms) < p.life);
    for (const p of this.ps) {
      const f = p.t / p.life;
      p.vy += p.g * dt; if (p.k === "dust" || p.k === "paper") { p.vx *= 1 - 2.2 * dt; p.vy *= 1 - 1.6 * dt; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
      g.save(); g.translate(p.x, p.y); g.globalAlpha = f > 0.75 ? (1 - f) * 4 : 1; g.fillStyle = p.c; g.strokeStyle = INK; g.lineWidth = 1.5;
      if (p.k === "dust") { g.globalAlpha *= 0.55; g.beginPath(); g.arc(0, 0, p.s * (0.6 + f * 1.4), 0, 7); g.fill(); }
      else {
        g.rotate(p.r);
        if (p.k === "bone") g.drawImage(this.bone, -p.s * 1.6, -p.s * 1.6, p.s * 3.2, p.s * 3.2);
        else if (p.k === "paper") { g.scale(1, Math.cos(p.t / 90 + p.s)); g.fillRect(-p.s * 0.6, -p.s * 0.4, p.s * 1.2, p.s * 0.8); }
        else { g.beginPath(); const n = p.k === "star" ? 10 : 6; for (let i = 0; i < n; i++) { const q = (i / n) * 6.283, R = p.k === "star" ? (i % 2 ? p.s * 0.45 : p.s) : p.s * (0.7 + 0.3 * Math.sin(i * 2.7 + p.s)); g.lineTo(Math.cos(q) * R, Math.sin(q) * R); } g.closePath(); g.fill(); g.stroke(); }
      }
      g.restore();
    }
    this.raf = this.ps.length ? requestAnimationFrame(this.frame) : 0;
  };
}
