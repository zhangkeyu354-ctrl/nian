/**
 * 巨嘴鸟 2 人浏览器联机测试：两部手机（390×844）建房、加入、开局，全部用界面点击打完一整局，
 * 包括拿列、巨嘴鸟（赠送/抢夺/翻面）、万能牌、结算、再来一局。截图写到 docs/tucano/screens/。
 * 用法：先 `npm run build`，再 TC_ALLOW_FIXED_SEED=1 PORT=3311 启动服务器，然后 BASE=http://localhost:3311 npx tsx scripts/verify-tc-browsers.ts
 */
import { chromium, type Page } from "playwright";
import { mkdirSync } from "node:fs";
import { KIND_OF } from "../packages/tucano/src/index.ts";

const BASE = process.env.BASE ?? "http://localhost:3311";
const OUT = process.env.OUT ?? "docs/tucano/screens";
mkdirSync(OUT, { recursive: true });
const shots = new Set<string>();
async function shot(p: Page, name: string) {
  if (shots.has(name)) return;
  shots.add(name);
  await p.waitForTimeout(700);
  await p.screenshot({ path: `${OUT}/${name}.png` });
}
const view = (p: Page) => p.evaluate(() => JSON.parse((window as any).render_game_to_text() ?? "null")?.view ?? null);

const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
const ctx = () => browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const a = await (await ctx()).newPage();
const b = await (await ctx()).newPage();
const errors: string[] = [];
for (const p of [a, b]) p.on("pageerror", (e) => errors.push(e.message));

await a.goto(BASE + "/?game=tc");
await a.getByTestId("tc-name").fill("小橙");
await a.getByTestId("tc-create").click();
await a.getByTestId("tc-room-code").waitFor();
const code = (await a.getByTestId("tc-room-code").textContent())!.trim();
await a.getByTestId("tc-count-2").click();
await b.goto(BASE + "/?game=tc&room=" + code);
await b.getByTestId("tc-name").fill("小蓝");
await b.getByTestId("tc-claim").click();
await b.getByTestId("tc-ready").click();
await a.getByTestId("tc-ready").click();
await shot(a, "01-lobby");
await a.getByTestId("tc-start").click();
for (const p of [a, b]) {
  await p.getByTestId("tc-tutorial").waitFor();
  if (p === a) await shot(a, "02-tutorial");
  for (let i = 0; i < 5; i++) await p.getByTestId("tc-tut-next").click();
}
await a.getByTestId("tc-table").waitFor();
await shot(a, "03-start");

let steps = 0;
let sawToucan = 0;
while (steps++ < 400) {
  const v = await view(a);
  if (!v) throw Error("no view");
  if (v.phase === "FINISHED") break;
  const page = v.turn === 0 ? a : b;
  const pv = await view(page);
  if (pv.phase === "PLAY" && pv.turn === pv.me) {
    const cols = pv.columns.map((c: number[], i: number) => [c.length, i]).filter((x: number[]) => x[0] > 0);
    const col = cols[Math.floor(Math.random() * cols.length)][1];
    await page.getByTestId(`tc-col-${col}`).click();
    if (pv.takes === 4 && page === a) await shot(a, "04-column-chosen");
    try {
      await page.getByTestId("tc-take").click({ timeout: 8000 });
    } catch (e) {
      await page.screenshot({ path: `${OUT}/fail.png` });
      console.log("FAIL VIEW", JSON.stringify(await view(page)).slice(0, 600));
      throw e;
    }
  } else if (pv.phase === "TOUCAN" && pv.turn === pv.me) {
    sawToucan++;
    const card = pv.pending[0];
    if (pv.pending.length > 1) await page.getByTestId(`tc-toucan-${card}`).click();
    const kk = KIND_OF[card];
    const other = 1 - pv.me;
    if (kk === 15 && pv.players[pv.me].up.length) {
      await page.locator(`.tc-mine .tc-group.can button`).first().click();
      await shot(page, "05-gift-pick");
    } else if (kk === 16 && pv.players[other].up.length) {
      await page.locator(`.tc-opp .tc-group.can button`).first().click();
      await shot(page, "06-steal-pick");
    } else if (kk === 14) await shot(page, "07-flip");
    await page.getByTestId("tc-resolve").click();
  } else if (pv.phase === "JOKER") {
    const jp = pv.jokerSeat === 0 ? a : b;
    await jp.getByTestId("tc-joker").waitFor();
    await shot(jp, "08-joker");
    await jp.locator(".tc-joker-opt:not(:disabled)").first().click();
    await jp.getByTestId("tc-joker-ok").click();
  }
  await page.waitForTimeout(250);
  if (steps === 30) await shot(a, "09-midgame");
  if (steps === 30) await shot(b, "09-midgame-b");
}
const fin = await view(a);
if (fin.phase !== "FINISHED") throw Error("没有打完：" + fin.phase);
if (fin.takes !== 24) throw Error("拿牌次数不是 24：" + fin.takes);
await a.getByTestId("tc-results").waitFor();
await a.waitForTimeout(5000);
await shot(a, "10-results");
await shot(b, "10-results-b");
const tb = await view(b);
if (JSON.stringify(tb.scores) !== JSON.stringify(fin.scores)) throw Error("两端分数不一致");
await a.getByTestId("tc-rematch").click();
await a.getByTestId("tc-start").waitFor();
await shot(a, "11-rematch-lobby");
console.log(JSON.stringify({ ok: errors.length === 0, errors, sawToucan, scores: fin.scores.map((s: any) => s.total) }));
await browser.close();
if (errors.length) process.exit(1);
