/** Closed local fixture. The proxy represents a second device on the advertised Wi-Fi subnet. */
import assert from "node:assert/strict";
import { createServer, request } from "node:http";
import { connect } from "node:net";
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const origin = new URL(process.env.DI_TEST_URL ?? "http://localhost:35146");
assert.equal(origin.hostname,"localhost","Use the loopback URL printed by the LAN preview launcher");
const lanHost = `${process.env.DI_TEST_IP ?? "192.168.98.41"}:${origin.port}`;
const evidence = process.env.DI_TEST_EVIDENCE ?? "evidence";
mkdirSync(evidence,{recursive:true});
function target(req) {
  const url = new URL(req.url,`http://${req.headers.host}`);
  return url.host === lanHost ? url : null;
}
const bridge = createServer((req,res) => {
  const url=target(req);
  if(!url){res.writeHead(403).end();return;}
  const outgoing=request({hostname:"127.0.0.1",port:origin.port,path:url.pathname+url.search,method:req.method,headers:req.headers},r=>{res.writeHead(r.statusCode ?? 502,r.headers);r.pipe(res)});
  outgoing.on("error",()=>res.writeHead(502).end()); req.pipe(outgoing);
});
bridge.on("connect",(req,socket,head)=>{
  if(req.url!==lanHost){socket.end("HTTP/1.1 403 Forbidden\r\n\r\n");return;}
  const upstream=connect({host:"127.0.0.1",port:+origin.port},()=>{socket.write("HTTP/1.1 200 Connection Established\r\n\r\n");if(head.length) upstream.write(head); socket.pipe(upstream).pipe(socket)});
  upstream.on("error",()=>socket.destroy()); socket.on("error",()=>upstream.destroy());
});
bridge.on("upgrade",(req,socket,head)=>{
  const url=target(req);
  if(!url){socket.end("HTTP/1.1 403 Forbidden\r\n\r\n");return;}
  const upstream=connect({host:"127.0.0.1",port:+origin.port},()=>{
    upstream.write(`${req.method} ${url.pathname}${url.search} HTTP/${req.httpVersion}\r\n`);
    for(let i=0;i<req.rawHeaders.length;i+=2) upstream.write(`${req.rawHeaders[i]}: ${req.rawHeaders[i+1]}\r\n`);
    upstream.write("\r\n"); if(head.length) upstream.write(head); socket.pipe(upstream).pipe(socket);
  });
  upstream.on("error",()=>socket.destroy()); socket.on("error",()=>upstream.destroy());
});
await new Promise<void>(r=>bridge.listen(0,"127.0.0.1",r));
const bind=bridge.address(); assert(bind&&typeof bind!=="string");
const browser=await chromium.launch({executablePath:process.env.PW_CHROME,args:["--disable-audio-output","--disable-background-timer-throttling","--no-sandbox"]});
const missing=new Set<string>(), cases={},errors:string[]=[];
function record(p) {p.on("pageerror",e=>errors.push(e.message));p.on("response",r=>{if(r.status()>=400&&r.url().includes("/assets/")) missing.add(new URL(r.url()).pathname)})}
try {
  const hostContext=await browser.newContext({viewport:{width:1366,height:768},permissions:["clipboard-read","clipboard-write"]});
  const host=await hostContext.newPage(); record(host);
  await host.goto(origin.href);
  const card=host.getByRole("button",{name:/画里有鬼/}).first(); await card.click();
  await host.getByRole("dialog").getByRole("link",{name:"开房间"}).click();
  await host.getByLabel("你的昵称").fill("本地邀请甲");
  await host.getByRole("button",{name:"创建画室",exact:true}).click();
  const room=(await host.getByTestId("di-code").innerText()).trim();
  const invite=host.getByRole("button",{name:"邀请朋友",exact:true}); await invite.focus(); await invite.press("Enter");
  await host.getByText("邀请已复制",{exact:true}).waitFor();
  const url=await host.evaluate(()=>navigator.clipboard.readText());
  assert.equal(url,`http://${lanHost}/?game=di&room=${room}`);
  cases.clipboard={localhostSource:new URL(host.url()).hostname,advertisedHost:new URL(url).host,roomCodeRetained:new URL(url).searchParams.get("room")===room,activation:"keyboard"};
  await host.screenshot({path:evidence+"/lan-host-copied.png"});

  const guestContext=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,proxy:{server:`http://127.0.0.1:${bind.port}`}});
  const guest=await guestContext.newPage(); record(guest);
  await guest.goto(url);
  await guest.getByLabel("入座昵称").fill("同网来客乙");
  await guest.getByRole("button",{name:"加入本桌",exact:true}).tap();
  await host.getByText("同网来客乙",{exact:true}).waitFor();
  assert.equal((await guest.getByTestId("di-code").innerText()).trim(),room);
  assert.equal(new URL(guest.url()).host,lanHost);
  await guest.getByRole("button",{name:"邀请朋友",exact:true}).tap();
  const manual=guest.getByRole("textbox",{name:"邀请链接",exact:true}); await manual.waitFor();
  assert.equal(await manual.inputValue(),url);
  cases.secondContext={realJoin:true,view:"390×844",linkUnchanged:true,manualClipboardFallback:true,network:"local proxy fixture, not physical Wi-Fi"};
  await guest.screenshot({path:evidence+"/lan-guest-joined.png"});

  const noLan=await hostContext.newPage();
  await noLan.route("**/api/di/lan-invite",f=>f.fulfill({json:{origins:[]}}));
  await noLan.goto(origin.href+"?game=di&room="+room); await noLan.getByText(/未找到可分享的局域网地址/).waitFor();
  assert(await noLan.getByRole("button",{name:"邀请朋友",exact:true}).isDisabled());
  cases.noNetwork={fallbackExplanation:true,noLoopbackCopy:true};
  const assets=["/assets/cc0/sfx/ui_click1.mp3","/assets/crime-scene/cards/clue-009-512.webp","/assets/crime-scene/cards/means-001-512.webp"];
  const statuses=await Promise.all(assets.map(async a=>[a,(await hostContext.request.get(origin.origin+a)).status()]));
  assert(statuses.every(([,status])=>status===200)); assert.equal(missing.size,0); assert.deepEqual(errors,[]);
  cases.assets=statuses;
  writeFileSync(evidence+"/invite-verification.json",JSON.stringify(cases,null,2));
  console.log("PASS LAN: homepage → host loopback → copied private IPv4 → second independent guest → same room; manual/no-address fallbacks and all 3 missing assets checked");
} finally {await browser.close();bridge.closeAllConnections();await new Promise(r=>bridge.close(r));}
