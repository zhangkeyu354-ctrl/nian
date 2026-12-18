import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
const base = process.env.ENTRY_TEST_URL ?? "http://127.0.0.1:3416";
const out = process.env.PKM_DISSOLVE_SCREEN_DIR;
const expected = process.env.PKM_DISSOLVE_EXPECT ?? "after";
assert.equal(new URL(base).hostname, "127.0.0.1");
assert(out); mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.PW_CHROME,args:["--no-sandbox"]});
const results=[], errors=[];
const button=(p,name)=>p.getByRole("button",{name,exact:true});
async function persona(name, width, height){
 const c=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true});
 await c.addInitScript(v=>{localStorage.setItem("zl:nickname",v);localStorage.setItem("pkm:sound","off");},name);
 const p=await c.newPage();p.setDefaultTimeout(11000);
 p.on("pageerror",e=>errors.push(name+"："+e.message));
 p.on("console",e=>{if(e.type()==="error")errors.push(name+"："+e.text());});
 return {p,c};
}
async function observe(page){
 const panel=page.locator(".pkm-paper.pkm-waiting").filter({hasText:"房主已经解散本桌。"});
 await panel.waitFor();
 const paragraph=panel.locator("p").filter({hasText:"房主已经解散本桌。"});
 const status=(await paragraph.count()) ? paragraph : panel;
 const hint=await status.evaluate(el=>{
   const panel=el.closest(".pkm-paper");
   const c=getComputedStyle(el).color,b=getComputedStyle(panel).backgroundColor;
   const luminance=s=>{
     let colors=s.match(/\d+(?:\.\d+)?/g).slice(0,3).map(x=>Number(x)/255);
     return colors.map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((t,x,i)=>t+x*[.2126,.7152,.0722][i],0);
   };
   const a=luminance(c),l=luminance(b);
   const home=document.querySelector(".pkm-paper.pkm-waiting a[href='/']");
   const box=home.getBoundingClientRect();
   const hit=document.elementFromPoint(box.x+box.width/2,box.y+box.height/2);
   return {color:c,background:b,contrast:(Math.max(a,l)+.05)/(Math.min(a,l)+.05),
     openDialog:document.querySelector(".pkm-world dialog[open] h2")?.textContent??null,
     phase:document.querySelector(".pkm-world").dataset.pkmPhase,
     focused:document.activeElement?.textContent?.trim().slice(0,30),
     homeHit:!!hit && home.contains(hit),homeHeight:box.height,homeBottom:box.bottom,
     homeInViewport:box.top>=0&&box.bottom<=innerHeight,overflow:document.documentElement.scrollWidth-innerWidth};
 });
 return hint;
}
async function run(stage,w,h,guestHasDialog){
 const label=stage+"-"+w+"x"+h+(guestHasDialog?"-双端原有弹窗":"");
 const [host,guest]=await Promise.all([persona("房主小光",w,h),persona("训练家小岚",w,h)]);
 let H=host.p,G=guest.p;
 try{
   await H.goto(base+"/?game=pkm");
   await button(H,"开房间").click();
   await H.getByTestId("pkm-waiting").waitFor();
   const code=new URL(H.url()).searchParams.get("room");
   assert(code);
   await G.goto(H.url());
   await button(G,"用这个昵称入座").click();
   await G.getByTestId("pkm-waiting").waitFor();
   if(stage==="对局中"){
     for(const p of [H,G])await button(p,"我准备好了").click();
     await H.getByLabel("先手玩家").selectOption({label:"房主小光"});
     await button(H,"开始游戏").click();
     await Promise.all([H,G].map(p=>p.getByTestId("pkm-table").waitFor()));
   }
   if(guestHasDialog){
     await button(G,"更多").click();
     await button(G,"规则").click();
     await G.getByRole("dialog",{name:"怎么玩"}).waitFor();
   }
   await button(H,"更多").click();
   await button(H,"房间菜单").click();
   if(!guestHasDialog){
     H.once("dialog", d=>d.dismiss());
     await button(H,"解散房间").click();
     assert(await H.getByRole("dialog",{name:"房间菜单"}).isVisible());
     assert((await (await H.request.get(base+"/api/find-room?code="+code)).json()).games.includes("pkm"),"取消解散应该保留房号");
   }
   H.once("dialog",d=>d.accept());
   await button(H,"解散房间").click();
   const [a,b] = await Promise.all([observe(H),observe(G)]);
   const locate=await (await H.request.get(base+"/api/find-room?code="+code)).json();
   assert(!locate.games?.includes("pkm"),"服务器找房已清除");
   results.push({label, host:a, guest:b,roomCodeCleared:true});
   console.log(label,JSON.stringify({host:a,guest:b,roomCodeCleared:true}));
   await H.screenshot({path:join(out,label+"-房主.png"),animations:"disabled"});
   await G.screenshot({path:join(out,label+"-客人.png"),animations:"disabled"});
   if(expected==="before"){
     assert(a.openDialog==="房间菜单"&&!a.homeHit,JSON.stringify(a));
     if(stage==="对局中")assert(b.contrast<1.15,JSON.stringify(b));
     if(guestHasDialog)assert(b.openDialog==="怎么玩"&&!b.homeHit,JSON.stringify(b));
   }else{
     for(const value of [a,b])assert(value.openDialog===null&&value.phase==="closed"&&value.contrast>=4.5&&value.homeHit&&value.homeInViewport&&value.homeHeight>=44&&value.overflow<=1,JSON.stringify(value));
     assert(await H.getByRole("heading",{name:"房间已解散",exact:true}).evaluate(e=>e===document.activeElement),"关闭提示拿到键盘/读屏焦点");
     await Promise.all([H,G].map(p=>p.getByRole("link",{name:"回桌游大厅",exact:true}).click()));
     await Promise.all([H,G].map(p=>p.waitForURL(u=>u.pathname==="/"&&!u.search)));
   }
 }finally {await Promise.all([host.c.close(),guest.c.close()]);}
}
try{
 await run("对局中",390,753,false);
 await run("候场",360,640,false);
 await run("对局中",844,390,true);
 assert.deepEqual(errors,[]);
}finally{
 writeFileSync(join(out,"普通房解散前后.json"),JSON.stringify({results,errors},null,2)+"\n");
 await browser.close();
}
