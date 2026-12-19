import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium, type Page } from "playwright";
import { choosePkmAutoAction, PKM_BALLS, PKM_KOREAN_CARDS, type PkmAction, type PkmGameState, type PkmGameView } from "../packages/splendor-pokemon/src/index.ts";
import type { PkmRoomSnapshot } from "../packages/shared/src/pkm-protocol.ts";

const base = process.env.ENTRY_TEST_URL ?? "http://127.0.0.1:3400";
assert(["127.0.0.1", "localhost", "[::1]"].includes(new URL(base).hostname), "只在本机做浏览器验收");
const out = resolve(process.env.PKM_SCREEN_DIR ?? "docs/audit/screens/pkm");
mkdirSync(out, { recursive: true });
const privatePreview = process.env.PKM_EXPECT_PRIVATE_ART === "1";
const privateBalls = process.env.PKM_EXPECT_PRIVATE_BALLS === "1";
const privateIds = PKM_KOREAN_CARDS.map(card => card.id).sort();
const shortProof: unknown[] = [];
const ledgerProof: unknown[] = [];
const terminalProof: Partial<Record<"ordinary" | "party", { kind: string; version: number; text: string }>> = {};
const sizes = [[390, 844], [390, 753], [360, 640], [844, 390], [1366, 768], [1920, 1080]] as const;
const labels = { red: "红", blue: "蓝", black: "黑", pink: "粉", yellow: "黄", master: "大师" };
const stepLabels = { 1: "一阶", 2: "二阶", 3: "三阶" };
const browser = await chromium.launch({ ...(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {}), args: ["--no-sandbox"] });
const report: string[] = [];
const issues: string[] = [];
const errors: string[] = [];
const log = (line: string) => { console.log(line); report.push(line); };
function packet(raw: string | Buffer): PkmRoomSnapshot | undefined {
  if (typeof raw !== "string" || !(raw.startsWith("42") || raw.startsWith("43"))) return;
  try {
    const arr = JSON.parse(raw.substring(raw.indexOf("["))) as unknown[];
    const payload = arr[0] === "pkm:update" ? arr[1] : (arr[0] as { snapshot?: unknown })?.snapshot;
    if (!payload || typeof payload !== "object" || !("code" in payload) || !("players" in payload)
        || !("notes" in payload) || !("match" in payload) || !("nextSeq" in payload)) return;
    return payload as PkmRoomSnapshot;
  } catch { return; }
}
async function player(name: string) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript(n => { if (!localStorage.getItem("zl:nickname")) localStorage.setItem("zl:nickname", n); }, name);
  const page = await ctx.newPage();
  page.setDefaultTimeout(9200);
  let seen: PkmRoomSnapshot | undefined;
  let ignore: string | undefined;
  page.on("pageerror", err => errors.push(name + "：" + err.message));
  const loc = (url: string): string => { try { const u = new URL(url); return u.origin + u.pathname; } catch { return ""; } };
  page.on("console", msg => { if (msg.type() === "error") errors.push(name + "：" + msg.text() + " · " + loc(msg.location().url)); });
  page.on("response", res => { if (res.status() >= 400) console.log("资源检查", res.status(), loc(res.url())); });
  page.on("requestfailed", req => {
    // Navigation may cancel requests in flight; only log genuine transport failures.
    if (req.failure()?.errorText !== "net::ERR_ABORTED") console.log("资源连接", req.failure()?.errorText, loc(req.url()));
  });
  page.on("websocket", socket => socket.on("framereceived", data => {
    const next = packet(data.payload);
    if (next && next.code !== ignore && (seen?.code !== next.code || next.version >= seen.version)) seen = next;
  }));
  return { ctx, page, read: () => seen, moveOn() { ignore = seen?.code; seen = undefined; } };
}
type Player = Awaited<ReturnType<typeof player>>;
const pause = () => new Promise<void>(resolve => setTimeout(resolve, 25));
async function until<T>(work: () => T | undefined, hint: string, seconds = 12): Promise<T> {
  const end = Date.now() + seconds * 1000;
  while (Date.now() < end) { const yes = work(); if (yes !== undefined) return yes; await pause(); }
  throw new Error(hint);
}
async function screenshot(p: Player, label: string, all = true) {
  for (const [width, height] of all ? sizes : sizes.slice(0, 2)) {
    await p.page.setViewportSize({ width, height });
    await p.page.evaluate(() => window.scrollTo(0, 0));
    await settled(p.page);
    await p.page.screenshot({ path: join(out, label + "-" + width + "x" + height + ".png"), animations: "disabled" });
    const violations = await p.page.evaluate(() => {
      const root = document.querySelector<HTMLElement>(".pkm-world")!;
      const bad: string[] = [];
      if (document.documentElement.scrollWidth > innerWidth + 2) bad.push("整个页面横向溢出");
      if (root.scrollWidth > root.clientWidth + 2) bad.push("牌桌容器横向溢出");
      for (const button of Array.from(root.querySelectorAll<HTMLElement>("button, a.pkm-btn, select"))) {
        const box = button.getBoundingClientRect();
        if (box.width < 1 || box.height < 1) continue;
        if (box.height < 43.75) bad.push("按钮/选择框低于44px：" + button.textContent?.trim());
      }
      for (const el of Array.from(root.querySelectorAll<HTMLElement>(".pkx-name,.pkx-tier > header b,.pkm-score-name,.pkm-turn h2"))) {
        if (el.getBoundingClientRect().width > 0 && el.scrollWidth > el.clientWidth + 2) bad.push("关键信息横向截断：" + el.textContent?.trim());
      }
      return [...new Set(bad)];
    });
    issues.push(...violations.map(v => label + "/" + width + "x" + height + "：" + v));
    if (p.read()?.phase === "playing") {
      const main = p.page.locator("[data-pkm-main]").first();
      if (await main.count() && !await main.isVisible()) issues.push(label + "/" + width + "x" + height + "：操作区缺失");
    }
  }
  await p.page.setViewportSize({ width: 390, height: 844 });
}
async function desktopShot(p: Player, label: string) {
  for (const [width, height] of [[1366, 768], [1920, 1080]] as const) {
    const ctx = await browser.newContext({ viewport: { width, height }, isMobile: false, hasTouch: false,
      deviceScaleFactor: 1, storageState: await p.ctx.storageState() });
    try {
      const page = await ctx.newPage(); page.setDefaultTimeout(9200);
      page.on("pageerror", e => errors.push(label + "：" + e.message));
      page.on("console", msg => { if (msg.type() === "error") errors.push(label + "：" + msg.text()); });
      await page.goto(p.page.url());
      if (new URL(p.page.url()).searchParams.has("party")) {
        const agreed = page.getByRole("button", { name: "我看懂了", exact: true });
        try { await agreed.click({ timeout: 1200 }); } catch {}
      }
      await page.getByTestId("pkm-table").waitFor();
      await settled(page);
      const assessed = await page.evaluate(() => {
        const find = { rect(s: string) { return document.querySelector<HTMLElement>(s)!.getBoundingClientRect(); } };
        const board = find.rect(".pkx-board"), dock = find.rect(".pkx-bottom"), root = find.rect(".pkm-world"),
          wrap = find.rect(".pkm-world .pkm-wrap");
        const cards = [...document.querySelectorAll<HTMLElement>(".pkx-board .pkx-card:not(.pkx-empty)")];
        const dimensions = cards.map(n => {
          const cr = n.getBoundingClientRect(), reward = n.querySelector(".pkx-bonus .pkx-ball")!.getBoundingClientRect();
          return { width: cr.width, reward: reward.width, allVisible: cr.bottom <= board.bottom + .75 && cr.right <= board.right + .75 };
        });
        return { view: [innerWidth,innerHeight], visible: root.height, wrap: wrap.width, board: board.width,
          dock: dock.width, dockAtRight: board.right <= dock.left + .75, dimensions,
          ballCount: document.querySelectorAll(".pkx-bank .pkx-ball").length, touch: navigator.maxTouchPoints };
      });
      assert.equal(assessed.touch, 0);
      assert.deepEqual(assessed.view, [width,height]);
      assert(assessed.wrap > width * .89 && assessed.board > width * .70 && assessed.dockAtRight, label + "桌面牌阵使用宽度不足");
      assert.equal(assessed.dimensions.length, 14);
      assert(assessed.dimensions.every(x => x.width >= 108 && x.reward >= 24 && x.allVisible),
        label + "全牌阵首次可见：" + JSON.stringify(assessed.dimensions));
      if (privateBalls) assert.equal(assessed.ballCount, 6);
      shortProof.push({ label, desktop: assessed });
      await page.screenshot({ path: join(out, label + "-" + width + "x" + height + ".png"), animations: "disabled" });
    } finally { await ctx.close(); }
  }
}
async function settled(page: Page) {
  await page.evaluate(async () => {
    await document.fonts?.ready;
    await Promise.all([...document.querySelectorAll<HTMLImageElement>(".pkm-print-sample, .pkm-ball-photo")]
      .filter(i => i.getBoundingClientRect().width > 0).map(i => i.decode()));
    await Promise.all(document.getAnimations().filter(a => a.effect?.getComputedTiming().iterations !== Infinity).map(a => a.finished.catch(() => {})));
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  });
}
async function verifyArt(p: Player) {
  const map = await p.page.evaluate(() => (window as Window & { __PKM_PRIVATE_PRINT__?: Record<string, unknown> }).__PKM_PRIVATE_PRINT__ ?? null);
  const balls = await p.page.evaluate(() => (window as Window & { __PKM_PRIVATE_BALLS__?: Record<string, unknown> }).__PKM_PRIVATE_BALLS__ ?? null);
  if (privateBalls) {
    assert.deepEqual(Object.keys(balls ?? {}).sort(), [...PKM_BALLS].sort());
    const checked = await p.page.evaluate(async entries => {
      const output = [];
      for (const color of entries) {
        const res = await fetch("/__pkm-private/balls/ball-" + color + ".png", { cache: "no-store" });
        if (res.status !== 200 || !res.headers.get("cache-control")?.includes("no-store")) throw Error(color + " 球图交付异常");
        const image = await createImageBitmap(await res.blob());
        output.push([color, image.width, image.height]);
        image.close();
      }
      return output;
    }, [...PKM_BALLS]);
    assert.deepEqual(checked, PKM_BALLS.map(c => [c, 64, 64]));
    log("私览原版球：6/6 原图请求、无缓存与解码通过。");
  }
  if (!privatePreview) {
    assert.equal(map, null, "普通构建带入了私览目录");
    assert.equal(balls, null, "普通构建带入了球图目录");
    assert.equal((await p.page.request.get(base + "/__pkm-private/balls/ball-red.png")).status(), 404);
    assert.equal((await p.page.request.get(base + "/__pkm-private/manifest.js")).status(), 404);
    return;
  }
  assert.deepEqual(Object.keys(map ?? {}).sort(), privateIds, "私览缺卡或串入其他版本");
  const checked = await p.page.evaluate(async ids => {
    const output = [];
    for (const id of ids) {
      const res = await fetch("/__pkm-private/fit/" + id + ".webp", { cache: "no-store" });
      if (res.status !== 200 || !res.headers.get("cache-control")?.includes("no-store")) throw Error(id + " 图片交付异常");
      const b = await createImageBitmap(await res.blob());
      output.push([id, b.width, b.height]);
      b.close();
    }
    return output;
  }, privateIds);
  assert.deepEqual(checked, privateIds.map(id => [id, 600, 720]));
  log("本机授权预览：90/90 真正请求、解码通过，HTTP 文件独立且不缓存。");
}

