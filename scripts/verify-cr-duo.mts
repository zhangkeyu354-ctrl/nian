/**
 * 胡闹咖啡厅两个真人：蛋糕扩展加自选升级，轮流选、选完才开始；断网重连；快打到打烊，两边结果一致。
 * PARTY=1 走派对房，另查结账演完才弹派对总结算。环境变量同 verify-cr-browsers。
 */
import {chromium,type Page} from "playwright";
import {mkdirSync} from "node:fs";
const env=process.env,url=env.CR_URL??"http://127.0.0.1:3000",party=!!env.PARTY,out=env.SHOTS??"/tmp/cr-duo";mkdirSync(out,{recursive:true});
const b=await chromium.launch({executablePath:env.PW_CHROME,args:["--no-sandbox"]}),bad:string[]=[];
const ok=(x:unknown,t:string)=>{console.log(x?"✓":"✗",t);if(!x)bad.push(t);};
const mk=async(name:string,w:number,h:number)=>{const c=await b.newContext({viewport:{width:w,height:h},isMobile:w<900,hasTouch:w<900});await c.addInitScript("globalThis.__name=f=>f");await c.addInitScript(n=>localStorage.setItem("party-name",n),name);const p=await c.newPage();p.setDefaultTimeout(15000);p.on("pageerror",e=>bad.push(name+" 报错："+e.message));return p;};
const [a,g]=await Promise.all([mk("阿央",390,844),mk("小满",1366,768)]);
const tap=(p:Page,t:string)=>p.getByRole("button",{name:t,exact:true}).click();
const lobby=(p:Page)=>p.locator("[data-cr-stage=lobby] .cr-lobby").waitFor();
if(party){
 await a.goto(url+"/?party=new");await a.locator(".party-lobby").waitFor();
 await a.locator('.party-games button[data-game="cr"]').click();await a.locator(".party-detail .party-start-button").click();await lobby(a);
 await g.goto(url+"/?party="+new URL(a.url()).searchParams.get("party"));await lobby(g);
}else{
 await a.goto(url+"/?game=cr");await tap(a,"创建普通房");await a.waitForURL(/room=/);await a.getByLabel("昵称",{exact:true}).fill("阿央");await tap(a,"加入房间");await lobby(a);
 await g.goto(a.url());await g.getByLabel("昵称",{exact:true}).fill("小满");await tap(g,"加入房间");await lobby(g);
}
await a.locator(".cr-seats").getByText("小满").waitFor().catch(async e=>{await a.screenshot({path:out+"/候场.png"});await g.screenshot({path:out+"/候场g.png"});throw e;});
while(await a.getByRole("button",{name:/^移除/}).count()){await a.getByRole("button",{name:/^移除/}).first().click();await a.waitForTimeout(400);}
await a.getByRole("checkbox",{name:/蛋糕扩展/}).click();await a.getByRole("checkbox",{name:/自选升级/}).click();
await g.getByText(/自选升级/).first().waitFor();await tap(a,"开门营业");
const sheet=(p:Page)=>p.locator(".cr-tile-sheet");
await Promise.race([sheet(a).waitFor(),sheet(g).waitFor()]);
const first=await sheet(a).count()?a:g,second=first===a?g:a;
await second.locator(".cr-tile-wait").waitFor();ok(true,"另一位先等着");
const pick=async(p:Page,from:number)=>{await sheet(p).waitFor();const li=sheet(p).locator("li > button");ok(await li.count()===7,"七块升级可选");for(let i=0;i<4;i++)await li.nth(from+i).click();await sheet(p).locator("footer .primary").click();await sheet(p).waitFor({state:"detached"});};
await pick(first,0);await pick(second,3);
await Promise.race([a.locator("[data-cr-stage=place]").waitFor(),g.locator("[data-cr-stage=place]").waitFor()]);ok(true,"都选完才放店员");
const stage=(p:Page)=>p.getByTestId("cr-room").getAttribute("data-cr-stage");
const step=async(p:Page)=>{
 const s=await stage(p),drop=p.getByRole("dialog",{name:"弃蛋糕卡"}),go=p.locator(".cr-act .primary:enabled"),t={timeout:1500};
 if(await drop.count()){for(const x of await drop.locator("li > button").all())if(await drop.locator("footer .primary:disabled").count())await x.click(t);await drop.locator("footer .primary").click(t);return;}
 if(!await p.locator(".cr-desk.mine").count()&&s!=="place")return;
 if(s==="place"){const c=p.locator(".cr-cell[data-open]");if(await c.count())await c.nth(5).click(t);return;}
 if(s==="route"&&!await go.count()){const c=p.locator(".cr-cell[data-open]");if(await c.count())await c.last().click(t);}
 if(s==="pour"&&await p.locator(".cr-token:enabled").count())await p.locator(".cr-token:enabled").first().click(t);
 else if(await go.count())await go.click(t);
};
const t0=Date.now();let dropped=false,resultEarly=false;
const done=()=>a.locator(".cr-final").count();
while(!await done()&&Date.now()-t0<200000){
 for(const p of [a,g])await step(p).catch(()=>{});
 if(!dropped&&Date.now()-t0>9000){dropped=true;await g.context().setOffline(true);await g.waitForTimeout(1200);await g.context().setOffline(false);await g.reload();await g.locator(".cr-desk").waitFor();ok(true,"断网再刷新，回到牌桌");for(const p of [a,g]){await p.screenshot({path:out+(p===a?"/局中a.png":"/局中g.png")});ok(await p.evaluate(()=>document.querySelector(".cr-act")!.getBoundingClientRect().bottom<=innerHeight+1&&document.documentElement.scrollHeight<=innerHeight+1),"局中一屏放得下");}}
 await a.waitForTimeout(60);
}
ok(await done(),"打到打烊");
const t1=Date.now();await a.waitForTimeout(3000);if(party)resultEarly=await a.locator(".party-result").count()>0;
if(!party){await a.waitForTimeout(2500);const read=(p:Page)=>p.locator(".cr-final").innerText().then(x=>x.replace(/\s+/g,""));ok((await read(a)).includes("阿央")&&(await read(g)).includes("小满"),"两边都有账单");await a.getByRole("button",{name:/再开一天/}).first().waitFor();ok(true,"房主能再来一局");}
else{ok(!resultEarly,"结账没被总结算盖住");await a.locator(".party-result").waitFor();ok(true,`打烊后 ${Math.round((Date.now()-t1)/1000)} 秒弹出总结算`);}
await a.screenshot({path:out+"/a.png"});await g.screenshot({path:out+"/g.png"});
await b.close();console.log(Math.round((Date.now()-t0)/1000)+" 秒");if(bad.length){console.error(bad);process.exit(1);}
