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
const ctx = () => browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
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

const stats = { tricks: 0, scores: 0, busts: 0, fetch: 0, cont: 0 };
let steps = 0;
while (steps++ < 900) {
  const s0 = await snap(a);
  const v0 = s0.view;
  if (v0.phase === "FINISHED") break;
  const page = v0.turn === 0 ? a : b;
  const s = await snap(page);
  const v = s.view;
  const me = s.players.findIndex((x: any) => x.id === s.mySeat);
  if (v.turn !== me) {
    await page.waitForTimeout(150);
    continue;
  }
  const p = v.players[me];
  const st = v.step;
  try {
    if (!st) {
      const complete = p.dogs.filter((d: any) => !d.scored && d.dice.every((x: any) => x !== null)).length;
      if (complete && (complete >= 2 || yardTotal(p) >= 3)) {
        await page.getByTestId("sp-score").click();
        stats.scores++;
        if (stats.scores === 1 && page === a) await shot(a, "07-scored");
      } else {
        const ups = v.tricks.map((t: any, i: number) => [t, i]).filter(([t]: any) => t.up);
        const pref = ["fetch", "run", "walk", "howl", "rollover", "beg"];
        ups.sort((x: any, y: any) => pref.indexOf(x[0].id) - pref.indexOf(y[0].id) + (Math.random() - 0.5) * 3);
        const id = ups[0][0].id;
        await page.getByTestId(`sp-trick-${id}`).click();
        if (stats.tricks === 0 && page === a) await shot(a, "04-trick-sheet");
        await page.getByTestId("sp-trick-go").click();
        stats.tricks++;
      }
    } else if (st.kind === "PLACE") {
      if (!shots.has("05-tray") && page === a) await shot(a, "05-tray");
      if (st.trick === "fetch") {
        stats.fetch++;
        // 选可放格子最多的点数
        const vals = [...new Set<number>(st.dice)];
        vals.sort((x, y) => openSlots(p, y).length - openSlots(p, x).length || st.dice.filter((d: number) => d === x).length - st.dice.filter((d: number) => d === y).length);
        const pick = vals[0];
        for (let i = 0; i < st.dice.length; i++) {
          await page.getByTestId(`sp-die-${i}`).click();
          if (st.dice[i] !== pick) await page.getByTestId("sp-to-discard").click();
          else {
            const slot = page.locator(".sp-mine .sp-slot.can").first();
            if (await slot.count()) await slot.click();
            else await page.getByTestId("sp-to-yard").click();
          }
        }
        if (stats.fetch === 1 && page === a) await shot(a, "06-fetch-assigned");
      } else {
        await page.getByTestId("sp-auto").click();
        const rest = page.getByTestId("sp-rest");
        if (await rest.count()) await rest.click();
      }
      const before = v.rollId;
      await page.getByTestId("sp-confirm").click();
      await page.waitForFunction((r) => JSON.parse((window as any).render_game_to_text()).view.rollId !== r || JSON.parse((window as any).render_game_to_text()).view.step?.kind !== "PLACE", before, { timeout: 8000 });
    } else if (st.kind === "CHOICE") {
      stats.cont++;
      if (yardTotal(p) <= 3) await page.getByTestId("sp-continue").click();
      else await page.getByTestId("sp-stop").click();
    }
    await page.waitForTimeout(120);
  } catch (e) {
    await page.screenshot({ path: `${OUT}/fail.png` });
    console.log("FAIL", JSON.stringify(v).slice(0, 900));
    throw e;
  }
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
        await page.locator(".sp-tray .sp-btn.main").click();
      } else await page.getByTestId("sp-reroll").click();
      await page.waitForTimeout(250);
      return "reroll";
    }
    const targets = cmd.targets as any[];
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
      const src = page.locator(".sp-tray .sp-src").first();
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
// 打开每一块把戏板的说明（随机组合里的参数界面）
const sv = (await snap(c)).view;
for (const t of sv.tricks) {
  await c.getByTestId(`sp-trick-${t.id}`).click();
  await shot(c, "11-setup-" + t.id);
  await c.locator(".sp-x").click();
}
console.log(JSON.stringify({ ok: true, steps, stats, errors }));
await browser.close();
if (errors.length) process.exit(1);
