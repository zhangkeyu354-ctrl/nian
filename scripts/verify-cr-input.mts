/** 胡闹咖啡厅的手势：拖出路线、拖回去撤销、点远处自动找路、原料拖进杯子、撤回。用法同 verify-cr-browsers。 */
import {chromium} from "playwright";
const env=process.env,url=env.CR_URL??"http://127.0.0.1:3000",b=await chromium.launch({executablePath:env.PW_CHROME,args:["--no-sandbox"]});
const p=await(await b.newContext({viewport:{width:390,height:700}})).newPage(),bad:string[]=[];p.setDefaultTimeout(20000);p.on("pageerror",e=>bad.push(e.message));
await p.addInitScript("globalThis.__name=f=>f");
const ok=(x:unknown,t:string)=>{console.log(x?"✓":"✗",t);if(!x)bad.push(t);};
await p.goto(url+"/?game=cr");await p.getByRole("button",{name:"创建普通房"}).click();await p.waitForURL(/room=/);await p.getByLabel("昵称",{exact:true}).fill("小桥");await p.getByRole("button",{name:"加入房间",exact:true}).click();
await p.getByTestId("cr-add-bot").click();await p.waitForTimeout(400);await p.getByRole("button",{name:"开门营业"}).click();
for(let i=0;i<2;i++){await p.locator(".cr-cell[data-open]").first().waitFor();const want=[5,10][i],c=p.locator(`[data-cell="${want}"][data-open]`);await (await c.count()?c:p.locator(".cr-cell[data-open]").first()).click();await p.waitForTimeout(700);}
await p.locator(".cr-desk[data-phase=route].mine .cr-cell[data-open]").first().waitFor();await p.waitForTimeout(1500);
const at=async(c:number)=>{const r=(await p.locator(`[data-cell="${c}"]`).boundingBox())!;return [r.x+r.width/2,r.y+r.height/2] as const;};
const me=await p.locator(".cr-pawn[data-on]").evaluate(e=>Math.round(parseFloat((e as HTMLElement).style.left)/25)+4*Math.round(parseFloat((e as HTMLElement).style.top)/25));
const x=me%4,dir=x<2?1:-1,a=me+dir,c=me+2*dir,steps=()=>p.locator(".cr-cell[data-step]").count();
await p.mouse.move(...await at(me));await p.mouse.down();await p.mouse.move(...await at(a),{steps:6});await p.mouse.move(...await at(c),{steps:6});
ok(await steps()===2,"从店员身上拖出两格");await p.mouse.move(...await at(a),{steps:6});ok(await steps()===1,"往回拖撤掉一格");await p.mouse.up();await p.waitForTimeout(80);ok(await steps()===1,"松手不多走");
await p.locator(`[data-cell="${a}"]`).click();ok(await steps()===0,"再点一下最后一格撤销");
await p.locator(`[data-cell="${c}"]`).click();ok(await steps()===2,"点两格外自动找路");
await p.keyboard.press("Backspace");await p.waitForTimeout(120);ok(await steps()===1,"退格键退一步");
if(!await p.locator(".cr-act .primary:enabled").count())await p.locator(".cr-cell[data-open]").first().click();
await p.locator(".cr-act .primary:enabled").click();await p.locator(".cr-token:enabled").first().waitFor();
const total=async()=>p.locator(".cr-token").evaluateAll(l=>l.reduce((n,e)=>n+Number(e.querySelector("b")?.textContent??1),0)),before=await total();
const t=(await p.locator(".cr-token").first().boundingBox())!,cup=(await p.locator('[data-cup="2"]').boundingBox())!;
await p.mouse.move(t.x+20,t.y+20);await p.mouse.down();await p.mouse.move(cup.x+40,cup.y+30,{steps:8});ok(await p.locator('[data-cup="2"][data-aim]').count()===1,"拖到杯子上有反应");await p.mouse.up();await p.waitForTimeout(80);
ok(await total()===before-1,"原料进了第 3 只杯子");await p.locator('[data-cup="2"] .cr-cup-act').click();ok(await total()===before,"撤回放回托盘");
await p.locator(".cr-token").first().click();ok(await total()===before-1,"点原料倒进选中的杯子");
ok(await p.locator(".cr-ghost.held").count()===0,"没有残留的拖影");
await b.close();if(bad.length){console.error(bad);process.exit(1);}
