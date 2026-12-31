// Regression: real WebKit/Chromium room entry and non-collapsing cards, including the 710px portrait reported by a player. Run after build; CT_HAND_EXPANSIONS=1 tests representatives of all five boxes.
import { chromium, webkit, devices } from "playwright";
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const root=mkdtempSync(join(tmpdir(),"edct-device-"));
const out=process.env.CT_HAND_OUT || join(tmpdir(),"ct-hand-layout");mkdirSync(out,{recursive:true});
const port=Number(process.env.CT_HAND_PORT || 7782),base="http://127.0.0.1:"+port;
let log="";
const server=spawn(process.execPath,["--import","tsx","apps/server/src/main.ts"],{env:{...process.env,PORT:String(port),HOST:"127.0.0.1",DBD_DATA_DIR:join(root,"rooms"),ED_DATA_DIR:join(root,"ed"),CT_DATA_DIR:join(root,"ct"),WT_DISABLE:"1"},stdio:["ignore","pipe","pipe"]});
server.stdout.on("data",d=>log+=d);server.stderr.on("data",d=>log+=d);
const done=[];
const delay=ms=>new Promise(r=>setTimeout(r,ms));
try{
  for(let i=0;i<150;i++){try{if((await fetch(base+"/api/health?lite=1")).ok)break;}catch{};if(i===149)throw Error(log);await delay(350);}
  for(const [name,engine,device] of (process.env.CT_HAND_WEBKIT_ONLY === "1" ? [["iOS-WebKit",webkit,devices["iPhone 13"]]] : [["iOS-WebKit",webkit,devices["iPhone 13"]],["Android-Chromium",chromium,devices["Pixel 7"]]])){
    let browser;try{browser=await engine.launch({headless:true,...(name.startsWith("Android")?{args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"]}:{})});}
    catch(e){done.push({name,error:"browser unavailable "+String(e).slice(0,230)});continue;}
    try{
      for(const mode of (process.env.CT_HAND_EXPANSIONS === "1" ? ["base","SF1","ck","TB1","EP1"] : ["base"])){ const g="ct";
        const err=[],requests=[];const c=await browser.newContext({...device});const p=await c.newPage();p.setDefaultTimeout(45000);
        p.on("pageerror",e=>err.push(e.message));p.on("response",r=>{if(r.status()>=400)requests.push(r.status()+" "+r.url());});
        const rec={name,g,mode,orientation:[],errors:err,http:requests};try{
          await p.goto(base+"/?game="+g,{waitUntil:"domcontentloaded"});await p.locator("."+g+"-poster").waitFor();
          await p.getByRole("button",{name:"开一桌",exact:true}).click();await p.getByTestId(g+"-code").waitFor();
          const code=(await p.getByTestId(g+"-code").textContent()).trim(); if(await p.getByRole("button",{name:"坐下",exact:true}).count()){await p.getByLabel("昵称",{exact:true}).fill("测试玩家"); await p.getByRole("button",{name:"坐下",exact:true}).click();}
          rec.code=code;
          if(g==="ct")for(let i=0;i<2;i++){await p.getByTestId("ct-add-bot").first().click();await p.waitForTimeout(300);}
          if(mode==="ck") await p.getByTestId("ct-ck").click(); else if(mode!=="base"){await p.getByTestId("ct-scene").click(); await p.getByTestId("ct-map-"+mode).click();} await p.getByTestId(g+"-start").click();await p.locator(g==="ed"?".ed-table":".ct-in").waitFor({timeout:60000});
          if(g==="ct")await p.locator(".ct-load").waitFor({state:"hidden",timeout:90000});
          for(const [orientation,v] of [["short",{width:390,height:680}],["reported",{width:393,height:710}],["tall",{width:390,height:844}],["small",{width:360,height:740}],["landscape",{width:844,height:390}]]){
            await p.setViewportSize(v);await p.waitForTimeout(1400);
            const screen=await p.evaluate(()=>({viewport:[innerWidth,innerHeight],scroll:[document.documentElement.scrollWidth,document.documentElement.scrollHeight],cards:[...document.querySelectorAll(".ct-hand .ct-res")].map(e=>({w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height,label:e.querySelector("small").getBoundingClientRect().toJSON(),img:e.querySelector("img").getBoundingClientRect().toJSON()})),crash:!!document.querySelector('[data-testid="crash-screen"]'),buttons:[...document.querySelectorAll("button")].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&!e.disabled}).length,canvas:[...document.querySelectorAll("canvas")].map(c=>[c.width,c.height])}));
            rec.orientation.push({orientation,...screen});
            await p.screenshot({path:out+"/"+name+"-"+g+"-"+mode+"-"+orientation+".png",timeout:20000});
          }
          await p.reload({waitUntil:"domcontentloaded"});await p.locator(g==="ed"?".ed-table":".ct-in").waitFor({timeout:60000});rec.rejoin=true;
        }catch(e){rec.failure=String(e).slice(0,900);await p.screenshot({path:out+"/"+name+"-"+g+"-"+mode+"-failure.png",timeout:5000}).catch(()=>{});}
        done.push(rec); console.log(JSON.stringify(rec));await c.close();
      }
    }finally{await browser.close();}
  }
}finally{server.kill(); console.log(JSON.stringify(done,null,2));}
if(done.some(r=>r.failure||r.error||r.errors?.length||r.orientation?.some(x=>x.crash||(x.cards.length<5 || x.cards.some(c=>c.h<42||c.w<28||c.img.height<22||c.label.height<11||c.label.x<0||c.label.right> x.viewport[0]+1)))))process.exitCode=1;
