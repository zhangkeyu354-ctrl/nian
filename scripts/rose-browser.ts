import { chromium } from "playwright";
import { assertUiShot } from "./screenshot-check.ts";
const b = await chromium.launch();
try {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(
    (process.env.HALL_URL || "http://127.0.0.1:5173") + "/?game=rose",
  );
  const click = async (t: string) =>
    p.getByText(t, { exact: false }).first().click({ timeout: 8000 });
  const shot = async (t: string) => {
    await assertUiShot(p, "docs/rose/" + t + ".png");
    console.log(
      t,
      await p
        .locator(".rose")
        .evaluate((e) => [
          e.scrollWidth - e.clientWidth,
          e.scrollHeight - e.clientHeight,
        ]),
    );
  };
  await p.locator("input").first().fill("红叶");
  await shot("entry");
  await click("规则");
  await shot("rules");
  await p.getByRole("button", { name: "角色", exact: true }).click();
  await shot("roles");
  await p.getByRole("button", { name: "水晶", exact: true }).click();
  await shot("crystals");
  await click("关闭");
  await click("开一桌");
  for (let i = 1; i < 10; i++) {
    await click("加电脑");
    await p.locator(".rlist button").nth(i).waitFor({ timeout: 4000 });
  }
  await shot("lobby");
  await p.setViewportSize({ width: 360, height: 740 });
  await shot("lobby-short");
  await p.setViewportSize({ width: 390, height: 844 });
  await click("开始 10");
  await p.getByText("记住了", { exact: false }).first().waitFor();
  await shot("night");
  await click("记住了");
  await p.locator(".rh").waitFor();
  await shot("phone");
  await click("扣住手牌");
  await shot("hidden");
  await click("翻开手牌");
  await p.setViewportSize({ width: 667, height: 375 });
  await shot("compact");
  await p.locator(".rh button").first().click();
  await shot("compact-detail");
  await click("关闭");
  await p.setViewportSize({ width: 844, height: 390 });
  await shot("wide");
  await p.setViewportSize({ width: 1366, height: 820 });
  await shot("desktop");
  await p.setViewportSize({ width: 360, height: 740 });
  await p.locator(".rh button").first().click();
  await shot("detail");
  await click("关闭");
  await p.reload();
  await p.locator(".rose article").waitFor();
  let fx = false,
    confirm = false;
  for (let step = 0; step < 250; step++) {
    const first = p.locator(".ropts button").first(),
      card = p.locator(".rh button").first();
    if (await p.locator(".rose .finished").getByText("再来一局").count()) {
      await shot("end");
      await click("回合记录");
      await shot("ledger");
      await click("关闭");
      await p.setViewportSize({ width: 844, height: 390 });
      await shot("end-wide");
      await p.setViewportSize({ width: 667, height: 375 });
      await shot("short");
      break;
    }
    if ((await p.locator(".rflip").count()) && (await first.count())) {
      if (!fx && (await p.locator(".rshuffle").count())) {
        // Move only the local Web Animations timeline, never the authoritative game.
        for (const [name, ms] of [
          ["shuffle", 240],
          ["turn", 850],
        ] as const) {
          await p.locator(".rboard").evaluate((el, ms) => {
            for (const anim of el.getAnimations({ subtree: true })) {
              anim.pause();
              anim.currentTime = ms;
            }
          }, ms);
          await assertUiShot(
            p,
            "docs/rose/fx-" + name + ".png",
            "body",
            "allow",
          );
        }
        await p
          .locator(".rboard")
          .evaluate((el) =>
            el.getAnimations({ subtree: true }).forEach((a) => a.play()),
          );
        fx = true;
      }
      await shot("reveal");
    }
    if (await p.locator(".rshade .primary").count()) {
      if (!confirm) {
        await shot("confirm");
        confirm = true;
      }
      await p.locator(".rshade .primary").click();
    } else if (await p.locator(".rseats button:enabled").count())
      await p.locator(".rseats button:enabled").first().click();
    else if (
      (await p.locator(".rh[data-can-play=true]").count()) &&
      (await card.count())
    )
      await card.click();
    else if (await first.count()) await first.click({ timeout: 6000 });
    await p.waitForTimeout(400);
  }
  if (errors.length) throw Error(errors.join());
  if (!(await p.locator(".rose .finished").getByText("再来一局").count()))
    throw Error("未到终局");
} finally {
  await b.close();
}
