// Verify the player-facing timing picker, server snapshot and phase clocks.
// Three genuine browser seats in each ordinary/text/voice room. Closed microphone only.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:net";
import { chromium, type Page } from "playwright";
import { CZ_DEFAULT_TIMING, type CzSnapshot, type CzTiming } from "../packages/shared/src/cz-protocol.ts";

const temp=mkdtempSync(join(tmpdir(),"cz-timing-browser-")), out=process.env.CZ_TIMING_OUT??join(temp,"shots");
mkdirSync(out,{recursive:true});
const reservation=createServer().listen(0,"127.0.0.1");await once(reservation,"listening");
const port=(reservation.address() as {port:number}).port;reservation.close();await once(reservation,"close");
const base="http://127.0.0.1:"+port;
const server=spawn(process.execPath,["--import","tsx","apps/server/src/main.ts"],{
  env:{...process.env,PORT:String(port),HOST:"127.0.0.1",DBD_DATA_DIR:join(temp,"data"),CZ_DATA_DIR:join(temp,"cz"),PARTY_DATA_DIR:join(temp,"party"),WT_DISABLE:"1"},stdio:["ignore","ignore","inherit"],
});
const browser=await chromium.launch(process.env.PW_CHROME?{executablePath:process.env.PW_CHROME}:{});
const errors:string[]=[];
const sizes=[{width:360,height:640},{width:390,height:844},{width:844,height:390},{width:1366,height:768}];
const pairs:CzTiming[]=[{clueSeconds:60,guessSeconds:90},{clueSeconds:90,guessSeconds:180},{clueSeconds:120,guessSeconds:60},{clueSeconds:180,guessSeconds:120}];
const get=(p:Page)=>p.evaluate(()=>JSON.parse((window as unknown as {render_game_to_text?:()=>string}).render_game_to_text?.()??"null")) as Promise<CzSnapshot|null>;
const waitTiming=(p:Page,value:CzTiming)=>p.waitForFunction(v=>{
  const s=JSON.parse((window as unknown as {render_game_to_text?:()=>string}).render_game_to_text?.()??"null");
  return s?.timing?.clueSeconds===v.clueSeconds&&s?.timing?.guessSeconds===v.guessSeconds;
},value);
const waitPhase=(p:Page,phase:string)=>p.waitForFunction(v=>{
  return JSON.parse((window as unknown as {render_game_to_text?:()=>string}).render_game_to_text?.()??"null")?.view?.phase===v;
},phase);
const waitSeat=(p:Page,n=3)=>p.waitForFunction(n=>{
  const s=JSON.parse((window as unknown as {render_game_to_text?:()=>string}).render_game_to_text?.()??"null");
  return s?.mySeat&&s.players.length>=n;
},n);
async function person(i:number){
  const c=await browser.newContext({viewport:sizes[1],isMobile:true,hasTouch:true});
  await c.addInitScript(n=>{localStorage.setItem("zl:nickname",n);localStorage.setItem("party-name",n);},"限时玩家"+i);
  const p=await c.newPage();p.setDefaultTimeout(25_000);p.on("pageerror",e=>errors.push(e.message));return p;
}
async function make(pp:Page[], mode:string){
  const [h,...guests]=pp;
  if(mode==="ordinary"){
    await h.goto(base+"/?game=cz",{waitUntil:"domcontentloaded"});
    await h.getByRole("button",{name:"创建新房间",exact:true}).click();
    await h.waitForURL(/game=cz&room=[A-Z2-9]{4}/);
    for(const [i,p] of pp.entries()){
      if(i)await p.goto(h.url(),{waitUntil:"domcontentloaded"});
      await p.getByTestId("cz-name").fill("限时玩家"+i);
      await p.getByTestId("cz-claim").click();
      await waitSeat(p,1);
    }
  }else{
    await h.goto(base+"/?party=new&choose=1",{waitUntil:"domcontentloaded"});
    if(mode==="voice")await h.locator(".entry-opt-voice").click();
    await h.getByRole("button",{name:mode==="voice"?"闭麦加入（只听）":"创建文字房",exact:true}).click();
    await h.locator(".party-lobby").waitFor();
    const code=new URL(h.url()).searchParams.get("party");
    for(const p of guests){
      await p.goto(base+"/?party="+code+"&invite=1&mode="+mode,{waitUntil:"domcontentloaded"});
      const join=p.getByRole("button",{name:mode==="voice"?"闭麦加入（只听）":"加入文字房",exact:true});
      await join.or(p.locator(".party-lobby")).waitFor();
      if(await join.isVisible())await join.click();
      await p.locator(".party-lobby").waitFor();
    }
    if(mode==="voice")for(const p of pp){
      const listen=p.getByRole("button",{name:"闭麦加入（只听）",exact:true});
      if(await listen.isVisible())await listen.click();
    }
    await h.locator('.party-games button[data-game="cz"]').click();
    await h.locator(".party-detail .party-start-button").click();
    for(const p of pp)await p.getByRole("button",{name:"我看懂了"}).click({timeout:2500}).catch(()=>{});
  }
  for(const p of pp){await waitSeat(p);await p.getByTestId("cz-timing").waitFor();await waitTiming(p,CZ_DEFAULT_TIMING);}
}
async function assertLayout(p:Page,host:boolean,tag:string) {
  const picker=p.getByTestId("cz-timing");
  await picker.scrollIntoViewIfNeeded();
  const report=await picker.evaluate(el=>{
    const bounds=el.getBoundingClientRect();
    const buttons=[...el.querySelectorAll("button")].map(b=>{const r=b.getBoundingClientRect();
      return {w:r.width,h:r.height,overflow:b.scrollWidth>b.clientWidth+1,within:r.left>=bounds.left-1&&r.right<=bounds.right+1};});
    return {horizontal:document.documentElement.scrollWidth<=innerWidth+1,bounds:[bounds.left,bounds.right],buttons};
  });
  assert(report.horizontal && report.bounds[0]>=-1 && report.bounds[1]<=p.viewportSize()!.width+1,tag+" horizontal overflow");
  assert.equal(report.buttons.length,host?8:0);
  assert(report.buttons.every(b=>b.w>=36&&b.h>=44&&b.within&&!b.overflow),tag+" timing control clipped/small");
  if(host) for(const button of await picker.getByRole("button").all()) {
    await button.click({trial:true});
    assert(await button.evaluate(b=>{const r=b.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return b.contains(hit);}),tag+" unreachable timing button");
  }
  await picker.scrollIntoViewIfNeeded();
  await p.screenshot({path:join(out,tag+".png"),animations:"disabled"});
}
try{
  for(let j=0;;j++){try{if((await fetch(base+"/api/health?lite=1")).ok)break;}catch{}if(j>200)throw Error("测试服务未就绪");await new Promise(r=>setTimeout(r,300));}
  for(const mode of (process.env.CZ_TIMING_MODES??"ordinary,text,voice").split(",")){
    const pp:Page[]=[];
    try{
      for(let i=0;i<3;i++)pp.push(await person(i));
      await make(pp,mode);const [h,g]=pp;
      const ids=await Promise.all(pp.map(async p=>(await get(p))!.mySeat));
      for(const [i,size] of sizes.entries()){
        for(const p of [h,g])await p.setViewportSize(size);
        const target=pairs[i];
        for(const key of ["clueSeconds","guessSeconds"] as const){
          const button=h.getByTestId("cz-time-"+key+"-"+target[key]);
          await button.click();
          await h.waitForFunction(id=>document.querySelector('[data-testid="'+id+'"]')?.getAttribute("aria-pressed")==="true","cz-time-"+key+"-"+target[key]);
        }
        for(const p of pp)await waitTiming(p,target);
        assert.equal(await g.getByTestId("cz-time-readonly-clueSeconds").innerText(),target.clueSeconds+" 秒");
        assert.equal(await g.getByTestId("cz-time-readonly-guessSeconds").innerText(),target.guessSeconds+" 秒");
        const tag=mode+"-"+size.width+"x"+size.height;
        await assertLayout(h,true,tag+"-host");await assertLayout(g,false,tag+"-guest");
        console.log("PASS",tag,"host+guest",target,"all 3 synchronized");
      }
      await h.setViewportSize(sizes[1]);await g.setViewportSize(sizes[0]);
      // Final pair differs from both defaults; reload host before starting.
      const timing:CzTiming={clueSeconds:180,guessSeconds:90};
      await h.getByTestId("cz-time-guessSeconds-90").click();
      for(const p of pp)await waitTiming(p,timing);
      await h.reload({waitUntil:"domcontentloaded"});await waitSeat(h);await waitTiming(h,timing);
      assert.equal((await get(h))!.mySeat,ids[0]);
      await h.getByTestId("cz-start").click();
      for(const p of pp)await waitPhase(p,"CLUES");
      let views=await Promise.all(pp.map(get));
      const first=views[0]!.view!.deadline!;
      assert(views.every(v=>v?.view?.deadline===first&&v.timing?.guessSeconds===90));
      for(const v of views)assert(first-v!.serverNow>=175000 && first-v!.serverNow<=180000);
      assert.equal(await h.getByTestId("cz-timing").count(),0,"局中不允许改时长");
      await g.reload({waitUntil:"domcontentloaded"});await waitPhase(g,"CLUES");
      assert.equal((await get(g))!.mySeat,ids[1]);assert.equal((await get(g))!.view!.deadline,first);
      await h.screenshot({path:join(out,mode+"-180-clues.png"),animations:"disabled"});
      // All three lock clues normally; clock must start independently at 90s.
      const safe=["甲","乙","丙","丁","戊","己","庚","辛","壬","癸"];
      for(const p of pp){
        const mine=(await get(p))!.view!.mine;
        const clues=safe.filter(x=>x!==mine).slice(0,2);
        await p.getByTestId("cz-clue-1").fill(clues[0]);await p.getByTestId("cz-clue-2").fill(clues[1]);
        await p.getByTestId("cz-lock-clues").click();
      }
      for(const p of pp)await waitPhase(p,"GUESS");
      views=await Promise.all(pp.map(get));const guess=views[0]!.view!.deadline!;
      assert(views.every(v=>v?.view?.deadline===guess));
      for(const v of views)assert(guess-v!.serverNow>=85000&&guess-v!.serverNow<=90000);
      await h.screenshot({path:join(out,mode+"-90-guess.png"),animations:"disabled"});
      console.log("PASS",mode,"host refresh, guest in-match refresh, unchanged seats/deadline, CLUES 180s and GUESS 90s from server");
    }finally{for(const p of pp)await p.context().close().catch(()=>{});}
  }
  assert.deepEqual(errors,[]);
  console.log("PASS all configured room types; JavaScript errors 0; screenshots",out);
}finally{
  await browser.close();
  if(server.exitCode===null){const done=once(server,"exit");server.kill("SIGTERM");await done;}
  if(process.env.CZ_TIMING_OUT)rmSync(temp,{recursive:true,force:true});
}
