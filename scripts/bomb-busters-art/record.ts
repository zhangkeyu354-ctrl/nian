// 打一整局（一个人加几个电脑），录成带声音的高清竖屏录像。先 npm run build，再 npx tsx scripts/bomb-busters-art/record.ts 输出目录
// 网页和服务器的时间一起放慢几倍来拍，再按正常速度放，没有显卡也有足够的帧；声音按出声的时刻另外混。
// 环境变量：PW_CHROME 指向浏览器；BB_M 第几关；BB_N 几个人；BB_NEED=win / boom / any 只留想要的结局（不对就重录，最多 BB_TRY 次）；BB_SLOW 放慢几倍；BB_TURNS 我出手几次以后就收工；BB_CLUMSY=1 我闭着眼乱指，用来录爆炸。
import { chromium } from "playwright";
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { botMove } from "../../packages/bomb-busters/src/bot.ts";
import { YEL } from "../../packages/bomb-busters/src/engine.ts";
import type { BbSnapshot } from "../../packages/bomb-busters/src/protocol.ts";
const out = process.argv[2] ?? "output/bb-record", port = Number(process.env.BB_PORT ?? 3493), base = `http://127.0.0.1:${port}`, frames = join(out, "frames"), need = process.env.BB_NEED ?? "win", SLOW = Number(process.env.BB_SLOW ?? 3), seats = Number(process.env.BB_N ?? 4), level = process.env.BB_M ?? "4";
const data = mkdtempSync(join(tmpdir(), "bb-rec-")), env: NodeJS.ProcessEnv = { ...process.env, PORT: String(port), HOST: "127.0.0.1", WT_DISABLE: "1", BB_PACE: String(SLOW), BB_DATA_DIR: join(data, "bb"), DBD_DATA_DIR: join(data, "dbd"), PARTY_DATA_DIR: join(data, "party") };
const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: "ignore" }); process.on("exit", () => server.kill());
/** 按录像里的时间等 */
const wait = (ms: number) => new Promise(r => setTimeout(r, ms * SLOW)), raw = (ms: number) => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 100; i++) { if (await fetch(base + "/api/health").then(r => r.ok, () => false)) break; await raw(200); }
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME, args: ["--force-device-scale-factor=2", "--window-size=390,844", "--autoplay-policy=no-user-gesture-required", "--hide-scrollbars"] });
const ctx = await browser.newContext({ viewport: null }), p = await ctx.newPage(); p.setDefaultTimeout(30_000 * SLOW); let snap: BbSnapshot | null = null;
p.on("websocket", ws => ws.on("framereceived", f => { const t = String(f.payload), i = t.indexOf("["); if (!/^4[23]/.test(t) || i < 0) return; try { const a = JSON.parse(t.slice(i)), s = a[0] === "bb:update" ? a[1] : a[0]?.snapshot; if (s?.players && "cleared" in s) snap = s; } catch { /* 别的消息 */ } }));
// 记下每一声什么时候响、是哪一段；网页里的定时器慢下来
await p.addInitScript(`globalThis.__name = f => f; globalThis.__cues = []; const k = ${SLOW};
  const start = AudioBufferSourceNode.prototype.start; AudioBufferSourceNode.prototype.start = function (when, off, dur) { __cues.push({ at: Date.now(), wait: Math.max(0, when - this.context.currentTime) / k, off, dur, level: this.__vol?.gain.value ?? 1, rate: this.playbackRate.value }); return start.call(this, when, off, dur); };
  const link = AudioNode.prototype.connect; AudioNode.prototype.connect = function (to, ...rest) { if (to instanceof GainNode) this.__vol = to; return link.call(this, to, ...rest); };
  const r0 = performance.now(), now = performance.now.bind(performance), later = globalThis.setTimeout, every = globalThis.setInterval, frame = globalThis.requestAnimationFrame; performance.now = () => r0 + (now() - r0) / k; globalThis.setTimeout = (f, ms, ...a) => later(f, (ms ?? 0) * k, ...a); globalThis.setInterval = (f, ms, ...a) => every(f, (ms ?? 0) * k, ...a); globalThis.requestAnimationFrame = f => frame(() => f(performance.now()));`);
