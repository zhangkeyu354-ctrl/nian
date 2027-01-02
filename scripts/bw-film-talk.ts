// 谈判短片：看报价、请别人走、收下钱。真按按钮，按真时间录。BW_OUT=成片.mp4，BW_SIZE=390x844。
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { LOOKS, room } from "./bw-fixtures.ts";
import { chrome, folder, serve } from "./bw-server.ts";
const [width, height] = (process.env.BW_SIZE ?? "390x844").split("x").map(Number), out = process.env.BW_OUT ?? "谈判.mp4", tmp = mkdtempSync(join(tmpdir(), "bw-talk-")), dir = folder(), code = room(join(dir, "bw"), LOOKS.谈判4()), server = await serve(dir, { BW_QUIET_BOTS: "1" }), browser = await chromium.launch(chrome());
const p = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1.5 })).newPage(); await p.addInitScript(([k, v]) => localStorage.setItem(k, v), ["bw-seat-" + code, `seat-token-${code}-0`]);
await p.goto(`${server.base}/?game=bw&room=${code}`); await p.locator(".bw-offer").waitFor(); await p.evaluate(() => Promise.all([...document.images].map(x => x.decode().catch(() => {}))));
// 手指按在哪，看片的人要看得到
await p.addStyleTag({ content: ".finger{position:fixed;z-index:99;width:44px;height:44px;margin:-22px;border-radius:50%;background:#fff8;box-shadow:0 0 0 3px #fffc;pointer-events:none;animation:fg .5s both}@keyframes fg{0%{transform:scale(1.7);opacity:0}40%{transform:none;opacity:1}100%{opacity:0}}" });
const shots: [string, number][] = []; let on = true; const t0 = Date.now(), roll = (async () => { while (on) { const at = Date.now() - t0, f = join(tmp, shots.length + ".jpg"); writeFileSync(f, await p.screenshot({ type: "jpeg", quality: 90 })); shots.push([f, at]); } })();
const tap = async (sel: string, rest: number) => { const e = p.locator(sel).first(), b = (await e.boundingBox())!; await p.evaluate(([x, y]) => { const d = document.createElement("i"); d.className = "finger"; d.style.left = x + "px"; d.style.top = y + "px"; document.body.append(d); setTimeout(() => d.remove(), 600); }, [b.x + b.width / 2, b.y + b.height / 2]); await p.waitForTimeout(220); await e.click(); await p.waitForTimeout(rest); };
await p.waitForTimeout(1600); await tap('[data-testid="bw-seat-2"]', 1300); await tap('.bw-step .bw-btn', 2200); await tap('[data-testid="bw-open-ask-0"]', 1300); await tap('.bw-panel .bw-row .bw-btn:last-child', 900); await tap('[data-testid="bw-take-0"]', 3200);
on = false; await roll; await browser.close(); await server.stop();
writeFileSync(join(tmp, "list.txt"), shots.map(([f, at], i) => `file '${f}'\nduration ${(((shots[i + 1]?.[1] ?? at + 400) - at) / 1000).toFixed(3)}`).join("\n"));
const ff = execFileSync("python3", ["-c", "import imageio_ffmpeg as i;print(i.get_ffmpeg_exe())"]).toString().trim(); execFileSync(ff, ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", join(tmp, "list.txt"), "-vf", "fps=24,scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p", "-c:v", "libx264", "-crf", "20", "-movflags", "+faststart", out]); rmSync(tmp, { recursive: true }); console.log("成片", out, shots.length, "张"); process.exit(0);
