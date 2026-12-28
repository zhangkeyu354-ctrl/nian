import {chromium} from 'playwright'
import {assertUiShot} from '../../../scripts/screenshot-check.ts'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
const browser=await chromium.launch()
try{
 const page=await browser.newPage()
 page.on('pageerror',e=>{throw e})
 const click=(key:string)=>page.locator('[data-action="'+key+'"]').click({timeout:3000})
 for(const art of ['A','B']){
 for(const [width,height] of [[360,640],[667,375],[1366,768],[390,844]]){
 await page.setViewportSize({width,height})
 for(const full of [false,true]){
 await page.goto(new URL('index.html?art='+art+(full?'&full':'') ,import.meta.url).href)
 const name=art+'-'+width+'-'+(full?3:5)
 await assertUiShot(page,fileURLToPath(new URL(name+'.png',import.meta.url)))
 assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('.card,.task,.mini,.portrait,.tools button,.turn')].filter(el=>{
 const r=el.getBoundingClientRect()
 return r.left<0||r.top<0||r.right>innerWidth+1||r.bottom>innerHeight+1
 }).map(e=>e.textContent)),[],name)
 assert.equal(await page.locator('.hand button').count(),full?14:6)
 assert.equal(await page.locator('.hand button:disabled').count(),full?0:4)
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true)
 const missed=await page.locator('.hand button').evaluateAll(cards=>cards.filter(c=>{
   const b=c.getBoundingClientRect()
   return b.width<42||[.12,.5,.88].some(x=>document.elementFromPoint(b.x+b.width*x,b.y+b.height/2)?.closest('button')!==c)
 }).map(c=>c.getAttribute('aria-label')))
 assert.deepEqual(missed,[],name)
 console.log(name,'OK')
 }
 }
 await page.setViewportSize({width:360,height:640})
 for(const [card,hint] of [['01','最低'],['08','最高']]){

  await page.locator('[data-card="'+card+'"]').click()
  await click('signal')
  assert.equal(await page.locator('.hand .ping').innerText(),hint)
  await page.reload()
 }
 await page.locator('[data-job="8"]').click()
 assert.match(await page.locator('dialog').innerText(),/彩色 5/)
 await click('close')
 for(const mode of ['good','bad','sonar']){
 await click('demo');await click(mode)
 if(mode==='sonar'){
 await page.locator('[data-card="12"]').click();await click('signal')
 assert.equal(await page.locator('.hand .ping').innerText(),'唯一')
 }else{
 await page.locator('[data-card="05"]').click()
 await page.waitForTimeout(210)
 if(mode==='good') await assertUiShot(page,fileURLToPath(new URL(art+'-selected.png',import.meta.url)))
 await click('play')
 await page.locator('#notice').waitFor({timeout:5000})
 assert.match(await page.locator('#notice').innerText(),mode==='good'?/完成/:/失败/)
 }
 await assertUiShot(page,fileURLToPath(new URL(art+'-'+mode+'.png',import.meta.url)))
 }
 }
}finally{await browser.close()}
