// Starts a loopback-only, temporary copy of the existing private room service.
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { chromium, type Page, type BrowserContext } from "playwright";
import { startThresholdPreview } from "../apps/server/src/threshold-preview.ts";
const out = process.env.EVIDENCE || "waiting-lab";
mkdirSync(out, { recursive: true });
const root = mkdtempSync(join(tmpdir(), "waiting-qa-"));
const { http, io } = startThresholdPreview(root);
await new Promise<void>((r) => http.listen(0, "127.0.0.1", r));
const addr = http.address();
if (!addr || typeof addr === "string") throw Error("no loopback");
const base = "http://127.0.0.1:" + addr.port;
const b = await chromium.launch({
  executablePath: process.env.PW_CHROME,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const rows: { id: string; ok: boolean; detail: unknown }[] = [];
const errors: string[] = [];
const check = (id: string, ok: boolean, detail: unknown) => {
  rows.push({ id, ok, detail });
  console.log(ok ? "PASS" : "FAIL", id, JSON.stringify(detail));
};
async function page(context: BrowserContext) {
  const p = await context.newPage();
  p.setDefaultTimeout(12000);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await p.goto(base);
  return p;
}
async function run(party: boolean) {
  const label = party ? "party" : "ordinary";
  const h = await b.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const g = await b.newContext({ viewport: { width: 1366, height: 768 } });
  const host = await page(h);
  const guest = await page(g);
  const wait = async (n: number, missing = 0) =>
    host.waitForFunction(
      ({ n, missing }) => {
        const list = [...document.querySelectorAll("#table li")];
        return (
          list.length === n &&
          list.filter((el) => el.textContent?.includes("离线")).length ===
            missing
        );
      },
      { n, missing },
    );
  const ready = async () =>
    (await host.isVisible("#start")) && (await host.isEnabled("#start"));
  const block = async (id: string, reason: RegExp) => {
    const locked = await host.isDisabled("#start");
    const hint = (await host.locator("#startHint").allTextContents()).join(" ");
    if (!locked) {
      await host.click("#start");
      await host.waitForFunction(
        () => !!document.getElementById("error")?.textContent,
      );
    }
    const message = await host.textContent("#error");
    check(
      label + "-" + id,
      locked &&
        reason.test(hint) &&
        !message &&
        !(await host.isVisible(".cards")),
      { locked, hint, message },
    );
    await host.screenshot({
      path: join(out, label + "-" + id + ".png"),
      fullPage: true,
    });
  };
  try {
    await host.fill("#name", "发起人");
    await host.click(party ? "#partyCreate" : "#create");
    if (party) await host.click("#launch");
    await wait(1);
    const code = (await host.textContent(
      party ? "#partyState" : "#tableCode",
    ))!.slice(-4);
    await block("alone", /至少.*2.*还差.*1/);
    await guest.fill("#name", "来宾");
    await guest.fill("#code", code);
    await guest.click(party ? "#partyJoin" : "#join");
    await wait(2);
    await guest.waitForSelector("#tableCode");
    check(
      label + "-join",
      (await ready()) &&
        (await guest.locator("#start,#edition").count()) === 0 &&
        (await host.locator("#startHint").count()) === 0,
      { enabled: await ready() },
    );
    await guest.close();
    await wait(2, 1);
    await block("offline", /离线.*1|1.*离线/);
    const returned = await page(g);
    await returned.waitForSelector("#tableCode");
    await wait(2);
    check(
      label + "-back",
      (await ready()) &&
        (await returned.locator("#start,#edition").count()) === 0 &&
        (await host.locator("#startHint").count()) === 0,
      { enabled: await ready() },
    );
    await host.click("#start");
    await Promise.all([host, returned].map((p) => p.waitForSelector(".cards")));
    check(
      label + "-ready",
      (await host.locator("#start,#startHint").count()) === 0 &&
        (await returned.locator("#start").count()) === 0,
      "two seats entered",
    );
  } finally {
    await h.close();
    await g.close();
  }
}
try {
  await run(false);
  await run(true);
  check("errors", errors.length === 0, errors);
  assert.equal(rows.filter((x) => !x.ok).length, 0);
} finally {
  writeFileSync(
    join(out, "gate.json"),
    JSON.stringify({ rows, errors, chromium: b.version() }, null, 2),
  );
  await b.close();
  await io.close();
  rmSync(root, { recursive: true, force: true });
}
