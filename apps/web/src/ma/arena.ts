/**
 * 立体赛道的舞台：每帧按镜头把地面、立牌、纸板人摆好，外加跳步、摔倒、飞出和纸屑。
 * 位置全部由外面给（服务器结果 → playback → Arena.tsx），这里不做任何规则判断。
 * 没有东西在动时不占用 CPU。
 */
import { groundMatrix, lens, project, sameShot, type Inset, type Lens, type Shot } from "./camera3.ts";
import { motionMs, reduced } from "./motion-clock.ts";
import type { TravelKind } from "./travel.ts";

export interface Pt { x: number; y: number }
interface Piece { el: HTMLElement; x: number; y: number; z: number; s: number; from?: { x: number; y: number; z: number; s: number }; to?: { x: number; y: number; s: number }; t0: number; dur: number; kind: TravelKind; hop: number; ground?: boolean; label?: boolean; lift?: number; back?: boolean }
type Item = { t: number; dur: number; draw: (g: CanvasRenderingContext2D, f: number, t: number) => void };
/** 临界阻尼：t 是大约多少秒跟上，返回新值和新速度 */
export function damp(v: number, goal: number, speed: number, t: number, dt: number): [number, number] {
  const o = 2 / Math.max(0.0001, t), x = o * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), d = v - goal, q = (speed + o * d) * dt;
  return [goal + (d + q) * e, (speed - o * q) * e];
}
const smooth = (k: number) => 1 - (1 - k) ** 3;

export class Arena {
  pieces = new Map<string, Piece>();
  lens: Lens | null = null;
  private planes: Array<{ el: HTMLElement; x: number; y: number; a: number }> = [];
  private shot: Shot | null = null;
  private goal: Shot | null = null;
  /** 镜头各分量的速度：换目标时接着原来的势头走，不会一顿一顿 */
  private vel: Shot = { lo: 0, hi: 0, mid: 0, wide: 0 };
  private ease = 0.3;
  private cover = 0;
  private coverGoal = 0;
  private w = 0;
  private h = 0;
  private raf = 0;
  private last = 0;
  private items: Item[] = [];
  private shakeUntil = 0;
  private pan = 0;
  private panGoal = 0;
  private dead = false;
  tall = true;
  inset: Inset = { top: 60, bottom: 30 };
  constructor(readonly root: HTMLElement, readonly canvas: HTMLCanvasElement) {}
  destroy() { this.dead = true; cancelAnimationFrame(this.raf); }

  resize(w: number, h: number, tall: boolean, inset: Inset) {
    if (w === this.w && h === this.h && tall === this.tall) return;
    this.w = w; this.h = h; this.tall = tall; this.inset = inset;
    const d = Math.min(2, devicePixelRatio || 1);
    this.canvas.width = Math.round(w * d); this.canvas.height = Math.round(h * d);
    this.canvas.getContext("2d")?.setTransform(d, 0, 0, d, 0, 0);
    this.wake();
  }
  setPlanes(p: Arena["planes"]) { this.planes = p; this.wake(); }
  /** 看向新的取景框；ms 大致是走到位的时间，0 = 直接切过去 */
  look(to: Shot, ms: number) {
    if (this.goal && sameShot(this.goal, to)) return;
    this.goal = to; this.panGoal = 0;
    if (!this.shot || !ms || reduced()) { this.shot = { ...to }; this.vel = { lo: 0, hi: 0, mid: 0, wide: 0 }; }
    else this.ease = ms / 2600;
    this.wake();
  }
  /** 底部操作区长高时盖住了多少像素：镜头往上让，不重排赛道 */
  setCover(px: number) { this.coverGoal = px; if (!this.shot || reduced()) this.cover = px; this.wake(); }
  /** 手指上下拖：临时看看前后的路，松手自动回来 */
  drag(px: number) { this.panGoal = Math.max(-2.5, Math.min(2.5, px / 90)); this.pan = this.panGoal; this.wake(); }
  release() { this.panGoal = 0; this.wake(); }

