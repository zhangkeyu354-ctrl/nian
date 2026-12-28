// node scripts/verify-deep-missions.mjs 人数 关卡[t 限时，0 是练习] [截图前缀] [next|win] ：真浏览器从封面点到结算，按钮全用点击
import {chromium} from 'playwright';import {mkdirSync} from 'node:fs';import {tmpdir} from 'node:os';
mkdirSync((process.env.DS_OUT??tmpdir()+'/deep-sea/'),{recursive:true});
const N=+process.argv[2],M=parseInt(process.argv[3]),TM=/t/.test(process.argv[3]),tag=process.argv[4]||`${N}p${process.argv[3]}`;
const b=await chromium.launch(),OUT=(process.env.DS_OUT??tmpdir()+'/deep-sea/'),O=OUT+tag+'-',U=process.env.DS_URL??'http://127.0.0.1:3310/deep-sea.html',T0=Date.now(),log=(...a)=>console.log(tag,((Date.now()-T0)/1000).toFixed(0)+'s',...a);
const sz=[[390,844],[360,640],[667,375],[1366,768],[844,390]],P=[];
for(let i=0;i<N;i++){const c=await b.newContext({viewport:{width:sz[i][0],height:sz[i][1]},hasTouch:sz[i][0]<900});const p=await c.newPage();p.setDefaultTimeout(9000);p.on('pageerror',e=>{process.exitCode=1;log('ERR',i,e.message)});P.push(p)}
const issues=new Set(),seen={};
const chk=async(p,i,t)=>{(await p.evaluate(()=>{const o=[];const D=document.querySelector('dialog[open]')||document;const vis=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width&&s.visibility!='hidden'&&s.opacity>.1};for(const e of D.querySelectorAll('button')){if(!vis(e))continue;const r=e.getBoundingClientRect();if(!e.closest('dialog,.report')&&(r.left<-1||r.right>innerWidth+1||r.top<-5||r.bottom>innerHeight+1))o.push('出界 '+(e.id||e.textContent.slice(0,8)));if(!e.matches('.card,.task')&&!e.disabled&&(r.height<32||r.width<32))o.push('按钮小 '+e.textContent.trim().slice(0,8)+' '+Math.round(r.width)+'x'+Math.round(r.height))}
 for(const e of D.querySelectorAll('.task span,.btn,#sheet .pic')){if(vis(e)&&e.scrollWidth>e.clientWidth+1&&!e.closest('.line'))o.push('字放不下 '+e.textContent.slice(0,14))}
 for(const e of D.querySelectorAll('.task')){const q=e.querySelector('.pic');if(q&&vis(q)){const r=e.getBoundingClientRect(),z=[...q.children].map(x=>x.getBoundingClientRect().right);if(Math.max(...z)>r.right+1)o.push('图出格 '+e.textContent.slice(0,14)+Math.round(Math.max(...z)-r.right))}}
 for(const s of D.querySelectorAll('#strip')){const r=s.getBoundingClientRect();for(const x of document.querySelectorAll('.card')){const q=x.getBoundingClientRect();if(!x.classList.contains('sel')&&r.bottom>q.top+3&&r.top<q.top){o.push('面板压住手牌 '+Math.round(r.bottom-q.top));break}}for(const x of document.querySelectorAll('.seat .who')){const q=x.getBoundingClientRect();if(q.bottom>r.top+6&&q.left<innerWidth){o.push('面板压住座位 '+Math.round(q.bottom-r.top));break}}}
 if(document.documentElement.scrollWidth>innerWidth+1)o.push('横向滚动');return o})).forEach(x=>issues.add(sz[i].join('x')+' '+t+' '+x))};
