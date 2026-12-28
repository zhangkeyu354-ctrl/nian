const {games,register,base,wait,chromium,D,save,setup}=require('./take.cjs'),f=require('fs')
;(async()=>{
let b=await chromium.launch()
try{
let {code,token,sockets,seats}=await setup('hg')
let p=await b.newPage({viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:3,hasTouch:true})
await p.addInitScript(({code,token})=>localStorage.setItem('party:'+code,token),{code,token})
await p.goto(base+'/?party='+code)
await p.getByText('我看懂了').click({timeout:6000})
for(let i=1;i<sockets.length;i++)await sockets[i].timeout(2000).emitWithAck('hg:join',{code:seats[i].code,token:seats[i].token})
for(let s of ['自动翻','开始'])await p.getByText(s,{exact:true}).first().click({timeout:5000})
await wait(5500)
let session=await p.context().newCDPSession(p),dir='.tmp/motion-hg/',start=Date.now(),frames=[],mark=0
f.mkdirSync(D+dir,{recursive:true})
while(Date.now()-start<65000){
 let time=Date.now()-start
 let snap=await session.send('Page.captureScreenshot',{format:'jpeg',quality:94,optimizeForSpeed:true})
 save(dir+frames.length+'.jpg',Buffer.from(snap.data,'base64'));frames.push(time)
 if(!mark&&time>800&&await p.evaluate(()=>{let c={};for(let el of document.querySelectorAll('.hg-pile .hg-card:last-child img'))c[el.src]=(c[el.src]||0)+1;return document.querySelector('.hg-table:not([data-locked])')?.dataset.board>=4&&Object.values(c).includes(5)})){
 await wait(100);mark=frames.length;await p.getByTestId('hg-ring').tap({force:true})
 }
 if(mark&&time>frames[mark-1]+1800)break
}
console.log(mark,frames.length,await p.innerText('body'))
save('.tmp/motion-hg.json',JSON.stringify(frames))
let g=games.find(x=>x.id==='hg')
g.candidates=dir;g.tap=mark;register(g,'拍铃实录 '+frames.length+' 帧，按铃帧 '+mark)
}finally{await b.close();process.exit()}})()