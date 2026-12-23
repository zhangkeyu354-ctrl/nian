/**
 * 瞎掰王浏览器验收：三部手机按新操作打完整局，再用 10 人长名字在五种屏幕上量布局。
 * 先 npm run build 并启动服务器：XB_TEST_URL=http://127.0.0.1:3400 npm run verify:xb-browsers
 * XB_REDUCED=1 按系统「减少动态」再走一遍。XB_ONLY=game 或 layout 可分开同时跑；截图放 XB_ARTIFACT_DIR（默认 output/xb-browsers）。
 */
import { chromium, type Page } from "playwright";
import { io } from "socket.io-client";
import { strict as assert } from "node:assert";
import { mkdirSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { XBSnapshot } from "../packages/shared/src/xb-protocol.ts";
import { TOPICS } from "../packages/xiabaiwang/src/topics.ts";
const base = process.env.XB_TEST_URL ?? "http://127.0.0.1:3400", out = process.env.XB_ARTIFACT_DIR ?? "output/xb-browsers", only = process.env.XB_ONLY;
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME }), errors: string[] = [];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async (what: string, f: () => unknown) => { for (let i = 0; !f(); i++) { assert(i < 300, "等不到：" + what); await sleep(50); } };

/** 每个页面收到的最新状态，从它自己的连接里读 */
const states = new Map<Page, XBSnapshot>();
/** 裸连接的玩家 */
function player() {
  const s = io(base, { transports: ["websocket"], forceNew: true }), p = { s, snap: null as XBSnapshot | null, token: "" };
  s.on("xb:update", (v: XBSnapshot) => (p.snap = v));
  const call = (event: string, data: object) => new Promise<{ code: string; token: string; snapshot: XBSnapshot }>((ok, no) => s.timeout(8000).emit(event, data, (e: Error | null, r: any) => (e ? no(e) : r.ok ? ok(r) : no(Error(r.error)))));
  return Object.assign(p, { call, cmd: (command: object) => call("xb:command", { command }) });
}
async function open(url: string, size: { width: number; height: number }, seed?: [string, string]) {
  const context = await browser.newContext({ viewport: size, isMobile: true, hasTouch: true, reducedMotion: process.env.XB_REDUCED ? "reduce" : null });
  await context.addInitScript(([k, t]) => { localStorage.setItem("xb-onboarding-v3", "1"); if (k) localStorage.setItem(k, t); }, seed ?? ["", ""]);
  await context.addInitScript("globalThis.__name = (f) => f"); // tsx 编译出的函数在页面里要用到
  const p = await context.newPage(); p.setDefaultTimeout(15000); p.on("pageerror", (e) => errors.push(e.message));
  p.on("websocket", (ws) => ws.on("framereceived", (f) => { const raw = String(f.payload); if (raw.startsWith('42["xb:update"')) states.set(p, JSON.parse(raw.slice(2))[1]); }));
  await p.goto(url); return p;
}
/** 一屏放得下、互不遮挡、按钮够大、名字不竖着裁掉 */
async function layout(p: Page, name: string) {
  await sleep(700);
  await p.screenshot({ path: join(out, name + ".png") });
  const bad = await p.evaluate(() => {
    const r: string[] = [], q = (s: string) => document.querySelector(s)?.getBoundingClientRect(), hit = (a?: DOMRect, b?: DOMRect) => !!a && !!b && a.left < b.right - 2 && b.left < a.right - 2 && a.top < b.bottom - 2 && b.top < a.bottom - 2;
    const world = q(".xb-world")!, board = q(".xb-board"), dock = q(".xb-dock");
    if (document.documentElement.scrollWidth > innerWidth) r.push("横向溢出");
    if (hit(board, dock)) r.push("词卡和按钮重叠");
    const card = q(".xb-word,.xb-result,.xb-lobby");
    document.querySelectorAll(".xb-seat:not(.is-empty)").forEach((e, i) => {
      const plate = e.querySelector(".xb-plate")!.getBoundingClientRect(), bust = e.querySelector(".xb-bust")!.getBoundingClientRect(), face = new DOMRect(bust.x + bust.width * 0.25, bust.y + bust.height * 0.4, bust.width * 0.5, bust.height * 0.5);
      if (hit(face, card) || hit(plate, card)) r.push(`${i + 1} 号被词卡挡住`);
      if (hit(plate, dock) && dock!.top > world.top + 60 && plate.bottom > dock!.top + 2 && plate.left < dock!.right - 2) r.push(`${i + 1} 号被按钮挡住`);
      if (plate.left < -1 || plate.right > innerWidth + 1 || plate.bottom > world.bottom + 1) r.push(`${i + 1} 号出界`);
      const b = e.querySelector("b")!; if (b.scrollHeight > b.clientHeight + 1) r.push(`${i + 1} 号名字被裁`);
      if (bust.width < 44) r.push(`${i + 1} 号头像只有 ${Math.round(bust.width)}`);
    });
    document.querySelectorAll<HTMLElement>(".xb-actions .xb-btn,.xb-word-front .xb-btn").forEach((e) => { const b = e.getBoundingClientRect(); if (b.height < 43 || b.bottom > innerHeight + 1 || b.right > innerWidth + 1) r.push("按钮太小或出界：" + e.innerText); if (e.scrollWidth > e.clientWidth + 2) r.push("按钮字放不下：" + e.innerText); });
    return r;
  });
  assert.deepEqual(bad, [], name);
}

