import {readFileSync as read,writeFileSync as write,rmSync,mkdirSync} from 'node:fs'
import {chromium} from 'playwright'
import {createHash} from 'node:crypto'
import {svg} from './pen.mjs'
import * as sample from './gifts.mjs'
import {revisions} from './revise.mjs'
import assert from 'node:assert/strict'
const aliasSource=read('scripts/mz-art/names.js','utf8')
const alias=Function(aliasSource.split('const normalize')[0]+';return aliases')()
const rename={风格化路牌:'路牌',霓虹招牌轮廓:'霓虹灯牌',塑料跳绳:'跳绳',纸质派对帽:'派对帽',玻璃吸管杯:'吸管杯',便携卡带机:'随身听',巧克力排块:'巧克力'}
const hints={侦探放大镜与帽子:'侦探',女巫扫帚与尖帽:'尖帽和扫帚',幽灵床单轮廓:'幽灵'}
const extra=Object.fromEntries(read('scripts/mz-art/aliases.txt','utf8').trim().split(/\r?\n/).map(s=>[s.split(' ')[0],s.slice(s.indexOf(' ')+1)]))
const cards=[],hashes=new Set()
rmSync('apps/web/public/mz/cards',{recursive:true,force:true});mkdirSync('apps/web/public/mz/cards',{recursive:true})
const browser=await chromium.launch()
try{
const page=await browser.newPage()
for(const edition of ['base','pop','incognito']){
 const rows=JSON.parse(read('docs/mz/资料包/data/'+edition+'.json')).cards
 const art={...sample[edition],...(await import('./'+edition+'-rest.mjs')).default,...revisions}
 const pictures=[]
 for(const {id,concept_zh:n,accepted_zh,back_color:color,direction} of rows){
 const key=hints[n]??n
 assert(art[key],key)
 const xml=svg(art[key],key,edition)
 // 文件名跟着画走：改了画名字就变，玩家手机不会留着旧图
 const file=createHash('sha256').update(id+xml).digest('hex').slice(0,16)
 pictures.push(xml)
 const name=edition==='incognito'?'':rename[n]??n
 const names=[...new Set([...accepted_zh,n,...(alias[n]??[]),...(extra[n]??'').split(' ')].filter(x=>x&&x!==name))]
 if(name)assert(names.length>=3,n)
 cards.push({edition,file,name,aliases:name?names:[],color,direction})
 }
 const data=await page.evaluate(async pics=>Promise.all(pics.map(async xml=>{
 const im=new Image();im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(xml.replace('<svg','<svg width="512" height="512"'));await im.decode()
 const c=document.createElement('canvas');c.width=c.height=256
 const g=c.getContext('2d');g.drawImage(im,0,0,256,256)
 if(!g.getImageData(0,0,256,256).data.some(n=>n>0))throw Error('blank')
 return c.toDataURL('image/webp',.9).split(',')[1]
 })),pictures)
 for(const [i,encoded] of data.entries()){
 assert(!hashes.has(encoded));hashes.add(encoded)
 write('apps/web/public/mz/cards/'+cards[cards.length-110+i].file+'.webp',Buffer.from(encoded,'base64'))
 }
 await page.setViewportSize({width:770,height:100})
 await page.setContent('<style>body{margin:0;background:'+({base:'#f6b52e',pop:'#ffb3cd',incognito:'#ff8a63'})[edition]+';display:grid;grid-template-columns:repeat(11,1fr)}div{text-align:center;font:12px Microsoft Yahei}svg{display:block;width:48px;margin:5px auto;border-radius:6px;background:#fff9ec}</style>'+pictures.map((xml,i)=>'<div>'+xml+(cards[cards.length-110+i].name||i+1)+'</div>').join(''))
 await page.screenshot({path:'docs/mz/check/'+edition+'48.png',fullPage:true})
}
assert.equal(hashes.size,330)
write('packages/not-a-hat/src/data.ts','// 由 scripts/mz-art/catalog.mjs 按资料包顺序生成。隐姓埋名不导出提示词。\nexport type Card={edition:"base"|"pop"|"incognito";file:string;name:string;aliases:string[];color:"black"|"white";direction:"left"|"right"|"any"}\nexport const cards:Card[]=[\n'+cards.map(c=>JSON.stringify(c)).join(',\n')+'\n]\n')
write('apps/web/public/mz/files.json',JSON.stringify(Object.fromEntries(['base','pop','incognito'].map(e=>[e,cards.filter(c=>c.edition===e).map(c=>c.file).sort()])))+'\n')
console.log(hashes.size,'distinct rendered images')
}finally{await browser.close()}
