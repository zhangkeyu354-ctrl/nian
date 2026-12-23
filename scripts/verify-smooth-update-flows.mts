// 平滑更新专项验收：
// 1. 局中不弹「点击更新」，回到房间后立刻弹出，点后刷新消失；
// 2. 重启后房主不换人；
// 3. 语音房开麦后重启，重连时出现「点一下恢复开麦」提示并可重新开麦。
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium, type Page } from "playwright";

const root = resolve(import.meta.dirname, "..");
const port = Number(process.env.PORT ?? 3490), base = `http://127.0.0.1:${port}`;
const data = mkdtempSync(join(tmpdir(), "smooth-flows-"));
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const quiet = (p: Promise<unknown>) => p.then(() => true, () => false);
let log = "";
async function up(version: string): Promise<ChildProcess> {
  const p = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], {
    cwd: root, stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", DBD_DATA_DIR: join(data, "rooms"), RENDER_GIT_COMMIT: version, DBD_WEB_DIR: join(root, "dist/web") },
  });
  let exited = false; p.once("exit", () => { exited = true; });
  p.stdout!.on("data", d => { log += d; }); p.stderr!.on("data", d => { log += d; });
  for (let i = 0; i < 400; i++) { if (exited) break; if (await quiet(fetch(base + "/api/health?lite=1").then(r => { if (!r.ok) throw r; }))) return p; await wait(300); }
  throw Error("服务器没起来\n" + log);
}
const down = (p: ChildProcess) => new Promise<void>(r => { p.once("exit", () => r()); p.kill("SIGTERM"); });
const browser = await chromium.launch({
  ...(process.platform === "win32" ? {} : { executablePath: process.env.PW_CHROME ?? "/opt/pw-browsers/chromium" }),
  args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
});
async function person(name: string) {
  const c = await browser.newContext({ viewport: { width: 390, height: 740 }, isMobile: true, hasTouch: true, permissions: ["microphone"] });
  await c.addInitScript(n => { try { if (!localStorage.getItem("zl:nickname")) { localStorage.setItem("zl:nickname", n); localStorage.setItem("party-name", n); } } catch { /* 忽略 */ } }, name);
  const p = await c.newPage(); p.setDefaultTimeout(20_000);
  p.on("dialog", d => void d.accept());
  return p;
}
function assert(cond: unknown, msg: string) { if (!cond) throw Error("断言失败：" + msg); }

let server = await up("aaaaaaa");
const errors: string[] = [];

// —— 场景 1 & 2：局中不弹更新、回房间弹出「点击更新」、重启后房主不换人 ——
{
  const host = await person("房主甲"), guest = await person("客人乙");
  for (const p of [host, guest]) p.on("pageerror", e => errors.push(String(e)));
  await host.goto(base + "/?party=new", { waitUntil: "domcontentloaded" });
  await host.locator(".party-lobby").waitFor();
  const code = new URL(host.url()).searchParams.get("party")!;
  await guest.goto(base + "/?party=" + code, { waitUntil: "domcontentloaded" });
  await guest.locator(".party-lobby").waitFor();

  // 开一局眼疾手快并点开始进入局中
  await host.locator('.party-games button[data-game="rr"]').click();
  await host.locator(".party-detail .party-start-button").click();
  await Promise.all([host, guest].map(p => p.locator(".party-game").waitFor({ state: "attached" })));
  await wait(2000);
  await quiet(host.getByRole("button", { name: /^\W*(开始|发牌)/ }).first().click({ timeout: 3000 }));
  await wait(2000);

  // 换新版本重启
  await down(server);
  server = await up("bbbbbbb");
  await Promise.all([host, guest].map(p => quiet(p.locator(".party-reconnecting").waitFor({ state: "detached", timeout: 30_000 }))));
  await wait(2500);

  assert(await host.getByTestId("update-banner").count() === 0, "房主局中不应该看到更新提示");
  assert(await guest.getByTestId("update-banner").count() === 0, "客人局中不应该看到更新提示");
  console.log("✓ 场景1a：局中不弹更新提示");

  // 房主点顶部「房间」带大家回到房间（同时验证房主没有换人：只有房主能提前带大家回房间）
  await host.locator(".party-back-mini").click();
  await Promise.all([host, guest].map(p => p.locator(".party-lobby").waitFor({ timeout: 15_000 })));
  await wait(800);

  // 回到房间后，房主与客人都应立刻看到「点击更新」提示
  await host.getByTestId("update-banner").waitFor({ timeout: 8000 });
  await guest.getByTestId("update-banner").waitFor({ timeout: 8000 });
  const bannerText = await guest.getByTestId("update-banner").innerText();
  assert(bannerText.includes("点击更新"), `更新横幅文案异常：${bannerText}`);
  console.log("✓ 场景1b：回到房间后房主与客人都弹出「点击更新」");

  // 房主没有换人：房主页有「房间设置」且提示「选择游戏」，客人页提示「等房主选游戏」
  assert(await host.getByRole("button", { name: /房间设置/ }).count() > 0, "重启后房主丢失了房主权限（看不到房间设置）");
  assert(await guest.getByText("等房主选游戏").count() > 0, "重启后客人页不是非房主状态");
  assert(await guest.getByRole("button", { name: /房间设置/ }).count() === 0, "客人不应有房间设置按钮");
  console.log("✓ 场景2：重启后房主仍为房主甲，未换人");

  await host.context().close();
  await guest.context().close();
}

