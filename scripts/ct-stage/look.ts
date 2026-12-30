// 看版式：npx tsx scripts/ct-stage/look.ts 输出目录。CT_SIZE=宽x高 CT_BOTS=几个电脑 CT_MAX=秒。每种场面第一次出现时截图。先 build
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, openSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import type { CtSnapshot } from "../../packages/catan/src/protocol.ts";
import { listen, step } from "./play.ts";
const out = process.argv[2] ?? "/tmp/ct/look", [W, H] = (process.env.CT_SIZE ?? "390x844").split("x").map(Number), MAX = Number(process.env.CT_MAX ?? 55) * 1000, BOTS = Number(process.env.CT_BOTS ?? 3), PORT = 7100 + Math.floor(Math.random() * 800), base = `http://127.0.0.1:${PORT}`; mkdirSync(out, { recursive: true });
const data = mkdtempSync(join(tmpdir(), "ct-look-")), log = openSync(join(out, "server.log"), "w"), env: Record<string, string> = { ...(process.env as Record<string, string>), PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1", CT_PACE: process.env.CT_PACE ?? "0.5" }; for (const k of ["CT", "DBD", "PARTY"]) env[k + "_DATA_DIR"] = join(data, k.toLowerCase());
const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: ["ignore", log, log] }); process.on("exit", () => server.kill("SIGKILL")); for (let i = 0; i < 150; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* 还没起来 */ } await new Promise(r => setTimeout(r, 200)); }
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"], ...(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {}) }), p = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: W < 1000 ? 2 : 1, isMobile: W < 1000, hasTouch: W < 1000 })).newPage(), taken = new Map<string, number>(), did = new Map<string, number>(); let snap: CtSnapshot | null = null;
await p.addInitScript("globalThis.__name = f => f; try { localStorage.setItem('zl:nickname', '阿满'); } catch {}"); listen(p, s => { snap = s; }); p.on("pageerror", e => console.log("页面报错", e.stack)); p.on("console", m => { if (["error", "warning"].includes(m.type()) && !/status of 404|ERR_TUNNEL|GPU stall|software WebGL/.test(m.text())) console.log(m.type(), m.text().slice(0, 300)); });
const shot = async (n: string, max = 1) => { const k = taken.get(n) ?? 0; if (k >= max) return; taken.set(n, k + 1); await p.screenshot({ path: join(out, `${String(taken.size).padStart(2, "0")}-${n}${k ? "-" + k : ""}.png`) }).catch(() => {}); };
await p.goto(base + "/?game=ct"); await p.waitForTimeout(900); await shot("入口"); await p.getByRole("button", { name: "开一桌" }).click(); await p.getByTestId("ct-add-bot").first().waitFor(); for (let i = 0; i < BOTS; i++) { await p.getByTestId("ct-add-bot").first().click(); await p.waitForTimeout(250); } await shot("候场"); await p.getByTestId("ct-start").click(); const t0 = Date.now();
for (const n of [1200, 900, 900]) { await p.waitForTimeout(n); await shot("落岛", 3); }
while (Date.now() - t0 < MAX) {
  const s = snap as CtSnapshot | null, v = s?.view; if (!s || !v) { await p.waitForTimeout(200); continue; } if (v.win !== null) { await p.locator(".ct-end").waitFor({ timeout: 15_000 }).catch(() => {}); await p.waitForTimeout(700); await shot("结算"); break; }
  for (const [q, n] of [[".ct-reveal", "亮牌"], [".ct-award", "大奖"], [".ct-turn", "轮到你"], [".ct-sheet", "抽屉"], ["[data-testid=ct-yes]", "被问价"], [".ct-hand[data-picking]", "弃牌"], [".ct-build", "建造"], ["[data-testid=ct-deal]", "有人答应"], [".ct-reply", "回话"]] as const) if (!taken.has(n) && await p.locator(q).count()) { await p.waitForTimeout(q === ".ct-reveal" ? 420 : 200); await shot(n); }
  const a = await step(p, s, 0); if (a) { did.set(a, (did.get(a) ?? 0) + 1); if (["掷骰"].includes(a)) { for (const n of [350, 450, 500, 500]) { await p.waitForTimeout(n); await shot("掷骰", 8); } } else if (["settle", "city", "强盗", "路", "成交", "银行"].includes(a)) { await p.waitForTimeout(260); await shot(a, 2); await p.waitForTimeout(300); await shot(a, 2); } } else await p.waitForTimeout(120);
}
await shot("最后"); const v = (snap as CtSnapshot | null)?.view; console.log("第", v?.round, "轮", v?.seats.map(s => s.open).join(), "赢", v?.win, Object.fromEntries(did)); await browser.close(); server.kill("SIGKILL"); rmSync(data, { recursive: true, force: true }); process.exit(0);
