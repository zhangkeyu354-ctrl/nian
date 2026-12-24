// 正常速度打一局入门，左边是向导的手机，右边是探险者的手机，录成带声音的录像。先 npm run build，再 npx tsx scripts/landmarks-art/record.ts 输出目录 霞鹜漫黑.ttf
// 局面是摆好的：在准备页停一下服务器，把下面这张图写进存档当成刚开局，再开服务器，两部手机一起看到登岛。环境变量 SHELL_CHROME 指向 chrome-headless-shell。
import { chromium, type Page } from "playwright";
import { spawn, execFileSync, type ChildProcess } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setup } from "../../packages/landmarks/src/engine.ts";
const MAP = ".gw.x.tag..wc...tgw.t..tss.c..s....c.", START: Record<number, string> = { 24: "天空", 25: "厨房", 30: "足球" };
/** 词、另一个人先点哪格、拍板放在哪格 */
const PLAY: [string, number, number][] = [["嫦娥", 17, 17], ["月饼", 18, 18], ["团圆", 11, 12], ["年夜饭", 7, 7], ["红包", 8, 8], ["中秋", 11, 11], ["放假", 5, 5], ["旅行", 4, 4]];
const out = process.argv[2] ?? "output/ld-record", font = process.argv[3], port = Number(process.env.LD_PORT ?? 3489), base = `http://127.0.0.1:${port}`; mkdirSync(out, { recursive: true });
const data = mkdtempSync(join(tmpdir(), "ld-rec-")), env: NodeJS.ProcessEnv = { ...process.env, PORT: String(port), HOST: "127.0.0.1", WT_DISABLE: "1", LD_DATA_DIR: join(data, "ld"), DBD_DATA_DIR: join(data, "dbd"), PARTY_DATA_DIR: join(data, "party") };
const wait = (ms: number) => new Promise(r => setTimeout(r, ms)); let server: ChildProcess;
const up = async () => { server = spawn(process.execPath, ["--import", "tsx", "apps/server/src/main.ts"], { env, stdio: "ignore" }); for (let i = 0; i < 100; i++) { if (await fetch(base + "/api/health").then(r => r.ok, () => false)) return; await wait(200); } }; process.on("exit", () => server?.kill("SIGKILL")); await up();
const browser = await chromium.launch({ executablePath: process.env.SHELL_CHROME, args: ["--force-device-scale-factor=2", "--window-size=390,844", "--autoplay-policy=no-user-gesture-required", "--hide-scrollbars"] });
const open = async () => { const p = await (await browser.newContext({ viewport: null })).newPage(); await p.addInitScript(`globalThis.__name = f => f; const roll = Math.random; Math.random = () => globalThis.__same ? .5 : roll(); globalThis.__rec = [];
  const link = AudioNode.prototype.connect; AudioNode.prototype.connect = function (to, ...rest) {
    if (to instanceof AudioDestinationNode) { const c = this.context; if (!c.__tap) { c.__tap = c.createMediaStreamDestination(); const r = new MediaRecorder(c.__tap.stream), one = { at: Date.now(), parts: [], r }; r.ondataavailable = e => one.parts.push(e.data); r.start(1000); __rec.push(one); } link.call(this, c.__tap); }
    return link.call(this, to, ...rest); };`); return p; };
const [nav, fish, king] = [await open(), await open(), await open()], names = ["阿杰", "小鱼", "大王"];
await nav.goto(base + "/?game=ld"); await nav.locator(".ld-entry input").first().fill(names[0]); await nav.getByRole("button", { name: "开一桌" }).click(); const code = await nav.getByTestId("ld-code").textContent();
for (const [i, p] of [fish, king].entries()) { await p.goto(`${base}/?game=ld&room=${code}`); await p.locator(".ld-card form input").fill(names[i + 1]); await p.locator(".ld-card form .ld-btn").click(); await nav.locator(`.ld-seat b:has-text("${names[i + 1]}")`).waitFor(); }
const film = async (p: Page, name: string) => { const dir = join(out, name); mkdirSync(dir, { recursive: true }); const list: { t: number; f: string }[] = [], cdp = await p.context().newCDPSession(p);
  cdp.on("Page.screencastFrame", e => { const f = `${String(list.length).padStart(6, "0")}.jpg`; list.push({ t: e.metadata.timestamp! * 1000, f }); writeFileSync(join(dir, f), Buffer.from(e.data, "base64")); void cdp.send("Page.screencastFrameAck", { sessionId: e.sessionId }).catch(() => {}); });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 88, maxWidth: 780, maxHeight: 1688, everyNthFrame: 1 }); return { name, list, stop: () => cdp.send("Page.stopScreencast") }; };
