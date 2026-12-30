import { LAND, pips, topo, YIELD, type Board, type Port, type Topo } from "../../../../packages/catan/src/board.ts";
import type { Build, News } from "../../../../packages/catan/src/engine.ts";
import { spanOf } from "../../../../packages/catan/src/protocol.ts";
import { cue as sound } from "./sfx.ts";
import { Water } from "./water.ts";
/** 岛的舞台。地块、棋子是渲染好的图，从远到近一张张叠；镜头能拖能缩放；所有演出都在这里。 */
export const COLORS = ["red", "blue", "orange", "white", "green", "purple"] as const;
export const TINT = ["#c22a1e", "#2468c4", "#e87a12", "#efe6d2", "#2f8f3f", "#7f45b8"];
const EL = .788, UP = .6157, S3 = Math.sqrt(3) / 2, TOP = .13, V = "?v=1", BASE = "/assets/ct/";
/** 每张图画的是多大一块（地面单位）、中心抬高多少，和出图脚本对得上 */
const BOX = { tile: [2, 2.2, .3], settlement: [.72, .72, .13], city: [1, .98, .27], road: [.92, .82, .03], robber: [.76, .84, .22], token: [.7, .62, 0], pier: [2, 2, 0], sail: [1, 1, .56], icon: [.6, .6, .1] } as const;
type Kind = keyof typeof BOX;
const KIND = { W: "forest", H: "hills", P: "pasture", F: "fields", M: "mountain", D: "desert" } as const;
const ICON = ["wood", "brick", "wool", "wheat", "ore"];
const cache = new Map<string, HTMLImageElement>(); let loading: Promise<void> | null = null;
export const url = (k: string) => BASE + k + ".webp" + V;
function names() { const out = Object.values(KIND).flatMap(k => (k === "desert" ? [0] : [0, 1, 2]).map(i => k + "-" + i)); for (const c of COLORS) out.push("settlement-" + c, "city-" + c, "road0-" + c, "road1-" + c, "road2-" + c); return [...out, ...ICON, "dev-back", "dev-knight", "dev-roads", "dev-plenty", "dev-mono", "dev-vp", "robber", "sails", "boat0", "boat1", "diea", "dieb", ...[2, 3, 4, 5, 6, 8, 9, 10, 11, 12].map(n => "token-" + n), ...[0, 1, 2, 3, 4, 5].map(k => "pier" + k)]; }
/** 开局前把图下载好；on 报进度 */
export function load(on?: (n: number) => void) {
  const all = names(); let done = 0; loading ??= Promise.all(all.map(k => new Promise<void>(ok => { const m = new Image(); m.decoding = "async"; const end = () => { done++; on?.(done / all.length); ok(); }; m.onload = () => { cache.set(k, m); void (m.decode?.() ?? Promise.resolve()).then(end, end); }; m.onerror = () => { loading = null; end(); }; m.src = url(k); }))).then(() => {}); return loading;
}
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const out = (t: number) => 1 - (1 - t) ** 3, inOut = (t: number) => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2, back = (t: number) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
/** 落地弹两下 */
const bounce = (t: number) => { const n = 7.5625, d = 2.75; return t < 1 / d ? n * t * t : t < 2 / d ? n * (t -= 1.5 / d) * t + .75 : t < 2.5 / d ? n * (t -= 2.25 / d) * t + .9375 : n * (t -= 2.625 / d) * t + .984375; };
export interface Spots { kind: "road" | "settle" | "city" | "hex"; ids: number[]; on: number | null; seat: number }
export interface Shown { roads: Record<number, number>; builds: Build[]; robber: number }
type Anim = { from: number; dur: number; top?: boolean; draw?: (g: CanvasRenderingContext2D, u: number, ms: number) => void; end?: () => void };
type Bit = { x: number; y: number; z: number; vx: number; vy: number; vz: number; r: number; c: string; at: number; life: number; g: number; grow?: number; spin?: number; paper?: boolean };
type Pt = { x: number; y: number };

type Cue = Parameters<typeof sound>[0];