async function provePrimary(p: Player, label: string, type: string, dialog = false) {
  const selector = dialog ? '[data-pkm-dialog-main="' + type + '"]' : '[data-pkm-main="' + type + '"]';
  for (const [width, height] of sizes) {
    await p.page.setViewportSize({ width, height });
    await settled(p.page);
    // Portrait phones scroll the page: the action panel sits below the cards on purpose, and the table scrolls it into view.
    if (!dialog) await p.page.locator(selector).first().evaluate(n => n.scrollIntoView({ block: "nearest" })).catch(() => {});
    await settled(p.page);
    const data = await p.page.evaluate(({ selector, dialog, privatePreview }) => {
      const nodes = [...document.querySelectorAll<HTMLElement>(selector)].filter(n => n.getBoundingClientRect().height > 0);
      if (nodes.length !== 1) throw Error(selector + " 找不到唯一主键");
      const action = nodes[0]!;
      const r = action.getBoundingClientRect(), vp = visualViewport;
      const top = vp?.offsetTop ?? 0, bottom = top + (vp?.height ?? innerHeight);
      const board = document.querySelector(".pkx-board")?.getBoundingClientRect();
      const dock = document.querySelector(".pkx-bottom")?.getBoundingClientRect();
      const dressedOverlap = board && dock && Math.min(board.right,dock.right)-Math.max(board.left,dock.left)>.75
        && Math.min(board.bottom,dock.bottom)-Math.max(board.top,dock.top)>.75;
      const img = [...document.querySelectorAll<HTMLImageElement>(".pkx-board .pkx-art img")].filter(e => !!e.getBoundingClientRect().width);
      const miss = [...document.querySelectorAll<HTMLElement>(".pkx-board .pkm-no-print")].filter(e => !!e.getBoundingClientRect().width);
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest(selector) === action;
      return { top: r.top, bottom: r.bottom, height: r.height, vpTop: top, vpBottom: bottom,
        shown: r.top >= top - .75 && r.bottom <= bottom + .75 && hit,
        noOverlap: !dressedOverlap,
        noOverflow: document.documentElement.scrollWidth <= innerWidth + 2,
        art: !privatePreview || img.length > 0 && miss.length === 0 && img.every(x => x.complete && x.naturalWidth === 600 && x.naturalHeight === 720),
        text: action.textContent?.trim() };
    }, { selector, dialog, privatePreview });
    shortProof.push({ label, type, dialog, viewport: [width, height], ...data });
    assert(data.shown && data.noOverlap && data.noOverflow && data.art && data.height >= 43.75,
      label + "/" + width + "x" + height + "/" + type + " " + JSON.stringify(data));
    if ((width === 390 && height === 753) || (width === 360 && height === 640) || width === 844)
      await p.page.screenshot({ path: join(out, label + "_" + type + (dialog ? "_弹窗_" : "_桌面_") + width + "x" + height + ".png"), animations: "disabled" });
  }
  await p.page.setViewportSize({ width: 390, height: 844 });
  await settled(p.page);
}

