/**
 * 狗运当骰 2 人浏览器联机测试：两部手机（390×844）建房、加入、开局，全部用界面点击打完一整局（新手把戏组合），
 * 包括选把戏、放骰子/埋骰子、捡球选点数、继续/结束、计分、结算、再来一局；再开一个单人局截图。
 * 截图写到 docs/spots/screens/。
 * 用法：先 `npm run build`，再 PORT=3312 启动服务器，然后 BASE=http://localhost:3312 npx tsx scripts/verify-sp-browsers.ts
 */
import { chromium, type Page } from "playwright";
import { mkdirSync } from "node:fs";
import { openSlots, yardTotal, type SPState } from "../packages/spots/src/index.ts";
import { botMove } from "../packages/spots/src/bot.ts";

const BASE = process.env.BASE ?? "http://localhost:3312";
const OUT = "docs/spots/screens";
mkdirSync(OUT, { recursive: true });
const shots = new Set<string>();
async function shot(p: Page, name: string) {
  if (shots.has(name)) return;
  shots.add(name);
  await p.waitForTimeout(650);
  await p.screenshot({ path: `${OUT}/${name}.png` });
}
const snap = (p: Page) => p.evaluate(() => JSON.parse((window as any).render_game_to_text() ?? "null"));

const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
const ctx = (w = 390, h = 844) => browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const a = await (await ctx()).newPage();
const b = await (await ctx()).newPage();
const errors: string[] = [];
for (const p of [a, b]) p.on("pageerror", (e) => errors.push(e.message));

await a.goto(BASE + "/?game=sp");
await a.getByTestId("sp-name").fill("小花");
await a.getByTestId("sp-create").click();
await a.getByTestId("sp-room-code").waitFor();
const code = (await a.getByTestId("sp-room-code").textContent())!.trim();
await b.goto(BASE + "/?game=sp&room=" + code);
await b.getByTestId("sp-name").fill("阿黄");
await b.getByTestId("sp-claim").click();
await b.getByTestId("sp-ready").click();
await a.getByTestId("sp-ready").click();
await shot(a, "01-lobby");
await a.getByTestId("sp-start").click();
for (const p of [a, b]) {
  await p.getByTestId("sp-tutorial").waitFor();
  if (p === a) await shot(a, "02-tutorial");
  for (let i = 0; i < 4; i++) await p.getByTestId("sp-tut-next").click();
}
await a.getByTestId("sp-game").waitFor();
await shot(a, "03-start");

const stats: Record<string, number> = {};
let steps = 0;
while (steps++ < 1200) {
  const v0 = (await snap(a)).view;
  if (v0.phase === "FINISHED") break;
  const page = v0.turn === 0 ? a : b;
  let r: string | null = null;
  try {
    r = await uiStep(page);
  } catch (e) {
    await page.screenshot({ path: `${OUT}/fail.png` });
    console.log("FAIL", JSON.stringify((await snap(page)).view).slice(0, 900));
    throw e;
  }
  const badPip = await page.evaluate(() => [...document.querySelectorAll(".sp-die[data-v]")].filter((d) => d.querySelectorAll(".sp-pip").length !== Number((d as HTMLElement).dataset.v)).length);
  if (badPip) throw Error("有骰子斑点数和点数不符：" + badPip);
  stats.pipChecks = (stats.pipChecks ?? 0) + 1;
  if (r) stats[r.split(":")[0]] = (stats[r.split(":")[0]] ?? 0) + 1;
  if (r === "score" && !shots.has("07-scored")) await shot(page, "07-scored");
  if (!r) await page.waitForTimeout(150);
}
const fin = (await snap(a)).view;
stats.busts = 0;
if (fin.phase !== "FINISHED") throw Error("对局没有结束 steps=" + steps);
await a.getByTestId("sp-finish").waitFor();
await shot(a, "08-finish");
await shot(b, "08-finish-b");
await a.getByTestId("sp-again").click();
await a.getByTestId("sp-ready").waitFor();
await shot(a, "09-rematch-lobby");


