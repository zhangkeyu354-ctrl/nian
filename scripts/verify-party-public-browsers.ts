import { chromium, webkit, type Page, type WebSocketRoute } from "playwright";
import { strict as assert } from "node:assert";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { solve, type Obj } from "../packages/reflex-race/src/engine.ts";

const base = process.env.PARTY_TEST_URL ?? "http://127.0.0.1:3105";
const ice = process.env.PARTY_TEST_ICE_JSON;
const engine = process.env.PARTY_TEST_ENGINE === "webkit" ? "webkit" : "chromium";
const out = resolve(process.env.OUT ?? "output/playwright/party-mode"); mkdirSync(out, { recursive: true });
const browser = engine === "webkit" ? await webkit.launch({headless:true}) : await chromium.launch({
  ...(process.env.PW_CHROME ? { executablePath:process.env.PW_CHROME } : {}), headless:true, ignoreDefaultArgs:["--mute-audio"],
  args:["--allow-loopback-in-peer-connection","--disable-features=WebRtcHideLocalIpsWithMdns","--force-webrtc-ip-handling-policy=default_public_and_private_interfaces","--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"],
});
console.log(`浏览器 ${engine} ${browser.version()}；仅本地测试，对端音频来自可控测试音源`);
const errors: string[] = [];
let guestRoute: { client:WebSocketRoute; server:WebSocketRoute } | undefined;
async function newPage(name:string, width=390, net=false) {
  const ctx=await browser.newContext({viewport:{width,height:width===360?740:844},hasTouch:true,isMobile:true,permissions:["microphone"]});
  ctx.setDefaultTimeout(14000);
  if(ice) await ctx.route("**/api/voice/ice", r=>r.fulfill({json:JSON.parse(ice)}));
  // Pass plain script: tsx's helper variables do not exist inside a browser document.
  await ctx.addInitScript(`(() => {
    try { localStorage.setItem("party-name",${JSON.stringify(name)}); } catch {}
    const q=window.modeQA={calls:0,tracks:[],pcs:[],contexts:[],delay:false,resolve:null};
    const wrapper=()=>{
      q.calls++;
      const ac=new AudioContext(),tone=ac.createOscillator(),volume=ac.createGain(),sink=ac.createMediaStreamDestination();
      tone.frequency.value=435;volume.gain.value=.16;tone.connect(volume).connect(sink);tone.start();void ac.resume();
      q.tracks.push(...sink.stream.getAudioTracks());q.contexts.push(ac);
      return q.delay ? new Promise(done=>q.resolve=()=>done(sink.stream)) : Promise.resolve(sink.stream);
    };
    const hook=()=>{
      try {
        const md=navigator.mediaDevices;
        if(!md){Object.defineProperty(navigator,"mediaDevices",{value:{getUserMedia:wrapper},configurable:true});q.syntheticSurface=true;}
        else if(md.getUserMedia!==wrapper){
          try{Object.defineProperty(Object.getPrototypeOf(md),"getUserMedia",{value:wrapper,configurable:true,writable:true});}catch{}
          if(md.getUserMedia!==wrapper)Object.defineProperty(md,"getUserMedia",{value:wrapper,configurable:true,writable:true});
        }
        q.hooked=navigator.mediaDevices?.getUserMedia===wrapper;
      }catch(e){q.hookError=String(e);}
    };hook();document.addEventListener("DOMContentLoaded",hook);window.addEventListener("load",hook);
    const native=window.RTCPeerConnection;
    if(native)window.RTCPeerConnection=new Proxy(native,{construct(Target,args){const pc=Reflect.construct(Target,args);q.pcs.push(pc);return pc;}});
  })();`);
  const page=await ctx.newPage(); page.on("pageerror",e=>errors.push(e.message));
  if(net) await page.routeWebSocket(/\/socket\.io\/.*transport=websocket/,client=>{guestRoute={client,server:client.connectToServer()};});
  return page;
}
const roomType = (page:Page, voice:boolean) => page.locator(".party-visibility").filter({hasText:voice?"语音房":"文字房"}).waitFor();
const micCalls=(page:Page)=>page.evaluate(()=>{const w=window as any;assertHook();return w.modeQA.calls;function assertHook(){if(!w.modeQA.hooked)throw Error("采集探针未安装："+String(w.modeQA.hookError??"unknown"));}});
const peerCount=(page:Page)=>page.evaluate(()=> (window as any).__partyVoicePeers?.size ?? 0);
const connect=(page:Page,count=1)=>page.waitForFunction(n=>{const ps=[...(window as any).__partyVoicePeers.values()];return ps.length===n&&ps.every((p:any)=>p.pc.connectionState==="connected");},count,{timeout:20000});
const choice=(p:Page)=>p.locator(".party-voice-choice-inline");
const open=(p:Page)=>choice(p).getByRole("button",{name:"开麦加入",exact:true}).click();
const listen=(p:Page)=>choice(p).getByRole("button",{name:"闭麦加入（只听）",exact:true}).click();
const clearAudio=(page:Page)=>page.waitForFunction(()=>{
  const w=window as any;return w.__partyVoicePeers?.size===0&&w.modeQA.pcs.every((p:RTCPeerConnection)=>p.connectionState==="closed")&&w.modeQA.tracks.every((t:MediaStreamTrack)=>t.readyState==="ended") && ![...document.querySelectorAll("audio")].some(a=>a.srcObject);
},undefined,{timeout:8000});
async function change(host:Page,mode:"voice"|"text",publicRoom=true){
  if(await host.locator(".party-game").isVisible()) await host.getByRole("button",{name:/^成员 \d/}).click();
  await host.getByRole("button",{name:"房间设置",exact:true}).click();
  const pane=host.getByRole("dialog",{name:"房间设置"});
  await pane.getByLabel("在大厅公开此房间").setChecked(publicRoom);
  await pane.getByLabel("房间类型").selectOption(mode);
  await pane.getByRole("button",{name:"保存房间信息"}).click();
  await pane.waitFor({state:"hidden"});
}
async function decodedVoice(p:Page){
  await p.waitForFunction(async()=>{
    for(const peer of (window as any).__partyVoicePeers.values()){
      const a:AnalyserNode|undefined=peer.analyser;if(!a||a.context.state!=="running")continue;
      const buffer=new Float32Array(a.fftSize);a.getFloatTimeDomainData(buffer);
      const rms=Math.sqrt(buffer.reduce((s,x)=>s+x*x,0)/buffer.length);
      const rows=[...(await peer.pc.getStats()).values()];
      if(rms>.005&&rows.some(x=>x.type==="inbound-rtp"&&x.packetsReceived>0))return true;
    }return false;
  },undefined,{timeout:15000});
}
async function enter(host:Page,clients:Page[],name:string) {
  await host.locator(".party-games button").filter({hasText:name}).click();
  const bot=host.getByLabel("用人机补位");if(await bot.isVisible())await bot.check();
  await host.getByRole("button",{name:"带大家进入游戏"}).click();
  for(const player of clients)await player.getByRole("button",{name:"我看懂了",exact:true}).click();
}
async function playThree(host:Page,guest:Page) {
  let last=0;
  for(let i=0;i<3;i++){
    await guest.waitForFunction(n=>{const g=document.querySelector('[data-testid="rr-game"]');return g&&Number(g.getAttribute("data-card"))>n&&!!document.querySelector('[data-testid="rr-items"]');},last);
    last=Number(await guest.getByTestId("rr-game").getAttribute("data-card"));
    const items=await guest.locator(".rr-item").evaluateAll(rows=>rows.map(n=>({obj:Number(n.getAttribute("data-obj")),color:Number(n.getAttribute("data-color"))})));
    const answer=solve(items as {obj:Obj;color:Obj}[]);assert.notEqual(answer,null);await guest.getByTestId("rr-btn-"+answer).click();
  }
  await Promise.all([host.getByTestId("rr-over").waitFor(),guest.getByTestId("rr-over").waitFor()]);
}
try {
  const host=await newPage("房主松子"), guest=await newPage("客人水杉",360,true), watcher=await newPage("大厅观察"), invite=await newPage("邀请观察",360);
  await host.goto(base+"/?party=new&choose=1",{waitUntil:"domcontentloaded"});
  await host.getByRole("button",{name:"创建文字房",exact:true}).click();await roomType(host,false);
  const code=new URL(host.url()).searchParams.get("party");assert.match(code??"",/^[A-HJ-NP-Z2-9]{4}$/);
  await watcher.goto(base+"/?view=public",{waitUntil:"domcontentloaded"});const listing=watcher.locator(".pl-card").filter({hasText:code!});
  assert.equal(await listing.count(),0,"私人房不能出现在公开列表");await change(host,"text");
  await listing.getByText("文字房",{exact:true}).waitFor();
  await guest.goto(`${base}/?party=${code}&invite=1`,{waitUntil:"domcontentloaded"});await guest.getByRole("button",{name:"加入文字房",exact:true}).click();await roomType(guest,false);
  await invite.goto(`${base}/?party=${code}&invite=1&mode=voice`,{waitUntil:"domcontentloaded"});await invite.getByText("朋友邀请你进文字房").waitFor();
  console.log("PASS: server room mode, public listing, code and open invitation agree on text");
  assert.equal(await guest.getByRole("button",{name:"房间设置",exact:true}).count(),0);
  assert.equal(await micCalls(host),0);assert.equal(await micCalls(guest),0);
  await change(host,"voice");
  await Promise.all([roomType(host,true),roomType(guest,true),listing.getByText("语音房",{exact:true}).waitFor(),invite.getByText("朋友邀请你进语音房").waitFor()]);
  for(const p of [host,guest])await choice(p).getByText("房主开启了语音",{exact:true}).waitFor();
  const styles=await choice(guest).getByRole("button").evaluateAll(nodes=>nodes.map(n=>{const s=getComputedStyle(n),r=n.getBoundingClientRect();return [s.color,s.backgroundColor,s.borderColor,s.fontWeight,r.height,document.activeElement===n];}));
  assert.equal(styles.length,2);assert.deepEqual(styles[0],styles[1]);assert(Number(styles[0][4])>=44);assert.equal(styles[0][5],false);
  assert.equal(await peerCount(host),0);assert.equal(await peerCount(guest),0);assert.equal(await micCalls(guest),0);
  await guest.screenshot({path:resolve(out,"01-voice-choice-360.png")});
  await watchInviteHasNoConsent();
  async function watchInviteHasNoConsent(){assert.equal(await micCalls(invite),0);assert.equal(await peerCount(invite),0);}
  await listen(guest);await open(host);await Promise.all([connect(host),connect(guest)]);await decodedVoice(guest);
  assert.equal(await micCalls(guest),0);assert.equal(await micCalls(host),1);
  console.log("PASS: realtime open/entry roles equal no capture before click, public and invitation update, actual receive-only output");
  await enter(host,[host,guest],"眼疾手快");await host.locator(".rr-quick button",{hasText:/^3$/}).click();await host.getByTestId("rr-start").click();await guest.getByTestId("rr-game").waitFor();
  const table = await guest.getByTestId("rr-game").evaluate(node=>node.closest(".party-game")!==null); assert(table);
  const cardBefore=await guest.getByTestId("rr-game").getAttribute("data-card");
  const guestUrl=guest.url(),hostUrl=host.url();
  await change(host,"text");
  await Promise.all([clearAudio(host),clearAudio(guest),listing.getByText("文字房",{exact:true}).waitFor(),invite.getByText("朋友邀请你进文字房").waitFor()]);
  assert.equal(await guest.locator(".party-voice-trigger").count(),0);assert.equal(await guest.getByTestId("rr-game").getAttribute("data-card"),cardBefore);
  assert.equal(guest.url(),guestUrl);assert.equal(host.url(),hostUrl);
  await change(host,"voice");await choice(guest).getByText("房主开启了语音").waitFor();
  assert.equal(await guest.locator(".party-voice-choice-inline button",{hasText:"点一下恢复开麦"}).count(),0);
  assert.equal(await micCalls(guest),0);assert.equal(await micCalls(host),1);
  await listen(guest);await listen(host);await Promise.all([connect(host),connect(guest)]);
  await playThree(host,guest);console.log("PASS: mode flips inside RR preserve both original URLs, live card and complete settlement");
  const result=host.locator(".party-result");await result.locator("summary").click();await host.getByRole("button",{name:"同一批人再来"}).click();
  for(const p of [host,guest])await p.getByRole("button",{name:"我看懂了",exact:true}).click();
  await host.locator(".rr-quick button",{hasText:/^3$/}).click();await host.getByTestId("rr-start").click();await playThree(host,guest);
  await result.locator("summary").click();await host.getByRole("button",{name:"换一款"}).click();await roomType(host,true);await roomType(guest,true);
  await enter(host,[host,guest],"双胞胎");await host.locator(".party-game").getByRole("button",{name:"开始",exact:true}).click();await guest.locator(".tw-stage").waitFor();
  assert.equal(await peerCount(guest),1);await host.locator(".party-back-mini").click();await roomType(host,true);await roomType(guest,true);
  console.log("PASS: replay same members, change game, original receive-only behavior");
  // On a genuine offline signaling break, a change from another client wins the old consent.
  await guest.context().setOffline(true);
  assert(guestRoute);await Promise.all([guestRoute.client,guestRoute.server].map(side=>side.close({code:1012,reason:"local QA reconnect"})));
  await change(host,"text");await guest.context().setOffline(false);await roomType(guest,false);await clearAudio(guest);assert.equal(await micCalls(guest),0);
  await change(host,"voice");await choice(host).waitFor();await choice(guest).waitFor();
  await guest.evaluate(()=>{(window as any).modeQA.delay=true;});await open(guest);
  await guest.waitForFunction(()=>!!(window as any).modeQA.resolve);
  await change(host,"text");await guest.evaluate(()=>{(window as any).modeQA.resolve();});await clearAudio(guest);
  assert.equal(await guest.locator(".party-voice-trigger").count(),0);
  console.log("PASS: actual signaling break during switch restores current text; late getUserMedia track ends without rejoining");
  for(let i=0;i<5;i++){
    await change(host,"voice");await choice(guest).waitFor();assert.equal(await micCalls(guest),1);assert.equal(await peerCount(guest),0);
    await change(host,"text");await roomType(guest,false);await clearAudio(guest);
  }
  await guest.evaluate(()=>{(window as any).modeQA.delay=false;});
  await change(host,"voice");await choice(guest).waitFor();await listen(host);await open(guest);await Promise.all([connect(host),connect(guest)]);await decodedVoice(host);
  await guest.reload({waitUntil:"domcontentloaded"});await roomType(guest,true);
  const restore=choice(guest).getByRole("button",{name:"点一下恢复开麦",exact:true});await restore.waitFor();
  assert.equal(await micCalls(guest),0);assert.equal(await peerCount(guest),0);
  await guest.screenshot({path:resolve(out,"02-manual-restore-360.png")});
  await restore.click();await Promise.all([connect(host),connect(guest)]);assert.equal(await micCalls(guest),1);await decodedVoice(host);
  const storage=await guest.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith("party-voice")));assert.deepEqual(storage,[]);
  await change(host,"text",false);await Promise.all([clearAudio(host),clearAudio(guest)]);await listing.waitFor({state:"detached"});
  assert.deepEqual(errors,[]);
  console.log(`PASS: ${code} repeated five cycles, no saved consent, deliberate mic restore, existing public→private regression`);
} finally { await browser.close(); }
