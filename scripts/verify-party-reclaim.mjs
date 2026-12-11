import assert from "node:assert/strict";
import { chromium } from "playwright";
import { io } from "socket.io-client";

// 2026-12-12：同名进入派对房不再自动发起认领，先问本人；本人在线时不给任何人弹框；
// 原设备离线后选「那就是我」，由房主确认；成功后全房间收到提示。
const base = process.env.RECLAIM_TEST_URL ?? "http://127.0.0.1:3250";
const browser = await chromium.launch();
const probe = io(base);
const context = (name) => browser.newContext({ viewport: { width: 390, height: 660 }, hasTouch: true }).then(async ctx => {
  await ctx.addInitScript(value => { if (!localStorage.getItem("party-name")) localStorage.setItem("party-name", value); }, name);
  return ctx;
});
try {
  const hostPage = await (await context("Host")).newPage();
  const oldPage = await (await context("Guest")).newPage();
  const newPage = await (await context(" guest ")).newPage();
  await hostPage.goto(`${base}/?party=NEW`);
  await hostPage.waitForURL(url => url.searchParams.get("party") !== "NEW");
  const roomUrl = hostPage.url();
  const code = new URL(roomUrl).searchParams.get("party");
  const key = `party:${code}`;
  await oldPage.goto(roomUrl);
  await oldPage.waitForFunction(key => !!localStorage.getItem(key), key);
  const oldToken = await oldPage.evaluate(key => localStorage.getItem(key), key);

  // 同名：先问本人，不给任何人弹框
  await newPage.goto(roomUrl);
  const choice = newPage.getByRole("alertdialog").filter({ hasText: "派对房里已经有「guest」了" });
  await choice.waitFor();
  await choice.getByRole("button", { name: /那就是我/ }).tap();
  await newPage.getByRole("alert").filter({ hasText: "正在线上" }).waitFor();
  await hostPage.waitForTimeout(500);
  assert.equal(await hostPage.getByRole("alertdialog").count(), 0, "本人在线时房主不应收到弹框");
  assert.equal(await oldPage.getByRole("alertdialog").count(), 0, "本人在线时本人不应收到弹框");

  // 原设备离线后接回，由房主确认
  await oldPage.close();
  await newPage.waitForTimeout(1500);
  await newPage.getByRole("button", { name: "加入派对房" }).tap();
  await choice.getByRole("button", { name: /那就是我/ }).tap();
  await newPage.getByRole("status").filter({ hasText: "等待房主确认是你本人" }).waitFor();
  const dialog = hostPage.getByRole("alertdialog");
  await dialog.getByText(/想用新设备接回这个座位/).waitFor();
  const duplicate = await probe.timeout(5000).emitWithAck("party:join", { code, name: "GUEST", reclaim: true });
  assert.match(duplicate.error, /已有等待确认/);
  await dialog.getByRole("button", { name: "同意" }).tap();
  await newPage.waitForFunction(key => !!localStorage.getItem(key), key);
  const fresh = await newPage.evaluate(key => localStorage.getItem(key), key);
  assert.notEqual(fresh, oldToken);
  await hostPage.getByText(/的座位刚刚换到了另一台设备上/).waitFor();
  const old = await probe.timeout(5000).emitWithAck("party:join", { code, token: oldToken });
  assert.equal(old.ok, false);
  const current = await probe.timeout(5000).emitWithAck("party:join", { code, token: fresh });
  assert(current.ok, current.error);
  assert.equal(current.snapshot.members.length, 2);

  // 同名的新朋友：选「换个名字」
  const friend = io(base);
  try {
    const taken = await friend.timeout(5000).emitWithAck("party:join", { code, name: "Host" });
    assert.equal(taken.nameTaken, "Host");
    const joined = await friend.timeout(5000).emitWithAck("party:join", { code, name: "Host", generatedName: true });
    assert(joined.ok && !joined.pending, joined.error);
    assert.equal(joined.snapshot.members.find(member => member.id === joined.memberId)?.name, "Host2");
  } finally { friend.disconnect(); }
  console.log("PASS party reclaim: same name asks first, online seat never prompts, host approves after old device left, everyone notified, old token revoked, new friend renamed");
} finally {
  probe.disconnect();
  await browser.close();
}
