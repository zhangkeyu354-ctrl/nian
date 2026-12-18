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
async function person(n:string){const context=await browser.newContext({viewport:{width:390,height:844},locale:"zh-CN",reducedMotion:"reduce"});await context.addInitScript(k=>{localStorage.setItem("zl:nickname",k);localStorage.setItem("ca:sound","off")},n);const page=await context.newPage();page.setDefaultTimeout(8000);page.on("pageerror",e=>errors.push(n+"："+e.message));return page;}
async function play(mode:"普通"|"派对"){
 const p=await person("松林"),q=await person("溪流");const all=[p,q];
 const stages:any[]=[];
 async function capture(phase:string){for(const [w,h] of configs){await Promise.all(all.map(async (x,i)=>{await x.setViewportSize({width:w,height:h});await x.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const ui=await x.evaluate(()=>{
 const buttons=[...document.querySelectorAll<HTMLButtonElement>(".ca-world button")].filter(b=>b.getClientRects().length&&!b.closest("dialog:not([open])"));const short=buttons.filter(b=>b.getBoundingClientRect().height<43.95).map(b=>b.textContent?.trim());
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
 await turn.locator(".ca-offer:enabled").nth(made%4).click();const spots=turn.locator("[data-open]");await spots.first().waitFor();
 const pos=await spots.evaluateAll(els=>els.map((e,i)=>({i,part:e.getAttribute("data-open")!.split(",").map(Number)})).sort((a,b)=>Math.abs(a.part[0])+Math.abs(a.part[1])+Math.abs(a.part[0]+a.part[1])-Math.abs(b.part[0])-Math.abs(b.part[1])-Math.abs(b.part[0]+b.part[1]))[0].i);
 await spots.nth(pos).click();await turn.getByRole("button",{name:/顺时针旋转/}).click();await turn.getByRole("button",{name:"去放动物",exact:true}).click();const targets=turn.locator("[data-target=true]");if(await targets.count()){await targets.first().click();await turn.getByRole("button",{name:"确认安置",exact:true}).click();placed++}else{await turn.getByRole("button",{name:"放归动物",exact:true}).click();await turn.getByRole("button",{name:"确认放归",exact:true}).click();returned++}
 made++;if(made===8)await capture("对局");
 }
 await Promise.all(all.map(x=>x.locator(".ca-result").waitFor()));const a=await p.locator(".ca-score-list summary").allTextContents(),b=await q.locator(".ca-score-list summary").allTextContents();assert.deepEqual(a,b);await capture("结算");
 if(mode==="普通"){await p.getByRole("button",{name:"再来一局",exact:true}).click();await Promise.all(all.map(x=>x.locator(".ca-camp").waitFor()))}
 const bad=stages.filter(s=>s.off||s.short.length||s.hit.length);results.push({mode,made,placed,returned,ranking:a,measurements:stages,issues:bad});console.log(JSON.stringify({mode,made,placed,returned,ranking:a,bad:bad.map(s=>[s.phase,s.viewport,s.seat,s.short,s.hit,s.off])}));
 }catch(e){console.error(mode,await read(p),await read(q));await Promise.allSettled(all.map((x,i)=>x.screenshot({path:join(dir,"故障-"+mode+"-"+i+".png")})));throw e}finally{await Promise.all(all.map(x=>x.context().close()))}
}
try {const mode=process.env.CA_ROOM_MODE;if(mode!=="party")await play("普通");if(mode!=="ordinary")await play("派对");console.log("运行时异常",errors);assert.equal(errors.length,0)}finally{writeFileSync(join(dir,"结果.json"),JSON.stringify({results,errors},null,2));await browser.close()}
