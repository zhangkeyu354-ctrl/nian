// 画笔：所有图案都是密的点列，带一点抖动，描边粗细会变，涂色故意没对准。整个游戏只用这一支笔。
export type Pt = [number, number];
export type Path = Pt[] & { close?: boolean };
type Ctx = CanvasRenderingContext2D;
export const INK = "#26222c", PAPER = "#fffcf3", SKIN = "#ffd9b0";
/** 八个人的颜色：深的涂屋顶和地块，浅的打底。 */
export const TEAM: [string, string][] = [["#ff5b4a", "#ffd9d2"], ["#3f8efc", "#d5e7ff"], ["#ffb91f", "#ffefc2"], ["#3fb96b", "#d3f2dc"], ["#9468ee", "#e6dcff"], ["#ff86b8", "#ffe1ee"], ["#2fbdb8", "#cff3f0"], ["#b9794a", "#f2e0cf"]];
export const OWNER = TEAM.map((t) => t[0]);
export const RED = "#ff5b4a", BLU = "#3f8efc", YEL = "#ffc52e", GRN = "#3fb96b", PUR = "#9468ee", PNK = "#ff86b8", TEA = "#2fbdb8", ORG = "#ff9440", BRN = "#c98a55", SKY = "#d9ecf7", GRY = "#b9bcc9";
export const FONT = "Stage,'PingFang SC','Microsoft YaHei',sans-serif";

let sd = 1; export const seed = (n: number) => { sd = Math.max(1, Math.floor(n) % 2147483646); };
export const rnd = (a = 1, b?: number) => { sd = (sd * 16807) % 2147483647; const r = sd / 2147483647; return b === undefined ? r * a : a + r * (b - a); };
const hsh = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
export const noise = (x: number) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return (hsh(i) * (1 - u) + hsh(i + 1) * u) * 2 - 1; };

/** 现在往哪张画布上画。 */
export let c: Ctx; export const use = (x: Ctx) => { const o = c; c = x; c.lineJoin = c.lineCap = "round"; return o; };

