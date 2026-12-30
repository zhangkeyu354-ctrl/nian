import { LAND, pips, topo, YIELD, type Board, type Port, type Topo } from "../../../../packages/catan/src/board.ts";
import type { Build, News } from "../../../../packages/catan/src/engine.ts";
import { spanOf } from "../../../../packages/catan/src/protocol.ts";
import { WONDER, type Chip, type Sea } from "../../../../packages/catan/src/sea.ts";
import { cue as sound } from "./sfx.ts";
import { Water } from "./water.ts";
import type { Close, Scene3, Site } from "./close.ts";
/** 岛的舞台。地块、棋子是渲染好的图，从远到近一张张叠；镜头能拖能缩放；所有演出都在这里。 */
export const COLORS = ["red", "blue", "orange", "white", "green", "purple"] as const;
export const TINT = ["#c22a1e", "#2468c4", "#e87a12", "#efe6d2", "#2f8f3f", "#7f45b8"];
const EL = .788, UP = .6157, S3 = Math.sqrt(3) / 2, TOP = .13, V = "?v=3", BASE = "/assets/ct/";
/** 每张图画的是多大一块（地面单位）、中心抬高多少，和出图脚本对得上 */
const BOX = { tile: [2, 2.2, .3], settlement: [.8, .86, .2], city: [1.12, 1.24, .36], coast: [2.9, 2.5, 0], sign: [.76, .8, .34], road: [.92, .82, .03], robber: [.76, .84, .22], token: [.7, .62, 0], pier: [2, 2, 0], sail: [1, 1, .56], icon: [.6, .6, .1],
  ship: [.98, 1.06, .28], pirate: [1.30, 1.42, .36], village: [.76, .80, .16], fort: [.80, .92, .22], beach: [.60, .72, .18], mark: [.42, .42, .20], lair: [.56, .46, .03] } as const;
