/**
 * 吹牛酒馆大厅封面（原创，老绘本套色风）：生成 SVG 原稿到 art-originals/liars-tavern/，
 * 再用浏览器画布转成 apps/web/public/assets/hall/lt-card.webp（720×540）和 lt-wide.webp（1120×630）。
 * 只用平涂色块，不描粗边、不加噪点；第二层色块错开几像素模仿套色偏移。
 * 用法：npx tsx scripts/make-lt-cover.mts
 */
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const INK = "#2a211c", PAPER = "#f3e6c9", RED = "#c2452d", OCHRE = "#d69a35", TEAL = "#3f6b67", BROWN = "#8a5631", WALL = "#33241d";
const SERIF = "KaiTi, STKaiti, 'Kaiti SC', 'Songti SC', SimSun, serif";

const goods: Record<string, string> = {
  bread: `<path d="M14 66c-4-20 12-36 36-36s40 16 36 36c-1 6-6 10-12 10H26c-6 0-11-4-12-10z" fill="${OCHRE}" transform="translate(3 3)" opacity=".5"/><path d="M14 66c-4-20 12-36 36-36s40 16 36 36c-1 6-6 10-12 10H26c-6 0-11-4-12-10z" fill="${OCHRE}"/><path d="M30 46l-6 14M46 41l-5 17M62 41l-4 17M76 46l-3 14" stroke="${BROWN}" stroke-width="5" stroke-linecap="round"/>`,
  apple: `<path d="M50 34c-10-8-34-6-34 18 0 18 14 32 26 32 4 0 6-2 8-2s4 2 8 2c12 0 26-14 26-32 0-24-24-26-34-18z" fill="${RED}"/><path d="M50 36c0-8 2-14 6-18" stroke="${INK}" stroke-width="4" stroke-linecap="round" fill="none"/><path d="M56 22c6-8 16-8 20-4-6 6-14 8-20 4z" fill="${TEAL}"/>`,
  rat: `<path d="M78 66c10 2 14 10 8 16" stroke="${BROWN}" stroke-width="4" stroke-linecap="round" fill="none"/><path d="M18 64c0-16 16-28 34-28 16 0 28 12 28 26 0 8-6 14-14 14H30c-7 0-12-5-12-12z" fill="#7d7468"/><path d="M18 64c-6-2-10-8-8-12 6 0 12 2 16 6z" fill="#7d7468"/><circle cx="34" cy="38" r="9" fill="#7d7468"/><circle cx="34" cy="38" r="5" fill="#d99a8a"/><circle cx="20" cy="56" r="2.6" fill="${INK}"/><circle cx="10" cy="54" r="2.4" fill="${RED}"/>`,
};
const tint: Record<string, string> = { bread: "#f6e3bd", apple: "#f4d6c7", rat: "#e3ddd2" };
const label: Record<string, string> = { bread: "面包", apple: "苹果", rat: "老鼠" };

function face(kind: string, x: number, y: number, rot: number, s: number) {
  return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})">
    <rect x="4" y="6" width="100" height="142" rx="10" fill="#0000004d"/>
    <rect width="100" height="142" rx="10" fill="${tint[kind]}"/>
    <text x="50" y="30" text-anchor="middle" font-size="22" font-weight="900" fill="${INK}" font-family="${SERIF}">${label[kind]}</text>
    <g transform="translate(10 42) scale(.8)">${goods[kind]}</g>
  </g>`;
}
function back(x: number, y: number, rot: number, s: number) {
  const dots = Array.from({ length: 6 }, (_, j) => Array.from({ length: 4 }, (_, i) => `<rect x="${18 + i * 20}" y="${20 + j * 20}" width="9" height="9" transform="rotate(45 ${22.5 + i * 20} ${24.5 + j * 20})" fill="${PAPER}" opacity=".35"/>`).join("")).join("");
  return `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})">
    <rect x="4" y="6" width="100" height="142" rx="10" fill="#0000004d"/>
    <rect width="100" height="142" rx="10" fill="${RED}"/>
    <rect x="8" y="8" width="84" height="126" rx="6" fill="none" stroke="${PAPER}" stroke-width="2.5" opacity=".7"/>
    ${dots}
  </g>`;
}
function cup(x: number, y: number, s: number, poison = false, empty = false) {
  const c = poison ? TEAL : OCHRE;
  if (empty) return `<g transform="translate(${x} ${y}) scale(${s})" opacity=".45"><path d="M8 8h24l-3 22c-1 5-5 8-9 8s-8-3-9-8z" fill="none" stroke="${PAPER}" stroke-width="3"/><path d="M20 38v5M13 45h14" stroke="${PAPER}" stroke-width="3" stroke-linecap="round"/></g>`;
  return `<g transform="translate(${x} ${y}) scale(${s})"><path d="M8 8h24l-3 22c-1 5-5 8-9 8s-8-3-9-8z" fill="${c}"/><path d="M9 14h22" stroke="${poison ? "#8fb5ae" : "#f3d08a"}" stroke-width="3"/><path d="M20 38v5M13 45h14" stroke="${c}" stroke-width="3.4" stroke-linecap="round"/></g>`;
}
/** 吊灯：一盏平涂油灯 + 一块姜黄光斑 */
function lamp(x: number, y: number, s: number) {
  return `<g transform="translate(${x} ${y}) scale(${s})">
    <circle cx="0" cy="96" r="120" fill="${OCHRE}" opacity=".16"/>
    <path d="M0 -40V40" stroke="${INK}" stroke-width="4"/>
    <path d="M-30 64q30-30 60 0z" fill="${INK}"/>
    <path d="M-16 64h32l-6 22h-20z" fill="#f3d08a"/>
  </g>`;
}

