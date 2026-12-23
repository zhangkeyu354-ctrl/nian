// 账单、轮到你的提醒、结算走势图：PAGE=file:///…/t.html node book.cjs [截图目录]
const {chromium}=require('playwright');(async()=>{const b=await chromium.launch({args:['--use-angle=d3d11','--ignore-gpu-blocklist','--enable-gpu']}),dir=process.argv[2],bad=[];
const one=async(name,w,h,touch,n)=>{const c=await b.newContext({viewport:{width:w,height:h},hasTouch:touch,isMobile:touch,deviceScaleFactor:2}),p=await c.newPage(),must=(t,ok)=>{if(!ok)bad.push(name+' '+t)},shot=k=>dir?p.screenshot({path:`${dir}/${name}-${k}.png`}):0;p.on('pageerror',e=>bad.push(name+' '+e.message));
await c.addInitScript(()=>{window.__buzz=0;Object.defineProperty(Navigator.prototype,'vibrate',{configurable:true,value:()=>{window.__buzz++;return true}})});
await p.goto(process.env.PAGE);await p.waitForFunction(()=>window.T&&T.st&&T.st.world);if(touch)await p.touchscreen.tap(5,h/2);else await p.mouse.click(5,h/2);await p.evaluate(n=>{do T.begin(n,16,0,{});while(T.s.first!==0)},n);
await p.waitForSelector('#yours.on',{timeout:30000}).catch(()=>bad.push(name+' 没提醒轮到你'));await p.waitForTimeout(400);await shot('提醒');must('没震',await p.evaluate(()=>window.__buzz>0));
await p.waitForFunction(()=>!document.querySelector('#yours.on'),undefined,{timeout:5000}).catch(()=>bad.push(name+' 提醒不消失'));
// 直接用规则把局面推到第 9 轮，再看账单
await p.evaluate(()=>{const s=T.s;let k=0;while(!s.over&&s.round<9&&k++<5000){const q=T.waiting(s)[0];T.apply(s,q,T.botAct(s,q))}});
if(touch)await p.locator('.logbtn').tap().catch(()=>bad.push(name+' 点不到日志'));else await p.locator('#view [data-v=book]').click();
if(touch){await p.locator('#box .pages button',{hasText:'我的账单'}).tap()}
must('账单是空的',await p.locator('.book p').count()>5);await p.waitForTimeout(350);await shot('账单');must('账单横向溢出',await p.evaluate(()=>{const e=document.getElementById('box');return e.scrollWidth<=e.clientWidth+1}));
await p.locator('#box .pages button',{hasText:'全桌日志'}).click();must('切不回日志',await p.locator('.logs').count()===1);
await p.evaluate(()=>{const s=T.s;let k=0;while(!s.over&&k++<20000){const q=T.waiting(s)[0];T.apply(s,q,T.botAct(s,q))}T.final()});await p.waitForTimeout(350);
const g=p.locator('.trend svg');must('没有走势图',await g.count()===1);await p.locator('.trend').scrollIntoViewIfNeeded();const r=await g.boundingBox();if(touch)await p.touchscreen.tap(r.x+r.width*.6,r.y+r.height*.5);else await p.mouse.move(r.x+r.width*.6,r.y+r.height*.5);
must('点图没读数',/第 \d+ 轮后/.test(await p.locator('.trend .read').innerText()));must('线数不对',await p.locator('.trend [data-l]').count()===n);await p.locator('.trend').evaluate(e=>e.previousElementSibling.scrollIntoView());await shot('走势');await p.locator('.trend .who button').nth(1).click();must('点名字没反应',await p.locator('.trend [data-l="0"]').evaluate(e=>e.style.opacity==='.14'||e.style.opacity==='0.14'));must('结算横向溢出',await p.evaluate(()=>{const e=document.getElementById('box');return e.scrollWidth<=e.clientWidth+1}));await c.close()};
const T0=await Promise.allSettled([one('手机',844,390,true,4),one('小手机',667,375,true,8),one('竖着拿',390,844,true,4),one('电脑',1366,768,false,4)]);T0.forEach(x=>x.status==='rejected'&&bad.push(String(x.reason).slice(0,300)));await b.close();console.log(bad.length?'✗ '+bad.join('\n✗ '):'通过')})()
