// 生成自然和弦桌面上的手绘枝叶、树影和木刻纹样（全部为自绘矢量，配色取自我们的动物卡）。
// 用法：node scripts/gen-hm-flora.mjs  → apps/web/public/assets/hm/table/*.svg
import { mkdirSync, writeFileSync } from "node:fs";
const out = new URL("../apps/web/public/assets/hm/table/", import.meta.url);
mkdirSync(out, { recursive: true });
let seed = 7;
const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };
const f = n => +n.toFixed(1), rad = d => d * Math.PI / 180;
const P = { pine: ["#3f7d55", "#235541"], moss: ["#86ad4c", "#527f3c"], lime: ["#bccb64", "#88a344"], teal: ["#3f958a", "#226560"], rust: ["#e19a48", "#b8642f"], deep: ["#2c6148", "#183f33"] };

/** 一片叶子：亮、暗两半加叶脉，和卡牌插画的平涂切面一致。 */
function leaf(x, y, deg, len, wide, [light, dark], veins = true) {
  const w = wide / 2, tip = `${f(len)} 0`;
  const up = `M0 0C${f(len * .2)} ${f(-w * 1.25)} ${f(len * .68)} ${f(-w * 1.1)} ${tip}`, down = `M0 0C${f(len * .2)} ${f(w * 1.25)} ${f(len * .68)} ${f(w * 1.1)} ${tip}`;
  let v = "";
  if (veins) for (const t of [.26, .44, .62]) v += `M${f(len * t)} 0L${f(len * (t + .15))} ${f(-w * .58)}M${f(len * t)} 0L${f(len * (t + .15))} ${f(w * .58)}`;
  return `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(deg)})"><path d="${up}Z" fill="${light}"/><path d="${down}Z" fill="${dark}"/><path d="M0 0H${f(len * .93)}${v}" stroke="#f3efb4" stroke-opacity="${veins ? .38 : .13}" stroke-width=".7" fill="none"/></g>`;
}
/** 沿弯曲的茎取点。 */
function stem(x, y, deg, len, bend, n) {
  const pts = []; let a = deg;
  for (let k = 0; k <= n; k++) { pts.push({ x, y, a, t: k / n }); x += Math.cos(rad(a)) * len / n; y += Math.sin(rad(a)) * len / n; a += bend / n; }
  return pts;
}
const line = (pts, color, w) => `<path d="M${pts.map(p => f(p.x) + " " + f(p.y)).join("L")}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
function fern(x, y, deg, len, bend, colors, size = 1) {
  const pts = stem(x, y, deg, len, bend, 15); let s = line(pts, colors[1], 1.5);
  for (const p of pts.slice(2)) { const l = len * .3 * size * Math.sin(Math.PI * (.3 + p.t * .66)) + 2; s += leaf(p.x, p.y, p.a - 58, l, l * .29, colors, false) + leaf(p.x, p.y, p.a + 58, l, l * .29, [colors[1], colors[1]], false); }
  return s;
}
function branch(x, y, deg, len, bend, colors, n = 6, big = 24) {
  const pts = stem(x, y, deg, len, bend, n); let s = line(pts, "#6d4a2c", 1.9);
  pts.slice(1).forEach((p, k) => { const l = big * (1 - p.t * .35); s += leaf(p.x, p.y, p.a + (k % 2 ? 48 : -48) + rnd(-7, 7), l, l * .52, colors); });
  const e = pts.at(-1); return s + leaf(e.x, e.y, e.a, big * .72, big * .36, colors);
}
function blade(x, y, deg, len, bend, w, color) {
  const pts = stem(x, y, deg, len, bend, 6), L = [], R = [];
  for (const p of pts) { const h = w * (1 - p.t) / 2, nx = -Math.sin(rad(p.a)) * h, ny = Math.cos(rad(p.a)) * h; L.push(f(p.x + nx) + " " + f(p.y + ny)); R.unshift(f(p.x - nx) + " " + f(p.y - ny)); }
  return `<path d="M${L.join("L")}L${R.join("L")}Z" fill="${color}"/>`;
}
function daisy(x, y, r, petal = ["#fff6df", "#f0dcae"], heart = "#e8a033") {
  let s = ""; for (let k = 0; k < 9; k++) s += `<ellipse cx="${f(r * .6)}" rx="${f(r * .44)}" ry="${f(r * .2)}" transform="rotate(${k * 40})" fill="${petal[k % 2]}"/>`;
  return `<g transform="translate(${f(x)} ${f(y)}) scale(1 .86)">${s}<circle r="${f(r * .27)}" fill="${heart}"/><circle cx="${f(-r * .07)}" cy="${f(-r * .08)}" r="${f(r * .13)}" fill="#ffd071"/></g>`;
}
const stalk = (x, y, deg, len, bend, r, petal, heart) => { const p = stem(x, y, deg, len, bend, 8), e = p.at(-1); return line(p, "#527f3c", 1.3) + daisy(e.x, e.y, r, petal, heart); };
function berries(x, y, deg, len, bend) {
  const p = stem(x, y, deg, len, bend, 6); let s = line(p, "#6d4a2c", 1.3);
  p.slice(2).forEach((q, k) => { const a = rad(q.a + (k % 2 ? 62 : -62)), bx = q.x + Math.cos(a) * 6, by = q.y + Math.sin(a) * 6; s += `<path d="M${f(q.x)} ${f(q.y)}L${f(bx)} ${f(by)}" stroke="#6d4a2c"/><circle cx="${f(bx)}" cy="${f(by)}" r="3.5" fill="#b8403a"/><circle cx="${f(bx - 1)}" cy="${f(by - 1.1)}" r="1.3" fill="#ef8a6a"/>`; });
  return s;
}
/** 投影：同一形状压黑、模糊、往右下错开，像真的搁在木桌上。 */
const spray = (name, w, h, body) => writeFileSync(new URL(name + ".svg", out),
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w * 3}" height="${h * 3}" viewBox="0 0 ${w} ${h}"><defs><filter id="s" x="-10%" y="-10%" width="125%" height="125%"><feColorMatrix values="0 0 0 0 .06 0 0 0 0 .03 0 0 0 0 .02 0 0 0 .55 0"/><feGaussianBlur stdDeviation="2.2"/></filter><g id="b">${body}</g></defs><use href="#b" filter="url(#s)" transform="translate(2.5 5)"/><use href="#b"/></svg>\n`);