const all=async t=>{if(seen[t])return;seen[t]=1;await P[0].waitForTimeout(450);await Promise.all(P.map(async(p,i)=>{await p.screenshot({path:O+t+'-'+i+'.png'});await chk(p,i,t)}))};
const btn=(p,re)=>p.getByRole('button',{name:re});
try{const h=P[0];await h.goto(U);await btn(h,N+' 人').click();
 if(M===0){await btn(h,'练习').click();await btn(h,'多项任务').click()}
 else{await btn(h,'选关').click();await h.locator('.levels button').nth(M-1).click();await all0(h,'pick');await btn(h,TM?/限时 \d/:/^开始第/).last().click()}
 await h.waitForURL(/room=/);for(const p of P.slice(1)){await p.goto(h.url());await btn(p,'入座').click()}
 await Promise.all(P.map(p=>p.locator('#bar').waitFor()));
 const cur=()=>h.evaluate(()=>({phase:g.phase,turn:(g.turn+g.seat)%g.n,cap:(g.cap+g.seat)%g.n,v:version,alloc:g.alloc,held:g.held,due:g.due,pool:g.pool,owners:g.owners,offered:g.offered,forced:g.forced,k:g.history.length}));
 const sync=v=>Promise.all(P.map(p=>p.waitForFunction(v=>version>v,v)));
 const at=i=>P[i<N?i:null];let steps=0;
 while(Date.now()-T0<85000){const a=await cur(),who=P[a.turn>=N?a.cap:a.turn];
  if(a.phase==='won'||a.phase==='lost'){log(a.phase,'第',a.k,'墩');if(process.argv[5]==='win'&&a.phase==='lost'){await btn(h,/原任务再试|再试一次/).click();await sync(a.v);continue}await h.waitForTimeout(1500);await all('end');break}
  if(a.phase==='take'){await sync(a.v);continue}
  if(a.phase==='draft'){await all('draft');const t=who.locator('#strip [data-objective]:enabled:not(.shut)').first();if(!await btn(who,'接任务').count())await t.click();if(a.pool.length>1)await all('draft-sel');await btn(who,'接任务').click();await sync(a.v);continue}
  if(a.phase==='claim'){await all('claim'+(a.offered?'2':''));if(a.alloc==='captain'){if(!a.offered)await btn(P[a.cap],'转给队友').click();else await btn(P[(a.cap+1)%N],'我来拿').click()}else await btn(who,a.forced||steps++>0?/^(愿意|接下)$/:'不愿意').click();await sync(a.v);continue}
  if(a.phase==='share'){await all('share');if(a.pool.length){const ow=a.owners?.filter(x=>x<N)??[];const p=P[ow.length?ow[steps++%ow.length]:steps++%N];await p.locator('#strip [data-objective="'+a.pool[0]+'"]').click();const mine=btn(p,/^我(全)?拿$/);await p.waitForTimeout(60);if(await mine.count())await mine.click();await sync(a.v)}else{await all('share-done');if(a.owners?.includes(2)&&N===2){const c=P[a.cap],own=await c.evaluate(()=>tasks.map(([p,id])=>[(seat+p)%g.n,id]));if(!own.some(x=>x[0]===2)){const [q,id]=own[0],t='#strip [data-objective="'+id+'"]';await all('share-idle');await P[q].locator(t).click();await sync(a.v);await c.locator(t).click();const give=btn(c,'给托诺娅');await c.waitForTimeout(80);if(await give.count())await give.click();await c.waitForFunction(v=>version>v+1,a.v);continue}}let done=0;for(const p of P)if(await btn(p,'就这样分').count()){const v=(await cur()).v;await btn(p,'就这样分').click();await sync(v);done++}if(!done)throw Error('没人能确认')}continue}
  if(a.held){if(a.due.length){await all('forecast');const [q]=a.due[0],p=P[q<N?q:a.cap];await p.locator('.count button').nth(2).click();await btn(p,/^写下/).click()}else{await all('clock');await btn(P[a.cap],'开始计时').click()}await sync(a.v);continue}
  if(a.k===0)await all('play0');if(await h.evaluate(()=>g.trick.length===g.n-1))await all('trick');if(a.k===4)await all('play4');
  if(a.turn>=N){await who.locator('#partner .rack button:enabled').first().click();await who.locator('#partner').getByRole('button',{name:/^打出/}).click();await sync(a.v);continue}
  const c=who.locator('button.card:enabled:not(.off)');await c.nth(steps++%await c.count()).click({position:{x:9,y:18}});await btn(who,/^打出/).click();await sync(a.v)}
 if(process.argv[5]){const e=P[0].locator('.acts .btn').last();log('按',await e.textContent());await e.click();await h.waitForFunction(()=>!over());log('新一局',await h.evaluate(()=>g.mission+' 尝试'+g.attempt+' '+JSON.stringify(snapshot.log)));await btn(h,/^第|剩/).first().click();await all0(h,'sheet')}
}catch(e){process.exitCode=1;log('STOP',e.message.slice(0,500));for(const [i,p] of P.entries())await p.screenshot({path:O+'stop-'+i+'.png'})}
async function all0(p,t){await p.waitForTimeout(300);await p.screenshot({path:O+t+'.png'});await chk(p,0,t)}
console.log([...issues].join('\n'));await b.close();
