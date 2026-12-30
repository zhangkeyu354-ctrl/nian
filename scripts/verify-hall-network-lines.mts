import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium, webkit } from "playwright";

const base = new URL(process.env.HALL_URL || "http://127.0.0.1:3400");
assert.equal(base.hostname, "127.0.0.1", "This check runs against an isolated local server.");
const main = "https://43-132-188-224.sslip.io";
const backups = ["https://152-175-245-117.sslip.io", "https://152.175.245.117.nip.io"];
const origins = [main, ...backups, "https://test.example", base.origin];
const out = "output/hall-network";
mkdirSync(out, {recursive: true});
for (const [name, engine, sizes] of [
  ["chromium", chromium, [[390,844], [360,640], [320,640], [844,390], [1366,768]]],
  ["webkit", webkit, [[390,745], [360,640]]],
] as const) {
  const browser = await engine.launch();
  try {
    for (const [width,height] of sizes) {
      // Browser routing serves the built site under each exact production hostname.
      // All network requests stay in this runner; no real production data is touched.
      const context = await browser.newContext({viewport:{width,height},deviceScaleFactor:1,serviceWorkers:"block",
        hasTouch:width<600});
      const requests:string[]=[];
      let closing=false;
      await context.routeWebSocket("**/*", (ws)=>ws.close());
      await context.route("**/*", async route => {
        const u=new URL(route.request().url());
        if(!origins.includes(u.origin)){await route.abort();return;}
        if(route.request().isNavigationRequest()) requests.push(route.request().url());
        try {
          const response=await route.fetch({url:base.origin+u.pathname+u.search,maxRedirects:0});
          await route.fulfill({response});
        }catch(error){
          // WebKit may still have an image in flight at normal end-of-test
          // context.close(); treat errors before that explicit boundary as failures.
          if(!closing) throw error;
        }
      });
      // Exercise actual Chromium clipboard permissions. WebKit's permission
      // refusal is explicit so the fallback can be checked independently.
      if(name==="chromium"){
        await context.grantPermissions(["clipboard-read","clipboard-write"],{origin:main});
      }else{
        await context.addInitScript({content:`Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async()=>{throw new Error("test clipboard denied")}}});document.execCommand=()=>false;`});
      }
      const page=await context.newPage();
      const errors:string[]=[];page.on("pageerror",e=>errors.push(e.message));
      const load=async(origin:string)=>{
        await page.goto(origin+"/",{waitUntil:"domcontentloaded"});
        await page.getByTestId("hall2").waitFor();
        await page.locator("#boot").waitFor({state:"detached"});
        await page.evaluate(()=>document.fonts.ready);
      };
      const prefix=out+"/"+name+"-"+width+"x"+height;
      const button=page.getByTestId("hall-line"),dialog=page.getByTestId("hall-line-dialog");
      await load(main);
      await button.waitFor();
      assert.equal(await button.textContent(),"备用线路");
      const layout=await page.locator(".hall2-top").evaluate(el=>{
        const brand=el.querySelector(".hall2-brand")!.getBoundingClientRect();
        const buttons=[...el.querySelectorAll<HTMLElement>(".hall2-bell")].map(b=>({name:b.textContent?.trim(),id:b.dataset.testid,box:b.getBoundingClientRect().toJSON()}));
        return {brand:brand.toJSON(),buttons,width:innerWidth,scroll:document.documentElement.scrollWidth};
      });
      const {brand,buttons}=layout, ix=buttons.findIndex(b=>b.id==="hall-line");
      assert.equal(buttons[ix+1]?.id,"hall-group");
      assert(brand.right<=buttons[0].box.left+1, JSON.stringify(layout));
      assert(buttons.every(b=>b.box.left>=0 && b.box.right<=width && b.box.height>=34 && b.box.width>=34),JSON.stringify(layout));
      assert(buttons.slice(1).every((b,i)=>buttons[i].box.right<=b.box.left+1),JSON.stringify(layout));
      assert(layout.scroll<=width+1, JSON.stringify(layout));
      await page.screenshot({path:prefix+"-main.png",animations:"disabled",caret:"hide"});
      // Non-sensitive dummy fragment and query illustrate that a line switch
      // opens a bare origin; it never exports the current URL.
      await page.evaluate(()=>history.replaceState(history.state,"","/?marker=dummy-local-record#private-demo"));
      await button.click();await dialog.waitFor({state:"visible"});
      await page.waitForTimeout(350);
      assert.equal(await dialog.getByTestId("hall-line-open-0").getAttribute("href"), backups[0]+"/");
      assert.equal(await dialog.getByTestId("hall-line-open-1").getAttribute("href"), backups[1]+"/");
      const testLink=dialog.getByTestId("hall-line-open-0");
      assert.equal(await testLink.getAttribute("rel"),"noreferrer");
      assert.equal(await testLink.getAttribute("referrerpolicy"),"no-referrer");
      assert((await dialog.textContent())!.includes("账号需要重新登录"));
      assert((await dialog.textContent())!.includes("游客在本机保存的记录不跨网址共享"));
      assert((await dialog.textContent())!.includes("不保证能回原座位"));
      await page.screenshot({path:prefix+"-choice.png",animations:"disabled",caret:"hide"});
      await dialog.getByTestId("hall-line-copy-0").click();
      if(name==="chromium"){
        await dialog.getByText("已复制",{exact:true}).waitFor();
        assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),backups[0]+"/");
      }else{
        await dialog.getByText("请长按上方网址复制",{exact:true}).waitFor();
        assert.equal(await dialog.locator("input").first().evaluate(e=>e.selectionEnd),backups[0].length+1);
      }
      await page.screenshot({path:prefix+"-copy.png",animations:"disabled",caret:"hide"});
      assert(page.url().includes("marker=dummy-local-record"));
      await dialog.getByRole("button",{name:"关闭",exact:true}).click();
      assert(!(await dialog.isVisible()));
      await page.getByTestId("hall-group").click();
      await page.getByRole("heading",{name:"加入玩家群",exact:true}).waitFor();
      await page.getByRole("dialog").filter({has:page.getByRole("heading",{name:"加入玩家群",exact:true})}).getByRole("button",{name:"关闭",exact:true}).click();
      await button.click();
      await Promise.all([page.waitForURL(backups[0]+"/"),dialog.getByTestId("hall-line-open-0").click()]);
      await button.waitFor();await page.locator("#boot").waitFor({state:"detached"});
      assert.equal(await button.textContent(),"返回主站");
      assert.equal(requests[requests.length-1],backups[0]+"/");
      await page.screenshot({path:prefix+"-backup.png",animations:"disabled",caret:"hide"});
      await button.click();await dialog.waitFor({state:"visible"});
      assert.equal(await dialog.getByTestId("hall-line-open-0").getAttribute("href"),main+"/");
      assert.equal(await dialog.getByTestId("hall-line-open-1").getAttribute("href"),backups[1]+"/");
      await Promise.all([page.waitForURL(main+"/"),dialog.getByTestId("hall-line-open-0").click()]);
      await button.waitFor();
      await load(backups[1]);
      assert.equal(await button.textContent(),"返回主站");
      await load("https://test.example");
      assert.equal(await button.count(),0);
      await load(base.origin);
      assert.equal(await button.count(),0);
      if(width===390){
        await load(main);
        await page.getByTestId("cart-camel").click();
        await page.getByTestId("hall-detail").waitFor({state:"visible"});
        await page.goto(main+"/?view=me",{waitUntil:"domcontentloaded"});
        await page.getByTestId("account-login").waitFor();
        await page.locator("#boot").waitFor({state:"detached"});
        await page.getByTestId("account-login").click();
        await page.getByRole("heading",{name:"欢迎回来",exact:true}).waitFor();
        await page.getByRole("dialog").getByRole("button",{name:"关闭",exact:true}).click();
        await page.getByTestId("account-continue-guest").click();
        await page.waitForURL(main+"/");
        await button.waitFor();
      }
      assert.deepEqual(errors,[]);
      console.log("PASS",name,width,height,"three official origins, other hosts hidden, copy, bare URL, group, game and account inspection");
      closing=true;
      await context.close();
    }
  }finally{await browser.close();}
}
