// 录一整局：npx tsx scripts/mb-stage/record.ts 输出目录。先 build。
// MB_WIDE=1 录电脑端；MB_MAX 最长秒数；MB_TRY 多录几局挑一局；FFMPEG、PW_CHROME 可指定。
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import type { MbSnapshot } from "../../packages/mindbug/src/protocol.ts";

const out = process.argv[2] ?? join(tmpdir(), "mb-rec"), wide = !!process.env.MB_WIDE, MAX = Number(process.env.MB_MAX ?? 130) * 1000, PORT = 7100 + Math.floor(Math.random() * 800), base = `http://127.0.0.1:${PORT}`, ff = process.env.FFMPEG ?? "ffmpeg"; mkdirSync(out, { recursive: true });
const data = mkdtempSync(join(tmpdir(), "mb-rec-")), server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env: { ...process.env, PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1", MB_DATA_DIR: join(data, "mb"), DBD_DATA_DIR: join(data, "dbd"), PARTY_DATA_DIR: join(data, "party") } as Record<string, string>, stdio: "ignore" }); process.on("exit", () => server.kill("SIGKILL"));
for (let i = 0; i < 150; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* 还没起来 */ } await new Promise(r => setTimeout(r, 200)); }
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {}), [width, height, k] = wide ? [1440, 900, 1] : [390, 844, 2];
const p = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: k, isMobile: !wide, hasTouch: !wide })).newPage(); let snap: MbSnapshot | null = null;
await p.addInitScript("globalThis.__name = f => f; try { localStorage.setItem('zl:nickname', '阿满'); } catch {}");
// 手指点在哪，画个小圆点，录屏里看得清
await p.addInitScript(() => addEventListener("pointerdown", e => { const d = document.createElement("i"); d.style.cssText = `position:fixed;z-index:99999;left:${e.clientX - 19}px;top:${e.clientY - 19}px;width:38px;height:38px;border-radius:50%;background:rgba(255,255,255,.5);pointer-events:none;transition:opacity .45s,transform .45s`; document.body.append(d); setTimeout(() => { d.style.opacity = "0"; d.style.transform = "scale(1.5)"; }, 90); setTimeout(() => d.remove(), 650); }, true));
p.on("websocket", ws => ws.on("framereceived", f => { const t = String(f.payload), i = t.indexOf("["); if (!/^4[23]/.test(t) || i < 0) return; try { const a = JSON.parse(t.slice(i)), s = a[0] === "mb:update" ? a[1] : a[0]?.snapshot; if (s?.settings) snap = s; } catch { /* 别的 */ } }));
await p.goto(base + "/?game=mb"); await p.waitForTimeout(1500);
const cdp = await p.context().newCDPSession(p), frames: [string, number][] = []; let n = 0; const dir = join(data, "f"); mkdirSync(dir);
cdp.on("Page.screencastFrame", f => { const name = join(dir, `${String(n++).padStart(6, "0")}.jpg`); writeFileSync(name, Buffer.from(f.data, "base64")); frames.push([name, f.metadata.timestamp ?? Date.now() / 1000]); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {}); });
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: width * k, maxHeight: height * k, everyNthFrame: 1 }); const t0 = Date.now(), wait = (ms: number) => p.waitForTimeout(ms), tap = (q: string, i = 0) => p.locator(q).nth(i).click({ timeout: 1500 }).then(() => true, () => false);
await wait(1200); await p.getByRole("button", { name: "开一桌" }).click(); await wait(1200); await tap("[data-testid=mb-add-bot]"); await wait(1500); await tap("[data-testid=mb-start]");
const mine = ".mb-row[data-mine] .mb-spot[data-can]", foe = ".mb-row:not([data-mine]) .mb-spot[data-can]"; let turn = 0;
while (Date.now() - t0 < MAX) {
  const s = snap as MbSnapshot | null, v = s?.view; if (v && v.win !== null) { await p.locator(".mb-end").waitFor({ timeout: 15_000 }).catch(() => {}); await wait(3200); break; }
  const me = s ? s.players.findIndex(x => x.id === s.mySeat) : -1; if (!v?.ask || v.ask.who !== me || !await p.locator(`[data-ask="${v.ask.k}"]`).count()) { await wait(120); continue; } await wait(900); const q = v.ask.k;
  if (q === "act") { const can = await p.locator(mine).count(), hands = await p.locator(".mb-hand .mb-spot").count(); if (can && (turn++ % 5 > 1 || !hands)) { await tap(mine, turn % can); await wait(1100); if (await p.locator(foe).count()) { await tap(foe); await wait(700); } await tap("[data-testid=mb-attack]"); } else { await tap(".mb-hand .mb-spot", turn++ % Math.max(1, hands)); await wait(1300); await tap("[data-testid=mb-play]"); } await wait(500); continue; }
  if (q === "bug") { await wait(1100); await tap(turn > 1 ? "[data-testid=mb-yes]" : "[data-testid=mb-no]"); await wait(400); continue; }
  for (let i = 0; i < 4 && await p.getByTestId("mb-yes").isDisabled().catch(() => false); i++) { await tap(".mb-shelf .mb-spot[aria-pressed=false], .mb-row .mb-spot[data-can][aria-pressed=false], .mb-hand .mb-spot[aria-pressed=false]"); await wait(700); } if (!await tap("[data-testid=mb-yes]:not(:disabled)")) await tap("[data-testid=mb-no]"); await wait(400);
}
await cdp.send("Page.stopScreencast"); const sec = Math.round((Date.now() - t0) / 1000), list = join(data, "l.txt"); writeFileSync(list, frames.map(([f, t], i) => `file '${f}'\nduration ${Math.max(.001, (frames[i + 1]?.[1] ?? t + .5) - t).toFixed(4)}`).join("\n") + `\nfile '${frames.at(-1)![0]}'\n`);
await browser.close(); server.kill("SIGKILL"); const file = join(out, wide ? "电脑端.mp4" : "手机.mp4"), r = spawnSync(ff, ["-y", "-f", "concat", "-safe", "0", "-i", list, "-vf", `fps=30,scale=${width * k}:${height * k}:flags=lanczos,format=yuv420p`, "-c:v", "libx264", "-preset", "fast", "-crf", "21", "-movflags", "+faststart", file], { encoding: "utf8" });
console.log(r.status === 0 ? `${file} ${sec} 秒，${n} 帧，${(snap as MbSnapshot | null)?.view?.win === null ? "没打完" : "打完"}` : r.stderr.slice(-600)); rmSync(data, { recursive: true, force: true }); process.exit(r.status ?? 1);
