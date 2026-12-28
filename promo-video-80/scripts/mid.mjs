import fs from 'node:fs'
const D='promo-video-80/.tmp/',out=D+'mid/',sim=D+'sim/',manifest=fs.existsSync(D+'mid.json')?JSON.parse(fs.readFileSync(D+'mid.json')):{}
fs.mkdirSync(sim,{recursive:true})
for(let k of process.argv.slice(3))try{
 const dir=k+'-rooms',path=['data','stage'].map(a=>D+a+'/'+dir+'/').find(p=>fs.existsSync(p)&&fs.readdirSync(p).some(n=>n.endsWith('.json')))
 let name=fs.readdirSync(path).filter(n=>n.endsWith('.json')).at(-1),f=JSON.parse(fs.readFileSync(path+name)),now=Date.now(),seat=0
 delete f.party;delete f.partyManaged;delete f.partyHostId
 const ab=['ab','aw'].includes(k),m=await import('../../apps/server/src/'+(ab?'abraca':k)+'-rooms.ts'),C=Object.values(m).find(x=>x.name?.endsWith('Room'))
 const ps=f.players,group='fn tg bb tt mi gc ag gh cr pq ld we mz'.split(' ').includes(k),cmd=!!f.stage
 let rules=ab?(await import('../../packages/abraca/src/'+(k==='ab'?'what':'who')+'.ts'))[k==='ab'?'what':'who']:null
 let r=ab?new C(f,rules,sim,()=>now):new C(f,sim,group?()=>now:{})
 ps.forEach(p=>r.connections?.set?.(p.id,1))
 if(k==="ag")await m.loadAg();if(cmd&&f.stage==='lobby')r.lobby(ps[0].token,{type:'START'})
 if(!cmd&&!f.state)r.command(f.hostId,{t:'START',type:'START'},false)
 let initial=f.version||f.commands?.length||0,last='',steps=0,prev
 if('jx hw nd ss sc md'.split(' ').includes(k)){await (await import('./plays.mjs')).play(k,f,r);steps=3}else{ps.forEach((p,i)=>p.bot=!(group&&i===0))
 if(group)r.humansHere=()=>true
 let n=({fv:28,fl:10,rk:50,tw:85,sk:76,fn:39,tg:36,bb:16,tt:26,mi:21,ab:14,aw:45,nn:32,hd:18,du:50,ps:25,tc:18,ww:14,dd:29,sp:27,rr:27})[k]||23
 for(let i=0;i<250;i++){
 f=r.file||f;let s=r.state||f.state||{},v=k==="ta"?f.version:f.commands?.length??f.version,phase=s.phase??s.step??s.stage
 if(/^(finished|over|ended|end|gameover)$/i.test(phase)){if(k==="tg"&&!s.result?.win)throw Error("loss");if(prev)f=prev;break}
 if(v!==last){steps++;last=v;prev=structuredClone(f)}
 if(k==="du"&&s.players.filter(p=>p.zones.some(Boolean)).length>=3)break;if(k==='sk'&&s.round>=4&&s.trick?.length>=3)break;if(k==='aw'&&steps>=6&&s.log.at(-1)?.t==='duel')break;if(steps>n||k==='tw'&&phase==='REVEAL'&&s.revealIndex>=4)break
 if(k==="dd"&&s.phase==="GUESS")break;now+=group?250000:5500
 if(ab){let j=rules.waiting(s)[0];r.play(j,k==='aw'&&s.phase==='play'?s.dare?{type:'ACCEPT'}:{type:'DUEL',to:s.seats.findIndex((p,i)=>i!==j&&p.hp>0)}:rules.bot(s,j,x=>Math.floor(Math.random()*x)))}
 else if(group){ps.forEach(p=>p.bot=true);if(k==='cr')r.tickBots(0);else r.tick(0)}
 else if(cmd){if(!r.botTick?.(k==='lc'?now:Date.now())){if(k==='bf'){let mv=r.botMove();if(!mv)break;r.commit(mv)}else if(r.botStep)r.botStep();else if(r.tick)r.tick(now);else break}}
 else if(k==='rk'){if(steps>19&&s.board.length>=5)break;f.state=(await import('../../packages/rummikub/src/bot.ts')).runRummikubBotTurn(s,'normal',s.deadline? s.deadline-500:Date.now());f.version++}else if(k==='tw'||k==='dd')r.tick(now)
 else if(r.botTick)r.botTick(now)
 else if(r.botStep)r.botStep(now)
 else r.tick(now)
 }
 }let s=f.state||r.state||{}
 console.log(k,initial,steps,s.phase||s.step||s.stage,s.round,s.revealIndex,typeof s.turn==="object"?null:s.active??s.turn)
 if(steps<2)continue
 f.players.forEach(p=>{delete p.bot;delete p.disconnectedAt})
 if(Number.isInteger(typeof s.turn==="object"?null:s.active??s.turn)&&f.players[s.active??s.turn])seat=s.active??s.turn
 if(f.deadline)f.deadline=Date.now()+3600000
 f.updatedAt=Date.now()
 fs.mkdirSync(out+dir,{recursive:true})
 fs.writeFileSync(out+dir+'/'+name,JSON.stringify(f))
 manifest[k]={dir,code:name.split('.')[0],seat}
}catch(e){console.log(k,e.stack.slice(0,140))}
fs.writeFileSync(D+'mid.json',JSON.stringify(manifest))