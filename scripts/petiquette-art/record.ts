// 正常速度打一整局（一个人加电脑），录成带声音的高清竖屏录像。先 npm run build，再 npx tsx scripts/petiquette-art/record.ts 输出目录
// 没有显卡的机器实时录只有二十来帧，所以服务器和网页的时间一起放慢三倍来拍，再按正常速度放；声音按出声的时刻另外混。
// 环境变量：SHELL_CHROME 指向 chrome-headless-shell；PQ_SEED 换选法；PQ_MODE=coop 一起猜；PQ_N 换人数；PQ_SLOW 放慢几倍。
import { chromium } from "playwright";
import { choose } from "../../packages/petiquette/src/bot.ts";
import { face } from "../../packages/petiquette/src/engine.ts";
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const out = process.argv[2] ?? "output/pq-record", port = Number(process.env.PQ_PORT ?? 3489), base = `http://127.0.0.1:${port}`, frames = join(out, "frames"), K = Number(process.env.PQ_SLOW ?? 3);
rmSync(frames, { recursive: true, force: true }); mkdirSync(frames, { recursive: true });
/** 把 Date、performance 和定时器都放慢 K 倍，服务器和网页各装一份 */
const slow = `{ const K = ${K}, now = Date.now.bind(Date), t0 = now(), later = globalThis.setTimeout, every = globalThis.setInterval; Date.now = () => Math.round(t0 + (now() - t0) / K); globalThis.setTimeout = (f, ms, ...a) => later(f, (ms ?? 0) * K, ...a); globalThis.setInterval = (f, ms, ...a) => every(f, (ms ?? 0) * K, ...a); }`;
const data = mkdtempSync(join(tmpdir(), "pq-rec-")), shim = join(data, "slow.mjs"); writeFileSync(shim, slow);
const env: NodeJS.ProcessEnv = { ...process.env, PORT: String(port), HOST: "127.0.0.1", WT_DISABLE: "1", PQ_DATA_DIR: join(data, "pq"), DBD_DATA_DIR: join(data, "dbd"), PARTY_DATA_DIR: join(data, "party") };
const server = spawn(process.execPath, ["--import", "tsx", "--import", shim, "apps/server/src/main.ts"], { env, stdio: "ignore" }); process.on("exit", () => server.kill());
const wait = (ms: number) => new Promise(r => setTimeout(r, ms * K));
for (let i = 0; i < 100; i++) { if (await fetch(base + "/api/health").then(r => r.ok, () => false)) break; await wait(100); }
const browser = await chromium.launch({ executablePath: process.env.SHELL_CHROME, args: ["--force-device-scale-factor=2", "--window-size=390,844", "--autoplay-policy=no-user-gesture-required", "--hide-scrollbars"] });
const ctx = await browser.newContext({ viewport: null }), p = await ctx.newPage(); p.setDefaultTimeout(30_000);
await p.addInitScript(`globalThis.__name = f => f; globalThis.__cues = []; const real = Date.now.bind(Date);
  const start = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (when, off, dur) { __cues.push({ at: real(), wait: Math.max(0, (when ?? 0) - this.context.currentTime), off, dur, level: this.__vol?.gain.value ?? 1 }); return start.call(this, when, off, dur); };
  const link = AudioNode.prototype.connect; AudioNode.prototype.connect = function (to, ...rest) { if (to instanceof GainNode) this.__vol = to; return link.call(this, to, ...rest); };
  ${slow} { const pn = performance.now.bind(performance), raf = globalThis.requestAnimationFrame; performance.now = () => pn() / ${K}; globalThis.requestAnimationFrame = f => raf(() => f(performance.now())); }`);
