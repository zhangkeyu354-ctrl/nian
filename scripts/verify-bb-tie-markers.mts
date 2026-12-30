/** 第 8 关关系标记：真实房间、实际装备点击与多尺寸几何回归。仅在本机临时存档中预解锁装备。 */
import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { chromium, type Page } from "playwright";
import { apply, pairsFor, setup, viewFor } from "../packages/bomb-busters/src/engine.ts";
import { safeMove } from "../packages/bomb-busters/src/bot.ts";

const port=Number(process.env.BB_TIE_PORT || 5472),base="http://127.0.0.1:"+port,dir=mkdtempSync(join(tmpdir(),"bb-tie-proof-")),out="output/bb-tie-proof";
mkdirSync(out,{recursive:true});
const env={...process.env,PORT:String(port),HOST:"127.0.0.1",WT_DISABLE:"1",ASSET_CDN_BASE:"off",BB_PACE:"0.25",BB_DATA_DIR:join(dir,"bb"),PARTY_DATA_DIR:join(dir,"party"),DBD_DATA_DIR:join(dir,"dbd")};
let server:ChildProcess|undefined;
async function startServer(){
  server=spawn(process.execPath,["--import","tsx","apps/server/src/main.ts"],{env,stdio:"ignore"});
  for(let i=0;i<100;i++){try{if((await fetch(base+"/api/health?lite=1")).ok)return;}catch{}await new Promise(r=>setTimeout(r,150));}
  throw Error("isolated server did not start");
}
async function stopServer(){if(!server)return;const p=server;server=undefined;if(p.exitCode===null){const exit=new Promise(r=>p.once("exit",r));p.kill("SIGTERM");await exit;}}
const browser=await chromium.launch(process.env.PW_CHROME ? {executablePath:process.env.PW_CHROME} : {});
const errors:string[]=[];const allPages:Page[]=[];
const rng=(seed:number)=>(n:number)=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed/4294967296*n);};
const still=(p:Page)=>p.locator(".bb-table:not([data-playing])").waitFor({timeout:15000});
const shot=async(p:Page,n:string)=>{await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(280);await p.screenshot({path:out+"/"+n+".png",animations:"disabled"});};
async function page(name:string,width:number,height:number,reduce=false){
  const c=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:width<700,reducedMotion:reduce?"reduce":"no-preference",isMobile:width<700});
  const p=await c.newPage();allPages.push(p);p.setDefaultTimeout(14000);p.on("pageerror",e=>errors.push(name+":"+e.message));
  await p.addInitScript("try{localStorage.setItem('party-name',"+JSON.stringify(name)+")}catch{};globalThis.__bbPace=.15");
  return p;
}
type Mode="normal"|"text"|"voice";
type Created={mode:Mode;pages:Page[];code:string};
async function listenIfAsked(p:Page){
  const b=p.getByRole("button",{name:"闭麦加入（只听）",exact:true});
  if(await b.count() && await b.isVisible())await b.click();
}
async function make(mode:Mode):Promise<Created>{
  const dims=mode==="normal"?[[390,844],[360,640],[1366,768],[390,844],[390,844]]:[[390,844],[360,640],[844,390]];
  const names=["测试甲","测试乙","测试丙","测试丁","测试戊"];
  const pages=await Promise.all(dims.map(([w,h],i)=>page(names[i],w,h,i===1)));
  const [a,...guests]=pages;
  if(mode==="normal"){
    await a.goto(base+"/?game=bb");await a.locator(".bb-entry").waitFor();await a.locator(".bb-form input").first().fill(names[0]);await a.getByRole("button",{name:"开一桌"}).click();
    await a.getByTestId("bb-code").waitFor();const code=(await a.getByTestId("bb-code").textContent())!;
    for(const [i,p] of guests.entries()){await p.goto(base+"/?game=bb&room="+code);await p.locator(".bb-sit input").fill(names[i+1]);await p.locator(".bb-sit .bb-btn").click();await a.locator(".bb-people b").filter({hasText:names[i+1]}).waitFor();}
  }else{
    await a.goto(base+"/?party=new&choose=1");
    if(mode==="voice"){await a.locator(".entry-opt-voice").click();await a.getByRole("button",{name:"闭麦加入（只听）",exact:true}).click();}
    else await a.getByRole("button",{name:"创建文字房",exact:true}).click();
    await a.locator(".party-lobby").waitFor({timeout:20000});await listenIfAsked(a);
    const party=new URL(a.url()).searchParams.get("party")!;
    for(const p of guests){
      await p.goto(base+"/?party="+party+"&invite=1");
      const join=p.getByRole("button",{name:mode==="text"?"加入文字房":"闭麦加入（只听）",exact:true});await join.click();
      await p.locator(".party-lobby").waitFor({timeout:20000});await listenIfAsked(p);
    }
    await a.locator(".party-seat-strip .party-avatar-v2").nth(2).waitFor();
    const game=a.locator('.party-games button[data-game="bb"]');await game.scrollIntoViewIfNeeded();await game.click();
    await a.locator(".party-detail .party-start-button").click();
    for(const p of pages){const confirm=p.getByRole("button",{name:"我看懂了"});if(await confirm.count()&&await confirm.isVisible())await confirm.click();await p.locator(".bb-lobby").waitFor({timeout:20000});}
  }
  const code=(await a.getByTestId("bb-room").getAttribute("data-code"))!;
  for(const p of pages){await p.locator(".bb-people li:not(.add)").nth(pages.length-1).waitFor();assert.equal(await p.locator(".bb-people li:not(.add)").count(),pages.length);}
  return {mode,pages,code};
}
function fixture(room:Created) {
  const path=join(env.BB_DATA_DIR,room.code+".json"),file=JSON.parse(readFileSync(path,"utf8"));
  for(let seed=1;seed<100;seed++){
    const r=rng(seed),s=setup(room.pages.length,{mission:8,captain:0},r);
    for(let i=0;i<room.pages.length;i++)apply(s,i,{type:"READY"},r);
    for(let k=0;k<24 && s.ask;k++){const seat=s.ask.seat,m=safeMove(viewFor(s,seat),r);assert(m);apply(s,seat,m,r);}
    if(s.step!=="turn"||s.doer!==0)continue;
    const eq=pairsFor(s,0,true)[0],ne=pairsFor(s,0,false).find(x=>eq && x.every(y=>!eq.includes(y)));if(!eq||!ne)continue;
    s.gear=[{id:"12",open:true,used:false},{id:"1",open:true,used:false}];
    file.state=s;file.match=(file.match||0)+1;file.version++;file.updatedAt=Date.now();file.settings.mission=8;file.clock=null;
    writeFileSync(path,JSON.stringify(file));return {eq,ne};
  }throw Error("no legal M08 fixture");
}
async function chooseWire(p:Page,id:number){const l=p.locator('[data-wire="'+id+'"] .bb-body');await l.scrollIntoViewIfNeeded();const b=await l.boundingBox();assert(b);if((p.viewportSize()?.width??1366)<700) await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);else await p.mouse.click(b.x+b.width/2,b.y+b.height/2);}
async function go(p:Page){const button=p.getByTestId("bb-go");await button.click();const again=p.getByTestId("bb-rethink");if(await again.count()){await p.waitForTimeout(500);await button.click();}}
async function equip(p:Page,id:string){await still(p);await p.locator('.bb-gear[data-gear="'+id+'"]').click();await p.locator(".bb-gearcard ~ .main").click();}
async function geometry(p:Page, ids:[number,number], k:"eq"|"ne") {
  const tag=p.locator('[data-tie="'+ids.join("-")+'"][data-k="'+k+'"]').first();await tag.waitFor();
  await tag.scrollIntoViewIfNeeded();
  const m=await tag.evaluate((el,ids)=>{
    const row=el.closest(".bb-row")!, cards=ids.map(id=>row.querySelector('[data-wire="'+id+'"]')!.getBoundingClientRect());
    const [a,b]=cards,r=el.getBoundingClientRect(),h=row.getBoundingClientRect();
    const x=(r.left+r.right)/2,y=(r.top+r.bottom)/2;
    const clip=el.closest(".bb-stands,.bb-dock")!.getBoundingClientRect();
    return {err:Math.abs(x-(a.left+a.right+b.left+b.right)/4), rowBottom:h.bottom-r.bottom,
      noFaceOverlap:r.top-Math.max(a.bottom,b.bottom), 
      inView:r.top>=Math.max(0,clip.top)-1 && r.bottom<=Math.min(innerHeight,clip.bottom)+1 && r.left>=0 && r.right<=innerWidth,
      unobstructed:!!document.elementFromPoint(x,y)?.closest(".bb-row")?.isSameNode(row)};
  },ids);
  assert(m.err<=1&&m.rowBottom>=-1&&m.noFaceOverlap>=-1&&m.inView&&m.unobstructed,JSON.stringify({ids,k,m,size:p.viewportSize()}));
  return m.err;
}
try {
  await startServer(); const rooms:Created[]=[];
  for(const mode of ["normal","text","voice"] as const)rooms.push(await make(mode));
  await stopServer(); const fixtures=rooms.map(fixture);await startServer();
  for(const [j,room] of rooms.entries()){
    const {eq,ne}=fixtures[j],[actor,other]=room.pages;
    for(const p of room.pages){await p.reload();await still(p);}
    for(const [id,slots] of [["12",eq],["1",ne]] as const){await equip(actor,id);await chooseWire(actor,slots[0]);if(await actor.locator('[data-wire="'+slots[1]+'"]').getAttribute("data-state")!=="on")await chooseWire(actor,slots[1]);await go(actor);await still(actor);}
    let count=0,worst=0;
    for(const [idx,p] of [actor,other].entries()){
      for(const [w,h] of [[320,568],[360,640],[390,660],[390,844],[844,390],[1366,768]]){
        await p.setViewportSize({width:w,height:h});
        if(j===0&&idx===1){
          const edge=await p.locator(".bb-stands").evaluate((r,id)=>{
            r.scrollTop=0;
            const eq=r.querySelector('[data-tie="'+id+'"]')!,bottom=eq.getBoundingClientRect().bottom;
            const last=r.lastElementChild!,clip=r.getBoundingClientRect();
            return {last:last.contains(eq),overshoot:Math.round((bottom-Math.min(clip.bottom,innerHeight))*10)/10,overflow:r.scrollHeight-r.clientHeight};
          },eq.join("-"));
          assert(edge.last,"fixture should place this observer's mark in the bottommost rack");console.log("five-player last rack, no scroll",w,h,edge);
          if(w===390&&h>=660)assert(edge.overshoot<=1,"bottom marker should already be visible at this portrait size");
        }
        for(const [k,pair] of [["eq",eq],["ne",ne]] as const){worst=Math.max(worst,await geometry(p,pair,k));count++;}
        if(idx===1&&((w===390&&h===660)||(j===0&&(w===844||w===1366))))await shot(p,room.mode+"-mission8-"+w+"x"+h);
      }
    }
    await other.reload();await still(other);await geometry(other,eq,"eq");await geometry(other,ne,"ne");
    console.log("PASS",room.mode,{count,worst,reload:true});
    for(const p of room.pages)await p.context().close();
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close();await stopServer();}

