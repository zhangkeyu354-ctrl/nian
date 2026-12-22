/**
 * 忍者之夜演出：剪纸灯箱风格。纸牌飞行、灯光、刀光、剪影对半裁开都在这里。
 * 只读取画面上已经公开（或只发给本人）的内容；减少动态时由 director 整段跳过。
 */
import { CARDS, cardName, type House } from "../../../../packages/night-ninja/src/index.ts";

export const calm = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
export const artOf = (card: number) => `/assets/night-ninja/${CARDS[card].trick ?? CARDS[card].kind}.webp`;
/** 每个场景的主色：整张桌子的灯光跟着它变 */
export const LIGHT: Record<string, string> = { spy: "#e6a722", mystic: "#ee7a1e", trickster: "#dd3324", blind: "#a65be0", shinobi: "#4a58f2", dusk: "#6a59c9", lotus: "#3f93dd", crane: "#dc3a35", ronin: "#8f4fc4", gold: "#d9b867" };

type Pt = { x: number; y: number };
export type Box = Pt & { w: number; h: number };
const EASE = "cubic-bezier(.22,.8,.26,1)";
const el = (cls: string, html = "") => { const d = document.createElement("div"); d.className = cls; d.innerHTML = html; return d; };
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const frontHtml = (id: number) => `<div class="nn-fly-face front"><img src="${artOf(id)}" alt=""><b>${cardName(id)}</b>${CARDS[id].n ? `<i class="k-${CARDS[id].kind}">${CARDS[id].n}</i>` : ""}</div>`;
const houseHtml = (h: House) => `<div class="nn-fly-face front"><img src="/assets/night-ninja/${h.side}.webp" alt=""><b>${h.side === "lotus" ? "莲花" : h.side === "crane" ? "仙鹤" : "浪人"}</b>${h.rank > 0 ? `<i class="h-${h.side}">${h.rank}</i>` : ""}</div>`;
const backHtml = (house = false) => `<div class="nn-fly-face back"><img src="/assets/night-ninja/${house ? "house-back" : "back"}.webp" alt=""></div>`;
export const STAR = `<svg viewBox="0 0 40 40"><path d="M20 1 L24.5 15.5 L39 20 L24.5 24.5 L20 39 L15.5 24.5 L1 20 L15.5 15.5 Z" fill="#d9dde6" stroke="#fff" stroke-width=".8"/><path d="M20 1 L20 20 L39 20 L24.5 24.5 L20 39 L20 20 L1 20 L15.5 15.5 Z" fill="#8f96a6"/><circle cx="20" cy="20" r="4" fill="#17121c"/></svg>`;

type Item = { t: number; dur: number; draw: (g: CanvasRenderingContext2D, f: number, t: number) => void };

export class Stagehand {
  rate = 1;
  dead = false;
  private items: Item[] = [];
  private raf = 0;
  private last = 0;
  constructor(readonly root: HTMLElement, readonly layer: HTMLElement, readonly canvas: HTMLCanvasElement) {}
  destroy() { this.dead = true; cancelAnimationFrame(this.raf); this.layer.replaceChildren(); }
  wait(ms: number) { return new Promise<void>((r) => setTimeout(r, ms * this.rate)); }

  /* ---------- 位置 ---------- */
  box(node: Element | null | undefined): Box | null {
    if (!node) return null;
    const f = this.root.getBoundingClientRect(), a = node.getBoundingClientRect();
    if (!a.width) return null;
    return { x: a.left + a.width / 2 - f.left, y: a.top + a.height / 2 - f.top, w: a.width, h: a.height };
  }
  seatEl(i: number) { return this.root.querySelector<HTMLElement>(`[data-seat="${i}"]`); }
  seat(i: number): Box { return this.box(this.seatEl(i)) ?? this.center(); }
  center(): Box { return this.box(this.root.querySelector("[data-arena]")) ?? { x: this.root.clientWidth / 2, y: this.root.clientHeight / 2, w: 100, h: 100 }; }
  card(id: number, seat: number): Box { return this.box(this.root.querySelector(`[data-table-card="${seat}:${id}"]`)) ?? { ...this.center(), w: 80, h: 108 }; }
  tray(): Box { return this.box(this.root.querySelector("[data-tray]")) ?? this.center(); }

