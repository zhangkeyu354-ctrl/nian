/** node scripts/bw-art/cover.mjs：大厅封面，小图 720×540、大图 1120×630 */
import { writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { svg, INK, CREAM, GOLD, SNOW, L, R, C, E, S, G, D, P, star } from "./pen.mjs";
import { gang } from "./gang.mjs";
const pile = (x, y, t = 0) => G(`translate(${x} ${y}) rotate(${t}) scale(1.35)`, L(P("-80,-20 80,-20 92,26 -92,26", "#4f8f63"), P("-92,26 92,26 92,48 -92,48", "#33684a")) + S("M-90 33 H90 M-90 40 H90", "#8fc39b", 2) + E(0, 2, 26, 15, "#d9ebcf") + P("-22,-20 22,-20 25,26 25,48 -25,48 -25,26", CREAM) + S("M9 -8 h-13 q-6 4 0 9 h9 q6 5 0 9 h-14 M0 -13 V15", "#33684a", 4));
const rays = (cx, cy) => Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6, b = a + .24, r = 1400; return P(`${cx},${cy} ${cx + Math.cos(a) * r},${cy + Math.sin(a) * r} ${cx + Math.cos(b) * r},${cy + Math.sin(b) * r}`, "#d4502f"); }).join("");
/** 一排人站在钱堆后面，中间的狐狸最大 */
const draw = (w, h, who, s) => { const cx = w / 2, n = who.length, mid = (n - 1) / 2, order = who.map((g, i) => [g, i]).sort((a, b) => Math.abs(b[1] - mid) - Math.abs(a[1] - mid)); return `<rect width="${w}" height="${h}" fill="#c33b2e"/>` + rays(cx, h * .62) + order.map(([g, i]) => { const k = s * (1.2 - Math.abs(i - mid) * .1), x = cx + (i - mid) * 250 * s; return G(`translate(${x - 180 * k} ${h * .86 - 360 * k}) scale(${k})`, gang[g]); }).join("") + L(R(-20, h * .86, w + 40, h * .2, INK)) + [[-2, 0, 0], [-1, 0, 2], [0, 0, 0], [1, 0, -2], [2, 0, 0], [-1.5, 1, -2], [-.5, 1, 0], [.5, 1, 1], [1.5, 1, 0], [-.6, 2, 3], [.5, 2, -3]].map(([x, y, t]) => pile(cx + x * 212, h - 50 - y * 54, t)).join(""); };
const b = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {}), p = await b.newPage();
for (const [name, w, h, who, s] of [["card", 720, 540, [1, 0, 2], .9], ["wide", 1120, 630, [7, 1, 0, 2, 4], .94]]) {
  const url = await p.evaluate(async ([s, W, H]) => { const i = new Image(); i.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(s); await i.decode(); const c = document.createElement("canvas"); c.width = W; c.height = H; c.getContext("2d").drawImage(i, 0, 0, W, H); return c.toDataURL("image/webp", .86); }, [svg(w, h, draw(w, h, who, s)), w, h]);
  writeFileSync(`apps/web/public/assets/hall/bw-${name}.webp`, Buffer.from(url.split(",")[1], "base64"));
}
await b.close();
