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
async function person(name: string) {
  const c = await browser.newContext({ viewport: { width: 390, height: 740 }, isMobile: true, hasTouch: true });
  await c.addInitScript(n => { try { if (!localStorage.getItem("zl:nickname")) { localStorage.setItem("zl:nickname", n); localStorage.setItem("party-name", n); } } catch { /* 忽略 */ } }, name);
  const p = await c.newPage(); p.setDefaultTimeout(20_000); return p;
}
type Table = { game: string; host: Page; guests: Page[]; errors: string[]; started: boolean; before: string; at: string };
async function open(game: string): Promise<Table> {
  const host = await person("房主甲"), guest = await person("客人乙"), guests = [guest], errors: string[] = [];
  const track = (p: Page) => p.on("pageerror", e => errors.push(String(e).slice(0, 160)));
  track(host); track(guest);
  await host.goto(base + "/?party=new", { waitUntil: "domcontentloaded" });
  await host.locator(".party-lobby").waitFor();
  const partyCode = new URL(host.url()).searchParams.get("party")!;
  await guest.goto(base + "/?party=" + partyCode, { waitUntil: "domcontentloaded" }); await guest.locator(".party-lobby").waitFor();
  await host.locator(`.party-games button[data-game="${game}"]`).click();
  const bots = host.locator(".party-bots-option input[type=checkbox]"); if (await bots.count()) await quiet(bots.first().check({ timeout: 1500 }));
  // 不支持人机补位且人数不够时，自动补齐真人玩家进房间
  const shortNote = host.locator(".party-short-note");
  if (await shortNote.count()) {
    const m = /还差\s*(\d+)\s*人/.exec(await shortNote.first().innerText());
    const need = m ? Number(m[1]) : 0;
    const names = ["客人丙", "客人丁", "客人戊", "客人己"];
    for (let k = 0; k < need && k < names.length; k++) {
      const extra = await person(names[k]); track(extra); guests.push(extra);
      await extra.goto(base + "/?party=" + partyCode, { waitUntil: "domcontentloaded" }); await extra.locator(".party-lobby").waitFor();
    }
    if (need > 0) await wait(400);
  }
  await host.locator(".party-detail .party-start-button").click();
  await Promise.all([host, ...guests].map(p => p.locator(".party-game").waitFor({ state: "attached" })));
  await Promise.all([host, ...guests].map(p => quiet(p.locator(".party-game").getByText("正在进入游戏").waitFor({ state: "detached", timeout: 10_000 }))));
  if (game === "rt") {
    await quiet(guests[0].getByTestId("rt-ready").click({ timeout: 10_000 }));
    await quiet(host.locator('[data-testid="rt-start"]:not([disabled])').click({ timeout: 10_000 }));
    const started = await quiet(guests[0].locator(".rt-app[data-playing]").waitFor({ timeout: 10_000 }));
    await wait(2500);
    return { game, host, guests, errors, started, before: "", at: "" };
  }
  if (game === "cn") {
    for (const [idx, p] of [host, ...guests].entries()) await quiet(p.getByRole("button", { name: idx % 2 === 0 ? "加入红队" : "加入蓝队" }).click({ timeout: 3000 }));
    await wait(500);
    const started = await quiet(host.locator('[data-testid="cn-start"]:not([disabled])').click({ timeout: 5000 }));
    await wait(2500);
    return { game, host, guests, errors, started, before: "", at: "" };
  }
  if (game === "pkm") {
    await wait(2000);
    const sel = host.getByLabel("先手玩家");
    await sel.waitFor({ timeout: 8000 });
    const val = await sel.evaluate((el: HTMLSelectElement) => [...el.options].find(o => o.value)?.value ?? "");
    if (val) await sel.selectOption(val);
    await wait(500);
    const started = await quiet(host.getByRole("button", { name: "开始游戏" }).click({ timeout: 5000 }));
    await wait(2500);
    return { game, host, guests, errors, started, before: "", at: "" };
  }
  if (game === "bf") {
    await wait(2000);
    for (const [idx, p] of [host, ...guests].entries()) {
      await p.locator('[data-testid^="bf-race-"]').nth(idx).evaluate(el => (el as HTMLElement).click());
      await p.locator('[data-testid^="bf-race-"].on').waitFor({ timeout: 5000 });
      await p.locator('[data-testid^="bf-cls-"]').nth(idx).evaluate(el => (el as HTMLElement).click());
      await p.locator('[data-testid^="bf-cls-"].on').waitFor({ timeout: 5000 });
    }
    await wait(600);
    await host.locator('[data-testid="bf-start"]:not([disabled])').waitFor({ timeout: 5000 });
    await host.locator('[data-testid="bf-start"]').evaluate(el => (el as HTMLElement).click());
    await wait(2500);
    return { game, host, guests, errors, started: true, before: "", at: "" };
  }
  if (game === "xb") {
    await wait(2000);
    for (const p of [host, ...guests]) {
      for (let step = 0; step < 3; step++) {
        if (await quiet(p.getByRole("button", { name: /下一页|懂了，开播吧/ }).first().click({ timeout: 800 }))) await wait(200);
        else break;
      }
    }
    await wait(500);
    const started = await quiet(host.locator('[data-testid="xb-start"]:not([disabled])').click({ timeout: 5000 }));
    await wait(2500);
    return { game, host, guests, errors, started, before: "", at: "" };
  }
  if (game === "dbd") {
    await wait(1500);
    await quiet(host.getByTestId("side-killer").click({ timeout: 3000 }));
    for (const p of guests) await quiet(p.getByTestId("side-survivor").click({ timeout: 3000 }));
    await wait(500);
    const started = await quiet(host.locator('[data-testid="start-draft"]:not([disabled])').click({ timeout: 4000 }));
    await wait(2500);
    return { game, host, guests, errors, started, before: "", at: "" };
  }
  await wait(2500);
  for (const p of [...guests, host]) {
    await quiet(p.getByRole("button", { name: /我看懂了|懂了，开播吧|跳过/ }).first().click({ timeout: 1200 }));
    await quiet(p.getByRole("button", { name: /准备好了|^准备/ }).first().click({ timeout: 2500 }));
  }
  await wait(1000);
  const start = host.locator('[data-testid="sk-start"], [data-testid="lc-start"], [data-testid="uc-start"], [data-testid="xb-start"]').or(
    host.getByRole("button", { name: /^\W*(开始|开门营业|出发|发牌|起航|开局|发身份|进入游戏|开船|开吃|发出密信)/ })
  ).first();
  const started = await quiet(start.click({ timeout: 3500 }));
  await wait(3000);
  return { game, host, guests, errors, started, before: "", at: "" };
}
let server = await up(process.env.SMOOTH_FROM ?? root, "aaaaaaa"), failed = 0;
let games = process.argv[2]?.split(",").filter(Boolean);
if (!games?.length) {
  const probe = await person("探"); await probe.goto(base + "/?party=new", { waitUntil: "domcontentloaded" });
  await quiet(probe.getByRole("button", { name: "创建文字房" }).click()); await probe.locator(".party-lobby").waitFor();
  games = await probe.$$eval(".party-games button[data-game]", bs => bs.map(x => x.getAttribute("data-game")!));
  await probe.context().close();
}
for (let i = 0; i < games.length; i += batch) {
  const tables: Table[] = [];
  for (const g of games.slice(i, i + batch)) {
    const t = await open(g).catch(e => { failed++; console.log(`✗ ${g} 没能开局：${String(e).split("\n").slice(0, 4).join(" | ")}`); return null; });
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
