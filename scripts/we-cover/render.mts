/** 狼人真言的大厅封面：站长给的画（art-originals/werewords/cover.webp）裁成两张，把标题排进左边红底。
 *  node --import tsx scripts/we-cover/render.mts （需要 PW_CHROME 指向本机浏览器），输出 /tmp/we-card.png、/tmp/we-wide.png，再压成 webp */
import { chromium } from "playwright";
import { readFileSync, writeFileSync } from "node:fs";
const CREAM = "#fae6ba", art = "data:image/webp;base64," + readFileSync("art-originals/werewords/cover.webp").toString("base64");
/** 标题用 Reggae One（OFL 1.1）的字形：笔画是尖角，和狼牙一路。取成路径，不用带字体文件；每个字以自己的中心为原点，1000 为一个字高 */
const glyphs = {
  狼: "M-400 334V318L-246 278L-242 56L-438 224L-444 210L-310 -78L-242 24L-240 -12L-312 -194L-440 -106L-444 -122L-340 -264L-404 -428L-392 -440L-302 -318L-218 -430L-104 -336L-244 -240L-84 -22L-160 438ZM116 52 72 68 72 272 228 266 232 278 -94 440 -116 282 -42 278 -84 -390H76V-328L120 -336L98 -440H258L240 -360L400 -392L362 80H310L434 156L304 178L444 284L338 420ZM248 -266 76 -308 74 -230 248 -170ZM248 -146 74 -124V-56L248 -18ZM288 80H250V8L132 48L278 158Z",
  人: "M-46 -82 -406 442 -416 434 -38 -442 158 -380 -32 -102 416 270 292 440Z",
  真: "M172 160 171 100 -310 148 -352 -262H-191V-229L13 -255H-68L-75 -312L-439 -286V-414L-86 -394L-94 -452H66L59 -386L439 -364V-350L51 -322L44 -259L323 -294L285 160ZM169 -187 -192 -207V-171L169 -131ZM170 -112 -193 -98 -194 -58 170 -30ZM171 -10 -195 16V45L171 79ZM-428 277V150L414 204V217ZM29 259 37 251 407 307 311 452ZM-425 446 -431 432 -157 261 15 361Z",
  言: "M-319 -322V-442L287 -398V-386ZM-438 -164V-294L438 -258V-244ZM-291 -28V-142L305 -124V-110ZM-313 118V4L281 24V36ZM182 442 181 358 -201 400 -202 442H-314L-354 156H-194L-195 192L328 100L294 442ZM179 234 -196 210 -198 282 180 336Z",
};
/** x 是从原画第几列开始裁；卡片左上角约 180×140 留给大厅的角标 */
const kinds = [
  { kind: "card", w: 720, h: 540, x: 300, size: 96, text: [["狼", 97, 189], ["人", 97, 284], ["真", 97, 380], ["言", 97, 476]] },
  { kind: "wide", w: 1120, h: 630, x: 0, size: 188, text: [["狼", 118, 226], ["人", 294, 226], ["真", 118, 404], ["言", 294, 404]] },
] as const;
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME });
for (const { kind, w, h, x, size, text } of kinds) {
  const page = await browser.newPage({ viewport: { width: w, height: h } }), k = h / 1080;
  await page.setContent(`<style>body{margin:0}svg{display:block}</style><svg width="${w}" height="${h}" fill="${CREAM}"><image href="${art}" x="${-x * k}" width="${1920 * k}" height="${h}"/>${text.map(([t, tx, ty]) => `<path transform="translate(${tx} ${ty}) scale(${size / 1000})" d="${glyphs[t]}" stroke="${CREAM}" stroke-width="16" stroke-linejoin="miter"/>`).join("")}</svg>`);
  await page.waitForFunction(() => document.querySelector("image")!.getBBox().width > 0);
  writeFileSync(`/tmp/we-${kind}.png`, await page.screenshot());
}
await browser.close();
