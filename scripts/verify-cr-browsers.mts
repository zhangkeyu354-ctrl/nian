import {chromium} from "playwright";
import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
const BASE=process.env.CR_VERIFY_URL??"http://127.0.0.1:3400", out=process.env.CR_VERIFY_OUT??"../cr-evidence";
await mkdir(out,{recursive:true});
const b=await chromium.launch({executablePath:process.env.CHROMIUM??"/usr/bin/chromium",headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
const mode=process.env.CR_PARTY==="1";
const phone=process.env.CR_EVIDENCE_390==="1";
const sizes=[phone?{width:390,height:844}:{width:1366,height:768},{width:390,height:844}];
const contexts=await Promise.all(sizes.map(viewport=>b.newContext({viewport,isMobile:phone,hasTouch:phone,...(process.env.CR_RECORD?{recordVideo:{dir:out,size:viewport}}:{})})));
const [a,g]=await Promise.all(contexts.map(c=>c.newPage()));const errors:string[]=[];
for(const p of [a,g]){p.on("pageerror",e=>errors.push(e.message));p.on("console",m=>{if(m.type()==="error")errors.push(m.text());});}
const shot=async(name:string)=>{for(const [i,p] of [a,g].entries()){assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,"no horizontal scroll");await p.screenshot({path:out+"/"+name+"-"+(i?"phone-guest":"desktop-host")+".png",fullPage:!phone,animations:"disabled"});}};
const btn=(p:typeof a,label:string)=>p.getByRole("button",{name:label,exact:true});
const tap=async(p:typeof a,label:string)=>btn(p,label).click({timeout:8000});
try{
 if(mode){
   await contexts[0].addInitScript(()=>localStorage.setItem("party-name","阿央"));
   await contexts[1].addInitScript(()=>localStorage.setItem("party-name","小满"));
   await a.goto(BASE+"/?party=new");
   await a.locator(".party-lobby").waitFor();
   await a.locator('.party-games button[data-game="cr"]').click();
   await a.locator(".party-detail").waitFor();
   const partyCode=new URL(a.url()).searchParams.get("party");
   if(phone){
    await g.goto(BASE+"/?party="+partyCode);await g.locator(".party-lobby").waitFor();
    // Non-host cannot open the host-only picker. Keep the exact screen a guest sees before host starts.
    await shot("01-entry");
   }else await a.screenshot({path:out+"/01-entry-desktop-host.png"});
   await a.locator('.party-detail .party-start-button').click();
   await a.getByText("门铃响了。").waitFor();
   if(!phone)await g.goto(BASE+"/?party="+new URL(a.url()).searchParams.get("party"));
   await g.getByText("门铃响了。").waitFor();
 }else{
   for(const p of [a,g]){await p.goto(BASE+"/?game=cr");await p.getByRole("heading",{name:"胡闹咖啡厅",exact:true}).waitFor();}
   await shot("01-entry");
   await tap(a,"创建普通房");await a.waitForURL(/room=/);await g.goto(a.url());
   for(const [p,name] of [[a,"阿央"],[g,"小满"]] as const){await p.getByLabel("昵称",{exact:true}).fill(name);await tap(p,"加入房间");}
 }
 await shot("02-lobby");
 await a.getByRole("checkbox").click();
 await a.waitForFunction(()=>document.querySelector(".cr-lobby input[type=checkbox]")?.checked);
 await tap(a,"开门营业");
 const occupied=new Set<number>();
 for(const [p,cell] of [[g,15],[a,4],[g,12],[a,1]] as const){
  if(p===a&&cell===1)await a.getByRole("button",{name:/^杯 2/}).click();
  await p.locator(".cr-cell").nth(cell).click({timeout:8000});occupied.add(cell);
 }
 await shot("03-board");
 if(!mode)for(const v of [{width:360,height:640},{width:844,height:390}]){
   await g.setViewportSize(v);
   assert.equal(await g.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   await g.screenshot({path:out+"/03-board-"+v.width+"x"+v.height+".png",fullPage:true});
 }
 await g.setViewportSize(sizes[1]);
 // Start with coffee in cup one; pick another coffee with the pawn on caramel along a two-step path, then put it in cup two.
 await tap(a,"2");await a.locator(".cr-cell").nth(2).click();await a.locator(".cr-cell").nth(3).click();await shot("04-route");
 await tap(a,"走这条路");await btn(a,"完成分杯").waitFor();await a.getByRole("button",{name:/^杯 2/}).click();await tap(a,"加一份咖啡豆");await shot("05-cups");await tap(a,"完成分杯");
 await a.getByRole("button",{name:/^杯 1/}).click();
 await a.locator('[data-cr-stage="order"]').waitFor();
 let deliveries=0;
 const easy=a.locator(".cr-ticket").filter({hasText:"晨雾浓缩"});
 if(await easy.count()){if(!await easy.first().isVisible())await tap(a,"查看全部");await easy.first().click();await a.getByRole("button",{name:/^送出 杯\d · /}).click();await g.locator('.cr-service-note[data-source="0"][data-served="1"]').waitFor();deliveries=1;}
 else{
  // With a fair two-player start the host could have the second easy recipe. Keep the cup and retry a delivery on the next turn after obtaining water.
  await tap(a,"不出单并结束回合");
 }
 await shot("06-after-first");
 if(mode){
   const spectator=await (await b.newContext({viewport:{width:360,height:640}})).newPage();
   await spectator.context().addInitScript(()=>localStorage.setItem("party-name","来迟的客人"));
   await spectator.goto(BASE+"/?party="+new URL(a.url()).searchParams.get("party"));
   await spectator.locator(".party-wait").waitFor({timeout:10000});await spectator.context().close();
 }
 await g.reload();await g.getByText("轮到你了",{exact:false}).first().waitFor();

 for(let t=0;t<46;t++){
  if(await a.locator(".cr-close").isVisible())break;
  const act=t%2===0?g:a;
  await act.getByText("轮到你了",{exact:false}).or(act.locator(".cr-close")).first().waitFor({timeout:8000});
  if(await act.locator(".cr-close").isVisible())break;
  let cell: number|undefined;
  if(act===a&&deliveries===0){
   await tap(act,"2");
   for(const c of [7,6,2,0,5,8,9])if(await act.locator(".cr-cell").nth(c).isEnabled()){cell=c;break;}
  }
  const board=act.locator(".cr-cell");
  if(cell===undefined){for(let i=0;i<16;i++)if(await board.nth(i).isEnabled()&&!await board.nth(i).locator(".cr-meeple").count()){cell=i;break;}}
  assert.notEqual(cell,undefined);
  await board.nth(cell!).click();
  if(!await btn(act,"走这条路").isEnabled()){
   for(let i=0;i<16;i++)if(await board.nth(i).isEnabled()&&!await board.nth(i).locator(".cr-meeple").count()){await board.nth(i).click();break;}
  }
  await tap(act,"走这条路");await btn(act,"完成分杯").waitFor();
  const water=act.getByRole("button",{name:"加一份水",exact:true});
  if(act===a&&deliveries===0&&await water.count())await water.click();
  await tap(act,"完成分杯");await act.locator('[data-cr-stage="order"]').waitFor();
  const short=act.locator(".cr-ticket").filter({hasText:"吧台短萃"});
  if(act===a&&deliveries===0&&await short.count()){
   if(!await short.first().isVisible())await tap(act,"查看全部");
   await short.first().click();
   if(await act.getByRole("button",{name:/^送出 杯\d · /}).count()){await act.getByRole("button",{name:/^送出 杯\d · /}).click();deliveries++;await shot("07-delivered");}
   else await tap(act,"不出单并结束回合");
  }else await tap(act,"不出单并结束回合");
 }
 await a.locator(".cr-close").waitFor({timeout:6000});await g.locator(".cr-close").waitFor({timeout:6000});await shot("08-settlement");
 assert.ok(deliveries>0,"must actually deliver a drink");
 if(mode){
   await a.locator(".party-result summary").click({timeout:10000});
   await tap(a,"同一批人再来");await g.getByText("门铃响了。").waitFor();await shot("09-rematch");
   await a.locator(".party-back-mini").click();await g.locator(".party-lobby").waitFor();
 }else{
   await tap(a,"留在这家店，再来一局");await g.getByText("门铃响了。").waitFor();await shot("09-rematch");
 }
 assert.deepEqual(errors,[]);console.log({room:a.url().split("room=").at(-1),deliveries,errors});
}finally{await Promise.all(contexts.map(c=>c.close()));await b.close();}
