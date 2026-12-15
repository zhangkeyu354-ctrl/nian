import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "playwright";
import { CB_MAX_PLAYERS, CBRoomStore } from "../apps/server/src/cb-rooms.ts";

const dir = mkdtempSync(join(tmpdir(), "cabo-uno-fix-"));
const store = new CBRoomStore(join(dir, "cb"));
const finished = store.create();
const names = ["房主", "玩家甲", "玩家乙", "玩家丙", "回归玩家"].slice(0, CB_MAX_PLAYERS);
const tokens = names.map((name) => finished.claim(name));
const host = tokens[0];
const returning = names.length - 1;
finished.lobby(host, { type: "SET_RULES", rules: { rounds: 4, snap: false } });
finished.lobby(host, { type: "START" });
finished.lobby(host, { type: "TAKEOVER", seat: returning });
// Build a reproducible finished-room fixture by playing legal engine actions.
// The browser checks start at settlement; the original full match is not played through five UIs.
for (const player of finished.file.players) finished.awaySince.set(player.playerId, 0);
for (let step = 0; finished.state?.phase !== "FINISHED" && step < 4000; step++) {
  assert(finished.botTick(Date.now() + step * 10000), "fixture stopped before settlement");
}
assert.equal(finished.state?.phase, "FINISHED");
store.save(finished);
const resultMatch = finished.file.match;

const portFinder = createServer();
portFinder.listen(0, "127.0.0.1");
await once(portFinder, "listening");
const port = (portFinder.address() as { port: number }).port;
portFinder.close();
await once(portFinder, "close");
const base = "http://127.0.0.1:" + port;
let child: ChildProcess | null = null;
const errors: string[] = [];

async function start() {
  child = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], {
    env: { ...process.env, HOST: "127.0.0.1", PORT: String(port), DBD_DATA_DIR: join(dir, "rooms"),
      CB_DATA_DIR: join(dir, "cb"), WT_DISABLE: "1" },
    stdio: ["ignore", "ignore", "inherit"],
  });
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw new Error("local server exited");
    try { if ((await fetch(base + "/api/health")).ok) return; } catch { /* wait */ }
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error("local server did not become healthy");
}
async function stop() {
  if (child && child.exitCode === null && child.signalCode === null) {
    const done = once(child, "exit");
    child.kill();
    await done;
  }
  child = null;
}
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {});
function observe(p: Page) { p.on("pageerror", (e) => errors.push(e.message)); }
async function pageWithCaboSeat(token?: string) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  if (token) {
    await context.addInitScript(({code,token}) => {
      // Seed the first visit only; a reload must respect the actual browser's stored identity.
      if (!sessionStorage.getItem("fixture-seeded")) {
        localStorage.setItem("cb-seat-" + code, token);
        sessionStorage.setItem("fixture-seeded", "1");
      }
    }, { code: finished.code, token });
  }
  const page = await context.newPage();
  observe(page);
  await page.goto(base + "/?game=cb&room=" + finished.code);
  return page;
}

try {
  await start();
  const h = await pageWithCaboSeat(host);
  const nonHost = await pageWithCaboSeat(tokens[1]);
  await h.getByTestId("cb-final").waitFor();
  await nonHost.getByTestId("cb-final").waitFor();
  assert.equal(await nonHost.getByTestId("cb-release-bot").count(), 0);
  const former = await pageWithCaboSeat(tokens[returning]);
  await former.getByTestId("cb-claim").waitFor();
  await former.getByTestId("cb-root").getByText("上一场座位已由人机接替", { exact: false }).waitFor();
  assert.equal(await former.getByText("座位已在其他设备登录", { exact: false }).count(), 0);
  await former.getByTestId("cb-name").fill("候补玩家");
  await former.getByTestId("cb-claim").click();
  await former.getByText("房间已满", { exact: false }).first().waitFor();

  await h.getByTestId("cb-release-bot").filter({ hasText: names[returning] }).click();
  await h.getByTestId("cb-lobby").waitFor();
  await nonHost.getByTestId("cb-lobby").waitFor();
  assert.equal(new URL(h.url()).searchParams.get("room"), finished.code);

  await stop();
  await start();
  await h.reload();
  await h.getByTestId("cb-lobby").waitFor();
  await former.reload();
  await former.getByTestId("cb-name").fill(names[returning]);
  await former.getByTestId("cb-claim").click();
  await former.getByTestId("cb-lobby").waitFor();
  assert.equal(new URL(former.url()).searchParams.get("room"), finished.code);
  const snap = await former.evaluate(() => JSON.parse((window as any).render_game_to_text()));
  assert.equal(snap.players.length, CB_MAX_PLAYERS);
  assert(snap.players.some((p: any) => p.playerId === snap.mySeat && p.name === names[returning] && !p.bot));
  await h.getByTestId("cb-start").click();
  await former.getByTestId("cb-game").waitFor();
  const next = await former.evaluate(() => JSON.parse((window as any).render_game_to_text()));
  assert.equal(next.match, resultMatch + 1);
  console.log("PASS Cabo: full settled room, truthful old-seat message, host release, same code after server restart, human seat and next game");

  const contexts = await Promise.all([1, 2].map(() =>
    browser.newContext({ viewport: { width: 1366, height: 768 } })));
  const [u, v] = await Promise.all(contexts.map(c => c.newPage()));
  observe(u); observe(v);
  await u.goto(base + "/?game=un");
  await u.waitForURL(/room=/);
  await v.goto(u.url());
  for (const [i, p] of [u, v].entries()) {
    await p.getByTestId("un-name").fill(i === 0 ? "桌面房主" : "桌面队友");
    await p.getByTestId("un-claim").click();
    await p.getByTestId("un-lobby").waitFor();
  }
  await u.getByTestId("un-start").click();
  await u.getByTestId("un-game").waitFor();
  const control = u.getByRole("button", { name: "处理 桌面队友 的托管" });
  await control.waitFor();
  for (let i = 0; i < 30 && !(await control.evaluate(el => document.activeElement === el)); i++) {
    await u.keyboard.press("Tab");
  }
  assert(await control.evaluate(el => document.activeElement === el), "UNO control is not reachable with Tab");
  await u.keyboard.press("Enter");
  await u.getByTestId("un-takeover").waitFor();
  await u.getByRole("button", { name: "取消", exact: true }).click();
  await control.focus();
  await u.keyboard.press("Space");
  await u.getByTestId("un-takeover").waitFor();
  assert.deepEqual(errors, [], "browser exceptions");
  console.log("PASS UNO: desktop Tab reachability and Enter/Space activation");
} finally {
  await browser.close();
  await stop();
  rmSync(dir, { recursive: true, force: true });
}