  /** 摆一个东西；kind 有值时用动画过去 */
  put(key: string, el: HTMLElement, x: number, y: number, s = 1, opt: { kind?: TravelKind; ms?: number; hop?: number; label?: boolean; lift?: number; back?: boolean } = {}) {
    let p = this.pieces.get(key);
    if (!p || p.el !== el) { p = { el, x, y, z: 0, s, t0: 0, dur: 0, kind: "drag", hop: 0, label: opt.label, lift: opt.lift, back: opt.back }; this.pieces.set(key, p); this.wake(); return; }
    p.lift = opt.lift;
    const goal = p.to ?? p;
    if (goal.x === x && goal.y === y && goal.s === s) return;
    if (!opt.ms || reduced()) { p.x = x; p.y = y; p.s = s; p.z = 0; p.to = undefined; this.wake(); return; }
    p.from = { x: p.x, y: p.y, z: p.z, s: p.s }; p.to = { x, y, s }; p.t0 = performance.now(); p.dur = opt.ms; p.kind = opt.kind ?? "drag"; p.hop = opt.hop ?? 0; this.wake();
  }
  drop(key: string) { this.pieces.delete(key); }
  at(key: string) { const p = this.pieces.get(key); return p && this.lens ? { ...project(this.lens, p.x, p.y, p.z) } : null; }

