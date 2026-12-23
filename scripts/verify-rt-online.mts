// 大富翁联机整局检查：几个手机大小的窗口从开房间一路打到结算，中途刷新一个人，最后核对每个人看到的账是否一样。
// 用法：先 npm run build 并启动服务器（PORT=3400），然后 npx tsx scripts/verify-rt-online.mts 真人数 电脑数 地图 [截图目录]
// 环境变量：RELOADS 中途刷新几次，默认 1；ENTRY_TEST_URL 服务器地址；MAX 最多跑多少毫秒；TEAM=1 两人一队；ROLES=1 角色技能；FAST=0 用真实的动画速度；CUT=1 最后一个人每次交小游戏成绩时断网 4 秒；SLOW=1 最后一个人画面慢，别人先比完小游戏。
import {chromium,type Page} from 'playwright';
import {mkdirSync} from 'node:fs';
const base=process.env.ENTRY_TEST_URL??'http://127.0.0.1:3400',N=Number(process.argv[2]??2),B=Number(process.argv[3]??0),map=Number(process.argv[4]??0),dir=process.argv[5],MAX=Number(process.env.MAX??420_000),fast=process.env.FAST!=='0',RELOADS=Number(process.env.RELOADS??1);
if(!['127.0.0.1','localhost'].includes(new URL(base).hostname))throw Error('只对本地测试服务器跑');
if(dir)mkdirSync(dir,{recursive:true});
const names=['阿明','小红','老王','豆豆','阿珍','大伟','小雨','阿强'],bad:string[]=[];
const b=await chromium.launch({args:process.platform==='win32'?['--use-angle=d3d11','--ignore-gpu-blocklist','--enable-gpu']:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const people:{name:string;p:Page}[]=[];
for(let i=0;i<N;i++){const c=await b.newContext({viewport:{width:844,height:390},isMobile:true,hasTouch:true}),p=await c.newPage(),name=names[i]!;await c.addInitScript('window.__name=f=>f');await c.addInitScript(n=>{try{if(!localStorage.getItem('party-nickname'))localStorage.setItem('party-nickname',n)}catch{}},name);
 if(process.env.CUT&&i===N-1)await c.addInitScript(()=>{const w=window as any,W=WebSocket;w.__cuts=0;w.WebSocket=class extends W{constructor(u:any,q?:any){super(w.__off?'ws://127.0.0.1:1':u,q)}send(d:any){if(typeof d==='string'&&d.includes('"rt:mini"')&&!w.__off&&w.__cuts<4&&!w.__spare){w.__cuts++;w.__off=w.__spare=true;setTimeout(()=>{w.__off=false},4000);setTimeout(()=>{w.__spare=false},15000);this.close();return}super.send(d)}}});
 p.on('pageerror',e=>bad.push(`${name} 页面报错：${(e.stack??e.message).slice(0,300)}`));p.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource|net::ERR/.test(m.text()))bad.push(`${name} 控制台：${m.text().slice(0,200)}`)});people.push({name,p})}
