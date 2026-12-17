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
import { startDeckCheck } from "./private-deck-check.mts";
import {
  compileDeckCheck,
  deckCheckExample,
  deckCheckLayered,
} from "../packages/threshold/src/deck-check.ts";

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
  internal: {
    edition: string;
    out: Card[];
    pile: Card[];
    credits: number;
    deckCheckKey?: string;
    sidelined: Card[];
    removed: number[];
  };
};

type Kit = "partyCall" | "partyBend";
type Check = "legacy-file" | "fold" | "line";
const inventory = (d: Save) =>
  [
    ...d.internal.pile,
    ...d.internal.out,
    ...d.internal.sidelined,
    ...d.privateZones.flatMap((h) => h.cards),
  ].sort();
function position(file: string, edition: Kit, check?: Check) {
  const checked = check !== undefined,
    line = check === "line";
  const data: Save = JSON.parse(readFileSync(file, "utf8"));
  assert.equal(data.internal.edition, edition);
  assert.equal(data.turn, 0);
  const hands: Card[][] = checked
    ? [
        ["targeted3", "block", "recover", "targeted", "scan"],
        ["block", "block", "recover", "advance", "mix"],
        [
          line ? "advance" : "reverse",
          "targeted",
          "recover",
          line ? "arrange" : "scan",
          "bottom",
        ],
        line
          ? ["recover", "scan", "advance", "cat1", "wild"]
          : ["recover", "scan", "advance", "request", "plain"],
      ]
    : [
        ["targeted3", "block", "recover", "scan"],
        ["block", "recover", "advance", "mix"],
        [
          edition === "partyBend" ? "reverse" : "advance",
          "targeted",
          "recover",
          "scan",
        ],
        ["recover", "scan", "advance", "request"],
      ];
  const top: Card[] = ["hazard", "plain", "plain", "mix", "scan"];
  if (line) top.push("arrange");
  if (checked) top.push("hazard", "hazard");
  assert.equal(Boolean(data.internal.deckCheckKey), checked);
  const deck = [
    ...data.internal.pile,
    ...data.privateZones.flatMap((h) => h.cards),
  ];
  assert.equal(data.internal.out.length, 0);
  const before = deck.slice().sort();
  const tail: Card[] = line ? ["plain"] : [];
  for (const key of [...hands.flat(), ...top, ...tail]) {
    const at = deck.indexOf(key);
    assert(at >= 0, "unavailable action " + key);
    deck.splice(at, 1);
  }
  data.privateZones.forEach((h, i) => (h.cards = hands[i]));
  data.internal.pile = [...top, ...deck, ...tail];
  assert.deepEqual([...data.internal.pile, ...hands.flat()].sort(), before);
  writeFileSync(file, JSON.stringify(data), { mode: 0o600 });
  return before;
}
async function scenario(party: boolean, edition: Kit, check?: Check) {
  const checked = check !== undefined,
    line = check === "line";
  const room = party ? "party" : "ordinary";
  const root = mkdtempSync(join(tmpdir(), "turn-kit-qa-"));
  const profile =
    check === "fold" || check === "line"
      ? deckCheckLayered[check]
      : deckCheckExample;
  const compiled = checked ? compileDeckCheck(profile) : undefined;
  const row = compiled?.summary.sizes.find((x) => x.seats === 4);
  const stockText = new RegExp(
    "起手 5 张.*3 张炸弹猫.*初始 " + row?.drawPile + " 张",
  );
  const boot = () =>
    checked ? startDeckCheck(root, profile) : startThresholdPreview(root);
  let server = boot();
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
    await a.selectOption("#edition", edition);
    assert.equal(await a.locator("#short").count(), 0);
    if (checked) {
      assert.equal(await a.locator("#edition option").count(), 1);
      for (const p of players) {
        await p.waitForSelector("#checkProfile");
        assert.match((await p.textContent("#checkSizes"))!, stockText);
      }
      // The accepted opening is solely the server's verified file, not an
      // editable copy injected by a host or visitor.
      const reject = () =>
        eval(
          'socket.emitWithAck("threshold:act", {version:view.version,command:{type:"START",options:{copies:{targeted3:20},starter:0}}})',
        );
      const altered = (await a.evaluate(reject)) as {
        ok: boolean;
        error: string;
      };
      assert.equal(altered.ok, false);
      assert.match(altered.error, /不接受/);
      assert.equal(((await b.evaluate(reject)) as { ok: boolean }).ok, false);
      assert.equal(await a.locator(".cards").count(), 0);
    }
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
    const read = () => JSON.parse(readFileSync(file, "utf8")) as Save;
    const before = position(file, edition, check);
    if (checked) {
      assert.throws(() => startThresholdPreview(root), /已绑定/);
      if (check !== "legacy-file")
        assert.throws(
          () => startDeckCheck(root, deckCheckLayered[line ? "fold" : "line"]),
          /已绑定/,
        );
      const expected = {
        ...row!.counts,
        recover: row!.guards,
        hazard: row!.hazards,
      };
      const actual = Object.fromEntries(
        [...new Set(before)].map((k) => [
          k,
          before.filter((c) => c === k).length,
        ]),
      );
      assert.deepEqual(actual, expected);
      assert.equal(read().internal.deckCheckKey, compiled!.summary.key);
    }
    server = boot();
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

    const label = room + "-" + (check ?? edition);
    const select = async (actor: Page, index: number, target?: number) => {
      await actor.locator('[data-card="' + index + '"]').click();
      await actor.waitForSelector("#play");
      if (target !== undefined) {
        assert.equal(await actor.locator("#target option").count(), 3);
        assert.equal(
          await actor
            .locator('#target option[value="' + players.indexOf(actor) + '"]')
            .count(),
          0,
        );
        await actor.selectOption("#target", String(target));
      } else assert.equal(await actor.locator("#target").count(), 0);
      await actor.click("#play");
    };
    const pass = async (...ps: Page[]) => {
      for (const p of ps) await p.click("#pass");
    };
    const debt = async (p: Page, count: number) => {
      // Consecutive draws leave the old button visible until the next
      // broadcast. Synchronize on the observed debt, not just that button.
      const label = "本手起共 " + count + " 手";
      await p.waitForFunction(
        (expected) =>
          !!document.querySelector("#draw") &&
          document.querySelector("#table")?.textContent?.includes(expected),
        label,
      );
      await p.waitForSelector("#draw");
      const current: Save = JSON.parse(readFileSync(file, "utf8"));
      assert.equal(current.turn, players.indexOf(p));
      assert.equal(current.internal.credits, count);
      assert((await p.textContent("#table"))!.includes(label));
    };
    stage = "targeted triple with two replies";
    await select(a, 0, 2);
    await b.waitForSelector("#pass");
    assert.match(
      (await b.textContent("#responding"))!,
      /指定攻击三手.*测试员3/,
    );
    await b.click("#block");
    await c.waitForSelector("#pass");
    assert.match((await c.textContent("#responding"))!, /已被否决/);
    await a.click("#block");
    await pass(b, c, d);
    await debt(c, 3);
    await c.reload();
    await ready(c);
    await debt(c, 3);
    assert.equal(await c.locator("[data-card]").count(), checked ? 5 : 4);
    stage = "reverse or pass, consume only one";
    await select(c, 0);
    await pass(d, a, b);
    await debt(c, 2);
    assert.equal(
      (await c.textContent("#table"))!.includes("方向：逆时针"),
      edition === "partyBend",
    );
    if (checked) {
      await c.click("#checkProfile summary");
      await c.waitForSelector("#checkSizes");
      await capture(c, label + "-amounts");
    }
    await capture(c, label + "-changing");
    stage = "chain to nonadjacent target";
    await select(c, 0, 1);
    await pass(d, a, b);
    await debt(b, 4);
    if (checked)
      assert.equal(await c.locator("#checkProfile[open]").count(), 1);
    await b.click("#draw");
    await b.click("#protect");
    await b.selectOption("#depth", "5");
    await b.click("#insert");
    await debt(b, 3);
    for (const n of [2, 1]) {
      await b.click("#draw");
      await debt(b, n);
    }
    await b.click("#draw");
    await debt(edition === "partyBend" ? a : c, 1);
    await capture(watch, label + "-watch");
    const reconnectNext = async () => {
      if (!party) return;
      // The next real seat must return on its own credentials.
      const old = read();
      await d.goto("about:blank");
      await a.waitForFunction(() =>
        document
          .querySelectorAll("#table li")[3]
          ?.textContent?.includes("离线"),
      );
      assert.match((await a.textContent("#seatReconnect"))!, /测试员4.*已离线/);
      assert.equal(read().turn, old.turn);
      assert.equal(read().version, old.version);
      for (const p of [a, b, c, watch])
        assert.equal(await p.locator("#draw").count(), 0);
      await d.goto(base + "/" + urls[3]);
      await ready(d);
      await a.waitForSelector("#seatReconnect", { state: "detached" });
    };
    if (checked) {
      if (line) {
        stage =
          "line: reorder private known cards and draw a known fixture tail";
        assert(!before.includes("reverse"));
        assert.deepEqual(read().internal.pile.slice(0, 3), [
          "scan",
          "arrange",
          "hazard",
        ]);
        await select(c, 1);
        await pass(d, a, b);
        await c.waitForSelector("#order");
        assert.match((await c.textContent("#known"))!, /看牌、换顺序、炸弹猫/);
        for (const p of [a, b, d])
          assert.equal((await p.textContent("#known"))?.trim(), "");
        assert.equal(await watch.locator("#known,#order").count(), 0);
        await c.fill("#order", "2,1,3");
        await c.click("#arrange");
        await debt(c, 1);
        assert.deepEqual(read().internal.pile.slice(0, 3), [
          "arrange",
          "scan",
          "hazard",
        ]);
        assert.equal(read().internal.pile.at(-1), "plain");
        await select(c, 1);
        await pass(d, a, b);
        await debt(d, 1);
        assert.equal(read().privateZones[2].cards.at(-1), "plain");
        assert.equal(read().internal.pile[0], "arrange");
        await reconnectNext();
        stage =
          "line: cancel once, legal wildcard and rejected wildcard action pair";
        await select(d, 1);
        await b.click("#block");
        await c.waitForSelector("#pass");
        assert.match((await c.textContent("#responding"))!, /已被否决/);
        await pass(c, d, a);
        await debt(d, 1);
        assert.equal((await d.textContent("#known"))?.trim(), "");
        await d.locator('[data-card="1"]').click();
        await d.locator('[data-card="3"]').click();
        assert.equal(await d.locator("#combo,#play").count(), 0);
        await d.locator('[data-card="1"]').click();
        await d.locator('[data-card="2"]').click();
        await d.waitForSelector("#combo");
        await d.selectOption("#target", "1");
        await capture(d, label + "-wild-combo");
        await d.click("#combo");
        await pass(a, b, c);
        await debt(d, 1);
        assert.equal(read().privateZones[1].cards.includes("recover"), false);
        assert(
          read().internal.out.includes("wild") &&
            read().internal.out.includes("cat1"),
        );
        assert.deepEqual(inventory(read()), before);
        stage = "line: full finish and rematch";
        await d.click("#draw");
        await debt(a, 1);
        await a.click("#draw");
        await debt(b, 1);
        for (const p of [b, c, d]) {
          await p.click("#draw");
          if (p !== b) {
            await p.waitForSelector("#forfeit");
            await p.click("#forfeit");
          }
        }
      } else {
        stage = "mixed combo and single counter";
        await a.locator('[data-card="0"]').click();
        await a.waitForSelector("#draw");
        assert.equal(await a.locator("#play").count(), 0);
        await a.locator('[data-card="1"]').click();
        assert.equal(await a.locator("#combo,#play").count(), 0);
        await a.locator('[data-card="0"]').click();
        await a.waitForSelector("#play");
        await a.selectOption("#target", "3");
        await a.click("#play");
        await b.click("#block");
        await c.waitForSelector("#pass");
        assert.match((await c.textContent("#responding"))!, /已被否决/);
        await pass(c, d, a);
        await debt(a, 1);
        assert.deepEqual(inventory(read()), before);
        stage = "full finish and rematch";
        await a.click("#draw");
        await reconnectNext();
        for (const p of [d, c, b]) {
          await p.click("#draw");
          if (p !== b) {
            await p.waitForSelector("#forfeit");
            await p.click("#forfeit");
          }
          // B spent their only protection earlier. Their final risk removes
          // the seat immediately; there is no stale/empty protection dialog.
        }
      }
      for (const p of [...players, watch]) {
        await p.waitForSelector("#result");
        assert.match((await p.textContent("#result"))!, /胜者：测试员1/);
      }
      assert.deepEqual(read().internal.removed, line ? [1, 2, 3] : [3, 2, 1]);
      assert.deepEqual(inventory(read()), before);
      await capture(a, label + "-result");
      if (party) await a.click("#again");
      else await a.click("#rematch");
      await a.waitForSelector("#start");
      assert.equal(await a.locator("#edition option").count(), 1);
      assert.match((await a.textContent("#checkSizes"))!, stockText);
      const newCode = (await a.textContent("#tableCode"))!;
      assert.equal(newCode !== code, party);
      await a.click("#start");
      await Promise.all(
        players.map(async (p) => {
          await p.waitForSelector(".cards");
          assert.equal(await p.locator("[data-card]").count(), 5);
        }),
      );
      const nextSave = JSON.parse(
        readFileSync(join(root, newCode + ".json"), "utf8"),
      ) as Save;
      assert(nextSave.internal.deckCheckKey);
      assert.deepEqual(inventory(nextSave), before);
      assert.deepEqual(nextSave.internal.out, []);
      await capture(a, label + "-again");
    }
    if (checked && party) {
      // A standalone spectator of a completed child does not follow the
      // parent into a new room. Closure notice is the correct outcome.
      await watch.waitForFunction(
        () =>
          !document.getElementById("tableCode") &&
          document.getElementById("error")?.textContent ===
            "原座位或子房已关闭",
      );
    }
    for (const p of pages) {
      const expected =
        checked && party && p === watch ? "原座位或子房已关闭" : "";
      assert.equal((await p.textContent("#error"))?.trim(), expected);
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
    assert.equal(
      await watch.locator(".cards,#known,#draw,#pass,#protect").count(),
      0,
    );
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify({
        room,
        edition,
        players: 4,
        status: "PASS",
        restored: true,
        refreshed: true,
        counterCounter: true,
        privateOnly: true,
        spectatorClosedAfterPartyReplay: checked && party,
        stockConserved: true,
        checkedFile: check ?? false,
        stockBand: row?.band,
        verifiedReplacements: line
          ? ["arrange", "wild", "bottom", "targeted3"]
          : undefined,
        fullFinishAndRematch: checked,
        singleCounter: checked,
        turnDebt: [3, 2, 4, 3, 2, 1],
        next: edition === "partyBend" ? 0 : 2,
        errors,
      }),
    );
  } catch (e) {
    console.error(edition, room, stage, errors);
    for (const [i, p] of pages.entries())
      await capture(p, edition + "-" + room + "-failure-" + i).catch(() => {});
    throw e;
  } finally {
    await Promise.allSettled(pages.map((p) => p.context().close()));
    await server.io.close();
    rmSync(root, { recursive: true, force: true });
  }
}
try {
  for (const edition of ["partyCall", "partyBend"] as const)
    for (const party of [false, true]) await scenario(party, edition);
  for (const party of [false, true]) {
    await scenario(party, "partyBend", "legacy-file");
    await scenario(party, "partyBend", "fold");
    await scenario(party, "partyCall", "line");
  }
} finally {
  await browser.close();
}
