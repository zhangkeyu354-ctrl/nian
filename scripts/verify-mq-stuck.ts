// 化妆舞会卡死检查：先 npm run build。专门捣乱，每次捣完都不许刷新，桌面必须自己缓过来、还能接着操作。
//   丢回音、断线、入座失败、连点、切后台、重启（存档版本号还变小）、同局面重启、声音坏了（放声音和动画的接口一碰就报错）。
// MQ_STUCK=断线,重启 只跑几种，MQ_OUT 存出事时的截图。
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Page, type WebSocketRoute } from "playwright";
import { LOOKS, room } from "./mq-fixtures.ts";
import { chrome, folder, serve } from "./mq-server.ts";

type Server = Awaited<ReturnType<typeof serve>>;
type Trick = { mute: boolean; noJoin: boolean; ws: WebSocketRoute | null; dir: string; code: string; server: Server };
type Case = { init?: string; run: (p: Page, t: Trick) => Promise<void> };
const only = process.env.MQ_STUCK?.split(","), shots = process.env.MQ_OUT; if (shots) mkdirSync(shots, { recursive: true });
const FAST = { NODE_ENV: "test", MQ_FAST: "3" }, over = (p: Page) => p.getByTestId("mq-finale").count();
/** 等到轮到自己；路上问到自己就让过，要选就随便选 */
async function mine(p: Page) {
  for (let i = 0; i < 700; i++) {
    if (await over(p)) return; const t = p.locator(".mq-app:not(:has(.mq-offline)) .mq-table"); if (await t.locator('xpath=self::*[@data-phase="act"]').locator('[data-testid="mq-swap"]:not([disabled])').count()) return;
    await p.evaluate(() => { const q = (s: string) => document.querySelector<HTMLButtonElement>(s), b = q('[data-testid="mq-pass"]:not([disabled])') ?? q('[data-testid="mq-skip"]') ?? q('[data-testid="mq-fake"]') ?? q('[data-testid="mq-ok"]') ?? q('[data-testid="mq-done"]') ?? q('.mq-table[data-phase="pick"] .mq-round [data-can][aria-pressed="false"]') ?? q('.mq-roles button[aria-pressed="false"]') ?? q('[data-testid="mq-guess"]'); if (q('[data-testid="mq-say-role"]:not([disabled])')) q('[data-testid="mq-say-role"]')!.click(); else b?.click(); }); await p.waitForTimeout(70);
  }
  throw Error(await p.locator(".mq-offline").count() ? "一直写着网络断了" : "等不到能操作");
}
const step = (p: Page) => p.locator(".mq-table").getAttribute("data-step").then(Number);
/** 选好和谁换，停在“真的换 / 假装换” */
const aim = async (p: Page) => { await p.getByTestId("mq-swap").tap(); await p.locator(".mq-round [data-can]").first().tap(); await p.getByTestId("mq-fake").waitFor(); };
const poke = (p: Page, id: string, times = 1) => p.getByTestId(id).evaluate((e, n) => { for (let i = 0; i < n; i++) (e as HTMLButtonElement).click(); }, times);
/** 不刷新：等到又轮到自己，换一次面具，桌面要跟着变，手帕不能留在桌上 */
async function alive(p: Page) {
  await mine(p); if (await over(p)) return; await aim(p); const was = await step(p); await poke(p, "mq-fake"); for (let i = 0; i < 80 && !await over(p) && await step(p) === was; i++) await p.waitForTimeout(50);
  if (await over(p)) return; if (await step(p) === was) throw Error("换了面具，桌面没动"); await p.waitForTimeout(1700); if (await p.locator('.mq-table:not([data-phase="swap"]) :is(.mq-slip, .mq-kerchief)').count()) throw Error("手帕留在桌上");
}
const flip = (p: Page, h: boolean) => p.evaluate(h => { Object.defineProperty(document, "hidden", { configurable: true, get: () => h }); Object.defineProperty(document, "visibilityState", { configurable: true, get: () => h ? "hidden" : "visible" }); document.dispatchEvent(new Event("visibilitychange")); }, h);
const restart = async (p: Page, t: Trick) => { await t.server.stop(); const file = join(t.dir, "mq", t.code + ".json"), f = JSON.parse(readFileSync(file, "utf8")); f.version = 1; writeFileSync(file, JSON.stringify(f)); t.server = await serve(t.dir, FAST, t.server.port); };
const calmStart = () => { const l = LOOKS.轮到我4(); l.s!.coins.fill(6); l.s!.bank = 200 - 24 - l.s!.court; return l; };
const cases: Record<string, Case> = {
  丢回音: { run: async (p, t) => { await mine(p); await poke(p, "mq-look"); await p.getByTestId("mq-done").waitFor(); t.mute = true; await poke(p, "mq-done"); await p.waitForTimeout(2500); t.mute = false; } },
  断线: { run: async (p, t) => { await mine(p); await t.ws!.close(); await p.waitForTimeout(300); await p.context().setOffline(true); await p.waitForTimeout(4000); await p.context().setOffline(false); } },
  入座失败: { run: async (p, t) => { await mine(p); t.noJoin = true; await t.ws!.close(); await p.waitForTimeout(15_000); t.noJoin = false; } },
  连点: { run: async p => { await mine(p); const was = await step(p); await poke(p, "mq-look", 12); await p.waitForTimeout(600); if (await step(p) !== was + 1) throw Error("连点走了不止一步"); await poke(p, "mq-done", 12); } },
  切后台: { run: async p => { await mine(p); await poke(p, "mq-look"); await p.getByTestId("mq-done").waitFor(); for (let i = 0; i < 4; i++) { await flip(p, true); await p.waitForTimeout(400); await flip(p, false); await p.waitForTimeout(300); } await poke(p, "mq-done"); } },
  重启: { run: async (p, t) => { await mine(p); await poke(p, "mq-look"); await p.getByTestId("mq-done").waitFor(); await restart(p, t); await p.waitForTimeout(500); await p.locator(".mq-app:not(:has(.mq-offline))").waitFor({ timeout: 20_000 }); await p.getByTestId("mq-done").click({ timeout: 8000 }); } },
  同局面重启: { run: async (p, t) => { await mine(p); await restart(p, t); await p.waitForTimeout(1200); } },
  声音坏了: { init: "for (const k of ['createBufferSource','resume','createOscillator']) AudioContext.prototype[k] = () => { throw Error('坏了'); }; Element.prototype.animate = () => { throw Error('坏了'); }; navigator.vibrate = () => { throw Error('坏了'); };", run: async p => { await mine(p); } },
};
const names = Object.keys(cases).filter(k => !only || only.includes(k)), browser = await chromium.launch(chrome()), out: string[] = []; let bad = 0; const first = 7300 + Math.floor(Math.random() * 230) * 10;
async function one(name: string, i: number) {
  const c = cases[name], dir = folder(), from = Date.now(); let p: Page | undefined, t: Trick | undefined;
  try {
    const code = room(join(dir, "mq"), calmStart()); t = { mute: false, noJoin: false, ws: null, dir, code, server: await serve(dir, FAST, first + i) }; const k = t;
    p = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })).newPage(); const errors: string[] = []; p.on("pageerror", e => errors.push((e.stack ?? e.message).slice(0, 200)));
    await p.addInitScript("globalThis.__name = f => f"); await p.addInitScript(([k, v]) => localStorage.setItem(k, v), ["mq-seat-" + code, `seat-token-${code}-0`]); if (c.init) await p.addInitScript(c.init);
    await p.routeWebSocket(/socket\.io/, ws => { k.ws = ws; const up = ws.connectToServer(); ws.onMessage(m => { if (k.noJoin && String(m).includes("mq:join")) return; up.send(m); }); up.onMessage(m => { if (k.mute && /^4[23]/.test(String(m))) return; ws.send(m); }); });
    await p.goto(`${t.server.base}/?game=mq&room=${code}`); await p.locator(".mq-table").waitFor({ timeout: 20_000 }); let loads = 0; p.on("load", () => loads++);
    await c.run(p, t); await alive(p); if (loads) throw Error("页面自己刷新了"); const real = errors.filter(x => !x.includes("坏了")); if (real.length) throw Error("页面报错：" + real[0]); out.push(`✓ ${name}（${Math.round((Date.now() - from) / 1000)} 秒）`);
  } catch (e) { bad++; out.push(`✗ ${name}：${String(e instanceof Error ? e.message : e).slice(0, 260)}`); if (shots) await p?.screenshot({ path: `${shots}/卡住-${name}.png` }).catch(() => {}); }
  await p?.context().close(); await t?.server.stop(); rmSync(dir, { recursive: true, force: true });
}
for (let i = 0; i < names.length; i += 4) await Promise.all(names.slice(i, i + 4).map((k, j) => one(k, i + j)));
await browser.close(); console.log(out.join("\n")); process.exit(bad ? 1 : 0);