const [host,...guests]=people as [{name:string;p:Page},...{name:string;p:Page}[]];
const shot=async(p:Page,n:string)=>{if(dir)await p.screenshot({path:`${dir}/${n}.png`})};
/** 装进棋盘里的“手”：轮到自己就替他走，小游戏里乱点。 */
const drive=(p:Page,quickly=true)=>p.frameLocator('.rt-board').locator('body').evaluate((_b,quick)=>{const w=window as any;if(w.__driving)return;w.__driving=true;w.__seen={};w.__shut=[];w.__fulls=0;w.__cut=0;const RT=w.RT,whole=RT.full;RT.full=(f:any)=>{const rev0=w.T.rev;w.__fulls+=f.rev!==rev0?1:0;const mid=!!document.querySelector('#dlg.on .arena'),no=document.querySelector('#box .arena');whole(f);if(mid&&document.querySelector('#box .arena')!==no)w.__cut++};const box=document.getElementById('dlg')!.classList,off=box.remove.bind(box);box.remove=(...c:string[])=>{if(w.T.s?.over&&!w.T.busy)w.__shut.push(new Error().stack!.split('\n').slice(2,5).join(' '));off(...c)};
 if(quick&&w.T.st){w.T.st.frozen=true;const pump=()=>{w.T.st.tick(.12);setTimeout(pump,0)};pump()}
 let sentAt=0;setInterval(()=>{const T=w.T,s=T.s;if(!s)return;if(s.pend)w.__seen[s.pend.k+(s.pend.game?':'+s.pend.game:'')]=1;if(document.documentElement.scrollWidth>innerWidth+1)w.__seen['横向溢出']=1;const am=document.querySelector('#box .arena') as HTMLElement|null,done=am?.innerText.match(/比完了\s+(.+?)\s+等其他人/),head=document.querySelector('#box h3')?.textContent??'';if(done&&s.pend?.game)w.__mine={name:head,v:done[1]};if(w.__mine&&head===w.__mine.name+'结果'){const got=document.querySelector('#box .it.cur small')?.textContent;(w.__scores??=[]).push(`${w.__mine.name} ${w.__mine.v}`);if(got!==w.__mine.v)(w.__wrong??=[]).push(`${head}：自己看到 ${w.__mine.v}，榜上是 ${got}`);w.__mine=null}
  if(s.over)return;
  if(s.pend?.k!=='mini'&&!T.busy&&T.waiting(s).includes(T.I)){if(Date.now()-sentAt<250)return;sentAt=Date.now();const a=T.botAct(s,T.I);if(s.pend.p<0)T.crowd(a);else void T.act(T.I,a);return}
  const dlg=document.getElementById('dlg')!.classList.contains('on'),arena=document.querySelector('#box .arena') as HTMLElement|null;
  if(dlg&&arena){const l=[...arena.querySelectorAll('button:not([disabled])')].filter(x=>(x as HTMLElement).style.visibility!=='hidden');const e=(l[Math.floor(Math.random()*l.length)]??arena.querySelector('canvas')??arena) as HTMLElement,r=e.getBoundingClientRect(),o=(y:number)=>({bubbles:true,clientX:r.left+r.width*(l.length?.5:Math.random()),clientY:r.top+r.height*(l.length?.5:y),pointerId:1});try{e.dispatchEvent(new PointerEvent('pointerdown',o(.5)));e.dispatchEvent(new PointerEvent('pointermove',o(.95)));e.dispatchEvent(new PointerEvent('pointerup',o(.95)));e.click()}catch{}return}
  if(dlg&&s.pend?.k==='mini'){const l=[...document.querySelectorAll('#box .row button:not([disabled]),#box .it button:not([disabled])')] as HTMLElement[];(l.find(x=>/开始|继续/.test(x.textContent??''))??l[Math.floor(Math.random()*l.length)])?.click();return}},90)},fast&&quickly);
