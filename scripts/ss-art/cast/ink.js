/* 墨线画笔：照官方封面的画法。粗细不匀的毛边墨线、平涂、硬边阴影、编织排线。在浏览器的 canvas 上画。 */
export const INK = "#38200f";
let seed = 1;
export const reseed = (n) => { seed = n * 7919 + 13; };
export const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const noise1 = (() => { const v = Array.from({ length: 512 }, (_, i) => { const x = Math.sin(i * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); }); return (x) => { const i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f); return v[i & 511] * (1 - s) + v[(i + 1) & 511] * s; }; })();

/** 控制点连成顺滑曲线；第三个值写 1 的点是尖角 */
export function curve(p, closed = false) {
  const n = p.length, out = [], at = (i) => (closed ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    let a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
    if (b[2]) a = b; if (c[2]) d = c;
    const len = Math.hypot(c[0] - b[0], c[1] - b[1]), k = Math.max(2, Math.ceil(len / 2.5));
    const m1 = [(c[0] - a[0]) / 2, (c[1] - a[1]) / 2], m2 = [(d[0] - b[0]) / 2, (d[1] - b[1]) / 2];
    for (let j = 0; j < k; j++) { const t = j / k, t2 = t * t, t3 = t2 * t; out.push([0, 1].map((q) => (2 * t3 - 3 * t2 + 1) * b[q] + (t3 - 2 * t2 + t) * m1[q] + (3 * t2 - 2 * t3) * c[q] + (t3 - t2) * m2[q])); }
  }
  out.push(closed ? out[0] : p[n - 1].slice(0, 2));
  return out;
}
const trace = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); };
/** 一笔墨线。w 最粗处；朝右下的边更粗，边缘带毛刺 */
export function stroke(g, p, { w = 6, closed = false, color = INK, taper = !closed, rag = 1, raw = false } = {}) {
  const c = raw ? p : curve(p, closed), n = c.length, off = rnd() * 400, L = [], R = [];
  let s = 0;
  for (let i = 0; i < n; i++) {
    const a = c[Math.max(0, i - 1)], b = c[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    if (i) s += Math.hypot(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1]);
    const t = i / (n - 1), side = Math.abs(nx * .55 + ny * .85), end = taper ? Math.min(1, Math.sin(Math.PI * Math.min(1, Math.max(0, t))) * 1.9 + .12) : 1;
    const base = w * .5 * (.52 + .5 * side) * (.72 + .56 * noise1(off + s / 46)) * end;
    const bite = rag * w * .16, h1 = base + bite * (noise1(off + 90 + s / 5) - .5) + (noise1(off + 40 + s / 17) > .8 ? bite * 1.1 : 0), h2 = base + bite * (noise1(off + 200 + s / 6) - .5);
    L.push([c[i][0] + nx * h1, c[i][1] + ny * h1]); R.push([c[i][0] - nx * h2, c[i][1] - ny * h2]);
  }
  g.fillStyle = color;
  if (closed) { g.beginPath(); for (const q of [L, R.reverse()]) q.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.fill("nonzero"); trace(g, [...L, L[0], R[R.length - 1], ...R]); g.fill("evenodd"); }
  else { trace(g, [...L, ...R.reverse()]); g.fill(); }
}
export function fill(g, p, color, raw = false) { trace(g, raw ? p : curve(p, true)); g.fillStyle = color; g.fill(); }
/** 平涂加描边；inside 在形状里面画阴影和花纹 */
export function shape(g, p, color, { w = 6, raw = false, inside } = {}) {
  const c = raw ? [...p, p[0]] : curve(p, true);
  trace(g, c); g.fillStyle = color; g.fill();
  if (inside) { g.save(); trace(g, c); g.clip(); inside(g); g.restore(); }
  if (w) stroke(g, c, { w, closed: true, raw: true });
}
/** 毛边：沿轮廓每隔一段刺出一簇尖毛。dir 是毛倒下的方向 */
export function furry(p, { amp = 9, step = 17, from = 0, to = 1, lean = .7 } = {}) {
  const c = curve(p, true), out = [], n = c.length;
  let s = 0, next = 0, area = 0;
  for (let i = 0; i < n - 1; i++) area += c[i][0] * c[i + 1][1] - c[i + 1][0] * c[i][1];
  const sg = area > 0 ? 1 : -1;
  for (let i = 0; i < n; i++) {
    const a = c[Math.max(0, i - 1)], b = c[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, t = i / n;
    if (i) s += Math.hypot(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1]);
    if (s >= next && t >= from && t <= to) {
      const h = amp * (.55 + .8 * rnd()), d = dy > -.2 * l ? 1 : -1;
      out.push(c[i], [c[i][0] + (dy / l) * sg * h + (dx / l) * d * h * lean, c[i][1] - (dx / l) * sg * h + (dy / l) * d * h * lean]);
      next = s + step * (.6 + .9 * rnd());
      const skip = 3 + Math.floor(rnd() * 2); i += skip; s += skip * 2.4;
    } else out.push(c[i]);
  }
  return out;
}
/** 编织排线：一小簇一小簇平行短线，方向乱着来（封面大衣的暗部） */
export function weave(g, [x0, y0, x1, y1], color, { gap = 19, len = 21, w = 2.7, keep = () => true } = {}) {
  for (let y = y0; y < y1; y += gap) for (let x = x0 + (rnd() * gap) / 2; x < x1; x += gap) {
    const k = keep(x, y); if (!k || rnd() > k) continue;
    const a = Math.floor(rnd() * 4) * (Math.PI / 4) + (rnd() - .5) * .5, m = 3 + Math.floor(rnd() * 3), cx = x + (rnd() - .5) * 9, cy = y + (rnd() - .5) * 9;
    for (let i = 0; i < m; i++) { const o = (i - (m - 1) / 2) * w * 1.75, l = len * (.38 + rnd() * .22), px = cx - Math.sin(a) * o, py = cy + Math.cos(a) * o; stroke(g, [[px - Math.cos(a) * l, py - Math.sin(a) * l], [px, py + (rnd() - .5) * 1.5], [px + Math.cos(a) * l, py + Math.sin(a) * l]], { w, color, rag: .5 }); }
  }
}
/** 一排平行短线：毛、褶子、鼻梁上的暗 */
export function ticks(g, a, b, n, dx, dy, { w = 3, color = INK, jitter = .35 } = {}) {
  for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : .5, x = a[0] + (b[0] - a[0]) * t + (rnd() - .5) * 3, y = a[1] + (b[1] - a[1]) * t + (rnd() - .5) * 3, k = 1 - jitter / 2 + (rnd() - .5) * jitter * 2; stroke(g, [[x, y], [x + dx * .5 * k + dy * .06, y + dy * .5 * k], [x + dx * k, y + dy * k]], { w, color, rag: .6 }); }
}
export function dots(g, pts, r, color) { g.fillStyle = color; for (const [x, y] of pts) { g.beginPath(); g.ellipse(x, y, r * (.75 + rnd() * .5), r * (.7 + rnd() * .5), rnd() * 3, 0, 7); g.fill(); } }
export function swirl(g, x, y, r, dir, color, w = 4) { const p = []; for (let i = 0; i <= 14; i++) { const a = i * .62 * dir, q = r * (1 - i / 15); p.push([x + Math.cos(a) * q, y + Math.sin(a) * q]); } stroke(g, p, { w, color, rag: .5 }); dots(g, [[x, y]], w * .8, color); }