await wait(500); for (const p of [nav, fish, king]) { await p.locator(".ld-bar h1").click(); await p.evaluate(() => { (globalThis as { __same?: boolean }).__same = true; }); } // 重连的间隔本来是随机的，录的时候要一样
const films = [await film(nav, "nav"), await film(fish, "fish")]; server!.kill("SIGKILL"); await wait(300);
const file = join(data, "ld", code + ".json"), room = JSON.parse(readFileSync(file, "utf8")); room.state = setup({ mode: "easy", map: MAP, words: Object.values(START), teams: [0, 0, 0], navs: [0], first: 0 }); room.match++; room.version++; writeFileSync(file, JSON.stringify(room)); await up();
await Promise.all([nav, fish].map(p => p.locator(".ld-play").waitFor({ timeout: 20000 }))); const zero = Date.now() - 200, marks: [number, string][] = [], mark = (s: string) => marks.push([(Date.now() - zero) / 1000, s]); await wait(4600);
for (const [i, [word, first, cell]] of PLAY.entries()) {
  mark(word); const box = nav.getByTestId("ld-word"); await box.waitFor({ timeout: 20000 }); await wait(i ? 500 : 900); await nav.locator(`.ld-hit[data-cell="${cell}"]`).click(); await wait(900); await box.click(); for (const c of word) { await nav.keyboard.insertText(c); await wait(260); } await wait(650); await nav.getByTestId("ld-send").click();
  await fish.locator(".ld-hit[data-open]").first().waitFor(); const lead = await fish.getByTestId("ld-place").count() ? fish : king, other = lead === fish ? king : fish;
  await wait(1100); await other.locator(`.ld-hit[data-cell="${first}"]`).click(); await wait(1000); await lead.locator(`.ld-hit[data-cell="${cell}"]`).click(); if (first !== cell) { await wait(900); await other.locator(`.ld-hit[data-cell="${cell}"]`).click(); } await wait(1100); await lead.getByTestId("ld-place").click(); mark("翻开 " + word); await wait(3800);
}
mark("结算"); await fish.locator(".ld-final").waitFor(); await wait(5000); for (const f of films) { await f.stop(); while (f.list.length > 1 && f.list[1].t <= zero) f.list.shift(); }
const sounds = await fish.evaluate(async () => Promise.all((globalThis as unknown as { __rec: { at: number; parts: Blob[]; r: MediaRecorder }[] }).__rec.map(async o => { await new Promise(r => { o.r.onstop = r; o.r.stop(); }); const b = new Uint8Array(await new Blob(o.parts).arrayBuffer()); let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return { at: o.at, data: btoa(s) }; })));
const end = Date.now(); await browser.close(); server!.kill("SIGKILL"); writeFileSync(join(out, "marks.json"), JSON.stringify(marks));
for (const f of films) writeFileSync(join(out, f.name + ".txt"), f.list.map((x, i) => `file '${f.name}/${x.f}'\nduration ${(((f.list[i + 1]?.t ?? end) - (i ? x.t : zero)) / 1000).toFixed(4)}`).join("\n") + `\nfile '${f.name}/${f.list.at(-1)!.f}'\n`); // 最后一张要再写一遍，停留时间才算数
const s = sounds[0]; writeFileSync(join(out, "sound.webm"), Buffer.from(s.data, "base64")); const gap = s.at - zero, label = (t: string) => font ? `,drawtext=fontfile=${font}:text='${t}':fontsize=40:fontcolor=0xfdf4dc:x=(w-tw)/2:y=16` : "";
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-i", join(out, "nav.txt"), "-f", "concat", "-i", join(out, "fish.txt"), "-i", join(out, "sound.webm"), "-filter_complex",
  `[0:v]fps=30,scale=780:1688,pad=800:1764:10:72:0x0b3b44${label("向导的手机（看得到地图）")}[a];[1:v]fps=30,scale=780:1688,pad=800:1764:10:72:0x0b3b44${label("探险者的手机")}[b];[a][b]hstack,scale=1200:-2[v];[2:a]aresample=async=1:first_pts=0,${gap >= 0 ? `adelay=${gap}:all=1` : `atrim=start=${-gap / 1000},asetpts=PTS-STARTPTS`}[s]`,
  "-map", "[v]", "-map", "[s]", "-c:v", "libx264", "-preset", "fast", "-crf", "21", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", join(out, "full.mp4")]);
console.log(films.map(f => f.list.length).join("/"), "帧", Math.round((end - zero) / 1000), "秒"); process.exit(0);
