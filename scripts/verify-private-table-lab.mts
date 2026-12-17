// No public route or live accounts. Uses the real room and party adapters with synthetic fixtures.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, rmSync, readFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { randomInt } from "node:crypto";
import { Server } from "socket.io";
import { chromium, type Page } from "playwright";
import { attachParty } from "../apps/server/src/party.ts";
import {
  PrivateTable,
  privateTableParty,
} from "../apps/server/src/private-table.ts";
import { roomLab } from "../apps/server/test/fixtures/private-table-lab.ts";
const out = process.env.EVIDENCE || "lab-evidence";
mkdirSync(out, { recursive: true });
const scratch = mkdtempSync(join(tmpdir(), "private-lab-"));
const page = readFileSync(new URL("./private-table-lab.html", import.meta.url));
const http = createServer((req, res) => {
  if (req.url !== "/") {
    res.statusCode = 404;
    res.end();
    return;
  }
  res.setHeader("Content-Type", "text/html;charset=utf-8");
  res.end(page);
});
const io = new Server(http);
const rules = roomLab();
const limits = { min: 2, max: 6 };
type Hand = ReturnType<typeof rules.deal>["privateZones"][number];
const rooms = new Map<string, PrivateTable<Hand>>();
const build = (party: boolean) => {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code;
  do {
    code = Array.from({ length: 4 }, () => chars[randomInt(chars.length)]).join(
      "",
    );
  } while (rooms.has(code));
  const r = new PrivateTable(code, party, limits, rules, () => {});
  rooms.set(code, r);
  return r;
};
function publish(r: PrivateTable<Hand>) {
  for (const s of io.sockets.sockets.values()) {
    const q = s.data.lab;
    if (q?.code === r.code) s.emit("lab:view", r.view(q.token));
  }
}
const adapter = privateTableParty(
  "lab",
  limits,
  rooms,
  () => build(true),
  (r) => rooms.delete(r.code),
  publish,
);
const standings = adapter.result;
adapter.result = (code) => {
  const result = standings(code);
  if (!result) return null;
  const info = rooms.get(code)?.view().info as { winners: number[] };
  return {
    ...result,
    points: result.ranking.map((_, i) => Number(info.winners.includes(i))),
  };
};
attachParty(io, join(scratch, "party"), [adapter]);
io.on("connection", (socket) => {
  const bind = (r: PrivateTable<Hand>, token: string) => {
    const off = r.connect(token);
    socket.data.lab?.off();
    socket.data.lab = { code: r.code, token, off };
    publish(r);
  };
  const handle = (what: string, fn: (payload: any) => void) =>
    socket.on("lab:" + what, (payload, ack) => {
      if (typeof ack !== "function") return;
      try {
        fn(payload);
        ack({ ok: true });
      } catch (e) {
        ack({ ok: false, error: e instanceof Error ? e.message : "输入无效" });
      }
    });
  handle("create", (p) => {
    const r = build(false);
    bind(r, r.claim(p.name).token);
  });
  handle("seat", (p) => {
    const r = rooms.get(p.code);
    if (!r || (r.party && !p.token)) throw Error("须从原房间进入");
    bind(r, p.token || r.claim(p.name).token);
  });
  handle("act", (p) => {
    const q = socket.data.lab;
    const r = rooms.get(q?.code);
    if (!r) throw Error("无席位");
    r.dispatch(q.token, p.version, p.command);
    publish(r);
  });
  socket.on("disconnect", () => socket.data.lab?.off());
});
await new Promise<void>((r) => http.listen(0, "127.0.0.1", r));
const addr = http.address();
if (!addr || typeof addr === "string") throw Error("no address");
const base = "http://127.0.0.1:" + addr.port;
const b = await chromium.launch({
  executablePath: process.env.PW_CHROME,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const errors: string[] = [];
async function exercise(n: number, party: boolean, profile: string) {
  const pages: Page[] = [];
  try {
    for (let i = 0; i < n; i++) {
      const p = await b.newPage({
        viewport: i
          ? { width: 1366, height: 768 }
          : { width: 390, height: 844 },
        isMobile: !i,
        hasTouch: !i,
      });
      p.setDefaultTimeout(7000);
      p.on("pageerror", (e) => errors.push(e.message));
      p.on("console", (m) => {
        if (m.type() === "error") errors.push(m.text());
      });
      await p.goto(base);
      await p.fill("#name", "合成席" + i);
      if (i) await p.fill("#code", (await pages[0].textContent("#context"))!);
      await p.click(
        i ? (party ? "#pJoin" : "#join") : party ? "#pCreate" : "#create",
      );
      await p.waitForFunction(
        () => document.getElementById("context")!.textContent!.length === 4,
      );
      pages.push(p);
    }
    const [A, B, C] = pages;
    if (party) await A.click("#launch");
    await A.waitForFunction(
      (n) => document.getElementById("members")?.textContent === n + " 席",
      n,
    );
    assert.equal(await B.locator("#start").count(), 0);
    await A.selectOption("#sample", profile);
    if (n === 4) {
      await A.click("#start");
      await A.waitForFunction(() =>
        document.getElementById("error")?.textContent?.includes("人数"),
      );
      assert.equal(await A.locator("#tray").count(), 0);
      await A.selectOption("#sample", "normal");
      await A.selectOption("#cutoff", "2");
      console.log(
        "PASS out-of-range configuration rejected before private data",
      );
    } else {
      await A.selectOption("#cost", "2");
      if (n === 3) {
        await A.check("#returns");
        await A.selectOption("#after", "2");
      }
    }
    await A.click("#start");
    await Promise.all(pages.map((p) => p.waitForSelector("#tray")));
    const expected = n === 4 ? "21" : profile === "first" ? "16" : "12";
    for (const p of pages)
      assert.equal(await p.textContent("#remaining"), expected);
    assert.equal(await B.locator("#trade,#retire,#restore").count(), 0);
    if (n !== 4) {
      const pay = A.locator("#tray button");
      await pay.nth(0).click();
      await pay.nth(3).click();
      await A.click("#trade");
      await A.waitForFunction(() =>
        document.getElementById("error")?.textContent?.includes("不同分组"),
      );
      assert.equal(await pay.count(), 4);
      await pay.nth(3).click();
      await pay.nth(1).click();
      await A.selectOption("#pick", "1");
      await A.click("#trade");
      await A.waitForFunction(
        () => document.querySelectorAll("#tray button").length === 3,
      );
      assert.equal(await A.locator("#trade").count(), 0);
      assert.equal(await B.locator("#tray button").count(), 4);
    } else assert.equal(await A.locator("#trade").count(), 0);
    await A.screenshot({ path: join(out, "lab-" + n + "-acting.png") });
    await A.click("#retire");
    if (n === 3) {
      await B.click("#restore");
      await C.click("#retire");
    }
    if (n === 4) await B.click("#retire");
    const results = await Promise.all(
      pages.map((p) => p.locator("#result").textContent()),
    );
    assert.equal(new Set(results).size, 1);
    assert.equal(
      results[0],
      "晋级席位：" + (n === 2 ? "2" : n === 3 ? "1、2" : "3、4"),
    );
    await B.screenshot({ path: join(out, "lab-" + n + "-final.png") });
    await A.click("#again");
    await A.waitForSelector("#start");
    await Promise.all(
      pages.map((p) =>
        p.waitForFunction(
          () =>
            document.querySelector("#members") &&
            !document.querySelector("#result") &&
            !document.querySelector("#tray"),
        ),
      ),
    );
    console.log(
      "PASS",
      n,
      party ? "party" : "normal",
      "effective stock",
      expected,
      results[0],
      "and rematch",
    );
  } finally {
    await Promise.all(pages.map((p) => p.context().close()));
  }
}
try {
  await exercise(2, false, "first");
  await exercise(3, true, "later");
  await exercise(4, true, "first");
  assert.deepEqual(errors, []);
  console.log("PASS no browser console/page errors");
} finally {
  await b.close();
  await io.close();
  rmSync(scratch, { recursive: true, force: true });
}
