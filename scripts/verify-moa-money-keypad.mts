// Local production-build browser regression; no real players or production connections.
import { chromium, type Page } from "playwright";
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createServer } from "node:net";
import { once } from "node:events";
import assert from "node:assert/strict";
import { MoaRooms } from "../apps/server/src/moa-rooms.ts";
import { CARDS } from "../packages/modern-art/src/data.ts";
import { apply, advance } from "../packages/modern-art/src/engine.ts";

const dir = mkdtempSync(join(tmpdir(),"moa-keypad-")), data = join(dir,"moa"), out = process.env.MOA_OUT || "/tmp/moa-keypad-shots";
mkdirSync(out,{recursive:true});
const store = new MoaRooms(data);
type Kind = "open" | "once" | "fixed" | "sealed";
function fixture(kind: Kind, opts: {race?: boolean; timeout?: boolean}={}) {
  const r = store.create(), seats = ["卖家","画友一","画友二"].map(n=>r.claim(n));
  for(const s of seats) r.connections.set(s.playerId,1);
  r.command(seats[0].playerId,{type:"SETTINGS",settings:{first:"host",pace:opts.timeout?"fast":"slow"}},false);
  r.command(seats[0].playerId,{type:"START"},false);
  const s = r.file.state!, card=CARDS.find(c=>c.a===0&&c.t===kind)!.id;
  const spare=CARDS.filter(c=>c.a===4&&c.t==="open").map(c=>c.id);
  s.hands=[[card,spare[0]], [spare[1]], [spare[2]]]; s.turn=0; s.ask=0; s.step="play";
  apply(s,0,{type:"PLAY",card}); advance(s,()=>0);
  if(kind==="once") apply(s,1,{type:"BID",n:12});
  r.save();
  return {kind,opts,code:r.code,seats,actor:kind==="fixed"?0:kind==="once"?2:1};
}
const cases=[{f:fixture("open"),w:390,h:844},{f:fixture("once"),w:360,h:640},{f:fixture("fixed"),w:844,h:390},{f:fixture("sealed"),w:1280,h:720},{f:fixture("open",{race:true}),w:390,h:844},{f:fixture("open",{timeout:true}),w:360,h:640}];
const listener=createServer(); listener.listen(0,"127.0.0.1"); await once(listener,"listening"); const port=(listener.address() as {port:number}).port; listener.close(); await once(listener,"close"); const base="http://127.0.0.1:"+port;
const child=spawn(process.execPath,["--import","tsx","apps/server/src/main.ts"],{env:{...process.env,HOST:"127.0.0.1",PORT:String(port),WT_DISABLE:"1",MOA_DATA_DIR:data,DBD_DATA_DIR:join(dir,"dbd"),PARTY_DATA_DIR:join(dir,"party")},stdio:["ignore","ignore","inherit"]});
const browser=await chromium.launch({...(process.env.PW_CHROME?{executablePath:process.env.PW_CHROME}:{}),args:["--no-sandbox"]});
const errors:string[]=[];
try {
  let up=false;for(let i=0;i<180;i++){try{if((await fetch(base+"/api/health")).ok){up=true;break}}catch{} await new Promise(r=>setTimeout(r,250))}assert(up);
  async function run({f,w,h}:typeof cases[number]){
    const label=f.kind+(f.opts.race?"-race":f.opts.timeout?"-timeout":"");
    const context=await browser.newContext({viewport:{width:w,height:h},isMobile:w<1000,hasTouch:w<1000});
    const peerContext=await browser.newContext({viewport:{width:1280,height:720}});
    try{
      const open=async(c:typeof context,seat:number)=>{
        await c.addInitScript(({code,token})=>localStorage.setItem("moa-seat-"+code,token),{code:f.code,token:f.seats[seat].token});
        const p=await c.newPage();p.on("pageerror",e=>errors.push(label+" "+e.message));p.setDefaultTimeout(10000);await p.goto(base+"/?game=moa&room="+f.code);return p;
      };
      const p=await open(context,f.actor), peer=await open(peerContext,f.actor===2?1:2);
      const read=()=>JSON.parse(readFileSync(join(data,f.code+".json"),"utf8")).state;
      const trigger=p.getByTestId("moa-money-edit"), go=p.getByTestId("moa-go");
      const dialog=p.getByRole("dialog",{name:"输入金额"}); const confirm=dialog.getByRole("button",{name:"确定金额"}), output=dialog.locator("output");
      const digit=async(n:string)=>dialog.getByRole("button",{name:"数字 "+n,exact:true}).click();
      await trigger.waitFor(); const before=read();
      if(f.kind==="open"&&!f.opts.timeout) await p.getByRole("button",{name:"加20万",exact:true}).click();
      if(f.kind==="open"&&!f.opts.timeout) assert.match(await trigger.innerText(),/21/);
      await trigger.click(); await dialog.waitFor(); assert(await go.isDisabled());
      const box=await dialog.boundingBox(); assert(box&&box.x>=0&&box.y>=0&&box.x+box.width<=w+1&&box.y+box.height<=h+1,JSON.stringify(box));
      await p.screenshot({path:join(out,label+".png")});
      if(f.opts.timeout){await dialog.waitFor({state:"hidden",timeout:45000});assert(!await dialog.count());assert.notEqual(read().step,"bid");console.log("PASS",label,"deadline closes keypad");return}
      if(f.kind==="once") {await digit("1");assert(await confirm.isDisabled());await digit("8");assert.equal(await output.innerText(),"18");}
      else if(f.kind==="fixed"){await digit("9");await digit("9");await digit("9");assert(await confirm.isDisabled());await dialog.getByRole("button",{name:"清空金额"}).click(); await digit("4"); await digit("2");}
      else if(f.kind==="sealed"){await p.keyboard.press("9");await p.keyboard.press("Backspace");assert(await confirm.isDisabled());await p.keyboard.press("0");assert.equal(await output.innerText(),"0");}
      else {await digit("7");assert.equal(await output.innerText(),"7");}
      assert.deepEqual(read().lot,before.lot,"editing must not send PRICE/BID");
      if(f.opts.race){
        await peer.getByTestId("moa-money-edit").waitFor();await peer.getByRole("button",{name:"加20万",exact:true}).click();await peer.getByTestId("moa-go").click();
        await p.waitForFunction(()=>document.querySelector(".moa-money-range")?.textContent?.includes("22–"));
        assert(await confirm.isDisabled(),"old draft must not submit after peer bid");
        await dialog.getByRole("button",{name:"最低价 22"}).click();
      }else{assert(await confirm.isEnabled());await confirm.click();}
      await dialog.waitFor({state:"hidden"});assert(await go.isEnabled());assert.equal(read().lot.bid,f.opts.race?21:before.lot.bid,"confirming draft must not submit");
      const expected=f.opts.race?22:f.kind==="once"?18:f.kind==="fixed"?42:f.kind==="sealed"?0:7;
      assert.match(await trigger.innerText(),new RegExp(String(expected)));
      await go.click();
      for(let i=0;i<50;i++){const s=read(); if(f.kind==="sealed"?s.lot?.bids?.[f.actor]===expected:s.lot?.bid===expected)break;await new Promise(r=>setTimeout(r,100))}
      const s=read();assert.equal(f.kind==="sealed"?s.lot.bids[f.actor]:s.lot.bid,expected);
      if(f.kind==="sealed"){const visible=await peer.locator(".moa-act").innerText();assert(!visible.includes("你写的价"),"peer should not see own sealed price");}
      console.log("PASS",label,w+"x"+h,"exact keypad amount",expected);
    } finally {await context.close();await peerContext.close();}
  }
  const results=await Promise.allSettled(cases.map(run));
  for(const [i,r] of results.entries()) if(r.status==="rejected") errors.push(cases[i].f.kind+" "+String(r.reason?.stack??r.reason));
  assert.deepEqual(errors,[]);
} finally {await browser.close();if(child.exitCode===null){child.kill("SIGTERM");await once(child,"exit").catch(()=>{})}rmSync(dir,{recursive:true,force:true});}