async function game() {
  const phone = { width: 390, height: 844 };
  const st = (p: Page) => states.get(p)!, role = (p: Page) => st(p).view!.players.find((x) => x.id === st(p).me)!.role;
  const stage = (p: Page, s: string) => p.locator(`.xb-world[data-stage="${s}"]`).waitFor();
  const host = await open(base + "/?game=xb", phone);
  await host.screenshot({ path: join(out, "home.png") });
  await host.getByTestId("xb-create").click(); await host.getByTestId("xb-join").waitFor();
  const pages = [host, await open(host.url(), phone), await open(host.url(), phone)];
  for (const [i, p] of pages.entries()) { await p.getByLabel("你的昵称").fill(`电台${i + 1}`); await p.getByTestId("xb-join").click(); await stage(p, "lobby"); }
  assert(await pages[1].getByTestId("xb-cycles-2").isDisabled(), "非房主不能改圈数");
  await until("三人到齐", () => st(host).players.length === 3); await layout(host, "lobby");
  await host.getByTestId("xb-start").click();
  await Promise.all(pages.map((p) => stage(p, "deal"))); await until("开局", () => pages.every((p) => st(p)?.view));
  // 同时翻词卡：只有老实人的背面有答案，其他人的页面里根本没有
  for (const p of pages) await p.getByTestId("xb-eyes-open").click();
  for (const p of pages) assert.equal((await p.content()).includes(st(p).view!.answer ?? "@@"), role(p) === "truth"), assert.equal(!!st(p).view!.answer, role(p) === "truth");
  await host.screenshot({ path: join(out, "eyes.png") });
  await Promise.all(pages.map((p) => stage(p, "discussion")));
  // 换词：玩家申请、房主同意，分数和身份不变，重新闭眼
  const word = st(host).view!.question, roles = pages.map(role);
  await pages[1].getByTestId("xb-request-word").click(); await host.getByTestId("xb-swap-word").waitFor();
  assert.equal(await pages[1].getByTestId("xb-swap-word").count(), 0);
  await host.getByTestId("xb-swap-word").click(); await Promise.all(pages.map((p) => stage(p, "deal")));
  await until("换词", () => st(host).view!.question !== word); assert.deepEqual(pages.map(role), roles);
  for (let round = 1; round <= 3; round++) {
    await Promise.all(pages.map((p) => stage(p, "discussion")));
    await until("各页同一轮", () => pages.every((p) => st(p).view?.round === round && st(p).view?.phase === "discussion"));
    const g = pages.find((p) => role(p) === "guesser")!, truth = pages.find((p) => role(p) === "truth")!, liar = pages.find((p) => role(p) === "bluffer")!;
    const seat = (p: Page) => "xb-seat-" + st(host).players.findIndex((x) => x.id === st(p).me), before = st(host).view!.players.map((p) => p.score), answer = st(truth).view!.answer!;
    for (const p of [g, liar]) assert(!(await p.content()).includes(answer), "答案不能进别人的页面");
    // 第一位自己点「我讲完了」，第二位由想想点「下一位」
    const first = pages.find((p) => st(p).me === st(g).view!.explainer)!;
    await first.getByTestId("xb-explain-next").click(); await until("第二位", () => st(g).view!.explainer !== st(first).me);
    await g.getByTestId("xb-explain-next").click(); await until("都讲完", () => st(g).view!.explainer === null);
    if (round === 1) {
      await layout(g, "talk");
      // 扔粑粑：点人就扔；不能扔自己；不影响规则状态
      const rule = JSON.stringify(st(host).view);
      await liar.getByTestId(seat(truth)).click(); await truth.getByTestId("xb-shake-off").waitFor(); await truth.getByTestId("xb-shake-off").click({ force: true });
      assert.equal(JSON.stringify(st(host).view), rule); assert(await liar.getByTestId(seat(liar)).isDisabled());
      // 拖着扔
      await liar.locator(`[data-testid="xb-primary"]:enabled`, { hasText: "扔粑粑" }).waitFor(); // 冷却两秒
      const from = (await liar.getByTestId("xb-primary").boundingBox())!, to = (await liar.getByTestId(seat(g)).boundingBox())!;
      await liar.mouse.move(from.x + 40, from.y + 20); await liar.mouse.down(); await liar.mouse.move(to.x + to.width / 2, to.y + 60, { steps: 6 }); await liar.mouse.up(); await g.getByTestId("xb-shake-off").waitFor();
      // 点名追问
      await g.getByTestId(seat(truth)).click(); await g.getByTestId("xb-act-call").click(); await until("点名", () => st(truth).view!.speaker === st(truth).me);
      // 选好的人断线重连后还在
      await g.getByTestId("xb-primary").click(); await g.getByTestId(seat(liar)).click();
      await g.context().setOffline(true); await g.getByTestId("xb-offline").waitFor(); await g.context().setOffline(false); await g.getByTestId("xb-offline").waitFor({ state: "hidden" });
      assert((await g.getByTestId("xb-guess-confirm").innerText()).includes("指认 电台")); await g.getByTestId("xb-cancel").click();
    }
    const challenge = round === 2 ? truth : liar;
    if (round < 3) {
      await g.getByTestId("xb-challenge").click(); await g.getByTestId(seat(challenge)).click();
      await g.getByTestId("xb-challenge-confirm").click(); assert.equal(st(g).view!.muted, null, "点一下只是选中"); await g.getByTestId("xb-challenge-confirm").click();
      await Promise.all(pages.map((p) => p.getByTestId("xb-muted").waitFor())); await sleep(500); await host.screenshot({ path: join(out, `fart-${round}.png`) });
    }
    // 第 1 轮点两下确认，之后从头像菜单指认，第 3 轮按住半秒
    const target = round === 1 ? liar : truth;
    if (round === 1) { await g.getByTestId("xb-primary").click(); await g.getByTestId(seat(target)).click(); await g.getByTestId("xb-guess-confirm").click(); await g.getByTestId("xb-guess-confirm").click(); }
    else {
      await g.getByTestId(seat(target)).click(); await g.getByTestId("xb-act-guess").click();
      if (round === 3) { const b = (await g.getByTestId("xb-guess-confirm").boundingBox())!; await g.mouse.move(b.x + 30, b.y + 20); await g.mouse.down(); await stage(g, "reveal"); await g.mouse.up(); await sleep(300); assert.equal(st(g).view!.phase, "reveal", "松手不能点到下一轮"); if (!process.env.XB_REDUCED) assert(await g.getByTestId("xb-skip").isVisible(), "松手不能跳过揭晓"); } else await g.getByTestId("xb-guess-confirm").click();
    }
    await Promise.all(pages.map((p) => stage(p, "reveal"))); await until("揭晓", () => pages.every((p) => st(p).view!.phase === "reveal"));
    const h = st(host).view!.history.at(-1)!, id = (p: Page) => st(p).me!;
    st(host).view!.players.forEach((p, i) => {
      const want = (h.selected === p.id ? h.difficulty : 0) + (h.selected === h.truth && p.id === id(g) ? h.difficulty : 0) + (round === 1 ? (p.id === id(g) ? 1 : p.id === id(liar) ? -1 : 0) : round === 2 && p.id === id(g) ? -3 : 0);
      assert.equal(p.score, before[i] + want, "难度分加质疑分");
    });
    if (round === 1) { await sleep(2600); await host.screenshot({ path: join(out, "reveal.png") }); } else if (!process.env.XB_REDUCED) for (const p of pages) await p.getByTestId("xb-skip").click(); // 减少动态时直接出结果
    await Promise.all(pages.map((p) => p.locator('[data-testid="xb-reveal"][data-done="true"]').waitFor()));
    assert.equal(await host.locator('.xb-paddle[data-role="truth"]').count(), 1);
    await pages[1].getByTestId(seat(liar)).click(); await until("皇冠", () => st(host).crownCounts?.[id(liar)] === 1);
    if (round === 1) await layout(host, "result");
    if (round === 2) { await host.reload(); await host.locator('[data-testid="xb-reveal"][data-done="true"]').waitFor(); }
    await host.getByTestId("xb-next").click();
  }
  await Promise.all(pages.map((p) => stage(p, "over"))); await sleep(2500); await host.screenshot({ path: join(out, "over.png") });
  await host.getByTestId("xb-recap").click(); await host.getByTestId("xb-replay-flip-1").click(); assert((await host.getByTestId("xb-truth-card-1").innerText()).includes(st(host).view!.history[0].answer)); await host.keyboard.press("Escape");
  await host.getByTestId("xb-rematch").click(); await stage(host, "lobby");
  const js = readdirSync("dist/web/assets").filter((f) => f.endsWith(".js")).map((f) => readFileSync(join("dist/web/assets", f), "utf8")).join("");
  for (const t of TOPICS) assert(!js.includes(t.answer), "题库不得进入浏览器产物");
  console.log("XB_GAME_PASS 3 人 3 轮");
}

