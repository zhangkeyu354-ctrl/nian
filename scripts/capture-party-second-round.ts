import { chromium, type Page } from "playwright";
import { mkdirSync, copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const base = process.env.PARTY_TEST_URL ?? "http://127.0.0.1:3105";
const out = resolve("docs/handoff/screenshots/party/second-round");
mkdirSync(out, { recursive: true });
const wavPath = resolve("output/playwright/party/fake-voice.wav");
mkdirSync(resolve("output/playwright/party"), { recursive: true });
const sampleRate = 48_000, seconds = 4, samples = sampleRate * seconds;
const wav = Buffer.alloc(44 + samples * 2);
wav.write("RIFF", 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write("WAVEfmt ", 8);
wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(sampleRate, 24); wav.writeUInt32LE(sampleRate * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write("data", 36); wav.writeUInt32LE(samples * 2, 40);
for (let i = 0; i < samples; i++) wav.writeInt16LE(Math.round((Math.floor(i / sampleRate) % 4 === 3 ? 0 : .6) * 32767 * Math.sin(2 * Math.PI * 440 * i / sampleRate)), 44 + i * 2);
writeFileSync(wavPath, wav);
const browser = await chromium.launch({ headless: true, args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${wavPath}`] });
const makeContext = (width: number, video = false) => browser.newContext({ viewport: { width, height: width === 360 ? 740 : 844 }, permissions: ["microphone"], recordVideo: video ? { dir: resolve("output/playwright/party/videos"), size: { width, height: width === 360 ? 740 : 844 } } : undefined });
const join = async (page: Page, code?: string) => { await page.goto(base + "/?party=" + (code ?? "new")); await page.locator(".party-lobby").waitFor(); return new URL(page.url()).searchParams.get("party")!; };
try {
  const hostContext = await makeContext(390, true), guestContext = await makeContext(360, true), thirdContext = await makeContext(390), fourthContext = await makeContext(360);
  const host = await hostContext.newPage(), guest = await guestContext.newPage(), third = await thirdContext.newPage(), fourth = await fourthContext.newPage();
  const code = await join(host);
  await join(guest, code);
  const unavailable = guest.locator(".party-games button.limited").filter({ hasText: "需要" }).first();
  await unavailable.scrollIntoViewIfNeeded();
  await guest.screenshot({ path: resolve(out, "after-unavailable-360x740.png") });
  await guest.evaluate(() => scrollTo(0, 0));
  await join(third, code);
  await join(fourth, code);
  await host.locator(".party-toast").waitFor({ state: "hidden" });
  await guest.locator(".party-toast").waitFor({ state: "hidden" });
  await host.screenshot({ path: resolve(out, "after-lobby-390x844.png") });
  await guest.screenshot({ path: resolve(out, "after-lobby-360x740.png") });
  await guest.getByRole("button", { name: "二维码" }).click();
  await guest.getByRole("img", { name: "派对邀请二维码" }).waitFor();
  await guest.screenshot({ path: resolve(out, "after-qr-360x740.png") });
  await guest.getByRole("button", { name: "关闭二维码" }).click();
  await guest.getByRole("button", { name: "语音控制" }).click();
  await guest.locator(".party-voice-sheet").waitFor();
  await guest.waitForTimeout(750);
  await guest.screenshot({ path: resolve(out, "after-voice-360x740.png") });
  await guest.locator(".party-voice-backdrop").click({ position: { x: 5, y: 5 } });
  await guest.waitForTimeout(450);
  await guest.getByRole("button", { name: /成员 4\/4/ }).click();
  await guest.locator(".party-people").waitFor();
  await guest.waitForTimeout(500);
  await guest.screenshot({ path: resolve(out, "after-members-360x740.png") });
  await guest.getByRole("button", { name: "关闭成员列表" }).click();

  const cpu = await host.context().newCDPSession(host);
  await cpu.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await host.getByRole("button", { name: "语音控制" }).click();
  const frameTimes = await host.evaluate(async () => {
    const times: number[] = [];
    let prev = performance.now();
    for (let i = 0; i < 120; i++) await new Promise<void>(resolve => requestAnimationFrame(now => { times.push(now - prev); prev = now; resolve(); }));
    return times.slice(3).sort((a, b) => a - b);
  });
  await cpu.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  await host.locator(".party-voice-backdrop").click({ position: { x: 5, y: 5 } });
  console.log(JSON.stringify({ fourXCpuFrameP95Ms: Math.round(frameTimes[Math.floor(frameTimes.length * .95)] * 10) / 10, fourXCpuFramesOver20Ms: frameTimes.filter(t => t > 20).length, frames: frameTimes.length }));

  await host.locator(".party-games button").filter({ hasText: "秒懂" }).click();
  await guest.getByText("房主正在看：秒懂").waitFor();
  await host.getByRole("button", { name: "带大家进入游戏" }).click();
  await host.locator(".party-launch").waitFor();
  await host.waitForTimeout(1050);
  await host.screenshot({ path: resolve(out, "after-launch-390x844.png") });
  await guest.screenshot({ path: resolve(out, "after-launch-360x740.png") });
  await host.locator(".dd-main").waitFor({ timeout: 20000 });
  await guest.locator(".dd-main").waitFor({ timeout: 20000 });
  await hostContext.close();
  await guestContext.close();
  await thirdContext.close();
  await fourthContext.close();
  await host.video()?.saveAs(resolve(out, "launch.webm"));
  await guest.video()?.saveAs(resolve(out, "voice-sheet.webm"));

  const ringContext = await makeContext(390, true);
  const ring = await ringContext.newPage();
  await join(ring);
  await ring.waitForFunction(() => Number((document.querySelector(".party-intro .party-avatar-v2") as HTMLElement | null)?.style.getPropertyValue("--voice-level") ?? 0) > .2, undefined, { timeout: 8000 });
  await ring.waitForTimeout(180);
  await ring.screenshot({ path: resolve(out, "after-speaking-390x844.png") });
  await ring.waitForTimeout(2500);
  await ringContext.close();
  await ring.video()?.saveAs(resolve(out, "speaking-ring.webm"));

  for (const [oldName, newName] of [["lobby-390x844.png", "before-lobby-390x844.png"], ["lobby-360x740.png", "before-lobby-360x740.png"], ["voice-360x740.png", "before-voice-360x740.png"], ["members-360x740.png", "before-members-360x740.png"], ["launch-360x740.png", "before-launch-360x740.png"]]) {
    const source = resolve("docs/handoff/screenshots/party", oldName);
    if (existsSync(source)) copyFileSync(source, resolve(out, newName));
  }
  const compare = await browser.newPage({ viewport: { width: 720, height: 775 }, deviceScaleFactor: 1 });
  for (const kind of ["lobby", "voice", "members", "launch"]) {
    const before = readFileSync(resolve(out, `before-${kind}-360x740.png`)).toString("base64");
    const after = readFileSync(resolve(out, `after-${kind}-360x740.png`)).toString("base64");
    await compare.setContent(`<style>body{margin:0;background:#181411;color:#f4e9da;font:14px system-ui}.row{display:flex}.cell{width:360px}label{display:block;height:35px;line-height:35px;text-align:center}img{display:block;width:360px;height:740px}</style><div class="row"><div class="cell"><label>改前</label><img src="data:image/png;base64,${before}"></div><div class="cell"><label>改后</label><img src="data:image/png;base64,${after}"></div></div>`);
    await compare.screenshot({ path: resolve(out, `compare-${kind}-360.png`) });
  }
  console.log("PASS: second-round screenshots and three videos saved to " + out);
} finally { await browser.close(); }
