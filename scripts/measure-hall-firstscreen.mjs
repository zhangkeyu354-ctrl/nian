import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {performance} from 'node:perf_hooks';
import {spawn} from 'node:child_process';
const root=resolve(process.env.REPO||process.cwd());
const require=createRequire(root+'/package.json');
const {chromium,devices}=require('playwright');
// Build once, then run this against that built version. PERF_REPEAT=3 for median results.
// No production URLs: the script launches its own loopback server/data directory.
const label=process.argv[2]||'base';
const out=resolve(process.env.PERF_OUT||'perf-hall-artifacts', label);
mkdirSync(out+'/data',{recursive:true});
const port=3717, origin='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['--import','tsx','apps/server/src/main.ts'],{cwd:root,env:{...process.env,PORT:String(port),HOST:'127.0.0.1',DBD_DATA_DIR:out+'/data',ASSET_CDN_BASE:'off',FEEDBACK_GITHUB_TOKEN:'',FEEDBACK_GITHUB_REPO:''},stdio:['ignore','inherit','inherit']});
let browser;
try{
browser=await chromium.launch({...(process.env.CHROMIUM?{executablePath:process.env.CHROMIUM}:{}),args:['--no-sandbox']});
const profiles=[
{name:'desktop-fast',device:{viewport:{width:1366,height:768},deviceScaleFactor:1},latency:20,down:20e6/8,up:10e6/8,cpu:1},
{name:'phone-standard',device:devices['iPhone 13'],latency:80,down:5e6/8,up:2e6/8,cpu:4},
{name:'phone-weak',device:devices['iPhone 13'],latency:150,down:1.6e6/8,up:768e3/8,cpu:4},
{name:'phone-weak-direct-party',route:'/?party=new&choose=1',selector:'.entry-opt-voice',device:devices['iPhone 13'],latency:150,down:1.6e6/8,up:768e3/8,cpu:4},
{name:'phone-weak-direct-game',route:'/?game=rr',selector:'[data-testid="rr-create"]',device:devices['iPhone 13'],latency:150,down:1.6e6/8,up:768e3/8,cpu:4},
{name:'phone-standard-direct-party',route:'/?party=new&choose=1',selector:'.entry-opt-voice',device:devices['iPhone 13'],latency:50,down:5e6/8,up:2e6/8,cpu:4},
{name:'phone-weak-party-invite',invitation:'party',selector:'.party-entry-gate, .party-lobby',device:devices['iPhone 13'],latency:150,down:1.6e6/8,up:768e3/8,cpu:4},
{name:'phone-weak-voice-invite',invitation:'voice',selector:'.party-entry-gate, .party-lobby',device:devices['iPhone 13'],latency:150,down:1.6e6/8,up:768e3/8,cpu:4},
{name:'phone-weak-game-invite',invitation:'game',selector:'[data-testid="rr-claim"], [data-testid="rr-start"]',device:devices['iPhone 13'],latency:150,down:1.6e6/8,up:768e3/8,cpu:4}
];
const result=[];
const group=p=>p.includes('/assets/hall/')?'cover':p.includes('.woff')?'font':p.includes('.js')?'js':p.includes('.css')?'css':p.includes('/api/')?'api':p.includes('socket.io')?'socket':'other';
for(let i=0;i<180;i++){try{if((await fetch(origin+'/api/health?lite=1')).ok)break}catch{}if(i===179)throw Error('server startup timeout');await new Promise(r=>setTimeout(r,500))}
const only=process.env.PERF_PROFILES?.split(",");
const selected=only?profiles.filter(p=>only.includes(p.name)):profiles;
let invitesReady=false;
async function prepareInvites(){
 if(invitesReady)return; invitesReady=true;
 const host=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const party=await host.newPage();
 await party.goto(origin+"/?party=new&choose=1");
 await party.getByRole("button",{name:"创建文字房",exact:true}).click();
 await party.locator(".party-lobby").waitFor();
 const pcode=new URL(party.url()).searchParams.get("party");
 if(!pcode||pcode==="new")throw new Error("isolated party invite fixture failed");
 const voiceContext=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const voice=await voiceContext.newPage();await voice.goto(origin+"/?party=new&choose=1");
 await voice.locator(".entry-opt-voice input").check();await voice.getByRole("button",{name:"闭麦加入（只听）",exact:true}).click();await voice.locator(".party-lobby").waitFor();
 const vcode=new URL(voice.url()).searchParams.get("party");if(!vcode||vcode==="new")throw new Error("isolated voice invite fixture failed");
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const game=await context.newPage();await game.goto(origin+"/?game=rr");await game.getByTestId("rr-create").click();
 await game.waitForURL(/room=/);await game.getByTestId("rr-claim").or(game.getByTestId("rr-start")).waitFor();
 if(await game.getByTestId("rr-claim").isVisible()){await game.getByTestId("rr-name").fill("测速房主");await game.getByTestId("rr-claim").click();}
 const gcode=new URL(game.url()).searchParams.get("room");
 if(!gcode)throw new Error("isolated game invite fixture failed");
 for(const p of selected){if(p.invitation==="party")p.route="/?party="+pcode+"&invite=1&mode=text";if(p.invitation==="voice")p.route="/?party="+vcode+"&invite=1&mode=voice";if(p.invitation==="game")p.route="/?game=rr&room="+gcode;}
}
for(const config of selected){
if(config.invitation)await prepareInvites();
for(let run=0; run<(process.env.PERF_REPEAT?+process.env.PERF_REPEAT:3);run++){
const ctx=await browser.newContext({...config.device});
await ctx.addInitScript(selector=>{window.__perfLong=[];window.__perfLcp=[];window.__perfMarks={};let sawBoot=false;
 const mark=()=>{const m=window.__perfMarks,now=performance.now(),boot=document.getElementById('boot');if(boot)sawBoot=true;if(sawBoot&&!boot&&m.bootRemoved==null)m.bootRemoved=now;if(document.querySelector('#root > *')&&m.root==null)m.root=now;if(document.querySelector(selector)&&m.route==null)m.route=now;if(m.root!=null&&m.route!=null&&m.bootRemoved!=null)observer.disconnect();};
 const observer=new MutationObserver(mark);observer.observe(document,{childList:true,subtree:true});mark();
 try{new PerformanceObserver(list=>window.__perfLong.push(...list.getEntries().map(x=>({startTime:x.startTime,duration:x.duration})))).observe({type:'longtask',buffered:true});new PerformanceObserver(list=>window.__perfLcp.push(...list.getEntries().map(x=>({startTime:x.startTime,size:x.size,url:x.url})))).observe({type:'largest-contentful-paint',buffered:true})}catch{}},config.selector||'[data-testid="hall-search"]');
const page=await ctx.newPage(),cdp=await ctx.newCDPSession(page);
await cdp.send('Network.enable');await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:config.latency,downloadThroughput:config.down,uploadThroughput:config.up,connectionType:config.name==='desktop-fast'?'wifi':'cellular4g'});
await cdp.send('Emulation.setCPUThrottlingRate',{rate:config.cpu});
let requests=new Map(),errors=[];
cdp.on('Network.requestWillBeSent',e=>requests.set(e.requestId,{url:e.request.url,type:e.type,time:e.timestamp}));
cdp.on('Network.responseReceived',e=>{let r=requests.get(e.requestId);if(r){r.status=e.response.status;r.encoding=e.response.headers['content-encoding']??e.response.headers['Content-Encoding'];r.cache=!!(e.response.fromDiskCache||e.response.fromPrefetchCache);}});
cdp.on('Network.requestServedFromCache',e=>{let r=requests.get(e.requestId);if(r)r.cache=true});
cdp.on('Network.loadingFinished',e=>{let r=requests.get(e.requestId);if(r){r.bytes=e.encodedDataLength;r.end=e.timestamp}});
page.on('pageerror',e=>errors.push(String(e)));
for(const cache of ['cold','warm']){
 requests.clear();errors=[];
 const t0=performance.now();
 await page.goto(origin+(config.route||'/'),{waitUntil:'commit',timeout:60000});
 await page.locator(config.selector||'[data-testid="hall-search"]').waitFor({state:'visible',timeout:90000});
 await page.waitForFunction(()=>!document.getElementById('boot'),null,{timeout:90000});
 const ready=Math.round(performance.now()-t0);
 const readyPerf=await page.evaluate(()=>({now:performance.now(),marks:window.__perfMarks,long:window.__perfLong,paint:performance.getEntriesByType('paint').map(e=>[e.name,e.startTime]),dom:document.querySelectorAll('*').length,resources:performance.getEntriesByType('resource').length}));
 const beforeImgs=await page.evaluate(()=>Array.from(document.querySelectorAll('.hall2-grid .hall-cover-img')).filter(i=>{let r=i.getBoundingClientRect();return r.top<innerHeight-55&&r.bottom>0&&r.width>0}).map(i=>({src:i.getAttribute('src'),loaded:i.complete&&i.naturalWidth>0})));
 let fullyVisible=true;try{await page.waitForFunction(()=>{const a=Array.from(document.querySelectorAll('.hall2-grid .hall-cover-img')).filter(i=>{let r=i.getBoundingClientRect();return r.top<innerHeight-55&&r.bottom>0&&r.width>0});return a.length===0||a.every(i=>i.complete&&i.naturalWidth>0)},null,{timeout:90000})}catch{fullyVisible=false}
 const imagesReady=Math.round(performance.now()-t0);
 if(run===0) await page.screenshot({path:out+'/'+config.name+'-'+cache+'.png',animations:'allow'});
 await page.waitForTimeout(2000);
 const perfData=await page.evaluate(()=>({long:window.__perfLong,lcp:window.__perfLcp,nav:performance.getEntriesByType('navigation').map(e=>({responseStart:e.responseStart,domContentLoaded:e.domContentLoadedEventEnd,transferSize:e.transferSize})),resources:performance.getEntriesByType('resource').map(x=>({url:x.name,startTime:x.startTime,responseEnd:x.responseEnd,transferSize:x.transferSize,encodedBodySize:x.encodedBodySize,decodedBodySize:x.decodedBodySize}))}));
 const stats={};for(const x of requests.values()){const k=group(x.url);const z=stats[k]??(stats[k]={requested:0,done:0,bytes:0,cache:0,unfinished:0});z.requested++;if(x.cache)z.cache++;if(x.end){z.done++;z.bytes+=x.cache?0:x.bytes??0}else z.unfinished++}
 const row={label,profile:config.name,run,cache,ready,imagesReady,fullyVisible,beforeImgs,readyPerf,stats,errors,perfData,requests:[...requests.values()]};result.push(row);
 console.log('PERF',JSON.stringify({label,profile:config.name,run,cache,ready,imagesReady,visible:beforeImgs.length,initialLoaded:beforeImgs.filter(x=>x.loaded).length,stats,dom:readyPerf.dom,marks:readyPerf.marks,long:readyPerf.long.reduce((a,x)=>a+x.duration,0),errors}));
 writeFileSync(out+'/results.json',JSON.stringify(result,null,2));
 if(errors.length)throw Error('pageerror: '+errors.join(', '));
}
await ctx.close();
}
}
}finally{await browser?.close();server.kill()}
