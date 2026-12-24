import type { Page } from "playwright";
import type { Command, CreateOptions } from "../packages/shared/src/types.ts";
import { tapPhoneCommand } from "./mobile-ui-driver.ts";
import { configurePhoneSetup } from "./setup-driver.ts";
export async function startUI(page: Page, o: CreateOptions) {
  await page.goto((process.env.DBD_UI_BASE ?? "http://127.0.0.1:5173") + "/?hotseat=1");
  await page.locator("[data-testid=phone-setup],[data-testid=map-select]").first().waitFor();
  if (await page.getByTestId("phone-setup").count()) {
    await configurePhoneSetup(page, o);
    await page.getByTestId("start").tap();
    return;
  }
  await page.getByTestId("map-select").selectOption(o.mapId);
  await page.getByTestId("seed-input").fill(String(o.seed));
  for (let i = 0; i < 4; i++)
    await page.getByTestId("survivor-" + i).selectOption(o.survivors[i]);
  await page.getByTestId("killer-select").selectOption(o.killer);
  await page.getByTestId("start").click();
}
export async function drainUI(
  page: Page,
  onDice?: () => Promise<void>,
) {
  let idle = 0;
  for (let i = 0; i < 120; i++) {
    if (await page.getByTestId("ack-dice").count()) {
      await onDice?.();
      await page.getByTestId("ack-dice").click();
      idle = 0;
    } else if (await page.locator(".mobile-dock[data-busy]").count()) {
      idle = 0; // 骰子和动作还在演，画面停在上一步
    } else if (++idle >= 3) break;
    // Dice can enqueue feedback on the next render. Observe a settled queue.
    await page.waitForTimeout(50);
    if (i === 119) throw new Error("UI feedback queue did not settle");
  }
  if (await page.getByTestId("uncover").count())
    await page.getByTestId("uncover").click();
  await page.waitForFunction(() => !document.querySelector(".mobile-dock[data-busy]"));
}
/** 对局画面在手机和电脑上是同一套，都走同一个点按驱动 */
export async function clickUI(page: Page, c: Command) {
  await page.getByTestId("mobile-dock").waitFor();
  return tapPhoneCommand(page, c);
}
