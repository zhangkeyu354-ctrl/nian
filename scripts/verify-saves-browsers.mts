// 关卡存档真开网页走一遍：先用规则引擎真的打赢几关存下来，再开服务器，两部手机在普通房和派对房里接着打。
// 先 npm run build，再 npx tsx scripts/verify-saves-browsers.mts。截图在 output/saves/。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "playwright";
import { botFor } from "../packages/boss-fighters/src/index.ts";
import { BFRoomStore } from "../apps/server/src/bf-rooms.ts";
import { deviceKey, saveStoreBeside } from "../apps/server/src/saves.ts";

const PORT = 4080 + Math.floor(Math.random() * 100), BASE = `http://127.0.0.1:${PORT}`, OUT = join("output", "saves"), root = mkdtempSync(join(tmpdir(), "saves-web-"));
mkdirSync(OUT, { recursive: true });
const ids = ["a".repeat(24), "b".repeat(24), "c".repeat(24)], bad: string[] = [], errors: string[] = [];
const check = (what: string, ok: boolean) => { console.log((ok ? "✓ " : "✗ ") + what); if (!ok) bad.push(what); };

/** 真的打：电脑替两个人出牌，打到打赢 want 关为止 */
function played(want: number) {
  const store = new BFRoomStore(join(root, "bf-rooms")), room = store.create(), a = room.claim("阿明"), b = room.claim("小雨");
  room.lobby(a, { type: "PICK", race: "dwarf", cls: "warrior" }); room.lobby(b, { type: "PICK", race: "elf", cls: "mage" }); room.lobby(a, { type: "SET_DIFFICULTY", difficulty: "beginner" });
  for (let fight = 0; fight < 40 && (room.file.campaign?.progress ?? -1) < want - 1; fight++) {
    room.lobby(a, { type: "START" });
    for (let i = 0; i < 3000 && !room.over; i++) { const s = room.state!; if (s.phase === "chooseStarter") { room.commit({ type: "CHOOSE_STARTER", seat: 0, by: 0 }); continue; } const c = botFor(s, 0) ?? botFor(s, 1); if (!c) throw Error("卡住 " + s.phase); room.commit(c); }
    for (const t of [a, b]) { const p = room.file.campaign!.pendingLoot; if (p) room.lobby(t, { type: "PICK_LOOT", card: p.offer.find(x => !Object.values(p.picked).includes(x))! }); }
    room.lobby(a, { type: "BACK_TO_LOBBY" });
  }
  store.save(room);
  const c = room.file.campaign!, m = store.saves.byCode("bf", room.file.campaignCode!)!, key = m.room!;
  store.saves.write("bf", key, c, m, [{ device: deviceKey(ids[0]), name: "阿明", slot: "0" }, { device: deviceKey(ids[1]), name: "小雨", slot: "1" }]);
  // 时序谜局放一份打到 1-3 的
  store.saves.write("tt", "tt:昨天那桌", { book: { tried: { "1-1": 2, "1-2": 1 }, done: { "1-1": { n: 2, tokens: [] }, "1-2": { n: 2, tokens: [] } } }, clock: "1-3", tokens: [], free: false, bonus: 0 }, { title: "接下来：1-3", detail: "解开了 2 面钟" }, [{ device: deviceKey(ids[0]), name: "阿明" }, { device: deviceKey(ids[1]), name: "小雨" }]);
  return { wins: c.progress + 1, code: room.file.campaignCode!, title: m.title };
}
const day1 = played(3); console.log("第一天", day1); check("第一天真的打赢了关卡", day1.wins >= 1);

/** 炸弹克星：上次这两个人拆成过三关 */
const bbSave = (() => { const c = "BB2024"; saveStoreBeside(join(root, "bb-rooms")).write("bb", "bb:OLD1:1", { mission: 4, cleared: [1, 2, 3], tries: { 1: 1, 2: 2, 3: 1, 4: 1 } }, { title: "接下来：第 4 关", detail: "拆成过 3 关" }, [{ device: deviceKey(ids[0]), name: "阿明" }, { device: deviceKey(ids[1]), name: "小雨" }], c); return c; })();
/** 永恒牌：上次这两个人过了两章的入门，正要打迷宫 */
const edSave = (() => { const c = "ED2026"; saveStoreBeside(join(root, "ed-rooms")).write("ed", "ed:OLD1:1", { stage: "C", level: "beginner", cleared: ["A:beginner", "B:beginner"], tries: { "A:beginner": 2, "B:beginner": 1, "C:beginner": 1 }, best: {} }, { title: "接下来：迷宫（入门）", detail: "过了 2 关" }, [{ device: deviceKey(ids[0]), name: "阿明" }, { device: deviceKey(ids[1]), name: "小雨" }], c); return c; })();
/** 天合小队：上次这两个人飞成过两条航线，正要飞伦敦 */
const skySave = (() => { const c = "SKY226"; saveStoreBeside(join(root, "sky-rooms")).write("sky", "sky:OLD1:1", { id: "LHR-green", perks: [], cleared: ["YUL-green", "HND-green"], tries: { "YUL-green": 2, "HND-green": 1 } }, { title: "接下来：伦敦希思罗（入门）", detail: "飞成 2 条航线" }, [{ device: deviceKey(ids[0]), name: "阿明" }, { device: deviceKey(ids[1]), name: "小雨" }], c); return c; })();

