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
const sampleScale=Number(process.env.SAMPLE_SCALE||3)
async function record(browser,{landscape=false,frames=180,clock=i=>i*1000/60,lens,prepare,beforeFrame,output}){
 const [width,height]=landscape?[844,390]:[390,844]
 const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:sampleScale,isMobile:true,hasTouch:true,serviceWorkers:'block'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort())
 await prepare(page)
 await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})))})
 const c=await page.context().newCDPSession(page)
 await c.send('Emulation.setDeviceMetricsOverride',{width,height,mobile:true,deviceScaleFactor:sampleScale})
 await page.evaluate(freeze)
 const encoder=spawn(ff,['-loglevel','error','-y','-f','image2pipe','-framerate','60','-c:v',sampleScale>3?'mjpeg':'png','-i','pipe:0','-an','-c:v','libx264','-threads','3','-preset','veryfast','-crf','14','-pix_fmt','yuv420p','-movflags','+faststart',output],{stdio:['pipe','inherit','inherit'],windowsHide:true})
 const done=once(encoder,'close')
 const guard=lens?spawn(process.env.PY_CAPTURE||'python',['-u',root+'/scripts/hm-guard.py'],{stdio:['pipe','pipe','inherit'],windowsHide:true}):null
 let density=sampleScale
 let last,duplicates=[],events=[],started=Date.now()
 try{
 for(let i=0;i<frames;i++){
  await page.evaluate(t=>window.tick(t),clock(i))
  await beforeFrame(page,i)
  const state=await page.evaluate(()=>{syncAnimations();return document.body.innerText.replaceAll('\n',' ')})
  if(state!==events.at(-1)?.state){events.push({i,state});}
  const region=lens?.(i)
  if(region&&density!==region.d){
   density=region.d
   await c.send('Emulation.setDeviceMetricsOverride',{width,height,mobile:true,deviceScaleFactor:density})
  }
  const clip=region?{x:region.x,y:region.y,width:region.width,height:region.height,scale:1}:{x:0,y:0,width,height,scale:1}
  let buf
  for(let attempt=0;attempt<20;attempt++){
  buf=Buffer.from((await c.send('Page.captureScreenshot',{...(sampleScale>3?{format:'jpeg',quality:100}:{format:'png',optimizeForSpeed:true}),clip})).data,'base64')
  if(!guard||i<239)break
  const head=Buffer.alloc(8);head.writeUInt32LE(i);head.writeUInt32LE(buf.length,4)
  const answer=once(guard.stdout,'data')
  guard.stdin.write(head);guard.stdin.write(buf)
  if(String((await answer)[0]).trim()==='ok')break
  console.log('tile retry',i,attempt)
  assert(attempt<19,'incomplete browser paint')
  await wait(60)
  }
  const sof=sampleScale>3?buf.indexOf(Buffer.from([255,192])):-1
  const w=sof>=0?buf.readUInt16BE(sof+7):buf.readUInt32BE(16),h=sof>=0?buf.readUInt16BE(sof+5):buf.readUInt32BE(20)
  if(!i)console.log('frame',w,h,await page.evaluate(()=>[innerWidth,innerHeight,devicePixelRatio]))
  assert.equal(w,width*sampleScale);assert.equal(h,(lens?3360:height*sampleScale))
  if(last?.equals(buf))duplicates.push(i)
  last=buf
  if(!encoder.stdin.write(buf))await once(encoder.stdin,'drain')

  assert.deepEqual(errors,[])
 }
 }finally{guard?.stdin.end();encoder.stdin.end();const [exit]=await done;if(last)assert.equal(exit,0)}
 return {width:width*sampleScale,height:(lens?3360:height*sampleScale),fps:60,frames,duplicates,events,elapsedMs:Date.now()-started}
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
   if(window.sheetClock!==undefined&&["hm-up","hm-fade"].includes(a.animationName))continue
   const elapsed=t-m.start
   const adjusted=window.takeTiming?.(a,elapsed)??elapsed
   const pos=m.base+adjusted*a.playbackRate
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



