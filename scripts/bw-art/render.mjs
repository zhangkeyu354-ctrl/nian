/** node scripts/bw-art/render.mjs [名字,名字]：把剪纸稿出成 webp，放进 apps/web/public/assets/bw */
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { svg, INK, CREAM, GOLD, RED, GREEN, GOLD2, SNOW, L, R, C, E, S, G, D, P, star, times } from "./pen.mjs";
import { roles, COLOR } from "./roles.mjs";
import { gang } from "./gang.mjs";
import { targets, BG } from "./targets.mjs";
const out = process.env.BW_OUT ?? "apps/web/public/assets/bw", only = process.argv[2]?.split(","); mkdirSync(out, { recursive: true });
/** 一沓钞票、身份牌背、威吓卡 */
const wad = (x, y, s = 1, t = 0) => G(`translate(${x} ${y}) rotate(${t}) scale(${s})`, L(P("-80,-20 80,-20 92,26 -92,26", "#4f8f63"), P("-92,26 92,26 92,48 -92,48", "#33684a")) + S("M-90 33 H90 M-90 40 H90", "#8fc39b", 2) + E(0, 2, 26, 15, "#d9ebcf") + P("-22,-20 22,-20 25,26 25,48 -25,48 -25,26", CREAM) + S("M9 -8 h-13 q-6 4 0 9 h9 q6 5 0 9 h-14 M0 -13 V15", "#33684a", 4));
const back = L(R(14, 14, 452, 532, INK, 26)) + `<g fill="none" stroke="${CREAM}" stroke-width="6">${R(38, 38, 404, 484, "none", 14).replace('fill="none"', "")}</g>` + L(D("M96 236 Q240 170 384 236 Q400 330 330 346 Q270 346 240 300 Q210 346 150 346 Q80 330 96 236Z", CREAM)) + L(E(166, 276, 34, 22, INK, 8), E(314, 276, 34, 22, INK, -8)) + S("M96 262 L30 240 M384 262 L450 240", CREAM, 10) + star(240, 120, 30, .45, GOLD) + star(240, 440, 30, .45, GOLD);
const threat = L(R(14, 14, 452, 532, CREAM, 26)) + L(E(240, 236, 176, 104, SNOW)) + S("M64 236 Q240 70 416 236 Q240 402 64 236Z", INK, 16) + L(C(240, 236, 62, RED)) + C(240, 236, 30, INK) + C(262, 214, 11, SNOW) + times(5, i => S(`M${100 + i * 70} ${[142, 104, 88, 104, 142][i]} l${(i - 2) * 9} -38`, INK, 13)) + L(R(70, 410, 340, 70, INK, 8)) + S("M110 445 H370", RED, 12);
const all = { ...Object.fromEntries(Object.entries(roles).map(([k, b]) => ["role-" + k, [480, 560, `<rect width="480" height="560" fill="${COLOR[k]}"/>` + b, .6]])), ...Object.fromEntries(gang.map((b, i) => ["gang-" + (i + 1), [360, 360, b, .7]])), ...Object.fromEntries(Object.entries(targets).map(([k, b]) => ["target-" + k, [900, 640, b, 1]])), back: [480, 560, back, .5], threat: [480, 560, threat, .5], wad: [200, 90, wad(100, 32), 1] };
if (!only) writeFileSync("apps/web/src/bw/colors.ts", `/** 由 scripts/bw-art/render.mjs 生成，不要手改 */\nimport type { Role } from "../../../../packages/millions/src/data.ts";\nexport const COLOR: Record<Role, string> = ${JSON.stringify(COLOR)};\nexport const BG: Record<string, string> = ${JSON.stringify(BG)};\n`);
const b = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {}), p = await b.newPage();
for (const [name, [w, h, body, k]] of Object.entries(all)) {
  if (only && !only.some(x => name.startsWith(x))) continue;
  const url = await p.evaluate(async ([s, W, H]) => { const i = new Image(); i.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(s); await i.decode(); const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(i, 0, 0, W, H); return c.toDataURL("image/webp", .86); }, [svg(w, h, body), Math.round(w * k), Math.round(h * k)]);
  writeFileSync(`${out}/${name}.webp`, Buffer.from(url.split(",")[1], "base64"));
}
await b.close();
