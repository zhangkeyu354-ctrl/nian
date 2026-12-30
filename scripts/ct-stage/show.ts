// 航海家的精彩镜头：npx tsx scripts/ct-stage/show.ts 输出 宽x高 场面…。先 build。输出以 .mp4 结尾就录成片子，否则当目录，每隔 CT_STEP 毫秒截一张。
// 不开真房间：引擎直接在这里跑，电脑先打到想要的局面，再从页面上真点按钮。场面见 MOMENTS。
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type WebSocketRoute } from "playwright";
import { answer, think } from "../../packages/catan/src/bot.ts";
import { apply, setup, sum, viewFor, waiting, type Five, type Move, type News, type State } from "../../packages/catan/src/engine.ts";
import { spanOf, type CtSnapshot } from "../../packages/catan/src/protocol.ts";
import { MAP_IDS, WONDER, type MapId, type Wonder } from "../../packages/catan/src/sea.ts";
import { wind } from "./film.ts";
import { clock, touch } from "./play.ts";
const [out, size, ...want] = process.argv.slice(2), [W, H] = size.split("x").map(Number), FPS = Number(process.env.CT_FPS ?? 30), STEP = Number(process.env.CT_STEP ?? 500), film = out.endsWith(".mp4"), phone = W < 900, PORT = 7100 + Math.floor(Math.random() * 800), base = `http://127.0.0.1:${PORT}`, data = mkdtempSync(join(tmpdir(), "ct-show-")), N = Number(process.env.CT_N ?? 4); if (!film) mkdirSync(out, { recursive: true });
const dice = (seed: number) => (n: number) => { seed = Math.imul(seed ^ seed >>> 15, 0x2c1b3c6d) + 0x9e3779b9 | 0; return ((seed ^ seed >>> 13) >>> 0) % n; };
type Moment = { map: MapId; round: number; ok: (q: News[], m: Move, s: State) => boolean; random?: boolean; /** 找到以后再改一改局面：最后一个巢穴、盖到第几级 */ fix?: (s: State, m: Move) => void };
const has = (q: News[], k: News["k"], f: (x: never) => boolean = () => true) => q.some(x => x.k === k && f(x as never));
const MOMENTS: Record<string, Moment> = {
  open: { map: "SF1", round: 0, ok: () => true }, ship: { map: "SF1", round: 3, ok: (q, m, s) => m.type === "SHIP" && waiting(s)[0] === 0 && s.phase === "main" && !s.free }, sail: { map: "SF1", round: 3, ok: (_, m, s) => m.type === "SAIL" && waiting(s)[0] === 0 },
  fog: { map: "SF3", round: 2, ok: (q, m, s) => m.type === "SHIP" && !s.free && s.phase === "main" && waiting(s)[0] === 0 && has(q, "reveal", (x: { r?: number }) => x.r !== undefined) }, goldfog: { map: "SF3", round: 1, ok: q => has(q, "reveal", (x: { t: string }) => x.t === "G") }, isle: { map: "SF1", round: 3, ok: (q, m, s) => has(q, "isle") && waiting(s)[0] === 0 },
  pirate: { map: "SF1", round: 3, ok: (q, m, s) => m.type === "PIRATE" && m.h >= 0 && waiting(s)[0] === 0 && has(q, "steal") }, fleet: { map: "SF7", round: 5, ok: q => has(q, "fleet", (x: { hits: { cs: number[] | null }[]; path: number[] }) => x.hits.some(h => h.cs && sum(h.cs)) && x.path.length < 4) },
  war: { map: "SF7", round: 4, ok: q => has(q, "war") }, raid: { map: "SF7", round: 6, ok: q => has(q, "raid", (x: { war: number; d: number; left: number }) => x.war > x.d && x.left < 3) }, lose: { map: "SF7", round: 6, ok: q => has(q, "raid", (x: { war: number; d: number }) => x.war < x.d) },
  chip: { map: "SF5", round: 2, ok: q => has(q, "chip", (x: { what: string }) => x.what === "vp") }, cloth: { map: "SF6", round: 5, ok: q => has(q, "cloth", (x: { list: unknown[] }) => x.list.length > 1) }, level: { map: "SF8", round: 6, ok: (q, m, s) => m.type === "LEVEL" && waiting(s)[0] === 0 && Object.values(s.sv!.wonders).some(x => x!.p === 0 && x!.n === 2) },
  port: { map: "SF9", round: 0, ok: q => has(q, "port") }, city: { map: "SF1", round: 5, ok: (_, m, s) => m.type === "CITY" && waiting(s)[0] === 0 }, wonders: { map: "SF8", round: 8, ok: (_, m, s) => s.phase === "main" && !s.offer && waiting(s)[0] === 0 && Object.keys(s.sv!.wonders).length > 1 },
};
MOMENTS.last = { ...MOMENTS.raid, fix: s => { const p = waiting(s)[0]; s.sv!.lairs = s.sv!.lairs.map((n, i) => i === p ? 1 : Math.max(1, n)); s.sv!.bonus[p] = 0; } };
// 只看界面的几处：交易、别人还价、买发展牌、倒计时
const mainOf = (_: News[], m: Move, s: State) => s.phase === "main" && !s.offer && waiting(s)[0] === 0 && sum(s.players[0].res) > 3; for (const k of ["trade", "reply", "buy", "fuse"]) MOMENTS[k] = { map: "base", round: 4, ok: mainOf, fix: s => { s.players[0].res = [3, 2, 1, 2, 2] as Five; s.offer = k === "reply" ? { id: ++s.offers, by: 0, give: [1, 1, 0, 0, 0], want: [0, 0, 0, 0, 2], ans: s.players.map((_, i) => i === 0 ? null : i === 1 ? "yes" : i === 2 ? { give: [0, 0, 0, 0, 1], want: [2, 1, 0, 0, 0] } : { give: [0, 0, 0, 1, 1], want: [1, 1, 1, 0, 0] }) } as State["offer"] : null; } };
MOMENTS.wonvp = { map: "base", round: 5, ok: (q, m, s) => has(q, "win") && s.players[waiting(s)[0]].dev.some(d => d.k === "vp") && waiting(s)[0] !== 0 };
MOMENTS.won = { map: "base", round: 5, ok: q => has(q, "win") }; MOMENTS.won1 = { map: "SF1", round: 5, ok: q => has(q, "win") }; MOMENTS.sea7 = { ...MOMENTS.raid, fix: s => { const p = waiting(s)[0]; s.sv!.lairs = s.sv!.lairs.map((n, i) => i === p ? 1 : Math.max(1, n)); s.sv!.bonus[p] = 0; } };
for (const k of Object.keys(WONDER) as Wonder[]) for (const n of [1, 2, 3, 4]) MOMENTS[`${k}${n}`] = { ...MOMENTS.level, fix: s => { s.sv!.wonders = { [k]: { p: 0, n: n - 1 } }; s.players[0].res = s.players[0].res.map((x, i) => Math.max(x, WONDER[k].cost[i] ?? 0)) as Five; } };
MOMENTS.longest = { map: "base", round: 4, ok: (q, m) => m.type === "ROAD" && has(q, "longest", (x: { n: number }) => x.n > 4) }; MOMENTS.lay = { map: "base", round: 0, ok: (_, m, s) => m.type === "ROAD" && s.step > 1 }; MOMENTS.city0 = { map: "base", round: 4, ok: (_, m, s) => m.type === "CITY" && waiting(s)[0] === 0 };
for (const k of MAP_IDS) MOMENTS["open-" + k] = { map: k, round: 0, ok: () => true };
function find(q: Moment): { s: State; m: Move; r: (n: number) => number } {
  for (let seed = 11; seed < 4000; seed++) {
    const r = dice(seed * 7919), s = setup(N, { random: q.random ?? true, goal: 10, map: q.map }, r);
    for (let i = 0; i < 1600 && s.win === null; i++) {
      if (s.offer) for (let p = 0; p < N; p++) if (p !== s.offer?.by && s.offer?.ans[p] === null) apply(s, p, answer(s, p)!, r); const p = waiting(s)[0], m = think(s, p, r)!; if (s.round < q.round) { apply(s, p, m, r); continue; }
      const old = structuredClone(s), at = s.seq; apply(s, p, m, r); if (q.ok(s.news.filter(x => x.id > at), m, old)) for (let k = 1; k < 400; k++) { const t = structuredClone(old); apply(t, p, m, dice(k * 31)); if (q.ok(t.news.filter(x => x.id > at), m, old)) return { s: old, m, r: dice(k * 31) }; }
    }
  }
  throw Error("没找到这种局面");
}
let state: State, ws: WebSocketRoute | null = null, version = 1, match = 1, roll: (n: number) => number = dice(1);
const NAMES = ["阿满", "电脑·老船长", "电脑·木匠阿福", "电脑·牧羊姑娘", "电脑·砖厂老板", "电脑·磨坊主"].slice(0, N), snap = (): CtSnapshot => ({ code: "KATA", version: ++version, mySeat: "me", match, settings: { random: true, goal: 10, pace: "normal", map: state.opts.map }, chat: [], players: NAMES.map((name, i) => ({ id: i ? "bot-" + i : "me", name, online: true, host: !i, ...(i ? { bot: true } : {}) })), view: viewFor(state, 0), wait: { seconds: want.includes("fuse") ? 14 : 90, total: 120, offline: [] }, since: null });
const push = () => ws?.send("42" + JSON.stringify(["ct:update", snap()]));
const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { cwd: process.env.CT_ROOT /* 拿旧版的页面来比 */ ?? process.cwd(), env: { ...process.env, PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1", CT_DATA_DIR: join(data, "ct"), DBD_DATA_DIR: join(data, "dbd"), PARTY_DATA_DIR: join(data, "party") }, stdio: "ignore" }); process.on("exit", () => server.kill("SIGKILL")); process.on("SIGTERM", () => process.exit(1));
const list = want.map(k => { const f = find(MOMENTS[k]); if (MOMENTS[k].fix) { MOMENTS[k].fix!(f.s, f.m); } return { k, ...f }; }); console.log("局面找好", list.map(x => x.k + ":第" + x.s.round + "轮 " + x.m.type).join("，")); state = list[0].s;
for (let i = 0; i < 150; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* 等 */ } await new Promise(r => setTimeout(r, 200)); }
const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"], executablePath: process.env.PW_CHROME }), DPR = film ? phone ? 2 : 1.25 : phone ? 1.5 : 1, p = await (await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DPR, isMobile: phone, hasTouch: phone })).newPage(), cdp = await p.context().newCDPSession(p); p.on("pageerror", e => console.log("页面报错", e.stack)); p.on("console", m => { if (/近景|warn/.test(m.text())) console.log(m.text().slice(0, 300)); });
await p.routeWebSocket(/socket\.io/, w => { ws = w; w.send('0{"sid":"a","upgrades":[],"pingInterval":25000,"pingTimeout":20000000,"maxPayload":1000000}'); w.onMessage(x => { const t = String(x); if (t.startsWith("40")) { w.send('40{"sid":"b"}'); return; } const q = /^42(\d+)(\[.*)$/s.exec(t); if (!q) return; const [name, body] = JSON.parse(q[2]) as [string, { action?: Move }]; let ack: object = { ok: true }; if (name === "ct:join") ack = { ok: true, snapshot: snap() }; if (name === "ct:act") try { apply(state, 0, body.action!, roll); setTimeout(push, 5); } catch (e) { ack = { ok: false, error: (e as Error).message }; console.log("点错了", (e as Error).message, JSON.stringify(body.action)); } w.send("43" + q[1] + JSON.stringify([ack])); }); });
await wind(p, phone); const vid = join(data, "v.mp4"), ff = film ? spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-", "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2", "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-pix_fmt", "yuv420p", vid], { stdio: ["pipe", "inherit", "inherit"] }) : null, closed = new Promise(r => ff ? ff.on("close", r) : r(0));
let rec = false, dark = 0, goal = 0, n = 0, T = 0, tag = "", shot = 0; const DT = film ? 1000 / FPS : 50;
const grab = async (q: number, scale: number) => Buffer.from((await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: q, optimizeForSpeed: true, clip: { x: 0, y: 0, width: W, height: H, scale } })).data, "base64");
const beat = async (ms: number) => { dark += Math.max(-.16, Math.min(.16, goal - dark)); await p.evaluate(([ms, rec, d]) => (window as unknown as { tick(m: number, r: boolean, d: number): Promise<void> }).tick(ms as number, rec as boolean, d as number), [ms, rec, film ? dark : 0] as const); T += ms; if (!rec) return; if (ff) { const d = await grab(92, DPR); if (!ff.stdin.write(d)) await new Promise(r => ff.stdin.once("drain", r)); n++; } else if (T - shot >= STEP) { shot = T; writeFileSync(join(out, `${tag}-${String(n++).padStart(3, "0")}.jpg`), await grab(88, 1)); } };
const adv = async (ms: number) => { for (const end = T + ms; T < end - 1;) await beat(rec ? DT : Math.min(300, end - T)); }; clock.pause = (_, ms) => adv(ms);
const see = <R>(f: () => R) => p.evaluate(f), tap = async (q: string, ms = 600) => { await p.locator(q).first().click({ timeout: 2500 }); await adv(ms); };
await p.goto(`${base}/?game=ct&room=KATA`);
for (const [i, x] of list.entries()) {
  state = x.s; roll = x.r; tag = x.k; if (x.k.startsWith("open")) { state = setup(N, { random: true, goal: 10, map: MOMENTS[x.k].map }, dice(5)); } if (i) { match++; await see(() => { (window as unknown as { ctStage: unknown }).ctStage = null; }); push(); }
  for (let k = 0; k < 120 && !await see(() => !!(window as unknown as { ctStage?: unknown }).ctStage); k++) { await adv(100); await new Promise(r => setTimeout(r, 20)); }
  if (!process.env.CT_FLAT) { await see(() => { void (window as unknown as { ctStage: { prep(): Promise<void> } }).ctStage.prep(); }); for (let k = 0; k < 250 && !await see(() => !!(window as unknown as { ctStage: { close: { ready: boolean } | null } }).ctStage.close?.ready); k++) { await adv(50); await new Promise(r => setTimeout(r, 40)); } }
  if (!x.k.startsWith("open")) await adv(900); if (ff) { goal = 0; if (!rec) dark = 1; } rec = true; shot = -1e9; console.log("镜头", x.k, await see(() => { const c = (window as unknown as { ctStage: Record<string, unknown> }).ctStage; return JSON.stringify([c.tight, c.wide, c.wholeK, c.fitK, c.box, c.pad, c.w, c.h]); })); const at = state.seq, m = x.m, mine = waiting(state)[0] === 0, ui = { SHIP: "ship", CITY: "city", SETTLE: "settle", ROAD: "road" }[m.type as "SHIP"]; await adv(x.k.startsWith("open") ? 5200 : 700);
  if (mine && ui && state.phase === "main" && !state.free) { await tap(`[data-testid=ct-${ui}]`, 900); await touch(p, ui === "ship" ? "ship" : ui === "road" ? "edge" : "vert", (m as { e?: number; v?: number }).e ?? (m as { v: number }).v); await adv(700); await tap("[data-testid=ct-ok]", 60); }
  else if (mine && m.type === "SAIL") { await tap("[data-testid=ct-sail]", 900); await touch(p, "ship", m.from); await adv(900); await touch(p, "ship", m.e); await adv(700); await tap("[data-testid=ct-ok]", 60); }
  else if (mine && m.type === "PIRATE") { await touch(p, "hex", m.h); await adv(900); await tap("[data-testid=ct-ok]", 60); }
  else if (mine && m.type === "LEVEL") { await tap("[data-testid=ct-wonders]", 1500); await tap("[data-testid=ct-level]", 60); }
  else if (x.k === "trade") { await tap("[data-testid=ct-trade]", 700); for (const k of ["give0", "give0", "give1", "want4"]) await tap(`[data-testid=ct-${k}]`, 200); } else if (x.k === "buy") await tap("[data-testid=ct-dev]", 700); else if (x.k === "reply" || x.k === "fuse") await adv(900);
  else if (x.k === "wonders") await tap("[data-testid=ct-wonders]", 900);
  else if (!x.k.startsWith("open")) { apply(state, waiting(state)[0], m, roll); push(); }
  await new Promise(r => setTimeout(r, 60)); const span = state.news.filter(q => q.id > at).reduce((a, q) => a + spanOf(q), 0); console.log(x.k, "动静", state.news.filter(q => q.id > at).map(q => q.k).join("、"), span); await adv(Math.min(span, 11000) + 900); if (ff) { goal = 1; while (dark < .99) await beat(DT); } rec = false;
}
if (ff) { ff.stdin.end(); await closed; const pcm = join(data, "a.raw"); writeFileSync(pcm, Buffer.from(await see(() => (window as unknown as { sound(): Promise<string> }).sound()), "base64")); await new Promise(r => spawn("ffmpeg", ["-y", "-loglevel", "error", "-i", vid, "-f", "s16le", "-ar", "44100", "-ac", "1", "-i", pcm, "-c:v", "copy", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", out], { stdio: "inherit" }).on("close", r)); }
console.log("完成", n); await b.close(); server.kill("SIGKILL"); process.exit(0);
