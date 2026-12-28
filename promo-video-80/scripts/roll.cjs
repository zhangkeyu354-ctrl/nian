const {setup,games,register,base,wait,chromium,D,save}=require('./take.cjs'),f=require('fs')
const {judge}=require('../../packages/halli-galli/src/judge.ts'),{DECKS}=require('../../packages/halli-galli/src/data.ts')
const movie=process.env.MOVIE,txt=p=>p.locator('body').innerText({timeout:1500})
async function hit(l){try{if(await l.first().isVisible()){await l.first().click({timeout:1250});return true}}catch{}return false}
const tap=(p,re)=>hit(p.getByText(re,{exact:true}))
async function go(g,b){
 const id=g.id,k=id==='crime-scene'?'cs':id,ns=['tp','fa'].includes(k)?'dp':k,t=await setup(k),pages=[]
 try{
 async function page(i){
 let p=await b.newPage({viewport:id==='rt'?{width:844,height:390}:{width:390,height:844},deviceScaleFactor:i?0.6:3,isMobile:true,hasTouch:true,serviceWorkers:'block'})
 pages[i]=p
 await p.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort())
 await p.addInitScript(({code,token})=>localStorage.setItem('party:'+code,token),{code:t.code,token:i?t.tokens[i].token:t.token})
 await p.goto(base+'/?party='+t.code,{waitUntil:'domcontentloaded',timeout:15000})
 await p.getByText('我看懂了',{exact:true}).first().click({timeout:3500}).catch(()=>{})
 return p
 }
 const pre=!movie&&!process.env.GUESTS&&await require('./prepare.cjs')(t,k);let p=await page(0),v
 t.sockets[1]?.on('hg:update',x=>v=x)
 if(pre){}else if(process.env.GUESTS||['az','tc','sp','dy'].includes(id)){
 for(let i=1;i<t.sockets.length;i++){await page(i);await tap(pages[i],/^(准备|准备好了|我准备好了|已准备好|坐下|就绪)$/)}
 }else await Promise.all(t.sockets.slice(1).map((s,i)=>s.timeout(1000).emitWithAck(ns+':join',{code:t.seats[i+1].code,token:t.seats[i+1].token,name:t.tokens[i+1].snapshot.members?.[i+1]?.name}).catch(()=>{})))
 await wait(450)
 if(id==='hg'){await tap(p,'自动翻');await tap(p,'快')}
 const before=await txt(p)
 const started=pre||await hit(p.getByRole('button',{name:/^(开始|开局|开玩|发牌|开赛|进入游戏|出发|开一局|开饭|开桌|马上开始|开跑|一起出发|出发！)/}))
 await wait(930)
 const info=async()=>save('.tmp/'+id+'.txt',before+'\n---\n'+await txt(p)+'\n'+await p.locator('button:visible:enabled').evaluateAll(a=>a.map(e=>[e.dataset.testid||e.className,e.innerText].join(':')).join('|')))
 await info()
 console.log(id,started,(await txt(p)).slice(-80).replaceAll('\n',' '))
 if(!started&&!process.env.FORCE)throw Error('未找到开始按钮')
 await wait(id==="az"?4400:800);for(let i=0;i<5;i++){let ok=await Promise.all(pages.map(q=>q.evaluate(()=>{const el=[...document.querySelectorAll('button')].find(x=>x.offsetWidth&&/^(跳过|下一条|开始玩|我知道了|知道了|明白了|跳过教学|跳过引导|我知道啦|懂了)$/.test(x.innerText.trim()));el?.click();return !!el})));if(!ok.some(Boolean))break;await wait(250)}
 const key='keyframes/'+id+'.jpg',shot=()=>p.screenshot({path:D+key,quality:96,timeout:4500})
 let mark=0,done=false
 if(movie){
 const dir=D+'.tmp/'+id+'-seq/'
 f.mkdirSync(dir,{recursive:true})
 const start=Date.now(),elapsed=()=>Date.now()-start
 let stop=false,frames=[]
 const rolling=(async()=>{while(!stop&&elapsed()<28000){let time=elapsed();await p.screenshot({path:dir+frames.length+'.jpg',quality:92,timeout:4000});frames.push(time)}})()
 await wait(500)
 if(id==='hg'){
 while(elapsed()<23000){
 if(await p.evaluate(()=>{let c={};for(let el of document.querySelectorAll('.hg-pile .hg-card:last-child img'))c[el.src]=(c[el.src]||0)+1;return document.querySelector('.hg-table:not([data-locked])')?.dataset.board>=4&&Object.values(c).includes(5)})){
 await wait(170);mark=elapsed();await p.getByTestId('hg-ring').tap({force:true,timeout:1800});break}
 await wait(50)}
 }else{
 for(let i=0;i<6;i++){
 for(let q of pages)if(await hit(q.locator(({dy:'[data-testid^="dy-deck-"]',lv:'button.lv-main:enabled',tc:'[data-testid^="tc-col-"],[data-testid="tc-take"]',az:'.az-main .az-btn.main:enabled,.az-row.can:enabled,.az-pick:enabled',sp:'.sp-main button:not(:disabled)',gm:'.gm-market button'})[id]||'.none').filter({visible:true}).first()))break
 await wait(320)
 }
 }
 await wait(1450);stop=true;await rolling
 console.log(id,frames.length,mark)
 save('.tmp/'+id+'-times.json',JSON.stringify(frames))
 g.highlight=mark/1000
 g.sequence='.tmp/'+id+'-seq/'
 if(mark){f.copyFileSync(dir+frames.findLastIndex(x=>x<=mark)+'.jpg',D+key);done=true}
 await info()
 }
 if(!done){await info();await shot()}
 g.keyframe=key;register(g,'已取候选帧 '+key+(movie?' 及实录序列':''))
 }finally{t.sockets.forEach(s=>s.disconnect());for(let q of pages)await q?.context().close().catch(()=>{})}
}
;(async()=>{let b=await chromium.launch()
for(let id of process.argv.slice(2)){let g=games.find(g=>g.id===id);try{await go(g,b)}catch(e){console.log(id,e.message.slice(0,130));register(g,'待补 '+e.message.split('\n')[0])}}
await b.close();process.exit()})()
