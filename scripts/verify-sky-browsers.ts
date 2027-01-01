// 天合小队浏览器验收：先 npm run build 再运行。全部用点击玩，每一步照电脑同伴的主意点出来。
//   normal：两部手机（390×844 和 360×640）打完一局，中途刷新，看结算，再飞一局。
//   party：派对房选游戏、打完一局、回派对结算。
//   route-航线：一个人带电脑飞这条航线，例如 route-OSL-green。SKY_SEAT=1 坐副机长，SKY_SIZE=1440x900 换尺寸。
// SKY_ONLY 用逗号隔开，默认 normal、party 和几条有代表性的航线；SKY_OUT、SKY_PORT、SKY_SECONDS、SKY_PACE、PW_CHROME 可改，SKY_SKIP 是放过的地址。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "playwright";
import { think } from "../packages/sky-team/src/think.ts";
import { waiting, type Seat, type State } from "../packages/sky-team/src/engine.ts";
import { viewFor } from "../packages/sky-team/src/view.ts";
import { doMove } from "./sky-stage/play.ts";

const SKIP = new RegExp(process.env.SKY_SKIP ?? "pwa-lantern-192"), only = (process.env.SKY_ONLY ?? "normal,party,route-YUL-green,route-KUL-black,route-PBH-red,route-NZIR-red-turb").split(","), PORT = Number(process.env.SKY_PORT ?? 7100 + Math.floor(Math.random() * 800)), base = `http://127.0.0.1:${PORT}`, out = process.env.SKY_OUT ?? join(tmpdir(), "sky-screens"), SECONDS = Number(process.env.SKY_SECONDS ?? 200), [RW, RH] = (process.env.SKY_SIZE ?? "390x844").split("x").map(Number), SEAT = Number(process.env.SKY_SEAT ?? 0); mkdirSync(out, { recursive: true });
const data = mkdtempSync(join(tmpdir(), "sky-verify-")), env: Record<string, string> = { ...(process.env as Record<string, string>), PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1", SKY_PACE: process.env.SKY_PACE ?? "0.25" }; for (const k of ["SKY", "DBD", "PARTY"]) env[k + "_DATA_DIR"] = join(data, k.toLowerCase());
const log = openSync(join(data, "server.log"), "w"), server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: ["ignore", log, log] }); process.on("exit", () => server.kill("SIGKILL"));
for (let i = 0; i < 150; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* 还没起来 */ } await new Promise(r => setTimeout(r, 200)); }
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {}), errors = new Set<string>(), layout = new Set<string>(), taken = new Set<string>(), seen = new Set<string>(), results: string[] = [];
const open = async (who: string, width = 390, height = 844, name = "阿满") => {
  const p = await (await browser.newContext({ viewport: { width, height }, isMobile: width < 1000, hasTouch: true })).newPage(); await p.addInitScript("globalThis.__name = f => f"); await p.addInitScript(n => { try { localStorage.setItem("zl:nickname", n); } catch { /* */ } }, name); p.setDefaultTimeout(15_000);
  p.on("pageerror", e => errors.add(`${who} 页面报错：${e.stack ?? e.message}`)); p.on("console", m => { if (m.type() === "error" && !/status of 404|ERR_TUNNEL/.test(m.text())) errors.add(`${who} 控制台：${m.text()}`); }); p.on("response", r => { if (r.status() >= 400 && !SKIP.test(r.url())) errors.add(`${who} HTTP ${r.status()}：${r.url()}`); }); return p;
};
const shot = async (p: Page, name: string) => { if (taken.has(name)) return; taken.add(name); await p.screenshot({ path: `${out}/${name}.png`, timeout: 8000 }).catch(() => {}); };
/** 按钮和字：不出屏、不太小、没被盖住、字没伸出框 */
const check = async (p: Page, where: string) => { for (const x of await p.evaluate(() => {
  const moving = (e: Element | null): boolean => !!e && (e.getAnimations().some(a => a.playState === "running" && a.effect?.getTiming().iterations !== Infinity) || moving(e.parentElement)), bad: string[] = [], W = innerWidth, H = innerHeight, root = document.querySelector(".sky"); if (!root) return ["没有画面"]; if (document.documentElement.scrollWidth > W + 1) bad.push("能横着滑");
  const top = [...root.querySelectorAll(".sky-mask")].at(-1), scope = top ?? root, seen = (e: Element) => e.closest("[data-testid^=sky-spot], .sky-dragging, .sky-says");
  for (const e of scope.querySelectorAll<HTMLElement>("button, h1, h2, p, b, small, label")) {
    const r = e.getBoundingClientRect(); if (!r.width || !e.checkVisibility({ checkOpacity: true }) || moving(e)) continue; const name = `${e.className || e.tagName}「${(e.getAttribute("aria-label") ?? e.textContent ?? "").slice(0, 14)}」`; let q: HTMLElement | null = e, rolls = false; while (q && q !== root) { if (/auto|scroll/.test(getComputedStyle(q).overflowY) && q.scrollHeight > q.clientHeight + 1) rolls = true; q = q.parentElement; }
    if (!rolls && (r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1)) bad.push(`出屏 ${name} ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`);
    if (e.tagName === "BUTTON" && !rolls && !(e as HTMLButtonElement).disabled && !seen(e)) { const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (hit && !e.contains(hit) && !hit.contains(e)) bad.push(`被盖住 ${name} ← ${hit.className || hit.tagName}`); if (Math.min(r.width, r.height) < 30) bad.push(`太小 ${name} ${Math.round(r.width)}×${Math.round(r.height)}`); }
    if (e.tagName !== "BUTTON" && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== "inline") bad.push(`字伸出 ${name} ${e.scrollWidth - e.clientWidth}`);
    if (e.childElementCount === 0 && e.textContent && parseFloat(getComputedStyle(e).fontSize) < 10.9) bad.push(`字太小 ${name}`);
  } return bad; })) { const k = `${where}：${x}`; if (!layout.has(k)) { layout.add(k); if (layout.size < 25) await shot(p, `问题-${layout.size}`); } } };
