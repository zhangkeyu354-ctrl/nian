const {chromium}=require('playwright');const [,,name,w,h,map='0',n='4']=process.argv;(async()=>{const b=await chromium.launch({executablePath:'/opt/pw-browsers/chromium',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});const p=await b.newPage({viewport:{width:+w,height:+h}});p.setDefaultTimeout(90000);p.on('pageerror',e=>console.log('ERR',e.stack.slice(0,500)));p.on('console',m=>['error','warning'].includes(m.type())&&console.log(m.text().slice(0,300)));
const t0=Date.now();await p.goto((process.env.PAGE)+'');await p.waitForFunction(()=>window.T&&T.st&&T.st.world);await p.evaluate(()=>{T.st.frozen=true});console.log('ready',Date.now()-t0);
const tick=(s)=>p.evaluate(async s=>{for(let i=0;i<s*20;i++){T.st.tick(.05);await new Promise(r=>setTimeout(r,0))}},s);
const shot=async x=>{await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>{T.st.render();r()})));await p.screenshot({path:`${name}-${x}.jpg`,type:'jpeg',quality:85})};
await tick(3);await shot('title');console.log(await p.evaluate(()=>JSON.stringify(T.st.r.info.render)));
await p.evaluate(([n,m])=>{T.begin(+n,10,+m,{})},[n,map]);await tick(3);await shot('act');console.log(await p.evaluate(()=>JSON.stringify(T.st.r.info.render)));
// 摆一些楼
await p.evaluate(()=>{const s=T.s;const l=Object.keys(s.props);l.forEach((t,i)=>{const q=s.props[t];q.lv=i%6;if(i%7==6){q.type='chain';q.lv=0}});const M=T.st.world.lot;let k=0;for(const t in M){if(s.props[t])continue;k++;if(k%2)s.props[t]={owner:k%s.n,lv:k%6,...(M[t].big?{type:['mall','hotel','gas','lab','park'][k%5],lv:1+k%5}:{})}}T.draw()});await tick(2);await shot('built');
await p.evaluate(()=>{T.st.overview()});await tick(2);await shot('over');console.log(await p.evaluate(()=>JSON.stringify(T.st.r.info.render)));
await p.evaluate(()=>{T.st.watch(1)});await tick(2);await shot('watch');
await p.evaluate(()=>{T.st.release();T.act(0,{a:'roll',dice:2})});await tick(1);await shot('roll');await tick(1.6);await shot('walk');await tick(5);await shot('land');
await b.close()})()
