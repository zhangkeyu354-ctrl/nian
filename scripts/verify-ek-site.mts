// Real main.ts + built site, two isolated local stores. No remote browser,
// fixed RNG, account, publication or production room is involved.
import assert from "node:assert/strict";
import { createServer } from "node:net";
import { randomBytes } from "node:crypto";
import { spawn, type ChildProcess } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { networkInterfaces, tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Page } from "playwright";
import { io } from "socket.io-client";

const out = process.env.EVIDENCE;
if (out) mkdirSync(out, { recursive: true });
const roots: string[] = [];
const nodeSetup: string[] = [];
try {
  networkInterfaces();
} catch (e) {
  if (
    (e as { info?: { syscall?: string } })?.info?.syscall !==
    "uv_interface_addresses"
  )
    throw e;
  // This executor cannot enumerate LAN devices. Only suppress advertising LAN
  // addresses inside the test children; their real loopback sockets are used.
  const compat = mkdtempSync(join(tmpdir(), "ek-site-loopback-"));
  roots.push(compat);
  const helper = join(compat, "lan.mjs");
  writeFileSync(
    helper,
    `import os from "node:os"; import {syncBuiltinESMExports} from "node:module";
const run=os.networkInterfaces;
os.networkInterfaces=()=>{try{return run();}catch(e){if(e?.info?.syscall==="uv_interface_addresses")return {};throw e;}};
syncBuiltinESMExports();`,
  );
  nodeSetup.push("--import", helper);
  console.log(
    "QA environment: only LAN address advertising is unavailable; using real loopback.",
  );
}
const children = new Set<ChildProcess>();
const browser = await chromium.launch({
  executablePath: process.env.PW_CHROME,
  args: [
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
  ],
});
const errors: string[] = [];
const pages = new Set<Page>();
const assetMisses = new Set<string>();
async function photo(p: Page, label: string) {
  if (out)
    await p.screenshot({ path: join(out, label + ".png"), fullPage: true });
}
function reserve() {
  return new Promise<number>((done) => {
    const server = createServer();
    server.listen(0, "127.0.0.1", () => {
      const a = server.address();
      assert(a && typeof a !== "string");
      server.close(() => done(a.port));
    });
  });
}
const delays = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function stop(p: ChildProcess) {
  if (p.exitCode !== null || p.signalCode !== null) return;
  const ended = new Promise((done) => p.once("exit", done));
  p.kill("SIGTERM");
  await ended;
}
async function service(enabled: boolean, port?: number, root?: string) {
  if (port === undefined) port = await reserve();
  if (root === undefined) {
    root = mkdtempSync(join(tmpdir(), "ek-site-test-"));
    roots.push(root);
  }
  const base = "http://127.0.0.1:" + port;
  const proc = spawn(
    process.execPath,
    [...nodeSetup, "--import", "tsx", "apps/server/src/main.ts"],
    {
      env: {
        ...process.env,
        HOST: "127.0.0.1",
        PORT: String(port),
        NODE_ENV: "development",
        EK_LOCAL_PREVIEW: enabled ? "1" : "0",
        DBD_PUBLIC_URL: "",
        ASSET_CDN_BASE: "off",
        RENDER_EXTERNAL_URL: "",
        DBD_DATA_DIR: join(root, "rooms"),
        DBD_WEB_DIR: join(process.cwd(), "dist/web"),
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  children.add(proc);
  let output = "";
  proc.stdout?.on("data", (d) => (output += String(d)));
  proc.stderr?.on("data", (d) => (output += String(d)));
  for (let i = 0; i < 180; i++) {
    if (proc.exitCode !== null) break;
    try {
      if ((await fetch(base)).ok)
        return { port, base, root, proc, output: () => output };
    } catch {}
    await delays(200);
  }
  throw Error("独立服务器没有启动：" + output);
}
let pageIndex = 0;
async function page(name: string, base: string) {
  const [width, height] = [
    [390, 844],
    [360, 640],
    [844, 390],
    [1366, 768],
  ][pageIndex++ % 4];
  const ctx = await browser.newContext({
    viewport: { width, height },
    isMobile: width < 1000,
    hasTouch: width < 1000,
  });
  await ctx.grantPermissions(["microphone"]);
  await ctx.addInitScript((n) => {
    if (!localStorage.getItem("zl:nickname"))
      localStorage.setItem("zl:nickname", n);
  }, name);
  const p = await ctx.newPage();
  pages.add(p);
  p.setDefaultTimeout(25_000);
  p.on("pageerror", (e) => errors.push(e.message));
  if (process.env.EK_TEST_TRACE === "1") {
    p.on("console", (msg) => {
      if (msg.type() === "error" && /WebSocket/.test(msg.text()))
        console.log("Browser websocket error");
    });
    p.on("websocket", (w) => {
      console.log("Browser websocket:", new URL(w.url()).pathname);
      w.on("framesent", ({ payload }) => {
        if (typeof payload === "string")
          console.log(
            "WS out",
            payload
              .match(/^(?:\d+(?:\/site,)?)(?:\["([^"]+))?/)
              ?.slice(0, 2)
              .join(" "),
          );
      });
      w.on("framereceived", ({ payload }) => {
        if (typeof payload === "string")
          console.log(
            "WS in",
            payload
              .match(/^(?:\d+(?:\/site,)?)(?:\["([^"]+))?/)
              ?.slice(0, 2)
              .join(" "),
          );
      });
      w.on("socketerror", () => console.log("Browser websocket failed"));
    });
  }
  p.on("response", (r) => {
    if (r.status() < 400) return;
    const url = new URL(r.url());
    if (
      url.pathname.startsWith("/assets/") ||
      url.pathname.startsWith("/fonts/")
    )
      assetMisses.add(url.pathname);
    else if (
      r.request().resourceType() === "script" ||
      r.request().resourceType() === "stylesheet"
    )
      errors.push("Missing build resource: " + url.pathname);
  });
  await p.goto(base, { waitUntil: "domcontentloaded" });
  return p;
}
const ti = (p: Page, name: string) => p.getByTestId(name);
async function ordinaryEntry(p: Page) {
  await ti(p, "hall-search").fill("炸弹猫");
  await ti(p, "cart-ek").click();
  await ti(p, "hall-detail").waitFor();
  await ti(p, "open-ek").click();
  await ti(p, "ek-entry").waitFor();
}
async function hallJoin(p: Page, base: string, code: string) {
  await p.goto(base, { waitUntil: "domcontentloaded" });
  await ti(p, "hall-code").fill(code);
  await ti(p, "hall-join").click();
}
async function brief(p: Page) {
  const button = p.getByRole("button", { name: "我看懂了", exact: true });
  try {
    await button.click({ timeout: 2400 });
  } catch {}
}
async function waitVersion(p: Page, v: number) {
  await p.waitForFunction(
    (old) =>
      Number(
        document
          .querySelector("[data-testid=ek-room]")
          ?.getAttribute("data-version"),
      ) > old,
    v,
  );
}
async function waitTestText(page: Page, name: string, part: string) {
  await page.waitForFunction(
    ({ name, part }) =>
      document
        .querySelector('[data-testid="' + name + '"]')
        ?.textContent?.includes(part),
    { name, part },
  );
}
async function finish(players: Page[]) {
  for (let i = 0; i < 100; i++) {
    if (await ti(players[0], "ek-result").isVisible()) break;
    let moved = false;
    for (const p of players) {
      const forfeit = p.getByRole("button", {
        name: "放弃保护，退场",
        exact: true,
      });
      const draw = ti(p, "ek-draw");
      const expose = p.getByRole("button", { name: "翻明暗放", exact: true });
      const control = (await forfeit.isVisible())
        ? forfeit
        : (await expose.isVisible())
          ? expose
          : (await draw.isVisible())
            ? draw
            : undefined;
      if (!control) continue;
      const old = Number(await ti(p, "ek-room").getAttribute("data-version"));
      await control.click();
      if (await ti(p, "ek-confirm-forfeit").isVisible())
        await ti(p, "ek-confirm-forfeit").click();
      await waitVersion(p, old);
      moved = true;
      break;
    }
    if (!moved) await delays(100);
  }
  for (const p of players) await ti(p, "ek-result").waitFor();
}
async function rpc(
  base: string,
  call: (s: ReturnType<typeof io>) => Promise<unknown>,
) {
  const socket = io(base, { transports: ["websocket"], forceNew: true });
  try {
    return await call(socket);
  } finally {
    socket.disconnect();
  }
}
async function ordinaryManagement(base: string) {
  const clients = Array.from({ length: 4 }, () =>
    io(base, { transports: ["websocket"], forceNew: true }),
  );
  type AdminView = {
    version: number;
    hostId: string;
    me: number;
    seats: { id: string; name: string; online: boolean }[];
  };
  type Result = {
    ok: boolean;
    error?: string;
    code?: string;
    token?: string;
    snapshot?: AdminView;
    preserved?: boolean;
  };
  const ask = (slot: number, event: string, params: object): Promise<Result> =>
    clients[slot].timeout(3500).emitWithAck(event, params);
  try {
    const init = await ask(0, "ek:create", {
      name: "操作者甲",
      requestId: randomBytes(24).toString("hex"),
    });
    assert(init.ok && init.code && init.token);
    const code = init.code;
    const join = (i: number) => ask(i, "ek:join", { code });
    const claim = (i: number, name: string) =>
      ask(i, "ek:claim", { code, name });
    for (const slot of [1, 2, 3]) assert((await join(slot)).ok);
    const b = await claim(1, "操作者乙"),
      c = await claim(2, "操作者丙");
    assert(b.ok && b.token && c.ok && c.token && c.snapshot);
    assert.equal((await claim(3, "操作者乙")).ok, false);
    const cId = c.snapshot.seats[c.snapshot.me].id;
    const bId = b.snapshot!.seats[b.snapshot!.me].id;
    const read = async (i: number, token?: string) => {
      const a = await ask(i, "ek:join", { code, token });
      assert(a.ok && a.snapshot);
      return a.snapshot;
    };
    const act = (i: number, ver: number, type: string, other?: string) =>
      ask(i, "ek:act", {
        code,
        version: ver,
        command: { type, playerId: other },
      });
    let current = await read(0, init.token);
    assert.equal(
      (await act(0, current.version, "KICK_OFFLINE", cId)).ok,
      false,
    );
    assert.equal((await act(1, current.version, "TRANSFER", cId)).ok, false);
    assert((await act(0, current.version, "TRANSFER", bId)).ok);
    current = await read(1, b.token);
    assert.equal(current.hostId, bId);
    assert.equal(
      (await ask(0, "room:dissolve:ek", { code, version: current.version })).ok,
      false,
    );
    clients[2].disconnect();
    for (
      let i = 0;
      i < 20 && current.seats.some((x) => x.id === cId && x.online);
      i++
    ) {
      await delays(75);
      current = await read(1, b.token);
    }
    assert.equal(current.seats.find((x) => x.id === cId)?.online, false);
    assert((await act(1, current.version, "KICK_OFFLINE", cId)).ok);
    assert.equal((await ask(3, "ek:join", { code, token: c.token })).ok, false);
    current = await read(0, init.token);
    const leaving = await ask(0, "ek:leave", {
      code,
      version: current.version,
    });
    assert(leaving.ok && !leaving.preserved);
    current = await read(1, b.token);
    assert.deepEqual(
      current.seats.map((x) => x.id),
      [bId],
    );
    assert(
      (await ask(1, "room:dissolve:ek", { code, version: current.version })).ok,
    );
    assert.equal((await echo(base, code, b.token)).status, 404);
  } finally {
    for (const s of clients) s.disconnect();
  }
}
const echo = async (base: string, code: string, token?: string) =>
  fetch(
    base +
      "/api/locate?code=" +
      code +
      (token ? "&token=" + encodeURIComponent(token) : ""),
  );
let stage = "gate disabled";
try {
  const off = await service(false);
  const h0 = await page("关闭档", off.base);
  assert.equal(await h0.locator("meta[name=ek-local-preview]").count(), 0);
  await ti(h0, "hall2").waitFor();
  assert.equal(await ti(h0, "cart-ek").count(), 0);
  await h0.goto(off.base + "/?game=ek", { waitUntil: "domcontentloaded" });
  assert.equal(await ti(h0, "ek-entry").count(), 0);
  const oldList = (await rpc(off.base, async (s) =>
    s.timeout(3000).emitWithAck("party:create", { name: "已关闭" }),
  )) as { snapshot: { games: { game: string }[] } };
  assert.equal(
    oldList.snapshot.games.some((x) => x.game === "ek"),
    false,
  );
  await rpc(off.base, async (s) => {
    await assert.rejects(
      s.timeout(600).emitWithAck("ek:create", {
        name: "不应启用",
        requestId: "aa".repeat(24),
      }),
    );
  });
  await h0.context().close();
  await stop(off.proc);
  console.log(
    "PASS default gate: no hall card, route, party adapter or room handler",
  );

  stage = "ordinary hall, guest and protected modes";
  let on = await service(true);
  if (process.env.EK_TEST_TRACE === "1") {
    const check = (await rpc(on.base, (s) =>
      s.timeout(5000).emitWithAck("ek:create", {
        name: "协议探针",
        requestId: "ac".repeat(24),
      }),
    )) as { ok: boolean; error?: string };
    console.log("Protocol ack", check.ok, check.error ?? "");
    console.log(
      "Boot",
      on
        .output()
        .split("\n")
        .filter((l) => /警|warn|Error|localhost|127\.0\.0/.test(l))
        .slice(-5)
        .join("\n"),
    );
  }
  const h = await page("普房主", on.base),
    g = await page("普房客", on.base);
  assert.equal(await h.locator("meta[name=ek-local-preview]").count(), 1);
  await ordinaryEntry(h);
  await photo(h, "ordinary-hall-entry");
  assert.equal(await h.getByLabel("昵称").inputValue(), "普房主");
  await ti(h, "ek-create").click();
  await ti(h, "ek-room").waitFor();
  const code = (await ti(h, "ek-code").textContent())!.trim();
  assert.match(code, /^[A-Z0-9]{4}$/);
  assert.equal(await ti(h, "ek-start").isEnabled(), false);
  const token = await h.evaluate(
    (c) => localStorage.getItem("ek-seat-" + c),
    code,
  );
  assert(token);
  const locate = await echo(on.base, code, token);
  const loc = await locate.json();
  assert.equal(loc.game, "ek");
  assert.equal((await echo(on.base, code, "not-a-seat")).status, 404);
  const search = await fetch(on.base + "/api/find-room?code=" + code).then(
    (r) => r.json(),
  );
  assert.deepEqual(search.games, ["ek"]);
  await hallJoin(g, on.base, code);
  await ti(g, "ek-watcher").waitFor();
  assert.equal(await ti(g, "ek-hand").count(), 0);
  await ti(g, "ek-sit").click();
  await g.getByText("普房客", { exact: true }).waitFor();
  const watcher = await page("旁观", on.base + "/?game=ek&room=" + code);
  await ti(watcher, "ek-watcher").waitFor();
  const denied = (await rpc(on.base, async (s) => {
    const joined = await s
      .timeout(4000)
      .emitWithAck("ek:join", { code, token });
    return s.timeout(4000).emitWithAck("ek:act", {
      code,
      version: joined.snapshot.version,
      command: { type: "START", options: { edition: "journal" } },
    });
  })) as { ok: boolean; error: string };
  assert.equal(denied.ok, false);
  assert.match(denied.error, /只开放/);
  await ti(h, "ek-start").click();
  await Promise.all([h, g].map((p) => ti(p, "ek-hand").waitFor()));
  assert.equal(await ti(watcher, "ek-hand").count(), 0);
  const originalCards = (
    await ti(g, "ek-hand").locator("button").allTextContents()
  ).join("|");
  assert(originalCards.includes("保护"));
  await g.reload({ waitUntil: "domcontentloaded" });
  await ti(g, "ek-hand").waitFor();
  assert.equal(
    (await ti(g, "ek-hand").locator("button").allTextContents()).join("|"),
    originalCards,
  );
  await photo(h, "ordinary-host-board");
  await photo(g, "ordinary-guest-board");

  stage = "ordinary restart and same room";
  await stop(on.proc);
  on = await service(true, on.port, on.root);
  for (const p of [h, g]) {
    await p.reload({ waitUntil: "domcontentloaded" });
    await ti(p, "ek-hand").waitFor();
  }
  assert.equal(
    (await ti(g, "ek-hand").locator("button").allTextContents()).join("|"),
    originalCards,
  );
  await finish([h, g]);
  await photo(h, "ordinary-settled");
  await ti(h, "ek-again").click();
  await ti(h, "ek-start").waitFor();
  assert.equal(await ti(h, "ek-code").textContent(), code);
  assert.equal(await ti(h, "ek-hand").count(), 0);
  console.log(
    "PASS ordinary hall detail → create/join → private view → reload/restart → settlement → same room",
  );

  stage = "standalone two-player box in the same ordinary room";
  await ti(h, "ek-edition").selectOption("duel");
  await ti(h, "ek-start").click();
  await Promise.all([h, g].map((x) => ti(x, "ek-hand").waitFor()));
  const duel = (await rpc(on.base, (s) =>
    s.timeout(3500).emitWithAck("ek:join", { code, token }),
  )) as {
    ok: boolean;
    snapshot: { info: { edition: string; remaining: number } };
  };
  assert.equal(duel.ok, true);
  assert.equal(duel.snapshot.info.edition, "duel");
  assert.equal(duel.snapshot.info.remaining, 16);
  await photo(g, "ordinary-independent-duel");
  await finish([h, g]);
  await ti(h, "ek-again").click();
  await ti(h, "ek-start").waitFor();
  console.log(
    "PASS official separate 32-card duel setup and settlement via the same ordinary room",
  );

  if (process.env.EK_VERIFY_FOURTH === "1") {
    stage = "2024 NSFW mechanical layout, with neutral art";
    await ti(h, "ek-edition").selectOption("nsfwRules");
    await h.getByLabel("开局玩法").selectOption("short");
    await ti(h, "ek-start").click();
    await Promise.all([h, g].map((x) => ti(x, "ek-hand").waitFor()));
    await h.getByText("56 张同规则盒 · 2024", { exact: true }).waitFor();
    const checked = (await rpc(on.base, (s) =>
      s.timeout(3500).emitWithAck("ek:join", { code, watch: true }),
    )) as {
      ok: boolean;
      snapshot: {
        info: { edition: string; short: boolean; remaining: number };
        privateZone: unknown;
      };
    };
    assert.deepEqual(
      [
        checked.ok,
        checked.snapshot.info.edition,
        checked.snapshot.info.short,
        checked.snapshot.info.remaining,
        checked.snapshot.privateZone,
      ],
      [true, "nsfwRules", true, 24, null],
    );
    await photo(h, "nsfw-2024-neutral-art");
    await finish([h, g]);
    await ti(h, "ek-again").click();
    await ti(h, "ek-start").waitFor();
    console.log(
      "PASS real ordinary NSFW mechanics with 2024 short setup, neutral artwork, settlement and replay",
    );
  }

  if (process.env.EK_VERIFY_IMPLODING === "1") {
    stage =
      "real ordinary Imploding double-risk and public top after a secret placement";
    const invalidSetup = (await rpc(on.base, async (s) => {
      const joined = await s
        .timeout(4000)
        .emitWithAck("ek:join", { code, token });
      return s.timeout(4000).emitWithAck("ek:act", {
        code,
        version: joined.snapshot.version,
        command: {
          type: "START",
          options: { edition: "imploding", short: true, dualRisk: true },
        },
      });
    })) as { ok: boolean; error: string };
    assert(!invalidSetup.ok);
    assert.match(invalidSetup.error, /暂不叠加/);
    await ti(h, "ek-edition").selectOption("imploding");
    await h.getByLabel("开局玩法").selectOption("dualRisk");
    await ti(h, "ek-start").click();
    await Promise.all([h, g].map((x) => ti(x, "ek-hand").waitFor()));
    const counted = (x: Page) => x.locator(".ek-card-button").count();
    const before = await counted(h);
    assert.equal(before, 8);
    await stop(on.proc);
    // Reorder only an actual local QA match, after it was dealt normally and
    // while the server is closed. Inventory, seats, tokens and turn are intact.
    const file = join(on.root, "ek-preview-rooms", code + ".json");
    const saved = JSON.parse(readFileSync(file, "utf8"));
    assert.equal(saved.table.internal.edition, "imploding");
    assert.equal(saved.table.internal.dualRisk, true);
    const pile = saved.table.internal.pile as string[];
    assert.equal(pile.filter((c) => c === "hazard").length, 1);
    assert.equal(pile.filter((c) => c === "implodeDown").length, 1);
    const index = pile.indexOf("implodeDown");
    pile.unshift(...pile.splice(index, 1));
    writeFileSync(file, JSON.stringify(saved));
    on = await service(true, on.port, on.root);
    await Promise.all(
      [h, g].map((x) => x.reload({ waitUntil: "domcontentloaded" })),
    );
    await Promise.all([h, g].map((x) => ti(x, "ek-hand").waitFor()));
    await ti(h, "ek-draw").click();
    await h.getByLabel("放回位置").selectOption("0");
    assert.equal(await g.getByLabel("放回位置").count(), 0);
    assert.equal(
      await g.getByRole("img", { name: "翻明内爆在牌顶" }).count(),
      0,
    );
    await photo(h, "imploding-private-return");
    await h.getByRole("button", { name: "翻明暗放", exact: true }).click();
    await Promise.all(
      [h, g].map((x) =>
        x.getByRole("img", { name: "翻明内爆在牌顶" }).waitFor(),
      ),
    );
    assert.equal(await counted(h), before);
    await photo(g, "imploding-public-top");
    await ti(g, "ek-draw").click();
    await ti(h, "ek-result").waitFor();
    assert.equal(
      await g.getByRole("button", { name: "使用保护", exact: true }).count(),
      0,
    );
    await photo(g, "imploding-settlement");
    await ti(h, "ek-again").click();
    await ti(h, "ek-start").waitFor();
    console.log(
      "PASS real Imploding ordinary room: mixed-setup guard, two risks, first private face-up return without cost, second draw immediate settlement",
    );
  }



  for (const [zi, enabled] of [
    ["zombie", process.env.EK_VERIFY_ZOMBIE],
    ["fourth", process.env.EK_VERIFY_FOURTH],
  ] as const) {
    if (enabled !== "1") continue;
    stage = "real three-seat revival room: " + zi;
    const za = await page("复归房主", on.base);
    const zb = await page("复归玩家", on.base);
    const zc = await page("窥察玩家", on.base);
    await ordinaryEntry(za);
    await ti(za, "ek-create").click();
    await ti(za, "ek-room").waitFor();
    const zcode = (await ti(za, "ek-code").textContent())!.trim();
    for (const [p, name] of [
      [zb, "复归玩家"],
      [zc, "窥察玩家"],
    ] as const) {
      await hallJoin(p, on.base, zcode);
      await ti(p, "ek-sit").click();
      await za.locator(".ek-seats").getByText(name, { exact: true }).waitFor();
    }
    await ti(za, "ek-edition").selectOption(zi);
    assert.equal(
      await za.getByLabel("开局玩法", { exact: true }).count(),
      zi === "fourth" ? 1 : 0,
    );
    await ti(za, "ek-start").click();
    await Promise.all([za, zb, zc].map((p) => ti(p, "ek-hand").waitFor()));
    const zw = await page("复归看客", on.base + "/?game=ek&room=" + zcode);
    await ti(zw, "ek-watcher").waitFor();
    await stop(on.proc);
    const file = join(on.root, "ek-preview-rooms", zcode + ".json");
    const saved = JSON.parse(readFileSync(file, "utf8"));
    assert.equal(saved.table.internal.edition, zi);
    const pile = saved.table.internal.pile as string[];
    const [a, b, c] = saved.table.privateZones.map(
      (x: { cards: string[] }) => x.cards,
    ) as string[][];
    const all = () => pile.concat(a, b, c).slice().sort();
    const initialAll = all();
    assert.equal(initialAll.length, zi === "fourth" ? 68 : 35);
    assert.equal(initialAll.filter((k) => k === "hazard").length, 2);
    assert.equal(
      initialAll.filter((k) => k === "zCat3").length,
      zi === "fourth" ? 0 : 4,
    );
    assert.equal(
      initialAll.filter((k) => k === "zCat4").length,
      zi === "fourth" ? 0 : 4,
    );
    assert.equal(
      initialAll.filter((k) => /^cat[1-5]$|^zCat[12]$/.test(k)).length,
      zi === "fourth" ? 20 : 0,
    );
    const secured = new Map<string[], Set<number>>();
    const move = (to: string[], wanted: string, slot: number) => {
      const from = [pile, a, b, c].find((z) =>
        z.some((k, i) => k === wanted && !secured.get(z)?.has(i)),
      );
      assert(from, wanted + " is present in the physically valid seat deal");
      const i = from.findIndex(
        (k, n) => k === wanted && !secured.get(from)?.has(n),
      );
      [from[i], to[slot]] = [to[slot], from[i]];
      if (!secured.has(to)) secured.set(to, new Set());
      secured.get(to)!.add(slot);
    };
    move(pile, "hazard", 0);
    move(pile, "hazard", 1);
    move(a, "feed", 1);
    move(b, "dig", 1);
    move(c, "clair", 1);
    assert.deepEqual(all(), initialAll);
    writeFileSync(file, JSON.stringify(saved));
    on = await service(true, on.port, on.root);
    await Promise.all(
      [za, zb, zc, zw].map((p) => p.reload({ waitUntil: "domcontentloaded" })),
    );
    await Promise.all([za, zb, zc].map((p) => ti(p, "ek-hand").waitFor()));
    await za.setViewportSize({ width: 360, height: 640 });

    const exact = (p: Page, name: string) =>
      p.getByRole("button", { name, exact: true });
    const hand = (p: Page) => ti(p, "ek-hand").locator(".ek-card-button");
    await ti(za, "ek-draw").click();
    await exact(za, "放弃保护，退场").click();
    await ti(za, "ek-confirm-forfeit").click();
    await za.getByText("退场保留手牌", { exact: true }).waitFor();
    assert.equal(await hand(za).count(), 8);
    assert.equal(await ti(za, "ek-draw").count(), 0);
    assert.equal(await ti(zw, "ek-hand").count(), 0);
    await zw.getByLabel("公开退场风险").waitFor();
    await photo(za, zi + "-dead-retains-hand-360");

    await exact(za, "送牌给退场者").first().click();
    await za.getByLabel("退场者", { exact: true }).selectOption("0");
    await ti(za, "ek-now-play").click();
    await exact(zb, "不响应").click();
    await exact(zc, "不响应").click();
    for (const p of [zb, zc]) {
      await exact(p, "暗交给退场者").waitFor();
      await hand(p).nth(2).click();
      await exact(p, "暗交给退场者").click();
    }
    await ti(zb, "ek-draw").waitFor();
    assert.equal(await hand(za).count(), 9);
    assert.equal(await hand(zb).count(), 7);
    assert.equal(await hand(zc).count(), 7);
    assert.equal(await ti(zw, "ek-hand").count(), 0);

    stage =
      "Zombie second risk, must choose, watched two separate secret deposits";
    await ti(zb, "ek-draw").click();
    await exact(zb, "使用复归牌").click();
    await zb.getByLabel("复归目标").waitFor();
    assert.equal(await exact(zb, "复归所选玩家").isEnabled(), false);
    await zb.getByLabel("复归目标").selectOption("0");
    await exact(zb, "复归所选玩家").click();
    await exact(zc, "用窥察牌观察").click();
    const place = zb.getByLabel("放回位置");
    await place.selectOption({ label: "牌底" });
    await exact(zb, "秘密放回").click();
    await zc.getByLabel("仅你可见的窥察位置").waitFor();
    assert.equal(await za.getByLabel("仅你可见的窥察位置").count(), 0);
    assert.equal(await zw.getByLabel("仅你可见的窥察位置").count(), 0);
    assert.equal(await zc.getByLabel("放回位置").count(), 0);
    await zb.setViewportSize({ width: 360, height: 640 });
    assert(
      await zb.evaluate(() => {
        const status = document
          .querySelector(".ek-turn strong")
          ?.getBoundingClientRect();
        const dock = document
          .querySelector(".ek-dock")
          ?.getBoundingClientRect();
        const control = Array.from(document.querySelectorAll(".ek-action"))
          .find((x) => x.textContent?.trim() === "秘密放回")
          ?.getBoundingClientRect();
        if (!status || !dock || !control) return false;
        return (
          status.bottom <= dock.top + 1 &&
          control.bottom <= innerHeight + 1 &&
          control.height >= 44 &&
          !!document
            .elementFromPoint(
              status.left + status.width / 2,
              status.top + status.height / 2,
            )
            ?.closest(".ek-turn")
        );
      }),
      "360×640 保留完整轮次，暗放确认在屏幕内且触区至少 44",
    );
    await photo(zb, zi + "-two-secret-placement");
    await zc.reload({ waitUntil: "domcontentloaded" });
    await zc.getByLabel("仅你可见的窥察位置").waitFor();
    await place.selectOption({ label: "牌底" });
    await exact(zb, "秘密放回").click();
    await zc.getByText(/当时从顶数第.*、/).waitFor();
    await ti(zc, "ek-draw").waitFor();
    assert.equal(await ti(za, "ek-draw").count(), 0);
    assert.equal(await hand(za).count(), 9);
    assert.equal(await zw.getByLabel("公开退场风险").count(), 0);
    await photo(zc, zi + "-watcher-only-observed-depths");

    stage = "Zombie real Dig and whole same-room settlement";
    await ti(zc, "ek-draw").click();
    await ti(za, "ek-draw").click();
    await exact(zb, "深挖").first().click();
    await ti(zb, "ek-play").click();
    await exact(zc, "不响应").click();
    await exact(za, "不响应").click();
    await zb.getByLabel("仅你可见的深挖").waitFor();
    assert.equal(await zw.getByLabel("仅你可见的深挖").count(), 0);
    assert.equal(await za.getByLabel("仅你可见的深挖").count(), 0);
    await photo(zb, zi + "-dig-first-card-private");
    await exact(zb, "不留，摸下一张").click();
    await finish([za, zb, zc]);
    await ti(za, "ek-again").click();
    await ti(za, "ek-start").waitFor();
    assert.equal((await ti(za, "ek-code").textContent())!.trim(), zcode);
    assert.equal(await zw.getByLabel("仅你可见的窥察位置").count(), 0);
    for (const p of [za, zb, zc, zw]) {
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      );
      await p.close();
    }
    console.log(
      "PASS real three-seat " +
        zi +
        ": dead hand and legal NOW, no observer view, mandatory return, two private inserts; watcher reconnect, preserved real turns, Dig, settlement and same room",
    );
  }

  if (process.env.EK_VERIFY_GOOD === "1") {
    stage =
      "real Good vs Evil: private allocation, blind switch, ordinary danger resolution";
    await ti(h, "ek-edition").selectOption("goodEvil");
    assert.equal(
      await h.getByLabel("开局玩法").locator('option[value="short"]').count(),
      1,
    );
    await ti(h, "ek-start").click();
    await Promise.all([h, g].map((p) => ti(p, "ek-hand").waitFor()));
    await stop(on.proc);
    const file = join(on.root, "ek-preview-rooms", code + ".json");
    const saved = JSON.parse(readFileSync(file, "utf8"));
    assert.equal(saved.table.internal.edition, "goodEvil");
    const pile = saved.table.internal.pile as string[];
    const [a, b] = saved.table.privateZones.map(
      (x: { cards: string[] }) => x.cards,
    ) as string[][];
    const counts = () => pile.concat(a, b).slice().sort();
    const actual = counts();
    assert.equal(actual.length, 48);
    assert.equal(actual.filter((k) => k === "hazard").length, 1);
    assert.equal(actual.filter((k) => k === "armageddon").length, 3);
    assert.equal(
      actual.some((k) => k === "god" || k === "devil"),
      false,
    );
    const secured = new Map<string[], Set<number>>();
    const move = (to: string[], wanted: string, slot: number) => {
      const from = [pile, a, b].find((z) =>
        z.some((k, i) => k === wanted && !secured.get(z)?.has(i)),
      );
      assert(from, wanted + " is present in the actually dealt stock");
      const i = from.findIndex(
        (k, n) => k === wanted && !secured.get(from)?.has(n),
      );
      [from[i], to[slot]] = [to[slot], from[i]];
      if (!secured.has(to)) secured.set(to, new Set());
      secured.get(to)!.add(slot);
    };
    move(a, "armageddon", 1);
    move(a, "raise", 2);
    move(b, "armageddon", 1);
    const risk = pile.indexOf("hazard");
    if (risk === 0) [pile[0], pile[1]] = [pile[1], pile[0]];
    assert.deepEqual(counts(), actual);
    writeFileSync(file, JSON.stringify(saved));
    on = await service(true, on.port, on.root);
    await Promise.all(
      [h, g, watcher].map((p) => p.reload({ waitUntil: "domcontentloaded" })),
    );
    await Promise.all([h, g].map((p) => ti(p, "ek-hand").waitFor()));
    const button = (p: Page, name: string) =>
      p.getByRole("button", { name, exact: true });
    const pileText = (p: Page) =>
      p.locator(".ek-pile").first().locator("figcaption b").textContent();
    const beforeArms = await pileText(h);
    await button(h, "末日对决").first().click();
    await h.getByLabel("目标", { exact: true }).selectOption("1");
    await ti(h, "ek-play").click();
    await button(g, "不响应").click();
    await h.getByLabel("只有发起人知道").waitFor();
    assert.equal(await g.getByLabel("只有发起人知道").count(), 0);
    assert.equal(await watcher.getByLabel("只有发起人知道").count(), 0);
    await photo(h, "good-evil-private-assignment");
    await button(h, "神猫给自己").click();
    await button(g, "交换两张").waitFor();
    await h.reload({ waitUntil: "domcontentloaded" });
    await h.getByLabel("只有发起人知道").waitFor();
    assert.equal(await g.getByLabel("只有发起人知道").count(), 0);
    assert.equal(
      await h.getByRole("button", { name: "交换两张", exact: true }).count(),
      0,
    );
    await g.setViewportSize({ width: 360, height: 640 });
    assert(
      await g.evaluate(() => {
        const s = document
          .querySelector(".ek-turn strong")
          ?.getBoundingClientRect();
        const action = [...document.querySelectorAll(".ek-action")]
          .find((x) => x.textContent?.trim() === "交换两张")
          ?.getBoundingClientRect();
        return (
          !!s &&
          !!action &&
          action.height >= 44 &&
          action.bottom <= innerHeight + 1 &&
          !!document
            .elementFromPoint(s.left + s.width / 2, s.top + s.height / 2)
            ?.closest(".ek-turn")
        );
      }),
      "360高负荷善恶盲选不遮轮次、触点至少44px",
    );
    await photo(g, "good-evil-opponent-blind-choice-360");
    await button(g, "交换两张").click();
    await watcher.getByLabel("公开翻牌结果").waitFor();
    await h.getByText("对决遇到魔猫", { exact: true }).waitFor();
    await button(h, "使用保护").click();
    await ti(g, "ek-draw").waitFor();
    assert.equal(await h.getByLabel("放回位置").count(), 0);
    assert.equal(await pileText(h), beforeArms);
    assert.equal(await button(g, "神猫").count(), 1);
    assert.equal(await ti(watcher, "ek-hand").count(), 0);

    stage = "real Good vs Evil mimic, shared reveal, bottom choice";
    await button(g, "末日对决").first().click();
    await g.getByText("神猫不在牌垫", { exact: true }).waitFor();
    assert.equal(await ti(g, "ek-play").isEnabled(), false);
    await button(g, "末日对决").first().click();
    await button(g, "神猫").click();
    const opts = g.getByLabel("神猫模拟牌名");
    assert.equal(
      await opts
        .locator('option[value="block"],option[value="armageddon"]')
        .count(),
      0,
    );
    await opts.selectOption("reveal3");
    await ti(g, "ek-play").click();
    await button(h, "不响应").click();
    await Promise.all(
      [h, g, watcher].map((p) => p.getByLabel("所有人可见的顶牌").waitFor()),
    );
    const revealText = await g.getByLabel("所有人可见的顶牌").textContent();
    assert.equal(
      await watcher.getByLabel("所有人可见的顶牌").textContent(),
      revealText,
    );
    assert.equal(
      await h.getByLabel("所有人可见的顶牌").textContent(),
      revealText,
    );
    assert.equal(await button(g, "神猫").count(), 0);
    await watcher.getByText("神猫与魔猫均在垫上", { exact: true }).waitFor();
    await photo(g, "good-evil-all-see-reveal");
    await ti(g, "ek-draw").click();
    await ti(h, "ek-draw").waitFor();
    await button(h, "底牌抉择").first().click();
    await ti(h, "ek-play").click();
    await button(g, "不响应").click();
    await h.getByLabel("仅你可见的底牌").waitFor();
    assert.equal(await g.getByLabel("仅你可见的底牌").count(), 0);
    assert.equal(await watcher.getByLabel("仅你可见的底牌").count(), 0);
    await photo(h, "good-evil-private-bottom");
    await button(h, "把底牌移到顶").click();
    await finish([h, g]);
    await ti(h, "ek-again").click();
    await ti(h, "ek-start").waitFor();
    assert.equal((await ti(h, "ek-code").textContent())!.trim(), code);
    console.log(
      "PASS real Good vs Evil: initiator-only assignment and reload, blind switch, no new risk, God restricted mimic returns to mat, public reveal and private bottom, 360 geometry and same-room settlement",
    );
  }

  if (process.env.EK_VERIFY_RECIPE === "1") {
    stage =
      "two-seat printable Black Hole, only face-down/up risk then settlement";
    await ti(h, "ek-edition").selectOption("recipe");
    assert.equal(
      await ti(h, "ek-recipe").locator('option[value="black-hole"]').count(),
      0,
    );
    assert.equal(
      await ti(h, "ek-recipe")
        .locator('option[value="attack-of-the-attacks"]')
        .count(),
      0,
    );
    assert.equal(
      await ti(h, "ek-recipe").locator('option[value="custom"]').count(),
      0,
    );
    const bad = (await rpc(on.base, async (s) => {
      const joined = await s
        .timeout(4000)
        .emitWithAck("ek:join", { code, token });
      return s.timeout(4000).emitWithAck("ek:act", {
        code,
        version: joined.snapshot.version,
        command: {
          type: "START",
          options: { edition: "recipe", recipe: "black-hole" },
        },
      });
    })) as { ok: boolean; error: string };
    assert.equal(bad.ok, false);
    assert.match(bad.error, /人数不适用此配方/);
    await ti(h, "ek-recipe").selectOption("black-hole-duo-printable");
    await waitTestText(h, "ek-recipe-facts", "起手 7 张，不发保护");
    await photo(h, "recipe-printable-two-selection");
    await ti(h, "ek-start").click();
    await Promise.all([h, g].map((p) => ti(p, "ek-hand").waitFor()));
    await waitTestText(h, "ek-active-recipe", "全内爆 · 双人配方库");
    for (const p of [h, g])
      assert.equal(
        await ti(p, "ek-hand").locator("button.ek-card-button").count(),
        7,
      );
    assert.equal(await ti(watcher, "ek-hand").count(), 0);
    await stop(on.proc);
    const file = join(on.root, "ek-preview-rooms", code + ".json");
    const saved = JSON.parse(readFileSync(file, "utf8"));
    const pile = saved.table.internal.pile as string[];
    assert.equal(saved.table.internal.recipe.id, "black-hole-duo-printable");
    assert.equal(pile.length, 7);
    assert.equal(pile.filter((k) => k === "implodeDown").length, 1);
    assert.equal(
      pile.filter((k) => ["hazard", "recover"].includes(k)).length,
      0,
    );
    const risk = pile.indexOf("implodeDown");
    pile.unshift(...pile.splice(risk, 1));
    writeFileSync(file, JSON.stringify(saved));
    on = await service(true, on.port, on.root);
    await Promise.all(
      [h, g, watcher].map((p) => p.reload({ waitUntil: "domcontentloaded" })),
    );
    await Promise.all([h, g].map((p) => ti(p, "ek-hand").waitFor()));
    await ti(h, "ek-draw").click();
    await h.getByLabel("放回位置").selectOption("0");
    assert.equal(await g.getByLabel("放回位置").count(), 0);
    assert.equal(await ti(watcher, "ek-hand").count(), 0);
    await h.getByRole("button", { name: "翻明暗放", exact: true }).click();
    await g.getByRole("img", { name: "翻明内爆在牌顶" }).waitFor();
    await photo(g, "recipe-printable-real-top");
    await ti(g, "ek-draw").click();
    await Promise.all([h, g].map((p) => ti(p, "ek-result").waitFor()));
    await photo(g, "recipe-printable-settled");
    await ti(h, "ek-again").click();
    await ti(h, "ek-start").waitFor();
    assert.equal((await ti(h, "ek-code").textContent())!.trim(), code);
    console.log(
      "PASS real ordinary printable Black Hole duo: source-gated selection, no protection, one actual blind risk, exact snapshot recovery, private return then face-up risk, settlement",
    );

    stage = "ordinary downloadable attack recipe actually starts and settles";
    await ti(h, "ek-edition").selectOption("recipe");
    await ti(h, "ek-recipe").selectOption("attack-2-to-4-printable");
    await ti(h, "ek-start").click();
    await Promise.all([h, g].map((p) => ti(p, "ek-hand").waitFor()));
    await waitTestText(h, "ek-active-recipe", "追加接力");
    const info = (await rpc(on.base, (s) =>
      s.timeout(3500).emitWithAck("ek:join", { code, watch: true }),
    )) as {
      ok: boolean;
      snapshot: {
        info: { recipe: string; remaining: number };
        privateZone: unknown;
      };
    };
    assert.equal(info.ok, true);
    assert.deepEqual(
      [
        info.snapshot.info.recipe,
        info.snapshot.info.remaining,
        info.snapshot.privateZone,
      ],
      ["attack-2-to-4-printable", 27, null],
    );
    await finish([h, g]);
    await ti(h, "ek-again").click();
    await ti(h, "ek-start").waitFor();
    console.log(
      "PASS real ordinary downloaded Attack variant with its own catalog, 27 draw cards, finished and returned to same room",
    );
  }


  if (process.env.EK_VERIFY_LEGACY === "1") {
    stage =
      "sourced old Party print: true four-seat ordinary start and reconnect";
    const names = ["旧局甲", "旧局乙", "旧局丙", "旧局丁"];
    const tabs = await Promise.all(names.map((n) => page(n, on.base)));
    const [la, lb, lc, ld] = tabs;
    await ordinaryEntry(la);
    await ti(la, "ek-create").click();
    await ti(la, "ek-room").waitFor();
    const legacyCode = (await ti(la, "ek-code").textContent())!.trim();
    for (const [n, p] of tabs.entries()) {
      if (n === 0) continue;
      await hallJoin(p, on.base, legacyCode);
      await ti(p, "ek-sit").click();
      await la
        .locator(".ek-seats")
        .getByText(names[n], { exact: true })
        .waitFor();
    }
    await ti(la, "ek-edition").selectOption("partySlapReverse");
    await ti(la, "ek-start").click();
    await Promise.all(tabs.map((p) => ti(p, "ek-hand").waitFor()));
    await stop(on.proc);
    const file = join(on.root, "ek-preview-rooms", legacyCode + ".json");
    const saved = JSON.parse(readFileSync(file, "utf8"));
    const pile = saved.table.internal.pile as string[];
    const hands = saved.table.privateZones.map(
      (zone: { cards: string[] }) => zone.cards,
    ) as string[][];
    const stock = () => [pile, ...hands].flat().slice().sort();
    const actual = stock();
    assert.equal(saved.table.internal.edition, "partySlapReverse");
    assert.equal(actual.length, 72);
    assert.equal(actual.filter((k) => k === "hazard").length, 3);
    assert.equal(actual.filter((k) => k === "reverse").length, 4);
    const locked = new Map<string[], Set<number>>();
    function place(to: string[], slot: number, wanted: string) {
      if (to[slot] !== wanted) {
        const zone = [pile, ...hands].find((xs) =>
          xs.some((k, i) => k === wanted && !locked.get(xs)?.has(i)),
        );
        assert(zone, wanted + " must be in real dealt inventory");
        const i = zone.findIndex(
          (k, n) => k === wanted && !locked.get(zone)?.has(n),
        );
        [to[slot], zone[i]] = [zone[i], to[slot]];
      }
      if (!locked.has(to)) locked.set(to, new Set());
      locked.get(to)!.add(slot);
    }
    // Reorder only actually present cards on the local test store; no cards
    // injected, turn/credentials/config unchanged, never a fixed live seed.
    const five = ["scan", "mix", "cat1", "request", "advance"];
    place(hands[0], 1, "targeted");
    five.forEach((k, i) => place(hands[0], i + 2, k));
    place(hands[2], 1, "advance");
    place(hands[2], 2, "targeted3");
    place(hands[1], 1, "reverse");
    for (let n = 0; n < 3; n++) {
      if (pile[n] === "hazard") {
        const i = pile.findIndex((c, index) => index >= 3 && c !== "hazard");
        assert(i >= 3);
        [pile[n], pile[i]] = [pile[i], pile[n]];
      }
    }
    assert.deepEqual(actual, stock());
    writeFileSync(file, JSON.stringify(saved));
    on = await service(true, on.port, on.root);
    await Promise.all(
      tabs.map((p) => p.reload({ waitUntil: "domcontentloaded" })),
    );
    await Promise.all(tabs.map((p) => ti(p, "ek-hand").waitFor()));
    const action = (p: Page, name: string) =>
      p.getByRole("button", { name, exact: true });
    const readVersion = async (p: Page) =>
      Number(await ti(p, "ek-room").getAttribute("data-version"));
    async function clickMove(p: Page, button: ReturnType<typeof action>) {
      const v = await readVersion(p);
      await button.click();
      await Promise.all(tabs.map((t) => waitVersion(t, v)));
    }
    async function waitForCounterFrom(order: Page[]) {
      for (const p of order) await clickMove(p, action(p, "不响应"));
    }
    async function single(p: Page, name: string, target?: number) {
      await ti(p, "ek-hand")
        .getByRole("button", { name, exact: true })
        .first()
        .click();
      if (target !== undefined)
        await p
          .getByLabel("目标", { exact: true })
          .selectOption(String(target));
      await clickMove(p, ti(p, "ek-play"));
    }

    stage =
      "old targeted double, skipping one, transferring triple, reverse keeps debt";
    await single(la, "指定追加", 2);
    await waitForCounterFrom([lb, lc, ld]);
    await lc.getByText("还需 2 手", { exact: true }).waitFor();
    await ti(lc, "ek-draw").waitFor();
    await single(lc, "跳过");
    await waitForCounterFrom([ld, la, lb]);
    assert.equal(await lc.getByText(/还需 [2-9] 手/).count(), 0);
    await single(lc, "定向三手", 1);
    await waitForCounterFrom([ld, la, lb]);
    await lb.getByText("还需 4 手", { exact: true }).waitFor();
    await photo(lb, "old-target-debt-four");
    await single(lb, "反向");
    await waitForCounterFrom([lc, ld, la]);
    await lb.getByText("还需 3 手", { exact: true }).waitFor();
    await lb.getByText("旧定向 · 逆向", { exact: true }).waitFor();
    for (let i = 0; i < 3; i++) await clickMove(lb, ti(lb, "ek-draw"));
    await ti(la, "ek-draw").waitFor();

    stage = "old five distinct confirmed response and real sole claimant";
    for (const title of ["看牌", "洗牌", "白袜猫", "要牌", "跳过"]) {
      await ti(la, "ek-hand")
        .getByRole("button", { name: title, exact: true })
        .first()
        .click();
    }
    await action(la, "打出五张不同名").waitFor();
    await clickMove(la, ti(la, "ek-play"));
    await waitForCounterFrom([lb, lc, ld]);
    const discard = la.getByLabel("弃牌选择");
    await discard.waitFor();
    for (const p of [lb, lc, ld])
      assert.equal(await p.getByLabel("弃牌选择").count(), 0);
    await discard.selectOption("targeted3");
    await photo(la, "old-five-select-discard");
    await clickMove(la, action(la, "取回所选牌"));
    await ti(la, "ek-hand")
      .getByRole("button", { name: "定向三手", exact: true })
      .waitFor();
    assert.equal(await ti(la, "ek-draw").isEnabled(), true);
    await finish(tabs);
    await photo(la, "old-ordinary-settlement");
    await ti(la, "ek-again").click();
    await ti(la, "ek-start").waitFor();
    assert.equal((await ti(la, "ek-code").textContent())!.trim(), legacyCode);
    console.log(
      "PASS true four-seat legacy Slap with Reverse: exact dealt stock, reconnect, targeted double, skip one, triple debt, reverse retains remaining debt, exclusively reclaim after five distinct, settlement",
    );

    for (const [edition, title] of [
      ["partySlapNoReverse", "旧定向 · 无反转"],
      ["party122Attack", "旧顺位 · 122"],
    ] as const) {
      stage = "older ordinary " + edition;
      await ti(la, "ek-edition").selectOption(edition);
      await ti(la, "ek-start").click();
      await Promise.all(tabs.map((p) => ti(p, "ek-hand").waitFor()));
      await la.getByText(title, { exact: true }).waitFor();
      for (const p of tabs)
        assert.equal(
          await ti(p, "ek-hand")
            .getByRole("button", { name: "反向", exact: true })
            .count(),
          0,
        );
      await finish(tabs);
      await ti(la, "ek-again").click();
      await ti(la, "ek-start").waitFor();
      assert.equal((await ti(la, "ek-code").textContent())!.trim(), legacyCode);
      console.log(
        "PASS true four-seat legacy ordinary (" +
          edition +
          "): official setup, no Reverse, settlement and same-room replay",
      );
    }
  }

  if (process.env.EK_VERIFY_LIFECYCLE === "1") {
    stage =
      "real ordinary response responsibility while an unrelated seat disconnects";
    const oa = await page("回合发起人", on.base);
    const ob = await page("应答原座", on.base);
    const oc = await page("抵消原座", on.base);
    await ordinaryEntry(oa);
    await ti(oa, "ek-create").click();
    await ti(oa, "ek-room").waitFor();
    const current = (await ti(oa, "ek-code").textContent())!.trim();
    for (const [p, name] of [
      [ob, "应答原座"],
      [oc, "抵消原座"],
    ] as const) {
      await hallJoin(p, on.base, current);
      await ti(p, "ek-sit").click();
      await oa.locator(".ek-seats").getByText(name, { exact: true }).waitFor();
    }
    await ti(oa, "ek-start").click();
    await Promise.all([oa, ob, oc].map((p) => ti(p, "ek-hand").waitFor()));
    await stop(on.proc);
    const file = join(on.root, "ek-preview-rooms", current + ".json");
    const saved = JSON.parse(readFileSync(file, "utf8"));
    const pile = saved.table.internal.pile as string[];
    const [a, b, c] = saved.table.privateZones.map(
      (v: { cards: string[] }) => v.cards,
    ) as string[][];
    const inventory = () => pile.concat(a, b, c).slice().sort();
    const actual = inventory();
    function bring(to: string[], wanted: string, i: number) {
      const src = [pile, a, b, c].find((z) => z.includes(wanted));
      assert(src, wanted + " in the actual dealt pool");
      const n = src.indexOf(wanted);
      [to[i], src[n]] = [src[n], to[i]];
    }
    bring(a, "scan", 1);
    bring(c, "block", 1);
    assert.deepEqual(inventory(), actual);
    writeFileSync(file, JSON.stringify(saved));
    on = await service(true, on.port, on.root);
    const url = on.base + "/?game=ek&room=" + current;
    await Promise.all(
      [oa, ob, oc].map((p) => p.goto(url, { waitUntil: "domcontentloaded" })),
    );
    await Promise.all([oa, ob, oc].map((p) => ti(p, "ek-hand").waitFor()));
    const btn = (p: Page, name: string) =>
      p.getByRole("button", { name, exact: true });
    const version = async (p: Page) =>
      Number(await ti(p, "ek-room").getAttribute("data-version"));
    await btn(oa, "看牌").first().click();
    await ti(oa, "ek-play").click();
    await btn(ob, "不响应").waitFor();
    await oa.goto(on.base, { waitUntil: "domcontentloaded" });
    await ob
      .locator(".ek-seat")
      .filter({ hasText: "回合发起人" })
      .getByText("暂离", { exact: true })
      .waitFor();
    assert.equal(
      await ob.getByText("等待原座回房", { exact: true }).count(),
      0,
    );
    assert.equal(await btn(ob, "不响应").isEnabled(), true);
    await photo(ob, "qa-ordinary-initiator-absent-responder-can-act");
    await ob.goto(on.base, { waitUntil: "domcontentloaded" });
    await oc.getByText("等待原座回房", { exact: true }).waitFor();
    await oc.getByText(/等 应答原座 回到原座/).waitFor();
    assert.equal(await btn(oc, "使用抵消").isEnabled(), true);
    await photo(oc, "qa-ordinary-required-seat-away-legal-counter");
    const beforeCounter = await version(oc);
    await btn(oc, "使用抵消").click();
    await waitVersion(oc, beforeCounter);
    await oa.goto(url, { waitUntil: "domcontentloaded" });
    await btn(oa, "不响应").click();
    await ob.goto(url, { waitUntil: "domcontentloaded" });
    await btn(ob, "不响应").waitFor();
    const beforeReply = await version(ob);
    await Promise.all([
      btn(ob, "不响应").dispatchEvent("click"),
      btn(ob, "不响应").dispatchEvent("click"),
    ]);
    await waitVersion(oa, beforeReply);
    await ti(oa, "ek-draw").waitFor();
    assert.equal(await version(oa), beforeReply + 1);
    assert.equal(await btn(oa, "看我的牌顶").count(), 0);
    await photo(oa, "qa-ordinary-return-and-single-late-receipt");
    await Promise.all([oa, ob, oc].map((p) => p.close()));
    console.log(
      "PASS QA real ordinary: absent initiator cannot block live responder; missing responder shows correct seat; legal counter, reconnect and duplicate late click commit only once",
    );
  }

  if (process.env.EK_VERIFY_ASSIST === "1") {
    stage = "first-release actual human, fixed response and bot";
    const bh = await page("人机房主", on.base), bg = await page("计时房客", on.base);
    for (const x of [bh, bg]) await x.setViewportSize({ width: 390, height: 844 });
    const button = (x: Page, name: string) => x.getByRole("button", { name, exact: true });
    const readVersion = async (x: Page) => Number(await ti(x, "ek-room").getAttribute("data-version"));
    const clock = (x: Page) => ti(x, "ek-clock");
    const deadline = async (x: Page) => Number(await clock(x).getAttribute("data-deadline"));
    const hand = (x: Page) => ti(x, "ek-hand").locator(".ek-card-button").allTextContents();
    await ordinaryEntry(bh);
    await ti(bh, "ek-create").click();
    await ti(bh, "ek-start").waitFor();
    const id = (await ti(bh, "ek-code").textContent())!.trim();
    const url = on.base + "/?game=ek&room=" + id;
    await photo(bh, "first-release-bot-ordinary-lobby-host-390");
    await ti(bh, "ek-add-bot").click();
    await ti(bh, "ek-remove-bot").waitFor();
    assert(await ti(bh, "ek-start").isEnabled());
    await ti(bh, "ek-remove-bot").click();
    await ti(bh, "ek-remove-bot").waitFor({ state: "detached" });
    assert.equal(await ti(bh, "ek-start").isEnabled(), false);
    await ti(bh, "ek-add-bot").click();
    await ti(bh, "ek-remove-bot").waitFor();
    await hallJoin(bg, on.base, id);
    await ti(bg, "ek-sit").click();
    await bh.locator(".ek-seats").getByText("计时房客", { exact: true }).waitFor();
    assert.equal(await ti(bg, "ek-add-bot").count(), 0);
    await photo(bg, "first-release-bot-ordinary-lobby-guest-390");
    const modes = await ti(bh, "ek-edition").locator("option").evaluateAll(list => list.map(x => (x as HTMLOptionElement).value));
    assert(!modes.includes("streaking") && !modes.includes("barking"));
    await ti(bh, "ek-edition").selectOption("recipe");
    assert.deepEqual(await ti(bh, "ek-recipe").locator("option").evaluateAll(list => list.map(x => (x as HTMLOptionElement).value)),
      ["attack-2-to-4-printable", "lightning-kittens"]);
    await ti(bh, "ek-edition").selectOption("original");
    await ti(bh, "ek-start").click();
    await Promise.all([bh, bg].map(x => ti(x, "ek-hand").waitFor()));

    await stop(on.proc);
    const path = join(on.root, "ek-preview-rooms", id + ".json");
    const actual = JSON.parse(readFileSync(path, "utf8"));
    const pile = actual.table.internal.pile as string[];
    const [a, g, bot] = actual.table.privateZones.map((h: { cards: string[] }) => h.cards) as string[][];
    const assets = [a, g, bot, pile];
    const inventory = () => assets.flat().sort();
    const stocks = inventory();
    function moveCard(to: string[], at: number, card: string, skip: [string[], number][] = []) {
      if (to[at] === card) return;
      for (const from of assets) {
        const i = from.findIndex((c, j) => c === card && !skip.some(([z, k]) => z === from && k === j));
        if (i < 0) continue;
        [to[at], from[i]] = [from[i], to[at]];
        return;
      }
      assert.fail(card + " not in rightful inventory");
    }
    assert.deepEqual(actual.table.seats.map((seat: { bot?: boolean }) => !!seat.bot), [false, false, true]);
    moveCard(a, 1, "request");
    moveCard(a, 2, "request", [[a, 1]]);
    moveCard(bot, 1, "block");
    moveCard(bot, 2, "recover", [[bot, 0]]);
    for (const i of bot.flatMap((c, i) => c === "block" && i !== 1 ? [i] : [])) {
      const p = pile.findIndex(c => !["block", "hazard", "recover"].includes(c));
      assert(p >= 0);
      [bot[i], pile[p]] = [pile[p], bot[i]];
    }
    moveCard(pile, 2, "hazard");
    const otherHazard = pile.findIndex((c, i) => i < 2 && c === "hazard");
    if (otherHazard >= 0) {
      const k = pile.findIndex((c, i) => i > 2 && c !== "hazard");
      assert(k > 2);
      [pile[otherHazard], pile[k]] = [pile[k], pile[otherHazard]];
    }
    assert.deepEqual(inventory(), stocks);
    writeFileSync(path, JSON.stringify(actual));
    on = await service(true, on.port, on.root);

    let delayNextMs = 0, delayed = 0;
    await bg.routeWebSocket("**/socket.io/**", ws => {
      const remote = ws.connectToServer();
      ws.onMessage(payload => {
        if (typeof payload === "string" && payload.includes('"ek:act"') && delayNextMs) {
          const delay = delayNextMs;
          delayNextMs = 0; delayed++;
          setTimeout(() => remote.send(payload), delay);
        } else remote.send(payload);
      });
    });
    await Promise.all([bh, bg].map(x => x.goto(url, { waitUntil: "domcontentloaded" })));
    await Promise.all([bh, bg].map(x => ti(x, "ek-hand").waitFor()));
    const observer = await page("只看时钟", url);
    await clock(observer).waitFor();
    assert.equal(await ti(observer, "ek-hand").count(), 0);
    const startUntil = await deadline(bh);
    await bg.reload({ waitUntil: "domcontentloaded" });
    await clock(bg).waitFor();
    assert.equal(await deadline(bg), startUntil);
    assert.equal(await deadline(observer), startUntil);
    async function favor() {
      await button(bh, "要牌").first().click();
      await bh.getByLabel("目标", { exact: true }).selectOption("2");
      await ti(bh, "ek-play").click();
      await button(bg, "不响应").waitFor();
    }
    await favor();
    const firstUntil = await deadline(bh);
    assert.equal(await deadline(bg), firstUntil);
    assert.equal(await deadline(observer), firstUntil);
    await button(bg, "不响应").click();
    await button(bh, "不响应").waitFor();
    assert((await deadline(bh)) > firstUntil);
    await photo(bh, "first-release-bot-counter-390");
    await button(bh, "不响应").click();
    await button(bg, "不响应").click();
    await ti(bh, "ek-draw").waitFor();

    await favor();
    const nextUntil = await deadline(bg);
    assert.equal(await deadline(bh), nextUntil);
    assert.equal(await deadline(observer), nextUntil);
    await photo(bg, "first-release-responsive-countdown-390");
    await bg.waitForFunction(until => Date.now() >= until - 1_100, nextUntil, { timeout: 19_000 });
    delayNextMs = 2_100;
    await button(bg, "不响应").click();
    await bg.getByText("牌桌已更新", { exact: true }).waitFor({ timeout: 8_000 });
    assert.equal(delayed, 1);
    await ti(bh, "ek-draw").waitFor();
    // A private donation changed the host's own count once; no spectator hand.
    assert.equal((await hand(bh)).length, 7);
    assert.equal((await hand(bg)).length, 8);
    assert.equal(await ti(observer, "ek-hand").count(), 0);
    assert.equal((await observer.locator("body").textContent())!.includes("秘密插入位置"), false);

    const startMark = await readVersion(bh);
    await ti(bh, "ek-draw").click();
    await ti(bg, "ek-draw").click();
    await bh.waitForFunction(ver => +(document.querySelector('[data-testid="ek-room"]')?.getAttribute("data-version") ?? 0) >= ver + 5,
      startMark, { timeout: 12_000 });
    await ti(bh, "ek-draw").waitFor();
    assert.equal(await bh.getByLabel("放回位置").count(), 0);
    assert.equal(await bg.getByLabel("放回位置").count(), 0);
    assert.equal(await observer.getByLabel("放回位置").count(), 0);
    assert.equal((await hand(bh)).length, 8);
    await photo(bh, "first-release-bot-inserted-private-390");
    const untouchedUntil = await deadline(bh);
    const stableVersion = await readVersion(observer);
    await Promise.all([bh, bg].map(x => x.goto(on.base, { waitUntil: "domcontentloaded" })));
    await observer.waitForFunction(() => document.querySelector('[data-testid="ek-clock"]')?.getAttribute("data-deadline") === "paused");
    await delays(1_600);
    assert.equal(await readVersion(observer), stableVersion);
    await bh.goto(url, { waitUntil: "domcontentloaded" });
    await ti(bh, "ek-draw").waitFor();
    assert.equal(await readVersion(bh), stableVersion);
    assert((await deadline(bh)) >= untouchedUntil + 1_000);
    assert((await deadline(bh)) <= Date.now() + 90_000);
    assert((await bh.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)));
    assert((await bg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)));
    console.log("PASS real ordinary mobile: host-only bots, fixed shared response time, bot Nope + private give/defuse/reinsert, weak-network late pass once, observer privacy, all-humans pause and same-room refresh");

    stage = "real PartyShell optional bot, same mother and no bot awards";
    const bp = await page("仅一真人派对", on.base + "/?party=new");
    await bp.setViewportSize({ width: 390, height: 844 });
    await bp.locator(".party-lobby").waitFor();
    const mother = new URL(bp.url()).searchParams.get("party")!;
    const pToken = await bp.evaluate(c => localStorage.getItem("party:" + c), mother);
    assert(pToken);
    await bp.locator('.party-games button[data-game="ek"]').click();
    const selector = bp.locator('.party-detail input[type="checkbox"]');
    assert(await selector.isChecked());
    await bp.locator(".party-start-button").click();
    await brief(bp);
    await ti(bp, "ek-start").waitFor();
    const kid = (await ti(bp, "ek-code").textContent())!.trim();
    assert(await ti(bp, "ek-start").isEnabled());
    assert.equal(await ti(bp, "ek-remove-bot").count(), 1);
    await photo(bp, "first-release-party-bot-lobby-host-390");
    await ti(bp, "ek-edition").selectOption("recipe");
    await ti(bp, "ek-recipe").selectOption("lightning-kittens");
    await ti(bp, "ek-start").click();
    await ti(bp, "ek-hand").waitFor();
    assert.equal((await hand(bp)).length, 2);
    await photo(bp, "first-release-party-bot-board-host-390");
    await finish([bp]);
    await bp.locator("details.party-result > summary").waitFor();
    await photo(bp, "first-release-party-bot-finish-host-390");
    // Verify the actual persisted, synthetic parent once its award appears.
    // A different socket cannot use sync without joining; don't evict the UI seat.
    const summary = JSON.parse(readFileSync(join(on.root, "party-rooms", mother + ".json"), "utf8")) as {
      members: {name: string,id: string}[]; status: { awards: Record<string,number>; seatMemberIds: string[] }
    };
    assert(summary.status.awards);
    assert.equal(summary.members.length, 1);
    assert.deepEqual(summary.status.seatMemberIds, summary.members.map(x => x.id));
    assert.deepEqual(Object.keys(summary.status.awards), summary.members.map(x => x.id));
    await bp.locator("details.party-result > summary").click();
    await button(bp, "同一批人再来").click();
    await brief(bp);
    await ti(bp, "ek-start").waitFor();
    assert.notEqual((await ti(bp, "ek-code").textContent())!.trim(), kid);
    assert.equal(new URL(bp.url()).searchParams.get("party"), mother);
    assert.equal(await ti(bp, "ek-remove-bot").count(), 1);
    console.log("PASS actual PartyShell bot fill, human-only mother room awards, same-party replay, bot retained");
    stage = "actual 90-second default draw and returning hand";
    const liveUntil = await deadline(bh);
    await bh.waitForFunction(ver => +(document.querySelector('[data-testid="ek-room"]')?.getAttribute("data-version") ?? 0) > ver,
      stableVersion, { timeout: Math.max(10_000, liveUntil - Date.now() + 8_000) });
    assert(Date.now() >= liveUntil - 1_000);
    await bh.getByText(/已替人机房主处理一步/).waitFor();
    await bg.goto(url, { waitUntil: "domcontentloaded" });
    await ti(bg, "ek-hand").waitFor();
    await photo(bh, "first-release-timeout-after-90s-host-390");
    console.log("PASS actual unshortened 90-second human deadline executes one normal server draw");
    await Promise.all([bh, bg, bp, observer].map(x => x.context().close()));
  }

  stage = "party one-seat lobby and real child locator";
  const p = await page("派房主", on.base + "/?party=new");
  await p.locator(".party-lobby").waitFor();
  const parent = new URL(p.url()).searchParams.get("party");
  assert(parent);
  await p.locator('.party-games button[data-game="ek"]').click();
  await p.locator(".party-detail").waitFor();
  const optionalBot = p.locator('.party-detail input[type="checkbox"]');
  assert.equal(await optionalBot.count(), 1);
  await optionalBot.setChecked(false);
  await photo(p, "party-detail");
  await p.locator(".party-detail .party-start-button").click();
  await brief(p);
  await ti(p, "ek-room").waitFor();
  const child = (await ti(p, "ek-code").textContent())!.trim();
  assert.equal(await ti(p, "ek-start").isEnabled(), false);
  const pg = await page("派房客", on.base);
  await hallJoin(pg, on.base, child);
  await brief(pg);
  await ti(pg, "ek-room").waitFor();
  assert.equal(await ti(pg, "ek-code").textContent(), child);
  assert.equal(new URL(pg.url()).searchParams.get("party"), parent);
  await ti(p, "ek-edition").selectOption("party120");
  await ti(p, "ek-start").click();
  await Promise.all([p, pg].map((x) => ti(x, "ek-hand").waitFor()));
  assert.equal(
    (await (await echo(on.base, child)).json()).url,
    "/?party=" + parent,
  );
  assert.equal(
    (await (await fetch(on.base + "/api/find-room?code=" + child)).json())
      .party,
    parent,
  );
  const waiting = await page("候场丙", on.base + "/?party=" + parent);
  await waiting.locator(".party-wait").waitFor();
  assert.equal(await ti(waiting, "ek-hand").count(), 0);
  const spy = (await rpc(on.base, (s) =>
    s.timeout(3500).emitWithAck("ek:join", { code: child, watch: true }),
  )) as { ok: boolean; snapshot: { privateZone: unknown } };
  assert.equal(spy.ok, true);
  assert.equal(spy.snapshot.privateZone, null);
  const pgCards = (
    await ti(pg, "ek-hand").locator("button").allTextContents()
  ).join("|");
  await hallJoin(pg, on.base, child);
  await brief(pg);
  await ti(pg, "ek-hand").waitFor();
  assert.equal(
    (await ti(pg, "ek-hand").locator("button").allTextContents()).join("|"),
    pgCards,
  );
  await photo(p, "party-host-board");
  await photo(pg, "party-guest-returned");
  await finish([p, pg]);
  await photo(p, "party-settled");
  await p.locator("details.party-result > summary").click();
  await p.getByRole("button", { name: "同一批人再来", exact: true }).click();
  await brief(p);
  await ti(p, "ek-start").waitFor();
  const next = (await ti(p, "ek-code").textContent())!.trim();
  assert.notEqual(next, child);
  assert.equal(new URL(p.url()).searchParams.get("party"), parent);
  assert.equal(await ti(waiting, "ek-hand").count(), 0);
  console.log(
    "PASS real PartyShell single seat → add seat → locator returns mother/same child/token → no standby hand → settlement → new child of same party",
  );

  if (process.env.EK_VERIFY_IMPLODING === "1") {
    stage = "real PartyShell independent Imploding mode and replay";
    await ti(p, "ek-edition").selectOption("imploding");
    await ti(p, "ek-start").click();
    await Promise.all([p, pg].map((x) => ti(x, "ek-hand").waitFor()));
    await p.getByText("内爆 · 顺向", { exact: true }).waitFor();
    await finish([p, pg]);
    await p.locator("details.party-result > summary").click();
    await p.getByRole("button", { name: "同一批人再来", exact: true }).click();
    await brief(p);
    await ti(p, "ek-start").waitFor();
    assert.notEqual((await ti(p, "ek-code").textContent())?.trim(), next);
    assert.equal(new URL(p.url()).searchParams.get("party"), parent);
    assert.equal(await ti(waiting, "ek-hand").count(), 0);
    console.log(
      "PASS real PartyShell Imploding mode also deals, settles and replays with the same participants",
    );
  }



  for (const [zi, enabled, badge] of [
    ["zombie", process.env.EK_VERIFY_ZOMBIE, "独立复归 · 2025"],
    ["fourth", process.env.EK_VERIFY_FOURTH, "复归小扩 22 · 2024"],
    ["nsfwRules", process.env.EK_VERIFY_FOURTH, "56 张同规则盒 · 2024"],
  ] as const) {
    if (enabled !== "1") continue;
    stage = "real PartyShell verified mode " + zi;
    await ti(p, "ek-edition").selectOption(zi);
    if (zi === "fourth" || zi === "nsfwRules")
      await p.getByLabel("开局玩法").selectOption("short");
    await ti(p, "ek-start").click();
    await Promise.all([p, pg].map((x) => ti(x, "ek-hand").waitFor()));
    await p.getByText(badge, { exact: true }).waitFor();
    if (zi !== "zombie") {
      const child = (await ti(p, "ek-code").textContent())!.trim();
      const j = (await rpc(on.base, (s) =>
        s.timeout(3500).emitWithAck("ek:join", { code: child, watch: true }),
      )) as {
        ok: boolean;
        snapshot: {
          info: { remaining: number; short: boolean };
          privateZone: unknown;
        };
      };
      const expected = zi === "fourth" ? 16 : 24;
      assert.deepEqual(
        [
          j.ok,
          j.snapshot.info.remaining,
          j.snapshot.info.short,
          j.snapshot.privateZone,
        ],
        [true, expected, true, null],
      );
      await photo(pg, zi + "-two-short-party");
    }
    assert.equal(await ti(waiting, "ek-hand").count(), 0);
    await finish([p, pg]);
    await p.locator("details.party-result > summary").click();
    await p.getByRole("button", { name: "同一批人再来", exact: true }).click();
    await brief(p);
    await ti(p, "ek-start").waitFor();
    assert.equal(new URL(p.url()).searchParams.get("party"), parent);
    assert.equal(await ti(waiting, "ek-hand").count(), 0);
    console.log(
      "PASS real PartyShell " +
        zi +
        ": own two-seat deal, settle and same-party replay",
    );
  }

  if (process.env.EK_VERIFY_GOOD === "1") {
    stage = "real PartyShell standalone Good vs Evil mode";
    await ti(p, "ek-edition").selectOption("goodEvil");
    await ti(p, "ek-start").click();
    await Promise.all([p, pg].map((x) => ti(x, "ek-hand").waitFor()));
    await p.getByText("独立善恶 · 2025", { exact: true }).waitFor();
    assert.equal(await ti(waiting, "ek-hand").count(), 0);
    await finish([p, pg]);
    await p.locator("details.party-result > summary").click();
    await p.getByRole("button", { name: "同一批人再来", exact: true }).click();
    await brief(p);
    await ti(p, "ek-start").waitFor();
    assert.equal(new URL(p.url()).searchParams.get("party"), parent);
    assert.equal(await ti(waiting, "ek-hand").count(), 0);
    console.log(
      "PASS real PartyShell standalone Good vs Evil same settings and party replay",
    );
  }

  if (process.env.EK_VERIFY_RECIPE === "1") {
    stage = "true PartyShell recipe whose initial hand is two";
    await ti(p, "ek-edition").selectOption("recipe");
    await ti(p, "ek-recipe").selectOption("lightning-kittens");
    await ti(p, "ek-start").click();
    await Promise.all([p, pg].map((x) => ti(x, "ek-hand").waitFor()));
    await waitTestText(p, "ek-active-recipe", "闪电局 · 网页");
    for (const t of [p, pg])
      assert.equal(
        await ti(t, "ek-hand").locator(".ek-card-button").count(),
        2,
      );
    assert.equal(await ti(waiting, "ek-hand").count(), 0);
    await photo(pg, "recipe-fast-true-party");
    await finish([p, pg]);
    await p.locator("details.party-result > summary").click();
    await p.getByRole("button", { name: "同一批人再来", exact: true }).click();
    await brief(p);
    await ti(p, "ek-start").waitFor();
    assert.equal(new URL(p.url()).searchParams.get("party"), parent);
    assert.equal(await ti(waiting, "ek-hand").count(), 0);
    console.log(
      "PASS normal PartyShell recipe: Lightning with two starting cards, standby sees none, settlement/replay under same party",
    );
  }

  if (process.env.EK_VERIFY_LEGACY === "1") {
    for (const [edition, label] of [
      ["partySlapReverse", "旧定向 · 顺向"],
      ["partySlapNoReverse", "旧定向 · 无反转"],
      ["party122Attack", "旧顺位 · 122"],
    ] as const) {
      stage = "true PartyShell legacy " + edition;
      await ti(p, "ek-edition").selectOption(edition);
      await ti(p, "ek-start").click();
      await Promise.all([p, pg].map((x) => ti(x, "ek-hand").waitFor()));
      await p.getByText(label, { exact: true }).waitFor();
      assert.equal(await ti(waiting, "ek-hand").count(), 0);
      await finish([p, pg]);
      await p.locator("details.party-result > summary").click();
      await p
        .getByRole("button", { name: "同一批人再来", exact: true })
        .click();
      await brief(p);
      await ti(p, "ek-start").waitFor();
      assert.equal(new URL(p.url()).searchParams.get("party"), parent);
      assert.equal(await ti(waiting, "ek-hand").count(), 0);
      console.log(
        "PASS real PartyShell legacy " +
          edition +
          ": two-seat marked subset, settlement and same-party replay; standby remains private",
      );
    }
  }

  if (process.env.EK_VERIFY_LIFECYCLE === "1") {
    stage =
      "real PartyShell same seated tokens after guest and host pause and refresh";
    await brief(p);
    await brief(pg);
    await ti(p, "ek-edition").selectOption("party120");
    await ti(p, "ek-start").click();
    await Promise.all([p, pg].map((x) => ti(x, "ek-hand").waitFor()));
    const activeCode = (await ti(p, "ek-code").textContent())!.trim();
    const allCards = (x: Page) =>
      ti(x, "ek-hand")
        .locator(".ek-card-button")
        .evaluateAll((els) => els.map((el) => el.getAttribute("aria-label")));
    const hostCards = await allCards(p);
    const guestCards = await allCards(pg);
    const lobby = on.base + "/?party=" + parent;
    const resume = async (x: Page) => {
      await ti(x, "ek-party-resume").click();
      await ti(x, "ek-hand").waitFor();
      assert.equal((await ti(x, "ek-code").textContent())!.trim(), activeCode);
    };
    await ti(pg, "ek-party-pause").click();
    await ti(pg, "ek-party-resume").waitFor();
    assert.equal(pg.url(), lobby);
    assert.equal(await ti(pg, "ek-hand").count(), 0);
    assert.equal(await ti(waiting, "ek-hand").count(), 0);
    assert.deepEqual(await allCards(p), hostCards);
    await photo(pg, "qa-guest-pause-room-remains-live");
    await pg.reload({ waitUntil: "domcontentloaded" });
    await ti(pg, "ek-party-resume").waitFor();
    assert.equal(await ti(pg, "ek-hand").count(), 0);
    await resume(pg);
    assert.deepEqual(await allCards(pg), guestCards);
    await ti(p, "ek-party-pause").click();
    await ti(p, "ek-party-resume").waitFor();
    assert.equal(p.url(), lobby);
    assert.deepEqual(await allCards(pg), guestCards);
    assert.equal(await ti(p, "ek-hand").count(), 0);
    await photo(p, "qa-host-pause-alone");
    await resume(p);
    assert.deepEqual(await allCards(p), hostCards);
    assert.deepEqual(await allCards(pg), guestCards);

    stage =
      "render actual host-only confirmation and return all three party views";
    assert.equal(await ti(pg, "ek-party-manage").count(), 0);
    assert.equal(await ti(pg, "ek-party-end").count(), 0);
    await p.setViewportSize({ width: 360, height: 640 });
    await ti(p, "ek-party-manage").click();
    await ti(p, "ek-party-end").click();
    await p.getByRole("dialog", { name: "确认结束全桌" }).waitFor();
    assert.equal(await ti(pg, "ek-hand").count(), 1);
    assert.equal(await ti(waiting, "ek-hand").count(), 0);
    await photo(p, "qa-explicit-host-end-confirmation");
    await p.getByRole("button", { name: "继续这局", exact: true }).click();
    assert.equal(
      await p.getByRole("dialog", { name: "确认结束全桌" }).count(),
      0,
    );
    assert.deepEqual(await allCards(p), hostCards);
    assert.deepEqual(await allCards(pg), guestCards);
    await ti(p, "ek-party-end").click();
    await ti(p, "ek-party-confirm-end").click();
    for (const x of [p, pg, waiting]) {
      await x.locator(".party-lobby").waitFor();
      assert.equal(new URL(x.url()).searchParams.get("party"), parent);
      assert.equal(await ti(x, "ek-hand").count(), 0);
      assert.equal(await x.locator("details.party-result").count(), 0);
    }
    console.log(
      "PASS QA real PartyShell: guest and host pause/reload/resume identical child/hand; standby remains private; only host confirmation closes, cancel leaves all intact, all three return with no awards",
    );
  }

  stage = "ordinary room administration on the live server";
  await ordinaryManagement(on.base);
  console.log(
    "PASS ordinary live rights: duplicate claim, offline kick, transfer, voluntary leave and owner-only dissolve",
  );

  stage = "no viewport overflow or candidate media errors";
  for (const x of [h, g, watcher, p, pg, waiting])
    assert(
      await x.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
  assert.deepEqual(errors, []);
  assert.deepEqual(
    [...assetMisses].filter(
      (x) => x.startsWith("/assets/ek/") || /^\/assets\/hall\/ek-/.test(x),
    ),
    [],
  );
  if (out)
    writeFileSync(
      join(out, "diagnostics.json"),
      JSON.stringify(
        {
          pageErrors: errors,
          sparseAsset404s: [...assetMisses].sort(),
          publicCloud: false,
          device: "Chromium simulation",
        },
        null,
        2,
      ),
    );
  console.log(
    "PASS no JS errors / no viewport overflow on tested pages; other sparse art 404:",
    assetMisses.size,
  );
} catch (e) {
  console.error("stage:", stage, "JS errors:", errors);
  for (const p of pages) {
    if (p.isClosed()) continue;
    const failure = await p.getByRole("status").allTextContents();
    console.error(
      "Last screen",
      new URL(p.url()).searchParams.get("game"),
      failure.filter(Boolean),
    );
    if (out) await photo(p, "failure-" + [...pages].indexOf(p)).catch(() => {});
  }
  throw e;
} finally {
  await browser.close();
  await Promise.allSettled([...children].map(stop));
  for (const root of roots) rmSync(root, { recursive: true, force: true });
}
