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
function position(file: string) {
  const saved: Save = JSON.parse(readFileSync(file, "utf8"));
  assert.equal(saved.internal.edition, "party122Attack");
  assert.equal(saved.turn, 0);
  const hands: Card[][] = [
    [
      "cat1",
      "cat2",
      "mix",
      "advance",
      "pressure",
      "cat1",
      "cat3",
      "bottom",
      "request",
      "pressure",
      "recover",
      "pressure",
    ],
    ["block", "block", "pressure", "advance", "recover", "cat2", "cat3"],
    ["block", "advance", "cat2", "cat5", "recover", "cat4", "cat3"],
  ];
  const out: Card[] = ["scan", "scan"];
  const stock = [
    ...saved.internal.pile,
    ...saved.privateZones.flatMap((h) => h.cards),
  ];
  assert.equal(stock.length, 46);
  assert.equal(saved.internal.out.length, 0);
  for (const card of [...hands.flat(), ...out]) {
    const at = stock.indexOf(card);
    assert(at >= 0, card + " not in original stock");
    stock.splice(at, 1);
  }
  assert.equal(stock.length, 18);
  saved.privateZones.forEach((h, i) => {
    h.cards = hands[i];
  });
  saved.internal.pile = stock.sort();
  saved.internal.out = out;
  writeFileSync(file, JSON.stringify(saved), { mode: 0o600 });
  return saved;
}
async function scenario(party: boolean) {
  const room = party ? "party" : "ordinary";
  const root = mkdtempSync(join(tmpdir(), "legacy-qa-"));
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
    for (let i = 0; i < 3; i++) {
      const p = await open(i);
      await p.fill("#name", "测试员" + (i + 1));
      players.push(p);
    }
    const [a, b, c] = players;
    const key = party ? "#partyState" : "#tableCode";
    await a.click(party ? "#partyCreate" : "#create");
    await a.waitForSelector(key);
    const parent = (await a.textContent(key))!.slice(-4);
    for (const p of [b, c]) {
      await p.fill("#code", parent);
      await p.click(party ? "#partyJoin" : "#join");
      await p.waitForSelector(key);
    }
    if (party) await a.click("#launch");
    const ready = async (p: Page) =>
      p.waitForFunction(() => {
        const li = [...document.querySelectorAll("#table li")];
        return (
          li.length === 3 && li.every((el) => el.textContent?.includes("在线"))
        );
      });
    await Promise.all(players.map(ready));
    const code = (await a.textContent("#tableCode"))!;
    await a.selectOption("#edition", "party122Attack");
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
    const save = position(file);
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
    const picker = "#reclaimChoice,#reclaim";
    const noPicker = async (users = pages) => {
      for (const p of users) assert.equal(await p.locator(picker).count(), 0);
    };
    // Independent socket snapshots of this synthetic table, not just DOM checks.
    async function inspect(
      who: number,
      request?: "early" | "late" | "wrong-turn" | "missing" | "stale",
    ) {
      const client = connect(base, {
        forceNew: true,
        transports: ["websocket"],
        reconnection: false,
      });
      try {
        const joined = await client
          .timeout(5000)
          .emitWithAck("threshold:join", {
            code,
            token: save.seats[who]?.token,
          });
        assert.equal(joined.ok, true);
        const view = joined.snapshot;
        assert.equal(view.me, who);
        assert.equal(view.info.discard, null);
        assert.equal(view.internal, undefined);
        assert.equal(view.privateZones, undefined);
        assert(!JSON.stringify(view.info).includes("reclaimChoices"));
        if (who === -1) assert.equal(view.privateZone, null);
        if (who !== 0 || view.info.prompt !== "reclaim") {
          assert(!JSON.stringify(view).includes("reclaimChoices"));
        } else {
          const choices: Card[] = view.privateZone.reclaimChoices;
          assert.equal(choices.filter((x) => x === "scan").length, 1);
          assert.equal(new Set(choices).size, choices.length);
          assert(!choices.includes("recover"));
        }
        if (request) {
          const old = readFileSync(file, "utf8");
          const r = await client.timeout(5000).emitWithAck("threshold:act", {
            version: view.version - (request === "stale" ? 1 : 0),
            command: {
              type: "ACT",
              input: {
                op: "reclaim",
                requested: request === "missing" ? "recover" : "scan",
              },
            },
          });
          assert.equal(r.ok, false, request);
          assert.equal(
            readFileSync(file, "utf8") === old,
            true,
            "rejection changed the room",
          );
        }
        return view.info.prompt;
      } finally {
        client.close();
      }
    }
    const pick = async (...indices: number[]) => {
      for (const i of indices)
        await a.locator('[data-card="' + i + '"]').click();
    };
    const five = async () => {
      await pick(0, 1, 2, 3, 4);
      assert.equal(await a.isEnabled("#combo"), true);
      assert.equal(await a.locator("#target,#requested").count(), 0);
      await a.click("#combo");
      await b.waitForSelector("#pass");
      await c.waitForSelector("#responding");
      assert.match((await c.textContent("#responding"))!, /五种牌换弃牌/);
      await noPicker();
    };
    stage = "duplicate titles";
    await pick(0, 1, 2, 3, 5);
    assert(await a.isDisabled("#combo"));
    await pick(0, 1, 2, 3, 5);
    stage = "single counter";
    await five();
    assert.equal(await inspect(0, "early"), "response");
    await b.click("#block");
    await c.waitForSelector("#pass");
    assert.match((await c.textContent("#responding"))!, /已被否决/);
    await c.click("#pass");
    await a.waitForSelector("#pass");
    await noPicker();
    await a.click("#pass");
    await a.waitForSelector("#draw");
    await noPicker();
    assert.equal(await a.locator("[data-card]").count(), 7);
    assert.equal(await inspect(0, "late"), null);
    stage = "counter-counter";
    await five();
    await b.click("#block");
    await c.waitForSelector("#pass");
    await capture(c, room + "-blocked");
    await c.click("#block");
    await a.waitForSelector("#pass");
    assert.match((await a.textContent("#responding"))!, /等待响应/);
    await a.click("#pass");
    await b.waitForSelector("#pass");
    await noPicker();
    assert.equal(await inspect(0, "early"), "response");
    await b.click("#pass");
    await a.waitForSelector("#reclaimChoice");
    await noPicker([b, c, watch]);
    stage = "private reclaim";
    for (const [who, request] of [
      [-1, "wrong-turn"],
      [1, "wrong-turn"],
      [2, "wrong-turn"],
      [0, "missing"],
      [0, "stale"],
    ] as const) {
      assert.equal(await inspect(who, request), "reclaim");
    }
    await a.reload();
    await a.waitForSelector("#reclaimChoice");
    await ready(a);
    assert.equal(
      await a.locator('#reclaimChoice option[value="scan"]').count(),
      1,
    );
    assert.equal(
      await a.locator('#reclaimChoice option[value="recover"]').count(),
      0,
    );
    await a.selectOption("#reclaimChoice", "scan");
    await noPicker([b, c, watch]);
    await capture(a, room + "-own");
    await capture(b, room + "-guest");
    await capture(watch, room + "-watch");
    await a.click("#reclaim");
    await a.waitForSelector("#draw");
    await noPicker();
    assert.equal(await a.locator("[data-card]").count(), 3);
    assert.equal(await a.locator("[data-card]").last().textContent(), "预见未来");
    const result: Save = JSON.parse(readFileSync(file, "utf8"));
    assert.deepEqual(result.privateZones[0].cards, [
      "recover",
      "pressure",
      "scan",
    ]);
    assert.equal(result.internal.out.filter((k) => k === "scan").length, 1);
    assert.equal(result.internal.out.length, 14);
    assert.equal(result.internal.pile.length, 18);
    assert.equal(await inspect(0, "late"), null);
    assert.equal(await inspect(-1), null);
    assert.equal(await inspect(1), null);
    stage = "redeemed action and turn-order debt";
    async function use(
      actor: Page,
      label: string,
      responders: Page[],
      next: Page,
      amount: number,
    ) {
      await actor
        .locator(".cards")
        .getByRole("button", { name: label, exact: true })
        .click();
      assert.equal(await actor.locator("#target").count(), 0);
      await actor.click("#play");
      for (const p of responders) await p.click("#pass");
      await next.waitForSelector("#draw");
      const status = await next.textContent("#table");
      assert(status?.includes("剩余 18 张 · 本手起共 " + amount + " 手"));
    }
    await use(a, "预见未来", [b, c], a, 1);
    assert.match((await a.textContent("#known"))!, /仅你可见牌顶：/);
    for (const p of [b, c]) assert.equal(await p.textContent("#known"), "");
    assert.equal(await watch.locator("#known").count(), 0);
    await use(a, "追加回合", [b, c], b, 2);
    await use(b, "跳过", [c, a], b, 1);
    await use(b, "追加回合", [c, a], c, 3);
    await capture(c, room + "-stacked");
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
        players: 3,
        status: "PASS",
        restored: true,
        duplicateRejected: true,
        blocked: true,
        counterCounter: true,
        privateOnly: true,
        refreshed: true,
        stockConserved: true,
        rejections: 9,
        redeemedAction: true,
        turnDebt: [2, 1, 3],
        errors,
      }),
    );
  } catch (e) {
    console.error(room, stage, errors);
    for (const [i, p] of pages.entries())
      await capture(p, room + "-failure-" + i).catch(() => {});
    throw e;
  } finally {
    await Promise.allSettled(pages.map((p) => p.context().close()));
    await server.io.close();
    rmSync(root, { recursive: true, force: true });
  }
}
try {
  for (const party of [false, true]) await scenario(party);
} finally {
  await browser.close();
}
