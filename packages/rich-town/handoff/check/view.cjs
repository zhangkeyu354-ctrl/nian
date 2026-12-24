// 四档视角：低、中、高一档比一档远，都跟着人；全图一直停在整张地图，走路、换人、弹面板都不动；点头像凑近后能回来；刷新还记得。用法：PAGE=… node view.cjs 截图目录
const {chromium}=require('playwright');const dir=process.argv[2];(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});let bad=0;const must=(n,t,ok)=>{if(!ok){bad++;console.log('✗',n,t)}};
await Promise.all([['phone',844,390,0,4],['ipad',1180,820,1,4],['pc',1440,900,0,8]].map(async([n,w,h,map,N])=>{const c=await b.newContext({viewport:{width:w,height:h},hasTouch:true}),p=await c.newPage();p.setDefaultTimeout(60000);p.on('pageerror',e=>must(n,e.message));
const open=async()=>{await p.goto(process.env.PAGE);await p.waitForFunction(()=>window.T&&T.st&&T.st.world);await p.evaluate(()=>{T.st.frozen=true})};
const tick=s=>p.evaluate(async s=>{for(let i=0;i<s*10;i++){T.st.tick(.1);await new Promise(r=>setTimeout(r,0))}},s),shot=async x=>{if(!dir)return;await p.evaluate(()=>T.st.render());await p.screenshot({path:`${dir}/view-${n}-${x}.jpg`,type:'jpeg',quality:90})};
// 摆些楼，人散开站在不触发事情的格子上
const start=()=>p.evaluate(([m,N])=>{T.begin(N,10,m,{});const s=T.s,M=T.st.world.lot;let k=0;for(const t in M){k++;if(k%3&&!s.props[t])s.props[t]={owner:k%s.n,lv:k%6,...(M[t].big?{type:['mall','hotel','gas','lab','park'][k%5],lv:1+k%5}:{})}}const l=Object.keys(T.st.world.node);s.players.forEach((P,i)=>P.pos=l[(3+i*11)%l.length]);s.cur=T.I;s.pend={k:'act',p:T.I};T.draw()},[map,N]);
const cam=()=>p.evaluate(()=>[T.st.c.at.x,T.st.c.at.z,T.st.c.dist]),gap=(a,b)=>Math.max(...a.map((x,i)=>Math.abs(x-b[i])));
await open();await start();await tick(2);const low=await cam();await shot('low');await p.tap('[data-v=see1]');await tick(2);const mid=await cam();await shot('mid');must(n,'中没有比低远',mid[2]>low[2]*1.3);
await p.tap('[data-v=see2]');await tick(3);const up=await cam();await shot('high');must(n,'高没有比中远',up[2]>mid[2]*1.3);await p.tap('[data-v=see3]');await tick(4);const high=await cam();await shot('all');must(n,'全图没有比高远',high[2]>up[2]*1.5);
const out=await p.evaluate(()=>Object.values(T.st.world.node).filter(v=>{const q=T.st.px(v.p),l=document.querySelector('.see').getBoundingClientRect().right,r=document.querySelector('#side').getBoundingClientRect().left;return !q||q.x<l||q.x>r||q.y<document.querySelector('#ps').getBoundingClientRect().bottom||q.y>innerHeight}).length);must(n,out+' 个格子被挡住或出了画面',!out);
await p.evaluate(()=>void T.act(T.I,{a:'roll',dice:1}));let far=0;await tick(1);await shot('roll');for(let i=0;i<25;i++){await tick(.4);far=Math.max(far,gap(high,await cam()))}must(n,'全图自己动了 '+far.toFixed(2),far<1);
await p.evaluate(()=>{T.st.watch(1);T.draw()});await tick(2);must(n,'凑近看人没动',(await cam())[2]<25);await p.evaluate(()=>document.querySelector('[data-v=back]').click());await tick(4);must(n,'回不到全图',gap(high,await cam())<1);
await open();must(n,'刷新后忘了',await p.evaluate(()=>T.st.level)===3);await c.close()}));
await b.close();console.log(bad?'没通过':'通过');process.exit(bad?1:0)})()
