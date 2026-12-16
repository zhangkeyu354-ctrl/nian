import assert from "node:assert/strict";
import {mkdirSync} from "node:fs";
import {chromium,type BrowserContext,type Page} from "playwright";
import {WebSocket} from "ws";
const local=new URL(process.env.ENTRY_TEST_URL!);
assert(local.hostname==="127.0.0.1");
const out=process.env.SCOUT_EVIDENCE!;mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.PW_CHROME,args:["--no-sandbox","--no-proxy-server"]});
const secure="https://scout-lan.test",insecure="http://scout-lan.test";
const button=(p:Page,name:string)=>p.getByRole("button",{name,exact:true});
async function context(phone=false,denied=false){
 const c=await browser.newContext({viewport:phone?{width:390,height:844}:{width:1366,height:768},isMobile:phone,hasTouch:phone,serviceWorkers:"block"});
 // Deterministic browser origin (controls whether a secure Clipboard API exists);
 // all document/assets and real Socket.IO traffic are forwarded to the local site.
 await c.route(u=>u.hostname==="scout-lan.test",async route=>{
  const u=new URL(route.request().url());
  const response=await route.fetch({url:local.origin+u.pathname+u.search});
  await route.fulfill({response});
 });
 await c.routeWebSocket(u=>u.hostname==="scout-lan.test"&&u.pathname==="/socket.io/",client=>{
  const found=new URL(client.url());
  const upstream=new WebSocket("ws://"+local.host+found.pathname+found.search);
  const pending:(string|Buffer)[]=[];
  client.onMessage(data=>{
   if(upstream.readyState===WebSocket.OPEN)upstream.send(data);
   else pending.push(data);
  });
  upstream.on("open",()=>{for(const data of pending)upstream.send(data);pending.length=0});
  upstream.on("message",(data,binary)=>client.send(binary?Buffer.from(data as Buffer):data.toString()));
  upstream.on("error",()=>client.close());
  upstream.on("close",()=>client.close());
  client.onClose(()=>upstream.close());
 });
 if(denied)await c.addInitScript(()=>Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:()=>Promise.reject(new DOMException("Denied","NotAllowedError"))}}));
 return c;
}
async function create(c:BrowserContext,origin:string,name:string){
 const p=await c.newPage();p.setDefaultTimeout(10000);await p.goto(origin+"/?game=scout");
 await p.getByLabel("你的昵称").fill(name);await button(p,"创建马戏房").click();
 return {p,code:(await p.getByTestId("scout-code").innerText()).trim()};
}
async function join(c:BrowserContext,link:string,code:string,name:string){
 const p=await c.newPage();p.setDefaultTimeout(10000);await p.goto(link);
 await p.getByLabel("入座昵称").fill(name);await button(p,"加入本桌").click();
 assert.equal(await p.getByTestId("scout-code").innerText(),code);
 await p.locator(".mc-lobby-person").getByText(name,{exact:true}).waitFor();
}
const modal=(p:Page)=>p.getByRole("dialog",{name:"手动分享邀请"});
try{
 const c=await context();await c.grantPermissions(["clipboard-read","clipboard-write"],{origin:secure});
 const h=await create(c,secure,"安全剪贴板");
 assert(await h.p.evaluate(()=>isSecureContext&&typeof navigator.clipboard?.writeText==="function"));
 await button(h.p,"复制入场链接").click();await h.p.getByRole("status").filter({hasText:"入场链接已复制"}).waitFor();
 const link=await h.p.evaluate(()=>navigator.clipboard.readText());assert.equal(link,secure+"/?game=scout&room="+h.code);
 const g=await context();await join(g,link,h.code,"安全链接来客");await g.close();await c.close();
 console.log("PASS Chromium secure origin: native clipboard write/read exact link, friend enters same local server room.");
 const now=await context(true);const x=await create(now,insecure,"无剪贴板");
 assert.equal(await x.p.evaluate(()=>isSecureContext),false);
 assert.equal(await x.p.evaluate(()=>typeof navigator.clipboard),"undefined");
 await button(x.p,"复制入场链接").tap();await modal(x.p).waitFor();
 const input=modal(x.p).getByLabel("入场链接");
 const copied=await input.inputValue();assert.equal(copied,insecure+"/?game=scout&room="+x.code);
 await modal(x.p).getByRole("button",{name:"选中文本"}).tap();
 assert.deepEqual(await input.evaluate(e=>[(e as HTMLInputElement).selectionStart,(e as HTMLInputElement).selectionEnd]),[0,copied.length]);
 await x.p.screenshot({path:out+"/缺剪贴板-390.png"});
 await modal(x.p).getByRole("button",{name:"关闭",exact:true}).tap();
 await x.p.getByRole("status").filter({hasText:"已关闭手动分享"}).waitFor();
 const j=await context(true);await join(j,copied,x.code,"无剪贴板来客");await j.close();await now.close();
 console.log("PASS Chromium insecure origin: clipboard naturally unavailable, touchscreen selects full URL, dismiss feedback, guest enters same room.");
 const denied=await context(false,true);const y=await create(denied,secure,"权限被拒");
 await button(y.p,"复制入场链接").focus();await y.p.keyboard.press("Enter");await modal(y.p).waitFor();
 assert.equal(await modal(y.p).getByLabel("入场链接").inputValue(),secure+"/?game=scout&room="+y.code);
 await modal(y.p).getByRole("button",{name:"选中文本"}).focus();await y.p.keyboard.press("Enter");
 assert.equal(await modal(y.p).getByLabel("入场链接").evaluate(e=>(e as HTMLInputElement).selectionStart),0);
 await y.p.screenshot({path:out+"/拒绝剪贴板-1366.png"});
 await y.p.keyboard.press("Escape");await modal(y.p).waitFor({state:"hidden"});
 assert(await button(y.p,"复制入场链接").evaluate(e=>e===document.activeElement));await denied.close();
 console.log("PASS permission rejection: keyboard selection and Escape; original trigger gets focus.");
 const loop=await context();const z=await create(loop,local.origin,"本机勿分享");
 await button(z.p,"复制入场链接").click();await modal(z.p).waitFor();
 assert.equal(await modal(z.p).getByLabel("房号",{exact:true}).inputValue(),z.code);
 assert.match(await modal(z.p).innerText(),/只在本机可用/);assert.equal(await modal(z.p).getByLabel("入场链接").count(),0);
 await loop.close();
 console.log("PASS loopback: room code and explicit network warning, no localhost invitation.");
}finally{await browser.close()}