const cdp = await ctx.newCDPSession(p); await cdp.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
let list: { t: number; f: string }[] = [], marks: [number, string][] = [], on = false, serial = 0; const mark = (s: string) => marks.push([Date.now(), s]);
cdp.on("Page.screencastFrame", e => { void cdp.send("Page.screencastFrameAck", { sessionId: e.sessionId }).catch(() => {}); if (!on) return; const f = `${String(serial++).padStart(6, "0")}.jpg`; list.push({ t: e.metadata.timestamp! * 1000, f }); writeFileSync(join(frames, f), Buffer.from(e.data, "base64")); });
await p.goto(base + "/?game=bb"); await p.locator(".bb-form input").first().fill("阿月"); await p.getByRole("button", { name: "开一桌" }).click(); for (let n = 2; n <= seats; n++) { await p.getByTestId("bb-add-bot").click(); await p.locator(`.bb-people li:not(.add):nth-child(${n})`).waitFor(); }
const pick = async () => { await p.getByTestId("bb-mission").click(); await wait(500); await p.getByTestId("bb-m-" + level).click(); await wait(700); await p.getByTestId("bb-pick").click(); await wait(500); };
await cdp.send("Animation.enable"); await cdp.send("Animation.setPlaybackRate", { playbackRate: 1 / SLOW }); await cdp.send("Page.startScreencast", { format: "jpeg", quality: 88, maxWidth: 780, maxHeight: 1688, everyNthFrame: 1 });
const rnd = (n: number) => Math.floor(Math.random() * n), tile = (id: number) => p.locator(`.bb-tile[data-wire="${id}"] .bb-body`).click({ force: true }), /** 第 10 关谁都能先剪，队友抢先了按钮就按不下去：清掉重来 */ go = async () => { await wait(700); if (!await p.getByTestId("bb-go").click({ timeout: 3000 * SLOW }).then(() => true, () => false)) { await p.getByTestId("bb-back").click({ timeout: 500 }).catch(() => {}); return; } await raw(60); if (await p.getByTestId("bb-rethink").count()) { await wait(1300); await p.getByTestId("bb-go").click(); } }, over = () => snap?.view?.step === "over", ready = async () => !await p.locator(".bb-table[data-playing]").count() && await p.locator(".bb-table[data-turn]").count() > 0;
/** 把电脑想好的一步，照着界面一下一下点出来。点不出来的返回 false。 */
async function press(m: NonNullable<ReturnType<typeof botMove>>): Promise<boolean> {
  const num = (v: number) => p.locator(".bb-vals button", { hasText: new RegExp(`^${v === YEL ? "黄" : v}$`) }).click();
  if (m.type === "ANSWER") { const a = m.answer as { slot?: number; val?: number; seat?: number; pick?: string }; if (a.pick !== undefined || a.seat !== undefined) return false; if (a.slot !== undefined) await tile(a.slot); if (a.val !== undefined && await p.locator(".bb-vals").count()) { await wait(300); await num(a.val); } await go(); return true; }
  if (m.type === "CUT") {
    if (m.xy || m.cards || m.to !== undefined) return false;
    if (m.with) { await p.locator(m.with === "double" || m.with === "triple" ? '.bb-gear[data-gear="role"]' : `.bb-gear[data-gear="${m.with}"]`).click(); await wait(900); await p.locator(".bb-gearcard ~ .main").click(); await wait(450); }
    await tile(m.own); await wait(480); for (const id of m.with === "5" ? m.at.slice(0, 1) : m.at) { await tile(id); await wait(320); } await go(); return true;
  }
  if (m.type === "SOLO" && !m.fast && !m.cards && m.to === undefined) { await p.getByTestId("bb-chip-solo" + m.val).click(); await go(); return true; }
  if (m.type === "RED") { await p.getByTestId("bb-chip-red").click(); await go(); return true; }
  if (m.type === "GEAR" && ["8", "6", "9"].includes(m.id)) { await p.locator(`.bb-gear[data-gear="${m.id}"]`).click(); await wait(900); await p.locator(".bb-gearcard ~ .main").click(); await wait(400); if (m.val !== undefined) { await num(m.val); await go(); } return true; }
  return false;
}
let ok = false; const times = Number(process.env.BB_TRY ?? 6), turns = Number(process.env.BB_TURNS ?? 999);
for (let k = 0; k < times && !ok; k++) {
  rmSync(frames, { recursive: true, force: true }); mkdirSync(frames, { recursive: true }); list = []; marks = []; on = true; await p.evaluate(() => { (globalThis as unknown as { __cues: unknown[] }).__cues.length = 0; }); await wait(700);
  if (!k) await pick(); await p.getByTestId("bb-start").click(); await p.locator(".bb-brief").waitFor(); mark("任务单"); await wait(2200); await p.getByTestId("bb-ready").click(); let mine = 0;
  while (!over() && mine < turns) {
    if (!await ready()) { await raw(60); continue; } const v = snap!.view!, m = botMove(v, rnd); if (!m) { await raw(60); continue; }
    if (process.env.BB_CLUMSY && m.type === "CUT" && !m.with && !m.xy) { const l = v.stands.filter(x => x.seat !== v.me).flatMap(x => x.wires.filter(w => !w.cut && !w.no && !w.tags.length)); if (l.length) m.at = [l[rnd(l.length)].id]; } if (process.env.BB_DEBUG) console.log(JSON.stringify(m)); const seq = v.seq; await wait(500); mark(JSON.stringify(m).slice(0, 60)); if (!await press(m)) { if (!await press(botMove(v, rnd, true)!)) { console.log("点不出来", m); await raw(300); } } if (m.type === "CUT") mine++; for (let i = 0; i < 80 && snap!.view!.seq === seq; i++) await raw(50);
  }
  const win = !!snap!.view!.result?.win; ok = need === "any" || !over() || (need === "win") === win; mark(over() ? win ? "过关" : "爆炸" : "收工"); if (over()) await p.locator(".bb-final").waitFor(); await wait(ok ? 2600 : 100);
  console.log(k, over() ? win ? "过关" : "爆炸" : "收工", list.length); if (!ok) { on = false; await p.getByTestId("bb-lobby").click(); await p.getByTestId("bb-start").waitFor(); if (win) await pick(); }
}
await cdp.send("Page.stopScreencast"); if (!ok) { await browser.close(); throw Error("没录到想要的结果，再跑一次"); }
const cues = await p.evaluate(() => (globalThis as unknown as { __cues: { at: number; wait: number; off: number; dur: number; level: number; rate: number }[] }).__cues);
await browser.close(); server.kill(); rmSync(data, { recursive: true, force: true });
const zero = list[0].t, real = (t: number) => (t - zero) / SLOW / 1000;
writeFileSync(join(out, "list.txt"), list.map((x, i) => `file 'frames/${x.f}'\nduration ${(list[i + 1] ? real(list[i + 1].t) - real(x.t) : .04).toFixed(4)}`).join("\n") + "\n"); writeFileSync(join(out, "marks.json"), JSON.stringify(marks.map(([t, s]) => [real(t).toFixed(1), s])));
// 声音：把每一声按时刻叠到一条音轨上
const RATE = 44100, src = execFileSync("ffmpeg", ["-loglevel", "error", "-i", "apps/web/public/assets/bb/sound.mp3", "-f", "f32le", "-ac", "2", "-ar", String(RATE), "-"], { maxBuffer: 1 << 28 }), clip = new Float32Array(src.buffer, src.byteOffset, src.length >> 2), track = new Float32Array((Math.ceil(real(list.at(-1)!.t) * RATE) + RATE) * 2);
for (const c of cues) {
  const at = Math.round((real(c.at) + c.wait) * RATE), from = c.off * RATE;
  for (let i = 0; i < c.dur / c.rate * RATE; i++) { const x = from + i * c.rate, a = Math.floor(x), t = x - a; if (at + i < 0 || (at + i) * 2 >= track.length) continue; for (const k of [0, 1]) track[(at + i) * 2 + k] += ((clip[a * 2 + k] ?? 0) * (1 - t) + (clip[a * 2 + 2 + k] ?? 0) * t) * c.level; }
}
writeFileSync(join(out, "sound.raw"), Buffer.from(track.buffer));
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-i", join(out, "list.txt"), "-f", "f32le", "-ac", "2", "-ar", String(RATE), "-i", join(out, "sound.raw"), "-af", "alimiter=limit=0.8", "-r", "60", "-c:v", "libx264", "-preset", "fast", "-crf", "21", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-shortest", join(out, "full.mp4")]);
console.log(list.length, "帧", cues.length, "声", Math.round(real(list.at(-1)!.t)), "秒"); process.exit(0);
