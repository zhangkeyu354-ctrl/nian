/** Local-only real browser walk. No direct engine calls or injected game positions. */
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve,join } from "node:path";
import { chromium } from "playwright";
const base=process.env.ENTRY_TEST_URL??"http://127.0.0.1:3400";
assert(["127.0.0.1","localhost","[::1]"].includes(new URL(base).hostname),"只允许本地验收");
const dir=resolve(process.env.CA_SCREEN_DIR??"docs/audit/screens/ca");mkdirSync(dir,{recursive:true});
const configs:[[number,number],...[number,number][]]=[[390,844],[390,753],[360,640],[844,390],[1366,768]];
const browser=await chromium.launch({executablePath:process.env.PW_CHROME,headless:true,args:["--no-sandbox","--no-zygote","--disable-dev-shm-usage"]});
const errors:string[]=[], results:unknown[]=[];
async function person(n:string){const context=await browser.newContext({viewport:{width:390,height:844},locale:"zh-CN",reducedMotion:"reduce"});await context.addInitScript(k=>{localStorage.setItem("zl:nickname",k);localStorage.setItem("ca:sound","off")},n);const page=await context.newPage();page.setDefaultTimeout(8000);page.on("pageerror",e=>errors.push(n+"："+e.message));page.on("console",m=>{if(m.type()==="error")errors.push(n+"："+m.text()+" "+(m.location().url??""))});return page;}
async function play(mode:"普通"|"派对"){
 const p=await person("松林"),q=await person("溪流");const all=[p,q];
 const stages:any[]=[], hitSizes:{step:number;w:number;h:number;minW:number;minH:number}[]=[], gestures:{kind:string;ok:boolean}[]=[];
 async function choose(page:typeof p,selector:string,step:number,forceLens:boolean){
  const board=page.locator(".ca-map-frame>svg"),list=page.locator(selector);
  await list.first().waitFor();
  const cells=await list.evaluateAll(nodes=>nodes.map((n,i)=>{const b=n.getBoundingClientRect(),x=(b.left+b.right)/2,y=(b.top+b.bottom)/2;const top=document.elementFromPoint(x,y);const v=n.closest("svg[viewBox]")!.getBoundingClientRect();return {i,w:b.width,h:b.height,hit:!!top&&n.contains(top),d:Math.hypot(x-(v.left+v.right)/2,y-(v.top+v.bottom)/2)};}));
  const viewport=page.viewportSize()!,minW=Math.min(...cells.map(c=>c.w)),minH=Math.min(...cells.map(c=>c.h));hitSizes.push({step,w:viewport.width,h:viewport.height,minW,minH});assert(minW>=44&&minH>=44,"点选栖息地不足44像素："+JSON.stringify({viewport,minW,minH}));
  const pick=cells.filter(c=>c.hit).sort((a,b)=>a.d-b.d)[0];
  if(pick&&!forceLens){await list.nth(pick.i).click();return}
  await page.getByRole("button",{name:"展开大地图",exact:true}).click();const dialog=page.locator("dialog.ca-immersive[open]");await dialog.waitFor();
  if(forceLens){const before=await board.locator(":scope > g.ca-map-drawer-clearance > g[transform]").getAttribute("transform");await page.getByRole("button",{name:"放大地图",exact:true}).click();const zoomed=await board.locator(":scope > g.ca-map-drawer-clearance > g[transform]").getAttribute("transform");assert.notEqual(zoomed,before);
   const rect=await board.boundingBox();assert(rect);const x=rect.x+rect.width*.35,y=rect.y+rect.height*.48;await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+39,y+18,{steps:6});await page.mouse.up();const dragged=await board.locator(":scope > g.ca-map-drawer-clearance > g[transform]").getAttribute("transform");assert.notEqual(dragged,zoomed);gestures.push({kind:"大地图放大及实际指针拖动",ok:true});}
  const next=dialog.getByRole("button",{name:"下一个可选位置"}),previous=dialog.getByRole("button",{name:"上一个可选位置"});if(cells.length===1){assert(await next.isDisabled()&&await previous.isDisabled(),"单个合法位置仍提示可以切换")}else await next.click();await dialog.getByRole("button",{name:selector==="[data-open]"?/选这里拼地/:/选这里安置/}).click();assert.equal(await dialog.count(),0);
 }

 async function capture(phase:string){for(const [w,h] of configs){await Promise.all(all.map(async (x,i)=>{await x.setViewportSize({width:w,height:h});await x.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const ui=await x.evaluate(()=>{
 const buttons=[...document.querySelectorAll<HTMLButtonElement>(".ca-world button")].filter(b=>b.getClientRects().length&&!b.closest("dialog:not([open])")&&(!b.closest("details:not([open])")||b.closest("details:not([open])")?.querySelector(":scope>summary")?.contains(b)));const short=buttons.filter(b=>b.getBoundingClientRect().height<43.95).map(b=>b.textContent?.trim());
 const board=document.querySelector(".ca-map-frame")?.getBoundingClientRect();const off=document.documentElement.scrollWidth>innerWidth+1;
 const hit=buttons.filter(b=>{if(b.disabled)return false;let t=b.getBoundingClientRect(),x=(t.left+t.right)/2,y=(t.top+t.bottom)/2;if(y<=0||y>=innerHeight||x<=0||x>=innerWidth)return false;const top=document.elementFromPoint(x,y);return !!top&&!b.contains(top)}).map(b=>b.textContent?.trim());
 return {off,short,hit,board:board&&{w:Math.round(board.width),h:Math.round(board.height)}}});const shot=mode+"-"+phase+"-"+(i?"玩家":"房主")+"-"+w+"x"+h+".png";await x.screenshot({path:join(dir,shot),timeout:10000});stages.push({phase,viewport:[w,h],seat:i,shot,...ui});
 }))}await Promise.all(all.map(x=>x.setViewportSize({width:390,height:844})))}
 async function read(x:typeof p){return (await x.locator(".ca-result,.ca-camp,.ca-desk,.ca-empty,.ca-journey,.party-lobby,.ca-toast").allInnerTexts()).join("\n").slice(0,700)}
 try{
 if(mode==="普通"){await p.goto(base+"/?game=ca");await p.getByRole("button",{name:"创建房间",exact:true}).click();await p.locator(".ca-camp").waitFor();const c=new URL(p.url()).searchParams.get("room");assert(c);await q.goto(base+"/?game=ca");await q.getByLabel("已有房间号").fill(c);await q.getByRole("button",{name:"加入房间",exact:true}).click();await q.locator(".ca-camp").waitFor();}
 else{await p.goto(base+"/?party=new");await p.locator(".party-lobby").waitFor();const c=new URL(p.url()).searchParams.get("party");assert(c);await q.goto(base+"/?party="+c);await q.locator(".party-lobby").waitFor();await p.locator(".party-games button[data-game=ca]").click();await p.locator(".party-detail .party-start-button").click();await Promise.all(all.map(async x=>{try{await x.getByRole("button",{name:"我看懂了",exact:true}).click({timeout:2400})}catch{}}));}
 await Promise.all(all.map(x=>x.locator(".ca-camp").waitFor()));await q.waitForFunction(()=>document.querySelector(".ca-seats")?.textContent?.includes("溪流"));
 if(mode==="派对"){await p.getByRole("button",{name:"标准玩法 · 调整",exact:true}).click();await p.getByRole("button",{name:"家庭玩法",exact:true}).click();await p.getByRole("button",{name:"使用这个玩法",exact:true}).click()}
 await capture("候场");await p.getByRole("button",{name:"开始探访",exact:true}).click();await Promise.all(all.map(x=>x.locator(".ca-desk").waitFor()));
 await q.reload();await q.locator(".ca-desk").waitFor();await q.getByRole("button",{name:"计分卡",exact:true}).click();await q.locator("dialog[open]").waitFor();await q.getByRole("button",{name:"关闭面板"}).click();
 let made=0,placed=0,returned=0;
 while(made<40){const i=made%2;let turn=all[i];if(!(await turn.locator(".ca-offer:enabled").count())){const candidate=await Promise.any(all.map(async x=>{await x.locator(".ca-offer:enabled").first().waitFor({timeout:3500});return x}));turn=candidate}
 if([0,15,29].includes(made))await turn.setViewportSize({width:360,height:640});else if([12,30].includes(made))await turn.setViewportSize({width:844,height:390});
 await turn.locator(".ca-offer:enabled").nth(made%4).click();await choose(turn,"[data-open]",made,[0,15,29,30].includes(made));
 await turn.getByRole("button",{name:/顺时针旋转/}).click();await turn.locator('[data-ca-next="animal"]').click();const targets=turn.locator("[data-target=true]");
 if(await targets.count())await choose(turn,"[data-target=true]",made,made%5===0);
 const send=turn.locator("[data-ca-submit]");await send.waitFor();const put=(await send.innerText()).includes("安置");await send.click();if(put)placed++;else returned++;

 made++;if(made===8)await capture("对局");
 }
 await Promise.all(all.map(x=>x.locator(".ca-result").waitFor()));const a=await p.locator(".ca-score-list summary").allTextContents(),b=await q.locator(".ca-score-list summary").allTextContents();assert.deepEqual(a,b);await capture("结算");
 const card=p.locator(".ca-score-list > details").first();await card.locator("summary").click();const terrain=card.locator(".ca-result-terrain");await terrain.first().waitFor();
 const info=await terrain.evaluateAll(nodes=>nodes.map((el,i)=>({i,desc:el.getAttribute("aria-label")??""})));
 const records=info.map(row=>({...row,n:Number(row.desc.match(/最大连片 (\d+) 块/)?.[1]??0)})).sort((x,y)=>y.n-x.n);assert(records[0].n>0);
 await terrain.nth(records[0].i).click();await p.locator(".ca-final-map").waitFor();const lit=await p.locator(".ca-final-map .ca-corridor-outline").count();assert.equal(lit,records[0].n,"最终地图中的真实高亮须逐块对应最大连片分数");
 assert((await p.locator(".ca-final-map .ca-corridor-caption").innerText()).includes(String(lit)+" 块"));await p.getByLabel("关闭面板").click();
 assert.match(await p.locator(".ca-result-last").innerText(),/最后一手：[\s\S]+(安置|放归)/);
 gestures.push({kind:"从真实结算进入最大连片地图，逐块与得分相符（"+lit+"块）",ok:true});
 if(mode==="普通"){await p.getByRole("button",{name:"再来一局",exact:true}).click();await Promise.all(all.map(x=>x.locator(".ca-camp").waitFor()))}
 if(mode==="派对"){await p.locator(".party-result summary").click();await p.getByRole("button",{name:"同一批人再来",exact:true}).click();await Promise.all(all.map(async x=>{const brief=x.getByRole("button",{name:"我看懂了",exact:true});try{await brief.click({timeout:900})}catch{}await x.locator(".ca-camp").waitFor()}));assert.match(await p.locator(".ca-camp").innerText(),/家庭玩法/)}
 const bad=stages.filter(s=>s.off||s.short.length||s.hit.length);results.push({mode,made,placed,returned,ranking:a,measurements:stages,hitSizes,gestures,issues:bad});console.log(JSON.stringify({mode,made,placed,returned,ranking:a,minHex:Math.min(...hitSizes.map(x=>x.minW)),bad:bad.map(s=>[s.phase,s.viewport,s.seat,s.short,s.hit,s.off])}));assert.equal(bad.length,0,'控件被遮、小于44px或发生横向溢出');
 }catch(e){console.error(mode,await read(p),await read(q));await Promise.allSettled(all.map((x,i)=>x.screenshot({path:join(dir,"故障-"+mode+"-"+i+".png")})));throw e}finally{await Promise.all(all.map(x=>x.context().close()))}
}
try {const mode=process.env.CA_ROOM_MODE;if(mode!=="party")await play("普通");if(mode!=="ordinary")await play("派对");console.log("运行时异常",errors);assert.equal(errors.length,0)}finally{writeFileSync(join(dir,"结果.json"),JSON.stringify({results,errors},null,2));await browser.close()}