function cover(w: number, h: number) {
  const wide = w / h > 1.5;
  const tableY = wide ? 400 : 340;
  const cards = wide
    ? back(560, 300, -14, 1.25) + face("bread", 690, 270, 4, 1.25) + face("rat", 820, 300, 16, 1.25)
    : back(270, 250, -14, 1.15) + face("bread", 390, 226, 4, 1.15) + face("apple", 508, 252, 16, 1.15);
  const cups = Array.from({ length: 6 }, (_, i) => cup((wide ? 590 : 250) + i * (wide ? 64 : 62), tableY + (wide ? 130 : 110), wide ? 1.3 : 1.25, false, i < 2)).join("");
  const tx = wide ? 70 : 56, ty = wide ? 250 : 206;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" fill="${WALL}"/>
  ${Array.from({ length: Math.ceil(w / 90) }, (_, i) => `<rect x="${i * 90 + 44}" y="0" width="3" height="${tableY}" fill="#2a1d17"/>`).join("")}
  ${lamp(wide ? 760 : 470, 0, wide ? 1.6 : 1.4)}
  <rect y="${tableY}" width="${w}" height="${h - tableY}" fill="${TEAL}"/>
  <rect y="${tableY}" width="${w}" height="12" fill="#355b57"/>
  ${cards}
  ${cups}
  <text x="${tx + 4}" y="${ty + 5}" font-size="${wide ? 112 : 96}" font-weight="900" fill="${RED}" font-family="${SERIF}" letter-spacing="4">吹牛</text>
  <text x="${tx}" y="${ty}" font-size="${wide ? 112 : 96}" font-weight="900" fill="${PAPER}" font-family="${SERIF}" letter-spacing="4">吹牛</text>
  <text x="${tx + 4}" y="${ty + (wide ? 125 : 105)}" font-size="${wide ? 112 : 96}" font-weight="900" fill="${RED}" font-family="${SERIF}" letter-spacing="4">酒馆</text>
  <text x="${tx}" y="${ty + (wide ? 120 : 100)}" font-size="${wide ? 112 : 96}" font-weight="900" fill="${PAPER}" font-family="${SERIF}" letter-spacing="4">酒馆</text>
</svg>`;
}

const outDir = "art-originals/liars-tavern";
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
try {
  for (const [kind, w, h] of [["card", 720, 540], ["wide", 1120, 630]] as const) {
    const svg = cover(w, h);
    writeFileSync(`${outDir}/lt-${kind}.svg`, svg);
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    await page.setContent(`<body style="margin:0">${svg}</body>`);
    const data = await page.evaluate(async ({ svg, w, h }) => {
      await document.fonts.ready;
      const img = new Image();
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
      await img.decode();
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      c.getContext("2d")!.drawImage(img, 0, 0);
      return c.toDataURL("image/webp", 0.86);
    }, { svg, w, h });
    writeFileSync(`apps/web/public/assets/hall/lt-${kind}.webp`, Buffer.from(data.split(",")[1], "base64"));
    await page.screenshot({ path: `${outDir}/lt-${kind}-preview.png` });
    await page.close();
    console.log("ok", kind);
  }
} finally {
  await browser.close();
}
