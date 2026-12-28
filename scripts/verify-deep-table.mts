import { chromium } from 'playwright'
import {assertUiShot} from './screenshot-check.ts'
import {mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const out='docs/deep-sea/首版联机/'
mkdirSync(out,{recursive:true})
const browser=await chromium.launch()
const errors:string[]=[]
const sizes=[[390,844],[360,640],[667,375],[1366,768]]
const pause=(ms:number)=>new Promise(r=>setTimeout(r,ms))
const url='http://127.0.0.1:3198/deep-sea.html'
async function room(n:number,practice:boolean){
 const pages=await Promise.all(Array.from({length:n},()=>browser.newPage({viewport:{width:390,height:844}})))
 for(const p of pages){p.setDefaultTimeout(5500);p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})}
 const h=pages[0]
 await h.goto(url)
 await h.getByText(n+' 人',{exact:true}).click()
 await h.getByText(practice?'多任务联调':'单任务练习',{exact:true}).click()
 await h.waitForURL(/room=/)
 for(const p of pages.slice(1)){
  await p.goto(h.url())
  await p.getByText('入座',{exact:true}).click()
 }
 await Promise.all(pages.map(p=>p.locator('#say').waitFor()))
 return pages
}
async function compare(page:import('playwright').Page,n:number){
 const ref=await browser.newPage()
 await ref.goto((process.env.DS_SAMPLE??'file:///E:/DBD-BoardGame-Web/docs/deep-sea/样张/牌桌样张.html')+'?n='+n+'&at=0')
 for(const [width,height] of sizes){
  for(const [p,side] of [[page,'table'],[ref,'sample']] as const){
    await p.setViewportSize({width,height});await p.waitForTimeout(580)
    await assertUiShot(p,out+n+'-'+width+'-'+side+'.png')
  }
 }
 await ref.close()
}
async function play(n:number,practice:boolean){
 const pages=await room(n,practice)
 const h=pages[0]
 const current=async()=>h.evaluate(()=>({phase:g.phase,turn:(g.turn+g.seat)%g.n,v:version,count:g.done.length}))
 const sync=async(v:number)=>Promise.all(pages.map(p=>p.waitForFunction(v=>version>v,v)))
 const state=await current()
 let captain=pages[state.turn]
 if(!practice){
   if(n===3){await captain.getByText('跳过',{exact:true}).click();await sync(state.v)}
   const next=await current()
   await pages[next.turn].getByText('接任务',{exact:true}).click();await sync(next.v)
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
  if(n===5&&count===4)await compare(p,5)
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
 await assertUiShot(h,out+n+'-end.png')
 await h.locator('#end button').click()
 await sync(result.v)
 assert.equal((await current()).count,0)
 await Promise.all(pages.map(p=>p.close()))
}
try{
 await play(5,true)
 await play(3,false)
 await play(4,false)
 assert.deepEqual(errors,[])
}finally{await browser.close()}
