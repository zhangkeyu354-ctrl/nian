/** 《谁是卧底》手机竖屏 390×844 截图：普通房 4 人「恋爱」、派对房 5 人白板「网络热梗」，房主与玩家分开存。只连本地测试服务器。
 *  UC_SHOT_PLAYERS=12 UC_SHOT_ONLY=ordinary 可拍 12 人密集座位。
 *  用法：先 npm run build 并起本地服务器，再 UC_TEST_URL=http://127.0.0.1:3418 UC_SHOT_DIR=输出目录 npx tsx scripts/shoot-uc-390.mts */
import assert from "node:assert/strict";
import { chromium, type Page } from "playwright";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { UcSnapshot } from "../packages/undercover/src/protocol.ts";
const base = process.env.UC_TEST_URL ?? "http://127.0.0.1:3418";
assert(/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(base), "只连本地测试服务器");
const out = process.env.UC_SHOT_DIR ?? "uc-shots";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
const names = ["阿柚", "南瓜拿铁", "七喜", "岚", "小简", "大橘子", "阿梁", "米粒", "周周", "小鹿", "老魏", "糖糖"];
const crowd = Math.min(12, Math.max(4, Number(process.env.UC_SHOT_PLAYERS ?? 4)));
const errors: string[] = [];
async function agents(n: number) {
  return Promise.all(Array.from({ length: n }, async (_, i) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await ctx.addInitScript(name => { localStorage.setItem("zl:nickname", name); localStorage.setItem("uc-muted", "yes"); }, names[i]);
    const p = await ctx.newPage(); p.setDefaultTimeout(15000); p.on("pageerror", e => errors.push(e.message)); return p;
  }));
}
const tag = (p: Page, id: string) => p.getByTestId("uc-" + id);
const read = (p: Page): Promise<UcSnapshot> => p.evaluate(() => JSON.parse((window as unknown as { render_game_to_text?: () => string }).render_game_to_text?.() ?? "null"));
const until = (p: Page, fn: string) => p.waitForFunction(`(()=>{const s=JSON.parse(window.render_game_to_text?.()??"null");return !!s&&(${fn});})()`);
async function shot(p: Page, name: string) {
  await p.waitForTimeout(700);
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), name + " 横向溢出");
  await p.screenshot({ path: join(out, name + ".png") });
}
async function play(pp: Page[], scope: string, theme: string, white: boolean) {
  await Promise.all(pp.map(p => until(p, "s.mySeat")));
  const hi = (await Promise.all(pp.map(read))).findIndex(s => s.players.some(x => x.id === s.mySeat && x.host));
  const host = pp[hi], guest = pp[(hi + 1) % pp.length];
  if (white) await host.getByRole("button", { name: "白板反击：关闭" }).click();
  await host.getByLabel("词库主题").selectOption(theme);
  await until(host, `s.settings.theme==="${theme}"`);
  await host.evaluate(() => scrollTo(0, 0)); await guest.evaluate(() => scrollTo(0, 0));
  await shot(host, scope + "-02-等人-房主"); await shot(guest, scope + "-02-等人-玩家");
  await tag(host, "start").click();
  await Promise.all(pp.map(p => tag(p, "deal").waitFor()));
  await shot(host, scope + "-03-发牌-房主"); await shot(guest, scope + "-03-发牌-玩家");
  for (const p of pp) await tag(p, "open-word").click();
  await shot(host, scope + "-04-看词-房主"); await shot(guest, scope + "-04-看词-玩家");
  const states = await Promise.all(pp.map(read));
  const words = states.map(x => x.mine?.word ?? null);
  const majority = [...new Set(words.filter(Boolean))].find(w => words.filter(x => x === w).length > 1)!;
  const si = white ? words.indexOf(null) : words.findIndex(x => x !== majority);
  await Promise.all(pp.map(p => tag(p, "ready").click()));
  await Promise.all(pp.map(p => tag(p, "clue").waitFor()));
  const bySeat = new Map(states.map((s, i) => [s.mySeat, pp[i]]));
  const order = (await read(host)).order;
  const lines = ["粉色的", "约会常见", "可以送人", "有点甜", "看心情"];
  for (const [i, id] of order.entries()) {
    const p = bySeat.get(id)!;
    await until(p, `s.turn===${JSON.stringify(id)}`);
    await tag(p, "clue-input").fill(lines[i % lines.length]);
    if (i === 1) {
      await shot(p, scope + "-05-发言-" + (p === host ? "房主" : "玩家") + "-轮到我");
      const other = p === host ? guest : host;
      await shot(other, scope + "-05-发言-" + (other === host ? "房主" : "玩家") + "-听别人说");
    }
    await tag(p, "send-clue").click();
  }
  await Promise.all(pp.map(p => tag(p, "vote").waitFor()));
  const suspect = states[si].players.find(x => x.id === states[si].mySeat)!;
  const fallback = states[(si + 1) % pp.length].players.find(x => x.id === states[(si + 1) % pp.length].mySeat)!;
  const pick = async (p: Page, i: number) => { await p.getByRole("button", { name: i === si ? fallback.name : suspect.name, exact: true }).and(tag(p, "vote-option")).click(); };
  await pick(host, hi);
  await shot(host, scope + "-06-投票-房主-已选人");
  await pick(guest, (hi + 1) % pp.length); await tag(guest, "lock-vote").click();
  await until(guest, "s.myVote");
  await shot(guest, scope + "-06-投票-玩家-已投");
  for (const [i, p] of pp.entries()) { if (p === guest) continue; if (p !== host) await pick(p, i); await tag(p, "lock-vote").click(); }
  await Promise.all(pp.map(p => tag(p, "reveal").waitFor()));
  await host.waitForTimeout(900);
  await shot(host, scope + "-07-开票-房主"); await shot(guest, scope + "-07-开票-玩家");
  if (white) {
    await tag(pp[si], "white-input").waitFor();
    await shot(pp[si], scope + "-08-白板反击-白板本人");
    await shot(pp[si] === host ? guest : host, scope + "-08-白板反击-" + (pp[si] === host ? "玩家" : "房主"));
    await tag(pp[si], "white-input").fill(majority); await tag(pp[si], "white-guess").click();
  }
  await Promise.all(pp.map(p => tag(p, "finished").waitFor()));
  await host.waitForTimeout(600);
  await shot(host, scope + "-09-结算-房主"); await shot(guest, scope + "-09-结算-玩家");
  await host.screenshot({ path: join(out, scope + "-09-结算-房主-整页.png"), fullPage: true });
}
try {
  {
    const pp = await agents(crowd), H = pp[0];
    await H.goto(base);
    await H.getByTestId("cart-uc").first().scrollIntoViewIfNeeded();
    await shot(H, "普通房-01-大厅封面");
    await H.getByTestId("cart-uc").first().click();
    await H.getByTestId("hall-detail").locator('img.ready[src*="uc-wide.webp"]').waitFor();
    await shot(H, "普通房-01-大厅详情");
    await H.getByTestId("open-uc").click();
    await H.waitForURL(/game=uc&room=/);
    const code = new URL(H.url()).searchParams.get("room")!;
    const enter = async (p: Page) => { await tag(p, "claim").click(); await until(p, "s.mySeat"); };
    await enter(H);
    for (const p of pp.slice(1)) { await p.goto(base + "/?game=uc&room=" + code); await tag(p, "name").waitFor(); await enter(p); }
    await play(pp, crowd === 4 ? "普通房" : "普通房" + crowd + "人", "romance", false);
    await Promise.all(pp.map(p => p.context().close()));
  }
  if (process.env.UC_SHOT_ONLY !== "ordinary") {
    const pp = await agents(5), H = pp[0];
    await H.goto(base); await H.locator('.hall2-party-entry a[href="/?party=new"]').click(); await H.locator(".party-lobby").waitFor();
    const code = new URL(H.url()).searchParams.get("party")!;
    await H.locator('.party-games button[data-game="uc"]').click();
    await shot(H, "派对房-01-选卧底");
    await H.locator(".party-detail .party-start-button").click();
    await H.getByRole("button", { name: "我看懂了" }).click({ timeout: 1800 }).catch(() => {});
    await tag(H, "start").waitFor();
    for (const p of pp.slice(1)) {
      await p.goto(base); await p.getByTestId("hall-code").fill(code); await p.getByTestId("hall-join").click();
      await p.getByRole("button", { name: "我看懂了" }).click({ timeout: 1800 }).catch(() => {});
      await tag(p, "room").waitFor();
    }
    await play(pp, "派对房", "webMemes", true);
    await Promise.all(pp.map(p => p.context().close()));
  }
  assert.deepEqual(errors, []);
  console.log("截图完成：" + out);
} finally { await browser.close(); }
