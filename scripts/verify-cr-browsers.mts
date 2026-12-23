/**
 * 胡闹咖啡厅：一部真浏览器从开店打到打烊，其他座位用人机。沿路检查一屏、按钮不被挡、控制台无报错，并存截图。
 * 用法：先 npm run build 并开服务器，再 CR_URL=http://127.0.0.1:3000 N=4 SHOTS=/tmp/cr npm run verify:cr-browsers
 * N=2 到 4；CAKE=1 开蛋糕扩展加自选升级；W、H 改屏幕；PW_CHROME 指定浏览器。
 */
import {chromium} from "playwright";
import {mkdirSync} from "node:fs";
const env=process.env,url=env.CR_URL??"http://127.0.0.1:3000",N=Number(env.N??3),W=Number(env.W??390),H=Number(env.H??844),out=env.SHOTS??"/tmp/cr",ROUNDS=Number(env.ROUNDS??99),started=Date.now();
mkdirSync(out,{recursive:true});
const b=await chromium.launch({executablePath:env.PW_CHROME,args:["--no-sandbox"]});
const c=await b.newContext({viewport:{width:W,height:H},isMobile:W<900,hasTouch:W<900}),p=await c.newPage(),bad:string[]=[];p.setDefaultTimeout(15000);
p.on("pageerror",e=>bad.push("报错："+e.message));p.on("console",m=>{if(m.type()==="error"&&!/Failed to load resource/.test(m.text()))bad.push("控制台："+m.text());});
await c.addInitScript("globalThis.__name=f=>f");
const seen=new Set<string>();
const shot=async(name:string,again=false)=>{if(seen.has(name)&&!again)return;seen.add(name);await p.screenshot({path:`${out}/${name}.png`});};
/** 一屏、不横滑、主按钮点得到 */
const check=async(at:string)=>{const r=await p.evaluate(()=>{const o:string[]=[],h=innerHeight,q=(s:string)=>document.querySelector(s)?.getBoundingClientRect();
 if(document.documentElement.scrollWidth>innerWidth+1)o.push("横向溢出");if(document.documentElement.scrollHeight>h+1)o.push("超出一屏 "+document.documentElement.scrollHeight);
 const a=q(".cr-act"),d=q(".cr-board");if(a&&a.bottom>h+1)o.push("操作格出界");if(d&&d.width<180)o.push("货架太小 "+d.width);
 for(const e of document.querySelectorAll<HTMLElement>(".cr-ticket strong,.cr-cup-tag,.cr-who strong,.cr-btn b"))if(e.scrollWidth>e.clientWidth+1&&e.clientWidth)o.push("字被截："+e.textContent);
 for(const e of document.querySelectorAll<HTMLElement>(".cr-act .cr-btn:not(:disabled)")){const r=e.getBoundingClientRect(),t=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);if(t&&!e.contains(t)&&!document.querySelector(".cr-sheet-backdrop"))o.push("按钮被挡："+e.textContent);}
 return o;});for(const x of r)if(!bad.includes(at+" "+x))bad.push(at+" "+x);};
