// 正常速度打一整局（一个人加两个电脑），录成带声音的高清竖屏录像。先 npm run build，再 npx tsx scripts/woodland-art/record.ts 输出目录
// 环境变量：SHELL_CHROME 指向 chrome-headless-shell；WL_SEED 换一局；WL_SECS 录多久；WL_PACE、WL_WAIT 调快演出和点击；WL_N 换人数。
import { chromium } from "playwright";
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const out = process.argv[2] ?? "output/wl-record", port = Number(process.env.WL_PORT ?? 3489), base = `http://127.0.0.1:${port}`, frames = join(out, "frames");
mkdirSync(frames, { recursive: true });
const data = mkdtempSync(join(tmpdir(), "wl-rec-")), env: NodeJS.ProcessEnv = { ...process.env, PORT: String(port), HOST: "127.0.0.1", WT_DISABLE: "1", WL_DATA_DIR: join(data, "wl"), DBD_DATA_DIR: join(data, "dbd"), PARTY_DATA_DIR: join(data, "party") };
const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: "ignore" }); process.on("exit", () => server.kill());
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 100; i++) { if (await fetch(base + "/api/health").then(r => r.ok, () => false)) break; await wait(200); }
const browser = await chromium.launch({ executablePath: process.env.SHELL_CHROME, args: ["--force-device-scale-factor=2", "--window-size=390,844", "--autoplay-policy=no-user-gesture-required", "--hide-scrollbars"] });
const ctx = await browser.newContext({ viewport: null }), p = await ctx.newPage();
// 每个 AudioContext 都另接一路录下来，结束后按开始时间对齐
await p.addInitScript(`globalThis.__name = f => f; globalThis.__rec = []; globalThis.__wlPace = ${process.env.WL_PACE ?? 1};
  const link = AudioNode.prototype.connect; AudioNode.prototype.connect = function (to, ...rest) {
    if (to instanceof AudioDestinationNode) { const c = this.context; if (!c.__tap) { c.__tap = c.createMediaStreamDestination(); const r = new MediaRecorder(c.__tap.stream), one = { at: Date.now(), parts: [], r }; r.ondataavailable = e => one.parts.push(e.data); r.start(1000); __rec.push(one); } link.call(this, c.__tap); }
    return link.call(this, to, ...rest); };`);
