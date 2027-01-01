// Three independent browsers through the actual create/join entry. Only the shuffled
// starting hands are fixed in a disposable LOCAL saved room; actions use the real UI.
import assert from "node:assert/strict";
import {spawn, type ChildProcess} from "node:child_process";
import {once} from "node:events";
import {mkdtempSync, readdirSync, readFileSync, writeFileSync, mkdirSync, openSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {chromium} from "playwright";
import {CARDS} from "../packages/muffin-time/src/cards.ts";
import {setup} from "../packages/muffin-time/src/engine.ts";
const dir=mkdtempSync(join(tmpdir(),"mt6094-")), out=process.env.MT_OUT??dir, port=process.env.MT_PORT??"7649", base="http://127.0.0.1:"+port, saves=join(dir,"mt"), log=openSync(join(dir,"server.log"),"a");
mkdirSync(out,{recursive:true});
const id=(key:string)=>CARDS.findIndex(x=>x.id===key), wait=(ms:number)=>new Promise(r=>setTimeout(r,ms));
let server:ChildProcess|undefined; const start=async()=>{server=spawn(process.execPath,["--import","tsx","apps/server/src/main.ts"],{env:{...process.env,PORT:port,HOST:"127.0.0.1",MT_PACE:"3",MT_DATA_DIR:saves,DBD_DATA_DIR:join(dir,"data"),WT_DISABLE:"1"},stdio:["ignore",log,log]}); for(let i=0;i<150;i++){if(server.exitCode!==null)throw Error("server: "+dir);if(await fetch(base+"/api/health").then(r=>r.ok,()=>false))return; await wait(200)}throw Error("server not ready");};
const stop=async()=>{if(!server||server.exitCode!==null)return;const end=once(server,"exit");server.kill();await end;};
const browser=await chromium.launch({executablePath:process.env.PW_CHROME||undefined});
try {
 await start(); const pages=await Promise.all([{width:1280,height:820},{width:390,height:844},{width:360,height:640}].map(async(viewport,i)=>(await browser.newContext({viewport,hasTouch:i>0})).newPage()));
 const [a,b,c]=pages;const names=["桃子","小熊","小林"];const errors:string[]=[];for(const page of pages)page.on("pageerror",e=>errors.push(e.message));
 await a.goto(base+"/?game=mt"); await a.getByLabel("昵称").fill(names[0]);await a.getByRole("button",{name:"开一桌"}).click();const room=(await a.getByTestId("mt-code").textContent())!.trim();
 for(const [i,page] of [b,c].entries()){await page.goto(base+"/?game=mt");await page.getByLabel("昵称").fill(names[i+1]);await page.getByLabel("朋友的房号").fill(room);await page.getByRole("button",{name:"进朋友的桌"}).click();await page.getByTestId("mt-code").waitFor();}
 await a.getByTestId("mt-start").click(); for(const page of pages)await page.locator(".mt-hand button").first().waitFor();await stop();
 const file=join(saves,readdirSync(saves).find(f=>f.endsWith(".json"))!), stored=JSON.parse(readFileSync(file,"utf8"));
 const s=setup(3,{packs:["BASE"],live:false},n=>n-1,0,0); const keys=[["BASE-033","BASE-048","BASE-029"],["BASE-013","BASE-008","BASE-004"],["BASE-060","BASE-012","BASE-045"]];
 s.hands=keys.map(row=>row.map(id));s.deck=CARDS.map((_,i)=>i).filter(i=>CARDS[i].pack==="BASE"&&!s.hands.flat().includes(i));stored.state=s;writeFileSync(file,JSON.stringify(stored));
 await start(); await Promise.all(pages.map(async p=>{await p.reload();await p.locator(".mt-hand button").first().waitFor();}));
 await a.getByTestId("mt-c"+id("BASE-033")).click();await a.locator(".mt-dock .mt-people button").filter({hasText:"小熊"}).click();await a.getByTestId("mt-play").click();
 await b.getByRole("dialog",{name:"要反击吗"}).waitFor();assert.match(await b.locator(".mt-play-context").innerText(),/桃子[\s\S]*指定：你/);assert.match(await b.locator(".mt-answer").innerText(),/桃子抽走你/);
 await b.screenshot({path:join(out,"01-target-mobile.png")});
 await b.reload();await b.getByRole("dialog",{name:"要反击吗"}).waitFor();assert.match(await b.locator(".mt-play-context").innerText(),/指定：你/);
 await b.getByTestId("mt-counter").click();await c.getByRole("dialog",{name:"要反击吗"}).waitFor();assert.match(await c.locator(".mt-play-context").innerText(),/小熊[\s\S]*正在回应桃子[\s\S]*指定：小熊/);
 await c.screenshot({path:join(out,"02-counter-chain-small.png")});await c.getByTestId("mt-pass").click();
 await a.getByRole("button",{name:"记录",exact:true}).click();await a.locator(".mt-log-inspect").filter({hasText:CARDS[id("BASE-033")].name}).click();await a.getByRole("dialog",{name:CARDS[id("BASE-033")].name}).waitFor();assert.equal(await a.locator(".mt-sheet .mt-what").innerText(),CARDS[id("BASE-033")].text);
 await a.screenshot({path:join(out,"03-desktop-read.png")});await a.getByRole("button",{name:"回到出牌记录"}).click();await a.getByRole("dialog",{name:"刚才发生了什么"}).getByRole("button",{name:"关闭"}).click();
 await c.locator(".mt-now .mt-inspect").tap();await c.locator(".mt-sheet .mt-what").waitFor();assert.ok((await c.locator(".mt-sheet .mt-what").innerText()).length>0);assert.deepEqual(errors,[]);
 console.log("PASS: 3 actual seats. Desktop 1280×820 + touch 390×844 and 360×640. Room created, joined, targeted action, readable counter/chain, reconnect, read history and centre card; no runtime errors. Evidence:",out);
} finally {await browser.close();await stop();}
