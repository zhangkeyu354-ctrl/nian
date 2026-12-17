// Exercises the real localhost HTML and parent/child sockets. No fixture hands.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { chromium, type Page } from "playwright";
import { startThresholdPreview } from "../apps/server/src/threshold-preview.ts";

const output = process.env.EVIDENCE;
if (output) mkdirSync(output, { recursive: true });
const root = mkdtempSync(join(tmpdir(), "rapid-qa-"));
const { http, io } = startThresholdPreview(root);
await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", resolve));
const address = http.address();
if (!address || typeof address === "string") throw Error("No loopback address");
const base = "http://127.0.0.1:" + address.port;
const browser = await chromium.launch({
  executablePath: process.env.PW_CHROME,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const dimensions = [
  [390, 844],
  [1366, 768],
  [360, 640],
  [844, 390],
] as const;
const playerName = (seat: number) => "测试员" + (seat + 1);
const modes = {
  goodEvil: { full: [32, 26, 20], reduced: [22, 18] },
  nsfwRules: { full: [35, 29, 23], reduced: [24, 20] },
};
const capture = async (p: Page, label: string) => {
  if (output)
    await p.screenshot({ path: join(output, label + ".png"), fullPage: true });
};
async function settled(players: Page[]) {
  let moves = 0,
    waiting = 0;
  while (moves < 90) {
    const states = await Promise.all(
      players.map((p) =>
        p.evaluate(() => ({
          action: document.querySelector("#draw,#protect,#insert,#result")?.id,
          error: document.querySelector("#error")?.textContent?.trim(),
        })),
      ),
    );
    for (const s of states)
      assert(!s.error, s.error || "Unexpected table error");
    if (states.some((s) => s.action === "result")) break;
    const active = states.flatMap((s, i) => (s.action ? [i] : []));
    if (active.length !== 1) {
      assert(++waiting < 150, "No single available action");
      await players[0].waitForTimeout(40);
      continue;
    }
    waiting = 0;
    const i = active[0],
      p = players[i],
      id = states[i].action;
    if (id === "insert") await p.selectOption("#depth", "0");
    const control = await p.$("#" + id);
    if (!control) continue;
    await control.click();
    await p.waitForFunction(
      (el) =>
        !el.isConnected ||
        !!document.querySelector("#error")?.textContent?.trim(),
      control,
    );
    moves++;
  }
  assert(moves > 0 && moves < 90);
  const scores = await Promise.all(
    players.map((p) => p.textContent("#result")),
  );
  assert.equal(new Set(scores).size, 1);
  assert.match(scores[0]!, /^胜者：测试员/);
  return moves;
}
async function scenario(mode: keyof typeof modes, n: number, party: boolean) {
  const label = [mode, party ? "party" : "ordinary", n].join("-");
  const errors: string[] = [];
  const open = async (i: number, url = base) => {
    const [width, height] = dimensions[i];
    const p = await browser.newPage({
      viewport: { width, height },
      isMobile: width < 1000,
      hasTouch: width < 1000,
    });
    p.setDefaultTimeout(10000);
    p.on("pageerror", (error) => errors.push(error.message));
    p.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    p.on("response", (r) => {
      if (r.status() >= 400)
        errors.push(r.status() + " " + new URL(r.url()).pathname);
    });
    await p.goto(url);
    return p;
  };
  const players = await Promise.all(
    Array.from({ length: n }, (_, i) => open(i)),
  );
  const [host, guest] = players;
  const destination = party ? "#partyState" : "#tableCode";
  const hideSetup = async (p: Page) =>
    assert.equal(await p.locator("#edition,#start,#starter,#short").count(), 0);
  const waitSeats = async (p: Page, count: number) =>
    p.waitForFunction((count) => {
      const seats = [...document.querySelectorAll("#table li")];
      return (
        seats.length === count &&
        seats.every((s) => s.textContent?.includes("在线"))
      );
    }, count);
  const checkSeat = async (p: Page, index: number, code: string) => {
    await waitSeats(p, n);
    assert.equal(await p.textContent("#tableCode"), code);
    assert(
      (await p.locator("#table li").nth(index).textContent())?.includes(
        playerName(index) + "（你）",
      ),
    );
    if (party)
      assert.equal(await p.textContent("#partyState"), "派对房 " + parent);
  };
  const checkDeal = async (short: boolean, size: number) => {
    await Promise.all(
      players.map(async (p) => {
        await p.waitForSelector(".cards");
        assert.equal(await p.locator("[data-card]").count(), 8);
        assert.equal((await p.textContent(".badge"))?.includes("短局"), short);
        assert(
          (await p.textContent("#table"))?.includes("剩余 " + size + " 张"),
        );
        assert.equal((await p.textContent("#error"))?.trim(), "");
        await hideSetup(p);
        assert(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
      }),
    );
  };
  let spectator: Page | undefined,
    parent = "";
  try {
    await Promise.all(players.map((p, i) => p.fill("#name", playerName(i))));
    await host.click(party ? "#partyCreate" : "#create");
    await host.waitForSelector(destination);
    parent = (await host.textContent(destination))!.slice(-4);
    assert.match(parent, /^[A-HJ-NP-Z2-9]{4}$/);
    if (party) await host.click("#launch");
    await waitSeats(host, 1);
    await host.selectOption("#edition", mode);
    assert.equal(await host.locator("#short").count(), 0);
    for (let i = 1; i < n; i++) {
      const p = players[i];
      await p.fill("#code", parent);
      await p.click(party ? "#partyJoin" : "#join");
      await waitSeats(host, i + 1);
      await waitSeats(p, i + 1);
      await hideSetup(p);
      if (i === 1) {
        assert.equal(await host.isChecked("#short"), false);
        await host.check("#short");
        // Changing to a different profile must not silently opt it in.
        await host.selectOption("#edition", "original");
        assert.equal(await host.isChecked("#short"), false);
        await host.selectOption("#edition", mode);
        assert.equal(await host.isChecked("#short"), false);
        await host.check("#short");
      } else if (i === 2) assert.equal(await host.isChecked("#short"), true);
    }
    const code = (await host.textContent("#tableCode"))!;
    await host.selectOption("#starter", "1");
    spectator = await open(2, base + "/?watch=" + code);
    await waitSeats(spectator, n);
    await hideSetup(spectator);
    assert.equal(await host.inputValue("#starter"), "1");
    assert.equal(await host.inputValue("#edition"), mode);
    if (n === 4) assert.equal(await host.locator("#short").count(), 0);
    else assert.equal(await host.isChecked("#short"), true);
    await capture(host, label + "-lobby");
    await host.click("#start");
    const initial =
      n === 4 ? modes[mode].full[n - 2] : modes[mode].reduced[n - 2];
    await checkDeal(n < 4, initial);
    await guest.waitForSelector("#draw");
    await spectator
      .getByText("剩余 " + initial + " 张", { exact: false })
      .waitFor();
    assert.equal(
      await spectator.locator(".cards,#draw,[data-card],#known").count(),
      0,
    );
    await capture(guest, label + "-playing");
    const hands = await Promise.all(
      players.map((p) => p.textContent(".cards")),
    );
    for (const [i, p] of [host, guest].entries()) {
      await p.reload();
      await checkSeat(p, i, code);
      assert.equal(await p.textContent(".cards"), hands[i]);
    }
    await checkDeal(n < 4, initial);
    const moves = await settled(players);
    await capture(host, label + "-finished");
    assert.equal(await guest.isVisible(party ? "#again" : "#rematch"), false);
    await host.click(party ? "#again" : "#rematch");
    await host.waitForSelector("#start:enabled");
    const next = (await host.textContent("#tableCode"))!;
    assert.equal(next !== code, party);
    await Promise.all(
      players.map(async (p, i) => {
        await p.waitForFunction(
          (code) =>
            document.querySelector("#tableCode")?.textContent === code &&
            !document.querySelector("#result"),
          next,
        );
        await checkSeat(p, i, next);
        assert.equal(await p.locator(".cards").count(), 0);
        if (i) await hideSetup(p);
      }),
    );
    await host.selectOption("#edition", mode);
    if (n < 4) assert.equal(await host.isChecked("#short"), false);
    else assert.equal(await host.locator("#short").count(), 0);
    await host.click("#start");
    await checkDeal(false, modes[mode].full[n - 2]);
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify({
        label,
        players: n,
        room: party ? "party" : "ordinary",
        mode,
        short: n < 4,
        initial,
        moves,
        winnerAgreed: n,
        reloaded: 2,
        reseated: n,
        spectatorHidden: true,
        newChild: next !== code,
        restarted: modes[mode].full[n - 2],
        errors,
        status: "PASS",
      }),
    );
  } catch (e) {
    console.error("FAILED", label, errors);
    await capture(host, label + "-failure");
    throw e;
  } finally {
    await Promise.all(players.map((p) => p.context().close()));
    if (spectator) await spectator.context().close();
  }
}
try {
  for (const mode of ["goodEvil", "nsfwRules"] as const)
    for (const party of [false, true])
      for (const n of [2, 3, 4]) await scenario(mode, n, party);
  console.log(
    "PASS 12 complete tables + 12 standard restarts, Chromium " +
      browser.version(),
  );
} finally {
  await browser.close();
  await io.close();
  rmSync(root, { recursive: true, force: true });
}
