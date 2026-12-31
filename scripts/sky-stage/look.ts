// 看某个局面长什么样：电脑先替两边走若干步，存成房间文件，再打开网页截图。先 vite build。
//   npx tsx scripts/sky-stage/look.ts 输出目录 尺寸 场面…    场面写成 航线:步数[:点什么+点什么]。步数写 L 停在候场，写 W / X 是飞成 / 失败的结算。点 #n 是第 n 颗骰子，=x 是位置 x，其他是 data-testid 或文字
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { apply, perksFor, scenario, setup, waiting, type State } from "../../packages/sky-team/src/engine.ts";
import { decide, PERK_ORDER } from "../../packages/sky-team/src/bot.ts";
import { SKY_DEFAULT } from "../../packages/sky-team/src/protocol.ts";
import { viewFor } from "../../packages/sky-team/src/view.ts";
const [out, size, ...scenes] = process.argv.slice(2), [W, H] = size.split("x").map(Number), data = mkdtempSync(join(tmpdir(), "sky-look-")), PORT = 7900 + Math.floor(Math.random() * 900), base = `http://127.0.0.1:${PORT}`, MINE = process.env.SKY_SEAT ? +process.env.SKY_SEAT : 0; mkdirSync(out, { recursive: true }); mkdirSync(join(data, "sky"));
let seed = Number(process.env.SKY_SEED ?? 11); const rng = (n: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % n; };
function grow(id: string, steps: string): State {
  const S = scenario(id), want = Number(steps); let best!: State; for (let t = 0; t < 400; t++) {
    const s = setup({ id, perks: PERK_ORDER.filter(k => perksFor(S).includes(k)).slice(0, S.pick), seconds: S.mods.includes("realtime") ? 60 : 0, mute: false }, rng); best ??= s;
    for (let i = 0; i < 600 && s.step !== "over"; i++) { const w = waiting(s)[0]; if (Number.isFinite(want) && i >= want && w === MINE && (want === 0 || s.step !== "talk")) return s; const m = decide(viewFor(s, w), w); if (!m) break; apply(s, w, m, rng); }
    if (steps === "W" ? s.result?.win : steps === "X" ? s.result && !s.result.win && s.alt > 2 : false) return s; }
  console.log("没走到想要的场面"); return best;
}
const CODES = ["AAAA", "BBBB", "CCCC", "DDDD", "EEEE", "FFFF", "GGGG", "HHHH", "JJJJ", "KKKK", "LLLL", "MMMM"], now = Date.now();
scenes.forEach((x, i) => { if (x === "entry") return; const [id, steps] = x.split(":"), code = CODES[i], s = steps === "L" ? null : grow(id, steps), players = [{ id: "p0", name: "阿满", token: "tok0" }, { id: "p1", name: "电脑·山雀", token: "tok1", bot: true }]; if (MINE) players.reverse();
  writeFileSync(join(data, "sky", code + ".json"), JSON.stringify({ schema: 1, code, createdAt: now, updatedAt: now, version: 3, hostId: "p0", players, crew: players.map(p => p.id), state: s, settings: { ...SKY_DEFAULT, id, perks: PERK_ORDER.filter(k => perksFor(scenario(id)).includes(k)).slice(0, scenario(id).pick) }, match: 1, cleared: ["YUL-green"], tries: { "YUL-green": 2 }, log: [], says: [] })); });
const env: Record<string, string> = { ...(process.env as Record<string, string>), PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1" }; for (const k of ["SKY", "ED", "DBD", "PARTY"]) env[k + "_DATA_DIR"] = join(data, k.toLowerCase());
const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: process.env.SKY_LOG ? "inherit" : "ignore" }); process.on("exit", () => server.kill("SIGKILL")); for (let i = 0; i < 150; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* 还没起来 */ } await new Promise(r => setTimeout(r, 200)); }
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME ?? "/opt/pw-browsers/chromium" });
await Promise.all(scenes.map(async (x, i) => {
  const c = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: Number(process.env.SKY_DPR ?? 1), isMobile: W < 900, hasTouch: true }), p = await c.newPage(); p.on("pageerror", e => console.log("报错", x, e.message)); await p.addInitScript("globalThis.__name = f => f"); await p.addInitScript(([k, v]) => { localStorage.setItem(k, v); localStorage.setItem("zl:nickname", "阿满"); }, ["sky-seat-" + CODES[i], "tok0"]);
  await p.goto(x === "entry" ? `${base}/?game=sky` : `${base}/?game=sky&room=${CODES[i]}`); await p.locator(".sky-table, .sky-final, .sky-lounge").first().waitFor({ timeout: 20_000 }); await p.waitForTimeout(900);
  const [, , ...tap] = x.split(":"); for (const t of tap.join(":").split("+").filter(Boolean)) { const l = t[0] === "#" ? p.getByTestId("sky-die").nth(+t.slice(1)) : t[0] === "=" ? t === "=" ? p.locator(".sky-spot[data-lit]").first() : p.getByTestId("sky-spot-" + t.slice(1)) : await p.getByTestId(t).count() ? p.getByTestId(t) : p.getByText(t); await l.first().click({ timeout: 3000 }).catch(e => console.log("点不到", t, String(e).split("\n")[0])); await p.waitForTimeout(350); }
  await p.waitForTimeout(Number(process.env.SKY_WAIT ?? 300)); await p.screenshot({ path: join(out, `${i}-${x.replace(/[^\w-]/g, "_")}-${W}.png`) });
  const bad = await p.evaluate(() => { const l: string[] = []; if (document.documentElement.scrollWidth > innerWidth) l.push("横向出屏"); for (const q of [".sky-tray", ".sky-acts", ".sky-dock", ".sky-panel-box"]) { const r = document.querySelector(q)?.getBoundingClientRect(); if (r && r.width && (r.bottom > innerHeight + 1 || r.right > innerWidth + 1 || r.left < -1)) l.push(q + "出屏"); } return l; }); if (bad.length) console.log(x, W, bad.join("、")); await c.close();
}));
await browser.close(); server.kill("SIGKILL"); rmSync(data, { recursive: true, force: true }); process.exit(0);
