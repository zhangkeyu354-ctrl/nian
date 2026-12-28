// Diagnose same-origin asset failure independently of the game bundle.
import { chromium, webkit } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
const base=process.env.COMPAT_URL||"http://127.0.0.1:3400",out="diagnostic-v2-proof";
mkdirSync(out,{recursive:true});const results=[];let failed=false;
for(const [name,engine] of [["chromium",chromium],["webkit",webkit]]){
 const b=await engine.launch(),c=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true}),p=await c.newPage();
 const errors=[],external=[];p.on("pageerror",e=>errors.push(e.message));p.on("request",r=>{if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(base).origin)external.push(r.url())});
 try{
  await p.goto(base+"/connection-check.html",{waitUntil:"domcontentloaded"});
  await p.locator("#api").filter({hasText:/^成功 ·/}).waitFor({timeout:30000});
  await p.locator("#module-test").filter({hasText:"模块脚本执行正常"}).waitFor({timeout:30000});
  await p.locator("#bundle").filter({hasText:/^可读取 · HTTP 200/}).waitFor({timeout:30000});
  await p.screenshot({path:out+"/"+name+"-normal.png"});
  let blocked=0;
  await p.route("**/assets/main-*.js",async r=>{if(r.request().method()==="HEAD"){blocked++;await r.abort("failed")}else await r.continue()});
  await p.getByRole("button",{name:"重新检查",exact:true}).click();
  await p.locator("#bundle").filter({hasText:"主程序文件连接失败"}).waitFor({timeout:30000});
  await p.locator("#api").filter({hasText:/^成功 ·/}).waitFor({timeout:30000});
  if(blocked!==1||errors.length||external.length)throw Error("blocked="+blocked+" / "+errors.concat(external).join("|"));
  await p.screenshot({path:out+"/"+name+"-bundle-failed.png"});
  results.push({name,passed:true,apiHealthy:true,moduleExecuted:true,mainAssetReachableThenFailureDetected:true,blocked,external,pageErrors:errors});
 }catch(e){failed=true;results.push({name,passed:false,error:String(e.stack||e),external,pageErrors:errors});await p.screenshot({path:out+"/"+name+"-failure.png"}).catch(()=>{})}
 finally{await c.close();await b.close();writeFileSync(out+"/results.json",JSON.stringify(results,null,2));console.log(JSON.stringify(results.at(-1)))}
}
if(failed)process.exitCode=1;
