// 《似帽非帽》唯一的一支笔。所有牌面、头像、装饰都从这里出线，不要另写画法。
// 一张画 = 若干笔。坐标 256×256，主体放在 24..232 里。
//   ['f', 颜色, 路径]      平涂色块，自动往右下错开一点，像套色没对准
//   ['s', 路径, 粗细=10]   一笔墨线：粗细会呼吸、起笔重收笔轻、闭合处略微出头
//   ['k', 路径]            实心墨块
//   ['w', 路径]            在墨块上留白（纸色）
//   ['l', 路径, 粗细=6]    在墨块上画纸色的线
// 路径只认绝对坐标 M L Q C Z；椭圆用 E()，圆角矩形用 R()，折线用 P()。
export const INK = '#1f1a1d', PAPER = '#fff9ec';
export const COLORS = {
  base: { a: '#f0417f', b: '#ffc52b', c: '#6fc7ea' },
  pop: { a: '#17a673', b: '#ff8fb8', c: '#ffd23f' },
  incognito: { a: '#3f7be8', b: '#ff7a59', c: '#8fd6cf' },
};
const r1 = n => Math.round(n * 10) / 10;
export const P = (...p) => 'M' + p.map(q => q.join(' ')).join(' L');
export function E(cx, cy, rx, ry = rx, deg = 0, from = -2.2) {
  const a = deg * Math.PI / 180, k = 4 / 3 * Math.tan(Math.PI / 8), pt = (x, y) => [r1(cx + x * rx * Math.cos(a) - y * ry * Math.sin(a)), r1(cy + x * rx * Math.sin(a) + y * ry * Math.cos(a))];
  let d = '';
  for (let i = 0; i < 4; i++) {
    const t = from + i * Math.PI / 2, u = t + Math.PI / 2;
    const [c, s, C, S] = [Math.cos(t), Math.sin(t), Math.cos(u), Math.sin(u)];
    if (!i) d = 'M' + pt(c, s).join(' ');
    d += ' C' + [pt(c - k * s, s + k * c), pt(C + k * S, S - k * C), pt(C, S)].map(q => q.join(' ')).join(' ');
  }
  return d + ' Z';
}
export const R = (x, y, w, h, r = 8) => `M${x + r} ${y} L${x + w - r} ${y} Q${x + w} ${y} ${x + w} ${y + r} L${x + w} ${y + h - r} Q${x + w} ${y + h} ${x + w - r} ${y + h} L${x + r} ${y + h} Q${x} ${y + h} ${x} ${y + h - r} L${x} ${y + r} Q${x} ${y} ${x + r} ${y} Z`;

const rng = seed => { let h = 2166136261; for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) + 0x9e3779b9 | 0) >>> 0) / 2 ** 32; };
const wave = rand => { const w = [47, 83, 139].map(l => [6.283 / (l * (.85 + rand() * .3)), rand() * 6.283]); return s => w.reduce((t, [f, p], i) => t + Math.sin(s * f + p) * [.28, .34, .38][i], 0); };

function parse(d) {
  const subs = []; let cur, x = 0, y = 0, sx = 0, sy = 0;
  for (const [, c, a] of d.matchAll(/([MLQCZ])([^MLQCZ]*)/g)) {
    const n = (a.match(/-?\d*\.?\d+/g) || []).map(Number);
    if (c === 'M') { [x, y] = n; sx = x; sy = y; cur = { pts: [[x, y]], closed: false }; subs.push(cur); for (let i = 2; i < n.length; i += 2) cur.pts.push([x = n[i], y = n[i + 1]]); }
    else if (c === 'Z') { cur.pts.push([sx, sy]); cur.closed = true; x = sx; y = sy; }
    else {
      const k = { L: 2, Q: 4, C: 6 }[c];
      for (let i = 0; i < n.length; i += k) {
        const q = n.slice(i, i + k), x0 = x, y0 = y, m = c === 'L' ? 1 : 24;
        for (let j = 1; j <= m; j++) {
          const t = j / m, v = 1 - t;
          cur.pts.push(c === 'L' ? [q[0], q[1]] : c === 'Q' ? [v * v * x0 + 2 * v * t * q[0] + t * t * q[2], v * v * y0 + 2 * v * t * q[1] + t * t * q[3]]
            : [v ** 3 * x0 + 3 * v * v * t * q[0] + 3 * v * t * t * q[2] + t ** 3 * q[4], v ** 3 * y0 + 3 * v * v * t * q[1] + 3 * v * t * t * q[3] + t ** 3 * q[5]]);
        }
        [x, y] = q.slice(-2);
      }
    }
  }
  return subs;
}
// 按弧长等距取点，尖角保留
function walk(pts, step = 6.5) {
  const out = []; let s = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1], L = Math.hypot(bx - ax, by - ay); if (L < .01) continue;
    const n = Math.max(1, Math.round(L / step));
    for (let j = 0; j < n; j++) out.push([ax + (bx - ax) * j / n, ay + (by - ay) * j / n, s + L * j / n]);
    s += L;
  }
  const e = pts.at(-1); out.push([e[0], e[1], s]);
  return { pts: out, len: s };
}
const smooth = p => { let d = `M${r1((p[0][0] + p.at(-1)[0]) / 2)} ${r1((p[0][1] + p.at(-1)[1]) / 2)}`; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; d += `Q${r1(p[i][0])} ${r1(p[i][1])} ${r1((p[i][0] + q[0]) / 2)} ${r1((p[i][1] + q[1]) / 2)}`; } return d + 'Z'; };

