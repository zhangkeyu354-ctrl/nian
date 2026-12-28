import {chromium} from 'playwright'
import {assertUiShot} from './screenshot-check.ts'
const lead=process.env.DS_LOG==="23"
const b=await chromium.launch()
try{
 const pages=await Promise.all([0,1,2,3].map(()=>b.newPage({viewport:{width:360,height:640}})))
 for(const p of pages){p.on('pageerror',e=>console.log(e.message));p.setDefaultTimeout(6000)}
 const h=pages[0],click=(p,t)=>p.getByRole('button',{name:t,exact:true}).click()
 await h.goto(process.env.DS_URL??'http://127.0.0.1:3202/deep-sea.html')
 await click(h,'4 人');await click(h,'航海日志');await click(h,lead?'第 23 关 · 首墩领先':'第 32 关 · 四项任务')
 await h.waitForURL(/room=/)
 for(const p of pages.slice(1)){await p.goto(h.url());await click(p,'入座')}
 await h.locator('#bar').waitFor()
 const shot=async(p,s)=>{await p.waitForTimeout(700);await assertUiShot(p,'docs/deep-sea/打磨联机/log'+(lead?'23':'32')+'-'+s+'.png')}
 for(let i=0;i<58;i++){
  const [phase,t,v]=await h.evaluate(()=>[g.phase,(seat+g.turn)%4,version])
  const p=pages[t]
  if(i===0)await shot(p,lead?'start':'draft')
  if(phase==='draft'){
   await p.locator('[data-objective="'+[80,74,88,85][i]+'"]').click()
   await click(p,'接任务')
  }else if(phase==='play'){
   const cards=p.locator('button.card:enabled:not(.off)')
   const sub=p.locator('#c-s4:enabled:not(.off)')
   await ((await sub.count())?sub:cards.first()).click({position:{x:10,y:18}})
   await p.getByRole('button',{name:/^打出/}).click()
  }else if(phase!=='take'){await shot(h,'end');console.log(lead?'mission23':'mission32',i,phase);break}
  await Promise.all(pages.map(p=>p.waitForFunction(v=>version>v,v)))
 }
 await h.locator("#end").waitFor()
}finally{await b.close()}
