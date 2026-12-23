// 按地图数据画一张涂鸦地图：草地、路、地块、树。两张地图共用，换地图只换数据。
// 屏幕往右是 row 变大，往镜头这边是 col 变大，镜头方向永远不变。
import * as T from "three";
import { MAPS, TILES, type TileId } from "../../src/index.ts";
import { ART } from "./art.ts";
import { DECOR, EXTRA, THEME, WASH } from "./decor.ts";
import { publicHouse } from "./house.ts";
import { GROUND, PIECE, SCENE, type Ground } from "./yard.ts";
import { SPOTS } from "./spots.ts";
import { BLU, E, INK, L, O, ORG, PAPER, PUR, RED, S, TEAM, YEL, dark, dot, ink, ln, mv, noise, rnd, seed, sh, wob, type Path, type Pt } from "./pen.ts";
import { Card, Flat, K, KH, PRE, cut, sizeOf } from "./paper.ts";
export const U = 3.7;
export interface Node { p: T.Vector3; d: T.Vector3 }
export interface Lot { c: T.Vector3; big: boolean; /** 半宽、半深 */ w: number; h: number }
export interface World { group: T.Group; node: Record<TileId, Node>; lot: Record<TileId, Lot>; center: T.Vector3; size: [number, number]; drift: Card[]; /** 街景每样摆在哪 */ spots: Record<TileId, [string, number, number, number, number, number?][]>; /** 有房子以后，空地上一级一级添的街景；第 lv 级要摆的全部（含地面） */ scene(t: TileId, lv: number): Bit[] }
export interface Bit { o: T.Object3D; /** 第几级添的 */ lv: number; free(): void }
/** 功能格：字和颜色 */
export const KIND: Record<string, [string, string]> = { bank: ["银行", "#e6a817"], all: ["全员赛", ORG], duel: ["决斗", RED], fate: ["命运", PUR], news: ["新闻", "#2fbdb8"], chance: ["机遇", "#3fb96b"], shop: ["百货", "#ff86b8"], magic: ["魔法", "#6a4fb8"], lotto: ["乐透", "#4aa8d8"], casino: ["娱乐城", "#2f8a5c"], hosp: ["医院", "#ff7d7d"], jail: ["监狱", "#7a8094"], metro: ["地铁", BLU], task: ["任务", "#c98a55"], pool: ["奖金池", "#e0772f"], black: ["黑市", "#5d6275"], oil: ["石油", "#8a6d4a"], site: ["建设", "#f0913a"], tour: ["旅游", "#4fb3a2"], tech: ["电脑", "#5b8def"] };
const HW = 1.2 / K, EDGE = HW + 15, px = (v: number) => v / K;

const words = new Map<string, T.MeshBasicMaterial>();
/** 写在地上的字 */
function word(t: string) { let m = words.get(t); if (!m) { const n = document.createElement("canvas"); n.width = 512; n.height = 200; const x = n.getContext("2d")!; const s = t.length > 2 ? 142 : 168; x.font = `${s}px Stage,'PingFang SC','Microsoft YaHei',sans-serif`; x.textAlign = "center"; x.textBaseline = "middle"; x.lineJoin = "round"; x.translate(256, 104); x.rotate(-0.03); x.strokeStyle = INK; x.lineWidth = s * 0.26; x.strokeText(t, 0, 0); x.fillStyle = PAPER; x.fillText(t, 0, 0); const map = new T.CanvasTexture(n); map.premultiplyAlpha = true; map.anisotropy = 4; m = new T.MeshBasicMaterial({ map, ...PRE }); words.set(t, m); } return m; }

/** 地块：没人买是虚线框，有主人就整块涂主人的颜色。 */
export function pad(l: Lot, owner: number, n: number) {
  seed(n * 13 + 5); const f = new Flat(), w = px(l.w), h = px(l.h), q = L([-w, -h], [w, -h], [w, h], [-w, h]), j = (p: Path, a = 2.4) => wob(p, a, 0.016);
  if (owner < 0) f.fill(j(q, 1.5), PAPER).dash(j(q, 2), 5, INK); else { const [A, B] = TEAM[owner], o = j(q); f.fill(mv(o, 0, 11), dark(A, 0.8)); f.fill(o, A).ink(o, 6.4, INK, { wob: 0 }); f.fill(j(L([-w * 0.8, -h * 0.78], [w * 0.8, -h * 0.78], [w * 0.8, h * 0.78], [-w * 0.8, h * 0.78])), B); }
  const m = f.mesh(20); m.position.set(l.c.x, 0, l.c.z); return m;
}

/** 街景地面上的花样 */
function mark(f: Flat, kind: Ground, line: string, u: number, v: number, i: number) {
  if (kind === "petal") f.fill(E(u, v, 9, 5, i * 1.3), line); else if (kind === "sand") f.fill(E(u, v, 5, 3.4), line).fill(E(u + 13, v + 6, 3.4, 2.4), line);
  else if (kind === "lawn") { if (i % 3) f.ink(L([u - 7, v - 9], [u, v], [u + 7, v - 10]), 3.6, line); else for (let k = 0; k < 5; k++) f.fill(E(u + Math.cos(k * 1.257) * 6, v + Math.sin(k * 1.257) * 6, 4.6, 4.6), ["#ff9dbf", "#ffd05e", PAPER][(i / 3) % 3]); }
  else if (kind === "plank") f.ink(O([u - 34, v], [u + 34, v]), 4, line); else if (kind === "neon" || kind === "gold") f.ink(O([u - 8, v], [u + 8, v]), 4, line).ink(O([u, v - 8], [u, v + 8]), 4, line);
  else if (kind === "ice") f.ink(O([u - 12, v + 5], [u + 12, v - 5]), 4, line); else if (kind === "tile") f.ink(L([u, v - 9], [u + 14, v], [u, v + 9], [u - 14, v], [u, v - 9]), 3.4, line); else f.ink(O([u - 16, v], [u + 16, v]), 4.6, line).ink(O([u, v], [u, v + 12]), 4, line);
}

