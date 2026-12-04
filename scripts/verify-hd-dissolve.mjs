import assert from "node:assert/strict";
import { chromium } from "playwright";
import { io } from "socket.io-client";

const base = process.env.DISSOLVE_TEST_URL ?? "http://127.0.0.1:3244";
const browser = await chromium.launch();
try {
  const owner = await browser.newContext({ viewport: { width: 390, height: 660 }, hasTouch: true });
  const guest = await browser.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true });
  const first = await owner.newPage(), second = await guest.newPage();
  await first.goto(base + "/?game=hd");
  await first.getByTestId("hd-name").fill("房主");
  await first.getByTestId("hd-create").tap();
  await first.getByTestId("hd-room-code").waitFor();
  const url = first.url();
  const code = new URL(url).searchParams.get("room");
  const key = "hd:" + code;
  await second.goto(url);
  await second.getByTestId("hd-name").fill("玩家");
  await second.getByTestId("hd-claim").tap();
  await second.getByTestId("hd-room-code").waitFor();
  assert.equal(await second.getByRole("button", { name: "解散房间" }).count(), 0);
  const token = await second.evaluate(key => localStorage.getItem(key), key);
  const socket = io(base);
  try {
    assert((await socket.timeout(4000).emitWithAck("hd:join", { code, token })).ok);
    const denied = await socket.timeout(4000).emitWithAck("hd:dissolve", { code, token });
    assert.equal(denied.ok, false);
    assert.match(denied.error, /只有房主/);
  } finally { socket.disconnect(); }
  const active = process.env.DISSOLVE_ACTIVE === "1";
  if (active) {
    for (const count of [4, 3]) {
      await first.getByRole("button", { name: "减少人数" }).tap();
      await first.getByRole("heading", { name: "座位 2/" + count }).waitFor();
    }
    await first.getByTestId("hd-add-bot").tap();
    await first.getByRole("heading", { name: "座位 3/3" }).waitFor();
    await second.getByTestId("hd-ready").tap();
    await first.getByTestId("hd-ready").tap();
    await first.getByTestId("hd-start").tap();
    await first.getByRole("button", { name: "菜单" }).tap();
  }
  first.once("dialog", dialog => dialog.dismiss());
  await first.getByRole("button", { name: "解散房间" }).tap();
  await first.getByRole("button", { name: "解散房间" }).waitFor();
  assert.equal((await fetch(base + "/api/locate?code=" + code)).status, 200);
  first.once("dialog", dialog => dialog.accept());
  await first.getByRole("button", { name: "解散房间" }).tap();
  for (const page of [first, second]) {
    await page.waitForURL(base + "/");
    assert.equal(await page.evaluate(key => localStorage.getItem(key), key), null);
  }
  assert.equal((await fetch(base + "/api/locate?code=" + code)).status, 404);
  await second.goto(url);
  await second.getByText("房间不存在", { exact: true }).waitFor();
  console.log("PASS HD dissolve: owner only, cancel preserves room, confirm ejects both players, removes stored tokens and invalidates invite");
} finally { await browser.close(); }
