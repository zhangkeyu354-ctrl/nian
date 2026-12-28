const {games,register,base,wait,chromium,D,save}=require('./take.cjs'),f=require('fs'),{io}=require('socket.io-client')
const read=x=>JSON.parse(f.readFileSync(D+'.tmp/'+x,'utf8'))
async function collect(p,id,act,length=3800,tag=id){
 const dir='.tmp/motion-'+tag+'/'
 f.mkdirSync(D+dir,{recursive:true})
 let c=await p.context().newCDPSession(p),start=Date.now(),frames=[],now=()=>Date.now()-start
 async function roll(){
 while(now()<length){
 let t=now(),r=await c.send('Page.captureScreenshot',{format:'jpeg',quality:94,optimizeForSpeed:true})
 save(dir+frames.length+'.jpg',Buffer.from(r.data,'base64'));frames.push(t)
 }}
 await Promise.all([roll(),wait(480).then(act)])
 save('.tmp/motion-'+tag+'.json',JSON.stringify(frames))
 let g=games.find(x=>x.id===id)
 g.candidates=dir;register(g,'实录 '+frames.length+' 帧，待选 '+dir)
 console.log(tag,frames.length,now())
}
async function film(b,id){
 let {code,seat,m}=read('scenes.json')[id],file=read('stage/'+id+'-rooms/'+code+'.json')
 let sockets=[],p=await b.newPage({viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:3,hasTouch:true,serviceWorkers:'block'})
 try{
 let {token}=file.players[seat],auth={code,token}
 for(let a of file.players){
 let s=io(base,{transports:['websocket'],reconnection:false})
 sockets.push(s)
 let j=await s.timeout(3000).emitWithAck(id+':join',{code,token:a.token})
 if(!j.ok)throw Error(j.error)
 }
 await p.addInitScript(({id,code,token})=>{for(let k of [id+'-seat-'+code,id+':'+code])localStorage.setItem(k,token);localStorage.setItem('az:intro:base','1')},{id,...auth})
 await p.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort())
 await p.goto(base+'/?game='+id+'&room='+code,{timeout:15000})
 await wait(1850)
 let info=async()=>console.log(id,(await p.innerText('body')).replaceAll('\n',' ').slice(-115))
 await info()
 if(id==='dy')await p.getByTestId('dy-card-'+m.card).click({timeout:1500}).catch(()=>{})
 await collect(p,id,async()=>{
 let action=id==='gm'?'command':id==='az'?'action':'act'
 let a=await sockets[seat].timeout(2500).emitWithAck(id+':'+action,{...auth,action:m,command:m,seq:(file.seq?.[file.players[seat].id]||0)+1,version:file.version})
 console.log(id,a.ok,a.error||'')
 },({az:8400,dy:3250,gm:3600,wl:2400,lv:12300})[id])
 await info()
 }finally{sockets.forEach(s=>s.disconnect());await p.context().close()}
}
module.exports={collect}
if(require.main===module)(async()=>{let b=await chromium.launch()
for(let id of process.argv.slice(2))try{await film(b,id)}catch(e){console.log(id,e.message.slice(0,140))}
await b.close();process.exit()})()