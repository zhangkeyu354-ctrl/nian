import { chromium } from "playwright";
import { io } from "socket.io-client";
import assert from "node:assert/strict";
const base = process.env.RECLAIM_TEST_URL ?? "http://127.0.0.1:3241";
const browser = await chromium.launch(), extra = io(base);
const call = (event, data) => extra.timeout(4000).emitWithAck(event, data);
const ok = reply => { assert(reply.ok, reply.error); return reply; };
try {
  const first = await browser.newContext({viewport:{width:390,height:660},hasTouch:true});
  const next = await browser.newContext({viewport:{width:390,height:660},hasTouch:true});
  const h=await first.newPage(), g=await next.newPage();
  const { code }=ok(await call("hd:create",{})), key="hd:"+code, room=base+"/?game=hd&room="+code;
  for(const [page,name] of [[h,"房主"],[g,"RJ"]]){
    await page.goto(room);
    await page.getByTestId("hd-name").fill(name);
    await page.getByTestId("hd-claim").tap();
    await page.getByTestId("hd-room-code").waitFor();
  }
  for(const count of [4,3]){
    await h.getByRole("button",{name:"减少人数"}).tap();
    await h.getByRole("heading",{name:"座位 2/"+count}).waitFor();
  }
  const {token}=ok(await call("hd:claim",{code,name:"协议席位"}));
  const extraSnap=ok(await call("hd:join",{code,token})).snapshot;
  ok(await call("hd:action",{code,token,version:extraSnap.version,seq:extraSnap.nextSeq,action:{type:"READY"}}));
  for(const p of [h,g]) await p.getByTestId("hd-ready").tap();
  await h.getByTestId("hd-start").tap();
  const old=await g.evaluate(key=>localStorage.getItem(key),key);
  await g.waitForFunction(()=>!!JSON.parse(window.render_game_to_text())?.view);
  const before=await g.evaluate(()=>JSON.parse(window.render_game_to_text()));
  await g.evaluate(key=>localStorage.removeItem(key),key); await g.reload();
  await g.getByTestId("hd-name").fill(" rj "); await g.getByTestId("hd-claim").tap();
  await h.getByRole("alertdialog").getByRole("button",{name:"同意"}).tap();
  await g.waitForFunction(({key,old})=>!!localStorage.getItem(key)&&localStorage.getItem(key)!==old,{key,old});
  await g.waitForFunction(()=>JSON.parse(window.render_game_to_text())?.mySeat!==null);
  const after=await g.evaluate(()=>JSON.parse(window.render_game_to_text()));
  assert.equal(after.mySeat,before.mySeat);
  assert.deepEqual(after.view,before.view);
  const rejected=await call("hd:join",{code,token:old});
  assert.equal(rejected.ok,false);
  assert.equal(rejected.snapshot.mySeat,null);
  console.log("PASS HD: active game, same private view and seat, old token revoked");
} finally {extra.disconnect(); await browser.close();}
