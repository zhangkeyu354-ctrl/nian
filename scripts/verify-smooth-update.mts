// 平滑更新验收：开局 → 停服务器 → 换「新版本」启动 → 页面不刷新，应自动接回同一局。
// 用法：RENDER_GIT_COMMIT=aaaaaaa npm run build && npx tsx scripts/verify-smooth-update.mts [游戏代号,…]
// 查旧存档能不能被新版本读懂（改了存档格式时必跑）：先把线上版本检出到另一个目录并 npm ci，
//   再加 SMOOTH_FROM=<那个目录>，第一次启动用旧版本的服务器，第二次用当前代码。
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium, type Page } from "playwright";
import { listGames, openTable, quiet, wait, type Table } from "./lib/party-tables.mts";

const root = resolve(import.meta.dirname, "..");
const port = Number(process.env.PORT ?? 3480), base = `http://127.0.0.1:${port}`;
const data = mkdtempSync(join(tmpdir(), "smooth-")), batch = Number(process.env.SMOOTH_BATCH ?? 6);
let log = "";
async function up(cwd: string, version: string): Promise<ChildProcess> {
  const p = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], {
    cwd, stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", DBD_DATA_DIR: join(data, "rooms"), RENDER_GIT_COMMIT: version, DBD_WEB_DIR: join(root, "dist/web") },
  });
  let exited = false; p.once("exit", () => { exited = true; });
  p.stdout!.on("data", d => { log += d; }); p.stderr!.on("data", d => { log += d; });
  for (let i = 0; i < 400; i++) { if (exited) break; if (await quiet(fetch(base + "/api/health?lite=1").then(r => { if (!r.ok) throw r; }))) return p; await wait(300); }
  throw Error("服务器没起来\n" + log);
}
const down = (p: ChildProcess) => new Promise<void>(r => { p.once("exit", () => r()); p.kill("SIGTERM"); });
const text = (p: Page) => p.evaluate(() => {
  const el = document.querySelector(".party-game") as HTMLElement | null;
  if (!el) return "";
  const own = el.innerText.replace(/\s+/g, " ").trim();
  if (own) return own;
  const frame = el.querySelector("iframe") as HTMLIFrameElement | null;
  const inner = frame?.contentDocument?.body?.innerText?.replace(/\s+/g, " ").trim() ?? "";
  if (inner) return inner;
  return frame?.contentDocument?.querySelector("canvas") ? "[canvas]" : "";
});
const enter = (p: Page) => p.evaluate(() => location.search);
const browser = await chromium.launch(process.platform === "win32" ? {} : { executablePath: process.env.PW_CHROME ?? "/opt/pw-browsers/chromium" });
let server = await up(process.env.SMOOTH_FROM ?? root, "aaaaaaa"), failed = 0;
let games = process.argv[2]?.split(",").filter(Boolean);
if (!games?.length) games = await listGames(browser, base);
for (let i = 0; i < games.length; i += batch) {
  const tables: Table[] = [];
  for (const g of games.slice(i, i + batch)) {
    const t = await openTable(browser, base, g).catch(e => { failed++; console.log(`✗ ${g} 没能开局：${String(e).split("\n").slice(0, 4).join(" | ")}`); return null; });
    if (t) tables.push(t);
  }
  for (const t of tables) { t.before = await text(t.guests[0]); t.at = await enter(t.guests[0]); }
  log = ""; const t0 = Date.now();
  await down(server); server = await up(root, "bbbbbbb");
  const gap = Date.now() - t0;
  await Promise.all(tables.map(t => quiet(t.guests[0].locator(".party-reconnecting").waitFor({ state: "detached", timeout: 30_000 }))));
  await wait(2500);
  if (process.env.SMOOTH_LOG) console.log(log);
  const lost = /没能接回[^\n]*/.exec(log)?.[0] ?? "", bad = /无法恢复[^\n]*/g.exec(log)?.[0] ?? "";
  for (const t of tables) {
    const g0 = t.guests[0];
    const why: string[] = [], after = await text(g0);
    if (!after) why.push("牌桌没了");
    if (await enter(g0) !== t.at) why.push("地址变了");
    if (await g0.locator(".party-reconnecting").count()) why.push("还在重连");
    if (await g0.getByTestId("restart-banner").count()) why.push("「正在更新」没收起");
    if (await g0.getByTestId("update-banner").count()) why.push("打到一半就提示更新");
    if (t.errors.length) why.push(t.errors[0]);
    if (process.env.SMOOTH_SHOT) await g0.screenshot({ path: `${process.env.SMOOTH_SHOT}/${t.game}.png` });
    // 回到房间后才提示
    await quiet(t.host.evaluate(() => 0));
    if (why.length) failed++;
    console.log(`${why.length ? "✗" : "✓"} ${t.game} ${t.started ? "已点开始" : "候场"} 停 ${gap}ms ${why.join("；")}${process.env.SMOOTH_TEXT ? `\n   前 ${t.before.slice(0, 110)}\n   后 ${after.slice(0, 110)}` : ""}`);
  }
  if (lost || bad) { failed++; console.log("✗", lost, bad); }
  await Promise.all(tables.flatMap(t => [t.host.context().close(), ...t.guests.map(g => g.context().close())]));
}
await browser.close(); await down(server); rmSync(data, { recursive: true, force: true });
console.log(failed ? `有 ${failed} 处没接好` : `${games.length} 款全部接回`);
process.exit(failed ? 1 : 0);
