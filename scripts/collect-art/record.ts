// 正常速度打一局（一个人加两个电脑），录成带声音的高清竖屏录像。先 npm run build，再 npx tsx scripts/collect-art/record.ts 输出目录
// 整段都把网页里的时间放慢三倍来拍，再按正常速度放，动画才有足够的帧；声音按出声的时刻另外混。
// 环境变量：PW_CHROME；DY_N 几个人；DY_SECONDS 最多录几秒；DY_LAST 只留最后几秒（打到赢再看结尾用）；DY_WIDE=1 录电脑横屏。
import { chromium } from "playwright";
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { choose } from "../../packages/collect/src/bot.ts";
import type { DySnapshot } from "../../packages/collect/src/protocol.ts";
const SLOW = 3, wide = !!process.env.DY_WIDE, [W, H, DPR] = wide ? [1280, 720, 1.5] : [390, 844, 2], out = process.argv[2] ?? "output/dy-record", port = Number(process.env.DY_PORT ?? 3493), base = `http://127.0.0.1:${port}`, frames = join(out, "frames");
const data = mkdtempSync(join(tmpdir(), "dy-rec-")), env: NodeJS.ProcessEnv = { ...process.env, PORT: String(port), HOST: "127.0.0.1", WT_DISABLE: "1", DY_PACE: String(SLOW), DY_DATA_DIR: join(data, "dy"), DBD_DATA_DIR: join(data, "dbd"), PARTY_DATA_DIR: join(data, "party") };
const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: "ignore" }); process.on("exit", () => server.kill());
let pace = 1; const wait = (ms: number) => new Promise(r => setTimeout(r, ms * pace));
for (let i = 0; i < 100; i++) { if (await fetch(base + "/api/health").then(r => r.ok, () => false)) break; await wait(200); }
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME, args: [`--force-device-scale-factor=${DPR}`, `--window-size=${W},${H}`, "--autoplay-policy=no-user-gesture-required", "--hide-scrollbars"] });
const ctx = await browser.newContext({ viewport: null }), p = await ctx.newPage(); let snap: DySnapshot | null = null;
p.on("websocket", ws => ws.on("framereceived", f => { const t = String(f.payload), i = t.indexOf("["); if (!/^4[23]/.test(t) || i < 0) return; try { const a = JSON.parse(t.slice(i)), s = a[0] === "dy:update" ? a[1] : a[0]?.snapshot; if (s?.players && "wait" in s) snap = s; } catch { /* 别的消息 */ } }));
// 记下每一声什么时候响、是哪一段。__slow(k) 让网页里的定时器和动画时间慢 k 倍
await p.addInitScript(`globalThis.__name = f => f; globalThis.__cues = []; const real = Date.now.bind(Date);
  const start = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (when, off, dur) { __cues.push({ at: real(), wait: Math.max(0, when - this.context.currentTime), off, dur, level: this.__vol?.gain.value ?? 1 }); return start.call(this, when, off, dur); };
  const link = AudioNode.prototype.connect; AudioNode.prototype.connect = function (to, ...rest) { if (to instanceof GainNode) this.__vol = to; return link.call(this, to, ...rest); };
  let k = 1, r0 = 0, v0 = 0; const now = performance.now.bind(performance), later = globalThis.setTimeout, frame = globalThis.requestAnimationFrame; performance.now = () => v0 + (now() - r0) / k; globalThis.setTimeout = (f, ms, ...a) => later(f, (ms ?? 0) * k, ...a); globalThis.requestAnimationFrame = f => frame(() => f(performance.now())); { const d0 = real(); let dv = 0, dr = d0, dk = 1; Date.now = () => d0 + dv + (real() - dr) / dk; globalThis.__slowDate = x => { dv += (real() - dr) / dk; dr = real(); dk = x; }; } globalThis.__slow = x => { globalThis.__slowDate(x); const v = performance.now(); r0 = now(); v0 = v; k = x; }; `);
