// 演出短片：先 npm run build，再 pip install imageio-ffmpeg。一帧一帧拨动画时间拍，不掉帧。BW_OUT=成片.mp4，BW_SIZE=390x844。
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { SHOWS, LOOKS, room } from "./bw-fixtures.ts";
import { chrome, folder, serve } from "./bw-server.ts";
const ORDER: [string, number][] = [["出场皇冠", 2300], ["出场跑车", 2000], ["出场金库", 1900], ["谈完", 1500], ["技师", 2300], ["杂技师", 2300], ["打手", 2200], ["精神师", 2300], ["军师", 2300], ["司机", 2300], ["告密者", 2300], ["骗子", 2300], ["策划", 2300], ["撞三个", 2500], ["点名", 2300], ["分赃", 2600], ["收工4", 4800]];
// BW_SCENES=精神师,分赃 只拍几段
const only = process.env.BW_SCENES?.split(",");
const FPS = 24, out = process.env.BW_OUT ?? "bw.mp4", [w, h] = (process.env.BW_SIZE ?? "390x844").split("x").map(Number), all = { ...LOOKS, ...SHOWS }, tmp = mkdtempSync(join(tmpdir(), "bw-film-")), dir = folder();
const jobs = ORDER.filter(x => !only || only.includes(x[0])).map(([k, ms], i) => ({ k, ms, i, code: room(join(dir, "bw"), all[k]()) })), server = await serve(dir, { BW_QUIET_BOTS: "1" }), browser = await chromium.launch(chrome()), list = jobs.map(j => join(tmp, String(j.i)));
const queue = [...jobs]; await Promise.all(Array.from({ length: 4 }, async () => { for (let j = queue.shift(); j; j = queue.shift()) {
  const p = await (await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: w > 700 ? 1 : 1.5 })).newPage(); mkdirSync(list[j.i]); await p.addInitScript(([k, v]) => localStorage.setItem(k, v), ["bw-seat-" + j.code, `seat-token-${j.code}-0`]);
  await p.goto(`${server.base}/?game=bw&room=${j.code}`); await p.locator(".bw-opening, .bw-act, .bw-hush, .bw-rain, .bw-finale").first().waitFor({ state: "attached", timeout: 20_000 }); await p.evaluate(() => Promise.all([...document.images].map(x => x.decode().catch(() => {}))));
  for (let f = 0; f < j.ms * FPS / 1000; f++) { await p.evaluate(t => { for (const a of document.getAnimations()) { a.pause(); a.currentTime = t; } }, f * 1000 / FPS); await p.screenshot({ path: join(list[j.i], String(f).padStart(4, "0") + ".jpg"), type: "jpeg", quality: 92 }); }
  await p.context().close();
} })); await browser.close(); await server.stop();
const ff = execFileSync("python3", ["-c", "import imageio_ffmpeg as i;print(i.get_ffmpeg_exe())"]).toString().trim(), n = jobs.length;
execFileSync(ff, ["-y", "-loglevel", "error", ...list.flatMap(d => ["-framerate", String(FPS), "-i", join(d, "%04d.jpg")]), "-filter_complex", `${jobs.map((_, i) => `[${i}:v]`).join("")}concat=n=${n}:v=1:a=0,scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p`, "-c:v", "libx264", "-crf", "21", "-movflags", "+faststart", out]); rmSync(tmp, { recursive: true }); console.log("成片", out); process.exit(0);