  /* ---------- 画布 ---------- */
  private add(dur: number, draw: Item["draw"]) {
    this.items.push({ t: 0, dur: dur * this.rate, draw });
    if (this.raf || this.dead) return;
    const d = Math.min(2, devicePixelRatio || 1), w = this.root.clientWidth, h = this.root.clientHeight;
    if (this.canvas.width !== Math.round(w * d) || this.canvas.height !== Math.round(h * d)) { this.canvas.width = Math.round(w * d); this.canvas.height = Math.round(h * d); }
    this.canvas.getContext("2d")?.setTransform(d, 0, 0, d, 0, 0);
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
  }
  private frame = (now: number) => {
    const g = this.canvas.getContext("2d");
    if (!g || this.dead) return;
    const dt = Math.min(40, now - this.last); this.last = now;
    g.clearRect(0, 0, this.root.clientWidth, this.root.clientHeight);
    this.items = this.items.filter((i) => (i.t += dt) < i.dur);
    for (const i of this.items) { g.save(); i.draw(g, i.t / i.dur, i.t / 1000); g.restore(); }
    this.raf = this.items.length ? requestAnimationFrame(this.frame) : 0;
  };
  /** 碎纸：从一点向外飞散、翻转、落下 */
  shreds(at: Pt, colors: string[], n = 26, power = 260, kind: "paper" | "petal" | "ember" = "paper") {
    const ps = Array.from({ length: n }, (_, i) => {
      const a = Math.random() * Math.PI * 2, v = power * (0.3 + Math.random() * 0.9);
      return { vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * 0.35, s: 4 + Math.random() * 8, r: Math.random() * 6, vr: (Math.random() - 0.5) * 12, c: colors[i % colors.length], j: Math.random() };
    });
    const g0 = kind === "ember" ? -60 : kind === "petal" ? 130 : 520;
    this.add(kind === "petal" ? 1700 : 1050, (g, f, t) => {
      g.globalAlpha = f > 0.6 ? (1 - f) / 0.4 : 1;
      for (const p of ps) {
        const k = (1 - Math.exp(-2.6 * t)) / 2.6;
        g.save(); g.translate(at.x + p.vx * k + (kind === "petal" ? Math.sin(t * 3 + p.j * 6) * 12 : 0), at.y + p.vy * k + g0 * t * t * 0.5);
        g.rotate(p.r + p.vr * t); g.fillStyle = p.c;
        if (kind === "ember") { g.beginPath(); g.arc(0, 0, p.s * 0.3 * (1 - f), 0, 7); g.fill(); }
        else if (kind === "petal") { g.scale(1, 0.4 + 0.5 * Math.abs(Math.cos(t * 4 + p.j * 6))); g.beginPath(); g.ellipse(0, 0, p.s * 0.8, p.s * 0.42, 0, 0, 7); g.fill(); }
        else { g.scale(1, Math.cos(t * 9 + p.j * 6)); g.beginPath(); g.moveTo(-p.s, -p.s * 0.3); g.lineTo(p.s * 0.7, -p.s * 0.6); g.lineTo(p.s, p.s * 0.5); g.lineTo(-p.s * 0.6, p.s * 0.6); g.fill(); }
        g.restore();
      }
    });
  }
  ring(at: Pt, r: number, color: string, dur = 620, width = 5) {
    this.add(dur, (g, f) => { const e = 1 - (1 - f) ** 3; g.globalAlpha = (1 - f) ** 1.3; g.strokeStyle = color; g.lineWidth = width * (1 - f) + 0.5; g.beginPath(); g.arc(at.x, at.y, r * (0.25 + e), 0, 7); g.stroke(); });
  }
  /** 灯笼光：从牌射向座位的一束暖光 */
  beam(from: Pt, to: Box, color: string, dur = 900) {
    const a = Math.atan2(to.y - from.y, to.x - from.x), len = Math.hypot(to.x - from.x, to.y - from.y), spread = Math.min(46, to.w * 0.42);
    this.add(dur, (g, f) => {
      const grow = Math.min(1, f / 0.28), k = 1 - (1 - grow) ** 3, fade = f > 0.7 ? (1 - f) / 0.3 : 1;
      g.globalCompositeOperation = "lighter"; g.translate(from.x, from.y); g.rotate(a);
      const L = len * k, w = spread * k, gr = g.createLinearGradient(0, 0, L || 1, 0);
      gr.addColorStop(0, color + "00"); gr.addColorStop(0.25, color + "55"); gr.addColorStop(1, color + "99");
      g.globalAlpha = fade; g.fillStyle = gr;
      g.beginPath(); g.moveTo(0, -3); g.lineTo(L, -w); g.quadraticCurveTo(L + w * 0.7, 0, L, w); g.lineTo(0, 3); g.fill();
      if (k > 0.95) { const h = g.createRadialGradient(len, 0, 0, len, 0, spread * 1.7); h.addColorStop(0, "#fff3cf88"); h.addColorStop(1, color + "00"); g.fillStyle = h; g.beginPath(); g.arc(len, 0, spread * 1.7, 0, 7); g.fill(); }
    });
  }
  /** 瞄准：红线拉过去，准圈收紧 */
  aimAt(from: Pt, to: Box, dur = 950) {
    const r = Math.max(30, to.h * 0.62);
    this.add(dur, (g, f) => {
      const k = Math.min(1, f / 0.35), e = 1 - (1 - k) ** 3, fade = f > 0.88 ? (1 - f) / 0.12 : 1;
      g.globalAlpha = fade; g.strokeStyle = "#ff3b45"; g.lineWidth = 1.6; g.shadowColor = "#ff3b45"; g.shadowBlur = 10;
      g.beginPath(); g.moveTo(from.x, from.y); g.lineTo(from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e); g.stroke();
      if (k >= 1) {
        const q = Math.min(1, (f - 0.35) / 0.35), R = r * (2.4 - 1.4 * (1 - (1 - q) ** 3));
        g.translate(to.x, to.y); g.rotate((1 - q) * 1.6); g.lineWidth = 2.4;
        for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(0, 0, R, i * Math.PI / 2 + 0.25, (i + 1) * Math.PI / 2 - 0.25); g.stroke(); }
      }
    });
  }
  /** 一刀：两头尖、中间宽的弧光 */
  blade(at: Pt, len: number, angle: number, color = "#ff3b45", dur = 420) {
    this.add(dur, (g, f) => {
      const head = Math.min(1, f / 0.3), tail = Math.max(0, (f - 0.25) / 0.75), a = -len + 2 * len * tail ** 0.8, b = -len + 2 * len * head;
      g.translate(at.x, at.y); g.rotate(angle); g.globalCompositeOperation = "lighter";
      for (const [w, c, o] of [[26, color, 0.35], [13, color, 0.8], [6, "#ffffff", 1]] as const) {
        const W = w * (1 - f * 0.7); g.globalAlpha = o * (1 - f ** 3); g.fillStyle = c;
        g.beginPath(); g.moveTo(a, 0); g.quadraticCurveTo((a + b) / 2, -W, b, 0); g.quadraticCurveTo((a + b) / 2, -W * 0.15, a, 0); g.fill();
      }
    });
  }

  /* ---------- 纸牌飞行 ---------- */
  private put(node: HTMLElement) { this.layer.append(node); return node; }
  /** 一张牌从 from 飞到 to；flip 时途中翻面 */
  async fly(html: { front?: string; back: string }, from: Box, to: Box, o: { dur?: number; delay?: number; flip?: boolean; arc?: number; spin?: number; w0?: number; fade?: boolean } = {}) {
    const dur = (o.dur ?? 460) * this.rate, w = to.w, h = to.h, s0 = (o.w0 ?? 34) / w;
    const n = this.put(el("nn-fly", `<div class="nn-fly-in">${html.back}${html.front ?? ""}</div>`));
    n.style.width = w + "px"; n.style.height = h + "px"; n.style.left = to.x - w / 2 + "px"; n.style.top = to.y - h / 2 + "px";
    const dx = from.x - to.x, dy = from.y - to.y, arc = o.arc ?? 40;
    const opt = { duration: dur, delay: (o.delay ?? 0) * this.rate, fill: "both" as const };
    const inner = n.firstElementChild as HTMLElement;
    if (html.front) inner.animate(o.flip === false ? [{ transform: "rotateY(180deg)" }, { transform: "rotateY(180deg)" }] : [{ transform: "rotateY(0)" }, { transform: "rotateY(0)", offset: 0.35 }, { transform: "rotateY(180deg)" }], { ...opt, easing: "ease-in-out" });
    const a = n.animate([
      { transform: `translate(${dx}px,${dy}px) scale(${s0}) rotate(${o.spin ?? -14}deg)`, opacity: 0.2 },
      { transform: `translate(${dx * 0.42}px,${dy * 0.42 - arc}px) scale(${s0 + (1.1 - s0) * 0.75}) rotate(${(o.spin ?? -14) * 0.4}deg)`, opacity: 1, offset: 0.45 },
      { transform: "none", opacity: o.fade ? 0 : 1 },
    ], { ...opt, easing: EASE });
    await a.finished.catch(() => {});
    n.remove();
  }
  flyCard(id: number, from: Box, to: Box, o = {}) { return this.fly({ back: backHtml(), front: frontHtml(id) }, from, to, o); }
  flyBack(from: Box, to: Box, o: Parameters<Stagehand["fly"]>[3] = {}) { return this.fly({ back: backHtml() }, from, to, o); }
  /** 流派牌在座位上弹起、翻开、停一下，再缩回座位 */
  async revealHouse(seat: number, house: House, hold = 620) {
    const s = this.seat(seat), w = 104, h = 132, W = this.root.clientWidth;
    const x = Math.max(w / 2 + 8, Math.min(W - w / 2 - 8, s.x)), y = Math.max(h / 2 + 8, s.y + 20);
    const n = this.put(el("nn-fly glow", `<div class="nn-fly-in">${backHtml(true)}${houseHtml(house)}</div>`));
    n.style.cssText = `width:${w}px;height:${h}px;left:${x - w / 2}px;top:${y - h / 2}px;--glow:${LIGHT[house.side]}`;
    const total = (520 + hold + 260) * this.rate, a1 = 520 * this.rate / total, a2 = (520 + hold) * this.rate / total;
    (n.firstElementChild as HTMLElement).animate([{ transform: "rotateY(0)" }, { transform: "rotateY(0)", offset: a1 * 0.4 }, { transform: "rotateY(180deg)", offset: a1 }, { transform: "rotateY(180deg)" }], { duration: total, fill: "both", easing: "ease-in-out" });
    const small = `translate(${s.x - x}px,${s.y - y}px) scale(.3)`;
    const a = n.animate([{ transform: small, opacity: 0 }, { transform: "scale(1.06)", opacity: 1, offset: a1 * 0.6 }, { transform: "none", opacity: 1, offset: a2 }, { transform: small, opacity: 0 }], { duration: total, fill: "both", easing: EASE });
    await a.finished.catch(() => {});
    n.remove();
  }
  async star(from: Pt, to: Pt, o: { size?: number; dur?: number; delay?: number } = {}) {
    const z = o.size ?? 34, n = this.put(el("nn-fly-star", STAR));
    n.style.cssText = `width:${z}px;height:${z}px;left:${to.x - z / 2}px;top:${to.y - z / 2}px`;
    const dx = from.x - to.x, dy = from.y - to.y;
    const a = n.animate([
      { transform: `translate(${dx}px,${dy}px) rotate(0) scale(.5)`, opacity: 0 },
      { transform: `translate(${dx * 0.9}px,${dy * 0.9 - 14}px) rotate(200deg) scale(1.35)`, opacity: 1, offset: 0.2 },
      { transform: `translate(${dx * 0.3}px,${dy * 0.3 - 46}px) rotate(900deg) scale(1.2)`, opacity: 1, offset: 0.7 },
      { transform: "rotate(1260deg) scale(.7)", opacity: 1 },
    ], { duration: (o.dur ?? 720) * this.rate, delay: (o.delay ?? 0) * this.rate, fill: "both", easing: "cubic-bezier(.4,.1,.5,1)" });
    await a.finished.catch(() => {});
    n.remove();
    this.ring(to, 26, "#f1d58c", 420, 3);
  }
  /** 座位上浮出一枚小签 */
  tag(seat: number, text: string, tone: "gold" | "red" | "dim" = "gold") {
    const s = this.seat(seat), n = this.put(el("nn-tag " + tone, esc(text)));
    n.style.left = s.x + "px"; n.style.top = s.y + "px";
    n.animate([{ transform: "translate(-50%,-20%) scale(.7)", opacity: 0 }, { transform: "translate(-50%,-50%)", opacity: 1, offset: 0.16 }, { transform: "translate(-50%,-50%)", opacity: 1, offset: 0.78 }, { transform: "translate(-50%,-110%)", opacity: 0 }], { duration: 1250 * this.rate, fill: "both", easing: "ease-out" }).finished.catch(() => {}).then(() => n.remove());
  }

  /* ---------- 大场面 ---------- */
  /** 换场：层层剪纸圆从月亮位置推开，露出下一幕 */
  async scene(art: string, colors: string[], title: string, sub: string) {
    const arena = this.root.querySelector<HTMLElement>("[data-arena]");
    if (!arena) return;
    const size = Math.hypot(arena.clientWidth, arena.clientHeight) * 1.25;
    const n = el("nn-curtain", colors.map((c, i) => `<i style="background:${c};width:${size}px;height:${size}px;margin:${-size / 2}px;animation-delay:${i * 110 * this.rate}ms;animation-duration:${760 * this.rate}ms"></i>`).join("") + `<div class="nn-curtain-art" style="animation-delay:${colors.length * 110 * this.rate}ms;animation-duration:${680 * this.rate}ms"><img src="${art}" alt=""></div><div class="nn-curtain-title" style="animation-duration:${1450 * this.rate}ms"><b>${esc(title)}</b><small>${esc(sub)}</small></div>`);
    arena.append(n);
    await this.wait(1450);
    return () => n.remove();
  }
  /** 刺客亮相：斜带横切画面 */
  async cutIn(card: number, by: string, target: string) {
    const n = this.put(el("nn-cutin k-" + CARDS[card].kind, `<div><img src="${artOf(card)}" alt=""><p><b>${cardName(card)}</b><span>${esc(by)} <em>→</em> ${esc(target)}</span></p></div>`));
    const band = n.firstElementChild as HTMLElement;
    n.animate([{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.86 }, { opacity: 0 }], { duration: 860 * this.rate, fill: "both" });
    band.animate([{ transform: "translateX(-110%) skewY(-7deg)" }, { transform: "translateX(0) skewY(-7deg)", offset: 0.24, easing: "linear" }, { transform: "translateX(2.5%) skewY(-7deg)", offset: 0.78, easing: "cubic-bezier(.7,0,1,.6)" }, { transform: "translateX(115%) skewY(-7deg)" }], { duration: 860 * this.rate, fill: "both", easing: "cubic-bezier(.1,.85,.2,1)" });
    await this.wait(820);
    n.remove();
  }
  shake(px = 6) {
    this.root.animate([{ transform: "none" }, { transform: `translate(${-px}px,${px * 0.5}px)` }, { transform: `translate(${px * 0.8}px,${-px * 0.4}px)` }, { transform: `translate(${-px * 0.4}px,${px * 0.2}px)` }, { transform: "none" }], { duration: 300, easing: "ease-out" });
  }
  /** 座位像剪纸一样被斜着裁成两半，滑开、落下。返回时已经可以显示阵亡后的座位。 */
  splitSeat(seat: number) {
    const src = this.seatEl(seat), b = this.box(src);
    if (!src || !b) return;
    for (const top of [true, false]) {
      const c = src.cloneNode(true) as HTMLElement;
      c.removeAttribute("data-seat"); c.removeAttribute("data-testid"); c.setAttribute("aria-hidden", "true"); c.tabIndex = -1;
      c.classList.add("nn-half");
      c.style.cssText = `left:${b.x - b.w / 2}px;top:${b.y - b.h / 2}px;width:${b.w}px;height:${b.h}px;clip-path:${top ? "polygon(0 0,100% 0,100% 22%,0 78%)" : "polygon(100% 22%,100% 100%,0 100%,0 78%)"}`;
      this.put(c);
      c.animate(top
        ? [{ transform: "none" }, { transform: "translate(7px,-5px) rotate(1deg)", offset: 0.25 }, { transform: "translate(26px,46px) rotate(11deg)", opacity: 0 }]
        : [{ transform: "none" }, { transform: "translate(-7px,5px) rotate(-1deg)", offset: 0.25 }, { transform: "translate(-20px,92px) rotate(-15deg)", opacity: 0 }],
      { duration: 820 * this.rate, fill: "both", easing: "cubic-bezier(.45,0,.8,.5)" }).finished.catch(() => {}).then(() => c.remove());
    }
  }
  /** 全屏大字（自己中刀、反杀） */
  banner(text: string, sub: string, tone: "red" | "gold" | "blue", ms = 1300) {
    const n = this.put(el("nn-shout " + tone, `<b>${esc(text)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}`));
    n.style.animationDuration = ms * this.rate + "ms";
    setTimeout(() => n.remove(), ms * this.rate);
  }
}
