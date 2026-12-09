import { strict as assert } from "node:assert";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { extname, join, resolve, sep } from "node:path";
import { devices, webkit, type Locator, type Page } from "playwright";
import { Server } from "socket.io";
import { attachCrimeScene } from "../apps/server/src/cs-sockets.ts";
import { pixelStats } from "./screenshot-check.ts";

const out = resolve("output/cs-wechat");
mkdirSync(out, { recursive: true });
const device = devices["iPhone 13"];
const userAgent = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 MicroMessenger/8.0.61 NetType/WIFI Language/zh_CN";
const dir = mkdtempSync(join(tmpdir(), "cs-wechat-"));
const web = resolve(process.env.CS_WECHAT_WEB ?? "dist/web");
const contentTypes: Record<string, string> = {
  ".js": "text/javascript", ".css": "text/css", ".png": "image/png",
  ".webp": "image/webp", ".woff2": "font/woff2", ".woff": "font/woff",
};
const http = createServer((request, response) => {
  const url = new URL(request.url ?? "/", "http://localhost");
  const file = url.pathname === "/" ? join(web, "index.html") : resolve(web, "." + url.pathname);
  if (!file.startsWith(web + sep)) { response.writeHead(404).end(); return; }
  try {
    const body = readFileSync(file);
    response.setHeader("Content-Type", contentTypes[extname(file)] ?? "text/html; charset=utf-8");
    response.end(body);
  } catch { response.writeHead(404).end(); }
});
const io = new Server(http);
const store = attachCrimeScene(io, dir, { maxRooms: 5, idleMs: 60000 });
await new Promise<void>((done) => http.listen(0, "127.0.0.1", done));
const base = "http://127.0.0.1:" + (http.address() as AddressInfo).port;
const browser = await webkit.launch();

function fixture(count: number, startedAgo: number, publicPhase = false) {
  const room = store.create();
  const tokens = Array.from({ length: count }, (_, seat) => room.claim("玩家 " + (seat + 1)));
  const started = Date.now() - startedAgo;
  room.start(tokens[0], started, () => 0.25);
  room.command(tokens[0], { type: "start", location: "location-1", seat: 0 }, started, () => 0);
  if (publicPhase) room.tick(Date.now());
  return { room, tokens };
}

const pageErrors: string[] = [];
async function open({ room, tokens }: ReturnType<typeof fixture>, role: "killer" | "accomplice" | "investigator") {
  const seat = room.file.state!.roles.indexOf(role);
  const context = await browser.newContext({ ...device, userAgent, viewport: { width: 390, height: 844 } });
  await context.addInitScript("window.__name = (fn) => fn;");
  await context.addInitScript(([code, token]) => {
    localStorage.setItem("crime-scene:" + code, token);
    localStorage.setItem("crime-scene:tutorial-seen", "1");
  }, [room.code, tokens[seat]]);
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto(base + "/?game=crime-scene&room=" + room.code, { waitUntil: "domcontentloaded", timeout: 30_000 });
  await page.locator("#boot").waitFor({ state: "hidden", timeout: 30_000 });
  assert((await page.evaluate(() => navigator.userAgent)).includes("MicroMessenger/8.0.61"));
  return page;
}

async function point(locator: Locator) {
  await locator.scrollIntoViewIfNeeded();
  return locator.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    return { x, y, hit: element.contains(document.elementFromPoint(x, y)) };
  });
}

async function tap(page: Page, locator: Locator) {
  const center = await point(locator);
  assert(center.hit, "触点必须实际落在目标上");
  await page.touchscreen.tap(center.x, center.y);
}

async function downwardGrip(grip: Locator) {
  return grip.evaluate((element) => {
    const css = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + 3;
    const dragEvent = (type: string, cy: number) => {
      const event = new Event(type, { bubbles: true, cancelable: true });
      const points = [{ identifier: 12, target: element, clientX: x, clientY: cy, pageX: x + scrollX, pageY: cy + scrollY }];
      Object.defineProperties(event, {
        touches: { value: type === "touchend" ? [] : points },
        changedTouches: { value: points },
      });
      return event;
    };
    element.dispatchEvent(dragEvent("touchstart", y));
    const move = dragEvent("touchmove", y + 73);
    element.dispatchEvent(move);
    element.dispatchEvent(dragEvent("touchend", y + 73));
    return { touchAction: css.touchAction, moveCanceled: move.defaultPrevented };
  });
}

