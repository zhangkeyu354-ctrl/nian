import {chromium,type BrowserContext,type Page,type Locator} from "playwright";
import assert from "node:assert/strict";
import {mkdirSync,writeFileSync} from "node:fs";
import {rank,shows,type Card} from "../packages/scout/src/index.ts";
const base=process.env.ENTRY_TEST_URL!, out=process.env.SCOUT_EVIDENCE!;
assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(base)); mkdirSync(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.PW_CHROME,args:["--no-sandbox","--disable-background-timer-throttling","--disable-audio-output","--use-fake-ui-for-media-stream","--use-fake-device-for-media-stream"]});
const reports:any[]=[],errors:string[]=[];
const names=["阿锦","小栗","木瓜","小麦","豆沙"];
const button=(p:Page,n:string|RegExp)=>p.getByRole("button",{name:n,exact:typeof n==="string"});
const touchPages=new WeakSet<Page>();
const touch=async(p:Page)=>touchPages.has(p);
const click=async (p:Page,l:Locator)=>{
 if(await touch(p))await l.tap();
 else await l.click();
};
const shot=async(p:Page,file:string)=>{await p.screenshot({path:out+"/"+file+".png",animations:"disabled"})};
const alternateShot=async(p:Page,file:string,size:{width:number;height:number})=>{
 const old=p.viewportSize()!;await p.setViewportSize(size);
 try{await shot(p,file)}finally{await p.setViewportSize(old)}
};
const shotPhone=(p:Page,file:string)=>p.viewportSize()?.width===390&&p.viewportSize()?.height===844?shot(p,file):alternateShot(p,file,{width:390,height:844});
const desk=(p:Page)=>p.locator(".mc-layout");
const hand=(p:Page)=>p.locator(".mc-hand-card");
const stage=(p:Page)=>p.locator(".mc-stage-card");
const numbers=(p:Page,css:string)=>p.locator(css).evaluateAll(bs=>bs.map(b=>({id:b.getAttribute("data-id")??"",up:+b.getAttribute("data-up")!,down:+b.getAttribute("data-down")!})));
const body=async(p:Page)=>await p.locator(".mc-app").innerText().catch(()=>"(not mounted)");
async function boot(n:number,party:boolean){
 const ctx:BrowserContext[]=[],pages:Page[]=[];
 for(let i=0;i<n;i++){
  const vp=i===0?{width:1366,height:768}:i===1?{width:390,height:844}:i===2?{width:320,height:568}:i===3?{width:375,height:667}:{width:960,height:540};
  const c=await browser.newContext({viewport:vp,isMobile:i>0&&i<4,hasTouch:i>0&&i<4,reducedMotion:"no-preference"});
  await c.addInitScript(name=>{
   localStorage.setItem("party-name",name);localStorage.setItem("zl:nickname",name);localStorage.setItem("scout-sound","off");
   const original=Element.prototype.animate;
   Element.prototype.animate=function(...args){
    if((this as HTMLElement).dataset.scoutFx){
     const w=window as Window&{__scoutFx?:{fx:string;duration:number;at:number}[]};
     const configured=args[1];
     (w.__scoutFx??=[]).push({fx:(this as HTMLElement).dataset.scoutFx!,duration:typeof configured==="number"?configured:Number(configured?.duration),at:Math.round(performance.now())});
    }
    if(this.matches(".mc-flight")&&this.querySelector('[data-motion="public-recruit"]')){
     const d=document.documentElement.dataset;d.scoutPublicFlights=String(Number(d.scoutPublicFlights??"0")+1);
    }
    return original.apply(this,args);
   };
  },names[i]);
  const p=await c.newPage();if(i>0&&i<4)touchPages.add(p);p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(7800);ctx.push(c);pages.push(p)
 }
 const h=pages[0]!,g=pages[1]!,label=n+(party?"-party":"-room");
 try{
  if(party){
   await h.goto(base+"/?party=new");await h.locator(".party-lobby").waitFor();
   const code=new URL(h.url()).searchParams.get("party")!;
   for(let i=1;i<n;i++){await pages[i]!.goto(base+"/?party="+code);await pages[i]!.locator(".party-lobby").waitFor()}
   await h.locator('.party-games button[data-game="scout"]').click();
   if(n===2){await shotPhone(h,label+"-390-entry-host");await shotPhone(g,label+"-390-entry-guest")}
   await h.locator(".party-start-button").click();
   for(const p of pages){
    const mark=button(p,"我看懂了"),lobby=p.locator(".mc-lobby");
    await lobby.or(mark).first().waitFor();
    if(await mark.isVisible())await mark.click();
    await lobby.waitFor()
   }
  }else{
   await h.goto(base+"/");await button(h,/马戏星探/).first().click();await h.getByRole("dialog").getByRole("link",{name:"开房间"}).click();
   if(n===2){await h.getByLabel("你的昵称").waitFor();await shotPhone(h,label+"-390-entry-host")}
   await h.getByLabel("你的昵称").fill(names[0]!);await button(h,"创建马戏房").click();
   const code=(await h.getByTestId("scout-code").innerText()).trim();
   for(let i=1;i<n;i++){
    const p=pages[i]!;await p.goto(base+"/?game=scout&room="+code);
    if(n===2){await p.getByLabel("入座昵称").waitFor();await shotPhone(p,label+"-390-entry-guest")}
    await p.getByLabel("入座昵称").fill(names[i]!);await button(p,"加入本桌").click()
   }
  }
  for(let i=1;i<n;i++){await button(pages[i]!,"我准备好了").click()}
  if(n===2){await shotPhone(h,label+"-390-room-host");await shotPhone(g,label+"-390-room-guest")}
  await button(h,"开始演出").click(); for(const p of pages)await p.locator('.mc-layout[data-phase="orient"]').waitFor();
  return {h,pages,ctx}
 }catch(e){console.error("boot",n,party,await Promise.all(pages.map(body)));await Promise.all(ctx.map(c=>c.close()));throw e}
}
async function run(n:number,party:boolean){
 const {h,pages,ctx}=await boot(n,party);const label=n+(party?"-party":"-room"),m=pages[1]!;
 let turns=0,scouts=0,both=0,firstRoom=new URL(h.url()).searchParams.get("room"),previousParty=new URL(h.url()).searchParams.get("party");
 const seat=(i:number)=>pages[i]!;
 async function verifyGeometry(p:Page){
  const r=await p.evaluate(()=>{
   const a=document.querySelector(".mc-app")!,h=document.querySelector(".mc-hand")!;
   const btn=document.querySelector<HTMLButtonElement>(".mc-actions button")?.getBoundingClientRect();
   const card=document.querySelector(".mc-hand-card")?.getBoundingClientRect();
   const frame=a.closest(".party-game-frame")?.getBoundingClientRect();
   return {w:innerWidth,doc:document.documentElement.scrollWidth,app:a.scrollWidth,hand:h.scrollWidth,client:h.clientWidth,btn:btn?.height,card:card?.width,buttonTop:btn?.top,buttonBottom:btn?.bottom,bottom:Math.min(innerHeight,frame?.bottom??innerHeight),top:Math.max(0,frame?.top??0)}
  });
  assert(r.doc<=r.w+1&&r.app<=r.w+1,JSON.stringify(r));assert((r.card??0)>=44,JSON.stringify(r));assert((r.btn??44)>=44,JSON.stringify(r));
  if(r.w>=768){assert((r.buttonTop??r.top)>=r.top-1&&(r.buttonBottom??r.bottom)<=r.bottom+1,JSON.stringify(r))}
  return r
 };
 async function lock(round:number){
  const incoming=await numbers(m,".mc-hand-card");
  const count=n===3?12:n===5?9:11;assert.equal(incoming.length,count);
  await click(m,button(m,"整手掉转"));const reversed=await numbers(m,".mc-hand-card");
  assert.deepEqual(reversed,incoming.toReversed().map(c=>({id:c.id,up:c.down,down:c.up})));
  if(round===1){
   await shot(h,label+"-orientation-pc");await shot(m,label+"-orientation-mobile");
   if(n>=3)await shot(pages[2]!,label+"-orientation-320-touch");
  }
  await Promise.all(pages.map(p=>click(p,button(p,"锁定方向"))));
  await Promise.all(pages.map(p=>p.locator('.mc-layout[data-phase="play"]').waitFor()))
 }
 const placements:{w:number;h:number;bottom:number;frameBottom:number}[]=[];
 let publicFlights=0;
 async function testVisibleDock(p:Page,tail:number){
  const own=p.viewportSize()!;
  for(const size of [{width:320,height:568},{width:360,height:640},{width:375,height:667},{width:390,height:844},{width:844,height:390},{width:960,height:540},{width:1366,height:768}]){
   await p.setViewportSize(size);
   const rect=await p.evaluate(()=>{
    const dock=document.querySelector(".mc-command")!;
    const preview=dock.querySelector(".mc-dock-preview");
    const frame=document.querySelector<HTMLElement>(".party-game-frame");
    if(frame)frame.scrollTop=0;else window.scrollTo(0,0);
    const button=dock.querySelector<HTMLButtonElement>(".mc-actions .mc-primary")!;
    const b=button.getBoundingClientRect(),q=preview?.getBoundingClientRect();
    const r=frame?.getBoundingClientRect(),bottom=Math.min(innerHeight,r?.bottom??innerHeight),top=Math.max(r?.top??0,0);
    const hit=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);
    return {w:innerWidth,h:innerHeight,bottom:b.bottom,frameBottom:bottom,top,height:b.height,canHit:button.contains(hit),previewVisible:!!q&&q.top>=top-1&&q.bottom<=bottom+1,previewText:preview?.textContent};
   });
   assert(rect.canHit&&rect.previewVisible&&rect.height>=44&&rect.bottom<=rect.frameBottom+1&&rect.previewText?.includes("第 "+tail+" 个间隔"),JSON.stringify(rect));
   placements.push(rect);
   if(party&&n===2&&[320,360,375,844,960].includes(size.width))await shot(p,label+"-sticky-confirm-"+size.width);
  }
  await p.setViewportSize(own);
 }
 let slotOpensChecked=false,touchTripletChecked=false,keyRangeChecked=false,invalidReasonChecked=false;
 const railReceipts:any[]=[];let publicEnds=0;
 async function firstGapWithoutScrolling(p:Page){
  const pos=await p.evaluate(()=>{
   const rail=document.querySelector(".mc-hand")!,gap=rail.querySelector('[data-gap="0"]')!;
   const f=document.querySelector<HTMLElement>(".party-game-frame");
   if(f)f.scrollTop=0;else window.scrollTo(0,0);
   const g=gap.getBoundingClientRect(),r=rail.getBoundingClientRect(),d=document.querySelector(".mc-command")!.getBoundingClientRect();
   const hits=[g.top+3,g.top+g.height/2,g.bottom-3].map(y=>gap.contains(document.elementFromPoint(g.left+g.width/2,y)));
   return {w:innerWidth,h:innerHeight,top:g.top,bottom:g.bottom,railBottom:r.bottom,dockTop:d.top,hit:hits,scrollTop:f?.scrollTop??scrollY,x:g.left+g.width/2,y:g.top+g.height/2};
  });
  assert(pos.scrollTop===0&&pos.hit.every(Boolean)&&pos.railBottom<=pos.dockTop+1,JSON.stringify(pos));
  return pos
 }
 async function probeFirstSlots(p:Page){
  const own=p.viewportSize()!;
  for(const size of [{width:320,height:568},{width:360,height:640},{width:375,height:667},{width:390,height:844},{width:844,height:390},{width:960,height:540}]){
   await p.setViewportSize(size);
   const pos=await firstGapWithoutScrolling(p);railReceipts.push({phase:"first-offered-slot",...pos});
   if(party&&n===2)await shot(p,label+"-slot-firstscreen-"+size.width);
   if(await touch(p))await p.touchscreen.tap(pos.x,pos.y);else await p.mouse.click(pos.x,pos.y);
   await p.getByTestId("scout-command").getByText("插在第 1 个间隔",{exact:true}).waitFor();
   await click(p,button(p,"重选插位"));
  }
  await p.setViewportSize(own);
 }
 async function probe320TouchTriplet(p:Page,size:number){
  const old=p.viewportSize()!, revision=await desk(p).getAttribute("data-revision");await p.setViewportSize({width:320,height:568});
  await firstGapWithoutScrolling(p);
  const rail=p.getByTestId("scout-hand"),cdp=await p.context().newCDPSession(p);
  const target=(i:number)=>rail.locator('[data-gap="'+i+'"]');
  const swipe=async(delta:number)=>{
   const r=await rail.boundingBox();assert(r);
   const sign=Math.sign(delta),distance=Math.min(r.width-52,Math.max(28,Math.abs(delta)));
   const y=r.y+r.height/2,x=sign>0?r.x+r.width-26:r.x+26;
   await cdp.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
   for(let i=1;i<=8;i++){
    await cdp.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:x-sign*i*distance/8,y}]});
    await p.waitForTimeout(18);
   }
   await p.waitForTimeout(120);await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
   await p.waitForTimeout(180);
  };
  try{
   for(const i of [0,Math.floor(size/2),size]){
    for(let tries=0;tries<12;tries++){
     const t=await target(i).boundingBox(),r=await rail.boundingBox();assert(t&&r);
     if(t.x>=r.x-1&&t.x+t.width<=r.x+r.width+1)break;
     await swipe((t.x+t.width/2)-(r.x+r.width/2));
    }
    const hit=await target(i).evaluate(el=>{
     const b=el.getBoundingClientRect(),d=document.querySelector(".mc-command")!.getBoundingClientRect(),f=document.querySelector<HTMLElement>(".party-game-frame");
     const x=b.x+b.width/2,y=b.y+b.height/2;
     return {x,y,width:b.width,height:b.height,hit:el.contains(document.elementFromPoint(x,y)),bottom:b.bottom,dockTop:d.top,scrollTop:f?.scrollTop??scrollY};
    });
    assert(hit.hit&&hit.width>=44&&hit.height>=44&&hit.bottom<=hit.dockTop+1&&hit.scrollTop===0,JSON.stringify(hit));
    await p.touchscreen.tap(hit.x,hit.y);
    await p.getByTestId("scout-command").getByText("插在第 "+(i+1)+" 个间隔",{exact:true}).waitFor();
    assert.equal(await desk(p).getAttribute("data-revision"),revision,"挖角预览不能提前提交");
    railReceipts.push({phase:"actual-320-touch",index:i+1,...hit});
    if(i===size)await shot(p,label+"-320-actual-touch-tail");
    await click(p,button(p,"重选插位"));
   }
  }finally{await cdp.detach();await p.setViewportSize(old)}
 }
 const pick=async(p:Page,from:number,to:number)=>{
  await click(p,hand(p).nth(from));if(from!==to)await click(p,hand(p).nth(to))
 };
 async function verifyRecall(p:Page){
  const initial=await numbers(p,".mc-hand-card");await p.reload();await hand(p).first().waitFor();
  const brief=button(p,"我看懂了");
  if(await brief.isVisible())await click(p,brief);
  assert.deepEqual(await numbers(p,".mc-hand-card"),initial);
  if(!party){await p.evaluate(()=>localStorage.clear());await p.reload();await hand(p).first().waitFor();assert.deepEqual(await numbers(p,".mc-hand-card"),initial)}
 }
 try{
 const geometry=[];let scoutedFrame=false;
 for(let round=1;round<=n;round++){
  await lock(round);
  if(round===1){
   for(const p of pages)geometry.push(await verifyGeometry(p));
   await verifyRecall(m);
  }
  const beforeRoundTurn=turns;
  for(let t=0;t<250;t++){
   const phase=await desk(h).getAttribute("data-phase");
   if(phase!=="play")break;
   const active=await h.locator(".mc-seat.turn").getAttribute("data-seat");
   const player=seat(+active!);
   await player.getByText("轮到你",{exact:true}).waitFor();
   const handNow=await numbers(player,".mc-hand-card");const table=await numbers(player,".mc-stage-card");
   if(!keyRangeChecked&&player===h&&handNow.length>=4){
    await hand(player).first().focus();
    await player.keyboard.press("Shift+ArrowRight");await player.keyboard.press("Shift+ArrowRight");
    assert.equal(await player.locator(".mc-hand-card[aria-pressed=true]").count(),3);
    await player.keyboard.press("Shift+ArrowLeft");
    assert.equal(await player.locator(".mc-hand-card[aria-pressed=true]").count(),2);
    await player.keyboard.press("Escape");
    assert.equal(await player.locator(".mc-hand-card[aria-pressed=true]").count(),0);keyRangeChecked=true;
   }
   if(!invalidReasonChecked&&player===h){
    const bad=handNow.findIndex((_,i)=>i<handNow.length-1&&!rank(handNow.slice(i,i+2)));
    if(bad>=0){
     await pick(player,bad,bad+1);
     await player.getByText("选中的牌须同点数，或按顺序连续",{exact:true}).waitFor();
     assert.equal(await button(player,"演出").isEnabled(),false);
     await player.keyboard.press("Escape");invalidReasonChecked=true;
    }
   }
   const curr=shows(handNow,table), canScout=await button(player,/^挖角(?:\s*\d+券)?$/).isEnabled();
   let action="show",expectedPublicEnd:"左端"|"右端"|null=null;
   const oldVersion=await desk(h).getAttribute("data-revision");
   const watcher=player===h?m:h;
   const previousFlights=await watcher.evaluate(()=>Number(document.documentElement.dataset.scoutPublicFlights??"0"));
   if(canScout&&table.length&&(!curr.length||t%4===1||round===1&&scouts===0)){
    const end=t%2?"right":"left",slot=!scoutedFrame?handNow.length:Math.min(3,handNow.length);
    let isBoth=false, bothPlay:[number,number]|undefined;
    if(n>2&&await button(player,"挖角并演出").isEnabled()&&(t%3===0||scouts===0)){
     const c=table[end==="left"?0:table.length-1]!;
     const newHand=[...handNow.slice(0,slot),{id:c.id,up:c.down,down:c.up},...handNow.slice(slot)];
     const next=shows(newHand,end==="left"?table.slice(1):table.slice(0,-1));
     if(next.length){isBoth=true;bothPlay=next.at(-1)!}
    }
    await click(player,button(player,isBoth?"挖角并演出":/^挖角(?:\s*\d+券)?$/));
    await click(player,player.locator(".mc-stage-card[data-end]:enabled").nth(end==="right"&&table.length>1?1:0));
    await click(player,button(player,"换面"));
    if(!slotOpensChecked){await probeFirstSlots(player);slotOpensChecked=true}
    if(!touchTripletChecked&&await touch(player)){
     await probe320TouchTriplet(player,handNow.length);touchTripletChecked=true;
    }
    await click(player,button(player,"插在第 "+(slot+1)+" 个间隔"));
    const inserted=await player.locator(".mc-hand-card.inserted").boundingBox();
    const railBox=await player.getByTestId("scout-hand").boundingBox();
    assert(inserted&&railBox&&inserted.x>=railBox.x-1&&inserted.x+inserted.width<=railBox.x+railBox.width+1,
      JSON.stringify({inserted,railBox}));
    if(!scoutedFrame){
     scoutedFrame=true;
     await testVisibleDock(player,handNow.length+1);
     const wides=player.viewportSize()!.width>=768;
     await shot(player,label+"-scout-"+(wides?"pc":"mobile"));
     await alternateShot(player,label+"-scout-"+(wides?"mobile":"pc"),wides?{width:390,height:844}:{width:1366,height:768});
    }
    if(isBoth&&bothPlay){await pick(player,...bothPlay);await click(player,button(player,"确认挖角并演出"));both++;action="both"}
    else{await click(player,button(player,"确认挖角"));scouts++;action="scout";if(table.length>1)expectedPublicEnd=end==="left"?"左端":"右端"}
   }else{
    assert(curr.length>0,"no legal play");
    const row=t%3===0?curr.reduce((a,b)=>a[1]-a[0]>b[1]-b[0]?a:b):curr[0]!;
    await pick(player,...row);
    if(round===1&&t===0)await shot(player,label+"-show-selected");
    await click(player,button(player,"演出"));
   }
   await Promise.all(pages.map(p=>p.waitForFunction(r=>document.querySelector(".mc-layout")?.getAttribute("data-revision")!==r,oldVersion)));
   turns++;
   if(action!=="show"&&await desk(watcher).getAttribute("data-phase")==="play"){
    const current=await watcher.evaluate(()=>Number(document.documentElement.dataset.scoutPublicFlights??"0"));
    assert(current>previousFlights,"看台对手没见到公开挖角动效");publicFlights++;
    if(expectedPublicEnd){assert((await watcher.locator(".mc-event").innerText()).includes("从"+expectedPublicEnd+"取牌"));publicEnds++}
   }
   if(round===1&&t===0){
    await shot(h,label+"-show-pc");await shot(m,label+"-show-mobile");
    if(n===2){await shotPhone(h,label+"-390-play-host");await shotPhone(m,label+"-390-play-guest")}
   }
   if(t===249)throw Error("round did not terminate ("+action+")")
  }
  assert(turns>beforeRoundTurn);
  await h.getByTestId("scout-score").waitFor();
  if(round===1||round===n){await shot(h,label+"-score-"+round+"-pc");await shot(m,label+"-score-"+round+"-mobile")}
  if(n===2&&round===1){await shotPhone(h,label+"-390-round-score-host");await shotPhone(m,label+"-390-round-score-guest")}
  if(round===n){
   assert.equal(await h.getByRole("columnheader",{name:"总分",exact:true}).count(),0);
   if(n===2){await shotPhone(h,label+"-390-last-round-host");await shotPhone(m,label+"-390-last-round-guest")}
   await Promise.all(pages.map(p=>click(p,button(p,"看整局结果"))));
   await h.getByRole("columnheader",{name:"总分",exact:true}).waitFor();
   if(n===2){await shotPhone(h,label+"-390-summary-host");await shotPhone(m,label+"-390-summary-guest")}
  }
  if(round<n){await button(h,"开下一幕").click();await Promise.all(pages.map(p=>p.locator('.mc-layout[data-phase="orient"]').waitFor()))}
 }
 assert.equal(await desk(h).getAttribute("data-phase"),"over");
 if(!party){await button(h,"原房号再来一局").click();await h.locator(".mc-lobby").waitFor();assert.equal(new URL(h.url()).searchParams.get("room"),firstRoom)}
 else {
  assert.equal(new URL(h.url()).searchParams.get("party"),previousParty);
  const returnButton=h.getByRole("button",{name:/^派对房(?:\s|$)/});
  if(await returnButton.isVisible())await returnButton.click();
  else await h.locator(".party-game-back").click();
  await h.locator(".party-lobby").waitFor();
  assert.equal(new URL(h.url()).searchParams.get("party"),previousParty);
  await h.locator('.party-games button[data-game="scout"]').click();
  await h.locator(".party-start-button").click();
  const mark=button(h,"我看懂了"),lobby=h.locator(".mc-lobby");
  await lobby.or(mark).first().waitFor();
  if(await mark.isVisible())await mark.click();
  await lobby.waitFor();
 }
 const motion=await Promise.all(pages.map(p=>p.evaluate(()=>(window as Window&{__scoutFx?:unknown[]}).__scoutFx??[])));
 const row={n,party,turns,scouts,both,geometry,placements,railReceipts,publicFlights,publicEnds,keyRangeChecked,invalidReasonChecked,motion,firstRoom,previousParty};reports.push(row);console.log("PASS",JSON.stringify(row))
 }catch(e){await shot(h,label+"-failed-pc");await shot(m,label+"-failed-mobile");console.error(n,party,await body(h),await body(m));throw e}
 finally{await Promise.all(ctx.map(c=>c.close()))}
}
try{
 for(const v of process.argv.slice(2).length?process.argv.slice(2):["2","2p","3p","4","5p"]){await run(+v[0]!,v.endsWith("p"))}
 assert.deepEqual(errors,[]);
}finally{writeFileSync(out+"/report.json",JSON.stringify({reports,errors},null,2));await browser.close()}
