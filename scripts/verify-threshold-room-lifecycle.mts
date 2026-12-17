// Local synthetic credentials, real party and room protocol. Does not register
// production routes or tamper with any wallet, user account or public room.
import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { chromium, type Page } from "playwright";
import { startThresholdPreview } from "../apps/server/src/threshold-preview.ts";
import { startDeckCheck } from "./private-deck-check.mts";
import { deckCheckExample } from "../packages/threshold/src/deck-check.ts";

const b = await chromium.launch({
  executablePath: process.env.PW_CHROME,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const path = process.env.EVIDENCE;
if (path) mkdirSync(path, { recursive: true });
async function shot(p: Page, name: string) {
  if (path)
    await p.screenshot({ path: join(path, name + ".png"), fullPage: true });
}
type Welcome = {
  ok: boolean;
  error?: string;
  snapshot?: { privateZone: unknown; me: number };
};
async function query(p: Page, event: string, body: unknown): Promise<Welcome> {
  return p.evaluate(
    "socket.emitWithAck(" +
      JSON.stringify(event) +
      "," +
      JSON.stringify(body) +
      ")",
  );
}
async function denied(p: Page, event: string, payload: unknown, text: RegExp) {
  const res = await query(p, event, payload);
  assert.equal(res.ok, false);
  assert.match(res.error ?? "", text);
}
async function value<T>(p: Page, x: string): Promise<T> {
  return p.evaluate(x);
}
const presence = (p: Page, i: number, isOffline: boolean) =>
  p.waitForFunction(
    ([i, off]) =>
      document
        .querySelectorAll("#table li")
        [Number(i)]?.textContent?.includes(off ? "离线" : "在线"),
    [i, isOffline],
  );
const names = (p: Page) => p.locator("#table li").allTextContents();
const over = (p: Page) => p.locator("#result").isVisible();

async function scenario(party: boolean) {
  const dir = mkdtempSync(join(tmpdir(), "threshold-lifecycle-"));
  const server = party
    ? startDeckCheck(dir, { ...deckCheckExample, maxSeats: 2 })
    : startThresholdPreview(dir);
  await new Promise<void>((r) => server.http.listen(0, "127.0.0.1", r));
  const a = server.http.address();
  assert(a && typeof a !== "string");
  const base = "http://127.0.0.1:" + a.port + "/";
  const pages: Page[] = [];
  const errors: string[] = [];
  const caseName = party ? "party" : "ordinary";
  let stage = "open";
  const open = async (name?: string, url = base) => {
    const [width, height] = [
      [390, 844],
      [1366, 768],
      [360, 640],
      [844, 390],
    ][pages.length % 4];
    const page = await b.newPage({
      viewport: { width, height },
      isMobile: width < 1000,
      hasTouch: width < 1000,
    });
    pages.push(page);
    page.setDefaultTimeout(12_000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    page.on("dialog", (d) => {
      void d.accept();
    });
    await page.goto(url);
    if (name) await page.fill("#name", name);
    await page.waitForFunction(
      "socket.connected && socket.io.engine.transport.name === 'websocket'",
    );
    return page;
  };
  const roomCode = async (p: Page) => (await p.textContent("#tableCode"))!;
  const create = party ? "#partyCreate" : "#create";
  const joinBtn = party ? "#partyJoin" : "#join";
  const header = party ? "#partyState" : "#tableCode";
  const joinRoom = async (p: Page, code: string, name?: string) => {
    if (name) await p.fill("#name", name);
    await p.fill("#code", code);
    await p.click(joinBtn);
    await p.waitForSelector(header);
  };
  try {
    const [first, second, third] = [
      await open("甲"),
      await open("乙"),
      await open("丙"),
    ];
    await first.click(create);
    await first.waitForSelector(header);
    const code = (await first.textContent(header))!.slice(-4);
    await joinRoom(second, code);
    stage = "manage waiting";
    if (!party) {
      await joinRoom(third, code);
      await first.waitForFunction(
        () => document.querySelectorAll("#table li").length === 3,
      );
      const watcher = await open(undefined, base + "?watch=" + code);
      assert.equal(
        await watcher.locator(".cards,#kickOffline,#dissolveTable").count(),
        0,
      );
      const credential = await value<{ id: string; token: string }>(
        third,
        "({id:view.seats[view.me].id,token:game.token})",
      );
      const firstURL = first.url();
      await third.goto("about:blank");
      await presence(first, 2, true);
      await denied(
        second,
        "threshold:act",
        {
          version: await value(second, "view.version"),
          command: { type: "KICK_OFFLINE", playerId: credential.id },
        },
        /仅房主/,
      );
      await first.selectOption("#kickSeat", credential.id);
      await first.click("#kickOffline");
      await first.waitForFunction(
        () => document.querySelectorAll("#table li").length === 2,
      );
      assert.equal(await roomCode(second), code);
      await denied(
        watcher,
        "threshold:join",
        { code, token: credential.token },
        /凭证无效/,
      );

      stage = "45-second ordinary ownership only";
      await first.goto("about:blank");
      await presence(second, 0, true);
      assert.equal(await second.locator("#dissolveTable").count(), 0);
      const observed = Date.now();
      await second.waitForSelector("#dissolveTable", { timeout: 55_000 });
      assert(Date.now() - observed >= 43_500);
      await shot(second, "ordinary-offline-host-handoff");
      await first.goto(firstURL);
      await roomCode(first);
      assert.equal(await first.locator("#dissolveTable").count(), 0);
      assert.equal(await value(first, "view.me"), 0);
      const departed = await value<string>(first, "game.token");
      await first.click("#leaveTable");
      await first.waitForSelector("#welcome");
      await denied(
        watcher,
        "threshold:join",
        { code, token: departed },
        /凭证无效/,
      );
      await joinRoom(first, code, "甲回来");
      await second.selectOption("#starter", "1");
      await second.click("#start");
      await first.waitForSelector(".cards");
      const old = await value<{ me: number; cards: string[] }>(
        first,
        "({ me:view.me, cards:view.privateZone.cards })",
      );
      const saved = JSON.parse(readFileSync(join(dir, code + ".json"), "utf8"));
      stage = "private live suspension and original seat";
      await first.click("#leaveTable");
      await first.waitForSelector("#resumeSeat");
      await second.waitForSelector("#seatReconnect");
      const away = JSON.parse(readFileSync(join(dir, code + ".json"), "utf8"));
      assert.equal(away.version, saved.version);
      assert.equal(away.turn, saved.turn);
      assert.equal(await watcher.locator(".cards").count(), 0);
      await first.click("#resumeSeat");
      await first.waitForSelector(".cards");
      assert.deepEqual(
        await value(first, "({ me:view.me, cards:view.privateZone.cards })"),
        old,
      );
      await denied(
        first,
        "threshold:dissolve",
        { version: await value(first, "view.version") },
        /只有当前普通房房主/,
      );
      await shot(second, "ordinary-protected-room-controls");
      await second.click("#dissolveTable");
      for (const p of [first, second, watcher])
        await p.waitForSelector("#welcome");
      assert.equal(existsSync(join(dir, code + ".json")), false);
      await denied(watcher, "threshold:join", { code }, /房间不存在/);
    } else {
      await first.click("#launch");
      await first.waitForSelector("#tableCode");
      await second.waitForSelector("#tableCode");
      const child = await roomCode(first);
      await joinRoom(third, code);
      await third.waitForFunction(() =>
        document.querySelector("#partyHint")?.textContent?.includes("候场"),
      );
      assert.equal(await third.locator(".cards,#tableCode").count(), 0);
      const waitingView = await open(undefined, base + "?watch=" + child);
      assert.equal(await waitingView.locator(".cards").count(), 0);
      const secondParty = await value<string>(second, "party.memberId");
      const secondToken = await value<string>(second, "game.token");
      await first.selectOption("#partyKickSeat", secondParty);
      await first.click("#partyKick");
      await second.waitForSelector("#welcome");
      await first.waitForFunction(
        () => document.querySelectorAll("#table li").length === 1,
      );
      assert.equal(await roomCode(first), child);
      assert.match((await first.textContent("#startHint"))!, /至少需要 2 人/);
      await denied(
        waitingView,
        "threshold:join",
        { code: child, token: secondToken },
        /座位已关闭|不存在/,
      );
      await third.reload();
      await third.waitForSelector("#tableCode");
      assert.equal(await roomCode(third), child);
      assert.deepEqual(
        (await names(first)).map((s) => s[0]),
        ["甲", "丙"],
      );
      await first.click("#start");
      await third.waitForSelector(".cards");
      const thirdParty = await value<string>(third, "party.memberId");
      const partyAuth = await value<{ code: string; token: string }>(
        first,
        "auth()",
      );
      await denied(
        first,
        "party:kick",
        { ...partyAuth, memberId: thirdParty },
        /进行中/,
      );
      await denied(
        first,
        "threshold:dissolve",
        { version: await value(first, "view.version") },
        /只有当前普通房房主/,
      );

      stage = "standby becomes parent host but never sees private cards";
      const fourth = await open("丁");
      await joinRoom(fourth, code);
      await fourth.waitForFunction(() =>
        document.querySelector("#partyHint")?.textContent?.includes("候场"),
      );
      const fourthMember = await value<string>(fourth, "party.memberId");
      assert(
        (
          await query(first, "party:transfer-host", {
            ...partyAuth,
            memberId: fourthMember,
          })
        ).ok,
      );
      assert.equal(await fourth.locator(".cards,#tableCode").count(), 0);
      assert.equal(await waitingView.locator(".cards").count(), 0);
      await shot(fourth, "party-waiting-host-no-cards");
      // Finish the actual two-seat game, declining protection on the first
      // danger. No seed, forced outcome, or in-play save modification.
      for (let steps = 0; steps < 70 && !(await over(first)); steps++) {
        const p = (await first.locator("#draw,#forfeit").count())
          ? first
          : third;
        const v = await value<number>(p, "view.version");
        if (await p.locator("#forfeit").count()) await p.click("#forfeit");
        else await p.click("#draw");
        await p.waitForFunction((v) => eval("view.version") > v, v);
      }
      await first.waitForSelector("#result");
      await fourth.waitForSelector("#again");
      await fourth.click("#again");
      await first.waitForSelector("#start");
      const rotated = await roomCode(first);
      assert.notEqual(rotated, child);
      assert.equal(await roomCode(third), rotated);
      assert.deepEqual(
        (await names(first)).map((s) => s[0]),
        ["甲", "丙"],
      );
      assert.equal(await first.isEnabled("#start"), true);
      assert.equal(await fourth.locator(".cards,#tableCode").count(), 0);

      stage = "return to original party and recalculate eligibility";
      const after = await open(undefined, base + "?watch=" + rotated);
      await fourth.click("#back");
      await fourth.waitForSelector("#launch");
      assert.equal((await fourth.textContent("#partyState"))?.slice(-4), code);
      await first.waitForSelector("#tableCode", { state: "detached" });
      await denied(after, "threshold:join", { code: rotated }, /房间不存在/);
      await third.goto("about:blank");
      await fourth.waitForFunction(() =>
        eval("party.snapshot.members").some(
          (m: { name: string; online: boolean }) =>
            m.name === "丙" && !m.online,
        ),
      );
      await fourth.click("#launch");
      await fourth.waitForSelector("#tableCode");
      assert.notEqual(await roomCode(fourth), rotated);
      assert.deepEqual(
        new Set((await names(fourth)).map((s) => s[0])),
        new Set(["甲", "丁"]),
      );
      await shot(fourth, "party-reopened-with-eligible-standby");
    }
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify({
        caseName,
        status: "PASS",
        ordinaryHost45s: !party,
        resumeLiveSeat: !party,
        waitingKick: party,
        activePartyKickRejected: party,
        hostIndexMinusOne: party,
        oldSeatReplay: party,
        backToSameParty: party,
        errors,
      }),
    );
  } catch (e) {
    console.error(caseName, stage, errors);
    for (const [i, p] of pages.entries())
      await shot(p, caseName + "-failure-" + i).catch(() => {});
    throw e;
  } finally {
    await Promise.allSettled(pages.map((p) => p.context().close()));
    await server.io.close();
    rmSync(dir, { recursive: true, force: true });
  }
}
try {
  await Promise.all([false, true].map(scenario));
} finally {
  await b.close();
}
