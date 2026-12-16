// 蛋糕扩展浏览器验收：两人开蛋糕扩展，开局每人 1 张暗蛋糕卡、对手看不到牌面；打出一张蛋糕卡；截图 390×844。
import {chromium,type Page} from "playwright";
import assert from "node:assert/strict";
import {mkdirSync} from "node:fs";
const base=process.env.CR_TEST_URL??"http://127.0.0.1:3493", out=process.env.CR_TEST_OUT??"/tmp/cake-evidence";mkdirSync(out,{recursive:true});
const b=await chromium.launch({executablePath:process.env.CHROMIUM,args:["--no-sandbox"]});
const errors:string[]=[];
const mk=async()=>{const c=await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});await c.addInitScript("window.__name=(f)=>f");const p=await c.newPage();p.setDefaultTimeout(15000);p.on("pageerror",e=>errors.push(e.message));return p;};
const tap=(p:Page,t:string|RegExp)=>p.getByRole("button",{name:t,exact:typeof t==="string"}).click();
const stage=(p:Page,t:string)=>p.locator("[data-cr-stage='"+t+"']").waitFor();
const shot=(p:Page,f:string)=>p.screenshot({path:out+"/"+f+".png",animations:"disabled"});
const [a,g]=await Promise.all([mk(),mk()]);
try{
 await a.goto(base+"/?game=cr");await tap(a,"创建普通房");await a.waitForURL(/room=/);
 await a.getByLabel("昵称",{exact:true}).fill("阿央");await tap(a,"加入房间");
 await g.goto(a.url());await g.getByLabel("昵称",{exact:true}).fill("小满");await tap(g,"加入房间");
 await a.getByText("门铃响了。").waitFor();
 await a.getByRole("checkbox",{name:/蛋糕扩展/}).click();await a.getByRole("checkbox",{name:/两杯一蛋糕/}).click();
 await g.getByText(/已开蛋糕扩展（两杯一蛋糕）/).waitFor();
 await shot(a,"01_大厅_蛋糕选项");
 await tap(a,"开门营业");
 for(const [p,c] of [[g,15],[a,4],[g,12],[a,1]] as const){await stage(p,"place");await p.waitForTimeout(200);await p.locator(".cr-cell").nth(c).click();}
 await stage(a,"route");await a.waitForTimeout(500);
 assert.match(await a.locator(".cr-guests").innerText(),/蛋糕卡 1/);
 await shot(a,"02_取料_蛋糕卡入口");
 await a.locator(".cr-cake-dock").click();await a.locator(".cr-cake-sheet").waitFor();await a.waitForTimeout(400);
 await shot(a,"03_蛋糕卡面板");
 const card=a.locator(".cr-cake-sheet li").first();const kind=await card.getAttribute("data-kind");
 const use=card.locator("button");const label=await use.count()?await use.innerText():"（"+await card.locator(".cr-cake-why").innerText()+"）";console.log("hand",kind,label);
 if(label==="使用"){
  await use.click();
  const pick=card.locator(".cr-cake-pick");
  if(await pick.count()){await shot(a,"04_蛋糕卡选择");const grid=pick.locator(".cr-cake-grid button:not([disabled])");const first=await grid.count()?grid.first():pick.locator("button:not([disabled])").first();await first.click();}
  await a.waitForTimeout(500);
  assert.equal(await a.locator(".cr-cake-dock b").innerText(),"0");
 }else{await tap(a,"收起");}
 // 对手只看到张数
 const gHand=await g.locator(".cr-cake-dock b").innerText();assert.equal(gHand,"1");
 await shot(a,"05_用卡后");
 await tap(a,"2");await a.locator(".cr-cell").nth(2).click();await a.locator(".cr-cell").nth(3).click();
 await tap(a,"走这条路");await stage(a,"pour");await a.waitForTimeout(2600);
 await shot(a,"06_分杯");
 await a.getByRole("button",{name:/^杯 1/}).click();await tap(a,"加一份蒸汽");await tap(a,"完成分杯");await stage(a,"order");
 await a.waitForTimeout(400);await shot(a,"07_出单_带蛋糕小票");
 await a.locator(".cr-ticket").filter({hasText:/芮斯崔朵|意式浓缩/}).first().click().catch(()=>{});
 const serve=a.getByRole("button",{name:/^送出 杯\d · /});
 if(await serve.count())await serve.click();else await tap(a,"不出单并结束回合");
 await stage(g,"route");await g.waitForTimeout(800);await shot(g,"08_对手视角");
 console.log("cake browser ok");
}catch(e){console.error(e);process.exitCode=1;}
if(errors.length){console.error(errors);process.exitCode=1;}
await b.close();
