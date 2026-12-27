/** Real local browser regression. Seed isolated games so the first hand always contains a Guard. */
import assert from "node:assert/strict";
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createServer} from "node:net";
import {spawn} from "node:child_process";
import {chromium,type Page} from "playwright";
import {setup} from "../packages/love-letter/src/engine.ts";
import {premiumSetup} from "../packages/love-letter/src/premium.ts";
import {editionIds,type Edition} from "../packages/love-letter/src/modes.ts";
import type {LLRoomData} from "../packages/love-letter/src/protocol.ts";

const dir=mkdtempSync(join(tmpdir(),"ll-counts-browser-")),llDir=join(dir,"ll-rooms");
mkdirSync(llDir);
const out=process.env.LL_EVIDENCE??join(tmpdir(),"ll-counts-evidence");mkdirSync(out,{recursive:true});
const rooms:{code:string;edition:Edition;enabled:boolean;n:number}[]=[];
const make=(edition:Edition,enabled:boolean,n:number,code:string,playing=true)=>{
 const players=Array.from({length:n},(_,i)=>({id:"p"+i,name:"玩家"+(i+1),token:"test-"+code+"-"+i,...(i>=2?{bot:true as const}:{})}));
 let state:LLRoomData["state"]=null;
 if(playing){
  for(let seed=1;seed<=100;seed++){
   let x=seed;const rng=(max:number)=>{x=(Math.imul(x,1664525)+1013904223)>>>0;return x%max;};
   const g=edition==="premium"?premiumSetup(n,0,rng):setup(n,0,rng,undefined,edition);
   if(g.seats[0].hand.includes(1)){state=g;break;}
  }
  assert(state,"could not seed guard hand");
 }
 const d:LLRoomData={schema:1,code,party:false,version:0,match:1,updatedAt:Date.now(),hostId:"p0",edition,players,state,...(enabled?{}:{showGuessCounts:false})};
 writeFileSync(join(llDir,code+".json"),JSON.stringify(d));
};
for(const [i,edition] of editionIds.entries()){
 const code="ABC"+"2345"[i],n=edition==="big"?5:2;
 make(edition,false,n,code);rooms.push({code,edition,enabled:false,n});
}
make("modern",true,2,"ABC6");rooms.push({code:"ABC6",edition:"modern",enabled:true,n:2});
make("modern",true,2,"ABC7",false);
const port=await new Promise<number>(r=>{const s=createServer().listen(0,"127.0.0.1",()=>{const p=(s.address() as {port:number}).port;s.close(()=>r(p));});});
const base="http://127.0.0.1:"+port,server=spawn(process.execPath,["--import","tsx","apps/server/src/main.ts"],{env:{...process.env,HOST:"127.0.0.1",PORT:String(port),DBD_DATA_DIR:join(dir,"rooms"),LL_DATA_DIR:llDir,ASSET_CDN_BASE:"off"},stdio:["ignore","pipe","pipe"]});
let log="";server.stdout.on("data",d=>log+=d);server.stderr.on("data",d=>log+=d);
const browser=await chromium.launch({executablePath:process.env.PW_CHROME,args:["--no-sandbox","--use-fake-ui-for-media-stream","--use-fake-device-for-media-stream"]}).catch(e=>{server.kill("SIGTERM");throw e;});
const errors:string[]=[];
async function page(width:number,height:number,code?:string,seat=0){
 const c=await browser.newContext({viewport:{width,height},isMobile:width<1000,hasTouch:width<1000,reducedMotion:"reduce"});
 await c.grantPermissions(["microphone"]);
 await c.addInitScript(({code,seat})=>{if(code&&!localStorage.getItem("ll-seat-"+code))localStorage.setItem("ll-seat-"+code,"test-"+code+"-"+seat);if(!localStorage.getItem("zl:nickname"))localStorage.setItem("zl:nickname","玩家"+(seat+1));if(!localStorage.getItem("party-name"))localStorage.setItem("party-name","玩家"+(seat+1));},{code,seat});
 const p=await c.newPage();p.setDefaultTimeout(20_000);p.on("pageerror",e=>errors.push(e.message));return p;
}
const toggle=(p:Page)=>p.getByTestId("ll-guess-count-setting");
async function pressed(p:Page,on:boolean){await p.locator('[data-testid="ll-guess-count-setting"][aria-pressed="'+on+'"]').waitFor();}
try{
 for(const limit=Date.now()+60_000;;){try{if((await fetch(base+"/api/health")).ok)break;}catch{}assert(server.exitCode===null&&Date.now()<limit,log);await new Promise(r=>setTimeout(r,200));}
 // Room setting is authoritative; legacy default on, guest cannot touch, survives refresh.
 const host=await page(390,844,"ABC7"),guest=await page(360,640,"ABC7",1);
 await Promise.all([host.goto(base+"/?game=ll&room=ABC7"),guest.goto(base+"/?game=ll&room=ABC7")]);
 await Promise.all([pressed(host,true),pressed(guest,true)]);assert(await toggle(guest).isDisabled());
 await toggle(host).click();await Promise.all([pressed(host,false),pressed(guest,false)]);
 await guest.reload();await pressed(guest,false);await guest.screenshot({path:join(out,"normal-guest-setting.png")});
 await toggle(host).click();await pressed(guest,true);
 await host.context().close();await guest.context().close();console.log("✓ 普通房房主/客人同步与刷新");
 for(const {code,edition,enabled,n} of rooms){
  const a=await page(390,844,code),b=await page(1366,768,code,1);
  await Promise.all([a.goto(base+"/?game=ll&room="+code),b.goto(base+"/?game=ll&room="+code)]);
  await a.getByTestId("ll-table").waitFor();await b.getByTestId("ll-table").waitFor();
  for(const p of [a,b])assert.equal(await p.locator(".ll-unseen").count(),enabled?1:0);
  await a.locator(".ll-hand button[data-ll-card='1']").first().click();
  if(n>2)await a.locator("[data-ll-seat-action]:not(:disabled)").first().click();
  await a.locator(".ll-guess-panel").waitFor();
  const all=a.locator("[data-ll-guess]"),counts=await all.count();assert(counts>=6);
  assert.equal(await all.locator("i").count(),enabled?counts:0);
  if(!enabled)assert.equal(await a.locator("[data-ll-guess][data-none]").count(),0);
  await a.setViewportSize({width:360,height:640});
  await a.screenshot({path:join(out,edition+"-"+enabled+"-360.png")});
  await a.setViewportSize({width:844,height:390});
  await a.screenshot({path:join(out,edition+"-"+enabled+"-844.png")});
  await a.setViewportSize({width:390,height:844});
  await all.first().click();await a.getByTestId("ll-confirm").click();
  await b.locator(".ll-table[data-version='1']").waitFor();
  await a.context().close();await b.context().close();
  console.log("✓ "+edition+" counts="+enabled+" 守卫猜牌实际提交");
 }
 for(const mode of ["text","voice"]){
  const a=await page(390,844),b=await page(360,640,undefined,1);
  await a.goto(base+"/?party=new&choose=1");
  await a.locator(".party-entry-gate").waitFor();
  await a.locator(".entry-opt-"+mode).click();
  await a.getByRole("button",{name:mode==="text"?"创建文字房":"闭麦加入（只听）",exact:true}).click();
  await a.locator(".party-lobby").waitFor();const url=a.url();
  assert.match(await a.locator(".party-visibility").innerText(),mode==="text"?/文字房/:/语音房/);
  await b.goto(url+(url.includes("?")?"&":"?")+"invite=1");
  await b.locator(".party-entry-gate").waitFor();
  await b.getByRole("button",{name:mode==="text"?"加入文字房":"闭麦加入（只听）",exact:true}).click();
  await b.locator(".party-lobby").waitFor();
  await a.locator('.party-games button[data-game="ll"]').click();await a.locator(".party-detail .party-start-button").click();
  for(const p of [a,b])await p.getByRole("button",{name:"我看懂了",exact:true}).click({timeout:2500}).catch(()=>{});
  await Promise.all([pressed(a,true),pressed(b,true)]);
  await toggle(a).click();await pressed(b,false);assert(await toggle(b).isDisabled());
  await b.reload();await b.getByRole("button",{name:"我看懂了",exact:true}).click({timeout:2500}).catch(()=>{});await pressed(b,false);
  await b.screenshot({path:join(out,"party-"+mode+"-guest.png")});
  await a.context().close();await b.context().close();console.log("✓ 派对房设置同步与刷新（"+mode+"）");
 }
 assert.deepEqual(errors,[]);console.log("✓ 核心浏览器回归，页面未报错");
}finally{
 await browser.close();server.kill("SIGTERM");await new Promise<void>(r=>{if(server.exitCode!==null)r();else server.once("exit",()=>r());});
 writeFileSync(join(out,"server.log"),log);rmSync(dir,{recursive:true,force:true});
}
