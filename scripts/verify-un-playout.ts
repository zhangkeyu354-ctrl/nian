// UNO「全部打完才结束」浏览器验证（2026-12-23）：两部手机（390×844）加一个人机，普通房和派对房各打完一整局。
// 检查：先出完的人变成观战、操作栏和手牌不出屏、没有横向溢出、结算名次完整、能再来一场、页面无报错。
// 运行：npm run build 后 OUT=output/un-playout npx tsx scripts/verify-un-playout.ts
import { chromium, type Page } from "playwright";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { UNRoomStore, type UNRoom } from "../apps/server/src/un-rooms.ts";
import { botMove } from "../packages/uno/src/bot.ts";
import { isWild, playable, reduceUN, rng, type Mode } from "../packages/uno/src/index.ts";

const OUT = process.env.OUT ?? "output/un-playout";
mkdirSync(OUT, { recursive: true });
const finder = createServer();
finder.listen(0, "127.0.0.1");
await once(finder, "listening");
const port = (finder.address() as { port: number }).port;
finder.close();
await once(finder, "close");
const base = `http://127.0.0.1:${port}`;
const root = mkdtempSync(join(tmpdir(), "un-playout-"));
/** 摆一局打到「房主下一张就第一个出完」的残局，用来稳定看到先出完的人坐着看的画面 */
function fixture(mode: Mode, bots: number) {
  const store = new UNRoomStore(join(root, "un"));
  const room: UNRoom = store.create();
  const token = room.claim("名字特别长的房主小朋友");
  for (let i = 0; i < bots; i++) room.lobby(token, { type: "ADD_BOT" });
  room.lobby(token, { type: "SET_RULES", rules: { mode, playOut: true } });
  // 换成真人常用的四字昵称，看座位上名字放不放得下
  const nick = ["柚子小姐", "无敌大王", "阿甲同学", "星期八呀", "不吃香菜", "奶茶三分", "快乐小狗", "晚睡冠军", "今天赢麻"];
  room.file.players.filter((p) => p.bot).forEach((p, i) => { p.name = nick[i]!; });
  const lobby = structuredClone(room.file);
  const rand = rng(7);
  for (let tryNo = 0; tryNo < 4000; tryNo++) {
    room.file = structuredClone(lobby);
    room.lobby(token, { type: "START" });
    let s = room.state!;
    for (let step = 0; step < 400 && s.phase !== "FINISHED"; step++) {
      const ids = playable(s, 0), last = s.players[0]!.hand;
      if (s.phase === "PLAY" && s.turn === 0 && last.length === 1 && s.players[0]!.uno && ids.length && !isWild(last[0]!.k) && s.players.every((p) => p.place === null)) {
        store.save(room);
        return { code: room.code, token };
      }
      const c = s.players.map((_, i) => botMove(s, (s.turn + i) % s.players.length, rand)).find(Boolean)!;
      s = room.state = reduceUN(s, c);
      room.file.commands.push(c);
      if (s.players.some((p) => p.place !== null)) break;
    }
  }
  throw new Error("没摆出残局：" + mode + bots);
}
const cases = ([["classic", 2], ["classic", 9], ["flip", 5], ["mercy", 3], ["classic", 9]] as [Mode, number][]).map(([mode, bots]) => ({ mode, bots, ...fixture(mode, bots) }));
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
const child = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], {
  env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", WT_DISABLE: "1", UN_DATA_DIR: join(root, "un"), PARTY_DATA_DIR: join(root, "party") },
  stdio: "ignore",
});
for (let i = 0; i < 100; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* 还没起来 */ } await delay(200); }

const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
const problems: string[] = [];
const bad = (s: string) => { if (!problems.includes(s)) problems.push(s); };
const phone = async (tag: string) => {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const p = await c.newPage();
  p.setDefaultTimeout(12000);
  p.on("pageerror", (e) => bad(`${tag} 页面报错：${e.message}`));
  return p;
};
const snap = (p: Page) => p.evaluate(() => JSON.parse((window as unknown as { render_game_to_text?: () => string }).render_game_to_text?.() ?? "null"));

/** 牌桌、操作栏、手牌都要在屏幕里，页面不能左右晃 */
async function layout(p: Page, tag: string) {
  for (const x of await p.evaluate(() => {
    const out: string[] = [], W = innerWidth, H = innerHeight;
    if (document.documentElement.scrollWidth > W + 1) out.push(`横向溢出 ${document.documentElement.scrollWidth}`);
    const game = document.querySelector(".un-game");
    if (!game) return out;
    const g = game.getBoundingClientRect();
    if (g.bottom > H + 2) out.push(`牌桌底边超出屏幕 ${Math.round(g.bottom - H)}`);
    for (const sel of [".un-top", ".un-bar", ".un-opp", ".un-deck", ".un-bar button"]) for (const el of document.querySelectorAll(sel)) {
      const r = el.getBoundingClientRect();
      if (r.width && (r.left < -2 || r.right > W + 2 || r.bottom > H + 2 || r.top < g.top - 2)) out.push(`${sel} 出屏`);
    }
    const bar = document.querySelector(".un-bar")!.getBoundingClientRect();
    const tops = [...document.querySelectorAll<HTMLElement>(".un-hc:not(.drag)")].map((e) => e.getBoundingClientRect());
    for (const el of document.querySelectorAll<HTMLElement>(".un-oname")) if ([...el.textContent!].length <= 4 && el.scrollWidth > el.clientWidth + 1) out.push(`名字被截断：${el.textContent}`);
    if (tops.some((r) => r.left < -4 || r.right > W + 4 || r.top > H - 30)) out.push("手牌出屏");
    if (tops.some((r) => r.top < bar.top - 2)) out.push("手牌盖住操作栏");
    return out;
  })) bad(`${tag}：${x}`);
}

