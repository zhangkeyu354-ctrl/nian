import { chromium } from "playwright";
import { strict as assert } from "node:assert";
const browser = await chromium.launch();
try {
  const table = [];
  let url = (process.env.CAMEL_URL ?? "http://127.0.0.1:3814") + "/?game=camel";
  for (let i = 0; i <= 8; i++) {
    const p = await browser.newPage({ viewport: { width: 360, height: 740 } });
    await p.goto(url);
    await p.getByPlaceholder("你的昵称").fill("访客" + (i + 1));
    await p.getByText(i ? "加入房间" : "创建私人房间", { exact: true }).click();
    if (i === 8) {
      await p.getByText(/房间已开局或已满/).waitFor();
      await p.close();
      break;
    }
    await p.getByText(/等待开赛/).waitFor();
    table.push(p);
    url = p.url();
  }
  const host = table[0];
  await host.locator(".cu14 select").selectOption("7");
  await host.getByText("开始比赛", { exact: true }).click();
  for (let n = 7; n < 100; n++) {
    const p = table[n % 8];
    const h = p.locator(".cu14 h2").filter({ hasText: /轮到你|获胜/ });
    await h.waitFor();
    if ((await h.innerText()).includes("获胜")) break;
    await p.getByText("掷金字塔骰 · +1", { exact: true }).click();
  }
  const results = await Promise.all(
    table.map((p) =>
      p.locator(".cu14 h2").filter({ hasText: /获胜/ }).innerText(),
    ),
  );
  assert.equal(new Set(results).size, 1);
  console.log("8 seats agree, ninth rejected", results[0]);
} finally {
  await browser.close();
}