  wake() { if (!this.raf && !this.dead) { this.last = performance.now(); this.raf = requestAnimationFrame(this.frame); } }
  private frame = (now: number) => {
    this.raf = 0;
    if (this.dead) return;
    const dt = Math.min(48, now - this.last); this.last = now;
    let live = false;
    if (this.shot && this.goal) {
      for (const k of ["lo", "hi", "mid", "wide"] as const) { const r = damp(this.shot[k], this.goal[k], this.vel[k], this.ease, dt / 1000); this.shot[k] = r[0]; this.vel[k] = r[1]; if (Math.abs(r[0] - this.goal[k]) > 0.002 || Math.abs(r[1]) > 0.01) live = true; }
    }
    if (Math.abs(this.cover - this.coverGoal) > 0.4) { this.cover += (this.coverGoal - this.cover) * (1 - Math.exp(-dt / 90)); live = true; } else this.cover = this.coverGoal;
    if (Math.abs(this.pan - this.panGoal) > 0.004) { this.pan += (this.panGoal - this.pan) * Math.min(1, dt / 130); live = true; } else this.pan = this.panGoal;
    if (!this.shot || !this.w) return;
    const l = (this.lens = lens({ ...this.shot, lo: this.shot.lo + this.pan, hi: this.shot.hi + this.pan }, this.w, this.h, { top: this.inset.top, bottom: this.inset.bottom + this.cover }, this.tall));
    if (now < this.shakeUntil) { const k = (this.shakeUntil - now) / 40; l.cx += Math.sin(now / 17) * k; l.cy += Math.cos(now / 13) * k; live = true; }
    for (const p of this.planes) p.el.style.transform = groundMatrix(l, p.x, p.y, p.a);
    this.root.style.setProperty("--sq", Math.sin(l.pitch).toFixed(3));
    const labels: Array<{ p: Piece; x: number; y: number; w: number }> = [];
    for (const p of this.pieces.values()) {
      let sx = 1, sy = 1, rot = 0, op = 1;
      if (p.to && p.from) {
        const k = Math.min(1, Math.max(0, (now - p.t0) / p.dur)), e = p.kind === "drag" ? smooth(k) : k;
        if (p.kind === "warp") {
          // 压成一条线钻进地里，再从目的地弹出来
          const out = k < 0.45, q = out ? k / 0.45 : (k - 0.45) / 0.55;
          p.x = out ? p.from.x : p.to.x; p.y = out ? p.from.y : p.to.y; p.s = out ? p.from.s : p.to.s;
          sx = out ? Math.max(0.04, 1 - q ** 2) : Math.min(1, 0.1 + q * 1.6); sy = out ? 1 + q * 0.35 : q < 0.5 ? 0.4 + q * 1.5 : 1.15 - (q - 0.5) * 0.3; p.z = out ? q * 0.25 : 0; if (out && q > 0.9) op = 0;
        } else {
          p.x = p.from.x + (p.to.x - p.from.x) * e; p.y = p.from.y + (p.to.y - p.from.y) * e; p.s = p.from.s + (p.to.s - p.from.s) * e;
          const air = Math.min(1, k / 0.84); p.z = p.from.z * (1 - k) + p.hop * 4 * air * (1 - air);
          if (p.hop) { if (k > 0.84) { const q = Math.sin(((k - 0.84) / 0.16) * Math.PI); sx = 1 + q * 0.13; sy = 1 - q * 0.16; } else { sy = 1 + Math.sin(air * Math.PI) * 0.07; rot = p.kind === "backward" ? -13 * Math.sin(air * Math.PI) : 7 * Math.sin(air * Math.PI * 2); } }
        }
        if (k >= 1) { p.x = p.to.x; p.y = p.to.y; p.s = p.to.s; p.z = 0; p.to = undefined; p.from = undefined; sx = sy = 1; rot = 0; op = 1; } else live = true;
      }
      const a = project(l, p.x, p.y, p.label ? (p.lift ?? 1) * p.s : 0);
      if (p.label) { labels.push({ p, x: a.x, y: a.y, w: p.el.offsetWidth || 60 }); continue; }
      p.el.style.transform = `translate3d(${a.x.toFixed(2)}px,${a.y.toFixed(2)}px,0) scale(${((a.s * p.s) / 100).toFixed(4)})`;
      p.el.style.zIndex = String((p.back ? 1000 : 2000) - Math.round(a.d * 60)); // 布景永远在选手后面，不挡人
      const st = p.el.style;
      st.setProperty("--z", `${(-p.z * 100 * l.uz).toFixed(1)}px`); st.setProperty("--sx", sx.toFixed(3)); st.setProperty("--sy", sy.toFixed(3)); st.setProperty("--rot", rot.toFixed(1) + "deg"); st.opacity = op === 1 ? "" : String(op);
    }
    // 头顶的字大小固定，互相让开，不出画面
    labels.sort((m, n) => n.y - m.y);
    const done: typeof labels = [];
    for (const i of labels) {
      i.x = Math.max(i.w / 2 + 4, Math.min(this.w - i.w / 2 - 4, i.x)); i.y = Math.max(32, i.y);
      for (let n = 0; n < 12; n++) { const hit = done.find((o) => Math.abs(o.x - i.x) < (o.w + i.w) / 2 + 4 && Math.abs(o.y - i.y) < 27); if (!hit) break; i.y = hit.y - 27; if (i.y < 28) { i.y = Math.max(...done.map((o) => o.y)) + 27; break; } }
      done.push(i); i.p.el.style.transform = `translate3d(${i.x.toFixed(1)}px,${i.y.toFixed(1)}px,0)`;
    }
    const g = this.canvas.getContext("2d");
    if (g) {
      if (this.items.length || this.canvas.dataset.on) { g.clearRect(0, 0, this.w, this.h); this.canvas.dataset.on = this.items.length ? "1" : ""; }
      this.items = this.items.filter((i) => (i.t += dt) < i.dur);
      for (const i of this.items) { if (i.t < 0) continue; g.save(); i.draw(g, i.t / i.dur, i.t / 1000); g.restore(); }
      if (this.items.length) live = true;
    }
    if (live) this.wake();
  };

