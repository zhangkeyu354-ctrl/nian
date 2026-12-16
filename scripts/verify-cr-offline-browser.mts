import {chromium} from "playwright";
import assert from "node:assert/strict";
const base=process.env.CR_TEST_URL??"http://127.0.0.1:3400";
if(!["127.0.0.1","localhost","[::1]"].includes(new URL(base).hostname))throw Error("仅限本地断线测试");
const b=await chromium.launch({executablePath:process.env.CHROMIUM??process.env.PW_CHROME,args:["--no-sandbox"]});
const [ac,gc]=await Promise.all([b.newContext({viewport:{width:1366,height:768}}),b.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true})]);
const [a,g]=await Promise.all([ac.newPage(),gc.newPage()]);
const errors:string[]=[];for(const p of [a,g])p.on("pageerror",e=>errors.push(e.message));
const tap=(p:typeof a,label:string)=>p.getByRole("button",{name:label,exact:true}).click();
try{
 await a.goto(base+"/?game=cr");await tap(a,"创建普通房");await a.waitForURL(/room=/);await g.goto(a.url());
 for(const [p,name] of [[a,"离线店长"],[g,"在线店员"]] as const){await p.getByLabel("昵称",{exact:true}).fill(name);await tap(p,"加入房间");}
 await tap(a,"开门营业");
 for(const [p,c] of [[g,15],[a,4],[g,12],[a,1]] as const)await p.locator(".cr-cell").nth(c).click();
 await g.getByRole("heading",{name:/离线店长 的回合/}).waitFor();
 await ac.close();
 await g.getByText(/已断线/).waitFor();
 const since=Date.now();
 await g.getByText(/已代结束当前回合，未出餐/).waitFor({timeout:100_000});
 const elapsedMs=Date.now()-since;
 assert.ok(elapsedMs>=89_000&&elapsedMs<=99_000,`观察计时与90秒不符：${elapsedMs}`);
 await g.getByRole("heading",{name:/轮到你了/}).waitFor();
 const report = g.locator('.cr-service-note[data-source="0"][data-served="0"][data-dispatch="0"][data-refill="1"]');
 await report.waitFor();
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({actualElapsedAfterDisconnectMs:elapsedMs,nextOnlineTurn:true,noServe:true,duoRefill:1,errors}));
}finally{await b.close();}
