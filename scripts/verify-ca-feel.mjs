// Internal, loopback-only feel check. Two real browser players; no fixture positions,
// authority bypass, mocked packet, fake playback, or changes to the product.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, writeFile, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { chromium } from "playwright";

const base = new URL(process.env.ENTRY_TEST_URL ?? "http://127.0.0.1:3400");
assert(["http:", "https:"].includes(base.protocol) && ["127.0.0.1", "localhost", "[::1]"].includes(base.hostname), "只对本机测试站录像");
const runName = process.env.CA_FEEL_RUN ?? "feel";
assert(/^[a-z0-9-]+$/.test(runName), "录屏临时目录名无效");
const dir = resolve(".ca-uxproof", runName);
const browsers = [], players = [], errors = [];
const results = { ok: false, screen: [390, 844], setupMoves: 0, steps: [] };
await mkdir(dir, { recursive: true });

const flight = ".ca-flight-piece[data-part]";
const outVideo = join(dir, "真实操作-内部验手感.mp4");
const marks = [];
const record = (step, detail = {}) => {
  results.steps.push({ step, ...detail });
  console.log("PASS " + step + " " + JSON.stringify(detail));
};

async function poll(read, accept, message, ms = 4000) {
  const end = performance.now() + ms;
  do {
    const value = await read();
    if (accept(value)) return value;
    await sleep(26);
  } while (performance.now() < end);
  assert.fail(message);
}
function decode(payload) {
  if (typeof payload !== "string" || !/^4[23](?:\d+)?\[/.test(payload)) return null;
  try { return JSON.parse(payload.slice(payload.indexOf("["))); } catch { return null; }
}
async function person(name) {
  const browser = await chromium.launch({
    executablePath: process.env.PW_CHROME ?? "/tmp/chromium",
    args: ["--no-sandbox", "--no-zygote", "--disable-dev-shm-usage"],
  });
  browsers.push(browser);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1,
    locale: "zh-CN", isMobile: true, hasTouch: true, reducedMotion: "no-preference" });
  await ctx.addInitScript(({ name, flight }) => {
    try { localStorage.setItem("zl:nickname", name); localStorage.setItem("ca:sound", "off"); } catch {}
    const lines = [], seen = new WeakSet();
    Object.defineProperty(window, "__caFeelFlights", { value: lines });
    function discover() {
      for (const el of document.querySelectorAll(flight)) {
        if (seen.has(el)) continue;
        seen.add(el);
        const entry = { part: el.dataset.part, seat: el.dataset.seat, turn: Number(el.dataset.turn),
          owner: el.dataset.owner, from: el.dataset.from, to: el.dataset.to, at: performance.now(), frames: [] };
        lines.push(entry);
        function sample() {
          if (!el.isConnected) { entry.endedAt = performance.now(); return; }
          const box = el.getBoundingClientRect(), style = getComputedStyle(el);
          entry.frames.push({ at: performance.now(), x: box.left + box.width / 2, y: box.top + box.height / 2,
            w: box.width, h: box.height, on: Number(style.opacity) > .05 && style.visibility !== "hidden",
            transform: style.transform, delay: style.animationDelay });
          if (entry.frames.length < 104) requestAnimationFrame(sample);
        }
        sample();
      }
    }
    const observer = new MutationObserver(discover);
    observer.observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "data-part"] });
  }, { name, flight });
  const page = await ctx.newPage(), wire = { latest: null, received: 0, connects: 0, placesSent: 0 };
  page.setDefaultTimeout(7800);
  page.on("pageerror", e => errors.push(name + ": " + e.message));
  page.on("websocket", ws => {
    if (!ws.url().includes("/socket.io/")) return;
    wire.connects++;
    ws.on("framereceived", ({ payload }) => {
      const event = decode(payload);
      const snapshot = event?.[0] === "ca:view" ? event[1] : event?.[0]?.snapshot;
      if (!snapshot || typeof snapshot.code !== "string" || typeof snapshot.version !== "number" || !Array.isArray(snapshot.seats)) return;
      wire.received++;
      const prev = wire.latest;
      if (!prev || snapshot.code !== prev.code || snapshot.version >= prev.version) wire.latest = snapshot;
    });
    ws.on("framesent", ({ payload }) => {
      const event = decode(payload);
      if (event?.[0] === "ca:act" && event[1]?.command?.type === "ACT" && event[1]?.command?.input?.type === "place")
        wire.placesSent++; // Never store raw frames; create/join ACKs contain seat tokens.
    });
  });
  const p = { name, ctx, page, wire, id: "" };
  players.push(p); return p;
}
const snapshot = p => p.wire.latest;
const button = (p, name) => p.page.getByRole("button", { name, exact: typeof name === "string" });
const desk = (p, stage, n) => p.page.locator(".ca-desk[data-ca-stage=" + stage + "]" + (n === undefined ? "" : '[data-ca-options="' + n + '"]'));
const other = p => players.find(x => x !== p);

