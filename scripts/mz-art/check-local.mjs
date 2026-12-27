import { chromium } from "playwright";
import { strict as assert } from "node:assert";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { base, pop, incognito } from "./gifts.mjs";
assert.deepEqual(
  [base, pop, incognito].map((s) => Object.keys(s).length),
  [60, 15, 15],
);
const browser = await chromium.launch();
try {
  const p = await browser.newPage({
    viewport: { width: 360, height: 640 },
    reducedMotion: "reduce",
  });
  p.setDefaultTimeout(4000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(
    process.argv[2] ||
      pathToFileURL(resolve("apps/web/public/mz/index.html")).href,
  );
  await p.click("#br");
  await p.click("#bx");
  await p.click("#mute");
  await p.reload();
  assert.equal(await p.innerText("#mute"), "声音关");
  assert.deepEqual(
    await p.evaluate(
      `[match("茶杯","一個杯子！"),match("梨","蘋果"),match("梳子","发型师"),match("汤匙","勺子"),match("菜刀","一把刀"),Object.keys(A.deck).length,Object.keys(aliases).length]`,
    ),
    [true, false, null, true, true, 60, 60],
  );
  await p.click("#enter");
  await p.selectOption("#count", { label: "2" });
  assert.equal(await p.inputValue("#qty"), "2");
  await p.click("#ready");
  await p.click("#start");
  await p.evaluate("FAST=35");
  await p.click("#p button");
  for (let i = 0; i < 400; i++) {
    if (await p.locator("#ag").count()) break;
    await p.evaluate(() => {
      let field = document.querySelector("input");
      if (field) field.value = "茶杯";
      document.querySelector("#p .no,#p .send")?.click();
    });
    await p.waitForTimeout(50);
  }
  await p.waitForSelector("#ag");
  assert.equal(await p.evaluate("Math.max(...G.pen.map(a=>a.length))"), 3);
  await p.click("#ag");
  await p.waitForSelector("#p button");
  await p.click("#bs");
  await p.waitForSelector("#start");
  assert.deepEqual(errors, []);
  console.log(
    "60 + 15 + 15, aliases, mute, rules, two seats, settlement, replay and lobby OK",
  );
} finally {
  await browser.close();
}
