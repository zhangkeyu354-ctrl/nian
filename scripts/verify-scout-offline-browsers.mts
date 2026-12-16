import assert from "node:assert/strict";
import {spawn,type ChildProcess} from "node:child_process";
import {once} from "node:events";
import { createServer } from "node:net";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {chromium,type Page} from "playwright";

const root=mkdtempSync(join(tmpdir(),"scout-90-real-"));
const probe=createServer();
await new Promise<void>(resolve=>probe.listen(0,"127.0.0.1",resolve));
const port=(probe.address() as {port:number}).port;
await new Promise<void>(resolve=>probe.close(()=>resolve()));
const base="http://127.0.0.1:"+port;
let server:ChildProcess|undefined;
const start=async()=>{
 server=spawn(process.execPath,["--import","tsx","--import","./scripts/di-test-host.mjs","apps/server/src/main.ts"],{
  env:{...process.env,HOST:"127.0.0.1",PORT:String(port),DBD_DATA_DIR:join(root,"rooms"),SCOUT_DATA_DIR:join(root,"scout"),PARTY_DATA_DIR:join(root,"party")},
  stdio:["ignore","inherit","inherit"],
 });
 for(let i=0;i<80;i++){
  try{if((await fetch(base+"/api/health")).ok)return}catch{}
  if(server.exitCode!==null)throw Error("Local server exited");
  await new Promise(r=>setTimeout(r,250));
 }
 throw Error("Local server failed to start");
};
const shutdown=async()=>{
 if(!server||server.exitCode!==null||server.signalCode!==null)return;
 const exit=once(server,"exit");server.kill("SIGKILL");await exit;
};
const b=await chromium.launch({executablePath:process.env.PW_CHROME,args:["--no-sandbox"]});
const btn=(p:Page,n:string)=>p.getByRole("button",{name:n,exact:true});
const cards=(p:Page, selector:string)=>p.locator(selector).evaluateAll(els=>els.map(el=>[el.getAttribute("data-id"),el.getAttribute("data-up"),el.getAttribute("data-down")]));
try{
 await start();
 const ctx=await Promise.all([0,1].map(()=>b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:"reduce"})));
 const [h,g]=await Promise.all(ctx.map(c=>c.newPage()));
 await h!.goto(base+"/?game=scout");await h!.getByLabel("你的昵称").fill("断线验证甲");await btn(h!,"创建马戏房").tap();
 const code=await h!.getByTestId("scout-code").innerText(), url=base+"/?game=scout&room="+code;
 await g!.goto(url);await g!.getByLabel("入座昵称").fill("断线验证乙");await btn(g!,"加入本桌").tap();
 await btn(g!,"我准备好了").tap();await btn(h!,"开始演出").tap();
 await Promise.all([h!,g!].map(p=>btn(p,"锁定方向").tap()));
 await Promise.all([h!,g!].map(p=>p.locator('.mc-layout[data-phase="play"]').waitFor()));
 const i=await h!.getByText("轮到你",{exact:true}).isVisible()?0:1;
 const active=[h!,g!][i]!, watcher=[h!,g!][i===0?1:0]!;
 const before=await cards(active,".mc-hand-card");
 const started=Date.now();await active.close();
 const clock=watcher.locator(".mc-offline-clock");
 await clock.waitFor();
 assert.match(await clock.innerText(),/断线/);
 const left=await clock.innerText();
 await watcher.locator(".mc-event").filter({hasText:"断线代行动"}).waitFor({timeout:103000});
 const elapsed=Date.now()-started;
 assert(elapsed>=89_500&&elapsed<=104000,String(elapsed));
 const after=await ctx[i]!.newPage();await after.goto(url);await after.getByTestId("scout-hand").waitFor();
 const newHand=await cards(after,".mc-hand-card"),stage=await cards(after,".mc-stage-card");
 assert.equal(newHand.length,before.length-1);
 assert.equal(stage.length,1);
 assert.deepEqual(newHand,before.filter(card=>card[0]!==stage[0]![0]));
 await shutdown();await watcher.getByText("正在恢复连接",{exact:true}).waitFor({timeout:14000});
 await start();await Promise.all([watcher.reload(),after.reload()]);
 await Promise.all([watcher,after].map(p=>p.getByTestId("scout-hand").waitFor()));
 assert.deepEqual(await cards(after,".mc-hand-card"),newHand);
 assert.deepEqual(await cards(watcher,".mc-stage-card"),stage);
 assert.equal(new URL(after.url()).searchParams.get("room"),code);
 console.log(JSON.stringify({disconnectWaitMs:elapsed,startLabel:left,onlyOneCardAutoPlayed:true,cameBackToPrivateHand:true,serverRestarted:true,stagePreserved:true,sameRoomCode:true}));
}finally{await b.close();await shutdown();rmSync(root,{recursive:true,force:true})}
