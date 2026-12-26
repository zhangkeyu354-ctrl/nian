/**
 * 《聪明绝顶》牌桌用图：骰子、点数、银盘、车窗、底图、纸纹、油墨颗粒。
 * 画法跟主视觉 express（狐狸列车长）走：三面骰、网点阴影、套色错边、纸上颗粒。
 * 用法：node scripts/clever-art/art.mjs   （输出到 apps/web/public/clever/art/）
 * 改了图要改 VERSION 和 css 里的文件名，手机才不会继续用旧缓存。
 */
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "../..");
const out = join(root, "apps/web/public/clever/art");
mkdirSync(out, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), "clever-art-"));

export const INK = "#141d38", PAPER = "#f9e3b4";
// 顺序要和 table.css 里 .cube 的 --col 一致
export const COLORS = {
  yellow: "#f7a90f", blue: "#1450b4", green: "#0f7a5c", orange: "#ef5a1c", purple: "#7a4596",
  pink: "#e8718d", silver: "#b9c4c6", gray: "#7d8794", turquoise: "#15878f", brown: "#9a5526", white: "#fbedcb",
};
const mix = (a, b, t) => {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("");
};
let seed = 11;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

/** 边缘毛一点、面上掉一点墨，和主视觉的印法一致。 */
const defs = `<defs>
<filter id="rough" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".09" numOctaves="3" seed="4"/><feDisplacementMap in="SourceGraphic" scale="3.6" xChannelSelector="R" yChannelSelector="G"/></filter>
<filter id="wear" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".62" numOctaves="2" seed="9"/><feColorMatrix values="0 0 0 0 .98  0 0 0 0 .89  0 0 0 0 .71  0 0 0 -9 3.05"/><feComposite in2="SourceAlpha" operator="in"/></filter>
<filter id="wearDark" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".55" numOctaves="2" seed="21"/><feColorMatrix values="0 0 0 0 .08  0 0 0 0 .12  0 0 0 0 .22  0 0 0 -9 2.85"/><feComposite in2="SourceAlpha" operator="in"/></filter></defs>`;

/** 网点：从 from 到 to 逐渐变密 */
function dots(x0, y0, x1, y1, dir, step = 5, max = 2.7) {
  let s = "";
  for (let y = y0, r = 0; y <= y1; y += step * 0.86, r++)
    for (let x = x0 + (r % 2 ? step / 2 : 0); x <= x1; x += step) {
      const t = dir((x - x0) / (x1 - x0), (y - y0) / (y1 - y0));
      const q = max * Math.max(0, Math.min(1, t)) * (0.85 + rnd() * 0.3);
      if (q > 0.45) s += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${q.toFixed(2)}"/>`;
    }
  return `<g fill="${INK}">${s}</g>`;
}

