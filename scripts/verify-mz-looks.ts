import {chromium} from 'playwright'
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {resolve,sep} from 'node:path'
import type {AddressInfo} from 'node:net'
import {strict as assert} from 'node:assert'
import {setup,viewFor} from '../packages/not-a-hat/src/engine.ts'
import {DEFAULT} from '../packages/not-a-hat/src/protocol.ts'
const root=resolve('apps/web/public/mz')
const server=createServer(async(req,res)=>{
const file=resolve(root,'.'+req.url)
if(!file.startsWith(root+sep)){res.writeHead(403).end();return}
try{res.setHeader('content-type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.html')?'text/html':'application/octet-stream')
res.end(await readFile(file))}catch{res.writeHead(404).end()}
})
await new Promise<void>(ok=>server.listen(0,'127.0.0.1',ok))
const browser=await chromium.launch(process.env.PW_CHROME?{executablePath:process.env.PW_CHROME}:{})
const p=await browser.newPage({reducedMotion:'reduce'})
const errors:string[]=[]
try{
await p.goto('http://127.0.0.1:'+(server.address() as AddressInfo).port+'/online.html')
await p.addStyleTag({content:'*{animation:none!important;transition:none!important}'})
let id=0,layouts=0
for(const [width,height] of [[360,640],[390,844],[844,390],[768,1024],[1366,768],[1920,1080],[390,480]]){
 await p.setViewportSize({width,height});await p.waitForTimeout(120)
 for(const stage of height===480?['write']:['offer','reveal','judge'])for(let n=2;n<=8;n++)for(const holding of [1,3] as const){
 const state=setup({...DEFAULT,holding},n,42,()=>String(++id))
 state.phase=stage as typeof state.phase;state.fly={...state.shop.pop()!,up:stage==='reveal'||stage==='judge'};state.to=height===480?1:0;state.from=height===480?0:1;state.claim='牙刷'
 const payload={code:'TEST',version:id,match:id,players:state.hands.map((_,i)=>({id:String(i),name:'十一个字的昵称特别特别长'+i})),mySeat:'0',settings:state.rules,view:viewFor(state)}
 await p.evaluate('paint('+JSON.stringify(payload)+',false,true,"","",()=>{})')
 const issues:string[]=await p.evaluate(`(()=>{
 const issues=[],get=s=>Array.from(document.querySelectorAll(s)).filter(e=>e.offsetWidth&&e.offsetHeight&&getComputedStyle(e).visibility!=='hidden')
 const boxes=get('.hat,.name,.slot,.card,#tag,#p button,#p input,.cap').map(e=>({e,b:e.getBoundingClientRect()})).filter(o=>o.b.right>0)
 const talk=get('#say.on')[0]?.getBoundingClientRect()
 for(const {b,e} of boxes){
 if(talk&&e.style.zIndex!=='40'&&!e.matches('#tag')){const dx=Math.min(b.right,talk.right)-Math.max(b.left,talk.left),dy=Math.min(b.bottom,talk.bottom)-Math.max(b.top,talk.top);if(dx>3&&dy>3)issues.push('揭晓盖住'+e.className+' '+Math.round(dx)+'×'+Math.round(dy))}
 if(b.left<-1||b.right>innerWidth+1||b.top<-1||b.bottom>innerHeight+1)issues.push('越界'+e.className)
 if(e.matches('button,input')&&(b.height<44||b.width<44))issues.push('触控')
 if(e.matches('.name,.cap,button,input')&&parseFloat(getComputedStyle(e).fontSize)<12)issues.push('字号')
 if(!e.matches('.card'))continue
 for(const other of boxes){
 if(e===other.e||other.e.matches('#tag,.slot')||e.matches('.card')&&other.e.matches('.card')&&e.style.zIndex!=='40'&&other.e.style.zIndex!=='40')continue
 const a=other.b,dx=Math.min(b.right,a.right)-Math.max(b.left,a.left),dy=Math.min(b.bottom,a.bottom)-Math.max(b.top,a.top)
 if(dx>3&&dy>3)issues.push('遮挡'+other.e.className+' '+Math.round(dx)+'×'+Math.round(dy))
 }
 }
 return [...new Set(issues)]
})()`)
 layouts++
 if(issues.length)errors.push([width,height,stage,n,holding,issues].join('/'))
 }
}
console.log(id&&layouts,'layouts',errors.length,'flagged',errors.slice(0,40));assert.equal(errors.length,0)
}finally{await browser.close();server.close()}

