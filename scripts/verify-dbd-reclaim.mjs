import { chromium } from "playwright";
import { io } from "socket.io-client";
import assert from "node:assert/strict";
const base=process.env.RECLAIM_TEST_URL ?? "http://127.0.0.1:3242";
const browser=await chromium.launch(), extra=io(base);
const call=(event,data)=>extra.timeout(4000).emitWithAck(event,data);
const ok=r=>{assert(r.ok,r.error);return r};
try{
  const a=await browser.newContext({viewport:{width:390,height:660},hasTouch:true});
  const b=await browser.newContext({viewport:{width:390,height:660},hasTouch:true});
  const h=await a.newPage(),g=await b.newPage();
  const {code}=ok(await call("room:create",{playerCount:3}));
  const url=base+"/?room="+code,key="dbd-seat-"+code;
  for(const [p,name] of [[h,"房主"],[g,"RJ"]]){
    await p.goto(url);
    await p.getByTestId("player-name").fill(name);
    await p.getByTestId("join-room").tap();
    await p.waitForFunction(key=>!!localStorage.getItem(key),key);
  }
  const host=await h.evaluate(key=>localStorage.getItem(key),key);
  const old=await g.evaluate(key=>localStorage.getItem(key),key);
  const third=ok(await call("seat:claim",{code,name:"补位"})).token;
  const act=async(token,action)=>ok(await call("room:lobby",{code,token,action}));
  for(const [token,side] of [[host,"killer"],[old,"survivor"],[third,"survivor"]]){
    await act(token,{type:"SET_SIDE",side});
    if(side==="survivor")await act(token,{type:"SET_VOLUNTEER",volunteer:true});
  }
  await act(host,{type:"START"});
  for(const token of [host,old,third]){
    for(;;){
      const snap=ok(await call("room:join",{code,token})).snapshot;
      const slot=snap.lobby.draft?.slots.find(s=>s.playerId===snap.mySeat&&!s.pick);
      if(!slot)break;
      await act(token,{type:"PICK",slotId:slot.slotId,characterId:slot.options[0]});
    }
  }
  const before=ok(await call("room:join",{code,token:old})).snapshot;
  assert.equal(before.lobby.stage,"game");
  ok(await call("room:join",{code,token:third}));
  await g.evaluate(key=>localStorage.removeItem(key),key);await g.reload();
  await g.getByTestId("player-name").fill(" rj ");
  await g.getByTestId("join-room").tap();
  await h.getByRole("alertdialog").getByRole("button",{name:"同意"}).tap();
  await g.waitForFunction(({key,old})=>!!localStorage.getItem(key)&&localStorage.getItem(key)!==old,{key,old});
  const current=await g.evaluate(key=>localStorage.getItem(key),key);
  const after=ok(await call("room:join",{code,token:current})).snapshot;
  assert.equal(after.mySeat,before.mySeat);
  assert.deepEqual(after.view,before.view);
  const stale=ok(await call("room:join",{code,token:old}));
  assert.equal(stale.replaced,true);
  assert.equal(stale.snapshot.mySeat,null);
  const denied=await call("game:command",{code,token:old,version:after.version,command:{type:"CONTINUE",actorId:""}});
  assert.equal(denied.code,"NOT_SEATED");
  console.log("PASS DBD: active game, same seat and view, old game actions rejected");
}finally{extra.disconnect();await browser.close();}
