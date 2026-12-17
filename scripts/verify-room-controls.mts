// Black-box room controls through the existing HTML entry, synthetic users only.
import { chromium } from "playwright";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startThresholdPreview } from "../apps/server/src/threshold-preview.ts";
const folder = mkdtempSync(join(tmpdir(), "local-controls-"));
const out = process.env.EVIDENCE || "room-controls";
mkdirSync(out, { recursive: true });
const { io, http } = startThresholdPreview(folder);
await new Promise<void>((r) => http.listen(0, "127.0.0.1", r));
const addr = http.address();
if (!addr || typeof addr === "string") throw Error("address");
const base = "http://127.0.0.1:" + addr.port;
const b = await chromium.launch({
  executablePath: process.env.PW_CHROME,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const errors: string[] = [],
  rows: any[] = [];
const check = (
  mode: string,
  check: string,
  ok: boolean,
  evidence: any = null,
) => {
  const row = { mode, check, ok, evidence };
  console.log(JSON.stringify(row));
  rows.push(row);
};
const options = async (p: any) =>
  p.evaluate(() =>
    Array.from(document.querySelectorAll(".reply button,.reply select"))
      .filter((el) => el.getClientRects().length > 0)
      .map((e) => e.id),
  );
const card = (p: any, text: string) =>
  p.locator(".cards button").getByText(text, { exact: true });
async function fresh(mode: string) {
  const pages = [];
  for (let i = 0; i < 2; i++) {
    const p = await b.newPage({
      viewport: { width: i ? 360 : 390, height: i ? 640 : 844 },
      hasTouch: true,
      isMobile: true,
    });
    p.setDefaultTimeout(5000);
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await p.goto(base);
    await p.fill("#name", "联调" + i);
    if (i) await p.fill("#code", (await pages[0].textContent("#tableCode"))!);
    await p.click(i ? "#join" : "#create");
    await p.waitForSelector("#tableCode");
    pages.push(p);
  }
  const [a, g] = pages;
  await a.waitForFunction(
    () => document.querySelectorAll("#table li").length === 2,
  );
  await a.selectOption("#edition", mode);
  await a.click("#start");
  await a.waitForSelector("#draw");
  await g.waitForSelector(".cards");
  return pages;
}
async function progress(pages: any[], desired: string, limit = 75) {
  for (let j = 0; j < limit; j++) {
    for (const p of pages) {
      if (await p.isVisible("#result")) return null;
      if (!(await p.isVisible("#draw"))) continue;
      if (desired === "burgle" && (await p.isVisible("#burgle"))) return p;
      if (
        desired === "bark" &&
        (await p
          .locator(".cards button")
          .filter({ hasText: /^吠叫$/ })
          .count())
      )
        return p;
      if (
        desired === "god" &&
        (await p
          .locator(".cards button")
          .filter({ hasText: /^神猫$/ })
          .count())
      )
        return p;
    }
    let advanced = false;
    for (const p of pages) {
      if (desired === "god" && (await p.isVisible("#draw"))) {
        const choice = p
          .locator(".cards button")
          .filter({ hasText: /^善恶对决$/ });
        if (await choice.count()) {
          await choice.first().click();
          await p.click("#play");
          advanced = true;
          break;
        }
      }
      const current = await p.evaluate(
        () =>
          document.querySelector(
            "#pass,#armKeep,#chooseKeep,#draw,#insert,#protect",
          )?.id,
      );
      if (current) {
        await p.click("#" + current);
        advanced = true;
        break;
      }
    }
    if (!advanced) await pages[0].waitForTimeout(55);
    else await pages[0].waitForTimeout(45);
  }
  return null;
}
try {
  for (const mode of ["original", "barking", "burglar", "goodEvil"]) {
    let trial = 0,
      done = false;
    do {
      trial++;
      const pages = await fresh(mode);
      const [a, g] = pages;
      try {
        if (trial === 1) {
          const own = await options(a),
            waiting = await options(g);
          check(
            mode,
            "idle-cannot-display-special-actions",
            ["asCard", "bark", "burgle"].every((x) => !own.includes(x)),
            own,
          );
          check(
            mode,
            "waiting-seat-no-owner-actions",
            ["asCard", "bark", "burgle", "play", "draw", "combo"].every(
              (x) => !waiting.includes(x),
            ),
            waiting,
          );
          check(
            mode,
            "no-empty-submission",
            !own.includes("play") && !own.includes("combo"),
            own,
          );
          await a.screenshot({
            path: join(out, mode + "-initial.png"),
            fullPage: true,
          });
        }
        if (mode === "original" || process.env.INITIAL_ONLY === "1") {
          done = true;
          continue;
        }
        const wanted =
          mode === "barking" ? "bark" : mode === "burglar" ? "burgle" : "god";
        const p = await progress(pages, wanted);
        if (!p) continue;
        if (wanted === "burgle") {
          const list = await p.locator("#requested option").allTextContents();
          check(
            mode,
            "holder-only-valid-options",
            list.length > 0 && list.length === 5,
            list,
          );
          await p.screenshot({
            path: join(out, mode + "-enabled.png"),
            fullPage: true,
          });
          await p.click("#burgle");
          await p.waitForTimeout(160);
          check(
            mode,
            "action-unavailable-after-use",
            !(await p.isVisible("#burgle")) && !(await p.textContent("#error")),
            await options(p),
          );
        } else {
          const text = wanted === "bark" ? /^吠叫$/ : /^神猫$/;
          const c = p
            .locator(".cards button")
            .filter({ hasText: text })
            .first();
          await c.click();
          const id = wanted === "bark" ? "bark" : "asCard";
          const ids = await options(p);
          check(
            mode,
            "correct-own-selection",
            ids.includes(id) &&
              !ids.includes("burgle") &&
              !ids.includes(wanted === "bark" ? "asCard" : "bark"),
            ids,
          );
          await p.screenshot({
            path: join(out, mode + "-enabled.png"),
            fullPage: true,
          });
          await c.click();
          check(
            mode,
            "deselect-removes-control",
            !(await p.isVisible("#" + id)),
            await options(p),
          );
        }
        done = true;
      } finally {
        await Promise.allSettled(pages.map((p) => p.context().close()));
      }
    } while (!done && trial < 8);
    if (!done) check(mode, "positive-state-not-observed", false, trial);
  }
  check("all", "no-errors", errors.length === 0, errors);
} finally {
  await b.close();
  await io.close();
  rmSync(folder, { recursive: true, force: true });
  writeFileSync(join(out, "controls.json"), JSON.stringify(rows, null, 2));
  if (rows.some((r) => !r.ok)) process.exitCode = 1;
}