async function brief(p: Player) {
  try { await p.page.getByRole("button", { name: "我看懂了", exact: true }).click({ timeout: 2100 }); } catch {}
}
async function start(H: Player, G: Player) {
  for (const p of [H, G]) {
    await p.page.getByTestId("pkm-waiting").waitFor();
    const r = p.page.getByRole("button", { name: "我准备好了", exact: true });
    if (await r.count()) await r.click();
  }
  await H.page.getByLabel("先手玩家").selectOption({ index: 1 });
  await H.page.getByRole("button", { name: "开始游戏", exact: true }).click();
  await Promise.all([H, G].map(p => p.page.getByTestId("pkm-table").waitFor()));
}
function fromVisible(view: PkmGameView): PkmGameState {
  // Only legitimate browser-visible data; the automated policy never reads the server's hidden stacks.
  const placeholders = (n: number) => Array.from({ length: n }, () => "牌背");
  return {
    ...view,
    decks: { 1: placeholders(view.deckCounts[1]), 2: placeholders(view.deckCounts[2]), 3: placeholders(view.deckCounts[3]),
      rare: placeholders(view.deckCounts.rare), legendary: placeholders(view.deckCounts.legendary) },
    market: {
      1: view.market[1].map(card => card?.id ?? null), 2: view.market[2].map(card => card?.id ?? null),
      3: view.market[3].map(card => card?.id ?? null), rare: view.market.rare.map(card => card?.id ?? null),
      legendary: view.market.legendary.map(card => card?.id ?? null),
    },
    players: view.players.map(p => ({ id: p.id, balls: p.balls, captured: p.captured.map(card => card.id),
      reserved: p.id === view.turnPlayerId ? view.own?.reserved.map(card => card.id) ?? [] : [], tucked: [] })),
  };
}
async function bringCard(page: Page, cardId: string) {
  let tile = page.locator(".pkx-board [data-pkm-card='" + cardId + "']");
  if (!(await tile.isVisible())) {
    tile = page.locator("[data-pkm-reserved='" + cardId + "']");
  }
  await tile.click();
}
async function point(p: Player, action: PkmAction, proofLabel?: string) {
  const page = p.page;
  const press = (name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" }).click();
  switch (action.type) {
    case "take": {
      for (const color of PKM_BALLS) for (let n = 0; n < (action.balls[color] ?? 0); n++)
        await page.locator('.pkx-bank button[data-color="' + color + '"]').click();
      await press(/^确认拿这 \d+ 颗球$/);
      break;
    }
    case "discard": {
      const discard = action.type === "discard";
      if (proofLabel) await provePrimary(p, proofLabel, discard ? "discard" : "take");
      await press(discard ? /归还多出的 / : "从供应区取球");
      for (const color of PKM_BALLS) for (let n = 0; n < (action.balls[color] ?? 0); n++) {
        await press(new RegExp("^" + labels[color] + "球加入" + (discard ? "归还清单" : "选择")));
      }
      if (proofLabel) await provePrimary(p, proofLabel, discard ? "discard" : "take", true);
      await press(discard ? /^归还 \d+ 个球$/ : /^确认取球/);
      break;
    }
    case "reserve":
      if (action.source.kind === "deck") {
        await press("从牌堆预订");
        await press(new RegExp("^预订" + stepLabels[action.source.stage] + "堆顶"));
        await press("知道了");
      } else {
        await bringCard(page, action.source.cardId);
        await press(/^预订.+/);
      }
      break;
    case "capture":
      await bringCard(page, action.cardId);
      if (proofLabel) {
        await provePrimary(p, proofLabel, "capture");
        await page.getByRole("button", { name: "查看牌面与支付方式", exact: true }).click();
        await provePrimary(p, proofLabel, "capture", true);
        await page.locator('[data-pkm-dialog-main="capture"]').click();
      } else await press(/^捕捉.+/);
      break;
    case "evolve":
      if (proofLabel) await provePrimary(p, proofLabel, "evolution");
      await press("选择进化");
      if (proofLabel) await provePrimary(p, proofLabel, "evolution", true);
      await page.locator("[data-pkm-from='" + action.fromId + "'][data-pkm-to='" + action.toId + "']").click();
      break;
    case "skipEvolution":
      await press("选择进化");
      await press("不进化，结束回合");
      break;
    case "pass":
      await until(() => p.read()?.view?.phase !== "action" || p.read()?.view?.turnPlayerId !== p.read()?.mySeat ? true : undefined,
        "无合法主动作时等待服务器", 100);
  }
}
try {
  const H = await player("春山"), G = await player("河川椰子味十六个字长昵称例子");
  for (const mode of ["ordinary", "party"] as const) {
    const tag = mode === "ordinary" ? "普通" : "派对";
    if (mode === "ordinary") {
      await H.page.goto(base + "/?game=pkm");
      await H.page.getByTestId("pkm-entry").waitFor();
      await verifyArt(H);
      await screenshot(H, tag + "_入口", false);
      await H.page.getByRole("button", { name: "开房间", exact: true }).click();
      await H.page.getByTestId("pkm-waiting").waitFor();
      const code = new URL(H.page.url()).searchParams.get("room")!;
      assert(code);
      await G.page.goto(base);
      await G.page.getByTestId("hall-code").fill(code);
      await G.page.getByTestId("hall-join").click();
      await G.page.getByTestId("pkm-claim").waitFor();
      await screenshot(G, tag + "_入座", false);
      await G.page.getByRole("button", { name: "用这个昵称入座", exact: true }).click();
    } else {
      H.moveOn(); G.moveOn();
      await H.page.goto(base + "/?party=new");
      await H.page.locator(".party-lobby").waitFor();
      const code = new URL(H.page.url()).searchParams.get("party")!;
      assert(code);
      await G.page.goto(base);
      await G.page.getByTestId("hall-code").fill(code);
      await G.page.getByTestId("hall-join").click();
      await G.page.locator(".party-lobby").waitFor();
      await G.page.screenshot({ path: join(out, "派对_玩家入口-390x844.png"), animations: "disabled" });
      await H.page.locator(".party-games button[data-game=pkm]").click();
      await screenshot(H, tag + "_游戏入口", false).catch(() => {});
      await H.page.locator(".party-detail .party-start-button").click();
      await Promise.all([H, G].map(brief));
    }
    await Promise.all([H, G].map(p => p.page.getByTestId("pkm-waiting").waitFor()));
    await screenshot(H, tag + "_房主候场");
    await screenshot(G, tag + "_玩家候场");
    await start(H, G);
    await screenshot(H, tag + "_房主对局");
    await screenshot(G, tag + "_玩家对局");
    if (process.env.PKM_VERIFY_DESKTOP === "1") {
      await desktopShot(H, tag + "_房主真实桌面尺寸");
      await desktopShot(G, tag + "_玩家真实桌面尺寸");
      // Duplicate access from a native desktop context transfers the party-seat connection.
      // Desktop verification uses separate local rooms from the full smartphone-browser run.
      continue;
    }
    // Tools stay easy to close without clearing a chosen card; the public Pokédex is names only.
    for (const p of [H,G]) {
      const tile = p.page.locator(".pkx-board [data-pkm-card]").first();
      await tile.click();
      await p.page.getByRole("button", { name: "更多", exact: true }).click();
      await p.page.getByRole("button", { name: "我的图鉴", exact: true }).click();
      assert.equal(await p.page.locator(".pkm-dex li").count(), 55);
      await p.page.getByRole("button", { name: "关闭我的图鉴", exact: true }).click();
      assert.equal(await tile.getAttribute("aria-pressed"), "true");
      await tile.click();
      assert.equal(await tile.getAttribute("aria-pressed"), "false");
    }
    const opened = await until(() => H.read()?.view?.phase === "action" && H.read()?.view ? H.read() : undefined, tag + "等待牌桌投影");
    const restored = G.read()?.mySeat;
    assert(restored);
    if (mode === "ordinary") await G.page.evaluate(() => localStorage.clear());
    await G.page.reload();
    if (mode === "party") await brief(G);
    await G.page.getByTestId("pkm-table").waitFor();
    assert.equal(G.read()?.mySeat, restored, "刷新应回到原座");
    if (mode === "party") {
      const url = new URL(G.page.url());
      const child = url.searchParams.get("room"), parent = url.searchParams.get("party");
      assert(child && parent);
      await G.page.goto(base);
      await G.page.getByTestId("hall-code").fill(child);
      await G.page.getByTestId("hall-join").click();
      await brief(G); await G.page.getByTestId("pkm-table").waitFor();
      assert.equal(new URL(G.page.url()).searchParams.get("party"), parent);
      assert.equal(G.read()?.mySeat, restored);
    }
    const steps: Record<string, number> = {};
    for (let n = 0; n < 480; n++) {
      const host = H.read(), guest = G.read();
      if (host?.phase === "finished" && guest?.phase === "finished") break;
      const active = host?.view?.turnPlayerId === host?.mySeat ? H : G;
      const s = await until(() => {
        const a = active.read();
        return a?.view && (a.view.turnPlayerId === a.mySeat || a.phase === "finished") ? a : undefined;
      }, tag + "等当前行动席");
      if (s.phase === "finished") break;
      assert(s.view?.legal && s.mySeat);
      const action = choosePkmAutoAction(fromVisible(s.view), s.mySeat);
      assert(action);
      const key = action.type;
      steps[key] = (steps[key] ?? 0) + 1;
      const trigger = steps[key] === 1 && ["take", "discard", "evolve", "capture"].includes(key) ? tag : undefined;
      try { await point(active, action, trigger); }
      catch (e) { throw new Error(tag + "第 " + (n + 1) + " 步 " + key + "：" + String(e)); }
      for (const p of [H, G]) await until(() => (p.read()?.version ?? 0) > s.version ? true : undefined,
        tag + "第 " + (n + 1) + " 步未同步");
      if (action.type === "evolve" || action.type === "capture") {
        const previous = s.view.players.find(x => x.id === s.mySeat);
        const hostNext = H.read()?.view?.players.find(x => x.id === s.mySeat);
        const guestNext = G.read()?.view?.players.find(x => x.id === s.mySeat);
        assert(previous && hostNext && guestNext);
        assert.deepEqual(hostNext.balls, guestNext.balls, tag + "双方应得到同一份可见球量");
        const paid = Object.fromEntries(PKM_BALLS.map(ball => [ball, previous.balls[ball] - hostNext.balls[ball]]));
        if (action.type === "evolve") {
          assert(PKM_BALLS.every(ball => paid[ball] === 0), tag + "普通进化不应扣手中球");
          assert.equal(hostNext.evolutionCount, previous.evolutionCount + 1);
          assert(hostNext.captured.some(card => card.id === action.toId) && !hostNext.captured.some(card => card.id === action.fromId));
        } else {
          const quote = s.view.legal.captures.find(c => c.cardId === action.cardId);
          assert(quote && PKM_BALLS.every(ball => paid[ball] === quote.payment[ball]), tag + "捕捉实付应等于报价");
          assert(hostNext.captured.some(card => card.id === action.cardId));
        }
        ledgerProof.push({ mode, kind:action.type, version:H.read()?.version, paid,
          card:action.type === "evolve" ? action.toId : action.cardId });
      }
      if (H.read()?.phase === "finished" && G.read()?.phase === "finished") {
        const last = H.read()?.finalAction;
        assert.deepEqual(last, G.read()?.finalAction);
        assert(last && last.kind === key);
        const shown = [H,G].map(p => p.page.getByTestId("pkm-final-beat"));
        await Promise.all(shown.map(async x => {
          await x.waitFor({ timeout: 1500 });
          assert.equal(await x.getAttribute("data-version"), String(last.version));
        }));
        const texts = await Promise.all(shown.map(x => x.innerText()));
        assert.equal(texts[0], texts[1], "两端末轮回执必须同字同版本");
        for (const p of [H,G]) assert.equal(await p.page.getByTestId("pkm-final").count(), 0, "没显示回执就进总榜");
        await Promise.all([H,G].map((p,i) => p.page.screenshot({ path: join(out, tag + (i ? "_玩家末步" : "_房主末步") + "-390x844.png"), animations: "disabled" })));
        terminalProof[mode] = { kind: key, version: last.version, text: texts[0] };
        log(tag + "：两端先看到版本 " + last.version + " 的同一末步回执（" + key + "），此时总榜未出现。");
        break;
      }
      if ((key === "capture" || key === "evolve") && steps[key] === 1) {
        const receipt = "[data-pkm-beat=" + key + "][data-version='" + (s.version + 1) + "']";
        await Promise.all([H,G].map(p => p.page.locator(receipt).waitFor({timeout:2500})));
        log(tag + "：两端只在服务器版本 " + (s.version + 1) + " 出现" + (key === "capture" ? "捕捉入队" : "进化入队") + "回执。");
      }
      if ((key === "evolve" || key === "discard") && steps[key] === 1) await screenshot(active, tag + "_" + key + "后", false);
    }
    for (const p of [H, G]) await p.page.getByTestId("pkm-final").waitFor();
    assert(terminalProof[mode], tag + "没有完成两端末步展示");
    assert(steps.take > 0 && steps.capture > 0 && steps.evolve > 0, tag + "缺少至少一个必测玩法状态");
    const result = H.read()?.view;
    assert(result);
    assert.deepEqual(result.ranking, G.read()?.view?.ranking);
    assert.equal(result.ranking.length, 2);
    assert.equal(result.turnNumber, result.round * 2);
    assert(result.ranking[0].score >= 18);
    await screenshot(H, tag + "_房主结算");
    await screenshot(G, tag + "_玩家结算");
    await G.page.reload();
    if (mode === "party") await brief(G);
    await G.page.getByTestId("pkm-final").waitFor();
    assert.equal(await G.page.getByTestId("pkm-final-beat").count(), 0, "刷新后不应重播最后一步");
    assert.equal(G.read()?.mySeat, restored);
    log(tag + "：结算页刷新直接回总榜、同座，旧演出不重播。");
    log(tag + " 双人完整局：开局、刷新、" + result.round + " 轮、最终 " + result.ranking.map(r => r.score).join("/") + "，实际点击 " + Object.values(steps).reduce((a, b) => a + b, 0) + " 次主操作／附加操作：" + JSON.stringify(steps));
    if (mode === "ordinary") {
      await H.page.getByRole("button", { name: "再来一局", exact: true }).click();
      await Promise.all([H, G].map(p => p.page.getByTestId("pkm-waiting").waitFor()));
      assert.equal(H.read()?.code, opened.code);
      assert.equal(G.read()?.mySeat, restored);
      log("普通重开保留房号及原座。");
    } else {
      const again = H.page.locator("[data-pkm-party-replay]");
      await again.click({ timeout: 12_000 });
      await Promise.all([H, G].map(brief));
      await Promise.all([H, G].map(p => p.page.getByTestId("pkm-waiting").waitFor()));
      await until(() => H.read()?.code && H.read()?.code !== opened.code && H.read()?.code === G.read()?.code
        ? true : undefined, "双端原房间已进入同一个新子桌");
      log("派对同一批人再来成功，建立新子桌。");
    }
  }
} finally {
  await browser.close();
  if (issues.length) issues.forEach(log);
  if (errors.length) errors.forEach(log);
  log("视觉开放问题：" + issues.length + "；浏览器错误：" + errors.length + "；原图私有注入：" + (privatePreview ? "启用" : "关闭"));
  writeFileSync(join(out, "测试回执.log"), report.join("\n") + "\n");
  writeFileSync(join(out, "主键四态测量.json"), JSON.stringify(shortProof, null, 2) + "\n");
  writeFileSync(join(out, "双端末步回执.json"), JSON.stringify(terminalProof, null, 2) + "\n");
  writeFileSync(join(out, "双端捕捉与进化球量核对.json"), JSON.stringify(ledgerProof, null, 2) + "\n");
}
assert.deepEqual(errors, []);
assert.deepEqual(issues, []);