/** 三面骰：正面平，右侧和底面带网点。正面 8..152，厚度 (26,30) */
function cube(name, c) {
  const a = 9, b = 150, r = 25, dx = 27, dy = 30;
  const front = `M${a + r} ${a}H${b - r}Q${b} ${a} ${b} ${a + r}V${b - r}Q${b} ${b} ${b - r} ${b}H${a + r}Q${a} ${b} ${a} ${b - r}V${a + r}Q${a} ${a} ${a + r} ${a}Z`;
  const k = r * 0.3;
  const right = `M${b - k} ${a + k}L${b + dx - k} ${a + dy + k}Q${b + dx} ${a + dy + r * 0.8} ${b + dx} ${a + dy + r * 1.3}V${b + dy - r}Q${b + dx} ${b + dy - k} ${b + dx - k} ${b + dy - k}L${b - k} ${b - k}Z`;
  const base = `M${a + k} ${b - k}L${a + dx + k} ${b + dy - k}Q${a + dx + r * 0.7} ${b + dy} ${a + dx + r * 1.2} ${b + dy}H${b + dx - r}Q${b + dx - k} ${b + dy} ${b + dx - k} ${b + dy - k}L${b - k} ${b - k}Z`;
  const pale = ["white", "silver"].includes(name);
  const side = mix(c, INK, pale ? 0.16 : 0.24), low = mix(c, INK, pale ? 0.28 : 0.4);
  return `<g filter="url(#rough)">
  <g fill="${INK}" stroke="${INK}" stroke-width="13" stroke-linejoin="round"><path d="${front}"/><path d="${right}"/><path d="${base}"/></g>
  <clipPath id="r-${name}"><path d="${right}"/></clipPath><clipPath id="b-${name}"><path d="${base}"/></clipPath>
  <path d="${right}" fill="${side}"/><g clip-path="url(#r-${name})">${dots(b - 10, a, b + dx, b + dy, (x, y) => x * 0.55 + y * 0.5 - 0.18)}</g>
  <path d="${base}" fill="${low}"/><g clip-path="url(#b-${name})">${dots(a, b - 10, b + dx, b + dy, (x, y) => 0.15 + x * 0.65)}</g>
  <path d="${front}" fill="${c}" stroke="${mix(c, "#fff3d6", pale ? 0.9 : 0.62)}" stroke-width="3.4"/>
  </g><path d="${front}" filter="url(#${pale ? "wearDark" : "wear"})" opacity="${pale ? 0.35 : 0.75}"/>`;
}
const AT = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];
function pips(v, fill) {
  return `<g filter="url(#rough)" fill="${fill}">` + AT[v].map((p) => {
    const x = 79.5 + (p % 3 - 1) * 41, y = 79.5 + (Math.floor(p / 3) - 1) * 41;
    return `<ellipse cx="${x}" cy="${y}" rx="${v === 1 ? 20 : 16.4}" ry="${v === 1 ? 18.6 : 15}" transform="rotate(-24 ${x} ${y})"/>`;
  }).join("") + "</g>";
}
const S = 192;
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defs}${body}</svg>`;

function plate() {
  let rays = "";
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * 6.283 + rnd() * 0.08, w = 0.03 + rnd() * 0.075;
    const lit = Math.cos(a * 2 - 1.1) > 0;
    const p = (t, r) => `${(200 + Math.cos(t) * r).toFixed(1)} ${(200 + Math.sin(t) * r).toFixed(1)}`;
    rays += `<path d="M${p(a, 22 + rnd() * 34)}L${p(a - w, 134)}A134 134 0 0 1 ${p(a + w, 134)}Z" fill="${lit ? "#fdf1d2" : "#93a5a8"}"/>`;
  }
  let beads = "";
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * 6.283;
    beads += `<ellipse cx="${200 + Math.cos(a) * 164}" cy="${200 + Math.sin(a) * 164}" rx="7.4" ry="4" transform="rotate(${(a * 180) / Math.PI + 58} ${200 + Math.cos(a) * 164} ${200 + Math.sin(a) * 164})" fill="${INK}"/>`;
  }
  return svg(400, 412, `<g filter="url(#rough)"><circle cx="203" cy="212" r="193" fill="${INK}"/><circle cx="200" cy="200" r="193" fill="${INK}"/><circle cx="200" cy="200" r="185" fill="#dfe2d3"/>
  <clipPath id="rim"><path fill-rule="evenodd" clip-rule="evenodd" d="M200 15a185 185 0 1 0 .1 0ZM200 56a144 144 0 1 1-.1 0Z"/></clipPath><g clip-path="url(#rim)">${dots(14, 14, 388, 388, (x, y) => (x + y) * 0.75 - 0.72, 7, 3.6)}</g>${beads}
  <circle cx="200" cy="200" r="147" fill="${INK}"/><circle cx="200" cy="200" r="139" fill="#c3ccc6"/>${rays}<circle cx="200" cy="200" r="139" fill="none" stroke="#fdf1d2" stroke-width="3"/></g>
  <circle cx="200" cy="200" r="185" filter="url(#wearDark)" opacity=".3"/>`);
}
function carWindow() {
  const box = (i, r) => `<rect x="${i}" y="${i}" width="${200 - 2 * i}" height="${200 - 2 * i}" rx="${r}"`;
  return svg(200, 200, `<g filter="url(#rough)">${box(5, 40)} fill="${INK}"/>${box(12, 34)} fill="${PAPER}"/>${box(27, 23)} fill="${INK}"/>
  <clipPath id="g">${box(33, 18)}/></clipPath><g clip-path="url(#g)"><path d="M30 118L122 30H146L30 143Z M62 170L172 62V84L86 170Z" fill="#24407a"/></g></g>${box(12, 34)} filter="url(#wearDark)" opacity=".28"/>`);
}
/** 路基和车身的速度线，都从左上角外的同一个消失点出发 */
function track(w, h, vx, vy, n) {
  const far = 2600, p = (a, r) => `${(vx + Math.cos(a) * r).toFixed(1)} ${(vy + Math.sin(a) * r).toFixed(1)}`;
  const wedge = (a, t, r0, fill, r1 = far) => `<path d="M${p(a, r0)}L${p(a - t, r1)}L${p(a + t, r1)}Z" fill="${fill}"/>`;
  let s = `<rect width="${w}" height="${h}" fill="#164a9e"/>`;
  s += `<path d="M${p(1.18, 0)}L${p(1.18, far)}L${p(2.4, far)}Z" fill="#176f72"/><path d="M${p(1.14, 60)}L${p(1.145, far)}L${p(1.2, far)}Z" fill="${INK}"/>`;
  for (let i = 0; i < n; i++) {
    const a = 0.03 + (i / n) * 1.46 + rnd() * 0.05;
    const teal = a > 1.19;
    s += wedge(a, 0.012 + rnd() * 0.022, 120 + rnd() * h * 0.5, teal ? "#1f8482" : i % 3 ? "#1d57b4" : "#123c86");
  }
  for (const [a, t, r0, r1] of [[0.2, 0.004, 0.62, 1.05], [0.47, 0.0055, 0.78, 1.3], [0.9, 0.005, 0.66, 1.2], [1.33, 0.006, 0.72, 1.3], [0.72, 0.003, 0.98, 1.25]]) {
    const L = Math.hypot(w, h);
    s += `<path d="M${p(a, r0 * L)}L${p(a - t, r1 * L * 0.93)}L${p(a + t * 0.3, r1 * L)}Z" fill="${PAPER}"/>`;
  }
  return svg(w, h, `<g filter="url(#rough)"><rect width="${w}" height="${h}" fill="#164a9e"/>${s}</g><rect width="${w}" height="${h}" filter="url(#wear)" opacity=".5"/>`);
}
function paper() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="384" height="384"><filter id="f" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".35" numOctaves="4" seed="3" stitchTiles="stitch"/><feColorMatrix values=".3 0 0 0 .81  0 .34 0 0 .71  0 0 .4 0 .5  0 0 0 0 1"/></filter><rect width="384" height="384" filter="url(#f)"/></svg>`;
}
/** 透明底的掉墨颗粒，盖在色块上 */
function grain() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><filter id="f" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".6" numOctaves="2" seed="5" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 .98  0 0 0 0 .89  0 0 0 0 .71  0 0 0 -9 2.75"/></filter><rect width="256" height="256" filter="url(#f)"/></svg>`;
}