async function screens() {
  const bots = Array.from({ length: 10 }, player), code = (await bots[0].call("xb:create", {})).code;
  for (const [i, b] of bots.entries()) { const r = await b.call("xb:join", { code, name: `${i + 1}号这位朋友的昵称真的特别长` }); b.token = r.token; b.snap = r.snapshot; await sleep(50); }
  const sizes = { phone: [390, 844], small: [360, 600], landscape: [844, 390], tablet: [820, 1180], desktop: [1440, 900] } as const;
  const views = await Promise.all(Object.entries(sizes).map(async ([k, [width, height]]) => [k, await open(`${base}/?game=xb&room=${code}`, { width, height }, ["xb-token:" + code, bots[0].token])] as const));
  const all = (name: string) => Promise.all(views.map(([k, p]) => layout(p, `10-${name}-${k}`)));
  await Promise.all(views.map(([, p]) => p.locator('.xb-world[data-stage="lobby"]').waitFor()));
  await bots[0].cmd({ type: "START" }); await until("开局", () => bots.every((b) => b.snap?.view)); await all("eyes");
  await Promise.all(views.map(([, p]) => p.locator('.xb-world[data-stage="discussion"]').waitFor())); await sleep(1300); await all("talk");
  const id = (r: string) => bots.find((b) => b.snap!.view!.players.find((p) => p.id === b.snap!.me)!.role === r)!, g = id("guesser");
  await g.cmd({ type: "CHALLENGE", target: id("bluffer").snap!.me, round: 1 }); await sleep(2300); await all("muted");
  await g.cmd({ type: "GUESS", target: id("truth").snap!.me, round: 1 }); const t = Date.now();
  await Promise.all(views.map(([, p]) => p.locator('[data-testid="xb-reveal"][data-done="true"]').waitFor())); assert(Date.now() - t < 14000, "揭晓不超过 12 秒"); await all("result");
  bots.forEach((b) => b.s.disconnect());
  console.log("XB_LAYOUT_PASS 10 人 5 种屏幕");
}
try {
  const jobs = [only !== "layout" && game(), only !== "game" && screens()].filter(Boolean);
  await Promise.all(jobs);
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
process.exit(0);