const cdp = await ctx.newCDPSession(p); await cdp.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: DPR, mobile: !wide });
let zero = 0; const setSlow = async (x: number) => { pace = x; await p.evaluate(x => (globalThis as unknown as { __slow: (x: number) => void }).__slow(x), x); await cdp.send("Animation.enable"); await cdp.send("Animation.setPlaybackRate", { playbackRate: 1 / x }); };
/** 拍的时刻换成放的时刻 */
const real = (t: number) => zero + (t - zero) / SLOW;
let list: { t: number; f: string }[] = [], marks: [number, string][] = [], on = false, serial = 0; const mark = (s: string) => marks.push([Date.now(), s]);
cdp.on("Page.screencastFrame", e => { void cdp.send("Page.screencastFrameAck", { sessionId: e.sessionId }).catch(() => {}); if (!on) return; const f = `${String(serial++).padStart(6, "0")}.jpg`; list.push({ t: e.metadata.timestamp! * 1000, f }); writeFileSync(join(frames, f), Buffer.from(e.data, "base64")); while (LAST && list[0].t < e.metadata.timestamp! * 1000 - LAST * SLOW) unlinkSync(join(frames, list.shift()!.f)); });
const LAST = Number(process.env.DY_LAST ?? 0) * 1000, rng = (n: number) => Math.floor(Math.random() * n), LONG = Number(process.env.DY_SECONDS ?? 90) * 1000; let drags = 0, done = false;
await p.goto(base + "/?game=dy"); await wait(1200); await p.locator(".dy-form input").first().fill("阿月"); await p.getByRole("button", { name: "开一桌" }).click(); await p.locator(".dy-people").waitFor(); for (let i = 0; i < Number(process.env.DY_N ?? 3) - 1; i++) { await p.getByTestId("dy-add-bot").click(); await wait(500); }
rmSync(frames, { recursive: true, force: true }); mkdirSync(frames, { recursive: true }); await wait(2500); await setSlow(SLOW); await cdp.send("Page.startScreencast", { format: "jpeg", quality: 88 }); await p.evaluate(() => { (globalThis as unknown as { __cues: unknown[] }).__cues.length = 0; }); zero = Date.now(); on = true; await wait(700); await p.getByTestId("dy-start").click(); await p.locator(".dy-table").waitFor(); const from = Date.now();
while (!done && Date.now() - from < LONG * SLOW) {
  const v = snap!.view!, me = snap!.players.findIndex(x => x.id === snap!.mySeat); if (v.step === "over") { mark("打完"); await wait(7000); done = true; break; }
  if (v.step === "round") { if (!v.ready.includes(me) && await p.getByTestId("dy-ready").count()) { mark("这轮打完"); await wait(2200); await p.getByTestId("dy-ready").click().catch(() => {}); } await wait(200); continue; }
  if (v.active !== me || await p.locator(".dy-table").getAttribute("data-step") !== v.step) { await wait(120); continue; } const m = choose(v, me, rng); mark(m.type); await wait(m.type === "DRAW" ? 500 : 1100);
  const touch = async (id: string) => { const b = (await p.getByTestId(id).boundingBox())!; await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 5 }); await p.mouse.down(); await p.mouse.up(); };
  try {
    if (m.type === "KEEP") {
      if (drags++ % 2) { const a = (await p.locator(".dy-held").boundingBox())!, b = (await p.locator(".dy-mine .dy-row").boundingBox())!, x0 = a.x + a.width / 2, y0 = a.y + a.height / 2, x1 = b.x + b.width * (m.side === "l" ? .16 : .84), y1 = b.y + b.height / 2 + 26; await p.mouse.move(x0, y0); await p.mouse.down(); for (let i = 1; i <= 20; i++) { const t = i / 20, k = t * t * (3 - 2 * t); await p.mouse.move(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k); await wait(26); } await wait(300); await p.mouse.up(); }
      else await touch("dy-keep-" + (v.rows[me].length ? m.side : "l"));
    } else if (m.type === "BITE" || m.type === "TRADE") { await touch("dy-card-" + m.card); await wait(900); await touch("dy-deck-" + m.deck); }
    else if (m.type === "SWAP") { await touch("dy-card-" + m.card); await wait(900); await touch("dy-swap"); }
    else if (m.type === "SHIFT") { const row = v.rows.find(r => r.includes(m.card))!; await touch("dy-card-" + m.card); await wait(700); await touch("dy-card-" + row[m.to]); await wait(1000); await touch("dy-shift"); }
    else if (m.type === "GUESS") { await touch("dy-bet-" + m.kind); await wait(700); await touch("dy-deck-" + m.deck); }
    else if (m.type === "AGAIN") await touch("dy-again-turn"); else if (m.type === "SKIP") await touch("dy-skip"); else if ("deck" in m) await touch("dy-deck-" + m.deck);
  } catch { /* 画面换了，重新想 */ } await wait(500);
}
on = false; await cdp.send("Page.stopScreencast");
const cues = await p.evaluate(() => (globalThis as unknown as { __cues: { at: number; wait: number; off: number; dur: number; level: number }[] }).__cues);
await browser.close(); server.kill(); rmSync(data, { recursive: true, force: true });
for (const x of list) x.t = real(x.t); marks = marks.map(([t, s]) => [real(t), s]);
writeFileSync(join(out, "list.txt"), list.map((x, i) => `file 'frames/${x.f}'\nduration ${(((list[i + 1]?.t ?? x.t + 40) - x.t) / 1000).toFixed(4)}`).join("\n") + "\n");
const start = list[0].t; writeFileSync(join(out, "marks.json"), JSON.stringify(marks.map(([t, s]) => [((t - start) / 1000).toFixed(1), s])));
// 声音：把每一声按时刻叠到一条音轨上
const RATE = 44100, src = execFileSync("ffmpeg", ["-loglevel", "error", "-i", "apps/web/public/assets/dy/sound.mp3", "-f", "f32le", "-ac", "1", "-ar", String(RATE), "-"], { maxBuffer: 1 << 28 }), clip = new Float32Array(src.buffer, src.byteOffset, src.length >> 2), track = new Float32Array(Math.ceil((list.at(-1)!.t - start) / 1000 * RATE) + RATE);
for (const c of cues) { const at = Math.round(((real(c.at) - start) / 1000 + c.wait) * RATE), from = Math.round(c.off * RATE); for (let i = 0; i < c.dur * RATE; i++) if (at + i >= 0 && at + i < track.length) track[at + i] += (clip[from + i] ?? 0) * c.level; }
writeFileSync(join(out, "sound.raw"), Buffer.from(track.buffer));
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-i", join(out, "list.txt"), "-f", "f32le", "-ac", "1", "-ar", String(RATE), "-i", join(out, "sound.raw"), "-af", "alimiter=limit=0.8", "-r", "60", "-c:v", "libx264", "-preset", "fast", "-crf", "21", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-shortest", join(out, "full.mp4")]);
console.log(list.length, "帧", cues.length, "声", Math.round((list.at(-1)!.t - start) / 1000), "秒"); process.exit(0);
