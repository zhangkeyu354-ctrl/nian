import fs from 'node:fs'
import path from 'node:path'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {createRequire} from 'node:module'
const {io}=createRequire(import.meta.url)('socket.io-client')
import assert from 'node:assert/strict'
const root=path.resolve(import.meta.dirname,'..'),tmp=path.join(root,'.tmp')
process.chdir(path.dirname(root))
Object.assign(process.env,{TEMP:tmp,TMP:tmp,PLAYWRIGHT_BROWSERS_PATH:'E:/DevCache/ms-playwright'})
const {chromium}=await import('playwright')
const ff='E:/CodexSkillHub/tools/win32/ffmpeg.exe'
const read=f=>JSON.parse(fs.readFileSync(path.join(tmp,f),'utf8'))
const wait=n=>new Promise(r=>setTimeout(r,n))
const base='http://127.0.0.1:3388'
async function record(browser,{landscape=false,frames=180,prepare,beforeFrame,output}){
 const [width,height]=landscape?[844,390]:[390,844]
 const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:3,isMobile:false,hasTouch:true,serviceWorkers:'block'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort())
 await prepare(page)
 await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})))})
 const c=await page.context().newCDPSession(page)
 await c.send('Emulation.setDeviceMetricsOverride',{width,height,mobile:true,deviceScaleFactor:3})
 await page.evaluate(freeze)
 const encoder=spawn(ff,['-loglevel','error','-y','-f','image2pipe','-framerate','60','-c:v','png','-i','pipe:0','-an','-c:v','libx264','-threads','3','-preset','veryfast','-crf','14','-pix_fmt','yuv420p','-movflags','+faststart',output],{stdio:['pipe','inherit','inherit'],windowsHide:true})
 const done=once(encoder,'close')
 let last,duplicates=[],events=[],started=Date.now()
 try{
 for(let i=0;i<frames;i++){
  await page.evaluate(t=>window.tick(t),i*1000/60)
  await beforeFrame(page,i)
  const state=await page.evaluate(()=>{syncAnimations();return document.body.innerText.replaceAll('\n',' ')})
  if(state!==events.at(-1)?.state){events.push({i,state});console.log(i,state.slice(-120))}
  let buf=Buffer.from((await c.send('Page.captureScreenshot',{format:'png',optimizeForSpeed:true,clip:{x:0,y:0,width,height,scale:1}})).data,'base64')
  if(!i)console.log('PNG',buf.readUInt32BE(16),buf.readUInt32BE(20),await page.evaluate(()=>[innerWidth,innerHeight,devicePixelRatio]))
  assert.equal(buf.readUInt32BE(16),width*3);assert.equal(buf.readUInt32BE(20),height*3)
  if(last?.equals(buf))duplicates.push(i)
  last=buf
  if(!encoder.stdin.write(buf))await once(encoder.stdin,'drain')
  if(i%30===0)console.log(i,Date.now()-started)
  if(i===0)console.log(errors);assert.deepEqual(errors,[])
 }
 }finally{encoder.stdin.end();assert.equal((await done)[0],0);await page.context().close()}
 return {width:width*3,height:height*3,fps:60,frames,duplicates,events,elapsedMs:Date.now()-started}
}
// Freeze after assets and sockets are ready. Use the same fractional
// millisecond timestamp for JS callbacks and the document's animations.
function freeze(){
 const epoch=Date.now(), origin=performance.now(), NativeDate=Date
 let t=0,id=1e8
 const timers=new Map(), frames=new Map(), animations=new Map()
 window.Date=new Proxy(NativeDate,{
  construct:(target,args,ctor)=>Reflect.construct(target,args.length?args:[epoch+Math.floor(t)],ctor),
  apply:()=>new NativeDate(epoch+Math.floor(t)).toString(),
  get:(target,key)=>key==='now'?()=>epoch+Math.floor(t):target[key]
 })
 performance.now=()=>origin+t
 for(const kind of ['Timeout','Interval']){
  const clear=window['clear'+kind].bind(window)
  window['clear'+kind]=n=>{if(!timers.delete(n))clear(n)}
  window['set'+kind]=(fn,delay,...args)=>{
   let ms=Math.max(1,Number(delay)||0)
   timers.set(++id,{at:t+ms,fn,args,repeat:kind==='Interval'?ms:0})
   return id
  }
 }
 const cancel=window.cancelAnimationFrame.bind(window)
 window.requestAnimationFrame=fn=>(frames.set(++id,fn),id)
 window.cancelAnimationFrame=n=>{if(!frames.delete(n))cancel(n)}
 function track(a,base=0){
  if(animations.has(a)||a.playState==='idle'||a.playState==='finished'||a.playState==='paused')return
  a.pause()
  animations.set(a,{start:t,base})
  a.currentTime=base
 }
 const animate=Element.prototype.animate
 Element.prototype.animate=function(...args){let a=animate.apply(this,args);track(a);return a}
 for(const a of document.getAnimations())track(a,a.currentTime||0)
 window.syncAnimations=()=>{
  for(const a of document.getAnimations())track(a)
  for(const [a,m] of animations){
   if(a.playState==='idle'){animations.delete(a);continue}
   const pos=m.base+(t-m.start)*a.playbackRate
   a.currentTime=pos
   if(pos>=a.effect.getComputedTiming().endTime){a.finish();animations.delete(a)}
  }
 }
 window.tick=async target=>{
  while(true){
   let next
   for(const entry of timers)if(entry[1].at<=target&&(!next||entry[1].at<next[1].at))next=entry
   if(!next)break
   let [key,x]=next;t=x.at
   if(x.repeat)x.at+=x.repeat;else timers.delete(key)
   x.fn(...x.args);await Promise.resolve()
   syncAnimations()
  }
  t=target;syncAnimations()
  for(const key of [...frames.keys()]){
   let fn=frames.get(key);frames.delete(key);fn?.(origin+t)
   await Promise.resolve()
  }
  syncAnimations()
 }
}
async function dy(){
 const {code,seat,m}=read('scenes.json').dy
 const file=read('data/dy-rooms/'+code+'.json')
 const dyEngine=await import('../../packages/collect/src/engine.ts')
 const {kindOf,CROC,BASE_OPTS}=await import('../../packages/collect/src/data.ts')
 const {choose}=await import('../../packages/collect/src/bot.ts')
 let seed=7231
 const rnd=n=>{seed=seed*16807%2147483647;return Math.floor(seed/2147483647*n)}
 find:for(let j=0;j<80;j++){
  let s=dyEngine.setup(4,BASE_OPTS,rnd)
  for(let i=0;i<350&&s.step!=='over';i++){
   if(s.step==='round'){dyEngine.nextRound(s,rnd);continue}
   if(s.step==='power'&&kindOf(s.played)===CROC&&s.rows.every(r=>r.length>=3)&&Math.max(...s.rows.map(r=>r.length))>=6){
    if(s.active===seat&&s.rows[(seat+1)%4][1]===m.card){file.state=s;break find}
    break
   }
   dyEngine.apply(s,s.active,choose(dyEngine.viewFor(s),s.active,rnd))
  }
 }
 assert.equal(file.state.step,'power')
 console.log(code,file.state.step,file.players.map(p=>p.name))
 const data=fs.mkdtempSync(tmp+'/dy-local-')
 fs.mkdirSync(data+'/dy-rooms')
 file.updatedAt=Date.now()
 fs.writeFileSync(data+'/dy-rooms/'+code+'.json',JSON.stringify(file))
 const web=tmp+'/dyweb'
 assert(fs.existsSync(web+'/index.html'))
 const server=spawn(process.execPath,['--experimental-transform-types',root+'/scripts/start.mjs'],{windowsHide:true,stdio:['ignore','ignore','inherit'],env:{...process.env,HOST:'127.0.0.1',PORT:'3388',DBD_DATA_DIR:data+'/rooms',DBD_WEB_DIR:web,DY_DATA_DIR:data+'/dy-rooms'}})
 const sockets=[]
 let browser
 try{
 for(let i=0;i<300;i++){
  assert.equal(server.exitCode,null)
  if(await fetch(base+'/api/health').then(r=>r.ok).catch(()=>false))break
  await wait(250)
 }
 assert.equal(server.exitCode,null)
 await wait(2400)
 browser=await chromium.launch()
 const auth={code,token:file.players[seat].token}
 const result=await record(browser,{output:tmp+'/dy-new.mp4',
 async prepare(p){
  for(const player of file.players){
   let s=io(base,{transports:['websocket'],reconnection:false})
   s.on('connect_error',e=>console.log(e.message,e.description?.message));sockets.push(s)
   if(!s.connected)await once(s,'connect',{signal:AbortSignal.timeout(15000)})
   let j=await s.timeout(15000).emitWithAck('dy:join',{code,token:player.token})
   assert(j.ok,j.error)
  }
  await p.addInitScript(({code,token})=>{localStorage.setItem('dy-seat-'+code,token);localStorage.setItem('dy:'+code,token)},auth)
  await p.route(base+'/**',async route=>{
   const name=decodeURIComponent(new URL(route.request().url()).pathname)
   const pub=path.resolve('apps/web/public'),f=path.resolve(pub,'.'+name)
   if(f.startsWith(pub+path.sep)&&fs.statSync(f,{throwIfNoEntry:false})?.isFile())return route.fulfill({path:f})
   return route.fallback()
  })
  await p.goto(base+'/?game=dy&room='+code)
  await wait(1800)
  console.log(await p.innerText('body'))
  await p.getByTestId('dy-card-'+m.card).waitFor({timeout:5000})
 },
 async beforeFrame(p,i){
  if(i===38)await p.getByTestId('dy-card-'+m.card).evaluate(e=>e.click())
  if(i===90){
   const a=await sockets[seat].timeout(4000).emitWithAck('dy:act',{...auth,action:m,command:m,seq:(file.seq?.[file.players[seat].id]||0)+1,version:file.version})
   assert(a.ok,a.error)
   await wait(120)
  }
  assert(sockets.every(s=>s.connected))
 }
 })
 console.log(result)
 fs.writeFileSync(tmp+'/dy-new.json',JSON.stringify(result,null,2))
 }finally{sockets.forEach(s=>s.disconnect());await browser?.close();server.kill()}
}
import {registerHooks} from 'node:module'
registerHooks({resolve(s,c,next){try{return next(s,c)}catch(e){if(!s.startsWith('.'))throw e;return next(s.endsWith('.js')?s.slice(0,-3)+'.ts':s+'.ts',c)}}})
await dy()