async function shot(page: Page, name: string) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.querySelectorAll(".cs-evidence img")].map((element) => (element as HTMLImageElement).decode().catch(() => {})));
  });
  const png = await page.screenshot({ path: join(out, name + ".png"), animations: "disabled", scale: "css" });
  const { width, height } = page.viewportSize()!;
  const stats = await pixelStats(page, png, { x: 0, y: 0, width, height });
  assert(stats.std > 10 && stats.busy > 0.03, name);
}

async function simulateKeyboard(page: Page, height: number, offset = 0) {
  await page.evaluate(({ height, offset }) => {
    const view = window.visualViewport!;
    Object.defineProperties(view, {
      height: { configurable: true, get: () => height },
      offsetTop: { configurable: true, get: () => offset },
    });
    view.dispatchEvent(new Event("resize"));
    view.dispatchEvent(new Event("scroll"));
    let overlay = document.querySelector<HTMLElement>("#cs-test-keyboard");
    if (!overlay) {
      overlay = document.createElement("aside");
      overlay.id = "cs-test-keyboard";
      overlay.setAttribute("aria-label", "模拟键盘占用区");
      overlay.style.cssText = "position:fixed;inset:auto 0 0;z-index:100000;background:#d2d5db;color:#222;font:16px system-ui;padding:12px;pointer-events:none;text-align:center";
      const title = document.createElement("b");
      title.textContent = "模拟键盘占用区";
      overlay.append(title);
      for (const letters of ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"]) {
        const row = document.createElement("div");
        row.style.cssText = "display:flex;justify-content:center;gap:4px;margin:12px 0";
        for (const letter of letters) {
          const key = document.createElement("span");
          key.textContent = letter;
          key.style.cssText = "padding:9px 0;width:32px;background:#fff;border-radius:5px";
          row.append(key);
        }
        overlay.append(row);
      }
      document.body.append(overlay);
    }
    overlay.style.height = Math.max(0, innerHeight - offset - height) + "px";
    overlay.style.boxSizing = "border-box";
  }, { height, offset });
}

