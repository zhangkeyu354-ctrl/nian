// Regression: a direct invite must not offer creating a different room while the join is still pending.
// Start the local server before running. No production endpoint is used.
import { chromium } from "playwright";
const base=process.env.ENTRY_TEST_URL??"http://127.0.0.1:3400";
if(!["localhost","127.0.0.1","[::1]"].includes(new URL(base).hostname)) throw Error("Only run this test against a local server");
const browser=await chromium.launch({executablePath:process.env.PW_CHROME||undefined});
const codes=["ww","md","tw","hm","tc","hw","ss","sc","fl","scout","sk","jx","rt","nn","avalon","quest","ps","hd","az","sp","fv","dd","du","crime-scene","dc","rose","tp","nd","fa","di","rk"];
const createPattern=/^(?:创建房间|创建画室|创建马戏房|创建普通房|创建自己的房间|开一桌|开房间|开启牌桌)/;
let count=0;
try{
 if(!process.env.INVITE_EDGE_ONLY){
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
 }
 if(!process.env.INVITE_MODES_ONLY){
 // Strict clients must never fall through to ordinary creation, including
 // links that contain an old auto-create parameter or an offline saved room.
 for (const [path, title] of [
   ["/?game=ca&room=ABCDE", "邀请链接无效"],
   ["/?game=ll&room=ABCDE&new=1&t=12345678901234567890123456789012", "邀请链接无效"],
   ["/?game=ll&room=AIO9", "邀请链接无效"],
   ["/?game=pkm&room=AB012", "邀请链接无效"],
   ["/?game=ek&room=ABCDEF", "邀请链接无效"],
   ["/?party=new&room=ABCD", "邀请链接无效"],
   ["/?party=&room=ABCD", "邀请链接无效"],
   ["/offline/?game=ca&room=ABCDE", "存档链接无效"],
 ] as const) {
   const page = await browser.newPage();
   await page.goto(base+path);
   await page.getByRole("heading",{name:title}).waitFor({timeout:15000});
   if(await page.getByRole("button",{name:createPattern}).count()) throw Error(path+": creation exposed");
   console.log(path+" invalid blocked");count++;await page.close();
 }
 const saved = await browser.newPage();
 await saved.goto(base+"/");
 await saved.evaluate(()=>localStorage.setItem("resume:last", JSON.stringify({href:"/?game=ca&room=ABCD",game:"ca",at:Date.now()})));
 await saved.goto(base+"/?game=ca&room=ABCDE");
 await saved.getByRole("heading",{name:"邀请链接无效"}).waitFor();
 const record=await saved.evaluate(()=>JSON.parse(localStorage.getItem("resume:last")??"null"));
 if(record?.href!=="/?game=ca&room=ABCD") throw Error("invalid invitation overwrote saved room");
 await saved.goto(base+"/?game=ca");
 await saved.waitForURL("**/?game=ca&room=ABCD");
 console.log("malformed invite preserved prior resume record");count++;await saved.close();
 }
 // The stricter Love Letter parser still accepts real generated codes;
 // a valid invitation wins even over the old direct auto-create flag.
 const llH=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const llG=await browser.newContext({viewport:{width:1366,height:768}});
 try {
   await llH.addInitScript(()=>localStorage.setItem("zl:nickname","情书房主"));
   await llG.addInitScript(()=>localStorage.setItem("zl:nickname","情书客人"));
   const h=await llH.newPage(),g=await llG.newPage();
   await h.goto(base+"/?game=ll&new=1&t=12345678901234567890123456789012");
   await h.getByTestId("ll-lobby").waitFor({timeout:15000});
   await h.getByRole("button",{name:"入座",exact:true}).click();
   await h.getByText("情书房主",{exact:false}).first().waitFor();
   const room=new URL(h.url()).searchParams.get("room");
   if(!room)throw Error("Love Letter normal launch failed");
   await g.goto(base+"/?game=ll&room="+room+"&new=1&t=23456789012345678901234567890123");
   await g.getByTestId("ll-lobby").waitFor({timeout:15000});
   if(await g.getByRole("button",{name:createPattern}).count())throw Error("Love Letter real invite showed create");
   await g.getByRole("button",{name:"入座",exact:true}).click();
   await h.getByTestId("ll-lobby").getByText("情书客人",{exact:false}).first().waitFor();
   if(new URL(g.url()).searchParams.get("room")!==room)throw Error("Love Letter invite opened another room");
   console.log("Love Letter real normal launch and invite with new=1 PASS");count++;
 } finally {await llH.close();await llG.close();}
 // Each visibility/communication combination uses the same PartyGame route,
 // but its entry gate differs. Test actual server-created rooms without
 // repeating complete gameplay in every expansion.
 for (const mode of ["text","voice"] as const) for (const visibility of ["private","public"] as const) {
   const hostContext=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
   const guestContext=await browser.newContext({viewport:{width:844,height:390},isMobile:true,hasTouch:true});
   try {
     await hostContext.addInitScript(()=>{localStorage.setItem("zl:nickname","邀请房主");localStorage.setItem("party-name","邀请房主");});
     await guestContext.addInitScript(()=>{localStorage.setItem("zl:nickname","邀请朋友");localStorage.setItem("party-name","邀请朋友");});
     const host=await hostContext.newPage(),guest=await guestContext.newPage();
     await host.goto(base+"/?party=new&choose=1"+(visibility==="public"?"&public=1":""));
     if(mode==="voice")await host.getByRole("radio",{name:/语音房/}).check();
     await host.getByRole("button",{name:mode==="text"?"创建文字房":"闭麦加入（只听）",exact:true}).click();
     await host.locator(".party-lobby").waitFor({timeout:15000});
     const party=new URL(host.url()).searchParams.get("party");
     const desc=(await host.locator(".party-visibility").innerText());
     if(!party||!desc.includes(visibility==="public"?"公开":"私密")||!desc.includes(mode==="text"?"文字房":"语音房"))throw Error("wrong party mode "+desc);
     await guest.goto(base+"/?party="+party+"&invite=1");
     await guest.getByRole("button",{name:mode==="text"?"加入文字房":"闭麦加入（只听）",exact:true}).click();
     await guest.locator(".party-lobby").waitFor({timeout:15000});
     await host.locator('.party-games button[data-game="ca"]').click();
     await host.locator(".party-detail .party-start-button").click();
     await Promise.all([host,guest].map(p=>p.locator(".ca-camp").waitFor({timeout:20000})));
     const room=new URL(host.url()).searchParams.get("room");
     if(!room||new URL(guest.url()).searchParams.get("room")!==room)throw Error("party guest joined a different subtable");
     if(await guest.getByRole("button",{name:createPattern}).count())throw Error("party guest can create from subtable");
     await guest.reload();await guest.locator(".ca-camp").waitFor({timeout:20000});
     if(new URL(guest.url()).searchParams.get("room")!==room||new URL(guest.url()).searchParams.get("party")!==party)throw Error("party reconnect changed table");
     if(await host.locator(".ca-seats>div").count()!==2)throw Error("party rejoin duplicated/lost seats");
     console.log(mode+" / "+visibility+" real party and reconnect PASS");count++;
   } finally{await hostContext.close();await guestContext.close();}
 }
 // The offline version shares the game components but must continue using
 // a local saved room rather than an online invitation.
 const offlineContext=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 try {
   const page=await offlineContext.newPage();
   await page.goto(base+"/offline/?game=ca");
   await page.getByPlaceholder("输入昵称").fill("离线入口");
   await page.getByRole("button",{name:"创建房间",exact:true}).click();
   await page.locator(".ca-camp").waitFor({timeout:20000});
   const url=page.url();
   if(!new URL(url).searchParams.get("room"))throw Error("offline create did not record room");
   await page.reload();await page.locator(".ca-camp").waitFor({timeout:20000});
   if(page.url()!==url||await page.getByRole("button",{name:"创建房间",exact:true}).count())throw Error("offline resume changed table");
   console.log("offline new room and resume PASS");count++;
 } finally {await offlineContext.close();}
 console.log("PASS invite entry checks:",count);
}finally{await browser.close()}