function stroke(sub, w, rand) {
  let src = sub.pts;
  if (sub.closed) { // 收笔压过起笔一小段
    let extra = 7, i = 1; src = [...src];
    while (extra > 0 && i < sub.pts.length) { const a = src.at(-1), b = sub.pts[i++], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!L) continue; const t = Math.min(1, extra / L); src.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); extra -= L; }
  }
  const { pts, len } = walk(src), wx = wave(rand), wy = wave(rand), ww = wave(rand), amp = Math.min(1.7, len / 40);
  const c = pts.map(([x, y, s]) => [x + wx(s) * amp, y + wy(s) * amp, s]);
  const half = s => { const head = Math.min(1, .72 + s / 40), tail = Math.min(1, .5 + (len - s) / 46); return w / 2 * (1 + ww(s * .8) * .2) * Math.min(head, tail); };
  const L = [], Rr = [];
  c.forEach(([x, y, s], i) => { const a = c[Math.max(0, i - 1)], b = c[Math.min(c.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l, h = half(s); L.push([x + nx * h, y + ny * h]); Rr.push([x - nx * h, y - ny * h]); });
  const cap = (p, q, h, dir) => { const l = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1; return [p[0] + (p[0] - q[0]) / l * h * dir, p[1] + (p[1] - q[1]) / l * h * dir]; };
  const e = c.length - 1;
  // 尖角处补一个圆点，不露缺口
  let dots = '';
  for (let i = 1; i < e; i++) { const a = Math.atan2(c[i][1] - c[i - 1][1], c[i][0] - c[i - 1][0]), b = Math.atan2(c[i + 1][1] - c[i][1], c[i + 1][0] - c[i][0]); let t = Math.abs(a - b); if (t > Math.PI) t = 6.2832 - t; if (t > .55) dots += E(r1(c[i][0]), r1(c[i][1]), r1(half(c[i][2]))); }
  return smooth([...L, cap(c[e], c[e - 1], half(len), 1), ...Rr.reverse(), cap(c[0], c[1], half(0), 1)]) + '|' + dots;
}
function blob(sub, rand, amp = 1.6) {
  const { pts, len } = walk(sub.pts, 5), wx = wave(rand), wy = wave(rand);
  return smooth(pts.slice(0, -1).map(([x, y, s]) => { const f = Math.min(1, s / 30, (len - s) / 30) * amp; return [x + wx(s) * f, y + wy(s) * f]; }));
}
/** 返回 <svg> 里面的内容。seed 用牌的编号，同一张牌每次都一样。 */
export function draw(ops, seed, edition = 'base') {
  const pal = COLORS[edition], rand = rng(seed + '#mz'); let out = '';
  for (const [k, a, b] of ops) {
    if (k === 'f') out += `<path fill="${pal[a] ?? a}" d="${parse(b).map(s => blob(s, rand).replace(/-?\d+\.?\d*/g, (v => { let i = 0; return n => r1(+n + (i++ % 2 ? 4 : 5)); })())).join('')}"/>`;
    else if (k === 'k' || k === 'w') out += `<path fill="${k === 'k' ? INK : PAPER}" d="${parse(a).map(s => blob(s, rand, 1.3)).join('')}"/>`;
    else {
      const parts = parse(a).map(s => stroke(s, b ?? (k === 's' ? 10 : 6), rand).split('|')), c = k === 's' ? INK : PAPER;
      out += `<path fill="${c}" d="${parts.map(p => p[0]).join('')}"/>`;
      const dots = parts.map(p => p[1]).join(''); if (dots) out += `<path fill="${c}" d="${dots}"/>`; // 分开画，绕向相反也不会挖洞
    }
  }
  return out;
}
export const svg = (ops, seed, edition) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">${draw(ops, seed, edition)}</svg>`;
