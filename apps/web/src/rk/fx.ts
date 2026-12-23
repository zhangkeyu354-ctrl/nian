/**
 * 拉密演出：牌从谁手里来就从谁那里飞出来，桌上重组的牌滑到新位置；破冰碎冰、胜利牌雨画在画布上。
 * 每次界面更新后 Stage.sync() 比对同一张牌的前后位置。系统设了「减少动态」时全部跳过。
 */
import { rkSound } from "./sfx.ts";

export const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
interface Spot { x: number; y: number; w: number; zone: "rack" | "table" }
type Pt = { x: number; y: number };
interface Bit { k: "dust" | "spark" | "ring" | "ice" | "tile"; x: number; y: number; vx: number; vy: number; g: number; r: number; vr: number; s: number; t: number; life: number; c: string; pts?: Pt[]; n?: string; hold?: number }
const EASE = "cubic-bezier(.22,.8,.28,1)";

export class Stage {
  private spots = new Map<string, Spot>();
  private scroll = 0;
  private bits: Bit[] = [];
  private raf = 0;
  private last = 0;
  private busyUntil = 0;
  private bannerUntil = 0;
  private timers = new Set<number>();
  /** 还在空中的牌：途中桌面重排，就跟着改落点 */
  private flying = new Map<string, { box: HTMLElement; el: HTMLElement; until: number }>();
  /** 拖着放下时，牌从手指那里落下，不从原位再飞一遍 */
  dropFrom: Pt | null = null;
  constructor(private root: HTMLElement, private layer: HTMLElement, private canvas: HTMLCanvasElement) {}
  dispose() { cancelAnimationFrame(this.raf); this.timers.forEach(clearTimeout); this.layer.replaceChildren(); this.bits = []; }
  after(ms: number, fn: () => void) { const id = window.setTimeout(() => { this.timers.delete(id); fn(); }, ms); this.timers.add(id); }
  /** 距离最后一张牌落桌还有多久 */
  get left() { return Math.max(0, this.busyUntil - performance.now()); }
  private origin() { return this.root.getBoundingClientRect(); }
  center(sel: string): (Pt & { w: number; h: number }) | null {
    const el = this.root.querySelector(sel), o = this.origin(), r = el?.getBoundingClientRect();
    return r?.width ? { x: r.left + r.width / 2 - o.left, y: r.top + r.height / 2 - o.top, w: r.width, h: r.height } : null;
  }
  /** from：新出现在桌上的牌从哪个座位来。deal：开局发牌 */
  sync(opts: { seat?: number; deal?: boolean; quiet?: boolean } = {}) {
    const o = this.origin(), top = this.root.querySelector(".rk-table-scroll")?.scrollTop ?? 0, dy = this.scroll - top;
    const els = [...this.root.querySelectorAll<HTMLElement>(".rk-hit[data-tile]")];
    for (const el of els) for (const a of el.getAnimations?.() ?? []) if (a.id === "rk-flip") a.cancel();
    const next = new Map<string, Spot>();
    const rects = els.map((el) => el.getBoundingClientRect());
    els.forEach((el, i) => { const r = rects[i]; next.set(el.dataset.tile!, { x: r.left - o.left, y: r.top - o.top, w: r.width, zone: el.closest(".rk-rack") ? "rack" : "table" }); });
    const before = this.spots;
    this.spots = next;
    this.scroll = top;
    const drop = this.dropFrom;
    this.dropFrom = null;
    if (opts.quiet || reduced() || document.hidden || (!before.size && !opts.deal)) return;
    const seat = opts.seat === undefined ? null : this.center(`[data-seat="${opts.seat}"]`);
    const pool = this.center(".rk-pool");
    let came = 0, drew = 0, slid = false;
    els.forEach((el, i) => {
      const id = el.dataset.tile!, b = next.get(id)!, a = opts.deal ? undefined : before.get(id);
      if (!b.w) return;
      const air = this.flying.get(id);
      if (air) {
        air.box.style.left = b.x + "px";
        air.box.style.top = b.y + "px";
        air.box.style.setProperty("--tw", b.w + "px");
        if (air.el !== el) { air.el = el; this.hide(el, air.until - performance.now()); }
        return;
      }
      if (a && a.zone === b.zone) {
        const ax = a.x - b.x, ay = a.y + (a.zone === "table" ? dy : 0) - b.y;
        if (Math.abs(ax) + Math.abs(ay) < 2 && Math.abs(a.w - b.w) < 1) return;
        const far = Math.hypot(ax, ay);
        if (b.zone === "table" && far > 30) slid = true;
        el.animate([{ transform: `translate(${ax}px,${ay}px) scale(${a.w / b.w})`, zIndex: 5 }, { transform: "none", zIndex: 5 }], { duration: Math.min(420, 200 + far * 0.5), easing: EASE }).id = "rk-flip";
        return;
      }
      if (a) { // 手牌与桌面之间
        const from = drop ? { x: drop.x + (came - 0.5) * 14 - a.w / 2, y: drop.y - a.w * 1.1, w: a.w } : a;
        const k = came++;
        this.fly(el, from, b, { ms: drop ? 150 : 260, delay: k * (drop ? 18 : 42), arc: drop ? 4 : 36, land: () => { if (b.zone === "table") this.dust(b); rkSound(b.zone === "table" ? "clack" : "drop"); } });
      } else if (b.zone === "table") {
        const s = seat ?? { x: b.x, y: -80, w: 0, h: 0 }, k = came++;
        this.fly(el, { x: s.x - 13, y: s.y - 18, w: 26 }, b, { ms: 460, delay: 180 + k * 95, arc: 70, spin: (k % 2 ? 1 : -1) * 16, land: () => { this.dust(b); rkSound("clack"); } });
      } else if (pool) {
        const k = drew++;
        this.fly(el, { x: pool.x - 12, y: pool.y - 12, w: 24 }, b, { ms: opts.deal ? 380 : 620, delay: opts.deal ? k * 48 : k * 130, arc: 30, flip: true, land: () => rkSound(opts.deal && k % 2 ? "drop" : "clack") });
      }
      void i;
    });
    if (slid) rkSound("slide");
    if (drew && !opts.deal) rkSound("draw");
  }
  private fly(el: HTMLElement, a: { x: number; y: number; w: number }, b: { x: number; y: number; w: number }, o: { ms: number; delay: number; arc: number; spin?: number; flip?: boolean; land?: () => void }) {
    const face = el.querySelector(".rk-tile");
    if (!face) return;
    const box = document.createElement("div");
    box.className = "rk-fly";
    box.style.cssText = `left:${b.x}px;top:${b.y}px;--tw:${b.w}px`;
    box.appendChild(face.cloneNode(true));
    if (o.flip) { const back = document.createElement("i"); back.className = "rk-back"; box.appendChild(back); }
    this.layer.appendChild(box);
    const dx = a.x - b.x, dy = a.y - b.y, s = a.w / b.w, N = 10;
    const frames: Keyframe[] = Array.from({ length: N + 1 }, (_, i) => {
      const t = i / N, u = 1 - t, up = 4 * t * u;
      const turn = o.flip ? Math.max(0, 1 - t * 1.35) * 180 : 0;
      return { transform: `perspective(600px) translate(${dx * u}px,${dy * u - o.arc * up}px) scale(${1 + (s - 1) * u + 0.16 * up}) rotate(${(o.spin ?? 0) * u}deg) rotateY(${turn}deg)` };
    });
    const id = el.dataset.tile!;
    this.flying.set(id, { box, el, until: performance.now() + o.delay + o.ms });
    this.hide(el, o.delay + o.ms);
    const anim = box.animate(frames, { duration: o.ms, delay: o.delay, easing: EASE, fill: "both" });
    if (o.flip) box.querySelector(".rk-back")!.animate([{ opacity: 1 }, { opacity: 1, offset: 0.38 }, { opacity: 0, offset: 0.39 }, { opacity: 0 }], { duration: o.ms, delay: o.delay, easing: EASE, fill: "both" });
    this.busyUntil = Math.max(this.busyUntil, performance.now() + o.delay + o.ms);
    anim.onfinish = () => { box.remove(); this.flying.delete(id); o.land?.(); };
  }
  /** 真牌先藏着，等替身落地再亮出来 */
  private hide(el: HTMLElement, ms: number) { if (ms > 0) el.animate([{ opacity: 0 }, { opacity: 0 }], { duration: ms }); }
  /** 别人摸牌：牌背从牌袋飞到他的座位 */
  drawTo(seat: number, count: number) {
    const p = this.center(".rk-pool"), s = this.center(`[data-seat="${seat}"]`);
    if (reduced() || document.hidden || !p || !s) return;
    rkSound("draw");
    for (let k = 0; k < Math.min(3, count); k++) {
      const box = document.createElement("div");
      box.className = "rk-fly";
      box.style.cssText = `left:${p.x - 13}px;top:${p.y - 18}px;--tw:26px`;
      box.innerHTML = '<i class="rk-back"></i>';
      this.layer.appendChild(box);
      const dx = s.x - p.x, dy = s.y - p.y;
      box.animate([{ transform: "scale(.5)", opacity: 0.4 }, { transform: `translate(${dx * 0.5}px,${dy * 0.5 + 34}px) scale(1.25) rotate(14deg)`, opacity: 1, offset: 0.5 }, { transform: `translate(${dx}px,${dy}px) scale(.5) rotate(0)`, opacity: 0.2 }], { duration: 640, delay: k * 120, easing: "ease-in-out", fill: "both" }).onfinish = () => { box.remove(); rkSound("drop"); };
    }
  }
  banner(title: string, sub = "", kind = "", wait = 0) {
    const now = performance.now(), delay = Math.max(wait, this.bannerUntil - now);
    const ms = reduced() ? 1200 : kind === "ice" ? 1700 : 1350;
    this.bannerUntil = now + delay + ms * 0.9;
    this.after(delay, () => {
      const el = document.createElement("div"), b = document.createElement("b"), s = document.createElement("span");
      el.className = "rk-banner " + kind;
      b.textContent = title;
      s.textContent = sub;
      el.append(b, ...(sub ? [s] : []));
      const t = this.center(".rk-table-section");
      if (t) el.style.cssText = `left:${t.x}px;top:${t.y - t.h * 0.12}px`;
      this.layer.appendChild(el);
      this.after(ms, () => el.remove());
    });
  }
  /** 金光扫过刚确认的组合 */
  sweep(ids: string[], wait = 0) {
    if (reduced() || !ids.length) return;
    this.after(wait, () => {
      const melds = new Set<Element>();
      for (const id of ids) { const m = this.root.querySelector(`.rk-meld:has([data-tile="${id}"])`); if (m) melds.add(m); }
      [...melds].forEach((m, i) => {
        const shine = document.createElement("i");
        shine.className = "rk-shine";
        shine.style.animationDelay = i * 90 + "ms";
        m.appendChild(shine);
        this.after(900 + i * 90, () => shine.remove());
        const r = m.getBoundingClientRect(), o = this.origin();
        for (let k = 0; k < 10; k++) this.add({ k: "spark", x: r.left - o.left + Math.random() * r.width, y: r.top - o.top + Math.random() * r.height, vx: (Math.random() - 0.5) * 60, vy: -40 - Math.random() * 90, g: 60, r: 0, vr: 0, s: 3 + Math.random() * 5, t: -i * 90 - k * 30, life: 700, c: k % 3 ? "#ffd978" : "#fff6d8" });
      });
    });
  }
  /** 刚好凑成一组：一圈光 */
  ring(id: string) {
    const c = this.center(`.rk-meld:has([data-tile="${id}"])`);
    if (c && !reduced()) this.add({ k: "ring", x: c.x, y: c.y, vx: 0, vy: 0, g: 0, r: 0, vr: 0, s: Math.max(c.w, c.h) * 0.6, t: 0, life: 480, c: "#ffe08a" });
  }
  private dust(b: { x: number; y: number; w: number }) {
    for (let k = 0; k < 6; k++) { const a = Math.random() * 6.28; this.add({ k: "dust", x: b.x + b.w / 2 + Math.cos(a) * b.w * 0.5, y: b.y + b.w * 0.7 + Math.sin(a) * b.w * 0.7, vx: Math.cos(a) * 46, vy: Math.sin(a) * 40, g: -8, r: 0, vr: 0, s: 3 + Math.random() * 4, t: 0, life: 380, c: "#d8f0dc" }); }
  }
  /** 破冰：mine 时整张桌子结冰再炸开，别人破冰只碎他座位上的 */
  ice(sel: string, big: boolean, wait = 0) {
    this.after(wait, () => {
      rkSound("ice");
      const c = this.center(sel);
      if (!c || reduced()) return;
      const cx = c.x, cy = c.y, RX = (c.w / 2) * 1.05, RY = (c.h / 2) * 1.05, S = big ? 13 : 8, R = big ? 5 : 2;
      const at: Pt[][] = [];
      for (let r = 0; r <= R; r++) at.push(Array.from({ length: S }, (_, i) => {
        const a = ((i + (r % 2) * 0.5) / S) * 6.283 + (Math.random() - 0.5) * 0.25, f = (r / R) ** 1.25 * (r && r < R ? 0.9 + Math.random() * 0.2 : 1);
        const box = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));      // 外圈贴着矩形边
        return { x: cx + Math.cos(a) * box * RX * f, y: cy + Math.sin(a) * box * RY * f };
      }));
      for (let r = 0; r < R; r++) for (let i = 0; i < S; i++) {
        const j = (i + 1) % S;
        for (const tri of [[at[r][i], at[r + 1][i], at[r + 1][j]], [at[r][i], at[r][j], at[r + 1][j]]]) {
          const mx = (tri[0].x + tri[1].x + tri[2].x) / 3, my = (tri[0].y + tri[1].y + tri[2].y) / 3;
          const d = Math.hypot(mx - cx, my - cy) || 1, v = (big ? 260 : 130) + Math.random() * 260;
          this.add({ k: "ice", x: mx, y: my, vx: ((mx - cx) / d) * v, vy: ((my - cy) / d) * v - 160, g: 900, r: 0, vr: (Math.random() - 0.5) * 9, s: 1, t: 0, life: 1350, hold: 340 + d * 0.15, c: "", pts: tri.map((p) => ({ x: p.x - mx, y: p.y - my })) });
        }
      }
    });
  }
  /** 胜利：牌像雨一样落下来 */
  rain() {
    if (reduced()) return;
    const o = this.origin(), C = ["#c02d29", "#087092", "#965603", "#242120"];
    for (let i = 0; i < 46; i++) this.add({ k: "tile", x: Math.random() * o.width, y: -60, vx: (Math.random() - 0.5) * 70, vy: 120 + Math.random() * 160, g: 260, r: Math.random() * 6, vr: (Math.random() - 0.5) * 7, s: 22 + Math.random() * 18, t: -Math.random() * 1700, life: 2600, c: C[i % 4], n: String(1 + (i * 7) % 13) });
  }
  private add(b: Bit) {
    if (this.bits.length > 420) return;
    this.bits.push(b);
    if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(this.frame); }
  }
  private frame = (now: number) => {
    const o = this.origin(), d = Math.min(2, devicePixelRatio || 1), W = Math.round(o.width * d), H = Math.round(o.height * d), cv = this.canvas;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    const g = cv.getContext("2d");
    if (!g) { this.raf = 0; return; }
    const ms = Math.min(40, now - this.last), dt = ms / 1000;
    this.last = now;
    g.setTransform(d, 0, 0, d, 0, 0);
    g.clearRect(0, 0, o.width, o.height);
    this.bits = this.bits.filter((b) => (b.t += ms) < b.life);
    for (const b of this.bits) {
      if (b.t < 0) continue;
      const f = b.t / b.life;
      if (!b.hold || b.t > b.hold) { b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.vr * dt; }
      g.save();
      g.translate(b.x, b.y);
      if (b.k === "dust") { g.globalAlpha = 0.34 * (1 - f); g.fillStyle = b.c; g.beginPath(); g.arc(0, 0, b.s * (0.6 + f), 0, 6.283); g.fill(); }
      else if (b.k === "ring") { g.globalAlpha = (1 - f) * 0.85; g.strokeStyle = b.c; g.lineWidth = 3 * (1 - f) + 0.6; g.beginPath(); g.ellipse(0, 0, b.s * (0.5 + 0.6 * f), b.s * (0.3 + 0.36 * f), 0, 0, 6.283); g.stroke(); }
      else if (b.k === "spark") {
        g.globalAlpha = Math.min(1, (1 - f) * 2) * (0.6 + 0.4 * Math.sin(b.t / 50)); g.fillStyle = b.c; const L = b.s, n = L * 0.18;
        g.beginPath(); g.moveTo(0, -L); g.lineTo(n, -n); g.lineTo(L, 0); g.lineTo(n, n); g.lineTo(0, L); g.lineTo(-n, n); g.lineTo(-L, 0); g.lineTo(-n, -n); g.fill();
      } else if (b.k === "ice") {
        const inn = Math.min(1, b.t / 130), late = Math.max(0, (b.t - (b.hold ?? 0)) / (b.life - (b.hold ?? 0)));
        g.rotate(b.r); g.scale(1 - late * 0.35, (1 - late * 0.35) * (0.5 + 0.5 * Math.abs(Math.cos(b.r * 1.7))));
        const p = b.pts!; g.beginPath(); p.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y))); g.closePath();
        const gr = g.createLinearGradient(p[0].x, p[0].y, p[1].x, p[1].y); gr.addColorStop(0, "#f2fcff"); gr.addColorStop(1, "#8fd0ee");
        g.globalAlpha = (0.46 + (p[0].x > 0 ? 0.12 : 0)) * inn * (1 - late) ** 0.7; g.fillStyle = gr; g.fill();
        g.globalAlpha = 0.9 * inn * (1 - late); g.strokeStyle = "#ffffff"; g.lineWidth = 1.1; g.stroke();
      } else {
        g.rotate(b.r); g.scale(Math.cos(b.t / 260), 1); g.globalAlpha = f > 0.8 ? (1 - f) * 5 : 1; const w = b.s, h = w * 1.37;
        g.fillStyle = "#c9c1a6"; g.beginPath(); g.roundRect?.(-w / 2, -h / 2 + 2, w, h, w * 0.12); g.fill(); g.fillStyle = "#fbf6e6"; g.beginPath(); g.roundRect?.(-w / 2, -h / 2, w, h, w * 0.12); g.fill();
        g.fillStyle = b.c; g.font = `800 ${w * 0.7}px Arial, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(b.n!, 0, 0);
      }
      g.restore();
    }
    this.raf = this.bits.length ? requestAnimationFrame(this.frame) : 0;
  };
}
