import { chromium, webkit } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
const url=process.env.COMPAT_URL||"http://127.0.0.1:3400",out="direct-asset-proof";
mkdirSync(out,{recursive:true});const results=[];let fail=false;
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function check(engineName, launch) {
 const b=await launch(), c=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 // Simulate old Safari's missing loading property; this is not the historic engine.
 await c.addInitScript(()=>{delete HTMLImageElement.prototype.loading});
 let external=[],seen=[],errors=[];
 const p=await c.newPage();
 p.on("request",r=>{const u=r.url();if(/gcore\.jsdelivr\.net|github\.io/.test(u))external.push(u);if(u.includes("/assets/hall/"))seen.push(u)});
 p.on("pageerror",e=>errors.push(e.message));
 try {
  let slow=false;
  await p.route("**/assets/hall/clever-card.webp*",async r=>{
    if(!slow){slow=true;await delay(9500)};await r.continue();
  });
  let broken=false;
  await p.route("**/assets/hall/dy-card.webp*",async r=>{
    if(!broken){broken=true;await r.abort("failed")}else await r.continue();
  });
  await p.goto(url,{waitUntil:"domcontentloaded"});
  await p.getByTestId("hall2").waitFor({timeout:30000});
  if(await p.locator('meta[name="site-asset-policy"][content="same-origin"]').count()!==1)throw Error("runtime policy not injected");
  const first=p.getByTestId("cart-clever").locator("img.hall-cover-img");
  await first.waitFor({state:"attached",timeout:30000});
  const missing=p.getByTestId("cart-dy").locator("img.hall-cover-img.ready");
  await missing.waitFor({timeout:30000});
  if(await missing.getAttribute("data-stage")!=="1")throw Error("missing image was not retried once");
  if(!seen.some(s=>s.includes("dy-card.webp")&&s.includes("direct=1")&&s.includes("retry=1")))throw Error("missing same-origin retry URL");
  await p.getByTestId("cart-clever").locator("img.hall-cover-img.ready").waitFor({timeout:30000});
  if(await first.getAttribute("data-stage")!=="0")throw Error("slow direct image was discarded");
  const deferred=p.locator(".hall2-grid img.hall-cover-img:not([src])");
  const count=await deferred.count();if(!count)throw Error("old browser lazy gating deferred no images");
  const target=await deferred.last().evaluate(el=>el.closest("[data-testid]").getAttribute("data-testid"));
  await p.getByTestId(target).scrollIntoViewIfNeeded();await p.getByTestId(target).locator("img.hall-cover-img.ready").waitFor({timeout:30000});
  await p.screenshot({path:out+"/"+engineName+"-scrolled.png"});
  await p.goto(url+"/?party=new",{waitUntil:"domcontentloaded"});await p.locator(".party-lobby").waitFor({timeout:30000});
  if(external.length)throw Error("unexpected external asset requests: "+external.join(","));
  if(errors.length)throw Error(errors.join(" | "));
  results.push({engineName,passed:true,oldLazyDeferred:count,slowStage:0,errorRetryStage:1,external,errors,seen});
 } catch(e) {fail=true;results.push({engineName,passed:false,error:String(e.stack||e),external,errors,seen});await p.screenshot({path:out+"/"+engineName+"-failure.png"}).catch(()=>{})}
 finally{await c.close();await b.close();writeFileSync(out+"/results.json",JSON.stringify(results,null,2));console.log(JSON.stringify(results.at(-1)));}
}
await check("chromium",()=>chromium.launch());await check("webkit",()=>webkit.launch());
if(fail)process.exitCode=1;
