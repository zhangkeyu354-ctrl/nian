/** 卡坦岛的地图：六边形、顶点、边。坐标照官方图录：x 每半格一步，y 是行；尖角朝上。 */
export type Terrain = "W" | "H" | "P" | "F" | "M" | "D";
/** 资源编号：0 木材 1 砖块 2 羊毛 3 小麦 4 矿石 */
export type Res = 0 | 1 | 2 | 3 | 4;
export const RES = ["木材", "砖块", "羊毛", "小麦", "矿石"] as const;
export const YIELD: Record<Terrain, Res | null> = { W: 0, H: 1, P: 2, F: 3, M: 4, D: null };
export const LAND: Record<Terrain, string> = { W: "森林", H: "丘陵", P: "牧场", F: "麦田", M: "山地", D: "沙漠" };
export interface Hex { x: number; y: number; t: Terrain; n: number }
/** t 是专港换哪种资源，-1 是什么都能三换一。d 是朝海的方向：0 东，逆时针每 60 度加一 */
export interface Port { e: number; t: Res | -1; d: number }
export interface Vert { x: number; y: number; hs: number[]; es: number[]; vs: number[] }
export interface Edge { a: number; b: number; hs: number[] }
export interface Topo { verts: Vert[]; edges: Edge[]; /** 每格六个顶点（北、东北、东南、南、西南、西北）和六条边（东北、东、东南、西南、西、西北） */ hv: number[][]; he: number[][] }
const VO = [[0, -2], [1, -1], [1, 1], [0, 2], [-1, 1], [-1, -1]] as const, DIR = ["NE", "E", "SE", "SW", "W", "NW"];
/** 边的朝向换成角度编号（东=0，逆时针） */
const ANG = [1, 0, 5, 4, 3, 2];
const near = new WeakMap<object, Topo>(), known = new Map<string, Topo>();
export function topo(hexes: Hex[]): Topo {
  const hit = near.get(hexes); if (hit) return hit;
  const key = hexes.map(h => h.x + "," + h.y).join(";"); let t = known.get(key);
  if (!t) {
    const verts: Vert[] = [], edges: Edge[] = [], vi = new Map<string, number>(), ei = new Map<string, number>(), hv: number[][] = [], he: number[][] = [];
    hexes.forEach((h, i) => {
      const vs = VO.map(([dx, dy]) => { const x = h.x + dx, y = h.y * 3 + dy, k = x + "," + y; let v = vi.get(k); if (v === undefined) { v = verts.push({ x, y, hs: [], es: [], vs: [] }) - 1; vi.set(k, v); } verts[v].hs.push(i); return v; });
      hv.push(vs); he.push(vs.map((a, j) => { const b = vs[(j + 1) % 6], k = Math.min(a, b) + "-" + Math.max(a, b); let e = ei.get(k); if (e === undefined) { e = edges.push({ a, b, hs: [] }) - 1; ei.set(k, e); verts[a].es.push(e); verts[b].es.push(e); verts[a].vs.push(b); verts[b].vs.push(a); } edges[e].hs.push(i); return e; }));
    });
    t = { verts, edges, hv, he }; known.set(key, t);
  }
  near.set(hexes, t); return t;
}
export const other = (e: Edge, v: number) => e.a === v ? e.b : e.a;
/** 点数出现的机会：2–12 分别有几种掷法 */
export const pips = (n: number) => n ? 6 - Math.abs(7 - n) : 0;

