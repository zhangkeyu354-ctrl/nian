/** Targeted browser proof for issue #5400. Real sockets and actual click controls;
 * only the disposable saved starting position is prepared with unlocked equipment. */
import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { chromium, type Page } from "playwright";
import { apply, blockAt, blockOwn, leftAt, postable, setup, standOf, valOf, viewFor, type Move, type State } from "../packages/bomb-busters/src/engine.ts";
import { safeMove } from "../packages/bomb-busters/src/bot.ts";

const port=Number(process.env.BB_AID_PORT || 5397),base="http://127.0.0.1:"+port,dir=mkdtempSync(join(tmpdir(),"bb-aid-proof-")),out="output/bb-aid-proof";
mkdirSync(out,{recursive:true});
const env={...process.env,PORT:String(port),HOST:"127.0.0.1",WT_DISABLE:"1",ASSET_CDN_BASE:"off",BB_PACE:"0.25",BB_DATA_DIR:join(dir,"bb"),PARTY_DATA_DIR:join(dir,"party"),DBD_DATA_DIR:join(dir,"dbd")};
let server:ChildProcess|undefined;
async function startServer(){
  server=spawn(process.execPath,["--import","tsx","apps/server/src/main.ts"],{env,stdio:"ignore"});
  for(let i=0;i<100;i++){try{if((await fetch(base+"/api/health?lite=1")).ok)return;}catch{}await new Promise(r=>setTimeout(r,150));}
  throw Error("isolated server did not start");
}
async function stopServer(){if(!server)return;const p=server;server=undefined;if(p.exitCode===null){const exit=new Promise(r=>p.once("exit",r));p.kill("SIGTERM");await exit;}}
const browser=await chromium.launch();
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
  const dims=mode==="normal"?[[390,844],[360,640],[1366,768]]:[[390,844],[360,640],[844,390]];
  const names=["测试甲","测试乙","测试丙"];
  const pages=await Promise.all(dims.map(([w,h],i)=>page(names[i],w,h,i===1)));
  const [a,b,c]=pages;
  if(mode==="normal"){
    await a.goto(base+"/?game=bb");await a.locator(".bb-entry").waitFor();await a.locator(".bb-form input").first().fill(names[0]);await a.getByRole("button",{name:"开一桌"}).click();
    await a.getByTestId("bb-code").waitFor();const code=(await a.getByTestId("bb-code").textContent())!;
    for(const [i,p] of [b,c].entries()){await p.goto(base+"/?game=bb&room="+code);await p.locator(".bb-sit input").fill(names[i+1]);await p.locator(".bb-sit .bb-btn").click();await a.locator(".bb-people b").filter({hasText:names[i+1]}).waitFor();}
  }else{
    await a.goto(base+"/?party=new&choose=1");
    if(mode==="voice"){await a.locator(".entry-opt-voice").click();await a.getByRole("button",{name:"闭麦加入（只听）",exact:true}).click();}
    else await a.getByRole("button",{name:"创建文字房",exact:true}).click();
    await a.locator(".party-lobby").waitFor({timeout:20000});await listenIfAsked(a);
    const party=new URL(a.url()).searchParams.get("party")!;
    for(const p of [b,c]){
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
  for(const p of pages){await p.locator(".bb-people li:not(.add)").nth(2).waitFor();assert.equal(await p.locator(".bb-people li:not(.add)").count(),3);}
  return {mode,pages,code};
}
function legal(s:State,seat:number,hit:boolean):{own:number;target:number;val:number}|null{
  for(const own of leftAt(s,seat))if(own.c==="b"&&!own.flip&&!blockOwn(s,seat,own)){
    for(const st of s.stands)if(st.seat!==seat)for(const w of st.wires)if(w.c==="b"&&!w.cut&&!blockAt(s,seat,w.id)&&(w.v===own.v)===hit)return {own:own.id,target:w.id,val:own.v};
  }return null;
}
function cutMove(m:{own:number;target:number;val:number}):Move{return{type:"CUT",own:m.own,val:m.val,at:[m.target]};}
function prepare(room:Created){
  const path=join(env.BB_DATA_DIR,room.code+".json"),file=JSON.parse(readFileSync(path,"utf8"));
  assert.equal(file.players.length,3);let used:{s:State;post:number;val:number;tagText:string;radar:number;miss:ReturnType<typeof legal>;cut:ReturnType<typeof legal>;cutSeat:number;yes:boolean[]}|undefined;
  for(let seed=1;seed<100&&!used;seed++){
    const count=room.mode==="text", r=rng(seed),s=setup(3,{mission:count?24:4,captain:0},r);
    // Complete real setup through the public engine; fixture only pre-opens gear 4/8.
    for(let i=0;i<3;i++)apply(s,i,{type:"READY"},r);
    for(let k=0;k<12&&s.ask;k++){const seat=s.ask.seat,move=safeMove(viewFor(s,seat),r);assert(move);apply(s,seat,move,r);}
    if(s.step!=="turn"||s.doer!==0)continue;
    const post=postable(s,0).find(id=>standOf(s,id)===s.players[0].stands[1]);
    if(post===undefined)continue;
    const val=s.stands[standOf(s,post)].wires.find(w=>w.id===post)!.v;
    if(room.mode!=="voice"&&!count&&s.tokens[val]<1)continue;
    if(count){
      // Mission 24 allows a post-it on an already cut wire; arrange a prior
      // revealed pair in this disposable checkpoint to reproduce that case.
      const target=s.stands.flatMap(st=>st.wires).find(w=>w.id!==post&&w.c==="b"&&w.v===val&&!w.cut&&!w.tags.length);
      if(!target)continue;
      s.stands[standOf(s,post)].wires.find(w=>w.id===post)!.cut=true;target.cut=true;
    }
    if(room.mode==="voice"){ // explicit exhausted-stock fixture, not a new gameplay rule
      s.tokens[val]=0;
    }
    s.gear=[{id:"4",open:true,used:false},{id:"8",open:true,used:false}];
    const radar=Array.from({length:12},(_,i)=>i+1).find(n=>{
      const scans=s.players[0].stands.map(k=>s.stands[k].wires.some(w=>!w.cut&&w.c==="b"&&w.v===n&&!w.x&&!w.flip));
      return scans[0]!==scans[1]&&s.players.some((_,i)=>i!==0&&!leftAt(s,i).some(w=>w.c==="b"&&w.v===n&&!w.flip&&!w.x));
    });if(radar===undefined)continue;
    const sim=structuredClone(s);apply(sim,0,{type:"GEAR",id:"4",slots:[post]},r);apply(sim,0,{type:"GEAR",id:"8",val:radar},r);
    const yes=sim.events.findLast(e=>e.t==="radar")!.yes as boolean[];
    const miss=legal(sim,0,false);if(!miss)continue;apply(sim,0,cutMove(miss),r);
    if(sim.step!=="turn"||sim.doer===0)continue;
    const cutSeat=sim.doer,cut=legal(sim,cutSeat,true);if(!cut)continue;
    // Keep the demonstration post-it wire uncut by the final pair.
    if(cut.own===post||cut.target===post)continue;
    used={s,post,val,tagText:count?"×"+s.stands[standOf(s,post)].wires.filter(w=>w.c==="b"&&w.v===val&&!w.flip).length:String(val),radar,miss,cut,cutSeat,yes};
  }
  assert(used,"deterministic equipment fixture not found");file.state=used.s;file.match=(file.match||0)+1;file.version++;file.updatedAt=Date.now();file.settings.mission=used.s.id;file.clock=null;
  writeFileSync(path,JSON.stringify(file));return used;
}
async function chooseWire(p:Page,id:number){const l=p.locator('[data-wire="'+id+'"] .bb-body');await l.scrollIntoViewIfNeeded();const b=await l.boundingBox();assert(b);if((p.viewportSize()?.width??1366)<700) await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);else await p.mouse.click(b.x+b.width/2,b.y+b.height/2);}
async function go(p:Page){const button=p.getByTestId("bb-go");await button.click();const again=p.getByTestId("bb-rethink");if(await again.count()){await p.waitForTimeout(500);await button.click();}}
async function equip(p:Page,id:string){await still(p);await p.locator('.bb-gear[data-gear="'+id+'"]').click();await p.locator(".bb-gearcard ~ .main").click();}
async function checkMark(p:Page,f:ReturnType<typeof prepare>,spoken:boolean){
  const row=p.getByTestId("bb-post-result");await row.waitFor();assert.equal(await row.getAttribute("data-wire-id"),String(f.post));
  const tile=p.locator('[data-wire="'+f.post+'"]');
  if(spoken){assert.equal(await row.getAttribute("data-spoken"),"true");assert.equal(await tile.locator(".bb-tags").count(),0);assert.equal(await tile.locator("..").getAttribute("data-postit"),null);}
  else {await tile.locator(".bb-tags").waitFor();assert.equal(await tile.locator(".bb-tags").textContent(),f.tagText);if(f.s.id===24)assert.equal(await tile.getAttribute("data-cut"),"true");assert.equal(await tile.locator("..").getAttribute("data-postit"),"true");}
}
async function checkRadar(p:Page,f:ReturnType<typeof prepare>){const r=p.getByTestId("bb-radar-result");await r.waitFor();assert.equal(await r.locator(".bb-radar-seat").count(),3,"no rack-level marker");const pairs=await r.locator(".bb-radar-seat").evaluateAll(es=>es.map(e=>e.getAttribute("data-has")==="yes"));assert.deepEqual(pairs,f.yes);assert((await r.textContent())!.includes("雷达 "+f.radar));}
async function checkLog(p:Page,actor:number){await p.getByTestId("bb-record-button").click();const log=p.getByTestId("bb-records");await log.waitFor();const miss=log.locator('[data-event="miss"]').first();await miss.waitFor();assert.equal(await miss.getAttribute("data-actor"),String(actor));assert((await miss.locator(".bb-log-player").textContent())!.includes("测试甲"));await miss.locator(".bb-log-place").waitFor();assert((await miss.locator(".bb-log-place").textContent())!.includes("左起第"));return log;}
try{
  await startServer();const rooms:Created[]=[];for(const mode of ["normal","text","voice"] as const)rooms.push(await make(mode));
  await stopServer();const fixtures=rooms.map(prepare);await startServer();
  for(const [j,room] of rooms.entries()){
    const f=fixtures[j],[a,b,c]=room.pages,spoken=room.mode==="voice";
    for(const p of room.pages){await p.reload();await p.locator(".bb-table").waitFor({timeout:25000});await still(p);}
    await equip(a,"4");await chooseWire(a,f.post);await go(a);
    for(const [i,p] of room.pages.entries()){await still(p);await checkMark(p,f,spoken);await shot(p,room.mode+"-post-"+i);}
    await equip(a,"8");await a.locator(".bb-vals button").filter({hasText:new RegExp("^"+f.radar+"$")}).click();await go(a);
    for(const [i,p] of room.pages.entries()){await still(p);await checkRadar(p,f);await shot(p,room.mode+"-radar-"+i);}
    await b.reload();await still(b);await checkMark(b,f,spoken);await checkRadar(b,f);assert.equal(await b.locator(".bb-return").count(),0);
    if(room.mode==="normal"){const watcher=await page("观战",390,844,true);await watcher.goto(base+"/?game=bb&room="+room.code);await still(watcher);await checkRadar(watcher,f);await checkMark(watcher,f,false);await shot(watcher,"normal-spectator");await watcher.context().close();}
    await chooseWire(a,f.miss!.own);await chooseWire(a,f.miss!.target);await go(a);
    for(const [i,p] of room.pages.entries()){await still(p);await checkRadar(p,f);const log=await checkLog(p,0);await shot(p,room.mode+"-miss-log-"+i);await p.getByRole("dialog",{name:"本局拆弹记录"}).getByRole("button",{name:"关闭",exact:true}).click();}
    const cutter=room.pages[f.cutSeat];await chooseWire(cutter,f.cut!.own);await chooseWire(cutter,f.cut!.target);await go(cutter);
    for(const p of room.pages){await still(p);await p.getByTestId("bb-radar-result").waitFor({state:"detached"});await p.getByTestId("bb-post-result").waitFor({state:"detached"});if(!spoken)await p.locator('[data-wire="'+f.post+'"] .bb-tags').waitFor();}
    console.log("PASS",room.mode,"three live clients, correct note wire, radar per seat, refresh, failure retains marker, true cut clears and log attribution");
    for(const p of room.pages)await p.context().close();
  }
  const p=await page("公告",390,844);await p.goto(base+"/");await p.getByTestId("hall-notices").waitFor();await p.locator("#boot").waitFor({state:"detached"});await p.getByTestId("hall-notices").click();await p.getByRole("heading",{name:"炸弹克星：装备提示与拆弹记录更清楚"}).waitFor();await shot(p,"hall-announcement");await p.context().close();
  assert.deepEqual(errors,[]);
}catch(e){for(const [i,p] of allPages.entries())if(!p.isClosed())await p.screenshot({path:out+"/error-"+i+".png"}).catch(()=>{});throw e;}
finally{await browser.close();await stopServer();}
