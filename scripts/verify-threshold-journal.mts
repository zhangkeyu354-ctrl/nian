// Only throwaway loopback rooms. No hand, session secret or serialized socket
// response is logged. Use EVIDENCE for local reports and PW_CHROME for Chromium.
import { strict as a } from "node:assert";
import {
  mkdtempSync,
  rmSync,
  readFileSync,
  mkdirSync,
  appendFileSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { chromium, type Page } from "playwright";
import { io as connect } from "socket.io-client";
import { startThresholdPreview } from "../apps/server/src/threshold-preview.ts";
const out = process.env.EVIDENCE;
if (out) mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.PW_CHROME,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const screenshot = async (p: Page, key: string) => {
  if (out)
    await p.screenshot({ path: join(out, key + ".png"), fullPage: true });
};
const report = (row: Record<string, unknown>) => {
  const line = JSON.stringify(row);
  if (out) appendFileSync(join(out, "matrix.jsonl"), line + "\n");
  console.log(line);
};
async function run(n: number, party: boolean, save: boolean) {
  const dir = mkdtempSync(join(tmpdir(), "book-qa-"));
  let server = startThresholdPreview(dir);
  async function launch() {
    await new Promise<void>((r) => server.http.listen(0, "127.0.0.1", r));
    const addr = server.http.address();
    a(addr && typeof addr !== "string");
    return "http://127.0.0.1:" + addr.port;
  }
  let base = await launch();
  const pages: Page[] = [],
    errors: string[] = [];
  const key = [party ? "party" : "ordinary", n, save ? "record" : "skip"].join(
    "-",
  );
  let stage = "setup";
  const size = [
    [390, 844],
    [1366, 768],
    [360, 640],
    [844, 390],
  ];
  const ready = async (p: Page) =>
    p.waitForFunction((n) => {
      const rows = [...document.querySelectorAll("#table li")];
      return (
        rows.length === n &&
        rows.every((el) => el.textContent?.includes("在线"))
      );
    }, n);
  const upgraded = async (p: Page) =>
    p.waitForFunction(
      "socket.connected && socket.io.engine.transport.name === 'websocket'",
    );
  async function restart() {
    stage = "shutdown";
    await Promise.all(pages.map(upgraded));
    const paths = pages.map((p) => new URL(p.url()).search);
    const sessions = await Promise.all(
      pages.map((p) => p.evaluate(() => sessionStorage.getItem("threshold"))),
    );
    await Promise.all(pages.map((p) => p.goto("about:blank")));
    await server.io.close();
    stage = "restore";
    server = startThresholdPreview(dir);
    base = await launch();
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
    await Promise.all(pages.map(ready));
  }
  try {
    for (let i = 0; i < n; i++) {
      const [width, height] = size[i % size.length];
      const p = await browser.newPage({
        viewport: { width, height },
        isMobile: width < 1000,
        hasTouch: width < 1000,
      });
      pages.push(p);
      p.setDefaultTimeout(11000);
      p.on("console", (m) => {
        if (m.type() === "error") errors.push(m.text());
      });
      p.on("pageerror", (e) => errors.push(e.message));
      p.on("response", (r) => {
        if (r.status() >= 400)
          errors.push(r.status() + " " + new URL(r.url()).pathname);
      });
      await p.goto(base);
      await p.fill("#name", "座" + i);
    }
    const host = pages[0],
      guest = pages[1];
    const label = party ? "#partyState" : "#tableCode";
    await host.click(party ? "#partyCreate" : "#create");
    // The party label already exists, hidden and empty, before the server ack.
    await host.waitForSelector(label);
    const parent = (await host.textContent(label))!.slice(-4);
    for (const p of pages.slice(1)) {
      await p.fill("#code", parent);
      await p.click(party ? "#partyJoin" : "#join");
      await p.waitForSelector(label);
    }
    if (party) await host.click("#launch");
    await Promise.all(pages.map(ready));
    const code = (await host.textContent("#tableCode"))!;
    async function inspectSeats(target: string) {
      for (const [i, p] of pages.entries()) {
        a.equal(await p.textContent("#tableCode"), target);
        a.match(
          (await p.locator("#table li").nth(i).textContent())!,
          new RegExp("座" + i + "（你）"),
        );
        if (party)
          a.equal((await p.textContent("#partyState"))!.slice(-4), parent);
        a.equal((await p.textContent("#error"))?.trim(), "");
        a(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
      }
    }
    async function deal() {
      await host.selectOption("#edition", "journal");
      a.equal(await host.locator("#short,#dualRisk,#crossId").count(), 0);
      a.equal(
        (await host.textContent("#kitHint"))!.includes("双人自动缩短"),
        n === 2,
      );
      for (const p of pages.slice(1))
        a.equal(await p.locator("#start,#edition,#starter").count(), 0);
      await host.click("#start");
      await Promise.all(pages.map((p) => p.waitForSelector(".cards")));
      for (const p of pages) {
        a.equal(await p.locator("[data-card]").count(), 4);
        a(
          (await p.textContent("#table"))!.includes(
            "剩余 " + [25, 35, 32, 29][n - 2] + " 张",
          ),
        );
        a.equal((await p.textContent(".badge"))!.includes("短局"), n === 2);
        a.equal(await p.locator("#baton,#relay,#recordWin").count(), 0);
      }
    }
    const snap = () =>
      JSON.parse(readFileSync(join(dir, code + ".json"), "utf8"));
    let rejections = 0;
    async function probe(i: number, command?: unknown, delta = 0) {
      const data = snap();
      const socket = connect(base, {
        forceNew: true,
        transports: ["websocket"],
        reconnection: false,
      });
      try {
        const { ok, snapshot: v } = await socket
          .timeout(5000)
          .emitWithAck("threshold:join", { code, token: data.seats[i]?.token });
        a(ok);
        a.equal(v.me, i);
        a.equal(v.version, data.version);
        a(
          !/"(privateZones|token|internal|sidelined|pile|checkpoint|indices)":/.test(
            JSON.stringify(v),
          ),
        );
        if (i === -1) {
          a.equal(v.privateZone, null);
          a.equal(v.firstWin, undefined);
        }
        if (command) {
          const reply = await socket
            .timeout(5000)
            .emitWithAck("threshold:act", {
              version: data.version + delta,
              command,
            });
          a.equal(reply.ok, false);
          a.equal(snap().version, data.version);
          rejections++;
        }
      } finally {
        socket.close();
      }
    }
    const record = { type: "SAVE_FIRST_WIN" };
    stage = "setup checks";
    await probe(1, { type: "START", options: { edition: "journal" } });
    await probe(0, {
      type: "START",
      options: { edition: "journal", firstWin: "saved", unlocked: 7 },
    });
    await deal();
    await probe(0, record);
    await probe(-1, record);
    a.equal(snap().firstWin, undefined);
    stage = "reload players";
    for (const p of [host, guest]) {
      const before = await p.textContent(".cards");
      await p.reload();
      await p.waitForSelector(".cards");
      a.equal(await p.textContent(".cards"), before);
    }
    await Promise.all(pages.map(ready));
    await inspectSeats(code);
    stage = "play";
    let steps = 0,
      idle = 0;
    while (steps < 160) {
      const ids = await Promise.all(
        pages.map((p) =>
          p.evaluate(
            () => document.querySelector("#draw,#protect,#insert,#result")?.id,
          ),
        ),
      );
      if (ids.includes("result")) break;
      const i = ids.findIndex(Boolean);
      if (i < 0 || ids.filter(Boolean).length !== 1) {
        a(++idle < 140);
        await host.waitForTimeout(35);
        continue;
      }
      const p = pages[i];
      idle = 0;
      if (ids[i] === "insert") await p.selectOption("#depth", "0");
      const el = await p.$("#" + ids[i]);
      if (!el) continue;
      await el.click();
      await p.waitForFunction((el) => !el.isConnected, el);
      steps++;
    }
    stage = "eligibility";
    await Promise.all(pages.map((p) => p.waitForSelector("#result")));
    const winner = snap().ranking[0];
    a.equal(snap().firstWin, "offered");
    for (const [i, p] of pages.entries()) {
      a.equal(await p.textContent("#result"), "胜者：座" + winner);
      a.equal(await p.locator("#recordWin").count(), i === winner ? 1 : 0);
    }
    await probe(-1, record);
    await probe((winner + 1) % n, record);
    await probe(winner, { ...record, firstWin: "saved" });
    await probe(winner, record, -1);
    if (n === 2 || n === 5) await screenshot(pages[winner], key + "-award");
    if (n === 2) {
      await restart();
      await inspectSeats(code);
      await pages[winner].waitForSelector("#recordWin");
    }
    if (save) {
      stage = "confirm";
      const before = snap().version;
      await pages[winner].click("#recordWin");
      await Promise.all(
        pages.map((p) =>
          p.waitForFunction(() =>
            document
              .querySelector("#journalStatus")
              ?.textContent?.includes("已登记"),
          ),
        ),
      );
      a.equal(snap().version, before + 1);
      a.equal(snap().firstWin, "saved");
      await probe(winner, record);
      await probe(winner, { type: "RESET", firstWin: "offered" });
      await probe(-1);
      await pages[winner].reload();
      await ready(pages[winner]);
      a.equal(await pages[winner].locator("#recordWin").count(), 0);
      if (n === 2) {
        await restart();
        await inspectSeats(code);
      }
    }
    stage = "original seats";
    await host.click(party ? "#again" : "#rematch");
    await host.waitForSelector("#start");
    await Promise.all(pages.map(ready));
    const next = (await host.textContent("#tableCode"))!;
    a.equal(next === code, !party);
    await inspectSeats(next);
    if (n === 2) {
      await restart();
      await inspectSeats(next);
    }
    stage = "next deal";
    await host.selectOption("#edition", "journal");
    const expected = save ? "已登记" : "已关闭";
    a((await host.textContent("#journalStatus"))!.includes(expected));
    await deal();
    for (const p of pages)
      a((await p.textContent("#journalStatus"))!.includes(expected));
    a.equal(
      JSON.parse(readFileSync(join(dir, next + ".json"), "utf8")).firstWin,
      save ? "saved" : "expired",
    );
    if (n === 2 || n === 5) await screenshot(host, key + "-continued");
    a.deepEqual(errors, []);
    report({
      key,
      n,
      party,
      save,
      steps,
      rejections,
      restores: n === 2 ? (save ? 3 : 2) : 0,
      status: "PASS",
      settled: n,
      reseated: n,
      errors,
    });
  } catch (error) {
    console.error({ key, stage, errors });
    for (const [i, p] of pages.entries())
      await screenshot(p, key + "-error-" + i).catch(() => {});
    throw error;
  } finally {
    await Promise.allSettled(pages.map((p) => p.context().close()));
    await server.io.close();
    rmSync(dir, { recursive: true, force: true });
  }
}
try {
  for (const n of [2, 3, 4, 5])
    for (const party of [false, true]) {
      await run(n, party, true);
      if (n === 2) await run(n, party, false);
    }
  console.log(
    "PASS 8 first-win confirmations and 2 unclaimed rematches; Chromium " +
      browser.version(),
  );
} finally {
  await browser.close();
}
