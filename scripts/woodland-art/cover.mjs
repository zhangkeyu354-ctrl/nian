/** 大厅封面：一棵撑满画面的大树，树冠里写着游戏名，动物住在它四面。用的就是游戏里的画，直接按矢量放大。
 *  node scripts/woodland-art/cover.mjs （要 PW_CHROME）→ art-originals/woodland/*.png 和大厅用的 webp */
import { execFileSync } from "node:child_process"; import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { FILTERS, reseed } from "./kit.mjs";
import { beasts } from "./beasts.mjs"; import { wings } from "./wings.mjs"; import { floor } from "./floor.mjs"; import { trees } from "./trees.mjs";
const all = { ...beasts, ...wings, ...floor, ...trees }, font = readFileSync("art-originals/fonts/Huninn-Regular.ttf").toString("base64"), url = f => `data:image/webp;base64,${readFileSync("apps/web/public/assets/wl/" + f).toString("base64")}`;
const one = (k, x, y, w, turn = 0, flip = false) => { reseed(7); const tree = !!trees[k], h = tree ? w * 640 / 540 : w; return `<svg viewBox="${tree ? "-10 0 540 640" : "-10 -22 420 420"}" style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;transform:rotate(${turn}deg)${flip ? " scaleX(-1)" : ""}"><g filter="url(#stand)"><g filter="url(#paint)">${all[k]()}</g></g></svg>`; };
const page = (w, h, body, title) => `<style>@font-face{font-family:T;src:url(data:font/ttf;base64,${font})}body{margin:0;width:${w}px;height:${h}px;position:relative;overflow:hidden;background:url(${url("autumn-l.webp")}) 50% 100%/cover}h1{position:absolute;margin:0;font:400 ${title.size}px/1.12 T;color:#fffaf0;-webkit-text-stroke:${title.size * .15}px #23451f;paint-order:stroke fill;letter-spacing:.06em;left:${title.x}px;top:${title.y}px;white-space:pre;text-align:center}</style><svg width="0" height="0" style="position:absolute"><defs>${FILTERS}</defs></svg>${body}<h1>${title.text}</h1>`;
const SPECS = {
  "wl-card": [720, 540, () => one("maple", -190, 40, 400) + one("fir", 545, 60, 330) + one("beech", 78, -118, 580) + one("owl", 560, 22, 150, 6) + one("reddeer", 44, 262, 270) + one("fox", 440, 306, 220) + one("peacock", 40, 40, 116, -14) + one("flyagaric", 640, 430, 100), { text: "万木\n成林", size: 118, x: 236, y: 48 }],
  "wl-wide": [1120, 630, () => one("maple", -110, 60, 470) + one("fir", 830, 50, 400) + one("beech", 210, -170, 700) + one("owl", 820, 60, 170, 6) + one("reddeer", 200, 292, 320) + one("fox", 660, 356, 260) + one("peacock", 190, 60, 140, -14) + one("flyagaric", 960, 500, 120) + one("hedgehog", 60, 470, 170), { text: "万木\n成林", size: 142, x: 398, y: 54 }],
};
mkdirSync("art-originals/woodland", { recursive: true }); const b = await chromium.launch({ executablePath: process.env.PW_CHROME });
for (const [name, [w, h, art, title]] of Object.entries(SPECS)) { const p = await b.newPage({ viewport: { width: w, height: h } }); await p.setContent(page(w, h, art(), title)); await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: `art-originals/woodland/${name}.png` }); execFileSync("python3", ["-c", "import sys;from PIL import Image;Image.open(sys.argv[1]).convert('RGB').save(sys.argv[2],quality=86,method=6)", `art-originals/woodland/${name}.png`, `apps/web/public/assets/hall/${name}.webp`]); }
await b.close();
