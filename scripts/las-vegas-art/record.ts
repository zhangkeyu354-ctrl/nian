// 正常速度打一整局豪华版（一个人加两个电脑），录成带声音的高清竖屏录像。先 npm run build，再 npx tsx scripts/las-vegas-art/record.ts 输出目录
// 环境变量：SHELL_CHROME 指向 chrome-headless-shell；LV_SEED 换一局；LV_PACE=.1 前面快进，最后一轮打完才回到正常速度，用来单录结尾。
import { chromium } from "playwright";
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const out = process.argv[2] ?? "output/lv-record", port = Number(process.env.LV_PORT ?? 3488), base = `http://127.0.0.1:${port}`, frames = join(out, "frames");
mkdirSync(frames, { recursive: true });
const data = mkdtempSync(join(tmpdir(), "lv-rec-")), env: NodeJS.ProcessEnv = { ...process.env, PORT: String(port), HOST: "127.0.0.1", WT_DISABLE: "1", LV_DATA_DIR: join(data, "lv"), DBD_DATA_DIR: join(data, "dbd"), PARTY_DATA_DIR: join(data, "party") };
const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: "ignore" }); process.on("exit", () => server.kill());
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 100; i++) { if (await fetch(base + "/api/health").then(r => r.ok, () => false)) break; await wait(200); }
const browser = await chromium.launch({ executablePath: process.env.SHELL_CHROME, args: ["--force-device-scale-factor=2", "--window-size=390,844", "--autoplay-policy=no-user-gesture-required", "--hide-scrollbars"] });
const ctx = await browser.newContext({ viewport: null }), p = await ctx.newPage();
// 每个 AudioContext 都另接一路录下来，结束后按开始时间对齐
await p.addInitScript(`globalThis.__name = f => f; globalThis.__rec = []; globalThis.__lvPace = ${process.env.LV_PACE ?? 1};
  const link = AudioNode.prototype.connect; AudioNode.prototype.connect = function (to, ...rest) {
    if (to instanceof AudioDestinationNode) { const c = this.context; if (!c.__tap) { c.__tap = c.createMediaStreamDestination(); const r = new MediaRecorder(c.__tap.stream), one = { at: Date.now(), parts: [], r }; r.ondataavailable = e => one.parts.push(e.data); r.start(1000); __rec.push(one); } link.call(this, c.__tap); }
    return link.call(this, to, ...rest); };`);
