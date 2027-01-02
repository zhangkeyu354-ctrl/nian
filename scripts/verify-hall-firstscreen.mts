// Real Chromium and WebKit checks of lobby loading, full notices, horizontal
// favorites, original cover files, optional account entry and direct voice room.
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {mkdtempSync,mkdirSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {chromium,webkit,type Page} from "playwright";
import {PLAYER_NOTICES,UPDATE_NOTICES} from "../apps/web/src/update-notices.ts";
const temp=mkdtempSync(join(tmpdir(),"hall-firstscreen-")), out=process.env.HALL_FIRSTSCREEN_OUT||"hall-firstscreen-shots";
mkdirSync(out,{recursive:true});
const port=3718,base="http://127.0.0.1:"+port;
const server=spawn(process.execPath,["--import","tsx","apps/server/src/main.ts"],{env:{...process.env,PORT:String(port),HOST:"127.0.0.1",DBD_DATA_DIR:temp,ASSET_CDN_BASE:"off",STATUS_KEY:"hall-proof-key",FEEDBACK_GITHUB_TOKEN:"",FEEDBACK_GITHUB_REPO:""},stdio:"ignore"});
const sleep=(n:number)=>new Promise(r=>setTimeout(r,n));
const loaded=async(p:Page,selector:string)=>p.waitForFunction(sel=>{const i=document.querySelector<HTMLImageElement>(sel);return !!i&&i.complete&&i.naturalWidth>0&&i.classList.contains("ready");},selector,{timeout:45000});
const ready=async(p:Page)=>{await p.getByTestId("hall-search").waitFor();await p.locator("#boot").waitFor({state:"detached"});};
try{
  for(let i=0;;i++){if(await fetch(base+"/api/health?lite=1").then(r=>r.ok,()=>false))break;if(i>150)throw Error("server startup");await sleep(300);}
  for(const [engine,kind] of [[chromium,"chromium"],[webkit,"webkit"]] as const){
    const browser=await engine.launch();
    try{
      const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
      // Plain browser JS: do not let the TypeScript loader introduce __name
      // into a serialized callback that executes outside the Node process.
      const micProbe = `(() => { window.__micCalls = 0; const md = navigator.mediaDevices;
        if (md && typeof md.getUserMedia === "function") {
          const old = md.getUserMedia.bind(md);
          md.getUserMedia = function(c) { window.__micCalls++; return old(c); };
        }
      })()`;
      await ctx.addInitScript(micProbe);
      const p=await ctx.newPage(), req:string[]=[], errors:string[]=[];
      let stage='hall'; const iceSuccess=new Map<Page,number>();
      const trace=(page:Page,label:string)=>{
        page.on('request',r=>{if(r.url().includes('/api/voice/ice'))console.log('ICE request',kind,label,stage,r.url());});
        page.on('requestfailed',r=>{if(r.url().includes('/api/voice/ice'))console.log('ICE failed',kind,label,stage,r.failure()?.errorText);});
        page.on('response',r=>{if(r.url().includes('/api/voice/ice')){console.log('ICE response',kind,label,stage,r.status());if(r.status()===200)iceSuccess.set(page,(iceSuccess.get(page)??0)+1);}});
        page.on('pageerror',e=>console.log('PAGEERROR',kind,label,stage,page.url(),e.message,e.stack));
      };trace(p,'host');
      p.on("request",r=>req.push(new URL(r.url()).pathname));p.on("pageerror",e=>errors.push(e.message));
      await p.goto(base+"/");await ready(p);
      await loaded(p,'[data-testid="cart-mb"] .hall-cover-img');
      await loaded(p,'[data-testid="cart-camel"] .hall-cover-img');
      assert(!req.some(x=>/PartyShell-.*\.js$/.test(x)),"guest hall must not request voice party component");
      assert(!req.some(x=>/player-notices-.*\.json$/.test(x)) && !req.some(x=>/update-notices-.*\.js$/.test(x)),"closed notices must not request history");
      assert.equal(await p.locator('.hall-updates-list article').count(),0,"closed notices must not build hidden history DOM");
      // A far-below-screen card has no src until the user scrolls nearby.
      const distant=p.getByTestId("cart-rr").first();
      assert.equal(await distant.locator(".hall-cover-img").getAttribute("src"),null);
      await p.screenshot({path:join(out,kind+"-390x844-hall.png")});
      await distant.scrollIntoViewIfNeeded();await loaded(p,'[data-testid="cart-rr"] .hall-cover-img');
      assert(req.some(x=>x==="/assets/hall/rr-card.webp"),"original far cover loads on scroll");
      await p.evaluate(()=>window.scrollTo(0,0));
      // Deliberately break the first history-file request. The newest notice
      // stays readable, no whole-page reload, and retry really downloads it.
      const routePattern = /\/assets\/player-notices-[0-9a-f]+\.json/;
      let historyAttempts=0, navigations=0;
      const onNav=()=>{navigations++;}; p.on("framenavigated",onNav);
      await p.route(routePattern,async route=>{
        if (++historyAttempts===1) await route.fulfill({status:503,contentType:"text/plain",body:"intentional weak-network failure"});
        else await route.continue();
      });
      await p.getByTestId("hall-notices").click();
      const dialog=p.locator(".hall-updates[open]").first();
      await dialog.getByRole("heading",{name:PLAYER_NOTICES[0]!.title,exact:true}).waitFor();
      const retry=dialog.getByRole("button",{name:"重试",exact:true});
      await retry.waitFor(); assert.equal(await dialog.locator("article").count(),1);
      assert.equal(navigations,0,"history failure must not reload the hall");
      await sleep(450); // capture after the real bottom-sheet transition
      await p.screenshot({path:join(out,kind+"-390x844-notice-retry.png")});
      const response=p.waitForResponse(r=>routePattern.test(r.url())&&r.status()===200);
      await retry.click();
      const historyResponse=await response;
      assert(historyResponse.headers()["cache-control"]?.includes("immutable"),"hashed same-origin history is immutable cached");
      assert.equal(new URL(historyResponse.url()).origin,base);
      assert(historyAttempts>=2);
      await p.waitForFunction(n=>document.querySelectorAll(".hall-updates[open] .hall-updates-list article").length===n,PLAYER_NOTICES.length);
      assert.equal(navigations,0); p.off("framenavigated",onNav); await p.unroute(routePattern);
      const actual=await dialog.locator("article h3").allTextContents();
      assert.deepEqual(actual,PLAYER_NOTICES.map(n=>n.title));
      assert(UPDATE_NOTICES.some(n=>n.dev),"fixture has dev-only notices");
      assert.equal(await dialog.locator("article a").count(),PLAYER_NOTICES.filter(n=>n.source).length);
      assert.deepEqual(await dialog.locator("article a").evaluateAll(a=>a.map(e=>e.getAttribute("href"))),PLAYER_NOTICES.flatMap(n=>n.source?[n.source.url]:[]));
      assert(req.some(x=>/player-notices-.*\.json$/.test(x)),"notice history loaded by click");
      assert.equal(await p.evaluate(()=>localStorage.getItem("hall:seen")),PLAYER_NOTICES[0]!.id);
      await p.screenshot({path:join(out,kind+"-390x844-notices.png")});
      await dialog.getByRole("button",{name:"关闭",exact:true}).click();
      await p.getByTestId("tab-me").click();await p.getByTestId("account-card").waitFor();
      await p.getByTestId("me-notices").click();await p.waitForFunction(n=>document.querySelectorAll(".hall-updates[open] article").length===n,PLAYER_NOTICES.length);
      await p.locator(".hall-updates[open]").getByRole("button",{name:"关闭",exact:true}).click();
      await p.getByTestId("tab-games").click();await ready(p);
      assert.equal(await p.getByTestId("hall-notices").locator(".hall2-dot").count(),0,"seen marker retained");
      await p.evaluate(old=>localStorage.setItem("hall:seen",old),PLAYER_NOTICES[1]!.id);
      await p.reload();await ready(p);
      assert.equal(await p.getByTestId("hall-notices").locator(".hall2-dot").count(),1,"a newer player notice correctly lights unread dot");
      // Verify status page still reads the original full (including developer)
      // catalog and displays the same six latest entries, with its own key.
      await p.goto(base+"/?view=status");
      await p.getByPlaceholder("管理密钥").fill("hall-proof-key");
      await p.getByRole("button",{name:"进入",exact:true}).click();
      const statusRecent=p.locator(".status-card").filter({has:p.getByRole("heading",{name:"最近的改动（当前线上版本）",exact:true})});
      await statusRecent.waitFor();
      for(const n of UPDATE_NOTICES.slice(0,6)) assert((await statusRecent.innerText()).includes(n.title));
      assert.equal(await statusRecent.locator("details").count(),UPDATE_NOTICES.slice(0,6).filter(n=>n.dev).length);
      await p.goto(base+"/");await ready(p);
      // Horizontal favorite shelf with many items must not eagerly download all.
      await p.evaluate(()=>{localStorage.setItem("hall:favs",JSON.stringify(["camel","ds","bw","mq","mz","hg","rose","dy","fn","tg","bb","pq","tt","wl","gc","ld","rt","az","ma","rr"]));localStorage.removeItem("hall:view");});
      await p.reload();await ready(p);await p.evaluate(()=>window.scrollTo(0,0));
      const shelf=p.locator(".hall-favs .hall2-recent"), first=shelf.locator(".cart").first(), last=shelf.locator(".cart").last();
      await loaded(p,'.hall-favs [data-testid="cart-camel"] .hall-cover-img');
      assert.equal(await last.locator(".hall-cover-img").getAttribute("src"),null,"far horizontal favorite stays deferred");
      await shelf.evaluate(e=>e.scrollLeft=e.scrollWidth);
      await loaded(p,'.hall-favs [data-testid="cart-rr"] .hall-cover-img');
      assert(await first.count()&&await last.count());
      await p.getByTestId("tab-public").click();await p.getByRole("heading",{name:"公开房间大厅"}).waitFor();
      // Direct voice entry must fetch the lazy PartyShell, and closed-mic operation
      // must not request microphone permission or recreate the room on reload.
      stage="host-create";req.length=0;await p.goto(base+"/?party=new&choose=1");
      await p.locator(".entry-opt-voice input").check();
      await p.getByRole("button",{name:"闭麦加入（只听）",exact:true}).click();
      await p.locator(".party-lobby").waitFor();
      const code=new URL(p.url()).searchParams.get("party");
      assert(code&&code!=="new");
      assert(req.some(x=>/PartyShell-.*\.js$/.test(x)));
      assert.equal(await p.evaluate(()=>(window as unknown as {__micCalls:number}).__micCalls),0);
      const other=await browser.newContext({viewport:{width:844,height:390},isMobile:true,hasTouch:true});
      await other.addInitScript(micProbe);const guest=await other.newPage();trace(guest,'guest');guest.on("pageerror",e=>errors.push(e.message));
      stage="guest-join";await guest.goto(base+"/?party="+code+"&invite=1&mode=voice");
      const joinButton=guest.getByRole("button",{name:"闭麦加入（只听）",exact:true});
      await joinButton.or(guest.locator(".party-lobby")).waitFor();if(await joinButton.isVisible())await joinButton.click();
      await guest.locator(".party-lobby").waitFor();
      // A real connected voice-room reload must produce zero page errors.
      const assertInitiallyConnected=async(page:Page)=>{await page.locator(".party-voice-trigger").click();const panel=page.locator(".party-voice-sheet");await panel.locator(".party-voice-head").getByText("已连接",{exact:true}).waitFor();await page.locator(".party-voice-backdrop").click({position:{x:5,y:5}});};
      await Promise.all([assertInitiallyConnected(p),assertInitiallyConnected(guest)]);
      const guestBeforeReload=iceSuccess.get(guest)??0;
      stage="guest-reload";await guest.reload();await guest.locator(".party-lobby").waitFor();
      assert.equal(new URL(guest.url()).searchParams.get("party"),code);assert.equal(await guest.evaluate(()=>(window as unknown as {__micCalls:number}).__micCalls),0);
      const hostBeforeReload=iceSuccess.get(p)??0;
      stage="host-reload";await p.reload();await p.locator(".party-lobby").waitFor();assert.equal(new URL(p.url()).searchParams.get("party"),code);
      stage="explicit-listen-only-rejoin";
      for(const [page,before] of [[p,hostBeforeReload],[guest,guestBeforeReload]] as const){
        await page.locator(".party-voice-trigger").click();
        const panel=page.locator(".party-voice-sheet");
        const receive=panel.getByRole("button",{name:"闭麦加入（只听）",exact:true});
        if(await receive.isVisible())await receive.click();
        await panel.locator(".party-voice-head").getByText("已连接",{exact:true}).waitFor();
        assert((iceSuccess.get(page)??0)>before,"fresh document must successfully fetch ICE when rejoining voice");
        assert.equal(await page.evaluate(()=>(window as unknown as {__micCalls:number}).__micCalls),0,"rejoin must not request microphone");
        await page.locator(".party-voice-backdrop").click({position:{x:5,y:5}});
      }
      console.log("PASS",kind,"fresh page ICE 200 + explicit listen-only voice rejoin both devices");
      await guest.screenshot({path:join(out,kind+"-844x390-voice-room.png")});
      assert.deepEqual(errors,[],"normal connected reload is a strict zero-error test");
      // Independent hostile-timing case: an explicitly observed old-document ICE
      // request is held open, then the actual page is reloaded. The normal error
      // collectors are not involved, and any uncorrelated or new-document error fails.
      stage="forced-old-document-ice-reload";
      const raceCtx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
      await raceCtx.addInitScript(micProbe);
      const race=await raceCtx.newPage(), raceErrors:{at:number;message:string;stack?:string}[]=[];
      let oldRequest:import("playwright").Request|undefined, startedAt=0, reloadAt=0, cancelledAt=0, newIceAt=0, oldResponded=false, oldDocumentAt=0, newDocumentAt=0, fresh200=0;
      let observe!:()=>void, release!:()=>void, finishRoute!:()=>void;
      const observed=new Promise<void>(r=>observe=r), held=new Promise<void>(r=>release=r), routeDone=new Promise<void>(r=>finishRoute=r);
      race.on("pageerror",e=>raceErrors.push({at:Date.now(),message:e.message,stack:e.stack}));
      race.on("request",r=>{if(r.url().endsWith("/api/voice/ice") && oldRequest && r!==oldRequest && !newIceAt)newIceAt=Date.now();});
      race.on("response",r=>{if(r.request()===oldRequest)oldResponded=true;else if(r.url().endsWith("/api/voice/ice")&&r.status()===200)fresh200++;});
      race.on("requestfailed",r=>{if(r===oldRequest){cancelledAt=Date.now();console.log("old-document ICE cancellation",kind,r.failure()?.errorText,cancelledAt);}});
      await race.route("**/api/voice/ice",async route=>{oldRequest=route.request();startedAt=Date.now();observe();await held;try{await route.abort("aborted");cancelledAt ||= Date.now();}catch(error){console.log("old route already disposed",kind,String(error));}finally{finishRoute();}},{times:1});
      await race.goto(base+"/?party="+code+"&invite=1&mode=voice");
      await race.getByRole("button",{name:"闭麦加入（只听）",exact:true}).click();await race.locator(".party-lobby").waitFor();
      await Promise.race([observed,sleep(8000).then(()=>{throw Error("old ICE request not observed");})]);
      oldDocumentAt=await race.evaluate(()=>performance.timeOrigin);
      const oldSeatToken=await race.evaluate(c=>localStorage.getItem("party:"+c),code);assert(!!oldSeatToken,"old room seat exists");
      reloadAt=Date.now(); const reload=race.reload({waitUntil:"domcontentloaded"});
      try{await reload;}finally{release();}
      await routeDone;await race.locator(".party-lobby").waitFor();newDocumentAt=await race.evaluate(()=>performance.timeOrigin);
      assert(newDocumentAt>oldDocumentAt,"actual new document must load");assert.equal(new URL(race.url()).searchParams.get("party"),code);
      assert(await race.evaluate(([c,token])=>localStorage.getItem("party:"+c)===token,[code,oldSeatToken]),"forced reload preserves the same seat credential");
      assert(!oldResponded&&startedAt<=reloadAt&&cancelledAt>=reloadAt,"observed unfinished old ICE request must be cancelled, not return a response");
      await race.locator(".party-voice-trigger").click();const racePanel=race.locator(".party-voice-sheet");
      await racePanel.getByRole("button",{name:"闭麦加入（只听）",exact:true}).click();
      await racePanel.locator(".party-voice-head").getByText("已连接",{exact:true}).waitFor();
      assert(newIceAt>reloadAt&&fresh200>0,"new document must make a fresh successful ICE request");
      assert.equal(await race.evaluate(()=>(window as unknown as {__micCalls:number}).__micCalls),0);
      const oldDiagnostics=[];
      for(const e of raceErrors){const exactOldNative=kind==="webkit" && e.at>=reloadAt && e.at<=newIceAt && !oldResponded && cancelledAt>=reloadAt && e.message===`/127.0.0.1:${port}/api/voice/ice due to access control checks.` && (e.stack??"").includes(`Fetch API cannot load ${base}/api/voice/ice due to access control checks.`);if(!exactOldNative)throw Error("Uncorrelated or new-document page error: "+JSON.stringify(e));oldDiagnostics.push(e);}
      console.log("forced-old-doc-reload",kind,JSON.stringify({startedAt,reloadAt,cancelledAt,newIceAt,oldDocumentAt,newDocumentAt,fresh200,oldDiagnostics,seatPreserved:true,newDocumentErrors:0}));
      await race.screenshot({path:join(out,kind+"-forced-old-doc-reload.png")});await raceCtx.close();
      stage="host-leave-to-game";await p.goto(base+"/?game=rr");await p.getByTestId("rr-create").waitFor();
      stage="host-enter-text";await p.goto(base+"/?party=new&choose=1");await p.getByRole("button",{name:"创建文字房",exact:true}).click();await p.locator(".party-lobby").waitFor();
      const small=await browser.newContext({viewport:{width:320,height:568},isMobile:true,hasTouch:true});
      const phone=await small.newPage();phone.on("pageerror",e=>errors.push(e.message));
      await phone.goto(base+"/");await ready(phone);assert(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"320px hall has no horizontal overflow");
      await phone.getByTestId("cart-camel").scrollIntoViewIfNeeded();await loaded(phone,'[data-testid="cart-camel"] .hall-cover-img');
      await phone.screenshot({path:join(out,kind+"-320x568-hall.png")});
      assert.deepEqual(errors,[]);
      await small.close();await other.close();await ctx.close();
      console.log("PASS",kind,"guest hall and 320px, near-viewport covers, notice fault/retry+history+sources+seen+status, favorites, public & My, direct game/text/closed-mic voice entry/reload");
    }finally{await browser.close();}
  }
}finally{server.kill();}
