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
import { io as connect } from "socket.io-client";
import { startThresholdPreview } from "../apps/server/src/threshold-preview.ts";
import type { Card } from "../packages/threshold/src/engine.ts";

const output = process.env.EVIDENCE;
if (output) mkdirSync(output, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.PW_CHROME,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const capture = async (p: Page, label: string) => {
  if (output)
    await p.screenshot({ path: join(output, label + ".png"), fullPage: true });
};
type Save = {
  turn: number;
  version: number;
  seats: { token: string }[];
  privateZones: { cards: Card[] }[];
  internal: { edition: string; out: Card[]; pile: Card[] };
};
type Case = "helperPressure" | "helperWin" | "deadAction" | "mixedProtection";
function position(file: string, kind: Case, edition: string) {
  const s: Save = JSON.parse(readFileSync(file, "utf8"));
  assert.equal(s.internal.edition, edition);
  const hands: Card[][] =
    kind === "deadAction"
      ? [
          ["zombie", "feed", "block", "clair", "shuffleNow"],
          ["zombie"],
          ["zombie"],
          ["zombie", "pressure"],
        ]
      : kind === "mixedProtection"
        ? [
            [],
            ["zombie", "recover"],
            ["zombie"],
            ["zombie"],
            ["zombie"],
            ["zombie"],
          ]
        : [["zombie", "pressure"], ["zombie"]];
  const top: Card[] =
    kind === "deadAction"
      ? ["hazard", "hazard", "hazard"]
      : kind === "helperWin"
        ? ["hazard", "scan", "hazard"]
        : ["hazard", "hazard"];
  const rest = [...s.internal.pile, ...s.privateZones.flatMap((h) => h.cards)];
  const initial = rest.slice().sort();
  const take = (card: Card) => {
    const index = rest.indexOf(card);
    assert(index >= 0, "card not in test room: " + card);
    rest.splice(index, 1);
  };
  for (const k of [...hands.flat(), ...top]) take(k);
  rest.sort();
  for (const [i, h] of hands.entries()) {
    while (h.length < 8) {
      const index = rest.findIndex((k) => k !== "hazard");
      assert(index >= 0);
      h.push(rest.splice(index, 1)[0]);
    }
    s.privateZones[i].cards = h;
  }
  s.internal.pile = [...top, ...rest];
  assert.deepEqual([...s.internal.pile, ...hands.flat()].sort(), initial);
  writeFileSync(file, JSON.stringify(s), { mode: 0o600 });
  return s;
}
async function scenario(party: boolean, kind: Case) {
  const room = party ? "party" : "ordinary";
  const tag = room + "-" + kind;
  const edition =
    kind === "mixedProtection"
      ? "apocalypse"
      : kind === "deadAction"
        ? "fourth"
        : "zombieCompanion";
  const n = kind === "mixedProtection" ? 6 : kind === "deadAction" ? 4 : 2;
  const root = mkdtempSync(join(tmpdir(), "revival-qa-"));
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
    ][i % 4];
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
        errors.push(
          [
            stage,
            i,
            r.status(),
            new URL(r.url()).pathname,
            new URL(r.url()).searchParams.get("transport"),
          ].join(" "),
        );
    });
    await p.goto(url);
    return p;
  }
  let stage = "open";
  try {
    const players: Page[] = [];
    for (let i = 0; i < n; i++) {
      const p = await open(i);
      await p.fill("#name", "测试员" + (i + 1));
      players.push(p);
    }
    const [a, b, c, d] = players;
    const key = party ? "#partyState" : "#tableCode";
    await a.click(party ? "#partyCreate" : "#create");
    await a.waitForSelector(key);
    const parent = (await a.textContent(key))!.slice(-4);
    for (const p of players.slice(1)) {
      await p.fill("#code", parent);
      await p.click(party ? "#partyJoin" : "#join");
      await p.waitForSelector(key);
    }
    if (party) await a.click("#launch");
    const ready = async (p: Page) =>
      p.waitForFunction((n: number) => {
        const li = [...document.querySelectorAll("#table li")];
        return (
          li.length === n && li.every((el) => el.textContent?.includes("在线"))
        );
      }, n);
    await Promise.all(players.map(ready));
    const code = (await a.textContent("#tableCode"))!;
    await a.selectOption("#edition", edition);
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
    const save = position(file, kind, edition);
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
      await p.waitForSelector(".cards");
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
    const decline = async (p: Page) => {
      await p.click("#draw");
      await p.click("#forfeit");
    };
    const pass = async (...people: Page[]) => {
      for (const user of people) await user.click("#pass");
    };
    const place = async (p: Page, depth: number) => {
      await p.selectOption("#depth", String(depth));
      const el = await p.waitForSelector("#insert");
      await el.click();
      await p.waitForFunction((el) => !el.isConnected, el);
    };
    if (kind === "helperPressure" || kind === "helperWin") {
      stage = "public seat";
      await a.waitForSelector("#companion");
      assert.equal(await a.locator("#table li").count(), 2);
      if (kind === "helperPressure") {
        await a.locator('[data-card="1"]').click();
        assert(!(await a.isVisible("#target")));
        await a.click("#play");
        await pass(b);
        await b.waitForSelector("#draw");
        assert.match(
          (await b.textContent("#companion"))!,
          /已退场.*炸弹猫、炸弹猫/,
        );
        await capture(b, tag + "-absent");
        // The first risk went to the bottom. The two humans must consume the
        // eight original safe cards, in order, before anyone can rescue.
        const after = JSON.parse(readFileSync(file, "utf8")).internal.pile;
        assert.equal(after.length, 9);
        assert.equal(after.at(-1), "hazard");
        assert(!after.slice(0, -1).includes("hazard"));
        for (let i = 0; i < 4; i++) {
          await b.click("#draw");
          await a.click("#draw");
        }
        await b.click("#draw");
        await b.click("#protect");
        assert.equal(await b.inputValue("#reviveTarget"), "2");
        assert.equal(await b.locator("#reviveTarget option").count(), 1);
        assert.equal(
          await b.locator("#reviveTarget option").textContent(),
          "公共席",
        );
        await b.click("#revive");
        await place(b, 0);
        await place(b, 0);
        await a.waitForSelector("#draw");
        assert.match((await a.textContent("#companion"))!, /复归牌已用/);
        await decline(a);
      } else {
        await decline(a);
        await b.waitForSelector("#draw");
        assert.match((await b.textContent("#companion"))!, /最近翻开：看牌/);
        await decline(b);
      }
      const result = kind === "helperWin" ? "胜者：公共席" : "胜者：测试员2";
      for (const p of pages)
        assert.equal(await p.textContent("#result"), result);
      await a.reload();
      assert.equal(await a.textContent("#result"), result);
      await capture(a, tag + "-result");
      await a.click(party ? "#again" : "#rematch");
      await a.waitForSelector("#start");
      const next = await a.textContent("#tableCode");
      assert.equal(next !== code, party);
      for (const [i, p] of players.entries()) {
        await ready(p);
        assert.match(
          (await p.locator("#table li").nth(i).textContent())!,
          /（你）/,
        );
        assert.equal(await p.locator("#result,#companion").count(), 0);
      }
    } else if (kind === "deadAction") {
      stage = "dead player donates to self";
      await decline(a);
      await a.waitForSelector("#feedNow");
      assert.equal(await a.inputValue("#feedSeat"), "0");
      assert.equal(await a.isVisible("#draw"), false);
      await a.click("#feedNow");
      await pass(b, c, d);
      for (const p of [b, c, d]) {
        await p.waitForSelector("#contribute");
        await p.locator('[data-card="2"]').click();
        await p.click("#contribute");
      }
      await b.waitForSelector("#draw");
      assert.equal(await a.locator("[data-card]").count(), 10);
      stage = "private insertion watch while dead";
      await decline(b);
      await c.click("#draw");
      await c.click("#protect");
      await c.selectOption("#reviveTarget", "1");
      await c.click("#revive");
      await a.waitForSelector("#watch");
      await a.click("#watch");
      await a.waitForSelector("#watch", { state: "detached" });
      await place(c, 1);
      await place(c, 3);
      await d.waitForSelector("#draw");
      await a.reload();
      await ready(a);
      assert.match((await a.textContent("#watched"))!, /1、3/);
      for (const p of [b, c, d, watch])
        assert.equal(await p.locator("#watched").count(), 0);
      for (const i of [-1, 0, 1, 2, 3]) {
        const socket = connect(base, {
          forceNew: true,
          transports: ["websocket"],
          reconnection: false,
        });
        try {
          const { snapshot: v } = await socket
            .timeout(5000)
            .emitWithAck("threshold:join", {
              code,
              token: save.seats[i]?.token,
            });
          assert.equal(v.me, i);
          assert.deepEqual(
            v.privateZone?.observedDepths,
            i === 0 ? [1, 3] : undefined,
          );
          if (i !== 0) assert(!JSON.stringify(v).includes("observedDepths"));
          assert(!JSON.stringify(v.info).includes("observedDepths"));
          if (i === -1) assert.equal(v.privateZone, null);
        } finally {
          socket.close();
        }
      }
      await capture(a, tag + "-private");
      await capture(watch, tag + "-spectator");
      stage = "dead instant shuffle and counter";
      await a.click("#shuffleNow");
      await pass(b, c, d);
      await d.waitForSelector("#draw");
      await d.locator('[data-card="1"]').click();
      await d.click("#play");
      await a.click("#block");
      await pass(b, c, d);
      await d.waitForSelector("#draw");
      assert((await d.textContent("#table"))!.includes("本手起共 1 手"));
    } else {
      stage = "choose plain protection without resurrecting";
      await a.click("#draw");
      await b.click("#draw");
      await b.waitForSelector("#protectOrdinary");
      assert.equal(await b.isVisible("#protect"), true);
      await capture(b, tag + "-choices");
      await b.click("#protectOrdinary");
      await b.waitForSelector("#insert");
      assert.equal(await b.isVisible("#revive"), false);
      await place(b, 0);
      await c.click("#draw");
      await c.click("#protect");
      assert.equal(await c.inputValue("#reviveTarget"), "0");
      await c.click("#revive");
      await place(c, 0);
      await place(c, 0);
      await d.waitForSelector("#draw");
      const end = JSON.parse(readFileSync(file, "utf8"));
      assert.deepEqual(end.internal.dead, {});
      assert.deepEqual(end.internal.out, ["recover", "zombie"]);
      assert.equal(end.privateZones[1].cards[0], "zombie");
    }
    stage = "agreement";
    for (const p of pages) {
      assert.equal((await p.textContent("#error"))?.trim(), "");
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify({
        room,
        kind,
        edition,
        players: n,
        status: "PASS",
        restored: true,
        errors,
      }),
    );
  } catch (e) {
    console.error(tag, stage, errors);
    for (const [i, p] of pages.entries())
      await capture(p, tag + "-failure-" + i).catch(() => {});
    throw e;
  } finally {
    await Promise.allSettled(pages.map((p) => p.context().close()));
    await server.io.close();
    rmSync(root, { recursive: true, force: true });
  }
}
try {
  for (const kind of [
    "helperPressure",
    "helperWin",
    "deadAction",
    "mixedProtection",
  ] as const) {
    if (process.env.FILTER && !kind.includes(process.env.FILTER)) continue;
    for (const party of [false, true]) await scenario(party, kind);
  }
} finally {
  await browser.close();
}