export class Stage {
  private water: Water; private g: CanvasRenderingContext2D; private f: CanvasRenderingContext2D; private raf = 0; private last = 0; private t0 = performance.now(); private w = 0; private h = 0; private dpr = 1;
  private T!: Topo; private pos: Pt[] = []; private order: number[] = []; private look: number[] = [];
  private cam = { x: 0, y: 0, k: 40 }; private goal = { x: 0, y: 0, k: 40 }; private fitK = 40; private moved = false;
  private pad = { t: 0, r: 0, b: 0, l: 0 }; private anims: Anim[] = []; private bits: Bit[] = [];
  /** 每块地离水面多高（开局落下、出产时跳一下）、亮多少 */
  private lift: number[] = []; private glow: number[] = []; private fall: number[] = []; private tok: number[] = []; private piers = 1;
  private robber = { x: 0, y: 0, z: 0, s: 1 }; private seen: Shown = { roads: {}, builds: [], robber: 0 }; private pop = new Map<string, { at: number; dur: number }>(); private shake = 0; private lit: { e: number[]; at: number; c: string } | null = null;
  private spots: Spots | null = null; private scaled = new Map<string, HTMLCanvasElement>(); private scaleAt = 0; private dice: { d: [number, number]; at: number; dur: number; from: Pt } | null = null;
  private down = new Map<number, Pt>(); private start: { cam: Stage["cam"]; mid: Pt; gap: number; at: number } | null = null; private dead = false;
  private gulls = [0, 1, 2].map(i => ({ s: i * 2.1, r: 4.6 + i * 1.1, v: .09 + i * .02, h: 1.8 + i * .4 }));
  /** 当背景用：不出声、不接手势 */
  quiet = false;
  onPick?: (id: number) => void; onHex?: (h: number, at: Pt) => void;
  /** 某个座位、某种资源在屏幕上的位置，由外面告诉（飞过去要用） */
  where: (k: string) => Pt | null = () => null;
  constructor(readonly host: HTMLElement, waterCanvas: HTMLCanvasElement, private canvas: HTMLCanvasElement, private fx: HTMLCanvasElement) {
    this.water = new Water(waterCanvas); this.g = canvas.getContext("2d")!; this.f = fx.getContext("2d")!; this.resize();
    canvas.addEventListener("pointerdown", this.press); canvas.addEventListener("pointermove", this.drag); canvas.addEventListener("pointerup", this.release); canvas.addEventListener("pointercancel", this.release); canvas.addEventListener("wheel", this.wheel, { passive: false }); this.raf = requestAnimationFrame(this.frame);
  }
  private cue(k: Cue) { if (!this.quiet) sound(k); }
  free() { this.dead = true; cancelAnimationFrame(this.raf); this.water.free(); for (const c of this.scaled.values()) c.width = 0; }
  // ---------- 摆好 ----------
  setBoard(b: Board) {
    this.board = b; this.T = topo(b.hexes); this.pos = b.hexes.map(h => ({ x: h.x * S3, y: -h.y * 1.5 })); const cx = this.pos.reduce((n, p) => n + p.x, 0) / this.pos.length, cy = this.pos.reduce((n, p) => n + p.y, 0) / this.pos.length; this.mid = { x: cx, y: cy }; this.pos = this.pos.map(p => ({ x: p.x - cx, y: p.y - cy }));
    this.order = b.hexes.map((_, i) => i).sort((a, c) => this.pos[c].y - this.pos[a].y || this.pos[a].x - this.pos[c].x); const seen: Record<string, number> = {}; this.look = b.hexes.map(h => { const k = KIND[h.t], n = seen[k] = (seen[k] ?? -1) + 1; return k === "desert" ? 0 : n % 3; });
    this.lift = b.hexes.map(() => 0); this.glow = b.hexes.map(() => 0); this.fall = b.hexes.map(() => 1); this.tok = b.hexes.map(() => 1); this.piers = 1; this.water.count = this.pos.length; this.fit(true); this.atRobber(this.seen.robber);
  }
  private board!: Board; private mid: Pt = { x: 0, y: 0 };
  setShown(s: Shown) { const moved = s.robber !== this.seen.robber; this.seen = s; if (moved && !this.hop) this.atRobber(s.robber); }
  setSpots(s: Spots | null) { this.spots = s; }
  setPad(p: Stage["pad"]) { if (JSON.stringify(p) === JSON.stringify(this.pad)) return; this.pad = p; this.fit(); }
  resize() { const r = this.host.getBoundingClientRect(), dpr = Math.min(2.5, devicePixelRatio || 1); if (!r.width || r.width === this.w && r.height === this.h && dpr === this.dpr) return; this.w = r.width; this.h = r.height; this.dpr = dpr; for (const c of [this.canvas, this.fx]) { c.width = Math.round(this.w * dpr); c.height = Math.round(this.h * dpr); } this.fit(true); }
  /** 整座岛正好放进界面留出来的空当 */
  fit(now = false) {
    if (!this.pos.length) return; const ends = this.board.ports.map(q => { const e = this.edge(q.e), a = q.d * Math.PI / 3; return { x: e.x + Math.cos(a) * .55, y: e.y + Math.sin(a) * .55 }; }), xs = [...this.pos.flatMap(p => [p.x - S3, p.x + S3]), ...ends.flatMap(p => [p.x - .3, p.x + .3])], ys = [...this.pos.flatMap(p => [p.y - 1.1, p.y + 1.4]), ...ends.flatMap(p => [p.y - .4, p.y + .7])], x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), W = x1 - x0 + .16, H = (y1 - y0) * EL + .2, aw = this.w - this.pad.l - this.pad.r, ah = this.h - this.pad.t - this.pad.b;
    const k = this.fitK = Math.max(16, Math.min(aw / W, ah / H)); this.goal = { k, x: this.pad.l + aw / 2 - (x0 + x1) / 2 * k, y: this.pad.t + ah / 2 + (y0 + y1) / 2 * k * EL }; this.moved = false; if (now) this.cam = { ...this.goal };
  }
  /** 镜头凑近看一眼，再退回来。玩家自己挪过镜头就不动 */
  private peek(p: Pt, zoom: number, ms: number) { if (this.moved || this.quiet && zoom < 2) return; const g = { ...this.goal }, k = this.fitK * zoom, cx = this.pad.l + (this.w - this.pad.l - this.pad.r) / 2, cy = this.pad.t + (this.h - this.pad.t - this.pad.b) / 2; this.goal = { k, x: lerp(g.x, cx - p.x * k, .8), y: lerp(g.y, cy + p.y * k * EL, .8) }; const id = ++this.peeks; this.later(ms, () => { if (id === this.peeks && !this.moved) this.fit(); }); }
  private peeks = 0;
  get zoomed() { return this.moved; }
  private X(x: number) { return this.cam.x + x * this.cam.k; }
  private Y(y: number, z = 0) { return this.cam.y - y * this.cam.k * EL - z * this.cam.k * UP; }
  at(x: number, y: number, z = TOP): Pt { return { x: this.X(x), y: this.Y(y, z) }; }
  vert(v: number): Pt { const q = this.T.verts[v]; return { x: q.x * S3 - this.mid.x, y: -q.y / 2 - this.mid.y }; }
  edge(e: number): Pt { const a = this.vert(this.T.edges[e].a), b = this.vert(this.T.edges[e].b); return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
  /** 0 竖着，1 往右上，2 往右下 */
  private turnOf(e: number) { const a = this.vert(this.T.edges[e].a), b = this.vert(this.T.edges[e].b), dx = b.x - a.x, dy = b.y - a.y; return Math.abs(dx) < .01 ? 0 : dx * dy > 0 ? 1 : 2; }
  private atRobber(h: number) { const p = this.pos[h]; if (p) this.robber = { x: p.x - .40, y: p.y + .10, z: 0, s: 1 }; }
  private hop = false;
  // ---------- 手势 ----------
  private spot(e: PointerEvent | WheelEvent): Pt { const r = this.canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  private press = (e: PointerEvent) => { this.canvas.setPointerCapture?.(e.pointerId); this.down.set(e.pointerId, this.spot(e)); this.grab(); };
  private grab() { const p = [...this.down.values()]; if (!p.length) { this.start = null; return; } const mid = { x: p.reduce((n, q) => n + q.x, 0) / p.length, y: p.reduce((n, q) => n + q.y, 0) / p.length }; this.start = { cam: { ...this.cam }, mid, gap: p.length > 1 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0, at: performance.now() }; }
  private slid = false;
  private drag = (e: PointerEvent) => {
    if (!this.down.has(e.pointerId) || !this.start) return; this.down.set(e.pointerId, this.spot(e)); const p = [...this.down.values()], mid = { x: p.reduce((n, q) => n + q.x, 0) / p.length, y: p.reduce((n, q) => n + q.y, 0) / p.length }, s = this.start; if (!this.slid && p.length === 1 && Math.hypot(mid.x - s.mid.x, mid.y - s.mid.y) < 9) return; this.slid = true;
    const k = p.length > 1 && s.gap ? clamp(s.cam.k * Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) / s.gap, this.fitK * .8, this.fitK * 4) : s.cam.k, r = k / s.cam.k; this.put({ k, x: mid.x + (s.cam.x - s.mid.x) * r, y: mid.y + (s.cam.y - s.mid.y) * r }, true);
  };
  private put(c: Stage["cam"], now = false) { const m = c.k * 3.2; c.x = clamp(c.x, this.pad.l - m + 40, this.w - this.pad.r + m - 40); c.y = clamp(c.y, this.pad.t - m + 40, this.h - this.pad.b + m - 40); this.goal = c; if (now) this.cam = { ...c }; this.moved = Math.abs(c.k - this.fitK) > 1 || this.slid; }
  private release = (e: PointerEvent) => { if (!this.down.delete(e.pointerId)) return; const p = this.spot(e), was = this.slid; if (!this.down.size) { this.slid = false; if (!was && e.type === "pointerup") this.tap(p); } this.grab(); };
  private wheel = (e: WheelEvent) => { e.preventDefault(); const p = this.spot(e), k = clamp(this.goal.k * Math.exp(-e.deltaY * .0016), this.fitK * .8, this.fitK * 4), r = k / this.goal.k; this.put({ k, x: p.x + (this.goal.x - p.x) * r, y: p.y + (this.goal.y - p.y) * r }); };
  private hexAt(p: Pt) { let best = -1, d = 1; this.pos.forEach((q, i) => { const x = (p.x - this.cam.x) / this.cam.k - q.x, y = -(p.y - this.cam.y + TOP * this.cam.k * UP) / (this.cam.k * EL) - q.y, n = Math.max(Math.abs(x), Math.abs(x) * .5 + Math.abs(y) * S3) / S3; if (n < d) { d = n; best = i; } }); return best; }
  /** 房子脚下一圈本家的颜色：缩得再小也一眼看出是谁的 */
  private rim(g: CanvasRenderingContext2D, q: Pt, r: number, c: string) { const a = this.at(q.x, q.y), k = this.cam.k; g.beginPath(); g.ellipse(a.x, a.y + k * .012, k * (r + .03), k * (r + .03) * EL, 0, 0, 7); g.fillStyle = "rgba(38, 22, 8, .62)"; g.fill(); g.beginPath(); g.ellipse(a.x, a.y, k * r, k * r * EL, 0, 0, 7); g.fillStyle = c; g.fill(); }
  private tap(p: Pt) {
    const s = this.spots; if (s?.kind === "hex") { const h = this.hexAt(p); if (s.ids.includes(h)) this.onPick?.(h); return; }
    if (s) { let best = -1, d = Math.max(24, this.cam.k * .42); for (const i of s.ids) { const q = s.kind === "road" ? this.edge(i) : this.vert(i), a = this.at(q.x, q.y), n = Math.hypot(a.x - p.x, a.y - p.y); if (n < d) { d = n; best = i; } } if (best >= 0) { this.onPick?.(best); return; } }
    const h = this.hexAt(p); if (h >= 0 && !this.spots) this.onHex?.(h, p);
  }
  // ---------- 画 ----------
  /** 按现在的大小先缩好一份，画起来又快又不起毛边 */
  private sprite(name: string, px: number): CanvasImageSource | null {
    const m = cache.get(name); if (!m) return null; const w = Math.max(8, Math.ceil(px * this.dpr)); if (w >= m.width) return m; const step = Math.pow(1.12, Math.ceil(Math.log(w) / Math.log(1.12))), tw = Math.min(m.width, Math.round(step)), key = name + "@" + tw, hit = this.scaled.get(key); if (hit) return hit;
    if (this.scaled.size > 260) { for (const c of this.scaled.values()) c.width = 0; this.scaled.clear(); } let src: HTMLImageElement | HTMLCanvasElement = m, sw = m.width, sh = m.height; const th = Math.round(m.height * tw / m.width);
    while (sw > tw * 2) { const c = document.createElement("canvas"); c.width = Math.ceil(sw / 2); c.height = Math.ceil(sh / 2); const g = c.getContext("2d")!; g.imageSmoothingQuality = "high"; g.drawImage(src, 0, 0, sw, sh, 0, 0, c.width, c.height); src = c; sw = c.width; sh = c.height; }
    const c = document.createElement("canvas"); c.width = tw; c.height = th; const g = c.getContext("2d")!; g.imageSmoothingQuality = "high"; g.drawImage(src, 0, 0, sw, sh, 0, 0, tw, th); this.scaled.set(key, c); return c;
  }
  private put2(g: CanvasRenderingContext2D, name: string, kind: Kind, x: number, y: number, z: number, s = 1, squash = 1) { const [bw, bh, up] = BOX[kind], k = this.cam.k * s, m = this.sprite(name, bw * k); if (!m) return; const w = bw * k, h = bh * k * squash, px = this.X(x), py = this.Y(y, z) - up * k * UP * squash; g.drawImage(m, px - w / 2, py - h / 2, w, h); }
  private tile(g: CanvasRenderingContext2D, i: number, now: number) {
    const h = this.board.hexes[i], p = this.pos[i], f = this.fall[i], z = this.lift[i] + (f < 1 ? (1 - bounce(f)) * 5 : 0); if (f <= 0) return; if (f < .3) g.globalAlpha = f / .3;
    this.put2(g, KIND[h.t] + "-" + this.look[i], "tile", p.x, p.y, z); if (h.t === "F" && this.look[i] === 0) { const m = cache.get("sails"), n = Math.floor(now / 70) % 12, k = this.cam.k; if (m) { const s = m.width / 12, q = this.X(p.x + .45), r = this.Y(p.y + .4, z + .56); g.drawImage(m, n * s, 0, s, m.height, q - k / 2, r - k / 2, k, k); } } g.globalAlpha = 1;
  }
  private token(g: CanvasRenderingContext2D, i: number) {
    const n = this.board.hexes[i].n, u = this.tok[i]; if (!n || u <= 0) return; const p = this.pos[i], z = TOP + this.lift[i], hot = this.glow[i], off = this.seen.robber === i && !this.hop;
    if (hot > 0) { g.save(); g.globalCompositeOperation = "lighter"; const a = this.at(p.x, p.y, z), k = this.cam.k, r = k * (.5 + .25 * hot), q = g.createRadialGradient(a.x, a.y, k * .2, a.x, a.y, r); q.addColorStop(0, `rgba(255,214,110,${.75 * hot})`); q.addColorStop(1, "rgba(255,190,60,0)"); g.fillStyle = q; g.beginPath(); g.ellipse(a.x, a.y, r, r * EL, 0, 0, 7); g.fill(); g.restore(); }
    if (off) g.globalAlpha = .62; this.put2(g, "token-" + n, "token", p.x, p.y, z + (u < 1 ? (1 - out(u)) * 1.2 : 0), (u < 1 ? back(u) : 1) * (1 + hot * .16) * 1.24); g.globalAlpha = 1;
  }
  private pier(g: CanvasRenderingContext2D, q: Port, now: number) {
    const u = this.piers; if (u <= 0) return; const p = this.edge(q.e), a = q.d * Math.PI / 3, dx = Math.cos(a), dy = Math.sin(a), bob = Math.sin(now / 900 + q.e) * .012; g.globalAlpha = clamp(u); this.put2(g, "pier" + q.d, "pier", p.x + dx * (1 - u) * .5, p.y + dy * (1 - u) * .5, 0); g.globalAlpha = 1;
    // 平台上立一块圆牌：换什么、几换一
    const c = this.at(p.x + dx * .55, p.y + dy * .55, .24 + bob), k = this.cam.k * (u < 1 ? back(clamp(u)) : 1), r = k * .30; if (r < 2) return; g.save(); g.translate(c.x, c.y); g.fillStyle = "rgba(4,30,40,.32)"; g.beginPath(); g.ellipse(r * .18, r * .72, r * .9, r * .42, 0, 0, 7); g.fill();
    g.fillStyle = "#5d3a1e"; g.beginPath(); g.arc(0, r * .07, r * 1.06, 0, 7); g.fill(); g.fillStyle = q.t < 0 ? "#f6e7c3" : ["#cfe0b4", "#f3cbb3", "#e2efc6", "#f9e2a0", "#d5dde6"][q.t]; g.beginPath(); g.arc(0, 0, r * .94, 0, 7); g.fill(); g.fillStyle = "#3a2413"; g.textAlign = "center"; g.textBaseline = "middle";
    if (q.t < 0) { g.font = `800 ${r * .92}px "CT Title", Georgia, serif`; g.fillText("3:1", 0, r * .05); } else { const m = this.sprite(ICON[q.t], r * 1.35); if (m) g.drawImage(m, -r * .68, -r * .98, r * 1.36, r * 1.36); g.font = `800 ${r * .66}px "CT Title", Georgia, serif`; g.lineWidth = r * .16; g.strokeStyle = q.t < 0 ? "#f6e7c3" : ["#cfe0b4", "#f3cbb3", "#e2efc6", "#f9e2a0", "#d5dde6"][q.t]; g.strokeText("2:1", 0, r * .56); g.fillText("2:1", 0, r * .56); } g.restore();
  }
  private born(key: string, now: number) { const a = this.pop.get(key); if (!a) return 1; const u = (now - a.at) / a.dur; if (u >= 1) { this.pop.delete(key); return 1; } return Math.max(0, u); }
  private pieces(g: CanvasRenderingContext2D, now: number) {
    const list: { y: number; f: () => void }[] = [];
    for (const [e, p] of Object.entries(this.seen.roads)) { const q = this.edge(+e), u = this.born("r" + e, now); if (!u) continue; list.push({ y: q.y + .3, f: () => { this.put2(g, `road${this.turnOf(+e)}-${COLORS[p]}`, "road", q.x, q.y, TOP + (1 - bounce(u)) * 1.4, 1.06); } }); }
    for (const b of this.seen.builds) { const q = this.vert(b.v), u = this.born("b" + b.v, now); if (!u) continue; const land = u < .55 ? bounce(u / .55) : 1, sq = u < .55 ? 1 + (1 - land) * .15 : 1 + Math.sin((u - .55) / .45 * Math.PI * 2.5) * .12 * (1 - (u - .55) / .45); list.push({ y: q.y, f: () => { if (land > .8) this.rim(g, q, b.city ? .405 : .275, TINT[b.by]); this.put2(g, (b.city ? "city-" : "settlement-") + COLORS[b.by], b.city ? "city" : "settlement", q.x, q.y, TOP + (1 - land) * 2.2, b.city ? 1.28 : 1.36, sq); } }); }
    if (this.tok[0] !== 0) list.push({ y: this.robber.y - .01, f: () => { const a = this.at(this.robber.x, this.robber.y); if (this.robber.z > .02) { g.fillStyle = "rgba(10,20,20,.28)"; g.beginPath(); g.ellipse(a.x, a.y, this.cam.k * .18, this.cam.k * .12, 0, 0, 7); g.fill(); } this.put2(g, "robber", "robber", this.robber.x, this.robber.y, TOP + this.robber.z, 1.2 * this.robber.s); } });
    list.sort((a, b) => b.y - a.y); for (const x of list) x.f();
  }
  private marks(g: CanvasRenderingContext2D, now: number) {
    const s = this.spots; if (!s) return; const k = this.cam.k, beat = .5 + .5 * Math.sin(now / 260);
    if (s.kind === "hex") { for (const h of s.ids) { const on = s.on === h, p = this.pos[h]; if (!on) continue; g.lineWidth = Math.max(3, k * .075); g.strokeStyle = "#fff3c9"; this.hexPath(g, p, .93); g.stroke(); g.fillStyle = "rgba(20,14,30,.34)"; g.fill(); } return; }
    const tint = TINT[s.seat];
    for (const i of s.ids) {
      const on = s.on === i, q = s.kind === "road" ? this.edge(i) : this.vert(i);
      if (on) { const z = TOP + .06 + beat * .06; if (s.kind === "road") this.put2(g, `road${this.turnOf(i)}-${COLORS[s.seat]}`, "road", q.x, q.y, z); else this.put2(g, (s.kind === "city" ? "city-" : "settlement-") + COLORS[s.seat], s.kind === "city" ? "city" : "settlement", q.x, q.y, z, s.kind === "city" ? 1.28 : 1.36); const a = this.at(q.x, q.y); g.strokeStyle = "#fff6d6"; g.lineWidth = Math.max(2, k * .05); g.beginPath(); g.ellipse(a.x, a.y, k * (.34 + beat * .05), k * (.34 + beat * .05) * EL, 0, 0, 7); g.stroke(); continue; }
      const dim = s.on !== null ? .5 : 1; g.globalAlpha = dim;
      if (s.kind === "road") { const e = this.T.edges[i], a = this.vert(e.a), b = this.vert(e.b), m = .22, A = this.at(lerp(a.x, b.x, m), lerp(a.y, b.y, m)), B = this.at(lerp(b.x, a.x, m), lerp(b.y, a.y, m)); g.lineCap = "round"; g.strokeStyle = "rgba(20,24,20,.55)"; g.lineWidth = k * (.20 + beat * .02); g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(B.x, B.y); g.stroke(); g.strokeStyle = "#fffaf0"; g.lineWidth = k * (.145 + beat * .02); g.stroke(); g.strokeStyle = tint; g.lineWidth = k * .075; g.stroke(); }
      else { const a = this.at(q.x, q.y), r = k * (.17 + beat * .03); if (s.kind === "city") { g.strokeStyle = "#fffaf0"; g.lineWidth = k * .06; g.beginPath(); g.ellipse(a.x, a.y, r * 2.1, r * 2.1 * EL, 0, 0, 7); g.stroke(); g.globalAlpha = 1; continue; } g.fillStyle = "rgba(20,24,20,.5)"; g.beginPath(); g.ellipse(a.x, a.y + r * .2, r * 1.18, r * 1.18 * EL, 0, 0, 7); g.fill(); g.fillStyle = "#fffaf0"; g.beginPath(); g.ellipse(a.x, a.y, r, r * EL, 0, 0, 7); g.fill(); g.fillStyle = tint; g.beginPath(); g.ellipse(a.x, a.y, r * .55, r * .55 * EL, 0, 0, 7); g.fill(); } g.globalAlpha = 1;
    }
  }
  private hexPath(g: CanvasRenderingContext2D, p: Pt, s: number) { g.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3, q = this.at(p.x + Math.cos(a) * s, p.y + Math.sin(a) * s); if (i) g.lineTo(q.x, q.y); else g.moveTo(q.x, q.y); } g.closePath(); }
  private sky(g: CanvasRenderingContext2D, now: number) {
    // 云影慢慢扫过岛，几只海鸥绕着飞
    const k = this.cam.k, t = now / 1000; for (let i = 0; i < 2; i++) { const x = ((t * .16 + i * 9) % 20) - 10, y = i * 3.4 - 1.5, a = this.at(x, y), r = k * (2.3 + i * .6), q = g.createRadialGradient(0, 0, 0, 0, 0, r); q.addColorStop(0, "rgba(6,24,48,.20)"); q.addColorStop(.45, "rgba(6,24,48,.13)"); q.addColorStop(1, "rgba(6,24,48,0)"); g.save(); g.translate(a.x, a.y); g.scale(1, .55); g.fillStyle = q; g.fillRect(-r, -r, r * 2, r * 2); g.restore(); }
    for (const [i, dir] of [[0, 1], [1, -1]] as const) { const R = Math.max(...this.pos.map(p => Math.hypot(p.x, p.y))) + 2.35 + i * .5, u = t * .035 * dir + i * 2.4 + .6, x = Math.cos(u) * R, y = Math.sin(u) * R * 1.12; this.boat(g, x, y, i, t + i * 3, -Math.sin(u) * dir < 0); }
    for (const b of this.gulls) { const a = b.s + t * b.v, x = Math.cos(a) * b.r, y = Math.sin(a) * b.r * .8, p = this.at(x, y, b.h), q = this.at(x, y, 0), s = k * .13, flap = Math.sin(t * 6 + b.s * 3) * (Math.sin(t * .7 + b.s) > -.2 ? 1 : .1), dir = -Math.sin(a) > 0 ? 1 : -1; g.fillStyle = "rgba(5,40,55,.16)"; g.beginPath(); g.ellipse(q.x, q.y, s * .8, s * .25, 0, 0, 7); g.fill(); g.strokeStyle = "#fdfdf8"; g.lineWidth = Math.max(1.2, s * .24); g.lineCap = "round"; g.lineJoin = "round"; g.beginPath(); g.moveTo(p.x - s * 1.25, p.y - s * .55 * flap); g.quadraticCurveTo(p.x - s * .5, p.y - s * (.35 + .3 * flap), p.x, p.y); g.quadraticCurveTo(p.x + s * .5, p.y - s * (.35 + .3 * flap), p.x + s * 1.25, p.y - s * .55 * flap); g.stroke(); g.fillStyle = "#fdfdf8"; g.beginPath(); g.ellipse(p.x + dir * s * .1, p.y + s * .06, s * .38, s * .17, 0, 0, 7); g.fill(); }
    // 有人家的地方冒炊烟
    for (const b of this.seen.builds) { const q = this.vert(b.v), n = b.city ? 2 : 1; for (let j = 0; j < 4; j++) { const u = (t * .22 + j / 4 + b.v * .37) % 1, a = this.at(q.x + (n === 2 ? .1 : .085) + u * .16 + Math.sin(u * 5 + b.v) * .02, q.y + .06, TOP + .42 + u * .5); g.fillStyle = `rgba(255,255,255,${.34 * Math.sin(u * Math.PI)})`; g.beginPath(); g.arc(a.x, a.y, k * (.025 + u * .06), 0, 7); g.fill(); } }
  }
  /** 远处慢慢绕岛的小帆船 */
  private boat(g: CanvasRenderingContext2D, x: number, y: number, i: number, t: number, flip: boolean) {
    const m = cache.get("boat" + i); if (!m) return; const p = this.at(x, y, Math.sin(t * 1.3) * .02), k = this.cam.k; g.save(); g.translate(p.x, p.y); g.rotate(Math.sin(t * 1.1) * .035); if (flip) g.scale(-1, 1); g.fillStyle = "rgba(230,255,252,.30)"; g.beginPath(); g.ellipse(0, k * .05, k * .36, k * .10, 0, 0, 7); g.fill(); g.drawImage(m, -k * .5, -k * .72, k, k * 1.07); g.restore();
  }
  private frame = (now: number) => {
    if (this.dead) return; this.raf = requestAnimationFrame(this.frame); const busy = this.anims.length || this.bits.length || this.down.size || this.dice || this.pop.size || Math.abs(this.cam.k - this.goal.k) > .05 || Math.hypot(this.cam.x - this.goal.x, this.cam.y - this.goal.y) > .3; if (!busy && now - this.last < 32) return; const dt = Math.min(60, now - this.last); this.last = now; if (!this.pos.length || !this.w) return;
    const e = 1 - Math.exp(-dt / 110); this.cam.x += (this.goal.x - this.cam.x) * e; this.cam.y += (this.goal.y - this.cam.y) * e; this.cam.k += (this.goal.k - this.cam.k) * e;
    const g = this.g, d = this.dpr; g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, this.w, this.h); if (this.shake > .1) { this.shake *= Math.exp(-dt / 90); g.translate((Math.random() - .5) * this.shake, (Math.random() - .5) * this.shake); }
    this.pos.forEach((p, i) => { this.water.hx[i * 3] = p.x; this.water.hx[i * 3 + 1] = p.y; this.water.hx[i * 3 + 2] = this.fall[i] >= .36 ? 1 : 0; }); this.water.draw(this.w, this.h, Math.min(1, 900 / Math.max(this.w, this.h)), this.cam.x, this.cam.y, this.cam.k, (now - this.t0) / 1000 + 20);
    for (const a of this.anims) if (now >= a.from) a.draw === undefined || a.top || 0; const live = this.anims.filter(a => now >= a.from);
    for (const q of [...this.board.ports].sort((a, b) => this.edge(b.e).y - this.edge(a.e).y)) if (this.edge(q.e).y > 0) this.pier(g, q, now);
    for (const i of this.order) this.tile(g, i, now); for (const q of this.board.ports) if (this.edge(q.e).y <= 0) this.pier(g, q, now);
    if (this.hop || this.fall[this.seen.robber] === 1) { const h = this.seen.robber; if (!this.hop) { this.hexPath(g, this.pos[h], .92); g.fillStyle = "rgba(28,20,44,.26)"; g.fill(); } }
    if (this.spots?.kind === "road") this.marks(g, now); for (const i of this.order) this.token(g, i); this.trail(g, now); this.pieces(g, now); if (this.spots?.kind !== "road") this.marks(g, now); this.sky(g, now);
    for (const a of live) if (!a.top) a.draw?.(g, clamp((now - a.from) / a.dur), now - a.from); this.sparks(g, now, dt, false);
    const f = this.f; f.setTransform(d, 0, 0, d, 0, 0); if (this.dirty || live.some(a => a.top) || this.dice || this.bits.some(b => b.paper)) { f.clearRect(0, 0, this.w, this.h); this.dirty = false; for (const a of live) if (a.top) { a.draw?.(f, clamp((now - a.from) / a.dur), now - a.from); this.dirty = true; } if (this.dice) { this.drawDice(f, now); this.dirty = true; } this.sparks(f, now, 0, true); if (this.bits.some(b => b.paper)) this.dirty = true; }
    const over = this.anims.filter(a => now >= a.from + a.dur); if (over.length) { this.anims = this.anims.filter(a => !over.includes(a)); for (const a of over) a.end?.(); }
  };
  private dirty = false;
  private sparks(g: CanvasRenderingContext2D, now: number, dt: number, paper: boolean) {
    if (!this.bits.length) return; for (const b of this.bits) { if (!!b.paper !== paper) continue; const u = (now - b.at) / b.life; if (u < 0 || u > 1) continue; const s = (now - b.at) / 1000;
      if (paper) { const x = b.x + b.vx * s + Math.sin(s * 4 + (b.spin ?? 0)) * 14, y = b.y + b.vy * s + b.g * s * s / 2; g.save(); g.translate(x, y); g.rotate(s * (b.spin ?? 1)); g.scale(1, Math.cos(s * 7 + (b.spin ?? 0))); g.globalAlpha = u > .8 ? (1 - u) * 5 : 1; g.fillStyle = b.c; g.fillRect(-b.r, -b.r * .6, b.r * 2, b.r * 1.2); g.restore(); continue; }
      const z = Math.max(TOP, b.z + b.vz * s - b.g * s * s / 2), a = this.at(b.x + b.vx * s, b.y + b.vy * s, z); g.globalAlpha = (1 - u) * .9; g.fillStyle = b.c; g.beginPath(); g.arc(a.x, a.y, b.r * this.cam.k * (1 + u * (b.grow ?? 0)), 0, 7); g.fill(); g.globalAlpha = 1; }
    if (!paper) this.bits = this.bits.filter(b => now - b.at < b.life);
  }
  private dust(x: number, y: number, c: string[], n = 16, pow = 1) { const at = performance.now(); for (let i = 0; i < n; i++) { const a = i / n * 6.283 + Math.random() * .5, v = (.35 + Math.random() * .75) * pow; this.bits.push({ x, y, z: TOP + .03, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: Math.random() * 1.1 * pow, r: .025 + Math.random() * .045, c: c[i % c.length], at, life: 420 + Math.random() * 420, g: 2.4, grow: 1.6 }); } }
  confetti(cs: string[], n = 130) { const at = performance.now(); for (let i = 0; i < n; i++) this.bits.push({ paper: true, x: this.w * (i % 2 ? .02 : .98), y: this.h * .72, z: 0, vx: (i % 2 ? 1 : -1) * (60 + Math.random() * this.w * .6), vy: -380 - Math.random() * 460, vz: 0, r: 4 + Math.random() * 4, c: cs[i % cs.length], at: at + Math.random() * 500, life: 2600 + Math.random() * 1200, g: 620, spin: Math.random() * 8 - 4 }); }
  private trail(g: CanvasRenderingContext2D, now: number) {
    const l = this.lit; if (!l) return; const u = (now - l.at) / 1500; if (u > 1) { this.lit = null; return; } const n = l.e.length; g.save(); g.globalCompositeOperation = "lighter"; g.lineCap = "round";
    l.e.forEach((e, i) => { const s = clamp(u * 1.7 * n - i, 0, 1), a = Math.sin(clamp((u * 1.7 * n - i) / n) * Math.PI); if (s <= 0) return; const A = this.vert(this.T.edges[e].a), B = this.vert(this.T.edges[e].b), p = this.at(A.x, A.y), q = this.at(B.x, B.y); g.strokeStyle = `rgba(255,226,130,${.85 * a})`; g.lineWidth = this.cam.k * .34; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke(); }); g.restore();
  }
  private drawDice(f: CanvasRenderingContext2D, now: number) {
    const D = this.dice!, u = clamp((now - D.at) / D.dur), s = clamp(Math.min(this.w, this.h) * .17, 58, 104), c = this.at(0, 0), gone = clamp((now - D.at - D.dur - 520) / 220); if (gone >= 1) { this.dice = null; return; } const flash = clamp((now - D.at - D.dur) / 160); f.globalAlpha = 1 - gone;
    [0, 1].forEach(i => { const m = cache.get(i ? "dieb" : "diea"); if (!m) return; const cell = m.height / 6, w = m.width / 18, tx = c.x + (i ? s * .52 : -s * .52), ty = c.y + (i ? s * .06 : -s * .05), v = clamp(u * (i ? 1 : 1.06)), go = out(v), side = D.from.x < c.x ? -1 : 1, x = lerp(D.from.x + i * 26, tx, go) + Math.sin(go * Math.PI) * side * -26 * (i ? 1 : .5), gy = lerp(D.from.y, ty, go), hopz = Math.abs(Math.cos(v * Math.PI * 2.5)) * (1 - v) ** 1.3 * s * 1.9, fr = Math.min(17, Math.floor(v * 17.99)), z = s * (1 + (1 - v) * .25) * (1 + Math.sin(flash * Math.PI) * .1);
      f.fillStyle = `rgba(6,22,28,${.34 * (1 - clamp(hopz / (s * 3)))})`; f.beginPath(); f.ellipse(x + s * .16 + hopz * .25, gy + s * .12, s * (.36 + hopz / s * .1), s * (.22 + hopz / s * .05), 0, 0, 7); f.fill(); f.drawImage(m, fr * w, (D.d[i] - 1) * cell, w, cell, x - z / 2, gy - hopz - z / 2, z, z); });
    if (flash > 0) { const n = D.d[0] + D.d[1], r = s * .42 * back(clamp((now - D.at - D.dur) / 220)), x = c.x, y = c.y - s * .95; f.fillStyle = n === 7 ? "#2a2433" : "#fff4d8"; f.strokeStyle = n === 7 ? "#c9402f" : "#7a4a1f"; f.lineWidth = s * .05; f.beginPath(); f.arc(x, y, Math.max(0, r), 0, 7); f.fill(); f.stroke(); f.fillStyle = n === 7 ? "#ff7b63" : n === 6 || n === 8 ? "#b3180f" : "#3a2413"; f.font = `800 ${r * 1.15}px "CT Title", Georgia, serif`; f.textAlign = "center"; f.textBaseline = "middle"; f.fillText(String(n), x, y + r * .06); } f.globalAlpha = 1;
  }
  // ---------- 演 ----------
  private add(a: Anim) { this.anims.push(a); }
  private later(ms: number, fn: () => void) { this.add({ from: performance.now() + ms, dur: 1, end: fn }); }
  /** 一个小图从一处飞到另一处，走弧线，到了弹一下 */
  private fly(name: string | null, a: Pt, b: Pt, at: number, dur: number, size: number, done?: () => void) {
    const lift = Math.min(150, Math.hypot(a.x - b.x, a.y - b.y) * .35 + 30), side = (Math.random() - .5) * 46;
    this.add({ from: at, dur, top: true, end: done, draw: (g, u) => { const p = clamp(u / .26), q = inOut(clamp((u - .22) / .78)), x = lerp(a.x, b.x, q) + Math.sin(q * Math.PI) * side, y = lerp(a.y, b.y, q) - Math.sin(q * Math.PI) * lift - out(p) * 20 * (1 - q), s = size * (q > 0 ? lerp(1.12, .62, q) : back(p) * 1.12), m = name && this.sprite(name, s); g.fillStyle = "rgba(6,22,28,.2)"; g.beginPath(); g.ellipse(x + s * .1, y + s * .5, s * .32 * (1 - q * .4), s * .12, 0, 0, 7); g.fill(); if (m) g.drawImage(m, x - s / 2, y - s / 2, s, s); else { g.save(); g.translate(x, y); g.rotate(Math.sin(q * 6) * .25); const w = s * .62, h = s * .86; g.fillStyle = "#fff4d8"; g.fillRect(-w / 2, -h / 2, w, h); g.fillStyle = "#1f5a6b"; g.fillRect(-w / 2 + 3, -h / 2 + 3, w - 6, h - 6); g.fillStyle = "#e9c46a"; g.beginPath(); for (let i = 0; i < 6; i++) { const t = Math.PI / 6 + i * Math.PI / 3; g.lineTo(Math.cos(t) * w * .24, Math.sin(t) * w * .24); } g.fill(); g.restore(); } } });
  }
  private size() { return clamp(this.cam.k * 1.05, 44, 92); }
  /** 演一条动静，演完才往下走。arrive 在东西到手的时候叫一声 */
  play(q: News, me: number, arrive: () => void): Promise<void> {
    const now = performance.now(), span = spanOf(q), seat = (p: number, r?: number) => (p === me && r !== undefined ? this.where("res" + r) : null) ?? this.where("seat" + p) ?? { x: this.w / 2, y: this.h - 40 }, bank = () => this.where("bank") ?? { x: this.w - 40, y: this.h * .4 }, many = (a: readonly number[]) => a.flatMap((n, r) => Array(n).fill(r) as number[]);
    const pass = (rs: (number | null)[], a: (r: number | null) => Pt, b: (r: number | null) => Pt, at = 0) => rs.forEach((r, i) => this.fly(r === null ? null : ICON[r], a(r), b(r), now + at + i * 90, 680, 58));
    let when = span * .7;
    switch (q.k) {
      case "open": {
        this.fall = this.fall.map(() => 0); this.tok = this.tok.map(() => 0); this.piers = 0; const c = { ...this.goal }; this.cam = { k: c.k * 1.5, x: c.x, y: c.y + c.k }; const far = [...this.order].sort((a, b) => Math.hypot(this.pos[a].x, this.pos[a].y) - Math.hypot(this.pos[b].x, this.pos[b].y) || a - b), gap = 1700 / far.length;
        far.forEach((h, i) => { let hit = false; this.add({ from: now + 250 + i * gap, dur: 620, draw: (_, u) => { this.fall[h] = Math.max(.001, u); if (u > .36 && !hit) { hit = true; const p = this.pos[h]; this.shake = Math.max(this.shake, 3); this.cue("tile"); for (let j = 0; j < 14; j++) { const a = j / 14 * 6.283; this.bits.push({ x: p.x + Math.cos(a) * .95, y: p.y + Math.sin(a) * .95, z: 0, vx: Math.cos(a) * .9, vy: Math.sin(a) * .9, vz: 1 + Math.random(), r: .04, c: "#eafcff", at: performance.now(), life: 480, g: 4 }); } } }, end: () => { this.fall[h] = 1; } }); });
        far.forEach((h, i) => this.add({ from: now + 2350 + i * 32, dur: 420, draw: (_, u) => { this.tok[h] = Math.max(.01, u); }, end: () => { this.tok[h] = 1; if (this.board.hexes[h].n) this.cue("chip"); } })); this.add({ from: now + 2500, dur: 700, draw: (_, u) => { this.piers = out(u); }, end: () => { this.piers = 1; } }); break;
      }
      case "roll": this.dice = { d: q.d, at: now, dur: 980, from: seat(q.by) }; this.dirty = true; this.cue("dice"); this.later(1000, () => { this.shake = 4; this.cue(q.d[0] + q.d[1] === 7 ? "seven" : "total"); }); break;
      case "gain": {
        const hs = [...new Set(q.list.map(x => x.h))]; hs.forEach((h, i) => this.add({ from: now + i * 60, dur: 760, draw: (_, u) => { this.lift[h] = Math.sin(clamp(u / .5) * Math.PI) * .22 + Math.sin(clamp((u - .5) / .3) * Math.PI) * .06; this.glow[h] = Math.sin(u * Math.PI); }, end: () => { this.lift[h] = 0; this.glow[h] = 0; } })); if (hs.length) this.cue("rise");
        let k = 0; for (const x of q.list) for (let j = 0; j < x.n; j++) { const p = this.pos[x.h], v = this.vert(x.v), a = this.at(lerp(p.x, v.x, .35), lerp(p.y, v.y, .35), .5); this.fly(ICON[x.r], a, seat(x.p, x.r), now + 260 + k++ * 70, 860, this.size(), () => this.cue("coin")); } when = 1000; break;
      }
      case "road": { this.pop.set("r" + q.e, { at: now, dur: 480 }); arrive(); when = -1; this.later(190, () => { const p = this.edge(q.e); this.dust(p.x, p.y, ["#e9d3a2", "#cbb07a", "#f7ead0"], 12, .7); this.cue("road"); }); break; }
      case "settle": case "city": { this.pop.set("b" + q.v, { at: now, dur: 900 }); arrive(); when = -1; const p = this.vert(q.v); this.later(210, () => { this.shake = q.k === "city" ? 6 : 3; this.dust(p.x, p.y, ["#fff3d6", "#e4cc9a", TINT[q.by]], q.k === "city" ? 34 : 22, q.k === "city" ? 1.5 : 1.1); this.cue(q.k); }); this.ring(p, now + 210, TINT[q.by]); this.peek(p, q.k === "city" ? 1.5 : 1.32, span - 160); break; }
      case "robber": {
        const a = { ...this.robber }, b = this.pos[q.h], to = { x: b.x - .40, y: b.y + .10 }; this.hop = true; this.cue("hop"); this.peek(to, 1.34, span - 100); this.add({ from: now, dur: 760, draw: (_, u) => { const e = inOut(u); this.robber = { x: lerp(a.x, to.x, e), y: lerp(a.y, to.y, e), z: Math.sin(u * Math.PI) * 1.7, s: 1 + Math.sin(u * Math.PI) * .35 }; }, end: () => { this.hop = false; this.robber = { ...to, z: 0, s: 1 }; this.shake = 8; this.dust(to.x, to.y, ["#4a4358", "#2c2838", "#8d8496"], 26, 1.3); this.ring(to, performance.now(), "#3a3148"); this.cue("robber"); arrive(); } }); when = -1; break;
      }
      case "steal": pass([q.r ?? null], () => seat(q.to, q.r), () => seat(q.by, q.r)); this.cue("steal"); break;
      case "bank": pass(many(q.give), r => seat(q.by, r!), bank); pass(many(q.get), bank, r => seat(q.by, r!), 330); this.cue("swap"); break;
      case "trade": pass(many(q.give), r => seat(q.by, r!), r => seat(q.to, r!)); pass(many(q.get), r => seat(q.to, r!), r => seat(q.by, r!), 160); this.cue("swap"); break;
      case "discard": pass(many(q.cs), r => seat(q.by, r!), bank); this.cue("drop"); break;
      case "buy": this.fly(null, bank(), this.where(q.by === me ? "hand" : "seat" + q.by) ?? seat(q.by), now, 720, 70); this.cue("buy"); break;
      case "dev": this.cue(q.card === "knight" ? "knight" : "dev"); if (q.card === "plenty") pass([...q.r!], bank, r => seat(q.by, r!), 700); if (q.card === "mono") { let k = 0; q.take!.forEach((n, p) => { for (let j = 0; j < n; j++) this.fly(ICON[q.r![0]], seat(p, q.r![0]), seat(q.by, q.r![0]), now + 700 + 60 * k++, 700, 54, () => this.cue("coin")); }); } when = q.card === "plenty" || q.card === "mono" ? 1300 : 400; break;
      case "longest": if (q.n) { this.cue("award"); this.lit = { e: this.path?.(q.by) ?? [], at: now, c: TINT[q.by] }; } break;
      case "army": this.cue("award"); break;
      case "win": { this.cue("win"); const home = this.seen.builds.filter(b => b.by === q.by); if (home.length) { const c = home.map(b => this.vert(b.v)); this.peek({ x: c.reduce((n, x) => n + x.x, 0) / c.length, y: c.reduce((n, x) => n + x.y, 0) / c.length }, 1.25, span); for (const b of home) this.ring(this.vert(b.v), now + Math.random() * 900, TINT[q.by]); } const cs = [TINT[q.by], "#ffd45e", "#fff4d8", "#58b7b0"]; this.confetti(cs); this.later(900, () => this.confetti(cs, 90)); break; }
      case "turn": if (q.by === me) this.cue("turn"); break;
    }
    if (when >= 0) this.later(when, arrive); return new Promise(ok => { const id = setTimeout(ok, span); if (this.dead) { clearTimeout(id); ok(); } });
  }
  /** 问外面要最长路经过哪些边 */
  path?: (p: number) => number[];
  private ring(p: Pt, at: number, c: string) { this.add({ from: at, dur: 620, draw: (g, u) => { const a = this.at(p.x, p.y), r = this.cam.k * (.2 + out(u) * 1.05); g.globalAlpha = (1 - u) * .9; g.strokeStyle = c; g.lineWidth = this.cam.k * .12 * (1 - u) + 1; g.beginPath(); g.ellipse(a.x, a.y, r, r * EL, 0, 0, 7); g.stroke(); g.globalAlpha = 1; } }); }
  touches(v: number, h: number) { return this.T.hv[h].includes(v); }
  /** 点一块地时给外面用的说明 */
  about(h: number) { const x = this.board.hexes[h], r = YIELD[x.t]; return { land: LAND[x.t], n: x.n, r, pips: pips(x.n), robber: this.seen.robber === h }; }
}
