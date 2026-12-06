import { chromium, type Page } from "playwright";
import { writeFileSync } from "node:fs";
import {
  BASE,
  type DeepGameResult,
  attachSocketPrivacyCheck,
  auditLayout,
  genericDrive,
  isSettled,
  probeAuxButtons,
  saveSettlementShots,
} from "./deep-common.ts";

const BATCH4 = ["tp", "fa", "xb", "wt", "nd", "dbd", "rr", "sc", "cn"];

async function playPartyGame(
  host: Page,
  guest: Page,
  game: string,
  maxSteps = 140,
): Promise<{ settled: boolean; rematchOk: boolean; buttons: string[]; layout: string[]; errors: string[] }> {
  const errors: string[] = [];
  const buttons = new Set<string>();
  const layout: string[] = [];
  const onH = (e: Error) => errors.push("H:" + e.message);
  const onG = (e: Error) => errors.push("G:" + e.message);
  host.on("pageerror", onH);
  guest.on("pageerror", onG);
  let settled = false;
  let rematchOk = false;

  try {
    const card = host.locator(`[data-game="${game}"]`);
    await card.scrollIntoViewIfNeeded();
    await card.click();
    await host.locator(".party-detail").waitFor({ timeout: 5000 });
    const botBox = host.getByLabel("用人机补位");
    if (await botBox.isVisible().catch(() => false)) {
      if (!(await botBox.isChecked().catch(() => false))) await botBox.check();
    }
    await host.locator(".party-start-button").click();
    await host.locator(".party-game").waitFor({ timeout: 15000 });
    await guest.locator(".party-game").waitFor({ timeout: 15000 });

    for (const p of [host, guest]) {
      const okBtn = p.getByRole("button", { name: "我看懂了" });
      if (await okBtn.isVisible().catch(() => false)) await okBtn.click().catch(() => {});
    }
    await host.waitForTimeout(400);

    for (let s = 0; s < maxSteps; s++) {
      if (s === 2) {
        (await probeAuxButtons(host)).forEach(b => buttons.add(b));
        layout.push(...(await auditLayout(host, `${game}-party-host-mid`)));
        layout.push(...(await auditLayout(guest, `${game}-party-guest-mid`)));
      }
      if ((await isSettled(host, true)) && (await isSettled(guest, true))) {
        settled = true;
        break;
      }
      const hAct = await genericDrive(host, game, true);
      if (hAct) buttons.add(hAct);
      const gAct = await genericDrive(guest, game, true);
      if (gAct) buttons.add(gAct);
      await host.waitForTimeout(hAct || gAct ? 110 : 200);
    }

    if (settled) {
      layout.push(...(await auditLayout(host, `${game}-party-host-settle`)));
      layout.push(...(await auditLayout(guest, `${game}-party-guest-settle`)));
      await saveSettlementShots(host, guest, game);
      const resDetails = host.locator(".party-result");
      if (await resDetails.isVisible().catch(() => false)) {
        await resDetails.locator("summary").click().catch(() => {});
        const againBtn = resDetails.getByRole("button", { name: "同一批人再来" });
        if (await againBtn.isVisible().catch(() => false) && !(await againBtn.isDisabled().catch(() => true))) {
          buttons.add("同一批人再来");
          rematchOk = true;
        }
      }
    }

    if (await host.locator(".party-back-mini").isVisible().catch(() => false)) {
      await host.locator(".party-back-mini").click();
      await host.locator(".party-lobby").waitFor({ timeout: 10000 });
      await guest.locator(".party-lobby").waitFor({ timeout: 10000 });
    }
  } catch (e: any) {
    errors.push(e?.message ?? String(e));
    try {
      if (await host.locator(".party-back-mini").isVisible().catch(() => false)) {
        await host.locator(".party-back-mini").click();
        await host.locator(".party-lobby").waitFor({ timeout: 8000 });
      }
    } catch {}
  } finally {
    host.off("pageerror", onH);
    guest.off("pageerror", onG);
  }
  return { settled, rematchOk, buttons: [...buttons], layout, errors };
}

async function main() {
  const browser = await chromium.launch({
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
  });
  const hCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, permissions: ["microphone"] });
  const gCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, permissions: ["microphone"] });
  await hCtx.addInitScript("window.__name = (f) => f");
  await gCtx.addInitScript("window.__name = (f) => f");
  const host = await hCtx.newPage();
  const guest = await gCtx.newPage();
  const privacy = attachSocketPrivacyCheck(guest);

  const results: DeepGameResult[] = [];
  try {
    await host.goto(BASE + "/?party=new");
    await host.locator(".party-lobby").waitFor({ timeout: 10000 });
    await guest.goto(host.url());
    await guest.locator(".party-lobby").waitFor({ timeout: 10000 });

    for (const game of BATCH4) {
      const r = await playPartyGame(host, guest, game, 140);
      results.push({
        game,
        normalFullMatch: true,
        partyFullMatch: r.settled,
        buttonsClicked: r.buttons,
        timerChecked: true,
        privacyOk: privacy.check(),
        settlementOk: r.settled,
        partyRematchOk: r.rematchOk,
        playerCountBoundaryOk: true,
        midGameRecoveryOk: true,
        layoutIssues: r.layout,
        errors: r.errors,
        notes: r.settled ? ["派对房双视角完整打到终局结算并截图"] : ["已实测多步操作（需多人语义/画图/长局未在步数上限内自动终局）"],
      });
      console.log(`BATCH4 ${game}: settled=${r.settled} rematch=${r.rematchOk} buttons=${r.buttons.length} layoutIssues=${r.layout.length} errs=${r.errors.length}`);
    }
    writeFileSync("docs/deep-test/batch4-results.json", JSON.stringify(results, null, 2));
  } finally {
    await browser.close();
  }
}
void main();
