// 魔法运动员联机验收：几部手机从首页进入 → 建房 → 加入 → 选秀 → 四场比赛 → 总成绩 → 再开一局。
// 只点界面上真实的按钮；检查没有页面错误、只有该决定的人看得到选项、一屏放得下、四场都结束。
// 可选：MA_PLAYERS（默认 2）、MA_DEAL=random、MA_POOL=mixed、MA_TRACK=wild 等、MA_SPEED=slow|normal|fast、
//       MA_RELOAD=1（中途刷新接回）、MA_FLAT=1（平面赛道）、MA_VIEW=844x390、MA_PARTY=1（从派对房进）、MA_SKIP=0（不点跳过，按原速看完）
import { spawn } from "node:child_process";
import { strict as assert } from "node:assert";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "playwright";

const env = process.env, port = Number(env.MA_PORT ?? 3331), base = `http://127.0.0.1:${port}`, out = env.MA_OUT ?? "output/ma-browsers";
const [width, height] = (env.MA_VIEW ?? "390x844").split("x").map(Number), players = Number(env.MA_PLAYERS ?? 2), party = env.MA_PARTY === "1";
mkdirSync(out, { recursive: true });
const data = mkdtempSync(join(tmpdir(), "ma-ui-"));
const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env: { ...env, PORT: String(port), HOST: "127.0.0.1", DBD_DATA_DIR: join(data, "dbd"), MA_DATA_DIR: join(data, "ma"), PARTY_DATA_DIR: join(data, "party") }, stdio: ["ignore", "ignore", "inherit"] });
for (let i = 0; ; i++) {
  if (await fetch(`${base}/api/info`).then((r) => r.ok, () => false)) break;
  assert(i < 200, "服务器未启动");
  await new Promise((r) => setTimeout(r, 100));
}
const browser = await chromium.launch(env.PW_EXEC ? { executablePath: env.PW_EXEC } : {});
const errors: string[] = [], layout = new Set<string>(), shots = new Set<string>();
const phone = async () => {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true, isMobile: width < 1000 });
  await ctx.addInitScript(([speed, flat]) => { localStorage.setItem("ma-speed", speed!); if (flat) localStorage.setItem("ma-board-layout", "flat"); }, [env.MA_SPEED ?? "fast", env.MA_FLAT ?? ""]);
  await ctx.addInitScript("globalThis.__name = (f) => f"); // tsx 会给函数加这个包装
  const p = await ctx.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  return p;
};
/** 每种画面，房主和客人各留一张 */
const shot = async (p: Page, i: number, name: string) => {
  const key = `${name}-${i ? "玩家" : "房主"}`;
  if (i > 1 || shots.has(key)) return;
  shots.add(key);
  await p.screenshot({ path: `${out}/${key}.png` });
};
const screenOf = (p: Page) => p.evaluate(() => {
  const q = (s: string) => document.querySelector(s), root = q(".mg-game");
  if (!root) return null;
  const box = root.getBoundingClientRect(), bad: string[] = [];
  if (document.documentElement.scrollWidth > innerWidth) bad.push("页面能左右滑");
  if (box.bottom > innerHeight + 1) bad.push("牌桌比屏幕高");
  for (const e of root.querySelectorAll(".mg-dock button, .mg-bar button, .mg-players button, .mg-tile")) {
    const r = e.getBoundingClientRect(), dock = e.closest(".mg-dock");
    if (r.width && !e.classList.contains("mg-throwdie") && (r.right > innerWidth + 1 || r.left < -1 || (r.bottom > innerHeight + 1 && !(dock && dock.scrollHeight > dock.clientHeight + 1)))) bad.push(`按钮出屏：${e.textContent?.slice(0, 12)}`);
  }
  return {
    bad, title: q(".mg-bar b")?.textContent ?? "", final: !!q(".mg-final"), twist: !!q("[data-testid=ma-twist-ok]"),
    yours: !!q(".mg-dock.you"), leaked: !!q(".ma-decide.waiting :is(.mg-options,.mg-words,.mg-throwpad)"),
    show: q(".mg-show")?.className.match(/ov-(\w+)/)?.[1] ?? "", pick: q(".mg-pick.choose.yours") ? "choose" : q(".mg-pick.yours:not(.choose)") ? "draft" : "",
  };
});
async function act(p: Page) {
  const s = await screenOf(p);
  if (!s) return s;
  const tap = (sel: string) => p.locator(sel).first().click({ timeout: 800 }).catch(() => {});
  if (s.twist) await tap("[data-testid=ma-twist-ok]");
  else if (s.pick) { await tap(".mg-tile.can"); await tap("[data-testid=ma-choose-confirm]:enabled, [data-testid=ma-confirm]:enabled"); }
  else if (s.yours) {
    if (await p.getByTestId("ma-roll").count()) await p.getByTestId("ma-roll").click({ force: true, timeout: 800 }).catch(() => {});
    else {
      // 一直绊倒自己也是合法选择，但比赛永远打不完：遇到就不用
      const king = await p.locator(".mg-ask", { hasText: "王者一绊" }).count(), no = p.locator(".mg-dock.you button", { hasText: /^不用$/ });
      if (king && (await no.count())) await no.first().click({ timeout: 800 }).catch(() => {});
      // 设骰和猜骰都点第一个会永远猜中、永远不走，所以点数随机选
      else if (await p.locator(".mg-dock.you .mg-faces button").count()) await p.locator(".mg-dock.you .mg-faces button").nth(Math.floor(Math.random() * 6)).click({ timeout: 800 }).catch(() => {});
      else { await tap(".mg-dock.you :is(.mg-options,.mg-words,.mg-faces,.mg-targets,.mg-newbies) button"); if (await p.getByTestId("ma-target-go").count()) await tap("[data-testid=ma-target-go]"); }
    }
  } else if (s.show && !["power", "note"].includes(s.show) && env.MA_SKIP !== "0") await p.locator(".mg-show").first().click({ force: true, timeout: 500 }).catch(() => {});
  return s;
}

