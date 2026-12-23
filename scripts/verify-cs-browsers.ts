// 犯罪现场整局实测：调查员、专家、凶手三个真浏览器，其他座位是用联机协议出手的假玩家。
// 真的去点、去拖、去按住：看身份、挑牌锁定、放标记、换板、红笔、指认（先错后对）、反杀、刷新、聊天。
// 每个阶段在几种屏幕上查：整页能不能滚、有没有出屏、文字放不放得下、底栏挡没挡住牌；全程查网页报错。
// 自己开服务器（时钟能往前拨，不用等天亮），用法：npm run build，然后
//   N=8 SHOTS=/tmp/shots npm run verify:cs-browsers
// N 人数；CARDS 每类几张（3/4/5）；EVENT=event-01…06 只查那个特殊事件；VPS 要查的屏幕；PORT 端口（同时跑几份要不同）
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { chromium, type Locator, type Page } from "playwright";
import { NAMES, table, type CsBot } from "./cs-bots.ts";

const N = Number(process.env.N ?? 8), CARDS = Number(process.env.CARDS ?? 4), EVENT = process.env.EVENT ?? "", PORT = process.env.PORT ?? "3431", OUT = process.env.SHOTS ?? "/tmp/cs-shots", URL = `http://127.0.0.1:${PORT}`;
const VPS = (process.env.VPS ?? "390x844,360x640,844x390,768x1024,1440x900").split(",").map((x) => x.split("x").map(Number) as [number, number]);
mkdirSync(OUT, { recursive: true });
const clock = `${OUT}/clock-${PORT}`; let ahead = 0; const skip = (ms: number) => writeFileSync(clock, String((ahead += ms))); skip(0);
const server = spawn(process.execPath, ["--import", "tsx", "--import", "./scripts/cs-clock.mjs", "apps/server/src/main.ts"], { env: { ...process.env, PORT, CS_CLOCK: clock, CS_EVENT: EVENT }, stdio: "ignore" });
process.on("exit", () => server.kill("SIGKILL"));
const rest = (ms: number) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; i < 60 && !(await fetch(URL + "/api/health").then((r) => r.ok, () => false)); i++) await rest(250);