﻿
// Track only calls made on an actual game canvas, without changing the drawing.
function probe(){
 window.drawStats={calls:0,clocks:[],types:{}}
 for(let C of [CanvasRenderingContext2D,WebGLRenderingContext,WebGL2RenderingContext]){
  for(const key of ['drawElements','drawArrays','drawElementsInstanced','drawImage','clearRect','fillRect']){
   const orig=C.prototype[key];if(!orig)continue
   C.prototype[key]=function(...args){
    if(window.tick&&this.canvas?.isConnected){
     const d=window.drawStats;d.calls++;d.types[C.name]=true
     const t=performance.now();if(d.clocks.at(-1)!==t)d.clocks.push(t)
    }
    return orig.apply(this,args)
   }
  }
 }
}
const json=f=>JSON.parse(fs.readFileSync(f,'utf8'))
const save=(f,v)=>fs.writeFileSync(f,JSON.stringify(v,null,2)+'\n')
const captureDir=tmp+'/takes'
fs.mkdirSync(captureDir,{recursive:true})
const take=createRequire(import.meta.url)('./take-b.cjs')
async function join(url,sockets){
 const s=io(url,{transports:['websocket'],reconnection:true,reconnectionAttempts:3})
 sockets.push(s)
 await once(s,'connect',{signal:AbortSignal.timeout(45000)})
 return s
}
async function emit(s,event,req){
 const a=await s.timeout(8000).emitWithAck(event,req)
 if(a?.ok===false)throw Error(event+' '+JSON.stringify(a.error))
 return a
}
async function batch(ids){
 for(const k of ids){
 const cfg=(await import('./shots/'+k+'.mjs')).default
 const data=fs.mkdtempSync(tmp+'/b-'+k+'-'),sockets=[]
 const ctx={k,base,root,tmp,read,wait,fs,join,emit,sockets,take,assert,data}
 let browser,server
 try{
 if(cfg.scene)await cfg.scene(ctx)
 else if(!cfg.live){
 const source=cfg.source||'mid',spec=read(({hero:'heroes',stage:'scenes',mid:'mid'})[source]+'.json')[k]||cfg.spec
 const {code,dir=k+'-rooms',seat=0}=spec
 assert(k!=='rt')
 const f=read(source+'/'+dir+'/'+code+'.json')
 delete f.party;delete f.partyManaged;delete f.partyHostId
 f.updatedAt=Date.now()
 if(f.deadline)f.deadline=Date.now()+240000
 if(f.deadlineHold)f.deadlineHold.until=Date.now()+240000
 Object.assign(ctx,{code,seat,dir,spec,f})
 await cfg.init?.(ctx)
 fs.mkdirSync(data+'/'+dir,{recursive:true})
 save(data+'/'+dir+'/'+code+'.json',f)
 }
 server=spawn(process.execPath,[...(k==='hm'?['--require',root+'/scripts/hm-clock.cjs']:[]),'--experimental-transform-types',root+'/scripts/start.mjs'],{windowsHide:true,stdio:['ignore','ignore','pipe'],env:{...process.env,HOST:'127.0.0.1',PORT:'3388',DBD_DATA_DIR:data+'/rooms',DBD_WEB_DIR:tmp+'/dyweb'}})
 server.stderr.on('data',x=>fs.appendFileSync(data+'/server.log',x))
 for(let i=0;i<240;i++){
  assert.equal(server.exitCode,null)
  if(await fetch(base+'/api/health').then(r=>r.ok).catch(()=>false))break
  await wait(250)
 }
 await wait(5000);assert.equal(server.exitCode,null)
 browser=await chromium.launch({args:['--force-device-scale-factor='+sampleScale,'--enable-unsafe-swiftshader',...(k==='hm'?['--disable-gpu','--disable-gpu-compositing','--disable-partial-raster','--run-all-compositor-stages-before-draw','--force-gpu-mem-available-mb=4096']:[])]})
 const prefix=captureDir+'/'+(cfg.basename||k)
 const result=await record(browser,{clock:cfg.clock,lens:cfg.lens?(i=>cfg.lens(ctx,i)):null,frames:cfg.frames||120,landscape:cfg.landscape,output:prefix+'.mp4',
 async prepare(p){
  ctx.p=p;p.setDefaultTimeout(5000)
  if(cfg.probe)await p.addInitScript(probe)
  await p.route(base+'/**',async route=>{
   const name=decodeURIComponent(new URL(route.request().url()).pathname)
   const pub=path.resolve('apps/web/public'),f=path.resolve(pub,'.'+name)
   if(f.startsWith(pub+path.sep)&&fs.statSync(f,{throwIfNoEntry:false})?.isFile())return route.fulfill({path:f})
   return route.fallback()
  })
  if(cfg.live)await cfg.live(ctx)
  else{
   const {f,code,seat,spec}=ctx
   const ps=f.players||f.seats||[]
   const token=ps[seat]?.token||f.keys?.[seat]||f.tokens?.[seat]
   Object.assign(ctx,{ps,token})
   if(cfg.connect)await cfg.connect(ctx)
   else for(const [i,v] of ps.entries()){
    const s=await join(base,sockets)
    let a=await emit(s,(cfg.channel||k)+':join',{code,token:spec.tokens?.[i]||v.token,name:v.name})
    if(a.replaced)throw Error('seat unavailable '+i)
   }
   await p.addInitScript(({k,code,token})=>{for(let key of ['xb-token:'+code,'di-token-'+code,'dp-token-'+code,'crime-scene:'+code,'clever.seat.'+code,k+'-seat-'+code,k+':'+code,k+'-'+code,k+':'+code.toLowerCase(),k+'-token-'+code])localStorage.setItem(key,token);localStorage.setItem('zl:nickname','小橙');localStorage.setItem('az:intro:base','1')},{k,code,token:spec.tokens?.[seat]||token})
   await p.goto(base+(cfg.link?.(ctx)||'/?game='+k+'&room='+code),{timeout:20000})
  }
  await wait(cfg.delay??1200)
  for(let i=0;i<5;i++){
   let ok=await p.evaluate(()=>{let e=[...document.querySelectorAll('button')].find(x=>x.offsetWidth&&/^(跳过|下一条|开始玩|我知道了|知道了|明白了|跳过教学|跳过引导|我知道啦|懂了|不再提示|跳过教程)$/.test(x.innerText.trim()));e?.click();return !!e})
   if(!ok)break;await wait(200)
  }
  await cfg.prepare?.(ctx)
  console.log(k,(await p.innerText('body')).replaceAll('\n',' ').slice(-95))
 },
 async beforeFrame(p,i){
  await cfg.frame?.(ctx,i)
  assert(sockets.every(s=>s.connected),'seat disconnected')
  if(cfg.probe&&i===1){
   const stat=()=>p.evaluate(()=>[performance.now(),drawStats.calls])
   ctx.paused=await stat();await wait(120);assert.deepEqual(ctx.paused,await stat())
  }
  if(cfg.probe&&i===(cfg.frames||120)-1)ctx.stats=await p.evaluate(()=>drawStats)
 }})
 if(ctx.track){result.track=ctx.track;result.shot=ctx.shot;result.ms=ctx.track.map((_,i)=>cfg.clock(i))}
 if(ctx.stats)result.drawStats=ctx.stats
 result.id=k;result.sourceDuplicateRatio=result.duplicates.length/(result.frames-1)
 save(prefix+'.json',result)
 console.log(k,result.duplicates.length,result.events.at(-1)?.state.slice(-85),ctx.stats?.types,ctx.stats?.clocks.length)
 if(!cfg.sample)await finalize(k,result,cfg,prefix)
 }catch(e){
 console.log(k,e.stack.slice(0,400))
 fs.writeFileSync(captureDir+'/'+k+'.err',e.stack)
 if(ctx.p&&!ctx.p.isClosed())await ctx.p.screenshot({path:captureDir+'/'+k+'-error.jpg',timeout:5000}).catch(()=>{})
 }finally{
 sockets.forEach(s=>s.disconnect());await browser?.close()
 if(server&&server.exitCode===null){server.kill();await once(server,'exit').catch(()=>{})}
 }
 }
}
async function finalize(k,result,cfg,prefix){
 const list=json(root+'/games.json'),g=list.find(x=>x.id===k)
 const fail=result.events.find(x=>/离线|时间到|电脑代走|加载中|断开连接/.test(x.state))
 const t=cfg.key??Math.floor(result.frames*.55)
 const ok=!fail&&result.sourceDuplicateRatio<.9
 if(ok){
 const frame='keyframes/'+k+'-b.jpg'
 await new Promise((resolve,reject)=>spawn(ff,['-v','error','-y','-ss',String(t/60),'-i',prefix+'.mp4','-frames:v','1','-q:v','1',root+'/'+frame],{windowsHide:true}).on('close',code=>code?reject(Error('keyframe')):resolve()))
 for(let ext of ['mp4','json'])fs.copyFileSync(prefix+'.'+ext,root+'/raw/'+k+'.'+ext)
 Object.assign(g,{previous:g.previous||g.keyframe,keyframe:frame,video:'raw/'+k+'.mp4',timestamps:'raw/'+k+'.json',resolution:result.width+'×'+result.height,highlight:t/60,frame:t,fps:60,status:'待看图',moment:result.events.at(-1).state.slice(-54)})
 }else{g.status='待换';g.moment=fail?.state.slice(-64)||'画面静止过长'}
 save(root+'/games.json',list)
 fs.appendFileSync(root+'/交接.md','\n- B '+k+' '+g.status+' '+g.moment)
}


if(process.argv.length>2)await batch(process.argv.slice(2));else await dy()