async function setupRoom() {
  const h = await person("山谷来客"), g = await person("溪畔伙伴");
  await h.page.goto(base.origin + "/?game=ca");
  await button(h, "创建房间").click();
  await h.page.locator(".ca-camp").waitFor();
  const code = new URL(h.page.url()).searchParams.get("room");
  assert(code, "建房没有返回房号");
  await g.page.goto(base.origin + "/?game=ca");
  await g.page.getByLabel("已有房间号").fill(code);
  await button(g, "加入房间").click();
  await g.page.locator(".ca-camp").waitFor();
  await poll(() => snapshot(h)?.seats.length, n => n === 2, "两名真实玩家没有入座");
  await button(h, "开始探访").click();
  for (const p of players) {
    await p.page.locator(".ca-desk").waitFor();
    const s = await poll(() => snapshot(p), v => v?.phase === "playing" && v.me >= 0, "没有捕获实际的房间快照");
    p.id = s.seats[s.me].id; assert.equal(s.seats[s.me].name, p.name);
    assert.equal(s.party, false);
  }
  return h;
}
async function showBoard(viewer, owner) {
  const select = viewer.page.locator('[data-ca-seat="' + owner.id + '"]');
  if (await select.count()) await select.click();
  else await viewer.page.locator(".ca-players button").filter({ hasText: owner.name }).click();
  await poll(() => viewer.page.locator(".ca-map-head strong").first().innerText(), x => x.includes(owner.name), "地图未实际切到 " + owner.name);
}
function options(p, s = snapshot(p)) {
  const me = s?.info?.players.find(q => q.seatId === p.id);
  assert(me, "公开状态缺实际座位");
  return s.info.market.map(({ tile, animal }, i) => ({ i, tile, animal,
    n: me.board.filter(c => !c.animal && c.tile.allows.includes(animal)).length + Number(tile.allows.includes(animal)) }));
}
async function active() {
  const id = await poll(() => snapshot(players[0])?.info?.activeSeatId,
    id => players.some(p => p.id === id), "没有正在操作的真人");
  return players.find(p => p.id === id);
}
async function chooseSpot(p, selector) {
  const list = p.page.locator(".ca-map-frame " + selector);
  await list.first().waitFor();
  const options = await list.evaluateAll(nodes => nodes.map((n, i) => {
    const b = n.getBoundingClientRect(), v = n.closest("svg[viewBox]").getBoundingClientRect();
    const x = b.left + b.width / 2, y = b.top + b.height / 2, el = document.elementFromPoint(x, y);
    return { i, hit: !!el && n.contains(el), d: Math.hypot(x - (v.left + v.right) / 2, y - (v.top + v.bottom) / 2) };
  }));
  const hit = options.filter(x => x.hit).sort((a, b) => a.d - b.d)[0];
  if (hit) return list.nth(hit.i).click();
  await button(p, "展开大地图").click();
  await p.page.locator("dialog.ca-immersive[open]").getByRole("button", { name: selector === "[data-open]" ? /选这里拼地/ : /选这里安置/ }).click();
}
async function moveToReview(p, pick, { release = false, lingers = false } = {}) {
  await showBoard(p, p);
  await p.page.locator(".ca-offer:enabled").nth(pick.i).click();
  if (lingers) await sleep(560);
  await chooseSpot(p, "[data-open]");
  if (lingers) {
    await sleep(430); await button(p, /顺时针旋转/).click(); await sleep(500);
  }
  await p.page.locator("[data-ca-next=animal]").click();
  if (!pick.n) await desk(p, "review", 0).waitFor();
  else if (pick.n === 1) {
    await desk(p, "review", 1).waitFor();
    assert.match(await p.page.locator(".ca-instruction").innerText(), /已预选唯一落点/);
  } else {
    await desk(p, "animal", pick.n).waitFor();
    if (!release) await chooseSpot(p, "[data-target=true]");
  }
  if (release && pick.n) await p.page.locator("[data-ca-release]").click();
  const submit = p.page.locator("[data-ca-submit]");
  await submit.waitFor();
  assert.match(await submit.innerText(), release || !pick.n ? /确认放归/ : /确认安置/);
  return submit;
}
async function confirm(p, submit, pick, release = false) {
  const watcher = other(p), before = snapshot(p), expected = before.info.turn, sent = p.wire.placesSent;
  await submit.click();
  const own = await poll(() => snapshot(p)?.lastPlacement,
    a => a?.seatId === p.id && a.turn === expected && a.match === before.match, "真人确认没有收到服务端放置回执");
  await poll(() => snapshot(watcher)?.lastPlacement, a => a?.turn === expected && a.match === before.match,
    "对手没收到同一手服务器回执");
  assert.equal(p.wire.placesSent, sent + 1, "确认一次应且仅应发送一次有效放置");
  assert.deepEqual(snapshot(watcher).lastPlacement, own, "两浏览器看到不一样的上一手");
  assert.equal(own.tileId, pick.tile.id);
  assert.equal(own.animal, pick.animal);
  assert.equal(own.wildlifeAt === null, release || !pick.n);
  return own;
}
async function findRealOffer(predicate) {
  for (let n = 0; n < 12; n++) {
    const p = await active(), choices = options(p), exact = choices.find(predicate);
    if (exact) return { p, choice: exact };
    const best = choices.find(x => x.n > 0) ?? choices[0];
    await confirm(p, await moveToReview(p, best), best);
    results.setupMoves++;
  }
  assert.fail("连续 12 手真实对局没出现该合法组合；没有伪造测试条件");
}
const mark = viewer => viewer.page.evaluate(() => performance.now());
const flights = (viewer, from) => viewer.page.evaluate(at => window.__caFeelFlights.filter(e => e.at >= at), from);
function trajectory(entry) {
  const seen = entry?.frames.filter(f => f.on && f.w > 0 && f.h > 0) ?? [];
  const first = seen[0]; if (!first || !entry.endedAt) return null;
  const moved = seen.find(f => Math.hypot(f.x - first.x, f.y - first.y) >= 4);
  if (!moved || typeof entry.to !== "string") return null;
  const [x, y] = entry.to.split(",").map(Number), last = seen.at(-1);
  return { at: Math.round(moved.at), travelled: Math.round(Math.max(...seen.map(f => Math.hypot(f.x - first.x, f.y - first.y)))),
    visibleFrames: seen.length, from: entry.from, to: entry.to, error: Math.round(Math.hypot(x - last.x, y - last.y)) };
}
async function expectFlights(viewer, from, after, move) {
  const motion = await poll(async () => {
    const entries = (await flights(viewer, from)).filter(e => e.turn === move.turn && e.seat === move.seatId && e.owner === "other");
    return { tile: trajectory(entries.find(q => q.part === "tile")), animal: trajectory(entries.find(q => q.part === after)) };
  }, p => p.tile && p.animal, "未实测到移动的 tile → " + after + " 飞件", 5000);
  assert(motion.animal.at > motion.tile.at + 24, "第二段和地块同时起动，未按两段走");
  assert(motion.tile.error <= 18 && motion.animal.error <= 24, "飞件在抵达目标前中途消失：" + JSON.stringify(motion));
  return { first: motion.tile, second: motion.animal, delayMs: motion.animal.at - motion.tile.at };
}
async function expectNoFlights(viewer, from, reason, ms = 1450) {
  await sleep(ms);
  assert.deepEqual((await flights(viewer, from)).map(x => x.part), [], reason);
}
async function setMotion(p, on) {
  await button(p, "更多").click();
  const control = button(p, /动作效果\s*[：:]\s*[开关]/);
  await control.waitFor();
  if (!(await control.innerText()).trim().endsWith(on ? "开" : "关")) await control.click();
  assert.match(await control.innerText(), on ? /开\s*$/ : /关\s*$/);
  assert.equal(await p.page.evaluate(() => localStorage.getItem("ca:motion")), on ? "on" : "off");
  await button(p, "关闭面板").click();
}
const mapSignature = p => p.page.locator(".ca-map-frame [data-point]").evaluateAll(cells => cells.map(c =>
  ({ key: c.getAttribute("data-point"), label: c.getAttribute("aria-label") })).sort((a, b) => a.key.localeCompare(b.key)));

