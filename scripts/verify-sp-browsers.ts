/**
 * 狗运当骰浏览器验收：自己起服务器，全程用界面点和拖，几件事同时跑。
 *   两人局：手机竖屏 + 电脑，打完一整局再来一局；含拖骰子、点着改位置。
 *   单人局：7 个固定种子、6 种屏幕，把 22 块把戏都做一遍。
 * 每一步都查：按钮不出屏、不被盖住、整页不用滚动、骰子斑点数等于点数、控制台没报错。
 * 用法：npm run build && npx tsx scripts/verify-sp-browsers.ts      截图在 test-results/spots/
 */
import { chromium, type Browser, type Page } from "playwright";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { SPState, SPView, Target } from "../packages/spots/src/index.ts";
import { botMove } from "../packages/spots/src/bot.ts";

const OUT = "test-results/spots";
mkdirSync(OUT, { recursive: true });
const root = mkdtempSync(join(tmpdir(), "sp-browsers-"));
const probe = createServer();
await new Promise<void>((r) => probe.listen(0, "127.0.0.1", r));
const port = (probe.address() as { port: number }).port;
await new Promise<void>((r) => probe.close(() => r()));
const BASE = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], {
  env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", DBD_DATA_DIR: join(root, "dbd"), SP_DATA_DIR: join(root, "sp"), SP_ALLOW_FIXED_SEED: "1" },
  stdio: "ignore",
});
for (let i = 0; ; i++) {
  if (i > 80) throw Error("服务器没有起来");
  if (await fetch(BASE + "/api/health").then((r) => r.ok, () => false)) break;
  await new Promise((r) => setTimeout(r, 400));
}

const errors: string[] = [], shots = new Set<string>(), did: Record<string, number> = {};
const count = (k: string) => (did[k] = (did[k] ?? 0) + 1);
interface Size { w: number; h: number; touch?: boolean }
async function open(b: Browser, z: Size, calm = false) {
  const c = await b.newContext({ viewport: { width: z.w, height: z.h }, isMobile: !!z.touch, hasTouch: !!z.touch, reducedMotion: calm ? "reduce" : "no-preference" });
  const p = await c.newPage();
  p.setDefaultTimeout(15_000);
  p.on("pageerror", (e) => errors.push(`${z.w}x${z.h} ${e.message}`));
  p.on("console", (m) => m.type() === "error" && errors.push(`${z.w}x${z.h} ${m.text()}`));
  return p;
}
async function shot(p: Page, name: string) {
  if (shots.has(name)) return;
  shots.add(name);
  await p.screenshot({ path: `${OUT}/${name}.jpg`, type: "jpeg", quality: 72 });
}
type Snap = { mySeat: string; version: number; players: { id: string }[]; view: SPView };
const snap = (p: Page): Promise<Snap> => p.evaluate(() => JSON.parse((window as any).render_game_to_text()));
/** 演完，并且画面已经跟上最新一步 */
const idle = (p: Page) => p.waitForFunction(() => document.querySelector('[data-testid="sp-game"]')?.getAttribute("data-busy") === "0", undefined, { timeout: 30_000 });
const click = async (p: Page, id: string) => { await p.getByTestId(id).click(); };

/** 每一步都查一遍画面 */
async function look(p: Page, where: string) {
  const bad = await p.evaluate(() => {
    const out: string[] = [], W = innerWidth, H = innerHeight;
    const de = document.documentElement;
    if (de.scrollWidth > W + 1 || de.scrollHeight > H + 1) out.push(`整页能滚动 ${de.scrollWidth}x${de.scrollHeight}`);
    document.querySelectorAll<HTMLElement>(".sp-app.game .sp-die[data-v]").forEach((d) => {
      if (d.querySelectorAll(".sp-pip").length !== Number(d.dataset.v)) out.push("斑点数不对 " + d.dataset.v);
    });
    const box = document.querySelector(".sp-dogs")?.getBoundingClientRect();
    document.querySelectorAll<HTMLElement>(".sp-dogs > .sp-dog").forEach((d) => {
      const r = d.getBoundingClientRect();
      if (box && (r.top < box.top - 8 || r.bottom > box.bottom + 8 || r.left < box.left - 8 || r.right > box.right + 8)) out.push(`狗卡超出自己的地方 ${d.dataset.testid}`);
    });
    document.querySelectorAll<HTMLElement>(".sp-mini").forEach((d) => {
      if (d.getBoundingClientRect().right > d.closest(".sp-opp")!.getBoundingClientRect().right) out.push("对手的小狗出框");
    });
    if (document.querySelector(".sp-final, .sp-sheet-bg:not([hidden]), .sp-tut")) return out;
    document.querySelectorAll<HTMLElement>('.sp-dock button, .sp-trick:not(:disabled), .sp-icon, .sp-opt button, [data-testid^="sp-die-"]').forEach((el) => {
      const r = el.getBoundingClientRect(), name = el.dataset.testid ?? el.textContent ?? "";
      const covered = !!el.closest(".sp-stage")?.querySelector(".sp-mat:not(.idle)") && el.matches(".sp-trick");
      if (covered || !r.width) return;
      if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1) return void out.push("出屏 " + name);
      const at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      if (!at || !(el.contains(at) || at.contains(el))) out.push(`被盖住 ${name} ← ${at?.className}`);
      if (el.scrollWidth > el.clientWidth + 2 && el.matches(".sp-btn")) out.push("字放不下 " + name);
    });
    const dock = document.querySelector(".sp-dock");
    if (dock && dock.scrollHeight > dock.clientHeight + 2) out.push("底栏放不下 " + dock.textContent);
    return out;
  });
  count("画面检查");
  if (bad.length) { await p.screenshot({ path: `${OUT}/fail.png` }); throw Error(`${where}：${[...new Set(bad)].join("；")}`); }
}

