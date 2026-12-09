// 传情画意词库界面：手机竖屏出题页显示 3 个候选词，点一下填入、换一组、提交后进入作画。
// 用法：DP_URL=http://127.0.0.1:3612 npx tsx scripts/verify-tp-words.ts
import { io, type Socket } from "socket.io-client";
import { chromium } from "playwright";
import { strict as assert } from "node:assert";
import { gameScope } from "../packages/drawing-party/src/index.ts";
const URL = process.env.DP_URL ?? "http://127.0.0.1:3612",
  N = 3,
  OUT = "docs/drawing-party/words-screens/";
const req0 = (s: Socket, e: string, p: any) =>
  new Promise<any>((res, rej) => s.timeout(8000).emit(e, p, (err: any, r: any) => (err || !r?.ok ? rej(err ?? Error(r?.error)) : res(r))));
const req = async (s: Socket, e: string, p: any) => (await new Promise((r) => setTimeout(r, 60)), req0(s, e, p));
const ss = await Promise.all(
  Array.from({ length: N }, () => new Promise<Socket>((r) => { const s = io(URL, { transports: ["websocket"], forceNew: true }); s.once("connect", () => r(s)); })),
);
const { code } = await req(ss[0], "dp:create", { mode: "tp", count: N });
const seats: any[] = [];
for (const s of ss) { await req(s, "dp:join", { code }); seats.push(await req(s, "dp:claim", { code, name: "词" + seats.length })); }
let op = 0;
const view = async (i: number) => (await req(ss[i], "dp:join", { code, token: seats[i].token })).snapshot.view;
const act = async (i: number, a: any) => { const v = await view(i); return req(ss[i], "dp:action", { code, token: seats[i].token, scope: v ? gameScope(v) : "lobby", op: "w" + ++op, action: a }); };
for (let i = 0; i < N; i++) await act(i, { type: "READY" });
await act(0, { type: "START" });
const browser = await chromium.launch();
for (const [w, h, tag] of [[390, 844, "390x844"], [360, 640, "360x640"], [844, 390, "844x390"]] as const) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.addInitScript(([c, t]: string[]) => localStorage.setItem("dp-token-" + c, t), [code, seats[2].token]);
  await page.goto(URL + "/?game=tp&room=" + code);
  if (tag === "390x844") {
    await page.waitForSelector(".tp-theme-grid");
    await page.waitForTimeout(900);
    await page.screenshot({ path: OUT + "theme-grid-" + tag + ".png" });
    await page.getByRole("button", { name: /经典/ }).click();
    for (let i = 0; i < 2; i++) await act(i, { type: "THEME_VOTE", theme: 7 });
  }
  await page.waitForSelector(".tp-word-chip", { timeout: 15000 });
  await page.waitForTimeout(700);
  const chips = await page.locator(".tp-word-chip").allTextContents();
  assert.equal(chips.length, 3);
  if (tag === "390x844") {
    await page.screenshot({ path: OUT + "prompt-offers-" + tag + ".png" });
    await page.getByRole("button", { name: /换一组/ }).click();
    await page.waitForFunction((old) => document.querySelector(".tp-word-chip")?.textContent !== old, chips[0]);
    const again = await page.locator(".tp-word-chip").allTextContents();
    assert.notDeepEqual(again, chips);
    await page.locator(".tp-word-chip").nth(1).click();
    assert.equal(await page.locator("textarea").inputValue(), again[1]);
    await page.screenshot({ path: OUT + "prompt-picked-" + tag + ".png" });
  } else await page.screenshot({ path: OUT + "prompt-offers-" + tag + ".png" });
  await page.close();
}
// 最后在竖屏上提交候选词，确认进入下一步
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await page.addInitScript(([c, t]: string[]) => localStorage.setItem("dp-token-" + c, t), [code, seats[2].token]);
await page.goto(URL + "/?game=tp&room=" + code);
await page.waitForSelector(".tp-word-chip");
const pick = (await page.locator(".tp-word-chip").first().textContent())!;
await page.locator(".tp-word-chip").first().click();
await page.getByRole("button", { name: /写好了/ }).click();
for (let i = 0; i < 2; i++) await act(i, { type: "TEXT", text: "自己写的" + i });
await page.waitForSelector(".dp-board", { timeout: 15000 });
const mine = (await view(2)) as any;
assert.equal(mine.phase, "TASK");
await page.screenshot({ path: OUT + "after-submit-390x844.png" });
await browser.close();
ss.forEach((s) => s.disconnect());
console.log("PASS 词库候选、换一组、点选填入、提交：", pick);
process.exit(0);