// —— 场景 3：语音房开麦后重启，重连时出现「点一下恢复开麦」提示 ——
{
  const host = await person("房主甲"), guest = await person("客人乙");
  for (const p of [host, guest]) p.on("pageerror", e => errors.push(String(e)));
  await host.goto(base + "/?party=new&choose=1", { waitUntil: "domcontentloaded" });
  await host.locator(".party-entry-gate").waitFor();
  await host.getByText("语音房", { exact: true }).click();
  await host.getByRole("button", { name: "开麦加入" }).click();
  await host.locator(".party-lobby").waitFor();
  const code = new URL(host.url()).searchParams.get("party")!;

  await guest.goto(base + "/?party=" + code, { waitUntil: "domcontentloaded" });
  await guest.locator(".party-entry-gate").waitFor();
  await guest.getByRole("button", { name: "开麦加入" }).click();
  await guest.locator(".party-lobby").waitFor();
  await wait(2500);

  // 确认麦克风已激活并写入恢复标记
  const savedHost = await host.evaluate(() => sessionStorage.getItem("party:mic-recovery"));
  const savedGuest = await guest.evaluate(() => sessionStorage.getItem("party:mic-recovery"));
  assert(!!savedHost && !!savedGuest, `开麦后未记录恢复标记：host=${savedHost} guest=${savedGuest}`);

  // 重启服务器
  await down(server);
  server = await up("ccccccc");
  await Promise.all([host, guest].map(p => quiet(p.locator(".party-reconnecting").waitFor({ state: "detached", timeout: 30_000 }))));
  await wait(2500);

  // 验证出现重新开麦提示（直接展示或在语音条/面板里）
  await host.getByRole("button", { name: "点一下恢复开麦" }).waitFor({ timeout: 10_000 });
  await guest.getByRole("button", { name: "点一下恢复开麦" }).waitFor({ timeout: 10_000 });
  console.log("✓ 场景3a：语音断开重连后，房主与客人都看到「点一下恢复开麦」提示");

  // 点击恢复开麦后，提示按钮应消失
  await host.getByRole("button", { name: "点一下恢复开麦" }).click();
  await host.getByRole("button", { name: "点一下恢复开麦" }).waitFor({ state: "detached", timeout: 8000 });
  console.log("✓ 场景3b：点击「点一下恢复开麦」后成功恢复开麦");

  // 再次确认语音房重启后房主没换人
  assert(await host.getByRole("button", { name: /房间设置/ }).count() > 0, "语音房重启后房主权限丢失");
  console.log("✓ 场景3c：语音房重启后房主仍为房主甲");

  await host.context().close();
  await guest.context().close();
}

// —— 场景 4：子游戏存档丢失/损坏时，releaseLost 把大家自动带回房间，不卡死在牌桌 ——
{
  const host = await person("房主甲"), guest = await person("客人乙");
  for (const p of [host, guest]) p.on("pageerror", e => errors.push(String(e)));
  await host.goto(base + "/?party=new", { waitUntil: "domcontentloaded" });
  await host.locator(".party-lobby").waitFor();
  const code = new URL(host.url()).searchParams.get("party")!;
  await guest.goto(base + "/?party=" + code, { waitUntil: "domcontentloaded" });
  await guest.locator(".party-lobby").waitFor();
  await host.locator('.party-games button[data-game="rr"]').click();
  await host.locator(".party-detail .party-start-button").click();
  await Promise.all([host, guest].map(p => p.locator(".party-game").waitFor({ state: "attached" })));
  await wait(2000);

  // 停机后删掉 rr-rooms 里的子游戏存档，模拟坏档/丢档
  await down(server);
  const rrDir = join(data, "rr-rooms");
  for (const f of readdirSync(rrDir)) if (f.endsWith(".json")) rmSync(join(rrDir, f), { force: true });
  server = await up("ddddddd");
  await Promise.all([host, guest].map(p => p.locator(".party-lobby").waitFor({ timeout: 25_000 })));
  await wait(1000);
  assert(await host.locator(".party-game").count() === 0 && await guest.locator(".party-game").count() === 0, "丢档后不应停留在牌桌");
  await guest.getByTestId("update-banner").waitFor({ timeout: 8000 });
  console.log("✓ 场景4：子游戏丢档时自动带回房间，不卡死且弹出更新提示");

  await host.context().close();
  await guest.context().close();
}

// —— 场景 5：不经过派对房的直连老入口，重启后接回且提示「打完这局再更新也可以」 ——
{
  const host = await person("房主甲"), guest = await person("客人乙");
  for (const p of [host, guest]) p.on("pageerror", e => errors.push(String(e)));
  await host.goto(base + "/?game=rr", { waitUntil: "domcontentloaded" });
  await host.getByRole("button", { name: /创建房间|开房间|开一桌/ }).first().click({ timeout: 8000 });
  await host.waitForURL(/[?&]room=[A-Z0-9]+/i, { timeout: 10_000 });
  const roomUrl = host.url();
  await guest.goto(roomUrl, { waitUntil: "domcontentloaded" });
  await quiet(guest.getByRole("button", { name: /加入|入座/ }).first().click({ timeout: 4000 }));
  await wait(1500);
  await quiet(host.getByRole("button", { name: /^\W*(开始|发牌)/ }).first().click({ timeout: 3000 }));
  await wait(1500);

  await down(server);
  server = await up("eeeeeee");
  await wait(6000);
  assert(guest.url() === roomUrl, `直连老入口重启后地址变了：${guest.url()}`);
  await guest.getByTestId("update-banner").waitFor({ timeout: 10_000 });
  const directText = await guest.getByTestId("update-banner").innerText();
  assert(directText.includes("打完这局再更新也可以"), `直连老入口更新文案不对：${directText}`);
  console.log("✓ 场景5：直连老入口重启接回，并提示「打完这局再更新也可以」");

  await host.context().close();
  await guest.context().close();
}

assert(errors.length === 0, "出现页面报错：" + errors.join(" | "));
await browser.close();
await down(server);
rmSync(data, { recursive: true, force: true });
console.log("全部 5 项专项验收通过");
