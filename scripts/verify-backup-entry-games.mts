// Invoked by verify-backup-entry.mjs on ephemeral local origins, never live.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Page } from "playwright";
import { solve, type Obj } from "../packages/reflex-race/src/engine.ts";
const [main,edge,other,out]=process.argv.slice(2);
for(const [i,url] of [main,edge,other].entries())assert.match(url,new RegExp("^https://"+["main","edge","other"][i]+"\\.test:[0-9]+$"));
mkdirSync(out,{recursive:true});
const origins=new Map<Page,string>();const origin=(p:Page)=>origins.get(p)??main;
const wait=(ms:number)=>new Promise(r=>setTimeout(r,ms));
const browser=await chromium.launch({headless:true,executablePath:process.env.PW_CHROME||undefined,args:["--no-proxy-server","--host-resolver-rules=MAP main.test 127.0.0.1,MAP edge.test 127.0.0.1,MAP other.test 127.0.0.1","--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream","--autoplay-policy=no-user-gesture-required"]});
const errors:string[]=[];
async function newPage(name:string,width=390,height=844) {
 const ctx=await browser.newContext({viewport:{width,height},isMobile:width<500,hasTouch:width<500,ignoreHTTPSErrors:true,permissions:["microphone"],serviceWorkers:"block"});
 await ctx.route("**/*",route=>{const url=new URL(route.request().url());return [main,edge,other].includes(url.origin)?route.continue():route.abort();});
 await ctx.addInitScript(n=>{
   localStorage.setItem("zl:nickname",n);localStorage.setItem("party-name",n);
   const pcs:RTCPeerConnection[]=[];(window as any).__qaPC=pcs;
   window.RTCPeerConnection=new Proxy(window.RTCPeerConnection,{construct(ctor,args){
     const pc=new ctor({...args[0],iceServers:[]});pcs.push(pc);return pc;
   }});
 },name);
 const p=await ctx.newPage();p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(22_000);return p;
}
async function voiceProof(...pages:Page[]) {
 const counters=()=>Promise.all(pages.map(p=>p.evaluate(async()=>{
   let rx=0,tx=0;for(const pc of (window as any).__qaPC as RTCPeerConnection[]) {
     if(pc.connectionState!=="connected")continue;
     (await pc.getStats()).forEach(x=>{if(x.kind!=="audio")return;if(x.type==="inbound-rtp")rx+=x.bytesReceived;if(x.type==="outbound-rtp")tx+=x.bytesSent;});
   }return {rx,tx};
 })));
 let first=await counters();
 for(let i=0;i<60&&first.some(v=>v.rx<=0||v.tx<=0);i++){await wait(500);first=await counters();}
 assert.ok(first.every(v=>v.rx>0&&v.tx>0),"full-duplex audio did not connect: "+JSON.stringify(first));await wait(10000);
 const second=await counters();assert.ok(second.every((v,i)=>v.rx>first[i].rx&&v.tx>first[i].tx));
 console.log("PASS synthetic audio RTP over 10s",second.map((v,i)=>({rx:v.rx-first[i].rx,tx:v.tx-first[i].tx})));
}
type Packet={id:string;game:string;ms:number;status:string;startedAt:number;at:number;verified?:number};
const records=(p:Page)=>p.evaluate(async()=>{const profile=await(await fetch("/api/account/me")).json(); if(!profile.account)return [];const r=await fetch("/api/account/history",{headers:{"X-Account-Id":profile.account.accountId}});if(!r.ok)throw Error("Account history read failed");return(await r.json()).history;}) as Promise<Packet[]>;
const awaitRecord=async(p:Page,status:string)=>{for(let i=0;i<50;i++){if((await records(p)).some(x=>x.status===status))return;await wait(1000);}throw Error("Missing server record "+status);};
async function login(p:Page,name:string,register=true){await p.goto(origin(p)+"/?view=me");await p.getByTestId(register?"account-register":"account-login").click();await p.getByTestId("account-username").fill(name);await p.getByTestId("account-password").fill("synthetic-test-password");await p.getByRole("dialog").getByRole("button",{name:register?"创建并登录":"登录",exact:true}).click();if(register){await p.getByTestId("account-recovery").waitFor();await p.getByRole("button",{name:"已安全保存"}).click();}await p.getByText("已登录 · "+name,{exact:true}).waitFor();}
async function playThree(host:Page,guest:Page) {
  let last=0;
  for(let i=0;i<3;i++){
    await guest.waitForFunction(n=>{const g=document.querySelector('[data-testid="rr-game"]');return g&&Number(g.getAttribute("data-card"))>n&&!!document.querySelector('[data-testid="rr-items"]');},last);
    last=Number(await guest.getByTestId("rr-game").getAttribute("data-card"));
    const items=await guest.locator(".rr-item").evaluateAll(rows=>rows.map(n=>({obj:Number(n.getAttribute("data-obj")),color:Number(n.getAttribute("data-color"))})));
    const answer=solve(items as {obj:Obj;color:Obj}[]);assert.notEqual(answer,null);await guest.getByTestId("rr-btn-"+answer).click();
  }
  await Promise.all([host.getByTestId("rr-over").waitFor(),guest.getByTestId("rr-over").waitFor()]);
}
async function claim(p:Page) {
  const b=p.getByTestId("rr-claim");
  if(await b.isVisible()) await b.click();
}
async function run(mode:"ordinary"|"text"|"voice") {
  console.log("testing",mode);
  const host=await newPage("甲"),guest=await newPage("乙",360,640);
  origins.set(host,mode==="text"?other:main);origins.set(guest,mode==="text"?main:edge);
  await login(host,"host_"+mode);await login(guest,mode==="ordinary"?"host_"+mode:"guest_"+mode,mode!=="ordinary");
  const watch=await newPage("只逛大厅"); await watch.goto(origin(watch)+"/?view=me"); await watch.getByTestId("personal-history").waitFor();await watch.getByTestId("account-continue-guest").click();await watch.getByTestId("cart-rr").first().waitFor();assert.equal(await watch.getByTestId("account-card").count(),0);
  if(mode==="ordinary"){
    await host.goto(origin(host)+"/?game=rr");await host.getByTestId("rr-create").click();
    await host.waitForURL(/room=/);await host.getByTestId("rr-claim").or(host.getByTestId("rr-start")).waitFor();await claim(host);
    await guest.goto(host.url().replace(origin(host),origin(guest)));await guest.getByTestId("rr-claim").waitFor();await guest.getByTestId("rr-name").fill("乙");await claim(guest);
    for(const page of [host,guest]){
      const code=await page.getByTestId("rr-code").innerText();
      const expected=origin(page)+"/?game=rr&room="+code;
      await page.evaluate('Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText(value){window.__copiedInvite=value;return Promise.resolve()}}});void 0');
      await page.getByRole("button",{name:"复制邀请链接",exact:true}).click();
      assert.equal(await page.evaluate(()=>(window as any).__copiedInvite),expected);
      const qr=await page.locator(".rr-qr").getAttribute("src");assert.equal(new URL(qr!,origin(page)).searchParams.get("text"),expected);
    }
    console.log("PASS invitation copy button and QR target match each visitor's origin; only public game and room parameters");
  }else{
    await host.goto(origin(host)+"/?party=new&choose=1");
    if(mode==="voice") {
      await host.locator(".entry-opt-voice input").check();
      await host.getByRole("button",{name:"开麦加入",exact:true}).click();
    } else await host.getByRole("button",{name:"创建文字房",exact:true}).click();
    await host.locator(".party-lobby").waitFor();
    const code=new URL(host.url()).searchParams.get("party");
    await guest.goto(origin(guest)+"/?party="+code+"&invite=1&mode="+mode);
    const join=guest.getByRole("button",{name:mode==="voice"?"开麦加入":"加入文字房",exact:true});
    await join.or(guest.locator(".party-lobby")).waitFor();
    if(await join.isVisible()) await join.click();
    await guest.locator(".party-lobby").waitFor();
    if(mode==="voice") for(const p of [host,guest]){
      const listen=p.getByRole("button",{name:"开麦加入",exact:true});if(await listen.isVisible()) await listen.click();
    }
    if(mode==="voice")await voiceProof(host,guest);
    await host.locator(".party-games button").filter({hasText:"眼疾手快"}).click();
    await host.getByRole("button",{name:"带大家进入游戏"}).click();
    for(const p of [host,guest])await p.getByRole("button",{name:"我看懂了",exact:true}).click();
  }
  await host.getByTestId("rr-start").waitFor();assert.equal(await host.getByTestId("account-card").count(),0);assert.equal(await guest.getByTestId("account-card").count(),0);await wait(2500);
  assert.equal((await records(host)).length,0,"候场不可记");
  await host.locator(".rr-quick button",{hasText:/^3$/}).click();
  const started=Date.now();await host.getByTestId("rr-start").click();await guest.getByTestId("rr-game").waitFor();
  await awaitRecord(guest,"active"); await awaitRecord(host,"active");
  const id=(await records(guest))[0].id;
  // Reload the live game once, retaining the current round.
  await guest.reload();await guest.getByTestId("rr-game").waitFor();
  await playThree(host,guest);
  await awaitRecord(guest,"finished");await awaitRecord(host,"finished");
  const h=await records(host),g=await records(guest);
  assert.equal(new Set(h.map(p=>p.id)).size,1);
  assert.equal(new Set(g.map(p=>p.id)).size,1);assert.equal(g[0].id,id);
  assert.equal(h[0].verified,1); assert.equal(g[0].verified,1);assert.equal(g[0].game,"rr");assert.ok(g[0].ms>0);
  if(mode==="ordinary"){assert.equal(h[0].ms,g[0].ms,"同一账号双设备同桌应只有同一份时长");assert.ok(g[0].verified===1&&g[0].ms<=g[0].at-g[0].startedAt+1000&&g[0].ms<=Date.now()-started+1000,"累计时长不得按两个设备叠加");}
  assert.equal((await records(watch)).length,0,"其他浏览器不能收到记录");
  await guest.goto(origin(guest)+"/?view=me");await guest.getByTestId("personal-history").waitFor();
  await guest.getByText("已完成",{exact:true}).waitFor();
  await guest.screenshot({path:join(out,mode+"-360x640.png"),fullPage:true});
  await host.goto(origin(host)+"/?view=me");await host.getByTestId("personal-history").waitFor();
  await host.screenshot({path:join(out,mode+"-390x844.png"),fullPage:true});
  assert.equal(await host.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await Promise.all([host.context().close(),guest.context().close(),watch.context().close()]);
  console.log("PASS",mode,"real match, refresh, one record per device, duration and privacy",JSON.stringify(g));
}
// A real XHR long-polling transport, no upgrade, no Fetch Metadata in the
// fixture backhaul, no synthetic Origin injection. Verify actual attribution.
async function legacyPolling() {
 const p=await newPage("旧浏览器甲"),q=await newPage("旧浏览器乙");
 for(const [i,page] of [p,q].entries()){
  origins.set(page,other);await login(page,"legacy_poll_"+i);
  await page.addScriptTag({content:readFileSync("node_modules/socket.io-client/dist/socket.io.min.js","utf8")});
  await page.evaluate(async()=>{
    const sock=(window as any).io({transports:["polling"],upgrade:false,forceNew:true});(window as any).qaPoll=sock;
    await new Promise<void>((ok,bad)=>{sock.once("connect",ok);sock.once("connect_error",bad);setTimeout(()=>bad(Error("polling deadline")),10000);});
    if(sock.io.engine.transport.name!=="polling")throw Error("wrong transport");
  });
 }
 const rpc=(page:Page,event:string,data:any)=>page.evaluate(async({event,data})=>await new Promise<any>((ok,bad)=>(window as any).qaPoll.timeout(7000).emit(event,data,(err:any,ack:any)=>err?bad(Error("ack deadline")):ack?.ok?ok(ack):bad(Error("unexpected room reply")))),{event,data});
 const {code}=await rpc(p,"rr:create",{});await rpc(p,"rr:join",{code});await rpc(q,"rr:join",{code});
 const {token}=await rpc(p,"rr:claim",{code,name:"旧浏览器甲"});await rpc(q,"rr:claim",{code,name:"旧浏览器乙"});
 await rpc(p,"rr:lobby",{code,token,action:{type:"START"}});
 for(const page of [p,q]){await awaitRecord(page,"active");assert.ok((await records(page)).some(v=>v.verified===1&&v.game==="rr"));}
 await p.context().close();await q.context().close();console.log("PASS legacy polling-only 2 players with Fetch Metadata removed; server-owned history attributed on both accounts");
}
try{
 const p=await newPage("账户测试");
 await login(p,"entry_sync");const primaryAccount=await p.evaluate(async()=>(await (await fetch("/api/account/me")).json()).account.accountId);
 await p.evaluate(()=>localStorage.setItem("pilot:guest:test","primary-only"));
 for(const target of [edge,other]){
  origins.set(p,target);await p.goto(target+"/?view=me");assert.equal(await p.evaluate(()=>localStorage.getItem("pilot:guest:test")),null);
  assert.equal(await p.evaluate(async()=>(await(await fetch("/api/account/me")).json()).account),null);
  assert.equal(await p.evaluate(async()=>(await(await fetch("/api/info")).json()).publicUrl),target);
  await login(p,"entry_sync",false);assert.equal(await p.evaluate(async()=>(await(await fetch("/api/account/me")).json()).account.accountId),primaryAccount);
 }
 const cookies=(await p.context().cookies()).filter(c=>c.name==="__Host-zl_account");
 assert.equal(cookies.length,3);assert.equal(new Set(cookies.map(c=>c.value)).size,3);assert.ok(cookies.every(c=>c.secure&&c.httpOnly&&c.sameSite==="Lax"&&!c.domain.startsWith(".")));
 await p.evaluate(async()=>{const account=(await(await fetch("/api/account/me")).json()).account;const r=await fetch("/api/account/progress",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({expectedAccount:account.accountId,deepSea:{n:3,mission:2,won:true}})});if(!r.ok)throw Error("progress write failed");});
 await p.goto(main+"/?view=me");assert.ok(await p.evaluate(async()=>(await(await fetch("/api/account/me")).json()).account.deepSea["3"].done.includes(2)));
 await p.context().close();console.log("PASS 3 origins independently logged in, separate secure cookies, isolated guest store, shared progress and correct invite URL");
 const modes=process.env.PILOT_ORDINARY_ONLY?["ordinary"] as const:["ordinary","text","voice"] as const;
 for(const mode of modes)await run(mode);
 await legacyPolling();
 assert.deepEqual(errors,[]);
}finally{await browser.close();}
