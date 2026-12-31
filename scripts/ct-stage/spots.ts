// 摆好局面再点，专查出过错的两步：npx tsx scripts/ct-stage/spots.ts 截图目录。默认是骑士赶强盗；CT_CASE=TB4（或 TB2、EP1 这类剧本号）是掷 7 自己弃牌，一口气连点，看会不会多选；CT_CASE=TB4 CT_BUY=1 是真人买发展牌。先 build
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "playwright";
import { topo } from "../../packages/catan/src/board.ts";
import { apply, setup, waiting, type State } from "../../packages/catan/src/engine.ts";
import { think } from "../../packages/catan/src/bot.ts";
import { touch } from "./play.ts";
const out = process.argv[2] ?? "/tmp/ct/chase", PORT = 7100 + Math.floor(Math.random() * 800), base = `http://127.0.0.1:${PORT}`, data = mkdtempSync(join(tmpdir(), "ct-chase-")); mkdirSync(out, { recursive: true });
const env: Record<string, string> = { ...(process.env as Record<string, string>), PORT: String(PORT), HOST: "127.0.0.1", CT_PACE: "0.05" }; for (const k of ["CT", "DBD", "PARTY"]) env[k + "_DATA_DIR"] = join(data, k.toLowerCase());
const up = async () => { const s = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: "ignore" }); for (let i = 0; i < 150; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* 还没起来 */ } await new Promise(r => setTimeout(r, 200)); } return s; };
let server = await up(); process.on("exit", () => server.kill("SIGKILL"));
const files = (d: string): string[] => readdirSync(d).flatMap(n => { const p = join(d, n); return statSync(p).isDirectory() ? files(p) : [p]; });
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"], ...(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {}) }), p: Page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage(), errors: string[] = []; p.on("pageerror", e => errors.push(e.message)); await p.addInitScript("globalThis.__name = f => f; try { localStorage.setItem('zl:nickname', '阿满'); } catch {}");
await p.goto(base + "/?game=ct"); await p.getByRole("button", { name: "开一桌" }).click(); for (let i = 0; i < 2; i++) { await p.getByTestId("ct-add-bot").first().click(); await p.waitForTimeout(300); }
const CASE = process.env.CT_CASE; if (!CASE) await p.getByTestId("ct-ck").click(); await p.waitForTimeout(400); await p.getByTestId("ct-start").click(); await p.locator(".ct-hand").waitFor(); await p.waitForTimeout(1500); server.kill("SIGTERM"); await new Promise(r => setTimeout(r, 1500)); server.kill("SIGKILL");
if (CASE) {
  const f = files(data).find(f => f.endsWith(".json") && readFileSync(f, "utf8").includes('"robber"'))!, room = JSON.parse(readFileSync(f, "utf8")), r = (n: number) => Math.floor(Math.random() * n), me = room.players.findIndex((x: { bot?: boolean }) => !x.bot), s: State = setup(3, { random: true, goal: 12, map: CASE as "TB4" }, r);
  while (s.phase === "setup") { const q = waiting(s)[0]; apply(s, q, think(s, q, r)!, r); }
  if (process.env.CT_BUY) {
    Object.assign(s, { phase: "main", back: "main", turn: me, seq: (room.state.seq ?? 0) + s.seq, discard: [] }); s.players[me].res = [1, 1, 3, 3, 3]; room.settings.map = CASE; room.state = s; writeFileSync(f, JSON.stringify(room)); server = await up(); await p.reload(); await p.getByTestId("ct-end").waitFor({ timeout: 25_000 }); await p.waitForTimeout(800); await p.screenshot({ path: join(out, "买牌-1.png") });
    await p.getByTestId("ct-dev").click({ timeout: 4000 }).catch(() => {}); await p.getByTestId("ct-buy").click({ timeout: 3000 }).catch(() => {}); await p.waitForTimeout(3500); await p.screenshot({ path: join(out, "买牌-2.png") }); const left = JSON.parse(readFileSync(f, "utf8")).state.players[me].res as number[]; console.log("买牌后剩", left.join(), left[4] === 2 ? "买到了" : "没买到", errors.length ? errors : ""); await browser.close(); server.kill("SIGKILL"); rmSync(data, { recursive: true, force: true }); process.exit(left[4] === 2 && !errors.length ? 0 : 1);
  }
  Object.assign(s, { phase: "discard", back: "main", discard: [me], seq: (room.state.seq ?? 0) + s.seq }); s.players[me].res = [5, 1, 1, 1, 1]; room.settings.map = CASE; room.state = s; writeFileSync(f, JSON.stringify(room));
  server = await up(); await p.reload(); const toss = p.getByTestId("ct-discard"); await toss.waitFor({ timeout: 25_000 }); await p.evaluate(() => { const one = (i: number, n: number) => { const e = document.querySelector<HTMLButtonElement>(`[data-testid=ct-res${i}]`)!; for (let k = 0; k < n; k++) e.click(); }; one(1, 6); one(0, 2); }); await p.waitForTimeout(400); await p.screenshot({ path: join(out, CASE + "-选牌.png") }); const said = await toss.innerText(); for (let i = 0; i < 6 && await toss.isDisabled(); i++) { await p.getByTestId("ct-res0").dispatchEvent("click"); await p.waitForTimeout(250); } await toss.click(); await toss.waitFor({ state: "detached", timeout: 5000 }).catch(() => {}); const stuck = await toss.count(); await p.screenshot({ path: join(out, CASE + "-弃完.png") });
  console.log(CASE, "连点后按钮写着", said, stuck ? "弃不掉" : "弃掉了", errors.length ? errors : ""); await browser.close(); server.kill("SIGKILL"); rmSync(data, { recursive: true, force: true }); process.exit(stuck || errors.length ? 1 : 0);
}
const file = files(data).find(f => f.endsWith(".json") && readFileSync(f, "utf8").includes('"ck"'))!; const room = JSON.parse(readFileSync(file, "utf8")), s = room.state, t = topo(s.board.hexes), h = s.board.robber < 0 ? 9 : s.board.robber, at = t.hv[h].filter((v: number) => v >= 19)[0], far = t.verts.map((_: unknown, i: number) => i).filter((v: number) => !t.hv[h].includes(v));
s.board.robber = h; const me = room.players.findIndex((x: { bot?: boolean }) => !x.bot); s.builds = [0, 1, 2].flatMap(q => [{ v: far[q * 9], by: q, city: true }]); s.builds.push({ v: t.hv[h].filter((v: number) => v !== at && !t.verts[at].vs?.includes(v)).at(-1), by: (me + 1) % 3, city: false });
Object.assign(s, { phase: "main", turn: me, step: 6, last: null, tick: 9, free: 0, round: 3, dice: [3, 5] }); s.ck.raids = 1; s.ck.knights = [{ v: at, by: me, lv: 1, on: true, up: -1, lit: 1 }]; s.players[me].res = s.players[me].res.map(() => 1); writeFileSync(file, JSON.stringify(room));
server = await up(); await p.reload(); await p.locator(".ct-hand").waitFor({ timeout: 20_000 }); await p.waitForTimeout(2500); await p.screenshot({ path: join(out, "1-开始.png") });
await p.getByTestId("ct-end").waitFor({ timeout: 25_000 }); await p.locator("button", { hasText: "骑士" }).last().click(); await p.waitForTimeout(1800);
await touch(p, "vert", at); await p.waitForTimeout(500); await p.screenshot({ path: join(out, "2-选中.png") });
await p.getByTestId("ct-chase").click({ timeout: 4000 }).catch(() => console.log("没点到赶强盗")); await p.waitForTimeout(1500); await p.screenshot({ path: join(out, "3-赶强盗.png") });
const down = await p.getByText("出错了").count(), there = await p.getByText("把强盗放这里").count(); console.log("骑士在", at, "强盗在", h, "页面报错", errors.length ? errors : "无", "崩溃页", down, "到了放强盗那一步", there); await browser.close(); server.kill("SIGKILL"); rmSync(data, { recursive: true, force: true }); process.exit(errors.length || down || !there ? 1 : 0);
