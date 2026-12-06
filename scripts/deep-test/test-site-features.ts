import { chromium } from "playwright";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const BASE = process.env.BASE ?? "http://127.0.0.1:3340";
const FEEDBACK_FILE = process.env.FEEDBACK_FILE ?? resolve("C:/Users/Lenovo/.gemini/antigravity/brain/b09cdc68-7de2-40fc-9103-35771cb84200/scratch/data_deeptest/feedback.jsonl");

const results: Record<string, any> = {};

async function main() {
  const browser = await chromium.launch({
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
  });
  const mkCtx = (opts: Record<string, unknown> = {}) =>
    browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, permissions: ["microphone"], ...opts });

  try {
    // 1. Feedback: submit + disk persistence + 500 error prompt
    {
      const ctx = await mkCtx();
      const page = await ctx.newPage();
      const errs: string[] = [];
      page.on("pageerror", e => errs.push(e.message));
      const marker = `deep-test-fb-${Date.now()}`;
      await page.goto(BASE + "/");
      await page.getByTestId("hall-feedback").click();
      await page.locator("textarea").fill(marker);
      await page.getByRole("button", { name: /提交|发送/ }).click();
      await page.waitForTimeout(800);
      const savedOnDisk = existsSync(FEEDBACK_FILE) && readFileSync(FEEDBACK_FILE, "utf8").includes(marker);
      // Test failure prompt
      await page.route("**/api/feedback", route => route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ ok: false, error: "模拟存储失败" }) }));
      await page.goto(BASE + "/");
      await page.getByTestId("hall-feedback").click();
      await page.locator("textarea").fill("fail-test-msg");
      await page.getByRole("button", { name: /提交|发送/ }).click();
      await page.waitForTimeout(600);
      const failText = await page.locator("dialog, [role='dialog'], .fb-sheet, .site-feedback").first().innerText().catch(() => "");
      const hasFailPrompt = /失败|重试|出错|问题/.test(failText);
      results.feedback = { ok: errs.length === 0 && savedOnDisk && hasFailPrompt, savedOnDisk, hasFailPrompt, errs };
      await ctx.close();
    }

    // 2. Kick & Dissolve (Normal Room ps + Party Room)
    {
      const hCtx = await mkCtx(), gCtx = await mkCtx();
      const host = await hCtx.newPage(), guest = await gCtx.newPage();
      host.on("dialog", d => void d.accept());
      guest.on("dialog", d => void d.accept());
      const errs: string[] = [];
      host.on("pageerror", e => errs.push("H:" + e.message));
      guest.on("pageerror", e => errs.push("G:" + e.message));
      // Normal room ps
      await host.goto(BASE + "/?game=ps");
      await host.getByTestId("ps-name").fill("房主");
      await host.getByTestId("ps-create").click();
      const code = (await host.getByTestId("ps-room-code").textContent())!.trim();
      await guest.goto(BASE + "/?game=ps&room=" + code);
      await guest.getByTestId("ps-name").fill("被踢者");
      await guest.getByTestId("ps-claim").click();
      const kickSummary = host.locator(".host-kick-list summary");
      if (await kickSummary.isVisible().catch(() => false)) await kickSummary.click();
      const kickBtn = host.locator(".kick-btn").first();
      await kickBtn.waitFor({ timeout: 5000 });
      await kickBtn.click(); // arm
      await kickBtn.click(); // confirm kick
      await guest.waitForTimeout(600);
      const normalGuestKicked = await guest.getByTestId("ps-claim").isVisible().catch(() => false) || /移出|踢/.test(await guest.evaluate(() => document.body.innerText));
      // Re-join then Dissolve
      if (await guest.getByTestId("ps-claim").isVisible().catch(() => false)) {
        await guest.getByTestId("ps-name").fill("玩家B");
        await guest.getByTestId("ps-claim").click();
        await guest.waitForTimeout(300);
      }
      await host.getByRole("button", { name: "解散房间" }).click();
      const confirmDissolve = host.getByRole("button", { name: /确认解散|确定/ });
      if (await confirmDissolve.isVisible().catch(() => false)) await confirmDissolve.click();
      await host.getByText("房间已解散").waitFor({ timeout: 5000 });
      await guest.getByText("房间已解散").waitFor({ timeout: 5000 });
      const normalDissolved = true;

      // Party room kick + dissolve
      await host.goto(BASE + "/?party=new");
      await host.locator(".party-lobby").waitFor({ timeout: 10000 });
      await guest.goto(host.url());
      await guest.locator(".party-lobby").waitFor({ timeout: 10000 });
      await host.locator(".party-people-toggle").click();
      await host.locator(".party-member-menu button").first().click();
      await host.getByRole("button", { name: "移出成员" }).click();
      await host.getByRole("button", { name: "确认移出" }).click();
      await guest.getByText(/移出派对房/).waitFor({ timeout: 5000 });
      const partyGuestKicked = true;
      await guest.goto(host.url());
      await guest.locator(".party-lobby").waitFor({ timeout: 10000 });
      if (!(await host.locator(".party-people").isVisible().catch(() => false))) {
        await host.locator(".party-people-toggle").click();
      }
      await host.getByRole("button", { name: "解散房间" }).click();
      await host.getByText("房间已解散").waitFor({ timeout: 5000 });
      await guest.getByText("房间已解散").waitFor({ timeout: 5000 });
      const partyDissolved = true;
      results.kickAndDissolve = { ok: errs.length === 0 && normalGuestKicked && normalDissolved && partyGuestKicked && partyDissolved, normalGuestKicked, normalDissolved, partyGuestKicked, partyDissolved, errs };
      await hCtx.close(); await gCtx.close();
    }

    // 3. Same-nickname new-device reclaim (Approve + Reject) in Normal Room (ps) and Party Room
    {
      const hCtx = await mkCtx(), g1Ctx = await mkCtx(), g2Ctx = await mkCtx();
      const host = await hCtx.newPage(), g1 = await g1Ctx.newPage(), g2 = await g2Ctx.newPage();
      const errs: string[] = [];
      for (const p of [host, g1, g2]) p.on("pageerror", e => errs.push(e.message));
      // Normal room ps: g1 offline -> host decides Reject then Approve
      await host.goto(BASE + "/?game=ps");
      await host.getByTestId("ps-name").fill("房主");
      await host.getByTestId("ps-create").click();
      const code = (await host.getByTestId("ps-room-code").textContent())!.trim();
      await g1.goto(BASE + "/?game=ps&room=" + code);
      await g1.getByTestId("ps-name").fill("小明");
      await g1.getByTestId("ps-claim").click();
      await g1.getByTestId("ps-ready").waitFor({ timeout: 5000 });
      await g1.close(); // original device offline -> routes to host
      await host.waitForTimeout(500);
      await g2.goto(BASE + "/?game=ps&room=" + code);
      await g2.getByTestId("ps-name").fill("小明");
      await g2.getByTestId("ps-claim").click();
      await host.getByRole("alertdialog").waitFor({ timeout: 5000 });
      await host.getByRole("button", { name: "拒绝" }).click();
      await g2.waitForTimeout(400);
      const normalRejectOk = /拒绝|未同意/.test(await g2.evaluate(() => document.body.innerText));
      await g2.getByTestId("ps-claim").click();
      await host.getByRole("alertdialog").waitFor({ timeout: 5000 });
      await host.getByRole("button", { name: "同意" }).click();
      await g2.getByTestId("ps-ready").waitFor({ timeout: 5000 });
      const normalApproveOk = true;

      // Party room: g1 offline -> host decides Reject then Approve
      await host.goto(BASE + "/?party=new");
      await host.locator(".party-lobby").waitFor({ timeout: 10000 });
      const partyUrl = host.url();
      const g1b = await g1Ctx.newPage();
      await g1b.goto(partyUrl);
      await g1b.locator(".party-lobby").waitFor({ timeout: 10000 });
      // Rename g1b to "阿强"
      await g1b.locator(".party-seat-strip .party-avatar-v2.is-me").click();
      await g1b.locator("#party-my-name").fill("阿强");
      await g1b.getByRole("button", { name: "保存" }).click();
      await g1b.waitForTimeout(400);
      await g1b.close();
      await host.waitForTimeout(500);
      await g2.addInitScript(() => localStorage.setItem("party-name", "阿强"));
      await g2.goto(partyUrl);
      await host.getByRole("alertdialog").waitFor({ timeout: 5000 });
      await host.getByRole("button", { name: "拒绝" }).click();
      await g2.waitForTimeout(400);
      const partyRejectOk = /拒绝|未同意/.test(await g2.evaluate(() => document.body.innerText));
      await g2.reload();
      await host.getByRole("alertdialog").waitFor({ timeout: 5000 });
      await host.getByRole("button", { name: "同意" }).click();
      await g2.locator(".party-lobby").waitFor({ timeout: 8000 });
      const partyApproveOk = true;
      results.reclaimApproveReject = { ok: errs.length === 0 && normalRejectOk && normalApproveOk && partyRejectOk && partyApproveOk, normalRejectOk, normalApproveOk, partyRejectOk, partyApproveOk, errs };
      await hCtx.close(); await g1Ctx.close(); await g2Ctx.close();
    }

    // 4. Party public lobby visibility + hide + host offline auto-transfer + >max spectate
    {
      const ctxs = await Promise.all(Array.from({ length: 5 }, () => mkCtx()));
      const pages = await Promise.all(ctxs.map(c => c.newPage()));
      const errs: string[] = [];
      for (const p of pages) p.on("pageerror", e => errs.push(e.message));
      const [p0, p1, p2, p3, p4] = pages;
      await p0.goto(BASE + "/?party=new");
      await p0.locator(".party-lobby").waitFor({ timeout: 10000 });
      const partyCode = new URL(p0.url()).searchParams.get("party")!;
      // Make public
      await p0.locator(".party-settings-toggle").click();
      await p0.getByLabel("在大厅公开此房间").check();
      await p0.getByRole("button", { name: "保存房间信息" }).click();
      await p0.waitForTimeout(400);
      // Check visible in Public Lobby
      await p1.goto(BASE + "/");
      await p1.getByRole("button", { name: "派对大厅" }).click();
      await p1.locator(".pl-code", { hasText: partyCode }).waitFor({ timeout: 6000 });
      const visibleWhenPublic = true;
      // Turn off public -> disappears from Public Lobby
      await p0.locator(".party-settings-toggle").click();
      await p0.getByLabel("在大厅公开此房间").uncheck();
      await p0.getByRole("button", { name: "保存房间信息" }).click();
      await p0.waitForTimeout(400);
      await p1.locator(".pl-refresh").click();
      await p1.waitForTimeout(500);
      const hiddenWhenPrivate = (await p1.locator(".pl-code", { hasText: partyCode }).count()) === 0;
      // Join all 5 players into party room, start sp (max 4 players) -> 5th player spectates!
      for (const p of [p1, p2, p3, p4]) {
        await p.goto(p0.url());
        await p.locator(".party-lobby").waitFor({ timeout: 10000 });
      }
      await p0.locator('[data-game="sp"]').click();
      await p0.locator(".party-start-button").click();
      await p0.locator(".party-game").waitFor({ timeout: 10000 });
      await p4.waitForTimeout(1000);
      let spectatedCount = 0;
      for (const p of pages) {
        if (await p.locator(".party-wait").isVisible().catch(() => false)) spectatedCount++;
      }
      await p0.locator(".party-back-mini").click();
      await p0.locator(".party-lobby").waitFor({ timeout: 10000 });
      // Host offline -> verify host transfer (leave or disconnect)
      await p0.locator(".party-people-toggle").click();
      await p0.getByRole("button", { name: "离开派对房" }).click();
      await p1.waitForTimeout(800);
      const transferredHost = await p1.locator(".party-settings-toggle").isVisible().catch(() => false) ||
        await p2.locator(".party-settings-toggle").isVisible().catch(() => false);
      results.partyAdvanced = { ok: errs.length === 0 && visibleWhenPublic && hiddenWhenPrivate && spectatedCount === 1 && transferredHost, visibleWhenPublic, hiddenWhenPrivate, spectatedCount, transferredHost, errs };
      await Promise.all(ctxs.map(c => c.close()));
    }

    // 5. 6-browser Voice + disconnect reconnect + persist across game + denied mic prompt
    {
      const ctxs = await Promise.all(Array.from({ length: 6 }, () => mkCtx()));
      const pages = await Promise.all(ctxs.map(c => c.newPage()));
      const errs: string[] = [];
      for (const p of pages) p.on("pageerror", e => errs.push(e.message));
      await pages[0].goto(BASE + "/?party=new");
      await pages[0].locator(".party-lobby").waitFor({ timeout: 10000 });
      const url = pages[0].url();
      for (let i = 1; i < 6; i++) {
        await pages[i].goto(url);
        await pages[i].locator(".party-lobby").waitFor({ timeout: 10000 });
      }
      // Wait for WebRTC mesh connections
      await pages[0].waitForTimeout(3500);
      await pages[0].locator(".party-voice-trigger").click();
      await pages[0].locator(".party-voice-details summary").click();
      const detailsText = await pages[0].locator(".party-voice-details").innerText();
      const connectedPeers = (detailsText.match(/已连接/g) ?? []).length;
      const audioCount = await pages[0].evaluate(() => document.querySelectorAll("audio").length);
      await pages[0].locator(".party-voice-backdrop").click({ position: { x: 10, y: 10 } });
      // Disconnect peer 1 for 5s and reconnect
      await ctxs[1].setOffline(true);
      await pages[1].waitForTimeout(5000);
      await ctxs[1].setOffline(false);
      await pages[1].waitForTimeout(3000);
      const peer1VoiceStatus = await pages[1].locator(".party-voice-trigger").innerText();
      // Enter game & return to party -> voice stays connected
      await pages[0].locator('[data-game="ps"]').click();
      await pages[0].locator(".party-start-button").click();
      await pages[0].locator(".party-game").waitFor({ timeout: 10000 });
      const inGameVoice = await pages[0].locator(".party-voice-trigger").innerText();
      await pages[0].locator(".party-back-mini").click();
      await pages[0].locator(".party-lobby").waitFor({ timeout: 10000 });
      const afterReturnVoice = await pages[0].locator(".party-voice-trigger").innerText();
      // Denied microphone context
      const deniedCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, permissions: [] });
      const deniedPage = await deniedCtx.newPage();
      await deniedPage.addInitScript(() => {
        Object.defineProperty(navigator, "mediaDevices", {
          value: { getUserMedia: () => Promise.reject(new DOMException("Permission denied", "NotAllowedError")) },
          configurable: true,
        });
      });
      await deniedPage.goto(url);
      await deniedPage.locator(".party-lobby").waitFor({ timeout: 10000 });
      await deniedPage.waitForTimeout(1000);
      await deniedPage.locator(".party-voice-trigger").click();
      const deniedText = await deniedPage.locator(".party-voice-sheet").innerText();
      const hasDeniedPrompt = /未取得麦克风权限|只听模式/.test(deniedText);
      await deniedCtx.close();
      results.voice6 = {
        ok: errs.length === 0 && connectedPeers >= 4 && !/已挂断/.test(inGameVoice) && !/已挂断/.test(afterReturnVoice) && hasDeniedPrompt,
        connectedPeers,
        audioCount,
        peer1VoiceStatus,
        inGameVoice,
        afterReturnVoice,
        hasDeniedPrompt,
        errs,
      };
      await Promise.all(ctxs.map(c => c.close()));
    }

    // 6. New version update banner + Status page
    {
      const ctx = await mkCtx();
      const page = await ctx.newPage();
      const errs: string[] = [];
      page.on("pageerror", e => errs.push(e.message));
      let calls = 0;
      await page.route("**/api/health?lite=1", route => {
        calls++;
        route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, version: calls === 1 ? "v1" : "v2" }) });
      });
      await page.goto(BASE + "/");
      await page.waitForTimeout(800);
      // Trigger visibilitychange so UpdateBanner re-checks immediately
      await page.evaluate(() => {
        Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await page.waitForTimeout(800);
      const bannerVisible = /网站已更新|刷新/.test(await page.evaluate(() => document.body.innerText));
      // Status page
      await page.unroute("**/api/health?lite=1");
      await page.goto(BASE + "/?view=status");
      await page.waitForTimeout(800);
      const statusText = await page.evaluate(() => document.body.innerText);
      const statusOk = /在线|状态|自动刷新/.test(statusText);
      results.updateAndStatus = { ok: errs.length === 0 && bannerVisible && statusOk, bannerVisible, statusOk, calls, errs };
      await ctx.close();
    }

    console.log(JSON.stringify(results, null, 2));
  } finally {
    await browser.close();
  }
}
void main();
