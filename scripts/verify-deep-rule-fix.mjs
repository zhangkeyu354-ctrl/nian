// Live isolated-server regression, never against production. Real pointer clicks, no state writes.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
const U=process.env.DS_URL??"http://127.0.0.1:3311/deep-sea.html";
const OUT=process.env.DS_OUT??"test-results/deep-sea-rules/";
mkdirSync(OUT,{recursive:true});
const browser=await chromium.launch(), errors=[], results=[];
const btn=(p,t)=>p.getByRole("button",{name:t,exact:typeof t==="string"});
const state=p=>p.evaluate(()=>({phase:g.phase,turn:(g.turn+g.seat)%g.n,cap:(g.cap+g.seat)%g.n,v:version,
  alloc:g.alloc,held:g.held,due:g.due,pool:g.pool,owners:g.owners,offered:g.offered,forced:g.forced,
  k:g.history.length,seat:g.seat,hand:g.hand,legal:g.legal,banned:g.banned,canPass:g.canPass,
  objectives:tasks.map(([p,id])=>[(p+seat)%g.n,id]),level:g.levels,lastTrick:g.lastTrick,history:g.history}));
const sizes=[[390,844],[360,640],[844,390],[1366,768],[667,375]];
async function room(n,mission) {
  const ctx=[], P=[], tag=n+"p-"+mission, captured=new Set();
  async function shot(name,all=false){
    if(captured.has(name))return;captured.add(name);
    await P[0].waitForTimeout(350);
    await Promise.all((all?P:[P[0]]).map((p,i)=>p.screenshot({path:join(OUT,tag+"-"+name+"-"+i+".png")})));
  }
  try {
    for(let i=0;i<n;i++){
      const c=await browser.newContext({viewport:{width:sizes[i][0],height:sizes[i][1]},hasTouch:sizes[i][0]<900,reducedMotion:"reduce"});
      const p=await c.newPage();p.setDefaultTimeout(12000);p.on("pageerror",e=>{errors.push(String(e));console.error("DS_PAGE_ERROR",tag,i,String(e))});ctx.push(c);P.push(p);
    }
    const h=P[0];
    await h.goto(U);await btn(h,n+" 人").click();
    if(!mission){await btn(h,"练习").click();await btn(h,"一项任务").click()}
    else{await btn(h,"选关").click();await h.locator(".levels button").nth(mission-1).click();await btn(h,/^开始第/).last().click()}
    await h.waitForURL(/room=/);
    for(const p of P.slice(1)){await p.goto(h.url());await btn(p,"入座").click()}
    await Promise.all(P.map(p=>p.locator("#bar").waitFor()));
    const sync=v=>Promise.all(P.map(p=>p.waitForFunction(v=>version>v,v,{timeout:12000})));
    let a=await state(h), actions=0, rejoined=false, end=false;
    assert(a.pool.length>0);
    if(!mission){assert.equal(a.pool.length,1);assert.equal(a.level.find(x=>x[0]===a.pool[0])[1],1)}
    await shot("initial",true);
    for(let round=0;round<180;round++){
      a=await state(h);
      if(a.phase==="won"||a.phase==="lost"){end=true;await shot("end",true);break}
      if(a.phase==="take"){await sync(a.v);continue}
      const who=P[a.turn];
      if(!who)throw Error("unexpected turn");
      if(a.phase==="draft"){
        const allowed=a.pool.filter(id=>!a.banned[a.turn]?.includes(id));
        if(!allowed.length&&a.canPass)await btn(who,"跳过").click();
        else{
          assert(allowed.length,"draft has no legal task");
          if(!await btn(who,"接任务").count())await who.locator('#strip [data-objective="'+allowed[0]+'"]').click();
          await btn(who,"接任务").click();
        }
      }else if(a.phase==="claim"){
        if(a.alloc==="captain"){
          if(!a.offered)await btn(P[a.cap],"转给队友").click();
          else await btn(P[(a.cap+1)%n],"我来拿").click();
        }else await btn(who,a.forced?"接下":"愿意").click();
      }else if(a.phase==="share"){
        const eligible=a.owners??Array.from({length:n},(_,i)=>i);
        if(a.pool.length){
          // Select an eligible owner who does not yet have a task, then other legal owners.
          const sorted=eligible.slice().sort((x,y)=>Number(a.objectives.some(o=>o[0]===x))-Number(a.objectives.some(o=>o[0]===y)));
          let choice;
          for(const p of sorted){
            const ids=a.pool.filter(id=>!(a.banned[p]??[]).includes(id));
            if(ids.length&&(a.alloc!=="one"||ids.length===a.pool.length)){choice=[p,ids[0]];break}
          }
          assert(choice,"no eligible share allocation");
          await P[choice[0]].locator('#strip [data-objective="'+choice[1]+'"]').click();
        }else{
          const idle=a.owners?.find(p=>!a.objectives.some(o=>o[0]===p));
          if(idle!==undefined){
            const item=a.objectives.find(([p,id])=>p!==idle&&!(idle===a.cap&&[4,5,6].includes(id)));
            assert(item,"cannot give other volunteer a task");
            await P[item[0]].locator('#strip [data-objective="'+item[1]+'"]').click();
          }else{
            const ready=[];
            for(const p of P)if(await btn(p,"就这样分").count())ready.push(p);
            assert(ready.length,"nobody can confirm");
            await btn(ready[0],"就这样分").click();
          }
        }
      }else if(a.held){
        if(a.due.length){const [q]=a.due[0],p=P[q];await p.locator(".count button").nth(1).click();await btn(p,/^写下/).click()}
        else await btn(P[a.cap],"开始计时").click();
      }else{
        assert.equal(a.phase,"play");
        if(!rejoined){
          const same=P[(a.turn+1)%n],before=await state(same);await same.reload();await same.locator("#bar").waitFor();
          const after=await state(same);assert.equal(after.seat,before.seat);assert.equal(after.v,before.v);assert.deepEqual(after.hand,before.hand);
          rejoined=true;await shot("rejoin",true);
        }
        await shot("play",true);
        const legal=who.locator("button.card:enabled:not(.off)"),len=await legal.count();assert(len,"no legal card");
        await legal.nth((actions+round)%len).click({position:{x:9,y:18}});await btn(who,/^打出/).click();
      }
      actions++;await sync(a.v);
    }
    assert(end,"round did not finish");assert(rejoined,"no rejoin tested");assert(a.k>=1,"no completed trick");assert.equal(a.lastTrick.length,n);assert(a.history.every(x=>Object.keys(x).length===1&&"winner" in x),"past card values leaked");
    results.push({n,mission,phase:a.phase,tricks:a.k,actions,rejoined});
    console.log("DS_BROWSER_ROUND_PASS",JSON.stringify(results.at(-1)));
  }catch(e){console.error("DS_ROOM_FAILED",tag,String(e));await Promise.allSettled(P.map((p,i)=>p.screenshot({path:join(OUT,tag+"-failed-"+i+".png")})));throw e}
  finally{await Promise.all(ctx.map(c=>c.close()))}
}
try{
  await room(3,0);await room(3,5);await room(4,10);await room(5,26);
  assert.deepEqual(errors,[],"browser JS errors");
  console.log("DS_RULE_BROWSER_PASS",JSON.stringify(results));
}finally{await browser.close()}
