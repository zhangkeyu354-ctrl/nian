import {chromium} from 'playwright'
import {svg} from './pen.mjs'
import {mkdirSync} from 'node:fs'
const browser=await chromium.launch()
try{
for(const deck of process.argv.slice(2)){
const art=deck==='fix'?(await import('./revise.mjs')).revisions:(await import('./'+deck+'-rest.mjs')).default
const p=await browser.newPage({viewport:{width:840,height:100}})
await p.setContent('<style>body{margin:0;background:'+({fix:'#f6b52e',base:'#f6b52e',pop:'#ffb3cd',incognito:'#ff8a63'})[deck]+';display:grid;grid-template-columns:repeat(10,1fr)}div{text-align:center;font:13px Microsoft Yahei}svg{background:#fff9ec;display:block;margin:6px auto;border-radius:7px}</style>'+Object.entries(art).map(([n,ops],i)=>'<div>'+svg(ops,n,deck==='fix'?'base':deck).replace('<svg','<svg width="70"')+(i+1)+'</div>').join(''))
await p.screenshot({path:deck+'-blind.png',fullPage:true})
console.log(deck,Object.keys(art).length)
await p.close()
}
}finally{await browser.close()}


