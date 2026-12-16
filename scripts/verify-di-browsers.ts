/** Chromium real UI acceptance for a local isolated drawing game. No production destination. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createServer } from "node:net";
import { chromium, type BrowserContext, type Page } from "playwright";

const envUrl = process.env.DI_TEST_URL;
const runs = process.argv.slice(2).length ? process.argv.slice(2) : ["3", "6", "8", "12", "party"];
const out = resolve(process.env.DI_TEST_EVIDENCE ?? join(tmpdir(), "drawing-impostor-acceptance"));
mkdirSync(out, { recursive: true });
const data = mkdtempSync(join(tmpdir(), "drawing-impostor-data-"));
const temp = createServer();
await new Promise<void>(r => temp.listen(0,"127.0.0.1",r));
const port = (temp.address() as { port: number }).port;
await new Promise<void>(r => temp.close(()=>r()));
const base = envUrl ?? "http://127.0.0.1:" + port;
if (!/^http:\/\/(?:localhost|127\.0\.0\.1):\d{1,5}$/.test(base)) throw Error("Acceptance is local only");
let log = "";
const child = envUrl ? undefined : spawn(process.execPath, ["--import","tsx","--import","./scripts/di-test-host.mjs","apps/server/src/main.ts"], {
  env: { ...process.env, PORT: String(port), HOST:"127.0.0.1", WT_DISABLE:"1", DBD_DATA_DIR: join(data,"rooms"), DI_DATA_DIR: join(data,"di") },
  stdio: ["ignore","pipe","pipe"],
});
child?.stdout?.on("data", b => { log += b; }); child?.stderr?.on("data", b => { log += b; });
const wait = (ms: number) => new Promise<void>(r => setTimeout(r,ms));
async function until(f: () => Promise<boolean>, label: string, ms = 10_000) {
  const start = Date.now(); let last: unknown;
  while (Date.now() - start < ms) {
    try { if (await f()) return; } catch (e) { last = e; }
    await wait(120);
  }
  throw Error("Timed out: " + label + (last ? " ("+String(last)+")" : ""));
}
const report: Record<string, unknown>[] = [];
const errors: string[] = [];
let browser: Awaited<ReturnType<typeof chromium.launch>> | undefined;
const capture = async (p: Page, name: string) => { await p.screenshot({path: join(out,name+".png"),animations:"disabled"}); };
type VoiceProbe = { calls:number; tracks:MediaStreamTrack[] };
type Client = { context: BrowserContext; page: Page; name: string; mobile: boolean; alive: boolean; ghost: boolean };
try {
  await until(async () => (await fetch(base+"/api/health")).ok, "local server", 20_000);
  browser = await chromium.launch({ executablePath: process.env.PW_CHROME ?? "/usr/bin/chromium", args:["--no-sandbox","--disable-audio-output","--disable-background-timer-throttling","--disable-backgrounding-occluded-windows","--use-fake-ui-for-media-stream","--use-fake-device-for-media-stream"] });
  async function make(i: number, n: number, name = "画手" + (i+1), shortDesktop = false): Promise<Client> {
    const mobile = !shortDesktop && (i === 0 || i === 1 || i === n-1);
    const width = mobile ? i === 0 ? 320 : i === 1 ? 390 : 430 : 1366;
    const context = await browser!.newContext({ viewport:shortDesktop ? {width:960,height:540} : {width,height:mobile ? (width === 320 ? 568 : 844) : 768}, isMobile:mobile, hasTouch:mobile, reducedMotion:"reduce",deviceScaleFactor:1 });
    await context.addInitScript(({ name, largeTable }) => {
      if (!localStorage.getItem("zl:nickname")) localStorage.setItem("zl:nickname",name);
      // A 12-context headless fixture has no physical output device. Use the normal player sound preference,
      // not console filtering. Smaller runs retain game sound; microphone/Party assertions are unchanged.
      if (largeTable) localStorage.setItem("di-sound","off");
    }, { name, largeTable:n>=8 });
    await context.route("**/api/voice/ice", route => route.fulfill({json:{iceServers:[{urls:"stun:127.0.0.1:9"}]}}));
    await context.addInitScript(() => {
      const probe: VoiceProbe = {calls:0,tracks:[]};
      (window as Window & {diMicTest?:VoiceProbe}).diMicTest = probe;
      if (!navigator.mediaDevices?.getUserMedia) return;
      const native = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async constraints => {
        probe.calls++;
        const stream = await native(constraints); probe.tracks.push(...stream.getAudioTracks());
        return stream;
      };
    });
    const page = await context.newPage(); page.setDefaultTimeout(12_000);
    page.on("requestfailed", req=>{if(req.url().includes("/socket.io")) console.log("socket request failed",name,req.failure()?.errorText);});
    page.on("pageerror", e => errors.push(n+"/"+name+" "+e.message));
    page.on("console", m => { if (m.type()==="error" && !/Failed to load resource/i.test(m.text())) errors.push(n+"/"+name+" "+m.text()); });
    return { context, page, name, mobile, alive:true, ghost:false };
  }
  const mic = (c: Client) => c.page.evaluate(() => {
    const m = (window as Window & {diMicTest?:VoiceProbe}).diMicTest;
    return {calls: m?.calls ?? -1, tracks: m?.tracks.filter(t => t.readyState==="live").map(t=>({ id:t.id, enabled:t.enabled })) ?? []};
  });
  const title = (c: Client) => c.page.getByRole("heading",{name:"你的画室",exact:false});
  const phase = (c: Client, p: string, timeout = 15_000) => c.page.locator('.di-table[data-phase="'+p+'"]').waitFor({timeout});
  const raster = async (page: Page, selector: string) => page.locator(selector).first().evaluate((canvas: HTMLCanvasElement) => {
    const c=canvas.getContext("2d")!, {width:w,height:h}=canvas;
    const data=c.getImageData(0,0,w,h).data;
    let count=0; let check=0;
    for(let s=0;s<data.length;s+=4) if(data[s]!<188&&data[s+1]!<188&&data[s+2]!<188) { count++; check=(check+s)>>>0; }
    return {count,check};
  });
  async function draw(c: Client, angle = 0) {
    const target = c.page.getByTestId("di-draw-canvas");
    await target.scrollIntoViewIfNeeded();
    const r = (await target.boundingBox())!;
    assert(r && r.width >= 170 && r.height >= 125, "worksheet too small");
    const y = r.y+r.height*(.27+((angle%6)*.07)), x=r.x+r.width*.28, far=r.x+r.width*.71;
    if (c.mobile) {
      const d = await c.context.newCDPSession(c.page);
      await d.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y}]});
      for (let step=1;step<=6;step++) await d.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:x+(far-x)*step/6,y:y+r.height*.15*Math.sin(step/3)}]});
      await d.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
      await d.detach();
    } else {
      await c.page.mouse.move(x,y); await c.page.mouse.down();
      await c.page.mouse.move(far,y+r.height*.19,{steps:8}); await c.page.mouse.up();
    }
    await until(async()=> (await raster(c.page,".di-own-frame canvas")).count>60, "local ink " + c.name,2500);
  }
  async function table(n: number) {
    const clients: Client[] = [];
    const errorCount = errors.length;
    const started = Date.now();
    try {
      const host = await make(0,n); clients.push(host);
      await host.page.goto(base+"/?game=di");
      await until(async()=>await host.page.getByTestId("di-connection").innerText()==="已连接","entry socket awaits server",15_000);
      assert.equal(await host.page.getByLabel("你的昵称").inputValue(),host.name);
      await host.page.getByRole("checkbox",{name:"公开招募房间"}).check();
      await host.page.getByRole("button",{name:"创建画室"}).click();
      await title(host).waitFor();
      const code = (await host.page.getByTestId("di-code").innerText()).trim();
      assert.equal(code.length,6);
      assert((await fetch(base+"/api/find-room?code="+code).then(r=>r.json())).games.includes("di"));
      if (n===3) await capture(host.page,"mobile-320-lobby");
      const size = n===3?1:n===6?2:n===8?2:3;
      await host.page.getByLabel("内鬼人数").selectOption(String(size));
      await host.page.getByLabel("画画时间").selectOption(n===12 ? "45" : "30");
      await host.page.getByLabel("讨论与投票").selectOption("20");
      await host.page.getByLabel("夜间时间").selectOption(n===12 ? "15" : "8");
      for(let i=1;i<n;i++) clients.push(await make(i,n));
      await Promise.all(clients.slice(1).map(async(c,i) => {
        if(n===3&&i===0){
          await c.page.goto(base+"/?game=di");
          await until(async()=>await c.page.getByTestId("di-connection").innerText()==="已连接","public socket",15_000);
          await c.page.getByRole("button",{name:"刷新房间",exact:true}).click();
          if (!await c.page.getByRole("button",{name:new RegExp(code)}).count()) {
            await capture(c.page,"public-before-join");
          }
          await c.page.getByRole("button",{name:new RegExp(code)}).click();
        } else await c.page.goto(base+"/?game=di&room="+code);
        await c.page.getByLabel("入座昵称").fill(c.name);
        await c.page.getByRole("button",{name:"加入本桌"}).click();
        await c.page.getByRole("button",{name:"我准备好了"}).click();
      }));
      await host.page.getByRole("button",{name:"开始游戏"}).click();
      await Promise.all(clients.map(async c => {
        await phase(c,"role");
        c.ghost = (await c.page.getByTestId("di-role").innerText())==="内鬼";
        assert.equal(await c.page.getByTestId("di-prompt").count() > 0,!c.ghost);
        await c.page.getByRole("button",{name:"我知道了"}).click();
      }));
      assert.equal(clients.filter(c=>c.ghost).length,size);
      await Promise.all(clients.map(c=>phase(c,"draw")));
      if(n===3) await capture(clients[1]!.page,"mobile-390-draw");
      if(n===8 || n===12) {
        const desktop=clients[3]!.page;
        const toolBottom=await desktop.locator(".di-toolbox").evaluate(el=>el.getBoundingClientRect().bottom);
        if(toolBottom>768) await capture(desktop,"FAIL-desktop-tool-"+n);
        assert(toolBottom<=768,"desktop tools below the viewport at 1366×768: "+toolBottom);
      }
      const mobileStartY = await host.page.evaluate(()=>scrollY);
      await Promise.all(clients.map((c,i)=>draw(c,i)));
      if(n===8) await capture(clients[3]!.page,"desktop-1366-draw");
      if(n===12) await capture(clients[3]!.page,"desktop-1366-12-live");
      assert.equal(await host.page.evaluate(()=>visualViewport?.scale),1);
      assert(Math.abs((await host.page.evaluate(()=>scrollY))-mobileStartY)<10, "touch stroke scrolled the whole view");
      if(n===12 || n===3){
        const local = await raster(host.page,".di-own-frame canvas");
        for(const other of (n===12 ? clients.slice(1) : clients.slice(1,2))){
          await host.page.getByRole("button",{name:"查看 "+other.name+" 的画",exact:true}).click();
          await until(async () => (await raster(host.page,".di-own-frame canvas")).count > 35, "live paper switched to "+other.name,3500);
          assert.equal(await host.page.getByRole("button",{name:"确认投票"}).count(),0);
        }
        if(n===12) await capture(host.page,"mobile-320-seat12-live");
        const last = clients[n-1]!;
        await last.page.getByRole("button",{name:"撤销上一笔"}).click();
        if(n===3) await host.page.getByRole("button",{name:"查看 "+last.name+" 的画",exact:true}).click();
        await until(async () => (await raster(host.page,".di-own-frame canvas")).count === 0,"seen undo",3500);
        await draw(last,2);
        await until(async () => (await raster(host.page,".di-own-frame canvas")).count > 35,"seen redraw",3500);
        await host.page.getByRole("button",{name:"回我的画板",exact:true}).click();
        const actual = await raster(host.page,".di-own-frame canvas");
        assert.deepEqual(actual,local);
        await host.page.evaluate(()=>localStorage.clear());
        await host.page.reload();
        await phase(host,"draw");
        await until(async () => (await raster(host.page,".di-own-frame canvas")).check === local.check,"same paper after reload with only cookie",4000);
        assert.equal(await host.page.getByRole("button",{name:/查看 .* 的画/}).count(),n-1);
        if(n===12){
          const target=clients[1]!;
          await host.page.getByRole("button",{name:"查看 "+target.name+" 的画",exact:true}).click();
          await until(async () => (await raster(host.page,".di-own-frame canvas")).count > 35,"other paper after reconnect",3500);
          await host.page.getByRole("button",{name:"回我的画板",exact:true}).click();
          const count0=(await raster(host.page,".di-own-frame canvas")).count;
          await draw(host,5);
          await until(async () => (await raster(host.page,".di-own-frame canvas")).count > count0,"keep drawing after switching back",3500);
        }
      }
      const playRounds = n===3 || n===12;
      const targetCrew = n===12;
      for(let pass=0;pass<5;pass++){
        const active = clients.filter(c=>c.alive);
        await Promise.all(active.map(c=>phase(c,"vote",65_000)));
        if(pass===0){
          if(n===8) await capture(clients[3]!.page,"desktop-1366-vote");
          if(n===3) await capture(host.page,"mobile-320-vote");
          if(n===12) await capture(clients[3]!.page,"desktop-1366-12-tile-gallery");
          const c=clients[1]!;
          await c.page.getByRole("button",{name:"放大 "+clients[0]!.name+" 的画",exact:true}).click();
          await c.page.getByRole("dialog",{name:clients[0]!.name+" 的大图"}).waitFor();
          assert.equal(await c.page.getByTestId("di-selected").innerText(),"还没选嫌疑人");
          await c.page.getByRole("button",{name:"关闭",exact:true}).click();
        }
        const target = active.find(c => c.ghost !== targetCrew)!;
        await Promise.all(active.map(async c => {
          if(c===target) await c.page.getByRole("button",{name:"跳过投票"}).click();
          else {
            await c.page.getByRole("button",{name:"选择 "+target.name+" 为嫌疑人",exact:true}).click();
            await c.page.getByRole("button",{name:"确认投票",exact:true}).click();
          }
        }));
        target.alive=false;
        await phase(host,"day");
        if(!playRounds) break;
        const expectedWin = !clients.some(c=>c.alive&&c.ghost) || clients.filter(c=>c.alive&&c.ghost).length >= clients.filter(c=>c.alive&&!c.ghost).length;
        if(expectedWin) break;
        await phase(host,"night");
        if(pass===0&&n===12) {
          const nightScreens=clients.filter(c=>!c.mobile && c.alive);
          await Promise.all([capture(host.page,"mobile-320-night"), ...[nightScreens.find(c=>c.ghost),nightScreens.find(c=>!c.ghost)].flatMap(c=>c?[capture(c.page,"desktop-1366-night-"+(c.ghost?"secret":"wait"))]:[])]);
        }
        const victim = clients.find(c=>c.alive&&!c.ghost)!;
        await Promise.all(clients.filter(c=>c.alive&&c.ghost).map(async c=>{
          await c.page.getByRole("button",{name:"夜间选择 "+victim.name,exact:true}).click();
          await c.page.getByRole("button",{name:"确认目标",exact:true}).click();
        }));
        victim.alive=false;
        await phase(host,"dawn");
        if(clients.filter(c=>c.alive&&c.ghost).length>=clients.filter(c=>c.alive&&!c.ghost).length) break;
      }
      if(playRounds){
        await phase(host,"result",12_000);
        assert.equal(await host.page.getByTestId("di-winner").innerText(),targetCrew?"内鬼获胜":"船员获胜");
        await capture(host.page,"mobile-320-result-"+n);
        const large = clients.find(c=>!c.mobile);
        if(large) await capture(large.page,"desktop-1366-result-"+n);
        await host.page.getByRole("button",{name:"翻开整局画册"}).click();
        await host.page.getByTestId("di-replay-prompt").waitFor();
        await host.page.getByRole("button",{name:"两幅并排"}).click();
        await host.page.getByRole("button",{name:"看结果"}).click();
        assert.equal(await host.page.locator(".di-replay-gallery canvas").count(),2);
        assert((await raster(host.page,".di-replay-gallery canvas")).count>35);
        await capture(host.page,"mobile-320-paired-replay-"+n);
        if(large){
          await large.page.getByRole("button",{name:"翻开整局画册"}).click();
          await large.page.getByTestId("di-replay-prompt").waitFor();
          await large.page.getByRole("button",{name:"两幅并排"}).click();
          await large.page.getByRole("button",{name:"看结果"}).click();
          await capture(large.page,"desktop-1366-paired-replay-"+n);
        }
        await host.page.getByRole("button",{name:"回结算"}).click();
        await host.page.getByRole("button",{name:"原房号再来一局"}).click();
        await title(host).waitFor();
        assert.equal((await host.page.getByTestId("di-code").innerText()).trim(),code);
      }
      assert((await Promise.all(clients.map(mic))).every(v=>v.calls===0),"普通房未经允许申请了麦克风");
      const layout = await host.page.evaluate(() => ({screen:innerWidth,scroll:document.documentElement.scrollWidth}));
      assert(layout.scroll <= layout.screen + 1, "page has horizontal overflow");
      assert.equal(errors.length, errorCount, errors.slice(errorCount).join("\n"));
      report.push({ n, impostors:size, code, passed:true, full:playRounds, realTouch:clients.filter(c=>c.mobile).length, desktop:n-clients.filter(c=>c.mobile).length, elapsed:Date.now()-started, avatarSwitch:n===12?11:n===3?2:0 });
      console.log("PASS",n,"players",playRounds?"full match, recall and rematch":"real draw and ballot");
    } catch(e) {
      const host=clients[0];
      if(host) { try { await capture(host.page,"FAIL-"+n); } catch { /* page may be closed */ } }
      if(clients[1]) { try { await capture(clients[1]!.page,"FAIL-"+n+"-guest"); } catch { /* page may be closed */ } }
      report.push({n,passed:false,error:String(e)});
      console.error("FAIL",n,e);
    } finally {
      for(const c of clients) await c.context.close();
    }
  }
  async function party() {
    const clients: Client[]=[];
    const errorCount=errors.length;
    try {
      const host = await make(0,3,"派对房主"); clients.push(host);
      await host.context.addInitScript(()=>localStorage.setItem("party-name","派对房主"));
      await host.page.goto(base+"/?party=new");
      await host.page.locator(".party-lobby").waitFor();
      const code=new URL(host.page.url()).searchParams.get("party");
      assert(code);
      for(let i=1;i<=2;i++){
        const c=await make(i,3,"派对友"+i,i===2); clients.push(c);
        await c.context.addInitScript(n=>localStorage.setItem("party-name",n),c.name);
        await c.page.goto(base+"/?party="+code);
        await c.page.locator(".party-lobby").waitFor();
      }
      await until(async()=> (await Promise.all(clients.map(mic))).every(v=>v.calls===1&&v.tracks.length===1),"existing lobby established virtual mic tracks",10_000);
      await clients[1]!.page.getByRole("button",{name:"闭麦",exact:true}).click();
      await until(async()=> (await mic(clients[1]!)).tracks[0]?.enabled===false,"legacy personal mute",3500);
      const beforeVoice=await Promise.all(clients.map(mic));
      await host.page.locator('.party-games button[data-game="di"]').click();
      await host.page.locator(".party-detail .party-start-button").click();
      await Promise.all(clients.map(async c=>{
        await title(c).waitFor();
        const briefing=c.page.getByRole("button",{name:"我看懂了",exact:true});
        if(await briefing.count()) await briefing.click();
      }));
      await capture(host.page,"party-mobile-lobby");
      const gameCode = await host.page.getByTestId("di-code").innerText();
      await host.page.getByLabel("画画时间").selectOption("30");
      await Promise.all(clients.slice(1).map(c=>c.page.getByRole("button",{name:"我准备好了"}).click()));
      await host.page.getByRole("button",{name:"开始游戏"}).click();
      await Promise.all(clients.map(async c=>{
        await phase(c,"role"); c.ghost=(await c.page.getByTestId("di-role").innerText())==="内鬼";
        await c.page.getByRole("button",{name:"我知道了"}).click(); await phase(c,"draw");
      }));
      assert.deepEqual(await Promise.all(clients.map(mic)),beforeVoice,"旧派对原轨和个人闭麦应保留，不能重新请求权限");
      assert.equal(await host.page.locator(".party-voice-trigger").count(),1);
      const desktop=clients[2]!, r=(await desktop.page.getByTestId("di-draw-canvas").boundingBox())!, margin=(await desktop.page.locator(".di-own-frame").boundingBox())!;
      assert(r.width>=252 && r.height>=196,"低桌面实际画布不够："+JSON.stringify(r));
      assert(r.width+20>=margin.width && r.height+20>=margin.height,"外框不能伪装成可画白纸");
      assert.equal(await desktop.page.getByTestId("di-draw-canvas").evaluate(c=>{const b=c.getBoundingClientRect();return document.elementFromPoint(b.x+6,b.y+12)===c;}),true);
      await desktop.page.mouse.move(margin.x+26,margin.y+25); await desktop.page.mouse.down();
      await desktop.page.mouse.move(margin.x+40,margin.y+62,{steps:6}); await desktop.page.mouse.up();
      await until(async () => (await raster(desktop.page,".di-own-frame canvas")).count>0,"actually sketch on the visible left edge",3500);
      const tools=await desktop.page.evaluate(()=>{
        const box=document.querySelector(".di-toolbox")!.getBoundingClientRect();
        const color=document.querySelector(".di-mix input")!, b=color.getBoundingClientRect();
        const top=document.querySelector(".party-game-frame")!.getBoundingClientRect();
        return {toolBottom:box.bottom,colorBottom:b.bottom,clipBottom:Math.min(innerHeight,top.bottom),hit:document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)===color};
      });
      assert(tools.toolBottom<=tools.clipBottom && tools.colorBottom<=tools.clipBottom && tools.hit,"调色及画具也要能在首屏操作："+JSON.stringify(tools));
      await capture(desktop.page,"party-960x540-real-left-edge");
      await Promise.all(clients.slice(0,2).map(c=>draw(c)));
      await capture(host.page,"party-mobile-draw");
      await desktop.page.reload(); await phase(desktop,"draw");
      assert.equal((await mic(desktop)).calls,0,"派对局中刷新不应自动申请麦克风");
      await until(async () => (await raster(desktop.page,".di-own-frame canvas")).count>0,"party reconnect retains ink",7000);
      const ghost=clients.find(c=>c.ghost)!;
      await Promise.all(clients.map(c=>phase(c,"vote",52_000)));
      await Promise.all(clients.map(async c=>{
        if(c===ghost) await c.page.getByRole("button",{name:"跳过投票"}).click();
        else {
          await c.page.getByRole("button",{name:"选择 "+ghost.name+" 为嫌疑人",exact:true}).click();
          await c.page.getByRole("button",{name:"确认投票"}).click();
        }
      }));
      await Promise.all(clients.map(c=>phase(c,"result",24_000)));
      assert.equal(await desktop.page.getByTestId("di-winner").innerText(),"船员获胜");
      await desktop.page.getByRole("button",{name:"翻开整局画册"}).click();
      await desktop.page.getByRole("button",{name:"两幅并排"}).click();
      await desktop.page.getByTestId("di-replay-prompt").waitFor();
      const player1=desktop.page.getByLabel("第 1 幅画",{exact:true}), player2=desktop.page.getByLabel("第 2 幅画",{exact:true});
      if(await player2.locator("option:checked").innerText()!==desktop.name) await player1.selectOption({label:desktop.name});
      const measures=await desktop.page.evaluate(()=>{
        const transport=document.querySelector(".di-replay-transport")!, tray=transport.getBoundingClientRect();
        const shellFrame=document.querySelector(".party-game-frame")!, frame=shellFrame.getBoundingClientRect();
        const cards=[...document.querySelectorAll(".di-replay-gallery canvas")].map(e=>e.getBoundingClientRect().toJSON());
        const heading=document.querySelector(".di-replay .di-section-top h1")!.getBoundingClientRect();
        const range=transport.querySelector("input")!, r=range.getBoundingClientRect();
        const button=document.querySelector(".di-replay .di-section-top button")!, b=button.getBoundingClientRect();
        return { cards,transport:tray.toJSON(),heading:heading.toJSON(),visualTop:frame.top,scrollTop:shellFrame.scrollTop,viewport:innerHeight,
          frameBottom:frame.bottom,hit:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===range,
          backHit:button.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)) };
      });
      assert.equal(measures.cards.length,2);
      assert(measures.cards.every(c=>c.y>=0 && c.bottom<measures.transport.y),"播放器不能盖住并排画作");
      assert(measures.scrollTop===0 && measures.heading.top>=measures.visualTop && measures.backHit &&
        measures.transport.bottom <= Math.min(measures.frameBottom,measures.viewport)+1 && measures.hit,"标题、返回键、画纸和播放条在无需滚动的首屏可用："+JSON.stringify(measures));
      await desktop.page.getByRole("button",{name:"看结果"}).click();
      await capture(desktop.page,"party-960x540-replay-pair-full");
      const scrub=desktop.page.getByLabel("回放进度",{exact:true}); await scrub.focus(); await scrub.press("Home");
      assert.equal(await scrub.inputValue(),"0","回放键盘 Seek 要可用");
      await desktop.page.getByRole("button",{name:"回结算"}).click();
      await host.page.getByText("查看派对积分",{exact:true}).click();
      await host.page.getByRole("button",{name:"同一批人再来"}).click();
      await Promise.all(clients.map(c=>title(c).waitFor()));
      assert.notEqual(await host.page.getByTestId("di-code").innerText(),gameCode);
      assert.equal(new URL(host.page.url()).searchParams.get("party"),code);
      assert.deepEqual(await mic(host),beforeVoice[0]);
      assert.deepEqual(await mic(clients[1]!),beforeVoice[1]);
      assert.equal((await mic(desktop)).calls,0);
      assert.equal(errors.length,errorCount,errors.slice(errorCount).join("\n"));
      console.log("PASS party: 3 UI seats, legacy mic/mute retained, no reload permission, 960x540 real left-edge ink, first-screen paired replay, same party rematch");
      report.push({party:true,n:3,passed:true,sharedVoiceButton:true,beforeVoice:beforeVoice.map(x=>x.calls),repeatVoice:await Promise.all(clients.map(async c=>(await mic(c)).calls)),canvas:r,tools,measures});
    } catch(e) {
      if(clients[0]) await capture(clients[0].page,"FAIL-party").catch(()=>{});
      report.push({party:true,passed:false,error:String(e)});
      console.error("FAIL party",e);
    } finally { for(const c of clients) await c.context.close(); }
  }
  for(const run of runs) { if(run==="party") await party(); else await table(Number(run)); }
} finally {
  if(browser) await browser.close();
  writeFileSync(join(out,"verification.json"),JSON.stringify({ at: new Date().toISOString(), base, report, pageErrors:errors },null,2));
  if (child) { writeFileSync(join(out,"server.log"),log); child.kill("SIGTERM"); }
}
if(report.some(r=>!r.passed)||!report.length) process.exitCode=1;
