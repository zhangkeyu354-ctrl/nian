// 5 个独立浏览器会话，实际房间、派对分座与 Socket.IO（仅 localhost；无线上写入）。
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { build } from "esbuild";
import { Server } from "socket.io";
import { io as client, type Socket } from "socket.io-client";
import { chromium, type Page } from "playwright";
import { attachWft } from "../../apps/server/src/wft-rooms.ts";
import { attachParty } from "../../apps/server/src/party.ts";
import { wanderingTowersParty } from "../../apps/server/src/party-adapters/wft.ts";

const tmp = await mkdtemp(join(tmpdir(),"wft-proof-"));
const files = await build({ bundle:true, write:false, outdir:tmp, jsx:"automatic", format:"esm", define:{"process.env.NODE_ENV":'"production"',"__APP_VERSION__":'"qa"'},external:["/assets/*"], stdin:{ loader:"tsx",resolveDir:process.cwd(),contents:`
import {createRoot} from "react-dom/client";
import {WanderingTowers} from "./apps/web/src/wft/WanderingTowers.tsx";
const q=new URLSearchParams(location.search);
createRoot(document.getElementById("root")).render(<WanderingTowers code={q.get("room")||undefined} token={q.get("partySeat")||undefined}/>);` } });
const js = files.outputFiles.find(f=>f.path.endsWith(".js"))!.contents, css=files.outputFiles.find(f=>f.path.endsWith(".css"))!.contents;
const http = createServer(async(req,res)=>{
  const path = new URL(req.url!,"http://localhost").pathname;
  if(path==="/app.js" || path==="/app.css"){res.writeHead(200,{"Content-Type":path.endsWith(".js")?"text/javascript":"text/css"});res.end(path.endsWith(".js")?js:css);return;}
  if(/^\/assets\/wft\/[\w.-]+$/.test(path)){try{const data=await readFile(resolve("apps/web/public","."+path));res.end(data);}catch{res.statusCode=404;res.end();}return;}
  res.setHeader("Content-Type","text/html; charset=utf-8");res.end('<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"><style>body{margin:0}</style><div id="root"></div><script type="module" src="/app.js"></script>');
});
const io=new Server(http); const store=attachWft(io,join(tmp,"wft"));attachParty(io,join(tmp,"party"),[wanderingTowersParty(store)]);
await new Promise<void>(r=>http.listen(0,"127.0.0.1",r));const a=http.address();assert(a&&typeof a!=="string");const url="http://127.0.0.1:"+a.port;
const browser=await chromium.launch({executablePath:process.env.PW_CHROME||undefined,args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
const clients:Socket[]=[], errors:string[]=[];
const ack=async(s:Socket,e:string,d:unknown)=>{const r=await s.timeout(5000).emitWithAck(e,d);assert(r.ok,e+": "+r.error);return r;};
try {
  for(const kind of (process.env.WFT_ROOMS??"normal,party").split(",")){
    const pages:Page[]=[], ids:string[]=[]; let code="",attempts=0;
    try{
      const names=["星","云","月","水","风"]; let tickets:{code:string;token:string}[]=[];
      if(kind==="party"){
        const members = names.map(()=>client(url,{forceNew:true,transports:["websocket"]}));clients.push(...members);
        const made=await ack(members[0],"party:create",{name:names[0]});
        for(let i=1;i<5;i++)await ack(members[i],"party:join",{code:made.code,name:names[i]});
        const entered=members.map(s=>new Promise<{code:string;token:string}>(r=>s.once("party:enter",r)));
        await ack(members[0],"party:start",{code:made.code,token:made.token,game:"wft",addBots:0});
        tickets=await Promise.all(entered);code=tickets[0].code;
      }
      for(let i=0;i<names.length;i++){
        const p=await browser.newPage({viewport:{width:i%2?360:393,height:i%2?640:852},isMobile:true,hasTouch:true}); pages.push(p);p.on("pageerror",e=>{errors.push(kind+": "+e.message);console.warn(kind,e.message);});
        await p.addInitScript(({name,flat})=>{localStorage.setItem("wft-lite","1");if(!localStorage.getItem("zl:nickname")){localStorage.setItem("zl:nickname",name);if(flat)localStorage.setItem("wft-flat","1");}},{name:names[i],flat:i>0 && i<4 && i!==1});
        if(i===1) await p.route("**/wft/models.bin",r=>r.fulfill({status:503,body:"test"}));

        if(!i){p.on("request",r=>{if(r.url().endsWith("/wft/models.bin"))attempts++;});await p.route("**/wft/models.bin",r=>r.fulfill({status:503,body:"test"}));}
        if(kind==="normal"&&!i){await p.goto(url+"/");await p.getByRole("button",{name:"开一桌"}).click();code=(await p.getByTestId("wft-code").textContent())!;await p.locator(".wft-people li:not(.add)").first().waitFor();}
        else {await p.goto(url+"/?room="+code+(kind==="party"?"&partySeat="+encodeURIComponent(tickets[i].token):""));if(kind==="normal")await p.getByRole("button",{name:"坐下"}).click();}
        await p.locator(".wft-people li:not(.add)").nth(i).waitFor();
      }
      const host=pages[0],room=store.get(code)!;ids.push(...room.file.players.map(p=>p.id));
      console.log("START",kind,ids.length);await host.getByTestId("wft-start").click();
      for(const [i,p] of pages.entries()){await p.locator(".wft-table[data-render="+(i===4?"\'3d\'":"flat")+"]").waitFor();assert.equal(await p.locator(".wft-pl").count(),4);}
      assert.equal(attempts,1);const seq=room.file.state!.seq,turn=room.file.state!.turn;
      const change=async(p:Page,was:boolean)=>{await p.bringToFront();await p.getByRole("button",{name:"菜单"}).click();const t=p.getByTestId("wft-flat-pref");assert.equal(await t.getAttribute("aria-pressed"),String(was));await t.click();};
      // 自动降级后，保存平面偏好不能重新下载或重开局；取消偏好才重试 3D。
      await change(host,false);assert.equal(await host.evaluate(()=>localStorage.getItem("wft-flat")),"1");assert.equal(attempts,1);
      await host.unroute("**/wft/models.bin");await change(host,true);console.log("RETRY",kind,attempts);await host.locator(".wft-table[data-render='3d']").waitFor({timeout:25000});assert.equal(attempts,2);
      await change(host,false);await host.locator(".wft-table[data-render=flat]").waitFor();
      await host.reload();await host.locator(".wft-table[data-render=flat]").waitFor();assert.equal(attempts,2);assert.equal(room.file.state!.seq,seq);
      console.log("CHECK",kind,"menu + reconnect complete");const active=pages[turn];if(turn===4) { // 当前行动者可从正常 3D 菜单主动切到平面。
        await change(active,false);await active.locator(".wft-table[data-render=flat]").waitFor();
      }await active.getByTestId("wft-card").first().click();const roll=active.getByTestId("wft-roll");if(await roll.count())await roll.click();
      else {await active.locator(".wft-flat [data-target]").first().click();await active.getByTestId("wft-go").click();}
      assert(room.file.state!.seq>seq);assert.deepEqual(room.file.players.map(p=>p.id),ids);
      for(const p of pages){assert.equal(await p.locator(".wft-me b").innerText(),names[pages.indexOf(p)]);await p.locator(`.wft-table[data-seq="${room.file.state!.seq}"]`).waitFor();assert.equal(await p.locator(".wft-flat").count(),pages.indexOf(p)===4&&turn!==4?0:1);}
      console.log("PASS",kind,"5 real seats; menu on/off; fallback persistence; manual retry; same seats after refresh; live action");
    } catch(e){ console.warn("ROOM STATE",await Promise.all(pages.map(p=>p.locator("body").evaluate(e=>({text:e.innerText.slice(0,15),render:e.querySelector(".wft-table")?.getAttribute("data-render"),reason:e.querySelector(".wft-table")?.getAttribute("data-flat-reason")})) )));throw e; } finally {for(const p of pages)await p.close();}
  }
  assert.deepEqual(errors,[]);
} finally {for(const s of clients)s.close();await browser.close();await new Promise<void>(r=>io.close(()=>r()));await rm(tmp,{recursive:true,force:true});}
