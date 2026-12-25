// 大厅封面：三个蒙面小偷各举一张牌挡住半张脸，牌上是「纸」「牌」「帮」，眼睛互相瞟。谁也不能说，只能看。
// 五个平涂颜色加墨线，没有渐变和光。用法：COVER_FONT=思源宋体900.woff2 PW_CHROME=… npx tsx scripts/the-gang-art/cover.mts 输出目录
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
const out = process.argv[2], font = readFileSync(process.env.COVER_FONT!).toString("base64");
const INK = "#1b2230", CREAM = "#fbf0d9", RED = "#cf3b27", TEAL = "#1f6f6c", GOLD = "#e9aa35", DEEP = "#d8932a";
const P = (f: string, d: string, w = 6) => `<path d="${d}" fill="${f}" stroke="${INK}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`, F = (f: string, d: string) => `<path d="${d}" fill="${f}"/>`, L = (d: string, w = 5, c = INK) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const SUIT = {
  s: "M0-50C10-28 44-12 44 14 44 32 30 40 18 38 12 37 7 33 5 29 6 40 11 47 18 50H-18C-11 47-6 40-5 29-7 33-12 37-18 38-30 40-44 32-44 14-44-12-10-28 0-50Z",
  h: "M0 48C-10 26-46 8-46-18-46-34-34-44-22-44-11-44-3-37 0-27 3-37 11-44 22-44 34-44 46-34 46-18 46 8 10 26 0 48Z",
  c: "M0-48A21 21 0 0 1 17-14 21 21 0 1 1 7 20C8 36 12 45 20 49H-20C-12 45-8 36-7 20A21 21 0 1 1-17-14 21 21 0 0 1 0-48Z",
};
const pip = (k: keyof typeof SUIT, c: string, x: number, y: number, s: number, r = 0) => `<path d="${SUIT[k]}" fill="${c}" transform="translate(${x} ${y}) rotate(${r}) scale(${s})"/>`;
/** 蒙面加眼睛。look 是眼珠往哪边瞟 */
const eyes = (look: number) => `${F(INK, "M-80-20C-58-34-26-30 0-14 26-30 58-34 80-20 84 6 66 34 38 34 20 34 8 22 0 12-8 22-20 34-38 34-66 34-84 6-80-20Z")}
  ${[-1, 1].map(s => `<g transform="translate(${s * 38} 3)"><path d="M-24-3C-12-10 12-10 24-3 15 18-15 18-24-3Z" fill="${CREAM}"/><path d="M${look * 11 - 10}-7H${look * 11 + 10}C${look * 11 + 14} 14 ${look * 11 - 14} 14 ${look * 11 - 10}-7Z" fill="${INK}"/></g>`).join("")}`;
const nose = (c: string) => P(c, "M-9 22C-22 40-22 56-6 58 4 60 18 58 20 48 21 40 12 34 9 22", 5);
const glove = (side: 1 | -1, c: string, y: number) => `<g transform="scale(${side} 1)">${[0, 1, 2, 3].map(i => `<rect x="${80 + [3, 0, 2, 8][i]}" y="${y + i * 23}" width="${36 - [3, 0, 2, 8][i]}" height="23" rx="11.500" fill="${c}" stroke="${INK}" stroke-width="5"/>`).join("")}</g>`;
const card = (ch: string, k: keyof typeof SUIT, c: string) => `<rect x="-101" y="-143" width="202" height="286" rx="17" fill="${INK}" transform="translate(7 8)"/><rect x="-101" y="-143" width="202" height="286" rx="17" fill="${CREAM}" stroke="${INK}" stroke-width="6"/>
  ${pip(k, c, -72, -110, .4)}${pip(k, c, 72, 110, .4, 180)}<text x="0" y="58" text-anchor="middle" font-family="T" font-size="162" fill="${c}">${ch}</text>`;
