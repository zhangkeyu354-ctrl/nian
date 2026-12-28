const {games,register,base,wait,chromium,D,save}=require('./take.cjs'),{collect}=require('./burst.cjs'),fs=require('fs'),{io}=require('socket.io-client')
const read=x=>JSON.parse(fs.readFileSync(D+'.tmp/'+x,'utf8'))
async function view(b,k){
 let p=await b.newPage({viewport:k==='rt'?{width:844,height:390}:{width:390,height:844},isMobile:true,deviceScaleFactor:3,hasTouch:true,serviceWorkers:'block'}),sockets=[]
 p.on('pageerror',e=>console.log(k,e.stack?.slice(0,370)));p.setDefaultTimeout(2300)
 try{
 let spec=read((process.env.SET||'heroes')+'.json')[k]||{}, {code,dir,seat=0,action}=spec
 let a=code?read((process.env.SOURCE||'hero')+'/'+dir+'/'+code+'.json'):{}
 if(k==='ek')a=a.table;if(spec.tokens)a.players.forEach((p,i)=>p.token=spec.tokens[i]);if(k==='lt')seat=a.players.findIndex(x=>x.playerId===a.lineup[seat]);let ps=a.players||a.seats||[],token=ps[seat]?.token||a.keys?.[seat]||a.tokens?.[seat]
 await p.route('**/*',r=>r.request().url().startsWith(base)?r.continue():r.abort())
 if(code&&!['camel','ds'].includes(k))await Promise.all(ps.map(async (v,i)=>{
 let s=io(k==='clever'?base+'/clever':base,{transports:['websocket'],reconnection:false});sockets[i]=s
 await s.timeout(k==='rose'?3500:1050).emitWithAck(k==='rose'?'rose':k==='clever'?'command':k==='fa'?'dp:join':k+':join',{code,token:v.token,name:v.name,...(k==='rose'?{type:'join'}:k==='clever'?{op:'resume'}:{})}).then(v=>{if(k==='rose')console.log(i,v.error||'ok')}).catch(()=>{})
 }))
 await p.addInitScript(({k,code,token})=>{for(let key of ['xb-token:'+code,'di-token-'+code,'dp-token-'+code,'crime-scene:'+code,'clever.seat.'+code,k+'-seat-'+code,k+':'+code,k+'-'+code,k+':'+code?.toLowerCase(),k+'-token-'+code])localStorage.setItem(key,token);if(k==='wt')localStorage.setItem('wt-seat-'+code,JSON.stringify({token,name:'小橙',claimKey:'localview3'}));localStorage.setItem('zl:nickname','小橙')},{k,code,token})
 if(k==='ds')for(let key of a.keys){let s=io(base+'/deep-sea',{transports:['websocket'],reconnection:false});sockets.push(s);await s.timeout(1400).emitWithAck('enter',{code,key}).catch(()=>{})}
 let link=k==='clever'?'/clever/table.html?room='+code:k==='dbd'?'/?hotseat=1':(k==='ds'?'/deep-sea.html?':k==='camel'?'/camel.html?':'/?game='+(k==='cs'?'crime-scene':k)+'&')+'room='+code
 await p.goto(base+link,{timeout:14000})
 if(k==='tg'){await collect(p,k,async()=>{},6800,'vault3');return}await wait(k==='rr'?650:k==='dd'?3500:1160)
 const tap=async sel=>p.locator(sel).first().click({timeout:1000}).catch(()=>{})
 if(k==='dbd'){let o=JSON.parse(fs.readFileSync('docs/phase1/games/4111.replay.json')).options;await require('../../scripts/setup-driver.ts').configurePhoneSetup(p,o);await tap('[data-testid=start]');await wait(600);for(let i=0;i<8;i++)await p.evaluate(()=>document.querySelector('[data-testid=ack-dice],[data-testid=uncover],[data-testid=ack-feedback]')?.click())}
 for(let i=0;i<6;i++){let ok=await p.evaluate(()=>{let e=[...document.querySelectorAll('button')].find(x=>x.offsetWidth&&/^(跳过|下一条|开始玩|我知道了|知道了|明白了|跳过教学|跳过引导|我知道啦|懂了|不再提示|跳过教程)$/.test(x.innerText.trim()));e?.click();return !!e});if(!ok)break;await wait(250)}
 if(['sk','lc'].includes(k))await tap('button:has-text("关闭")');if(k==='dbd'){let u=require('../../scripts/hotseat-driver.ts');let r=JSON.parse(fs.readFileSync('docs/phase1/games/4111.replay.json'));p.setDefaultTimeout(3300);for(let [i,c] of r.commands.slice(0,48).entries()){try{await u.drainUI(p);await u.clickUI(p,c);if([45,46,47].includes(i))await p.screenshot({path:D+'.tmp/dbd'+i+'.jpg',quality:94})}catch(e){console.log(i,e.message.slice(0,190));break}}await u.drainUI(p)}let info=async()=>{let body=await p.innerText('body');console.log(k,body.replaceAll('\n',' ').slice(-96));save('.tmp/status-'+k,body+'\n'+await p.locator('button:visible:enabled').evaluateAll(a=>a.map(e=>[e.dataset.testid||e.className,e.innerText].join(':')).join('|')))}
 await info()
 if(['lt','pkm'].includes(k))await collect(p,k,async()=>{
 if(k==='lt')return tap('[data-testid=lt-call]')
 let r=await sockets[seat].timeout(2000).emitWithAck('pkm:act',{code,token,version:a.version,seq:(a.seq[ps[seat].id]||0)+1,action:{type:'PLAY',move:action}});console.log(k,r.ok,r.error)
 },3100)
 else{
 let dir='.tmp/motion-'+k+'/',frames=[],start=Date.now()
 fs.mkdirSync(D+dir,{recursive:true})
 for(let i=0;i<3;i++){
 if(i)await wait(i===1?530:1240)
 frames.push(Date.now()-start)
 await p.screenshot({path:D+dir+i+'.jpg',quality:94,timeout:6000})
 }
 save('.tmp/motion-'+k+'.json',JSON.stringify(frames))
 let g=games.find(g=>g.id===(k==='cs'?'crime-scene':k));g.candidates=dir;register(g,'已取中后段候选，待审 '+dir)
 }
 await info()
 }finally{for(let s of sockets)s.disconnect();await p.context().close()}
}
;(async()=>{let b=await chromium.launch()
for(let k of process.argv.slice(2))try{await view(b,k)}catch(e){console.log(k,e.message.slice(0,165))}
await b.close();process.exit()})()