// 摆一个指定的局面看版式：先 build，再 npx tsx scripts/mt-stage/look.ts 输出目录
// LOOK_PARTY=1 派对房；LOOK_BOTS 电脑数；LOOK_SIZE 逗号分隔的宽x高；LOOK_TRAPS 自己的陷阱数；LOOK_HAND 手牌数；LOOK_PICK 选中哪张牌（编号）
import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { CARDS } from "../../packages/muffin-time/src/cards.ts";
const E = process.env, out = process.argv[2] ?? "/tmp/mt-look", sizes = (E.LOOK_SIZE ?? "390x844").split(",").map(s => s.split("x").map(Number) as [number, number]), PORT = 7900 + Math.floor(Math.random() * 90), base = `http://127.0.0.1:${PORT}`, data = mkdtempSync(join(tmpdir(), "mt-look-")), dir = join(data, "mt");
mkdirSync(out, { recursive: true }); let server: ChildProcess;
const up = async () => { server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env: { ...E, PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1", MT_DATA_DIR: dir, PARTY_DATA_DIR: join(data, "party"), DBD_DATA_DIR: join(data, "dbd") }, stdio: "ignore" }); for (let i = 0; i < 300; i++) { try { if ((await fetch(base + "/api/health")).ok) return; } catch { /* 还没起来 */ } await new Promise(r => setTimeout(r, 200)); } };
const down = () => new Promise(r => { const old = server; old.once("exit", r); old.kill("SIGTERM"); setTimeout(() => old.exitCode === null && old.kill("SIGKILL"), 3000); });
await up(); const browser = await chromium.launch({ executablePath: E.PW_CHROME ?? "/usr/bin/google-chrome" }), p = await (await browser.newContext({ viewport: { width: sizes[0][0], height: sizes[0][1] }, deviceScaleFactor: 2, hasTouch: true })).newPage(); await p.addInitScript("globalThis.__name = f => f");
const snap = async (name: string) => { for (const [w, h] of sizes) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(500); await p.screenshot({ path: `${out}/${name}-${w}x${h}.png` }); } };
if (E.LOOK_PARTY) { await p.goto(base); await p.evaluate(() => localStorage.setItem("party-name", "阿满")); await p.goto(base + "/?party=new"); await p.locator(".party-lobby").waitFor(); await p.locator('.party-games button[data-game="mt"]').click(); await p.locator(".party-detail .party-start-button").click(); await p.getByRole("button", { name: "我看懂了" }).click({ timeout: 6000 }).catch(() => {}); await p.locator(".mt-crew").waitFor(); }
else { await p.goto(base + "/?game=mt"); await p.getByLabel("昵称").fill("阿满"); await p.getByRole("button", { name: "开一桌" }).click(); await p.getByTestId("mt-code").waitFor(); }
for (let i = 0; i < Number(E.LOOK_BOTS ?? 1); i++) { await p.getByTestId("mt-add-bot").click(); await p.waitForTimeout(150); }
await snap("候场"); await p.getByTestId("mt-start").click(); await p.locator(".mt-hand button").first().waitFor(); await p.waitForTimeout(600); await down();
const f = join(dir, readdirSync(dir).find(x => x.endsWith(".json"))!), room = JSON.parse(readFileSync(f, "utf8")), key = Object.keys(room).find(k => room[k]?.deck)!, s = room[key], take = (n: number, ok: (c: number) => boolean) => { const g: number[] = []; for (let i = 0; i < s.deck.length && g.length < n;) if (ok(s.deck[i])) g.push(s.deck.splice(i, 1)[0]); else i++; return g; };
const pick = E.LOOK_PICK ? CARDS.findIndex(c => c.id === E.LOOK_PICK) : -1; if (pick >= 0) { s.deck = s.deck.filter((c: number) => c !== pick); for (const h of s.hands) { const i = h.indexOf(pick); if (i >= 0) h.splice(i, 1); } s.hands[0].unshift(pick); }
const want = Number(E.LOOK_HAND ?? 7); s.hands[0].push(...take(Math.max(0, want - s.hands[0].length), () => true)); s.hands[0].length = Math.min(want, s.hands[0].length); s.traps[0] = take(Number(E.LOOK_TRAPS ?? 0), c => CARDS[c].kind === "trap").map(c => ({ c, up: false })); s.turn = 0; s.ask = null; s.q = []; s.must = s.must.map(() => false);
writeFileSync(f, JSON.stringify(room)); await up(); await p.reload(); await p.locator(".mt-hand button").first().waitFor({ timeout: 20_000 }); await p.waitForTimeout(700); await snap("局中");
if (pick >= 0) { await p.getByTestId("mt-c" + pick).click(); await p.waitForTimeout(200); const o = p.locator(".mt-dock .mt-seg button"); if (await o.count()) await o.first().click(); await snap("选牌"); }
await browser.close(); await down(); rmSync(data, { recursive: true, force: true }); process.exit(0);
