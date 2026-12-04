import { chromium } from "playwright";
import { io } from "socket.io-client";
import assert from "node:assert/strict";
const base = process.env.RECLAIM_TEST_URL ?? "http://127.0.0.1:3240";
const browser = await chromium.launch();
const socket = io(base);
const call = (event, data) => socket.timeout(4000).emitWithAck(event, data);
const ok = reply => { assert(reply.ok, reply.error); return reply; };
try {
  const hostContext = await browser.newContext({ viewport: { width: 390, height: 660 }, hasTouch: true });
  const guestContext = await browser.newContext({ viewport: { width: 390, height: 660 }, hasTouch: true });
  const { code } = ok(await call("cn:create", {}));
  const room = base + "/?game=cn&room=" + code, key = "cn-seat-" + code;
  const h = await hostContext.newPage(), g = await guestContext.newPage();
  for (const [page,name] of [[h,"房主"],[g,"RJ"]]) {
    await page.goto(room);
    await page.getByTestId("cn-name").fill(name);
    await page.getByTestId("cn-claim").tap();
    await page.waitForFunction(key => !!localStorage.getItem(key), key);
  }
  for (const name of ["补位甲", "补位乙"]) ok(await call("cn:claim", { code, name }));
  const hostToken = await h.evaluate(key => localStorage.getItem(key), key);
  const old = await g.evaluate(key => localStorage.getItem(key), key);
  for (const action of [{ type: "SET_MODE", mode: "random" }, {type:"SHUFFLE"}, {type:"START"}])
    ok(await call("cn:lobby",{ code,token:hostToken,action }));
  const before = ok(await call("cn:join",{ code,token:old })).snapshot;
  await call("cn:join",{code});
  await g.evaluate(key => localStorage.removeItem(key), key);
  await g.reload();
  await g.getByText("换设备接回原座位").tap();
  await g.getByTestId("cn-name").fill(" rj ");
  await g.getByTestId("cn-claim").tap();
  await h.getByRole("alertdialog").getByRole("button",{name:"同意"}).tap();
  await g.waitForFunction(({key,old}) => !!localStorage.getItem(key) && localStorage.getItem(key) !== old,{key,old});
  const current = await g.evaluate(key => localStorage.getItem(key),key);
  const after = ok(await call("cn:join",{code,token:current})).snapshot;
  assert.equal(after.mySeat,before.mySeat);
  assert.deepEqual(after.view,before.view);
  const rejected = ok(await call("cn:join",{code,token:old}));
  assert.equal(rejected.replaced,true);
  assert.equal(rejected.snapshot.mySeat,null);
  console.log("PASS CN: active game, normalized nickname, unchanged seat & private view, revoked old token");
} finally {socket.disconnect(); await browser.close();}