const cdp = await ctx.newCDPSession(p); await cdp.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await p.goto(base + "/?game=pq"); await wait(1500); await p.locator(".pq-form input").first().fill("阿杰"); await p.getByRole("button", { name: "开一桌" }).click();
for (let n = 2; n <= Number(process.env.PQ_N ?? 5); n++) { await p.getByTestId("pq-add-bot").click(); await p.locator(`.pq-people li:not(.add):nth-child(${n})`).waitFor(); }
await p.getByTestId("pq-mode-" + (process.env.PQ_MODE ?? "versus")).click(); await wait(600);
await cdp.send("Animation.enable"); await cdp.send("Animation.setPlaybackRate", { playbackRate: 1 / K });
const list: { t: number; f: string }[] = [], marks: { t: number; s: string }[] = [];
cdp.on("Page.screencastFrame", e => { void cdp.send("Page.screencastFrameAck", { sessionId: e.sessionId }).catch(() => {}); const f = `${String(list.length).padStart(6, "0")}.jpg`; list.push({ t: e.metadata.timestamp! * 1000, f }); writeFileSync(join(frames, f), Buffer.from(e.data, "base64")); });
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 88, maxWidth: 780, maxHeight: 1688, everyNthFrame: 1 });
await wait(1200); await p.getByTestId("pq-start").click();
let seed = Number(process.env.PQ_SEED ?? 3), round = 0; const start = Date.now(), rnd = (n: number) => (seed = seed * 16807 % 2147483647) % n, mark = (s: string) => marks.push({ t: Date.now(), s }), seen = async (id: string) => await p.getByTestId(id).isEnabled().catch(() => false);
while (!await p.locator(".pq-final").count() && Date.now() - start < 1000 * K * Number(process.env.PQ_SECS ?? 200)) {
  if (await p.getByTestId("pq-submit").count()) {
    const line = await p.evaluate(() => [...document.querySelectorAll<HTMLElement>(".pq-gallery li > .pq-card")].map(x => x.dataset.card ? Number(x.dataset.card) : null)), a = ["dog", "cat", "bird"], h = ["red", "blue", "yellow"], c = face(choose(line, rnd)), other = face(choose(line, rnd)); mark(`第 ${++round} 次选`); await wait(1500);
    await p.getByTestId(`pq-${a[other.a]}-${h[other.h]}`).click(); await wait(700); await p.getByTestId("pq-num-" + other.num).click(); await wait(900); if (other.a !== c.a || other.h !== c.h) await p.getByTestId(`pq-${a[c.a]}-${h[c.h]}`).click(); await wait(600); await p.getByTestId("pq-num-" + c.num).click(); await wait(900);
    await p.getByTestId("pq-submit").click({ timeout: 1500 }).catch(() => {}); await wait(700); continue;
  }
  if (await p.getByTestId("pq-next").count() && await seen("pq-next")) { mark("看答案"); await wait(1300); if (round % 2) await p.locator(".pq-chips button").first().click({ timeout: 900 }).catch(() => {}); await wait(700); await p.locator(".pq-answer:not([data-hung]):enabled").first().click({ timeout: 900 }).catch(() => {}); await wait(1500); await p.getByTestId("pq-next").click({ timeout: 1500 }).catch(() => {}); }
  await wait(60);
}
marks.push({ t: Date.now(), s: "结算" }); await wait(3_000); await p.evaluate(() => document.querySelector(".pq-scroll")?.scrollTo({ top: 420, behavior: "smooth" })); await wait(2_500); await cdp.send("Page.stopScreencast");
const cues = await p.evaluate(() => (globalThis as unknown as { __cues: { at: number; wait: number; off: number; dur: number; level: number }[] }).__cues);
await browser.close(); server.kill(); rmSync(data, { recursive: true, force: true });
const zero = list[0].t, at = (t: number) => (t - zero) / 1000 / K;
writeFileSync(join(out, "list.txt"), list.map((x, i) => `file 'frames/${x.f}'\nduration ${(at(list[i + 1]?.t ?? x.t + 120) - at(x.t)).toFixed(4)}`).join("\n") + "\n");
writeFileSync(join(out, "marks.json"), JSON.stringify(marks.map(m => [at(m.t).toFixed(1), m.s])));
// 声音：把每一声按时刻叠到一条音轨上
const RATE = 44100, src = execFileSync("ffmpeg", ["-loglevel", "error", "-i", "apps/web/public/assets/pq/sound.mp3", "-f", "f32le", "-ac", "1", "-ar", String(RATE), "-"], { maxBuffer: 1 << 28 }), clip = new Float32Array(src.buffer, src.byteOffset, src.length >> 2), track = new Float32Array(Math.ceil(at(list.at(-1)!.t) * RATE) + RATE);
for (const c of cues) { const to = Math.round((at(c.at) + c.wait) * RATE), from = Math.round(c.off * RATE); for (let i = 0; i < c.dur * RATE; i++) if (to + i >= 0 && to + i < track.length) track[to + i] += (clip[from + i] ?? 0) * c.level; }
writeFileSync(join(out, "sound.raw"), Buffer.from(track.buffer));
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-i", join(out, "list.txt"), "-f", "f32le", "-ac", "1", "-ar", String(RATE), "-i", join(out, "sound.raw"), "-af", "alimiter=limit=0.8", "-r", "60", "-c:v", "libx264", "-preset", "fast", "-crf", "21", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-shortest", join(out, "full.mp4")]);
console.log(list.length, "帧", cues.length, "声", Math.round(at(list.at(-1)!.t)), "秒"); process.exit(0);
