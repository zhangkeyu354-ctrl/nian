// 德国心脏病卡死检查：先 npm run build。专门捣乱，每次捣完都不许刷新，桌面必须自己缓过来、还能接着翻牌和按铃。
//   丢回音：翻牌后服务器的回应全丢；断线：连接被掐断再放开；入座失败：连上了却一直接不回座位；
//   连点：铃和牌同一下点很多次；两根手指：一边翻牌一边按铃；切后台：演到一半切走再回来；
//   重启：服务器关掉再开，存档里的版本号还变小了；声音坏了：放声音、放动画的接口一碰就报错。
// HG_STUCK=断线,重启 只跑几种，HG_OUT 存出事时的截图，PW_CHROME 换浏览器。
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Page, type WebSocketRoute } from "playwright";
import { LOOKS, room } from "./hg-fixtures.ts";
import { chrome, folder, serve } from "./hg-server.ts";

type Server = Awaited<ReturnType<typeof serve>>;
type Trick = { mute: boolean; noJoin: boolean; ws: WebSocketRoute | null; dir: string; code: string; server: Server };
type Case = { init?: string; run: (p: Page, t: Trick) => Promise<void> };
const only = process.env.HG_STUCK?.split(","), shots = process.env.HG_OUT; if (shots) mkdirSync(shots, { recursive: true });
const QUIET = { HG_QUIET_BOTS: "1" }, mine = (p: Page) => p.locator('.hg-app:not(:has(.hg-offline)) .hg-table:not([data-locked]) [data-testid="hg-flip"][data-go]').waitFor({ timeout: 40_000 }).catch(async () => { throw Error(await p.locator(".hg-offline").count() ? "一直写着网络断了" : "等不到能翻牌"); });
/** 连着按 times 下 */
const poke = (p: Page, id: string, times = 1) => p.getByTestId(id).evaluate((e, n) => { for (let i = 0; i < n; i++) e.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, button: 0, pointerId: 1, pointerType: "touch" })); }, times);
const board = (p: Page) => p.locator(".hg-table").getAttribute("data-board").then(Number);
/** 不刷新：等到又轮到自己，翻一张，桌面马上跟着变；再按一次铃，要有结果。这样来两遍 */
async function alive(p: Page) {
  for (let turn = 0; turn < 2; turn++) {
    await mine(p); const was = await board(p); await poke(p, "hg-flip");
    // 手动翻牌最多等 5 秒就会替他翻，所以要在 2 秒内动，才算是他自己翻的
    for (let i = 0; i < 40 && await board(p) === was; i++) await p.waitForTimeout(50); if (await board(p) === was) throw Error("翻了牌，桌面没动");
    await p.waitForTimeout(300); await poke(p, "hg-ring"); await p.locator(".hg-note").first().waitFor({ timeout: 2500 }).catch(() => { throw Error("按了铃，没有结果"); });
    if (await p.locator(".hg-finale").count()) return;
  }
}
const cases: Record<string, Case> = {
  丢回音: { run: async (p, t) => { await mine(p); t.mute = true; await poke(p, "hg-flip"); await p.waitForTimeout(1500); await poke(p, "hg-ring"); await p.waitForTimeout(1500); t.mute = false; } },
  断线: { run: async (p, t) => { await mine(p); await poke(p, "hg-ring"); await t.ws!.close(); await p.waitForTimeout(300); await p.context().setOffline(true); await p.waitForTimeout(4000); await p.context().setOffline(false); } },
  入座失败: { run: async (p, t) => { await mine(p); t.noJoin = true; await t.ws!.close(); await p.waitForTimeout(15_000); t.noJoin = false; } },
  连点: { run: async p => { await mine(p); const was = await board(p); await poke(p, "hg-flip", 12); await p.waitForTimeout(500); if (await board(p) > was + 1) throw Error("连点翻了不止一张"); await poke(p, "hg-ring", 12); await p.waitForTimeout(600); } },
  两根手指: { run: async p => { await mine(p); await poke(p, "hg-flip"); await poke(p, "hg-ring"); await p.waitForTimeout(400); } },
  切后台: { run: async p => { await mine(p); await poke(p, "hg-ring"); const flip = (h: boolean) => p.evaluate(h => { Object.defineProperty(document, "hidden", { configurable: true, get: () => h }); Object.defineProperty(document, "visibilityState", { configurable: true, get: () => h ? "hidden" : "visible" }); document.dispatchEvent(new Event("visibilitychange")); }, h); for (let i = 0; i < 4; i++) { await flip(true); await p.waitForTimeout(500); await flip(false); await p.waitForTimeout(350); } } },
  重启: { run: async (p, t) => { await mine(p); await poke(p, "hg-flip"); await p.waitForTimeout(700); await t.server.stop(); const file = join(t.dir, "hg", t.code + ".json"), f = JSON.parse(readFileSync(file, "utf8")); f.version = 1; writeFileSync(file, JSON.stringify(f)); t.server = await serve(t.dir, QUIET, t.server.port); } },
  同局面重启: { run: async (p, t) => { await mine(p); const file = join(t.dir, "hg", t.code + ".json"), before = JSON.parse(readFileSync(file, "utf8")); await poke(p, "hg-flip"); await p.waitForTimeout(150); await t.server.stop(); before.version = 1; writeFileSync(file, JSON.stringify(before)); t.server = await serve(t.dir, QUIET, t.server.port); } },
  声音坏了: { init: "for (const k of ['createBufferSource','resume','createOscillator']) AudioContext.prototype[k] = () => { throw Error('坏了'); }; Element.prototype.animate = () => { throw Error('坏了'); }; navigator.vibrate = () => { throw Error('坏了'); };", run: async p => { await mine(p); await poke(p, "hg-ring"); await p.waitForTimeout(1800); if (await p.locator(".hg-fly").count()) throw Error("飞的牌留在桌上"); } },
};
const names = Object.keys(cases).filter(k => !only || only.includes(k)), browser = await chromium.launch(chrome()), out: string[] = []; let bad = 0; const first = 7300 + Math.floor(Math.random() * 230) * 10;
async function one(name: string, i: number) {
  const c = cases[name], dir = folder(), from = Date.now(); let p: Page | undefined, t: Trick | undefined;
  try {
    const code = room(join(dir, "hg"), LOOKS.经典3()); t = { mute: false, noJoin: false, ws: null, dir, code, server: await serve(dir, QUIET, first + i) }; const k = t;
    p = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })).newPage(); const errors: string[] = []; p.on("pageerror", e => errors.push((e.stack ?? e.message).slice(0, 200)));
    await p.addInitScript("globalThis.__name = f => f"); await p.addInitScript(([k, v]) => localStorage.setItem(k, v), ["hg-seat-" + code, `seat-token-${code}-0`]); if (c.init) await p.addInitScript(c.init);
    await p.routeWebSocket(/socket\.io/, ws => { k.ws = ws; const up = ws.connectToServer(); ws.onMessage(m => { if (k.noJoin && String(m).includes("hg:join")) return; up.send(m); }); up.onMessage(m => { if (k.mute && /^4[23]/.test(String(m))) return; ws.send(m); }); });
    await p.goto(`${t.server.base}/?game=hg&room=${code}`); await p.locator(".hg-table").waitFor({ timeout: 20_000 }); let loads = 0; p.on("load", () => loads++);
    await c.run(p, t); await alive(p); if (loads) throw Error("页面自己刷新了"); const real = errors.filter(x => !x.includes("坏了")); if (real.length) throw Error("页面报错：" + real[0]); out.push(`✓ ${name}（${Math.round((Date.now() - from) / 1000)} 秒）`);
  } catch (e) { bad++; out.push(`✗ ${name}：${String(e instanceof Error ? e.message : e).slice(0, 260)}`); if (shots) await p?.screenshot({ path: `${shots}/卡住-${name}.png` }).catch(() => {}); }
  await p?.context().close(); await t?.server.stop(); rmSync(dir, { recursive: true, force: true });
}
for (let i = 0; i < names.length; i += 4) await Promise.all(names.slice(i, i + 4).map((k, j) => one(k, i + j)));
await browser.close(); console.log(out.join("\n")); process.exit(bad ? 1 : 0);