const text = (t: Target) => (typeof t === "string" ? t : `${t.dog}:${t.slot}`);
/** 界面上每颗骰子现在摆在哪 */
const spots = (p: Page) => p.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-testid^="sp-die-"]')]
  .sort((a, b) => Number(a.dataset.die) - Number(b.dataset.die))
  .map((d) => {
    const slot = d.closest<HTMLElement>('[data-testid*="-slot-"]')?.dataset.testid?.match(/dog-(\d+)-slot-(\d+)/);
    return slot ? `${slot[1]}:${slot[2]}` : d.closest('[data-drop="yard"]') ? "yard" : "discard";
  }));
async function drag(p: Page, from: string, to: string) {
  const a = (await p.getByTestId(from).boundingBox())!, b = (await p.locator(to).first().boundingBox())!;
  await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await p.mouse.down();
  await p.mouse.move(b.x + b.width / 2, b.y + b.height * 0.6, { steps: 6 });
  await p.mouse.up();
  await p.waitForTimeout(500);
}
/** 把第 i 颗挪到 t */
async function put(p: Page, i: number, t: Target) {
  await click(p, `sp-die-${i}`);
  if ((await spots(p))[i] === text(t)) return;
  if (!(await p.locator(`[data-testid="sp-die-${i}"].sel`).count())) await click(p, `sp-die-${i}`);
  if (t === "yard") await p.getByTestId("sp-yard").click();
  else if (t === "discard") await p.locator(".sp-mat").click({ position: { x: 8, y: 8 } });
  else await click(p, `sp-dog-${t.dog}-slot-${t.slot}`);
  await p.waitForTimeout(380);
}