type Kind = keyof typeof BOX;
/** 棋子在图上再放大多少 */
const BIG = { settlement: 1.2, city: 1.14 } as const;
const KIND = { W: "forest", H: "hills", P: "pasture", F: "fields", M: "mountain", D: "desert", G: "gold", X: "fog", S: "" } as const, LOOKS: Record<string, number> = { desert: 1, gold: 2, fog: 2 };
const ICON = ["wood", "brick", "wool", "wheat", "ore"];
const cache = new Map<string, HTMLImageElement>();
export const url = (k: string) => BASE + k + ".webp" + V;
function names() { const out = Object.values(KIND).filter(k => k && k !== "gold" && k !== "fog").flatMap(k => (k === "desert" ? [0] : [0, 1, 2]).map(i => k + "-" + i)); for (const c of COLORS) out.push("settlement-" + c, "city-" + c, "road0-" + c, "road1-" + c, "road2-" + c); for (let k = 0; k < 6; k++) out.push(`coast${k}-0`, `coast${k}-1`, "sign-" + k); return [...out, "frame", "shell", "scaf-a", "scaf-b", ...ICON, ...ICON.map(k => "card-" + k), ...ICON.map(k => "art-" + k), "dev-back", "dev-knight", "dev-roads", "dev-plenty", "dev-mono", "dev-vp", "robber", "sails", "boat0", "boat1", "diea", "dieb", ...[2, 3, 4, 5, 6, 8, 9, 10, 11, 12].map(n => "token-" + n), ...[0, 1, 2, 3, 4, 5].map(k => "pier" + k)]; }
/** 航海家才用的图 */
function seaNames() { const out = ["gold-0", "gold-1", "fog-0", "fog-1", "pirate", "pirate2", "village", "cloth", "lair", ...["vp", "wall", "bridge", "light", "x"].map(k => "mark-" + k)]; for (const c of COLORS) out.push("fort-" + c, "beach-" + c, ...[0, 1, 2].flatMap(k => [`ship${k}-${c}`, `war${k}-${c}`])); return out; }
const asked = new Map<string, Promise<void>>();
const fetchPic = (k: string) => { let p = asked.get(k); if (!p) { p = new Promise<void>(ok => { const m = new Image(); m.decoding = "async"; m.onload = () => { cache.set(k, m); void (m.decode?.() ?? Promise.resolve()).then(() => ok(), () => ok()); }; m.onerror = () => { asked.delete(k); ok(); }; m.src = url(k); }); asked.set(k, p); } return p; };
/** 开局前把图下载好；on 报进度。航海家的图只在玩航海家时才下 */
export function load(on?: (n: number) => void, sea = false) { const all = sea ? [...names(), ...seaNames()] : names(); let done = 0; return Promise.all(all.map(k => fetchPic(k).then(() => on?.(++done / all.length)))).then(() => {}); }
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const out = (t: number) => 1 - (1 - t) ** 3, inOut = (t: number) => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2, back = (t: number) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
/** 落地弹两下 */
const bounce = (t: number) => { const n = 7.5625, d = 2.75; return t < 1 / d ? n * t * t : t < 2 / d ? n * (t -= 1.5 / d) * t + .75 : t < 2.5 / d ? n * (t -= 2.25 / d) * t + .9375 : n * (t -= 2.625 / d) * t + .984375; };
/** wet 是能放船的那些边：和铺路混在一起选的时候，靠它分得清 */
export interface Spots { kind: "road" | "settle" | "city" | "hex" | "ship" | "loose" | "port"; ids: number[]; on: number | null; seat: number; wet?: number[]; dry?: number[]; port?: Port["t"] }
export interface Voy { ships: Record<number, number>; war: number[]; pirate: number | null; chips: Record<number, Chip>; stock: number[]; lairs: number[] }
export interface Shown { roads: Record<number, number>; builds: Build[]; robber: number; board?: Board; sea?: Voy }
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
  private robber = { x: 0, y: 0, z: 0, s: 1 }; private seen: Shown = { roads: {}, builds: [], robber: 0 }; private pop = new Map<string, { at: number; dur: number }>(); private sites = new Map<number, { at: number; dur: number; city: boolean }>(); private film: { t: number; x: number; y: number; k: number }[] | null = null; private done: (() => void) | null = null; private mute = false; private dim = 0; private shore: { h: number; k: number; v: number }[] = []; private shake = 0; private lit: { e: number[]; at: number; c: string } | null = null;
  private spots: Spots | null = null; private scaled = new Map<string, HTMLCanvasElement>(); private scaleAt = 0; private mid2: Pt = { x: 0, y: 0 }; private dice: { d: [number, number]; at: number; dur: number; from: Pt } | null = null;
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
  // ---------- 近景 3D ----------
  private close: Close | null = null; private asked = false; private veil = false;
  /** 有空时把近景要的模型下好、编好。机器太老、省流量、不要动画的，就一直用平面画法 */
  async prep() {
    const n = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } }; if (this.asked || this.quiet || this.calm || this.dead || typeof DecompressionStream === "undefined" || n.connection?.saveData || (n.deviceMemory ?? 8) < 3 || (n.hardwareConcurrency ?? 8) < 4) return; this.asked = true; if (Stage.flat()) { this.asked = false; return; }
    try { const m = await import("./close.ts"); if (this.dead || !m.able()) return; const c = new m.Close(this.canvas.parentElement!), s = this.scene3(); await c.setLand(s, k => cache.get(k) ?? null); await c.warm(s); if (this.dead) c.free(); else this.close = c; } catch (e) { console.warn("近景没准备好，用平面画法", e); }
  }
  private deep3() { return !!this.close?.ready && (!this.sea || this.close.naval) && !this.moved && !this.quiet && !Stage.flat(); }
  private film3(kind: "city" | "settle" | "robber" | "win" | "raid" | "wonder" | "triumph", q: Site, now: number, span: number, hold = 0) { this.close!.start(kind, this.scene3(), q, this.cam, () => this.goal, this.pad, now, span, hold, this.last1); this.veil = true; }
  /** 这一条后面紧跟着获胜 */ last1 = false;
  /** 收尾的夜景停在结算牌后面，关掉才回到地图 */
  unveil() { this.close?.release(); }
  /** 玩家自己关了立体镜头，或者这台机器带不动 */
  static flat(set?: boolean) { try { if (set !== undefined) localStorage.setItem("ct-flat", set ? "1" : "0"); return localStorage.getItem("ct-flat") === "1"; } catch { return false; } }
  private scene3(): Scene3 {
    const dry = this.dry.slice(0, 48), hx = new Float32Array(144); dry.map(h => this.pos[h]).forEach((p, i) => { hx[i * 3] = p.x; hx[i * 3 + 1] = p.y; hx[i * 3 + 2] = 1; }); const TALL = { W: .5, H: .55, P: .2, F: .35, M: .8, D: .25, G: .5, S: 0, X: .4 }, w = this.seen.sea, S = this.sea, own = new Set(this.seen.builds.map(b => b.v)), cards: Scene3["cards"] = [], card = (art: string, kind: keyof typeof BOX, p: Pt, z: number, s = 1) => { const [bw, bh, up] = BOX[kind]; cards.push({ art, x: p.x, y: p.y, z: z + up * s * UP, w: bw * s, h: bh * s }); };
    if (w && S) { for (const [e, x] of Object.entries(w.chips)) { const q = this.ashore(+e, .36); if (x.k === "vp") card("mark-vp", "mark", q, .05, 1.25); else if (x.k === "port") card("sign-" + (x.t < 0 ? 5 : x.t), "sign", q, .05, .92); else cards.push({ art: "dev-back", x: q.x, y: q.y, z: .28, w: .36, h: .49 }); } S.towns.forEach(o => card("village", "village", this.vert(o.v), TOP, 1.02)); S.beach.forEach((v, p) => { if (!own.has(v)) card("beach-" + COLORS[p], "beach", this.vert(v), TOP, .92); }); for (const [n, vs] of [["wall", S.wall], ["bridge", S.bridge], ["light", S.light]] as const) for (const v of vs) if (!own.has(v)) card("mark-" + n, "mark", this.vert(v), TOP - .04); }
    return { tiles: this.board.hexes.map((h, i) => ({ h, i })).filter(q => q.h.t !== "S").map(({ h, i }) => ({ name: `tile-${KIND[h.t]}-${this.look[i]}`, ...this.pos[i], tall: h.t === "F" && this.look[i] === 0 ? .6 : TALL[h.t] })), coasts: this.shore.map(c => ({ name: `coast-${c.k}-${c.v}`, ...this.pos[c.h] })), tokens: this.board.hexes.flatMap((h, i) => h.n ? [{ n: h.n, ...this.pos[i] }] : []), piers: this.board.ports.map(q => ({ ...this.edge(q.e), d: q.d, t: q.t })), hx, count: dry.length, naval: !!S, cards, forts: w && S ? S.forts.flatMap((v, p) => w.lairs[p] ? [{ v, ...this.vert(v), c: COLORS[p], left: w.lairs[p] }] : []) : [], extra: S?.forts.length ? ["fort", "lair", "war-0", "war-1", "war-2"] : S?.wall.length ? Object.keys(WONDER).map(k => "wonder-" + k) : [], ships: w ? Object.entries(w.ships).map(([e, p]) => ({ e: +e, war: w.war.includes(+e), k: this.turnOf(+e), ...this.ashore(+e, .17), c: COLORS[p] })) : [], pirate: this.corsair && w ? { ...this.corsair, k: this.corsairName === "pirate2" ? 2 : 1 } : null,
      roads: Object.entries(this.seen.roads).map(([e, by]) => ({ ...this.edge(+e), a: [Math.PI / 2, Math.PI / 6, -Math.PI / 6][this.turnOf(+e)], c: COLORS[by] })), builds: this.seen.builds.map(b => ({ v: b.v, ...this.vert(b.v), c: COLORS[b.by], city: b.city })), robber: { x: this.robber.x, y: this.robber.y } };
  }
  private cue(k: Cue) { if (!this.quiet && !this.mute) sound(k); }
  free() { this.dead = true; this.close?.free(); cancelAnimationFrame(this.raf); this.water.free(); for (const c of this.scaled.values()) c.width = 0; }
  // ---------- 摆好 ----------
  setBoard(b: Board, sea: Sea | null = null) {
    this.board = { ...b, hexes: b.hexes.map(h => ({ ...h })), ports: [...b.ports] }; this.sea = sea; this.T = topo(this.board.hexes); this.pos = b.hexes.map(h => ({ x: h.x * S3, y: -h.y * 1.5 })); const cx = this.pos.reduce((n, p) => n + p.x, 0) / this.pos.length, cy = this.pos.reduce((n, p) => n + p.y, 0) / this.pos.length; this.mid = { x: cx, y: cy }; this.pos = this.pos.map(p => ({ x: p.x - cx, y: p.y - cy }));
    const seen: Record<string, number> = {}; this.look = b.hexes.map(h => { const k = KIND[h.t], n = seen[k] = (seen[k] ?? -1) + 1; return n % (LOOKS[k] ?? 3); }); this.lift = b.hexes.map(() => 0); this.glow = b.hexes.map(() => 0); this.fall = b.hexes.map(() => 1); this.tok = b.hexes.map(() => 1); this.piers = 1; this.coastline(); this.corsair = this.berth(this.seen.sea?.pirate ?? null); this.fit(true); this.atRobber(this.seen.robber);
  }
  /** 哪些格子要画、哪里有沙滩。揭开迷雾后要重算 */
  private coastline() {
    const land = this.pos.flatMap((p, i) => ["S", "X"].includes(this.board.hexes[i].t) ? [] : [{ ...p, h: i }]); this.dry = land.map(p => p.h); this.order = this.board.hexes.flatMap((h, i) => h.t === "S" ? [] : [i]).sort((a, c) => this.pos[c].y - this.pos[a].y || this.pos[a].x - this.pos[c].x);
    this.shore = land.flatMap(p => [0, 1, 2, 3, 4, 5].filter(k => { const a = k * Math.PI / 3, x = p.x + Math.cos(a) * S3 * 2, y = p.y + Math.sin(a) * S3 * 2; return !land.some(q => Math.hypot(q.x - x, q.y - y) < .2); }).map(k => ({ h: p.h, k, v: (p.h + k) % 2 })));
  }
  /** 服务器的地图变了（揭开迷雾、放了港口），画面跟上 */
  private sync(b: Board) {
    let hit = false; b.hexes.forEach((h, i) => { const o = this.board.hexes[i]; if (o.t === h.t && o.n === h.n) return; hit = true; o.t = h.t; o.n = h.n; const k = KIND[h.t]; this.look[i] = i % (LOOKS[k] ?? 3); }); if (hit) this.coastline(); if (b.ports.length !== this.board.ports.length) { this.board.ports = [...b.ports]; hit = true; } if (hit && this.close) void this.close.setLand(this.scene3(), k => cache.get(k) ?? null).catch(() => {});
  }
  private sea: Sea | null = null; private dry: number[] = []; private corsair: Pt | null = null; private fogOut = new Map<number, number>(); private hidden = new Set<number>(); private sailing = false;
  /** 开局摆村庄时，把不能落脚的叉也标出来 */
  early = false;
  /** 海盗船停在哪：海格正中，或者岛群外面的海框上 */
  private berth(h: number | null): Pt | null { if (h === null) return null; if (h >= 0) return this.pos[h] ?? null; if (!this.sea?.dock) return null; const d = this.sea.dock, X = d.x * S3 - this.mid.x, ys = this.pos.map(p => p.y), up = d.y < 0, y = up ? Math.max(...ys) + 1.42 : Math.min(...ys) - 1.34, xs = this.pos.map(p => p.x), lo = Math.min(...xs), hi = Math.max(...xs), c = clamp(X, lo + .3, hi - .3); for (let i = 0; i < 40; i++) for (const s of [1, -1]) { const x = c + s * i * .2; if (x > lo && x < hi && !this.dry.some(h => Math.hypot(this.pos[h].x - x, this.pos[h].y - y) < 1.62)) return { x, y }; } return { x: c, y }; }
  /** 边的中点往海里让一点：船和标记停在水上，不压着沙滩 */
  ashore(e: number, d: number): Pt { const m = this.edge(e), hs = this.T.edges[e].hs, wet = (h: number) => this.board.hexes[h].t === "S", land = hs.filter(h => !wet(h)); if (land.length !== 1) return m; const c = this.pos[land[0]], n = Math.hypot(m.x - c.x, m.y - c.y); return { x: m.x + (m.x - c.x) / n * d, y: m.y + (m.y - c.y) / n * d }; }
  private board!: Board; private mid: Pt = { x: 0, y: 0 };
  setShown(s: Shown) { const moved = s.robber !== this.seen.robber; this.seen = s; if (s.board && this.board && s.board !== this.synced) { this.synced = s.board; this.sync(s.board); } if (!this.sailing) this.corsair = this.berth(s.sea?.pirate ?? null); if (moved && !this.hop) this.atRobber(s.robber); }
  private synced: Board | null = null;
  setSpots(s: Spots | null) { this.spots = s; const key = s && s.kind !== "hex" && s.ids.length ? s.kind + s.ids.join() : ""; if (key === this.aimed) return; const was = this.aimed; this.aimed = key; if (this.moved) return; if (key) this.aim(); else if (was) this.fit(); }
  private aimed = "";
  /** 岛太大、格子太小的时候，凑近能选的那几处，手指好点 */
  private aim() {
    const s = this.spots; if (!s || !this.aimed || this.moved || this.fitK > 44) return; const ps = s.ids.map(i => this.spotAt(s, i)), xs = ps.map(p => p.x), ys = ps.map(p => p.y), x0 = Math.min(...xs) - 1.1, x1 = Math.max(...xs) + 1.1, y0 = Math.min(...ys) - 1.1, y1 = Math.max(...ys) + 1.2, aw = this.w - this.pad.l - this.pad.r, ah = this.h - this.pad.t - this.pad.b, k = Math.min(aw / (x1 - x0), ah / ((y1 - y0) * EL), this.fitK * (this.early ? 1.25 : 1.6));
    if (this.tight && !this.wide) { if (this.eye) return; this.goal = this.frameAt({ x: (x0 + x1) / 2, y: (y0 + y1) / 2 }, this.baseK = this.fitK); return; } if (k < this.fitK * 1.12) return; this.baseK = k;
    this.goal = { k, x: this.pad.l + aw / 2 - (x0 + x1) / 2 * k, y: this.pad.t + ah / 2 + (y0 + y1) / 2 * k * EL };
  }
  setPad(p: Stage["pad"]) { if (JSON.stringify(p) === JSON.stringify(this.pad)) return; this.pad = p; this.fit(); this.aim(); }
  resize() { const r = this.host.getBoundingClientRect(), dpr = Math.min(2.5, devicePixelRatio || 1); if (!r.width || r.width === this.w && r.height === this.h && dpr === this.dpr) return; this.w = r.width; this.h = r.height; this.dpr = dpr; for (const c of [this.canvas, this.fx]) { c.width = Math.round(this.w * dpr); c.height = Math.round(this.h * dpr); } this.fit(true); }
  /** 整座岛正好放进界面留出来的空当。屏幕太窄、格子会小得看不清的，平时就凑近看自己那一片，别处靠拖动和小地图 */
  fit(now = false) {
    if (!this.pos.length) return; const ends = [...this.board.ports, ...Object.keys(this.seen.sea?.chips ?? {}).map(e => ({ e: +e, d: this.out(+e) }))].map(q => { const e = this.edge(q.e), a = q.d * Math.PI / 3; return { x: e.x + Math.cos(a) * .55, y: e.y + Math.sin(a) * .55 }; }), quay = this.sea?.dock ? this.berth(-1) : null; if (quay) ends.push(quay); const rim = this.sea ? this.order.map(i => this.pos[i]) : this.pos, xs = [...rim.flatMap(p => [p.x - S3, p.x + S3]), ...ends.flatMap(p => [p.x - .3, p.x + .3])], ys = [...rim.flatMap(p => [p.y - 1.1, p.y + 1.4]), ...ends.flatMap(p => [p.y - .4, p.y + .7])], b = this.box = { x0: Math.min(...xs) - .08, x1: Math.max(...xs) + .08, y0: Math.min(...ys) - .12, y1: Math.max(...ys) + .12 }, aw = this.w - this.pad.l - this.pad.r, ah = this.h - this.pad.t - this.pad.b, kx = aw / (b.x1 - b.x0), ky = ah / ((b.y1 - b.y0) * EL), all = Math.max(16, Math.min(kx, ky));
    this.wholeK = all; this.tight = all < (aw < 760 ? 37 : 30); const r = this.room(), wx = r.w / (b.x1 - b.x0), hy = r.h / ((b.y1 - b.y0) * EL); /* 小地图那一条空出来：竖屏整座岛上下都看得见，只往左右滑；横屏反过来 */ const near = Math.min(46, this.w > this.h ? wx : hy), some = Math.max(16, Math.min(wx, hy)); if (this.tight && near < all * 1.08) this.tight = false; const k = this.fitK = !this.tight ? all : this.wide ? some : near; this.goal = this.frameAt(this.eye ?? this.home(), k); this.baseK = k; this.moved = false; if (now) this.cam = { ...this.goal };
  }
  private box = { x0: 0, x1: 1, y0: 0, y1: 1 }; private wholeK = 40; private baseK = 40; /** 玩家自己拖到了哪里 */ private eye: Pt | null = null;
  /** 这块屏幕平时只看得到岛的一部分 */
  tight = false; /** 正在看全图 */ wide = false;
  /** 平时看哪儿：自己的房子那一片 */
  private home(): Pt { const own = this.seen.builds.filter(b => b.by === this.mine).map(b => this.vert(b.v)); return own.length ? { x: own.reduce((n, p) => n + p.x, 0) / own.length, y: own.reduce((n, p) => n + p.y, 0) / own.length } : { x: (this.box.x0 + this.box.x1) / 2, y: (this.box.y0 + this.box.y1) / 2 }; }
  mine = -1;
  /** 让 p 停在空当正中，但不让岛的边缘缩进屏幕里来 */
  private frameAt(p: Pt, k: number) { const r = this.room(), b = this.box, side = (v: number, lo: number, hi: number, half: number) => hi - lo <= half * 2 + .02 ? (lo + hi) / 2 : clamp(v, lo + half, hi - half); return { k, x: r.x + r.w / 2 - side(p.x, b.x0, b.x1, r.w / 2 / k) * k, y: r.y + r.h / 2 + side(p.y, b.y0, b.y1, r.h / 2 / k / EL) * k * EL }; }
  /** 摆岛的空当：有小地图的时候把它占的地方让出来，竖屏让上面一条，横屏让右边一条 */
  private room() {
    let x = this.pad.l, y = this.pad.t, w = this.w - this.pad.l - this.pad.r, h = this.h - this.pad.t - this.pad.b; if (!this.tight) return { x, y, w, h }; const b = this.box, m = this.mini?.clientWidth || (this.w < 375 ? 96 : 118); if (this.w > this.h) w -= m + 22; else { const s = Math.round(m * (b.y1 - b.y0) * EL / (b.x1 - b.x0)) + 54; y += s; h -= s; } return { x, y, w, h };
  }
  /** 屏幕正中现在是哪儿 */
  private center(): Pt { const r = this.room(); return { x: (r.x + r.w / 2 - this.cam.x) / this.cam.k, y: (this.cam.y - r.y - r.h / 2) / (this.cam.k * EL) }; }
  /** 回到平时的样子 */
  reset() { this.eye = null; this.fit(); }
  /** 看全图，或者回来 */
  overview(on: boolean) { this.wide = on; this.eye = null; this.film = null; this.fit(); }
  /** 小地图上点了一处 */
  look2(p: Pt) { this.wide = false; this.film = null; this.eye = p; const k = this.moved ? this.goal.k : null; this.fit(); if (k) { this.goal = this.frameAt(p, k); this.moved = true; } }
  /** 这条边朝海的方向，按港口的编号（东是 0，逆时针） */
  private out(e: number) { const m = this.edge(e), q = this.ashore(e, 1); return Math.round(Math.atan2(q.y - m.y, q.x - m.x) / (Math.PI / 3)); }
  /** 紧接着还有一段在同一处演（造船揭开迷雾、登岛得分），镜头先别退回去 */
  follow = false;
  /** 拍一段：几个机位依次推过去，最后回到全景。t 是从现在起的毫秒；玩家自己挪过镜头就不拍 */
  private shoot(keys: { t: number; p?: Pt; zoom?: number }[]) {
    if (this.moved || this.quiet || this.calm) return; if (this.follow && keys.length > 1 && !keys.at(-1)!.p) { const end = keys.at(-1)!.t, last = keys.at(-2)!; keys = [...keys.slice(0, -2), { ...last, t: Math.max(last.t, end - 60) }]; } const now = performance.now(), cx = this.pad.l + (this.w - this.pad.l - this.pad.r) / 2, cy = this.pad.t + (this.h - this.pad.t - this.pad.b) / 2; this.film = [{ t: now, ...this.cam }, ...keys.map(q => { if (!q.p) return { t: now + q.t, ...this.goal }; const k = this.fitK * (q.zoom ?? 1), w = clamp(((q.zoom ?? 1) - 1) / .5); if (this.tight && !this.wide) return { t: now + q.t, ...this.frameAt(q.p, k) }; return { t: now + q.t, k, x: lerp(this.goal.x, cx - q.p.x * k, w), y: lerp(this.goal.y, cy + (q.p.y * EL + .22) * k, w) }; })];
  }
  private calm = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  /** 近景要推多近：小屏多推一点，盖房子的细节才看得见 */
  private near(s: number) { return clamp(Math.min(this.w, this.h) * .40 * s / this.fitK, Math.min(1.2, this.cap), this.cap); }
  /** 镜头最多推几倍：自己动手时近一点，看别人时轻轻带一下，开局连着摆的时候几乎不动 */
  private cap = 2.4;
  private roll(now: number) {
    const f = this.film!, i = f.findIndex(q => q.t > now); if (i < 0) { this.cam = { x: f.at(-1)!.x, y: f.at(-1)!.y, k: f.at(-1)!.k }; this.film = null; return; } if (!i) return; const a = f[i - 1], b = f[i], u = clamp((now - a.t) / (b.t - a.t)), e = u * u * u * (u * (u * 6 - 15) + 10), k = a.k * (b.k / a.k) ** e, cx = this.w / 2, cy = this.h / 2, m = Math.abs(b.k - a.k) < .5 ? e : (1 / k - 1 / a.k) / (1 / b.k - 1 / a.k);
    const X = lerp((cx - a.x) / a.k, (cx - b.x) / b.k, m), Y = lerp((cy - a.y) / a.k, (cy - b.y) / b.k, m); this.cam = { k, x: cx - X * k, y: cy - Y * k };
  }
  /** 点一下就跳过正在演的这一段 */
  skip() { const d = this.done; if (!d) return false; this.close?.end(); this.done = null; this.mute = true; for (let i = 0; i < 4 && this.anims.length; i++) { const l = this.anims; this.anims = []; for (const a of l) { a.draw && !a.top && a.draw(this.g, 1, a.dur); a.end?.(); } } this.mute = false; this.film = null; this.sites.clear(); this.pop.clear(); this.lit = null; this.dirty = true; this.dim = 0; d(); return true; }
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
    const k = p.length > 1 && s.gap ? clamp(s.cam.k * Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) / s.gap, this.wholeK * .8, this.fitK * 4) : s.cam.k, r = k / s.cam.k; this.film = null; this.put({ k, x: mid.x + (s.cam.x - s.mid.x) * r, y: mid.y + (s.cam.y - s.mid.y) * r }, true);
  };
  private put(c: Stage["cam"], now = false) { const m = c.k * 3.2; c.x = clamp(c.x, this.pad.l - m + 40, this.w - this.pad.r + m - 40); c.y = clamp(c.y, this.pad.t - m + 40, this.h - this.pad.b + m - 40); this.goal = c; if (now) this.cam = { ...c }; this.moved = Math.abs(c.k / this.baseK - 1) > .06 || this.slid && !this.tight; if (this.tight) { this.eye = this.center(); } }
  private release = (e: PointerEvent) => { if (!this.down.delete(e.pointerId)) return; const p = this.spot(e), was = this.slid; if (!this.down.size) { this.slid = false; if (!was && e.type === "pointerup") this.tap(p); } this.grab(); };
  private wheel = (e: WheelEvent) => { e.preventDefault(); const p = this.spot(e), k = clamp(this.goal.k * Math.exp(-e.deltaY * .0016), this.wholeK * .8, this.fitK * 4), r = k / this.goal.k; this.put({ k, x: p.x + (this.goal.x - p.x) * r, y: p.y + (this.goal.y - p.y) * r }); };
  private hexAt(p: Pt) { let best = -1, d = 1; this.pos.forEach((q, i) => { const x = (p.x - this.cam.x) / this.cam.k - q.x, y = -(p.y - this.cam.y + TOP * this.cam.k * UP) / (this.cam.k * EL) - q.y, n = Math.max(Math.abs(x), Math.abs(x) * .5 + Math.abs(y) * S3) / S3; if (n < d) { d = n; best = i; } }); return best; }
  private spotAt(s: Spots, i: number): Pt { return s.kind === "ship" || s.kind === "loose" || s.kind === "port" || s.kind === "road" && s.wet?.includes(i) && !s.dry?.includes(i) ? this.ashore(i, s.kind === "port" ? .34 : .17) : s.kind === "road" ? this.edge(i) : this.vert(i); }
  private tap(p: Pt) {
    if ((this.film || this.close?.busy) && this.skip()) return; if (this.close?.held) { this.close.release(); return; }
    const s = this.spots; if (s?.kind === "hex") { const h = this.hexAt(p); if (s.ids.includes(h)) this.onPick?.(h); return; }
    if (s) { let best = -1, d = Math.max(24, this.cam.k * .42); for (const i of s.ids) { const q = this.spotAt(s, i), a = this.at(q.x, q.y), n = Math.hypot(a.x - p.x, a.y - p.y); if (n < d) { d = n; best = i; } } if (best >= 0) { this.onPick?.(best); return; } }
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
    const h = this.board.hexes[i], p = this.pos[i], f = this.fall[i], z = this.lift[i] + (f < 1 ? (1 - bounce(f)) * 5 : 0); if (f <= 0) return; if (f < .3) g.globalAlpha = f / .3; if (h.t === "X") { this.mist(g, i, p, now); return; }
    this.put2(g, KIND[h.t] + "-" + this.look[i], "tile", p.x, p.y, z); if (h.t === "F" && this.look[i] === 0) { const m = cache.get("sails"), n = Math.floor(now / 70) % 12, k = this.cam.k; if (m) { const s = m.width / 12, q = this.X(p.x + .45), r = this.Y(p.y + .4, z + .56); g.drawImage(m, n * s, 0, s, m.height, q - k / 2, r - k / 2, k, k); } } g.globalAlpha = 1;
  }
  /** 迷雾：两层云慢慢错动，揭开时往四面散 */
  private mist(g: CanvasRenderingContext2D, i: number, p: Pt, now: number) { const u = this.fogOut.get(i) ?? 0, a = g.globalAlpha * (1 - u); if (a <= .01) return; const t = now / 1000 + i * 1.7; g.globalAlpha = a; this.put2(g, "fog-" + this.look[i], "tile", p.x + Math.sin(t * .35) * .035, p.y, -.02 + u * .25, 1.03 + Math.sin(t * .5) * .012 + u * .35); g.globalAlpha = a * .42; this.put2(g, "fog-" + (1 - this.look[i]), "tile", p.x + Math.sin(t * .28 + 2) * .09, p.y + Math.cos(t * .22) * .05, .07 + u * .4, .92 + u * .5); g.globalAlpha = 1; }
  private beach(g: CanvasRenderingContext2D, c: { h: number; k: number; v: number }) { const u = clamp((this.fall[c.h] - .4) / .6), p = this.pos[c.h]; if (u <= 0) return; g.globalAlpha = u; this.put2(g, `coast${c.k}-${c.v}`, "coast", p.x, p.y, 0); g.globalAlpha = 1; }
  private token(g: CanvasRenderingContext2D, i: number) {
    const n = this.board.hexes[i].n, u = this.tok[i]; if (!n || u <= 0) return; const p = this.pos[i], z = TOP + this.lift[i], hot = this.glow[i], off = this.seen.robber === i && !this.hop;
    if (hot > 0) { g.save(); g.globalCompositeOperation = "lighter"; const a = this.at(p.x, p.y, z), k = this.cam.k, r = k * (.5 + .25 * hot), q = g.createRadialGradient(a.x, a.y, k * .2, a.x, a.y, r); q.addColorStop(0, `rgba(255,214,110,${.75 * hot})`); q.addColorStop(1, "rgba(255,190,60,0)"); g.fillStyle = q; g.beginPath(); g.ellipse(a.x, a.y, r, r * EL, 0, 0, 7); g.fill(); g.restore(); }
    if (off) g.globalAlpha = .62; this.put2(g, "token-" + n, "token", p.x, p.y, z + (u < 1 ? (1 - out(u)) * 1.2 : 0), (u < 1 ? back(u) : 1) * (1 + hot * .16) * 1.24); g.globalAlpha = 1;
  }
  private pier(g: CanvasRenderingContext2D, q: Port, now: number) {
    const u = this.piers * this.born("p" + q.e, now); if (u <= 0) return; const p = this.edge(q.e), a = q.d * Math.PI / 3, dx = Math.cos(a), dy = Math.sin(a); g.globalAlpha = clamp(u); this.put2(g, "pier" + q.d, "pier", p.x + dx * (1 - u) * .5, p.y + dy * (1 - u) * .5, 0); g.globalAlpha = 1;
  }
  /** 平台上立一块圆木牌：换什么、几换一。船和房子都画完了才画它，那条边停了船就再往外让一步，任何时候都读得到 */
  private plate(g: CanvasRenderingContext2D, q: Port, now: number) {
    const u = this.piers * this.born("p" + q.e, now), sc = (u < 1 ? back(clamp(u)) : 1) * 1.12 * clamp(36 / this.cam.k, 1, 1.35); if (u <= 0 || this.cam.k * sc < 6) return; const p = this.edge(q.e), a = q.d * Math.PI / 3, d = .55 + (this.seen.sea?.ships[q.e] === undefined ? 0 : .28); this.board2(g, q.t, p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, .10 + Math.sin(now / 900 + q.e) * .012, sc);
  }
  private board2(g: CanvasRenderingContext2D, t: Port["t"], x: number, y: number, z: number, sc: number) {
    this.put2(g, "sign-" + (t < 0 ? 5 : t), "sign", x, y, z, sc); const c = this.at(x, y, z + .36 * sc), r = this.cam.k * sc * .265; g.save(); g.translate(c.x, c.y); g.fillStyle = "#2f1a0b"; g.textAlign = "center"; g.textBaseline = "middle";
    if (t < 0) { g.font = `800 ${r * 1.0}px "CT Title", Georgia, serif`; g.fillText("3:1", 0, r * .06); } else { const m = this.sprite(ICON[t], r * 1.5); if (m) g.drawImage(m, -r * .74, -r * 1.06, r * 1.48, r * 1.48); g.font = `800 ${r * .74}px "CT Title", Georgia, serif`; g.lineWidth = r * .2; g.lineJoin = "round"; g.strokeStyle = "#fff6dc"; g.strokeText("2:1", 0, r * .56); g.fillText("2:1", 0, r * .56); } g.restore();
  }
  private born(key: string, now: number) { const a = this.pop.get(key); if (!a) return 1; const u = (now - a.at) / a.dur; if (u >= 1) { this.pop.delete(key); return 1; } return Math.max(0, u); }
  /** 只露出图的一截：from 到 to 是从下往上的比例 */
  private slice(g: CanvasRenderingContext2D, name: string, kind: Kind, q: Pt, z: number, s: number, from: number, to: number) {
    if (to <= from) return; const [bw, bh, up] = BOX[kind], k = this.cam.k * s, m = this.sprite(name, bw * k); if (!m) return; const M = m as HTMLCanvasElement, w = bw * k, h = bh * k, x = this.X(q.x) - w / 2, y = this.Y(q.y, z) - up * k * UP - h / 2; g.drawImage(m, 0, M.height * (1 - to), M.width, M.height * (to - from), x, y + h * (1 - to), w, h * (to - from));
  }
  /** 墙一层层砌到顶，最上面一截是虚边，不留硬口子 */
  private rise(g: CanvasRenderingContext2D, name: string, kind: Kind, q: Pt, s: number, u: number) {
    if (u <= 0) return; if (u >= 1) { this.slice(g, name, kind, q, TOP, s, 0, 1); return; } const N = 8, d = .11, to = u * (1 + d) - d; this.slice(g, name, kind, q, TOP, s, 0, Math.max(0, to)); const a = g.globalAlpha;
    for (let i = 0; i < N; i++) { const lo = Math.max(0, to + i / N * d), hi = Math.min(1, to + (i + 1) / N * d); g.globalAlpha = a * (1 - (i + .5) / N); this.slice(g, name, kind, q, TOP, s, lo, hi); } g.globalAlpha = a;
  }
  /** 一座房子从打地基到封顶：木架、砌墙、盖屋顶；升级时先围起脚手架，把老屋拆了重起 */
  private site(g: CanvasRenderingContext2D, q: Pt, c: string, u: number, city: boolean) {
    const S = (a: number, b: number) => clamp((u - a) / (b - a)), kind = city ? "city" as const : "settlement" as const, s = BIG[kind], name = kind + "-" + c;
    if (city) {
      if (u < .27) { this.put2(g, "settlement-" + c, "settlement", q.x, q.y, TOP, BIG.settlement, 1 - .5 * inOut(S(.19, .27))); this.slice(g, "scaf-a", "settlement", q, TOP, BIG.settlement * 1.12, 0, out(S(.09, .19))); return; }
      const raw = S(.27, .42), wall = S(.44, .72); if (wall < 1) this.slice(g, "shell", "city", q, TOP, s, 0, lerp(.22, 1, out(raw))); this.rise(g, name, "city", q, s, inOut(wall));
      const up2 = out(S(.30, .44)), down = inOut(S(.74, .82)); if (up2 > 0 && down < 1) { g.globalAlpha = 1 - down; this.slice(g, "scaf-b", "city", { x: q.x, y: q.y - .02 }, TOP, s, 0, up2); g.globalAlpha = 1; } return;
    }
    const raw = S(.10, .32), wall = S(.34, .65); if (wall < 1) this.slice(g, "frame", "settlement", q, TOP + (1 - bounce(S(0, .12))) * .8, s, 0, lerp(.42, 1, out(raw))); this.rise(g, name, "settlement", q, s, inOut(wall));
    const up2 = out(S(.22, .34)), down = inOut(S(.68, .78)); if (up2 > 0 && down < 1) { g.globalAlpha = 1 - down; this.slice(g, "scaf-a", "settlement", { x: q.x, y: q.y - .02 }, TOP, s, 0, up2); g.globalAlpha = 1; }
  }
  /** 路是一段一段铺过去的 */
  private lay(g: CanvasRenderingContext2D, e: number, c: string, u: number, z = 0) {
    const q = this.edge(e), t = this.turnOf(e), name = `road${t}-${c}`; if (u >= 1) { this.put2(g, name, "road", q.x, q.y, TOP + z, 1.1); return; }
    const a = t === 0 ? Math.PI / 2 : t === 1 ? Math.PI / 6 : -Math.PI / 6, N = 7, ax = Math.cos(a), ay = Math.sin(a) * EL, k = this.cam.k; for (let i = 0; i < N; i++) { const v = clamp((u * 1.35 - i / N * .85) / .5); if (v <= 0) continue; const h = (1 - bounce(v)) * .7, o = this.at(q.x, q.y, TOP + h), f = (n: number) => (n / N - .5) * .86 * k, x0 = i ? f(i) : -k, x1 = i < N - 1 ? f(i + 1) : k; g.save(); g.globalAlpha = clamp(v * 4); g.beginPath(); const P = (d: number, w: number) => g.lineTo(o.x + ax * d - ay * w, o.y - ay * d - ax * w); P(x0, -k); P(x1, -k); P(x1, k); P(x0, k); g.closePath(); g.clip(); this.put2(g, name, "road", q.x, q.y, TOP + h, 1.1); g.restore(); }
  }
  private hopAt = 0; private hopBy = -1;
  private pieces(g: CanvasRenderingContext2D, now: number) {
    const list: { y: number; f: () => void }[] = [];
    for (const [e, p] of Object.entries(this.seen.roads)) { const q = this.edge(+e), u = this.born("r" + e, now); if (!u) continue; list.push({ y: q.y + 99, f: () => this.lay(g, +e, COLORS[p], u) }); }
    for (const b of this.seen.builds) { const q = this.vert(b.v), a = this.sites.get(b.v); if (a && a.at > now) continue; list.push({ y: q.y, f: () => { const kind = b.city ? "city" as const : "settlement" as const; if (a) { const u = (now - a.at) / a.dur; if (u < 1) { const end = a.city ? .73 : .66; if (u < end) { this.site(g, q, COLORS[b.by], Math.max(0, u), a.city); return; } const w = clamp((u - end) / (1 - end)); this.put2(g, kind + "-" + COLORS[b.by], kind, q.x, q.y, TOP, BIG[kind], 1 + Math.sin(w * Math.PI * 3.5) * .10 * (1 - w) ** 2); if (u < end + .1) this.site(g, q, COLORS[b.by], u, a.city); this.sheen(g, q, kind, clamp((w - .25) / .5), COLORS[b.by]); return; } this.sites.delete(b.v); } const j = this.hopBy === b.by ? Math.max(0, Math.sin((now - this.hopAt) / 210 + b.v * 1.7)) * .13 : 0; this.put2(g, kind + "-" + COLORS[b.by], kind, q.x, q.y, TOP + j, BIG[kind], 1 + j * .2); } }); }
    this.seaPieces(list, now);
    if (this.tok[this.dry[0] ?? 0] !== 0 && this.seen.robber >= 0) list.push({ y: this.robber.y - .01, f: () => { const a = this.at(this.robber.x, this.robber.y); if (this.robber.z > .02) { g.fillStyle = "rgba(10,20,20,.28)"; g.beginPath(); g.ellipse(a.x, a.y, this.cam.k * .18, this.cam.k * .12, 0, 0, 7); g.fill(); } this.put2(g, "robber", "robber", this.robber.x, this.robber.y, TOP + this.robber.z, 1.24 * this.robber.s, this.squat); } });
    list.sort((a, b) => b.y - a.y); for (const x of list) x.f();
  }
  private crown: { p: number; w: string } | null = null; /** 岛南边的一片空海，奇观单独立在这里 */ private offshore(): Pt { return { x: this.pos.reduce((a, p) => a + p.x, 0) / this.pos.length, y: Math.min(...this.pos.map(p => p.y)) - 3.1 }; }
  private squat = 1;
  /** 一条船：水线上一圈白沫，船身跟着浪晃 */
  private hull(g: CanvasRenderingContext2D, q: Pt, name: string, now: number, seed: number, o: { u?: number; z?: number; tilt?: number; alpha?: number; kind?: "ship" | "pirate" } = {}) {
    const kind = o.kind ?? "ship", [bw, bh, up] = BOX[kind], k = this.cam.k * (kind === "ship" ? 1.12 : 1), u = o.u ?? 1, s = u < 1 ? .35 + .65 * back(clamp(u / .7)) : 1, m = this.sprite(name, bw * k * s); if (!m) return; const a = this.at(q.x, q.y, 0), rock = Math.sin(now / 760 + seed * 1.9), z = (o.z ?? 0) + rock * .012, R = k * (kind === "pirate" ? .44 : .33) * s;
    if ((o.z ?? 0) < .3 && (o.alpha ?? 1) > .3) { g.fillStyle = "rgba(4,38,54,.26)"; g.beginPath(); g.ellipse(a.x + k * .06, a.y + k * .02, R * 1.05, R * .50, 0, 0, 7); g.fill(); g.strokeStyle = `rgba(236,255,252,${.38 + .16 * rock})`; g.lineWidth = Math.max(1, k * .028); g.beginPath(); g.ellipse(a.x, a.y + k * .01, R * (1 + .06 * rock), R * (.46 + .03 * rock), 0, 0, 7); g.stroke(); }
    g.save(); g.globalAlpha = (o.alpha ?? 1) * clamp(u * 4); g.translate(a.x, a.y - z * k * UP); g.rotate(rock * .028 + (o.tilt ?? 0)); g.drawImage(m, -bw * k * s / 2, -bh * k * s / 2 - up * k * UP * s + k * .03, bw * k * s, bh * k * s); g.restore();
  }
  private seaPieces(list: { y: number; f: () => void }[], now: number) {
    const w = this.seen.sea, S = this.sea, g = this.g; if (!w || !S || this.tok[this.dry[0] ?? 0] === 0) return; const k = this.cam.k, own = new Set(this.seen.builds.map(b => b.v)), t = now / 1000;
    for (const [e, p] of Object.entries(w.ships)) { if (this.hidden.has(+e)) continue; const q = this.ashore(+e, .17), u = this.born("s" + e, now); if (u) list.push({ y: q.y - .02, f: () => this.hull(g, q, `${w.war.includes(+e) ? "war" : "ship"}${this.turnOf(+e)}-${COLORS[p]}`, now, +e, { u }) }); }
    const c = this.corsair; if (c) list.push({ y: c.y - .05, f: () => this.hull(g, c, this.corsairName, now, 3, { kind: "pirate" }) });
    for (const [e, x] of Object.entries(w.chips)) { const q = this.ashore(+e, .36), z = .05 + Math.sin(t * 1.4 + +e) * .025; list.push({ y: q.y, f: () => { const a = this.at(q.x, q.y, 0); g.fillStyle = "rgba(4,38,54,.28)"; g.beginPath(); g.ellipse(a.x, a.y, k * .19, k * .08, 0, 0, 7); g.fill(); if (x.k === "vp") this.put2(g, "mark-vp", "mark", q.x, q.y, z, 1.25); else if (x.k === "port") this.board2(g, x.t, q.x, q.y, z, .92); else { const m = this.sprite("dev-back", k * .34); if (m) { const b = this.at(q.x, q.y, z + .22); g.save(); g.translate(b.x, b.y); g.rotate(Math.sin(t * 1.1 + +e) * .08); g.drawImage(m, -k * .18, -k * .25, k * .36, k * .49); g.restore(); } } } }); }
    S.towns.forEach((o, i) => { const q = this.vert(o.v), n = w.stock[i]; list.push({ y: q.y - .02, f: () => { const z = Math.max(1, 38 / k); if (!n) g.globalAlpha = .62; this.put2(g, "village", "village", q.x, q.y, TOP - .03, 1.15); this.put2(g, "token-" + o.n, "token", q.x - .02, q.y - .33, TOP, Math.min(.86, .62 * z) * (1 + (this.townGlow.get(i) ?? 0) * .35)); g.globalAlpha = 1; const b = this.at(q.x + .27, q.y - .22, TOP + .05), m = this.sprite("cloth", k * .30 * z); if (m && n) g.drawImage(m, b.x - k * .15 * z, b.y - k * .18 * z, k * .30 * z, k * .30 * z); g.font = `800 ${k * .20 * z}px "CT Title", Georgia, serif`; g.textAlign = "center"; g.textBaseline = "middle"; g.lineWidth = k * .06 * z; g.lineJoin = "round"; g.strokeStyle = "#3a2212"; g.fillStyle = n ? "#fff6dc" : "#cdbb99"; g.strokeText(n ? String(n) : "空", b.x + k * .14 * z, b.y + k * .06 * z); g.fillText(n ? String(n) : "空", b.x + k * .14 * z, b.y + k * .06 * z); } }); });
    S.forts.forEach((v, p) => { const n = w.lairs[p]; if (!n) return; const q = this.vert(v); list.push({ y: q.y, f: () => { for (let i = 0; i < n; i++) this.put2(g, "lair", "lair", q.x + .30, q.y - .20, TOP + i * .06, .72); this.put2(g, "fort-" + COLORS[p], "fort", q.x, q.y, TOP, 1.08); } }); });
    S.beach.forEach((v, p) => { if (own.has(v)) return; const q = this.vert(v); list.push({ y: q.y, f: () => this.put2(g, "beach-" + COLORS[p], "beach", q.x, q.y, TOP - .02, .92) }); });
    const pins = [["wall", S.wall], ["bridge", S.bridge], ["light", S.light], ...(this.early ? [["x", S.cross] as const] : [])] as const; for (const [n, vs] of pins) for (const v of vs) { if (own.has(v)) continue; const q = this.vert(v); list.push({ y: q.y, f: () => this.put2(g, "mark-" + n, "mark", q.x, q.y, TOP - .06, n === "x" ? .9 : 1.0) }); }
  }
  private corsairName = "pirate"; private townGlow = new Map<number, number>();
  private sheet: HTMLCanvasElement | null = null;
  /** 完工时一道光从左扫到右，只扫在房子身上 */
  private sheen(g: CanvasRenderingContext2D, q: Pt, kind: "city" | "settlement", u: number, c: string) {
    if (u <= 0 || u >= 1) return; const [bw, bh, up] = BOX[kind], k = this.cam.k * BIG[kind], m = this.sprite(kind + "-" + c, bw * k); if (!m) return; const w = Math.max(1, Math.round(bw * k * this.dpr)), h = Math.max(1, Math.round(bh * k * this.dpr)), o = this.sheet ??= document.createElement("canvas"); if (o.width !== w || o.height !== h) { o.width = w; o.height = h; } const x = o.getContext("2d")!; x.globalCompositeOperation = "source-over"; x.clearRect(0, 0, w, h); x.drawImage(m, 0, 0, w, h); x.globalCompositeOperation = "source-in"; const p = lerp(-.3, 1.3, u) * w, l = x.createLinearGradient(p - w * .22, 0, p + w * .22, h * .25); l.addColorStop(0, "rgba(255,240,190,0)"); l.addColorStop(.5, "rgba(255,246,214,.5)"); l.addColorStop(1, "rgba(255,240,190,0)"); x.fillStyle = l; x.fillRect(0, 0, w, h);
    g.save(); g.globalCompositeOperation = "lighter"; g.drawImage(o, this.X(q.x) - bw * k / 2, this.Y(q.y, TOP) - up * k * UP - bh * k / 2, bw * k, bh * k); g.restore();
  }
  private marks(g: CanvasRenderingContext2D, now: number) {
    const s = this.spots; if (!s) return; const k = this.cam.k, beat = .5 + .5 * Math.sin(now / 260);
    if (s.kind === "hex") { for (const h of s.ids) { const on = s.on === h, p = this.pos[h]; if (!on) continue; g.lineWidth = Math.max(3, k * .075); g.strokeStyle = "#fff3c9"; this.hexPath(g, p, .93); g.stroke(); g.fillStyle = "rgba(20,14,30,.34)"; g.fill(); } return; }
    const tint = TINT[s.seat];
    for (const i of s.ids) {
      const on = s.on === i, q = this.spotAt(s, i), wet = s.kind === "ship" || s.kind === "road" && !!s.wet?.includes(i) && !s.dry?.includes(i);
      if (on) { const z = TOP + .06 + beat * .06; if (wet) this.hull(g, q, `ship${this.turnOf(i)}-${COLORS[s.seat]}`, now, i, { z: .06 + beat * .05, alpha: .92 }); else if (s.kind === "loose") this.halo(g, q, "#fff6d6", beat); else if (s.kind === "port") this.board2(g, s.port ?? -1, q.x, q.y, .12 + beat * .04, 1.12); else if (s.kind === "road") this.lay(g, i, COLORS[s.seat], 1, z - TOP); else this.put2(g, (s.kind === "city" ? "city-" : "settlement-") + COLORS[s.seat], s.kind === "city" ? "city" : "settlement", q.x, q.y, z, s.kind === "city" ? BIG.city : BIG.settlement); const a = this.at(q.x, q.y); g.strokeStyle = "#fff6d6"; g.lineWidth = Math.max(2, k * .05); g.beginPath(); g.ellipse(a.x, a.y, k * (.34 + beat * .05), k * (.34 + beat * .05) * EL, 0, 0, 7); g.stroke(); continue; }
      const dim = s.on !== null ? .5 : 1; g.globalAlpha = dim; if (s.kind === "loose") { this.halo(g, q, tint, beat); g.globalAlpha = 1; continue; } if (s.kind === "port") { const a = this.at(q.x, q.y, 0), r = k * (.15 + beat * .03); g.fillStyle = "rgba(20,24,20,.5)"; g.beginPath(); g.ellipse(a.x, a.y + r * .2, r * 1.2, r * EL * 1.2, 0, 0, 7); g.fill(); g.fillStyle = "#fffaf0"; g.beginPath(); g.ellipse(a.x, a.y, r, r * EL, 0, 0, 7); g.fill(); g.fillStyle = "#d59a2a"; g.beginPath(); g.ellipse(a.x, a.y, r * .55, r * .55 * EL, 0, 0, 7); g.fill(); g.globalAlpha = 1; continue; }
      if (s.kind === "road" || s.kind === "ship") { const e = this.T.edges[i], a = this.vert(e.a), b = this.vert(e.b), m = .22, c = this.edge(i), ox = q.x - c.x, oy = q.y - c.y, z = wet ? 0 : TOP, A = this.at(lerp(a.x, b.x, m) + ox, lerp(a.y, b.y, m) + oy, z), B = this.at(lerp(b.x, a.x, m) + ox, lerp(b.y, a.y, m) + oy, z); g.lineCap = "round"; if (wet) g.setLineDash([k * .001, k * .185]); g.strokeStyle = "rgba(20,24,20,.55)"; g.lineWidth = k * (.20 + beat * .02); g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(B.x, B.y); g.stroke(); g.strokeStyle = "#fffaf0"; g.lineWidth = k * (.145 + beat * .02); g.stroke(); g.strokeStyle = tint; g.lineWidth = k * .075; g.stroke(); g.setLineDash([]); }
      else { const a = this.at(q.x, q.y), r = k * (.17 + beat * .03); if (s.kind === "city") { g.strokeStyle = "#fffaf0"; g.lineWidth = k * .06; g.beginPath(); g.ellipse(a.x, a.y, r * 2.1, r * 2.1 * EL, 0, 0, 7); g.stroke(); g.globalAlpha = 1; continue; } g.fillStyle = "rgba(20,24,20,.5)"; g.beginPath(); g.ellipse(a.x, a.y + r * .2, r * 1.18, r * 1.18 * EL, 0, 0, 7); g.fill(); g.fillStyle = "#fffaf0"; g.beginPath(); g.ellipse(a.x, a.y, r, r * EL, 0, 0, 7); g.fill(); g.fillStyle = tint; g.beginPath(); g.ellipse(a.x, a.y, r * .55, r * .55 * EL, 0, 0, 7); g.fill(); } g.globalAlpha = 1;
    }
  }
  private halo(g: CanvasRenderingContext2D, q: Pt, c: string, beat: number) { const a = this.at(q.x, q.y, 0), r = this.cam.k * (.40 + beat * .05); g.lineWidth = Math.max(4, this.cam.k * .10); g.strokeStyle = "rgba(20,24,20,.45)"; g.beginPath(); g.ellipse(a.x, a.y, r, r * EL * .8, 0, 0, 7); g.stroke(); g.lineWidth = Math.max(2.5, this.cam.k * .06); g.strokeStyle = c; g.stroke(); }
  private hexPath(g: CanvasRenderingContext2D, p: Pt, s: number) { g.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3, q = this.at(p.x + Math.cos(a) * s, p.y + Math.sin(a) * s); if (i) g.lineTo(q.x, q.y); else g.moveTo(q.x, q.y); } g.closePath(); }
  private sky(g: CanvasRenderingContext2D, now: number) {
    // 云影慢慢扫过岛，几只海鸥绕着飞
    const k = this.cam.k, t = now / 1000; for (let i = 0; i < 2; i++) { const x = ((t * .16 + i * 9) % 20) - 10, y = i * 3.4 - 1.5, a = this.at(x, y), r = k * (2.3 + i * .6), q = g.createRadialGradient(0, 0, 0, 0, 0, r); q.addColorStop(0, "rgba(6,24,48,.20)"); q.addColorStop(.45, "rgba(6,24,48,.13)"); q.addColorStop(1, "rgba(6,24,48,0)"); g.save(); g.translate(a.x, a.y); g.scale(1, .55); g.fillStyle = q; g.fillRect(-r, -r, r * 2, r * 2); g.restore(); }
    if (!this.sea) for (const [i, dir] of [[0, 1], [1, -1]] as const) { const R = Math.max(...this.pos.map(p => Math.hypot(p.x, p.y))) + 2.35 + i * .5, u = t * .035 * dir + i * 2.4 + .6, x = Math.cos(u) * R, y = Math.sin(u) * R * 1.12; this.boat(g, x, y, i, t + i * 3, -Math.sin(u) * dir < 0); }
    for (const b of this.gulls) { const a = b.s + t * b.v, x = Math.cos(a) * b.r, y = Math.sin(a) * b.r * .8, p = this.at(x, y, b.h), q = this.at(x, y, 0), s = k * .13, flap = Math.sin(t * 6 + b.s * 3) * (Math.sin(t * .7 + b.s) > -.2 ? 1 : .1), dir = -Math.sin(a) > 0 ? 1 : -1; g.fillStyle = "rgba(5,40,55,.16)"; g.beginPath(); g.ellipse(q.x, q.y, s * .8, s * .25, 0, 0, 7); g.fill(); g.strokeStyle = "#fdfdf8"; g.lineWidth = Math.max(1.2, s * .24); g.lineCap = "round"; g.lineJoin = "round"; g.beginPath(); g.moveTo(p.x - s * 1.25, p.y - s * .55 * flap); g.quadraticCurveTo(p.x - s * .5, p.y - s * (.35 + .3 * flap), p.x, p.y); g.quadraticCurveTo(p.x + s * .5, p.y - s * (.35 + .3 * flap), p.x + s * 1.25, p.y - s * .55 * flap); g.stroke(); g.fillStyle = "#fdfdf8"; g.beginPath(); g.ellipse(p.x + dir * s * .1, p.y + s * .06, s * .38, s * .17, 0, 0, 7); g.fill(); }
    // 有人家的地方冒炊烟
    for (const b of this.seen.builds) { if (this.sites.has(b.v)) continue; const q = this.vert(b.v), n = b.city ? 2 : 1; for (let j = 0; j < 4; j++) { const u = (t * .22 + j / 4 + b.v * .37) % 1, a = this.at(q.x + (n === 2 ? .21 : -.13) + u * .16 + Math.sin(u * 5 + b.v) * .02, q.y + .06, TOP + (b.city ? .66 : .56) + u * .5); const R = k * (.045 + u * .10), l = g.createRadialGradient(a.x, a.y, 0, a.x, a.y, R); l.addColorStop(0, `rgba(255,255,255,${.5 * Math.sin(u * Math.PI)})`); l.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = l; g.beginPath(); g.arc(a.x, a.y, R, 0, 7); g.fill(); } }
  }
  /** 远处慢慢绕岛的小帆船 */
  private boat(g: CanvasRenderingContext2D, x: number, y: number, i: number, t: number, flip: boolean) {
    const m = cache.get("boat" + i); if (!m) return; const p = this.at(x, y, Math.sin(t * 1.3) * .02), k = this.cam.k; g.save(); g.translate(p.x, p.y); g.rotate(Math.sin(t * 1.1) * .035); if (flip) g.scale(-1, 1); g.fillStyle = "rgba(230,255,252,.30)"; g.beginPath(); g.ellipse(0, k * .05, k * .36, k * .10, 0, 0, 7); g.fill(); g.drawImage(m, -k * .5, -k * .72, k, k * 1.07); g.restore();
  }
  private frame = (now: number) => {
    if (this.dead) return; this.raf = requestAnimationFrame(this.frame); const busy = this.anims.length || this.bits.length || this.down.size || this.dice || this.pop.size || this.film || this.close?.busy || this.sites.size || this.hopBy >= 0 || Math.abs(this.cam.k - this.goal.k) > .05 || Math.hypot(this.cam.x - this.goal.x, this.cam.y - this.goal.y) > .3; if (!busy && now - this.last < 32) return; const dt = Math.min(60, now - this.last); this.last = now; if (!this.pos.length || !this.w) return;
    if (this.film) this.roll(now); const e = this.film ? 0 : 1 - Math.exp(-dt / 110); this.cam.x += (this.goal.x - this.cam.x) * e; this.cam.y += (this.goal.y - this.cam.y) * e; this.cam.k += (this.goal.k - this.cam.k) * e;
    const g = this.g, d = this.dpr; g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, this.w, this.h); if (this.shake > .1) { this.shake *= Math.exp(-dt / 90); g.translate((Math.random() - .5) * this.shake, (Math.random() - .5) * this.shake); }
    const c3 = this.close, deep = !!c3?.busy && c3.draw(now); if (this.veil && !c3?.busy) { this.veil = false; if (c3?.slow) { this.close = null; c3.free(); Stage.flat(true); } } const live = this.anims.filter(a => now >= a.from); if (deep) return this.tail(live, now);
    this.water.count = Math.min(48, this.dry.length); this.dry.forEach((h, i) => { const p = this.pos[h]; if (i > 47) return; this.water.hx[i * 3] = p.x; this.water.hx[i * 3 + 1] = p.y; this.water.hx[i * 3 + 2] = this.fall[h] >= .36 ? 1 : 0; }); this.water.draw(this.w, this.h, Math.min(1, 900 / Math.max(this.w, this.h)), this.cam.x, this.cam.y, this.cam.k, (now - this.t0) / 1000 + 20);
    if (this.sea) this.chart(g);
    for (const q of [...this.board.ports].sort((a, b) => this.edge(b.e).y - this.edge(a.e).y)) if (this.edge(q.e).y > 0) this.pier(g, q, now);
    for (const c of this.shore) if (c.k !== 4 && c.k !== 5) this.beach(g, c); for (const i of this.order) this.tile(g, i, now); for (const c of this.shore) if (c.k === 4 || c.k === 5) this.beach(g, c); for (const q of this.board.ports) if (this.edge(q.e).y <= 0) this.pier(g, q, now);
    if (this.hop || this.fall[this.seen.robber] === 1) { const h = this.seen.robber; if (!this.hop && h >= 0) { this.hexPath(g, this.pos[h], .92); g.fillStyle = "rgba(28,20,44,.26)"; g.fill(); } }
    if (this.spots?.kind === "road" || this.spots?.kind === "ship") this.marks(g, now); for (const i of this.order) this.token(g, i); this.trail(g, now); this.pieces(g, now); for (const q of [...this.board.ports].sort((a, b) => this.edge(b.e).y - this.edge(a.e).y)) this.plate(g, q, now); if (this.spots?.kind !== "road" && this.spots?.kind !== "ship") this.marks(g, now); this.sky(g, now);
    for (const a of live) if (!a.top) a.draw?.(g, clamp((now - a.from) / a.dur), now - a.from); this.sparks(g, now, dt, false);
    const close = clamp((this.cam.k / this.fitK - 1.12) / .9) * (this.film ? 1 : 0), v = Math.max(close * .55, this.dim); if (v > .01) { const x = this.pad.l + (this.w - this.pad.l - this.pad.r) / 2, y = this.pad.t + (this.h - this.pad.t - this.pad.b) / 2, r = Math.min(this.w, this.h) * .36, q = g.createRadialGradient(x, y, r, x, y, Math.max(this.w, this.h) * .72); q.addColorStop(0, "rgba(6,16,30,0)"); q.addColorStop(1, `rgba(6,16,30,${v})`); g.fillStyle = q; g.fillRect(-20, -20, this.w + 40, this.h + 40); }
    this.tail(live, now);
  };
  /** 海图上淡淡的六角格，数得出船要走几段 */
  private chart(g: CanvasRenderingContext2D) { g.lineWidth = Math.max(1, this.cam.k * .022); g.strokeStyle = "rgba(226,252,250,.20)"; this.board.hexes.forEach((h, i) => { if (h.t !== "S" || this.piers < 1) return; this.hexPath(g, this.pos[i], .985); g.stroke(); }); }
  /** 最上面一层（飞的牌、骰子、彩纸），再把演完的收走 */
  private tail(live: Anim[], now: number) {
    this.chartlet(now); const d = this.dpr, f = this.f; f.setTransform(d, 0, 0, d, 0, 0); if (this.dirty || live.some(a => a.top) || this.dice || this.bits.some(b => b.paper)) { f.clearRect(0, 0, this.w, this.h); this.dirty = false; for (const a of live) if (a.top) { a.draw?.(f, clamp((now - a.from) / a.dur), now - a.from); this.dirty = true; } if (this.dice) { this.drawDice(f, now); this.dirty = true; } this.sparks(f, now, 0, true); if (this.bits.some(b => b.paper)) this.dirty = true; }
    const over = this.anims.filter(a => now >= a.from + a.dur); if (over.length) { this.anims = this.anims.filter(a => !over.includes(a)); for (const a of over) a.end?.(); }
  }
  private dirty = false;
  /** 小地图：整座岛、各家的房子和船、现在看的是哪一块 */
  mini: HTMLCanvasElement | null = null; private miniAt = 0; private miniK = { k: 1, x: 0, y: 0 };
  private chartlet(now: number) {
    const c = this.mini, off = !!this.close?.busy; if (c?.parentElement && c.parentElement.dataset.off !== String(off)) { c.parentElement.dataset.off = String(off); c.parentElement.style.opacity = off ? "0" : "1"; c.parentElement.style.pointerEvents = off ? "none" : ""; } if (!c || off || now - this.miniAt < 90 || !c.clientWidth) return; this.miniAt = now; const d = this.dpr, W = c.clientWidth, b = this.box, H = Math.round(W * (b.y1 - b.y0) * EL / (b.x1 - b.x0)); if (c.height !== Math.round(H * d) || c.width !== Math.round(W * d)) { c.width = Math.round(W * d); c.height = Math.round(H * d); c.style.height = H + "px"; }
    const g = c.getContext("2d")!, k = W / (b.x1 - b.x0), X = (x: number) => (x - b.x0) * k, Y = (y: number) => (b.y1 - y) * k * EL, beat = .5 + .5 * Math.sin(now / 220); this.miniK = { k, x: b.x0, y: b.y1 }; g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = "#1b6f8c"; g.fillRect(0, 0, W, H); const C = { W: "#2f7440", H: "#c0633c", P: "#93c24c", F: "#e8b53a", M: "#8d95a3", D: "#e2c98c", G: "#f3cf4a", X: "#dfe9ee", S: "" };
    const hex = (p: Pt, s: number) => { g.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; g.lineTo(X(p.x + Math.cos(a) * s), Y(p.y + Math.sin(a) * s)); } g.closePath(); }; for (const i of this.dry) { hex(this.pos[i], 1.14); g.fillStyle = "#e9d7a6"; g.fill(); } for (const i of this.order) { hex(this.pos[i], .95); g.fillStyle = C[this.board.hexes[i].t]; g.fill(); if (this.glow[i] > .02) { g.fillStyle = `rgba(255,246,190,${this.glow[i]})`; g.fill(); } }
    const dot = (p: Pt, r: number, c: string) => { g.beginPath(); g.arc(X(p.x), Y(p.y), r, 0, 7); g.fillStyle = "#2a190c"; g.fill(); g.beginPath(); g.arc(X(p.x), Y(p.y), r - .9, 0, 7); g.fillStyle = c; g.fill(); }; for (const [e, p] of Object.entries(this.seen.sea?.ships ?? {})) dot(this.ashore(+e, .17), 1.9, TINT[p]); for (const q of this.seen.builds) dot(this.vert(q.v), q.city ? 3.6 : 2.8, TINT[q.by]); const s = this.spots; if (s && s.kind !== "hex") for (const i of s.ids) { const p = this.spotAt(s, i); g.beginPath(); g.arc(X(p.x), Y(p.y), 2 + beat * .8, 0, 7); g.fillStyle = "#fffbe8"; g.fill(); }
    const m = this.center(), r = this.room(), w = r.w / this.cam.k / 2, h = r.h / this.cam.k / EL / 2, l = Math.max(1.2, X(m.x - w)), t = Math.max(1.2, Y(m.y + h)); g.lineWidth = 2; g.strokeStyle = "#fff6dc"; g.strokeRect(l, t, Math.min(W - 1.2, X(m.x + w)) - l, Math.min(H - 1.2, Y(m.y - h)) - t);
  }
  /** 手指在小地图上的位置是岛上哪里 */
  miniAtPt(x: number, y: number) { this.look2({ x: this.miniK.x + x / this.miniK.k, y: this.miniK.y - y / (this.miniK.k * EL) }); }
  private sparks(g: CanvasRenderingContext2D, now: number, dt: number, paper: boolean) {
    if (!this.bits.length) return; for (const b of this.bits) { if (!!b.paper !== paper) continue; const u = (now - b.at) / b.life; if (u < 0 || u > 1) continue; const s = (now - b.at) / 1000;
      if (paper) { const x = b.x + b.vx * s + Math.sin(s * 4 + (b.spin ?? 0)) * 14, y = b.y + b.vy * s + b.g * s * s / 2; g.save(); g.translate(x, y); g.rotate(s * (b.spin ?? 1)); g.scale(1, Math.cos(s * 7 + (b.spin ?? 0))); g.globalAlpha = u > .8 ? (1 - u) * 5 : 1; g.fillStyle = b.c; g.fillRect(-b.r, -b.r * .6, b.r * 2, b.r * 1.2); g.restore(); continue; }
      const z = Math.max(TOP, b.z + b.vz * s - b.g * s * s / 2), a = this.at(b.x + b.vx * s, b.y + b.vy * s, z); g.globalAlpha = (1 - u) * .9; g.fillStyle = b.c; g.beginPath(); g.arc(a.x, a.y, b.r * this.cam.k * (1 + u * (b.grow ?? 0)), 0, 7); g.fill(); g.globalAlpha = 1; }
    if (!paper) this.bits = this.bits.filter(b => now - b.at < b.life);
  }
  private dust(x: number, y: number, c: string[], n = 16, pow = 1) { const at = performance.now(); for (let i = 0; i < n; i++) { const a = i / n * 6.283 + Math.random() * .5, v = (.35 + Math.random() * .75) * pow; this.bits.push({ x, y, z: TOP + .03, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: Math.random() * 1.1 * pow, r: .010 + Math.random() * .020, c: c[i % c.length], at, life: 420 + Math.random() * 420, g: 2.4, grow: .5 }); } }
  confetti(cs: string[], n = 130) { const at = performance.now(); for (let i = 0; i < n; i++) this.bits.push({ paper: true, x: this.w * (i % 2 ? .02 : .98), y: this.h * .72, z: 0, vx: (i % 2 ? 1 : -1) * (60 + Math.random() * this.w * .6), vy: -380 - Math.random() * 460, vz: 0, r: 4 + Math.random() * 4, c: cs[i % cs.length], at: at + Math.random() * 500, life: 2600 + Math.random() * 1200, g: 620, spin: Math.random() * 8 - 4 }); }
  private trail(g: CanvasRenderingContext2D, now: number) {
    const l = this.lit; if (!l) return; const u = (now - l.at) / 1500; if (u > 1) { this.lit = null; return; } const n = l.e.length; g.save(); g.globalCompositeOperation = "lighter"; g.lineCap = "round";
    l.e.forEach((e, i) => { const s = clamp(u * 1.7 * n - i, 0, 1), a = Math.sin(clamp((u * 1.7 * n - i) / n) * Math.PI); if (s <= 0) return; const A = this.vert(this.T.edges[e].a), B = this.vert(this.T.edges[e].b), p = this.at(A.x, A.y), q = this.at(B.x, B.y); g.strokeStyle = `rgba(255,226,130,${.85 * a})`; g.lineWidth = this.cam.k * .34; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke(); }); g.restore();
  }
  private drawDice(f: CanvasRenderingContext2D, now: number) {
    const D = this.dice!, u = clamp((now - D.at) / D.dur), s = clamp(Math.min(this.w, this.h) * .17, 58, 104), c = this.at(this.mid2.x, this.mid2.y), gone = clamp((now - D.at - D.dur - 520) / 220); if (gone >= 1) { this.dice = null; return; } const flash = clamp((now - D.at - D.dur) / 160); f.globalAlpha = 1 - gone;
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
    this.add({ from: at, dur, top: true, end: done, draw: (g, u) => { const p = clamp(u / .26), q = inOut(clamp((u - .22) / .78)), x = lerp(a.x, b.x, q) + Math.sin(q * Math.PI) * side, y = lerp(a.y, b.y, q) - Math.sin(q * Math.PI) * lift - out(p) * 20 * (1 - q), s = size * (q > 0 ? lerp(1.12, .62, q) : back(p) * 1.12), m = name && this.sprite(name, s); g.fillStyle = "rgba(6,22,28,.2)"; g.beginPath(); g.ellipse(x + s * .1, y + s * .5, s * .32 * (1 - q * .4), s * .12, 0, 0, 7); g.fill(); if (m) { const flat = name.startsWith("card-"), M = m as HTMLCanvasElement, w = s * (flat ? .82 : 1), h = flat ? w * 4 / 3 : w * M.height / M.width; g.save(); g.translate(x, y); g.rotate(Math.sin(q * Math.PI) * side * .012); g.scale(flat && q > 0 && q < 1 ? .35 + .65 * Math.abs(Math.cos(q * Math.PI)) : 1, 1); g.drawImage(m, -w / 2, -h / 2, w, h); g.restore(); } else { g.save(); g.translate(x, y); g.rotate(Math.sin(q * 6) * .25); const w = s * .62, h = s * .86; g.fillStyle = "#fff4d8"; g.fillRect(-w / 2, -h / 2, w, h); g.fillStyle = "#1f5a6b"; g.fillRect(-w / 2 + 3, -h / 2 + 3, w - 6, h - 6); g.fillStyle = "#e9c46a"; g.beginPath(); for (let i = 0; i < 6; i++) { const t = Math.PI / 6 + i * Math.PI / 3; g.lineTo(Math.cos(t) * w * .24, Math.sin(t) * w * .24); } g.fill(); g.restore(); } } });
  }
  private size() { return clamp(this.cam.k * 1.05, 44, 92); }
  /** 演一条动静，演完才往下走。arrive 在东西到手的时候叫一声 */
  play(q: News, me: number, arrive: () => void): Promise<void> {
    const now = performance.now(), full = spanOf(q), near3 = q.k === "isle" && !!this.close?.busy, wait3 = q.k === "settle" && !q.free && this.follow && this.deep3(), span = near3 ? 1700 + Math.round(3600 * .28) : full, seat = (p: number, r?: number) => (p === me && r !== undefined ? this.where("res" + r) : null) ?? this.where("seat" + p) ?? { x: this.w / 2, y: this.h - 40 }, bank = () => this.where("bank") ?? { x: this.w - 40, y: this.h * .4 }, many = (a: readonly number[]) => a.flatMap((n, r) => Array(n).fill(r) as number[]);
    const pass = (rs: (number | null)[], a: (r: number | null) => Pt, b: (r: number | null) => Pt, at = 0) => rs.forEach((r, i) => this.fly(r === null ? null : "card-" + ICON[r], a(r), b(r), now + at + i * 90, 680, 58));
    let when = span * .7; const start = (q.k === "settle" || q.k === "ship" || q.k === "road") && q.free && this.early; this.cap = start ? 1.22 : q.by === me ? 2 : 1.6;
    switch (q.k) {
      case "open": {
        this.close?.end();        this.eye = null; this.wide = true; this.fit(true); this.later(3250, () => { this.wide = false; this.fit(); }); this.fall = this.fall.map(() => 0); this.tok = this.tok.map(() => 0); this.piers = 0; const c = { ...this.goal }; this.cam = { k: c.k * 1.5, x: c.x, y: c.y + c.k }; const far = [...this.order].sort((a, b) => Math.hypot(this.pos[a].x, this.pos[a].y) - Math.hypot(this.pos[b].x, this.pos[b].y) || a - b), gap = 1700 / far.length;
        far.forEach((h, i) => { let hit = false; this.add({ from: now + 250 + i * gap, dur: 620, draw: (_, u) => { this.fall[h] = Math.max(.001, u); if (u > .36 && !hit) { hit = true; const p = this.pos[h]; this.shake = Math.max(this.shake, 3); this.cue("tile"); for (let j = 0; j < 14; j++) { const a = j / 14 * 6.283; this.bits.push({ x: p.x + Math.cos(a) * .95, y: p.y + Math.sin(a) * .95, z: 0, vx: Math.cos(a) * .9, vy: Math.sin(a) * .9, vz: 1 + Math.random(), r: .04, c: "#eafcff", at: performance.now(), life: 480, g: 4 }); } } }, end: () => { this.fall[h] = 1; } }); });
        far.forEach((h, i) => this.add({ from: now + 2350 + i * 32, dur: 420, draw: (_, u) => { this.tok[h] = Math.max(.01, u); }, end: () => { this.tok[h] = 1; if (this.board.hexes[h].n) this.cue("chip"); } })); this.add({ from: now + 2500, dur: 700, draw: (_, u) => { this.piers = out(u); }, end: () => { this.piers = 1; } }); break;
      }
      case "roll": this.dice = { d: q.d, at: now, dur: 980, from: seat(q.by) }; this.dirty = true; this.cue("dice"); this.mid2 = this.tight ? this.center() : { x: 0, y: 0 }; if (!this.tight) this.shoot([{ t: 900, p: this.mid2, zoom: 1.16 }, { t: span - 260, p: this.mid2, zoom: 1.2 }, { t: span }]); this.add({ from: now, dur: span, draw: (_, u) => { this.dim = Math.sin(Math.min(1, u * 1.1) * Math.PI) * .42; }, end: () => { this.dim = 0; } }); this.later(1000, () => { this.shake = 4; this.cue(q.d[0] + q.d[1] === 7 ? "seven" : "total"); }); break;
      case "gain": {
        const hs = [...new Set(q.list.map(x => x.h))]; hs.forEach((h, i) => this.add({ from: now + i * 60, dur: 760, draw: (_, u) => { this.lift[h] = Math.sin(clamp(u / .5) * Math.PI) * .22 + Math.sin(clamp((u - .5) / .3) * Math.PI) * .06; this.glow[h] = Math.sin(u * Math.PI); }, end: () => { this.lift[h] = 0; this.glow[h] = 0; } })); if (hs.length) { this.cue("rise"); const own = this.tight ? [...new Set(q.list.filter(x => x.p === me).map(x => x.h))] : hs, c = own.map(h => this.pos[h]); if (span > 600 && c.length) this.shoot([{ t: 380, p: { x: c.reduce((n, p) => n + p.x, 0) / c.length, y: c.reduce((n, p) => n + p.y, 0) / c.length }, zoom: this.tight ? 1.04 : hs.length > 1 ? 1.12 : 1.28 }, { t: span * .62, p: { x: c.reduce((n, p) => n + p.x, 0) / c.length, y: c.reduce((n, p) => n + p.y, 0) / c.length }, zoom: this.tight ? 1.08 : hs.length > 1 ? 1.15 : 1.32 }, { t: span }]); for (const h of hs) this.beam(this.pos[h], now + 80); }
        let k = 0; for (const x of q.list) for (let j = 0; j < x.n; j++) { const p = this.pos[x.h], v = this.vert(x.v), a = this.at(lerp(p.x, v.x, .35), lerp(p.y, v.y, .35), .5); this.fly("card-" + ICON[x.r], a, seat(x.p, x.r), now + 260 + k++ * 70, 860, this.size(), () => this.cue("coin")); } when = 1000; break;
      }
      case "place": {
        // 固定开局：一家一家地冒出来，村庄先到，路跟着铺
        const gap = 260, es = Object.entries(q.roads); q.builds.forEach((b, i) => { const t0 = 150 + Math.floor(i / 2) * gap + i % 2 * 90, p = this.vert(b.v); this.sites.set(b.v, { at: now + t0, dur: 1150, city: false }); this.later(t0 + 760, () => { this.cloud(p, 8, .7); this.dust(p.x, p.y, ["#fff3d6", "#e4cc9a", TINT[b.by]], 14, 1); this.ring(p, performance.now(), TINT[b.by]); if (i % 2 === 0) this.cue("settle"); }); });
        es.forEach(([e, by], i) => { const t0 = 700 + by * gap + i % 2 * 90; this.pop.set("r" + e, { at: now + t0, dur: 620 }); if (i % 2 === 0) this.later(t0 + 200, () => this.cue("road")); }); arrive(); when = -1; if (!this.tight) this.shoot([{ t: 500, p: { x: 0, y: 0 }, zoom: 1.08 }, { t: span * .8, p: { x: 0, y: 0 }, zoom: 1.12 }, { t: span }]); break;
      }
      case "road": {
        this.pop.set("r" + q.e, { at: now, dur: span * .72 }); arrive(); when = -1; const E = this.T.edges[q.e], a = this.vert(E.a), b = this.vert(E.b), c = this.turnOf(q.e) === 0 ? a.y < b.y : a.x < b.x, [f, t] = c ? [a, b] : [b, a], z = this.tight ? 1.08 : 1.25, mid = { x: (f.x + t.x) / 2, y: (f.y + t.y) / 2 }; if (!q.free || this.tight) this.shoot([{ t: span * .42, p: mid, zoom: z }, { t: span * .72, p: mid, zoom: z * 1.03 }, { t: span }]);
        for (let i = 0; i < 6; i++) this.later(span * (.1 + i * .085), () => { const u = (i + .5) / 6; this.dust(lerp(f.x, t.x, u), lerp(f.y, t.y, u), ["#e9d3a2", "#cbb07a", "#f7ead0"], 6, .45); if (i % 2 === 0) this.cue("road"); }); break;
      }
      case "settle": case "city": {
        const city = q.k === "city", p = this.vert(q.v); if (this.deep3() && !(q.k === "settle" && q.free)) {
          this.film3(q.k, { v: q.v, ...p, c: COLORS[q.by] }, now, span, wait3 ? 1700 : 0); when = span * .64; const at = (u: number, f: () => void) => this.later(span * u, f); if (city) { at(.16, () => this.cue("road")); at(.25, () => this.cue("drop")); } else at(.12, () => this.cue("chip")); (city ? [.31, .37, .43, .49, .55, .61] : [.22, .30, .38, .46, .54]).forEach(u => at(u, () => this.cue("road"))); at(city ? .672 : .62, () => this.cue(q.k)); break;
        } const at = (u: number, f: () => void) => this.later(span * u, f); this.sites.set(q.v, { at: now, dur: span, city }); arrive(); when = -1; const z = this.near(city ? 1.12 : q.k === "settle" && q.free ? .7 : 1), wood = ["#f0d6a0", "#d3a25f", "#fff3d6"];
        this.shoot(city ? [{ t: span * .17, p, zoom: z * .92 }, { t: span * .62, p, zoom: z * 1.08 }, { t: span * .74, p: { x: p.x, y: p.y + .12 }, zoom: z * .94 }, { t: span * .88, p: { x: p.x, y: p.y + .12 }, zoom: z * .98 }, { t: span }] : [{ t: span * .22, p, zoom: z * .94 }, { t: span * .62, p, zoom: z * 1.06 }, { t: span * .84, p, zoom: z }, { t: span }]);
        const knock = (u: number, i: number) => at(u, () => { this.cue("road"); this.spark(p, i); this.shake = 1.5; });
        if (city) { at(.10, () => this.dust(p.x, p.y, wood, 10, .6)); [.12, .16, .20].forEach(knock); at(.235, () => { this.cloud(p, 26, 1.2); this.shake = 4; this.cue("drop"); }); [.33, .38, .47, .53, .59].forEach(knock); }
        else { at(.10, () => { this.dust(p.x, p.y, wood, 12, .7); this.cue("chip"); this.shake = 2; }); [.18, .25, .32, .40, .47].forEach(knock); }
        at(city ? .73 : .66, () => { this.shake = city ? 9 : 5; this.cloud(p, city ? 18 : 11, city ? 1.1 : .8); this.dust(p.x, p.y, ["#fff3d6", "#e4cc9a", TINT[q.by]], city ? 40 : 24, city ? 1.6 : 1.15); this.cue(q.k); this.ring(p, performance.now(), TINT[q.by]); if (city) this.ring(p, performance.now() + 130, "#ffe39a"); }); at(city ? .80 : .76, () => this.stars(p, city ? 22 : 10)); break;
      }
      case "robber": {
        const a = { ...this.robber }, b = this.pos[q.h], to = { x: b.x - .40, y: b.y + .10 }, z = this.near(.8), fly = span * .46, t0 = span * .16; if (this.deep3()) { this.hop = true; this.film3("robber", { v: -1, ...to, c: "red", from: { x: a.x, y: a.y } }, now, span); this.later(span * .22, () => this.cue("hop")); this.later(span * .60, () => { this.hop = false; this.robber = { ...to, z: 0, s: 1 }; this.cue("robber"); arrive(); }); when = -1; break; } this.hop = true; this.cue("hop"); this.shoot([{ t: t0, p: a, zoom: z }, { t: t0 + fly * .5, p: { x: (a.x + to.x) / 2, y: (a.y + to.y) / 2 + .5 }, zoom: z * .72 }, { t: t0 + fly, p: to, zoom: z * 1.05 }, { t: span * .84, p: to, zoom: z * 1.12 }, { t: span }]);
        this.add({ from: now, dur: t0, draw: (_, u) => { this.squat = 1 - Math.sin(u * Math.PI) * .2; }, end: () => { this.squat = 1; } });
        this.add({ from: now + t0, dur: fly, draw: (_, u) => { const e = inOut(u); this.robber = { x: lerp(a.x, to.x, e), y: lerp(a.y, to.y, e), z: Math.sin(u * Math.PI) * 1.5, s: 1 + Math.sin(u * Math.PI) * .25 }; }, end: () => { this.hop = false; this.robber = { ...to, z: 0, s: 1 }; this.shake = 10; this.cloud(to, 14, 1, "74,66,88"); this.dust(to.x, to.y, ["#4a4358", "#2c2838", "#8d8496"], 30, 1.4); this.ring(to, performance.now(), "#3a3148"); this.ring(b, performance.now() + 110, "#8a2a2a"); this.cue("robber"); arrive(); } });
        this.add({ from: now + t0 + fly, dur: 420, draw: (_, u) => { this.squat = 1 + Math.sin(u * Math.PI * 3) * .22 * (1 - u); }, end: () => { this.squat = 1; } }); when = -1; break;
      }
      case "steal": pass([q.r ?? null], () => seat(q.to, q.r), () => seat(q.by, q.r)); this.cue("steal"); break;
      case "bank": pass(many(q.give), r => seat(q.by, r!), bank); pass(many(q.get), bank, r => seat(q.by, r!), 330); this.cue("swap"); break;
      case "trade": pass(many(q.give), r => seat(q.by, r!), r => seat(q.to, r!)); pass(many(q.get), r => seat(q.to, r!), r => seat(q.by, r!), 160); this.cue("swap"); break;
      case "discard": pass(many(q.cs), r => seat(q.by, r!), bank); this.cue("drop"); break;
      case "buy": this.fly(null, bank(), this.where(q.by === me ? "hand" : "seat" + q.by) ?? seat(q.by), now, 720, 70); this.cue("buy"); break;
      case "dev": this.cue(q.card === "knight" ? "knight" : "dev"); if (q.card === "plenty") pass([...q.r!], bank, r => seat(q.by, r!), 1300); if (q.card === "mono") { let k = 0; q.take!.forEach((n, p) => { for (let j = 0; j < n; j++) this.fly("card-" + ICON[q.r![0]], seat(p, q.r![0]), seat(q.by, q.r![0]), now + 1100 + 60 * k++, 700, 54, () => this.cue("coin")); }); } when = q.card === "plenty" || q.card === "mono" ? 1500 : 500; break;
      case "longest": if (q.n) { this.cue("award"); const es = this.path?.(q.by) ?? []; this.lit = { e: es, at: now + span * .16, c: TINT[q.by] }; const pts = es.map(e => this.edge(e)), xs = pts.map(p => p.x), ys = pts.map(p => p.y); if (pts.length) { const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), p = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }, z = clamp(Math.min((this.w - this.pad.l - this.pad.r) / (x1 - x0 + 2.4), (this.h - this.pad.t - this.pad.b) / ((y1 - y0 + 3) * EL)) / this.fitK, .8, 1.35); /* 整条路一次装进画面，灯沿着路亮过去，镜头不跟着跑 */ this.shoot([{ t: span * .34, p, zoom: z }, { t: span * .80, p, zoom: z * 1.03 }, { t: span }]); } } break;
      case "army": { this.cue("award"); const c = this.seen.builds.filter(b => b.by === q.by).map(b => this.vert(b.v)); if (c.length) { this.shoot([{ t: span * .3, p: c[0], zoom: this.near(.62) }, { t: span * .75, p: c[0], zoom: this.near(.68) }, { t: span }]); this.hopAt = now; this.hopBy = q.by; this.add({ from: now, dur: span * .8, end: () => { this.hopBy = -1; } }); for (const p of c) this.ring(p, now + 300, TINT[q.by]); } break; }
      case "win": { this.cue("win"); if (this.close?.busy && !this.deep3()) this.close.end(); const mark = this.sea?.id === "SF8" && this.crown?.p === q.by ? this.crown.w : null; if (mark && this.deep3() && this.close!.has("wonder-" + mark)) { this.film3("triumph", { v: -1, ...this.offshore(), c: COLORS[q.by], wonder: mark, n: 4 }, now, span); this.later(span * .2, () => this.cue("coin")); const cs = [TINT[q.by], "#ffd45e", "#fff4d8", "#58b7b0"]; this.later(span * .62, () => this.confetti(cs)); this.later(span * .85, () => this.confetti(cs, 90)); break; } const fort = this.close?.held ? this.sea?.forts[q.by] : -1, home = this.seen.builds.filter(b => b.by === q.by).sort((a, b) => +(b.v === fort) - +(a.v === fort) || +b.city - +a.city || a.v - b.v); if (home.length && this.deep3()) { const c = home.map(b => this.vert(b.v)); this.film3("win", { v: -1, ...c[0], c: COLORS[q.by], homes: c }, now, span); this.later(span * .2, () => this.cue("coin")); } else if (home.length) { const c = home.map(b => this.vert(b.v)), z = this.near(.8), stops = c.slice(0, 3), n = stops.length; this.shoot([...stops.flatMap((p, i) => [{ t: 520 + i * 780, p, zoom: z }, { t: 820 + i * 780, p, zoom: z * 1.05 }]), { t: 900 + n * 780 }]); stops.forEach((p, i) => this.later(420 + i * 780, () => { this.ring(p, performance.now(), TINT[q.by]); this.stars(p, 16); this.cue("coin"); })); this.later(900 + (n - 1) * 780, () => { this.hopAt = performance.now(); this.hopBy = q.by; }); for (let i = 0; i < 9; i++) this.later(900 + n * 780 + i * 170, () => this.burst(i, [TINT[q.by], "#ffd45e", "#fff4d8", "#ff8d6b", "#7fe0d3"])); this.later(span + 2600, () => { this.hopBy = -1; }); } const cs = [TINT[q.by], "#ffd45e", "#fff4d8", "#58b7b0"]; this.later(span * .62, () => this.confetti(cs)); this.later(span * .85, () => this.confetti(cs, 90)); break; }
      case "turn": if (q.by === me) { this.cue("turn"); this.eye = null; if (!this.moved) this.fit(); } break;
      // ---------- 航海家 ----------
      case "ship": {
        const p = this.ashore(q.e, .17), z = this.near(q.free ? .5 : .72); this.pop.set("s" + q.e, { at: now + span * .12, dur: span * .5 }); arrive(); when = -1; if (!q.free || this.tight) this.shoot([{ t: span * .24, p, zoom: z }, { t: span * .74, p, zoom: z * 1.07 }, { t: span }]); this.cue("road"); this.later(span * .34, () => { this.cue("splash"); this.splash(p, 26, 1); this.shake = 2; }); this.later(span * .6, () => this.ring(p, performance.now(), TINT[q.by])); break;
      }
      case "sail": {
        const a = this.ashore(q.from, .17), b = this.ashore(q.e, .17), war = this.seen.sea?.war.includes(q.from), c = COLORS[q.by], z = this.near(.55); this.hidden.add(q.from); this.cue("sail"); this.shoot([{ t: span * .2, p: a, zoom: z }, { t: span * .7, p: b, zoom: z }, { t: span }]);
        this.voyage(now + span * .12, span * .62, a, b, (p, u) => this.hull(this.g, p, `${war ? "war" : "ship"}${this.turnOf(u < .5 ? q.from : q.e)}-${c}`, performance.now(), q.e), () => { this.hidden.delete(q.from); arrive(); this.ring(b, performance.now(), TINT[q.by]); this.splash(b, 10, .6); }); when = -1; break;
      }
      case "pirate": {
        const a = this.corsair ?? { x: 0, y: 0 }, b = this.berth(q.h) ?? a, z = this.near(.8); this.sailing = true; this.corsairName = b.x > a.x ? "pirate2" : "pirate"; this.cue("sail"); this.shoot([{ t: span * .18, p: a, zoom: z }, { t: span * .66, p: b, zoom: z * 1.05 }, { t: span * .86, p: b, zoom: z * 1.12 }, { t: span }]);
        this.voyage(now + span * .14, span * .5, a, b, p => { this.corsair = p; }, () => { this.sailing = false; this.corsair = b; this.shake = 7; this.cloud(b, 12, 1, "60,56,78"); this.splash(b, 30, 1.3); this.ring(b, performance.now(), "#3a3148"); this.cue("robber"); arrive(); }); when = -1; break;
      }
      case "fleet": {
        // 船队一格一格往前开，停下来就朝岸上开炮
        const stops = [this.corsair ?? this.pos[q.path[0]], ...q.path.map(h => this.pos[h])], step = Math.min(560, 2200 / q.path.length), end = stops.at(-1)!, z = this.near(.55); this.sailing = true; this.cue("sail"); this.shoot([{ t: 260, p: stops[0], zoom: z }, { t: 300 + step * q.path.length, p: end, zoom: z * 1.05 }, { t: span - 300, p: end, zoom: z * 1.15 }, { t: span }]);
        q.path.forEach((_, i) => this.voyage(now + 260 + i * step, step, stops[i], stops[i + 1], p => { this.corsairName = stops[i + 1].x > stops[i].x ? "pirate2" : "pirate"; this.corsair = p; }, () => { this.cue("chip"); if (i === q.path.length - 1) { this.sailing = false; this.corsair = end; this.splash(end, 16, .9); } }));
        const h = q.path.at(-1)!, t0 = 420 + step * q.path.length; q.hits.forEach((x, i) => { const bs = this.seen.builds.filter(b => b.by === x.p && this.T.hv[h].includes(b.v)).map(b => this.vert(b.v)), at = t0 + i * 850; for (const b of bs) { this.volley(end, b, now + at, 3, x.cs ? "#ffb13d" : TINT[x.p]); this.later(at + 480, () => { if (x.cs) { this.shake = 8; this.cloud(b, 12, .9, "70,60,66"); this.dust(b.x, b.y, ["#ffb13d", "#ff6a3d", "#4a4358"], 20, 1.2); } else { this.ring(b, performance.now(), TINT[x.p]); this.stars(b, 12); } }); } if (x.cs) pass(many(x.cs), r => seat(x.p, r!), bank, at + 520); }); when = t0 + 300; break;
      }
      case "reveal": {
        const p = this.pos[q.h], z = this.near(1.05), t1 = span * .42; this.cue("fog"); this.shoot([{ t: span * .2, p, zoom: z }, { t: span * .8, p, zoom: z * 1.08 }, { t: span }]); this.add({ from: now + span * .08, dur: t1 - span * .08, draw: (_, u) => { this.fogOut.set(q.h, inOut(u)); } });
        for (let i = 0; i < 4; i++) this.later(span * (.10 + i * .07), () => this.cloud({ x: p.x + (Math.random() - .5) * .9, y: p.y + (Math.random() - .5) * .9 }, 8, 1.3, "236,243,252"));
        this.later(t1, () => { this.fogOut.delete(q.h); if (q.t !== "S") { this.fall[q.h] = .001; this.tok[q.h] = 0; } arrive(); if (q.t === "S") { this.splash(p, 34, 1.4); this.ring(p, performance.now(), "#eafcff"); this.cue("splash"); return; } const s = performance.now(); let hit = false; this.add({ from: s, dur: 620, draw: (_, u) => { this.fall[q.h] = Math.max(.001, u); if (u > .36 && !hit) { hit = true; this.shake = 6; this.cue(q.t === "G" ? "award" : "tile"); this.splash(p, 30, 1.3); if (q.t === "G") this.stars(p, 24); } }, end: () => { this.fall[q.h] = 1; } }); this.add({ from: s + 560, dur: 380, draw: (_, u) => { this.tok[q.h] = Math.max(.01, u); }, end: () => { this.tok[q.h] = 1; if (q.n) this.cue("chip"); } }); if (q.r !== undefined) { const r = q.r; this.later(700, () => this.fly("card-" + ICON[r], this.at(p.x, p.y, .5), seat(q.by, r), performance.now(), 860, this.size(), () => this.cue("coin"))); } }); when = -1; break;
      }
      case "pick": pass(many(q.cs), bank, r => seat(q.by, r!)); this.cue("coin"); break;
      case "isle": case "chip": {
        const p = q.k === "isle" ? this.vert(q.v) : this.ashore(q.e, .36), what = q.k === "isle" || q.what === "vp" ? "mark-vp" : q.what === "dev" ? "dev-back" : "sign-" + (q.t! < 0 ? 5 : q.t); this.cue("award"); if (near3) this.close!.cheer(); else { this.stars(p, 18); this.ring(p, now, "#ffe39a"); if (q.k === "isle" && !this.moved) { const z = this.near(1); this.shoot([{ t: 1, p, zoom: this.cam.k / this.fitK }, { t: span * .6, p, zoom: z }, { t: span }]); } } const n = q.k === "isle" ? q.n : 1; for (let i = 0; i < n; i++) this.fly(what, near3 ? this.close!.screen(p.x, p.y, .75) : this.at(p.x, p.y, .35), seat(q.by), now + (near3 ? 500 : 120) + i * 220, 1000, this.size() * 1.1, () => this.cue("coin")); when = 1100; break;
      }
      case "port": { const p = this.ashore(q.e, .4); this.pop.set("p" + q.e, { at: now, dur: 700 }); arrive(); when = -1; this.cue("road"); this.later(300, () => { this.splash(p, 18, .9); this.cue("splash"); }); break; }
      case "cloth": { this.cue("dev"); q.list.forEach((x, i) => { const p = this.vert(x.v), k = this.sea?.towns.findIndex(t => t.v === x.v) ?? -1; this.add({ from: now, dur: 900, draw: (_, u) => { this.townGlow.set(k, Math.sin(u * Math.PI)); }, end: () => { this.townGlow.delete(k); } }); if (i === 0 || q.list[i - 1].v !== x.v) { this.beam(p, now + 60); if (q.tie) this.ring(p, now, TINT[x.p]); } for (let j = 0; j < x.n; j++) this.fly("cloth", this.at(p.x, p.y, .4), seat(x.p), now + 200 + i * 110, 900, this.size() * .9, () => this.cue("coin")); }); when = 1000; break; }
      case "lift": this.fly("cloth", seat(q.to), seat(q.by), now, 760, 58); this.cue("steal"); break;
      case "war": { const p = this.ashore(q.e, .17), z = this.near(.8); this.cue("knight"); this.shoot([{ t: span * .28, p, zoom: z }, { t: span * .8, p, zoom: z * 1.08 }, { t: span }]); this.later(span * .34, () => { arrive(); this.pop.set("s" + q.e, { at: performance.now() - 200, dur: 700 }); this.cloud(p, 8, .7); this.ring(p, performance.now(), TINT[q.by]); this.stars(p, 16); this.cue("chip"); }); when = -1; break; }
      case "raid": {
        const v = this.sea!.forts[q.by], b = this.vert(v), es = Object.entries(this.seen.sea!.ships).filter(x => x[1] === q.by).map(x => +x[0]).sort((x, y) => { const f = (e: number) => { const m = this.edge(e); return Math.hypot(m.x - b.x, m.y - b.y); }; return f(x) - f(y); }).slice(0, 3), z = this.near(1), win = q.war > q.d; this.cue("horn");
        if (this.deep3() && this.close!.has("fort")) {
          const guns = es.slice(0, 3).map(e => ({ e, ...this.ashore(e, .17), war: this.seen.sea!.war.includes(e) })).filter(p => Math.hypot(p.x - b.x, p.y - b.y) < 2.6), at = (u: number, f: () => void) => this.later(span * u, f); this.film3("raid", { v, ...b, c: COLORS[q.by], guns, lost: q.lost, beat: win, left: q.left }, now, span); when = span * .61;
          guns.forEach((g, i) => { if (g.war) for (let j = 0; j < 3; j++) at(.19 + i * .03 + j * .10, () => this.cue("cannon")); }); at(.60, () => this.cue(win ? "city" : "robber")); if (!win) at(.70, () => this.cue("splash")); else at(.775, () => this.cue(q.left ? "splash" : "settle")); break;
        } this.shoot([{ t: span * .16, p: b, zoom: z * .9 }, { t: span * .8, p: b, zoom: z * 1.05 }, { t: span }]);
        es.forEach((e, i) => { this.volley(this.ashore(e, .17), b, now + span * .22 + i * 150, 3, "#ffd07a"); this.volley(b, this.ashore(e, .17), now + span * .36 + i * 150, 2, "#8dffb0"); });
        this.later(span * .60, () => { this.shake = 12; this.cue(win ? "city" : "robber"); if (win) { this.cloud(b, 20, 1.2, "78,68,72"); this.dust(b.x, b.y, ["#ffb13d", "#ff6a3d", "#5a5560"], 40, 1.7); this.fly("lair", this.at(b.x + .3, b.y - .2, .3), this.where("seat" + q.by) ?? { x: this.w / 2, y: 0 }, performance.now(), 900, this.size()); arrive(); this.stars(b, 24); if (!q.left) this.confetti([TINT[q.by], "#ffd45e", "#fff4d8"], 60); } else { const own = COLORS[q.by], war = this.seen.sea!.war; q.lost.forEach((e, i) => { const p = this.ashore(e, .17), name = `${war.includes(e) ? "war" : "ship"}${this.turnOf(e)}-${own}`; this.hidden.add(e); this.splash(p, 26, 1.2); this.add({ from: performance.now() + i * 160, dur: 900, draw: (_, u) => this.hull(this.g, p, name, performance.now(), e, { z: -u * u * .55, tilt: u * .9, alpha: 1 - u * u }), end: () => { this.hidden.delete(e); } }); }); this.later(900 + q.lost.length * 160, arrive); } }); when = -1; break;
      }
      case "level": if (q.n === 4) this.crown = { p: q.by, w: q.w }; if (this.deep3() && this.close!.has("wonder-" + q.w)) {
        // 在地图下边的海面上单独立起来，整座岛做背景
        const { x, y } = this.offshore(), at = (u: number, f: () => void) => this.later(span * u, f); this.film3("wonder", { v: -1, x, y, c: COLORS[q.by], wonder: q.w, n: q.n }, now, span); this.canvas.closest<HTMLElement>(".ct-in")?.setAttribute("data-deep", ""); this.later(span, () => this.canvas.closest<HTMLElement>(".ct-in")?.removeAttribute("data-deep")); when = span * .63; [.18, .26, .34, .42, .50, .58].forEach(u => at(u, () => this.cue("road"))); at(.64, () => this.cue("city")); if (q.n === 4) at(.70, () => this.cue("award")); break;
      } this.cue("city"); when = 200; break;
      case "wonder": this.cue("award"); when = 200; break;
    }
    if (when >= 0) this.later(when, arrive); return new Promise(ok => { const id = setTimeout(() => { this.done = null; ok(); }, wait3 ? span * .72 : span); if (span > 800 && q.k !== "win") this.done = () => { clearTimeout(id); ok(); }; if (this.dead) { clearTimeout(id); ok(); } });
  }
  /** 船从一处开到另一处：走一条弯弯的水路，后面拖着浪 */
  private voyage(at: number, dur: number, a: Pt, b: Pt, draw: (p: Pt, u: number) => void, done: () => void) {
    const dx = b.x - a.x, dy = b.y - a.y, bend = Math.min(.5, Math.hypot(dx, dy) * .12), n = Math.hypot(dx, dy) || 1; let last = 0;
    this.add({ from: at, dur, end: done, draw: (_, u) => { const e = inOut(u), s = Math.sin(e * Math.PI) * bend, p = { x: lerp(a.x, b.x, e) - dy / n * s, y: lerp(a.y, b.y, e) + dx / n * s }, t = performance.now(); if (t - last > 45) { last = t; for (const k of [-1, 1]) this.bits.push({ x: p.x - dx / n * .28 - dy / n * .07 * k, y: p.y - dy / n * .28 + dx / n * .07 * k, z: 0, vx: -dy / n * .22 * k, vy: dx / n * .22 * k, vz: .02, r: .028, c: "#ecfffc", at: t, life: 760, g: 0, grow: 1.6 }); } draw(p, u); } });
  }
  /** 溅起一圈水花 */
  private splash(p: Pt, n: number, pow: number) { const at = performance.now(); this.ring(p, at, "#eafcff"); for (let i = 0; i < n; i++) { const a = i / n * 6.283 + Math.random() * .4, v = (.4 + Math.random() * .7) * pow; this.bits.push({ x: p.x + Math.cos(a) * .16, y: p.y + Math.sin(a) * .12, z: .02, vx: Math.cos(a) * v, vy: Math.sin(a) * v * .8, vz: (1 + Math.random() * 1.3) * pow, r: .014 + Math.random() * .024, c: i % 3 ? "#eafcff" : "#a9e6e8", at, life: 460 + Math.random() * 300, g: 4.6 }); } }
  /** 一轮炮：炮口冒火，炮弹划弧线过去 */
  private volley(a: Pt, b: Pt, at: number, n: number, c: string) { for (let i = 0; i < n; i++) this.add({ from: at + i * 110, dur: 430, draw: (g, u) => { const k = this.cam.k; if (u < .3) { const o = this.at(a.x, a.y, .28), r = k * .24 * (1 - u / .3), l = g.createRadialGradient(o.x, o.y, 0, o.x, o.y, Math.max(.1, r)); l.addColorStop(0, "#fff3c0"); l.addColorStop(.4, c); l.addColorStop(1, "rgba(255,120,40,0)"); g.fillStyle = l; g.beginPath(); g.arc(o.x, o.y, Math.max(.1, r), 0, 7); g.fill(); } const p = this.at(lerp(a.x, b.x, u) + (i - 1) * .04, lerp(a.y, b.y, u), .26 + Math.sin(u * Math.PI) * .75); g.fillStyle = "#1d1a22"; g.beginPath(); g.arc(p.x, p.y, k * .045, 0, 7); g.fill(); g.fillStyle = "rgba(255,255,255,.5)"; g.beginPath(); g.arc(p.x - k * .012, p.y - k * .014, k * .014, 0, 7); g.fill(); }, end: () => { if (i === 0) this.cue("cannon"); } }); }
  /** 问外面要最长路经过哪些边 */
  path?: (p: number) => number[];
  private ring(p: Pt, at: number, c: string) { this.add({ from: at, dur: 620, draw: (g, u) => { const a = this.at(p.x, p.y), r = this.cam.k * (.2 + out(u) * 1.05); g.globalAlpha = (1 - u) * .9; g.strokeStyle = c; g.lineWidth = this.cam.k * .055 * (1 - u) + 1; g.beginPath(); g.ellipse(a.x, a.y, r, r * EL, 0, 0, 7); g.stroke(); g.globalAlpha = 1; } }); }
  /** 一团往外散的烟尘，遮住换模型的那一下 */
  private cloud(p: Pt, n: number, pow: number, rgb = "255,246,226") { const at = performance.now(); for (let i = 0; i < n; i++) { const a = i / n * 6.283 * 2.4, r = .08 + Math.random() * .3 * pow, z = Math.random() * .5 * pow, big = .10 + Math.random() * .13, d = 520 + Math.random() * 420; this.add({ from: at + Math.random() * 70, dur: d, draw: (g, u) => { const e = out(u), q = this.at(p.x + Math.cos(a) * r * (1 + e * 1.5), p.y + Math.sin(a) * r * (1 + e * 1.5) - .05, TOP + z + e * .25), k = this.cam.k * big * pow * (.7 + e * 1.1), l = g.createRadialGradient(q.x - k * .25, q.y - k * .3, 0, q.x, q.y, k); l.addColorStop(0, `rgba(${rgb},${.85 * (1 - u)})`); l.addColorStop(.6, `rgba(${rgb},${.55 * (1 - u)})`); l.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = l; g.beginPath(); g.arc(q.x, q.y, k, 0, 7); g.fill(); } }); } }
  /** 敲一锤溅几点木屑 */
  private spark(p: Pt, i: number) { const at = performance.now(), x = p.x + [-.16, .15, -.02][i % 3], z = TOP + .12 + (i % 4) * .1; for (let j = 0; j < 9; j++) { const a = Math.random() * 6.283; this.bits.push({ x, y: p.y - .16, z, vx: Math.cos(a) * .55, vy: -.2 + Math.sin(a) * .25, vz: .5 + Math.random() * .9, r: .012 + Math.random() * .014, c: ["#ffe9a8", "#f2c26a", "#fff7de"][j % 3], at, life: 260 + Math.random() * 220, g: 3.4 }); } }
  /** 完工的金星：往上飘，一闪一闪 */
  private stars(p: Pt, n: number) { const at = performance.now(); for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, r = .15 + Math.random() * .42, z = .1 + Math.random() * .5, big = .035 + Math.random() * .05; this.add({ from: at + Math.random() * 260, dur: 560 + Math.random() * 420, draw: (g, u) => { const q = this.at(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, TOP + z + u * .5), k = this.cam.k * big * Math.sin(u * Math.PI); g.fillStyle = i % 3 ? "#ffe28a" : "#fffbe9"; g.beginPath(); for (let j = 0; j < 8; j++) { const t = j * Math.PI / 4 + u, d = j % 2 ? k * .34 : k * 1.25; g.lineTo(q.x + Math.cos(t) * d, q.y + Math.sin(t) * d); } g.fill(); } }); } }
  /** 出产的地上升起一柱暖光 */
  private beam(p: Pt, at: number) { this.add({ from: at, dur: 900, draw: (g, u) => { const a = this.at(p.x, p.y), k = this.cam.k, w = k * .62 * out(clamp(u * 3)), h = k * 1.9 * out(u), f = Math.sin(u * Math.PI); g.save(); g.globalCompositeOperation = "lighter"; const l = g.createLinearGradient(0, a.y, 0, a.y - h); l.addColorStop(0, `rgba(255,216,120,${.42 * f})`); l.addColorStop(1, "rgba(255,216,120,0)"); g.fillStyle = l; g.beginPath(); g.ellipse(a.x, a.y, w, w * EL, 0, 0, Math.PI); g.lineTo(a.x - w * 1.12, a.y - h); g.lineTo(a.x + w * 1.12, a.y - h); g.closePath(); g.fill(); for (let i = 0; i < 7; i++) { const v = (u * 1.4 + i / 7) % 1, x = a.x + Math.cos(i * 2.4) * w * .8, y = a.y - v * h * .9; g.fillStyle = `rgba(255,240,190,${.8 * f * (1 - v)})`; g.beginPath(); g.arc(x, y, k * .022, 0, 7); g.fill(); } g.restore(); } }); }
  /** 海面上空的烟花 */
  private burst(i: number, cs: string[]) { const R = Math.max(...this.pos.map(p => Math.hypot(p.x, p.y))), a = i * 2.4 + .7, x = Math.cos(a) * R * .8, y = Math.sin(a) * R * .55 + 1, H = 2.6 + (i % 3) * .5, c = cs[i % cs.length]; this.cue("tile"); this.add({ from: performance.now(), dur: 1500, draw: (g, u) => { const k = this.cam.k; g.save(); g.globalCompositeOperation = "lighter"; g.lineCap = "round"; if (u < .28) { const v = out(u / .28), p = this.at(x, y, H * v), q = this.at(x, y, H * v - .35); g.strokeStyle = "#ffe9b0"; g.lineWidth = k * .035; g.beginPath(); g.moveTo(q.x, q.y); g.lineTo(p.x, p.y); g.stroke(); } else { const v = (u - .28) / .72, o = this.at(x, y, H), e = out(v); g.globalAlpha = (1 - v) ** 1.2; for (let j = 0; j < 30; j++) { const t = j * 2.399, r = (j % 2 ? 1 : .62) * k * 1.15 * e, px = o.x + Math.cos(t) * r, py = o.y + Math.sin(t) * r + v * v * k * .5; g.strokeStyle = j % 5 ? c : "#fff7dc"; g.lineWidth = k * .035; g.beginPath(); g.moveTo(lerp(o.x, px, .82), lerp(o.y, py, .82)); g.lineTo(px, py); g.stroke(); } } g.restore(); } }); }
  /** 这块地四周的六条边 */
  rim(h: number) { return this.T.he[h]; }
  touches(v: number, h: number) { return this.T.hv[h].includes(v); }
  /** 点一块地时给外面用的说明 */
  about(h: number) { const x = this.board.hexes[h], r = YIELD[x.t]; return { t: x.t, land: LAND[x.t], n: x.n, pirate: this.seen.sea?.pirate === h, r, pips: pips(x.n), robber: this.seen.robber === h }; }
}