/** 用界面点击走完自己的一步：把戏参数界面 + 放骰子都照人机的决定去点 */
async function uiStep(page: Page, prefer?: string): Promise<string | null> {
  const before = (await snap(page))?.version;
  const r = await uiStep0(page, prefer);
  if (r && r !== "skip")
    await page.waitForFunction((v) => JSON.parse((window as any).render_game_to_text())?.version !== v, before, { timeout: 8000 }).catch(() => {});
  return r;
}
async function uiStep0(page: Page, prefer?: string): Promise<string | null> {
  const s = await snap(page);
  const v = s.view;
  const me = s.players.findIndex((x: any) => x.id === s.mySeat);
  if (v.phase === "FINISHED" || v.turn !== me) return null;
  const fake = { ...v, deck: v.top ? [v.top] : [], rng: 1 } as unknown as SPState;
  const cmd: any = botMove(fake, me);
  const st = v.step;
  if (!st) {
    if (cmd.type === "SCORE" && !prefer) {
      await page.getByTestId("sp-score").click();
      return "score";
    }
    let tile = cmd.type === "TRICK" ? cmd.tile : v.tricks.findIndex((t: any) => t.up);
    const want = prefer ? v.tricks.findIndex((t: any) => t.up && t.id === prefer) : -1;
    if (want >= 0) tile = want;
    const id = v.tricks[tile].id;
    await page.getByTestId(`sp-trick-${id}`).click();
    if (!["guard", "bolt", "dig", "trot", "retrieve", "dogpile"].includes(id)) {
      if (!shots.has("04-trick-dock")) await shot(page, "04-trick-dock");
      await page.getByTestId("sp-trick-go").click();
      await page.waitForTimeout(200);
      return "trick:" + id;
    }
    const sheet = page.locator(".sp-setup");
    await sheet.waitFor();
    if (id === "guard") await page.getByTestId("sp-guard-4").click();
    if (id === "dig") {
      const minus = sheet.locator(".sp-mini:not(:disabled)").first();
      if (await minus.count()) await minus.click();
    }
    if (id === "trot") {
      const full = sheet.locator(".sp-slot.full.can").first();
      if (await full.count()) {
        await full.click();
        const empty = sheet.locator(".sp-slot.can").first();
        if (await empty.count()) await empty.click();
        else await sheet.getByText("不挪了").click();
      }
    }
    if (id === "retrieve") {
      const n = sheet.locator(".sp-num").first();
      if (await n.count()) await n.click();
      else {
        await page.locator(".sp-x").click();
        return "skip";
      }
    }
    if (id === "dogpile") {
      const src = sheet.locator(".sp-src").first();
      if (await src.count()) await src.click();
    }
    if (!shots.has("12-setup-" + id)) await shot(page, "12-setup-" + id);
    await page.getByTestId("sp-trick-go").click();
    await page.waitForTimeout(200);
    return "trick:" + id;
  }
  if (st.kind === "PLACE") {
    if (cmd.type === "REROLL") {
      if (st.trick === "track") {
        await page.getByTestId("sp-reroll").click();
        await page.getByTestId("sp-die-0").click();
        await page.locator(".sp-dock .sp-btn.main").click();
      } else await page.getByTestId("sp-reroll").click();
      await page.waitForTimeout(250);
      return "reroll";
    }
    const targets = cmd.targets as any[];
    if (!shots.has("05-tray")) await shot(page, "05-tray");
    for (let i = 0; i < targets.length; i++) {
      await page.getByTestId(`sp-die-${i}`).click();
      const t = targets[i];
      if (t === "yard") await page.getByTestId("sp-to-yard").click();
      else if (t === "discard") await page.getByTestId("sp-to-discard").click();
      else await page.getByTestId(`sp-dog-${t.dog}-slot-${t.slot}`).click();
    }
    if (!shots.has("13-place-" + st.trick)) await shot(page, "13-place-" + st.trick);
    const before = v.rollId;
    await page.getByTestId("sp-confirm").click();
    await page.waitForFunction((r) => { const x = JSON.parse((window as any).render_game_to_text()).view; return x.rollId !== r || x.step?.kind !== "PLACE"; }, before, { timeout: 8000 });
    return "place";
  }
  if (cmd.type === "CONTINUE") {
    if (st.cont.k === "dogpile") {
      const src = page.locator(".sp-dock .sp-src").first();
      if (await src.count()) await src.click();
    }
    await page.getByTestId("sp-continue").click();
  } else await page.getByTestId("sp-stop").click();
  await page.waitForTimeout(200);
  return "choice";
}

