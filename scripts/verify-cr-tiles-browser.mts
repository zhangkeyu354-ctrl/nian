// 蛋糕扩展「自选升级」浏览器验收：两人轮流暗选升级板块，对方看不到；选完才能放棋；升级栏只列自己选的。
// CR_PARTY=1 走派对房。截图 390×844。
import {chromium,type Page} from "playwright";
import assert from "node:assert/strict";
import {mkdirSync} from "node:fs";
const base=process.env.CR_TEST_URL??"http://127.0.0.1:3493", out=(process.env.CR_TEST_OUT??"/tmp/cake-evidence")+"/tiles"+(process.env.CR_PARTY==="1"?"-party":"");mkdirSync(out,{recursive:true});
const party=process.env.CR_PARTY==="1";
const b=await chromium.launch({executablePath:process.env.CHROMIUM,args:["--no-sandbox"]});
const errors:string[]=[];
const mk=async(name:string)=>{const c=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});await c.addInitScript("window.__name=(f)=>f");await c.addInitScript(n=>localStorage.setItem("party-name",n),name);const p=await c.newPage();p.setDefaultTimeout(15000);p.on("pageerror",e=>errors.push(e.message));return p;};
const tap=(p:Page,t:string|RegExp)=>p.getByRole("button",{name:t,exact:typeof t==="string"}).click();
const shot=(p:Page,f:string)=>p.screenshot({path:out+"/"+f+".png",animations:"disabled"});
const [a,g]=await Promise.all([mk("阿央"),mk("小满")]);
const picks={a:["休息时间","储物格","终点加倍","可斜走"],g:["同格加倍","四角加倍","特色料加倍","可斜走"]};
try{
 if(party){
  await a.goto(base+"/?party=new");await a.locator(".party-lobby").waitFor();
  await a.locator('.party-games button[data-game="cr"]').click();await a.locator(".party-detail").waitFor();
  await a.locator('.party-detail .party-start-button').click();await a.getByText("门铃响了。").waitFor();
  await g.goto(base+"/?party="+new URL(a.url()).searchParams.get("party"));await g.getByText("门铃响了。").waitFor();
 }else{
  await a.goto(base+"/?game=cr");await tap(a,"创建普通房");await a.waitForURL(/room=/);
  await a.getByLabel("昵称",{exact:true}).fill("阿央");await tap(a,"加入房间");
  await g.goto(a.url());await g.getByLabel("昵称",{exact:true}).fill("小满");await tap(g,"加入房间");
  await a.getByText("门铃响了。").waitFor();
 }
 await a.getByRole("checkbox",{name:/蛋糕扩展/}).click();await a.getByRole("checkbox",{name:/自选升级/}).click();
 await g.getByText(/自选升级/).first().waitFor();
 await shot(a,"01_大厅_自选升级");
 await tap(a,"开门营业");
 await Promise.race([a.locator(".cr-tile-sheet").waitFor(),g.locator(".cr-tile-sheet").waitFor()]);
 const first=await a.locator(".cr-tile-sheet").count()?a:g, second=first===a?g:a;
 await second.locator(".cr-tile-wait").waitFor();await shot(second,"02_等对方选");
 const choose=async(p:Page,list:string[])=>{
  const sheet=p.locator(".cr-tile-sheet");await sheet.waitFor();
  assert.equal(await sheet.locator("li").count(),7);
  for(const t of list)await sheet.locator("li").filter({hasText:t}).getByRole("button").click();
  // 选满后再点别的不会多选
  const other=sheet.locator("li").filter({hasNotText:new RegExp(list.join("|"))}).first();await other.getByRole("button").click();
  assert.equal(await sheet.locator("li[aria-pressed=true]").count(),4);
  await shot(p,p===first?"03_先选的人":"04_后选的人");
  await sheet.getByRole("button",{name:"就选这 4 块"}).click();await sheet.waitFor({state:"detached"});
 };
 const listFor=(p:Page)=>p===a?picks.a:picks.g;
 await choose(first,listFor(first));
 // 先选的人的选择不能在后选的人那里露出来
 await second.locator(".cr-tile-sheet").waitFor();
 assert.equal(await second.locator(".cr-upgrades").count()?await second.locator(".cr-upgrades button").count():0,0);
 await first.locator(".cr-tile-wait").waitFor();
 await choose(second,listFor(second));
 await Promise.race([a.locator("[data-cr-stage='place']").waitFor(),g.locator("[data-cr-stage='place']").waitFor()]);
 for(const p of [a,g]){
  await p.locator(".cr-tile-wait").waitFor({state:"detached"});
  const row=(await p.locator(".cr-upgrades button").allInnerTexts()).map(x=>x.split(/\s/)[0]);
  assert.deepEqual(row.sort(),[...listFor(p)].sort(),"升级栏只列自己选的");
 }
 await shot(a,"05_选完_阿央");await shot(g,"06_选完_小满");
 console.log("tiles browser ok",party?"party":"room");
}catch(e){console.error(e);process.exitCode=1;}
if(errors.length){console.error(errors);process.exitCode=1;}
await b.close();
