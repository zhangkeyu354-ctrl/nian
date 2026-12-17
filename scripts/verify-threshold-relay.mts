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
import { startLocalResponse } from "./private-response.mts";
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
type Case = "sample" | "circle" | "reverse" | "seal";
function position(file: string, kind: Case, edition: string) {
  const s: Save = JSON.parse(readFileSync(file, "utf8"));
  assert.equal(s.internal.edition, edition);
  const hands: Card[][] =
    kind === "seal"
      ? [
          ["recover", "block", "plain", "mix"],
          ["recover", "plain", "block", "advance"],
          ["recover", "pressure", "scan", "plain"],
        ]
      : kind === "sample"
        ? [
            ["recover", "sample", "toll", "block"],
            ["recover", "splinter", "pressure", "scan"],
            ["recover", "now3", "advance", "plain"],
          ]
        : kind === "circle"
          ? [
              ["recover", "round", "backdraft", "plain"],
              ["recover", "block", "advance", "scan"],
              ["recover", "plain", "plain", "plain"],
            ]
          : [
              ["recover", "backdraft", "plain", "mix"],
              ["recover", "pressure", "advance", "scan"],
              ["recover", "plain", "mix", "block"],
            ];
  const top: Card[] = ["hazard", "hazard", "scan"];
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
    assert.equal(h.length, 4);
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
  const trial = kind === "seal";
  const edition = trial ? "fixture" : "relay";
  const serverFor = trial ? startLocalResponse : startThresholdPreview;
  const n = 3;
  const root = mkdtempSync(join(tmpdir(), "relay-qa-"));
  let server = serverFor(root);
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
    const [a, b, c] = players;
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
    if (trial) {
      assert.equal(await a.locator("#edition option").count(), 1);
      await a.waitForSelector("#sealGuide");
      await a.selectOption("#starter", "2");
    } else {
      assert.equal(
        await a.locator('#edition option[value="fixture"]').count(),
        0,
      );
    }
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
    server = serverFor(root);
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
    const pass = async (...people: Page[]) => {
      for (const user of people) await user.click("#pass");
    };
    const place = async (p: Page, depth: number) => {
      await p.selectOption("#depth", String(depth));
      const el = await p.waitForSelector("#insert");
      await el.click();
      await p.waitForFunction((el) => !el.isConnected, el);
    };
    const pick = async (p: Page, i: number) =>
      p.locator('[data-card="' + i + '"]').click();
    const read = () => JSON.parse(readFileSync(file, "utf8"));
    const startCount = save.internal.pile.length;
    const clickAction = async (p: Page, i: number, target?: number) => {
      await pick(p, i);
      if (target !== undefined) await p.selectOption("#target", String(target));
      await p.click("#play");
    };
    let denied = 0;
    if (trial) {
      stage = "special answer permissions";
      const act = (index: number) => ({ op: "seal", index });
      async function inspect(i: number, input?: unknown, version?: number) {
        const saved = read();
        const socket = connect(base, {
          transports: ["websocket"],
          forceNew: true,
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
          assert(
            !/"(sealIndex|sealTrial|token|order|privateZones|pile|internal|waived)":/.test(
              JSON.stringify(v.info),
            ),
          );
          if (i === -1) assert.equal(v.privateZone, null);
          if (input) {
            const response = await socket
              .timeout(5000)
              .emitWithAck("threshold:act", {
                version: version ?? saved.version,
                command: { type: "ACT", input },
              });
            assert.equal(response.ok, false);
            assert.deepEqual(read(), saved);
            denied++;
          }
          return v;
        } finally {
          socket.close();
        }
      }
      assert.equal(read().turn, 2);
      assert.equal(await c.locator("#seal").count(), 0);
      await inspect(0, act(2));
      await clickAction(c, 1);
      await a.waitForSelector("#pass");
      await b.waitForSelector("#seal");
      await c.waitForSelector("#responding");
      await watch.waitForSelector("#responding");
      assert.equal(await watch.locator("#seal,#block,#pass,#known").count(), 0);
      assert.equal(await c.locator("#seal").count(), 0);
      assert.equal(await b.locator("#pass").count(), 0);
      assert.match((await b.textContent("#seal"))!, /取消/);
      assert.match((await b.textContent("#responding"))!, /最近出牌：测试员3/);
      const v1 = read().version;
      assert.equal((await inspect(0)).privateZone.sealIndex, 2);
      assert.equal((await inspect(1)).privateZone.sealIndex, 1);
      assert.equal((await inspect(2, act(2))).privateZone.sealIndex, undefined);
      await inspect(-1, act(1));
      await inspect(1, act(0));
      await inspect(1, { ...act(1), force: true });
      await inspect(1, act(1), v1 - 1);
      await b.reload();
      await ready(b);
      await b.waitForSelector("#seal");
      await capture(b, tag + "-close");
      await b.click("#seal");
      await c.waitForSelector("#draw");
      assert.equal(read().version, v1 + 1);
      assert.equal(read().turn, 2);
      assert.equal(read().internal.credits, 1);
      assert.deepEqual(read().internal.out, ["pressure", "plain"]);
      await inspect(0, { op: "block", index: 1 }, v1);
      await inspect(0, { op: "block", index: 1 });
      await inspect(1, act(1), v1);
      stage = "restoration and own-only information";
      await clickAction(c, 1);
      await a.click("#block");
      await c.waitForSelector("#seal");
      await a.waitForFunction(() =>
        document
          .querySelector("#responding")
          ?.textContent?.includes("最近出牌：测试员1"),
      );
      assert.equal(await a.locator("#seal").count(), 0);
      assert.match((await c.textContent("#seal"))!, /恢复/);
      assert.equal((await inspect(0, act(1))).privateZone.sealIndex, undefined);
      assert.equal((await inspect(2)).privateZone.sealIndex, 1);
      assert.equal((await inspect(1)).privateZone.sealIndex, undefined);
      await capture(c, tag + "-restore");
      await capture(watch, tag + "-observer");
      await c.click("#seal");
      await c.waitForSelector("#draw");
      assert.equal(read().internal.pending, null);
      assert.deepEqual(read().internal.out, [
        "pressure",
        "plain",
        "scan",
        "block",
        "plain",
      ]);
      assert.deepEqual((await inspect(2)).privateZone.known, [
        "hazard",
        "hazard",
        "scan",
      ]);
      for (const i of [0, 1])
        assert.deepEqual((await inspect(i)).privateZone.known, []);
      await inspect(1, { op: "block", index: 1 });
      await inspect(0, act(1));
      stage = "protected phases";
      await c.click("#draw");
      await c.waitForSelector("#protect");
      await inspect(0, act(1));
      await c.click("#protect");
      await c.waitForSelector("#insert");
      await inspect(0, act(1));
      await place(c, 0);
      await a.waitForSelector("#draw");
      await a.click("#draw");
      await a.click("#forfeit");
      await b.waitForSelector("#draw");
      await b.click("#draw");
      await b.click("#forfeit");
      await Promise.all(players.map((p) => p.waitForSelector("#result")));
      assert.equal(read().ranking[0], 2);
      for (const p of pages)
        assert.equal(await p.locator("#seal,#block").count(), 0);
      await inspect(0, act(1));
    } else {
      stage = "queue and holder";
      assert.equal(await a.textContent("#baton"), "持灯：测试员3");
      assert.equal(await c.locator("#relay").count(), 0);
      await clickAction(a, 1, kind === "sample" ? 1 : undefined);
      await pass(b, c);
      if (kind === "sample") {
        stage = "offer privacy";
        await b.waitForSelector("#offer");
        assert(await b.isDisabled("#offer"));
        await pick(b, 1);
        await pick(b, 2);
        await b.click("#offer");
        await a.waitForSelector("#take0");
        await a.reload();
        await ready(a);
        await a.waitForSelector("#samples");
        assert.equal(await a.textContent("#take0"), "暗刺");
        assert.equal(await a.textContent("#take1"), "追加回合");
        for (const p of [b, c, watch])
          assert.equal(await p.locator("#samples,#take0,#take1").count(), 0);
        for (const i of [-1, 0, 1, 2]) {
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
              v.privateZone?.samples,
              i === 0 ? ["splinter", "pressure"] : undefined,
            );
            assert(
              !/"(indices|owner|samples|privateZone|token|recipient)":/.test(
                JSON.stringify(v.info),
              ),
            );
            if (i !== 0) assert(!JSON.stringify(v).includes('"samples":'));
            if (i === -1) assert.equal(v.privateZone, null);
          } finally {
            socket.close();
          }
        }
        await capture(a, tag + "-buyer");
        await capture(watch, tag + "-observer");
        stage = "private exposure";
        await a.click("#take0");
        await a.click("#protect");
        await a.waitForSelector("#draw");
        assert.equal(await a.locator("#insert").count(), 0);
        assert.deepEqual(read().internal.out, [
          "sample",
          "recover",
          "splinter",
        ]);
        assert.equal(read().internal.pile.length, startCount);
        stage = "two-card toll";
        await clickAction(a, 0, 1);
        await pass(b, c);
        await b.waitForSelector("#pay");
        await pick(b, 1);
        await pick(b, 2);
        await b.click("#pay");
        await a.waitForSelector("#draw");
        assert.deepEqual(read().privateZones[1].cards, ["recover"]);
        stage = "interrupt and resume";
        await c.click("#now");
        await pass(a, b);
        await c.fill("#order", "3,1,2");
        await c.click("#arrange");
        await a.waitForSelector("#draw");
        assert.deepEqual(read().internal.pile.slice(0, 3), [
          "scan",
          "hazard",
          "hazard",
        ]);
      } else if (kind === "circle") {
        stage = "round interruption";
        await b.click("#roundDraw");
        await b.click("#protect");
        await place(b, 0);
        await c.waitForSelector("#shed");
        await pick(c, 1);
        await c.click("#shed");
        await a.waitForSelector("#shed");
        await pick(a, 2);
        await a.click("#shed");
        await b.click("#draw");
        await c.waitForSelector("#relay");
        assert.deepEqual(read().internal.removed, [1]);
        stage = "transfer avoids counter";
        await capture(c, tag + "-holder");
        assert.equal(await c.inputValue("#target"), "0");
        await c.click("#relay");
        await c.waitForSelector("#relay", { state: "detached" });
        assert.equal(await c.isVisible("#draw"), true);
        assert.equal(await c.textContent("#baton"), "持灯：测试员1");
        assert.equal(read().internal.pending, null);
        assert.equal(read().privateZones[0].cards.length, 1);
        assert.equal(read().privateZones[2].cards.length, 4);
      } else {
        stage = "reverse pressure and physical successor";
        await c.waitForSelector("#relay");
        assert((await c.textContent("#table"))!.includes("本手起共 2 手"));
        assert.equal(read().internal.direction, -1);
        await c.click("#draw");
        await c.click("#forfeit");
        await b.waitForSelector("#draw");
        assert.equal(await b.textContent("#baton"), "持灯：测试员1");
        assert.equal(read().internal.credits, 1);
        await capture(b, tag + "-pass");
      }
    }
    const end = read();
    assert.deepEqual(
      [
        ...end.internal.pile,
        ...end.internal.out,
        ...end.internal.sidelined,
        ...end.privateZones.flatMap((h: { cards: Card[] }) => h.cards),
      ].sort(),
      [
        ...save.internal.pile,
        ...save.privateZones.flatMap((h) => h.cards),
      ].sort(),
    );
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
        ...(trial
          ? { denied, terminal: true, privateScan: true, protected: true }
          : {}),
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
  for (const kind of ["sample", "circle", "reverse", "seal"] as const) {
    if (process.env.FILTER && !kind.includes(process.env.FILTER)) continue;
    for (const party of [false, true]) await scenario(party, kind);
  }
} finally {
  await browser.close();
}