const env = { ...process.env, PORT: String(PORT), HOST: "127.0.0.1", DBD_DATA_DIR: join(root, "rooms") };
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
const srv = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: "ignore" });
process.on("exit", () => srv.kill());
for (let i = 0; i < 80; i++) { if (await fetch(BASE + "/api/health").then(r => r.ok, () => false)) break; await new Promise(r => setTimeout(r, 250)); }
const phone = async (id: string, size = { width: 390, height: 844 }) => {
  const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 2 }); await ctx.addCookies([{ name: "zl_d", value: id + ".2026-12-01", url: BASE }]);
  await ctx.addInitScript(() => { for (const id of ["puppet", "prince", "soulHuntress", "aetherDragon", "stoneGolem"]) localStorage.setItem(`bf-scene-seen:${id}:before`, "1"); });
  const page = await ctx.newPage(); page.on("pageerror", e => errors.push(e.message)); return page;
};
const enter = async (p: Page, url: string, name: string) => { await p.goto(url); await p.waitForURL(/room=[A-Z0-9]{4}/); await p.getByTestId("bf-name").fill(name); await p.getByTestId("bf-claim").click(); await p.getByTestId("bf-hero-picker").waitFor(); };
const fits = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
const shot = (p: Page, name: string) => p.screenshot({ path: join(OUT, name + ".png") });
try {
  // 普通房：换小雨开房间，两个人都改了昵称
  const a = await phone(ids[0]), b = await phone(ids[1], { width: 360, height: 640 });
  await enter(b, BASE + "/?game=bf", "雨"); const code = new URL(b.url()).searchParams.get("room")!;
  await b.getByTestId("saved-game").waitFor(); check("只有一个人到场时就看得到存档", (await b.getByTestId("saved-game").innerText()).includes(day1.title));
  await enter(a, `${BASE}/?game=bf&room=${code}`, "明"); await a.getByTestId("saved-game").waitFor();
  check("不是房主的人没有「接着打」按钮", await a.getByTestId("saved-game-load").count() === 0);
  await b.getByTestId("saved-games").scrollIntoViewIfNeeded(); await shot(b, "1-普通房-房主"); await shot(a, "2-普通房-队友"); check("两部手机都没有横向溢出", await fits(a) && await fits(b));
  await b.getByTestId("saved-game-load").click(); await a.getByTestId("save-note").waitFor(); await b.getByTestId("save-note").waitFor();
  check("读档后存档码不变", await b.getByTestId("save-code").innerText() === day1.code); check("存档入口收起来了", await b.getByTestId("saved-games").count() === 0);
  const seats = await a.locator(".bf-seats li").allInnerTexts(); check("读档的人还是房主", seats[1].includes("房主")); check("改了昵称也回到自己的英雄", seats[0].startsWith("明") && seats[1].startsWith("雨"));
  await a.getByTestId("save-note").scrollIntoViewIfNeeded(); await shot(a, "3-读档以后");
  await b.getByTestId("bf-start").click(); await a.locator(".bf-heroes").waitFor(); check("接着打能开战", true);

  // 派对房：新手机用存档码
  const c = await phone(ids[2]), d = await phone(ids[0]); await c.goto(BASE + "/?party=new"); await c.locator(".party-lobby").waitFor(); const party = new URL(c.url()).searchParams.get("party")!;
  await d.goto(`${BASE}/?party=${party}`); await d.locator(".party-lobby").waitFor(); await c.locator('.party-games button[data-game="bf"]').click(); await c.locator(".party-detail .party-start-button").click();
  await Promise.all([c, d].map(p => p.getByRole("button", { name: "我看懂了" }).click({ timeout: 6000 }).catch(() => {})));
  await c.getByTestId("saved-game").waitFor(); check("派对房里，队友玩过的存档房主也看得到", true);
  await c.getByTestId("saved-game-code-open").click(); await c.getByTestId("saved-game-code").fill("zzzzzz"); await c.getByTestId("saved-game-code-load").click(); await c.locator(".saved-games-error").waitFor(); await c.getByTestId("saved-games").scrollIntoViewIfNeeded(); await shot(c, "4-派对房-存档码不对");
  await c.getByTestId("saved-game-code").fill(day1.code.toLowerCase()); await c.getByTestId("saved-game-code-load").click(); await d.getByTestId("save-note").waitFor(); check("派对房用存档码接着打", await d.getByTestId("save-code").innerText() === day1.code);
  c.on("dialog", x => void x.accept()); await c.getByRole("button", { name: "换个冒险团" }).click(); await c.getByTestId("saved-game").waitFor(); check("从头开始以后，旧存档还在", (await c.getByTestId("saved-game").innerText()).includes(day1.title));
  // 时序谜局：换小雨开桌
  const sit = async (p: Page, url: string, name: string) => { await p.goto(url); await p.waitForURL(/room=[A-Z0-9]{4}/); await p.locator(".tt-sit input").fill(name); await p.locator(".tt-sit button").click(); await p.getByTestId("tt-pick").waitFor(); };
  const e = await phone(ids[0]), g = await phone(ids[1], { width: 360, height: 640 }); await sit(g, BASE + "/?game=tt&new=1", "小雨"); const t2 = new URL(g.url()).searchParams.get("room")!; await sit(e, `${BASE}/?game=tt&room=${t2}`, "阿明"); await g.getByTestId("saved-game").waitFor(); await e.getByTestId("saved-game").waitFor();
  await g.getByTestId("saved-games").scrollIntoViewIfNeeded(); await shot(g, "5-时序谜局-房主"); await e.getByTestId("saved-games").scrollIntoViewIfNeeded(); await shot(e, "6-时序谜局-队友"); check("时序谜局没有横向溢出", await fits(g) && await fits(e));
  await g.getByTestId("saved-game-load").click(); await g.getByTestId("saved-games").waitFor({ state: "detached" }); check("时序谜局停在该打的那一关", (await g.getByTestId("tt-pick").innerText()).includes("1-3")); await g.getByTestId("tt-pick").click(); await g.getByTestId("save-note").waitFor(); await shot(g, "7-时序谜局-选关"); check("时序谜局读档后看得到存档码", /^[A-Z0-9]{6}$/.test(await g.getByTestId("save-code").innerText()));

  // 炸弹克星：普通房接着打，打完一局存回同一份
  const h = await phone(ids[1], { width: 360, height: 640 }); await h.goto(BASE + "/?game=bb"); await h.locator(".bb-form input").first().fill("雨"); await h.getByRole("button", { name: "开一桌" }).click(); await h.getByTestId("saved-game").waitFor(); await h.waitForTimeout(400); await shot(h, "8-炸弹克星-准备页"); check("炸弹克星：360 宽没有横向溢出", await fits(h));
  await h.getByTestId("saved-game-load").click(); await h.getByTestId("save-note").waitFor(); check("炸弹克星：接着打，关卡和存档码都对", await h.getByTestId("save-code").innerText() === bbSave && (await h.getByTestId("bb-mission").innerText()).includes("第 4 关")); await shot(h, "9-炸弹克星-读档以后");
  await h.getByTestId("bb-add-bot").click(); await h.getByTestId("bb-start").click(); await h.locator(".bb-brief").waitFor(); check("炸弹克星：接着打能开局", true);

  // 永恒牌：普通房接着打
  const k = await phone(ids[1], { width: 360, height: 640 }); await k.goto(BASE + "/?game=ed"); await k.locator(".ed-form input").first().fill("雨"); await k.getByRole("button", { name: "开一桌" }).click(); await k.getByTestId("saved-game").waitFor(); await k.waitForTimeout(400); await shot(k, "10-永恒牌-准备页"); check("永恒牌：360 宽没有横向溢出", await fits(k));
  await k.getByTestId("saved-game-load").click(); await k.getByTestId("save-note").waitFor(); check("永恒牌：接着打，章节和存档码都对", await k.getByTestId("save-code").innerText() === edSave && (await k.locator(".ed-ticket").innerText()).includes("迷宫")); await shot(k, "11-永恒牌-读档以后");
  await k.getByTestId("ed-stage").click(); check("永恒牌：打过的章节有记号", (await k.getByTestId("ed-stage-A").innerText()).includes("过了 1")); await shot(k, "12-永恒牌-选章"); await k.getByRole("button", { name: "关闭" }).click();
  await k.getByTestId("ed-start").click(); await k.locator(".ed-table").waitFor(); check("永恒牌：接着打能开局", true);
  // 天合小队：普通房接着飞
  const q = await phone(ids[1], { width: 360, height: 640 }); await q.goto(BASE + "/?game=sky"); await q.locator(".sky-form input").first().fill("雨"); await q.getByRole("button", { name: "开一桌" }).click(); await q.getByTestId("saved-game").waitFor(); await q.waitForTimeout(400); await shot(q, "13-天合小队-准备页"); check("天合小队：360 宽没有横向溢出", await fits(q));
  await q.getByTestId("saved-game-load").click(); await q.getByTestId("save-note").waitFor(); check("天合小队：接着飞，航线和存档码都对", await q.getByTestId("save-code").innerText() === skySave && (await q.getByTestId("sky-route").innerText()).includes("伦敦")); await shot(q, "14-天合小队-读档以后"); await q.getByTestId("sky-add-bot").first().click(); await q.getByTestId("sky-start").click(); await q.locator(".sky-table").waitFor(); check("天合小队：接着飞能开局", true);
  check("页面没有报错", !errors.length); if (errors.length) console.log(errors);
} catch (e) { console.error(e); bad.push("中途停下"); } finally { await browser.close(); const gone = new Promise(r => srv.once("exit", r)); srv.kill(); await gone; rmSync(root, { recursive: true, force: true }); }
console.log(bad.length ? "没通过：" + bad.join("；") : "全部通过"); process.exit(bad.length ? 1 : 0);