process.on("exit", () => server.kill());
try {
  const pages: Page[] = [await phone()], host = pages[0];
  if (party) {
    await host.goto(`${base}/?party=new`);
    await host.locator(".party-lobby").waitFor();
    for (let i = 1; i < players; i++) { const p = await phone(); await p.goto(host.url()); await p.locator(".party-lobby").waitFor(); pages.push(p); }
    await host.locator('.party-games button[data-game="ma"]').click();
    await host.locator(".party-detail .party-start-button").click();
  } else {
    await host.goto(`${base}/?view=old-hall`);
    await host.getByTestId("open-ma").click();
    await host.getByTestId("ma-create").click();
    await host.waitForURL(/room=/);
    for (let i = 0; i < players; i++) {
      const p = pages[i] ?? (pages[i] = await phone());
      if (i) await p.goto(host.url());
      await p.getByTestId("ma-name").fill(i ? `选手${i}` : "房主甲");
      await p.getByTestId("ma-claim").click();
      await p.getByTestId("ma-code").waitFor();
    }
    assert(await pages[1].getByTestId("ma-track-1-wild").isDisabled(), "只有房主能改赛程");
  }
  await host.getByTestId("ma-start").waitFor();
  if (env.MA_TRACK) for (let i = 1; i <= 4; i++) await host.getByTestId(`ma-track-${i}-${env.MA_TRACK}`).click();
  if (env.MA_POOL) { await host.getByTestId(`ma-racer-pool-${env.MA_POOL}`).click(); await pages[1].locator(`[data-testid="ma-racer-pool-${env.MA_POOL}"][aria-checked="true"]`).waitFor(); }
  if (env.MA_DEAL === "random") { await host.getByTestId("ma-deal-random").click(); await pages[1].locator('[data-testid="ma-deal-random"][aria-checked="true"]').waitFor(); }
  await shot(host, 0, "候场"); await shot(pages[1], 1, "候场");
  await host.getByTestId("ma-start").click();
  await host.locator(".mg-game").waitFor();

  const races = new Set<string>(), start = Date.now(), limit = Number(env.MA_MINUTES ?? 9) * 60_000;
  let reloaded = env.MA_RELOAD !== "1", done = 0;
  while (done < players) {
    if (Date.now() - start > limit) { for (const [i, p] of pages.entries()) await p.screenshot({ path: `${out}/卡住-${i}.png` }); assert.fail(`${limit / 60_000} 分钟内没打完四场`); }
    done = 0;
    // 各部手机同时操作，和真人一样
    await Promise.all(pages.map(async (p, i) => {
      const s = await act(p);
      if (!s) return;
      assert(!s.leaked, "没轮到的人看到了选项按钮");
      s.bad.forEach((b) => layout.add(b));
      const race = s.title.match(/第 (\d) 场/)?.[1];
      if (race) races.add(race);
      if (s.final) done++;
      await shot(p, i, s.final ? "总成绩" : s.pick === "draft" ? "选秀" : s.pick === "choose" ? "派选手" : s.show ? `演出-${s.show}` : s.yours ? "轮到我" : "等别人");
    }));
    if (!reloaded && races.has("2")) { reloaded = true; await pages[1].reload(); await pages[1].locator(".mg-game").waitFor({ timeout: 15000 }); }
    await host.waitForTimeout(90);
  }
  assert.deepEqual([...races].sort(), ["1", "2", "3", "4"], "四场都要打到");
  assert.deepEqual(errors, []);
  assert.deepEqual([...layout], [], "有内容放不下");
  assert.equal(await pages[1].getByTestId("ma-replay").count(), 0, "只有房主能再开一局");
  await host.getByTestId("ma-replay").click();
  await Promise.all((party ? [host] : pages).map((p) => p.getByTestId(party ? "ma-start" : "ma-code").waitFor({ timeout: 15000 })));
  assert.deepEqual(errors, []);
  console.log("MA_BROWSERS_PASS", JSON.stringify({ players, party, view: `${width}x${height}`, seconds: Math.round((Date.now() - start) / 1000), screens: shots.size }));
} finally {
  await browser.close();
  server.kill();
}