const browser = await chromium.launch({ executablePath: process.env.PW_CHROME ?? process.env.PW_EXEC ?? undefined }), problems = new Set<string>(), did: string[] = [];
const need = (ok: unknown, what: string) => { if (ok) did.push(what); else problems.add("没做到：" + what); };
async function sit(code: string, bot: CsBot) {
  const c = await browser.newContext({ viewport: { width: VPS[0][0], height: VPS[0][1] }, hasTouch: true });
  await c.addInitScript("window.__name = (f) => f");
  await c.addInitScript(([k, v]) => { localStorage.setItem(k, v); localStorage.setItem("crime-scene:tutorial-seen", "1"); localStorage.setItem("crime-scene:forensic-guide-seen", "1"); }, ["crime-scene:" + code, bot.token]);
  const p = await c.newPage(); p.setDefaultTimeout(8000);
  p.on("pageerror", (e) => problems.add("页面报错 " + e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/favicon|ERR_|404|Failed to load|vibrate/.test(m.text())) problems.add("控制台 " + m.text().slice(0, 200)); });
  await p.goto(`${URL}/?game=crime-scene&room=${code}`); await p.locator(".cs-app:not(.cs-entry)").waitFor();
  return p;
}
const audit = (p: Page) => p.evaluate(() => {
  document.getAnimations().forEach((a) => { try { a.finish(); } catch { /* 循环动画停不了 */ } });
  const out: string[] = [], W = innerWidth, H = innerHeight, play = !!document.querySelector(".cs-play");
  if (document.documentElement.scrollWidth > W + 1) out.push("页面横向溢出");
  if (play && document.documentElement.scrollHeight > H + 1) out.push("牌桌能上下滚");
  const dock = document.querySelector(".cs-play .cs-dock")?.getBoundingClientRect();
  for (const e of document.querySelectorAll<HTMLElement>(".cs-app button,.cs-app b,.cs-app small,.cs-app p,.cs-note,.cs-opt,.cs-card-name,.cs-seat,.cs-tile")) {
    const r = e.getBoundingClientRect(), s = getComputedStyle(e), who = `${e.className} ${(e.textContent ?? "").slice(0, 12)}`;
    if (!r.width || s.visibility === "hidden" || e.closest(".sr-only,.cs-curtain,.cs-pop,.cs-tabs,.cs-quick,.cs-draw5,.cs-menu:not(.open)")) continue;
    if (r.left < -2 || r.right > W + 2) out.push("左右出屏 " + who);
    if (play && !e.closest(".cs-final,.cs-all.scroll,.cs-hunt,.cs-sheet") && (r.top < -2 || r.bottom > H + 2)) out.push("上下出屏 " + who);
    if (dock && e.matches(".cs-seat,.cs-tile") && !e.closest(".cs-all.scroll") && r.bottom > dock.top + 3) out.push(`底栏盖住 ${Math.round(r.bottom - dock.top)}px ${who}`);
    if (s.display !== "inline" && !e.closest(".cs-tool,.cs-seat-head,.cs-seat-name") && s.textOverflow !== "ellipsis" && e.scrollWidth > e.clientWidth + 2) out.push("文字放不下 " + who);
    if (e.matches(".cs-card-name") && e.scrollHeight > e.parentElement!.clientHeight + 2) out.push("牌名放不下 " + who);
  }
  return [...new Set(out)];
});
/** 在每种屏幕上查一遍并截图 */
async function look(p: Page, name: string, only = VPS) {
  for (const [w, h] of only) { await p.setViewportSize({ width: w, height: h }); await rest(330); (await audit(p)).forEach((x) => problems.add(`${name} ${w}×${h}：${x}`)); await p.screenshot({ path: `${OUT}/${name}-${w}x${h}.jpg`, type: "jpeg", quality: 84 }); }
  await p.setViewportSize({ width: VPS[0][0], height: VPS[0][1] }); await rest(200);
}
const hold = async (p: Page, l: Locator, ms: number, during?: () => Promise<unknown>) => { await l.hover(); await p.mouse.down(); await rest(ms); await during?.(); await p.mouse.up(); };
const drag = async (p: Page, a: Locator, b: Locator, dy = 0) => { const x = (await a.boundingBox())!, y = (await b.boundingBox())!; await p.mouse.move(x.x + x.width / 2, x.y + x.height / 2); await p.mouse.down(); await p.mouse.move(x.x + x.width / 2 + 9, x.y + x.height / 2 + 9, { steps: 3 }); await p.mouse.move(y.x + y.width / 2, y.y + y.height / 2 + dy, { steps: 8 }); await p.mouse.up(); };
const pop = () => rest(2400);

const t = await table(URL, N, { cardsPerKind: CARDS, mode: "online", ...(EVENT ? { eventsEnabled: true } : {}) });
if (!EVENT) { const host = await sit(t.code, t.bots[0]); await look(host, "候场"); await host.context().close(); }
const begin = async () => { await t.bots[0].lobby({ type: "start" }); await rest(200); };
const night = async () => { const e = t.expert(), k = t.by("killer")!, m = k.v.players[k.seat]; await e.act({ type: "start", location: e.v.locationOptions[0] }); await rest(100); await k.act({ type: "choose", clue: m.clues[0], means: m.means[0] }); skip(240_000); await t.wait(() => e.v.phase === "round1_search"); await t.mark(); await e.act({ type: "brief" }); await rest(150); };
const seatOf = (p: Page, seat: number) => p.locator(".cs-seat").filter({ has: p.locator(`.cs-seat-head > b:text-is("${NAMES[seat]}")`) });