const names = Object.keys(COLORS);
const jobs = [
  ["dice-v1", S * names.length, S, svg(S * names.length, S, names.map((n, i) => `<svg x="${i * S}" width="${S}" height="${S}">${cube(n, COLORS[n])}</svg>`).join("")), 84],
  ["pips-v1", S * 6, S * 2, svg(S * 6, S * 2, [INK, "#fdeecb"].map((f, y) => [1, 2, 3, 4, 5, 6].map((v, i) => `<svg x="${i * S}" y="${y * S}" width="${S}" height="${S}">${pips(v, f)}</svg>`).join("")).join("")), 84],
  ["plate-v1", 400, 412, plate(), 80],
  ["window-v1", 200, 200, carWindow(), 82],
  ["track-tall-v1", 840, 1060, track(840, 1060, -120, -160, 17), 70],
  ["track-wide-v1", 900, 440, track(900, 440, -160, -220, 19), 70],
  ["paper-v1", 384, 384, paper(), 78],
  ["grain-v1", 256, 256, grain(), 60],
];
const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
const page = await browser.newPage();
for (const [name, w, h, body, q] of jobs) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<style>*{margin:0}svg{display:block}</style>${body}`);
  const png = join(tmp, name + ".png");
  await page.screenshot({ path: png, omitBackground: true });
  execFileSync("python3", ["-c", "import sys;from PIL import Image;Image.open(sys.argv[1]).save(sys.argv[2],quality=int(sys.argv[3]),method=6,alpha_quality=90)", png, join(out, name + ".webp"), String(q)]);
}
await browser.close();