/** 轮到自己就走一步：照人机的主意，但全用界面点 */
async function turn(p: Page, tag: string, prefer?: string): Promise<string | null> {
  const s = await snap(p), v = s.view, me = s.players.findIndex((x) => x.id === s.mySeat);
  if (v.phase === "FINISHED" || v.turn !== me) return null;
  await idle(p);
  if ((await snap(p)).version !== s.version) return "again";
  await look(p, `${tag} ${v.step?.kind ?? "选把戏"} ${v.step?.trick ?? ""}`);
  const cmd = botMove({ ...v, deck: v.top ? [v.top] : [], rng: 1 } as unknown as SPState, me), st = v.step;
  let what = "";
  if (!st) {
    if (cmd.type === "SCORE" && !prefer) { await shot(p, `领走-${tag}`); await click(p, "sp-score"); what = "领走狗"; }
    else {
      const id = prefer ?? v.tricks[(cmd as { tile: number }).tile].id;
      await click(p, `sp-trick-${id}`);
      if (id === "guard") await click(p, "sp-guard-4");
      if (id === "dig") {
        const y = v.players.findIndex((q) => q.yard.length), minus = p.getByTestId("sp-dig-minus");
        if (y >= 0 && (await p.getByTestId(`sp-dig-${y}-0`).count())) { await click(p, `sp-dig-${y}-0`); if (await minus.isEnabled()) { await minus.click(); count("刨坑改点数"); } }
      }
      if (id === "retrieve") {
        if (!v.top) { await p.getByText("换一块").click(); return "skip"; }
        await p.locator('[data-testid^="sp-ret-"]').first().click();
      }
      if (id === "trot") {
        const full = p.locator(".sp-dogs .sp-die.tapme, .sp-dogs .sp-slot.full .sp-die").first();
        if (await full.count()) {
          await full.click();
          const can = p.locator(".sp-dogs .sp-slot.can").first();
          if (await can.count()) { await can.click(); count("小跑挪骰子"); } else await full.click();
        }
      }
      if (id === "dogpile") await pile(p, v, me);
      await look(p, `${tag} 选了 ${id}`);
      await shot(p, `把戏-${id}`);
      await click(p, "sp-trick-go");
      what = "把戏:" + id;
    }
  } else if (st.kind === "PLACE") {
    if (st.trick === "track" && !st.fixed && v.players[me].treats > 0 && !did["追踪挑着重掷"]) {
      await click(p, "sp-reroll"); await click(p, "sp-die-0"); await look(p, tag + " 挑着重掷"); await click(p, "sp-track-go"); what = "追踪挑着重掷";
    } else if (cmd.type === "REROLL") {
      await click(p, "sp-reroll");
      if (st.trick === "track") { await click(p, "sp-die-0"); await click(p, "sp-track-go"); }
      what = "重掷";
    }
    else {
      const want = (cmd as { targets: Target[] }).targets.map(text);
      const k = want.findIndex((t) => t.includes(":"));
      if (k >= 0 && (did["拖 " + tag] ?? 0) < 2) {
        await drag(p, `sp-die-${k}`, '[data-drop="yard"]');
        if ((await spots(p))[k] !== "yard") throw Error(tag + " 拖进院子没放下");
        await look(p, tag + " 拖进院子");
        await drag(p, `sp-die-${k}`, `[data-drop="dog:${want[k].split(":")[0]}"]`);
        if (!(await spots(p))[k].startsWith(want[k].split(":")[0] + ":")) throw Error(tag + " 拖到狗身上没放下");
        count("拖 " + tag);
      } else if (k >= 0 && (did["点着改"] ?? 0) < 8) {
        await put(p, k, "yard"); await put(p, k, (cmd as { targets: Target[] }).targets[k]); count("点着改");
        const now = await spots(p);
        if (now.join() !== want.join()) throw Error(`${tag} 摆的位置不对：要 ${want}，现在 ${now}`);
      }
      await shot(p, `摆骰子-${st.trick}`);
      await click(p, "sp-confirm");
      what = "摆好";
    }
  } else if (cmd.type === "CONTINUE") {
    if (st.cont.k === "dogpile") await pile(p, v, me);
    await click(p, "sp-continue"); what = "再掷";
  } else { await click(p, "sp-stop"); what = "收手"; }
  count(what);
  await p.waitForFunction((n) => JSON.parse((window as any).render_game_to_text()).version > n, s.version, { timeout: 8000 })
    .catch(async () => { await p.screenshot({ path: `${OUT}/fail.png` }); throw Error(`${tag} 点了没反应：${what} ${JSON.stringify((await snap(p)).view.step)} ${await p.locator(".sp-dock").innerText()} ${await p.locator(".sp-err-bar").allInnerTexts()}`); });
  await p.waitForTimeout(60);
  return what;
}
async function pile(p: Page, v: SPView, me: number) {
  if (v.players[me].yard.length) return click(p, "sp-src-yard-0");
  const d = p.locator(".sp-dogs .sp-die.tapme, .sp-dogs .sp-slot.full .sp-die").first();
  if (await d.count()) await d.click();
}
async function enter(p: Page, name: string, seed?: number) {
  await p.goto(`${BASE}/?game=sp${seed ? "&sptest_seed=" + seed : ""}`);
  await p.getByTestId("sp-name").fill(name);
  await click(p, "sp-create");
  return (await p.getByTestId("sp-room-code").textContent())!.trim();
}
async function tutorial(p: Page) {
  await p.getByTestId("sp-tutorial").waitFor();
  while (await p.getByTestId("sp-tutorial").count()) await click(p, "sp-tut-next");
}

