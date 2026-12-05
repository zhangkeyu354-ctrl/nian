import assert from "node:assert/strict";
import { chromium } from "playwright";
import { io } from "socket.io-client";

const base = process.env.RECLAIM_TEST_URL ?? "http://127.0.0.1:3250";
const browser = await chromium.launch();
const probe = io(base);
try {
  const original = await browser.newContext({ viewport: { width: 390, height: 660 }, hasTouch: true });
  const replacement = await browser.newContext({ viewport: { width: 390, height: 660 }, hasTouch: true });
  await original.addInitScript(() => { if (!localStorage.getItem("party-name")) localStorage.setItem("party-name", "Host"); });
  await replacement.addInitScript(() => { if (!localStorage.getItem("party-name")) localStorage.setItem("party-name", " host "); });
  const oldPage = await original.newPage();
  const newPage = await replacement.newPage();
  await oldPage.goto(`${base}/?party=NEW`);
  await oldPage.waitForURL(url => url.searchParams.get("party") !== "NEW");
  const roomUrl = oldPage.url();
  const code = new URL(roomUrl).searchParams.get("party");
  const key = `party:${code}`;
  const oldToken = await oldPage.evaluate(key => localStorage.getItem(key), key);
  await newPage.goto(roomUrl);
  await newPage.getByRole("status").filter({ hasText: "等待房主或其他玩家上线确认" }).waitFor();
  const dialog = oldPage.getByRole("alertdialog");
  await dialog.getByText("有人用新设备认领你的座位，是你本人吗？").waitFor();
  const duplicate = await probe.timeout(5000).emitWithAck("party:join", { code, name: "HOST" });
  assert.match(duplicate.error, /已有等待确认/);
  await dialog.getByRole("button", { name: "拒绝" }).tap();
  await newPage.getByRole("alert").filter({ hasText: "房主未同意" }).waitFor();
  await newPage.getByRole("button", { name: "加入派对房" }).tap();
  await dialog.getByRole("button", { name: "同意" }).tap();
  await newPage.waitForFunction(key => !!localStorage.getItem(key), key);
  const fresh = await newPage.evaluate(key => localStorage.getItem(key), key);
  assert.notEqual(fresh, oldToken);
  await oldPage.getByRole("alert").filter({ hasText: "座位已在其他设备登录" }).waitFor();
  const old = await probe.timeout(5000).emitWithAck("party:join", { code, token: oldToken });
  assert.equal(old.ok, false);
  const current = await probe.timeout(5000).emitWithAck("party:join", { code, token: fresh });
  assert(current.ok, current.error);
  assert.equal(current.snapshot.members.length, 1);
  assert.equal(current.memberId, current.snapshot.hostId);
  const guest = io(base);
  try {
    const joined = await guest.timeout(5000).emitWithAck("party:join", { code, name: "Host", generatedName: true });
    assert(joined.ok && !joined.pending, joined.error);
    assert.equal(joined.snapshot.members.find(member => member.id === joined.memberId)?.name, "Host2");
  } finally { guest.disconnect(); }
  console.log("PASS party lobby reclaim: original device, reject, retry, duplicate blocked, same host seat, old token revoked, generated nickname collision handled");
} finally {
  probe.disconnect();
  await browser.close();
}
