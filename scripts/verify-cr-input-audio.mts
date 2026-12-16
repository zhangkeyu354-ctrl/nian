import { chromium } from "playwright";
import assert from "node:assert/strict";
const base=process.env.CR_TEST_URL??"http://127.0.0.1:3400";
if(!["localhost","127.0.0.1","[::1]"].includes(new URL(base).hostname))throw Error("仅限本地服务的 UI 测试");
const b=await chromium.launch({executablePath:process.env.CHROMIUM??process.env.PW_CHROME,args:["--no-sandbox"]});
const mk=async()=>{
 const ctx=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:"reduce"});
 await ctx.addInitScript(()=>{
  const win=window as Window&{__coffeeOscs?:number};
  win.__coffeeOscs=0;
  const start=OscillatorNode.prototype.start;
  OscillatorNode.prototype.start=function(...args){win.__coffeeOscs!++;return start.apply(this,args);};
 });
 return ctx.newPage();
};
const a=await mk(),g=await mk();
const errors:string[]=[];
for(const p of [a,g])p.on("pageerror",e=>errors.push(e.message));
const sounds=()=>a.evaluate(()=>Number((window as Window&{__coffeeOscs?:number}).__coffeeOscs));
const button=(text:string)=>a.getByRole("button",{name:text,exact:true});
const phase=(p:typeof a,s:string)=>p.locator('[data-cr-stage="'+s+'"]').waitFor();
let delayAction=false,delayed=0;
await a.routeWebSocket(/socket\.io\//,client=>{
 const server=client.connectToServer();
 client.onMessage(msg=>{
   if(delayAction&&typeof msg==="string"&&msg.includes('"cr:act"')&&msg.includes('"ROUTE"')){delayed++;setTimeout(()=>server.send(msg),800);}
   else server.send(msg);
 });
});
try{
 await a.goto(base+"/?game=cr");await button("创建普通房").click();await a.waitForURL(/room=/);
 await g.goto(a.url());
 for(const [p,name] of [[a,"测试店长"],[g,"测试店员"]] as const){
   await p.getByLabel("昵称",{exact:true}).fill(name);await p.getByRole("button",{name:"加入房间",exact:true}).click();
 }
 await button("音效开").click();assert.equal(await button("音效关").getAttribute("aria-pressed"),"true");
 const mutedCount=await sounds();
 await a.getByRole("checkbox",{name:/公平起手/}).click();await a.waitForFunction(()=>document.querySelector<HTMLInputElement>(".cr-lobby input[type=checkbox]")?.checked);await button("开门营业").click();
 for(const [p,id] of [[g,15],[a,4],[g,12],[a,1]] as const){
   await phase(p,"place");await p.locator(".cr-cell").nth(id).click();
 }
 await phase(a,"route");
 assert.equal(await sounds(),mutedCount,"muted placement and opening do not start audio oscillators");
 await button("音效关").click();await a.waitForFunction((n)=>Number((window as Window&{__coffeeOscs?:number}).__coffeeOscs)>n,mutedCount);
 const on=await sounds();
 await a.locator(".cr-cell").nth(5).click();assert.ok(await sounds()>on,"unmuted route selection plays locally");
 delayAction=true;
 await button("走这条路").click();
 assert.ok(await button("取料中…").isDisabled(),"pending label and lock appear before slow request");
 await button("取料中…").evaluate(e=>{(e as HTMLButtonElement).click();});
 await phase(a,"pour");delayAction=false;
 assert.equal(delayed,1,"double activation sends exactly one route action");
 assert.equal(await a.locator(".mc-walk-overlay").evaluate(e=>getComputedStyle(e).display),"none","reduced motion disables whole board walk");
 assert.match(await a.locator(".mc-mobile-arrival").innerText(),/路线已确认.*托盘收到/s);
 await button("音效开").click();
 const silent=await sounds();
 await button("加一份牛奶").click();await button("完成分杯").click();await phase(a,"order");
 assert.equal(await sounds(),silent,"muted placement of ingredients and acknowledged pour start no sound");
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({muteSuppressed:true,unmutePlayed:true,serverDelayMs:800,routeRequests:delayed,visiblePending:true,reducedMotionSummary:true,errors}));
}finally{await b.close();}