/** 按界面能点的东西走一步；等不到自己时什么也不做 */
async function act(p: Page) {
  const s = await snap(p), v = s?.view;
  if (!v) return;
  const me = s.seats.indexOf(s.mySeat);
  const tap = async (sel: string) => { const el = p.locator(sel).first(); if (await el.count() && await el.isEnabled()) { await el.click({ timeout: 1500 }).catch(() => {}); return true; } return false; };
  if (v.phase === "ROULETTE" && v.roulette?.victim === me) return void await tap(".un-pick button");
  if (v.phase !== "PLAY" || v.turn !== me || !(await p.locator(".un-game.my-turn").count())) return;
  if (v.hand.length === 2) await tap('[data-testid="un-uno"].ready');
  if (v.playable.length) {
    const id = v.playable[0];
    await p.locator(`[data-cid="${id}"]`).click({ timeout: 1500, position: { x: 10, y: 20 } }).catch(() => {});
    const modal = p.locator(".un-modal button");
    if (await modal.count()) await modal.first().click({ timeout: 1500 }).catch(() => {});
  } else if (!(await tap('[data-testid="un-pass"]'))) await tap('[data-testid="un-draw"]');
}

async function playMatch(tag: string, pages: [Page, Page]) {
  const [h, g] = pages, roles = ["房主", "玩家"];
  await Promise.all(pages.map((p) => p.getByTestId("un-game").waitFor()));
  await delay(3200);
  for (const [i, p] of pages.entries()) { await layout(p, `${tag}-${roles[i]}-开局`); await p.screenshot({ path: `${OUT}/${tag}-1开局-${roles[i]}.png` }); }
  let watched = false, reloaded = false;
  const until = Date.now() + 240_000;
  for (let turn = 0; ; turn++) {
    if (Date.now() > until) { bad(`${tag}：4 分钟没打完`); return; }
    if ((await snap(h)).view.phase === "FINISHED") break;
    await Promise.all(pages.map(act));
    if (turn % 8 === 0) for (const [i, p] of pages.entries()) await layout(p, `${tag}-${roles[i]}-对局`);
    if (turn === 12 && !reloaded) {
      reloaded = true;
      const seat = (await snap(g)).mySeat;
      await g.reload();
      await g.getByTestId("un-game").waitFor();
      if ((await snap(g)).mySeat !== seat) bad(`${tag}：刷新后没回到原座位`);
    }
    if (!watched) for (const [i, p] of pages.entries()) {
      const s = await snap(p), me = s.view.players[s.seats.indexOf(s.mySeat)];
      if (me.place === null || s.view.phase !== "PLAY") continue;
      watched = true;
      await p.locator(".un-done").waitFor().catch(() => bad(`${tag}：出完的人没看到观战提示`));
      await delay(1400);
      await layout(p, `${tag}-${roles[i]}-观战`);
      await p.screenshot({ path: `${OUT}/${tag}-2观战-${roles[i]}.png` });
      await pages[1 - i]!.screenshot({ path: `${OUT}/${tag}-2别人出完-${roles[1 - i]}.png` });
    }
    await delay(350);
  }
  await Promise.all(pages.map((p) => p.getByTestId("un-final").waitFor({ timeout: 20000 })));
  await delay(600);
  for (const [i, p] of pages.entries()) {
    await layout(p, `${tag}-${roles[i]}-结算`);
    if (await p.locator(".un-rank li").count() !== 3) bad(`${tag}：结算名次不是 3 个人`);
    await p.screenshot({ path: `${OUT}/${tag}-3结算-${roles[i]}.png` });
  }
  const r = (await snap(h)).view.results.at(-1);
  if (r.order?.length !== 3) bad(`${tag}：名次不完整`);
  if (r.hands.filter((x: unknown[]) => x.length).length > 1) bad(`${tag}：还有两个人没出完就结束了`);
  console.log(`${tag}：打完，名次 ${r.order}，${watched ? "看到了观战画面" : "真人垫底，没有出现观战画面"}`);
}