/* ---------- 形状 ---------- */
const mk = (o: Pt[], close: boolean): Path => { const p = o as Path; p.close = close; return p; };
export const seg = (pts: Pt[], step = 6, close = false): Path => { const o: Pt[] = [], n = pts.length; for (let i = 0; i < n - (close ? 0 : 1); i++) { const a = pts[i], b = pts[(i + 1) % n], l = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let k = 0; k < l; k++) o.push([a[0] + ((b[0] - a[0]) * k) / l, a[1] + ((b[1] - a[1]) * k) / l]); } if (!close) o.push(pts[n - 1]); return mk(o, close); };
/** 多边形 / 折线 */
export const L = (...p: Pt[]) => seg(p, 6, true), O = (...p: Pt[]) => seg(p, 6);
/** 圆角方块 */
export const R = (x: number, y: number, w: number, h: number, r = 0): Path => { if (!r) return L([x, y], [x + w, y], [x + w, y + h], [x, y + h]); r = Math.min(r, w / 2, h / 2); const o: Pt[] = [], H = Math.PI / 2; for (const [cx, cy, a] of [[x + w - r, y + r, -H], [x + w - r, y + h - r, 0], [x + r, y + h - r, H], [x + r, y + r, Math.PI]]) for (let i = 0; i <= 6; i++) o.push([cx + Math.cos(a + (i / 6) * H) * r, cy + Math.sin(a + (i / 6) * H) * r]); return seg(o, 6, true); };
/** 椭圆或一段弧 */
export const E = (x: number, y: number, a: number, b = a, rot = 0, t0 = 0, t1 = Math.PI * 2): Path => { const full = t1 - t0 > 6.28, n = Math.max(22, Math.round(((a + b) * (t1 - t0)) / 9)), o: Pt[] = []; for (let i = 0; i < n + (full ? 0 : 1); i++) { const t = t0 + ((t1 - t0) * i) / n, p = Math.cos(t) * a, q = Math.sin(t) * b; o.push([x + p * Math.cos(rot) - q * Math.sin(rot), y + p * Math.sin(rot) + q * Math.cos(rot)]); } return mk(o, full); };
/** 光滑曲线 */
export const S = (p: Pt[], close = true, n = 10): Path => { const o: Pt[] = [], N = p.length, g = (i: number) => (close ? p[(i + N) % N] : p[Math.max(0, Math.min(N - 1, i))]); for (let i = 0; i < N - (close ? 0 : 1); i++) { const a = g(i - 1), b = g(i), d = g(i + 1), e = g(i + 2); for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t, f = (j: 0 | 1) => 0.5 * (2 * b[j] + (d[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * d[j] - e[j]) * t2 + (3 * b[j] - a[j] - 3 * d[j] + e[j]) * t3); o.push([f(0), f(1)]); } } if (!close) o.push(p[N - 1]); return mk(o, close); };
export const mv = (p: Path, x: number, y: number, s = 1, r = 0): Path => mk(p.map(([a, b]) => [x + (a * Math.cos(r) - b * Math.sin(r)) * s, y + (a * Math.sin(r) + b * Math.cos(r)) * s]), !!p.close);
/** 让线抖一点，首尾接得上 */
export const wob = (p: Path, a = 2, f = 0.03, s = rnd(999)): Path => { let l = 0; const q = p.map((v, i): Pt => { if (i) l += Math.hypot(v[0] - p[i - 1][0], v[1] - p[i - 1][1]); return [v[0] + noise(l * f + s) * a, v[1] + noise(l * f + s + 77) * a]; }); if (p.close) { const n = Math.min(8, q.length >> 2), d = [q[0][0] - p[0][0], q[0][1] - p[0][1]]; for (let i = 0; i < n; i++) { const t = (i + 1) / (n + 1), j = q.length - n + i, e = [p[j][0] + d[0], p[j][1] + d[1]]; q[j] = [q[j][0] * (1 - t) + e[0] * t, q[j][1] * (1 - t) + e[1] * t]; } } return mk(q, !!p.close); };
/** 一条粗细会变的线，两边的点 */
export const edges = (p: Path, w: number, o: { seed?: number; taper?: number; f?: number; v?: number; lean?: number } = {}): [Pt[], Pt[]] => { const q = p.close ? [...p, p[0], p[1]] : p, N = q.length, a: Pt[] = [], b: Pt[] = [], s = o.seed ?? rnd(999), tp = o.taper ?? (p.close ? 0 : 0.22); let l = 0; for (let i = 0; i < N; i++) { const u = q[Math.max(0, i - 1)], v = q[Math.min(N - 1, i + 1)]; let dx = v[0] - u[0], dy = v[1] - u[1]; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d; if (i) l += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]); const t = i / (N - 1), e = tp ? Math.min(1, 0.25 + Math.min(t, 1 - t) / tp) : 1, h = (w / 2) * (1 + noise(l * (o.f ?? 0.02) + s) * (o.v ?? 0.3) + (o.lean ?? 0) * (dx * 0.3 + dy * 0.2)) * e; a.push([q[i][0] - dy * h, q[i][1] + dx * h]); b.push([q[i][0] + dy * h, q[i][1] - dx * h]); } return [a, b]; };