const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
async function twoPlayers() {
  const a = await open(browser, { w: 390, h: 844, touch: true }), b = await open(browser, { w: 1440, h: 900 });
  const code = await enter(a, "小花");
  await b.goto(`${BASE}/?game=sp&room=${code}`);
  await b.getByTestId("sp-name").fill("阿黄");
  await click(b, "sp-claim"); await click(b, "sp-ready"); await click(a, "sp-ready");
  await shot(a, "房间-手机");
  await click(a, "sp-start");
  await a.getByTestId("sp-tutorial").waitFor(); await shot(a, "教学-手机");
  await tutorial(a); await tutorial(b);
  for (let i = 0, stuck = 0; ; i++) {
    if (i > 900 || stuck > 200) throw Error("两人局没打完");
    const v = (await snap(a)).view;
    if (v.phase === "FINISHED") break;
    const r = v.turn === 0 ? await turn(a, "手机") : await turn(b, "电脑");
    stuck = r ? 0 : stuck + 1;
    if (!r) await a.waitForTimeout(100);
    if (i % 9 === 4) await look(v.turn === 0 ? b : a, "看别人的回合");
  }
  await a.getByTestId("sp-finish").waitFor({ timeout: 30_000 }); await b.getByTestId("sp-finish").waitFor({ timeout: 30_000 });
  await a.waitForTimeout(700); await shot(a, "结算-手机"); await shot(b, "结算-电脑");
  await click(a, "sp-again"); await click(a, "sp-ready"); await click(b, "sp-ready"); await click(a, "sp-start");
  await a.getByTestId("sp-game").waitFor(); await b.getByTestId("sp-game").waitFor();
  count("再来一局");
}

const done = new Set<string>();
const SEEDS: [number, Size][] = [
  [1, { w: 360, h: 640, touch: true }], [2, { w: 844, h: 390, touch: true }], [6, { w: 820, h: 1180, touch: true }], [7, { w: 1180, h: 820, touch: true }],
  [18, { w: 390, h: 664, touch: true }], [111, { w: 1920, h: 1080 }], [114, { w: 667, h: 375, touch: true }],
];
async function solo([seed, z]: [number, Size]) {
  const p = await open(browser, z, true), tag = `${z.w}x${z.h}`;
  await enter(p, "独行侠", seed);
  await click(p, "sp-count-1"); await p.locator('[data-testid="sp-count-1"].on').waitFor();
  await click(p, "sp-tricks-random"); await p.locator('[data-testid="sp-tricks-random"].on').waitFor();
  const begin = async () => { await click(p, "sp-ready"); await p.getByText("取消准备").waitFor(); await click(p, "sp-start"); };
  await begin(); await tutorial(p);
  const ids = (await snap(p)).view.tricks.map((t) => t.id);
  const mine = new Set<string>();
  for (let i = 0; i < 420 && !ids.every((x) => mine.has(x)); i++) {
    const v = (await snap(p)).view;
    if (v.phase === "FINISHED") { await p.getByTestId("sp-finish").waitFor({ timeout: 30_000 }); await p.waitForTimeout(300); await shot(p, "单人结算-" + tag); await click(p, "sp-again"); await begin(); await p.getByTestId("sp-game").waitFor(); continue; }
    const todo = v.step ? undefined : ids.find((id) => !mine.has(id) && v.tricks.some((t) => t.up && t.id === id));
    const r = await turn(p, tag, todo);
    if (r?.startsWith("把戏:")) { mine.add(r.slice(3)); done.add(r.slice(3)); }
    if (!r) await p.waitForTimeout(80);
  }
  if (!ids.every((x) => mine.has(x))) throw Error(`种子 ${seed} 没做到：${ids.filter((x) => !mine.has(x))}`);
  await p.context().close();
}
let failed: unknown[] = [];
try {
  const only = process.argv[2];
  const jobs = [...(only && only !== "two" ? [] : [twoPlayers]), ...(only === "two" ? [] : SEEDS.filter((x) => !only || String(x[0]) === only).map((x) => () => solo(x)))];
  const t0 = Date.now();
  await Promise.all([0, 1, 2, 3].map(async () => { for (let j = jobs.shift(); j; j = jobs.shift()) await j().catch((e) => failed.push(e)); }));
  if (!only && done.size < 22) failed.push(Error(`只做到 ${done.size} 块把戏`));
  const report = { ok: !failed.length && !errors.length, seconds: Math.round((Date.now() - t0) / 1000), tricks: done.size, did, errors: [...new Set(errors)] };
  console.log(JSON.stringify(report, null, 1));
  if (!only) writeFileSync(`${OUT}/verification.json`, JSON.stringify(report, null, 1) + "\n");
} finally {
  await browser.close();
  await new Promise<void>((r) => { server.once("exit", () => r()); server.kill("SIGKILL"); });
  rmSync(root, { recursive: true, force: true });
}
for (const e of failed) console.error(e instanceof Error ? e.message.slice(0, 900) + "\n" + e.stack?.split("\n").filter((l) => l.includes("verify-sp")).slice(0, 4).join("\n") : e);
process.exit(failed.length || errors.length ? 1 : 0);