/** 官方图（2025 版规则书），港口位置按原图的木栈桥逐个核对过 */
const MAPS = {
  small: { rows: ["D W8 P11", "H6 P3 F4 M9", "F10 W5 H12 F11 P5", "W2 H9 M4 F8", "M6 W3 P10"], ports: "0.0.NW:3;0.1.NE:P;1.3.NE:3;2.4.E:3;3.3.SE:H;4.1.SE:F;4.0.SW:3;3.0.W:W;1.0.W:M", chips: [5, 2, 6, 3, 8, 10, 9, 12, 11, 4, 8, 10, 9, 4, 5, 6, 3, 11] },
  big: { rows: ["H10 P6 D", "H6 W2 M9 H11", "F3 M11 F5 W10 P4", "D P5 W4 M6 P3 W8", "F12 M10 P2 H4 F11", "F8 W3 F9 W5", "H9 P12 M8"], ports: "0.0.NW:3;0.1.NE:P;1.3.NE:3;3.5.E:3;4.4.SE:H;6.2.E:P;6.1.SE:F;6.0.SW:3;5.0.W:W;3.0.SW:3;2.0.W:M", chips: [2, 5, 4, 6, 3, 9, 8, 11, 11, 10, 6, 3, 8, 4, 8, 10, 11, 12, 10, 5, 4, 9, 5, 9, 12, 3, 2, 6] },
} as const;
export type MapSize = keyof typeof MAPS;
export interface Board { hexes: Hex[]; ports: Port[]; robber: number }
type Rng = (n: number) => number;
export function shuffle<T>(a: T[], r: Rng) { for (let i = a.length - 1; i > 0; i--) { const j = r(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function fixed(size: MapSize): Board {
  const m = MAPS[size], rows = m.rows.map(r => r.split(" ")), w = Math.max(...rows.map(r => r.length)), hexes: Hex[] = [], at = new Map<string, number>();
  rows.forEach((row, y) => row.forEach((k, c) => { at.set(y + "." + c, hexes.length); hexes.push({ x: w - row.length + 2 * c, y, t: k[0] as Terrain, n: Number(k.slice(1)) || 0 }); }));
  const T = topo(hexes), ports = m.ports.split(";").map(p => { const [pos, t] = p.split(":"), [y, c, d] = pos.split("."), j = DIR.indexOf(d); return { e: T.he[at.get(y + "." + c)!][j], t: (t === "3" ? -1 : YIELD[t as Terrain]) as Port["t"], d: ANG[j] }; });
  return { hexes, ports, robber: hexes.findIndex(h => h.t === "D") };
}
/** 从一个角开始逆时针一圈圈往里绕 */
function spiral(hexes: Hex[], r: Rng) {
  const cx = hexes.reduce((n, h) => n + h.x, 0) / hexes.length, cy = hexes.reduce((n, h) => n + h.y, 0) / hexes.length, left = new Set(hexes.map((_, i) => i)), out: number[] = [], step = [[2, 0], [1, -1], [-1, -1], [-2, 0], [-1, 1], [1, 1]];
  const find = (x: number, y: number) => hexes.findIndex((h, i) => left.has(i) && h.x === x && h.y === y), rim = (i: number) => step.filter(([dx, dy]) => find(hexes[i].x + dx, hexes[i].y + dy) >= 0).length;
  const ang = (i: number) => { const a = Math.atan2(-(hexes[i].y - cy) * Math.sqrt(3), hexes[i].x - cx); return a; };
  // 每一圈：最外层的格子按角度排好，从同一个方向的角接着往里走
  let start: number | null = null;
  while (left.size) {
    const ring = [...left].filter(i => rim(i) < 6).sort((a, b) => ang(a) - ang(b)), corners = ring.filter(i => rim(i) <= 3); let from: number;
    if (start === null) from = ring.indexOf((corners.length ? corners : ring)[r((corners.length ? corners : ring).length)]); else { const last = hexes[out[out.length - 1]], d = (i: number) => (hexes[i].x - last.x) ** 2 + 3 * (hexes[i].y - last.y) ** 2, want = start; from = ring.map((i, k) => ({ k, d: d(i), a: Math.abs(Math.atan2(Math.sin(ang(i) - want), Math.cos(ang(i) - want))) })).sort((a, b) => a.a - b.a || a.d - b.d)[0].k; }
    start = ang(ring[from]); for (let k = 0; k < ring.length; k++) { const i = ring[(from + k) % ring.length]; out.push(i); } for (const i of ring) left.delete(i);
  }
  return out;
}
export function redsTouch(hexes: Hex[]) { const red = hexes.filter(h => h.n === 6 || h.n === 8); return red.some(a => red.some(b => a !== b && Math.abs(a.x - b.x) + Math.abs(a.y - b.y) <= 2 && (Math.abs(a.y - b.y) === 1 ? Math.abs(a.x - b.x) === 1 : a.y === b.y))); }
export function makeBoard(size: MapSize, random: boolean, r: Rng): Board {
  const base = fixed(size); if (!random) { const ds = base.hexes.flatMap((h, i) => h.t === "D" ? [i] : []); return { ...base, robber: ds[r(ds.length)] }; }
  for (let tries = 0; ; tries++) {
    const ts = shuffle(base.hexes.map(h => h.t), r), hexes = base.hexes.map((h, i) => ({ ...h, t: ts[i], n: 0 })), chips = [...MAPS[size].chips]; for (const i of spiral(hexes, r)) if (hexes[i].t !== "D") hexes[i].n = chips.shift()!;
    if (redsTouch(hexes) && tries < 200) continue;
    const kinds = shuffle(base.ports.map(p => p.t), r), ds = hexes.flatMap((h, i) => h.t === "D" ? [i] : []); return { hexes, ports: base.ports.map((p, i) => ({ ...p, t: kinds[i] })), robber: ds[r(ds.length)] };
  }
}
