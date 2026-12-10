/**
 * 牛头王大厅封面（原创）：生成 SVG 原稿到 art-originals/six-nimmt/，
 * 再用浏览器画布转成 apps/web/public/assets/hall/nm-card.webp（720×540）和 nm-wide.webp（1120×630）。
 * 用法：npx tsx scripts/make-nm-cover.mts
 */
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const heads = (n: number) => (n === 55 ? 7 : n % 11 === 0 ? 5 : n % 10 === 0 ? 3 : n % 5 === 0 ? 2 : 1);
const face: Record<number, string> = { 1: "#fff8ea", 2: "#d9efff", 3: "#ffe6a3", 5: "#ffcdc2", 7: "#e3d1ff" };

function card(n: number, x: number, y: number, rot: number, s = 1) {
  const h = heads(n);
  const dots = Array.from({ length: h }, (_, i) => {
    const cx = 30 - (h - 1) * 4.2 + i * 8.4;
    return `<g transform="translate(${cx} 13)"><path d="M-4.4 -2.6c-1.2-2 -.4-3.6 .8-4M4.4 -2.6c1.2-2 .4-3.6 -.8-4" stroke="#7b4a2a" stroke-width="1.4" fill="none" stroke-linecap="round"/><ellipse rx="3.4" ry="3.8" fill="#7b4a2a"/></g>`;
  }).join("");
  return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})">
    <rect x="3" y="5" width="60" height="80" rx="9" fill="#0003"/>
    <rect width="60" height="80" rx="9" fill="${face[h]}" stroke="#5a3a24" stroke-width="3"/>
    ${dots}
    <text x="30" y="60" text-anchor="middle" font-size="30" font-weight="900" fill="#3a2516" font-family="Arial Black, Arial, sans-serif">${n}</text>
  </g>`;
}

function bull(x: number, y: number, s: number) {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <ellipse cx="50" cy="150" rx="70" ry="12" fill="#0002"/>
    <path d="M-8 26c-22-10-26-40-8-56M108 26c22-10 26-40 8-56" fill="none" stroke="#fff3dc" stroke-width="14" stroke-linecap="round"/>
    <path d="M-20 54q-14 6-8 18q12 4 24-8zM120 54q14 6 8 18q-12 4-24-8z" fill="#8c5532"/>
    <path d="M0 36c0-28 24-44 50-44s50 16 50 44l-6 62c-3 26-21 42-44 42s-41-16-44-42z" fill="#8c5532"/>
    <path d="M30 6q20-14 40 0q-20 8-40 0z" fill="#6b3d20"/>
    <ellipse cx="50" cy="104" rx="32" ry="24" fill="#f6dcc0"/>
    <ellipse cx="39" cy="102" rx="5" ry="6" fill="#3a2a22"/><ellipse cx="61" cy="102" rx="5" ry="6" fill="#3a2a22"/>
    <path d="M38 124q12 12 24 0" fill="none" stroke="#d6a640" stroke-width="5" stroke-linecap="round"/>
    <circle cx="30" cy="54" r="11" fill="#fff"/><circle cx="33" cy="57" r="5.5" fill="#2b1d16"/><circle cx="35" cy="54" r="1.8" fill="#fff"/>
    <circle cx="70" cy="54" r="11" fill="#fff"/><circle cx="67" cy="57" r="5.5" fill="#2b1d16"/><circle cx="69" cy="54" r="1.8" fill="#fff"/>
    <path d="M18 38l18 6M82 38l-18 6" stroke="#4a2a16" stroke-width="4" stroke-linecap="round"/>
  </g>`;
}

function cover(w: number, h: number) {
  const wide = w / h > 1.5;
  const rows = [[7, 12, 33, 38], [41, 45, 46], [55, 60, 62, 64, 66], [88, 91]];
  const ox = wide ? 60 : 34, oy = wide ? 70 : 64, dx = 70, dy = wide ? 100 : 92;
  const cards = rows.map((r, j) => r.map((n, i) => card(n, ox + i * dx + j * 10, oy + j * dy, (i - 1.5) * 2.5)).join("")).join("");
  const bx = wide ? 690 : 450, by = wide ? 170 : 150, bs = wide ? 2.4 : 1.9;
  const tx = wide ? 60 : 40, ty = wide ? 580 : 500;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd25e"/><stop offset="1" stop-color="#ec7f34"/></linearGradient>
    <radialGradient id="glow" cx=".7" cy=".35" r=".6"><stop offset="0" stop-color="#fff6" /><stop offset="1" stop-color="#fff0"/></radialGradient>
  </defs>
  <rect width="${w}" height="${h}" fill="url(#bg)"/>
  <rect width="${w}" height="${h}" fill="url(#glow)"/>
  ${Array.from({ length: 4 }, (_, j) => `<rect x="${ox - 18 + j * 10}" y="${oy - 10 + j * dy}" width="${wide ? 440 : 400}" height="100" rx="16" fill="#4a7d4c" opacity=".25"/>`).join("")}
  ${cards}
  ${bull(bx, by, bs)}
  <text x="${tx}" y="${ty}" font-size="${wide ? 92 : 78}" font-weight="900" fill="#3a2010" font-family="Microsoft YaHei, PingFang SC, sans-serif" letter-spacing="6">牛头王</text>
  <text x="${tx + (wide ? 330 : 300)}" y="${ty + (wide ? -10 : -8)}" font-size="${wide ? 34 : 30}" font-weight="800" fill="#5a3214" font-family="Arial Black, Arial, sans-serif">6 nimmt!</text>
</svg>`;
}

const outDir = "art-originals/six-nimmt";
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
try {
  for (const [kind, w, h] of [["card", 720, 540], ["wide", 1120, 630]] as const) {
    const svg = cover(w, h);
    writeFileSync(`${outDir}/nm-${kind}.svg`, svg);
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    const data = await page.evaluate(async ({ svg, w, h }) => {
      const img = new Image();
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
      await img.decode();
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      c.getContext("2d")!.drawImage(img, 0, 0);
      return c.toDataURL("image/webp", 0.86);
    }, { svg, w, h });
    writeFileSync(`apps/web/public/assets/hall/nm-${kind}.webp`, Buffer.from(data.split(",")[1], "base64"));
    await page.close();
    console.log("ok", kind);
  }
} finally {
  await browser.close();
}
