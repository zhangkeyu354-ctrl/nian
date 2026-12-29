import {createRequire} from 'node:module';const {chromium}=createRequire('E:/DBD-deep-sea/package.json')('playwright');
const b=await chromium.launch(),U='http://127.0.0.1:3310/deep-sea.html',O='D:/claude-tmp/dsv/o/',S=[[390,844],[360,640],[667,375],[1366,768]];
const P=await Promise.all(S.map(async([width,height])=>{const p=await(await b.newContext({viewport:{width,height}})).newPage();p.setDefaultTimeout(9000);p.on('pageerror',e=>console.log('ERR',e.message));return p})),h=P[0];
const shot=async t=>{await h.waitForTimeout(700);await Promise.all(P.map((p,i)=>p.screenshot({path:O+t+'-'+i+'.png'})))};
await h.goto(U);await h.getByRole('button',{name:'4 人'}).click();await h.getByRole('button',{name:'练习'}).click();await h.getByRole('button',{name:'多项任务'}).click();await h.waitForURL(/room=/);
for(const p of P.slice(1)){await p.goto(h.url());await p.getByRole('button',{name:'入座'}).click()}await Promise.all(P.map(p=>p.locator('#bar').waitFor()));
const cur=()=>h.evaluate(()=>({phase:g.phase,turn:(g.turn+g.seat)%g.n,v:version})),sync=v=>Promise.all(P.map(p=>p.waitForFunction(v=>version>v,v)));
for(let i=0;i<4;i++){const a=await cur(),p=P[a.turn];await p.locator('#strip [data-objective]:enabled').first().click();await p.getByRole('button',{name:'接任务'}).click();await sync(a.v)}
await Promise.all(P.map(p=>p.getByRole('button',{name:'求救'}).click()));await shot('p-help');
let a=await cur();await h.getByRole('button',{name:'传给左邻'}).click();await sync(a.v);await shot('p-vote');
for(const p of P.slice(1)){a=await cur();await p.getByRole('button',{name:'同意',exact:true}).click();await sync(a.v)}
for(const p of P)await p.locator('.card:not(.off)').first().click({position:{x:9,y:18}});await shot('p-give');
for(const p of P){a=await cur();await p.getByRole('button',{name:/确认传给/}).click();await sync(a.v)}
await Promise.all(P.map(p=>p.getByRole('button',{name:'发声纳'}).click()));await shot('p-son');
await Promise.all(P.map(p=>p.getByRole('button',{name:'不发了'}).click()));for(const p of P){a=await cur();await p.getByRole('button',{name:'发声纳'}).click();await p.locator('.card.sel').first().click({position:{x:9,y:18}});await sync(a.v)}await h.waitForTimeout(300);await shot('p-sig');
for(let i=0;i<4;i++){a=await cur();const p=P[a.turn];await p.locator('button.card:enabled:not(.off)').last().click({position:{x:9,y:18}});if(i===2)await shot('p-sel');await p.getByRole('button',{name:/^打出/}).click();await sync(a.v)}
await P[0].waitForFunction(()=>g.phase!=='take');for(const [k,t] of [['p-d6',.4],['p-d8',.6],['p-d9',.85],['p-d10',1]]){await Promise.all(P.map(p=>p.evaluate(t=>scene(L.seam,t),t)));await h.waitForTimeout(1300);await shot(k)}
await b.close()
