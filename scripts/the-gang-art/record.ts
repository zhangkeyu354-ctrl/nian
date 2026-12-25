// 正常速度打两场（一个人加三个电脑），录成带声音的高清竖屏录像。先 npm run build，再 npx tsx scripts/the-gang-art/record.ts 输出目录
// 整段都把网页里的时间放慢三倍来拍，再按正常速度放，动画才有足够的帧；声音按出声的时刻另外混。
// 环境变量：PW_CHROME；TG_FIRST=win / lose 第一场要什么结果（不对就换一局重录，最多 TG_TRY 次）；TG_N 几个人；TG_LEVEL 难度；TG_WIDE=1 录电脑横屏。
import { chromium } from "playwright";
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chipMove, exitMove, read } from "../../packages/the-gang/src/bot.ts";
import type { TgSnapshot } from "../../packages/the-gang/src/protocol.ts";
const SLOW = 3, wide = !!process.env.TG_WIDE, [W, H, DPR] = wide ? [1280, 720, 1.5] : [390, 844, 2], out = process.argv[2] ?? "output/tg-record", port = Number(process.env.TG_PORT ?? 3492), base = `http://127.0.0.1:${port}`, frames = join(out, "frames"), first = process.env.TG_FIRST ?? "win", N = Number(process.env.TG_N ?? 4), heists = Number(process.env.TG_HEISTS ?? 2);
const data = mkdtempSync(join(tmpdir(), "tg-rec-")), env: NodeJS.ProcessEnv = { ...process.env, PORT: String(port), HOST: "127.0.0.1", WT_DISABLE: "1", TG_PACE: String(SLOW), TG_DATA_DIR: join(data, "tg"), DBD_DATA_DIR: join(data, "dbd"), PARTY_DATA_DIR: join(data, "party") };
const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: "ignore" }); process.on("exit", () => server.kill());
let pace = 1; const wait = (ms: number) => new Promise(r => setTimeout(r, ms * pace));
for (let i = 0; i < 100; i++) { if (await fetch(base + "/api/health").then(r => r.ok, () => false)) break; await wait(200); }
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME, args: [`--force-device-scale-factor=${DPR}`, `--window-size=${W},${H}`, "--autoplay-policy=no-user-gesture-required", "--hide-scrollbars"] });
const ctx = await browser.newContext({ viewport: null }), p = await ctx.newPage(); let snap: TgSnapshot | null = null;
p.on("websocket", ws => ws.on("framereceived", f => { const t = String(f.payload), i = t.indexOf("["); if (!/^4[23]/.test(t) || i < 0) return; try { const a = JSON.parse(t.slice(i)), s = a[0] === "tg:update" ? a[1] : a[0]?.snapshot; if (s?.players && "since" in s) snap = s; } catch { /* 别的消息 */ } }));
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
cdp.on("Page.screencastFrame", e => { void cdp.send("Page.screencastFrameAck", { sessionId: e.sessionId }).catch(() => {}); if (!on) return; const f = `${String(serial++).padStart(6, "0")}.jpg`; list.push({ t: e.metadata.timestamp! * 1000, f }); writeFileSync(join(frames, f), Buffer.from(e.data, "base64")); });
const rng = (n: number) => Math.floor(Math.random() * n), main = () => p.getByTestId("tg-main").click(); let ok = false;
for (let k = 0; k < Number(process.env.TG_TRY ?? 6) && !ok; k++) {
  await setSlow(1).catch(() => {}); snap = null; if (k) await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await p.goto(base + "/?game=tg"); await wait(1000); await p.locator(".tg-form input").first().fill("阿月"); await p.getByRole("button", { name: "开一桌" }).click(); await p.locator(".tg-people li:not(.add)").first().waitFor(); for (let n = 2; n <= N; n++) { await p.getByTestId("tg-add-bot").click(); await p.locator(`.tg-people li:not(.add):nth-child(${n})`).waitFor(); }
  if (process.env.TG_LEVEL) await p.getByTestId("tg-level-" + process.env.TG_LEVEL).click(); await wait(800); rmSync(frames, { recursive: true, force: true }); mkdirSync(frames, { recursive: true }); list = []; marks = []; await setSlow(SLOW); await cdp.send("Page.startScreencast", { format: "jpeg", quality: 88, maxWidth: W * DPR, maxHeight: H * DPR, everyNthFrame: 1 }); zero = Date.now(); on = true;
  await p.evaluate(() => { (globalThis as unknown as { __cues: unknown[] }).__cues.length = 0; }); await wait(900); await p.getByTestId("tg-start").click(); await p.locator(".tg-table").waitFor(); let drags = 0, looked = false, spoke = false, took = 0, key = ""; const from = Date.now();
  for (;;) {
    const v = snap!.view!, me = snap!.players.findIndex(x => x.id === snap!.mySeat); if (await p.locator(".tg-intro, .tg-finale").count()) { await wait(120); continue; } if (Date.now() - from > 540_000) break;
    if (v.step === "over" && !v.waiting.includes(me)) { await wait(150); continue; } if (v.step === "over" || v.step === "end") { mark(v.result!.win ? "得手" : "失手"); await wait(3000); if (v.heist === 1 && (first === "win") !== v.result!.win || v.heist === 2 && process.env.TG_SECOND === "lose" && v.result!.win) break; if (v.heist >= heists || v.step === "end") { ok = true; break; } await main(); await wait(1500); continue; }
    if (v.step !== "chips" || v.plan || v.task) { if (v.waiting.includes(me) && v.step === "last") { await wait(1200); await main(); } await wait(150); continue; }
    const now = `${v.heist}:${v.round}`; if (now !== key) { key = now; took = 0; mark(`第 ${v.heist} 场第 ${v.round} 轮`); await wait(v.round === 1 ? 1500 : 2100); if (v.round === 2 && !looked) { looked = true; await p.getByRole("button", { name: "牌型", exact: true }).click(); await wait(1700); await p.keyboard.press("Escape"); await wait(500); } continue; }
    const guess = read(v, me, rng, 300).rank, spoil = v.heist === 2 && process.env.TG_SECOND === "lose" && v.round === 4, m = chipMove(v, me, spoil ? guess > (N - 1) / 2 ? 0 : N - 1 : guess, took, () => true) ?? exitMove(v, me, 0, 0); if (!m || m.type !== "TAKE" && m.type !== "EXIT") { if (v.heist === 2 && !spoke && v.round === 2) { spoke = true; await p.getByRole("button", { name: "说话" }).click(); await wait(900); await p.locator(".tg-phrases button").nth(1).click(); } await wait(200); continue; } took++;
    try {
      const spot = p.getByTestId(`tg-${m.type === "TAKE" ? "chip" : "exit"}-${m.id}`);
      if (m.type === "TAKE" && m.from === null && drags < 2) { drags++; const a = (await spot.boundingBox())!, b = (await p.getByTestId("tg-mine").boundingBox())!, x = a.x + a.width / 2, y = a.y + a.height / 2, tx = b.x + b.width / 2, ty = b.y + b.height / 2; mark("拖"); await p.mouse.move(x, y); await p.mouse.down(); for (let i = 1; i <= 36; i++) { const e = i / 36, q = e * e * (3 - 2 * e); await p.mouse.move(x + (tx - x) * q + Math.sin(e * 3.1) * 22, y + (ty - y) * q); await wait(16); } await wait(120); await p.mouse.up(); }
      else { await spot.click({ timeout: 2000 }); await wait(750); await p.getByTestId("tg-main").click({ timeout: 2000 }); }
    } catch { /* 别人先拿走了，重新想 */ } await wait(1100);
  }
  on = false; await cdp.send("Page.stopScreencast"); console.log(ok ? "录好了" : "第一场结果不对，换一局");
}
if (!ok) { await browser.close(); throw Error("没录到想要的结果，再跑一次"); }
const cues = await p.evaluate(() => (globalThis as unknown as { __cues: { at: number; wait: number; off: number; dur: number; level: number }[] }).__cues);
await browser.close(); server.kill(); rmSync(data, { recursive: true, force: true });
for (const x of list) x.t = real(x.t); marks = marks.map(([t, s]) => [real(t), s]);
writeFileSync(join(out, "list.txt"), list.map((x, i) => `file 'frames/${x.f}'\nduration ${(((list[i + 1]?.t ?? x.t + 40) - x.t) / 1000).toFixed(4)}`).join("\n") + "\n");
const start = list[0].t; writeFileSync(join(out, "marks.json"), JSON.stringify(marks.map(([t, s]) => [((t - start) / 1000).toFixed(1), s])));
// 声音：把每一声按时刻叠到一条音轨上
const RATE = 44100, src = execFileSync("ffmpeg", ["-loglevel", "error", "-i", "apps/web/public/assets/tg/sound.mp3", "-f", "f32le", "-ac", "1", "-ar", String(RATE), "-"], { maxBuffer: 1 << 28 }), clip = new Float32Array(src.buffer, src.byteOffset, src.length >> 2), track = new Float32Array(Math.ceil((list.at(-1)!.t - start) / 1000 * RATE) + RATE);
for (const c of cues) { const at = Math.round(((real(c.at) - start) / 1000 + c.wait) * RATE), from = Math.round(c.off * RATE); for (let i = 0; i < c.dur * RATE; i++) if (at + i >= 0 && at + i < track.length) track[at + i] += (clip[from + i] ?? 0) * c.level; }
writeFileSync(join(out, "sound.raw"), Buffer.from(track.buffer));
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-i", join(out, "list.txt"), "-f", "f32le", "-ac", "1", "-ar", String(RATE), "-i", join(out, "sound.raw"), "-af", "alimiter=limit=0.8", "-r", "60", "-c:v", "libx264", "-preset", "fast", "-crf", "21", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-shortest", join(out, "full.mp4")]);
console.log(list.length, "帧", cues.length, "声", Math.round((list.at(-1)!.t - start) / 1000), "秒"); process.exit(0);
