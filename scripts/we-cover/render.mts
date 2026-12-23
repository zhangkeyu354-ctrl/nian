/** 狼人真言的大厅封面：站长给的画（art-originals/werewords/cover.webp）裁成两张，把标题排进左边红底。
 *  node --import tsx scripts/we-cover/render.mts （需要 PW_CHROME 指向本机浏览器），输出 /tmp/we-card.png、/tmp/we-wide.png，再压成 webp */
import { chromium } from "playwright";
import { readFileSync, writeFileSync } from "node:fs";
const CREAM = "#fae6ba", art = "data:image/webp;base64," + readFileSync("art-originals/werewords/cover.webp").toString("base64");
const css = readFileSync("apps/web/src/fonts/zcool-kuaile.css", "utf8").replace(/font-family:\s*['"]?ZCOOL KuaiLe['"]?/g, "font-family:KL")
  .replace(/url\(\/fonts\/([^)]+)\)/g, (_, f) => `url(data:font/woff2;base64,${readFileSync("apps/web/public/fonts/" + f).toString("base64")})`);
/** x 是从原画第几列开始裁；卡片左上角约 180×140 留给大厅的角标 */
const kinds = [
  { kind: "card", w: 720, h: 540, x: 300, size: 96, text: [["狼", 94, 232], ["人", 94, 325], ["真", 94, 418], ["言", 94, 511]] },
  { kind: "wide", w: 1120, h: 630, x: 0, size: 172, text: [["狼人", 208, 290], ["真言", 208, 470]] },
] as const;
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME });
for (const { kind, w, h, x, size, text } of kinds) {
  const page = await browser.newPage({ viewport: { width: w, height: h } }), k = h / 1080;
  await page.setContent(`<style>${css}body{margin:0}svg{display:block}</style><svg width="${w}" height="${h}" font-family="KL" font-size="${size}" text-anchor="middle" fill="${CREAM}"><image href="${art}" x="${-x * k}" width="${1920 * k}" height="${h}"/>${text.map(([t, tx, ty]) => `<text x="${tx}" y="${ty}">${t}</text>`).join("")}</svg>`);
  await page.evaluate(() => document.fonts.load("50px KL", "狼人真言")); await page.evaluate(() => document.fonts.ready);
  writeFileSync(`/tmp/we-${kind}.png`, await page.screenshot());
}
await browser.close();
