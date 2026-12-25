/** 画动植物用的小工具：平滑的形、带明暗的颜色、一笔一笔的毛。画布 400×400。 */
let uid = 0, seed = 1;
export const reseed = s => { seed = s; };
export const rnd = (a = 0, b = 1) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return a + (seed >>> 8) / 16777216 * (b - a); };
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
export const mix = (a, b, t) => "#" + hex(a).map((v, i) => Math.round(v + (hex(b)[i] - v) * t).toString(16).padStart(2, "0")).join("");
export const lit = (c, t = .25) => mix(c, "#fff1d0", t), dim = (c, t = .3) => mix(c, "#1d2338", t);
const r1 = n => Math.round(n * 10) / 10;
/** 穿过一串点的平滑曲线 */
export function curve(pts, closed = true, k = .17) {
  const n = pts.length, at = i => closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]; let d = `M${r1(pts[0][0])} ${r1(pts[0][1])}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) { const a = at(i - 1), b = at(i), c = at(i + 1), e = at(i + 2); d += `C${r1(b[0] + (c[0] - a[0]) * k)} ${r1(b[1] + (c[1] - a[1]) * k)} ${r1(c[0] - (e[0] - b[0]) * k)} ${r1(c[1] - (e[1] - b[1]) * k)} ${r1(c[0])} ${r1(c[1])}`; }
  return d + (closed ? "Z" : "");
}
const path = p => typeof p === "string" ? p : curve(p);
/** 一片颜色，左上亮右下暗；lay 是叠在上面时压出的一点影子 */
export function shape(p, c, o = {}) {
  const id = "g" + ++uid, a = o.to ?? dim(c, o.deep ?? .28), l = lit(c, o.glow ?? .22);
  return `<defs><linearGradient id="${id}" x1=".2" y1="0" x2=".75" y2="1"><stop offset="0" stop-color="${l}"/><stop offset=".45" stop-color="${c}"/><stop offset="1" stop-color="${a}"/></linearGradient></defs><path d="${path(p)}" fill="url(#${id})"${o.flat ? "" : ' filter="url(#lay)"'}${o.t ? ` transform="${o.t}"` : ""}${o.o ? ` opacity="${o.o}"` : ""}/>`;
}
export const flat = (p, c, o = 1) => `<path d="${path(p)}" fill="${c}"${o < 1 ? ` opacity="${o}"` : ""}/>`;
export const line = (pts, c, w = 4, o = 1) => `<path d="${typeof pts === "string" ? pts : curve(pts, false)}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${o < 1 ? ` opacity="${o}"` : ""}/>`;
export const oval = (x, y, rx, ry = rx, a = 0) => { const p = []; for (let i = 0; i < 10; i++) { const t = i / 10 * 6.2832, c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180), u = Math.cos(t) * rx, v = Math.sin(t) * ry; p.push([x + u * c - v * s, y + u * s + v * c]); } return curve(p, true, .175); };
export const at = (s, x, y, k = 1, r = 0, fx = 1) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${k * fx} ${k})">${s}</g>`;
export const flip = s => `<g transform="translate(400 0) scale(-1 1)">${s}</g>`;
/** 曲线上每隔一小段取一个点，带朝外的方向 */
function rim(pts, step = 5) {
  const n = pts.length, at = i => pts[(i + n) % n], out = []; let area = 0; pts.forEach((a, i) => { const b = at(i + 1); area += a[0] * b[1] - b[0] * a[1]; }); const turn = area > 0 ? -1 : 1;
  for (let i = 0; i < n; i++) { const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)], p1 = [b[0] + (c[0] - a[0]) * .17, b[1] + (c[1] - a[1]) * .17], p2 = [c[0] - (e[0] - b[0]) * .17, c[1] - (e[1] - b[1]) * .17], m = Math.max(2, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let k = 0; k < m; k++) { const t = k / m, u = 1 - t, f = j => u * u * u * b[j] + 3 * u * u * t * p1[j] + 3 * u * t * t * p2[j] + t * t * t * c[j], d = j => 3 * u * u * (p1[j] - b[j]) + 6 * u * t * (p2[j] - p1[j]) + 3 * t * t * (c[j] - p2[j]); out.push([f(0), f(1), Math.atan2(-d(0) * turn, d(1) * turn)]); } }
  return out;
}
/** 在一个形里面刷短毛，三层：底下粗而软，上面细而亮；轮廓外再长出一圈细绒。dir 是角度，或按位置给角度的函数。 */
export function fur(p, box, cs, n = 260, dir = 80, len = 13, w = 2, o = .5, fuzz = true) {
  const id = "c" + ++uid, [x, y, X, Y] = box, stroke = (m, l0, w0, tone, op) => { const by = new Map(); for (let i = 0; i < m; i++) { const u = rnd(x, X), v = rnd(y, Y), a = ((typeof dir === "function" ? dir(u, v) : dir) + rnd(-15, 15)) * Math.PI / 180, l = l0 * rnd(.6, 1.3), c = tone(cs[Math.floor(rnd(0, cs.length))]); by.set(c, (by.get(c) ?? "") + `M${r1(u)} ${r1(v)}q${r1(Math.cos(a) * l * .5 + rnd(-2, 2))} ${r1(Math.sin(a) * l * .5)} ${r1(Math.cos(a) * l)} ${r1(Math.sin(a) * l)}`); } return `<g opacity="${op}">${[...by].map(([c, d]) => `<path d="${d}" stroke="${c}" stroke-width="${w0}" fill="none" stroke-linecap="round"/>`).join("")}</g>`; };
  let edge = ""; if (fuzz && Array.isArray(p)) { const by = new Map(); for (const [u, v, a] of rim(p, 3)) { if (rnd() < .4) continue; const g = typeof dir === "function" ? dir(u, v) * Math.PI / 180 : dir * Math.PI / 180, l = Math.min(9, len * .5) * rnd(.3, 1.15), j = rnd(-.6, .6), q = [Math.cos(a + j) + Math.cos(g + j) * 1.3, Math.sin(a + j) + Math.sin(g + j) * 1.3], k = Math.hypot(...q) || 1, c = cs[Math.floor(rnd(0, cs.length))]; by.set(c, (by.get(c) ?? "") + `M${r1(u - Math.cos(a) * 3)} ${r1(v - Math.sin(a) * 3)}l${r1(q[0] / k * l)} ${r1(q[1] / k * l)}`); } edge = `<g opacity="${Math.min(.95, o + .35)}">${[...by].map(([c, d]) => `<path d="${d}" stroke="${c}" stroke-width="1.7" fill="none" stroke-linecap="round"/>`).join("")}</g>`; }
  return `${edge}<clipPath id="${id}"><path d="${path(p)}"/></clipPath><g clip-path="url(#${id})">${stroke(n, len * 1.25, w * 1.3, c => c, o * .6)}${stroke(n * 2.2, len * .85, w * .62, c => c, o)}${stroke(n * .7, len * .7, w * .42, c => lit(c, .45), o * 1.1)}</g>`;
}
/** 树皮、菌柄这类：只在里面刷，轮廓外不长毛 */
export const grain = (p, box, cs, n, dir, len, w, o) => fur(p, box, cs, n, dir, len, w, o, false);
/** 一块颜色盖在形里面 */
export const inside = (p, body) => { const id = "c" + ++uid; return `<clipPath id="${id}"><path d="${path(p)}"/></clipPath><g clip-path="url(#${id})">${body}</g>`; };
/** 眼睛：虹膜从里到外渐变，上缘压一道眼睑的影子，两点高光 */
export const eye = (x, y, r = 7, iris = "#2a1a12", ring) => { const id = "e" + ++uid, plain = iris === "#2a1a12"; return `<radialGradient id="${id}" cx=".5" cy=".62" r=".6"><stop offset="0" stop-color="${lit(iris, plain ? .22 : .5)}"/><stop offset=".55" stop-color="${iris}"/><stop offset="1" stop-color="${dim(iris, .6)}"/></radialGradient>` + (ring ? flat(oval(x, y, r * 1.5, r * 1.38), ring) : "") + flat(oval(x, y, r * 1.14, r * 1.12), "#1b1212", .85) + `<path d="${oval(x, y, r)}" fill="url(#${id})"/>` + (plain ? "" : flat(oval(x, y, r * .54), "#120d0c")) + line(`M${x - r * 1.12} ${y - r * .1}Q${x} ${y - r * 1.75} ${x + r * 1.12} ${y - r * .1}`, "#1b1212", r * .3, .75) + flat(oval(x - r * .32, y - r * .36, r * .33), "#fffdf6") + flat(oval(x + r * .34, y + r * .4, r * .17), "#fffdf6", .75); };
/** 一片叶子，从 0,0 往右长 */
export const leaf = (x, y, l, w, a, c) => { const id = "g" + ++uid; return `<g transform="translate(${r1(x)} ${r1(y)}) rotate(${r1(a)})"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset=".45" stop-color="${lit(c, .2)}"/><stop offset=".55" stop-color="${dim(c, .18)}"/></linearGradient></defs><path d="M0 0C${l * .25} ${-w} ${l * .7} ${-w * .8} ${l} 0C${l * .7} ${w * .8} ${l * .25} ${w} 0 0Z" fill="url(#${id})"/><path d="M${l * .05} 0L${l * .88} 0" stroke="${lit(c, .45)}" stroke-width="${Math.max(1, l * .025)}" opacity=".7"/></g>`; };
/** 每张图共用的滤镜。lay 叠层影子；paint 颜料：边缘轻微手抖、左上受光右下背光的体积、亮边、水色和很细的颗粒；stand 立牌白边 */
export const FILTERS = `<filter id="lay" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="2.500" stdDeviation="3" flood-color="#1a1730" flood-opacity=".34"/></filter><filter id="soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="7"/></filter>
<filter id="paint" x="-3%" y="-3%" width="106%" height="106%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".02 .028" numOctaves="2" seed="4" result="w"/><feDisplacementMap in="SourceGraphic" in2="w" scale="4" result="s"/>
<feGaussianBlur in="s" stdDeviation="13" result="puff"/><feDiffuseLighting in="puff" surfaceScale="16" diffuseConstant="1.180" lighting-color="#fff6e2" result="lamp"><feDistantLight azimuth="236" elevation="58"/></feDiffuseLighting><feComposite in="lamp" in2="s" operator="in" result="lampIn"/><feColorMatrix in="s" type="saturate" values="1.16" result="vol"/><feComponentTransfer in="lampIn" result="shade"><feFuncR type="linear" slope=".95" intercept=".1"/><feFuncG type="linear" slope=".98" intercept=".055"/><feFuncB type="linear" slope=".72" intercept=".32"/></feComponentTransfer><feBlend in="shade" in2="vol" mode="multiply" result="body"/><feComposite in="body" in2="s" operator="in" result="body2"/>
<feOffset in="s" dx="3" dy="4" result="off"/><feComposite in="s" in2="off" operator="out" result="lip"/><feColorMatrix in="lip" values="0 0 0 0 1  0 0 0 0 .95  0 0 0 0 .8  0 0 0 .5 0" result="lip2"/><feGaussianBlur in="lip2" stdDeviation="1.100" result="lip3"/><feComposite in="lip3" in2="s" operator="in" result="glint"/>
<feTurbulence type="fractalNoise" baseFrequency=".014 .02" numOctaves="3" seed="21" result="b"/><feColorMatrix in="b" values="0 0 0 0 1  0 0 0 0 .93  0 0 0 0 .78  0 .5 0 0 -.24" result="c"/><feComposite in="c" in2="s" operator="in" result="wash"/>
<feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="9" result="n"/><feColorMatrix in="n" values="0 0 0 0 .12  0 0 0 0 .09  0 0 0 0 .16  .42 0 0 0 -.21" result="g"/><feComposite in="g" in2="s" operator="in" result="grain"/><feMerge><feMergeNode in="body2"/><feMergeNode in="wash"/><feMergeNode in="glint"/><feMergeNode in="grain"/></feMerge></filter>
<filter id="stand" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceAlpha" stdDeviation="5" result="b"/><feComponentTransfer in="b" result="e"><feFuncA type="linear" slope="22" intercept="-4.400"/></feComponentTransfer><feFlood flood-color="#fdf6e4"/><feComposite in2="e" operator="in" result="edge"/><feMerge><feMergeNode in="edge"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;
