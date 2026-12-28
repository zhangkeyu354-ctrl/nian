import { chromium } from 'playwright'
import {assertUiShot} from './screenshot-check.ts'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const out='docs/deep-sea/打磨联机/'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch()
const errors:string[]=[]
const sizes=[[390,844],[360,640],[667,375],[1366,768]]
const pause=(ms:number)=>new Promise(r=>setTimeout(r,ms))
const url=process.env.DS_URL??'http://127.0.0.1:3199/deep-sea.html'
async function capture(p:import('playwright').Page,scene:string,extra=false){
 for(const [width,height] of extra?[...sizes,[1920,1080],[844,390]]:sizes){
  await p.setViewportSize({width,height});await pause(540)
  const dims=await p.evaluate(()=>({
    widths:[...document.querySelectorAll('.card:disabled')].map(e=>Math.round(e.getBoundingClientRect().width)),
    actions:[...document.querySelectorAll('#bar button')].map(e=>[e.offsetWidth,e.offsetHeight])
  }))
  if(scene==='draft'||scene==='wait'){
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width)
    assert.equal(await p.locator('.draft button.task:enabled').count(),scene==='draft'?4:0)
  }
  if(scene==='mid'||scene==='late'){
    console.log(scene,width,dims.widths)
    assert(dims.widths.every(w=>w>=56))
    assert(dims.actions.every(([w,h])=>w>=40&&h>=40))
  }
  await assertUiShot(p,out+'4-'+width+'-'+scene+'.png')
 }
}
async function room(n:number,practice:boolean){
 const pages=await Promise.all(Array.from({length:n},()=>browser.newPage({viewport:{width:390,height:844}})))
 for(const p of pages){p.setDefaultTimeout(20000);p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})}
 const h=pages[0]
 await h.goto(url)
 if(n===4)await capture(h,'cover',true)
 if(n===5){
  await assertUiShot(h,out+'cover.png')
  await h.getByText('玩法与声音').click()
  await assertUiShot(h,out+'rules.png')
  await h.locator('#mute').click();await h.locator('#mute').click()
  await h.getByText('回到牌桌').click()
 }
 await h.getByText(n+' 人',{exact:true}).click()
 await h.getByText('练习',{exact:true}).click()
 await h.getByText(practice?'多项任务':'一项任务',{exact:true}).click()
 await h.waitForURL(/room=/)
 if(n===5)await assertUiShot(h,out+'waiting.png')
 for(const p of pages.slice(1)){
  await p.goto(h.url())
  await p.getByText('入座',{exact:true}).click()
 }
 await Promise.all(pages.map(p=>p.locator('#bar').waitFor()))
 return pages
}
async function compare(page:import('playwright').Page,n:number){
 const ref=await browser.newPage()
 await ref.goto((process.env.DS_SAMPLE??'file:///E:/DBD-BoardGame-Web/docs/deep-sea/样张/牌桌样张.html')+'?n='+n+'&at=0')
 for(const [width,height] of sizes){
  for(const [p,side] of [[page,'table'],[ref,'sample']] as const){
    await p.setViewportSize({width,height});await p.waitForTimeout(670)
    await assertUiShot(p,out+n+'-'+width+'-'+side+'.png')
  }
 }
 await ref.close()
}
async function play(n:number,practice:boolean){
 const pages=await room(n,practice)
 const h=pages[0]
 const current=async()=>h.evaluate(()=>({phase:g.phase,turn:(g.turn+g.seat)%g.n,v:version,count:g.done.length}))
 const sync=async(v:number)=>Promise.all(pages.map(p=>p.waitForFunction(v=>version>v,v,{timeout:20000})))
 const state=await current()
 let captain=pages[state.turn]
 if(practice){
   if(n===4){await capture(captain,'draft');await capture(pages[(state.turn+1)%4],'wait')}else await assertUiShot(captain,out+'draft.png')
   for(let i=0;i<n;i++){
     const t=await current(),p=pages[t.turn]
     await p.locator('[data-objective]').first().click()
     await p.getByText('接任务',{exact:true}).click()
     await sync(t.v)
   }
 }else{
   if(n===3){await captain.getByText('跳过',{exact:true}).click();await sync(state.v)}
   const next=await current()
   await pages[next.turn].getByText('接任务',{exact:true}).click();await sync(next.v)
 }
 if(n===5){
   const before=await current()
   await h.getByText('求救',{exact:true}).click()
   await h.getByText('传给左邻',{exact:true}).click()
   await sync(before.v)
   await assertUiShot(pages[1],out+'vote.png')
   for(const p of pages.slice(1)){
     const t=await current()
     await p.getByText('同意',{exact:true}).click();await sync(t.v)
   }
   const sent=[]
   for(const p of pages){
     const t=await current()
     const c=p.locator('.card:not(.off)').first()
     sent.push((await c.getAttribute('id'))!.slice(2))
     await c.click({position:{x:10,y:18}})
     if(p===h)await assertUiShot(h,out+'exchange.png')
     await p.getByRole('button',{name:/确认传给/}).click()
     await sync(t.v)
   }
   for(const [i,p] of pages.entries())assert((await p.evaluate(()=>g.hand)).includes(sent[(i+n-1)%n]))
 }
 const hands=await Promise.all(pages.map(p=>p.evaluate(()=>g.hand)))
 assert.equal(new Set(hands.flat()).size,40)
 assert.equal(hands.flat().length,40)
 await h.reload();await h.locator('#say').waitFor()
 assert.deepEqual(await h.evaluate(()=>g.hand),hands[0])
 if(n===3)await compare(h,3)
 for(const p of pages.slice(1,4)){
  const before=await current()
  const sign=p.getByRole('button',{name:'发声纳'})
  if(await sign.count()){
   await sign.click()
   await p.locator('.card.sel').first().click({position:{x:10,y:18}})
   await sync(before.v)
  }
 }
 let count=0
 while(count<41){
  assert.deepEqual(errors,[])
  let a=await current()
  if(['lost','won'].includes(a.phase))break
  if(a.phase==='take'){await sync(a.v);continue}
  const p=pages[a.turn]
  if(n===4&&(count===3||count===23))await capture(pages[(a.turn+1)%4],count===3?'mid':'late')
  if(n===5&&count===4)await compare(p,5)
  if(n===5&&[0,15,25].includes(count)){
   await p.setViewportSize({width:1366,height:768});await pause(990);
   await assertUiShot(p,out+'lead-'+count+'.png')
   await p.setViewportSize({width:390,height:844});await pause(420)
  }
  const cards=p.locator('button.card:enabled:not(.off)')
  const wanted=await cards.evaluateAll(els=>els.map(e=>e.id))
  const order=n===5?wanted.findIndex(x=>!x.includes('s')&&!x.endsWith('1')):wanted.indexOf('c-s4')
  const index=order>=0?order:0
  await cards.nth(index).click({position:{x:10,y:20}})
  await p.getByRole('button',{name:/^打出/}).click()
  await sync(a.v)
  count++
 }
 const result=await current()
 console.log({n,practice,count,result})
 assert(['lost','won'].includes(result.phase))
 for(const p of pages)await p.locator('#end').waitFor()
 await pause(2950);await assertUiShot(h,out+n+'-end.png')
 if(n!==4)await assertUiShot(h,out+result.phase+'.png')
 if(n===4)await capture(h,'end',true)
 const detail=h.locator('#end .resultrow').first()
 await detail.click()
 assert.equal(await detail.getAttribute('aria-expanded'),'true')
 await detail.click()
 await h.locator('#end button.btn').click()
 await sync(result.v)
 assert.equal((await current()).count,0)
 if(n===5&&result.phase==='lost')assert(await h.evaluate(()=>g.rescue&&g.attempt===2))
 await Promise.all(pages.map(p=>p.close()))
}
try{
 if(!process.env.DS_N||process.env.DS_N==="5")await play(5,true)
 if(!process.env.DS_N||process.env.DS_N==="3")await play(3,false)
 if(!process.env.DS_N||process.env.DS_N==="4")await play(4,true)
 assert.deepEqual(errors,[])
}finally{await browser.close()}