// 左下：蕨叶、阔叶和小雏菊。根部在 (100,20)，朝左下散开
spray("fern", 130, 120,
  fern(100, 20, 172, 84, -34, P.deep) + fern(98, 26, 146, 92, 22, P.pine) + fern(104, 34, 108, 74, 22, P.deep)
  + branch(100, 24, 160, 62, 14, P.moss, 5, 25) + branch(104, 32, 124, 66, -16, P.teal, 5, 23)
  + blade(100, 26, 184, 62, 26, 4, "#bccb64") + blade(104, 34, 96, 62, -28, 4, "#88a344")
  + stalk(102, 28, 142, 62, -10, 9) + stalk(104, 30, 118, 48, 18, 7.5) + stalk(100, 26, 168, 42, 8, 6.5));
// 右下：暖色秋叶、浆果和珊瑚色小花。根部在 (30,20)，朝右下散开
const coral = ["#f3a184", "#e07a62"];
spray("bloom", 130, 120,
  fern(30, 20, 8, 82, 34, P.pine) + fern(28, 30, 66, 80, -20, P.deep)
  + branch(30, 24, 24, 70, -12, P.rust, 5, 24) + branch(28, 30, 48, 74, 14, P.moss, 6, 24)
  + blade(30, 24, -4, 60, -24, 4, "#88a344") + blade(26, 32, 84, 60, 24, 4, "#bccb64")
  + berries(30, 24, 36, 78, -8) + stalk(28, 28, 58, 58, 10, 8.5, coral, "#7a3b2c") + stalk(30, 24, 12, 52, 14, 7.5, coral, "#7a3b2c") + stalk(28, 30, 74, 38, -8, 6.5));
// 左右两侧的细枝，电脑上从版图边探出来
spray("twig", 70, 90, branch(66, 78, 214, 66, 34, P.moss, 6, 19) + fern(66, 78, 196, 56, 32, P.pine) + berries(66, 76, 214, 54, 26));

