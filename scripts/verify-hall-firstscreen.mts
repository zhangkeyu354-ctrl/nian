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
const server=spawn(process.execPath,["--import","tsx","apps/server/src/main.ts"],{env:{...process.env,PORT:String(port),HOST:"127.0.0.1",DBD_DATA_DIR:temp,ASSET_CDN_BASE:"off",FEEDBACK_GITHUB_TOKEN:"",FEEDBACK_GITHUB_REPO:""},stdio:"ignore"});
const sleep=(n:number)=>new Promise(r=>setTimeout(r,n));
const loaded=async(p:Page,selector:string)=>p.waitForFunction(sel=>{const i=document.querySelector<HTMLImageElement>(sel);return !!i&&i.complete&&i.naturalWidth>0&&i.classList.contains("ready");},selector,{timeout:45000});
const ready=async(p:Page)=>{await p.getByTestId("hall-search").waitFor();await p.locator("#boot").waitFor({state:"detached"});};
try{
  for(let i=0;;i++){if(await fetch(base+"/api/health?lite=1").then(r=>r.ok,()=>false))break;if(i>150)throw Error("server startup");await sleep(300);}
  for(const [engine,kind] of [[chromium,"chromium"],[webkit,"webkit"]] as const){
    const browser=await engine.launch();
    try{
      const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
      await ctx.addInitScript(()=>{let calls=0;const md=navigator.mediaDevices;if(md?.getUserMedia){const old=md.getUserMedia.bind(md);md.getUserMedia=(c)=>{calls++;return old(c);};}Object.defineProperty(window,"__micCalls",{get:()=>calls});});
      const p=await ctx.newPage(), req:string[]=[], errors:string[]=[];
      p.on("request",r=>req.push(new URL(r.url()).pathname));p.on("pageerror",e=>errors.push(e.message));
      await p.goto(base+"/");await ready(p);
      await loaded(p,'[data-testid="cart-camel"] .hall-cover-img');
      assert(!req.some(x=>/PartyShell-.*\.js$/.test(x)),"guest hall must not request voice party component");
      assert(!req.some(x=>/update-notices-.*\.js$/.test(x)),"closed notices must not request history chunk");
      assert.equal(await p.locator('.hall-updates-list article').count(),0,"closed notices must not build hidden history DOM");
      // A far-below-screen card has no src until the user scrolls nearby.
      const distant=p.getByTestId("cart-rr").first();
      assert.equal(await distant.locator(".hall-cover-img").getAttribute("src"),null);
      await p.screenshot({path:join(out,kind+"-390x844-hall.png")});
      await distant.scrollIntoViewIfNeeded();await loaded(p,'[data-testid="cart-rr"] .hall-cover-img');
      assert(req.some(x=>x==="/assets/hall/rr-card.webp"),"original far cover loads on scroll");
      await p.evaluate(()=>window.scrollTo(0,0));
      await p.getByTestId("hall-notices").click();
      const dialog=p.locator(".hall-updates[open]").first();
      await dialog.getByRole("heading",{name:PLAYER_NOTICES[0]!.title,exact:true}).waitFor();
      await p.waitForFunction(n=>document.querySelectorAll(".hall-updates[open] .hall-updates-list article").length===n,PLAYER_NOTICES.length);
      const actual=await dialog.locator("article h3").allTextContents();
      assert.deepEqual(actual,PLAYER_NOTICES.map(n=>n.title));
      assert(UPDATE_NOTICES.some(n=>n.dev),"fixture has dev-only notices");
      assert.equal(await dialog.locator("article a").count(),PLAYER_NOTICES.filter(n=>n.source).length);
      assert.deepEqual(await dialog.locator("article a").evaluateAll(a=>a.map(e=>e.getAttribute("href"))),PLAYER_NOTICES.flatMap(n=>n.source?[n.source.url]:[]));
      assert(req.some(x=>/update-notices-.*\.js$/.test(x)),"notice history loaded by click");
      assert.equal(await p.evaluate(()=>localStorage.getItem("hall:seen")),PLAYER_NOTICES[0]!.id);
      await p.screenshot({path:join(out,kind+"-390x844-notices.png")});
      await dialog.getByRole("button",{name:"关闭",exact:true}).click();
      await p.getByTestId("tab-me").click();await p.getByTestId("account-card").waitFor();
      await p.getByTestId("me-notices").click();await p.waitForFunction(n=>document.querySelectorAll(".hall-updates[open] article").length===n,PLAYER_NOTICES.length);
      await p.locator(".hall-updates[open]").getByRole("button",{name:"关闭",exact:true}).click();
      await p.getByTestId("tab-games").click();await ready(p);
      assert.equal(await p.getByTestId("hall-notices").locator(".hall2-dot").count(),0,"seen marker retained");
      // Horizontal favorite shelf with many items must not eagerly download all.
      await p.evaluate(()=>{localStorage.setItem("hall:favs",JSON.stringify(["camel","ds","mq","mz","hg","rose","dy","fn","tg","bb","pq","tt","wl","gc","ld","rt","az","ma","rr"]));localStorage.removeItem("hall:view");});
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
      req.length=0;await p.goto(base+"/?party=new&choose=1");
      await p.locator(".entry-opt-voice input").check();
      await p.getByRole("button",{name:"闭麦加入（只听）",exact:true}).click();
      await p.locator(".party-lobby").waitFor();
      const code=new URL(p.url()).searchParams.get("party");
      assert(code&&code!=="new");
      assert(req.some(x=>/PartyShell-.*\.js$/.test(x)));
      assert.equal(await p.evaluate(()=>(window as unknown as {__micCalls:number}).__micCalls),0);
      const other=await browser.newContext({viewport:{width:844,height:390},isMobile:true,hasTouch:true});
      const guest=await other.newPage();guest.on("pageerror",e=>errors.push(e.message));
      await guest.goto(base+"/?party="+code+"&invite=1&mode=voice");
      const joinButton=guest.getByRole("button",{name:"闭麦加入（只听）",exact:true});
      await joinButton.or(guest.locator(".party-lobby")).waitFor();if(await joinButton.isVisible())await joinButton.click();
      await guest.locator(".party-lobby").waitFor();
      await guest.reload();await guest.locator(".party-lobby").waitFor();
      assert.equal(new URL(guest.url()).searchParams.get("party"),code);
      await p.reload();await p.locator(".party-lobby").waitFor();assert.equal(new URL(p.url()).searchParams.get("party"),code);
      await guest.screenshot({path:join(out,kind+"-844x390-voice-room.png")});
      assert.deepEqual(errors,[]);
      await other.close();await ctx.close();
      console.log("PASS",kind,"guest hall, near-viewport covers, notice history+sources+seen, favorites, public & My, closed-mic voice entry/reload");
    }finally{await browser.close();}
  }
}finally{server.kill();}
