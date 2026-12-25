/** 出图：node scripts/woodland-art/render.mjs [sprites|scenes]。浏览器画 SVG，再用 pillow 压成 webp。 */
import { execFileSync } from "node:child_process"; import { mkdirSync, mkdtempSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path";
import { chromium } from "playwright";
import { dim, FILTERS, flat, line, lit, mix, oval, reseed, rnd, shape } from "./kit.mjs";
import { beasts } from "./beasts.mjs"; import { wings } from "./wings.mjs"; import { floor } from "./floor.mjs"; import { trees } from "./trees.mjs"; import { alpine } from "./alpine.mjs"; import { edge } from "./edge.mjs"; import { rare } from "./rare.mjs"; import { shrubs } from "./shrubs.mjs";
const what = process.argv[2], tmp = mkdtempSync(join(tmpdir(), "wl-art-")), dest = "apps/web/public/assets/wl"; mkdirSync(dest, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.PW_CHROME }), p = await b.newPage({ deviceScaleFactor: 1 });
const shoot = async (name, svg, w, h, clear = true) => { await p.setViewportSize({ width: w, height: h }); await p.setContent(`<body style="margin:0;background:${clear ? "transparent" : "#fff"}">${svg}`); await p.screenshot({ path: join(tmp, name + ".png"), omitBackground: clear }); };
const webp = (name, q) => execFileSync("python3", ["-c", "import sys;from PIL import Image;Image.open(sys.argv[1]).save(sys.argv[2],quality=int(sys.argv[3]),method=6)", join(tmp, name + ".png"), join(dest, name + ".webp"), String(q)]);
const wrap = (box, w, h, body, stand = true) => `<svg viewBox="${box}" width="${w}" height="${h}" style="display:block"><defs>${stand ? FILTERS : FILTERS.replace("0 .85 0 0 -.37", "0 .3 0 0 -.12")}</defs>${stand ? '<g filter="url(#stand)">' : ""}<g filter="url(#paint)">${body}</g>${stand ? "</g>" : ""}</svg>`;

/** 牌桌背景：一层一层的远山和雾，中间留白，越到后面越冷。横竖两种。 */
function scene(w, h, c) {
  reseed(11); let s = `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.sky[0]}"/><stop offset=".5" stop-color="${c.sky[1]}"/><stop offset="1" stop-color="${c.sky[2]}"/></linearGradient><linearGradient id="mist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c.sky[1]}" stop-opacity="0"/><stop offset="1" stop-color="${c.sky[1]}" stop-opacity=".85"/></linearGradient><radialGradient id="sun"><stop offset="0" stop-color="${c.sun}" stop-opacity=".95"/><stop offset=".3" stop-color="${c.sun}" stop-opacity=".5"/><stop offset="1" stop-color="${c.sun}" stop-opacity="0"/></radialGradient></defs><rect width="${w}" height="${h}" fill="url(#sky)"/><circle cx="${w * .72}" cy="${h * .12}" r="${h * .3}" fill="url(#sun)"/>`;
  const wide = w > h, tops = wide ? [.2, .3, .41, .54] : [.16, .23, .31, .4];
  tops.forEach((t, i) => { const y = h * t, pts = [[-40, h + 40]], amp = h * (.055 - i * .008); for (let x = -40; x <= w + 80; x += w / (6 + i * 2)) pts.push([x, y + rnd(-amp, amp)]); pts.push([w + 60, h + 40]); s += shape(pts, c.hills[i], { flat: 1, glow: .1, deep: 0, to: c.hills[i] });
    if (i > 0) for (let k = 0; k < (wide ? 46 : 26); k++) { const x = rnd(0, w), z = (8 + i * 7) * rnd(.7, 1.3) * (wide ? 1.1 : 1), yy = y + amp * .7 + rnd(0, h * .03); s += flat([[x - z * .5, yy], [x, yy - z * 2.1], [x + z * .5, yy]], mix(c.hills[i], dim(c.hills[i], .5), .35), .55); }
    s += `<rect x="0" y="${y + h * .01}" width="${w}" height="${h * .13}" fill="url(#mist)" opacity="${.75 - i * .13}"/>`; });
  const g = h * (wide ? .64 : .5); s += shape([[-60, g + 24], [w * .2, g - 6], [w * .5, g + 10], [w * .8, g - 8], [w + 60, g + 20], [w + 60, h + 60], [-60, h + 60]], c.grass, { flat: 1, glow: .12, to: dim(c.grass, .3) });
  for (let i = 0; i < 700; i++) { const y = g + 18 + Math.pow(rnd(), 1.2) * (h - g), x = rnd(0, w), k = .5 + (y - g) / (h - g); s += line([[x, y], [x + rnd(-6, 6) * k, y - rnd(6, 15) * k]], i % 2 ? lit(c.grass, .16) : dim(c.grass, .13), 1.6 * k, .5); }
  return s;
}
const SCENES = {
  autumn: { sky: ["#dfe9d6", "#f3ecd2", "#e9dfb8"], sun: "#fff3c4", hills: ["#c6d5c0", "#a9c2a8", "#86a988", "#658c6b"], grass: "#7f9b58" },
  late: { sky: ["#e7d3bd", "#f3e0c2", "#e3c49a"], sun: "#ffdf9e", hills: ["#cfbfae", "#bda287", "#a28063", "#7f644d"], grass: "#a28b52" },
  winter: { sky: ["#b9c9d8", "#dbe4ea", "#e9eef0"], sun: "#ffffff", hills: ["#c3d0dc", "#a7b9c9", "#889eb2", "#6b8398"], grass: "#dfe7ea" },
};
if (!what || what === "sprites") {
  for (const [k, f] of Object.entries({ ...beasts, ...wings, ...floor, ...alpine, ...edge, ...rare })) { reseed(7); await shoot(k, wrap("-10 -22 420 420", 400, 400, f()), 400, 400); webp(k, 84); }
  for (const [k, f] of Object.entries({ ...trees, ...shrubs })) { reseed(7); await shoot(k, wrap("-10 0 540 640", 540, 640, f()), 540, 640); webp(k, 84); }
}
if (!what || what === "scenes") for (const [k, c] of Object.entries(SCENES)) { await shoot(k + "-p", wrap("0 0 900 1800", 900, 1800, scene(900, 1800, c), false), 900, 1800, false); webp(k + "-p", 78); await shoot(k + "-l", wrap("0 0 1920 1080", 1920, 1080, scene(1920, 1080, c), false), 1920, 1080, false); webp(k + "-l", 78); }
if (!what || what === "paper") { reseed(3); await shoot("paper", `<svg width="360" height="360" viewBox="0 0 360 360"><filter id="f" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".5" numOctaves="3" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 .4 0 0 0 0 .3 0 0 0 0 .2 .5 0 0 0 -.17"/></filter><rect width="360" height="360" fill="#f8efd9"/><rect width="360" height="360" filter="url(#f)" opacity=".45"/></svg>`, 360, 360, false); webp("paper", 70); }
await b.close();