await p.goto(base + "/?game=lv"); await p.locator(".lv-entry input").first().fill("阿杰"); await p.getByRole("button", { name: "开一桌" }).click();
for (const n of [2, 3]) { await p.getByTestId("lv-add-bot").click(); await p.locator(`.lv-people li:not(.add):nth-child(${n})`).waitFor(); }
await p.getByTestId("lv-ed-royale").click(); await wait(600);
const cdp = await ctx.newCDPSession(p), list: { t: number; f: string }[] = [], marks: { t: number; s: string }[] = [];
cdp.on("Page.screencastFrame", e => { const f = `${String(list.length).padStart(6, "0")}.jpg`; list.push({ t: e.metadata.timestamp! * 1000, f }); writeFileSync(join(frames, f), Buffer.from(e.data, "base64")); void cdp.send("Page.screencastFrameAck", { sessionId: e.sessionId }).catch(() => {}); });
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 88, maxWidth: 780, maxHeight: 1688, everyNthFrame: 1 });
await wait(1200); await p.getByTestId("lv-start").click();
let r = .3, seed = Number(process.env.LV_SEED ?? 3), head = "", since = Date.now(); const start = Date.now(), rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
while (!await p.locator(".lv-final").count() && Date.now() - start < 1000 * Number(process.env.LV_SECS ?? 560)) {
  const s = await p.evaluate(r => {
    if (/最后一轮打完/.test(document.querySelector(".lv-dock h2")?.textContent ?? "")) (globalThis as unknown as { __lvPace: number }).__lvPace = 1;
    document.querySelectorAll("[data-auto]").forEach(n => n.removeAttribute("data-auto"));
    const q = (x: string) => [...document.querySelectorAll<HTMLButtonElement>(x)].filter(b => !b.disabled), hot = !!document.querySelector(".lv-dock[data-hot]"), title = document.querySelector(".lv-dock h2")?.textContent ?? "";
    const sets = q('.lv-set[data-face][aria-pressed="false"]').sort((a, b) => b.querySelectorAll(".lv-die").length - a.querySelectorAll(".lv-die").length), chosen = document.querySelector('.lv-set[aria-pressed="true"]');
    const pick = q('[data-testid="lv-confirm"]')[0] ?? q('[data-testid="lv-ready"]')[0] ?? (hot ? q('[data-testid="lv-main"]')[0] ?? (sets.length && !chosen ? sets[Math.min(sets.length - 1, Math.floor(r * 2))] : q(".lv-casino[data-target]:not([data-aim])")[0] ?? q('.lv-pick[aria-pressed="false"]')[0] ?? q('.lv-medals button[aria-pressed="false"]')[0] ?? q(".lv-btns .lv-btn")[0]) : undefined);
    if (pick) pick.dataset.auto = ""; return { key: title + (pick?.textContent ?? "").replace(/\d+ 秒/, ""), title, rest: !!pick?.matches('[data-testid="lv-ready"]'), pick: !!pick };
  }, r);
  if (s.key !== head) { head = s.key; since = Date.now(); marks.push({ t: since, s: s.title }); }
  if (s.pick && Date.now() - since > (s.rest ? 2600 : 1300)) { await p.locator("[data-auto]").first().click({ timeout: 800 }).catch(() => {}); since = Date.now(); r = rnd(); }
  await wait(60);
}
marks.push({ t: Date.now(), s: "结算" }); await wait(14_000); await cdp.send("Page.stopScreencast");
const sounds = await p.evaluate(async () => Promise.all((globalThis as unknown as { __rec: { at: number; parts: Blob[]; r: MediaRecorder }[] }).__rec.map(async o => { await new Promise(r => { o.r.onstop = r; o.r.stop(); }); const b = new Uint8Array(await new Blob(o.parts).arrayBuffer()); let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return { at: o.at, data: btoa(s) }; })));
await browser.close(); server.kill();
writeFileSync(join(out, "list.txt"), list.map((x, i) => `file 'frames/${x.f}'\nduration ${(((list[i + 1]?.t ?? x.t + 40) - x.t) / 1000).toFixed(4)}`).join("\n") + "\n");
const zero = list[0].t, inputs = sounds.flatMap((s, i) => { const f = join(out, `sound${i}.webm`); writeFileSync(f, Buffer.from(s.data, "base64")); return ["-i", f]; });
const gap = sounds.map((s, i) => { const d = Math.round(s.at - zero); return d >= 0 ? `[${i + 1}:a]aresample=async=1:first_pts=0,adelay=${d}:all=1[s${i}]` : `[${i + 1}:a]aresample=async=1:first_pts=0,atrim=start=${-d / 1000},asetpts=PTS-STARTPTS[s${i}]`; }).join(";");
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-i", join(out, "list.txt"), ...inputs, ...(sounds.length ? ["-filter_complex", `${gap};${sounds.map((_, i) => `[s${i}]`).join("")}amix=inputs=${sounds.length}:normalize=0[a]`, "-map", "0:v", "-map", "[a]", "-c:a", "aac", "-b:a", "128k"] : []), "-r", "30", "-c:v", "libx264", "-preset", "fast", "-crf", "20", "-pix_fmt", "yuv420p", join(out, "full.mp4")]);
writeFileSync(join(out, "marks.json"), JSON.stringify(marks.map(m => [((m.t - zero) / 1000).toFixed(1), m.s])));
console.log(list.length, "帧", sounds.length, "路声音", Math.round((list.at(-1)!.t - zero) / 1000), "秒"); process.exit(0);