async function room() {
  const h = await phone("普通房-房主"), g = await phone("普通房-玩家");
  await h.goto(base + "/?game=un");
  await h.waitForURL(/room=/);
  for (const [p, name] of [[h, "房主"], [g, "阿甲"]] as const) {
    if (p === g) await p.goto(h.url());
    await p.getByTestId("un-name").fill(name);
    await p.getByTestId("un-claim").click();
    await p.getByTestId("un-lobby").waitFor();
  }
  await h.getByTestId("un-add-bot").click();
  await h.getByTestId("un-playout").click();
  await g.locator('[data-testid="un-playout"].on').waitFor();
  for (const [p, n] of [[h, "房主"], [g, "玩家"]] as const) { await layout(p, `普通房-${n}-候场`); await p.screenshot({ path: `${OUT}/普通房-0候场-${n}.png`, fullPage: true }); }
  await h.getByTestId("un-start").click();
  await playMatch("普通房", [h, g]);
  await h.getByTestId("un-again").click();
  await g.getByTestId("un-game").waitFor();
  if (!(await snap(g)).view.rules.playOut) bad("普通房：再来一场后设置丢了");
}

async function party() {
  const h = await phone("派对房-房主"), g = await phone("派对房-玩家");
  for (const [p, name] of [[h, "房主"], [g, "阿甲"]] as const) await p.addInitScript((n) => { if (!localStorage.getItem("party-name")) localStorage.setItem("party-name", n); }, name);
  await h.goto(base + "/?party=new");
  await h.locator(".party-lobby").waitFor();
  await g.goto(base + "/?party=" + new URL(h.url()).searchParams.get("party"));
  await g.locator(".party-lobby").waitFor();
  await h.locator('.party-games button[data-game="un"]').click();
  await h.screenshot({ path: `${OUT}/派对房-0选游戏-房主.png` });
  await h.locator(".party-detail .party-start-button").click();
  await Promise.all([h, g].map((p) => p.getByRole("button", { name: "我看懂了" }).click({ timeout: 6000 }).catch(() => {})));
  await Promise.all([h, g].map((p) => p.locator('[data-testid="un-lobby"], [data-testid="un-game"]').first().waitFor()));
  if (await h.getByTestId("un-lobby").count()) {
    if (await h.locator(".un-players li").count() < 3) await h.getByTestId("un-add-bot").click();
    await h.getByTestId("un-playout").click();
    await g.locator('[data-testid="un-playout"].on').waitFor();
    for (const [p, n] of [[h, "房主"], [g, "玩家"]] as const) await p.screenshot({ path: `${OUT}/派对房-0候场-${n}.png` });
    await h.getByTestId("un-start").click();
  } else bad("派对房：直接开局，选不了「全部打完才结束」");
  await playMatch("派对房", [h, g]);
  await delay(4000);
  for (const [p, n] of [[h, "房主"], [g, "玩家"]] as const) await p.screenshot({ path: `${OUT}/派对房-4打完之后-${n}.png` });
}

/** 残局：打出最后一张，看名次、观战、结算 */
async function watch(x: (typeof cases)[number], size: { width: number; height: number }) {
  const tag = `观战-${x.mode}${x.bots + 1}人-${size.width}x${size.height}`, p = await phone(tag);
  await p.setViewportSize(size);
  await p.addInitScript(([k, t]) => localStorage.setItem(k!, t!), ["un-seat-" + x.code, x.token]);
  await p.goto(`${base}/?game=un&room=${x.code}`);
  await p.locator(".un-game.my-turn").waitFor();
  await delay(700);
  await layout(p, tag);
  await p.screenshot({ path: `${OUT}/${tag}-1.png` });
  await p.locator(".un-hc").click();
  await delay(1100);
  await p.screenshot({ path: `${OUT}/${tag}-2.png` });
  await p.locator(".un-done").waitFor().catch(() => bad(`${tag}：没有观战提示`));
  const until = Date.now() + 240_000;
  await delay(3500);
  await p.screenshot({ path: `${OUT}/${tag}-3.png` });
  while (!(await p.getByTestId("un-final").count())) {
    if (Date.now() > until) return bad(`${tag}：人机没有收尾`);
    await layout(p, tag);
    await delay(1000);
  }
  if (!(await p.locator(".un-final-hero").innerText()).includes("你赢了")) bad(`${tag}：第一名没有显示你赢了`);
  if (await p.locator(".un-rank li").count() !== x.bots + 1) bad(`${tag}：结算少人`);
  await delay(700);
  await p.screenshot({ path: `${OUT}/${tag}-4.png`, fullPage: true });
}

try {
  const only = process.env.ONLY;
  const done = await Promise.allSettled([
    ...(only === "watch" ? [] : [room(), party()]),
    ...(only === "play" ? [] : cases.map((x, i) => watch(x, [{ width: 390, height: 844 }, { width: 390, height: 844 }, { width: 360, height: 640 }, { width: 844, height: 390 }, { width: 844, height: 390 }][i]!))),
  ]);
  for (const d of done) if (d.status === "rejected") bad(String(d.reason).slice(0, 600));
} finally {
  await browser.close();
  child.kill();
  rmSync(root, { recursive: true, force: true });
}
if (problems.length) { console.error("发现问题：\n" + problems.join("\n")); process.exitCode = 1; }
else console.log("全部通过");
