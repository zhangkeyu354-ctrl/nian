// 正常速度打一整局四人局，录手机竖屏，带声音。先 npm run build，再 npx tsx scripts/ss-art/record.ts 输出目录
// 环境变量：SHELL_CHROME 指向 chrome-headless-shell；SS_SEED 换一局。
import { chromium } from "playwright";
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const out = process.argv[2] ?? "output/ss-record", port = Number(process.env.SS_PORT ?? 3488), base = `http://127.0.0.1:${port}`, frames = join(out, "frames");
mkdirSync(frames, { recursive: true });
const data = mkdtempSync(join(tmpdir(), "ss-rec-")), env: NodeJS.ProcessEnv = { ...process.env, PORT: String(port), HOST: "127.0.0.1", WT_DISABLE: "1", SS_DATA_DIR: join(data, "ss"), DBD_DATA_DIR: join(data, "dbd"), PARTY_DATA_DIR: join(data, "party") };
const server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: "ignore" }); process.on("exit", () => server.kill());
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 100; i++) { if (await fetch(base + "/api/health").then(r => r.ok, () => false)) break; await wait(200); }
const browser = await chromium.launch({ executablePath: process.env.SHELL_CHROME, args: ["--force-device-scale-factor=2", "--window-size=390,844", "--autoplay-policy=no-user-gesture-required", "--hide-scrollbars"] });
const ctx = await browser.newContext({ viewport: null }), p = await ctx.newPage();
// 每个 AudioContext 都另接一路录下来，结束后按开始时间对齐
await p.addInitScript(`globalThis.__name = f => f; globalThis.__rec = [];
  const link = AudioNode.prototype.connect; AudioNode.prototype.connect = function (to, ...rest) {
    if (to instanceof AudioDestinationNode) { const c = this.context; if (!c.__tap) { c.__tap = c.createMediaStreamDestination(); const r = new MediaRecorder(c.__tap.stream), one = { at: Date.now(), parts: [], r }; r.ondataavailable = e => one.parts.push(e.data); r.start(1000); __rec.push(one); } link.call(this, c.__tap); }
    return link.call(this, to, ...rest); };`);
