// Deterministic, local-only four-client Camel Up 2023 finish-line regression.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, mkdirSync, writeFileSync, openSync, closeSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
import { chromium } from "playwright";
import { start, pick, play, rank } from "../packages/camel-up/cards.ts";

const zero = () => 0;
function prep(s) {
  while (s.prep)
    for (let i = 0; i < s.players.length; i++) {
      const need = pick(s, i);
      if (need) s = play(s, i, "pick:" + Array.from({ length: need.count }, (_, k) => k).join(","), zero);
    }
  return s;
}
const before = prep(start(4, 0, zero, { edition: 2023 }));
before.cells = [[], ...Array.from({ length: 24 }, (_, k) => [k + 1])];
before.track = Array.from({ length: before.cells.length + 1 }, () => []);
before.track[3] = [5];
before.track[4] = [0];
before.track[20] = [1, 2];
before.track[23] = [3, 4];
before.deck = [[0, 1]];
before.turn = 0;
const after = prep(play(before, 0, "deck", zero));
assert.equal(after.done, false);
assert.deepEqual(after.track[after.cells.length], [5]);
assert.equal(after.cells.length - after.track.findIndex(r => r.includes(4)), 2);
after.deck = [[4, 2]];

const dir = mkdtempSync(join(tmpdir(), "camel-finish-proof-"));
const out = resolve(process.env.CU_OUT ?? "camel-finish-proof");
mkdirSync(out, { recursive: true });
const rooms = join(dir, "camel"), data = join(dir, "rooms");
mkdirSync(rooms, { recursive: true });
const names = ["阿岚", "小满", "老周", "南星"];
const tokens = names.map(() => randomUUID());
const codes = ["834761", "834762"];
[codes[0], codes[1]].forEach((code, i) =>
  writeFileSync(join(rooms, code + ".json"), JSON.stringify({ names, tokens, rules: { edition: 2023 }, state: [before, after][i] }))
);
const port = 3319, url = "http://127.0.0.1:" + port;
const fd = openSync(join(out, "finish-server.log"), "w");
const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], {
  env: { ...process.env, HOST: "127.0.0.1", PORT: String(port), DBD_DATA_DIR: data, CU_DATA_DIR: rooms, ASSET_CDN_BASE: "off" },
  stdio: ["ignore", fd, fd]
});
closeSync(fd);
let browser;
const errors = [];
try {
  let ready = false;
  for (let i = 0; i < 80; i++) {
    if (server.exitCode !== null) throw Error("local test server exited: " + server.exitCode);
    try { ready = (await fetch(url + "/camel.html")).ok; } catch {}
    if (ready) break;
    await wait(500);
  }
  assert.ok(ready, "local test server did not become ready");
  browser = await chromium.launch();
  const sizes = [[390, 844], [360, 640], [844, 390], [1366, 768]];
  const pages = await Promise.all(sizes.map(async ([width, height], i) => {
    const c = await browser.newContext({ viewport: { width, height }, hasTouch: width < 900 });
    await c.addInitScript(({ codes, token }) => {
      for (const code of codes) localStorage.setItem("camel-" + code, token);
      localStorage.setItem("camel-muted", "1");
    }, { codes, token: tokens[i] });
    const p = await c.newPage();
    p.on("pageerror", e => errors.push(i + ": " + e.stack));
    p.on("console", m => { if (m.type() === "error") errors.push(i + ": " + m.text()); });
    return p;
  }));
  async function enter(which) {
    await Promise.all(pages.map(async (p, i) => {
      await p.goto(url + "/camel.html?fast=.06&auto&room=" + codes[which]);
      await p.waitForFunction(({ code, i }) => room?.code === code && room.me === i && g?.v === room.state.version && !busy,
        { code: codes[which], i }, { timeout: 30000 });
      await p.waitForSelector(".slab.fin");
    }));
  }
  async function shot(label) {
    for (const [i, p] of pages.entries()) {
      const [w, h] = sizes[i];
      await p.screenshot({ path: join(out, label + "-" + w + "x" + h + ".png") });
    }
  }
  await enter(0);
  await pages[0].click("#m-deck");
  await Promise.all(pages.map(p => p.waitForFunction(() =>
    room.state.leg === 2 && room.state.prep && g?.v === room.state.version && !busy, null, { timeout: 40000 })));
  for (const p of pages) {
    const v = await p.evaluate(() => {
      const finish = room.state.cells.length, black = cams[5], xy = cSpot(finish, 0, 5);
      const r = black.getBoundingClientRect();
      return { done: room.state.done, finish: room.state.track[finish], drawn: g.track[finish],
        hasBoard: !!document.querySelector(".slab.fin"),
        blackPositionCorrect: Math.abs(black._x - xy.x) < 1 && Math.abs(black._y - xy.y) < 1 && r.width > 0 && r.height > 0 };
    });
    assert.deepEqual(v, { done: false, finish: [5], drawn: [5], hasBoard: true, blackPositionCorrect: true });
  }
  await shot("reset-black-on-finish");
  console.log("PASS four clients: last deck card resets black to finish, not game end, and real board draws it there");
  await enter(1);
  const i = after.turn;
  await pages[i].click("#m-deck");
  await Promise.all(pages.map(p => p.waitForFunction(() =>
    room.state.done && g?.over && !!document.querySelector("#sheet .li"), null, { timeout: 40000 })));
  for (const p of pages) {
    await p.waitForSelector("#sheet .li >> nth=3", { timeout: 40000 });
    const r = await p.evaluate(() => ({ finish: room.state.track[room.state.cells.length], ranking: room.state.final.place, money: room.state.players.map(x => x.money) }));
    assert.deepEqual(r.finish, [5, 4]);
    assert.equal(r.ranking[4], 1);
  }
  const money = await Promise.all(pages.map(p => p.evaluate(() => JSON.stringify(room.state.players.map(x => x.money)))));
  assert.equal(new Set(money).size, 1);
  await shot("ordinary-camel-finishes");
  await pages[3].reload();
  await pages[3].waitForFunction(() => room?.me === 3 && room.state.done && g?.over, null, { timeout: 30000 });
  assert.deepEqual(await pages[3].evaluate(() => room.state.track[room.state.cells.length]), [5, 4]);
  await pages[3].waitForSelector("#sheet .li >> nth=3", { timeout: 40000 });
  await pages[3].screenshot({ path: join(out, "same-seat-reconnect.png") });
  assert.deepEqual(errors, []);
  console.log("PASS four clients: ordinary camel lands on black at finish; final ranking and money agree; rejoin preserves final state; no page errors");
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
  if (server.exitCode === null) await Promise.race([new Promise(r => server.once("exit", r)), wait(4000)]);
  if (server.exitCode === null) server.kill("SIGKILL");
  rmSync(dir, { recursive: true, force: true });
}
