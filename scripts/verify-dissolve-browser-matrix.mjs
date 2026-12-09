import assert from "node:assert/strict";
import { chromium } from "playwright";
import { io } from "socket.io-client";

const base = process.env.RECLAIM_TEST_URL ?? "http://127.0.0.1:3259";
const browser = await chromium.launch();
const host = await browser.newContext({ viewport: { width: 390, height: 700 }, hasTouch: true });
const guest = await browser.newContext({ viewport: { width: 360, height: 700 }, hasTouch: true });
const h = await host.newPage(), g = await guest.newPage();
const hostSetup = io(base), guestSetup = io(base);
const call = (socket, event, payload) => socket.timeout(5000).emitWithAck(event, payload);
const ok = (result, label) => { assert(result.ok, `${label}: ${result.error}`); return result.data ?? result; };
const aliases = { dbd: "room", tp: "dp", fa: "dp" };
const tokenPrefixes = { dbd: "dbd-seat-", ma: "ma-seat-", cn: "cn-seat-", rr: "rr-seat-", kb: "kb-seat-", bf: "bf-seat-", ta: "ta-seat-", wt: "wt-seat-", ba: "ba-seat-", dm: "dm-token-", tp: "dp-token-", fa: "dp-token-", cs: "crime-scene:", xb: "xb-token:" };
const errors = [];
const failures = [];
for (const page of [h, g]) page.on("pageerror", error => errors.push(error.message));
h.on("dialog", dialog => void (dialog.type() === "confirm" ? dialog.accept() : dialog.dismiss()));
try {
  const party = ok(await call(hostSetup, "party:create", { name: "Setup" }), "registry");
  const selected = process.argv.slice(2);
  for (const game of selected.length ? selected : party.snapshot.games.map(entry => entry.game)) {
    try {
      const event = aliases[game] ?? game;
      const settings = game === "wt" ? { capacity: 4 }
        : event === "dp" ? { mode: game, count: 3 }
        : game === "dbd" ? { playerCount: 3 } : {};
      const created = ok(await call(hostSetup, `${event}:create`, settings), game);
      const { code } = created;
      const key = (tokenPrefixes[game] ?? `${game}:`) + code;
      const route = base + (game === "dbd" ? "/?room=" : `/?game=${game === "cs" ? "crime-scene" : game}&room=`) + code;
      for (const [page, socket, name] of [[h, hostSetup, "Host"], [g, guestSetup, "Guest"]]) {
        if (event === "dp") ok(await call(socket, "dp:join", { code }), game);
        const claimed = ok(await call(socket, game === "xb" ? "xb:join" : `${game === "dbd" ? "seat" : event}:claim`, { code, name }), game);
        await page.goto(base + "/");
        await page.evaluate(({ key, value }) => localStorage.setItem(key, value), { key, value: game === "wt" ? JSON.stringify({ name, claimKey: "", token: claimed.token }) : claimed.token });
        await page.goto(route);
      }
      if (game === "wt") {
        await h.getByRole("button", { name: "菜单" }).tap();
        await g.getByRole("button", { name: "菜单" }).tap();
      }
      if (game === "xb") for (const page of [h, g]) {
        const skip = page.getByTestId("xb-tutorial-skip");
        if (await skip.isVisible()) await skip.tap();
        await page.getByTestId("xb-menu").tap();
      }
      if (game === "bf") for (const page of [h, g]) {
        const scene = page.getByTestId("bf-scene-before");
        if (await scene.isVisible()) {
          const done = page.getByTestId("bf-scene-done");
          for (let step = 0; step < 10 && !await done.isVisible(); step++) await scene.locator("img").tap();
          await done.tap();
        }
      }
      const button = h.getByRole("button", { name: "解散房间", exact: true });
      try { await button.waitFor({ timeout: 10_000 }); }
      catch (error) { throw Error(`${game}: dissolve button missing. ${await h.locator("body").innerText()}`, { cause: error }); }
      if (game === "dbd") {
        await g.getByTestId("lobby-room").waitFor({ timeout: 10_000 });
        const noOverflow = await h.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth + 1);
        assert.equal(noOverflow, true, "DBD mobile lobby fits the viewport");
      }
      assert.equal(await g.getByRole("button", { name: "解散房间", exact: true }).count(), 0, game);
      await button.tap({ timeout: 10_000 });
      for (const page of [h, g]) await page.waitForFunction(key => !localStorage.getItem(key), key, { timeout: 10_000 });
      assert.equal((await call(guestSetup, `${event}:join`, { code })).ok, false, game);
      console.log(`PASS ${game}: host-only mobile dissolve, both browsers cleared credentials`);
    } catch (error) {
      failures.push(game);
      const reason = String(error).split("\n");
      console.error(`FAIL ${game}: ${reason[0]}\n${reason.filter(line => line.includes("intercepts")).at(-1) ?? ""}`);
    }
  }
  assert.deepEqual(failures, []);
  assert.deepEqual(errors, []);
} finally {
  hostSetup.disconnect(); guestSetup.disconnect();
  await browser.close();
}
