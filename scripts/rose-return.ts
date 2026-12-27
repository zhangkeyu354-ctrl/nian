import { chromium, type Page } from "playwright";
const OUT = process.env.ROSE_SHOTS || "docs/rose/print";
import { assertUiShot } from "./screenshot-check.ts";
import assert from "node:assert/strict";
const server = process.env.HALL_URL || "http://127.0.0.1:5173";
const b = await chromium.launch();
const errors: string[] = [];
const open = async (name: string, width: number, height: number) => {
  const p = await b.newPage({
    viewport: { width, height },
    reducedMotion: width < 500 ? "reduce" : "no-preference",
  });
  p.setDefaultTimeout(60000);
  await p.addInitScript((n) => localStorage.setItem("zl:nickname", n), name);
  p.on("pageerror", (e) => errors.push(e.message));
  return p;
};
async function press(p: Page) {
  for (const sel of [
    ".rshade .primary",
    ".rseats button:enabled",
    ".ropts button",
    ".rh button",
  ]) {
    const el = p.locator(sel).first();
    if (
      sel === ".rh button" &&
      !(await p.locator(".rh[data-can-play=true]").count())
    )
      continue;
    if (await el.isVisible()) {
      await el.click({ timeout: 4000 });
      return;
    }
  }
}
const a = await open("红叶", 390, 844),
  c = await open("雪见", 1280, 800);
try {
  await a.goto(server + "/?party=new");
  await a.locator(".party-lobby").waitFor();
  const code = new URL(a.url()).searchParams.get("party");
  await c.goto(server + "/?party=" + code);
  await c.locator(".party-lobby").waitFor();
  await a.locator('.party-games button[data-game="rose"]').click();
  await a.locator(".party-bots-option input").check();
  await a.locator(".party-detail .party-start-button").click();
  await Promise.all(
    [a, c].map(async (p) => {
      await p
        .getByRole("button", { name: "我看懂了" })
        .click({ timeout: 4500 })
        .catch(() => {});
      if (p === a) {
        await p.locator(".rose .rform .primary").waitFor();
        await assertUiShot(p, OUT + "/party-ready.png");
        await p.locator(".rose .rform .primary").click();
      }
      await p.locator(".rose .rboard").waitFor();
    }),
  );
  await assertUiShot(a, OUT + "/party-night.png");
  await Promise.all([a, c].map(press));
  await a.locator(".rh").waitFor();
  await assertUiShot(a, OUT + "/party-hand.png");
  await assertUiShot(c, OUT + "/party-desktop.png");
  for (let k = 0; k < 220; k++) {
    if (
      (await a.locator(".finished").count()) ||
      !(await a.locator(".rose").count())
    )
      break;
    await Promise.all([a, c].map(press));
    await a.waitForTimeout(360);
  }
  await a.locator(".finished,.party-lobby,.party-result").first().waitFor();
  console.log((await a.locator("body").innerText()).slice(-220));
  const back = a.getByRole("button", { name: "换一款", exact: true });
  await back.waitFor({ timeout: 9000 }).catch(() => {});
  if (await back.isVisible()) await back.click();
  else
    await a.getByRole("button", { name: "房间", exact: true }).first().click();
  await a.locator(".party-lobby").waitFor();
  await c.locator(".party-lobby").waitFor();
  console.log("RETURN PASS");
  assert.deepEqual(errors, []);
} catch (e) {
  console.log(e, errors);
  await assertUiShot(a, "party-problem.png");
  throw e;
} finally {
  await b.close();
}
