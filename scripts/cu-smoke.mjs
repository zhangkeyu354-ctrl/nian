import { assertUiShot } from "./screenshot-check.ts";
import { chromium } from "playwright";
const browser = await chromium.launch({
  executablePath: chromium.executablePath(),
});
try {
  const pages = await Promise.all(
    [390, 1100].map((width) =>
      browser.newPage({ viewport: { width, height: 844 } }),
    ),
  );
  const [a, b] = pages;
  for (const p of pages) {
    p.setDefaultTimeout(20000);
    p.on("pageerror", console.error);
  }
  const click = (p, text) => p.getByText(text, { exact: true }).click();
  await a.goto(`${process.env.CAMEL_URL ?? "http://127.0.0.1:3814"}/`);
  await a.getByTestId("cart-camel").click();
  await a.getByPlaceholder("你的昵称").fill("甲");
  await click(a, "创建私人房间");
  await a.getByText(/等待开赛/).waitFor();
  await b.goto(a.url());
  await b.getByPlaceholder("你的昵称").fill("乙");
  await click(b, "加入房间");
  await click(a, "开始比赛");
  await a.locator(".cubets button").nth(5).click();
  await b.getByText(/冠军 ▣/).waitFor();
  await a.context().setOffline(true);
  await a.getByText("连接中…").waitFor({ timeout: 75000 });
  await a.context().setOffline(false);
  await a.getByText("连接中…").waitFor({ state: "hidden" });
  await a.reload();
  await a.getByText(/冠军 白/).waitFor();
  await b.locator(".cutrack button").nth(6).click();
  await click(b, "绿洲 +1");
  await a.getByText(/轮到你/).waitFor();
  if (process.env.CAMEL_SCREENSHOT)
    await assertUiShot(a, process.env.CAMEL_SCREENSHOT, ".cu14");
  await a.locator(".cubets button").first().click();
  const until = Date.now() + (process.env.CAMEL_RANDOM ? 25000 : 0);
  for (let i = 1; i < 240; i++) {
    const p = pages[i % 2];
    await p
      .locator(".cu14 h2")
      .filter({ hasText: /轮到你|获胜/ })
      .waitFor();
    if ((await p.locator(".cu14 h2").innerText()).includes("获胜")) {
      console.log(i, await p.locator(".cu14 h2").innerText());
      break;
    }
    if (Date.now() < until) {
      const choices = p.locator(".cu14 button:enabled");
      await choices
        .nth(Math.floor(Math.random() * (await choices.count())))
        .click();
      if (await p.locator(".cutrack [aria-pressed=true]").count())
        await click(p, Math.random() < 0.5 ? "绿洲 +1" : "海市蜃楼 −1");
      await p.waitForTimeout(450);
    } else await click(p, "掷金字塔骰 · +1");
  }
  await b.getByText(/获胜 ·/).waitFor();
} finally {
  await browser.close();
}
