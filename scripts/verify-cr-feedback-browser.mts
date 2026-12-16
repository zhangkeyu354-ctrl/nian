import {chromium,type Page} from "playwright";
import assert from "node:assert/strict";
const b=await chromium.launch({executablePath:process.env.CHROMIUM,args:["--no-sandbox"]});
const base=process.env.CR_TEST_URL??"http://127.0.0.1:3493";
const mk=async()=>await (await b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true})).newPage();
const [owner,a,c]=await Promise.all([mk(),mk(),mk()]);
const errors:string[]=[];for(const p of [owner,a,c]){p.setDefaultTimeout(16000);p.on("pageerror",e=>errors.push(e.message));}
const tap=(p:Page,t:string)=>p.getByRole("button",{name:t,exact:true}).click();
const cell=(p:Page,i:number)=>p.locator(".cr-cell").nth(i).click();
const stage=(p:Page,q:string)=>p.locator("[data-cr-stage='"+q+"']").waitFor();
const total=(p:Page)=>p.locator(".cr-aging b").allTextContents().then(v=>v.reduce((n,x)=>n+Number(x),0));
try{
 await owner.goto(base+"/?game=cr",{waitUntil:"domcontentloaded"});await tap(owner,"创建普通房");await owner.waitForURL(/room=/);
 const url=owner.url();for(const [p,name] of [[owner,"房主安"],[a,"指定先手阿澄"],[c,"小星"]] as const){if(p!==owner)await p.goto(url,{waitUntil:"domcontentloaded"});await p.getByLabel("昵称",{exact:true}).fill(name);await tap(p,"加入房间");await stage(p,"lobby");}
 await owner.getByRole("checkbox").click();await owner.waitForFunction(()=>document.querySelector(".cr-lobby input[type=checkbox]")?.checked);
 await owner.getByRole("combobox",{name:"先手咖啡师"}).selectOption({label:"指定先手阿澄"});
 await owner.waitForFunction(()=>document.querySelector(".cr-start-picker select")?.value!=="");
 await tap(owner,"开门营业");await stage(owner,"place");
 for(const [p,v] of [[owner,0],[c,12],[a,3]] as const)await cell(p,v);
 await stage(a,"route");await a.getByText("轮到你了").waitFor();
 for(const k of [2,3,7])await cell(a,k);
 await tap(a,"走这条路");await stage(a,"pour");
 await tap(a,"加一份蒸汽");if(await a.locator(".cr-ticket").filter({hasText:"双份浓缩"}).count())await tap(a,"加一份咖啡豆");
 await tap(a,"完成分杯");await stage(a,"order");
 await a.locator(".cr-ticket").filter({hasText:/芮斯崔朵|双份浓缩/}).first().click();
 await a.getByRole("button",{name:/^送出 杯\d · /}).click();
 await c.locator('.cr-service-note[data-source="1"][data-served="1"][data-dispatch="2"][data-refill="0"]').waitFor();
 await owner.locator('.cr-service-note[data-source="1"][data-dispatch="2"]').waitFor();
 const before=await total(owner);
 await cell(c,13);await tap(c,"走这条路");await stage(c,"pour");await tap(c,"完成分杯");await stage(c,"order");await tap(c,"不出单并结束回合");
 await owner.locator('.cr-service-note[data-source="2"][data-served="0"][data-dispatch="0"][data-refill="0"]').waitFor();
 assert.equal(await total(owner),before);
 assert.match(await owner.locator(".cr-service-note").innerText(),/小星本手未出单/);
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({players:3,starter:"指定先手阿澄（seat 1）",order:"seat 1 → seat 2 → seat 0",recipientCountAfterPreviousHand:before,recipientCountAfterZeroService:await total(owner),staleDispatch:false,errors}));
}finally{await b.close();}
