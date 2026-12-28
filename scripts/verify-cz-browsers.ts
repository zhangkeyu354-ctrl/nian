import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Locator, type Page, type WebSocketRoute } from "playwright";
import type { CzSnapshot } from "../packages/shared/src/cz-protocol.ts";

const fixture=process.env.CZ_E2E_HINT_FILE;
type Witness={id:string;seats:{character:string;playerExamples:{hint:string}[]}[]};
const witnesses=new Map<string,Witness>((fixture?JSON.parse(readFileSync(fixture,"utf8")).cards:[]).map((x:Witness)=>[x.id,x]));
const dir=mkdtempSync(join(tmpdir(),"cz-playwright-"));
const out=process.env.CZ_E2E_OUTPUT??join(dir,"output");
mkdirSync(out,{recursive:true});
const reserve=createServer();
reserve.listen(0,"127.0.0.1");
await once(reserve,"listening");
const port=(reserve.address() as {port:number}).port;
reserve.close();await once(reserve,"close");
const base="http://127.0.0.1:"+port;
const child=spawn(process.execPath,["--import","tsx","apps/server/src/main.ts"],{
  env:{...process.env,PORT:String(port),HOST:"127.0.0.1",WT_DISABLE:"1",
    DBD_DATA_DIR:join(dir,"dbd"),CZ_DATA_DIR:join(dir,"cz"),PARTY_DATA_DIR:join(dir,"party")},
  stdio:["ignore","ignore","inherit"],
});
const browser=await chromium.launch(process.env.PW_CHROME?{executablePath:process.env.PW_CHROME}:{});
const errors:string[]=[];
const sizes=[{width:375,height:667},{width:1366,height:768},{width:390,height:844},
  {width:960,height:560},{width:430,height:932},{width:1280,height:720}];