if (EVENT) {
  await begin(); await night();
  let e = t.expert();
  if (EVENT === "event-03") { // 要先有上一局破案的人
    const s = t.by("investigator")!, k = t.by("killer")!, a = e.v.answer; await s.act({ type: "solve", guess: { owner: k.seat, clue: a.clue, means: a.means } }); await rest(200);
    if (e.v.phase === "witness_hunt") { await k.act({ type: "suggest", target: s.seat }); await k.act({ type: "submit_hunt" }); await rest(200); }
    await t.bots[0].lobby({ type: "rematch" }); await rest(200); await begin(); await night(); e = t.expert();
  }
  while (e.v.phase === "round1_brief") await e.act({ type: "next_speaker" });
  await e.act({ type: "draw" }); await rest(300); need(e.v.event?.id === EVENT, "抽到 " + EVENT);
  const doer = EVENT === "event-01" ? t.by("witness")! : EVENT === "event-05" ? t.bots.find((b) => b.seat === (e.seat - 1 + N) % N)! : EVENT === "event-03" ? t.bots.find((b) => b.seat === e.v.bonusSeat)! : e;
  const [a, o] = await Promise.all([sit(t.code, doer), sit(t.code, t.bots.find((b) => b !== doer && b !== e)!)]);
  await Promise.all([look(a, EVENT + "-操作"), look(o, EVENT + "-旁观")]);
  const tile = a.locator("button.cs-tile.scene"), go = a.locator(".cs-dock .cs-primary");
  if (EVENT === "event-01") await tile.first().click();
  if (EVENT === "event-02") { await a.locator(".cs-draw5 button:enabled").first().click(); await a.locator("button.cs-tile").first().click(); }
  if (EVENT === "event-04") await a.locator("button.cs-opt").nth(1).click();
  if (EVENT === "event-05") await seatOf(a, doer.seat).locator(".cs-card.clue").nth(1).click();
  if (EVENT === "event-06") { await tile.nth(0).click(); await tile.nth(1).click(); }
  if (EVENT === "event-03") await a.getByRole("button", { name: "放弃机会" }).click(); else await go.click();
  await rest(500); need(EVENT === "event-05" ? e.v.event?.exclusionNext !== doer.seat : e.v.phase === "round2_search", "事件做完接着走");
} else {
  await begin();
  const e = t.expert(), k = t.by("killer")!, m = t.bots.find((b) => b.role === "investigator")!;
  const [inv, exp, kil] = await Promise.all([sit(t.code, m), sit(t.code, e), sit(t.code, k)]);
  await Promise.all([look(inv, "开局-调查员"), look(exp, "开局-选地点")]);
  need(!(await inv.locator(".cs-role-front").textContent()), "不按住时身份不显示");
  await hold(inv, inv.locator(".cs-role-btn"), 500, async () => need((await inv.locator(".cs-role-front").textContent())?.includes("调查员"), "按住看到身份"));
  await exp.locator(".cs-locs > button").first().click(); await exp.locator(".cs-locs .cs-primary").click(); await pop();
  await drag(kil, kil.locator(".cs-plot .cs-card.means").first(), kil.locator(".cs-slot.means")); await kil.locator(".cs-plot .cs-card.clue").nth(1).click(); await rest(300);
  need(await kil.locator(".cs-slot.full").count() === 2, "拖一张、点一张，两格都放上");
  await Promise.all([look(kil, "夜里-凶手"), look(inv, "夜里-调查员", VPS.slice(0, 2))]);
  await hold(kil, kil.locator(".cs-hold"), 950); await rest(400); need(await kil.locator(".cs-banner").textContent().then((x) => x?.includes("已锁定")), "按住锁定作案的牌");
  skip(240_000); await t.wait(() => e.v.phase === "round1_search"); await pop();
  for (let i = 0; i < 4; i++) await exp.locator(".cs-tile").nth(i).locator(".cs-opt").nth(i).click();
  await drag(exp, exp.locator(".cs-pin-drag"), exp.locator(".cs-tile").nth(4).locator(".cs-opt").nth(0), 26); await rest(200); // 落点在手指上方一点
  need(await exp.locator(".cs-opt.draft").count() >= 5, "拖弹壳放标记");
  await Promise.all([look(exp, "搜证-专家"), look(inv, "搜证-调查员")]);
  await exp.locator(".cs-dock .cs-primary").click(); await t.wait(() => Object.keys(e.v.board.markers).length >= 5); await t.mark(); await rest(400);
  await exp.getByRole("button", { name: "请大家发言" }).click(); await rest(9000); // 等线索一条条亮完
  // 红笔、聊天、放大
  const others = m.v.players.map((p: { seat: number }) => p.seat).filter((x: number) => x !== m.seat && x !== e.seat && x !== k.seat);
  await inv.getByRole("button", { name: "红笔" }).click(); await seatOf(inv, others.at(-1)).locator(".cs-card").nth(2).click(); await inv.locator(".cs-tool.on").click(); need(await inv.locator(".cs-card.crossed").count() === 1, "红笔划掉");
  await inv.getByRole("button", { name: /讨论/ }).click(); await inv.getByLabel("说点什么").fill("我觉得是他"); await inv.getByRole("button", { name: "发送" }).click(); await rest(400); need(await inv.locator(".cs-chat-log .mine").count() === 1, "打字发言"); await look(inv, "聊天", VPS.slice(0, 3));
  await inv.keyboard.press("Escape"); if (await inv.locator(".cs-sheet-wrap").count()) await inv.mouse.click(180, 30); await rest(300);
  await inv.reload(); await inv.locator(".cs-seat").first().waitFor(); await rest(900); need(await inv.locator(".cs-card.crossed").count() === 1, "刷新后回到牌桌，红笔还在");
  // 指错
  await seatOf(inv, others[0]).locator(".cs-card.means").first().click(); await seatOf(inv, others[0]).locator(".cs-card.clue").nth(1).click(); await rest(300);
  await Promise.all([look(inv, "发言-选好两张"), look(exp, "发言-专家")]);
  await inv.locator(".cs-seat-head").first().click(); await rest(300); await look(inv, "发言-放大一家"); await inv.getByRole("button", { name: "全桌" }).click();
  await hold(inv, inv.locator(".cs-hold"), 950); await exp.locator(".cs-show").waitFor(); await rest(4300); await exp.screenshot({ path: `${OUT}/指认-错.png` });
  need(await exp.locator(".cs-show.wrong").count() === 1, "指错演出"); await exp.locator(".cs-show").waitFor({ state: "detached" }); need(!m.v.badges[m.seat], "徽章用掉");
  while (e.v.phase === "round1_brief") await e.act({ type: "next_speaker" });
  await pop(); await exp.getByRole("button", { name: "抽一块新板" }).click(); await exp.locator(".cs-drawn").waitFor(); await exp.locator("button.cs-tile.scene").first().click(); await rest(200); await look(exp, "第二轮-换板");
  await exp.locator(".cs-dock .cs-primary").click(); await rest(500); need(e.v.board.replaced, "换板");
  // 指对
  const s = t.bots.find((b) => b.role === "investigator" && b !== m) ?? t.by("witness"), a = k.v.answer;
  if (s) {
    await t.mark(); await s.act({ type: "solve", guess: { owner: k.seat, clue: a.clue, means: a.means } }); await rest(4400); await inv.screenshot({ path: `${OUT}/指认-对.png` }); need(await inv.locator(".cs-show.right").count() === 1, "指对演出");
    await inv.locator(".cs-show").waitFor({ state: "detached" }); await pop();
    if (e.v.phase === "witness_hunt") {
      need(k.v.hunt.deadline - (k.s.now) > 50_000 , "反杀的 60 秒从演出后开始算");
      await kil.locator(".cs-hunt button").first().click(); await rest(200); await look(kil, "反杀-凶手"); await hold(kil, kil.locator(".cs-hold"), 950); await t.wait(() => e.v.phase === "result");
    }
    await rest(9000); await Promise.all([look(inv, "结案"), look(kil, "结案-凶手", VPS.slice(0, 1))]); need(await inv.locator(".cs-roles li.in").count() === N, "身份全部翻开");
    await t.bots[0].lobby({ type: "rematch" }); await inv.locator(".cs-lobby").waitFor(); did.push("再来一局回到房间");
  }
}
console.log(`${EVENT || N + " 人"} 做到：${did.join("、")}`);
console.log(problems.size ? "问题：\n" + [...problems].join("\n") : "没有发现问题");
await browser.close();
process.exit(problems.size ? 1 : 0);
