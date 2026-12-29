const {chromium}=require('playwright'),fs=require('fs')
const dir='promo-video-80/music/hm-dy/'
fs.mkdirSync(dir,{recursive:true})
;(async()=>{
const b=await chromium.launch()
for(const [k,n] of Object.entries({A:'OriginalDixielandJassBand_DixieJassBandOneStep1917.ogg',B:'ODJB_Livery_Stable_Blues_1917.ogg'})){
const p=await b.newPage({viewport:{width:1370,height:1000}})
try{
const url='https://commons.wikimedia.org/wiki/File:'+n
const response=await p.goto(url,{waitUntil:'domcontentloaded',timeout:30000})
console.log(k,response.status(),await p.title())
const info=await p.locator('body').innerText()
fs.writeFileSync(dir+k+'.txt',url+'\n'+info)
const link=await p.locator('a.internal[href*=".ogg"],.fullMedia a[href*=".ogg"],.fullImageLink a[href*=".ogg"]').first().getAttribute('href',{timeout:3000})
console.log(link,info.match(/.{0,35}public domain.{0,65}/gi)?.slice(0,4))
await p.screenshot({path:dir+k+'-rights.png',fullPage:true,timeout:15000})
const a=await p.request.get(new URL(link,url).href,{timeout:45000})
const buf=await a.body();console.log(a.status(),buf.length,buf.slice(0,4).toString())
if(buf.slice(0,4).toString()==='OggS')fs.writeFileSync(dir+k+'.ogg',buf)
}catch(e){console.log(e.message.slice(0,260))}
await p.close()
}
await b.close()
})()
