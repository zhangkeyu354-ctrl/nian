// 平滑更新验收：开局 → 停服务器 → 换「新版本」启动 → 页面不刷新，应自动接回同一局。
// 用法：RENDER_GIT_COMMIT=aaaaaaa npm run build && npx tsx scripts/verify-smooth-update.mts [游戏代号,…]
// 查旧存档能不能被新版本读懂（改了存档格式时必跑）：先把线上版本检出到另一个目录并 npm ci，
//   再加 SMOOTH_FROM=<那个目录>，第一次启动用旧版本的服务器，第二次用当前代码。
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium, type Page } from "playwright";

const root = resolve(import.meta.dirname, "..");
const port = Number(process.env.PORT ?? 3480), base = `http://127.0.0.1:${port}`;
const data = mkdtempSync(join(tmpdir(), "smooth-")), batch = Number(process.env.SMOOTH_BATCH ?? 6);
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
const quiet = (p: Promise<unknown>) => p.then(() => true, () => false);
let log = "";
async function up(cwd: string, version: string): Promise<ChildProcess> {
  const p = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], {
    cwd, stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", DBD_DATA_DIR: join(data, "rooms"), RENDER_GIT_COMMIT: version, DBD_WEB_DIR: join(root, "dist/web") },
  });
  p.stdout!.on("data", d => { log += d; }); p.stderr!.on("data", d => { log += d; });
  for (let i = 0; i < 300; i++) { if (await quiet(fetch(base + "/api/health?lite=1").then(r => { if (!r.ok) throw r; }))) return p; await wait(100); }
  throw Error("服务器没起来\n" + log);
}
const down = (p: ChildProcess) => new Promise<void>(r => { p.once("exit", () => r()); p.kill("SIGTERM"); });
const text = (p: Page) => p.evaluate(() => (document.querySelector(".party-game") as HTMLElement | null)?.innerText.replace(/\s+/g, " ") ?? "");
const enter = (p: Page) => p.evaluate(() => location.search);
const browser = await chromium.launch(process.platform === "win32" ? {} : { executablePath: process.env.PW_CHROME ?? "/opt/pw-browsers/chromium" });
async function person(name: string) {
  const c = await browser.newContext({ viewport: { width: 390, height: 740 }, isMobile: true, hasTouch: true });
  await c.addInitScript(n => { try { if (!localStorage.getItem("zl:nickname")) { localStorage.setItem("zl:nickname", n); localStorage.setItem("party-name", n); } } catch { /* 忽略 */ } }, name);
  const p = await c.newPage(); p.setDefaultTimeout(12_000); return p;
}
type Table = { game: string; host: Page; guest: Page; errors: string[]; started: boolean; before: string; at: string };
async function open(game: string): Promise<Table> {
  const host = await person("房主甲"), guest = await person("客人乙"), errors: string[] = [];
  for (const p of [host, guest]) p.on("pageerror", e => errors.push(String(e).slice(0, 160)));
  await host.goto(base); await host.getByRole("link", { name: "开房间" }).click();
  await host.getByRole("button", { name: "创建文字房" }).click(); await host.locator(".party-lobby").waitFor();
  await guest.goto(base + "/?party=" + new URL(host.url()).searchParams.get("party")); await guest.locator(".party-lobby").waitFor();
  await host.locator(`.party-games button[data-game="${game}"]`).click();
  const bots = host.locator(".party-detail input[type=checkbox]"); if (await bots.count()) await quiet(bots.first().check({ timeout: 1500 }));
  await host.locator(".party-detail .party-start-button").click();
  await host.locator(".party-game").waitFor(); await guest.locator(".party-game").waitFor(); await wait(1500);
  for (const p of [guest, host]) {
    await quiet(p.getByRole("button", { name: "我看懂了" }).click({ timeout: 1500 }));
    await quiet(p.getByRole("button", { name: /准备好了|^准备/ }).first().click({ timeout: 1200 }));
  }
  const start = host.getByRole("button", { name: /^\W*(开始|开门营业|出发|发牌)/ }).first();
  const started = await quiet(start.click({ timeout: 2500 }));
  await wait(2500);
  return { game, host, guest, errors, started, before: "", at: "" };
}
let server = await up(process.env.SMOOTH_FROM ?? root, "aaaaaaa"), failed = 0;
const probe = await person("探"); await probe.goto(base + "/?party=new");
await quiet(probe.getByRole("button", { name: "创建文字房" }).click()); await probe.locator(".party-lobby").waitFor();
const games = process.argv[2]?.split(",") ?? await probe.$$eval(".party-games button[data-game]", bs => bs.map(x => x.getAttribute("data-game")!));
await probe.context().close();
for (let i = 0; i < games.length; i += batch) {
  const tables = (await Promise.all(games.slice(i, i + batch).map(g => open(g).catch(e => { failed++; console.log(`✗ ${g} 没能开局：${String(e).split("\n")[0]}`); return null; })))).filter(t => t !== null);
  for (const t of tables) { t.before = await text(t.guest); t.at = await enter(t.guest); }
  log = ""; const t0 = Date.now();
  await down(server); server = await up(root, "bbbbbbb");
  const gap = Date.now() - t0;
  await wait(6500);
  if (process.env.SMOOTH_LOG) console.log(log);
  const lost = /没能接回[^\n]*/.exec(log)?.[0] ?? "", bad = /无法恢复[^\n]*/g.exec(log)?.[0] ?? "";
  for (const t of tables) {
    const why: string[] = [], after = await text(t.guest);
    if (!after) why.push("牌桌没了");
    if (await enter(t.guest) !== t.at) why.push("地址变了");
    if (await t.guest.locator(".party-reconnecting").count()) why.push("还在重连");
    if (await t.guest.getByTestId("restart-banner").count()) why.push("「正在更新」没收起");
    if (await t.guest.getByTestId("update-banner").count()) why.push("打到一半就提示更新");
    if (t.errors.length) why.push(t.errors[0]);
    if (process.env.SMOOTH_SHOT) await t.guest.screenshot({ path: `${process.env.SMOOTH_SHOT}/${t.game}.png` });
    // 回到房间后才提示
    await quiet(t.host.evaluate(() => 0));
    if (why.length) failed++;
    console.log(`${why.length ? "✗" : "✓"} ${t.game} ${t.started ? "已点开始" : "候场"} 停 ${gap}ms ${why.join("；")}${process.env.SMOOTH_TEXT ? `\n   前 ${t.before.slice(0, 110)}\n   后 ${after.slice(0, 110)}` : ""}`);
  }
  if (lost || bad) { failed++; console.log("✗", lost, bad); }
  await Promise.all(tables.flatMap(t => [t.host.context().close(), t.guest.context().close()]));
}
await browser.close(); await down(server); rmSync(data, { recursive: true, force: true });
console.log(failed ? `有 ${failed} 处没接好` : `${games.length} 款全部接回`);
process.exit(failed ? 1 : 0);