  /* ---------- 平涂漫画特效 ---------- */
  private add(dur: number, draw: Item["draw"], delay = 0) { if (reduced()) return; this.items.push({ t: -delay, dur: motionMs(dur), draw }); this.wake(); }
  shake(ms = 320) { if (reduced()) return; this.shakeUntil = performance.now() + motionMs(ms); this.wake(); }
  /** 落脚的一小团灰：白色圆泡 + 黑边 */
  dust(at: Pt & { s: number }, n = 4) {
    const r = Math.max(3, at.s * 0.06), ps = Array.from({ length: n }, (_, i) => ({ a: (i / (n - 1 || 1)) * Math.PI, v: 0.7 + Math.random() * 0.6 }));
    this.add(330, (g, f) => { for (const p of ps) { const d = at.s * 0.32 * smooth(f) * p.v, q = r * (1 - f) * 1.4; if (q < 0.6) continue; g.beginPath(); g.arc(at.x + Math.cos(p.a) * d, at.y - Math.sin(p.a) * d * 0.35, q, 0, 7); g.fillStyle = "#fff8e8"; g.fill(); g.lineWidth = 1.5; g.strokeStyle = "#15121c"; g.stroke(); } });
  }
  /** 爆炸星形：撞击、摔倒、决斗 */
  pow(at: Pt, r: number, color: string, n = 11) {
    const j = Array.from({ length: n * 2 }, () => 0.85 + Math.random() * 0.3);
    this.add(520, (g, f) => {
      const k = f < 0.25 ? smooth(f / 0.25) : 1; g.globalAlpha = f > 0.6 ? (1 - f) / 0.4 : 1; g.translate(at.x, at.y); g.rotate(f * 0.2); g.lineJoin = "round";
      for (const [m, c] of [[1, color], [0.62, "#fff8e8"]] as const) { g.beginPath(); for (let i = 0; i < n * 2; i++) { const q = r * k * m * (i % 2 ? 0.55 : 1) * j[i], a = (i / n) * Math.PI; g[i ? "lineTo" : "moveTo"](Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); g.fillStyle = c; g.fill(); if (m === 1) { g.lineWidth = 3; g.strokeStyle = "#15121c"; g.stroke(); } }
    });
  }
  /** 色块纸屑 */
  confetti(at: Pt, colors: string[], n = 40, power = 320, delay = 0) {
    const ps = Array.from({ length: n }, (_, i) => { const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, v = power * (0.4 + Math.random() * 0.8); return { x: Math.cos(a) * v, y: Math.sin(a) * v, s: 5 + Math.random() * 6, r: Math.random() * 6, w: (Math.random() - 0.5) * 12, c: colors[i % colors.length] }; });
    this.add(1900, (g, f, t) => { g.globalAlpha = f > 0.75 ? (1 - f) * 4 : 1; for (const p of ps) { const k = (1 - Math.exp(-2.2 * t)) / 2.2; g.save(); g.translate(at.x + p.x * k, at.y + p.y * k + 150 * t * t); g.rotate(p.r + p.w * t); g.scale(1, Math.cos(t * 8 + p.r)); g.fillStyle = p.c; g.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * 0.66); g.restore(); } }, delay);
  }
  /** 从发动技能的人甩向目标的粗线，箭头追着跑 */
  bolt(from: Pt, to: Pt, color: string) {
    const mx = (from.x + to.x) / 2 + (to.y - from.y) * 0.18, my = Math.min(from.y, to.y) - 46 - Math.abs(to.x - from.x) * 0.1;
    const q = (t: number): Pt => ({ x: (1 - t) ** 2 * from.x + 2 * t * (1 - t) * mx + t * t * to.x, y: (1 - t) ** 2 * from.y + 2 * t * (1 - t) * my + t * t * to.y });
    this.add(900, (g, f) => {
      const head = Math.min(1, f / 0.42), tail = Math.max(0, (f - 0.45) / 0.55); if (tail >= head) return;
      const path = () => { g.beginPath(); for (let i = 0; i <= 20; i++) { const p = q(tail + ((head - tail) * i) / 20); g[i ? "lineTo" : "moveTo"](p.x, p.y); } };
      g.lineCap = g.lineJoin = "round"; path(); g.lineWidth = 11; g.strokeStyle = "#15121c"; g.stroke(); path(); g.lineWidth = 6; g.strokeStyle = color; g.stroke();
      const p = q(head), o = q(Math.max(0, head - 0.05)), a = Math.atan2(p.y - o.y, p.x - o.x); g.translate(p.x, p.y); g.rotate(a); g.beginPath(); g.moveTo(9, 0); g.lineTo(-9, -11); g.lineTo(-9, 11); g.closePath(); g.lineWidth = 3; g.strokeStyle = "#15121c"; g.fillStyle = color; g.stroke(); g.fill();
    });
  }
  ring(at: Pt, r: number, color: string, squash = 0.7) { this.add(560, (g, f) => { const e = smooth(f); g.globalAlpha = 1 - f; g.lineWidth = 6 * (1 - f) + 1; g.strokeStyle = color; g.beginPath(); g.ellipse(at.x, at.y, r * (0.3 + e), r * (0.3 + e) * squash, 0, 0, 7); g.stroke(); }); }
}
