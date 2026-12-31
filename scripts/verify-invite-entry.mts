// Regression: a direct invite must not offer creating a different room while the join is still pending.
// Start the local server before running. No production endpoint is used.
import { chromium } from "playwright";
const base=process.env.ENTRY_TEST_URL??"http://127.0.0.1:3400";
if(!["localhost","127.0.0.1","[::1]"].includes(new URL(base).hostname)) throw Error("Only run this test against a local server");
const browser=await chromium.launch({executablePath:process.env.PW_CHROME||undefined});
const codes=["ww","md","tw","hm","tc","hw","ss","sc","fl","scout","sk","jx","rt","nn","avalon","quest","ps","hd","az","sp","fv","dd","du","crime-scene","dc","rose","tp","nd","fa","di","rk"];
const createPattern=/^(?:创建房间|创建画室|创建马戏房|创建普通房|创建自己的房间|开一桌|开房间)/;
let count=0;
try{
 for(const game of (process.env.INVITE_GAMES?.split(",")??codes)){
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const original=await ctx.newPage();
  // Let the normal entry connect, so its legitimate create action is visible.
  await original.goto(base+"/?game="+game);
  await original.getByRole("button",{name:createPattern}).first().waitFor({state:"visible",timeout:18000});
  await original.close();
  const page=await ctx.newPage();
  await page.routeWebSocket("**/socket.io/**",()=>{});
  await page.route("**/socket.io/**",r=>r.abort());
  const code=["tp","fa","di"].includes(game)?"ABCD12":"ABCD";
  await page.goto(base+"/?game="+game+"&room="+code);
  await page.locator("input:visible").first().waitFor({state:"visible",timeout:18000});
  const create=await page.getByRole("button",{name:createPattern}).count();
  if(create) throw Error(game+": invitation contains "+create+" create buttons: "+(await page.getByRole("button",{name:createPattern}).allTextContents()).join(" | ")+" URL="+page.url());
  if(["tp","nd","rk"].includes(game)){
   const box=page.locator('input[maxlength="'+(game==="tp"?6:4)+'"]').last();
   if(!await box.evaluate((e:HTMLInputElement)=>e.readOnly)||await box.inputValue()!==code)throw Error(game+": invite code is editable or missing");
  }
  console.log(game+" normal create visible / invite create absent");
  count++;await ctx.close();
 }
 for(const game of ["jx","ct","ed","pkm","ek","dm","rr"]){
  const page=await browser.newPage();
  await page.goto(base+"/?game="+game+"&new=1&room=");
  await page.getByRole("heading",{name:"邀请链接无效"}).waitFor();
  if(await page.getByRole("button",{name:createPattern}).count())throw Error(game+": malformed invite can create");
  console.log(game+" empty invite blocked");count++;await page.close();
 }
 // Real host and guest: create is available on a normal JinxO entry, and the invited guest joins that exact room.
 const hostContext=await browser.newContext({viewport:{width:390,height:844}});
 const guestContext=await browser.newContext({viewport:{width:390,height:844}});
 try{
  const host=await hostContext.newPage(),guest=await guestContext.newPage();
  await host.goto(base+"/?game=jx");await host.getByPlaceholder("你的名字").fill("入口房主");
  await host.getByRole("button",{name:"创建房间",exact:true}).click();
  await host.locator(".jx-lobby").waitFor({timeout:15000});
  const room=new URL(host.url()).searchParams.get("room");if(!room)throw Error("JinxO host did not create");
  await guest.goto(base+"/?game=jx&room="+room);
  await guest.getByPlaceholder("你的名字").fill("入口客人");
  await guest.getByRole("button",{name:/坐进房间/}).click();
  await guest.locator(".jx-lobby").waitFor({timeout:15000});
  await host.locator(".jx-list").getByText("入口客人",{exact:true}).waitFor();
  if(new URL(guest.url()).searchParams.get("room")!==room)throw Error("Guest joined the wrong room");
  console.log("JinxO real host + invited guest, same room PASS");count++;
 }finally{await hostContext.close();await guestContext.close();}
 for(const [path,forbidden,expected] of [
  ["/camel.html?room=123456",/自己开一桌|^开一桌$/,/入座/],
  ["/camel.html?room=",/^开一桌$|自己开一桌/,/回大厅/],
  ["/deep-sea.html?room=",/^[2-5] 人$/,/返回大厅/],
  ["/clever/table.html?room=&create",/创建房间/,/加入游戏/],
 ] as const){
  const page=await browser.newPage();await page.goto(base+path);
  await page.getByRole("button",{name:expected}).first().waitFor({timeout:15000});
  if(await page.getByRole("button",{name:forbidden}).count()) throw Error(path+": unexpected new-room action");
  console.log(path+" join-only/invalid guard PASS");count++;await page.close();
 }
 console.log("PASS invite entry checks:",count);
}finally{await browser.close()}
