// 十种钞票的雕版图案：npx tsx scripts/lv-stage/bills.ts 数字字体.woff2 输出目录。花纹是一圈圈玫瑰线，再交给 bills.py 变成有弧度的纸
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
const [, , font, out] = process.argv, W = 720, H = 372, f = readFileSync(font).toString("base64");
const INK = ["#3d6b57", "#2f6a63", "#1f6a6b", "#2b6480", "#33568a", "#5a4a8c", "#7a3f80", "#94355f", "#a62f38", "#8a5a12"], PAPER = ["#dfe8cf", "#d8e6cf", "#cfe4d8", "#cfe0e2", "#d3dcea", "#dcd8ea", "#e6d5e4", "#efd6d8", "#f2d5c6", "#f4dd98"];
const rose = (cx: number, cy: number, R: number, r: number, n: number, k: number, turn = 0) => { let d = ""; for (let i = 0; i <= 720; i++) { const a = i / 720 * Math.PI * 2, q = R + r * Math.cos(a * n + turn) * (1 + .35 * Math.cos(a * k)); d += `${i ? "L" : "M"}${(cx + Math.cos(a) * q).toFixed(1)} ${(cy + Math.sin(a) * q * .98).toFixed(1)}`; } return d; };
const wave = (y: number, amp: number, len: number, ph: number) => { let d = ""; for (let x = 26; x <= W - 26; x += 4) d += `${x > 26 ? "L" : "M"}${x} ${(y + Math.sin(x / len + ph) * amp + Math.sin(x / len * 2.3 + ph * 2) * amp * .4).toFixed(1)}`; return d; };
function note(v: number) {
  const c = INK[(v || 5) - 1], p = v ? PAPER[v - 1] : "#f3ead2", big = v ? String(v) : "?", hue = (i: number) => v ? c : ["#c2323b", "#d9782a", "#c9a11e", "#2f8a5a", "#2b6fa3", "#7b4696"][i % 6];
  const star = (x: number, y: number, r: number) => `<path fill="${c}" d="M${Array.from({ length: 10 }, (_, i) => { const q = i % 2 ? r * .42 : r, a = -Math.PI / 2 + i * Math.PI / 5; return `${x + Math.cos(a) * q} ${y + Math.sin(a) * q}`; }).join("L")}z"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="${p}"/>
  <g fill="none" stroke-width="1.5" opacity=".5">${Array.from({ length: 30 }, (_, i) => `<path stroke="${hue(i >> 2)}" d="${wave(34 + i * 10.600, 7, 34, i * .32)}"/>`).join("")}</g>
  <rect x="12" y="12" width="${W - 24}" height="${H - 24}" rx="9" fill="none" stroke="${c}" stroke-width="7"/><rect x="25" y="25" width="${W - 50}" height="${H - 50}" rx="4" fill="none" stroke="${c}" stroke-width="2.5"/>
  ${[[92, 92], [W - 92, 92], [92, H - 92], [W - 92, H - 92]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="56" fill="${p}"/><g fill="none" stroke="${c}" stroke-width="1.8">${[0, 1, 2, 3].map(i => `<path d="${rose(x, y, 38, 15, 12, 3, i * Math.PI / 2)}"/>`).join("")}</g><circle cx="${x}" cy="${y}" r="29" fill="${c}"/><text x="${x}" y="${y + 15}" text-anchor="middle" font-family="N" font-size="${v === 10 ? 38 : 44}" fill="${p}">${big}</text>`).join("")}
  <ellipse cx="360" cy="186" rx="176" ry="150" fill="${p}"/><g fill="none" stroke-width="2">${Array.from({ length: 9 }, (_, i) => `<path stroke="${hue(i)}" d="${rose(360, 186, 146, 16, 24, 6, i * Math.PI / 4.500)}" transform="translate(360 186) scale(1.200 1) translate(-360 -186)"/>`).join("")}</g>
  <ellipse cx="360" cy="186" rx="150" ry="134" fill="${p}" stroke="${c}" stroke-width="5"/><text x="360" y="${v ? 290 : 286}" text-anchor="middle" font-family="N" font-size="${v === 10 ? 250 : 296}" fill="${c}" letter-spacing="${v === 10 ? -14 : 0}">${big}</text>
  ${star(190, 186, 17)}${star(530, 186, 17)}<path d="M118 178v16M602 178v16" stroke="${c}" stroke-width="5"/></svg>`;
}
const b = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {}), p = await b.newPage({ viewport: { width: W, height: H } });
for (let v = 0; v <= 10; v++) { await p.setContent(`<style>@font-face{font-family:N;src:url(data:font/woff2;base64,${f})}body{margin:0}svg{display:block}</style>${note(v)}`); await p.evaluate(() => document.fonts.load("20px N").then(() => 0)); await p.screenshot({ path: `${out}/note-${v}.png` }); }
await b.close();
