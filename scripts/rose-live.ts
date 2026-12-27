import { chromium } from "playwright";
const OUT = process.env.ROSE_SHOTS || "docs/rose/print";
import { assertUiShot } from "./screenshot-check.ts";
const b = await chromium.launch();
const n = Number(process.argv[2] || 5),
  base = "http://127.0.0.1:5173/?game=rose";
try {
  const pages = await Promise.all(
    Array.from({ length: n }, () =>
      b.newPage({ viewport: { width: 1366, height: 820 } }),
    ),
  );
  let url = base;
  const a = pages[0];
  for (const [i, p] of pages.entries()) {
    p.setDefaultTimeout(60000);
    await p.goto(url, { waitUntil: "domcontentloaded", timeout: 90000 });
    await p
      .locator(".rform input")
      .first()
      .fill(
        ["深夜漫游的白山茶", "海边捡贝壳的人", "今天想吃桂花糕"][i] ||
          "长昵称的小伙伴" + i,
      );
    await p.locator(".rose [role=alert]").waitFor({ state: "hidden" });
    await p.getByText(i ? "进入朋友的桌" : "开一桌", { exact: false }).click();
    await p.locator(".rlist").waitFor();
    url = a.url();
  }
  await a.getByText("开始 " + n).click();
  await Promise.all(
    pages.map((p) => p.getByText("记住了", { exact: false }).click()),
  );
  await a.locator(".rh").waitFor();
  for (const [width, height] of [
    [1366, 820],
    [390, 844],
    [844, 390],
  ]) {
    await a.setViewportSize({ width, height });
    await assertUiShot(a, OUT + "/" + n + "-" + width + ".png");
  }
  for (const p of pages) {
    // 轮到传金币的那位，截他看到的选人画面
    if (!(await p.locator(".rseats button:enabled").count())) continue;
    for (const [width, height] of [[1366, 820], [390, 844], [844, 390]]) {
      await p.setViewportSize({ width, height });
      await assertUiShot(p, OUT + "/choose" + n + "-" + width + ".png");
    }
  }
  if (process.argv[3]) {
    await a.reload();
    await a.locator(".rh").waitFor();
    await pages[1].context().setOffline(true);
    await a.waitForTimeout(900);
    await pages[1].context().setOffline(false);
    await pages[1].locator(".rose [role=alert]").waitFor({ state: "hidden" });
    // 十个网页同时在动，点的瞬间按钮可能已换掉，下一圈再点
    for (let k = 0; k < 220; k++) {
      if (await a.locator(".finished").count()) break;
      for (const p of pages) {
        if ((await p.locator(".rshade").count()) && !(await p.locator(".rshade .primary").count())) {
          await p.locator(".rclose").click({ timeout: 3000 }).catch(() => {});
          continue;
        }
        if(await p.locator('.rshade .primary').count()){await p.locator('.rshade .primary').click({ timeout: 3000 }).catch(() => {});continue}

        if (
          (await p.locator(".rh[data-can-play=true] button").count()) &&
          !(await p.locator(".rshade").count())
        ) {
          await p.locator(".rh button").first().click({ timeout: 3000 }).catch(() => {});
          continue;
        }
        const el = p
          .locator(
            ".rshade .primary, .rseats button:enabled, .rh[data-can-play=true] button, .ropts button",
          )
          .first();
        if (await el.isVisible()) await el.click({ timeout: 3000 }).catch(() => {});
      }
      await a.waitForTimeout(140);
    }
    await a.locator(".finished").waitFor();
    await a.waitForTimeout(1200);
    for (const [width, height] of [
      [1366, 820],
      [390, 844],
      [844, 390],
    ]) {
      await a.setViewportSize({ width, height });
      await assertUiShot(a, OUT + "/end" + n + "-" + width + ".png");
    }
    await a.getByText("再来一局").click();
    await Promise.all(pages.map((p) => p.locator(".intro").waitFor()));
  }
  console.log("PASS", n);
} finally {
  await b.close();
}
