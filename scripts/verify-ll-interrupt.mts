/**
 * 情书：发牌、摸牌演到一半被刷新、转屏、语音条开合打断，手里的牌也必须全部露出来、点得到。
 * 先 build 并起好服务，再 npx tsx scripts/verify-ll-interrupt.mts [voice|party|ordinary]（语音派对房、文字派对房、普通房）
 */
import assert from "node:assert/strict";
import {chromium,type Page} from "playwright";
const base=process.env.ENTRY_TEST_URL??"http://127.0.0.1:3400";
assert(["localhost","127.0.0.1"].includes(new URL(base).hostname),"本测试必须隔离本机");
const kind=process.argv[2]??"voice",voice=kind==="voice",party=voice||kind==="party";
const browser=await chromium.launch({executablePath:process.env.PW_CHROME,args:["--no-sandbox","--use-fake-ui-for-media-stream","--use-fake-device-for-media-stream"]});
const tall={width:390,height:844},wide={width:844,height:390},errors:string[]=[];
async function make(name:string){
 const c=await browser.newContext({viewport:tall,isMobile:true,hasTouch:true});await c.grantPermissions(["microphone"]);
 await c.addInitScript(n=>{localStorage.setItem("zl:nickname",n);localStorage.setItem("party-name",n);},name);
 const p=await c.newPage();p.setDefaultTimeout(12_000);p.on("pageerror",e=>errors.push(e.message));return p;
}
const button=(p:Page,name:string)=>p.getByRole("button",{name,exact:true});
const cards=(p:Page)=>p.locator(".ll-hand .ll-card").evaluateAll(es=>es.map(e=>({id:e.getAttribute("data-ll-card"),shown:getComputedStyle(e).visibility==="visible"})));
const dealt=(p:Page)=>p.locator(".ll-hand .ll-card").first().waitFor({state:"attached"});
const bad:string[]=[];
/** 等演出停下来，看手牌是不是都露着 */
async function settle(p:Page,what:string){
 await p.locator(".ll-table:not([data-playing])").waitFor();await p.waitForTimeout(150);
 const c=await cards(p),ok=c.length===2&&c.every(x=>x.shown);console.log(ok?"过":"没过",what,JSON.stringify(c));if(!ok)bad.push(what);
}
try{
 const h=await make("小满"),q=await make("阿贝");let url:string;
 if(party){
  await h.goto(base+"/?party=new");await h.locator(".party-lobby").waitFor();url=h.url();await q.goto(url);await q.locator(".party-lobby").waitFor();
  if(voice){
   await button(h,"房间设置").click();const pane=h.getByRole("dialog",{name:"房间设置"});
   await pane.getByLabel("房间类型").selectOption("voice");await pane.getByRole("button",{name:"保存房间信息"}).click();await pane.waitFor({state:"hidden"});
   for(const p of [h,q])await button(p,"闭麦加入（只听）").click();
  }
  await h.locator('.party-games button[data-game="ll"]').click();await h.locator(".party-detail .party-start-button").click();
 }else{
  await h.goto(base);await h.getByTestId("cart-ll").click();await h.getByTestId("open-ll").click();await h.waitForURL(/room=/);url=h.url();await button(h,"入座").click();
  await q.goto(url);await button(q,"入座").click();
 }
 for(const p of [h,q])await button(p,"我看懂了").click({timeout:2500}).catch(()=>{});
 await button(h,"开始送信").click();await dealt(h);await dealt(q);
 for(const p of [h,q])await p.locator(".ll-table:not([data-playing])").waitFor();
 const me=await h.locator('.ll-hand button.ll-card').count()?h:q;
 await settle(me,"开局");
 const reload=async()=>{await me.reload();await dealt(me);};
 await reload();await settle(me,"只刷新");
 // 语音房刷新后语音选择条会自己弹出，牌桌跟着变矮；再在不同时刻把它收起
 if(voice)for(const ms of [0,400,900]){
  await reload();const later=button(me,"暂不加入");await later.waitFor();await me.waitForTimeout(ms);await later.click();await later.waitFor({state:"hidden"});await settle(me,"语音条弹出 "+ms+" 毫秒后收起");
 }
 for(const ms of [0,150,300,700,1100,1500]){
  await reload();await me.waitForTimeout(ms);await me.setViewportSize(wide);await settle(me,"刷新后 "+ms+" 毫秒转横屏");
  await me.setViewportSize(tall);
 }
 await reload();for(let i=0;i<6;i++){await me.waitForTimeout(180);await me.setViewportSize(i%2?tall:wide);}await settle(me,"演出里连着转六次");
 assert.deepEqual(bad,[],"有牌没露出来");
 await me.locator(".ll-hand button.ll-card:not(:disabled)").last().click();
 assert.equal(await me.locator(".ll-hand .ll-card[aria-pressed=true]").count(),1,"露出来的牌点得到");
 // 手里有国王或王子又有伯爵夫人时，只能打她：必须真能打出去
 if(await me.locator(".ll-hand button.ll-card:not(:disabled)").count()===1){
  const v=await me.locator(".ll-table").getAttribute("data-version");await me.getByTestId("ll-confirm").click();
  await me.locator(`.ll-table:not([data-version="${v}"])`).waitFor();console.log("过 只能打一张时打得出去");
 }
 assert.deepEqual(errors,[]);console.log("全部通过",kind);
}finally{await browser.close();}
