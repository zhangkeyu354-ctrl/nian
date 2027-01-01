/** Focused real-browser verification of 秒懂 word packs. Run against an isolated local server. */
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { CARDS, wordPackCardIds } from "../packages/doodle-dash/src/index.ts";
const BASE=process.env.BASE??"http://127.0.0.1:3312";
const OUT=process.env.OUT??"docs/doodle-dash/screens";
mkdirSync(OUT,{recursive:true});
const browser=await chromium.launch(process.env.CHROME?{executablePath:process.env.CHROME}:{});
try{
 const pages=await Promise.all([{width:390,height:844},{width:360,height:800},{width:1280,height:720}].map(async viewport=>(await browser.newContext({viewport})).newPage()));
 const errors:string[]=[];
 pages.forEach(p=>{p.setDefaultTimeout(45000);p.on("pageerror",e=>errors.push(e.message));});
 const [a,b,c]=pages;
 await a.goto(BASE+"/?game=dd",{waitUntil:"domcontentloaded",timeout:90000});
 await a.getByTestId("dd-name").fill("甲"); await a.getByTestId("dd-create").click();
 const code=await a.getByTestId("dd-room-code").textContent();
 await a.getByTestId("dd-count-3").click();
 for(const [i,p] of [b,c].entries()){
  await p.goto(BASE+"/?game=dd&room="+code,{waitUntil:"domcontentloaded",timeout:90000});
  await p.getByTestId("dd-name").fill(i===0?"乙":"丙");
  await p.getByTestId("dd-claim").click();
  await p.getByTestId("dd-room-code").waitFor();
  assert.equal(await p.getByTestId("dd-pack-sayings").count(),0);
 }
 await b.getByTestId("dd-ready").click();
 for(const [id,title] of [["idiom","成语挑战"],["slang","网络热词"],["mixed","全部混合"],["classic","经典词库"],["sayings","歇后语·俗语"]]){
  await a.getByTestId("dd-pack-"+id).click();
  await a.waitForFunction(id=>document.querySelector('[data-testid="dd-pack-'+id+'"]')?.getAttribute("aria-pressed")==="true",id);
  await b.getByText("3 人局 · 标准模式 · "+title,{exact:true}).waitFor();
  assert.equal(await b.getByTestId("dd-ready").textContent(),"取消准备");
 }
 await a.screenshot({path:OUT+"/word-packs-mobile.png",fullPage:true});
 await b.reload({waitUntil:"domcontentloaded"});
 await b.getByText("3 人局 · 标准模式 · 歇后语·俗语",{exact:true}).waitFor();
 await a.getByTestId("dd-ready").click();
 await c.getByTestId("dd-ready").click();
 await a.getByTestId("dd-start").click();
 const snap=async(p:typeof a)=>p.evaluate(()=>JSON.parse((window as any).render_game_to_text()));
 await Promise.all(pages.map(p=>p.getByTestId("dd-round").waitFor()));
 const states=await Promise.all(pages.map(snap));
 const gi=states.findIndex(s=>s.view.me===s.view.guesser);
 assert.ok(gi>=0);
 const guesser=pages[gi], drawer=pages[(gi+1)%3];
 await guesser.getByTestId("dd-num-1").click();
 await drawer.getByTestId("dd-word").waitFor();
 const original=(await snap(drawer)).view.word[0];
 const allowed=new Set(wordPackCardIds("sayings").flatMap(id=>CARDS[id].words.map(w=>w.forms[0])));
 assert.ok(allowed.has(original),original);
 assert.equal((await snap(guesser)).view.word,null);
 await drawer.setViewportSize({width:360,height:800});
 await drawer.waitForTimeout(1800);
 await drawer.screenshot({path:OUT+"/word-packs-draw-mobile.png",fullPage:true});
 const box=await drawer.getByTestId("dd-word").boundingBox();
 assert.ok(box&&box.x>=-1&&box.x+box.width<=361);
 await drawer.reload({waitUntil:"domcontentloaded"});
 await drawer.getByTestId("dd-word").waitFor();
 assert.equal((await snap(drawer)).view.word[0],original);
 await drawer.getByTestId("dd-swap").click();
 await guesser.getByTestId("dd-num-1").click();
 await drawer.getByTestId("dd-word").waitFor();
 const after=(await snap(drawer)).view.word[0];
 assert.ok(after!==original&&allowed.has(after),after);
 assert.equal((await snap(guesser)).view.word,null);
 assert.deepEqual(errors,[]);
 console.log("PASS: all five lobby options synchronized, non-host cannot edit, ready retained, refresh, 3 real browsers, themed pick, safe guesser view, mobile long word, swap",original,"=>",after);
}finally{await browser.close();}

