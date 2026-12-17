// Only synthetic loopback rooms. Restore a legal multiset between server starts;
// the browser and server have no test-only hooks or controllable random seed.
import assert from "node:assert/strict";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { chromium, type Page } from "playwright";

import { startThresholdPreview } from "../apps/server/src/threshold-preview.ts";
import type { Card } from "../packages/threshold/src/engine.ts";

const output = process.env.EVIDENCE;
if (output) mkdirSync(output, { recursive: true });
export const browser = await chromium.launch({
  executablePath: process.env.PW_CHROME,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
export const capture = async (p: Page, label: string) => {
  if (output)
    await p.screenshot({ path: join(output, label + ".png"), fullPage: true });
};
export type Save = {
  turn: number;
  version: number;
  seats: { token: string }[];
  privateZones: { cards: Card[] }[];

  internal: {
    edition: string;
    crossId: string;
    out: Card[];
    pile: Card[];
    stash: Card[];
    removed: number[];
    dead: Record<string, Card>;
    direction: number;
    pending: {
      type: string;
      order?: number[];
      index?: number;
      potluck?: boolean;
      collected?: Card[];
    } | null;
  };
};
type Context = {
  label: string;
  room: string;
  party: boolean;
  file: string;
  code: string;
  parent: string;
  fixture: Save;
  players: Page[];
  base: string;
  watch: Page;
  errors: string[];
  ready: (p: Page) => Promise<unknown>;
};
export async function inCrossRoom(
  party: boolean,
  crossId: string,
  name: string,
  arrange: (file: string) => Save,
  check: (ctx: Context) => Promise<void>,
) {
  const room = party ? "party" : "ordinary";
  const label = room + "-" + name;
  const root = mkdtempSync(join(tmpdir(), "sharing-qa-"));
  let server = startThresholdPreview(root);
  const listen = async (port = 0) => {
    await new Promise<void>((ok) => server.http.listen(port, "127.0.0.1", ok));
    const addr = server.http.address();
    assert(addr && typeof addr !== "string");
    return addr.port;
  };
  const port = await listen();
  let base = "http://127.0.0.1:" + port;
  const errors: string[] = [];
  const pages: Page[] = [];
  async function open(i: number, url = base) {
    const [width, height] = [
      [390, 844],
      [1366, 768],
      [360, 640],
      [844, 390],
    ][i];
    const p = await browser.newPage({
      viewport: { width, height },
      isMobile: width < 1000,
      hasTouch: width < 1000,
    });
    pages.push(p);
    p.setDefaultTimeout(12000);
    p.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("response", (r) => {
      if (r.status() >= 400)
        errors.push([r.status(), new URL(r.url()).pathname].join(" "));
    });
    await p.goto(url);
    return p;
  }
  let stage = "open";
  try {
    const players: Page[] = [];
    for (let i = 0; i < 4; i++) {
      const p = await open(i);
      await p.fill("#name", "测试员" + (i + 1));
      players.push(p);
    }
    const [a, b, c, d] = players;
    const key = party ? "#partyState" : "#tableCode";
    await a.click(party ? "#partyCreate" : "#create");
    await a.waitForSelector(key);
    const parent = (await a.textContent(key))!.slice(-4);
    for (const p of [b, c, d]) {
      await p.fill("#code", parent);
      await p.click(party ? "#partyJoin" : "#join");
      await p.waitForSelector(key);
    }
    if (party) await a.click("#launch");
    const ready = async (p: Page) =>
      p.waitForFunction(() => {
        const li = [...document.querySelectorAll("#table li")];
        return (
          li.length === 4 && li.every((el) => el.textContent?.includes("在线"))
        );
      });
    await Promise.all(players.map(ready));
    const code = (await a.textContent("#tableCode"))!;
    await a.selectOption("#edition", "cross");
    await a.selectOption("#crossId", crossId);
    assert.equal(await a.locator("#short").count(), 0);
    assert.equal(
      await a.locator('#edition option[value="party122Slap"]').count(),
      0,
    );
    await a.click("#start");
    await Promise.all(players.map((p) => p.waitForSelector(".cards")));
    // Finish long-polling upgrades before shutting down the fixture server,
    // otherwise late requests for its expired session can reach the new instance.
    const upgraded = async (p: Page) =>
      p.waitForFunction(
        "socket.connected && socket.io.engine.transport.name === 'websocket'",
      );
    await Promise.all(players.map(upgraded));
    stage = "offline fixture";
    const urls = players.map((p) => new URL(p.url()).search);
    const sessions = await Promise.all(
      players.map((p) => p.evaluate(() => sessionStorage.getItem("threshold"))),
    );
    await Promise.all(players.map((p) => p.goto("about:blank")));
    await server.io.close();
    const file = join(root, code + ".json");
    const fixture = arrange(file);
    server = startThresholdPreview(root);
    stage = "fresh fixture origin";
    base = "http://127.0.0.1:" + (await listen());
    for (const [i, p] of players.entries()) {
      // Carry only this player's newly created fixture session across origins.
      await p.addInitScript(
        ({ origin, session }) => {
          if (
            location.origin === origin &&
            session &&
            !sessionStorage.getItem("threshold")
          )
            sessionStorage.setItem("threshold", session);
        },
        { origin: base, session: sessions[i] },
      );
      await p.goto(base + "/" + urls[i]);
      await p.waitForSelector(".cards", { state: "attached" });
      assert.equal(await p.textContent("#tableCode"), code);
      assert.match(
        (await p.locator("#table li").nth(i).textContent())!,
        /（你）/,
      );
    }
    await Promise.all(players.map(ready));
    stage = "observer";
    const watch = await open(3, base + "/?watch=" + code);
    await ready(watch);
    await Promise.all(pages.map(upgraded));
    assert.equal(await watch.locator(".cards,#known,#draw").count(), 0);

    stage = "assertions";
    await check({
      label,
      room,
      party,
      file,
      code,
      parent,
      fixture,
      players,
      base,
      watch,
      errors,
      ready,
    });
    for (const p of pages)
      assert.equal((await p.textContent("#error"))?.trim(), "");
    assert.deepEqual(errors, []);
  } catch (e) {
    console.error(label, stage, errors);
    for (const [i, p] of pages.entries())
      await capture(p, label + "-failure-" + i).catch(() => {});
    throw e;
  } finally {
    await Promise.allSettled(pages.map((p) => p.context().close()));
    await server.io.close();
    rmSync(root, { recursive: true, force: true });
  }
}
