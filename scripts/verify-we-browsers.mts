/** 狼人真言整局实测：先 npm run build 并在本机起一个测试服务器。WE_TEST_URL、WE_SHOTS 可改。 */
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Page } from "playwright";
import type { WeSnapshot } from "../packages/werewords/src/protocol.ts";
const base = process.env.WE_TEST_URL ?? "http://127.0.0.1:3400", out = process.env.WE_SHOTS ?? "/tmp/we-shots";
assert(/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(base), "只能对本机测试服务器跑");
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME, args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
const errors: string[] = [], names = ["阿柚", "南瓜拿铁不加糖", "七喜"];
const sizes = [{ width: 390, height: 844 }, { width: 360, height: 640 }, { width: 1366, height: 768 }];
const make = async (i: number) => {
  const ctx = await browser.newContext({ viewport: sizes[i], isMobile: i < 2, hasTouch: i < 2, permissions: ["microphone"] });
  await ctx.addInitScript((n) => { localStorage.setItem("zl:nickname", n); localStorage.setItem("party-name", n); }, names[i]);
  const p = await ctx.newPage(); p.setDefaultTimeout(12000);
  p.on("pageerror", (e) => errors.push(e.message)); p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|ERR_/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  return p;
};
const tag = (p: Page, id: string) => p.getByTestId("we-" + id);
const read = (p: Page): Promise<WeSnapshot> => p.evaluate(() => JSON.parse((window as unknown as { render_game_to_text: () => string }).render_game_to_text()));
const shot = async (p: Page, name: string) => {
  await p.waitForTimeout(500);
  const bad = await p.evaluate(() => {
    const out: string[] = [];
    if (document.documentElement.scrollWidth > innerWidth + 1) out.push("横向溢出");
    if ((document.querySelector(".we-app")?.nextElementSibling?.getBoundingClientRect().height ?? 0) > 1) out.push("牌桌下面多出一截");
    for (const b of document.querySelectorAll<HTMLElement>(".we-app button, .we-app a.we-btn")) {
      const r = b.getBoundingClientRect(); if (!r.width || b.closest(".we-feed,.we-paper,.we-flip")) continue;
      // 13 人以上在矮屏里，村子自己能上下滚
      if (b.closest("[data-crowd]") && innerHeight < 700) continue;
      if (r.left < -1 || r.right > innerWidth + 1 || (b.closest(".playing .we-dock,.playing .we-bar,.playing .we-village") && (r.bottom > innerHeight + 1 || r.top < -1))) out.push("出屏：" + b.textContent);
      if (!b.querySelector(".we-bubble") && b.scrollWidth > b.clientWidth + 2) out.push("字溢出：" + b.textContent);
    }
    for (const q of document.querySelectorAll(".we-bubble")) { const r = q.getBoundingClientRect(); if (r.left < -1 || r.right > innerWidth + 1) out.push("气泡出屏"); }
    return out;
  });
  await p.screenshot({ path: join(out, name + ".png") });
  assert.deepEqual(bad, [], name);
};
const phase = (pp: Page[], id: string) => Promise.all(pp.map((p) => tag(p, id).waitFor()));
async function night(pp: Page[], label: string) {
  await phase(pp, "word");
  let snaps = await Promise.all(pp.map(read));
  const m = snaps.findIndex((s) => s.mySeat === s.mayor), mayor = pp[m];
  assert(snaps.every((s, i) => i === m ? s.candidates?.length === 4 : s.candidates === null && s.word === null), "候选词只给村长");
  for (const [i, p] of pp.entries()) await shot(p, `${label}-1选词-${i === m ? "村长" : "玩家"}-${i}`);
  await tag(mayor, "candidate").first().click();
  await phase(pp, "night");
  await pp[(m + 1) % 3].reload(); await brief(pp[(m + 1) % 3]); await tag(pp[(m + 1) % 3], "night").waitFor();
  snaps = await Promise.all(pp.map(read));
  assert.equal(snaps[0].players.length, 3);
  for (const [i, s] of snaps.entries()) {
    assert(s.secret && s.word === null && s.outcome === null && s.wolves.length === 0);
    assert.equal(!!s.secret.word, i === m || s.secret.role !== "villager");
  }
  for (const [i, p] of pp.entries()) { await tag(p, "card").click(); await shot(p, `${label}-2身份-${snaps[i].secret!.role}-${i}`); await tag(p, "ready").click(); }
  await phase(pp, "day");
  return { m, mayor, snaps, by: (role: string) => snaps.findIndex((s) => s.secret!.role === role) };
}
const seat = (p: Page, id: string) => p.locator(`.we-village [data-seat="${id}"]`);
async function brief(p: Page) { const b = p.getByRole("button", { name: "我看懂了" }); await p.waitForTimeout(400); if (await b.isVisible()) await b.click(); }
async function guessed(pp: Page[], label: string, hit: boolean) {
  const g = await night(pp, label), others = [0, 1, 2].filter((i) => i !== g.m);
  await pp[others[0]].waitForTimeout(2100);
  await tag(pp[others[0]], "input").fill("它是活的吗？"); await tag(pp[others[0]], "ask").click();
  await tag(pp[others[1]], "input").fill("平时放在厨房里用的那种东西吗？"); await tag(pp[others[1]], "ask").click();
  await g.mayor.getByText("后面还有 1 个").waitFor();
  await shot(g.mayor, label + "-3白天-村长"); await shot(pp[others[0]], label + "-3白天-玩家");
  await g.mayor.locator('.we-tokens [data-token="no"]').click();
  await g.mayor.locator('.we-tokens [data-token="maybe"]').click();
  await pp[others[0]].waitForTimeout(600); await shot(pp[others[0]], label + "-4答了-玩家");
  await tag(pp[others[1]], "input").fill("先想想家里的"); await tag(pp[others[1]], "say").click();
  const id = g.snaps[others[0]].mySeat!;
  await seat(g.mayor, id).click(); await g.mayor.locator('.we-tokens [data-token="yes"]').click();
  await pp[others[1]].getByText("点这里补上问了什么").waitFor();
  await seat(g.mayor, id).click(); await g.mayor.locator('.we-tokens [data-token="correct"]').click(); await shot(g.mayor, label + "-5确认猜中-村长"); await tag(g.mayor, "sure").click();
  await phase(pp, "hunt");
  const w = g.by("werewolf"), seer = g.by("seer"), vill = g.by("villager");
  await pp[w].waitForTimeout(4400);
  for (const i of [w, vill]) await shot(pp[i], `${label}-6指认-${i === w ? "狼人" : "其他人"}-${i}`);
  await seat(pp[w], g.snaps[hit ? seer : vill].mySeat!).click(); await tag(pp[w], "hunt-go").click();
  await phase(pp, "finished"); await pp[0].waitForTimeout(500); await pp[0].screenshot({ path: join(out, label + "-7揭晓.png") });
  await Promise.all(pp.map((p) => tag(p, "winner").waitFor()));
  assert.equal((await read(pp[0])).outcome!.winner, hit ? "wolves" : "village");
  for (const [i, p] of pp.entries()) await shot(p, `${label}-8结算-${i}`);
}
async function missed(pp: Page[], label: string) {
  const g = await night(pp, label), other = g.snaps[(g.m + 1) % 3].mySeat!;
  for (let k = 0; k < 36; k++) { await seat(g.mayor, other).click(); await g.mayor.locator(`.we-tokens [data-token="${k % 3 ? "no" : "yes"}"]`).click(); await g.mayor.waitForFunction((n) => JSON.parse((window as any).render_game_to_text()).stock.yesno === n, 35 - k); if (k === 30) await shot(g.mayor, label + "-3快用完-村长"); }
  await phase(pp, "vote"); await pp[0].waitForTimeout(3300);
  const w = g.by("werewolf");
  for (const [i, p] of pp.entries()) { await seat(p, g.snaps[i === w ? (w + 1) % 3 : w].mySeat!).click(); await shot(p, `${label}-6投票-${i}`); await tag(p, "vote-go").click(); }
  await Promise.all(pp.map((p) => tag(p, "winner").waitFor()));
  assert.equal((await read(pp[0])).outcome!.winner, "village");
  await shot(pp[0], label + "-8结算");
}
const pp = await Promise.all([0, 1, 2].map(make));
// 普通房
if (process.env.WE_SKIP_NORMAL !== "1") {
await pp[0].goto(base + "/?game=we"); await tag(pp[0], "name").waitFor();
const url = pp[0].url();
await shot(pp[0], "普通-0入座");
for (const p of pp) { if (p !== pp[0]) await p.goto(url); await tag(p, "name").waitFor(); await tag(p, "claim").click(); await tag(p, "lobby").waitFor(); }
await pp[0].getByText("天黑，开始（3 人）").waitFor();
for (const [i, p] of pp.entries()) await shot(p, `普通-0候场-${i}`);
await tag(pp[0], "start").click(); await guessed(pp, "普通A", true);
await tag(pp[0], "again").click(); await phase(pp, "lobby");
await tag(pp[0], "start").click(); await missed(pp, "普通B");
console.log("普通房两局通过");
}
if (process.env.WE_SKIP_PARTY !== "1") {
  await pp[0].goto(base + "/?party=new"); await pp[0].locator(".party-lobby").waitFor();
  const code = new URL(pp[0].url()).searchParams.get("party")!;
  for (const p of pp.slice(1)) { await p.goto(base + "/?party=" + code); const b = p.getByRole("button", { name: /加入/ }).first(); await p.waitForTimeout(800); if (await b.isVisible()) await b.click(); await p.locator(".party-lobby").waitFor(); }
  await pp[0].locator('.party-games button[data-game="we"]').click(); await pp[0].locator(".party-detail .party-start-button").click();
  for (const p of pp) { await tag(p, "root").waitFor(); await brief(p); await tag(p, "lobby").waitFor(); }
  for (const [i, p] of pp.entries()) await shot(p, `派对-0候场-${i}`);
  await tag(pp[0], "start").click(); await guessed(pp, "派对", false);
  await Promise.all(pp.map((p) => p.locator(".party-result, .party-lobby").first().waitFor({ timeout: 25000 })));
  await pp[0].screenshot({ path: join(out, "派对-9回房间.png") });
  console.log("派对房一局通过");
}
/** 房主用手机，其他人只连服务器 */
const { io } = await import("socket.io-client");
const NAMES = ["长名字的南瓜拿铁不加糖呀", "小满", "Alexander Wu", "阿北", "多多", "橘子汽水", "老周", "Momo", "三毛", "可可", "半夏", "陈皮", "Luna", "大壮", "豆包", "西西", "年糕", "北北", "阿哲"];
async function room(n: number) {
  const h = pp[0]; await h.goto(base); await h.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await h.goto(base + "/?game=we"); await tag(h, "name").waitFor(); await tag(h, "claim").click(); await tag(h, "lobby").waitFor();
  const code = new URL(h.url()).searchParams.get("room")!;
  const bots = await Promise.all(NAMES.slice(0, n - 1).map(async (name) => {
    const s = io(base, { transports: ["websocket"], forceNew: true }), token = (await s.emitWithAck("we:claim", { code, name })).token as string;
    const get = async () => (await s.emitWithAck("we:join", { code, token })).snapshot as WeSnapshot;
    return { s, get, act: async (a: object) => s.emitWithAck("we:act", { code, token, action: { match: (await get()).match, ...a } }) };
  }));
  await h.getByText(`村里 ${n} 人`).waitFor();
  return { h, bots, me: () => read(h), end: () => bots.forEach((x) => x.s.disconnect()) };
}
type Table = Awaited<ReturnType<typeof room>>;
const pickRole = async (h: Page, r: string) => { await h.locator(`.we-roles [data-role="${r}"]`).click(); await h.waitForFunction((r) => JSON.parse((window as any).render_game_to_text()).settings[r], r); };
const setSpeed = async (h: Page) => { await h.getByRole("button", { name: "极速", exact: true }).click(); await h.waitForFunction(() => JSON.parse((window as any).render_game_to_text()).settings.speed); };
/** 别人的夜晚动作：偷看、选词、拍人（房主那份留给画面） */
async function botsNight(t: Table) {
  for (const x of t.bots) { const v = await x.get(); if (v.secret!.role === "doppel" && !v.secret!.copied) await x.act({ type: "COPY", target: v.seats.find((id) => id !== v.mySeat) }); }
  for (const x of t.bots) { const v = await x.get(); if (v.candidates) await x.act({ type: "PICK_WORD", index: 0 }); if (v.secret!.neighbours && !v.secret!.tapped) await x.act({ type: "TAP", side: "left" }); }
}
async function mineNight(t: Table, label: string) {
  const { h } = t;
  if ((await t.me()).secret!.role === "doppel" && !(await t.me()).secret!.copied) { await h.waitForTimeout(1600); await shot(h, label + "-1偷看前"); await h.locator(".we-village [data-can]").first().click(); await shot(h, label + "-1偷看"); await tag(h, "copy").click(); await h.waitForFunction(() => JSON.parse((window as any).render_game_to_text()).secret.copied); }
  if ((await t.me()).candidates) { await shot(h, label + "-1选词"); await tag(h, "candidate").first().click(); }
  const x = (await t.me()).secret!; if (x.neighbours && !x.tapped) await h.getByText(/拍左边的/).click();
}
async function sleep(t: Table, label: string) {
  const { h } = t;
  await tag(h, "night").waitFor(); await tag(h, "card").click(); await shot(h, label + "-2身份");
  if ((await t.me()).secret!.mustClue) await tag(h, "clues").locator("button").last().click();
  for (const x of t.bots) if ((await x.get()).secret!.mustClue) await x.act({ type: "CLUE", index: 0 });
  await tag(h, "ready").click(); for (const x of t.bots) await x.act({ type: "READY" });
  await tag(h, "day").waitFor(); await h.waitForTimeout(2100);
}
const screens = async (h: Page, label: string) => {
  for (const [name, width, height] of [["小手机", 360, 640], ["键盘弹出", 390, 460], ["横屏", 844, 390], ["电脑", 1366, 768]] as const) { await h.setViewportSize({ width, height }); await h.waitForTimeout(700); await shot(h, `${label}-${name}`); }
  await h.setViewportSize({ width: 390, height: 844 }); await h.waitForTimeout(700);
};
const only = process.env.WE_ONLY?.split(",");
const run = async (name: string, fn: () => Promise<void>) => { if (only && !only.includes(name)) return; await fn(); console.log(name, "通过"); };
for (const [n, label] of [[12, "大桌"], [20, "满桌"]] as const) await run(label, async () => {
  const t = await room(n), { h } = t, asks = ["是活的吗？", "能吃吗？", "比人大吗？", "家里有吗？", "是红色的吗？", "要花钱买吗？", "小孩也认识吗？", "能拿在手上吗？", "会动吗？", "跟天气有关系吗？", "是两个字吗？"];
  for (const r of ["fortune", "apprentice", "beholder", "mason", "thing", "minion", ...(n > 12 ? ["doppel"] : [])]) await pickRole(h, r);
  if (n > 12) await setSpeed(h);
  await shot(h, label + "-0候场"); await tag(h, "start").click(); await tag(h, "word").waitFor(); await shot(h, label + "-1等选词");
  await mineNight(t, label); await botsNight(t); await sleep(t, label);
  for (const [i, x] of t.bots.entries()) await x.act({ type: "ASK", text: asks[i % asks.length] });
  await shot(h, label + "-3白天"); await screens(h, label + "-3白天");
  const views = await Promise.all(t.bots.map((x) => x.get())), boss = views.findIndex((v) => v.mySeat === v.mayor), guesser = views.findIndex((v) => v.mySeat !== v.mayor);
  if (boss >= 0) await t.bots[boss].act({ type: "ANSWER_VOICE", player: views[guesser].mySeat, token: "correct" });
  else { await seat(h, views[guesser].mySeat!).click(); await h.locator('.we-tokens [data-token="correct"]').click(); await tag(h, "sure").click(); }
  await tag(h, "hunt").waitFor(); await h.waitForTimeout(4500); await shot(h, label + "-6指认");
  const s = await t.me(), goal = s.secret?.role === "seer" ? s.mySeat : views.find((v) => v.secret?.role === "seer")?.mySeat;
  for (const [i, x] of t.bots.entries()) if (s.wolves.includes(views[i].mySeat!)) await x.act({ type: "HUNT", target: goal });
  if (s.wolves.includes(s.mySeat!)) { await h.locator(".we-village [data-can]").first().click(); await tag(h, "hunt-go").click(); }
  await tag(h, "winner").waitFor(); await shot(h, label + "-8结算"); t.end();
});
await run("分身怪", async () => {
  const t = await room(5), { h } = t; await pickRole(h, "doppel"); await setSpeed(h);
  // 一直开到房主自己拿到分身怪
  for (let i = 0; ; i++) {
    assert(i < 60); await tag(h, "start").click(); await tag(h, "word").waitFor();
    if ((await t.me()).secret!.role === "doppel") break;
    await h.getByRole("button", { name: "菜单" }).click(); await h.getByText("这局作废").click(); await h.getByText(/再点一次/).click();
    await tag(h, "again").click(); await tag(h, "lobby").waitFor();
  }
  await mineNight(t, "分身怪"); await botsNight(t); await sleep(t, "分身怪"); await shot(h, "分身怪-3白天");
  await tag(h, "peek").click(); await shot(h, "分身怪-4看身份"); t.end();
});
/** 转场和揭晓是动的：按时间点连拍，只给人看 */
const reel = async (p: Page, label: string, times: number[]) => { const t0 = Date.now(); for (const t of times) { await p.waitForTimeout(Math.max(0, t - (Date.now() - t0))); await p.screenshot({ path: join(out, `${label}-${String(t).padStart(4, "0")}.png`) }); } };
await run("演出", async () => {
  for (const mode of ["猜中", "投票"] as const) {
    const t = await room(7), { h } = t; for (const r of ["jester", "elder", "whisperer"]) { if (!await h.locator(".we-fan[open]").count()) await h.locator(".we-fan summary").click(); await pickRole(h, r); }
    await tag(h, "start").click(); await tag(h, "word").waitFor(); await reel(h, `演出-${mode}-a天黑`, [250, 700]); await h.waitForTimeout(700);
    await mineNight(t, "演出-" + mode); await botsNight(t); await tag(h, "night").waitFor(); await tag(h, "card").click(); await tag(h, "ready").click(); for (const x of t.bots) await x.act({ type: "READY" });
    await tag(h, "day").waitFor(); await reel(h, `演出-${mode}-b天亮`, [200, 700]); await h.waitForTimeout(1500);
    const views = await Promise.all(t.bots.map((x) => x.get())), boss = views.findIndex((v) => v.mySeat === v.mayor), plain = views.findIndex((v) => v.mySeat !== v.mayor);
    const answer = async (token: string, by: string) => { if (boss >= 0) await t.bots[boss].act({ type: "ANSWER_VOICE", player: by, token }); else { await seat(h, by).click(); await h.locator(`.we-tokens [data-token="${token}"]`).click(); if (token === "correct") await tag(h, "sure").click(); } };
    await t.bots[plain].act({ type: "SAY", text: "这个方向不对吧，换一个大类问" }); if (boss >= 0) { await tag(h, "quick").click(); await shot(h, `演出-${mode}-c短语`); await h.locator(".we-quick button").first().click(); }
    await answer("no", views[plain].mySeat!); await h.waitForTimeout(650); await h.screenshot({ path: join(out, `演出-${mode}-c回答.png`) });
    if (mode === "猜中") {
      await answer("correct", views[plain].mySeat!); await tag(h, "hunt").waitFor(); await reel(h, "演出-猜中-d", [300, 900, 1500, 2100, 2800, 3500, 4300]);
      const s = await t.me(), goal = s.secret?.role === "seer" ? s.mySeat : views.find((v) => v.secret?.role === "seer")?.mySeat; for (const [i, x] of t.bots.entries()) if (s.wolves.includes(views[i].mySeat!)) await x.act({ type: "HUNT", target: goal });
      if (s.wolves.includes(s.mySeat!)) { await h.locator(".we-village [data-can]").first().click(); await tag(h, "hunt-go").click(); }
    } else {
      for (let k = 1; k < 36; k++) await answer("no", views[plain].mySeat!);
      await tag(h, "vote").waitFor(); await reel(h, "演出-投票-d", [300, 1200, 2100]); await h.waitForTimeout(1800);
      const s = await t.me(), first = s.seats.find((x) => x !== s.mySeat)!, other = s.seats.find((x) => x !== first && x !== s.mySeat)!;
      for (const [i, x] of t.bots.entries()) await x.act({ type: "VOTE", target: views[i].mySeat === first || i % 3 === 0 && views[i].mySeat !== other ? other : first });
      await seat(h, first).click(); await shot(h, "演出-投票-e投票"); await tag(h, "vote-go").click();
    }
    await tag(h, "finished").waitFor(); await reel(h, `演出-${mode}-f揭晓`, mode === "猜中" ? [400, 900, 1300, 2400, 3900, 5200] : [900, 2200, 3600, 4700, 5900, 7600]); await tag(h, "winner").waitFor(); await shot(h, `演出-${mode}-g结果`); t.end();
  }
});
await run("反馈", async () => {
  const t = await room(7), { h } = t, says = async (p: Page, text: string) => { await p.getByText(text, { exact: true }).last().waitFor({ timeout: 2500 }); };
  /** 点不了的按钮也要点得动：说清原因 */
  const no = async (l: ReturnType<Page["locator"]>, text: string) => { assert.equal(await l.getAttribute("aria-disabled"), "true"); await l.dispatchEvent("click"); await says(h, text); };
  // 候场：断开回话也要立刻变，说明不是等服务器
  const seer = h.locator('.we-roles [data-role="fortune"]'), was = await seer.getAttribute("aria-pressed"); await seer.click();
  await h.waitForFunction((w) => document.querySelector('.we-roles [data-role="fortune"]')!.getAttribute("aria-pressed") !== w, was, { timeout: 300 });
  await h.getByRole("button", { name: "困难" }).click(); await h.waitForTimeout(700); assert.equal((await read(h)).settings.level, 2); assert.equal((await read(h)).settings.fortune, was !== "true");
  await shot(h, "反馈-0候场"); await tag(h, "start").click(); await tag(h, "word").waitFor(); await h.waitForTimeout(1700);
  await mineNight(t, "反馈"); await botsNight(t); await tag(h, "night").waitFor(); await no(tag(h, "ready"), "先点开上面那张牌"); await tag(h, "card").click(); await tag(h, "ready").click(); for (const x of t.bots) await x.act({ type: "READY" });
  await tag(h, "day").waitFor(); await h.waitForTimeout(1900);
  const views = await Promise.all(t.bots.map((x) => x.get())), boss = views.findIndex((v) => v.mySeat === v.mayor), plain = views.find((v) => v.mySeat !== v.mayor)!.mySeat!;
  if (boss < 0) { await no(h.locator('.we-tokens [data-token="yes"]'), "先点提问的那家"); await h.waitForTimeout(500); await seat(h, plain).click(); await shot(h, "反馈-1村长选中"); }
  else { await no(tag(h, "ask"), "先在上面写个问题"); await tag(h, "input").fill("它是活的吗？"); await tag(h, "ask").click(); await h.locator(".we-pending").waitFor(); await tag(h, "input").fill("能吃吗"); await no(tag(h, "ask"), "先等村长答完上一个"); await shot(h, "反馈-1提问中"); }
  if (boss >= 0) for (let k = 0; k < 36; k++) await t.bots[boss].act({ type: "ANSWER_VOICE", player: plain, token: "no" });
  else for (let k = 0; k < 36; k++) { if (k) await seat(h, plain).click(); await h.locator('.we-tokens [data-token="no"]').click(); if (k < 35) await h.waitForFunction((n) => JSON.parse((window as any).render_game_to_text()).stock.yesno === n, 35 - k); }
  await tag(h, "vote").waitFor(); await h.waitForTimeout(3300); const me = (await read(h)).mySeat!;
  await no(tag(h, "vote-go"), "先点一栋屋子"); await no(seat(h, me), "不能投自己"); await seat(h, plain).click(); await h.waitForTimeout(400); await shot(h, "反馈-2投票选中");
  await tag(h, "vote-go").click(); await h.waitForFunction(() => !!JSON.parse((window as any).render_game_to_text()).myPick); assert.equal(await seat(h, plain).getAttribute("data-mine"), "true"); await no(seat(h, plain), "已经投了，不能改"); await h.waitForTimeout(3000); await shot(h, "反馈-3投完"); t.end();
});
await run("补记", async () => {
  const t = await room(6), { h } = t;
  // 房主要当提问的人，抽到村长就重开
  for (let i = 0; ; i++) {
    assert(i < 40); await tag(h, "start").click(); await tag(h, "word").waitFor(); const s = await t.me(); if (s.mayor !== s.mySeat) break;
    await h.getByRole("button", { name: "菜单" }).click(); await h.getByText("这局作废").click(); await h.getByText(/再点一次/).click(); await tag(h, "again").click(); await tag(h, "lobby").waitFor();
  }
  await mineNight(t, "补记"); await botsNight(t); await sleep(t, "补记");
  const views = await Promise.all(t.bots.map((x) => x.get())), boss = t.bots[views.findIndex((v) => v.mySeat === v.mayor)], k = views.findIndex((v) => v.mySeat !== v.mayor), pal = t.bots[k], palId = views[k].mySeat!, me = (await t.me()).mySeat!;
  const voice = (player: string, token: string) => boss.act({ type: "ANSWER_VOICE", player, token }), blanks = h.getByText("点这里补上问了什么");
  await shot(h, "补记-0还没人问"); await voice(palId, "yes"); await voice(me, "no"); await tag(h, "blank").waitFor(); await h.waitForTimeout(3300); await shot(h, "补记-1空着");
  // 写到一半的提问不能丢
  await tag(h, "input").fill("是红色的吗"); await tag(h, "blank").getByRole("button").click(); await tag(h, "note-input").waitFor();
  assert(await tag(h, "note-input").evaluate((e) => e === document.activeElement), "点开就能打字"); await tag(h, "note-input").fill("它能吃吗？"); await screens(h, "补记-2正在记"); await tag(h, "note-save").click();
  await tag(h, "note").waitFor({ state: "detached" }); assert.equal(await tag(h, "input").inputValue(), "是红色的吗"); assert.equal(await tag(h, "blank").count(), 0);
  // 替别人记；写到一半别人先记好了，就收起来
  await blanks.click(); await tag(h, "note-input").fill("是活的吗？"); await tag(h, "note-save").click(); await h.getByText("记的").waitFor();
  assert.deepEqual((await t.me()).lines.map((l) => [l.text, l.noted]), [["是活的吗?", me], ["它能吃吗?", me]]);
  await voice(palId, "maybe"); await blanks.click(); await tag(h, "note-input").fill("我来记"); const n = (await t.me()).lines.at(-1)!.n;
  assert((await pal.act({ type: "NOTE", line: n, text: "家里有吗？" })).ok); await h.getByText("已经有人记好了").waitFor(); await tag(h, "note").waitFor({ state: "detached" });
  await shot(h, "补记-3记好了"); assert.equal((await t.me()).stock.yesno, 34); t.end();
});
/** 玩家反馈：派对房里手机只剩六百来高，提问后记录被挤成一条缝 */
await run("记录框", async () => {
  for (const [n, height] of [[5, 617], [8, 617], [8, 530]] as const) {
    const t = await room(n), { h } = t; await h.setViewportSize({ width: 402, height });
    const rows = async (what: string, least: number) => { await h.waitForTimeout(300); const got = await h.locator(".we-feed").evaluate((e) => e.clientHeight); assert(got >= least, `${n} 人 ${height} 高，${what}：记录框只有 ${got}`); };
    for (const want of ["村长", "玩家"]) {
      for (let i = 0; ; i++) {
        assert(i < 60); await tag(h, "start").click(); await tag(h, "word").waitFor(); const s = await t.me(); if ((s.mayor === s.mySeat) === (want === "村长")) break;
        await h.getByRole("button", { name: "菜单" }).click(); await h.getByText("这局作废").click(); await h.getByText(/再点一次/).click(); await tag(h, "again").click(); await tag(h, "lobby").waitFor();
      }
      await mineNight(t, "记录框"); await botsNight(t); await sleep(t, "记录框");
      const views = await Promise.all(t.bots.map((x) => x.get())), others = t.bots.filter((_, i) => views[i].mySeat !== views[i].mayor);
      for (const [i, x] of others.entries()) await x.act({ type: "ASK", text: `第${i + 1}个问题` });
      const target = h.locator(".we-target"), yes = h.locator('.we-tokens [data-token="yes"]');
      if (want === "村长") {
        await rows("村长", 75); await yes.click(); await target.getByText("第2个问题").waitFor();
        // 先点屋子再答：答完要回到排队的下一个，不能停在答过的那条
        await seat(h, views[t.bots.indexOf(others[1])].mySeat!).click(); await yes.click(); await target.getByText("第3个问题").waitFor(); assert.equal(await tag(h, "unfix").count(), 0);
        const seen = await h.locator(".we-feed [data-on]").evaluate((e) => { const a = e.getBoundingClientRect(), b = e.closest(".we-feed")!.getBoundingClientRect(); return a.top >= b.top - 1 && a.bottom <= b.bottom + 1; }); assert(seen, "正在答的那条要看得见");
        await h.locator(".we-feed button").first().click(); await tag(h, "unfix").waitFor(); await shot(h, `记录框-${n}人-${height}-改答案`); await tag(h, "unfix").click(); await target.getByText("第3个问题").waitFor();
      } else {
        await tag(h, "quick").click(); await rows("开短语", 75); await tag(h, "input").fill("它是活的吗？"); await tag(h, "ask").click(); await tag(h, "ahead").getByText(`前面还有 ${n - 2} 个`).waitFor();
        await rows("提问后", 75); await shot(h, `记录框-${n}人-${height}-提问后`); await tag(h, "quick").click(); await rows("提问后开短语", 75);
      }
      if (want === "村长") { await h.getByRole("button", { name: "菜单" }).click(); await h.getByText("这局作废").click(); await h.getByText(/再点一次/).click(); await tag(h, "again").click(); await tag(h, "lobby").waitFor(); }
    }
    t.end(); await h.setViewportSize(sizes[0]);
  }
});
await run("德文双人", async () => {
  const [h, q] = pp; for (const p of [h, q]) { await p.goto(base); await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); }
  await h.goto(base + "/?game=we"); await tag(h, "claim").click(); await tag(h, "lobby").waitFor(); await q.goto(h.url()); await tag(q, "claim").click(); await tag(q, "lobby").waitFor();
  await h.getByRole("button", { name: "一人出题一人猜" }).click(); await h.waitForFunction(() => JSON.parse((window as any).render_game_to_text()).settings.duo === "de"); await shot(h, "德文-0候场");
  for (let i = 0; i < 4; i++) {
    await tag(h, "start").click(); await Promise.all([h, q].map((p) => tag(p, "word").waitFor())); const a = await read(h), boss = a.mayor === a.mySeat ? h : q, other = boss === h ? q : h, id = (await read(other)).mySeat!, wolf = (await read(other)).secret!.role === "werewolf";
    await tag(boss, "candidate").first().click(); for (const p of [h, q]) { await tag(p, "night").waitFor(); await tag(p, "card").click(); await tag(p, "ready").click(); } await Promise.all([h, q].map((p) => tag(p, "day").waitFor())); await h.waitForTimeout(2200);
    if (i % 2) { await seat(boss, id).click(); await boss.locator('.we-tokens [data-token="correct"]').click(); await tag(boss, "sure").click(); }
    else { for (let k = 0; k < 36; k++) { await seat(boss, id).click(); await boss.locator('.we-tokens [data-token="no"]:not(:disabled)').click(); if (k < 35) await boss.waitForFunction((left) => JSON.parse((window as any).render_game_to_text()).stock.yesno === left, 35 - k); } await tag(boss, "trust").waitFor(); await boss.waitForTimeout(3200); if (!i) { await shot(boss, "德文-6判断-村长"); await shot(other, "德文-6判断-对方"); } await tag(boss, "trust").click(); }
    await Promise.all([h, q].map((p) => tag(p, "winner").waitFor())); const o = (await read(h)).outcome!; assert.equal(o.winners.length, wolf ? 1 : 2); await shot(h, `德文-8结算-${o.reason}-${wolf ? "狼" : "民"}`);
    await tag(h, "again").click(); await Promise.all([h, q].map((p) => tag(p, "lobby").waitFor()));
  }
});
await run("双人局", async () => {
  const [h, q] = pp; const seen = new Set<string>();
  for (const p of [h, q]) { await p.goto(base); await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); }
  await h.goto(base + "/?game=we"); await tag(h, "claim").click(); await tag(h, "lobby").waitFor(); const url = h.url();
  await q.goto(url); await tag(q, "claim").click(); await tag(q, "lobby").waitFor(); await h.getByText("天黑，开始（2 人）").waitFor(); await shot(h, "双人-0候场-房主"); await shot(q, "双人-0候场-玩家");
  for (let i = 0; i < 14 && seen.size < 4; i++) {
    await tag(h, "start").click(); await Promise.all([h, q].map((p) => tag(p, "word").waitFor()));
    const a = await read(h), b = await read(q), boss = a.mayor === a.mySeat ? h : q, other = boss === h ? q : h;
    await tag(boss, "candidate").first().click();
    for (const p of [h, q]) { await tag(p, "night").waitFor(); await tag(p, "card").click(); } if (!i) await shot(h, "双人-2身份");
    for (const p of [h, q]) await tag(p, "ready").click(); await Promise.all([h, q].map((p) => tag(p, "day").waitFor()));
    const wolf = a.secret!.role === "werewolf" ? h : b.secret!.role === "werewolf" ? q : null, id = (boss === h ? b : a).mySeat!;
    if (!i) { await h.waitForTimeout(2100); await shot(h, "双人-3白天-房主"); await shot(q, "双人-3白天-玩家"); }
    const guess = i % 2 === 0; seen.add((guess ? "猜中" : "没猜中") + (wolf ? "有狼" : "无狼"));
    if (guess) {
      await seat(boss, id).click(); await boss.locator('.we-tokens [data-token="correct"]').click(); await tag(boss, "sure").click();
      if (wolf) { await tag(wolf, "hunt").waitFor(); await wolf.waitForTimeout(4400); await shot(wolf, "双人-6指认"); await seat(wolf, "@table").click(); await tag(wolf, "hunt-go").click(); }
    } else {
      for (let k = 0; k < 36; k++) { await seat(boss, id).click(); await boss.locator('.we-tokens [data-token="no"]:not(:disabled)').click(); if (k < 35) await boss.waitForFunction((left) => JSON.parse((window as any).render_game_to_text()).stock.yesno === left, 35 - k); }
      await Promise.all([h, q].map((p) => tag(p, "vote").waitFor())); await h.waitForTimeout(3400); await shot(h, "双人-6投票-房主"); await shot(q, "双人-6投票-玩家");
      for (const p of [h, q]) { await seat(p, "@table").click(); await tag(p, "vote-go").click(); }
    }
    await h.waitForTimeout(600); if (i < 2) await h.screenshot({ path: join(out, `双人-7揭晓-${i}.png`) });
    await Promise.all([h, q].map((p) => tag(p, "winner").waitFor())); const o = (await read(h)).outcome!, kind = `${o.reason}-${o.winners.length}`;
    if (!guess) assert.equal(o.winners.length, wolf ? 1 : 2); else if (!wolf) assert.equal(o.winners.length, 2);
    await shot(h, `双人-8结算-${kind}-房主`); await shot(q, `双人-8结算-${kind}-玩家`);
    await tag(h, "again").click(); await Promise.all([h, q].map((p) => tag(p, "lobby").waitFor()));
  }
});
assert.deepEqual(errors, [], "浏览器报错");
await browser.close();
console.log("通过，截图在", out);
