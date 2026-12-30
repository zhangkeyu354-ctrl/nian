// 正常速度打一局（一个人加几个电脑），录成带声音的高清录像。先 npm run build，再 npx tsx scripts/mt-stage/record.ts 输出目录
// 网页里的时间放慢三倍来拍，再按正常速度放，动画才有足够的帧；声音在网页里按放慢前的时刻离线合成。
// 环境变量：PW_CHROME；MT_BOTS 几个电脑；MT_WIDE=1 录电脑横屏；MT_MAX 最多录几秒（放出来的秒数）；MT_TRY 没人赢就换一局，最多几次。
import { chromium } from "playwright";
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CARDS } from "../../packages/muffin-time/src/cards.ts";
import { think } from "../../packages/muffin-time/src/bot.ts";
import type { Move, Params } from "../../packages/muffin-time/src/engine.ts";
import type { MtSnapshot } from "../../packages/muffin-time/src/protocol.ts";
const SLOW = 3, wide = !!process.env.MT_WIDE, [W, H, DPR] = wide ? [1280, 720, 1.5] : [390, 844, 2], out = process.argv[2] ?? "output/mt-record", port = Number(process.env.MT_PORT ?? 3493), base = `http://127.0.0.1:${port}`, frames = join(out, "frames"), BOTS = Number(process.env.MT_BOTS ?? 3), MAX = Number(process.env.MT_MAX ?? 90);
const data = mkdtempSync(join(tmpdir(), "mt-rec-")), env: NodeJS.ProcessEnv = { ...process.env, PORT: String(port), HOST: "127.0.0.1", WT_DISABLE: "1", MT_PACE: String(SLOW), MT_DATA_DIR: join(data, "mt"), DBD_DATA_DIR: join(data, "dbd"), PARTY_DATA_DIR: join(data, "party") };
const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: "ignore" }); process.on("exit", () => server.kill());
let pace = 1; const wait = (ms: number) => new Promise(r => setTimeout(r, ms * pace));
for (let i = 0; i < 100; i++) { if (await fetch(base + "/api/health").then(r => r.ok, () => false)) break; await wait(200); }
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME, args: [`--force-device-scale-factor=${DPR}`, `--window-size=${W},${H}`, "--autoplay-policy=no-user-gesture-required", "--hide-scrollbars"] });
const ctx = await browser.newContext({ viewport: null }), p = await ctx.newPage(); let snap: MtSnapshot | null = null; p.setDefaultTimeout(6000);
p.on("websocket", ws => ws.on("framereceived", f => { const t = String(f.payload), i = t.indexOf("["); if (!/^4[23]/.test(t) || i < 0) return; try { const a = JSON.parse(t.slice(i)), s = a[0] === "mt:update" ? a[1] : a[0]?.snapshot; if (s?.settings) snap = s; } catch { /* 别的消息 */ } }));
await p.addInitScript(`globalThis.__name = f => f; const real = Date.now.bind(Date); let z = 0; const keep = [], link = AudioNode.prototype.connect; AudioNode.prototype.connect = function (...a) { keep.push(this); return link.apply(this, a); }; // 不留着引用，没开始合成的声音会被回收
  globalThis.AudioContext = function () { const c = new OfflineAudioContext(1, 44100 * ${MAX + 20}, 44100); Object.defineProperty(c, "currentTime", { get: () => z ? Math.max(0, (real() - z) / 1000 / ${SLOW}) : 0 }); Object.defineProperty(c, "state", { get: () => "running" }); (globalThis.__tracks ??= []).push(c); return c; }; globalThis.__zero = () => { z = real(); };
  let k = 1, r0 = 0, v0 = 0; const now = performance.now.bind(performance), later = globalThis.setTimeout, frame = globalThis.requestAnimationFrame; performance.now = () => v0 + (now() - r0) / k; globalThis.setTimeout = (f, ms, ...a) => later(f, (ms ?? 0) * k, ...a); globalThis.requestAnimationFrame = f => frame(() => f(performance.now())); { const d0 = real(); let dv = 0, dr = d0, dk = 1; Date.now = () => d0 + dv + (real() - dr) / dk; globalThis.__slowDate = x => { dv += (real() - dr) / dk; dr = real(); dk = x; }; } globalThis.__slow = x => { globalThis.__slowDate(x); const v = performance.now(); r0 = now(); v0 = v; k = x; }; `);
