// 小游戏从“开始”到比完，日志、头像、格子这些弹窗都不能把赛场盖掉（盖掉就报错、成绩交不上）。用法：PAGE=… node hold.cjs
const {chromium}=require('playwright');(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});let bad=0;const must=(t,ok)=>{if(!ok){bad++;console.log('✗',t)}};
const p=await(await b.newContext({viewport:{width:844,height:390},hasTouch:true})).newPage();p.setDefaultTimeout(40000);p.on('pageerror',e=>must('报错：'+e.message,false));
await p.goto(process.env.PAGE);await p.waitForFunction(()=>window.T&&T.st&&T.st.world);
await p.evaluate(()=>{T.st.frozen=true;T.begin(4,10,0,{});T.s.pend={k:'mini',p:-1,game:'coins',seed:7,who:[0,1,2,3],all:true,got:{},bets:{}};void T.loop()});
const log=()=>p.evaluate(()=>document.querySelector('[data-v=log]').click());
await p.waitForFunction(()=>/全员赛/.test(document.querySelector('#box').textContent));await log();must('开赛说明被盖掉',await p.evaluate(()=>/全员赛/.test(document.querySelector('#box').textContent)));
await p.evaluate(()=>[...document.querySelectorAll('#box button')].find(x=>x.textContent==='开始')?.click());await p.waitForTimeout(200);await log();await p.waitForTimeout(1200);await log();await p.waitForTimeout(400);
must('赛场被盖掉',await p.evaluate(()=>!!document.querySelector('#box .arena')&&!!document.querySelector('#box .live')));
await b.close();console.log(bad?'没通过':'通过');process.exit(bad?1:0)})()
