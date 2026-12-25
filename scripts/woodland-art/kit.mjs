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
/** 在一个形里面刷短毛。dir 是角度，或按位置给角度的函数。 */
export function fur(p, box, cs, n = 260, dir = 80, len = 13, w = 2, o = .5) {
  const id = "c" + ++uid, [x, y, X, Y] = box, by = new Map(cs.map(c => [c, ""]));
  for (let i = 0; i < n; i++) { const u = rnd(x, X), v = rnd(y, Y), a = ((typeof dir === "function" ? dir(u, v) : dir) + rnd(-16, 16)) * Math.PI / 180, l = len * rnd(.6, 1.3), c = cs[Math.floor(rnd(0, cs.length))]; by.set(c, by.get(c) + `M${r1(u)} ${r1(v)}q${r1(Math.cos(a) * l * .5 + rnd(-2, 2))} ${r1(Math.sin(a) * l * .5)} ${r1(Math.cos(a) * l)} ${r1(Math.sin(a) * l)}`); }
  return `<clipPath id="${id}"><path d="${path(p)}"/></clipPath><g clip-path="url(#${id})" opacity="${o}">${[...by].map(([c, d]) => `<path d="${d}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linecap="round"/>`).join("")}</g>`;
}
/** 一块颜色盖在形里面 */
export const inside = (p, body) => { const id = "c" + ++uid; return `<clipPath id="${id}"><path d="${path(p)}"/></clipPath><g clip-path="url(#${id})">${body}</g>`; };
export const eye = (x, y, r = 7, iris = "#2a1a12", ring) => (ring ? flat(oval(x, y, r * 1.45, r * 1.35), ring) : "") + flat(oval(x, y, r), iris) + (iris === "#2a1a12" ? "" : flat(oval(x, y, r * .55), "#15110f")) + flat(oval(x - r * .32, y - r * .38, r * .32), "#fffaf0") + flat(oval(x + r * .3, y + r * .35, r * .16), "#fffaf0", .7);
/** 一片叶子，从 0,0 往右长 */
export const leaf = (x, y, l, w, a, c) => { const id = "g" + ++uid; return `<g transform="translate(${r1(x)} ${r1(y)}) rotate(${r1(a)})"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset=".45" stop-color="${lit(c, .2)}"/><stop offset=".55" stop-color="${dim(c, .18)}"/></linearGradient></defs><path d="M0 0C${l * .25} ${-w} ${l * .7} ${-w * .8} ${l} 0C${l * .7} ${w * .8} ${l * .25} ${w} 0 0Z" fill="url(#${id})"/><path d="M${l * .05} 0L${l * .88} 0" stroke="${lit(c, .45)}" stroke-width="${Math.max(1, l * .025)}" opacity=".7"/></g>`; };
/** 每张图共用的滤镜：叠层影子、颜料颗粒 */
export const FILTERS = `<filter id="lay" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="2.500" stdDeviation="2.500" flood-color="#1a1730" flood-opacity=".32"/></filter>
<filter id="paint" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".035 .05" numOctaves="3" seed="4" result="w"/><feDisplacementMap in="SourceGraphic" in2="w" scale="3.500" result="s"/><feTurbulence type="fractalNoise" baseFrequency=".6" numOctaves="2" seed="9" result="n"/><feColorMatrix in="n" values="0 0 0 0 .1  0 0 0 0 .08  0 0 0 0 .16  .7 0 0 0 -.3" result="g"/><feComposite in="g" in2="s" operator="in" result="g2"/><feTurbulence type="fractalNoise" baseFrequency=".014 .02" numOctaves="3" seed="21" result="b"/><feColorMatrix in="b" values="0 0 0 0 1  0 0 0 0 .93  0 0 0 0 .78  0 .85 0 0 -.37" result="c"/><feComposite in="c" in2="s" operator="in" result="c2"/><feMerge><feMergeNode in="s"/><feMergeNode in="c2"/><feMergeNode in="g2"/></feMerge></filter>
<filter id="stand" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB"><feMorphology in="SourceAlpha" operator="dilate" radius="6" result="a"/><feGaussianBlur in="a" stdDeviation="1.600" result="b"/><feComponentTransfer in="b" result="e"><feFuncA type="linear" slope="6" intercept="-2.200"/></feComponentTransfer><feFlood flood-color="#fdf6e4"/><feComposite in2="e" operator="in" result="edge"/><feMerge><feMergeNode in="edge"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;
