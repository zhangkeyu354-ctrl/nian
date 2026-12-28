import {chromium} from 'playwright'
import {assertUiShot} from './screenshot-check.ts'
const b=await chromium.launch()
try{
 const pages=await Promise.all([0,1].map(()=>b.newPage({viewport:{width:360,height:640}})))
 for(const p of pages){p.on('pageerror',e=>console.log(e.message));p.setDefaultTimeout(6000)}
 const h=pages[0],click=(p,t)=>p.getByText(t,{exact:true}).click()
 await h.goto(process.env.DS_URL??'http://127.0.0.1:3202/deep-sea.html')
 await click(h,'2 人');await click(h,'练习');await click(h,'多项任务')
 await h.waitForURL(/room=/)
 for(const p of pages.slice(1)){await p.goto(h.url());await click(p,'入座')}
 await h.locator('#bar').waitFor()
 const shot=async(p,s)=>{await p.waitForTimeout(700);await assertUiShot(p,'docs/deep-sea/打磨联机/duo-'+s+'.png')}
 for(let i=0;i<58;i++){
  const [phase,t,v,cap]=await h.evaluate(()=>[g.phase,(seat+g.turn)%3,version,(seat+g.cap)%3])
  const p=pages[t===2?cap:t]
  if(i===0)await shot(p,'draft')
  if(phase==='draft'){
   await p.locator('[data-objective="'+[85,49,50][i]+'"]').click()
   await click(p,'接任务')
  }else if(phase==='play'){
   if(t===2){
    await p.locator('#partner[open]').waitFor()
    await p.locator('#partner .rack button:enabled').first().click()
    if(i<7)await shot(p,'choice')
    await p.locator('#partner .btn').last().click()
   }else{
   const cards=p.locator('button.card:enabled:not(.off)')
   const sub=p.locator('#c-s4:enabled:not(.off)')
   await ((await sub.count())?sub:cards.first()).click({position:{x:10,y:18}})
   await p.getByRole('button',{name:/^打出/}).click()
  }}else if(phase!=='take'){await shot(h,'end');console.log('duo',i,phase);break}
  await Promise.all(pages.map(p=>p.waitForFunction(v=>version>v,v)))
 }
 await h.locator("#end").waitFor()
}finally{await b.close()}
