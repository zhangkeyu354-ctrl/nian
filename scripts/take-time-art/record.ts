// 正常速度打一关（一个人加两个电脑），录成带声音的高清竖屏录像。先 npm run build，再 npx tsx scripts/take-time-art/record.ts 输出目录
// 最后一张牌起，网页里的时间放慢到四分之一来拍，再按正常速度放，立体演出才有足够的帧；声音按出声的时刻另外混。
// 环境变量：PW_CHROME 指向 chrome-headless-shell；TT_CLOCK 换一面钟；TT_NEED=pass / fail 只留过了的或没过的（不对就重录，最多 TT_TRY 次）。
import { chromium } from "playwright";
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { botMove } from "../../packages/take-time/src/bot.ts";
import type { TtSnapshot } from "../../packages/take-time/src/protocol.ts";
const out = process.argv[2] ?? "output/tt-record", port = Number(process.env.TT_PORT ?? 3491), base = `http://127.0.0.1:${port}`, frames = join(out, "frames"), clock = process.env.TT_CLOCK ?? "1-1", need = process.env.TT_NEED ?? "pass";
const data = mkdtempSync(join(tmpdir(), "tt-rec-")), env: NodeJS.ProcessEnv = { ...process.env, PORT: String(port), HOST: "127.0.0.1", WT_DISABLE: "1", TT_DATA_DIR: join(data, "tt"), DBD_DATA_DIR: join(data, "dbd"), PARTY_DATA_DIR: join(data, "party") };
const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: "ignore" }); process.on("exit", () => server.kill());
let slowAt = 0, pace = 1; const wait = (ms: number) => new Promise(r => setTimeout(r, ms * pace));
for (let i = 0; i < 100; i++) { if (await fetch(base + "/api/health").then(r => r.ok, () => false)) break; await wait(200); }
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME, args: ["--force-device-scale-factor=2", "--window-size=390,844", "--autoplay-policy=no-user-gesture-required", "--hide-scrollbars"] });
const ctx = await browser.newContext({ viewport: null }), p = await ctx.newPage(); let snap: TtSnapshot | null = null;
p.on("websocket", ws => ws.on("framereceived", f => { const t = String(f.payload), i = t.indexOf("["); if (!/^4[23]/.test(t) || i < 0) return; try { const a = JSON.parse(t.slice(i)), s = a[0] === "tt:update" ? a[1] : a[0]?.snapshot; if (s?.players && "book" in s) snap = s; } catch { /* 别的消息 */ } }));
// 记下每一声什么时候响、是哪一段。__slow(k) 让网页里的定时器和动画时间慢 k 倍
await p.addInitScript(`globalThis.__name = f => f; globalThis.__cues = [];
  const start = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (when, off, dur) { __cues.push({ at: Date.now(), wait: Math.max(0, when - this.context.currentTime), off, dur, level: this.__vol?.gain.value ?? 1 }); return start.call(this, when, off, dur); };
  const link = AudioNode.prototype.connect; AudioNode.prototype.connect = function (to, ...rest) { if (to instanceof GainNode) this.__vol = to; return link.call(this, to, ...rest); };
  let k = 1, r0 = 0, v0 = 0; const now = performance.now.bind(performance), later = globalThis.setTimeout, frame = globalThis.requestAnimationFrame; performance.now = () => v0 + (now() - r0) / k; globalThis.setTimeout = (f, ms, ...a) => later(f, (ms ?? 0) * k, ...a); globalThis.requestAnimationFrame = f => frame(() => f(performance.now())); globalThis.__slow = x => { const v = performance.now(); r0 = now(); v0 = v; k = x; };`);
