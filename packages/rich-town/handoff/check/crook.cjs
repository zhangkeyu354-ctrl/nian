const {chromium}=require('playwright');const [,,name,w,h,map='0']=process.argv;(async()=>{const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});const p=await b.newPage({viewport:{width:+w,height:+h}});p.setDefaultTimeout(60000);p.on('pageerror',e=>console.log('ERR',e.stack.slice(0,500)));
await p.goto(process.env.PAGE);await p.waitForFunction(()=>window.T&&T.st&&T.st.world);await p.evaluate(()=>{T.st.frozen=true});
const tick=(s)=>p.evaluate(async s=>{for(let i=0;i<s*20;i++){T.st.tick(.05);await new Promise(r=>setTimeout(r,0))}},s);
const shot=async x=>{await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>{T.st.render();r()})));await p.screenshot({path:`${name}-${x}.jpg`,type:'jpeg',quality:82})};
await p.evaluate(m=>{T.begin(4,40,+m,{});const s=T.s,W=Object.keys(T.st.world.node);
s.players[0].pt=700;s.players[0].cards=['free'];
 const near=T.st.world;const pr=Object.keys(near.lot);pr.forEach((t,i)=>{if(i%2)s.props[t]={owner:(i>>1)%4,lv:(i*3+1)%6,...(near.lot[t].big?{type:['hotel','mall','gas','lab'][i%4],lv:3}:{})}});
 const spots=W.filter(t=>!near.lot[t]).slice(3,20);s.gods={};s.npcs={};s.pets={};s.coins={};s.chests=[W[3]];s.gifts=[W[6]];s.crooks=[{id:'sneak',by:0,pos:W[1],n:1},{id:'robber',by:1,pos:W[2],n:1},{id:'thug',by:2,pos:W[4],n:1},{id:'spy',by:3,pos:W[5],n:1}];s.players.forEach((P,i)=>P.pos=W[2+i]);T.draw();T.st.look(W[3])},map);await tick(2);await shot('crooks');
await p.evaluate(()=>{const s=T.s,W=Object.keys(T.st.world.node);T.st.cue({k:'prowl',p:0,id:'sneak',path:[W[2],W[3],W[4]]},s)});await tick(.65);await shot('prowl');await tick(2);
await p.evaluate(()=>{const s=T.s;T.st.cue({k:'loot',p:0,to:1,id:'robber',n:1200},s)});await tick(.6);await shot('loot');await tick(2);
await p.evaluate(()=>{const s=T.s;s.crooks=[];s.pend={k:'free',p:0,who:[2],crooks:['sneak','robber']};T.draw()});await tick(1);await shot('free');
await p.evaluate(()=>{const s=T.s,t=Object.keys(T.st.world.lot).find(t=>T.st.world.lot[t].big);s.props[t]={owner:1,lv:3,type:'hotel'};s.players[0].pos=t;s.pend={k:'rent',p:0,tile:t,amount:3000,buyout:4000,nights:2};T.draw()});await tick(1);await shot('hotel');
await p.evaluate(()=>{T.st.overview()});await tick(2);await shot('over');
await b.close()})()
