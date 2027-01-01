// GD_REC=1 时每个场面录一段 mp4（只录一个尺寸）
// 看某个局面：npx tsx scripts/gd-stage/look.ts 输出目录 场面,场面 844x390,390x844。先 build。GD_TILT=1 竖屏里横着玩
import { createServer } from "node:http";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { extname, join } from "node:path";
import { tmpdir } from "node:os";
import { Server } from "socket.io";
import { chromium, type Page } from "playwright";
import { attachGd } from "../../apps/server/src/gd-rooms.ts";
import { apply, DEFAULT, setup, waiting, type Opts, type State } from "../../packages/guandan/src/engine.ts";
import { think } from "../../packages/guandan/src/bot.ts";
import { deckOf, sorted } from "../../packages/guandan/src/cards.ts";

const out = process.argv[2] ?? join(tmpdir(), "gd-look"), scenes = (process.argv[3] ?? "turn").split(","), sizes = (process.argv[4] ?? "844x390,390x844").split(",").map(s => s.split("x").map(Number)), WEB = "dist/web"; mkdirSync(out, { recursive: true });
const TYPE: Record<string, string> = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".webp": "image/webp", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json" };
const http = createServer((q, r) => { const p = new URL(q.url!, "http://x").pathname, f = join(WEB, p); if (p !== "/" && existsSync(f)) { r.setHeader("content-type", TYPE[extname(f)] ?? "application/octet-stream"); r.end(readFileSync(f)); } else if (extname(p)) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", "text/html"); r.end(readFileSync(join(WEB, "index.html"))); } });
const io = new Server(http), store = attachGd(io, mkdtempSync(join(tmpdir(), "gd-look-"))); await new Promise<void>(res => http.listen(0, "127.0.0.1", res)); const base = `http://127.0.0.1:${(http.address() as { port: number }).port}`;
const S = "SHCD", R: Record<string, number> = { J: 11, Q: 12, K: 13, A: 14 }, cards = (t: string) => t.split(" ").map(x => { const d = (x.match(/'/g)?.length ?? 0) * 54, y = x.replace(/'/g, ""); return d + (y === "小" ? 52 : y === "大" ? 53 : ((R[y.slice(0, -1)] ?? Number(y.slice(0, -1))) - 2) * 4 + S.indexOf(y.at(-1)!)); });
const rng = (seed: number) => (n: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return Math.floor(seed / 0x7fffffff * n) % n; };
/** 自己拿这些牌，其余随便发 */
const give = (s: State, mine: string, rest = 20) => { const m = cards(mine), left = deckOf(s.decks).filter(c => !m.includes(c)), r = rng(7); left.sort(() => r(3) - 1); s.hands = s.hands.map((_, i) => sorted(i ? left.splice(0, rest) : m, s.level)); };
const HAND = "大 小 7H 7S 7C' AS AH KS KH KD QS QC JS JH 10S 10C 9S 9H 9C 9D 8S 6D 6C 5S 4S 3S 3D";
type Scene = { opts?: Partial<Opts>; make?: (s: State) => void; act?: (s: State, p: Page) => void | Promise<void>; shots?: number[] };
const up = (s: State, lv: number) => { s.level = lv; s.lv = [lv, 4]; s.host = 0; s.hand = 5; }, play = (s: State, p: number, t: string) => { const c = cards(t); s.hands[p] = sorted([...new Set([...s.hands[p], ...c])], s.level); s.turn = p; apply(s, p, { type: "PLAY", cards: c }, rng(1)); };
const boom = (t: string, wait: number[]): Scene => ({ make: s => { up(s, 7); give(s, HAND); play(s, 0, "5S"); }, act: s => play(s, 1, t), shots: wait });
const SCENES: Record<string, Scene> = {
  deal: { shots: [700, 1300, 2300] },
  turn: { make: s => { up(s, 7); give(s, HAND); play(s, 1, "3S 3H 3C 4S 4D"); play(s, 2, "5H 5C 5D 小 小'"); apply(s, 3, { type: "PASS" }, rng(1)); }, act: async (_, p) => { await p.waitForTimeout(400); await p.getByTestId("gd-hint").click(); }, shots: [500] },
  // 互动：打开扔东西的小盘、扔出去、表情
  aim: { make: s => { up(s, 7); give(s, HAND); s.turn = 0; s.last = null; }, act: async (_, p) => { await p.waitForTimeout(300); await p.getByTestId("gd-poke").nth(Number(process.env.GD_AT ?? 0)).click(); }, shots: [400] },
  toss: { make: s => { up(s, 7); give(s, HAND); s.turn = 0; s.last = null; }, act: async (_, p) => { await p.waitForTimeout(300); await p.getByTestId("gd-poke").nth(0).click(); await p.locator(".gd-aim button").nth(Number(process.env.GD_AT ?? 0)).click(); }, shots: [260, 620, 1100, 2200] },
  face: { make: s => { up(s, 7); give(s, HAND); s.turn = 0; s.last = null; }, act: async (_, p) => { await p.waitForTimeout(300); await p.getByLabel("说句话").click(); await p.waitForTimeout(300); }, shots: [300] },
  // 按住选好的牌往上拖
  drag: { make: s => { up(s, 7); give(s, HAND); s.turn = 0; s.last = null; }, act: async (_, p) => { await p.waitForTimeout(400); await p.getByTestId("gd-hint").click(); await p.waitForTimeout(300); const b = (await p.locator(".gd-c[data-on]").last().boundingBox())!; const t = process.env.GD_TILT, go = (x: number, y: number, steps = 1) => t ? p.mouse.move(b.x + b.width - y, b.y + x, { steps }) : p.mouse.move(b.x + x, b.y + y, { steps }); await go(14, 10); await p.mouse.down(); await go(20, -20, 4); await go(30, -90, 6); await p.waitForTimeout(250); }, shots: [60] },
  fling: { make: s => { up(s, 7); give(s, HAND); s.turn = 0; s.last = null; }, act: async (_, p) => { await p.waitForTimeout(400); await p.getByTestId("gd-hint").click(); await p.waitForTimeout(300); const b = (await p.locator(".gd-c[data-on]").last().boundingBox())!; const t = process.env.GD_TILT, go = (x: number, y: number, steps = 1) => t ? p.mouse.move(b.x + b.width - y, b.y + x, { steps }) : p.mouse.move(b.x + x, b.y + y, { steps }); await go(14, 10); await p.mouse.down(); await go(20, -20, 4); await go(30, -90, 6); await p.mouse.up(); }, shots: [90, 700] },
  set: { make: s => { up(s, 7); give(s, HAND); s.turn = 0; s.last = null; }, act: async (_, p) => { await p.getByTestId("gd-sort").click(); await p.getByTestId("gd-score").click(); }, shots: [500] },
  max: { make: s => { up(s, 7); give(s, "大 小 7H AS KS QH' JS' 10S' 9S' 8S' 6S 6H 6C 6D 6S' 6H' 6C' 6D' 5S 4S 3S 2S 2H 2C AH KH QH", 9); play(s, 1, "8S 9S 10S JS QS"); play(s, 2, "3S 3H 3C 3D 3S' 3H' 3C' 3D'"); apply(s, 3, { type: "PASS" }, rng(1)); s.level = 7; }, shots: [2600] },
  few: { make: s => { up(s, 7); give(s, "大 KS KH 5S 5D 5C", 6); s.hands[2] = []; s.out = [2]; play(s, 1, "3S 3H 3C 4S 4D"); apply(s, 3, { type: "PASS" }, rng(1)); }, shots: [900] },
  mate: { make: s => { up(s, 7); give(s, "5S", 14); play(s, 0, "5S"); }, shots: [2000] },
  run: { make: s => { up(s, 7); give(s, HAND); s.turn = 1; s.last = null; }, act: s => play(s, 1, "9S 10H JC QD KS"), shots: [180, 420, 800] }, bomb: boom("6S 6H 6C 6D", [300, 420, 560, 900, 1500]), five: boom("6S 6H 6C 6D 6S'", [440, 640, 1000]), six: boom("6S 6H 6C 6D 6S' 6H'", [420, 700, 1100]), flush: boom("3D 4D 5D 6D 7D", [420, 640, 860, 1200]), kings: boom("小 小' 大 大'", [500, 950, 1080, 1250, 1700, 2300]),
  gift: { make: s => { give(s, HAND); s.hand = 1; s.host = 0; s.level = 7; s.hands[3] = sorted([...s.hands[3], ...cards("大'")], 7); s.phase = "gift"; s.gifts = [{ from: 3, to: 0, card: cards("大'")[0], back: null }]; }, act: async (_, p) => { await p.waitForTimeout(300); const c = p.locator("[data-hand]:not([data-no])").first(); await c.click({ position: { x: 12, y: 8 } }); }, shots: [400] },
  score: { make: s => { up(s, 7); give(s, "5S", 9); s.hands[2] = cards("4S"); s.out = []; s.last = null; play(s, 0, "5S"); s.last = null; s.round.fill(null); play(s, 2, "4S"); }, shots: [5200] },
  first: { make: s => { up(s, 7); give(s, '5S', 9); s.last = null; s.turn = 0; }, act: s => { apply(s, 0, { type: 'PLAY', cards: cards('5S') }, rng(1)); }, shots: [900, 1500] },
  lost: { make: s => { up(s, 7); give(s, "5S 9S 9D 小", 1); s.turn = 1; s.last = null; for (const p of [1, 2, 3]) { s.last = null; s.turn = p; s.phase === "play" && apply(s, p, { type: "PLAY", cards: s.hands[p] }, rng(1)); } }, shots: [4600] },
  over: { make: s => { up(s, 14); give(s, "5S", 9); s.hands[2] = cards("4S"); s.last = null; play(s, 0, "5S"); s.last = null; play(s, 2, "4S"); }, shots: [6800] },
  turnover: { opts: { mode: "turn", hands: 4 }, make: s => { s.hand = 4; s.points = [12, 9, 11, 16]; give(s, "5S", 9); s.hands[s.ring[2]] = cards("4S"); s.last = null; play(s, 0, "5S"); s.last = null; play(s, s.ring[2], "4S"); }, shots: [6800] },
  hex: { opts: { mode: "six" }, make: s => { up(s, 7); give(s, HAND); play(s, 1, "3S 3H 3C 4S 4D"); play(s, 2, "5H 5C 5D 小 小'"); apply(s, 3, { type: "PASS" }, rng(1)); play(s, 4, "9S 9H 9C 10D 10H"); play(s, 5, "QS' QH' QC' 10D' 10H'"); }, shots: [900] },
};
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {}), errors = new Set<string>();
await Promise.all(sizes.map(async ([width, height]) => {
  for (const name of scenes) {
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: Math.min(width, height) < 500 ? 2 : 1, hasTouch: Math.min(width, height) < 500 }), p = await ctx.newPage(); await ctx.route(u => u.hostname !== "127.0.0.1", r => r.abort()); p.on("pageerror", e => errors.add(name + " " + e.message)); p.on("console", m => { if (m.type() === "error" && !/404|ERR_FAILED/.test(m.text())) errors.add(name + " " + m.text().slice(0, 200)); });
    const shot = (t: string) => p.screenshot({ path: join(out, `${name}-${width}x${height}${t}.png`) }), sc = SCENES[name];
    if (!sc) { const room = store.create(), a = room.claim("阿满"); room.transact(() => {}); if (name === "lobby") { room.connections.set(a.playerId, 1); room.command(a.playerId, { type: "ADD_BOT" }, false); room.command(a.playerId, { type: "ADD_BOT" }, false); room.connections.clear(); } await ctx.addInitScript(([k, t]) => localStorage.setItem(k, t), ["gd-seat-" + room.code, a.token]); await p.goto(base + (name === "lobby" ? "/?game=gd&room=" + room.code : "/?game=gd")); await p.waitForTimeout(900); if (name === "rules") { await p.getByText("怎么玩").click(); await p.getByRole("button", { name: "牌型" }).click(); await p.waitForTimeout(400); } await shot(""); await ctx.close(); continue; }
    const opts = { ...DEFAULT, ...sc.opts } as Opts, n = opts.mode === "six" ? 6 : 4, room = store.create(), a = room.claim("阿满"); room.file.settings = { ...room.file.settings, ...opts }; for (const x of ["小葵", "大鹏", "阿紫", "老猫", "豆豆"].slice(0, n - 1)) room.claim(x);
    const s = setup(opts, rng(21)); sc.make?.(s); room.file.state = s; room.file.match = 1; room.tick = () => false; for (const x of room.file.players) if (x.id !== a.playerId) room.connections.set(x.id, 1); room.save(); void think; void waiting;
    await ctx.addInitScript(([k, t, tilt]) => { localStorage.setItem(k, t); localStorage.setItem("gd-tip", "1"); if (tilt) localStorage.setItem("gd-tilt", "1"); }, ["gd-seat-" + room.code, a.token, process.env.GD_TILT ?? ""]);
    await p.goto(base + "/?game=gd&room=" + room.code); await p.locator(".gd-table").waitFor(); if (!sc.act && name !== "deal") await p.waitForTimeout(300); else if (sc.act) await p.waitForTimeout(1100);
    let frames: [string, number][] = []; const cdp = process.env.GD_REC ? await ctx.newCDPSession(p) : null; if (cdp) { const dir = mkdtempSync(join(tmpdir(), "gd-fr-")); cdp.on("Page.screencastFrame", f => { const file = join(dir, frames.length + ".jpg"); writeFileSync(file, Buffer.from(f.data, "base64")); frames.push([file, f.metadata.timestamp!]); void cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {}); }); await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, everyNthFrame: 1 }); await p.waitForTimeout(700); }
    if (sc.act) { await sc.act(s, p); room.file.version++; store.onPartyHostChanged!(room); } if (cdp) { await p.waitForTimeout(sc.shots!.at(-1)! + 900); await cdp.send("Page.stopScreencast"); const list = join(out, name + ".txt"); writeFileSync(list, frames.map(([f, t], i) => `file '${f}'\nduration ${Math.max(.001, (frames[i + 1]?.[1] ?? t + .3) - t).toFixed(4)}`).join("\n")); spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", list, "-vf", `fps=30,scale=${width * 2}:${height * 2},format=yuv420p`, "-c:v", "libx264", "-crf", "20", join(out, name + ".mp4")]); await ctx.close(); continue; } const t0 = Date.now(); for (const [i, ms] of sc.shots!.entries()) { await p.waitForTimeout(Math.max(0, ms - (Date.now() - t0))); await shot(sc.shots!.length > 1 ? "-" + i : ""); } await ctx.close();
  }
}));
console.log(errors.size ? [...errors].join("\n") : "没有报错", out); await browser.close(); await io.close(); process.exit(0);
