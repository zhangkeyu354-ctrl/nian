// 百万美金卡死检查：先 npm run build。专门捣乱，每次捣完都不许刷新，桌面必须自己缓过来、还能接着操作。
//   丢回音、断线、入座失败、连点、切后台、重启（存档版本号还变小）、连着重启、声音坏了（放声音和动画的接口一碰就报错）。
// BW_STUCK=断线,重启 只跑几种，BW_OUT 存出事时的截图。
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Page, type WebSocketRoute } from "playwright";
import { LOOKS, room } from "./bw-fixtures.ts";
import { chrome, folder, serve } from "./bw-server.ts";

type Server = Awaited<ReturnType<typeof serve>>;
type Trick = { mute: boolean; noJoin: boolean; ws: WebSocketRoute | null; dir: string; code: string; server: Server };
type Case = { init?: string; run: (p: Page, t: Trick) => Promise<void> };
const only = process.env.BW_STUCK?.split(","), shots = process.env.BW_OUT; if (shots) mkdirSync(shots, { recursive: true });
const FAST = { NODE_ENV: "test", BW_FAST: "3" }, over = (p: Page) => p.getByTestId("bw-finale").count();
const step = (p: Page) => p.locator(".bw-table").getAttribute("data-step").then(Number);
/** 让过一步：问到自己什么就随便答一个 */
const nudge = (p: Page) => p.evaluate(() => { const q = (s: string) => document.querySelector<HTMLButtonElement>(s + ":not([disabled])"); if (q(".bw-pick li button[aria-pressed='false']") && !q("[data-testid='bw-choose']")) q(".bw-pick li button[aria-pressed='false']")!.click(); else (q("[data-testid='bw-choose']") ?? q("[data-testid='bw-say-none']") ?? q("[data-testid='bw-no']") ?? q("[data-testid^='bw-name-']") ?? q("[data-testid^='bw-steal-']") ?? q("[data-testid='bw-next']"))?.click(); });
/** 等到能谈判 */
async function mine(p: Page) {
  for (let i = 0; i < 700; i++) { if (await over(p)) return; if (await p.locator('.bw-app:not(:has(.bw-offline)) .bw-table[data-phase="talk"] [data-testid="bw-ready"][aria-pressed="false"]:not([disabled])').count()) return; await nudge(p); await p.waitForTimeout(70); }
  throw Error(await p.locator(".bw-offline").count() ? "一直写着网络断了" : "等不到能操作");
}
const poke = (p: Page, id: string, times = 1) => p.locator(`[data-testid^="${id}"]`).first().evaluate((e, n) => { for (let i = 0; i < n; i++) (e as HTMLButtonElement).click(); }, times);
/** 不刷新：再谈一次，出一个价，点谈完，桌面要往下走，钱不能留在半空 */
async function alive(p: Page) {
  await mine(p); if (await over(p)) return; const can = p.locator("button.bw-seat[data-can]"); if (await can.count()) { await can.first().tap(); await p.getByTestId("bw-bid").waitFor({ timeout: 3000 }); await p.getByRole("button", { name: "返回", exact: true }).tap(); } const was = await step(p); await poke(p, "bw-ready");
  for (let i = 0; i < 200 && !await over(p) && await step(p) === was; i++) await p.waitForTimeout(50); if (!await over(p) && await step(p) === was) throw Error("点了谈完，桌面没动"); await p.waitForTimeout(1200); await mine(p); if (await p.locator(".bw-wad").count()) { await p.waitForTimeout(1500); if (await p.locator(".bw-wad").count()) throw Error("钱留在半空"); }
}
const flip = (p: Page, h: boolean) => p.evaluate(h => { Object.defineProperty(document, "hidden", { configurable: true, get: () => h }); Object.defineProperty(document, "visibilityState", { configurable: true, get: () => h ? "hidden" : "visible" }); document.dispatchEvent(new Event("visibilitychange")); }, h);
const restart = async (p: Page, t: Trick) => { await t.server.stop(); const file = join(t.dir, "bw", t.code + ".json"), f = JSON.parse(readFileSync(file, "utf8")); f.version = 1; writeFileSync(file, JSON.stringify(f)); t.server = await serve(t.dir, FAST, t.server.port); };
const calmStart = () => { const l = LOOKS.谈判4(); l.left = 20_000; return l; };
const cases: Record<string, Case> = {
  丢回音: { run: async (p, t) => { await mine(p); t.mute = true; await poke(p, "bw-ready"); await p.waitForTimeout(2500); t.mute = false; } },
  断线: { run: async (p, t) => { await mine(p); await t.ws!.close(); await p.waitForTimeout(300); await p.context().setOffline(true); await p.waitForTimeout(4000); await p.context().setOffline(false); } },
  入座失败: { run: async (p, t) => { await mine(p); t.noJoin = true; await t.ws!.close(); await p.waitForTimeout(15_000); t.noJoin = false; } },
  连点: { run: async p => { await mine(p); await poke(p, "bw-take-", 12); await p.waitForTimeout(500); const all = await p.getByTestId("bw-cash").textContent(); await p.waitForTimeout(700); if (!["15M", all].includes(await p.getByTestId("bw-cash").textContent())) throw Error("连点多收了钱"); } },
  切后台: { run: async p => { await mine(p); for (let i = 0; i < 4; i++) { await flip(p, true); await p.waitForTimeout(400); await flip(p, false); await p.waitForTimeout(300); } } },
  重启: { run: async (p, t) => { await mine(p); await restart(p, t); await p.waitForTimeout(500); await p.locator(".bw-app:not(:has(.bw-offline))").waitFor({ timeout: 20_000 }); } },
  连着重启: { run: async (p, t) => { await mine(p); await poke(p, "bw-open-ask-"); await restart(p, t); await p.waitForTimeout(1200); await restart(p, t); await p.waitForTimeout(1200); } },
  声音坏了: { init: "for (const k of ['createBufferSource','resume','createOscillator']) AudioContext.prototype[k] = () => { throw Error('坏了'); }; Element.prototype.animate = () => { throw Error('坏了'); }; navigator.vibrate = () => { throw Error('坏了'); };", run: async p => { await mine(p); } },
};
const names = Object.keys(cases).filter(k => !only || only.includes(k)), browser = await chromium.launch(chrome()), out: string[] = []; let bad = 0; const first = 7300 + Math.floor(Math.random() * 230) * 10;
async function one(name: string, i: number) {
  const c = cases[name], dir = folder(), from = Date.now(); let p: Page | undefined, t: Trick | undefined;
  try {
    const code = room(join(dir, "bw"), calmStart()); t = { mute: false, noJoin: false, ws: null, dir, code, server: await serve(dir, FAST, first + i) }; const k = t;
    p = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })).newPage(); const errors: string[] = []; p.on("pageerror", e => errors.push((e.stack ?? e.message).slice(0, 200)));
    await p.addInitScript("globalThis.__name = f => f"); await p.addInitScript(([k, v]) => localStorage.setItem(k, v), ["bw-seat-" + code, `seat-token-${code}-0`]); if (c.init) await p.addInitScript(c.init);
    await p.routeWebSocket(/socket\.io/, ws => { k.ws = ws; const up = ws.connectToServer(); ws.onMessage(m => { if (k.noJoin && String(m).includes("bw:join")) return; up.send(m); }); up.onMessage(m => { if (k.mute && /^4[23]/.test(String(m))) return; ws.send(m); }); });
    await p.goto(`${t.server.base}/?game=bw&room=${code}`); await p.locator(".bw-table").waitFor({ timeout: 20_000 }); let loads = 0; p.on("load", () => loads++);
    await c.run(p, t); await alive(p); if (loads) throw Error("页面自己刷新了"); const real = errors.filter(x => !x.includes("坏了")); if (real.length) throw Error("页面报错：" + real[0]); out.push(`✓ ${name}（${Math.round((Date.now() - from) / 1000)} 秒）`);
  } catch (e) { bad++; out.push(`✗ ${name}：${String(e instanceof Error ? e.message : e).slice(0, 260)}`); if (shots) await p?.screenshot({ path: `${shots}/卡住-${name}.png` }).catch(() => {}); }
  await p?.context().close(); await t?.server.stop(); rmSync(dir, { recursive: true, force: true });
}
for (let i = 0; i < names.length; i += 4) await Promise.all(names.slice(i, i + 4).map((k, j) => one(k, i + j)));
await browser.close(); console.log(out.join("\n")); process.exit(bad ? 1 : 0);