const cdp = await ctx.newCDPSession(p); await cdp.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: DPR, mobile: !wide });
const setSlow = async (x: number) => { pace = x; await p.evaluate(x => (globalThis as unknown as { __slow: (x: number) => void }).__slow(x), x); await cdp.send("Animation.enable"); await cdp.send("Animation.setPlaybackRate", { playbackRate: 1 / x }); };
let list: { t: number; f: string }[] = [], on = false, serial = 0, ok = false, zero = 0;
cdp.on("Page.screencastFrame", e => { void cdp.send("Page.screencastFrameAck", { sessionId: e.sessionId }).catch(() => {}); if (!on) return; const f = `${String(serial++).padStart(6, "0")}.jpg`; list.push({ t: e.metadata.timestamp! * 1000, f }); writeFileSync(join(frames, f), Buffer.from(e.data, "base64")); });
const rng = (n: number) => Math.floor(Math.random() * n), click = (q: string) => p.locator(q).first().click({ timeout: 2500, force: true });
/** 把想好的一步照着界面点出来 */
async function play(m: Move, me: number) {
  const names = snap!.players.map(x => x.name.replace(/^电脑·/, "")), person = (i: number) => p.locator(".mt-people button").filter({ hasText: i === me ? "自己" : names[i] }).first().click({ timeout: 2500 });
  if (m.type === "DRAW" || m.type === "END") { await p.getByTestId("mt-draw").click(); return; } if (m.type === "CALL") { await p.getByTestId("mt-call").click({ force: true }); return; } if (m.type === "PASS") { await p.getByTestId("mt-pass").click(); return; }
  if (m.type === "SET" || m.type === "PLAY") {
    const x = m as Params & { c: number }; if (snap!.view!.ask) { const r = snap!.view!.ask.k === "window" ? (snap!.view!.ask.can ?? []).indexOf(m.c) : -1; if (r >= 0 && snap!.view!.ask.k === "window" && snap!.view!.ask.can!.length > 1) await p.locator(".mt-row button").nth(r).click(); } else await p.getByTestId("mt-c" + m.c).click(); await wait(900);
    if (x.with !== undefined) { await p.getByTestId("mt-c" + x.with).click(); await wait(500); } if (x.v === 0 || x.v === 1) await p.locator(".mt-dock .mt-seg button").nth(x.v).click({ timeout: 800 }).catch(() => {}); const need = CARDS[m.c].need; if (["mine1", "mine2", "mineAny"].includes(need ?? "")) for (const c of x.cs?.length ? x.cs : (snap!.view!.hands[me] ?? []).filter(y => y !== m.c && y !== x.with).slice(0, 1)) { await p.getByTestId("mt-c" + c).click(); await wait(350); }
    if (x.to !== undefined && snap!.view!.n > 2) { await person(x.to).catch(() => {}); await wait(500); } if (x.to2 !== undefined) { await person(x.to2).catch(() => {}); await wait(400); } await p.getByTestId(snap!.view!.ask ? "mt-counter" : "mt-play").click({ timeout: 1500 }); return;
  }
}
async function answer() { // 问什么答什么
  const a = snap!.view!.ask!; if (a.k === "drop") { for (let i = 0; i < 15 && await p.getByTestId("mt-drop").isDisabled(); i++) { await p.locator(".mt-hand button[aria-pressed=false]").last().click(); await wait(300); } await wait(400); await p.getByTestId("mt-drop").click(); return; }
  if (await p.locator(".mt-buzz").count()) { for (let i = 0; i < 40; i++) { const st = await p.locator(".mt-buzz").getAttribute("data-st", { timeout: 500 }).catch(() => "sent"); if (st === "sent") return; if (st !== "wait") { if (a.k === "game" && a.g === "stop" && st === "lit") await wait(7400); await p.locator(".mt-buzz").dispatchEvent("pointerdown"); } await wait(180); } return; }
  for (const q of [".mt-sheet .mt-grid button", ".mt-sheet .mt-people button"]) if (await p.locator(q).count()) { await click(q); await wait(600); } const l = p.locator(".mt-sheet .mt-go:not(:disabled), .mt-sheet .mt-opts .mt-alt:not(:disabled), .mt-sheet .mt-two button:not(:disabled)"), n = await l.count(); if (n) await l.nth(rng(n)).click({ timeout: 1500 });
}
for (let k = 0; k < Number(process.env.MT_TRY ?? 4) && !ok; k++) {
  if (k) await setSlow(1).catch(() => {}); snap = null; if (k) { await cdp.send("Page.navigate", { url: "about:blank" }); await wait(500); await cdp.send("Storage.clearDataForOrigin", { origin: base, storageTypes: "all" }); } await p.goto(base + "/?game=mt"); await wait(1200); await p.getByLabel("昵称").fill("阿满"); await p.getByRole("button", { name: "开一桌" }).click(); await p.getByTestId("mt-code").waitFor(); for (let n = 0; n < BOTS; n++) { await p.getByTestId("mt-add-bot").click(); await p.locator(".mt-crew li").nth(n + 1).waitFor(); await wait(200); }
  await wait(1200); rmSync(frames, { recursive: true, force: true }); mkdirSync(frames, { recursive: true }); list = []; serial = 0; await setSlow(SLOW); await cdp.send("Page.startScreencast", { format: "jpeg", quality: 88, maxWidth: W * DPR, maxHeight: H * DPR, everyNthFrame: 1 }); await p.evaluate(() => (globalThis as unknown as { __zero: () => void }).__zero()); zero = Date.now(); on = true; await wait(800); await p.getByTestId("mt-start").click(); await wait(1600);
  let still = "", since = Date.now();
  while (Date.now() - zero < MAX * 1000 * SLOW) {
    const v = snap!.view!, me = snap!.players.findIndex(x => x.id === snap!.mySeat); if (v.win !== null) { await wait(4200); ok = true; break; } if (await p.locator(".mt-boom").count()) { await wait(150); continue; }
    const key = `${v.seq}:${v.asks}:${v.acts}`; if (key !== still) { still = key; since = Date.now(); } const mine = v.waiting.includes(me); if (!mine && me >= 0 && v.sizes[me] === v.goal && !v.called[me] && await p.getByTestId("mt-call").count()) { await wait(500); await p.getByTestId("mt-call").click({ force: true, timeout: 1000 }).catch(() => {}); continue; } if (!mine) { await wait(120); continue; } await wait(v.ask ? 900 : 1100); if (snap!.view!.asks !== v.asks || snap!.view!.seq !== v.seq) continue;
    try { if (v.ask && v.ask.k !== "window") await answer(); else { const m = Date.now() - since > 9000 * SLOW ? { type: v.ask ? "PASS" : v.did ? "END" : "DRAW" } as Move : think(v, me, rng) ?? { type: v.ask ? "PASS" : v.did ? "END" : "DRAW" } as Move; await play(m, me); } } catch { await p.keyboard.press("Escape").catch(() => {}); if (await p.locator(".mt-dock .mt-alt").count()) await click(".mt-dock .mt-alt").catch(() => {}); if (!v.ask) await p.getByTestId("mt-draw").click({ timeout: 1000 }).catch(() => {}); else await p.getByTestId("mt-pass").click({ timeout: 800 }).catch(() => {}); } await wait(500);
  }
  on = false; await cdp.send("Page.stopScreencast"); console.log(ok ? "录到结局" : "没人赢，时间到"); if (!ok && k + 1 >= Number(process.env.MT_TRY ?? 4)) break;
}
const tracks = await p.evaluate(() => ((globalThis as unknown as { __tracks?: unknown[] }).__tracks ?? []).length), wav = await p.evaluate(async () => { const all = (globalThis as unknown as { __tracks?: OfflineAudioContext[] }).__tracks ?? []; if (!all.length) return ""; const b = new Float32Array(all[0].length); for (const c of all) (await c.startRendering()).getChannelData(0).forEach((x, k) => { b[k] += x; }); const i = new Int16Array(b.length); for (let k = 0; k < b.length; k++) i[k] = Math.max(-1, Math.min(1, b[k])) * 32767; const u = new Uint8Array(i.buffer); let s = ""; for (let k = 0; k < u.length; k += 32768) s += String.fromCharCode(...u.subarray(k, k + 32768)); return btoa(s); });
await browser.close(); server.kill(); await wait(300); rmSync(data, { recursive: true, force: true, maxRetries: 5 }); writeFileSync(join(out, "sound.raw"), Buffer.from(wav, "base64"));
for (const x of list) x.t = zero + (x.t - zero) / SLOW; writeFileSync(join(out, "list.txt"), list.map((x, i) => `file 'frames/${x.f}'\nduration ${(((list[i + 1]?.t ?? x.t + 40) - x.t) / 1000).toFixed(4)}`).join("\n") + "\n");
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-i", join(out, "list.txt"), "-f", "s16le", "-ac", "1", "-ar", "44100", "-i", join(out, "sound.raw"), "-af", "alimiter=limit=0.8", "-r", "60", "-c:v", "libx264", "-preset", "fast", "-crf", "21", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-shortest", join(out, "full.mp4")]);
console.log(tracks, "条音轨", list.length, "帧", Math.round((list.at(-1)!.t - zero) / 1000), "秒"); process.exit(0);