const clueFrames = new WeakMap<Page, number>();
const interruption = new WeakMap<Page, { socket?: WebSocketRoute; holdJoin: boolean; holdClueAck?: boolean; heldClueAck?: boolean; release?: () => void }>();
const phases=["CLUES","GUESS","ROUND_END"] as const;
const fallback=["甲","乙","丙","丁","戊","己","庚","辛","壬","癸"];
const pause=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
const state=async(p:Page)=>{
  const snap=await p.evaluate(()=>JSON.parse((window as unknown as {render_game_to_text?:()=>string}).render_game_to_text?.()??"null"));
  assert(snap);return snap as CzSnapshot;
};
async function waitPhase(p:Page,phase:string,round:number){
  await p.waitForFunction(({phase,round})=>{
    const v=JSON.parse((window as unknown as {render_game_to_text?:()=>string}).render_game_to_text?.()??"null");
    return v?.view?.phase===phase&&v.view.round===round;
  },{phase,round});
}
async function health(){
  for(let i=0;i<130;i++){try{if((await fetch(base+"/api/health")).ok)return;}catch{} await pause(100);}
  throw Error("测试服务器未就绪");
}
async function pages(n:number){
  return await Promise.all(sizes.slice(0,n).map(async(viewport,i)=>{
    const ctx=await browser.newContext({viewport,isMobile:i===0||i===2||i===4,hasTouch:i===0||i===2||i===4,deviceScaleFactor:1});
    await ctx.addInitScript(name=>localStorage.setItem("zl:nickname",name),"棋友"+(i+1));
    const p=await ctx.newPage();
    if (i === 0 && process.env.CZ_RECONNECT_CHECK) {
      const link: NonNullable<ReturnType<typeof interruption.get>> = { holdJoin: false };
      interruption.set(p, link);
      await p.routeWebSocket("**/socket.io/**", socket => {
        const server = socket.connectToServer();
        let clueAckPrefix = "";
        server.onMessage(data => {
          if (clueAckPrefix && typeof data === "string" && data.startsWith(clueAckPrefix)) {
            link.heldClueAck = true;
          } else socket.send(data);
        });
        socket.onMessage(data => {
          if (typeof data==="string" && data.includes('"cz:join"')) link.socket=socket;
          if (link.holdJoin && typeof data === "string" && data.includes('"cz:join"')) {
            link.release = () => server.send(data);
          } else {
            if(link.holdClueAck && typeof data==="string" && data.includes('"cz:command"') && data.includes('"CLUES"')) {
              const id=data.match(/^42(\d+)\[/)?.[1];
              if(id) clueAckPrefix="43"+id+"[";
              link.holdClueAck=false;
            }
            server.send(data);
          }
        });
      });
    }
    p.on("pageerror",e=>errors.push(e.message));
    p.on("websocket",sock=>sock.on("framesent",({payload})=>{
      if(typeof payload==="string" && payload.includes('"cz:command"') && payload.includes('"CLUES"'))
        clueFrames.set(p,(clueFrames.get(p)??0)+1);
    }));
    return p;
  }));
}
async function screenshot(p:Page,n:string){
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),
    n+": 页面横向溢出");
  await p.screenshot({path:join(out,n+".png"),animations:"disabled"});
}
// Test the true pointer target, not just the presence of a locator behind a sheet.
async function hittable(control:Locator,label:string,scroll=false){
  if(scroll)await control.click({trial:true});
  const hit=await control.evaluate(el=>{
    const r=el.getBoundingClientRect();
    const x=r.left+r.width/2, y=r.top+r.height/2;
    return el.contains(document.elementFromPoint(x,y));
  });
  assert(hit,label+": 控件被覆盖或在视口外");
}
async function play(pp:Page[],mode:string,allRanges:{size:string;index:number}[]){
  const ranges=allRanges.filter(q=>q.index<pp.length);
  const deals=new Set<string>();
  let savedSeats:string[]=[];
  for(let r=1;r<=5;r++){
    await Promise.all(pp.map(p=>waitPhase(p,phases[0],r)));
    let views=await Promise.all(pp.map(state));
    const code=views[0].code;
    const file=JSON.parse(readFileSync(join(dir,"cz",code+".json"),"utf8"));
    const {id,center,seats}: {id:string;center:string;seats:string[]}=file.state.card;
    assert(!deals.has(id));deals.add(id);
    const n=pp.length;
    assert.deepEqual(views.map(v=>v.view!.mine),seats.slice(0,n));
    // 用户裁定（照规则视频）：不足 6 人时多翻开一个所有人都看得见的公开字
    assert(views.every(v=>(v.view!.open??null)===(n<6?seats[n]:null)),"公开字与人数不符");
    if(n<6)for(const p of pp)assert.equal(await p.getByTestId("cz-open-word").locator("strong").textContent(),seats[n]);
    else assert.equal(await pp[0].getByTestId("cz-open-word").count(),0);
    assert(views.every(v=>v.view?.phase==="CLUES"&&v.view?.clues===null&&v.view?.result===null&&!Object.hasOwn(v.view,"card")));
    if(r===1){
      savedSeats=views.map(v=>v.mySeat!);
      for(const q of ranges)await screenshot(pp[q.index],mode+"-"+q.size+"-clues");
      // IME Enter should not submit even when fields are otherwise complete.
      const p=pp[0]; const w=witnesses.get(id)?.seats.find(s=>s.character===seats[0]);
      const pair=w?.playerExamples.map(x=>x.hint)??fallback.filter(x=>!seats.includes(x)).slice(0,2);
      await p.getByTestId("cz-clue-1").fill(pair[0]);
      await p.getByTestId("cz-clue-2").fill(pair[1]);
      const prevented=await p.getByTestId("cz-clue-2").evaluate(el=>!el.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",isComposing:true,bubbles:true,cancelable:true})));
      assert(prevented,"中文输入法选字 Enter 未拦截");
      assert.equal((await state(p)).view!.locked[0],false);
      const link = interruption.get(p);
      if (link && !process.env.CZ_ACK_ONLY) {
        const second = p.getByTestId("cz-clue-2");
        await second.focus();
        link.holdJoin = true;
        assert(link.socket);
        link.socket.close({code: 1001, reason: "temporary test interruption"});
        const submit = p.getByTestId("cz-lock-clues");
        await p.getByText("连接恢复后可提交",{exact:false}).waitFor();
        assert(await submit.isDisabled(),"断线期间不得提交");
        assert.equal(await second.evaluate(el => document.activeElement === el),true,"断线导致正在写的提示格丢失焦点");
        assert.equal(await second.inputValue(),pair[1],"断线导致丢失提示草稿");
        assert(await second.isEditable(),"断线期间提示草稿应可继续编辑");
        for(let i=0;i<100 && !link.release;i++) await pause(50);
        assert(link.release,"未观察到重连后的入座请求");
        assert(await submit.isDisabled(),"收到重新入座结果前不得提交");
        await second.press("Enter");
        assert.equal(clueFrames.get(p)??0,0,"回到原座位前发出过旧命令");
        link.holdJoin=false;
        link.release();
        await p.waitForFunction(() => !document.querySelector<HTMLButtonElement>('[data-testid="cz-lock-clues"]')?.disabled);
        assert.equal((await state(p)).mySeat,savedSeats[0]);
        assert.equal(await second.inputValue(),pair[1]);
        assert.equal(await second.evaluate(el => document.activeElement === el),true);
        console.log(mode+": socket interruption retained focused editable draft; network recovery kept send disabled until seat sync");
      }
      // Check the real cookie backup on a reload after a WeChat-style localStorage wipe.
      await pp[1].evaluate(()=>localStorage.clear());
      await pp[1].reload();
      await waitPhase(pp[1],"CLUES",r);
      assert.equal((await state(pp[1])).mySeat,savedSeats[1]);
    }
    await Promise.all(pp.map(async(p,i)=>{
      const w=witnesses.get(id)?.seats.find(s=>s.character===seats[i]);
      const pair=w?.playerExamples.map(x=>x.hint)??fallback.filter(x=>!seats.includes(x)).slice(0,2);
      await p.getByTestId("cz-clue-1").fill(pair[0]);
      await p.getByTestId("cz-clue-2").fill(pair[1]);
      const lockClues=p.getByTestId("cz-lock-clues");
      if(r===1){
        await hittable(lockClues,mode+" 提交提示",true);
        if(i===0){
          const link=interruption.get(p);
          if(link)link.holdClueAck=true;
          const before=clueFrames.get(p)??0;
          const rect=(await lockClues.boundingBox())!;
          await p.mouse.dblclick(rect.x+rect.width/2,rect.y+rect.height/2);
          await p.waitForFunction(()=>{
            const v=JSON.parse((window as unknown as {render_game_to_text?:()=>string}).render_game_to_text?.()??"null");
            const i=v?.players?.findIndex((x:{playerId:string})=>x.playerId===v.mySeat);
            return v?.view?.phase==="GUESS" || (v?.view?.phase==="CLUES" && v?.view?.locked?.[i]);
          });
          assert.equal((clueFrames.get(p)??0)-before,1,mode+" 真实连续双击只应发送一次锁定");
          return;
        }
      }
      await lockClues.click();
    }));
    await Promise.all(pp.map(p=>waitPhase(p,"GUESS",r)));
    views=await Promise.all(pp.map(state));
    assert(views.every(v=>v.view?.result===null&&v.view?.clues?.filter(Boolean).length===n));
    if(r===1){
      for(const q of ranges)await screenshot(pp[q.index],mode+"-"+q.size+"-guess");
      const skipPage=pp[0];
      const intercepted=interruption.get(skipPage);
      if(intercepted){
        assert(intercepted.heldClueAck,"未拦截上阶段的 ACK");
        assert(await skipPage.getByTestId("cz-lock-guess").isEnabled(),"上阶段 ACK 丢失阻塞当前阶段猜字");
        console.log(mode+": lost CLUES acknowledgement did not block new GUESS phase");
      }
      await hittable(skipPage.getByTestId("cz-lock-guess"),mode+" 小屏首屏猜字主操作");
      await skipPage.getByTestId("cz-lock-guess").click();
      await skipPage.getByTestId("cz-confirm-skip").waitFor();
      assert.equal((await state(skipPage)).view!.locked[0],false,"首次『本轮不猜』不应锁定");
      await skipPage.getByRole("button",{name:"继续填写",exact:true}).click();
      await skipPage.waitForFunction(()=>document.activeElement?.getAttribute("data-testid")==="cz-guess-1");
      // Short visual viewport simulates less room while the software keyboard is visible.
      await pp[0].setViewportSize({width:375,height:480});
      await pp[0].getByTestId("cz-center-guess").focus();
      await pp[0].getByTestId("cz-lock-guess").scrollIntoViewIfNeeded();
      for(const id of ["cz-center-guess","cz-lock-guess"]){
        const box=await pp[0].getByTestId(id).boundingBox();
        assert(box&&box.y>=0&&box.y+box.height<=481,id+": 超出缩短的手机视口");
        await hittable(pp[0].getByTestId(id),mode+" 模拟键盘 "+id);
      }
      const spacing=await pp[0].getByTestId("cz-center-guess").evaluate(el=>{
        const input=el as HTMLInputElement;
        const help=input.closest(".cz-guess-center")?.querySelector(":scope > small");
        if(!help)return -Infinity;
        const css=getComputedStyle(input);
        const outset=Math.max(0,(parseFloat(css.outlineWidth)||0)+(parseFloat(css.outlineOffset)||0));
        return help.getBoundingClientRect().top-input.getBoundingClientRect().bottom-outset;
      });
      await screenshot(pp[0],mode+"-375x480-simulated-keyboard");
      assert(spacing>=5,`中心字帮助文字与可见焦点轮廓只隔 ${spacing.toFixed(1)}px`);
      console.log(mode+" center focus clearance: "+spacing.toFixed(1)+"px");
      await pp[0].setViewportSize(sizes[0]);
    }
    await Promise.all(pp.map(async(p,i)=>{
      const shuffled=seats.slice(0,n).filter((_,j)=>i!==j).reverse();
      for(const [j,g]of shuffled.entries())await p.getByTestId("cz-guess-"+(j+1)).fill(g);
      await p.getByTestId("cz-center-guess").fill(center);
      if(r===1)await hittable(p.getByTestId("cz-lock-guess"),mode+" 锁定猜测",true);
      await p.getByTestId("cz-lock-guess").click();
    }));
    await Promise.all(pp.map(p=>waitPhase(p,"ROUND_END",r)));
    views=await Promise.all(pp.map(state));
    assert(views.every(v=>v.view!.result?.center===center));
    assert.deepEqual(views[0].view!.result!.letters,seats.slice(0,n));
    const perfect=2*(n-1)+3;
    assert(views[0].view!.result!.gained.every(x=>x===perfect));
    if(r===1||r===5)for(const q of ranges)await screenshot(pp[q.index],mode+"-"+q.size+"-round-"+r);
    if(r===1)await Promise.all(pp.map(p=>hittable(p.getByTestId("cz-continue"),mode+" 揭牌继续",true)));
    await Promise.all(pp.map(p=>p.getByTestId("cz-continue").click()));
  }
  assert.equal(deals.size,5);
  if(mode==="ordinary"){
    await waitPhase(pp[0],"FINISHED",5);
    await screenshot(pp[0],"ordinary-375x667-finished");
  }else{
    await Promise.all(pp.map(p=>p.locator(".party-result").waitFor({timeout:25000})));
    await pp[0].locator(".party-result summary").click();
    await screenshot(pp[0],"party-375x667-settlement");
    await pp[0].getByRole("button",{name:"换一款",exact:true}).click();
    await Promise.all(pp.map(p=>p.locator(".party-lobby").waitFor({timeout:25000})));
    await screenshot(pp[0],"party-375x667-back-to-lobby");
  }
  console.log("PASS",mode,pp.length+" real browser seats / five complete rounds / privacy / same-seat reload / scoring",fixture?"using reviewed clue examples":"using transport test clues");
}
try{
  await health();
  if(process.env.CZ_E2E_MODE!=="party"){
    const ordinary=await pages(Number(process.env.CZ_ORDINARY_N??5));
    await ordinary[0].goto(base+"/");
    const gameCard=ordinary[0].getByTestId("cart-cz").first();
    await hittable(gameCard,"大厅《猜字解底》卡片",true);
    await gameCard.click();
    const open=ordinary[0].getByTestId("open-cz");
    await hittable(open,"大厅详情开房间",true);
    await ordinary[0].getByTestId("hall-detail").locator('img.ready[src*="cz-wide.webp"]').waitFor();
    await screenshot(ordinary[0],"ordinary-375x667-hall-detail");
    await open.click();
    await ordinary[0].waitForURL(/game=cz&room=[A-Z2-9]{4}/);
    await ordinary[0].getByTestId("cz-claim").waitFor();
    await screenshot(ordinary[0],"ordinary-375x667-entry");
    const url=ordinary[0].url();
    for(const [i,p]of ordinary.entries()){
      if(i)await p.goto(url);
      await p.getByTestId("cz-claim").waitFor();
      await p.getByTestId("cz-name").fill("棋友"+(i+1));
      await p.getByTestId("cz-claim").click();
      await p.waitForFunction(()=>!!JSON.parse((window as unknown as {render_game_to_text?:()=>string}).render_game_to_text?.()??"null")?.mySeat);
    }
    if(process.env.CZ_RECONNECT_CHECK){
      const p=ordinary[0];
      await p.evaluate(() => Object.defineProperty(navigator,"clipboard",{value:undefined,configurable:true}));
      const copy=p.getByRole("button",{name:"复制邀请链接",exact:true});
      await copy.click();
      const manual=p.getByRole("textbox",{name:"邀请链接",exact:true});
      assert.equal(await manual.inputValue(),url);
      assert(await manual.evaluate((el:HTMLInputElement)=>el.readOnly&&document.activeElement===el&&el.selectionStart===0&&el.selectionEnd===el.value.length));
      await manual.press("Escape");
      assert(await copy.evaluate(el=>document.activeElement===el),"Escape 未将焦点还给复制邀请按钮");
      console.log("ordinary: manual invite selected readonly public URL; Escape restored copy button focus");
    }
    await screenshot(ordinary[0],"ordinary-375x667-lobby");
    await ordinary[0].getByTestId("cz-start").click();
    await play(ordinary,"ordinary",[{size:"375x667",index:0},{size:"1366x768",index:1},{size:"960x560",index:3}]);
    await Promise.all(ordinary.map(p=>p.context().close()));
  }
  if(process.env.CZ_E2E_MODE!=="ordinary"){
    const pp=await pages(Number(process.env.CZ_PARTY_N??6));
    await pp[0].goto(base+"/");
    const partyOpen=pp[0].locator('.hall2-party-entry a[href="/?party=new&choose=1"]');
    await hittable(partyOpen,"大厅开房间",true);
    await partyOpen.click();
    await pp[0].getByRole("button",{name:"创建文字房",exact:true}).click();
    await pp[0].locator(".party-lobby").waitFor({timeout:15000});
    const pc=new URL(pp[0].url()).searchParams.get("party");
    assert(pc&&pc!=="new");
    for(const p of pp.slice(1)){
      await p.goto(base+"/?party="+pc+"&invite=1&mode=text");
      const join=p.getByRole("button",{name:"加入文字房",exact:true});
      await join.or(p.locator(".party-lobby")).waitFor();
      if(await join.isVisible())await join.click();
      await p.locator(".party-lobby").waitFor({timeout:15000});
    }
    await pp[0].locator('.party-games button[data-game="cz"]').click();
    await pp[0].locator(".party-detail .party-start-button").click();
    await Promise.all(pp.map(async p=>{
      const intro=p.getByRole("button",{name:"我看懂了"});
      try{await intro.click({timeout:3200});}catch{ /* intro can be already skipped */ }
    }));
    await pp[0].getByTestId("cz-start").click();
    await play(pp,"party",[{size:"390x844",index:2},{size:"1366x768",index:1}]);
    await Promise.all(pp.map(p=>p.context().close()));
  }
  assert.deepEqual(errors,[]);
}finally{
  await browser.close();if(child.exitCode===null){const done=once(child,"exit");child.kill("SIGTERM");await done;}
  if(process.env.CZ_E2E_OUTPUT)rmSync(dir,{recursive:true,force:true});
}
