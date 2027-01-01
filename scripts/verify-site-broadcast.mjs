/** Start a private, loopback-only server on a random port. Never use live players or a real key. Build the web app first. */
import { strict as assert } from "node:assert";
import { tmpdir } from "node:os";
import { mkdtemp, rm, realpath } from "node:fs/promises";
import { join, dirname, basename } from "node:path";
import { createServer } from "node:net";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { chromium } from "playwright";
import { io } from "socket.io-client";

const dir = await mkdtemp(join(tmpdir(), "site-broadcast-"));
const portFinder = createServer();
await new Promise(r=>portFinder.listen(0, "127.0.0.1", r));
const port=portFinder.address().port; await new Promise(r=>portFinder.close(r));
const base="http://127.0.0.1:"+port, key=randomUUID();
const proc=spawn(process.execPath, ["--import","tsx","apps/server/src/main.ts"], {windowsHide:true,
 env:{...process.env,HOST:"127.0.0.1",PORT:String(port),STATUS_KEY:key,DBD_DATA_DIR:join(dir,"rooms"),ASSET_CDN_BASE:"off"},stdio:["ignore","pipe","pipe"]});
let diagnostic=""; proc.stdout.on("data",s=>diagnostic=(diagnostic+s.toString()).slice(-3000)); proc.stderr.on("data",s=>diagnostic=(diagnostic+s.toString()).slice(-3000));
let browser, peer;
const api=(body,admin=true)=>fetch(base+"/api/admin/broadcast",{method:"POST",headers:{"content-type":"application/json",...(admin?{authorization:"Bearer "+key}:{})},body:JSON.stringify(body)});
try {
 let ready=false;
 for(let i=0; i<240; i++){ try{if((await fetch(base+"/api/health?lite=1")).ok){ready=true;break}}catch{} if(proc.exitCode!==null)break;await sleep(500);}
 assert.ok(ready, "local server did not start: "+diagnostic);
 assert.equal((await api({text:"拒绝"},false)).status,403);
 assert.equal((await api({clear:true},false)).status,403);
 assert.equal((await api({text:"  "})).status,400);
 assert.equal((await api({text:"字".repeat(201)})).status,400);
 assert.equal((await api({text:"字".repeat(2000)})).status,413);
 const legacy=await fetch(base+"/api/admin/broadcast?key="+key,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({text:"即将更新",minutes:10})});
 assert.equal((await legacy.json()).broadcast.kind,"maintenance"); await api({clear:true});
 console.log("PASS permissions, validation, size limit, original maintenance API");
 browser=await chromium.launch({headless:true,args:["--renderer-process-limit=3"],...(process.env.BROWSER_EXE?{executablePath:process.env.BROWSER_EXE}: {})});
 const guest=await browser.newContext();
 const admin=await browser.newPage({viewport:{width:390,height:844}}), player=await guest.newPage();
 guest.setDefaultTimeout(90000); admin.setDefaultTimeout(90000);
 await admin.goto(base+"/?view=status",{waitUntil:"commit"});
 await admin.getByPlaceholder("管理密钥").fill(key); await admin.getByRole("button",{name:"进入",exact:true}).click();
 const panel=admin.getByTestId("broadcast-card");
 await player.goto(base+"/?game=dd",{waitUntil:"commit"});
 await panel.getByRole("button",{name:"5 分钟",exact:true}).click();
 assert.ok((await panel.getByLabel("维护提醒内容").inputValue()).includes("5 分钟"));
 await panel.getByRole("button",{name:"自定义消息"}).click();
 assert.ok(await panel.getByTestId("broadcast-send").isDisabled()); await panel.getByLabel("标题（选填）").fill("今日上新");
 const text="新游戏上线啦！\nA < B & C";
 await panel.getByLabel("想对玩家说什么？").fill(text);
 await panel.getByTestId("broadcast-send").click();
 const banner=player.getByTestId("broadcast-banner");
 await banner.getByText(/今日上新/).waitFor(); assert.ok((await banner.innerText()).includes("A < B & C")); assert.equal(await banner.locator(".update-banner-count").count(),0);
 console.log("PASS mobile admin login → title/body preview/send → game-page message, literal text, no countdown");
 const late=await guest.newPage(); await late.goto(base+"/",{waitUntil:"commit"}); await late.getByTestId("broadcast-banner").waitFor();
 console.log("PASS late lobby arrival");
 const standalone=await guest.newPage(); await standalone.goto(base+"/camel.html",{waitUntil:"commit"}); await standalone.getByTestId("standalone-broadcast").waitFor();
 console.log("PASS standalone Camel Up");
 const direct=await guest.newPage(); await direct.goto(base+"/deep-sea.html",{waitUntil:"commit"}); await direct.getByTestId("standalone-broadcast").waitFor();
 console.log("PASS standalone Deep Sea"); await direct.close();
 const clever=await guest.newPage(); await clever.goto(base+"/clever/table.html?create=1",{waitUntil:"commit"});
 const cleverBroadcast=clever.getByTestId("standalone-broadcast"); await cleverBroadcast.waitFor({timeout:90000}); await clever.close();
 await banner.getByRole("button",{name:"收起"}).click(); await banner.waitFor({state:"hidden"});
 await panel.getByRole("button",{name:"维护提醒",exact:true}).click();
 await panel.getByTestId("broadcast-send").click(); await banner.locator(".update-banner-count").waitFor();
 console.log("PASS late arrival, independent game pages, replacement after dismissal and maintenance countdown");
 peer=io(base+"/site",{reconnection:false,autoConnect:false});
 const observe=()=>new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error("timed out waiting for broadcast")),5000);peer.once("broadcast",b=>{clearTimeout(t);resolve(b)})});
 const current=observe();peer.connect(); assert.equal((await current).kind,"maintenance"); peer.disconnect();
 await panel.getByRole("button",{name:"撤回当前广播"}).click(); await banner.waitFor({state:"hidden"});await late.getByTestId("broadcast-banner").waitFor({state:"hidden"});await standalone.getByTestId("standalone-broadcast").waitFor({state:"hidden"});
 const withdrawn=observe();peer.connect();assert.equal(await withdrawn,null);
 console.log("PASS withdrawal on multiple routes and previously disconnected player");
} finally {
 peer?.close(); if(browser) await browser.close();
 if(proc.exitCode===null){const ended=new Promise(r=>proc.once("exit",r));proc.kill();await Promise.race([ended,sleep(2000)]);}
 const resolved = await realpath(dir);
 if (dirname(resolved) === await realpath(tmpdir()) && /^site-broadcast-[A-Za-z0-9]+$/.test(basename(resolved)))
   await rm(resolved,{recursive:true,force:true,maxRetries:3}).catch(()=>{});
}
