// From the repo root, build then run: node --import tsx scripts/verify-splendor-invite-browsers.mts
// Use DBD_WEB_DIR for a custom output dir and PW_CHROME for a custom Chromium.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const data=mkdtempSync(join(tmpdir(),"splendor-invite-audit-")), out=process.env.INVITE_EVIDENCE ?? join(data,"evidence");
mkdirSync(out,{recursive:true});
const port=process.env.INVITE_PORT ?? "3533",base="http://127.0.0.1:"+port;
const server=spawn(process.execPath,["--import","tsx","apps/server/src/main.ts"],{
  env:{...process.env,PORT:port,HOST:"127.0.0.1",DBD_DATA_DIR:join(data,"dbd"),GM_DATA_DIR:join(data,"gm"),SD_DATA_DIR:join(data,"sd"),PARTY_DATA_DIR:join(data,"party"),ASSET_CDN_BASE:"off",WT_DISABLE:"1"},
  stdio:["ignore","inherit","inherit"]});
let browser;
try {
  for(let i=0;i<120;i++){try{if((await fetch(base+"/api/health")).ok)break;}catch{}await new Promise(r=>setTimeout(r,150));}
  browser=await chromium.launch({executablePath:process.env.PW_CHROME});
  for(const [i,id] of ["gm","sd"].entries()){
    const size=i?{width:320,height:568}:{width:375,height:667};
    const ctx=await browser.newContext({viewport:size,isMobile:true,hasTouch:true});
    await ctx.grantPermissions(["clipboard-read","clipboard-write"],{origin:base});
    const host=await ctx.newPage();host.setDefaultTimeout(16000);
    host.on("pageerror",e=>console.error("pageerror",e.message));
    await host.goto(base);
    await host.getByTestId("cart-"+id).first().click();
    await host.getByTestId("open-"+id).click();
    await host.getByTestId(id+"-name").fill("验证席甲");
    await host.getByTestId(id+"-claim").click();
    await host.getByTestId(id+"-lobby").waitFor();
    const link=host.url(), normalized=new URL(link);
    assert.equal(normalized.origin,base);
    assert.equal(normalized.searchParams.get("game"),id);
    assert(normalized.searchParams.get("room"));
    let button=host.getByRole("button",{name:"复制邀请链接",exact:true});
    const field=host.getByRole("textbox",{name:"手动复制邀请链接",exact:true});
    await button.click();
    await host.getByRole("button",{name:"已复制链接",exact:true}).waitFor();
    const nativeText=await host.evaluate(()=>navigator.clipboard.readText());
    assert.equal(nativeText,link);
    assert.equal(await field.count(),0);
    await button.waitFor();
    for(const mode of ["missing","rejected"]){
      await host.evaluate(mode=>{
        Object.defineProperty(navigator,"clipboard",{
          configurable:true,value:mode==="missing"?undefined:{writeText(){return Promise.reject(new DOMException("验收拒绝","NotAllowedError"));}}
        });
      },mode);
      await button.click();
      await field.waitFor();
      assert.equal(await field.inputValue(),link);
      const details=await field.evaluate((f:HTMLInputElement)=>({
        readOnly:f.readOnly,focused:document.activeElement===f,
        selection:[f.selectionStart,f.selectionEnd],length:f.value.length,
        noOverflow:document.documentElement.scrollWidth<=innerWidth+1
      }));
      assert(details.readOnly&&details.focused&&details.noOverflow);
      assert.deepEqual(details.selection,[0,details.length]);
      await host.screenshot({path:join(out,id+"-"+mode+".png")});
      if(mode==="missing")await field.press("Escape");
      else await host.getByRole("button",{name:"关闭手动复制",exact:true}).click();
      await field.waitFor({state:"detached"});
      assert(await button.evaluate(e=>document.activeElement===e));
      console.log(JSON.stringify({game:id,mode,viewport:size,selectable:true,focusRestored:true}));
    }
    // The inline fallback must not cover Start even on a short screen.
    const ctx2=await browser.newContext({viewport:{width:1366,height:768}});
    const guest=await ctx2.newPage();
    await guest.goto(link);await guest.getByTestId(id+"-name").fill("验证席乙");
    await guest.getByTestId(id+"-claim").click();await guest.getByTestId(id+"-lobby").waitFor();
    await button.click();await field.waitFor();
    const start=host.getByTestId(id+"-start");
    await start.click({trial:true});
    assert(await start.evaluate(el=>{
      const r=el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
    }));
    await start.click();
    await Promise.all([host,guest].map(p=>p.getByTestId(id+"-game").waitFor()));
    console.log(JSON.stringify({game:id,mode:"native-success/fallback-start",nativeClipboardMatches:true,gameStarted:true,guestViewport:"1366x768"}));
    await ctx.close();await ctx2.close();
  }
}finally{await browser?.close();server.kill();}
