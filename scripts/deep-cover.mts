import {chromium} from 'playwright'
import {writeFileSync} from 'node:fs'
import {assertUiShot} from './screenshot-check.ts'
const b=await chromium.launch()
const p=await b.newPage({viewport:{width:720,height:540}})
await p.goto("http://127.0.0.1:3202/deep-sea.html")
const dir="docs/deep-sea/打磨联机/"
for(const variant of ['A','B','wide']){
 await p.evaluate(v=>{
 const col={p:'#fa537d',y:'#ffb81d',b:'#488efa',g:'#30c188'}
 const beast=(s,x,y,k,r=0,flip=1)=>`<g transform="translate(${x} ${y}) rotate(${r}) scale(${k*flip} ${k}) translate(-872 -72)"><use href="#pan-${s}"/></g>`
 const title=(x,y,size,t)=>`<g transform="translate(${x} ${y}) rotate(-4)" font-family="Microsoft YaHei" font-size="${size}" font-weight="900" text-anchor="middle" stroke-linejoin="round"><text y="12" stroke="#041837" stroke-width="26">${t}</text><text stroke="#041837" stroke-width="22" fill="#fff9db">${t}</text><text stroke="#fff9db" stroke-width="4" fill="#fff9db">${t}</text></g>`
 const sub=(x,y,k)=>`<g transform="translate(${x} ${y}) scale(${k})"><use href="#pan-s"/></g>`
 const art=v==='A'?['p','y','g','b'].map((s,i)=>`<svg x="${180*i}" y="0" width="181" height="540"><rect width="181" height="540" fill="${col[s]}"/>${beast(s,90,[261,371,285,386][i],1.85,-90)}</svg>`).join('')+title(431,153,120,'深海任务')+sub(216,362,.95)
 :`<path fill="#348af7" d="M0 0H720V540H0Z"/><path fill="#f75382" d="M0 0H340L204 204 0 363Z"/><path fill="#ffbe20" d="M340 0H720V238L490 176Z"/><path fill="#2aca86" d="M720 238V540H400L488 366Z"/><path fill="#10388c" d="M0 300L360 63 720 296 384 520Z"/>${beast('p',207,113,2,12)}${beast('y',510,100,2.3,-16,-1)}${beast('b',166,420,2.4,-24)}${beast('g',579,411,2.4,26,-1)}${sub(211,341,.81)}${title(360,306,135,'深海任务')}`
 if(v==='wide'){
 document.body.innerHTML=defs()+'<svg width="960" height="540" style="display:block"><g transform="translate(120 0)"><path fill="#fa537d" d="M-120 0H340V300H-120Z"/><path fill="#ffbe20" d="M340 0H840V300H340Z"/><path fill="#348af7" d="M-120 300H400V540H-120Z"/><path fill="#2aca86" d="M400 300H840V540H400Z"/>'+art+'</g></svg>'
 return
 }
 document.body.innerHTML=defs()+'<svg width="720" height="540" style="display:block">'+art+'</svg>'
 },variant)
 if(variant!=="wide")await assertUiShot(p,dir+'hall-'+variant+'.png')
 const data=await p.evaluate(async()=>{
 const svg=document.body.lastElementChild.cloneNode(true)
 svg.prepend(document.querySelector("defs").cloneNode(true))
 const im=new Image();im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg));await im.decode()
 const c=document.createElement('canvas');c.width=im.width;c.height=540;c.getContext('2d').drawImage(im,0,0)
 return c.toDataURL('image/webp',.96).split(',')[1]
 })
 writeFileSync(variant==='wide'?'apps/web/public/assets/hall/ds-wide.webp':process.env.TEMP+'/hall-'+variant+'.webp',Buffer.from(data,'base64'))
}
await b.close()
