/** 画狼人真言的大厅封面：node --import tsx scripts/we-cover/render.mts （需要 PW_CHROME 指向本机浏览器） */
import { chromium } from "playwright";
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
const INK = "#1d2446", CREAM = "#f7e6c0", RED = "#d5523a", GOLD = "#e9aa3f", GREEN = "#3c7a63", FUR = "#7b84a6", FUR2 = "#525b82";
const wolf = `
<path d="M-190 330c0-120 60-190 190-190s190 70 190 190Z" fill="${INK}"/>
<path d="M-62 150 0 236l62-86-62-22Z" fill="${CREAM}"/><path d="M-30 176 0 196l30-20v36L0 194l-30 18Z" fill="${RED}"/>
<path d="M-124-104-58-52H58l66-52c18 74 16 140-14 190L38 158h-76l-72-72c-30-50-32-116-14-190Z" fill="${FUR}"/>
<path d="m-108-70 38 34-32 34c-8-22-10-46-6-68ZM108-70 70-36l32 34c8-22 10-46 6-68Z" fill="${FUR2}"/>
<path d="M-50 56c18-18 82-18 100 0l-18 86c-18 18-46 18-64 0Z" fill="${CREAM}"/>
<path d="M-26 56h52L0 88Z" fill="${INK}"/><path d="M-34 106c20 14 48 14 68 0" stroke="${INK}" stroke-width="7" fill="none" stroke-linecap="round"/>
<path d="m22 113 7 19 9-24Z" fill="#fff"/>
<path d="m-84 6 54 20c-6 20-44 16-54-20Zm168 0-54 20c6 20 44 16 54-20Z" fill="${GOLD}"/><circle cx="-46" cy="25" r="7" fill="${INK}"/><circle cx="56" cy="22" r="7" fill="${INK}"/>
<g transform="rotate(-7 0 -60)"><path d="M-74-196H74l-8 128H-66Z" fill="${INK}"/><path d="M-69-108H69l-3 40H-66Z" fill="${RED}"/><path d="M-122-74c40-10 204-10 244 0 6 18-4 24-14 24h-216c-10 0-20-6-14-24Z" fill="${INK}"/></g>`;
const sign = (text: string, color: string, x: number, y: number, rot: number, flip = 1) => `<g transform="translate(${x} ${y}) rotate(${rot})"><path d="M-7 40h14v170H-7Z" fill="#b98a4e"/><circle r="70" fill="${CREAM}"/><circle r="59" fill="${color}"/><text y="${text.length > 1 ? 18 : 26}" font-size="${text.length > 1 ? 52 : 74}" text-anchor="middle" fill="#fff8e8">${text}</text><path d="M${-34 * flip} 126c10-16 58-16 66 2 6 16 2 34-8 40h-46c-14-8-18-28-12-42Z" fill="${FUR}"/></g>`;
const house = (x: number, y: number, k: number, roof: string) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M10 38h44v40H10Z" fill="#39437a"/><path d="M4 42 32 14l28 28Z" fill="${roof}"/><path d="M20 48h10v10H20Z" fill="${GOLD}"/><path d="M36 78V58h9v20Z" fill="#141a3a"/></g>`;
const star = (x: number, y: number) => `<path d="M${x} ${y - 9}l3 6 6 3-6 3-3 6-3-6-6-3 6-3Z" fill="${CREAM}"/>`;
function scene(w: number, h: number, wide: boolean) {
  const cx = wide ? 790 : 360, cy = wide ? 330 : 322, k = wide ? 1.08 : 0.8;
  const title = wide
    ? `<g font-size="168" fill="${CREAM}"><text x="70" y="270">狼人</text><text x="70" y="446">真言</text></g>`
    : `<text x="360" y="118" text-anchor="middle" font-size="112" letter-spacing="8" fill="${CREAM}">狼人真言</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" font-family="KL"><rect width="${w}" height="${h}" fill="#27418a"/>
  <circle cx="${cx}" cy="${cy - (wide ? 20 : 4)}" r="${wide ? 262 : 206}" fill="${GOLD}"/>
  ${(wide ? [[90, 90], [330, 70], [470, 150], [1050, 80], [490, 350]] : [[60, 190], [660, 190], [122, 260], [610, 268]]).map(([x, y]) => star(x, y)).join("")}
  <path d="M0 ${h - 130}c${w * 0.2}-70 ${w * 0.35}-60 ${w * 0.5}-10s${w * 0.3} 30 ${w * 0.5}-24V${h}H0Z" fill="#1f3069"/>
  ${wide ? house(30, 470, 1.35, RED) + house(150, 486, 1.15, GREEN) + house(270, 478, 1.25, GOLD) + house(1020, 482, 1.2, GREEN) : house(8, 400, 1.2, RED) + house(636, 404, 1.2, GREEN)}
  <path d="M0 ${h - 50}c${w * 0.3}-26 ${w * 0.6} 22 ${w} -14V${h}H0Z" fill="#141a3a"/>
  <g transform="translate(${cx} ${cy + (wide ? 40 : 38)}) scale(${k})">${sign("是", GREEN, -222, 50, -9)}${sign("不是", RED, 222, 50, 9, 1)}${wolf}</g>${title}</svg>`;
}
const css = readFileSync("apps/web/src/fonts/zcool-kuaile.css", "utf8").replace(/font-family:\s*['"]?ZCOOL KuaiLe['"]?/g, "font-family:KL")
  .replace(/url\(\/fonts\/([^)]+)\)/g, (_, f) => `url(data:font/woff2;base64,${readFileSync("apps/web/public/fonts/" + f).toString("base64")})`);
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME });
for (const [kind, w, h] of [["card", 720, 540], ["wide", 1120, 630]] as const) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.setContent(`<style>${css}body{margin:0}svg{display:block}</style>${scene(w, h, kind === "wide")}`);
  await page.evaluate(() => document.fonts.load("50px KL", "狼人真言是不")); await page.evaluate(() => document.fonts.ready);
  writeFileSync(`/tmp/we-${kind}.png`, await page.screenshot());
}
await browser.close();
