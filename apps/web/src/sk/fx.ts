/** 骷髅王的画布特效：火花、金币、水花、烟、刀光、闪电、触手、白鲸。只管画，不碰规则。 */
export const reducedMotion = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const DIR = "/assets/skullking/deck/";
const imgs = new Map<string, HTMLImageElement>();
export function art(name: string) {
  let im = imgs.get(name);
  if (!im) { im = new Image(); im.src = DIR + name + ".webp"; imgs.set(name, im); }
  return im;
}

type Kind = "spark" | "coin" | "drop" | "smoke" | "ember" | "note" | "chip";
interface Bit { k: Kind; x: number; y: number; vx: number; vy: number; g: number; drag: number; r: number; a: number; va: number; age: number; life: number; c: string }
type Act = { age: number; dur: number; under?: boolean; draw: (c: CanvasRenderingContext2D, u: number, sec: number) => void; done?: () => void };
export interface Pt { x: number; y: number }

const TAU = Math.PI * 2, rnd = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const smooth = (u: number) => { u = clamp(u); return u * u * (3 - 2 * u); };

export class Fx {
  private c: CanvasRenderingContext2D;
  private bits: Bit[] = [];
  private acts: Act[] = [];
  private raf = 0;
  private last = 0;
  w = 0; h = 0;
  /** 演出加速时画布也一起快 */
  speed = 1;
  constructor(public el: HTMLCanvasElement) { this.c = el.getContext("2d")!; this.size(); }
  size() {
    const r = this.el.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
    this.w = r.width; this.h = r.height; this.el.width = Math.round(r.width * d); this.el.height = Math.round(r.height * d); this.c.setTransform(d, 0, 0, d, 0, 0);
  }
  clear() { this.bits = []; for (const a of this.acts) a.done?.(); this.acts = []; cancelAnimationFrame(this.raf); this.raf = 0; this.c.clearRect(0, 0, this.w, this.h); }
  private wake() { if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); } }
  private tick = (now: number) => {
    const dt = Math.min(0.1, (now - this.last) / 1000) * this.speed, c = this.c;
    this.last = now; c.clearRect(0, 0, this.w, this.h);
    const layer = (under: boolean) => { for (const a of this.acts) if (!!a.under === under) { c.save(); a.draw(c, clamp(a.age / a.dur), a.age); c.restore(); } };
    for (const a of this.acts) a.age += dt;
    layer(true);
    for (const b of this.bits) this.bit(c, b, dt);
    layer(false);
    this.bits = this.bits.filter((b) => b.age < b.life);
    this.acts = this.acts.filter((a) => (a.age < a.dur ? true : (a.done?.(), false)));
    if (this.bits.length || this.acts.length) this.raf = requestAnimationFrame(this.tick);
    else { this.raf = 0; c.clearRect(0, 0, this.w, this.h); }
  };
  act(sec: number, draw: Act["draw"], under = false) { this.acts.push({ age: 0, dur: sec, draw, under }); this.wake(); }
  private bit(c: CanvasRenderingContext2D, b: Bit, dt: number) {
    b.age += dt; if (b.age < 0) return;
    const f = Math.exp(-b.drag * dt); b.vx *= f; b.vy = b.vy * f + b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt;
    const u = b.age / b.life, al = b.k === "smoke" ? Math.sin(Math.PI * Math.min(1, u * 1.2 + 0.12)) * 0.5 : u < 0.6 ? 1 : (1 - u) / 0.4;
    if (al <= 0) return;
    c.globalAlpha = al;
    if (b.k === "spark" || b.k === "drop") {
      const len = b.k === "spark" ? 0.05 : 0.03, x2 = b.x - b.vx * len, y2 = b.y - b.vy * len;
      c.globalCompositeOperation = b.k === "spark" ? "lighter" : "source-over";
      c.strokeStyle = b.c; c.lineCap = "round"; c.lineWidth = b.r * (1 - u * 0.5); c.beginPath(); c.moveTo(b.x, b.y); c.lineTo(x2, y2); c.stroke(); c.globalCompositeOperation = "source-over";
    } else if (b.k === "coin") {
      const s = Math.cos(b.a), w = Math.max(0.12, Math.abs(s)) * b.r;
      c.fillStyle = "#8a5a12"; c.beginPath(); c.ellipse(b.x + (s > 0 ? 1.4 : -1.4), b.y + 0.6, w, b.r, 0, 0, TAU); c.fill();
      const g = c.createLinearGradient(b.x - w, b.y - b.r, b.x + w, b.y + b.r); g.addColorStop(0, "#fff0b4"); g.addColorStop(0.45, "#eeb345"); g.addColorStop(1, "#a8701a"); c.fillStyle = g; c.beginPath(); c.ellipse(b.x, b.y, w, b.r, 0, 0, TAU); c.fill();
      if (w > b.r * 0.35) { c.strokeStyle = "#8a5a12"; c.lineWidth = 0.8; c.beginPath(); c.ellipse(b.x, b.y, w * 0.68, b.r * 0.68, 0, 0, TAU); c.stroke(); }
    } else if (b.k === "smoke") {
      const r = b.r * (0.5 + 1.3 * u), g = c.createRadialGradient(b.x, b.y, 0, b.x, b.y, r); g.addColorStop(0, b.c); g.addColorStop(1, b.c.slice(0, 7) + "00"); c.fillStyle = g; c.fillRect(b.x - r, b.y - r, r * 2, r * 2);
    } else if (b.k === "ember") {
      c.globalCompositeOperation = "lighter"; const r = b.r * (1 - u * 0.6), g = c.createRadialGradient(b.x, b.y, 0, b.x, b.y, r * 3); g.addColorStop(0, b.c); g.addColorStop(1, b.c.slice(0, 7) + "00"); c.fillStyle = g; c.fillRect(b.x - r * 3, b.y - r * 3, r * 6, r * 6); c.globalCompositeOperation = "source-over";
    } else if (b.k === "note") {
      const x = b.x + Math.sin(b.age * 5 + b.a) * 10; c.fillStyle = b.c; c.strokeStyle = b.c; c.lineWidth = b.r * 0.22; c.save(); c.translate(x, b.y); c.rotate(Math.sin(b.age * 4 + b.a) * 0.25);
      c.beginPath(); c.ellipse(0, 0, b.r * 0.62, b.r * 0.45, -0.4, 0, TAU); c.fill(); c.beginPath(); c.moveTo(b.r * 0.55, -b.r * 0.1); c.lineTo(b.r * 0.55, -b.r * 2); c.quadraticCurveTo(b.r * 1.5, -b.r * 1.6, b.r * 1.15, -b.r * 0.8); c.stroke(); c.restore();
    } else { c.save(); c.translate(b.x, b.y); c.rotate(b.a); c.fillStyle = b.c; c.fillRect(-b.r, -b.r * 0.35, b.r * 2, b.r * 0.7); c.restore(); }
    c.globalAlpha = 1;
  }
  private put(k: Kind, n: number, f: (i: number) => Partial<Bit> & { x: number; y: number }) {
    if (this.bits.length > 900) n = Math.ceil(n / 3);
    for (let i = 0; i < n; i++) this.bits.push({ k, vx: 0, vy: 0, g: 0, drag: 0, r: 2, a: rnd(0, 6), va: 0, age: 0, life: 0.8, c: "#ffd98a", ...f(i) });
    this.wake();
  }
  sparks(x: number, y: number, n = 22, c = "#ffcf73", v = 420) { this.put("spark", n, () => { const a = rnd(0, TAU), s = rnd(0.25, 1) * v; return { x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: 500, drag: 2.4, r: rnd(1.4, 3), life: rnd(0.3, 0.75), c }; }); }
  coins(x: number, y: number, n = 14, v = 520) { this.put("coin", n, (i) => { const a = -Math.PI / 2 + rnd(-0.95, 0.95), s = rnd(0.45, 1) * v; return { x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: 1250, drag: 0.5, r: rnd(5, 9), va: rnd(9, 18), age: -i * 0.012, life: rnd(0.9, 1.35) }; }); }
  splash(x: number, y: number, n = 40, v = 560, w = 0) { this.put("drop", n, () => { const a = -Math.PI / 2 + rnd(-1.05, 1.05), s = rnd(0.25, 1) * v; return { x: x + rnd(-w, w), y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, g: 1300, drag: 0.6, r: rnd(2, 5.5), life: rnd(0.5, 1.1), c: ["#e9fff9", "#9feadb", "#46b8ae"][Math.floor(rnd(0, 3))] }; }); }
  smoke(x: number, y: number, n = 12, c = "#1a1420", r = 34, v = 90) { this.put("smoke", n, () => { const a = rnd(0, TAU), s = rnd(0.2, 1) * v; return { x: x + rnd(-10, 10), y: y + rnd(-10, 10), vx: Math.cos(a) * s, vy: Math.sin(a) * s - 20, drag: 1.4, r: rnd(0.6, 1.3) * r, life: rnd(0.6, 1.2), c }; }); }
  embers(x: number, y: number, n = 26, c = "#5dffc0", w = 40, up = 160) { this.put("ember", n, () => ({ x: x + rnd(-w, w), y: y + rnd(-w * 0.4, w * 0.6), vx: rnd(-40, 40), vy: -rnd(0.3, 1) * up, drag: 0.7, r: rnd(1.6, 4), age: -rnd(0, 0.25), life: rnd(0.6, 1.3), c })); }
  notes(x: number, y: number, n = 7) { this.put("note", n, (i) => ({ x: x + rnd(-46, 46), y: y + rnd(-10, 20), vy: -rnd(70, 130), r: rnd(6, 10), age: -i * 0.09, life: 1.25, c: ["#bff8ea", "#ffe3a3", "#8fe6ff"][i % 3] })); }
  dust(x: number, y: number, w: number) { this.put("smoke", 9, () => { const s = Math.random() < 0.5 ? -1 : 1; return { x: x + (s * w) / 2.4, y: y + rnd(-4, 8), vx: s * rnd(30, 120), vy: rnd(-26, 4), drag: 3, r: rnd(9, 20), life: rnd(0.35, 0.6), c: "#e8cf9c" }; }); }
  confetti(n = 90) { const cs = ["#e8b64c", "#c0392b", "#2f9f93", "#f4e4c1", "#7b4fb0"]; this.put("chip", n, (i) => ({ x: rnd(0, this.w), y: rnd(-80, -10), vx: rnd(-40, 40), vy: rnd(60, 190), g: 60, drag: 0.4, r: rnd(3.5, 7), va: rnd(-6, 6), age: -rnd(0, 1.2), life: rnd(2.2, 3.8), c: cs[i % 5] })); }

  ring(x: number, y: number, r: number, c = "#ffdf9a", sec = 0.55, squash = 0.62) { this.act(sec, (g, u) => { const e = 1 - (1 - u) ** 3; g.globalCompositeOperation = "lighter"; g.globalAlpha = (1 - u) ** 1.4; g.strokeStyle = c; g.lineWidth = 9 * (1 - u) + 1; g.beginPath(); g.ellipse(x, y, r * e, r * e * squash, 0, 0, TAU); g.stroke(); }); }
  glow(x: number, y: number, r: number, c: string, sec = 0.6) { this.act(sec, (g, u) => { g.globalCompositeOperation = "lighter"; g.globalAlpha = Math.sin(Math.PI * Math.min(1, u * 1.35 + 0.12)) * 0.9; const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, c); q.addColorStop(1, c.slice(0, 7) + "00"); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }, true); }
  /** 一道刀光：两头尖、中间宽的月牙，快速划过去 */
  slash(x: number, y: number, len: number, ang: number, c = "#fff3d0", delay = 0, wide = 0.034) {
    this.act(0.42 + delay, (g, _u, t) => {
      const u = (t - delay) / 0.42; if (u < 0) return;
      const head = 1 - (1 - clamp(u * 2.4)) ** 3, tail = smooth((u - 0.25) * 1.6), W = len * wide * (1 - u * 0.6);
      g.translate(x, y); g.rotate(ang); g.globalCompositeOperation = "lighter";
      const a = -len / 2 + len * tail, b = -len / 2 + len * head, bow = (p: number) => -len * 0.09 * (1 - (2 * p / len) ** 2);
      for (const [k, al, col] of [[3.4, 0.3, c], [1.7, 0.6, c], [0.8, 1, "#ffffff"]] as const) {
        g.globalAlpha = al * (1 - smooth((u - 0.55) * 2.2)); g.fillStyle = col; g.beginPath();
        for (let i = 0; i <= 22; i++) { const q = a + ((b - a) * i) / 22; g.lineTo(q, bow(q) - W * k * Math.sin((Math.PI * i) / 22)); }
        for (let i = 22; i >= 0; i--) { const q = a + ((b - a) * i) / 22; g.lineTo(q, bow(q) + W * k * 0.35 * Math.sin((Math.PI * i) / 22)); }
        g.fill();
      }
    });
  }
  /** 闪电：从天上劈到目标，抖两下 */
  bolt(x0: number, y0: number, x1: number, y1: number, c = "#7dffd0") {
    const path = (jag: number) => { let p: Pt[] = [{ x: x0, y: y0 }, { x: x1, y: y1 }]; for (let k = 0; k < 6; k++) { const q: Pt[] = [p[0]]; for (let i = 1; i < p.length; i++) { const a = p[i - 1], b = p[i], d = Math.hypot(b.x - a.x, b.y - a.y) * jag; q.push({ x: (a.x + b.x) / 2 + rnd(-d, d), y: (a.y + b.y) / 2 + rnd(-d, d) * 0.4 }, b); } p = q; } return p; };
    const main = path(0.17), forks = [0, 1, 2].map(() => { const s = main[Math.floor(rnd(8, 48))]; const l = rnd(50, 130), sd = Math.random() < 0.5 ? -1 : 1; let x = s.x, y = s.y; return [s, ...Array.from({ length: 7 }, () => ({ x: (x += (sd * l) / 7 + rnd(-9, 9)), y: (y += l / 7 + rnd(-7, 7)) }))]; });
    this.act(0.5, (g, u) => {
      const on = u < 0.18 ? 1 : u < 0.28 ? 0.15 : u < 0.46 ? 0.9 : (1 - u) * 0.8; g.globalCompositeOperation = "lighter"; g.lineJoin = "round"; g.lineCap = "round";
      for (const [pts, k] of [[main, 1], ...forks.map((f) => [f, 0.45] as const)] as [Pt[], number][]) for (const [w, col, a] of [[16, c, 0.2], [6, c, 0.6], [2.4, "#ffffff", 1]] as const) { g.globalAlpha = on * a; g.strokeStyle = col; g.lineWidth = w * k; g.beginPath(); for (const p of pts) g.lineTo(p.x, p.y); g.stroke(); }
    });
  }
  /** 把贴图沿一条脊线弯过去画（触手） */
  private ribbon(g: CanvasRenderingContext2D, im: HTMLImageElement, spine: Pt[], width: number, flip: number) {
    const n = spine.length - 1, sw = im.naturalWidth / n;
    for (let i = 0; i < n; i++) {
      const a = spine[i], b = spine[i + 1], d = Math.hypot(b.x - a.x, b.y - a.y);
      g.save(); g.translate(a.x, a.y); g.rotate(Math.atan2(b.y - a.y, b.x - a.x)); g.scale(1, flip); g.drawImage(im, i * sw, 0, Math.min(sw * 1.5, im.naturalWidth - i * sw), im.naturalHeight, -0.5, -width / 2, d * Math.min(1.5, n - i) + 1, width); g.restore();
    }
  }
  /** 触手：从 (x,y) 朝 dir 伸出来，卷向 side 那一边，抓住以后缩回去。sec 秒内演完 */
  tentacle(o: { x: number; y: number; dir: number; len: number; side: 1 | -1; sec: number; delay?: number; grab?: number }) {
    const im = art("tentacle"), N = 64, d0 = o.delay ?? 0, seed = rnd(0, 6);
    this.act(o.sec + d0, (g, _u, t) => {
      if (!im.complete || !im.naturalWidth) return;
      const u = (t - d0) / o.sec; if (u < 0) return;
      const out = smooth(u / 0.26) * (1 - smooth((u - 0.68) / 0.32)), grip = smooth((u - 0.24) / 0.26), L = o.len * out;
      if (L < 6) return;
      const pts: Pt[] = []; let x = o.x, y = o.y;
      for (let i = 0; i <= N; i++) {
        const s = i / N, a = o.dir + o.side * (-0.55 * (1 - grip) * s + 0.5 * grip * s + (0.6 + 3.6 * grip) * s ** 4) + Math.sin(t * 5 + seed - s * 5) * 0.16 * s;
        pts.push({ x, y }); x += (Math.cos(a) * L) / N; y += (Math.sin(a) * L) / N;
      }
      const w = o.len * 0.19 * (0.6 + 0.4 * out);
      g.save(); g.translate(4, 16); g.globalAlpha = 0.34; g.strokeStyle = "#120408"; g.lineCap = "round";
      for (let i = 0; i < N; i += 4) { g.lineWidth = w * 0.72 * (1 - i / N) + 3; g.beginPath(); g.moveTo(pts[i].x, pts[i].y); g.lineTo(pts[Math.min(N, i + 4)].x, pts[Math.min(N, i + 4)].y); g.stroke(); }
      g.restore();
      this.ribbon(g, im, pts, w, o.side);
    });
  }
  /** 白鲸跃过牌桌，后面拖着浪 */
  whale(y: number, size: number, sec = 1.5, hit?: () => void) {
    const im = art("whale"); let struck = false, drip = 0;
    this.act(sec, (g, u) => {
      if (!im.complete || !im.naturalWidth) return;
      const W = size, H = (W * im.naturalHeight) / im.naturalWidth, e = u, x = -W * 0.7 + (this.w + W * 1.4) * e, arc = Math.sin(Math.PI * clamp(e * 1.04 - 0.02)), px = x, py = y + W * 0.42 - arc * W * 0.62;
      const slope = Math.atan2(-Math.cos(Math.PI * e) * W * 0.62 * Math.PI, this.w + W * 1.4);
      if (u > 0.5 && !struck) { struck = true; hit?.(); }
      if (++drip % 2 === 0) this.splash(px - Math.cos(slope) * W * 0.3, py + W * 0.12, 5, 240, W * 0.2);
      g.translate(px, py); g.rotate(slope); g.drawImage(im, -W / 2, -H / 2, W, H);
    });
  }
  /** 从左往右拍过整个画面的一道浪：前沿翻着白沫，身后的水渐渐变透明 */
  wave(sec = 1.25) {
    const H = this.h + 120, T = Math.max(this.w * 0.8, this.h * 0.7), S = clamp(this.w / 900, 0.55, 1.1) * 17, N = 40, bow = Math.min(this.w * 0.2, 170);
    const foam = Array.from({ length: Math.round(H / 2.6) }, () => ({ s: rnd(0, 1), back: rnd(0, 1) ** 3, r: rnd(0.25, 1) ** 1.6, p: rnd(0, TAU) })).sort((a, b) => b.back - a.back);
    const lace = Array.from({ length: 7 }, (_, i) => ({ k: 0.1 + i * 0.1, p: rnd(0, TAU) })), p0 = rnd(0, TAU);
    this.act(sec, (g, u) => {
      const x = -bow - 40 + (this.w + bow + T * 0.45) * (u ** 0.9), fade = 1 - smooth((u - 0.74) / 0.26);
      const front = (s: number) => x + bow * (Math.sin(Math.PI * s) - 0.4) + Math.sin(s * 13 + p0 + u * 6) * bow * 0.09 + Math.sin(s * 29 + u * 11) * bow * 0.035, Y = (s: number) => -60 + H * s;
      const line = (dx: (s: number) => number) => { for (let i = 0; i <= N; i++) g.lineTo(front(i / N) - dx(i / N), Y(i / N)); };
      const q = g.createLinearGradient(x - T, 0, x + bow * 0.5, 0); q.addColorStop(0, "#0d5a6000"); q.addColorStop(0.5, "#0f6a6c66"); q.addColorStop(0.85, "#1b918ddd"); q.addColorStop(1, "#7fe0d4f2");
      g.globalAlpha = fade; g.fillStyle = q; g.beginPath(); line(() => 0); g.lineTo(x - T, Y(1)); g.lineTo(x - T, Y(0)); g.fill();
      g.strokeStyle = "#e4fff8"; g.lineCap = "round"; g.lineJoin = "round";
      for (const l of lace) { g.globalAlpha = fade * 0.34 * (1 - l.k); g.lineWidth = 5 * (1 - l.k); g.beginPath(); line((s) => T * l.k + Math.sin(s * 21 + l.p + u * 5) * 14 + Math.sin(s * 47 + l.p) * 5); g.stroke(); }
      // 白沫：先垫一条厚的，再撒大大小小的沫子把边打碎
      g.globalAlpha = fade * 0.35; g.strokeStyle = "#0a4a50"; g.lineWidth = S * 1.5; g.beginPath(); line(() => -S * 0.4); g.stroke();
      g.globalAlpha = fade * 0.9; g.strokeStyle = "#dffbf4"; g.lineWidth = S * 1.25; g.beginPath(); line((s) => S * 0.5 + Math.sin(s * 37) * 3); g.stroke();
      for (const b of foam) {
        const r = S * b.r * (1 - b.back * 0.6) * (1 + 0.14 * Math.sin(u * 20 + b.p)) + 1, fx = front(b.s) - b.back * T * 0.2 + Math.cos(b.p + u * 6) * S * 0.45, fy = Y(b.s) + Math.sin(b.p + u * 6) * 5;
        g.globalAlpha = fade * (0.95 - b.back * 0.75); g.fillStyle = b.p < 2 ? "#cdf3ea" : "#f7fffc"; g.beginPath(); g.arc(fx, fy, r, 0, TAU); g.fill();
      }
      if (u < 0.75) this.splash(front(0.5), Y(rnd(0.15, 0.8)), 5, 440, 14);
    });
  }
}