const look=(p:Page)=>p.frameLocator('.rt-board').locator('body').evaluate(()=>{const T=(window as any).T,s=T.s;return s?{I:T.I,rev:T.rev,busy:T.busy,round:s.round,rounds:s.rounds,over:s.over,k:s.pend?.k,game:s.pend?.game,seen:Object.keys((window as any).__seen??{}),fulls:(window as any).__fulls??0,cut:(window as any).__cut??0,toast:document.getElementById('toast')!.textContent,scores:(window as any).__scores??[],wrong:(window as any).__wrong??[],dlg:document.getElementById('dlg')!.classList.contains('on')&&document.getElementById('box')!.innerText.slice(0,80),away:document.getElementById('wake')!.classList.contains('on'),book:JSON.stringify([s.players.map((P:any)=>[P.cash,P.dep,P.loan,P.pt,P.pos,P.stocks,P.out]),s.props,s.price,s.awards,s.goals])}:null});
const t0=Date.now();
await host.p.goto(base+'/?game=rt');await host.p.getByLabel('昵称').fill(host.name);await host.p.getByRole('button',{name:'开一桌'}).click();await host.p.getByTestId('rt-lobby').waitFor();
const code=new URL(host.p.url()).searchParams.get('room')!;
for(const g of guests){await g.p.goto(`${base}/?game=rt&room=${code}`);await g.p.getByTestId('rt-lobby').waitFor();await g.p.getByLabel('昵称').fill(g.name);await g.p.getByRole('button',{name:'坐下'}).click();await g.p.getByTestId('rt-ready').click()}
const seg=(label:string)=>host.p.getByRole('button',{name:label});
if(map)await seg('海岛').first().click().catch(()=>bad.push('换不了地图'));
for(let i=0;i<B;i++){await host.p.getByTestId('rt-add-bot').click();await host.p.waitForFunction(n=>document.querySelectorAll('.rt-seats li:not(.rt-add)').length>=n,N+i+1)}
await seg('短局').first().click();if(process.env.TEAM){await host.p.getByRole('button',{name:'分队',exact:true}).click();for(const x of people.slice(0,2)){await x.p.getByTestId('rt-team-1').click();await x.p.locator('[data-testid="rt-team-1"][aria-pressed="true"]').waitFor()}for(const x of people)if(await x.p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1))bad.push(x.name+' 候场横向溢出')}if(process.env.ROLES)await host.p.getByRole('button',{name:'要',exact:true}).click();
await shot(host.p,'候场');await host.p.locator('[data-testid="rt-start"]:enabled').click();
const ready=(p:Page)=>p.waitForFunction(()=>!!(document.querySelector('.rt-board') as HTMLIFrameElement)?.contentWindow&&!!((document.querySelector('.rt-board') as HTMLIFrameElement).contentWindow as any).T?.s,undefined,{timeout:30_000});
await Promise.all(people.map(x=>ready(x.p)));if(process.env.TEAM){const t=await host.p.frameLocator('.rt-board').locator('body').evaluate(()=>(window as any).T.s.mode.teams);if(t[0]!==1||t[1]!==1)bad.push('选的队没生效 '+t)}await shot(host.p,'开局');await Promise.all(people.map((x,i)=>drive(x.p,!(process.env.SLOW&&i===N-1))));
let again=0,last='',since=Date.now(),said=0;const seen=new Set<string>(),shots=new Set<string>();
for(;;){
 await host.p.waitForTimeout(400);const l=await Promise.all(people.map(x=>look(x.p).catch(()=>null))),h=l[0];for(const x of l)x?.seen.forEach(k=>seen.add(k));
 if(h&&h.k==='mini'&&shots.size<4&&!shots.has(h.game)){shots.add(h.game);await shot(host.p,'小游戏-'+h.game)}
 if(l.every(x=>x?.over&&!x.busy))break;
 const now=JSON.stringify(l.map(x=>x&&[x.rev,x.over]));if(now!==last){last=now;since=Date.now()}else if(Date.now()-since>Number(process.env.STUCK??75_000)){for(const [i,x] of people.entries())await shot(x.p,'卡住-'+i);bad.push('75 秒没动静 '+JSON.stringify(l.map(x=>x&&{...x,book:0,seen:0})));break}
 if(Date.now()-said>30_000){said=Date.now();console.log(Math.round((Date.now()-t0)/1000)+'秒',`第 ${h?.round} 轮，共 ${h?.rounds} 轮`,h?.k,h?.game??'')}
 // 打到三分之一，让最后一个人刷新，看能不能接着玩
 if(again<RELOADS&&h&&!h.over&&h.round>=(again+1)*h.rounds/(RELOADS+2)){again++;const x=people.at(-1)!,seat=l.at(-1)?.I;await x.p.reload();if(!await ready(x.p).then(()=>true,()=>false)){bad.push('刷新后棋盘没出来');await shot(x.p,'刷新后');break}await drive(x.p);const y=await look(x.p);if(y?.I!==seat)bad.push(`刷新后座位变了 ${seat} 到 ${y?.I}`)}
 if(Date.now()-t0>MAX){bad.push(`到时间还没打完，第 ${h?.round} 轮`);break}
}
const end=await Promise.all(people.map(x=>look(x.p)));end.forEach((x,i)=>{if(x?.over&&x.book!==end[0]!.book)bad.push(`${people[i]!.name}看到的账和房主不一样`)});end.forEach((x,i)=>x?.wrong.forEach((w:string)=>bad.push(`${people[i]!.name} 小游戏分数对不上：${w}`)));if(process.env.CUT)console.log('断网次数',await people.at(-1)!.p.evaluate(()=>(window as any).__cuts));console.log('核对过的成绩：'+end.flatMap(x=>x?.scores??[]).join('；'));const fulls=end.map(x=>x?.fulls??0),cut=end.map(x=>x?.cut??0);console.log(`整局重摆次数 ${fulls.join('、')}，打断小游戏 ${cut.join('、')}`);if(!process.env.CUT&&(Math.max(...fulls)>3||Math.max(...cut)>0))bad.push('画面老是整局重摆，会打断动画和小游戏');if(seen.has('横向溢出'))bad.push('棋盘横向溢出');
await host.p.waitForTimeout(800);await shot(host.p,'结算');
if(end.every(x=>x?.over)){for(const [i,x] of people.entries()){const f=x.p.frameLocator('.rt-board');if(!await f.locator('#dlg.on').count()){bad.push(`${x.name}的结算弹窗自己关掉了 `+await f.locator('body').evaluate(()=>(window as any).__shut.join('\n')));await shot(x.p,'结算没了-'+i);await f.locator('#pn button',{hasText:'看结算'}).click({timeout:5000}).catch(()=>{})}}await host.p.frameLocator('.rt-board').locator('#box button',{hasText:'再来一局'}).first().click({timeout:5000}).catch(()=>bad.push('点不了再来一局'));await Promise.all(people.map(x=>x.p.getByTestId('rt-lobby').waitFor({timeout:8000}))).catch(()=>bad.push('点再来一局以后没有都回到候场'))}
await b.close();
console.log(`${N} 个真人 ${B} 个电脑，地图 ${map}，${Math.round((Date.now()-t0)/1000)} 秒，碰到：${[...seen].join(' ')}`);
if(bad.length){console.log('没通过：\n'+[...new Set(bad)].join('\n'));process.exit(1)}console.log('通过');