// 树影：从桌外伸进来的一根大枝，只有影子
const shade = () => { let s = "";
  for (const [a, l, b] of [[18, 420, 22], [44, 400, -18], [70, 330, 14]]) { const p = stem(-10, -10, a, l, b, 9); s += line(p, "#000", 7);
    p.slice(2).forEach((q, k) => { for (const d of [-52, 50, k % 2 ? 12 : -14]) if (rnd() > .3) s += leaf(q.x, q.y, q.a + d + rnd(-14, 14), rnd(58, 88), rnd(24, 34), ["#000", "#000"], false).replace(/<path d="M0 0H.*?\/>/, ""); }); }
  return s; };
writeFileSync(new URL("shade.svg", out), `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="520" viewBox="0 0 520 520"><defs><filter id="b"><feGaussianBlur stdDeviation="7"/></filter></defs><g filter="url(#b)">${shade()}</g></svg>\n`);

// 木刻纹样：把六种地形刻进桌面，暗线配一道受光边
const motif = {
  leaf: `<path d="M-20 14C-22-8-4-20 20-18C20 4 6 20-20 14ZM-20 14L12-11M-9 5L-7-9M-1-1L2-14M-9 5L4 8M-1-1L12 0"/>`,
  wave: `<path d="M-24-8Q-16-17-8-8T8-8T24-8M-24 2Q-16-7-8 2T8 2T24 2M-24 12Q-16 3-8 12T8 12T24 12"/>`,
  peak: `<path d="M-26 14L-8-16L3 1L10-8L26 14ZM-15-4L-9-1L-5-6L-1-4"/>`,
  bloom: `<path d="${[0, 72, 144, 216, 288].map(a => { const c = Math.cos(rad(a - 90)), s = Math.sin(rad(a - 90)); const q = (r, d) => { const b = rad(a - 90 + d); return f(Math.cos(b) * r) + " " + f(Math.sin(b) * r); }; return `M${f(c * 5)} ${f(s * 5)}C${q(14, -42)} ${q(24, -24)} ${q(20, 0)}C${q(24, 24)} ${q(14, 42)} ${f(c * 5)} ${f(s * 5)}`; }).join("")}"/><circle r="4"/>`,
  paw: `<path d="M-10 11C-10 2-4-2 0-2S10 2 10 11C10 17 4 14 0 14S-10 17-10 11Z"/><ellipse cx="-13" cy="-4" rx="3.6" ry="5.2"/><ellipse cx="-5" cy="-11" rx="3.8" ry="5.6"/><ellipse cx="5" cy="-11" rx="3.8" ry="5.6"/><ellipse cx="13" cy="-4" rx="3.6" ry="5.2"/>`,
  hut: `<path d="M-20 0L0-18L20 0M-14-4V15H14V-4M-4 15V4H4V15"/>`,
};
const R = 60, H = R * Math.sqrt(3), hex = r => "M" + Array.from({ length: 6 }, (_, k) => f(Math.cos(rad(k * 60)) * r) + " " + f(Math.sin(rad(k * 60)) * r)).join("L") + "Z";
const kinds = ["leaf", "wave", "bloom", "peak", "paw", "hut", "wave", "leaf"];
let cells = "", n = 0;
for (let c = 0; c < 4; c++) for (let r = 0; r < 2; r++) { const x = c * R * 1.5, y = r * H + (c % 2 ? H / 2 : 0), kind = kinds[n++];
  for (const [dx, dy] of [[0, 0], [R * 6, 0], [0, H * 2], [R * 6, H * 2]]) cells += `<g transform="translate(${f(x + dx)} ${f(y + dy)})"><path d="${hex(R - 5)}"/><path d="${hex(R - 9)}" stroke-dasharray="7 5" opacity=".6"/><g transform="scale(.95)">${motif[kind]}</g></g>`; }
writeFileSync(new URL("carve.svg", out), `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${R * 6}" height="${f(H * 2)}" viewBox="0 0 ${R * 6} ${f(H * 2)}"><defs><g id="c" fill="none" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">${cells}</g></defs><use href="#c" xlink:href="#c" stroke="#ffd9a0" stroke-opacity=".15" transform="translate(.8 1.2)"/><use href="#c" xlink:href="#c" stroke="#150a05" stroke-opacity=".38"/></svg>\n`);

// 蝴蝶的左翅（右翅由样式镜像）
writeFileSync(new URL("wing.svg", out), `<svg xmlns="http://www.w3.org/2000/svg" width="60" height="104" viewBox="0 0 15 26"><path d="M15 12C12 4 6 0 1.5 1.5C-.6 5 2 12 8 13.5C3 14 2 19 5 23.5C9 25 13.500 20 15 14Z" fill="#33211a"/><path d="M14 11.800C11 5 6 1.600 2.600 2.700C1.400 6 4 11 9 12.300Z" fill="#f0a03c"/><path d="M14 13.800L8.400 14.300C4.600 15 3.800 19 5.900 22.300C9 23 12.500 19 14 13.800Z" fill="#d9713a"/><path d="M14 11.800C11 8 8 5.500 4.500 4.600L3.600 6.200C5 9 7 11.500 9 12.300Z" fill="#ffc768"/><circle cx="3.800" cy="4.300" r=".8" fill="#fff3d2"/><circle cx="6.300" cy="20.500" r=".9" fill="#ffe0a0"/></svg>\n`);
