// Real browser rooms, no fixtures, timer manipulation, or socket injection.
// Start the built server; JX_URL=http://127.0.0.1:3000 PW_CHROME=/usr/bin/chromium node --import tsx scripts/verify-jx-voting.ts
import { chromium, type BrowserContext, type Page } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
const url = process.env.JX_URL ?? "http://127.0.0.1:3000";
const out = process.env.SHOTS ?? "/tmp/jx-vote-qa";
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.PW_CHROME,headless:true,args:["--disable-dev-shm-usage"]});
const dims = [[360,640],[390,844],[844,390],[1366,768]], names=["小禾","云朵","松子","小夏"];
const modes=(process.env.JX_MODES??"standard,ordinary,text,voice").split(",");
const opt=".jx-topic-ballot button[aria-pressed]", main=".jx-main > .jx-dock .jx-main-btn:not([disabled])";
const faults:string[]=[], checks:string[]=[];
function log(s:string){checks.push(s);console.log(s)}
const jump=(p:Page,path:string)=>p.goto(url+path,{waitUntil:"domcontentloaded"});
const screens=(ps:Page[],name:string)=>Promise.all(ps.map((p,i)=>p.screenshot({path:out+"/"+name+"-"+dims[i].join("x")+".png"})));
async function inspect(p:Page,sel:string){
  const v=await p.locator(sel).evaluate(el=>{
    const b=el.getBoundingClientRect(), W=document.documentElement.clientWidth, H=innerHeight;
    const cropped=[...el.querySelectorAll<HTMLElement>("button,button span,strong,h2,small")].filter(x=>x.clientWidth&&x.scrollWidth>x.clientWidth+2);
    return {clipped:cropped.map(x=>x.textContent),x:b.x,y:b.y,r:b.right,b:b.bottom,w:W,h:H,doc:document.documentElement.scrollWidth,duplicate:document.querySelectorAll(".jx-seats>li").length};
  });
  assert.equal(v.duplicate,4,"4 original seats");assert.equal(v.clipped.length,0,JSON.stringify(v));assert(v.doc<=v.w+1&&v.r<=v.w+1&&v.x>=-1&&v.b<=v.h+1&&v.y>=-1,JSON.stringify(v));
}
async function choice(p:Page,i:number){await p.locator(opt).nth(i).click();await p.locator(opt+":nth-child("+(i+1)+')[aria-pressed="true"]').waitFor()}
async function start(room:string,ps:Page[]){
 const h=ps[0],party=room==="text"||room==="voice";
 if(!party){
   await jump(h,"/?game=jx"); await h.locator(".jx-form input").first().fill(names[0]);await h.getByRole("button",{name:"创建房间",exact:true}).click();
   const code=(await h.locator(".jx-code b").innerText()).trim();
   for(const [i,p] of ps.entries()) if(i){
     await jump(p,"/?game=jx&room="+code);await p.locator(".jx-form input").first().fill(names[i]);await p.getByRole("button",{name:/坐进房间/}).click();await p.locator(".jx-lobby").waitFor();
   }
 }else{
   await jump(h,"/?party=new&choose=1");
   const type=room==="voice"?"语音房":"文字房";await h.getByRole("radio",{name:new RegExp(type)}).check();
   await h.getByRole("button",{name:room==="text"?"创建文字房":"闭麦加入（只听）",exact:true}).click();
   await h.locator(".party-lobby").waitFor();
   const code=new URL(h.url()).searchParams.get("party");assert(code);
   for(const p of ps.slice(1)){
     await jump(p,"/?party="+code+"&invite=1");await p.getByRole("button",{name:room==="text"?"加入文字房":"闭麦加入（只听）",exact:true}).click();
     await p.locator(".party-lobby").waitFor();
   }
   await Promise.all(ps.map(p=>p.locator(".party-visibility").filter({hasText:type}).waitFor()));
   await h.locator('.party-games button[data-game="jx"]').click();
   const detail=h.locator(".party-detail");
   assert.equal(await detail.getByRole("radio",{name:"轮流选题"}).getAttribute("aria-checked"),"true");
   await detail.getByRole("radio",{name:"全员投票"}).click();await detail.locator(".party-start-button").click();
   await Promise.all(ps.map(p=>p.locator(".jx-lobby,.phase-choose").first().waitFor()));
   if(!await h.locator(".jx-lobby").count()){await Promise.all(ps.map(p=>p.locator(".phase-choose").waitFor()));return;}
 }
 await Promise.all(ps.map(p=>p.locator(".jx-lobby").waitFor()));
 assert.equal(await h.getByRole("radio",{name:party?"全员投票":"轮流选题"}).getAttribute("aria-checked"),"true");
 assert.equal(await ps[1].getByRole("radio",{name:"全员投票"}).count(),0,"non-host cannot edit");
 if(room!=="standard"){
   await h.getByRole("radio",{name:"全员投票"}).click();
   await Promise.all(ps.slice(1).map(p=>p.locator(".jx-lobby").getByText("选题方式：全员投票",{exact:true}).waitFor()));
 }
 for(const p of ps){const r=p.getByRole("button",{name:"我准备好了",exact:true});if(await r.count())await r.click()}
 await h.locator(".jx-dock").getByRole("button",{name:"开始",exact:true}).click();
 await Promise.all(ps.map(p=>p.locator(".phase-choose").waitFor()));
}
async function write(ps:Page[],t:number){
  await Promise.all(ps.map(async(p,i)=>{
    const words=t===0?[i<2?"土豆":"西红柿",i<2?"番茄":"马铃薯",["黄瓜","香蕉","茄子","豆角"][i]]:[0,1,2].map(k=>"答案"+t+i+k);
    for(const w of words){await p.locator("button.jx-cell.empty:not(.draft)").first().click();await p.locator(".jx-field input").fill(w)}
    await p.locator(main).click();
  }));
}
async function choose(ps:Page[],room:string,t:number){
 await Promise.all(ps.map(p=>p.locator(opt).nth(9).waitFor()));const rows=await Promise.all(ps.map(p=>p.locator(opt+" span:last-child").allTextContents()));
 assert.equal(new Set(rows[0]).size,10);for(const row of rows)assert.deepEqual(row,rows[0]);
 if(!t){
   await Promise.all(ps.map(p=>inspect(p,".jx-topic-ballot")));
   await Promise.all(ps.map(async p=>{for(let n=0;n<10;n++)await p.locator(opt).nth(n).click({trial:true})}));
   for(let n=0;n<10;n++)await choice(ps[0],n);
   await ps[1].locator(".jx-poll-count").filter({hasText:"1/4"}).waitFor();
   assert.equal(await ps[1].locator(opt+'[aria-pressed="true"]').count(),0);
   const seatBefore=await ps[0].locator(".jx-seats .me button").getAttribute("data-seat");
   await ps[0].reload({waitUntil:"domcontentloaded"});await ps[0].locator(opt+'[aria-pressed="true"]').waitFor();assert.equal(await ps[0].locator(opt).nth(9).getAttribute("aria-pressed"),"true");assert.equal(await ps[0].locator(".jx-seats .me button").getAttribute("data-seat"),seatBefore);assert.equal(await ps[0].locator(".jx-roundcard").count(),0,"refresh with a saved ballot must not replay the round intro");
   await Promise.all(ps.map(p=>p.locator(".jx-roundcard").waitFor({state:"hidden"})));
   await Promise.all(ps.map(p=>p.locator(".jx-poll-scroll").evaluate(e=>e.scrollTop=0)));
   await screens(ps,room+"-topics");
   await ps[0].setViewportSize({width:375,height:667});await inspect(ps[0],".jx-topic-ballot");await ps[0].screenshot({path:out+"/"+room+"-topics-375x667.png"});await ps[0].setViewportSize({width:360,height:640});
 }
 await choice(ps[0],8);await choice(ps[1],8);await choice(ps[2],2);await ps[3].locator(opt).nth(8).click();
 await Promise.all(ps.map(p=>p.locator(".phase-write .jx-topic h2").filter({hasText:rows[0][8]}).waitFor()));
 log(room+" topic "+(t+1)+": 10 identical options; 3:1 selected #9 ("+rows[0][8]+")");
}
async function play(room:string){
 const ctx:BrowserContext[]=[], ps:Page[]=[];
 try{
  for(const [i,[width,height]] of dims.entries()){
   const c=await browser.newContext({viewport:{width,height},hasTouch:i<3,isMobile:i<3});ctx.push(c);
   await c.addInitScript((nick)=>{localStorage.setItem("zl:nickname",nick)},names[i]);
   const p=await c.newPage();ps.push(p);p.setDefaultTimeout(8500);p.setDefaultNavigationTimeout(30000);p.on("pageerror",e=>faults.push(room+":"+e.message));
   p.on("console",m=>{if(m.type()==="error"&&!/failed to load resource|favicon|404|network is unreachable/i.test(m.text()))faults.push(room+":"+m.text())});
  }
  await start(room,ps);log(room+" entered with 4 separate browser contexts");
  if(room==="standard"){
   const lists=await Promise.all(ps.map(p=>p.locator(".jx-options button").count())),able=await Promise.all(ps.map(p=>p.locator(".jx-options button:enabled").count()));
   assert.deepEqual(lists,[3,3,3,3]);assert.deepEqual([...able].sort(),[0,0,0,3]); const i=able.indexOf(3);await ps[i].locator(".jx-options button").first().click();await Promise.all(ps.map(p=>p.locator(".phase-write").waitFor()));log("standard: 1 chooser + 3 watchers; 3 topics; real choice accepted");return;
  }
  await choose(ps,room,0);
  if(room!=="ordinary")return;
  await write(ps,0);await choose(ps,room,1);await write(ps,1);await choose(ps,room,2);await write(ps,2);
  await Promise.all(ps.map(p=>p.locator(".phase-call").waitFor()));const caller=(await Promise.all(ps.map(p=>p.locator(".jx-cell.hot").count()))).findIndex(n=>n>0);assert(caller>=0);
  const exact=caller^1, left=[0,1,2,3].filter(i=>i!==caller&&i!==exact),c=ps[caller],manual=ps[left[0]],denied=ps[left[1]];
  await c.locator('.jx-cell[data-cell="0"]').click();await c.locator(main).click();
  await ps[exact].locator(".jx-claims .auto").waitFor();
  for(const [n,p] of [manual,denied].entries()){await p.locator('.jx-cell.hot[data-cell="'+(n+1)+'"]').click();await p.locator(main).click()}
  for(const p of ps)await p.getByRole("button",{name:"看完了，继续",exact:true}).click();
  await Promise.all(ps.map(p=>p.locator(".jx-claim-votes").waitFor()));
  await Promise.all(ps.map(p=>inspect(p,".jx-claim-votes")));
  assert.deepEqual(await Promise.all(ps.map(p=>p.locator(".jx-claim-votes li").count())),[2,2,2,2]);
  const actualSeats=await Promise.all(ps.map(p=>p.locator(".jx-seats .me button").getAttribute("data-seat")));
  for(const i of left)assert.equal(await ps[i].locator('[data-claim-seat="'+actualSeats[i]+'"] button').count(),0,"own claim cannot vote");
  const row=(i:number,j:number)=>ps[i].locator('[data-claim-seat="'+actualSeats[j]+'"]');
  await row(caller,left[0]).getByRole("button",{name:"不算",exact:true}).click();
  await row(caller,left[0]).getByRole("button",{name:"算一样",exact:true}).click();
  await c.reload({waitUntil:"domcontentloaded"});await row(caller,left[0]).locator('button[aria-pressed="true"]').waitFor();
  assert.equal(await row(caller,left[0]).locator('button[aria-pressed="true"]').innerText(),"算一样");
  await screens(ps,"ordinary-claims");
  for(const j of left)for(const [idx,i] of [0,1,2,3].filter(i=>i!==j).entries()){
   const yes=j===left[0]?idx!==2:idx===0;const button=row(i,j).getByRole("button",{name:yes?"算一样":"不算",exact:true});if(await button.getAttribute("aria-pressed")!=="true")await button.click();
  }
  await c.locator(".jx-show.many").waitFor();await c.locator(".jx-show .jx-verdict").filter({hasText:"3 个人都写了，各加 1 分"}).waitFor();
  await ps[caller].locator('.jx-cell.circle[data-cell="0"]').waitFor();await ps[exact].locator('.jx-cell.circle[data-cell="0"]').waitFor();await manual.locator('.jx-cell.circle[data-cell="1"]').waitFor();await denied.locator('.jx-cell.open[data-cell="2"]').waitFor();
  log("ordinary round 1: literal match automatic; two independent manual claims 2:1 and 1:2; no self-vote, changed vote retained on reload; caller + literal + accepted gain 1 each, rejected cell still open.");
 }catch(e){
  console.error("FAILED room",room,String(e));await Promise.allSettled(ps.map(async (p,i)=>{writeFileSync(out+"/FAIL-"+room+"-"+i+".txt",(await p.locator("body").innerText()).slice(0,3000));await p.screenshot({path:out+"/FAIL-"+room+"-"+i+".png"})}));throw e;
 }finally{await Promise.all(ctx.map(c=>c.close()))}
}
try{log("Chromium "+browser.version()+"; 360x640,390x844,844x390,1366x768");for(const r of modes)await play(r);assert.deepEqual(faults,[]);log("PASS: no browser JS errors");}finally{writeFileSync(out+"/report-"+modes.join("-")+".json",JSON.stringify({checks,faults},null,2));await browser.close()}
