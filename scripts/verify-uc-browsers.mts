/** Full browser acceptance against an isolated built server; never run against production. */
import assert from "node:assert/strict";
import { chromium, type Page, type Locator } from "playwright";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { wordPool } from "../packages/undercover/src/words.ts";
import { UC_THEMES, UC_SPECIAL_THEMES, type UcSnapshot } from "../packages/undercover/src/protocol.ts";
const base = process.env.UC_TEST_URL ?? "http://127.0.0.1:3418";
assert(/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(base), "Use a local test server");
const out = process.env.UC_E2E_OUTPUT ?? "/tmp/undercover-browser-evidence";
mkdirSync(out,{recursive:true});
const browser = await chromium.launch({executablePath: process.env.PW_CHROME ?? "/usr/bin/chromium", args:["--use-fake-ui-for-media-stream","--use-fake-device-for-media-stream"]});
const errors:string[]=[];
const sizes = [{width:375,height:667},{width:1366,height:768},{width:390,height:844},{width:960,height:560},{width:430,height:932}];
const tag = (p:Page,id:string) => p.getByTestId("uc-"+id);
async function agents(n:number){
  return await Promise.all(sizes.slice(0,n).map(async(viewport,i)=>{
    const ctx=await browser.newContext({viewport, isMobile:i%2===0, hasTouch:i%2===0, permissions:["microphone"]});
    await ctx.addInitScript(name=>{localStorage.setItem("zl:nickname",name);localStorage.setItem("uc-muted","yes");},["阿柚","南瓜拿铁","七喜","岚","小简"][i]);
    const p=await ctx.newPage();
    p.setDefaultTimeout(14000);
    p.on("pageerror",e=>errors.push(e.message));
    return p;
  }));
}
async function hit(x:Locator){
  await x.click({trial:true});
  assert(await x.evaluate(el=>{
    const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  }),"操作控件被遮挡");
}
async function shot(p:Page,name:string){
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+" 横向溢出");
  await p.screenshot({path:join(out,name+".png"),animations:"disabled"});
}
async function phase(pp:Page[], key:string){await Promise.all(pp.map(p=>tag(p,key).waitFor({timeout:20000}))); }
const read = (p:Page):Promise<UcSnapshot> => p.evaluate(()=>JSON.parse((window as unknown as {render_game_to_text?:()=>string}).render_game_to_text?.()??"null"));
async function waitState(p:Page, key: string, value: string){
  await p.waitForFunction(({key,value})=>{const raw=(window as unknown as {render_game_to_text?:()=>string}).render_game_to_text?.();const s=raw?JSON.parse(raw):null;return s?.[key]===value;},{key,value});
}
async function enter(p:Page,name:string){await tag(p,"name").fill(name);await tag(p,"claim").click();await p.waitForFunction(()=>!!JSON.parse((window as unknown as {render_game_to_text?:()=>string}).render_game_to_text?.()??"null")?.mySeat);}
async function partyBrief(p:Page){const b=p.getByRole("button",{name:"我看懂了"});if(await b.isVisible())await b.click();}
async function play(pp:Page[], white:boolean, scope:string){
  await Promise.all(pp.map(p=>p.waitForFunction(()=>!!JSON.parse((window as unknown as {render_game_to_text?:()=>string}).render_game_to_text?.()??"null")?.mySeat)));
  const hostIndex=(await Promise.all(pp.map(read))).findIndex(s=>s.players.some(p=>p.id===s.mySeat&&p.host));
  assert(hostIndex>=0); const host=pp[hostIndex];
  if(white){await host.getByRole("button",{name:"白板反击：关闭"}).click();await host.getByRole("button",{name:"白板反击：开启"}).waitFor();}
  const theme=process.env[scope==="party"?"UC_PARTY_THEME":"UC_TEST_THEME"]??"food";
  assert(theme in UC_THEMES);
  const picker=host.getByLabel("词库主题");
  assert.deepEqual(await picker.locator('optgroup[label="趣味主题"] option').evaluateAll(xs=>xs.map(el=>(el as HTMLOptionElement).value)),Object.keys(UC_SPECIAL_THEMES));
  assert.equal(await picker.locator('option[value="'+theme+'"]').textContent(),UC_THEMES[theme as keyof typeof UC_THEMES]);
  if(theme in UC_SPECIAL_THEMES)
    assert.equal(await picker.locator('optgroup[label="趣味主题"] option[value="'+theme+'"]').count(),1);
  await picker.selectOption(theme);
  if(theme in UC_SPECIAL_THEMES){await picker.locator("option:checked").filter({hasText:UC_THEMES[theme as keyof typeof UC_THEMES]}).waitFor({state:"attached"}); await shot(host,scope+"-special-deck");}
  await hit(tag(host,"start"));await tag(host,"start").click();
  await phase(pp,"deal");
  let states=await Promise.all(pp.map(read));
  if(process.env.UC_TEST_REDRAW==="1"){
    const initial=states, guest=pp.find(p=>p!==host)!;
    const oldWords=Array.from(new Set(initial.flatMap(x=>x.mine?.word?[x.mine.word]:[]))).sort();
    for(const p of pp)if(p!==host)assert.equal(await tag(p,"redraw-open").count(),0);
    await tag(guest,"open-word").click();
    await tag(guest,"ready").click();
    await host.waitForFunction(()=>JSON.parse((window as unknown as {render_game_to_text:()=>string}).render_game_to_text()).ready.length===1);
    const trigger=tag(host,"redraw-open");
    await hit(trigger);await trigger.click();
    assert.equal(await host.getByRole("group",{name:"确认换词"}).getByTestId("uc-private-word").count(),0);
    await shot(host,scope+"-redraw-confirm");
    await tag(host,"redraw-confirm").press("Escape");
    assert.equal(await trigger.evaluate(el=>el===document.activeElement),true);
    await trigger.click();await hit(tag(host,"redraw-confirm"));
    await tag(host,"redraw-confirm").click({clickCount:2});
    await Promise.all(pp.map(p=>p.getByText("词牌已换，大家重新翻牌。",{exact:true}).waitFor()));
    states=await Promise.all(pp.map(read));
    assert.equal(states[0].step,initial[0].step+1);
    assert.equal(states[0].match,initial[0].match);
    assert.equal(states[0].settings.theme,theme);
    assert.deepEqual(states.map(x=>x.mySeat),initial.map(x=>x.mySeat));
    assert.deepEqual(states.map(x=>x.mine?.white),initial.map(x=>x.mine?.white));
    assert(states.every(x=>x.ready.length===0&&x.redrawUsed&&!x.canRedraw&&x.outcome===null));
    const fresh=Array.from(new Set(states.flatMap(x=>x.mine?.word?[x.mine.word]:[]))).sort();
    assert.notDeepEqual(fresh,oldWords);
    assert.equal(await tag(guest,"private-word").count(),0);
    await guest.reload();await partyBrief(guest);
    await tag(guest,"open-word").waitFor();
    const i=pp.indexOf(guest);assert.equal((await read(guest)).mine?.word,states[i].mine?.word);
    assert.equal((await read(guest)).mySeat,states[i].mySeat);
    for(const [i,p] of pp.entries())if(i<2)await shot(p,scope+"-redraw-fresh-"+p.viewportSize()?.width);
    console.log("PASS",scope,"host redrew once, same seats and white role, cleared Ready, old card hidden after reload");
  }
  assert(states.every(x=>x.mine!==null&&x.outcome===null&&x.players.every(y=>!Object.hasOwn(y,"role")&&!Object.hasOwn(y,"token"))));
  assert.equal(states[0].settings.theme,theme);
  const words=states.map(x=>x.mine?.word??null);
  const distinct=Array.from(new Set(words.filter((x):x is string=>!!x)));
  assert.equal(distinct.length,2);
  assert(wordPool(theme as keyof typeof UC_THEMES, white).some(pair=>[pair.a,pair.b].every(w=>distinct.includes(w))),"实际发词不属于所选词库");
  assert.equal(words.filter(x=>x===null).length,white?1:0);
  const majority=distinct.find(w=>words.filter(x=>x===w).length>1)!;
  assert(majority);
  const suspectIndex=white?words.indexOf(null):words.findIndex(x=>x!==majority);
  const suspect=states[suspectIndex].players.find(p=>p.id===states[suspectIndex].mySeat)!;
  assert.equal(await tag(pp[0],"private-word").count(),0);
  await shot(pp[0],scope+"-phone-draw-up");
  await shot(pp[1],scope+"-desktop-draw-up");
  await hit(tag(pp[0],"open-word"));
  for(const p of pp)await tag(p,"open-word").click();
  assert((await tag(pp[0],"private-word").innerText()).length>0);
  await shot(pp[0],scope+"-phone-private");
  await shot(pp[1],scope+"-desktop-private");
  await Promise.all(pp.map(p=>tag(p,"ready").click()));
  await phase(pp,"clue");
  assert.equal(await tag(host,"redraw-open").count(),0);
  const knownSeats=new Map(states.map((s,i)=>[s.mySeat,pp[i]]));
  const stage=await read(host);
  assert(stage.order.length===pp.length);
  let checkedKeyboard=false;
  for(const [ix,id] of stage.order.entries()){
    const p=knownSeats.get(id)!;
    await waitState(p,"turn",id);
    const input=tag(p,"clue-input");
    const draft="第一句测试线索"+String(ix+1);
    await input.fill(draft);
    if(!checkedKeyboard && (p.viewportSize()?.width??1000)<600){
      checkedKeyboard=true;
      const prevented=await input.evaluate(el=>!el.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",isComposing:true,bubbles:true,cancelable:true})));
      assert(prevented,"中文输入法回车不应送出线索");
      const original=p.viewportSize()!;
      if(original.width<600){
        await p.setViewportSize({width:375,height:480});
        await hit(tag(p,"send-clue"));
        await shot(p,scope+"-phone-keyboard");
        await p.setViewportSize(original);
      }
    }
    if(ix<3)await shot(p,scope+"-clue-"+p.viewportSize()?.width);
    await tag(p,"send-clue").click();
  }
  await phase(pp,"vote");
  for (const [i,p] of pp.entries()){
    assert.equal((await read(p)).myVote,null);
    if(i<4){await p.evaluate(()=>window.scrollTo(0,0));await shot(p,scope+"-unselected-"+p.viewportSize()?.width);}
  }
  assert.equal(await pp[0].locator(".uc-vote-options").count(),0,"重复投票列表应不存在");
  const first=tag(pp[0],"vote-option").first();
  await hit(first);await first.focus();await pp[0].keyboard.press("Space");
  assert.equal(await first.getAttribute("aria-pressed"),"true");
  assert.equal((await read(pp[0])).myVote,null,"按空格选择不应发送票");
  await first.press("Enter");
  assert.equal(await first.getAttribute("aria-pressed"),"true");
  // Unanimously select the target from every other seat; the target must vote elsewhere.
  const sender=(suspectIndex+1)%pp.length;
  async function vote(p:Page, target:string){
    const selector=p.getByRole("button",{name:target,exact:true}).and(tag(p,"vote-option"));
    await hit(selector);await selector.click();
    await hit(tag(p,"lock-vote"));await tag(p,"lock-vote").click();
  }
  await vote(pp[sender],suspect.name);
  await waitState(pp[sender],"myVote",suspect.id);
  assert.equal((await read(pp[sender])).myVote,suspect.id);
  const observer=(sender+1)%pp.length;
  assert.equal((await read(pp[observer])).myVote,null);
  assert.equal((await read(pp[observer])).reveal,null);
  await shot(pp[0],scope+"-phone-voting");
  await shot(pp[1],scope+"-desktop-voting");
  await shot(pp[3],scope+"-short-voting");
  await shot(pp[2],scope+"-phone390-voting");
  // Refresh the voted client, ensuring no duplicate seats and same private word/vote.
  if(scope==="ordinary") await pp[sender].evaluate(()=>localStorage.clear());
  await pp[sender].reload();await partyBrief(pp[sender]);await tag(pp[sender],"vote").waitFor();
  const rejoined=await read(pp[sender]);
  assert.equal(rejoined.mySeat,states[sender].mySeat);
  assert.equal(rejoined.mine?.word,states[sender].mine?.word);
  assert.equal(rejoined.myVote,suspect.id);
  assert.equal(rejoined.players.length,pp.length);
  for(const [i,p] of pp.entries()){
    if(i===sender)continue;
    const target=i===suspectIndex ? states[sender].players.find(x=>x.id===states[sender].mySeat)!.name:suspect.name;
    await vote(p,target);
  }
  await phase(pp,"reveal");
  await pp[0].getByText(suspect.name+" 出局",{exact:true}).waitFor();
  await shot(pp[0],scope+"-phone-reveal");
  await shot(pp[1],scope+"-desktop-reveal");
  if(white){
    await phase(pp,"white-guess-stage");
    await shot(pp[suspectIndex],scope+"-white-comeback");
    assert.equal(await tag(pp[sender],"white-input").count(),0,"非白板可见反击输入框");
    await tag(pp[suspectIndex],"white-input").fill(majority);
    await hit(tag(pp[suspectIndex],"white-guess"));
    await tag(pp[suspectIndex],"white-guess").click();
  }
  await phase(pp,"finished");
  for(const p of pp){const final=(await read(p)).outcome;assert.equal(final?.winner,white?"white":"civilian");assert.deepEqual([final?.civilian,final?.undercover].sort(),[...distinct].sort());}
  await shot(pp[0],scope+"-phone-finished");
  await shot(pp[1],scope+"-desktop-finished");
  if(scope==="party"){
    await host.locator(".party-result").waitFor();
    await host.locator(".party-result summary").click();
    await host.getByRole("button",{name:"换一款",exact:true}).click();
    await Promise.all(pp.map(p=>p.locator(".party-lobby").waitFor()));
  }else{
    await hit(tag(host,"restart"));await tag(host,"restart").click();
    await host.getByText("等待玩家入座").waitFor();
  }
  console.log("PASS",scope,theme,pp.length+" seats",white?"white wins counterattack":"civilians oust undercover","with refresh/same seat, IME & private vote");
}
try {
  if(process.env.UC_E2E_MODE!=="party"){
    const pp=await agents(4);
    await pp[0].goto(base);
    await hit(pp[0].getByTestId("cart-uc").first());await pp[0].getByTestId("cart-uc").first().click();
    await pp[0].getByTestId("hall-detail").locator('img.ready[src*="uc-wide.webp"]').waitFor();
    await pp[0].waitForFunction(() => {
      const el=document.querySelector<HTMLImageElement>('[data-testid="hall-detail"] img.ready[src*="uc-wide.webp"]');
      return !!el?.naturalWidth && Number(getComputedStyle(el).opacity) >= .99;
    });
    await shot(pp[0],"ordinary-phone-hall");
    await hit(pp[0].getByTestId("open-uc"));
    const opening=pp[0].waitForRequest(r=>r.isNavigationRequest()&&new URL(r.url()).searchParams.get("new")==="1");
    await pp[0].getByTestId("open-uc").click();
    const original=(await opening).url();
    assert.match(new URL(original).searchParams.get("t")??"",/^[a-f0-9]{32}$/);
    await pp[0].waitForURL(/game=uc&room=[A-Z2-9]{4}/);
    const code=new URL(pp[0].url()).searchParams.get("room")!;
    await enter(pp[0],"阿柚");
    const originalHost=(await read(pp[0])).mySeat;
    await pp[0].evaluate(()=>localStorage.clear());
    await pp[0].goto(original);
    await pp[0].waitForURL(url=>url.searchParams.get("room")===code);
    await pp[0].waitForFunction(()=>!!JSON.parse((window as unknown as {render_game_to_text?:()=>string}).render_game_to_text?.()??"null")?.mySeat);
    assert.equal((await read(pp[0])).mySeat,originalHost,"原始直开链接回跳未复用原房原席");
    for(const [i,p] of pp.entries()){
      if(!i)continue;
      await p.goto(base);await p.getByTestId("hall-code").fill(code);await p.getByTestId("hall-join").click();
      await enter(p,["阿柚","南瓜拿铁","七喜","岚","小简"][i]);
    }
    const outsider=await browser.newPage();
    await outsider.goto(base+"/?game=uc&room="+code);await tag(outsider,"name").waitFor();
    const s=await read(outsider);assert.equal(s.mine,null);assert.equal(s.mySeat,null);
    await play(pp,false,"ordinary");await outsider.close();
    await Promise.all(pp.map(p=>p.context().close()));
  }
  if(process.env.UC_E2E_MODE!=="ordinary"){
    const pp=await agents(5);
    const H=pp[0];
    await H.goto(base);const start=H.locator('.hall2-party-entry a[href="/?party=new"]');
    await hit(start);await start.click();await H.locator(".party-lobby").waitFor();
    const code=new URL(H.url()).searchParams.get("party")!;
    // Launch short, then admit the remaining players via room code.
    await H.locator('.party-games button[data-game="uc"]').click();
    await H.locator(".party-detail .party-start-button").click();
    await H.getByRole("button",{name:"我看懂了"}).click({timeout:1800}).catch(()=>{});
    await tag(H,"start").waitFor();
    for(const p of pp.slice(1)){
      await p.goto(base);await p.getByTestId("hall-code").fill(code);await p.getByTestId("hall-join").click();
      await p.getByRole("button",{name:"我看懂了"}).click({timeout:1800}).catch(()=>{});
      await tag(p,"room").waitFor();
    }
    await play(pp,true,"party");
    await Promise.all(pp.map(p=>p.context().close()));
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close();}
