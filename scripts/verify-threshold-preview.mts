import assert from "node:assert/strict";
import { chromium, type Page } from "playwright";
import { startThresholdPreview } from "../apps/server/src/threshold-preview.ts";
import { mkdirSync } from "node:fs";
const out = process.env.EVIDENCE ?? "/tmp/threshold-evidence";
mkdirSync(out, { recursive: true });
const { io, http } = startThresholdPreview();
await new Promise<void>((resolve) =>
  http.listen(0, "127.0.0.1", () => resolve()),
);
const address = http.address();
if (!address || typeof address === "string") throw Error("address");
const base = "http://127.0.0.1:" + address.port;
const b = await chromium.launch({
  executablePath: process.env.PW_CHROME,
  args: ["--no-sandbox"],
});
const errors: string[] = [];
async function play(
  party: boolean,
  count: number,
  edition = "original",
  recipe?: string,
) {
  const suffix = edition + "-" + (party ? "party" : "ordinary") + "-" + count;
  const P = await Promise.all(
    Array.from({ length: count }, (_, i) => (i === 0 ? 390 : 1366)).map(
      async (width) => {
        const c = await b.newContext({
          viewport: { width, height: width === 390 ? 844 : 768 },
          isMobile: width === 390,
          hasTouch: width === 390,
        });
        const p = await c.newPage();
        p.on("pageerror", (e) => errors.push(e.message));
        p.setDefaultTimeout(8000);
        await p.goto(base);
        return p;
      },
    ),
  );
  const [A, B] = P;
  const click = (p: Page, id: string) => p.locator("#" + id).click();
  await A.locator("#name").fill("阿圆");
  await B.locator("#name").fill("卷卷");
  for (let i = 2; i < P.length; i++)
    await P[i].locator("#name").fill("客人" + i);
  await click(A, party ? "partyCreate" : "create");
  await A.locator(party ? "#partyState" : "#tableCode").waitFor();
  let code = party
    ? (await A.locator("#partyState").textContent())!.slice(-4)
    : await A.locator("#tableCode").textContent();
  await B.locator("#code").fill(code!);
  await click(B, party ? "partyJoin" : "join");
  await B.locator(party ? "#partyState" : "#tableCode").waitFor();
  for (let i = 2; i < P.length; i++) {
    await P[i].locator("#code").fill(code!);
    await click(P[i], party ? "partyJoin" : "join");
    await P[i].locator(party ? "#partyState" : "#tableCode").waitFor();
  }
  if (!party)
    await A.locator("#table li")
      .filter({ hasText: count === 2 ? "卷卷" : "客人" + (count - 1) })
      .waitFor();
  if (party) await click(A, "launch");
  const old = await A.locator("#tableCode").textContent();
  await Promise.all(P.map((p) => p.locator("#tableCode").waitFor()));
  await A.locator("#edition").selectOption(edition);
  if (recipe)
    await A.locator(edition === "cross" ? "#crossId" : "#recipe").selectOption(
      recipe,
    );
  await click(A, "start");
  await A.locator("#draw").waitFor();
  await A.screenshot({ path: out + "/" + suffix + "-390.png" });
  await B.screenshot({ path: out + "/" + suffix + "-desktop.png" });
  await A.setViewportSize({ width: 844, height: 390 });
  assert(
    await A.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await A.screenshot({ path: out + "/" + suffix + "-844.png" });
  await A.setViewportSize({ width: 390, height: 844 });
  await B.reload();
  await B.locator("#tableCode").waitFor();
  await B.getByText("卷卷（你）", { exact: false }).waitFor();
  assert.equal(await B.locator("#tableCode").textContent(), old);
  let steps = 0;
  for (; steps < 160; steps++) {
    const target = await Promise.any(
      P.flatMap((p) =>
        ["draw", "protect", "insert", "revive", "result"].map(async (id) => {
          await p.locator("#" + id).waitFor({ timeout: 8000 });
          return { p, id };
        }),
      ),
    );
    if (target.id === "result") break;
    if (target.id === "insert")
      await target.p.locator("#depth").selectOption("0");
    await click(target.p, target.id);
    await target.p.waitForTimeout(90);
  }
  assert(steps < 160, "did not settle");
  for (const p of P) await p.locator("#result").waitFor();
  assert.equal(
    await A.locator("#result").textContent(),
    await B.locator("#result").textContent(),
  );
  await A.screenshot({ path: out + "/" + suffix + "-finish.png" });
  await click(A, party ? "again" : "rematch");
  await A.locator("#start").waitFor();
  const rematch = await A.locator("#tableCode").textContent();
  if (party) assert.notEqual(rematch, old);
  else assert.equal(rematch, old);
  await Promise.all(P.map((p) => p.context().close()));
  console.log(suffix, { steps, old, rematch, errors });
}
try {
  if (process.env.EK_CROSS === "1") {
    await play(false, 2, "burglar");
    await play(true, 3, "cross", "zombie-imploding");
    await play(true, 5, "cross", "good-streaking");
  } else if (process.env.EK_GOOD === "1") {
    await play(false, 2, "goodEvil");
    await play(true, 5, "goodEvil");
  } else if (process.env.EK_RECIPE === "1") {
    await play(false, 2, "recipe", "lightning-kittens");
    await play(true, 5, "recipe", "black-hole");
  } else if (process.env.EK_ZOMBIE === "1") {
    await play(false, 2, "zombie");
    await play(true, 3, "zombie");
    await play(true, 5, "zombie");
  } else if (process.env.EK_BARKING === "1") {
    await play(false, 2, "barking");
    await play(true, 5, "barking");
  } else if (process.env.EK_STREAKING === "1") {
    await play(false, 2, "streaking");
    await play(true, 6, "streakImploding");
  } else if (process.env.EK_IMPLODING === "1") {
    await play(false, 2, "imploding");
    await play(true, 6, "imploding");
  } else if (process.env.EK_VARIANTS === "1") {
    await play(false, 2, "duel");
    await play(true, 3, "party120");
    await play(true, 6, "party120");
    await play(true, 8, "party120");
  } else {
    await play(false, 2);
    await play(true, 3);
    await play(true, 5);
  }
  assert.deepEqual(errors, []);
} finally {
  await b.close();
  await io.close();
}