try {
  const search = await open(fixture(4, 65_000, true), "investigator");
  const evidence = search.locator(".cs-public-evidence .cs-player").filter({ hasNot: search.locator(".cs-me") }).first().locator(".cs-note-card").first();
  await search.evaluate(() => {
    const data = { starts: 0, changes: [] as number[] };
    (window as typeof window & { csTouchProof: typeof data }).csTouchProof = data;
    window.addEventListener("touchstart", (event) => { if (event.isTrusted) data.starts++; }, { passive: true });
    visualViewport!.addEventListener("resize", () => data.changes.push(visualViewport!.scale));
  });
  const evidenceCenter = await point(evidence);
  assert(evidenceCenter.hit && (await evidence.evaluate((el) => getComputedStyle(el).touchAction)) === "manipulation");
  for (let i = 0; i < 2; i++) {
    await search.touchscreen.tap(evidenceCenter.x, evidenceCenter.y);
    await search.waitForTimeout(70);
  }
  await evidence.locator(".is-noted").waitFor();
  await search.waitForTimeout(400); // Allow a delayed double-tap zoom to surface.
  assert.equal(await search.locator(".cs-accuse-bar").count(), 0);
  const doubleTap = await search.evaluate(() => ({
    ...(window as typeof window & { csTouchProof: { starts: number; changes: number[] } }).csTouchProof,
    scale: visualViewport!.scale, selection: getSelection()?.toString(), width: visualViewport!.width,
  }));
  assert.equal(doubleTap.starts, 2);
  assert.equal(doubleTap.scale, 1);
  assert(doubleTap.changes.every((scale) => scale === 1));
  assert.equal(doubleTap.selection, "");

  await tap(search, search.locator(".cs-case-trigger"));
  await search.getByRole("dialog", { name: "案件板" }).waitFor();
  const caseGrip = await downwardGrip(search.getByLabel("下滑收起案件板"));
  assert.deepEqual(caseGrip, { touchAction: "none", moveCanceled: true });
  await search.getByRole("dialog", { name: "案件板" }).waitFor({ state: "hidden" });
  await search.context().close();

  const active = fixture(6, 0);
  const killer = await open(active, "killer");
  const helper = await open(active, "accomplice");
  const normalTimer = await killer.getByRole("timer").innerText();
  const helperTimer = await helper.getByRole("timer").innerText();
  const timerSeconds = (text: string) => {
    const [minutes, seconds] = text.split(":").map(Number);
    return minutes * 60 + seconds;
  };
  assert([normalTimer, helperTimer].map(timerSeconds).every((seconds) => seconds > 30 && seconds <= 180), normalTimer + " / " + helperTimer);
  for (const row of [".cs-team-means", ".cs-team-clue"]) {
    await tap(killer, killer.locator(row + " .cs-evidence").first());
  }
  await killer.locator(".cs-team-actions .cs-primary:enabled").waitFor();
  await shot(killer, "timer-normal");
  await shot(helper, "timer-accomplice");
  await helper.context().close();
  await tap(killer, killer.getByRole("button", { name: "凶手阵营私聊", exact: true }));
  const chat = killer.getByRole("region", { name: "凶手阵营私聊" });
  await chat.waitFor();
  const chatGrip = await downwardGrip(chat.getByLabel("下滑收起私聊"));
  assert.deepEqual(chatGrip, { touchAction: "none", moveCanceled: true });
  await chat.waitFor({ state: "hidden" });

  await tap(killer, killer.getByRole("button", { name: "凶手阵营私聊", exact: true }));
  const input = killer.getByRole("textbox", { name: "输入私聊消息" });
  await input.focus();
  await input.fill("我们再对一下手段。");
  const confirm = killer.getByRole("button", { name: "确认提交", exact: true });
  const layout = async () => killer.evaluate(() => {
    const bounds = (selector: string) => {
      const element = document.querySelector<HTMLElement>(selector)!;
      const rect = element.getBoundingClientRect();
      return { top: rect.top, bottom: rect.bottom, hit: element.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)) };
    };
    const vp = visualViewport!;
    return {
      top: vp.offsetTop, bottom: vp.offsetTop + vp.height, activeInput: document.activeElement?.getAttribute("aria-label"),
      input: bounds(".cs-team-chat input"), confirm: bounds(".cs-team-actions .cs-primary"), timer: bounds(".cs-team-timer"),
    };
  });
  const assertLayout = async () => {
    const state = await layout();
    assert.equal(state.activeInput, "输入私聊消息");
    for (const target of [state.input, state.confirm, state.timer]) {
      assert(target.hit && target.top >= state.top - 1 && target.bottom <= state.bottom + 1, JSON.stringify(state));
    }
    assert(await confirm.isEnabled());
    return state;
  };
  await simulateKeyboard(killer, 492);
  const keyboard = await assertLayout();
  await shot(killer, "chat-keyboard-simulated");
  await simulateKeyboard(killer, 450, 36);
  const pannedKeyboard = await assertLayout();

  const night = active.room.file.state!.night!;
  const deadline = Date.now() + 29_000;
  Object.assign(night, { startedAt: deadline - 180_000, choiceDeadline: deadline, revealAt: deadline });
  await killer.reload({ waitUntil: "domcontentloaded", timeout: 30_000 });
  await killer.locator("#boot").waitFor({ state: "hidden", timeout: 30_000 });
  const warningTimer = killer.getByRole("timer");
  const urgentText = await warningTimer.innerText();
  assert(timerSeconds(urgentText) > 0 && timerSeconds(urgentText) <= 30, urgentText);
  assert(await warningTimer.evaluate((element) => element.classList.contains("urgent") && getComputedStyle(element).animationName === "cs-timer-warning"));
  await shot(killer, "timer-last-30");
  await killer.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(await warningTimer.evaluate((element) => getComputedStyle(element).animationName), "none");
  await killer.context().close();

  const solo = await open(fixture(4, 0), "killer");
  const soloSeconds = parseInt(await solo.locator(".cs-countdown").innerText(), 10);
  assert(soloSeconds > 0 && soloSeconds <= 60);
  assert.equal(await solo.locator(".cs-team-phase").count(), 0);
  assert.deepEqual(pageErrors, []);
  const result = {
    engine: "Playwright WebKit", device: "iPhone 13 • 390 × 844", userAgent,
    timers: { normalTimer, helperTimer, urgentText, solo: await solo.locator(".cs-countdown").innerText() },
    doubleTap, caseGrip, chatGrip, keyboard, pannedKeyboard, pageErrors,
    simulation: "Trusted WebKit taps for evidence, DOM touch-drag events for drawer grips, focused input with a synthetic visualViewport and labeled keyboard overlay.",
  };
  writeFileSync(join(out, "verification.json"), JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));
} finally {
  await browser.close();
  await new Promise<void>((done) => io.close(() => done()));
  rmSync(dir, { recursive: true, force: true });
}