const cdp = await ctx.newCDPSession(p); await cdp.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
const SLOW = 4; const slow = async () => { if (slowAt) return; slowAt = Date.now(); pace = SLOW; await p.evaluate(x => (globalThis as unknown as { __slow: (x: number) => void }).__slow(x), SLOW); await cdp.send("Animation.enable"); await cdp.send("Animation.setPlaybackRate", { playbackRate: 1 / SLOW }); }, normal = async () => { slowAt = 0; pace = 1; await p.evaluate(() => (globalThis as unknown as { __slow: (x: number) => void }).__slow(1)); await cdp.send("Animation.setPlaybackRate", { playbackRate: 1 }); };
/** 拍的时刻换成放的时刻 */
const real = (t: number) => slowAt && t > slowAt ? slowAt + (t - slowAt) / SLOW : t;
let list: { t: number; f: string }[] = [], marks: [number, string][] = [], on = false, serial = 0;
cdp.on("Page.screencastFrame", e => { void cdp.send("Page.screencastFrameAck", { sessionId: e.sessionId }).catch(() => {}); if (!on) return; const f = `${String(serial++).padStart(6, "0")}.jpg`; list.push({ t: e.metadata.timestamp! * 1000, f }); writeFileSync(join(frames, f), Buffer.from(e.data, "base64")); });
await p.goto(base + "/?game=tt"); await wait(1200); await p.locator(".tt-form input").first().fill("阿月"); await p.getByRole("button", { name: "开一桌" }).click(); for (let n = 2; n <= 3; n++) { await p.getByTestId("tt-add-bot").click(); await p.locator(`.tt-people li:not(.add):nth-child(${n})`).waitFor(); }
if (clock !== "1-1") { await p.locator(".tt-more").click(); await p.getByTestId("tt-free").click(); await wait(300); await p.getByTestId("tt-pick").click(); await p.getByTestId("tt-level-" + clock).click(); await wait(500); await p.locator(".tt-more").click(); }
const spot = (at: number) => p.evaluate(at => { const b = document.querySelector<HTMLElement>(".tt-board")!, o = b.getBoundingClientRect(), u = parseFloat(getComputedStyle(b).getPropertyValue("--u")), t = at * Math.PI / 3; return { x: o.left + Math.sin(t) * u, y: o.top - Math.cos(t) * u }; }, at), mark = (s: string) => marks.push([Date.now(), s]), seq = () => snap?.view?.seq ?? 0;
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 88, maxWidth: 780, maxHeight: 1688, everyNthFrame: 1 });
let ok = false; const times = Number(process.env.TT_TRY ?? 8);
for (let k = 0; k < times && !ok; k++) {
  rmSync(frames, { recursive: true, force: true }); mkdirSync(frames, { recursive: true }); list = []; marks = []; on = true; await p.evaluate(() => { (globalThis as unknown as { __cues: unknown[] }).__cues.length = 0; }); await wait(900); await p.getByTestId("tt-start").click(); await p.locator('.tt-table[data-step="talk"]').waitFor(); await wait(2200);
  mark("商量"); await p.getByTestId("tt-aims").click(); await wait(1000); await p.locator(".tt-talk").click(); await wait(700); await p.locator(".tt-phrases button").first().click(); await wait(900); await p.locator(".tt-sheet header button").click(); await wait(500); await p.getByTestId("tt-look").click(); await wait(800); await p.locator(".tt-sheet .tt-btn.main").click(); await wait(1500); let drags = 0;
  while (snap!.view!.step !== "over") {
    const v = snap!.view!, last = v.placed.length === 11; if (last) await slow(); const me = snap!.players.findIndex(x => x.id === snap!.mySeat); if (!v.wait.includes(me)) { await wait(80); continue; } const m = botMove(v, me, n => Math.floor(Math.random() * n), 10, 400)!.move; if (m.type !== "PLAY") throw Error("录屏不走托付"); const before = seq(); mark(`放 ${m.card}`); await wait(700);
    const b = (await p.locator(`[data-card="${m.card}"]`).boundingBox())!, t = await spot(m.at), x = b.x + b.width / 2, y = b.y + b.height / 2;
    // 头两张拖过去，后面的点一点
    if (drags++ < 2) { await p.mouse.move(x, y); await p.mouse.down(); for (let i = 1; i <= 26; i++) { const e = i / 26, q = e * e * (3 - 2 * e); await p.mouse.move(x + (t.x - x) * q + Math.sin(e * 3.1) * 26, y + (t.y - y) * q); await wait(20); } await wait(180); await p.mouse.up(); } else { await p.locator(`[data-card="${m.card}"]`).click(); await wait(520); await p.mouse.click(t.x, t.y); }
    await wait(620); await p.getByTestId(m.up ? "tt-up" : "tt-down").click(); await wait(250); const sure = p.locator(".tt-sheet .tt-btn.main"); if (await sure.count()) { await wait(900); await sure.click(); } for (let i = 0; i < 60 && seq() === before; i++) await wait(50 / pace);
  }
  mark("翻开"); const pass = snap!.view!.result!.pass; ok = need === "any" || (need === "pass") === pass; if (!ok) { on = false; await normal(); await p.locator(".tt-skip").click({ timeout: 4000 }).catch(() => {}); } else mark(pass ? "这局会过" : "这局没过"); await p.getByTestId("tt-after").waitFor({ timeout: 100_000 }); mark("演完"); await wait(ok ? 2200 : 100);
  if (ok && pass) { const o = await spot(0), cx = 195, cy = o.y + 130; mark("拨钟"); await p.mouse.move(cx, cy); await p.mouse.down(); for (let i = 0; i <= 70; i++) { const a = i / 70 * Math.PI * 2; await p.mouse.move(cx + Math.sin(a) * 95, cy + Math.sin(a * 2) * 60); await wait(24); } await p.mouse.up(); await wait(2600); }
  if (!ok) { await p.getByTestId("tt-lobby").click(); await p.getByTestId("tt-start").waitFor(); }
}
await cdp.send("Page.stopScreencast"); if (!ok) { await browser.close(); throw Error("没录到想要的结果，再跑一次"); }
const cues = await p.evaluate(() => (globalThis as unknown as { __cues: { at: number; wait: number; off: number; dur: number; level: number }[] }).__cues);
await browser.close(); server.kill(); rmSync(data, { recursive: true, force: true });
for (const x of list) x.t = real(x.t); marks = marks.map(([t, s]) => [real(t), s]);
writeFileSync(join(out, "list.txt"), list.map((x, i) => `file 'frames/${x.f}'\nduration ${(((list[i + 1]?.t ?? x.t + 40) - x.t) / 1000).toFixed(4)}`).join("\n") + "\n");
const zero = list[0].t; writeFileSync(join(out, "marks.json"), JSON.stringify(marks.map(([t, s]) => [((t - zero) / 1000).toFixed(1), s])));
// 声音：把每一声按时刻叠到一条音轨上
const RATE = 44100, src = execFileSync("ffmpeg", ["-loglevel", "error", "-i", "apps/web/public/assets/tt/sound.mp3", "-f", "f32le", "-ac", "1", "-ar", String(RATE), "-"], { maxBuffer: 1 << 28 }), clip = new Float32Array(src.buffer, src.byteOffset, src.length >> 2), track = new Float32Array(Math.ceil((list.at(-1)!.t - zero) / 1000 * RATE) + RATE);
for (const c of cues) { const at = Math.round(((real(c.at) - zero) / 1000 + c.wait) * RATE), from = Math.round(c.off * RATE); for (let i = 0; i < c.dur * RATE; i++) if (at + i >= 0 && at + i < track.length) track[at + i] += (clip[from + i] ?? 0) * c.level; }
writeFileSync(join(out, "sound.raw"), Buffer.from(track.buffer));
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-i", join(out, "list.txt"), "-f", "f32le", "-ac", "1", "-ar", String(RATE), "-i", join(out, "sound.raw"), "-af", "alimiter=limit=0.8", "-r", "60", "-c:v", "libx264", "-preset", "fast", "-crf", "21", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-shortest", join(out, "full.mp4")]);
console.log(list.length, "帧", cues.length, "声", Math.round((list.at(-1)!.t - zero) / 1000), "秒"); process.exit(0);
