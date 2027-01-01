/** 剪纸：一片片色纸叠起来。所有图都从这里出来，别的地方不画图。 */
export const INK = "#17161c", CREAM = "#f4e7cf", GOLD = "#e3a62f", GOLD2 = "#b97a17", SNOW = "#fffaf0", SKIN = "#e9b48c", SKIN2 = "#c98d66", STEEL = "#8fa0a8", STEEL2 = "#5d6f78", RED = "#c8402d", GREEN = "#2f7a5b", BLUE = "#3767a6";
export const P = (pts, c) => `<polygon points="${pts}" fill="${c}"/>`;
export const R = (x, y, w, h, c, r = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${c}"/>`;
export const C = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
export const E = (x, y, a, b, c, t = 0) => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${c}"${t ? ` transform="rotate(${t} ${x} ${y})"` : ""}/>`;
export const D = (d, c) => `<path d="${d}" fill="${c}"/>`;
export const S = (d, c, w, cap = "round") => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="${cap}" stroke-linejoin="round"/>`;
/** 一层纸：落一道硬影子 */
export const L = (...x) => `<g filter="url(#lift)">${x.join("")}</g>`;
export const G = (t, ...x) => `<g transform="${t}">${x.join("")}</g>`;
export const flip = (w, ...x) => x.join("") + G(`translate(${w} 0) scale(-1 1)`, ...x);
export const times = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join("");
export const star = (x, y, r, k, c, n = 5, t = -90) => P(times(n * 2, i => { const a = (t + i * 180 / n) * Math.PI / 180, q = i % 2 ? r * k : r; return `${(x + q * Math.cos(a)).toFixed(1)},${(y + q * Math.sin(a)).toFixed(1)} `; }), c);
export const gear = (x, y, r, n, c, hole = .45) => { let d = ""; for (let i = 0; i < n * 4; i++) { const a = (i + .5) * Math.PI / (n * 2), q = i % 4 < 2 ? r : r * .82; d += `${i ? "L" : "M"}${(x + q * Math.cos(a)).toFixed(1)} ${(y + q * Math.sin(a)).toFixed(1)}`; } const h = r * hole; return `<path fill-rule="evenodd" fill="${c}" d="${d}Z M${x - h} ${y}a${h} ${h} 0 1 0 ${2 * h} 0a${h} ${h} 0 1 0 ${-2 * h} 0Z"/>`; };
export const svg = (w, h, body, seed = 3) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><defs>
<filter id="lift" x="-10%" y="-10%" width="120%" height="125%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".018" numOctaves="2" seed="${seed}" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="5" xChannelSelector="R" yChannelSelector="G" result="cut"/>
<feTurbulence type="fractalNoise" baseFrequency=".55 .7" numOctaves="3" seed="${seed + 5}" result="g"/><feColorMatrix in="g" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.1 .62" result="g2"/><feComposite in="g2" in2="cut" operator="in" result="grain"/><feComponentTransfer in="grain" result="grain2"><feFuncA type="linear" slope=".32"/></feComponentTransfer>
<feDropShadow in="cut" dx="2.5" dy="5" stdDeviation="2.2" flood-color="#0b0a10" flood-opacity=".42" result="sh"/><feMerge><feMergeNode in="sh"/><feMergeNode in="grain2"/></feMerge></filter></defs>${body}</svg>`;
