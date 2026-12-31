// 录一段：从快赢的局面接着打到过关，看得到出牌、叫醒、做宝石、过关。先 vite build。
//   npx tsx scripts/ed-stage/record.ts 输出.mp4 关:难度:人数 [390x844]   ED_LAST 从赢之前多少步开始（默认 12）
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { apply, SEATS, setup, waiting, type Level, type Move, type Stage, type State } from "../../packages/eternal-decks/src/engine.ts";
import { rank } from "../../packages/eternal-decks/src/bot.ts";
import { ED_DEFAULT } from "../../packages/eternal-decks/src/protocol.ts";
import { doMove } from "./play.ts";
const [out, what = "A:beginner:3", size = "390x844"] = process.argv.slice(2), [stage, level, n0] = what.split(":") as [Stage, Level, string], n = +n0, [W, H] = size.split("x").map(Number), K = W < 900 ? 2 : 1, LAST = Number(process.env.ED_LAST ?? 12), data = mkdtempSync(join(tmpdir(), "ed-rec-")), PORT = 8800 + Math.floor(Math.random() * 700), base = `http://127.0.0.1:${PORT}`; mkdirSync(join(data, "ed")); mkdirSync(join(data, "f"));
let seed = Number(process.env.ED_SEED ?? 5); const rng = (k: number) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed >> 8) % k; };
/** 让电脑自己打，挑一局赢的，而且最后几步里我自己叫醒过一族、做过宝石 */
function find(): State {
  let best: State | null = null, top = -1; const t0 = Date.now();
  while (Date.now() - t0 < 25_000 && top < 5) {
    const s = setup({ stage, level, n, colors: [...SEATS], first: true, ...(stage === "A" ? { goal: 4 } : {}) }, rng), past: { s: State; w: number; m: Move }[] = [];
    for (let i = 0; i < 400 && !s.result; i++) { const w = waiting(s)[0], before = structuredClone(s), m = rank(s, w)[0]?.move; if (!m) break; try { apply(s, w, m, rng); } catch { break; } past.push({ s: before, w, m }); }
    if (!s.result?.win) continue; for (let k = Math.max(0, past.length - LAST); k < past.length - 7; k++) { const l = past.slice(k), me = l.filter(x => x.w === 0).map(x => x.m), v = (me.some(m => m.type === "ANSWER" && m.e) ? 2 : 0) + (me.some(m => m.type === "JEWEL") ? 2 : 0) + (l.at(-1)!.w === 0 ? 1 : 0); if (l[0].w === 0 && l[0].s.step === "turn" && v > top) { top = v; best = l[0].s; } }
  }
  console.log("挑到", top); return best!;
}
const s0 = find(), now = Date.now(), names = ["阿满", "小葵", "山雀", "陶罐"], file = join(data, "ed", "AAAA.json"); writeFileSync(file, JSON.stringify({ schema: 1, code: "AAAA", createdAt: now, updatedAt: now, version: 1, hostId: "p0", players: names.slice(0, n).map((name, k) => ({ id: "p" + k, name, token: "tok" + k, ...(k ? { bot: true } : {}) })), state: s0, settings: { ...ED_DEFAULT, stage, level, pace: "none" }, match: 1, cleared: [], tries: { [`${stage}:${level}`]: 1 }, best: {}, log: [] }));
const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env: { ...process.env, PORT: String(PORT), HOST: "127.0.0.1", WT_DISABLE: "1", ED_DATA_DIR: join(data, "ed"), DBD_DATA_DIR: join(data, "d"), PARTY_DATA_DIR: join(data, "p") } as Record<string, string>, stdio: "ignore" }); process.on("exit", () => server.kill("SIGKILL")); for (let i = 0; i < 150; i++) { try { if ((await fetch(base + "/api/health")).ok) break; } catch { /* 还没起来 */ } await new Promise(r => setTimeout(r, 200)); }
const browser = await chromium.launch({ executablePath: process.env.PW_CHROME ?? "/opt/pw-browsers/chromium" }), p = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: K, isMobile: W < 900, hasTouch: true })).newPage(); await p.addInitScript("globalThis.__name = f => f; localStorage.setItem('zl:nickname', '阿满'); localStorage.setItem('ed-seat-AAAA', 'tok0');"); p.on("pageerror", e => console.log("报错", e.message));
await p.addInitScript(() => addEventListener("pointerdown", e => { const d = document.createElement("i"); d.style.cssText = `position:fixed;z-index:99999;left:${e.clientX - 19}px;top:${e.clientY - 19}px;width:38px;height:38px;border-radius:50%;background:rgba(92,53,150,.45);box-shadow:0 0 0 2px #fff;pointer-events:none;transition:opacity .45s,transform .45s`; document.body.append(d); setTimeout(() => { d.style.opacity = "0"; d.style.transform = "scale(1.5)"; }, 90); setTimeout(() => d.remove(), 650); }, true));
await p.goto(base + "/?game=ed&room=AAAA"); await p.locator(".ed-table").waitFor(); await p.waitForTimeout(500);
const cdp = await p.context().newCDPSession(p), frames: [string, number][] = []; let k = 0; cdp.on("Page.screencastFrame", f => { const name = join(data, "f", `${String(k++).padStart(6, "0")}.jpg`); writeFileSync(name, Buffer.from(f.data, "base64")); frames.push([name, f.metadata.timestamp ?? Date.now() / 1000]); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {}); }); await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: W * K, maxHeight: H * K, everyNthFrame: 1 });
const t0 = Date.now(), did: string[] = []; await p.waitForTimeout(900); let end = "没打完";
while (Date.now() - t0 < 150_000) {
  if (await p.getByTestId("ed-final").count()) { end = "打完"; await p.waitForTimeout(4000); break; } let s: State | null = null; try { s = JSON.parse(readFileSync(file, "utf8")).state; } catch { /* 正在写 */ }
  const mine = s && !s.result && waiting(s)[0] === 0 && !await p.locator(".ed-table[data-busy]").count(); if (!mine) { await p.waitForTimeout(150); continue; }
  await p.waitForTimeout(700); const m = rank(s!, 0)[0].move; did.push(m.type + ("recipe" in m ? ":" + m.recipe : "")); try { await doMove(p, m, 650); } catch (e) { console.log("没点成", JSON.stringify(m), String(e).split("\n")[0]); await p.keyboard.press("Escape"); } await p.waitForTimeout(500);
}
await cdp.send("Page.stopScreencast"); await p.screenshot({ path: out.replace(/\.mp4$/, "-结尾.png") }); await browser.close(); server.kill("SIGKILL"); const list = join(data, "l.txt"); writeFileSync(list, frames.map(([f, t], i) => `file '${f}'\nduration ${Math.max(.001, (frames[i + 1]?.[1] ?? t + .5) - t).toFixed(4)}`).join("\n") + `\nfile '${frames.at(-1)![0]}'\n`);
const r = spawnSync(process.env.FFMPEG ?? "ffmpeg", ["-y", "-f", "concat", "-safe", "0", "-i", list, "-vf", `fps=30,scale=${W * K}:${H * K}:flags=lanczos,format=yuv420p`, "-c:v", "libx264", "-preset", "fast", "-crf", "22", "-movflags", "+faststart", out], { encoding: "utf8" }); console.log(r.status === 0 ? `${out} ${Math.round((Date.now() - t0) / 1000)} 秒 ${k} 帧 ${end}` : r.stderr?.slice(-500) ?? r.error, did.join(" ")); rmSync(data, { recursive: true, force: true }); process.exit(0);