/** 肩膀和手臂，在牌后面 */
const body = (f: string) => P(f, "M-54-190C-60-150-128-140-146-96L-160 200H160L146-96C128-140 60-150 54-190Z");
const head = (skin: string) => P(skin, "M-74-60C-78 40-60 110 0 118 60 110 78 40 74-60Z");
const jack = `${body(`url(#stripe)`)}<g transform="translate(0 -192)">${P("#8d5637", "M-78-6C-98-14-100 34-76 30ZM78-6C98-14 100 34 76 30Z", 5)}${head("#8d5637")}${eyes(1)}${nose("#8d5637")}
  ${P(TEAL, "M-84-34C-92-128 92-128 84-34 40-50-40-50-84-34Z")}${L("M-44-88C-50-80-54-72-56-64M-14-94C-17-86-18-78-19-70M18-94C21-86 21-78 21-70M46-88C52-80 56-72 58-64", 4, "#174f4e")}${P(CREAM, "M-90-28C-40-48 40-48 90-28L87-58C40-78-40-78-87-58Z")}${L("M-62-62V-40M-32-69V-48M0-71V-50M32-69V-48M62-62V-40", 4)}</g>`;
const king = `${body(INK)}${F(RED, "M-60-180-24-140 0-170 24-140 60-180 80-60H-80Z")}<g transform="translate(0 -198)">${P("#f0c696", "M-78-6C-98-14-100 34-76 30ZM78-6C98-14 100 34 76 30Z", 5)}${head("#f0c696")}${F(INK, "M-74-50C-80 10-78 40-68 66L-58 20-52-40ZM74-50C80 10 78 40 68 66L58 20 52-40Z")}${eyes(-1)}${nose("#f0c696")}
  ${P(RED, "M-82-40C-84-120-72-150-46-146-22-142-14-130 0-130 14-130 22-142 46-146 72-150 84-120 82-40Z")}${F(INK, "M-84-74C-40-88 40-88 84-74L85-38H-85Z")}${P(RED, "M-146-52C-110-20-60-52 0-52S110-20 146-52C146-24 104 0 70-14 40-26 20-28 0-28S-40-26-70-14C-104 0-146-24-146-52Z")}${L("M0-128C-2-116-2-108 0-100", 5)}</g>`;
const queen = `${body(TEAL)}<g transform="translate(0 -190)">${P(RED, "M-6-124C-90-128-112-50-104 20-100 60-112 84-122 96-84 110-50 92-44 60H44C50 92 84 110 122 96 112 84 100 60 104 20 112-50 78-128-6-124Z")}${head("#f8dcb4")}${eyes(-1)}${nose("#f8dcb4")}${F(RED, "M-84-18C-92-90-40-114 0-114 60-112 92-70 84-14 66-32 48-50 22-62 8-44-44-34-84-18Z")}${L("M-82-16C-44-32 8-44 22-62 48-50 66-32 82-14", 6)}${L("M22-64C16-84 2-98-18-104M-66-46C-46-58-24-64-6-72M50-62C62-54 70-46 76-34", 4, "#a32a1c")}
  ${P(GOLD, "M-88 44a11 11 0 1 0 .1 0ZM88 44a11 11 0 1 0 .1 0Z", 4)}</g>`;
/** 背后一扇金库圆门，只用一种深一点的底色 */
const vault = (x: number, y: number, r: number) => `<g transform="translate(${x} ${y})"><circle r="${r}" fill="${DEEP}"/><circle r="${r * .84}" fill="${GOLD}"/><circle r="${r * .79}" fill="none" stroke="${DEEP}" stroke-width="7"/>${Array.from({ length: 20 }, (_, i) => { const a = Math.PI * i / 10 + .16; return `<circle cx="${(Math.cos(a) * r * .92).toFixed(1)}" cy="${(Math.sin(a) * r * .92).toFixed(1)}" r="${r * .024}" fill="${GOLD}"/>`; }).join("")}${Array.from({ length: 5 }, (_, i) => `<path d="M0 0V${-r * .66}" stroke="${DEEP}" stroke-width="${r * .06}" transform="rotate(${i * 72 + 36})"/>`).join("")}<circle r="${r * .5}" fill="none" stroke="${DEEP}" stroke-width="${r * .06}"/></g>`;
const defs = `<defs><style>@font-face{font-family:T;src:url(data:font/woff2;base64,${font})}</style><pattern id="stripe" width="40" height="44" patternUnits="userSpaceOnUse"><rect width="40" height="44" fill="${CREAM}"/><rect width="40" height="22" fill="${INK}"/></pattern></defs>`;
const crew = (x: number, y: number, r: number, who: string, ch: string, k: keyof typeof SUIT, c: string, g: string, up = 0) => [`<g transform="translate(${x} ${y - up})">${who}</g>`, `<g transform="translate(${x} ${y}) rotate(${r})">${card(ch, k, c)}${glove(-1, g, 36)}${glove(1, g, 36)}</g>`];
const scene = (w: number, h: number, at: [number, number, number], y: number, s: number) => {
  const [a, b, c] = at, A = crew(0, 0, -4, jack, "纸", "s", INK, CREAM), B = crew(0, 0, 1.500, king, "牌", "h", RED, GOLD, 6), C = crew(0, 0, 4.500, queen, "帮", "c", TEAL, RED), put = (x: number, dy: number, g: string) => `<g transform="translate(${x} ${y + dy}) scale(${s})">${g}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${defs}<rect width="${w}" height="${h}" fill="${GOLD}"/>${vault(w / 2, h * .47, h * .72)}${put(a, 8, A[0])}${put(c, 8, C[0])}${put(b, 0, B[0])}${put(a, 8, A[1])}${put(c, 8, C[1])}${put(b, 0, B[1])}</svg>`;
};
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {}), page = await browser.newPage({ deviceScaleFactor: 2 });
for (const [n, w, h, svg] of [["tg-card", 720, 540, scene(720, 540, [131, 360, 589], 366, .98)], ["tg-wide", 1120, 630, scene(1120, 630, [270, 560, 850], 424, 1.170)]] as const) { await page.setViewportSize({ width: w, height: h }); await page.setContent(`<body style="margin:0">${svg}`); await page.evaluate(() => document.fonts.load("20px T", "纸牌帮")); await page.waitForTimeout(200); await page.screenshot({ path: `${out}/${n}.png` }); }
await browser.close();
