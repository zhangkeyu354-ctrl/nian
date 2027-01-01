// Local-only, isolated live room + real entry UI. The game engine is driven in-process;
// no test control endpoint, deployed credentials, or production rooms are involved.
import {createServer} from "node:http";
import {mkdtempSync,rmSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {Server} from "socket.io";
import {createServer as viteServer} from "vite";
import {chromium} from "playwright";
import assert from "node:assert/strict";
import {attachRichTown,type RichRoom} from "../apps/server/src/rt-rooms.ts";
import {attachParty} from "../apps/server/src/party.ts";


const dir=mkdtempSync(join(tmpdir(),"rt-receipt-e2e-"));
const vite=await viteServer({configFile:"apps/web/vite.config.ts",server:{middlewareMode:true,hmr:false}});
const http=createServer((req,res)=>{if(req.url?.startsWith("/api/")){res.setHeader("content-type","application/json");res.end('{"account":null}');return;}vite.middlewares(req,res);});
const io=new Server(http);const rt=attachRichTown(io,join(dir,"tables"),{idleMs:3600000,maxRooms:16});attachParty(io,join(dir,"party"),[rt.adapter]);
await new Promise<void>(ok=>http.listen(0,"127.0.0.1",ok));const port=(http.address() as {port:number}).port,base="http://127.0.0.1:"+port;
const b=await chromium.launch({...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{}),args:["--no-sandbox","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
try{
 const hc=await b.newContext({viewport:{width:1250,height:820}}),gc=await b.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
 const h=await hc.newPage(),g=await gc.newPage();for(const p of [h,g]){p.setDefaultTimeout(30000);p.on("pageerror",e=>console.error("pageerror:",e.message));}
 await h.goto(base+"/?game=rt");await h.getByLabel("昵称").fill("山茶");await h.getByRole("button",{name:"开一桌"}).click();await h.getByTestId("rt-lobby").waitFor();
 const code=new URL(h.url()).searchParams.get("room")!;await g.goto(base+"/?game=rt&room="+code);await g.getByLabel("昵称").fill("海盐");
 await g.getByRole("button",{name:"坐下"}).click();
 if(await g.getByTestId("rt-landscape-prompt").isVisible())await g.setViewportSize({width:844,height:390});
 await g.getByTestId("rt-ready").click();await h.getByRole("button",{name:"自定义",exact:true}).click();
 await h.getByRole("textbox",{name:"轮数"}).fill("1");await h.getByRole("button",{name:"确定",exact:true}).click();await h.getByTestId("rt-start").click();
 const room=rt.rooms.get(code)!;
 // End a one-round game with the actual room methods. Never synthesize a result packet.
 const finish=async(room:RichRoom)=>{
  // Advance the same inactivity clock used by the production room. This covers
  // random event and minigame outcomes without ever fabricating a final packet.
  let now=Date.now();
  for(let i=0;i<1200&&!room.file.state?.over;i++){
   room.tick(now+=90000);
   if(!(i%8))await new Promise(r=>setTimeout(r,15));
  }
  assert.ok(room.file.state?.over,"one-round room reached its own settlement");
 };
 await finish(room);const dialog=(p:typeof h)=>p.getByRole("dialog",{name:"本局战报"});
 await dialog(h).waitFor();await dialog(g).waitFor();await g.setViewportSize({width:390,height:844});
 for(const p of [h,g]){assert.equal(await dialog(p).locator("li").count(),2);assert.ok(await dialog(p).getByText("山茶",{exact:false}).count());}
 await dialog(g).getByRole("button",{name:"存到我的"}).click();await dialog(g).getByRole("button",{name:"已存到我的"}).waitFor();
 await dialog(g).getByRole("button",{name:"生成战报图"}).click();let src=await dialog(g).getByRole("img").getAttribute("src");assert.ok(src?.startsWith("data:image/png;base64,"));
 const download=g.waitForEvent("download");await dialog(g).getByRole("link",{name:"下载 PNG 图片"}).click();assert.equal((await download).suggestedFilename(),"大富翁-本局战报.png");
 await dialog(g).getByRole("button",{name:"返回战报明细"}).click();
 await dialog(h).getByRole("button",{name:"看完了，继续"}).click();await h.frameLocator(".rt-board").locator("#dlg.on").getByRole("button",{name:"再来一局"}).first().click({timeout:60000});
 await h.getByTestId("rt-lobby").waitFor();assert.ok(await dialog(g).isVisible());await g.reload();await dialog(g).waitFor();assert.equal(await dialog(g).locator("li").count(),2);
 await gc.setOffline(true);await g.setViewportSize({width:844,height:390});const bounds=await dialog(g).boundingBox();assert.ok(bounds&&bounds.height<391&&bounds.width<=844);
 await gc.setOffline(false);await g.waitForTimeout(6500);assert.ok(await dialog(g).isVisible());
 await dialog(g).getByRole("button",{name:"看完了，继续"}).click();await g.reload();await g.getByTestId("rt-lobby").waitFor();assert.equal(await dialog(g).count(),0);
 // Fresh document: guest is really gone before completion, then reconnects only
 // after the host has reset the game. Local tab state cannot supply the result.
 await g.getByTestId("rt-ready").click();await h.getByTestId("rt-start").click();
 await h.waitForFunction(()=>!!document.querySelector(".rt-app[data-playing]"));
 await g.close();await finish(room);await dialog(h).waitFor();await dialog(h).getByRole("button",{name:"看完了，继续"}).click();
 await h.frameLocator(".rt-board").locator("#dlg.on").getByRole("button",{name:"再来一局"}).first().click({timeout:60000});await h.getByTestId("rt-lobby").waitFor();
 const recovered=await gc.newPage();await recovered.goto(base+"/?game=rt&room="+code);await dialog(recovered).waitFor();assert.match(await dialog(recovered).locator("li[data-mine]").innerText(),/海盐/);
 await dialog(recovered).getByRole("button",{name:"看完了，继续"}).click();await recovered.reload();await recovered.getByTestId("rt-lobby").waitFor();assert.equal(await dialog(recovered).count(),0);
 if(process.env.QA_SCREEN)await recovered.screenshot({path:join(dir,"guest.png")});
 console.log("PASS: real room/start/one-round/2 seats; host rematch independent; desktop and mobile portrait & landscape; refresh, offline, return; local save and PNG download; original seat offline at finish recovers after host rematch");
}finally{await b.close();await new Promise<void>(ok=>io.close(()=>ok()));await vite.close();rmSync(dir,{recursive:true,force:true});}
