// A browser may render the form before Socket.IO receives its first connection packet.
// Relay the real local WebSocket once released; no server messages or positions injected.
import assert from "node:assert/strict";
import {mkdirSync,writeFileSync} from "node:fs";
import {resolve,join} from "node:path";
import {chromium} from "playwright";
const base=new URL(process.env.ENTRY_TEST_URL??"http://127.0.0.1:3400");
assert(["127.0.0.1","localhost","[::1]"].includes(base.hostname),"只在本机开房");
const dir=resolve(process.env.CA_COLD_DIR??".ca-qa-local/冷启动");mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.PW_CHROME,args:["--no-sandbox","--no-zygote","--disable-dev-shm-usage"]});
const entries=[],releaseAll=[];
async function person(name,room){
 const ctx=await browser.newContext({viewport:{width:360,height:640},locale:"zh-CN"});
 await ctx.addInitScript(n=>{localStorage.setItem("zl:nickname",n);localStorage.setItem("ca:sound","off")},name);
 let release=()=>{},held=0;const wait=new Promise(r=>{release=r});releaseAll.push(release);
 await ctx.routeWebSocket(url=>url.pathname==="/socket.io/",async route=>{held++;await wait;route.connectToServer()});
 const p=await ctx.newPage();p.setDefaultTimeout(12000);await p.goto(base.origin+"/?game=ca",{waitUntil:"domcontentloaded"});await p.locator(".ca-journey").waitFor();
 const create=p.getByRole("button",{name:"创建房间",exact:true}),enter=p.getByRole("button",{name:"加入房间",exact:true});
 await p.getByLabel("已有房间号").fill(room??"ABCD");
 assert.equal(await create.isEnabled(),false);assert.equal(await enter.isEnabled(),false);assert.match(await p.locator("#ca-entry-connection").innerText(),/正在连接/);
 for(let i=0;i<50&&held===0;i++)await p.waitForTimeout(20);assert(held>0);
 // A keyboard submit must not open or duplicate a room while its connection is unavailable.
 await p.getByLabel("怎么称呼你").press("Enter");await p.waitForTimeout(80);assert.equal(await p.locator(".ca-journey").count(),1);
 release();const target=room?enter:create;await target.click();await p.locator(".ca-camp").waitFor();
 assert.equal(await p.locator(".ca-toast").count(),0);entries.push({seat:room?"加入者":"房主",held,disabledBefore:true,enabledAndSeatedAfter:true});return p;
}
try{const hp=await person("山地来客",null),code=new URL(hp.url()).searchParams.get("room");assert(code);const gp=await person("河谷来客",code);
 for(const p of [hp,gp]){await p.waitForFunction(()=>document.querySelectorAll(".ca-seats > div").length===2);
  const list=await p.locator(".ca-seats").innerText();assert(list.includes("山地来客")&&list.includes("河谷来客"))}
 entries.push({sameRoom:true,seats:2,duplicates:0});console.log("普通房冷启动：两端握手前均有说明且按钮不可按，连好后创建／加入成功，各自只有一个原座。");
}finally{for(const fn of releaseAll)fn();writeFileSync(join(dir,"握手前后.json"),JSON.stringify(entries,null,2));await browser.close()}
