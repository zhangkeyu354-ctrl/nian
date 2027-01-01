// 录一整局：npx tsx scripts/gd-stage/record.ts 输出目录。先 build。
// GD_SIZE 尺寸（默认手机横屏 844x390，两倍清晰度）；GD_MAX 最长秒数；FFMPEG、PW_CHROME 可指定。
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import type { GdSnapshot } from "../../packages/guandan/src/protocol.ts";

const out = process.argv[2] ?? join(tmpdir(), "gd-rec"), [width, height] = (process.env.GD_SIZE ?? "844x390").split("x").map(Number), wide = Math.min(width, height) > 500, MAX = Number(process.env.GD_MAX ?? 130) * 1000, PORT = 7100 + Math.floor(Math.random() * 800), base = `http://127.0.0.1:${PORT}`, ff = process.env.FFMPEG ?? "ffmpeg"; mkdirSync(out, { recursive: true });
const data = mkdtempSync(join(tmpdir(), "gd-rec-")), server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env: { ...process.env, PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1", GD_DATA_DIR: join(data, "gd"), DBD_DATA_DIR: join(data, "dbd"), PARTY_DATA_DIR: join(data, "party") } as Record<string, string>, stdio: "ignore" }); process.on("exit", () => server.kill("SIGKILL"));
for (let i = 0; i < 150; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* 还没起来 */ } await new Promise(r => setTimeout(r, 200)); }
const browser = await chromium.launch(process.env.PW_CHROME ? { executablePath: process.env.PW_CHROME } : {}), k = wide ? 1 : 2;
const p = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: k, isMobile: !wide, hasTouch: !wide })).newPage(); let snap: GdSnapshot | null = null;
await p.addInitScript("globalThis.__name = f => f; try { localStorage.setItem('zl:nickname', '阿满'); } catch {}");
// 手指点在哪，画个小圆点，录屏里看得清
await p.addInitScript(() => addEventListener("pointerdown", e => { const d = document.createElement("i"); d.style.cssText = `position:fixed;z-index:99999;left:${e.clientX - 19}px;top:${e.clientY - 19}px;width:38px;height:38px;border-radius:50%;background:rgba(255,255,255,.5);pointer-events:none;transition:opacity .45s,transform .45s`; document.body.append(d); setTimeout(() => { d.style.opacity = "0"; d.style.transform = "scale(1.5)"; }, 90); setTimeout(() => d.remove(), 650); }, true));
p.on("websocket", ws => ws.on("framereceived", f => { const t = String(f.payload), i = t.indexOf("["); if (!/^4[23]/.test(t) || i < 0) return; try { const a = JSON.parse(t.slice(i)), s = a[0] === "gd:update" ? a[1] : a[0]?.snapshot; if (s?.settings) snap = s; } catch { /* 别的 */ } }));
await p.goto(base + "/?game=gd"); await p.waitForTimeout(1500);
const cdp = await p.context().newCDPSession(p), frames: [string, number][] = []; let n = 0; const dir = join(data, "f"); mkdirSync(dir);
cdp.on("Page.screencastFrame", f => { const name = join(dir, `${String(n++).padStart(6, "0")}.jpg`); writeFileSync(name, Buffer.from(f.data, "base64")); frames.push([name, f.metadata.timestamp ?? Date.now() / 1000]); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {}); });
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: width * k, maxHeight: height * k, everyNthFrame: 1 }); const t0 = Date.now(), wait = (ms: number) => p.waitForTimeout(ms), tap = (q: string, i = 0) => p.locator(q).nth(i).click({ timeout: 1500 }).then(() => true, () => false);
await wait(1400); await p.getByRole("button", { name: "开一桌" }).click(); await wait(900); await p.getByRole("button", { name: /^1 副/ }).click(); await wait(500); await p.getByTestId("gd-shuffle").click(); await wait(900); await tap("[data-testid=gd-start]"); await wait(3300); await p.getByRole("button", { name: "先竖着" }).click({ timeout: 800 }).catch(() => {}); let sorted = false, step = -1, hands = 0;
// 穿插着逗一逗：扔东西、说话、表情
const FUN: Record<number, () => Promise<unknown>> = Object.fromEntries([[2, 1, 0], [4, 0, 1], [8, 2, 3]].map(([at, who, what]) => [at, async () => { await tap("[data-testid=gd-poke]", who); await wait(650); await tap(".gd-aim button", what); await wait(1300); }])); FUN[3] = async () => { await tap("[aria-label=说句话]"); await wait(900); await tap(".gd-says button", 2); await wait(900); }; FUN[6] = async () => { await tap("[aria-label=说句话]"); await wait(600); await p.getByRole("button", { name: "表情", exact: true }).click(); await wait(700); await tap(".gd-moods button", 2); await wait(900); };
const fling = async () => { const b = await p.locator(".gd-c[data-on]").last().boundingBox(); if (!b || !await p.locator("[data-testid=gd-play]:not(:disabled)").count()) return false; const x = b.x + 14, y = b.y + 10; await p.mouse.move(x, y); await p.mouse.down(); for (let i = 1; i <= 14; i++) { await p.mouse.move(x + (width / 2 - x) * .25 * i / 14, y - height * .2 * i / 14); await wait(16); } await wait(120); await p.mouse.up(); return true; };
while (Date.now() - t0 < MAX) {
  const s = snap as GdSnapshot | null, v = s?.view; if (v?.phase === "over") { await p.getByTestId("gd-result").waitFor({ timeout: 15_000 }).catch(() => {}); await wait(3600); break; }
  const me = s ? s.players.findIndex(x => x.id === s.mySeat) : -1; if (!v || !v.waits.includes(me) || v.step === step) { await wait(60); continue; }
  if (!sorted) { sorted = true; await wait(700); await tap("[data-testid=gd-sort]"); await wait(1100); }
  await wait(650); if (!await p.getByTestId("gd-hint").count()) { await tap("[data-testid=gd-pass]"); step = v.step; continue; }
  hands++; if (FUN[hands]) { await FUN[hands](); if ((snap as GdSnapshot | null)?.view?.step !== v.step) continue; }
  await tap("[data-testid=gd-hint]"); await wait(620); if (hands % 2 && await fling() || await tap("[data-testid=gd-play]:not(:disabled)")) { await wait(150); if (await p.locator(".gd-ways button").count()) { await wait(700); await tap(".gd-ways button"); } step = v.step; } else { await tap("[data-testid=gd-pass]"); step = v.step; }
}
await cdp.send("Page.stopScreencast"); const sec = Math.round((Date.now() - t0) / 1000), list = join(data, "l.txt"); writeFileSync(list, frames.map(([f, t], i) => `file '${f}'\nduration ${Math.max(.001, (frames[i + 1]?.[1] ?? t + .5) - t).toFixed(4)}`).join("\n") + `\nfile '${frames.at(-1)![0]}'\n`);
await browser.close(); server.kill("SIGKILL"); const file = join(out, `掼蛋_${width}x${height}.mp4`), r = spawnSync(ff, ["-y", "-f", "concat", "-safe", "0", "-i", list, "-vf", `fps=30,scale=${width * k}:${height * k}:flags=lanczos,format=yuv420p`, "-c:v", "libx264", "-preset", "fast", "-crf", "21", "-movflags", "+faststart", file], { encoding: "utf8" });
console.log(r.status === 0 ? `${file} ${sec} 秒，${n} 帧，${(snap as GdSnapshot | null)?.view?.phase === "over" ? "打完" : "没打完"}` : r.stderr.slice(-600)); rmSync(data, { recursive: true, force: true }); process.exit(r.status ?? 1);
