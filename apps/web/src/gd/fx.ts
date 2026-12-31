/** 特效画布：鸡蛋飞过去、砸开、蛋壳乱飞，全部按牌桌坐标画。没东西可画时自己停下来 */
import { src } from "./Card.tsx";
type Bit = { x: number; y: number; vx: number; vy: number; r: number; vr: number; g: number; at: number; life: number; size: number; draw: (c: CanvasRenderingContext2D, b: Bit, t: number) => void };
const INK = "#1e1a18", RED = "#c8372d", GOLD = "#e9b23c", MILK = "#f6ebd3", GREEN = "#1f6b52", BLUE = "#24486e", PINK = "#efa6a0";
const pics = new Map<string, HTMLImageElement>();
const pic = (n: string) => { let i = pics.get(n); if (!i) { i = new Image(); i.src = src(n); pics.set(n, i); } return i; };
export const preload = () => ["egg", "duck", "splat", "splat2", "gold"].forEach(pic);
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches, rnd = (a: number, b: number) => a + Math.random() * (b - a);
const back = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
/** 图还没到就先用画笔画一枚，手机网慢也不会少了那一下 */
const drawn = (c: CanvasRenderingContext2D, n: string, s: number) => {
  c.lineJoin = "round"; c.strokeStyle = INK;
  if (n.startsWith("splat")) { const k = 11, p = (r: number) => { c.beginPath(); for (let i = 0; i <= k * 2; i++) { const a = i * Math.PI / k, q = r * (i % 2 ? .66 : .86 + .14 * Math.sin(i * 2.4)); if (i) c.quadraticCurveTo(Math.cos(a - Math.PI / k / 2) * q * 1.02, Math.sin(a - Math.PI / k / 2) * q * .86, Math.cos(a) * q, Math.sin(a) * q * .84); else c.moveTo(q, 0); } c.closePath(); }; p(s * .48); c.fillStyle = "#fffaf0"; c.fill(); c.lineWidth = Math.max(2, s * .02); c.stroke(); c.beginPath(); c.ellipse(s * .02, -s * .01, s * .19, s * .165, 0, 0, 6.283); c.fillStyle = n === "splat2" ? "#e8722b" : "#f4b32a"; c.fill(); c.stroke(); c.beginPath(); c.ellipse(-s * .05, -s * .07, s * .05, s * .028, -.5, 0, 6.283); c.fillStyle = "#fff2c8"; c.fill(); return; }
  c.beginPath(); c.moveTo(0, -s * .46); c.bezierCurveTo(s * .24, -s * .46, s * .37, -s * .08, s * .37, s * .1); c.bezierCurveTo(s * .37, s * .34, s * .2, s * .46, 0, s * .46); c.bezierCurveTo(-s * .2, s * .46, -s * .37, s * .34, -s * .37, s * .1); c.bezierCurveTo(-s * .37, -s * .08, -s * .24, -s * .46, 0, -s * .46); c.closePath(); c.fillStyle = n === "duck" ? "#bcd6cf" : n === "gold" ? GOLD : "#f3cfa6"; c.fill(); c.lineWidth = Math.max(2, s * .045); c.stroke(); c.beginPath(); c.ellipse(-s * .13, -s * .16, s * .07, s * .13, .5, 0, 6.283); c.fillStyle = "rgba(255,250,235,.75)"; c.fill();
};
const paint = (c: CanvasRenderingContext2D, n: string, x: number, y: number, s: number) => { const i = pic(n); if (i.complete && i.naturalWidth) c.drawImage(i, x - s / 2, y - s / 2, s, s); else { c.save(); c.translate(x, y); drawn(c, n, s); c.restore(); } };
export class Stage {
  private c: CanvasRenderingContext2D | null; private bits: Bit[] = []; private raf = 0; private w = 0; private h = 0; private timers = new Set<number>();
  constructor(private el: HTMLCanvasElement, private box: HTMLElement) { this.c = el.getContext("2d"); preload(); }
  size(w: number, h: number) { const d = Math.min(2, devicePixelRatio || 1); this.w = w; this.h = h; this.el.width = Math.round(w * d); this.el.height = Math.round(h * d); this.c?.setTransform(d, 0, 0, d, 0, 0); }
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; this.timers.forEach(clearTimeout); this.timers.clear(); this.bits = []; this.c?.clearRect(0, 0, this.w, this.h); }
  private later(ms: number, f: () => void) { const t = window.setTimeout(() => { this.timers.delete(t); f(); }, ms); this.timers.add(t); }
  private add(b: Partial<Bit> & Pick<Bit, "x" | "y" | "draw" | "life">, wait = 0) { this.bits.push({ vx: 0, vy: 0, r: 0, vr: 0, g: 0, size: 10, at: performance.now() + wait, ...b }); if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(this.step); } }
  private last = 0;
  private step = (now: number) => {
    const c = this.c; if (!c) return; const dt = Math.min(.04, (now - this.last) / 1000); this.last = now; c.clearRect(0, 0, this.w, this.h);
    this.bits = this.bits.filter(b => now < b.at + b.life);
    for (const b of this.bits) { if (now < b.at) continue; const t = (now - b.at) / b.life; b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.vr * dt; c.save(); c.translate(b.x, b.y); c.rotate(b.r); b.draw(c, b, t); c.restore(); }
    this.raf = this.bits.length ? requestAnimationFrame(this.step) : 0; if (!this.raf) c.clearRect(0, 0, this.w, this.h);
  };
  /** 牌桌一震 */
  shake(px: number, ms = 360) { if (calm()) return; const k: Keyframe[] = []; for (let i = 0; i <= 9; i++) { const f = (1 - i / 9) * px; k.push({ transform: `translate(${(i % 2 ? 1 : -1) * f * rnd(.5, 1)}px, ${(i % 3 - 1) * f * .8}px)` }); } k.push({ transform: "none" }); this.box.animate(k, { duration: ms, easing: "linear" }); }
  private image(n: string, x: number, y: number, size: number, life: number, wait: number, pose: (t: number) => { s: number; a?: number; r?: number }) { this.add({ x, y, life, size, draw: (c, b, t) => { const p = pose(t); c.rotate(p.r ?? 0); c.globalAlpha = p.a ?? 1; const s = b.size * p.s; paint(c, n, 0, 0, s); } }, wait); }
  /** 碎蛋壳 */
  private shells(x: number, y: number, n: number, power: number, tint: string) { for (let i = 0; i < n; i++) { const a = rnd(0, 6.283), v = power * rnd(.35, 1), pts = Array.from({ length: 5 }, (_, k) => [Math.cos(k * 1.257 + rnd(-.3, .3)) * rnd(.55, 1), Math.sin(k * 1.257) * rnd(.45, 1)]); this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * .35, g: power * 2.1, r: a, vr: rnd(-12, 12), life: rnd(560, 1000), size: rnd(4, 11) * Math.max(1, power / 480), draw: (c, b, t) => { c.beginPath(); pts.forEach(([px, py], k) => c[k ? "lineTo" : "moveTo"](px * b.size, py * b.size)); c.closePath(); c.globalAlpha = t > .75 ? (1 - t) * 4 : 1; c.fillStyle = tint; c.fill(); c.lineWidth = 1.6; c.strokeStyle = INK; c.stroke(); } }); } }
  private drops(x: number, y: number, n: number, power: number, tints: string[]) { for (let i = 0; i < n; i++) { const a = rnd(0, 6.283), v = power * rnd(.3, 1.1), col = tints[i % tints.length]; this.add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * .2, g: power * 1.7, life: rnd(420, 820), size: rnd(3, 8) * Math.max(1, power / 520), draw: (c, b, t) => { const q = Math.atan2(b.vy, b.vx); c.rotate(q); c.beginPath(); c.ellipse(0, 0, b.size * 1.5 * (1 - t * .5), b.size * .8 * (1 - t * .5), 0, 0, 6.283); c.fillStyle = col; c.fill(); c.lineWidth = 1.3; c.strokeStyle = INK; c.stroke(); } }); } }
  /** 刻版年画那种放射线，从中心往外冲一下 */
  private rays(x: number, y: number, r: number, n: number, tints: string[], wait = 0, life = 460) { const a0 = rnd(0, 6); this.add({ x, y, life, draw: (c, _b, t) => { const o = r * (.3 + .9 * (1 - (1 - t) ** 3)), i = r * (.16 + 1.04 * t ** 1.6); if (i >= o) return; for (let k = 0; k < n; k++) { const a = a0 + k * 6.283 / n, w = 2.4 / n * (1 - t * .6); c.beginPath(); c.moveTo(Math.cos(a - w) * i, Math.sin(a - w) * i); c.lineTo(Math.cos(a) * o * (k % 2 ? 1 : .78), Math.sin(a) * o * (k % 2 ? 1 : .78)); c.lineTo(Math.cos(a + w) * i, Math.sin(a + w) * i); c.closePath(); c.fillStyle = tints[k % tints.length]; c.fill(); } } }, wait); }
  private ring(x: number, y: number, r: number, col: string, wait = 0, life = 380) { this.add({ x, y, life, draw: (c, _b, t) => { const q = 1 - (1 - t) ** 3; c.beginPath(); c.ellipse(0, 0, r * q, r * q * .72, 0, 0, 6.283); c.lineWidth = Math.max(.5, 12 * (1 - t)); c.strokeStyle = col; c.globalAlpha = 1 - t * .6; c.stroke(); } }, wait); }
  /** 从 from 掼一枚蛋到 to */
  private lob(kind: "egg" | "duck" | "gold", from: { x: number; y: number }, to: { x: number; y: number }, size: number, wait: number, land: () => void, ms = 360, hold = 1250) {
    const spin = rnd(1.6, 2.6) * (Math.random() < .5 ? -1 : 1) * Math.PI;
    this.add({ x: 0, y: 0, life: ms, size, draw: (c, b, t) => { const e = t * t * (1.6 - .6 * t), x = from.x + (to.x - from.x) * t, y = from.y + (to.y - from.y) * e - Math.sin(t * Math.PI) * Math.min(this.h * .3, 190), s = b.size * (.7 + Math.sin(Math.min(1, t * 1.15) * Math.PI) * .75 + .1); c.save(); c.globalAlpha = .28; c.fillStyle = INK; c.beginPath(); c.ellipse(x, from.y + (to.y - from.y) * t + s * .3, s * .34, s * .16, 0, 0, 6.283); c.fill(); c.restore(); c.translate(x, y); c.rotate(spin * t); paint(c, kind, 0, 0, s); } }, wait);
    this.later(wait + ms, () => { const deck = kind === "duck" ? "splat2" : "splat", tint = kind === "duck" ? "#bcd6cf" : kind === "gold" ? GOLD : MILK, turn = rnd(-.5, .5); land(); this.image(deck, to.x, to.y, size * (kind === "gold" ? 3 : 2.3), hold, 0, t => ({ s: t < .14 ? .3 + .7 * back(t / .14) : 1, a: t > .8 ? (1 - t) * 5 : 1, r: turn })); this.shells(to.x, to.y, kind === "gold" ? 30 : 13, size * (kind === "gold" ? 7 : 6), tint); this.drops(to.x, to.y, 12, size * 5.4, ["#f4b32a", "#fff6df"]); });
  }
  /** 牌拍到桌上扬起一点灰 */
  puff(x: number, y: number, w: number) { if (calm()) return; for (let i = 0; i < 7; i++) this.add({ x: x + rnd(-w / 2, w / 2), y: y + rnd(8, 20), vx: rnd(-46, 46), vy: rnd(-22, 4), life: rnd(240, 420), size: rnd(4, 9), draw: (c, b, t) => { c.beginPath(); c.arc(0, 0, b.size * (.5 + t), 0, 6.283); c.globalAlpha = .3 * (1 - t); c.fillStyle = MILK; c.fill(); } }); }
  /** 顺子、连对：一条墨线从左扫到右 */
  sweep(x: number, y: number, w: number, col = GOLD) { if (calm()) return; this.add({ x: x - w / 2 - 20, y, life: 420, draw: (c, _b, t) => { const a = (w + 40) * Math.max(0, t * 1.5 - .5), b = (w + 40) * Math.min(1, t * 1.5); c.beginPath(); c.moveTo(a, 5); c.quadraticCurveTo((a + b) / 2, -9, b, 0); c.quadraticCurveTo((a + b) / 2, 7, a, 5); c.fillStyle = col; c.fill(); } }); }
  /** 炸弹。force 就是牌力：4、5、5.5 同花顺、6 以上、100 天王炸 */
  bomb(force: number, from: { x: number; y: number }, to: { x: number; y: number }, u: number) {
    if (calm()) return; const s = u * 1.35;
    if (force >= 10.5) { const m = { x: this.w / 2, y: this.h * .42 }; this.lob("gold", { x: m.x, y: -this.h * .3 }, m, s * 2.1, 620, () => { this.shake(22, 760); this.rays(m.x, m.y, Math.hypot(this.w, this.h) * .72, 26, [RED, GOLD, MILK], 0, 900); this.ring(m.x, m.y, this.w * .5, MILK, 40, 620); this.crack(m.x, m.y); for (let i = 0; i < 6; i++) { const a = i * 1.047; this.later(160 + i * 55, () => { this.drops(m.x + Math.cos(a) * this.w * .2, m.y + Math.sin(a) * this.h * .2, 7, u * 5, [GOLD, RED, MILK]); }); } }, 400, 1500); return; }
    if (force === 5.5) { for (let i = 0; i < 5; i++) { const p = { x: to.x + (i - 2) * u * 1.05, y: to.y + (i % 2 ? -1 : 1) * u * .16 }; this.lob(i % 2 ? "duck" : "egg", from, p, s * .82, i * 120, () => { this.shake(5 + i * 2, 240); this.ring(p.x, p.y, u * 1.3, [RED, GOLD, GREEN, BLUE, PINK][i]); if (i === 4) this.rays(to.x, to.y, u * 5.4, 20, [RED, GOLD, GREEN, MILK], 0, 620); }, 320, 1300 - i * 90); } return; }
    const n = force >= 8 ? 3 : force >= 5 ? 2 : 1, kind = force >= 6 ? "duck" : "egg";
    for (let i = 0; i < n; i++) { const p = { x: to.x + (n === 1 ? 0 : (i - (n - 1) / 2) * u * 1.7), y: to.y + (i % 2 ? -.2 : .1) * u }; this.lob(kind, from, p, s * (force >= 6 ? 1.25 : 1), i * 140, () => { this.shake(7 + force * 1.1, 380); this.rays(p.x, p.y, u * (2.2 + force * .24), 14, force >= 6 ? [RED, GOLD, MILK] : [GOLD, MILK]); this.ring(p.x, p.y, u * 2.2, MILK, 30); }); }
  }
  /** 桌子裂了 */
  private crack(x: number, y: number) { const lines = Array.from({ length: 9 }, (_, k) => { const a = k * .698 + rnd(-.2, .2), p: number[][] = [[0, 0]]; let q = a; for (let i = 1; i < 7; i++) { q += rnd(-.42, .42); const l = p.at(-1)!; p.push([l[0] + Math.cos(q) * this.w * .075, l[1] + Math.sin(q) * this.w * .062]); } return p; }); this.add({ x, y, life: 1500, draw: (c, _b, t) => { const n = Math.min(6, t * 40); c.globalAlpha = t > .75 ? (1 - t) * 4 : 1; c.lineJoin = "round"; for (const p of lines) { c.beginPath(); c.moveTo(0, 0); for (let i = 1; i <= n; i++) c.lineTo(p[i][0], p[i][1]); c.lineWidth = 5; c.strokeStyle = INK; c.stroke(); c.lineWidth = 1.4; c.strokeStyle = "#6fae92"; c.stroke(); } } }); }
  /** 赢了：红纸屑 */
  confetti(n = 90) { if (calm()) return; for (let i = 0; i < n; i++) { const col = [RED, GOLD, MILK, PINK, GREEN][i % 5]; this.add({ x: rnd(0, this.w), y: rnd(-this.h * .5, -10), vx: rnd(-30, 30), vy: rnd(90, 200), g: 40, r: rnd(0, 6), vr: rnd(-6, 6), life: rnd(2200, 3800), size: rnd(5, 10), draw: (c, b, t) => { c.scale(1, Math.abs(Math.cos(t * 14 + b.size))); c.fillStyle = col; c.fillRect(-b.size / 2, -b.size, b.size, b.size * 1.7); } }, rnd(0, 500)); } }
}