// 四个真页面：录的是「阿杰」，另外三个自动打
const names = ["阿杰", "阿青", "老猫", "小满"], pages = [p];
await p.goto(base + "/?game=ss"); await p.getByTestId("ss-name").fill(names[0]); await p.getByTestId("ss-create").click(); await p.getByTestId("ss-count-4").click();
const code = (await p.getByTestId("ss-copy").locator("b").textContent())!.trim();
for (const n of names.slice(1)) { const q = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage(); await q.addInitScript("globalThis.__name = f => f"); await q.goto(`${base}/?game=ss&room=${code}`); await q.getByTestId("ss-name").fill(n); await q.getByTestId("ss-claim").click(); await q.getByTestId("ss-first-rules").or(q.locator(".ss-lobby-end .ss-primary")).first().waitFor(); await q.locator(".ss-lobby-end .ss-primary").click(); pages.push(q); }
const cdp = await ctx.newCDPSession(p), list: { t: number; f: string }[] = [], marks: { t: number; s: string }[] = [];
cdp.on("Page.screencastFrame", e => { const f = `${String(list.length).padStart(6, "0")}.jpg`; list.push({ t: e.metadata.timestamp! * 1000, f }); writeFileSync(join(frames, f), Buffer.from(e.data, "base64")); void cdp.send("Page.screencastFrameAck", { sessionId: e.sessionId }).catch(() => {}); });
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 88, maxWidth: 780, maxHeight: 1688, everyNthFrame: 1 });
await wait(1000); await p.locator(".ss-lobby-end .ss-primary").click();
let seed = Number(process.env.SS_SEED ?? 5); const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, start = Date.now();
/** 在页面里挑下一个该点的按钮，做上记号再真点 */
const choose = (r: number) => {
  document.querySelectorAll("[data-auto]").forEach((n) => n.removeAttribute("data-auto"));
  const q = (x: string) => [...document.querySelectorAll<HTMLButtonElement>(x)].filter((b) => !b.disabled), any = (list: HTMLButtonElement[]) => list[Math.floor(r * list.length)];
  if (document.querySelector(".ss-intro, .ss-spot, .ss-skip")) return "";
  const hot = q(".ss-dock .ss-primary")[0], act = document.querySelector(".ss-dock.is-active"), stop = q('[data-testid="ss-advance"]')[0];
  const pick = hot && !(document.querySelector(".ss-pack") && document.querySelectorAll(".ss-card.is-used").length < 3) ? hot : document.querySelector(".ss-pack") ? any(q(".ss-card:not(.is-used)")) : act ? any(q(".ss-box.can-box")) ?? any(q(".ss-tv.can-pick .ss-tv-who")) ?? stop : undefined;
  if (pick) pick.dataset.auto = "";
  return pick ? (document.querySelector(".ss-say")?.textContent ?? "") + pick.textContent : "";
};
let over = false;
await Promise.all(pages.map(async (page, k) => {
  while (!over && Date.now() - start < 560_000) {
    if (await page.locator(".ss-final").count()) { over = true; break; }
    const s = await page.evaluate(choose, rnd());
    if (s) { if (!k) marks.push({ t: Date.now(), s }); await wait(k ? 700 : s.includes("下一轮") ? 2600 : 1250); await page.locator("[data-auto]").first().click({ timeout: 700 }).catch(() => {}); }
    await wait(s.includes("下一轮") && k ? 5000 : 150);
  }
}));
marks.push({ t: Date.now(), s: "结算" }); await wait(8000); await cdp.send("Page.stopScreencast");
const sounds = await p.evaluate(async () => Promise.all((globalThis as unknown as { __rec: { at: number; parts: Blob[]; r: MediaRecorder }[] }).__rec.map(async o => { await new Promise(r => { o.r.onstop = r; o.r.stop(); }); const b = new Uint8Array(await new Blob(o.parts).arrayBuffer()); let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return { at: o.at, data: btoa(s) }; })));
await browser.close(); server.kill();
writeFileSync(join(out, "list.txt"), list.map((x, i) => `file 'frames/${x.f}'\nduration ${(((list[i + 1]?.t ?? x.t + 40) - x.t) / 1000).toFixed(4)}`).join("\n") + "\n");
const zero = list[0].t, inputs = sounds.flatMap((s, i) => { const f = join(out, `sound${i}.webm`); writeFileSync(f, Buffer.from(s.data, "base64")); return ["-i", f]; });
const gap = sounds.map((s, i) => { const d = Math.round(s.at - zero); return d >= 0 ? `[${i + 1}:a]aresample=async=1:first_pts=0,adelay=${d}:all=1[s${i}]` : `[${i + 1}:a]aresample=async=1:first_pts=0,atrim=start=${-d / 1000},asetpts=PTS-STARTPTS[s${i}]`; }).join(";");
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-i", join(out, "list.txt"), ...inputs, ...(sounds.length ? ["-filter_complex", `${gap};${sounds.map((_, i) => `[s${i}]`).join("")}amix=inputs=${sounds.length}:normalize=0[a]`, "-map", "0:v", "-map", "[a]", "-c:a", "aac", "-b:a", "128k"] : []), "-r", "30", "-c:v", "libx264", "-preset", "fast", "-crf", "20", "-pix_fmt", "yuv420p", join(out, "full.mp4")]);
writeFileSync(join(out, "marks.json"), JSON.stringify(marks.map(m => [((m.t - zero) / 1000).toFixed(1), m.s])));
console.log(list.length, "帧", sounds.length, "路声音", Math.round((list.at(-1)!.t - zero) / 1000), "秒"); process.exit(0);