// 单人局：用几个固定种子把 20 块彩色把戏都通过界面做一遍
const SEEDS = [1, 2, 6, 7, 18, 111, 114];
const done = new Set<string>();
for (const seed of SEEDS) {
  const c = await (await ctx()).newPage();
  c.on("pageerror", (e) => errors.push(e.message));
  await c.goto(BASE + "/?game=sp&sptest_seed=" + seed);
  await c.getByTestId("sp-name").fill("独行侠");
  await c.getByTestId("sp-create").click();
  await c.getByTestId("sp-count-1").click();
  await c.locator('[data-testid="sp-count-1"].on').waitFor();
  await c.getByTestId("sp-tricks-random").click();
  await c.locator('[data-testid="sp-tricks-random"].on').waitFor();
  await c.getByTestId("sp-ready").click();
  await c.getByText("取消准备").waitFor();
  await c.getByTestId("sp-start").click();
  await c.getByTestId("sp-tutorial").waitFor();
  for (let i = 0; i < 4; i++) await c.getByTestId("sp-tut-next").click();
  if (seed === 1) await shot(c, "10-solo");
  const ids: string[] = (await snap(c)).view.tricks.map((t: any) => t.id).filter((id: string) => !["howl", "rollover"].includes(id));
  let n = 0;
  while (n++ < 600) {
    const v = (await snap(c)).view;
    if (v.phase === "FINISHED") {
      // 还没跑完这一组把戏就结束了：再来一局（同一种子 → 同一组把戏）
      await c.getByTestId("sp-again").click();
      await c.getByTestId("sp-ready").click();
      await c.getByText("取消准备").waitFor();
      await c.getByTestId("sp-start").click();
      await c.getByTestId("sp-game").waitFor();
      continue;
    }
    const todo = ids.find((id) => !done.has(id) && v.tricks.some((t: any) => t.up && t.id === id));
    let r: string | null = null;
    try {
      r = await uiStep(c, v.step ? undefined : todo);
    } catch (e) {
      await c.screenshot({ path: `${OUT}/fail-solo.png` });
      console.log("SOLO FAIL", seed, JSON.stringify((await snap(c)).view).slice(0, 1500));
      throw e;
    }
    if (r?.startsWith("trick:")) done.add(r.slice(6));
    await c.waitForTimeout(250);
    if (ids.every((id) => done.has(id))) break;
  }
  console.log("seed", seed, ids.join(","), "steps", n, "missing", ids.filter((id) => !done.has(id)).join(","));
  await c.close();
}
console.log("tricks via UI:", [...done].sort().join(","), done.size);
if ([...done].filter((x) => x !== "howl" && x !== "rollover").length < 20) throw Error("有把戏没有通过界面跑到");
const c = await (await ctx()).newPage();
c.on("pageerror", (e) => errors.push(e.message));
await c.goto(BASE + "/?game=sp");
await c.getByTestId("sp-name").fill("独行侠");
await c.getByTestId("sp-create").click();
await c.getByTestId("sp-count-1").click();
await c.locator('[data-testid="sp-count-1"].on').waitFor();
await c.getByTestId("sp-tricks-random").click();
await c.locator('[data-testid="sp-tricks-random"].on').waitFor();
await c.getByTestId("sp-ready").click();
await c.getByText("取消准备").waitFor();
await c.getByTestId("sp-start").click();
await c.getByTestId("sp-tutorial").waitFor();
for (let i = 0; i < 4; i++) await c.getByTestId("sp-tut-next").click();
// 小屏手机（360×740）截图检查
{
  const sm = await (await ctx(360, 740)).newPage();
  sm.on("pageerror", (e) => errors.push(e.message));
  await sm.goto(BASE + "/?game=sp&sptest_seed=111");
  await sm.getByTestId("sp-name").fill("小屏");
  await sm.getByTestId("sp-create").click();
  await sm.getByTestId("sp-count-1").click();
  await sm.locator('[data-testid="sp-count-1"].on').waitFor();
  await sm.getByTestId("sp-tricks-random").click();
  await sm.locator('[data-testid="sp-tricks-random"].on').waitFor();
  await sm.getByTestId("sp-ready").click();
  await sm.getByText("取消准备").waitFor();
  await sm.getByTestId("sp-start").click();
  await sm.getByTestId("sp-tutorial").waitFor();
  for (let i = 0; i < 4; i++) await sm.getByTestId("sp-tut-next").click();
  await shot(sm, "20-small-start");
  for (let k = 0; k < 6; k++) {
    const r = await uiStep(sm);
    const v = (await snap(sm)).view;
    if (v.step?.kind === "PLACE" && !shots.has("21-small-place")) await shot(sm, "21-small-place");
    if (!r) break;
  }
  const over = await sm.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  if (over) throw Error("小屏出现横向滚动");
  await sm.close();
}
// 打开每一块把戏板的说明（随机组合里的参数界面）
const sv = (await snap(c)).view;
for (const t of sv.tricks) {
  await c.getByTestId(`sp-trick-${t.id}`).click();
  await shot(c, "11-setup-" + t.id);
  if (await c.locator(".sp-x").count()) await c.locator(".sp-x").click();
  else await c.getByTestId(`sp-trick-${t.id}`).click();
}
console.log(JSON.stringify({ ok: true, steps, stats, errors }));
await browser.close();
if (errors.length) process.exit(1);