/* ---------- 落笔 ---------- */
const trace = (p: Path) => { c.beginPath(); p.forEach((v, i) => (i ? c.lineTo(v[0], v[1]) : c.moveTo(v[0], v[1]))); if (p.close) c.closePath(); };
export const fill = (p: Path, col: string) => { trace(p); c.fillStyle = col; c.fill(); };
export const line = (p: Path, col: string, w: number) => { trace(p); c.strokeStyle = col; c.lineWidth = w; c.stroke(); };
export const clip = (p: Path, f: () => void) => { c.save(); trace(p); c.clip(); f(); c.restore(); };
export const box = (p: Path) => { let a = 1e9, b = 1e9, d = -1e9, e = -1e9; for (const [x, y] of p) { a = Math.min(a, x); b = Math.min(b, y); d = Math.max(d, x); e = Math.max(e, y); } return [a, b, d - a, e - b]; };
export const dark = (h: string, k = 0.82) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(h.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("");
export const text = (t: string, x: number, y: number, s: number, col: string, o: { r?: number; al?: CanvasTextAlign; out?: string; ow?: number } = {}) => { c.save(); c.translate(x, y); c.rotate(o.r ?? 0); c.font = `${s}px ${FONT}`; c.textAlign = o.al ?? "center"; c.textBaseline = "middle"; if (o.out) { c.strokeStyle = o.out; c.lineWidth = o.ow ?? s * 0.2; c.strokeText(t, 0, 0); } c.fillStyle = col; c.fillText(t, 0, 0); c.restore(); };
export interface Tint { /** 右下角补几笔 */ n?: number; s?: 0; dx?: number; dy?: number; ink?: string }
/** 涂色：左上露一条白边，右下多涂几笔 */
export const tint = (p: Path, col: string, o: Tint = {}) => { const [x, y, w, h] = box(p), k = Math.min(1, Math.max(0.35, Math.min(w, h) / 70)); fill(p, PAPER); c.save(); trace(p); c.clip(); const q = mv(p, (o.dx ?? 5) * k, (o.dy ?? 4) * k); fill(q, col); trace(q); c.clip(); if (o.s !== 0 && Math.min(w, h) > 26) { const n = o.n ?? 4, sp = Math.max(7, Math.min(w, h) * 0.13), l = Math.hypot(w, h), pts: Pt[] = []; c.translate(x + w, y + h); c.rotate(-0.62); for (let i = 0; i < n; i++) { const Y = -i * sp * 1.25 - sp * 0.3, e = l * (0.62 - i * 0.1); pts.push([i % 2 ? e * 0.55 : -e, Y], [i % 2 ? -e : e * 0.55, Y - sp * 0.5]); } line(pts, dark(col, 0.9), sp * 0.62); } c.restore(); };
/** 墨线 */
export const ink = (p: Path, w = 4, col = INK) => { const [a, b] = edges(wob(p, 1.6, 0.028), w, { v: 0.34, lean: 0.5, f: 0.016, taper: p.close ? 0 : 0.16 }); c.fillStyle = col; c.beginPath(); a.forEach((v, i) => (i ? c.lineTo(...v) : c.moveTo(...v))); b.reverse().forEach((v) => c.lineTo(...v)); c.closePath(); c.fill(); };
/** 涂色加描边 */
export const sh = (p: Path, col: string, w = 4, o?: Tint) => { if (col === PAPER) fill(p, PAPER); else tint(p, col, o); if (w) ink(p, w, o?.ink); };
/** 排线 */
export const hat = (p: Path, col: string, gap = 13, a = -0.95, w = 2) => clip(p, () => { const [x, y, ww, h] = box(p), l = Math.hypot(ww, h) / 2 + 8; c.translate(x + ww / 2, y + h / 2); c.rotate(a); for (let i = -l; i < l; i += gap) line(wob(O([-l, i], [l, i]), 1.4, 0.02), col, w); });
export const dot = (x: number, y: number, r: number, col = INK) => fill(E(x, y, r), col);
export const ln = (p: Pt[], w = 4.4, col = INK) => ink(S(p, false, 8), w, col);
/** 影子：几笔灰线 */
export const shadow = (w: number, n = 4, x = 0) => { const p: Pt[] = []; for (let i = 0; i < n; i++) { const y = -5 + i * 6; p.push([x - w * 0.55 + i * 9, y], [x + w + i * 4, y - 2]); } line(wob(p, 1, 0.03), "rgba(60,50,80,.26)", 4.6); };
export const blush = (x: number, y: number) => { for (let i = -1; i < 2; i++) line(O([x + i * 6 - 2, y + 4], [x + i * 6 + 2, y - 4]), "#ff7d8f", 3); };