async function beginCast(p, label) {
  const target = join(dir, label); await mkdir(target, { recursive: true });
  const session = await p.ctx.newCDPSession(p.page), frames = [], pending = [];
  await session.send("Page.enable");
  const start = performance.now(), wall = Date.now();
  const file0 = join(target, "00000.png");
  await p.page.screenshot({ path: file0 });
  frames.push({ file: file0, at: 0 });
  const on = ({ metadata, data, sessionId }) => {
    void session.send("Page.screencastFrameAck", { sessionId }).catch(() => undefined);
    const now = performance.now() - start, stamp = Number(metadata.timestamp) * 1000 - wall;
    const at = Math.max(0, Number.isFinite(stamp) && Math.abs(stamp - now) < 700 ? stamp : now);
    const file = join(target, String(frames.length).padStart(5, "0") + ".png");
    frames.push({ file, at }); pending.push(writeFile(file, Buffer.from(data, "base64")));
  };
  session.on("Page.screencastFrame", on);
  await session.send("Page.startScreencast", { format: "png", maxWidth: 390, maxHeight: 844, everyNthFrame: 1 });
  let ended = false;
  const finish = async () => {
    if (ended) return null;
    ended = true;
    const duration = performance.now() - start;
    await session.send("Page.stopScreencast").catch(() => undefined);
    session.off("Page.screencastFrame", on);
    await Promise.all(pending); await session.detach();
    return { label, duration, frames };
  };
  marks.push(finish); return finish;
}
const ffmpeg = process.env.FFMPEG ?? "/usr/bin/ffmpeg";
function command(bin, args) {
  const run = spawnSync(bin, args, { encoding: "utf8", maxBuffer: 2_000_000 });
  assert.equal(run.status, 0, run.stderr || String(run.error ?? bin));
  return run.stdout;
}
async function encode(segments) {
  // Timestamped compositor PNGs; no interpolation, text, cursor overlays or art added.
  // Hold a real frame over intervals with no compositor updates.
  let len = 0;
  const frames = [];
  for (const s of segments) {
    const max = s.label === "actor" ? 7600 : 5000;
    const trim = Math.max(0, s.duration - max);
    const list = s.frames.sort((a, b) => a.at - b.at);
    const first = list.filter(f => f.at <= trim).at(-1);
    assert(list.length >= 5, s.label + " compositor frames insufficient");
    frames.push({ file: first.file, at: len });
    for (const f of list) if (f.at > trim && f.at < s.duration) frames.push({ file: f.file, at: len + f.at - trim });
    len += s.duration - trim;
  }
  assert(len >= 8050 && len <= 14800, "真实成片时长应为8–15秒：" + len);
  const chosen = frames.filter((f, i, seq) => !i || f.at - seq[i - 1].at >= 4);
  const quote = s => "'" + s.replace(/'/g, "'\\''") + "'";
  const manifest = join(dir, "real-frames.ffconcat");
  await writeFile(manifest, "ffconcat version 1.0\n" + chosen.map((f, i) =>
    "file " + quote(f.file) + "\nduration " + (((chosen[i + 1]?.at ?? len) - f.at) / 1000).toFixed(6)).join("\n") +
    "\nfile " + quote(chosen.at(-1).file) + "\n");
  command(ffmpeg, ["-hide_banner", "-loglevel", "error", "-y", "-f", "concat", "-safe", "0", "-i", manifest,
    "-vf", "fps=30,scale=390:844,format=yuv420p", "-t", (len / 1000).toFixed(3), "-an", "-c:v", "libx264",
    "-preset", "fast", "-crf", "24", "-threads", "2", "-movflags", "+faststart", outVideo]);
  const duration = Number(command(process.env.FFPROBE ?? "/usr/bin/ffprobe", ["-v", "error", "-show_entries", "format=duration",
    "-of", "default=nw=1:nk=1", outVideo]).trim());
  assert(duration >= 8 && duration <= 15, "编码输出实长不在要求区间：" + duration);
  command(ffmpeg, ["-hide_banner", "-loglevel", "error", "-y", "-i", outVideo, "-vf", "fps=1,scale=156:338,tile=5x3",
    "-frames:v", "1", join(dir, "视频关键帧.png")]);
  results.video = { path: outVideo, duration, bytes: (await stat(outVideo)).size, fps: 30, frames: chosen.length,
    views: ["本人选取、安置与确认", "下一手对手地图：确认放归"] };
}

try {
  const host = await setupRoom();
  const slots = await findRealOffer(x => x.n === 1), actor = slots.p, watch = other(actor), soloOffer = slots.choice;
  await showBoard(watch, actor);
  const stoppedActor = await beginCast(actor, "actor");
  await sleep(730);
  const before = snapshot(actor), sent = actor.wire.placesSent, preAt = await mark(watch);
  const review = await moveToReview(actor, soloOffer, { lingers: true });
  await sleep(900);
  assert.equal(actor.wire.placesSent, sent, "唯一可放不是自动提交");
  assert.deepEqual(snapshot(actor).info, before.info);
  assert.deepEqual(snapshot(watch).info, before.info);
  assert.equal((await flights(watch, preAt)).length, 0, "未确认时对手不应看见任何飞件");
  record("唯一合法落点预选；没有人发送/收到落子，仍需按确认", { turn: before.info.turn });
  const seenFirst = await mark(watch);
  const placed = await confirm(actor, review, soloOffer);
  assert(placed.wildlifeAt);
  const fly = await expectFlights(watch, seenFirst, "animal", placed);
  record("观察行动者真实地图，确认后确有 tile → animal 两段移动", fly);
  await sleep(1350);
  const part1 = await stoppedActor();

  const released = await findRealOffer(x => x.n > 0), revActor = released.p, revWatch = other(revActor);
  await showBoard(revWatch, revActor);
  const prev = snapshot(revActor), sent2 = revActor.wire.placesSent;
  const drop = await moveToReview(revActor, released.choice, { release: true });
  assert.equal(revActor.wire.placesSent, sent2);
  assert.deepEqual(snapshot(revActor).info, prev.info);
  const stoppedWatch = await beginCast(revWatch, "watch");
  await sleep(1050);
  const seenRelease = await mark(revWatch);
  const re = await confirm(revActor, drop, released.choice, true);
  const flyRelease = await expectFlights(revWatch, seenRelease, "release", re);
  assert.equal(re.wildlifeAt, null); assert.equal(re.earnedNature, false);
  record("有合法落点仍能主动放归；确认后观察方显示 tile → release", flyRelease);
  await sleep(2350);
  const part2 = await stoppedWatch();

  const next = await findRealOffer(x => x.n > 0), witness = other(next.p);
  await showBoard(witness, next.p);
  await setMotion(witness, false);
  const silent = await mark(witness);
  await confirm(next.p, await moveToReview(next.p, next.choice), next.choice);
  await expectNoFlights(witness, silent, "关动作效果仍收到了对手飞件");
  record("动作效果菜单关掉后，观察行动者也无飞件，回执照常同步");
  await setMotion(witness, true);

  const selfTest = await findRealOffer(x => x.n > 0), onSelf = other(selfTest.p);
  await showBoard(onSelf, onSelf);
  const fingerprint = await mapSignature(onSelf), visibleAt = await mark(onSelf);
  const latest = await confirm(selfTest.p, await moveToReview(selfTest.p, selfTest.choice), selfTest.choice);
  await expectNoFlights(onSelf, visibleAt, "正在看自己的地图却播放对手飞件");
  assert.deepEqual(await mapSignature(onSelf), fingerprint, "对手更新错误套到我的地图");
  record("打开动画但看自己地图，别人落子既不盖到自己的盘面也不穿屏");

  const wireAtReload = onSelf.wire.received, connects = onSelf.wire.connects, bound = onSelf.id;
  await onSelf.page.reload();
  await onSelf.page.locator(".ca-desk").waitFor();
  await poll(() => snapshot(onSelf), v => onSelf.wire.received > wireAtReload && onSelf.wire.connects > connects &&
    v?.seats[v.me]?.id === bound, "刷新没有经过新 WebSocket 恢复原身份");
  assert.deepEqual(snapshot(onSelf).lastPlacement, latest);
  await showBoard(onSelf, selfTest.p);
  await expectNoFlights(onSelf, 0, "刷新后或切到行动者地图时重播了历史上一手");
  assert.equal(snapshot(host).seats.length, 2);
  record("刷新新连线恢复原座，同一回执保留；切去行动者地图也不重播", { turn: latest.turn });

  assert.deepEqual(errors, [], "浏览器运行时异常");
  await encode([part1, part2]);
  results.ok = true;
} catch (e) {
  results.error = String(e.stack ?? e);
  for (const p of players) await p.page.screenshot({ path: join(dir, "失败-" + p.name + ".png") }).catch(() => {});
  throw e;
} finally {
  results.pageErrors = errors;
  await Promise.allSettled(marks.map(end => end()));
  await writeFile(join(dir, "结果.json"), JSON.stringify(results, null, 2) + "\n");
  await Promise.allSettled(browsers.map(b => b.close()));
}