type File = { state: State | null; crew: string[] | null; code: string }; const file = (code: string): File | null => { try { return JSON.parse(readFileSync(join(data, "sky", code + ".json"), "utf8")); } catch { return null; } }, state = (code: string) => file(code)?.state ?? null;
async function play(code: string, seats: Map<number, [Page, string]>, where: string, mid?: () => Promise<void>) {
  const t0 = Date.now(); let still = Date.now(), last = "", n = 0, miss = 0; const pages = [...seats.values()];
  while (true) {
    const s = state(code); if (s?.result) return true; if (Date.now() - t0 > SECONDS * 1000) { errors.add(`${where} ${SECONDS} 秒没打完`); return false; } if (!s) { await pages[0][0].waitForTimeout(200); continue; }
    if (`${s.seq}` !== last) { last = `${s.seq}`; still = Date.now(); } if (Date.now() - still > 40_000) { errors.add(`${where} 卡住：${s.step} 席 ${s.turn}`); for (const [p, tag] of pages) await shot(p, `${tag}卡住`); return false; }
    const w = waiting(s).find(i => seats.has(i)); if (w === undefined) { await pages[0][0].waitForTimeout(100); continue; } const [p, tag] = seats.get(w)!; if (!await p.locator(".sky-table[data-mine]").count()) { await p.waitForTimeout(80); continue; }
    await check(p, `${tag}${s.step}`); await shot(p, `${tag}${s.step}`); const m = think(viewFor(s, w as Seat), w as Seat, 8); seen.add(m.type + (m.type === "PLACE" ? "-" + m.at.replace(/\d$/, "") : ""));
    try { await doMove(p, s, w as Seat, m, 30); miss = 0; } catch (e) { const now = state(code); if (now && now.seq === s.seq) { if (++miss === 3) errors.add(`${where} 点不出来：${JSON.stringify(m)} ${String(e).split("\n")[0]}`); if (miss === 1) await shot(p, `${tag}没点成-${n}`); } }
    await p.waitForTimeout(100); if (++n === 6 && mid) await mid(); if (n % 8 === 7) for (const [q, t] of pages) { await check(q, `${t}驾驶舱`); await shot(q, `${t}第${n}步`); }
  }
}
const code = async (p: Page) => (await p.getByTestId("sky-code").first().textContent())!.match(/[A-Z0-9]{4,}/)![0], normals = new Set<string>(), ended = async (p: Page, tag: string) => { await p.getByTestId("sky-final").waitFor({ timeout: 25_000 }).catch(() => errors.add(tag + " 没出结算")); await p.waitForTimeout(1500); await shot(p, tag + "结算"); await check(p, tag + "结算"); };
const enter = async (p: Page) => { await p.goto(base + "/?game=sky"); await p.getByRole("button", { name: "开一桌" }).waitFor(); await p.waitForTimeout(400); const w = p.viewportSize()!.width; await shot(p, `入口-${w}`); await check(p, `入口-${w}`); await p.getByRole("button", { name: "开一桌" }).click(); const c = await code(p); normals.add(c + ".json"); return c; };
/** 谁坐机长由存档里的 crew 说了算 */
const seat = (c: string, name: string): number => { const f = file(c) as (File & { players: { id: string; name: string }[] }) | null, id = f?.players.find(x => x.name === name)?.id; return f?.crew?.indexOf(id ?? "") ?? -1; };
const jobs: Record<string, () => Promise<void>> = {
  async invite() {
    const a = await open("邀请失败");
    await a.goto(base + "/?game=sky&room=ZZZZ");
    const alert = a.getByRole("alert");
    await alert.waitFor();
    if (await a.getByRole("button", { name: "开一桌" }).count() || await a.getByText("去开新的一桌").count()) throw Error("邀请失败时仍能新开房");
    await alert.getByRole("button", { name: "重试" }).click();
    await alert.getByRole("link", { name: "返回大厅" }).waitFor();
    await shot(a, "邀请失败");
    await alert.getByRole("link", { name: "返回大厅" }).click();
    await a.waitForURL(base + "/");
    results.push("无效邀请可重试或回大厅");
    await a.context().close();
  },
  async normal() {
    const a = await open("房主"), b = await open("朋友", 360, 640, "小葵"), c = await enter(a); await b.goto(base + "/?game=sky&room=" + c); await b.waitForTimeout(500); await shot(b, "进房小屏"); await check(b, "进房小屏"); await b.getByRole("button", { name: "坐下" }).click(); await a.getByText("小葵").first().waitFor(); await a.waitForTimeout(300);
    for (const [p, t] of [[a, "候场-房主"], [b, "候场-朋友"]] as const) { await shot(p, t); await check(p, t); } await a.getByTestId("sky-start").click(); for (const p of [a, b]) await p.locator(".sky-table").waitFor(); const me = seat(c, "阿满");
    const ok = await play(c, new Map([[me, [a, "主-"]], [1 - me, [b, "友-"]]]), "两人局", async () => { await b.reload(); await b.locator(".sky-table").waitFor(); }); if (ok) { await ended(a, "主-"); await ended(b, "友-"); await a.locator("[data-testid=sky-again], [data-testid=sky-next]").first().click(); await a.locator(".sky-table").waitFor({ timeout: 8000 }).catch(() => errors.add("下一局没开起来")); } results.push(`两人局${ok ? "打完" : "没打完"}`); await a.context().close(); await b.context().close();
  },
  async party() {
    const a = await open("派对房主"), b = await open("派对玩家", 360, 640, "小葵"); await a.goto(base + "/?party=new"); await a.locator(".party-lobby").waitFor(); await b.goto(base + "/?party=" + new URL(a.url()).searchParams.get("party")); await b.locator(".party-lobby").waitFor(); await a.waitForTimeout(600); await a.locator('.party-games button[data-game="sky"]').click(); await a.waitForTimeout(400); await shot(a, "派对-选游戏"); await a.locator(".party-detail .party-start-button").click();
    for (const p of [a, b]) await p.getByRole("button", { name: "我看懂了" }).click({ timeout: 6000 }).catch(() => {}); for (const p of [a, b]) await p.locator(".sky-lounge").waitFor({ timeout: 20_000 }); await a.waitForTimeout(500); await shot(a, "派对-候场-房主"); await shot(b, "派对-候场-玩家"); await check(a, "派对候场"); await check(b, "派对候场小屏"); await a.getByTestId("sky-start").click(); for (const p of [a, b]) await p.locator(".sky-table").waitFor(); await a.waitForTimeout(500);
    const room = readdirSync(join(data, "sky")).filter(f => /^\w+\.json$/.test(f) && readFileSync(join(data, "sky", f), "utf8").includes("小葵") && !normals.has(f)).at(-1)!.slice(0, -5), me = seat(room, "阿满");
    const ok = await play(room, new Map([[me, [a, "派主-"]], [1 - me, [b, "派友-"]]]), "派对局"); if (ok) { for (const p of [a, b]) await p.locator(".party-result").waitFor({ timeout: 40_000 }).catch(() => errors.add("没回派对结算")); await a.waitForTimeout(500); await shot(a, "派对-结算"); } results.push(`派对局${ok ? "打完" : "没打完"}`); await a.context().close(); await b.context().close();
  },
};
const route = (id: string) => async () => {
  const tag = `${id}${SEAT ? "副" : ""}${RW > 1000 ? "宽" : ""}-`, a = await open(id, RW, RH), c = await enter(a); await a.getByTestId("sky-add-bot").first().click(); await a.waitForTimeout(300); if (SEAT) { await a.getByTestId("sky-seat-swap").click(); await a.waitForTimeout(300); }
  await a.getByTestId("sky-route").click(); await a.waitForTimeout(350); await shot(a, `选航线-${RW}`); await check(a, `选航线-${RW}`); for (const x of await a.locator(".sky-picker .sky-seg button").all()) { if (await a.getByTestId("sky-route-" + id).count()) break; await x.click(); await a.waitForTimeout(150); } await a.getByTestId("sky-route-" + id).click(); await a.waitForTimeout(150); await a.getByTestId("sky-pick").click(); await a.waitForTimeout(350); await shot(a, tag + "候场"); await check(a, tag + "候场"); await a.getByTestId("sky-start").click(); await a.locator(".sky-table").waitFor();
  const ok = await play(c, new Map([[seat(c, "阿满"), [a, tag]]]), id); if (ok) await ended(a, tag); const r = state(c)?.result; results.push(`${id}${ok ? r?.win ? "降落了" : "没成（" + r?.why + "）" : "没打完"}`); await a.context().close();
};
const todo = only.map(k => [k, jobs[k] ?? route(k.replace(/^route-/, ""))] as const), run = async () => { for (let j = todo.shift(); j; j = todo.shift()) { const [k, f] = j; await f().catch(e => { errors.add(`${k} 中断：${String((e as Error).stack ?? e).slice(0, 500)}`); }); } }; await Promise.all([run(), run(), run()]);
console.log(results.join("，")); console.log("用到：" + [...seen].join("、")); console.log(`版式 ${layout.size} 条\n` + [...layout].slice(0, 50).join("\n")); console.log(`报错 ${errors.size} 条\n` + [...errors].slice(0, 12).join("\n"));
const text = readFileSync(join(data, "server.log"), "utf8"); if (/Error|错误/.test(text)) console.log("服务器：" + text.split("\n").filter(l => /Error|错误/.test(l)).slice(0, 5).join("\n"));
await browser.close(); server.kill("SIGKILL"); rmSync(data, { recursive: true, force: true }); process.exit(errors.size || layout.size ? 1 : 0);
