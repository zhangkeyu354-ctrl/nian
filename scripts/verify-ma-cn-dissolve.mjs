import assert from "node:assert/strict";
import { chromium } from "playwright";
import { io } from "socket.io-client";

const base = process.env.DISSOLVE_TEST_URL ?? "http://127.0.0.1:3248";
const browser = await chromium.launch();
const probe = io(base);
const call = (event, request) => probe.timeout(5000).emitWithAck(event, request);
try {
  for (const game of ["ma", "cn"]) {
    const host = await browser.newContext({ viewport: { width: 390, height: 660 }, hasTouch: true });
    const guest = await browser.newContext({ viewport: { width: 390, height: 660 }, hasTouch: true });
    const created = await call(`${game}:create`, {});
    assert(created.ok, created.error);
    const { code } = created;
    const key = `${game}-seat-${code}`;
    const owner = await host.newPage();
    const player = await guest.newPage();
    for (const [page, name] of [[owner, "房主"], [player, "玩家"]]) {
      await page.goto(`${base}/?game=${game}&room=${code}`);
      await page.getByTestId(`${game}-name`).fill(name);
      await page.getByTestId(`${game}-claim`).tap();
      await page.waitForFunction(key => localStorage.getItem(key), key);
    }
    assert.equal(await player.getByRole("button", { name: "解散房间" }).count(), 0);
    const playerToken = await player.evaluate(key => localStorage.getItem(key), key);
    assert((await call(`${game}:join`, { code, token: playerToken })).ok);
    const forbidden = await call(`room:dissolve:${game}`, { code });
    assert.equal(forbidden.ok, false);
    assert.match(forbidden.error, /只有房主/);
    assert((await call(`${game}:join`, { code })).ok);
    // 2026-12-12：「玩家」在线，同名申请直接提示名字被占用，不再挂起（挂起后解散的取消由 verify-token-room-lifecycle 覆盖）
    assert.match((await call(`${game}:claim`, { code, name: "玩家" })).error, /正在线上/);
    const button = owner.getByRole("button", { name: "解散房间" });
    owner.once("dialog", dialog => dialog.dismiss());
    await button.tap();
    assert((await call(`${game}:join`, { code })).ok);
    owner.once("dialog", dialog => dialog.accept());
    await button.tap();
    for (const page of [owner, player]) {
      await page.getByRole("status").filter({ hasText: "房间已解散" }).waitFor();
      assert.equal(await page.evaluate(key => localStorage.getItem(key), key), null);
    }
    assert.equal((await call(`${game}:join`, { code })).ok, false);
    await host.close();
    await guest.close();
    const party = await call("party:create", { name: "派对房主" });
    assert(party.ok, party.error);
    const entered = new Promise(resolve => probe.once("party:enter", resolve));
    const started = await call("party:start", { code: party.code, token: party.token, game });
    assert(started.ok, started.error);
    const seat = await entered;
    const attached = await call(`${game}:join`, { code: seat.code, token: seat.token });
    assert(attached.ok && attached.snapshot.mySeat);
    const blocked = await call(`room:dissolve:${game}`, { code: seat.code });
    assert.equal(blocked.ok, false);
    assert.match(blocked.error, /派对房/);
    assert((await call(`${game}:join`, { code: seat.code })).ok);
    console.log(`PASS ${game}: host only, cancel, confirm, online same-name refused, invite invalidated, party match protected`);
  }
} finally {
  probe.disconnect();
  await browser.close();
}
