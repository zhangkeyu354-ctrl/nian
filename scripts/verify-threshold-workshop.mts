// Loopback only. No browser route accepts a configuration or a preset.
// Exercise the original local studio catalogue with synthetic seats only.
import assert from "node:assert/strict";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  rmdirSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { chromium, type Page } from "playwright";
import { io as connect } from "socket.io-client";
import { startThresholdPreview } from "../apps/server/src/threshold-preview.ts";
import { studio as demo } from "./private-studio.mts";
const out = process.env.EVIDENCE;
if (out) mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.PW_CHROME,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
async function exercise(party: boolean) {
  const root = mkdtempSync(join(tmpdir(), "local-workshop-"));
  const label = party ? "party" : "ordinary";
  const widths = party
    ? [
        [1366, 768],
        [844, 390],
      ]
    : [
        [360, 640],
        [390, 844],
      ];
  const pages: Page[] = [];
  const errors: string[] = [];
  let server = startThresholdPreview(root, demo),
    base = "",
    code = "",
    stage = "start",
    rejections = 0,
    restarts = 0;
  const path = () => join(root, code + ".json");
  const load = () => JSON.parse(readFileSync(path(), "utf8"));
  const launch = async () => {
    await new Promise<void>((resolve) =>
      server.http.listen(0, "127.0.0.1", resolve),
    );
    const addr = server.http.address();
    assert(addr && typeof addr !== "string");
    base = "http://127.0.0.1:" + addr.port;
  };
  const shot = async (p: Page, suffix: string) => {
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    if (out)
      await p.screenshot({
        path: join(out, label + "-" + suffix + ".png"),
        fullPage: true,
      });
  };
  const ready = async (p: Page) => {
    await p.waitForFunction(() => {
      const rows = [...document.querySelectorAll("#table li")];
      return (
        rows.length === 2 &&
        rows.every((li) => li.textContent?.includes("在线"))
      );
    });
  };
  const sync = async () => {
    await Promise.all(pages.map(ready));
    code = (await pages[0].textContent("#tableCode"))!;
    assert.equal(code, await pages[1].textContent("#tableCode"));
  };
  // Redistribute the existing stock only in stopped, synthetic places. The
  // short game has an excluded pile; its size is unchanged and never holds risk.
  const arrange = (kind: "opening" | "exercise" | "repeat") => {
    const snap = load();
    const d = snap.internal;
    const contents = () =>
      [
        ...d.pile,
        ...d.sidelined,
        ...snap.privateZones.flatMap((p: { cards: string[] }) => p.cards),
      ].sort();
    const all = contents(),
      pool = all.slice();
    const take = (key: string) => {
      const i = pool.indexOf(key);
      assert(i >= 0, "invalid stock: " + key);
      return pool.splice(i, 1)[0];
    };
    assert.equal(snap.turn, kind === "opening" ? 0 : 1);
    snap.privateZones[0].cards = ["recover", "mix", "request", "scan"].map(
      take,
    );
    snap.privateZones[1].cards = ["recover", "plain", "plain", "plain"].map(
      take,
    );
    const risk = take("hazard");
    const head =
      kind === "opening"
        ? [risk]
        : kind === "repeat"
          ? ["plain", "scan", "plain"].map(take)
          : ["plain", "mix"].map(take);
    const tail = kind === "opening" ? [] : [risk];
    d.sidelined = pool.splice(0, d.sidelined.length);
    const size = d.pile.length;
    d.pile = [...head, ...pool, ...tail];
    assert.equal(d.pile.length, size);
    assert.deepEqual(contents(), all);
    writeFileSync(path(), JSON.stringify(snap), { mode: 0o600 });
  };
  const restart = async (kind?: "opening" | "exercise" | "repeat") => {
    await Promise.all(
      pages.map((p) =>
        p.waitForFunction(
          "socket.connected && socket.io.engine.transport.name === 'websocket'",
        ),
      ),
    );
    const paths = pages.map((p) => new URL(p.url()).search);
    const sessions = await Promise.all(
      pages.map((p) => p.evaluate(() => sessionStorage.getItem("threshold"))),
    );
    await Promise.all(pages.map((p) => p.goto("about:blank")));
    await server.io.close();
    if (kind) arrange(kind);
    const saved = load();
    server = startThresholdPreview(root, demo);
    await launch();
    for (const [i, p] of pages.entries()) {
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
      await p.goto(base + "/" + paths[i]);
      await p.waitForSelector("#tableCode");
    }
    await sync();
    assert.deepEqual(load(), saved);
    restarts++;
  };
  async function inspect(i: number, command?: object, shift = 0) {
    const saved = load();
    const socket = connect(base, {
      transports: ["websocket"],
      reconnection: false,
      forceNew: true,
    });
    try {
      const r = await socket
        .timeout(3500)
        .emitWithAck("threshold:join", { code, token: saved.seats[i]?.token });
      assert(r.ok);
      assert.equal(r.snapshot.me, i);
      const v = r.snapshot;
      assert(
        !/"(doors|history|live|revision|privateZones|token|internal|archive|pile|used|sidelined)":/.test(
          JSON.stringify(v),
        ),
      );
      if (i !== v.supplement?.waiting) assert(!v.supplement?.own);
      if (i !== saved.turn) {
        assert(!v.supplement?.reprints);
        assert(!v.supplement?.needsStamp);
      }
      if (i < 0) {
        assert.equal(v.privateZone, null);
        assert.equal(v.firstWin, undefined);
        assert.equal(v.supplement?.bottom, undefined);
        assert.equal(v.supplement?.ticket, undefined);
      }
      if (command) {
        const reply = await socket.timeout(3500).emitWithAck("threshold:act", {
          version: saved.version + shift,
          command,
        });
        assert.equal(reply.ok, false);
        assert.deepEqual(load(), saved);
        rejections++;
      }
      return v;
    } finally {
      socket.close();
    }
  }
  const extra = (input: unknown) => ({ type: "SUPPLEMENT", input });
  try {
    await launch();
    for (const [i, [width, height]] of widths.entries()) {
      const p = await browser.newPage({
        viewport: { width, height },
        isMobile: width < 1000,
        hasTouch: width < 1000,
      });
      pages.push(p);
      p.setDefaultTimeout(8000);
      p.on("console", (m) => {
        if (m.type() === "error") errors.push(m.text());
      });
      p.on("pageerror", (e) => errors.push(e.message));
      p.on("response", (r) => {
        if (r.status() >= 400)
          errors.push(String(r.status()) + " " + new URL(r.url()).pathname);
      });
      await p.goto(base);
      await p.fill("#name", i === 0 ? "松" : "竹");
    }
    const [host, owner] = pages;
    const labelId = party ? "#partyState" : "#tableCode";
    await host.click(party ? "#partyCreate" : "#create");
    await host.waitForSelector(labelId);
    const parent = (await host.textContent(labelId))!.slice(-4);
    await owner.fill("#code", parent);
    await owner.click(party ? "#partyJoin" : "#join");
    await owner.waitForSelector(labelId);
    if (party) await host.click("#launch");
    await sync();
    const start = async (starter: number) => {
      await host.selectOption("#edition", "journal");
      await host.selectOption("#starter", String(starter));
      await host.click("#start");
      await Promise.all(pages.map((p) => p.waitForSelector(".cards")));
    };
    const again = async () => {
      const prior = code;
      await host.click(party ? "#again" : "#rematch");
      await host.waitForSelector("#start");
      await sync();
      assert.equal(code === prior, !party);
    };
    stage = "consent";
    await start(0);
    await restart("opening");
    await inspect(0, extra({ redeem: 0 }));
    await host.click("#draw");
    await host.click("#forfeit");
    await owner.waitForSelector("#recordWin");
    assert.equal(await host.locator("#recordWin").count(), 0);
    await inspect(0, { type: "SAVE_FIRST_WIN" });
    await owner.click("#recordWin");
    await host.waitForFunction(() =>
      document.querySelector("#journalStatus")?.textContent?.includes("已登记"),
    );
    await again();
    await start(1);
    await restart("exercise");
    stage = "owner access";
    await owner.waitForSelector("#workRedeem");
    assert.equal(await host.locator("#workRedeem").count(), 0);
    await inspect(0, extra({ redeem: 1 }));
    await inspect(1, extra({ redeem: 0 }));
    await inspect(1, extra({ redeem: 1, owner: 0 }));
    await inspect(1, extra({ tail: true }));
    const reveal = async () => {
      const before = load();
      await owner.click("#workRedeem");
      await owner.waitForSelector("#workInspect");
      const paid = load();
      assert.equal(
        paid.privateZones[1].cards.length,
        before.privateZones[1].cards.length - 1,
      );
      assert.equal(paid.internal.out.at(-1), "plain");
      assert.equal(paid.version, before.version + 1);
      await owner.click("#workInspect");
      await owner.waitForSelector("#workChoice");
      await host.waitForSelector("#workWaiting");
      assert.equal(await owner.locator("#draw").count(), 0);
      assert.equal(await host.locator("#workChoice").count(), 0);
    };
    const confirm = async (completed: number) => {
      await owner.click("#workConfirm");
      await Promise.all(
        pages.map((p) =>
          p.waitForFunction(
            (n) =>
              document
                .querySelector("#workProgress")
                ?.textContent?.includes(n + " 处"),
            completed,
          ),
        ),
      );
    };
    await reveal();
    const pending = load();
    for (const i of [0, -1]) {
      const v = await inspect(i, extra({ choice: 0, to: 0 }));
      assert(!/靛蓝|陶土|琥珀/.test(JSON.stringify(v)));
    }
    await inspect(1, { type: "ACT", input: { op: "draw" } });
    await inspect(1, extra({ choice: 0, to: 0 }), -1);
    await inspect(1, extra({ slot: 0 }));
    await inspect(1, extra({ choice: 0, to: 2 }));
    await inspect(1, extra({ choice: 0, to: 1, more: true }));
    assert.deepEqual(load(), pending);
    stage = "private restart";
    await shot(owner, "private");
    await shot(host, "waiting");
    await owner.reload();
    await sync();
    await restart();
    await owner.waitForSelector("#workConfirm");
    assert.equal(await owner.locator("#workChoice option").count(), 3);
    assert.equal((await host.textContent("#table"))!.includes("琥珀"), false);
    stage = "failed save";
    const backup = load();
    mkdirSync(path() + ".tmp");
    await owner.click("#workConfirm");
    await owner.waitForFunction(() =>
      document.querySelector("#error")?.textContent?.includes("未能保存"),
    );
    assert.deepEqual(load(), backup);
    rmdirSync(path() + ".tmp");
    await confirm(1);
    await owner.click("#workPeek");
    await owner.waitForSelector("#workBottom");
    assert((await owner.textContent("#workBottom"))!.includes("炸弹猫"));
    assert.equal(await host.locator("#workPeek").count(), 0);
    assert.equal((await inspect(-1)).supplement.badges[0].id, "靛蓝");
    await inspect(1, extra({ choice: 0, to: 1 }), -1);
    assert.equal(await owner.locator("#workChoice").count(), 0);
    stage = "move or orbit";
    await reveal();
    await owner.selectOption("#workChoice", party ? "1" : "0");
    if (party) await owner.selectOption("#workDirection", "-1");
    else await owner.selectOption("#workTarget", "0");
    await confirm(2);
    await host.waitForSelector("#workPeek");
    assert.equal(await owner.locator("#workPeek").count(), 0);
    const stolen = await inspect(1);
    assert.equal(stolen.supplement.bottom, undefined);
    const vested = await inspect(0);
    assert.equal(vested.supplement.bottom, "hazard");
    stage = "tail access";
    await reveal();
    await confirm(3);
    await owner.waitForSelector("#workDrawTail");
    await owner.click("#draw");
    await host.click("#draw");
    stage = "allocation";
    await reveal();
    await owner.selectOption("#workBadge0", "归帆");
    await owner.selectOption("#workSeat0", "1");
    assert.equal(await owner.locator("#workSeat1").inputValue(), "0");
    assert.equal(await owner.locator("#workBadge1").inputValue(), "靛蓝");
    await shot(owner, "allocation");
    await inspect(
      1,
      extra({ choice: 0, badges: ["归帆", "归帆"], seats: [0, 1] }),
    );
    await inspect(
      1,
      extra({ choice: 0, badges: ["靛蓝", "归帆"], seats: [0, 0] }),
    );
    // An observer joining or leaving causes same-version broadcasts. Never
    // replace a draft with the first default choice immediately before commit.
    assert.equal(await owner.locator("#workBadge0").inputValue(), "归帆");
    assert.equal(await owner.locator("#workSeat0").inputValue(), "1");
    await confirm(4);
    assert.equal(await owner.locator("#workRedeem").count(), 0);
    await inspect(1, extra({ redeem: 0 }));
    await shot(owner, "active");
    stage = "finish and carry";
    await owner.click("#workDrawTail");
    await owner.waitForSelector("#forfeit");
    await inspect(1, extra({ tail: true }));
    await owner.click("#forfeit");
    await host.waitForSelector("#result");
    const end = load();
    assert.equal(end.ranking[0], 0);
    assert.deepEqual(end.supplement.archive.history, [0, 1, 2, 3]);
    assert.equal(end.supplement.round, undefined);
    assert.equal(await host.locator("#recordWin").count(), 0);
    await again();
    await restart();
    await start(1);
    await restart("repeat");
    for (const p of pages) {
      await p.waitForSelector("#workProgress");
      assert((await p.textContent("#workProgress"))!.includes("4 处"));
      assert.equal(
        await p
          .locator("#workPeek,#workRedeem,#workDrawTail,#workChoice")
          .count(),
        0,
      );
    }
    const fresh = load().supplement.round;
    assert.deepEqual(fresh.badges, []);
    assert.equal(fresh.prompt, null);
    assert.deepEqual(fresh.used, []);
    assert.deepEqual(fresh.collection.history, [0, 1, 2, 3]);
    await shot(host, "carried");
    stage = "revisit only archived works";
    await owner.waitForSelector("#workRevisit");
    const oldTitles = await owner
      .locator("#workOldItem option")
      .allTextContents();
    assert(oldTitles.some((t) => t.startsWith("琥珀")));
    assert(!oldTitles.some((t) => /陶土|联展|风车/.test(t)));
    for (const id of ["陶土", "联展", "风车"])
      await inspect(1, extra({ revisit: { id, index: 1, to: 0 } }));
    assert(!JSON.stringify(await inspect(-1)).includes("琥珀"));
    await inspect(0, extra({ revisit: { id: "琥珀", index: 1, to: 0 } }));
    const renew = async (title: string) => {
      const titles = await owner
        .locator("#workOldItem option")
        .allTextContents();
      const selection = titles.findIndex((t) => t.startsWith(title));
      assert(selection >= 0, title);
      const before = load();
      await owner.selectOption("#workOldItem", String(selection));
      await owner.selectOption("#workOldSeat", "0");
      await owner.click("#workRevisit");
      await owner.waitForFunction(
        (title) =>
          document
            .querySelector("#workshop .row")
            ?.textContent?.includes(title),
        title,
      );
      const after = load();
      assert.equal(after.version, before.version + 1);
      assert.equal(
        after.privateZones[1].cards.length,
        before.privateZones[1].cards.length - 1,
      );
      assert.equal(after.internal.out.at(-1), "plain");
      assert.equal(after.turn, 1);
    };
    await renew("琥珀");
    stage = "non-current seat trims, restart, concurrency";
    await host.waitForSelector("#workTrimDone");
    await owner.waitForSelector("#workWaiting");
    assert.equal(
      await owner.locator("#draw,#workTrimDone,#workRevisit").count(),
      0,
    );
    assert.equal(await host.locator("#workTrimPrompt").count(), 1);
    await restart();
    await host.waitForSelector("#workTrimDone");
    await host.check("#workTrim2");
    assert(await host.isDisabled("#workTrimDone"));
    await host.check("#workTrim3");
    assert(await host.isDisabled("#workTrim1"));
    await inspect(1, extra({ trim: [1, 2] }));
    await inspect(1, { type: "ACT", input: { op: "draw" } });
    await inspect(0, extra({ trim: [1, 1] }));
    await inspect(0, extra({ trim: [1] }));
    await inspect(0, extra({ trim: [0, 9] }));
    await inspect(-1, extra({ trim: [2, 3] }));
    assert(await host.isChecked("#workTrim2"));
    assert(await host.isChecked("#workTrim3"));
    assert(
      await host
        .locator(".workTrimPick")
        .evaluateAll(
          (rows) =>
            rows.length === 4 &&
            rows.every(
              (el) =>
                el.getBoundingClientRect().height >= 44 &&
                el.getBoundingClientRect().height < 52,
            ),
        ),
    );
    await shot(host, "trim");
    await host.click("#workTrimDone");
    await owner.waitForSelector("#workRevisit");
    assert.deepEqual(load().privateZones[0].cards, ["recover", "mix"]);
    await inspect(0, extra({ trim: [2, 3] }), -1);
    await inspect(1, extra({ revisit: { id: "琥珀", index: 1, to: 0 } }));
    stage = "per-hand participation";
    await renew("竹纸");
    await renew("归帆");
    await owner.click("#draw");
    await host.waitForSelector("#workStamp");
    assert(await host.isDisabled("#draw"));
    assert.equal(await host.locator("#workDrawTail").count(), 0);
    await inspect(0, { type: "ACT", input: { op: "draw" } });
    await inspect(0, extra({ tail: true }));
    await inspect(0, extra({ stamp: 5 }));
    await inspect(1, extra({ stamp: 1 }));
    await host.selectOption("#workStampCard", "1");
    await shot(host, "stamp");
    await host.click("#workStamp");
    await host.waitForSelector("#workDrawTail");
    assert(await host.isEnabled("#draw"));
    await inspect(0, extra({ stamp: 0 }));
    await host.click("#draw");
    await owner.waitForSelector("#draw");
    assert.deepEqual(load().privateZones[0].cards, ["recover", "scan"]);
    await owner.click("#draw");
    await host.waitForSelector("#workStamp");
    await host.locator('[data-card="1"]').click();
    await host.click("#play");
    await owner.click("#pass");
    await host.waitForSelector("#workDrawTail");
    assert.equal(await host.locator("#workStamp").count(), 0);
    await host.click("#workDrawTail");
    await host.waitForSelector("#forfeit");
    await host.click("#forfeit");
    await owner.waitForSelector("#result");
    const final = load();
    assert.equal(final.ranking[0], 1);
    assert.deepEqual(final.supplement.archive.history, [0, 1, 2, 3]);
    assert.deepEqual(Object.keys(final.supplement).sort(), [
      "archive",
      "revision",
    ]);
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify({
        label,
        viewports: widths,
        restarts,
        firstWin: true,
        privateReveal: true,
        denied: rejections,
        rollback: true,
        action: party ? "orbit" : "move",
        allocation: true,
        privateTransfer: true,
        tailRisk: true,
        carry: true,
        archivedBadge: true,
        outOfTurnTrim: true,
        handCost: "discard + play",
        protectedDraw: "head + tail",
        errors: errors.length,
        status: "PASS",
      }),
    );
  } catch (e) {
    console.error(label, stage, errors);
    for (const [i, p] of pages.entries())
      await shot(p, "failure-" + i).catch(() => {});
    throw e;
  } finally {
    await Promise.allSettled(pages.map((p) => p.context().close()));
    await server.io.close();
    rmSync(root, { recursive: true, force: true });
  }
}
try {
  await exercise(false);
  await exercise(true);
  console.log("PASS local workshop on journal; Chromium " + browser.version());
} finally {
  await browser.close();
}
