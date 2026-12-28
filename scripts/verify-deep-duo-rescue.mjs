// 深海任务双人局「求救换牌」开关：DS_URL 服务地址，DS_OUT 截图目录
import { chromium } from "playwright"; import assert from "node:assert/strict"; import { mkdirSync } from "node:fs";
const U = (process.env.DS_URL ?? "http://127.0.0.1:3311") + "/deep-sea.html", O = process.env.DS_OUT ?? "test-results/ds-duo/"; mkdirSync(O, { recursive: true });
const b = await chromium.launch(), bad = [];
const fit = (p, tag) => p.evaluate(t => { const out = []; for (const e of document.querySelectorAll("#ui button,#ui p,dialog[open] button,dialog[open] p,#bar button")) { const r = e.getBoundingClientRect(); if (r.width && (r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.top < -5)) out.push(t + " 出屏 " + e.textContent.slice(0, 16)); } const S = document.querySelector("#strip")?.getBoundingClientRect(); if (S) for (const e of document.querySelectorAll("#ui>.task")) { const r = e.getBoundingClientRect(); if (r.top < S.bottom - 6 && r.bottom > S.top && r.left < S.right && r.right > S.left) out.push(t + " 提示压住自己的任务"); } return out; }, tag).then(x => bad.push(...x));
try {
  for (const [on, A, B] of [[false, [360, 640], [844, 390]], [true, [360, 640], [844, 390]], [true, [667, 375], [390, 844]], [true, [1366, 768], [320, 568]]]) {
    const P = []; let url; const tag = (on ? "on-" : "off-") + A[0];
    for (const v of [A, B]) { const c = await b.newContext({ viewport: { width: v[0], height: v[1] } }), p = await c.newPage(); p.setDefaultTimeout(8000); p.on("pageerror", e => bad.push(e.message)); P.push(p); await p.goto(url ?? U);
      if (!url) { await p.getByText("2 人", { exact: true }).click(); assert.match(await p.locator(".swap").textContent(), /关$/); if (on) { await p.locator(".swap").click(); assert.match(await p.locator(".swap").textContent(), /开$/); } await p.screenshot({ path: O + tag + "-gate.png" }); await fit(p, tag + " 开房"); await p.getByText("练习", { exact: true }).click(); await p.getByText("一项任务", { exact: true }).click(); await p.waitForURL(/room=/); url = p.url(); await p.waitForTimeout(300); assert.equal((await p.locator("#gate p").textContent()).includes("求救换牌"), on); }
      else await p.getByText("入座", { exact: true }).click(); }
    for (const p of P) await p.waitForFunction(() => typeof g !== "undefined" && g);
    const caps = await Promise.all(P.map(p => p.evaluate(() => g.cap === 0))), cap = P[caps.indexOf(true)], mate = P[caps.indexOf(false)];
    await cap.locator('#strip [data-objective]:enabled:not(.shut)').first().click(); await cap.getByText("接任务", { exact: true }).click(); for (const p of P) await p.waitForFunction(() => g.phase === "play"); await mate.waitForTimeout(500);
    const help = mate.getByRole("button", { name: "求救", exact: true }); assert.equal(await help.count(), on ? 1 : 0);
    if (on) {
      await help.click(); await mate.getByText("传给左邻").click(); await cap.getByText("同意", { exact: true }).click(); for (const p of P) await p.waitForFunction(() => g.phase === "exchange");
      assert.equal(await mate.getByText("替托诺娅挑牌").count(), 0); await cap.waitForTimeout(600); await cap.screenshot({ path: O + tag + "-exchange.png" }); await fit(cap, tag + " 交牌");
      await cap.getByText("替托诺娅挑牌").click(); const c = await cap.evaluate(() => g.partner.legal[0]), up = await cap.evaluate(() => g.partner.up);
      await cap.locator("#partner .rack button").nth(up.indexOf(c)).click(); await cap.waitForTimeout(400); await cap.screenshot({ path: O + tag + "-mate.png" }); await fit(cap, tag + " 替托诺娅"); await cap.getByText(/^传出/).click(); await cap.waitForFunction(() => g.given[2]);
      assert.equal(await mate.evaluate(() => g.partner.gift), "");
      for (const p of P) { const own = await p.evaluate(() => g.hand.find(c => c[0] !== "s")); await p.evaluate(c => tap(c), own); await p.getByText(/^确认传给/).click(); await p.waitForTimeout(250); }
      for (const p of P) await p.waitForFunction(() => g.phase === "play"); await cap.waitForTimeout(500); await mate.screenshot({ path: O + tag + "-after.png" }); await fit(mate, tag + " 换完");
      const now = await mate.evaluate(() => g.partner.up); assert.equal(now.filter((x, i) => x !== up[i]).length, 1); assert.notEqual(now[up.indexOf(c)], c); assert.equal(await mate.evaluate(() => g.hand.length), 13);
    }
    for (const p of P) await p.context().close(); console.log("PASS", tag);
  }
  assert.deepEqual(bad, []); console.log("没有出屏，没有页面报错");
} catch (e) { console.log(bad); throw e; } finally { await b.close(); }