/** 街景的位置是提前算好存在 spots.ts 里的；search 是重新算一遍（handoff/check/spots.cjs 用） */
const TIGHT = 18;
export function buildWorld(id: number, search = false): World {
  seed(700 + id * 31); const M = MAPS[id], group = new T.Group(), node: World["node"] = {}, lot: World["lot"] = {}, drift: Card[] = [], ringIds = M.tiles.filter((t) => !/[ab]/.test(t));
  const raw = (t: TileId) => { const { col, row } = TILES[t], k = /[ab]/.test(t) ? 0.05 : 0.12; return new T.Vector3((row + Math.sin(col * 0.8 + id) * k) * U, 0, (col + Math.sin(row * 0.62 + id) * k * 1.5) * U); };
  /* 路：曲线正好穿过每一格，一格切 8 段 */
  const lines: { ids: TileId[]; pts: T.Vector3[]; closed: boolean }[] = []; const trace = (ids: TileId[], closed: boolean) => { const q = new T.CatmullRomCurve3(ids.map(raw), closed, "centripetal"), n = closed ? ids.length : ids.length - 1; lines.push({ ids, pts: q.getPoints(n * 8).slice(0, closed ? -1 : undefined), closed }); ids.forEach((t, i) => (node[t] ??= { p: raw(t), d: q.getTangent(i / n).normalize() })); };
  trace(ringIds, true); for (const k of ["a", "b"]) { const l = M.tiles.filter((t) => t.includes(k)); trace([TILES[l[0]].prev[0], ...l, TILES[l.at(-1)!].next[0]], false); }
  const road = lines.flatMap((l) => l.pts.filter((_, i) => i % 2 === 0)), ring = lines[0].pts, box = new T.Box3().setFromPoints(road), center = box.getCenter(new T.Vector3()), size: [number, number] = [box.max.x - box.min.x, box.max.z - box.min.z];
  const dRoad = (x: number, z: number) => { let m = 1e9; for (const p of road) m = Math.min(m, (p.x - x) ** 2 + (p.z - z) ** 2); return Math.sqrt(m); };
  const inside = (x: number, z: number) => { let o = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i], b = ring[j]; if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) o = !o; } return o; };
  /* 地块：横着的路放在路后面（房子不挡路），竖着的路左右轮流放 */
  const used: [number, number, number, number][] = []; let last = 1; const place = (t: TileId, w: number, h: number): { v: T.Vector3; bad: number; front: boolean } => {
    const { p, d } = node[t], flat = Math.abs(d.x) > Math.abs(d.z); let best = -1e9, out = new T.Vector3(), side = 1, bad = 0; for (const s of [1, -1]) for (const e of [0, 0.35, 0.8]) for (const g of [0, 0.4, -0.4, 0.9, -0.9, 1.6, -1.6, 2.4, -2.4]) {
      const n = flat ? new T.Vector3(0, 0, -s) : new T.Vector3(s, 0, 0), off = 1.2 + 0.42 + (flat ? h : w) + e, x = p.x + n.x * off + (flat ? g : 0), z = p.z + n.z * off + (flat ? 0 : g); let hit = 0; for (const [a, b] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) hit += Math.max(0, 1.5 - dRoad(x + a * w, z + b * h)); for (const [a, b, q, r] of used) { const ox = w + q + 0.22 - Math.abs(a - x), oz = h + r + 0.22 - Math.abs(b - z); if (ox > 0 && oz > 0) hit += Math.min(ox, oz) * 3; }
      const v = -hit * 6 - e * 0.5 - Math.abs(g) * 0.4 - (flat ? (s < 0 ? 1.6 : 0) : s === last ? 0.7 : 0); if (v > best + 1e-6) { best = v; out = new T.Vector3(x, 0, z); side = s; bad = hit; } } if (!flat) last = side; return { v: out, bad, front: flat && side < 0 }; };
  for (const big of [true, false]) for (const t of M.props) if ((TILES[t].kind === "big") === big) { const w = big ? 1.85 : 1.5, h = big ? 1.45 : 1.3, { v, bad } = place(t, w, h); if (bad > 0.4) console.warn("地块挤了", t, TILES[t].name, bad.toFixed(2)); used.push([v.x, v.z, w, h]); lot[t] = { c: v, big, w, h }; }
  /** 站在这儿会不会挡住后面的地块 */
  const behind = (x: number, z: number, w: number) => used.some(([a, b, q]) => Math.abs(a - x) < q + w && z > b && z - b < 4.4);
  const pubs: [string, T.Vector3][] = []; for (const t of M.tiles) { const k = TILES[t].kind; if (!["bank", "hosp", "jail", "shop", "casino", "oil", "site", "tour", "tech"].includes(k) || pubs.some((q) => q[0] === k)) continue; const { v, bad, front } = place(t, 1.35, 1.1); if (bad > 0.05 || front || behind(v.x, v.z, 1.35)) continue; used.push([v.x, v.z, 1.35, 1.1]); pubs.push([k, v]); }
  const gapAt = (x: number, z: number) => { let m = dRoad(x, z) - 1.35; for (const [a, b, w, h] of used) m = Math.min(m, Math.max(Math.abs(a - x) - w, Math.abs(b - z) - h)); return m; };

  /* ---------- 地面 ---------- */
  const g = new Flat(), z0 = box.min.z - 11.5, X0 = box.min.x - 110, X1 = box.max.x + 110, far = (x: number) => px(z0) + noise(x * 0.06) * 26, rim: Pt[] = []; for (let x = X0; x <= X1; x += 2) rim.push([px(x), far(x)]); g.strip(rim, rim.map(([x]): Pt => [x, px(box.max.z + 60)]), "#eaf7da"); g.ink(rim as Path, 5, "#9ccaa4", { taper: 0.01 });
  /** 离这儿最近的是哪条街（地图里的第几条） */
  const zones = M.props.filter((t) => TILES[t].street >= 0).map((t) => ({ i: M.streets.indexOf(TILES[t].street), p: node[t].p })), zone = (x: number, z: number) => { let m = 1e9, o = 0; for (const q of zones) { const d = Math.hypot(q.p.x - x, q.p.z - z); if (d < m) { m = d; o = q.i; } } return [o, m]; };
  /* 草地只轻轻涂几笔，颜色跟着街区稍微变一点 */
  const wash = (x: number, z: number, w: number, h: number) => { const n = Math.max(3, Math.round(h / 0.44)); for (let i = 0; i < n; i++) { const k = (i / (n - 1) - 0.5) * 1.8, e = (w / 2) * Math.sqrt(Math.max(0.1, 1 - k * k * 0.9)) * rnd(0.86, 1.08), Y = z - h / 2 + (h * i) / (n - 1); g.ink(S([[px(x - e), px(Y)], [px(x), px(Y - 0.1)], [px(x + e), px(Y - 0.22)]], false, 8), 42, WASH[id][zone(x, z)[0]], { taper: 0.03, v: 0.12, wob: 3 }); } };
  for (let x = box.min.x - 12; x < box.max.x + 14; x += 15) for (let z = box.min.z - 8; z < box.max.z + 12; z += 9.5) wash(x + rnd(-3, 3), z + rnd(-1.8, 1.8), rnd(6, 9.5), rnd(1.4, 2.8));
  /* 水：一号地图中间有个小池塘，海岛图的海湾从镜头这边伸进来 */

  const water: ((x: number, z: number) => number)[] = [], ripples = (l: [number, number][]) => { for (const [x, z] of l) g.ink(S([[px(x - 0.8), px(z)], [px(x - 0.4), px(z - 0.16)], [px(x), px(z)], [px(x + 0.4), px(z - 0.16)], [px(x + 0.8), px(z)]], false, 6), 6, "#7fc0e6"); };
  const pool = (x: number, z: number, r: number, k: number) => { const mkp = (q: number) => S(Array.from({ length: 11 }, (_, i): Pt => { const a = (i / 11) * 6.283, d = (r + noise(i * 1.7 + id) * r * 0.12) * q; return [px(x + Math.cos(a) * d * k), px(z + Math.sin(a) * d)]; }), true, 10); g.fill(mkp(1.13), "#f6e7bd").fill(mkp(1), "#bfe4f7").ink(mkp(1), 5, "#6fb4dc"); ripples([[x - r * 0.4, z - r * 0.2], [x + r * 0.5, z + r * 0.25], [x - r * 0.1, z + r * 0.5]]); water.push((a, b) => Math.hypot((a - x) / k, b - z) - r * 1.2); };
  const pondAt = { x: 0, z: 0 }; if (id === 0) { let b = { x: 0, z: 0, r: 0 }; for (let x = box.min.x; x < box.max.x; x += 1) for (let z = box.min.z; z < box.max.z; z += 1) { if (!inside(x, z)) continue; const r = gapAt(x, z); if (r > b.r) b = { x, z, r }; } pondAt.x = b.x; pondAt.z = b.z; pool(b.x, b.z, Math.min(3.4, b.r * 0.72), 1.5); }
  else { const zc = box.max.z + 8.6, xs = [box.min.x - 60, box.min.x - 20, box.min.x, box.min.x + 14, 7.35 * U + 2.4], bay: [number, number][] = [[8.4 * U, box.max.z + 4], [8.5 * U, 8.4 * U], [8.7 * U, 6.5 * U], [9 * U, 5.95 * U], [9.3 * U, 6.5 * U], [9.5 * U, 8.4 * U], [9.6 * U, box.max.z + 4]]; const shore = (o: number): Pt[] => [...xs.slice(0, 4).map((x, i): Pt => [x, zc + noise(i * 2.3) * 0.9 - o]), [8.0 * U - 3 - o, zc - 0.6 - o], ...bay.map(([x, z], i): Pt => [x + (i < 3 ? -o : i > 3 ? o : 0), z - (i > 1 && i < 5 ? o : 0)]), [10 * U + 3 + o, zc - 0.6 - o], [box.max.x - 8, zc + 0.8 - o], [box.max.x + 4, zc - o], [box.max.x + 24, zc + 0.6 - o], [box.max.x + 60, zc - o]];
    const curve = (o: number) => S(shore(o).map(([x, z]): Pt => [px(x), px(z)]), false, 14), down = (q: Path) => [...q, [q.at(-1)![0], px(box.max.z + 70)], [q[0][0], px(box.max.z + 70)]] as Pt[]; g.fill(down(curve(0.62)), "#f6e7bd"); const q = curve(0); g.fill(down(q), "#bfe4f7").ink(q, 5.5, "#6fb4dc", { taper: 0.01 }); const pts = q.filter((_, i) => i % 5 === 0).map(([x, z]) => [x * K, z * K]), poly = down(q).map(([x, z]) => [x * K, z * K]);
    water.push((x, z) => { let m = 1e9, o = false; for (const [a, b] of pts) m = Math.min(m, Math.hypot(a - x, b - z)); for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) if (poly[i][1] > z !== poly[j][1] > z && x < ((poly[j][0] - poly[i][0]) * (z - poly[i][1])) / (poly[j][1] - poly[i][1]) + poly[i][0]) o = !o; return o ? -m : m - 0.8; }); ripples([[9 * U, 7 * U], [8.8 * U, 8.6 * U], [9.2 * U, 10 * U], [2 * U, zc + 3.4], [4.4 * U, zc + 5], [8.8 * U, zc + 3], [12 * U, zc + 3.6], [14.4 * U, zc + 5.4], [-1.5 * U, zc + 5], [6.8 * U, zc + 7.5]]); }

  const wet = (x: number, z: number) => Math.min(1e9, ...water.map((f) => f(x, z)));

  /* ---------- 路 ---------- */
  const side = (l: (typeof lines)[number], i: number) => { const n = l.pts.length, at = (k: number) => l.pts[l.closed ? (k + n) % n : Math.min(n - 1, Math.max(0, k))], p = at(i), a = at(i - 1), b = at(i + 1), q = Math.hypot(b.x - a.x, b.z - a.z) || 1; return { x: px(p.x), z: px(p.z), nx: -(b.z - a.z) / q, nz: (b.x - a.x) / q }; };
  const band = (l: (typeof lines)[number], h: number, col: string, dz = 0, a = 0, b = l.pts.length - (l.closed ? 0 : 1)) => { const A: Pt[] = [], B: Pt[] = []; for (let i = a; i <= b; i++) { const q = side(l, i), e = h + noise(i * 0.45 + h) * 2.2, f = h + noise(i * 0.45 + 50) * 2.2; A.push([q.x + q.nx * e, q.z + q.nz * e + dz]); B.push([q.x - q.nx * f, q.z - q.nz * f + dz]); } g.strip(A, B, col); };
  for (const l of lines) band(l, EDGE, "#d5cbad", 17); for (const l of [...lines].reverse()) band(l, EDGE, INK);
  const signs: T.Mesh[] = []; for (const l of [lines[1], lines[2], lines[0]]) l.ids.forEach((t, i) => {
    if (!l.closed && (!i || i === l.ids.length - 1)) return; const a = i * 8 - 4 - (!l.closed && i === 1 ? 4 : 0), b = i * 8 + 4 + (!l.closed && i === l.ids.length - 2 ? 4 : 0), A: Pt[] = [], B: Pt[] = [], C = (u: number, v: number): Pt => { const f = a + (b - a) * u, k = Math.floor(f), q = side(l, k), r = side(l, k + 1), w = f - k; return [q.x + (r.x - q.x) * w + (q.nx + (r.nx - q.nx) * w) * v * HW, q.z + (r.z - q.z) * w + (q.nz + (r.nz - q.nz) * w) * v * HW]; }; const s0 = 0.022, j = i * 7.3 + (l.closed ? 0 : 200); for (let k = 0; k <= 10; k++) { const u = s0 + (1 - s0 * 2) * (k / 10); A.push(C(u, 0.985 + noise(k * 0.5 + j) * 0.012)); B.push(C(u, -0.985 + noise(k * 0.5 + j + 40) * 0.012)); }
    const kind = KIND[TILES[t].kind], p = node[t].p; g.strip(A, B, PAPER); if (kind) { const A2: Pt[] = [], B2: Pt[] = []; for (let k = 0; k <= 10; k++) { const u = 0.03 + 0.945 * (k / 10); const [x1, y1] = C(u, 0.94), [x2, y2] = C(u, -0.94); A2.push([x1 + 3, y1 + 3]); B2.push([x2 + 3, y2 + 3]); } g.strip(A2, B2, kind[1]); const D = dark(kind[1], 0.9), cx = px(p.x), cz = px(p.z), flat = Math.abs(node[t].d.x) > Math.abs(node[t].d.z), wx = flat ? 112 : 66, wz = flat ? 62 : 100; for (let k = 0; k < 3; k++) g.ink(O([cx + wx - 66 + k * 17, cz + wz], [cx + wx, cz + wz - 44 + k * 13]), 10, D, { taper: 0.1 });
      const m = new T.Mesh(PLANE, word(kind[0])); const w = flat ? 2.75 : 2.25; m.scale.set(w, 1, w * 0.39 * 1.12); m.position.set(p.x, 0, p.z); m.renderOrder = 10; signs.push(m); }
    else { const x = px(p.x), y = px(p.z), k = TILES[t].street < 0 ? 5 : (TILES[t].street - M.streets[0]) % 5, G = "#d3cbbb"; if (k === 0) g.ink(E(x, y, 25, 16), 5, G, { taper: 0 }); else if (k === 1) for (const d of [-1, 0, 1]) g.fill(E(x + d * 26, y, 6, 4.6), G); else if (k === 2) g.ink(S([[x - 34, y], [x - 14, y - 10], [x + 12, y + 8], [x + 34, y - 4]], false, 8), 5, G); else if (k === 3) g.ink(L([x - 24, y + 13], [x + 24, y + 13], [x, y - 17]), 5, G, { taper: 0 }); else if (k === 4) for (const d of [-1, 1]) g.ink(O([x - 18, y - d * 13], [x + 18, y + d * 13]), 5, G); else { g.ink(E(x, y, 30, 19), 5, G, { taper: 0 }); g.ink(E(x, y, 16, 10), 5, G, { taper: 0 }); } }
  });
  group.add(g.mesh(0), ...signs);

  /* ---------- 远处的山、云、太阳 ---------- */
  const b = new Flat(true), hills = (y: number, h: number, st: number, col: string, k: number) => { const p: Pt[] = []; let i = 0; for (let x = X0; x <= X1; x += st) p.push([px(x), -px(y + h * (0.35 + 0.65 * Math.abs(noise(i++ * 0.83 + k))))]); const q = S(p, false, 12); b.strip(q, q.map(([x]): Pt => [x, 60]), col); b.ink(q, 4.6, "#9ccaa4", { taper: 0.01 }); }; for (let i = 0; i < 16; i++) b.ink(O([px(X0 + 14 + i * 13), -px(6.6 + noise(i * 3.1) * 1.6)], [px(X0 + 14 + i * 13 + rnd(4, 7)), -px(6.8 + noise(i * 3.1) * 1.6)]), 44, "#d6edf9", { taper: 0.05 }); hills(1, 3.4, 9, "#d8f1d5", 3); hills(0.2, 2.3, 7, "#c9eac9", 9); const bm = b.mesh(-5); bm.position.z = z0; group.add(bm);
  const cloud = (k: number) => () => { sh(S([[-80, 20], [-86, -6], [-52, -16], [-30, -40], [10, -38 - k * 6], [30, -16], [66, -14], [80, 16], [30, 24], [-20, 22]]), PAPER, 4, { ink: "#a9cfe0" }); };
  const sky = (x: number, y: number, q: ReturnType<typeof cut>, s: number) => { const m = new Card(q, K * s); m.position.set(x, y, z0 - 0.1); m.renderOrder = -4; group.add(m); return m; }; for (let i = 0; i < 6; i++) drift.push(sky(box.min.x - 14 + i * ((size[0] + 28) / 5), 6.4 + (i % 3) * 1.1, cut("cloud" + (i % 2), cloud(i % 2)), 1.5));
  sky(center.x - size[0] * 0.2, 3.4, cut("decor:balloon", DECOR.balloon), 1.3); sky(center.x + size[0] * 0.16, 5, cut("decor:balloon", DECOR.balloon), 0.95);
  sky(box.max.x - 7, 7.6, cut("sun", () => { sh(E(0, 0, 48), YEL, 4.6, { ink: "#b87f10" }); for (let i = 0; i < 11; i++) { const a = (i / 11) * 6.28 + 0.2; ink(O([Math.cos(a) * 62, Math.sin(a) * 62], [Math.cos(a) * 78, Math.sin(a) * 78]), 5, "#f0b02a"); } for (const d of [-14, 14]) dot(d, -6, 4.6); ln([[-13, 8], [0, 15], [13, 8]], 4); }), 1.5);

  /* ---------- 每条街自己的装饰物、树、花草 ---------- */
  const art = (k: string) => (DECOR[k] ? cut("decor:" + k, DECOR[k]) : cut("art:" + k, ART[k]));
  /* 先把要用的图都画好，再重新定种子，不然第二次进同一张地图摆法会变 */
  const trees = id ? ["palm", "palm", "tree0", "palm", "pine"] : ["tree0", "pine", "tree1", "pine", "tree2"], sea: [string, number, number][] = id ? [["pier", 8.62, 7.0], ["yacht", 9.0, 8.4], ["whale", 9.05, 10.1], ["buoy", 8.75, 11.4], ["sloop", 9.4, 12.7]] : [];
  for (const k of [...THEME[id].flat(), ...EXTRA[id], ...trees, "ducks", "bush", "rock", "grass", "flower0", "flower1", "flower2", ...sea.map((q) => q[0])]) art(k);
  /** 地图本来的装饰。盖了房子以后，被街景压住的先收起来（hid 是被几样压着） */
  const deco: { m: Card; x: number; z: number; w: number; h: number; hid: number; big: boolean }[] = [];
  const put = (k: string, x: number, z: number, s = 1, big = false) => { const q = art(k), m = new Card(q, K * s); m.at(x, 0, z); group.add(m); const w = (q.w * K * s) / 2; deco.push({ m, x: x + (0.5 - q.cx) * w * 2, z, w, h: q.h * K * s, hid: 0, big }); };
  for (const [k, v] of pubs) { const m = new Card(cut("pub:" + k, () => publicHouse(k)), KH * 0.98); m.at(v.x - 0.15, 0, v.z + 0.7); group.add(m); }
  seed(4100 + id * 57); const taken: [number, number, number][] = [], ok = (x: number, z: number, r: number) => gapAt(x, z) > r && wet(x, z) > r && taken.every(([a, d, q]) => Math.hypot(a - x, (d - z) * 1.3) > q + r), RX = () => rnd(box.min.x - 13, box.max.x + 13), RZ = () => rnd(z0 + 2, box.max.z + (id ? 6 : 10));
  const props = [...M.props.map((t) => lot[t]), ...pubs.map(([, c]) => ({ c, w: 1.35, h: 1.1 }))];
  /* 装饰物：离自己那条街越近越好，不压路和地块，也不挡住后面的、不被前面的楼挡住 */
  if (!id) put("ducks", pondAt.x + 1.2, pondAt.z + 0.9, 1.1);
  for (const [k, r, c] of sea) { put(k, r * U, c * U, 1.25); taken.push([r * U, c * U, 2.2]); }
  const BIG: Record<string, number> = { ferris: 1.95, beacon: 1.55, mill: 1.45, pavilion: 1.4, train: 1.4, arch: 1.35 };
  for (const n of [0, 1]) THEME[id].forEach((pair, i) => { const k = pair[n], q = art(k), s = BIG[k] ?? (n ? 1.12 : 1.22), w = (q.w * K * s) / 2, h = q.h * K * s, own = zones.filter((o) => o.i === i); let best = -1e9, at: Pt = [0, 0];
    for (let j = 0; j < 700; j++) { const o = own[j % own.length].p, x = o.x + rnd(-11, 11), z = o.z + rnd(-9.5, 9.5); if (z < z0 + 1.6 || !ok(x, z, 0.45) || [-w, -w / 2, 0, w / 2, w].some((e) => gapAt(x + e, z) < 0.3 || wet(x + e, z) < 0.35 || [0.5, 1, 1.5].some((f) => dRoad(x + e, z - h * f) < 1.3)) || taken.some(([a, d, r]) => Math.abs(a - x) < w + r && Math.abs(d - z) < 3.4)) continue;
      let v = -Math.hypot(o.x - x, o.z - z) - (zone(x, z)[0] === i ? 0 : 5); for (const l of props) { const dx = Math.abs(l.c.x - x), dz = z - l.c.z; if (dx < l.w + w && dz > 0 && dz < h * 1.5 + l.h) v -= 7; if (dx < l.w + w * 0.7 && dz < 0 && dz > -6.5) v -= 7; } if (v > best) { best = v; at = [x, z]; } }
    if (best < -18) return void console.warn("装饰没地方放", k); put(k, at[0], at[1], s, true); taken.push([at[0], at[1], w + 0.35]); });
  /* 剩下的大空当再补几件，每样只放一次，免得看着重复 */
  for (let n = 0; n < EXTRA[id].length; n++) { let b = 0, at: Pt = [0, 0]; for (let j = 0; j < 500; j++) { const x = rnd(box.min.x - 5, box.max.x + 5), z = rnd(box.min.z, box.max.z + 5); if (wet(x, z) < 2.4 || dRoad(x, z - 2.6) < 2.6 || behind(x, z, 1.3)) continue; const r = Math.min(gapAt(x, z), ...taken.map(([a, d, q]) => Math.hypot(a - x, (d - z) * 1.2) - q)); if (r > b) { b = r; at = [x, z]; } } if (b < 2.3) break; put(EXTRA[id][n], ...at, BIG[EXTRA[id][n]] ?? 1.2, true); taken.push([...at, 1.6]); }
  for (let i = 0, n = 0; i < 1500 && n < 24; i++) { const x = RX(), z = RZ(); if (!ok(x, z, 1.5) || behind(x, z, 1.5) || [1.5, 2.6, 3.6].some((k) => dRoad(x, z - k) < 1.7) || taken.some(([a, d]) => Math.hypot(a - x, d - z) < 6.5)) continue; const m = 2 + Math.floor(rnd(2.4)), l: [number, number][] = [[0, 0], [1.15, -0.75], [-1.1, -0.55], [0.3, -1.4]]; l.slice(0, m).forEach(([a, d], q) => { if (gapAt(x + a, z + d) > 0.5 && wet(x + a, z + d) > 0.4) put(trees[(n + q * 2) % 5], x + a, z + d, rnd(1.05, 1.3)); }); if (n % 3 === 0 && gapAt(x + 1.3, z + 0.4) > 0.6) put(n % 2 ? "bush" : "rock", x + 1.3, z + 0.4, 1); taken.push([x, z - 0.5, 1.8]); n++; }
  for (let i = 0, n = 0; i < 1500 && n < 30; i++) { const x = RX(), z = RZ(); if (!ok(x, z, 0.5)) continue; const f = "flower" + (n % 3); put(f, x, z, 1.15); if (n % 2) put("flower" + ((n + 1) % 3), x + 0.55, z + 0.22, 1.05); taken.push([x, z, 3]); n++; }
  for (let i = 0, n = 0; i < 2000 && n < 50; i++) { const x = RX(), z = RZ(); if (!ok(x, z, 0.35)) continue; put("grass", x, z, 1.3); taken.push([x, z, 1.8]); n++; }

  /* ---------- 盖了房子才出来的街景 ---------- */
  /* 位置先占好（只在 search 时算）：每一级轮流给每块地找地方，免得先来的把空地占光。先摆每一级的主角（大的先挑），再摆配角 */
  interface Spot { k: string; x: number; z: number; s: number; lv: number; /** 摆到第几级为止（挤的地方升级时原地换一样更好的） */ till: number }
  type Box = [number, number, number, number]; /* 画面上占的方块：左右、上下；谁挡住谁按这个算 */
  const spots: Record<TileId, Spot[]> = {}, memo = new Map<number, number>(), G = 0.5, gap = (x: number, z: number) => { const a = Math.round(x / G), b = Math.round(z / G), k = a * 4096 + b; let v = memo.get(k); if (v === undefined) memo.set(k, (v = Math.min(gapAt(a * G, b * G), wet(a * G, b * G) - 0.2))); return v; };
  const near = new Map<number, number>(), road2 = (x: number, z: number) => { const a = Math.round(x * 4), b = Math.round(z * 4), k = a * 4096 + b; let v = near.get(k); if (v === undefined) near.set(k, (v = dRoad(a / 4, b / 4))); return v; };
  const box2 = (x: number, z: number, w: number, h: number): Box => [x - w, x + w, z * 0.61 - h, z * 0.61], over = (a: Box, b: Box) => { const u = Math.min(a[1], b[1]) - Math.max(a[0], b[0]), v = Math.min(a[3], b[3]) - Math.max(a[2], b[2]); return u > 0 && v > 0 ? (u * v) / ((a[1] - a[0]) * (a[3] - a[2])) : 0; };
  const homes = props.map((c) => ({ c, b: box2(c.c.x, c.c.z + c.h * 0.6, c.w * 0.85, "big" in c ? 2.4 : 2) })), set: { z: number; b: Box }[] = [], feet: [number, number, number][] = [];
  /** 压住：脚挨着脚，或者站在前面把它挡掉小半 */
  const press = (x: number, z: number, w: number, h: number) => deco.filter((d) => (Math.abs(d.x - x) < (d.w + w) * 0.72 && Math.abs(d.z - z) < 1) || over(d.z > z ? box2(x, z, w, h) : box2(d.x, d.z, d.w, d.h), d.z > z ? box2(d.x, d.z, d.w, d.h) : box2(x, z, w, h)) > 0.34);
  const spotsOf = (t: TileId, far = 1.3, G = 0.5, over = false) => { const l = lot[t], o: Pt[] = [], cross = (x: number, z: number) => [0.3, 0.45, 0.6, 0.75, 0.9].some((f) => road2(l.c.x + (x - l.c.x) * f, l.c.z + (z - l.c.z) * f) < 1.1); for (let x = Math.round((l.c.x - 12) / G) * G; x <= l.c.x + 12; x += G) for (let z = Math.round((l.c.z - 11) / G) * G; z <= l.c.z + (over ? 14 : 8); z += G) { if (z < z0 + 1 || (G < 0.5 ? Math.min(gapAt(x, z), wet(x, z) - 0.2) : gap(x, z)) < 0.2) continue; const d = Math.hypot(l.c.x - x, l.c.z - z); if (M.props.every((q) => q === t || Math.hypot(lot[q].c.x - x, lot[q].c.z - z) * far > d) && (over || !cross(x, z))) o.push([x, z]); } return o; };
  const mine = M.props.filter((t) => SCENE[TILES[t].name]), free0: Record<TileId, Pt[]> = {}; for (const t of mine) { spots[t] = (search ? [] : (SPOTS[id][t] ?? [])).map(([k, x, z, s, lv, till = 5]) => ({ k, x, z, s, lv, till })); if (search) free0[t] = spotsOf(t); }
  /** 不被楼挡住的有几成（自己家按盖满算，别家按三层算） */
  const shown = (b: Box, z: number, l: Lot) => { const hs = homes.filter((o) => o.c.c.z >= z && Math.abs(o.c.c.x - l.c.x) < 17).map((o) => box2(o.c.c.x, o.c.c.z + o.c.h * 0.6, "big" in o.c && o.c.big ? 2.2 : 1.45, /* 楼的真实高度 */ o.c === l ? 5.9 : "big" in o.c ? (o.c.big ? 4.6 : 4.3) : 3.2)).filter((q) => over(b, q) > 0); let n = 0; if (!hs.length) return 1; for (let i = 0; i < 8; i++) for (let j = 0; j < 6; j++) { const x = b[0] + ((i + 0.5) / 8) * (b[1] - b[0]), y = b[2] + ((j + 0.5) / 6) * (b[3] - b[2]); if (!hs.some((q) => x > q[0] && x < q[1] && y > q[2] && y < q[3])) n++; } return n / 48; };
  const find = (t: TileId, k: string, s: number, lv: number, least: number, most = 0.4) => { const l = lot[t], q = sizeOf("yard:" + k, PIECE(k)), w = (q.w * K * s) / 2, h = q.h * K * s, off = (0.5 - q.cx) * w * 2; let best = least, at: Pt | null = null;
    const hs = homes.filter((o) => Math.abs(o.c.c.x - l.c.x) < 17 && Math.abs(o.c.c.z - l.c.z) < 21), ss = set.filter((o) => o.b[1] > l.c.x - 16 && o.b[0] < l.c.x + 16), ft = feet.filter(([a, d]) => Math.abs(a - l.c.x) < 17 && Math.abs(d - l.c.z) < 19);
    for (const [x, z] of free0[t]) { const X = x + off; let v = -Math.hypot(l.c.x - x, l.c.z - z) * (lv < 2 ? 1.9 : 1.1); if (v <= best || gap(X - w * 0.75, z) < 0.05 || gap(X + w * 0.75, z) < 0.05 || ft.some(([a, d, r]) => Math.abs(a - X) < (r + w) * 0.8 && Math.abs(d - z) < 1.5) || [0.35, 0.7, 1].some((f) => [-0.8, 0, 0.8].some((e) => road2(X + e * w, z - h * f * 1.2) < 1.2))) continue;
      const b = box2(X, z, w, h), b9 = box2(X, z, w, h * 1.08);
      for (const o of hs) { if (z > o.c.c.z) v -= o.c === l ? over(o.b, b) * 150 : over(/* 镜头有透视，远处的会往中间收，两边多留点 */ [o.b[0] - 1.1, o.b[1] + 1.1, o.b[2], o.b[3]], b9) * 260; if (v <= best) break; }
      if (v > best) { const f = 1 - shown(b, z, l); if (f > most) continue; v -= f * 38; }
      if (v > best) for (const o of ss) { v -= z > o.z ? over(o.b, b) * 19 : over(b, o.b) * 19; if (v <= best) break; }
      if (v > best) { for (const d of press(X, z, w, h)) v -= d.big ? 4 : 0.5; if (v > best) { best = v; at = [x, z]; } } }
    if (!at) return false; const X = at[0] + off; spots[t].push({ k, x: at[0], z: at[1], s, lv, till: 5 }); set.push({ z: at[1], b: box2(X, at[1], w, h) }); feet.push([X, at[1], w]); return true; };
  if (search) {
  const LADDER = [[0, 1, -27, 0.3], [0, 0.85, -27, 0.3], [0, 0.72, -30, 0.35], [0, 0.6, -34, 0.45], [1, 0.85, -34, 0.45], [0, 0.85, -60, 0.6], [0, 0.6, -110, 0.85]] as const;
  const star = (t: TileId, lv: number, n: number = LADDER.length) => { const A = SCENE[TILES[t].name].add[lv - 1]; return LADDER.slice(0, n).some(([i, k, least, most]) => A[i] && find(t, A[i][0], A[i][1] * k, lv, least, most)); };
  /* 四周最挤的地：只要两个好位置，一二三四五级在这两处轮流原地换 */
  const tight = [...mine].sort((a, b) => free0[a].length - free0[b].length).slice(0, TIGHT); for (const t of tight) { free0[t] = spotsOf(t, 1.5, 0.25); for (const [hi, lows] of [[5, [3, 1]], [4, [2]]] as [number, number[]][]) { const was = free0[t]; /* 自己这边实在没好地方，就用路对面的空地 */ if (!star(t, hi, 3) && ((free0[t] = spotsOf(t, 2.4, 0.25, true)), !star(t, hi, 3)) && ((free0[t] = was), !star(t, hi))) { console.warn("街景没地方放", TILES[t].name, hi, free0[t].length); continue; } free0[t] = was; const big = spots[t].at(-1)!, B = sizeOf("yard:" + big.k, PIECE(big.k)), W = B.w * big.s * 1.08, H = B.h * big.s, X = big.x + (0.5 - B.cx) * B.w * K * big.s; let next = hi; for (const lv of lows) { const [k, s0] = SCENE[TILES[t].name].add[lv - 1][0], c = sizeOf("yard:" + k, PIECE(k)), s = Math.min(s0, W / c.w, H / c.h); spots[t].push({ k, x: X - (0.5 - c.cx) * c.w * K * s, z: big.z, s, lv, till: next - 1 }); next = lv; } } }
  const rest = mine.filter((t) => !tight.includes(t)); for (const lv of [5, 4, 3, 2, 1]) for (const t of rest) if (!star(t, lv)) console.warn("街景没地方放", TILES[t].name, lv);
  for (const lv of [1, 2, 3, 4, 5]) for (const n of [1, 2]) for (const t of rest) { const q = SCENE[TILES[t].name].add[lv - 1][n]; if (q && !spots[t].some((o) => o.lv === lv && o.k === q[0])) find(t, q[0], q[1], lv, -15); }
  }
  /** 检查用：露出来不到一半的、缩得很小的 */
  if (search) for (const t of mine) for (const q of spots[t]) { const c = sizeOf("yard:" + q.k, PIECE(q.k)), w = (c.w * K * q.s) / 2, e = q.till < 5 ? 1 : shown(box2(q.x + (0.5 - c.cx) * w * 2, q.z, w, c.h * K * q.s), q.z, lot[t]); if (e < 0.5 || q.s < 0.75) console.warn("街景被挡", TILES[t].name, q.lv, q.k, e.toFixed(2), q.s.toFixed(2)); }
  /** 街景脚下的地面：店门口一片，每样大件脚下一片，中间连起来；碰到路、水、别人的地就停 */
  const turf = (t: TileId, lv: number) => { const kind = SCENE[TILES[t].name].ground, [col, line] = GROUND[kind], l = lot[t], N = 40, rd = road.filter((p) => Math.abs(p.x - l.c.x) < 17 && Math.abs(p.z - l.c.z) < 17), by = used.filter(([u, v]) => Math.abs(u - l.c.x) < 17 && Math.abs(v - l.c.z) < 17), free = (x: number, z: number) => rd.every((p) => (p.x - x) ** 2 + (p.z - z) ** 2 > 2.96) && wet(x, z) > 0.5 && !by.some(([u, v, w, h]) => !(u === l.c.x && v === l.c.z) && Math.abs(u - x) < w + 0.1 && Math.abs(v - z) < h + 0.1);
    const blob = (cx: number, cz: number, R: number, k = 1.3): Pt[] | null => { if (!free(cx, cz)) return null; const r: number[] = []; for (let i = 0; i < N; i++) { const a = (i / N) * 6.283; let q = 0.2; while (q < R && free(cx + Math.cos(a) * q * k, cz + Math.sin(a) * q)) q += 0.15; r.push(q); } const sm = r.map((v, i) => Math.min(v, (r[(i + 1) % N] + r[(i + N - 1) % N] + v) / 3 + 0.2)); return S(Array.from({ length: N / 2 }, (_, i): Pt => { const a = ((i * 2) / N) * 6.283, q = sm[i * 2]; return [px(cx + Math.cos(a) * q * k), px(cz + Math.sin(a) * q)]; }), true, 4); };
    const at: [number, number, number][] = [[l.c.x, l.c.z, 3 + lv * 0.35]]; for (const q of spots[t] ?? []) { if (q.lv > lv || q.till < lv) continue; const w = (sizeOf("yard:" + q.k, PIECE(q.k)).w * K * q.s) / 2; at.push([q.x, q.z - 0.1, Math.max(1.3, w * 0.95)]); for (const f of [0.35, 0.6, 0.82]) at.push([l.c.x + (q.x - l.c.x) * f, l.c.z + (q.z - l.c.z) * f, 1.25]); }
    seed(+t.replace(/\D/g, "") * 7 + 3); const f = new Flat(), l2 = at.map((a) => blob(...a)).filter((p): p is Pt[] => !!p); for (const p of l2) f.ink(p as Path, 13, line, { taper: 0 }); for (const p of l2) f.fill(p, col);
    for (const [x, z, R] of at) if (R > 1.26) for (let i = 0; i < R * 7; i++) { const a = rnd(6.283), q = Math.sqrt(rnd()) * R * 0.85, X = x + Math.cos(a) * q * 1.2, Z = z + Math.sin(a) * q; if (!free(X, Z)) continue; const u = px(X), v = px(Z); mark(f, kind, line, u, v, i); } return f.mesh(2); };
  const scene = (t: TileId, lv: number): Bit[] => { if (!lv || !spots[t]) return []; const g = turf(t, lv), at = spots[t].filter((q) => q.lv <= lv && q.till >= lv), under = at.flatMap((q) => { const c = sizeOf("yard:" + q.k, PIECE(q.k)), w = (c.w * K * q.s) / 2; return press(q.x + (0.5 - c.cx) * w * 2, q.z, w, c.h * K * q.s); }), hide = (n: number) => { for (const d of under) { d.hid += n; d.m.visible = !d.hid; } }; hide(1); return [{ o: g, lv, free: () => { hide(-1); g.removeFromParent(); g.geometry.dispose(); } }, ...at.map((q) => { const m = new Card(cut("yard:" + q.k, PIECE(q.k), /* 背景不用那么细，省手机内存 */ 1.4), K * q.s); m.at(q.x, 0, q.z); return { o: m, lv: q.lv, free: () => m.free() }; })]; };

  return { group, node, lot, center, size, drift, scene, spots: Object.fromEntries(mine.map((t) => [t, spots[t].map((q): [string, number, number, number, number, number?] => [q.k, +q.x.toFixed(2), +q.z.toFixed(2), +q.s.toFixed(2), q.lv, ...((q.till < 5 ? [q.till] : []) as [number?])])])) };
}
const PLANE = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