const cdp = await ctx.newCDPSession(p); await cdp.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await p.goto(base + "/?game=wl"); await wait(1500); await p.locator(".wl-form input").first().fill("阿杰"); await p.getByRole("button", { name: "开一桌" }).click();
for (let n = 2; n <= Number(process.env.WL_N ?? 3); n++) { await p.getByTestId("wl-add-bot").click(); await p.locator(`.wl-people li:not(.add):nth-child(${n})`).waitFor(); }
for (const k of (process.env.WL_EXTRA ?? "alpine,edge,caves,mix").split(",").filter(Boolean)) { await p.locator(`[data-extra="${k}"], [data-rare="${k}"]`).click(); await wait(250); }
await wait(600);
const list: { t: number; f: string }[] = [], marks: { t: number; s: string }[] = [];
cdp.on("Page.screencastFrame", e => { const f = `${String(list.length).padStart(6, "0")}.jpg`; list.push({ t: e.metadata.timestamp! * 1000, f }); writeFileSync(join(frames, f), Buffer.from(e.data, "base64")); void cdp.send("Page.screencastFrameAck", { sessionId: e.sessionId }).catch(() => {}); });
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 88, maxWidth: 780, maxHeight: 1688, everyNthFrame: 1 });
await wait(1200); await p.getByTestId("wl-start").click();
let r = .3, seed = Number(process.env.WL_SEED ?? 3), head = "", since = Date.now(); const start = Date.now(), rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
while (!await p.locator(".wl-final").count() && Date.now() - start < 1000 * Number(process.env.WL_SECS ?? 420)) {
  const s = await p.evaluate(r => {
    document.querySelectorAll("[data-auto]").forEach(n => n.removeAttribute("data-auto"));
    const w = globalThis as unknown as { __no?: boolean }, q = (x: string) => [...document.querySelectorAll<HTMLButtonElement>(x)].filter(b => !b.disabled), any = (x: string) => { const l = q(x); return l[Math.floor(r * l.length)]; }, title = document.querySelector(".wl-line")?.firstChild?.textContent ?? "", held = document.querySelectorAll(".wl-hand > button").length;
    const pick = !document.querySelector(".wl-play[data-mine]") ? undefined : document.querySelector(".wl-dens") ? q('[data-testid="wl-den"]')[0] ?? any(".wl-dens button") : document.querySelector('[data-testid="wl-confirm"]') ? q('[data-testid="wl-confirm"]')[0] ?? (document.querySelector('.wl-spot[aria-pressed="true"]') ? undefined : any(".wl-spot")) ?? any(".wl-hand [data-good]:not([data-paid])") ?? any(".wl-hand > button:not([data-paid]):not([data-plan])")
      : document.querySelector(".wl-look") ? q('[data-testid="wl-take"]')[0] ?? any('[data-testid^="wl-half"]') ?? (w.__no = true, q(".wl-act .wl-btn")[0]) : w.__no ? (w.__no = false, any('.wl-hand > button:has([data-kind="tree"])') ?? q(".wl-deck")[0] ?? q('[data-testid="wl-batch"], [data-testid="wl-skip"], [data-testid="wl-cave"]')[0] ?? any(".wl-hand > button")) : (document.querySelector('[data-testid="wl-cave"], [data-testid="wl-skip"]') ? (document.querySelector(".wl-row > [data-paid]") ? q('[data-testid="wl-cave"]')[0] : any('.wl-row > [data-good]')) : undefined) ?? q('[data-testid="wl-batch"]')[0] ?? (q('[data-testid="wl-cave"]')[0] || q('[data-testid="wl-skip"]')[0] ? any(".wl-hand > button:not([data-off]):not([data-paid])") ?? q('[data-testid="wl-cave"]')[0] ?? q('[data-testid="wl-skip"]')[0] : undefined)
      ?? (title.startsWith("再拿") || held < 5 ? (r < .5 ? any(".wl-row > button") : undefined) ?? q(".wl-deck")[0] : any('.wl-hand > button:has([data-kind="tree"])') && document.querySelectorAll(".wl-tree").length * 2.2 <= document.querySelectorAll(".wl-lives").length + 2 ? any('.wl-hand > button:has([data-kind="tree"])') : any('.wl-hand > button:not(:has([data-kind="tree"]))') ?? any(".wl-hand > button"));
    if (pick) pick.dataset.auto = ""; const pop = document.querySelector(".wl-pop strong")?.textContent; return { key: title + (pick?.textContent ?? "") + (pop ?? ""), title: pop ? `【${pop}】` : title, pick: !!pick };
  }, r);
  if (s.key !== head) { head = s.key; since = Date.now(); marks.push({ t: since, s: s.title }); }
  if (s.pick && Date.now() - since > Number(process.env.WL_WAIT ?? 950)) { await p.locator("[data-auto]").first().click({ timeout: 800, force: true }).catch(() => {}); since = Date.now(); r = rnd(); }
  await wait(60);
}
marks.push({ t: Date.now(), s: "结算" }); await wait(5_000); await cdp.send("Page.stopScreencast");
const sounds = await p.evaluate(async () => Promise.all((globalThis as unknown as { __rec: { at: number; parts: Blob[]; r: MediaRecorder }[] }).__rec.map(async o => { await new Promise(r => { o.r.onstop = r; o.r.stop(); }); const b = new Uint8Array(await new Blob(o.parts).arrayBuffer()); let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return { at: o.at, data: btoa(s) }; })));
await browser.close(); server.kill();
writeFileSync(join(out, "list.txt"), list.map((x, i) => `file 'frames/${x.f}'\nduration ${(((list[i + 1]?.t ?? x.t + 40) - x.t) / 1000).toFixed(4)}`).join("\n") + "\n");
const zero = list[0].t; writeFileSync(join(out, "marks.json"), JSON.stringify(marks.map(m => [((m.t - zero) / 1000).toFixed(1), m.s])));
const inputs = sounds.flatMap((s, i) => { const f = join(out, `sound${i}.webm`); writeFileSync(f, Buffer.from(s.data, "base64")); return ["-i", f]; });
const gap = sounds.map((s, i) => { const d = Math.round(s.at - zero); return d >= 0 ? `[${i + 1}:a]aresample=async=1:first_pts=0,adelay=${d}:all=1[s${i}]` : `[${i + 1}:a]aresample=async=1:first_pts=0,atrim=start=${-d / 1000},asetpts=PTS-STARTPTS[s${i}]`; }).join(";");
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-i", join(out, "list.txt"), ...inputs, ...(sounds.length ? ["-filter_complex", `${gap};${sounds.map((_, i) => `[s${i}]`).join("")}amix=inputs=${sounds.length}:normalize=0[a]`, "-map", "0:v", "-map", "[a]", "-c:a", "aac", "-b:a", "128k"] : []), "-r", "30", "-c:v", "libx264", "-preset", "fast", "-crf", "20", "-pix_fmt", "yuv420p", join(out, "full.mp4")]);
console.log(list.length, "帧", sounds.length, "路声音", Math.round((list.at(-1)!.t - zero) / 1000), "秒"); process.exit(0);
