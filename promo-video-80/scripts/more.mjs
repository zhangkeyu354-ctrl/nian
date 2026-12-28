import fs from 'node:fs'
import {randomInt} from 'node:crypto'
const D='promo-video-80/.tmp/',out=D+'mid/',sim=D+'sim/',manifest=JSON.parse(fs.readFileSync(D+'mid.json'))
for(let k of process.argv.slice(3))try{
 const dir=k+'-rooms',path=['data','stage'].map(a=>D+a+'/'+dir+'/').find(p=>fs.existsSync(p)&&fs.readdirSync(p).some(n=>n.endsWith('.json')))
 let name=fs.readdirSync(path).filter(n=>n.endsWith('.json')).at(-1),f=JSON.parse(fs.readFileSync(path+name)),now=Date.now(),seat=0,ps=f.players,n=ps.length
 if("party" in f)f.party=false;delete f.partyManaged;delete f.partyHostId
 let pkg=x=>import('../../packages/'+x+'.ts'),room=x=>import('../../apps/server/src/'+x+'-rooms.ts'),r
 const bots=()=>ps.forEach(p=>p.bot=true)
 if(k==='rose'){
 let {move,choices}=await pkg('rose/game')
 for(let j=0;j<49;j++){let i=ps.findIndex((_,a)=>choices(f.state,a).length)
 if(i<0||f.state.win)break
 let opts=choices(f.state,i);f.state=move(f.state,i,opts.at(-1),randomInt);f.v++
 if(f.state.history.length>=4)break}
 }
 else if(k==='clever'){
 let {autoStep}=await import('../../apps/server/src/clever.mjs'),{start}=await import('../../apps/web/public/clever/engine.js')
 f.state=start(f.id,n);for(let j=0;j<85;j++){autoStep(f.state);f.rev++}seat=f.state.who
 }
 else if(k==='itb'){
 let {pickBotAction}=await import('./boss.ts'),{applyGame}=await pkg('im-the-boss/src/index')
 bots();for(let j=0;j<45;j++){let a=pickBotAction(f);if(!a)break;f.state=applyGame(f.state,a.actor,a.command);f.version++}
 }
 else if(k==='scout'){
 let {start,apply}=await pkg('scout/src/index'),{scoutBotMove}=await pkg('scout/src/bot')
 let s=start(n,1234,0);for(let j=0;j<18;j++){let i=s.phase==='orient'?s.ready.indexOf(false):s.active;s=apply(s,i,scoutBotMove(s,i));f.version++}f.state=s;seat=s.active;f.gameEpoch++
 }
 else if(k==='ll'){
 let {setup,apply}=await pkg('love-letter/src/engine'),{loveLetterBotMove}=await pkg('love-letter/src/bot')
 let s=setup(n,0,randomInt,undefined,f.edition)
 for(let j=0;j<9&&s.phase==='play';j++){let i=s.turn;apply(s,i,loveLetterBotMove(s,i,randomInt));f.version++}f.state=s;f.match++
 }
 else if(k==='ca'){
 let {CaRoom}=await room(k),{BASE_CATALOG}=await pkg('shared/src/ca/ca-catalog')
 r=new CaRoom(f,()=>{},BASE_CATALOG,()=>now);ps.forEach(p=>r.connections.set(p.id,new Set(['local'])))
 r.act(ps[0],f.version,{type:'START'},f.match)
 ps.forEach(p=>p.managed=true);for(let j=0;j<110;j++){now+=500000;r.tick(now)}
 }
 else if(k==='ba'){
 r=new (await room(k)).BARoom(f,sim);bots();r.humansHere=()=>true
 for(let j=0;j<45;j++){now+=5000;r.tick(now)}
 }
 else if(k==='bf'||k==='ta'){
 r=new (await room(k))[k.toUpperCase()+'Room'](f)
 bots();f.seats?.forEach(x=>x.bot=true)
 for(let j=0;j<22;j++){if(k==='ta'){if(!r.botStep())break}else {let c=r.botMove();if(!c)break;r.commit(c)}}
 f.seats?.forEach(x=>delete x.bot)
 }
 else if(['avalon','quest'].includes(k)){
 let engine=(await import('../../apps/server/src/arthur-engines.ts'))[k+'Rules']
 f.state=engine.create(ps.map(p=>p.name),f.settings,Math.random);f.epoch++;f.version++
 }
 else if(['we','uc','ld'].includes(k)){
 let m=await room(k),C=Object.values(m).find(x=>x.name?.endsWith('Room'));r=new C(f,sim,()=>now)
 ps.forEach(p=>r.connections.set(p.id,1));r.command(f.hostId,{type:'START'},false)
 }
 else if(k==='cz'){delete f.deckScope;r=new (await room(k)).CzRoom(f);r.lobby(ps[0].token,{type:'START'})}
 else if(k==='xb'){let m=await room(k),C=Object.values(m).find(x=>x.name?.endsWith('Room'));r=new C(f.code,f);r.command(ps[0].token,{type:'START'})}
 f=r?.file||f;if(k==="ca"){f.players.forEach(p=>delete p.managed);delete f.auto}
 f.players.forEach(p=>{if(k==='rose')p.bot=false;else delete p.bot})
 let s=f.state||r?.state||{}
 console.log(k,f.version,s.phase,JSON.stringify(s).slice(0,95))
 f.updatedAt=Date.now()
 fs.mkdirSync(out+dir,{recursive:true});fs.writeFileSync(out+dir+'/'+name,JSON.stringify(f))
 manifest[k]={dir,code:name.split('.')[0],seat:seat||0}
}catch(e){console.log(k,e.stack.slice(0,150))}
fs.writeFileSync(D+'mid.json',JSON.stringify(manifest))