// Local restoration of synthetic mid-game saves; no server hooks or live-room data.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  rmSync,
  readFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { startThresholdPreview } from "../apps/server/src/threshold-preview.ts";
import {
  selectedEditionRules,
  type Card,
} from "../packages/threshold/src/engine.ts";

const folder = mkdtempSync(join(tmpdir(), "rapid-protect-"));
const out = process.env.EVIDENCE;
if (out) mkdirSync(out, { recursive: true });
const tests: { code: string; hand: Card[]; useGod: boolean; short: boolean }[] =
  [
    { code: "GDD2", hand: ["cat1", "god"], useGod: true, short: true },
    { code: "GDD3", hand: ["recover", "god"], useGod: false, short: false },
    { code: "GDD4", hand: ["god", "recover"], useGod: true, short: false },
    { code: "GDD5", hand: ["recover"], useGod: false, short: true },
  ];
const seats = ["阿栗", "小风"].map((name, i) => ({
  id: "seat" + i,
  name,
  token: randomBytes(32).toString("hex"),
}));
for (const t of tests) {
  const state = selectedEditionRules().deal(2, {
    edition: "goodEvil",
    short: t.short,
  });
  state.privateZones[0].cards = t.hand;
  state.privateZones[1].cards = ["mix"];
  (state.internal as { pile: Card[] }).pile = ["hazard", "cat1"];
  writeFileSync(
    join(folder, t.code + ".json"),
    JSON.stringify({
      ...state,
      code: t.code,
      version: 7,
      match: 1,
      party: false,
      hostId: seats[0].id,
      phase: "playing",
      seats,
    }),
    { mode: 0o600 },
  );
}
const { io, http } = startThresholdPreview(folder);
await new Promise<void>((r) => http.listen(0, "127.0.0.1", r));
const address = http.address();
if (!address || typeof address === "string") throw Error("local server");
const browser = await chromium.launch({
  executablePath: process.env.PW_CHROME,
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
try {
  for (const t of tests) {
    const errors: string[] = [];
    const p = await browser.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    try {
      p.setDefaultTimeout(8000);
      p.on("pageerror", (e) => errors.push(e.message));
      p.on("console", (m) => {
        if (m.type() === "error") errors.push(m.text());
      });
      await p.addInitScript(
        (game) => sessionStorage.setItem("threshold", JSON.stringify({ game })),
        { code: t.code, token: seats[0].token },
      );
      await p.goto("http://127.0.0.1:" + address.port + "/?room=" + t.code);
      await p.click("#draw");
      await p.waitForSelector("#protect");
      const both = t.hand.includes("recover") && t.hand.includes("god");
      assert.equal(await p.isVisible("#protectGod"), both);
      const control = both && t.useGod ? "#protectGod" : "#protect";
      await p.click(control);
      await p.waitForFunction(
        () =>
          !!document.querySelector("#insert") ||
          !!document.querySelector("#error")?.textContent?.trim(),
      );
      const message = (await p.textContent("#error"))?.trim();
      const result = {
        code: t.code,
        hand: t.hand,
        short: t.short,
        control,
        message,
        canReinsert: await p.isVisible("#insert"),
      };
      if (out)
        await p.screenshot({
          path: join(out, t.code + ".png"),
          fullPage: true,
        });
      console.log(JSON.stringify(result));
      assert.equal(message, "");
      assert(result.canReinsert);
      await p.selectOption("#depth", "0");
      await p.click("#insert");
      await p.waitForSelector("#insert", { state: "detached" });
      const saved = JSON.parse(
        readFileSync(join(folder, t.code + ".json"), "utf8"),
      );
      assert.deepEqual(saved.internal.pile, ["hazard", "cat1"]);
      assert.deepEqual(saved.internal.out, t.useGod ? [] : ["recover"]);
      assert.deepEqual(
        saved.privateZones[0].cards,
        t.hand.filter((k) => k !== (t.useGod ? "god" : "recover")),
      );
      assert.equal(saved.turn, 1);
      assert.deepEqual(errors, []);
    } finally {
      await p.context().close();
    }
  }
  console.log(
    "PASS four fixed-hand recovery flows including secret reinsertion",
  );
} finally {
  await browser.close();
  await io.close();
  rmSync(folder, { recursive: true, force: true });
}
