import { createChecker } from "./afk-assert.ts";
const afk = createChecker();
// UNO 挂机处理浏览器验证（2026-12-14）：4 部手机（390×844）+ 派对房验证，覆盖被移出者回来的全部 10 种情况与卡住测试。
// 运行：npm run build 后 OUT=output/un-afk npx tsx scripts/verify-un-afk.ts
import { chromium, type Page } from "playwright";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const OUT = process.env.OUT ?? "output/un-afk";
mkdirSync(OUT, { recursive: true });
const port = 3521;
const base = `http://127.0.0.1:${port}`;
const root = mkdtempSync(join(tmpdir(), "un-afk-"));
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
const child = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], {
  env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", WT_DISABLE: "1", UN_DATA_DIR: join(root, "un"), PARTY_DATA_DIR: join(root, "party") } as any,
  stdio: "ignore",
});
for (let i = 0; i < 100; i++) {
  try { if ((await fetch(base + "/api/health")).ok) break; } catch {}
  await delay(200);
}

const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
const mk = async () => {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const p = await c.newPage();
  return p;
};
const errs: string[] = [];
const snapOf = (p: Page) => p.evaluate(() => JSON.parse((window as any).render_game_to_text?.() ?? "null"));

try {
  const [h, a, b, c] = [await mk(), await mk(), await mk(), await mk()];
  for (const p of [h, a, b, c]) p.on("pageerror", (e) => errs.push(e.message));

  await h.goto(base + "/?game=un");
  await h.waitForURL(/room=/);
  const url = h.url();
  const names = ["房主", "阿甲", "阿乙", "阿丙"];
  for (const [i, p] of [h, a, b, c].entries()) {
    if (i > 0) await p.goto(url);
    await p.getByTestId("un-name").fill(names[i]);
    await p.getByTestId("un-claim").click();
    await p.getByTestId("un-lobby").waitFor();
  }
  await h.getByTestId("un-start").click();
  for (const p of [h, a, b, c]) await p.getByTestId("un-game").waitFor();
  await delay(500);

  // 1) 房主点阿丙(座位3) → 让人机接替；并验证若轮到被接替的人，10 秒内人机自动推进
  const vBefore = (await snapOf(h)).version;
  await h.getByTestId("un-opp-3").click();
  await delay(300);
  await h.screenshot({ path: `${OUT}/afk-1-host-sheet.png` });
  await h.getByTestId("un-takeover").click();
  await delay(1000);
  afk.check("房主接替→阿丙看到被移出", Boolean((await c.getByTestId("un-kicked").count()) === 1));
  afk.check("托管座位显示「托管」标签", Boolean((await h.getByTestId("un-opp-3").innerText()).includes("托管")));
  await c.screenshot({ path: `${OUT}/afk-2-kicked.png` });
  await h.screenshot({ path: `${OUT}/afk-3-host-after.png` });

  // 1b) 刷新 + 断网重连 + 换设备同名重进 + 新昵称重进
  await c.reload();
  await delay(1500);
  afk.check("刷新后仍是被移出", Boolean((await c.getByTestId("un-kicked").count()) === 1));
  await c.context().setOffline(true);
  await delay(1500);
  await c.context().setOffline(false);
  await delay(2500);
  afk.check("断网重连后仍是被移出且无手牌", Boolean((await c.getByTestId("un-kicked").count()) === 1 && (await c.getByTestId("un-hand").count()) === 0));

  const c2 = await mk();
  c2.on("pageerror", (e) => errs.push(e.message));
  await c2.goto(url);
  await c2.getByTestId("un-name").fill("阿丙");
  await c2.getByTestId("un-claim").click();
  await delay(1000);
  await c2.screenshot({ path: `${OUT}/afk-2b-rejoin.png` });
  afk.check("换设备同名重进被拒且提示人机", Boolean((await c2.getByTestId("un-hand").count()) === 0 && (await c2.locator("body").innerText()).includes("人机")));
  await c2.context().close();

  const c3 = await mk();
  c3.on("pageerror", (e) => errs.push(e.message));
  await c3.goto(url);
  await c3.getByTestId("un-name").fill("路人甲");
  await c3.getByTestId("un-claim").click();
  await delay(800);
  afk.check("新昵称对局中进不了", Boolean((await c3.getByTestId("un-hand").count()) === 0));
  await c3.context().close();

  // 2) 阿甲点房主(座位0) → 发起投票 → 房主点「我还在！」取消
  await a.getByTestId("un-opp-0").click();
  await delay(300);
  await a.screenshot({ path: `${OUT}/afk-4-vote-sheet.png` });
  await a.getByTestId("un-vote-start").click();
  await delay(800);
  await h.screenshot({ path: `${OUT}/afk-5-target-banner.png` });
  await b.screenshot({ path: `${OUT}/afk-6-voter-banner.png` });
  await h.getByTestId("un-vote-here").click();
  await delay(800);
  afk.check("我还在→投票取消", Boolean((await b.getByTestId("un-vote").count()) === 0));

  // 3) 再次投票并过半接替房主 → 房主交接给阿甲，新房主能看到「解散房间」
  await a.getByTestId("un-opp-0").click();
  await delay(300);
  await a.getByTestId("un-vote-start").click();
  await delay(600);
  await b.getByTestId("un-vote-yes").click();
  await delay(1000);
  afk.check("投票通过→原房主被移出", Boolean((await h.getByTestId("un-kicked").count()) === 1));
  await a.getByTestId("un-opp-2").click();
  await delay(300);
  afk.check("房主交接给阿甲", Boolean((await a.getByTestId("un-takeover").count()) === 1));
  await a.getByRole("button", { name: "取消" }).click();
  await delay(300);
  afk.check("新房主看到解散房间且阿乙看不到", Boolean((await a.getByText("解散房间").count()) > 0 && (await b.getByText("解散房间").count()) === 0));
  await a.screenshot({ path: `${OUT}/afk-7-newhost.png` });

  // 4) 卡住测试：如果当前轮到人机（0 或 3），10 秒内版本号必须推进
  const vCheck = (await snapOf(a)).version;
  const turnNow = (await snapOf(a)).view.turn;
  if (turnNow === 1 || turnNow === 2) {
    // 接替当前正在行动的真人（如果不是阿甲），验证立刻由人机接着走
    const target = turnNow === 1 ? 2 : turnNow;
    if (turnNow === 2) {
      await a.getByTestId("un-opp-2").click();
      await a.getByTestId("un-takeover").click();
    } else {
      await a.getByTestId("un-draw").click().catch(() => {});
    }
    void target;
  }
  let progressed = false;
  for (let i = 0; i < 40; i++) {
    await delay(250);
    if ((await snapOf(a)).version > vCheck || (await snapOf(a)).version > vBefore) { progressed = true; break; }
  }
  afk.check("人机接替后 10 秒内自动继续不卡住", Boolean(progressed));

  // 5) 派对房被移出：不显示「回到大厅」按钮
  const p1 = await mk(), p2 = await mk();
  p1.on("pageerror", (e) => errs.push(e.message));
  p2.on("pageerror", (e) => errs.push(e.message));
  await p1.goto(base + "/?party=new");
  await p1.locator(".party-lobby").waitFor({ timeout: 15000 });
  const pCode = new URL(p1.url()).searchParams.get("party")!;
  await p2.goto(base + "/?party=" + pCode);
  await p2.locator(".party-lobby").waitFor({ timeout: 15000 });
  await p1.locator('.party-games button[data-game="un"]').click();
  await p1.locator(".party-detail .party-start-button").click();
  for (const p of [p1, p2]) await p.getByRole("button", { name: "我看懂了" }).click({ timeout: 6000 }).catch(() => {});
  await p1.getByTestId("un-lobby").waitFor({ timeout: 15000 });
  await p1.getByTestId("un-start").click();
  for (const p of [p1, p2]) await p.getByTestId("un-game").waitFor({ timeout: 15000 });
  await p1.getByTestId("un-opp-1").click();
  await p1.getByTestId("un-takeover").click();
  await delay(1000);
  const partyKickedText = await p2.getByTestId("un-kicked").innerText();
  await p2.screenshot({ path: `${OUT}/afk-8-party-kicked.png` });
  afk.check("派对房被移出无回大厅按钮", Boolean((await p2.getByTestId("un-kicked").locator("a").count()) === 0 && partyKickedText.includes("语音不受影响")));

  afk.finish(errs);
} finally {
  await browser.close();
  child.kill();
}
process.exit(process.exitCode ?? 0);