await p.goto(url+"/?game=cr");await p.getByRole("button",{name:"创建普通房"}).waitFor();await p.waitForTimeout(900);await shot("01-入口");
await p.getByRole("button",{name:"创建普通房"}).click();await p.waitForURL(/room=/);
await p.getByLabel("昵称",{exact:true}).fill("小桥");await p.getByRole("button",{name:"加入房间",exact:true}).click();
for(let i=1;i<N;i++){await p.getByTestId("cr-add-bot").click();await p.waitForFunction(n=>document.querySelectorAll(".cr-seats li:not(.cr-add)").length>n,i);}
if(env.CAKE){await p.getByRole("checkbox",{name:/蛋糕扩展/}).click();await p.getByRole("checkbox",{name:/自选升级/}).click();await p.waitForTimeout(300);}
await shot("02-候场");await p.getByRole("button",{name:"开门营业"}).click();
const stage=()=>p.getByTestId("cr-room").getAttribute("data-cr-stage");
const act=p.locator(".cr-act .primary:enabled");
let turns=0,served=0,idle=Date.now();
for(;;){
 const s=await stage();if(s==="finished"||turns>=ROUNDS)break;
 if(Date.now()-idle>45000){bad.push("卡住 45 秒，阶段 "+s);await shot("卡住",true);break;}
 const tiles=p.locator(".cr-tile-sheet");
 if(await tiles.count()){await shot("03-自选升级");for(let i=0;i<4;i++)await tiles.locator("li > button").nth(i).click();await tiles.locator("footer .primary").click();await p.waitForTimeout(300);idle=Date.now();continue;}
 const drop=p.getByRole("dialog",{name:"弃蛋糕卡"});
 if(await drop.count()){for(const x of await drop.locator("li > button").all())if(await drop.locator("footer .primary:disabled").count())await x.click();await drop.locator("footer .primary").click();await p.waitForTimeout(300);idle=Date.now();continue;}
 const busy=await p.locator(".cr-show").count();
 if(busy){const k=await p.locator(".cr-show").getAttribute("data-kind").catch(()=>null);if(k==="serve"){await p.waitForTimeout(260);if(await p.locator(".cr-served").count())await shot("演出-端出");if(await p.locator(".cr-storm").count()&&!seen.has("演出-气走")){for(let i=0;i<30&&await p.locator(".cr-storm").count();i++){if(Number(await p.locator(".cr-storm").evaluate(e=>getComputedStyle(e).opacity).catch(()=>0))>.95){await shot("演出-气走");break;}await p.waitForTimeout(50);}}}else if(k)await shot("演出-招牌");}
 if(s==="place"&&await p.locator(".cr-cell[data-open]").count()){await shot("04-放店员");await check("放店员");await p.locator(".cr-cell[data-open]").nth(5).click();await p.waitForTimeout(400);idle=Date.now();continue;}
 if(await p.locator(".cr-desk.mine").count()&&s==="route"&&await p.locator(".cr-cell[data-open]").count()){
  await check("取料");await shot("05-轮到我");
  const up=p.locator(".cr-up[data-can]");
  if(await up.count()&&turns%2){await up.click({force:true});await p.waitForTimeout(250);await shot("06-升级");const buy=p.getByRole("dialog").locator("li .primary:enabled").first();if(await buy.count()){await buy.click();await p.waitForTimeout(200);const pay=p.getByRole("button",{name:"这样付"}).first();if(await pay.count())await pay.click();await p.waitForTimeout(1200);}else await p.getByRole("button",{name:"收起"}).click();idle=Date.now();continue;}
  const t=p.locator(".cr-ticket").first();if(await t.count()){await t.click();await p.waitForTimeout(120);}
  for(let i=0;i<3;i++){const want=p.locator(".cr-cell[data-open][data-want]:not([data-step])"),any=p.locator(".cr-cell[data-open]:not([data-step])");const x=await want.count()?want.first():any.first();if(await x.count())await x.click();}
  const undo=p.locator(".cr-act .cr-btn:not(.primary):enabled");for(let i=0;i<3&&!await act.count()&&await undo.count();i++)await undo.first().click();
  await p.waitForTimeout(80);await shot("07-路线");await check("路线");
  if(!await act.count()){await p.locator(".cr-cell[data-open]").last().click();}
  await act.click();if(turns<1){await p.waitForTimeout(450);await shot("08-走路");}
  await p.locator("[data-cr-stage=pour]").waitFor();await p.locator(".cr-token").first().waitFor({timeout:4000}).catch(()=>{});await shot("09-托盘");
  const n=await p.locator(".cr-ticket").count();for(let i=0;i<Math.min(n,4)&&await p.locator(".cr-token").count();i++){await p.locator(".cr-ticket").nth(i).click();await p.waitForTimeout(60);if(await p.locator(".cr-ticket").nth(i).getAttribute("data-ready").catch(()=>null)===null&&0)break;}
  await p.waitForTimeout(450);await check("倒料");await shot("10-倒料");
  const ready=await p.locator(".cr-ticket[data-ready]").count();if(ready){served+=ready;await shot("11-配好了");}
  await act.click();await p.waitForTimeout(150);if(env.CAKE&&await stage()==="order"&&await act.count()){await check("出餐");await shot("12-出餐");await act.click();}
  if(ready)for(let i=0;i<8;i++){if(await p.locator(".cr-served").count()){await p.waitForTimeout(350);await shot("13-我端出");break;}await p.waitForTimeout(40);}
  turns++;idle=Date.now();
  if(turns===2){await p.locator(".cr-people button").nth(1).click();await p.waitForTimeout(300);await shot("14-看别家");await p.getByRole("button",{name:"收起"}).click();await p.getByRole("button",{name:"菜单",exact:true}).click();await p.waitForTimeout(300);await shot("15-菜单");await p.getByRole("button",{name:"关闭菜单"}).click();}
  if(env.CAKE&&turns===3&&await p.locator(".cr-cake-dock").count()){await p.locator(".cr-cake-dock").click();await p.waitForTimeout(300);await shot("16-蛋糕卡");await p.getByRole("button",{name:"收起"}).click();}
  if(await p.locator(".cr-rail[data-n=many]").count())await shot("单子多");
  if(turns%6===0){await shot("回合"+turns);await p.reload();await p.locator(".cr-desk,.cr-final").waitFor();}
  continue;
 }
 if(s==="order"&&await p.locator(".cr-desk.mine").count()&&await act.count()){await act.click();await p.waitForTimeout(200);idle=Date.now();continue;}
 if(s!=="place"&&!await p.locator(".cr-desk.mine").count()){await shot("看别人");await check("看别人");}
 const sig=await p.locator(".cr-say").innerText().catch(()=>"");await p.waitForTimeout(120);if(sig!==await p.locator(".cr-say").innerText().catch(()=>""))idle=Date.now();
}
if(await stage()==="finished"){await p.waitForTimeout(2600);await shot("90-结账中");await p.waitForTimeout(3600);await shot("91-打烊");await check("打烊");if(turns<ROUNDS&&await p.getByRole("button",{name:/再开一天/}).count()===0)bad.push("没有再来一局");}
console.log(JSON.stringify({人数:N,蛋糕:!!env.CAKE,屏幕:W+"×"+H,我的回合:turns,我端出:served,秒:Math.round((Date.now()-started)/1000),问题:bad},null,1));
await b.close();process.exit(bad.length?1:0);
