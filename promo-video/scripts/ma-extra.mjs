import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
const dir = resolve("recordings/ma-extra");
mkdirSync(dir, { recursive: true });
const server = spawn(
  process.execPath,
  ["--import", "tsx", "apps/server/src/main.ts"],
  {
    cwd: "..",
    env: {
      ...process.env,
      PORT: "3379",
      HOST: "127.0.0.1",
      MA_DATA_DIR: resolve(".tmp/ma"),
      DBD_DATA_DIR: resolve(".tmp/dbd"),
    },
    stdio: "inherit",
  },
);
const browser = await chromium.launch();
try {
  const base = "http://127.0.0.1:3379";
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(base + "/api/info")).ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 300));
  }
  for (const id of ["mild", "wild", "twisty-twirl", "whirly-world"]) {
    const pages = [];
    for (const name of ["阿猫", "小熊", "橙子", "松果"]) {
      const p = await browser.newPage({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 2,
      });
      await p.addInitScript(() =>
        localStorage.setItem("ma-board-layout", "art"),
      );
      await p.goto(pages.length ? pages[0].url() : base + "/?game=ma");
      if (!pages.length) {
        await p.getByTestId("ma-create").click();
        await p.waitForURL(/room=/);
      }
      await p.getByTestId("ma-name").fill(name);
      await p.getByTestId("ma-claim").click();
      await p.getByTestId("ma-code").waitFor();
      pages.push(p);
    }
    const host = pages[0];
    await host.getByTestId("ma-racer-pool-mixed").click();
    await host.getByTestId("ma-track-1-" + id).click();
    await host.getByTestId("ma-deal-random").click();
    await host.getByTestId("ma-start").click();
    await host.locator('[data-testid^="pick-"]').first().waitFor();
    await host.waitForTimeout(800);
    await host.screenshot({
      path: dir + "/" + id + "-cards.png",
      fullPage: true,
    });
    for (const p of pages)
      await p.locator('[data-testid^="pick-"]').first().click();
    await host.waitForTimeout(5300);
    await host.screenshot({ path: dir + "/" + id + ".png", fullPage: true });
    console.log(id);
    for (const p of pages) await p.close();
  }
} finally {
  await browser.close();
  server.kill();
}
