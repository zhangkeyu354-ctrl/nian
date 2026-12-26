// 方鸟卡死检查：先 npm run build。专门捣乱，每次捣完都不许刷新，桌面必须自己缓过来、还能接着出牌。
//   丢回音：出牌后服务器的回应全丢；断线：连接被掐断再放开；入座失败：连上了却一直接不回座位；
//   连点：同一下点很多次；拖到一半：拖着牌时换人、来第二根手指；切后台：演到一半切走再回来；
//   重启：服务器关掉再开，存档里的版本号还变小了；声音坏了：放声音的接口一碰就报错。
// FN_STUCK=断线,重启 只跑几种，PW_CHROME 换浏览器。
import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page, type WebSocketRoute } from "playwright";
import { LOOKS, room } from "./fn-fixtures.ts";

type Trick = { mute: boolean; noJoin: boolean; ws: WebSocketRoute | null };
type Case = { init?: string; run: (p: Page, t: Trick, code: string, port: number) => Promise<void> };
const only = process.env.FN_STUCK?.split(","), first = 7900 + Math.floor(Math.random() * 60) * 10, dir = mkdtempSync(join(tmpdir(), "fn-stuck-")), shots = process.env.FN_OUT; if (shots) mkdirSync(shots, { recursive: true });
const servers = new Map<number, ChildProcess>(); process.on("exit", () => { for (const s of servers.values()) s.kill("SIGKILL"); });
async function serve(port: number) {
  const data = join(dir, String(port)), env: Record<string, string> = { ...process.env as Record<string, string>, PORT: String(port), HOST: "127.0.0.1", WT_DISABLE: "1", FN_PACE: ".5", FN_DATA_DIR: join(data, "fn") }; mkdirSync(env.FN_DATA_DIR, { recursive: true }); for (const k of ["DBD", "PARTY"]) env[k + "_DATA_DIR"] = join(data, k.toLowerCase());
  const log = openSync(join(data, "server.log"), "a"); servers.set(port, spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: ["ignore", log, log] }));
  for (let i = 0; i < 200; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/api/health`)).ok) return; } catch { /* 还没起来 */ } await new Promise(r => setTimeout(r, 200)); } throw Error("服务器没起来");
}
const stop = (port: number) => new Promise<void>(done => { const s = servers.get(port)!; s.once("exit", () => done()); s.kill("SIGKILL"); });
const table = '.fn-table[data-step="lay"]', mine = (p: Page) => p.locator(table + " .fn-hand[data-can]").waitFor({ timeout: 45_000 });
/** 点一种鸟，挑能带走最多的地方，按下去 */
async function lay(p: Page, times = 1) {
  const piles = p.locator(".fn-hand .fn-stack"); for (let i = 0; i < await piles.count(); i++) { await piles.nth(i).click({ timeout: 4000 }); const good = p.locator(".fn-end[data-n]").first(); if (await good.count()) { await good.tap({ timeout: 4000 }); break; } if (i === await piles.count() - 1) await p.locator(".fn-end").first().tap({ timeout: 4000 }); else await piles.nth(i).click(); }
  const b = p.getByTestId("fn-lay"); if (times === 1) await b.tap({ timeout: 4000 }); else await b.evaluate((e, n) => { for (let i = 0; i < n; i++) (e as HTMLElement).click(); }, times);
}
const state = (p: Page) => p.locator(".fn-table").evaluate(e => [...e.querySelectorAll(".fn-fence [data-c]:not([data-ghost])")].map(x => (x as HTMLElement).dataset.c).join() + "|" + [...e.querySelectorAll(".fn-home > b")].map(x => x.textContent).join());
/** 不刷新，等到又轮到自己，再出一次牌，桌面必须跟着变 */
async function alive(p: Page) {
  for (let turn = 0; turn < 2; turn++) {
    const end = Date.now() + 60_000; while (await p.locator(".fn-offline").count() || !await p.locator(table + " .fn-hand[data-can]").count()) { if (await p.locator(".fn-finale").count()) return; if (Date.now() > end) throw Error(await p.locator(".fn-offline").count() ? "一直写着网络断了" : "一分钟都没等到能出牌"); for (const id of ["fn-draw", "fn-take", "fn-pass"]) { const b = p.getByTestId(id); if (await b.count() && await b.isEnabled().catch(() => false)) await b.click({ timeout: 800 }).catch(() => {}); } const yes = p.locator(".fn-two .main"); if (await yes.count()) await yes.click({ timeout: 800 }).catch(() => {}); await p.waitForTimeout(150); }
    if (await p.locator(".fn-drag").count()) throw Error("拖着的牌还挂在屏幕上"); 
    const was = await state(p); await lay(p); for (let i = 0; i < 80 && await state(p) === was; i++) await p.waitForTimeout(100); if (await state(p) === was) throw Error("出了牌，桌面没动");
  }
}
const cases: Record<string, Case> = {
  丢回音: { run: async (p, t) => { await mine(p); t.mute = true; await lay(p); await p.waitForTimeout(1500); t.mute = false; } },
  断线: { run: async (p, t) => { await mine(p); await lay(p); await t.ws!.close(); await p.waitForTimeout(300); await p.context().setOffline(true); await p.waitForTimeout(4000); await p.context().setOffline(false); } },
  入座失败: { run: async (p, t) => { await mine(p); t.noJoin = true; await t.ws!.close(); await p.waitForTimeout(16_000); t.noJoin = false; } },
  连点: { run: async p => { await mine(p); await lay(p, 12); } },
  拖到一半: { run: async p => {
    await mine(p); const hit = await p.locator(".fn-stack").first().evaluate(e => { const r = e.getBoundingClientRect(), at = (type: string, id: number, dx: number, dy: number, to: Element = e) => to.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: id, pointerType: "touch", button: 0, clientX: r.x + 20 + dx, clientY: r.y + 20 + dy })); e.setPointerCapture = () => {}; at("pointerdown", 1, 0, 0); at("pointermove", 1, 10, -30); at("pointermove", 1, 10, -80); at("pointerdown", 2, 5, 5); at("pointerup", 2, 5, 5); return true; });
    if (!hit) throw Error("没拖起来"); await p.waitForTimeout(200); await p.locator(".fn-stack").first().evaluate(e => { const r = e.getBoundingClientRect(); e.dispatchEvent(new PointerEvent("pointercancel", { bubbles: true, pointerId: 1, pointerType: "touch", clientX: r.x, clientY: r.y })); }); await p.waitForTimeout(200); } },
  切后台: { run: async p => { await mine(p); await lay(p); const flip = (h: boolean) => p.evaluate(h => { Object.defineProperty(document, "hidden", { configurable: true, get: () => h }); Object.defineProperty(document, "visibilityState", { configurable: true, get: () => h ? "hidden" : "visible" }); document.dispatchEvent(new Event("visibilitychange")); }, h); for (let i = 0; i < 4; i++) { await flip(true); await p.waitForTimeout(500); await flip(false); await p.waitForTimeout(350); } } },
  重启: { run: async (p, _, code, port) => { await mine(p); await lay(p); await p.waitForTimeout(700); await stop(port); const file = join(dir, String(port), "fn", code + ".json"), f = JSON.parse(readFileSync(file, "utf8")); f.version = 1; writeFileSync(file, JSON.stringify(f)); await serve(port); } },
  声音坏了: { init: "for (const k of ['createBufferSource','resume']) AudioContext.prototype[k] = () => { throw Error('坏了'); }; Element.prototype.animate = () => { throw Error('坏了'); };", run: async p => { await mine(p); await lay(p); } },
};
const names = Object.keys(cases).filter(k => !only || only.includes(k)), browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {}), out: string[] = []; let bad = 0;
async function one(name: string, i: number) {
  const c = cases[name], port = first + i, from = Date.now(); let p: Page | undefined;
  try {
    mkdirSync(join(dir, String(port), "fn"), { recursive: true }); const code = room(join(dir, String(port), "fn"), LOOKS.三人(), true); await serve(port);
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), t: Trick = { mute: false, noJoin: false, ws: null }; p = await ctx.newPage(); const errors: string[] = []; p.on("pageerror", e => errors.push((e.stack ?? e.message).slice(0, 200)));
    await p.addInitScript("globalThis.__name = f => f"); await p.addInitScript(([k, v]) => localStorage.setItem(k, v), ["fn-seat-" + code, "seat-token-" + code + "0"]); if (c.init) await p.addInitScript(c.init);
    await p.routeWebSocket(/socket\.io/, ws => { t.ws = ws; const up = ws.connectToServer(); ws.onMessage(m => { if (t.noJoin && String(m).includes("fn:join")) return; up.send(m); }); up.onMessage(m => { if (t.mute && /^4[23]/.test(String(m))) return; ws.send(m); }); });
    await p.goto(`http://127.0.0.1:${port}/?game=fn&room=${code}`); await p.locator(".fn-table").waitFor({ timeout: 20_000 }); let loads = 0; p.on("load", () => loads++);
    await c.run(p, t, code, port); await alive(p); if (loads) throw Error("页面自己刷新了"); /* 故意弄坏的不算 */ const real = errors.filter(x => !x.includes("坏了")); if (real.length) throw Error("页面报错：" + real[0]); out.push(`✓ ${name}（${Math.round((Date.now() - from) / 1000)} 秒）`);
  } catch (e) { bad++; out.push(`✗ ${name}：${String(e instanceof Error ? e.message : e).slice(0, 260)}`); if (shots) await p?.screenshot({ path: `${shots}/卡住-${name}.png` }).catch(() => {}); }
  await p?.context().close(); servers.get(port)?.kill("SIGKILL");
}
for (let i = 0; i < names.length; i += 4) await Promise.all(names.slice(i, i + 4).map((k, j) => one(k, i + j)));
await browser.close(); console.log(out.join("\n")); rmSync(dir, { recursive: true, force: true }); process.exit(bad ? 1 : 0);
