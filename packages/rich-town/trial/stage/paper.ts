// 把画笔画的东西变成能放进场景的两样东西：贴图（立着、正对镜头）和带颜色的面片（贴在地上）。都不受光，颜色原样输出。
import * as T from "three";
import { edges, seed, use, wob, type Path, type Pt } from "./pen.ts";
/* 颜色从头到尾不换算（建渲染器时要配 LinearSRGBColorSpace）：换算的话贴图缩小时边上会泛一圈白。 */
T.ColorManagement.enabled = false;
/** 画里 1 个单位等于场景里多少；房子稍微放大一点。 */
export const K = 0.0125, KH = 0.0142;
const RES = 1.7;
/** 贴图本身已经乘过透明度，照这个方式盖上去边缘才干净。 */
export const PRE = { transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, depthTest: false, depthWrite: false, toneMapped: false } as const;
export const fade = (m: T.SpriteMaterial | T.MeshBasicMaterial, o: number) => { o = Math.min(1, Math.max(0, o)); m.opacity = o; m.color.setScalar(o); };
export interface Cut { map: T.CanvasTexture; mat: T.SpriteMaterial; w: number; h: number; /** 脚的位置在图里的比例 */ cx: number; cy: number }
const cuts = new Map<string, Cut>(), tiny = document.createElement("canvas"); tiny.width = 130; tiny.height = 190; const tx = tiny.getContext("2d", { willReadFrequently: true })!;
const hash = (k: string) => { let n = 7; for (const ch of k) n = (n * 33 + ch.charCodeAt(0)) % 2147483000; return n + 1; };
/** 先在小纸上画一遍量出边界，再照原样画大的。 */
const sizes = new Map<string, [number, number, number, number]>();
/** 只量这张图有多大（宽、高、中心、左上角），不真画：找位置的时候用。 */
function measure(key: string, draw: () => void) {
  const had = sizes.get(key); if (had) return had; const q = 0.2, ox = 325, oy = 760; tx.setTransform(1, 0, 0, 1, 0, 0); tx.clearRect(0, 0, 130, 190); tx.setTransform(q, 0, 0, q, ox * q, oy * q); const old = use(tx); seed(hash(key)); draw(); if (old) use(old);
  const d = tx.getImageData(0, 0, 130, 190).data; let a = 130, b = 190, e = 0, f = 0; for (let y = 0; y < 190; y++) for (let x = 0; x < 130; x++) if (d[(y * 130 + x) * 4 + 3]) { a = Math.min(a, x); b = Math.min(b, y); e = Math.max(e, x + 1); f = Math.max(f, y + 1); }
  const o: [number, number, number, number] = [(a - 1.5) / q - ox, (b - 1.5) / q - oy, (e - a + 3) / q, (f - b + 3) / q]; sizes.set(key, o); return o;
}
export const sizeOf = (key: string, draw: () => void) => { const [x0, , w, h] = measure(key, draw); return { w, h, cx: -x0 / w }; };
export function cut(key: string, draw: () => void, res = RES): Cut {
  const had = cuts.get(key); if (had) return had; const [x0, y0, w, h] = measure(key, draw), n = document.createElement("canvas"); n.width = Math.ceil(w * res); n.height = Math.ceil(h * res); const x = n.getContext("2d")!; x.setTransform(res, 0, 0, res, -x0 * res, -y0 * res); const old = use(x); seed(hash(key)); draw(); if (old) use(old);
  const map = new T.CanvasTexture(n); map.premultiplyAlpha = true; map.anisotropy = 2; const mat = new T.SpriteMaterial({ map, ...PRE, fog: false }), r = { map, mat, w, h, cx: -x0 / w, cy: 1 + y0 / h }; cuts.set(key, r); return r;
}
/** 用不着的图还给显卡。 */
export const drop = (key: string) => { const q = cuts.get(key); if (q) { q.map.dispose(); q.mat.dispose(); cuts.delete(key); sizes.delete(key); } };
/** 一局结束，街景的图全还回去 */
export const dropAll = (head: string) => { for (const k of [...cuts.keys()]) if (k.startsWith(head)) drop(k); };
export const has = (key: string) => cuts.has(key);
/** 越靠近镜头越后画。 */
export const depth = (z: number, k = 0) => 1000 + z * 10 + k;
export class Card extends T.Sprite {
  k = K; private own = false; bias = 0;
  constructor(public cut: Cut, k = K) { super(cut.mat); this.k = k; this.face(cut); }
  /** 换一张图，脚还踩在原地。 */
  face(c: Cut) { if (this.own) { (this.material as T.SpriteMaterial).map = c.map; } else this.material = c.mat; this.cut = c; this.center.set(c.cx, c.cy); this.size(); return this; }
  sx = 1; sy = 1; size(sx = this.sx, sy = this.sy) { this.sx = sx; this.sy = sy; this.scale.set(Math.max(1e-4, this.cut.w * this.k * sx), Math.max(1e-4, this.cut.h * this.k * sy), 1); return this; }
  /** 要单独转动或变淡的，先有一份自己的材质。 */
  solo() { if (!this.own) { const m = this.cut.mat.clone(); m.map = this.cut.map; this.material = m; this.own = true; } return this.material as T.SpriteMaterial; }
  at(x: number, y: number, z: number, bias = this.bias) { this.position.set(x, y, z); this.bias = bias; this.renderOrder = depth(z, bias); return this; }
  free() { if (this.own) this.material.dispose(); this.removeFromParent(); }
}
/** 贴在地上的面片，按先后顺序一层盖一层。坐标是画里的单位。 */
export class Flat {
  private v: number[] = []; private c: number[] = []; private q = new T.Color();
  constructor(/** 立起来画（远处的山） */ private up = false) {}
  private tri(a: Pt, b: Pt, d: Pt) { for (const p of [a, b, d]) { if (this.up) this.v.push(p[0] * K, -p[1] * K, 0); else this.v.push(p[0] * K, 0, p[1] * K); this.c.push(this.q.r, this.q.g, this.q.b); } }
  fill(p: Pt[], col: string) { this.q.set(col); const l = p.map(([x, y]) => new T.Vector2(x, y)); for (const [a, b, d] of T.ShapeUtils.triangulateShape(l, [])) this.tri(p[a], p[b], p[d]); return this; }
  /** 两条边之间的带子 */
  strip(a: Pt[], b: Pt[], col: string) { this.q.set(col); for (let i = 0; i < a.length - 1; i++) { this.tri(a[i], b[i], a[i + 1]); this.tri(b[i], b[i + 1], a[i + 1]); } return this; }
  /** 墨线：粗细会变，稍微抖 */
  ink(p: Path, w: number, col: string, o: { v?: number; wob?: number; taper?: number } = {}) { const [a, b] = edges(o.wob === 0 ? p : wob(p, o.wob ?? 2, 0.02), w, { v: o.v ?? 0.3, lean: 0.4, f: 0.014, taper: o.taper }); return this.strip(a, b, col); }
  /** 虚线 */
  dash(p: Path, w: number, col: string, on = 19, off = 13) { const q = [...p, p[0]] as Path; let l = 0, run: Pt[] = [], pen = true; const end = () => { if (run.length > 1) this.ink(run as Path, w, col, { taper: 0.1, wob: 0 }); run = []; }; for (let i = 0; i < q.length; i++) { if (i) l += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]); if (pen) run.push(q[i]); if (l > (pen ? on : off)) { if (pen) end(); else run = [q[i]]; pen = !pen; l = 0; } } end(); return this; }
  mesh(order: number) { const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(this.v, 3)); g.setAttribute("color", new T.Float32BufferAttribute(this.c, 3)); const m = new T.Mesh(g, FLAT); m.renderOrder = order; return m; }
}
export const FLAT = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, depthTest: false, depthWrite: false, toneMapped: false, transparent: true, /* 不然双面的会分正反两遍画，先后顺序就乱了 */ forceSinglePass: true });
