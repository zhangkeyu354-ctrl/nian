import fs from 'node:fs'
import {LOOKS} from './masks.ts'
import {LTRoom} from '../../apps/server/src/lt-rooms.ts'
import {UNRoom} from '../../apps/server/src/un-rooms.ts'
import {MARoom} from '../../apps/server/src/ma-rooms.ts'
import {createHm,applyHm} from '../../packages/shared/src/hm/engine.ts'
import {hmBotStep} from '../../packages/shared/src/hm/bot.ts'
import * as pk from '../../packages/splendor-pokemon/src/index.ts'
import * as rt from '../../packages/rich-town/src/index.ts'
import * as cu from '../../packages/camel-up/index.ts'
import * as sea from '../../packages/deep-sea/table.ts'
const D='promo-video-80/.tmp/',out=D+'mid/',manifest=JSON.parse(fs.readFileSync(D+'mid.json'))
let seed=1561
const rand=()=> (seed=seed*16807%2147483647)/2147483647,rnd=n=>Math.floor(rand()*n)
const games=['ma','rt','hm','wl']
for(let k of games)try{
 const dir=k==='camel'?'camel2014':k==='ds'?'deep-sea-rooms':k+'-rooms'
 const path=D+(['lt','un','pkm','hm'].includes(k)?'stage/':'data/')+dir+'/'
 const name=fs.readdirSync(path).filter(x=>x.endsWith('.json')).at(-1),f=JSON.parse(fs.readFileSync(path+name)),ps=f.players||[],ids=ps.map(p=>p.id)
 let seat=0,action=null
 delete f.party;delete f.partyManaged;delete f.partyHostId
 if(k==='wl'){let wl=await import('../../packages/woodland/src/engine.ts'),wb=await import('../../packages/woodland/src/bot.ts'),s=f.state;for(let i=0;i<205;i++){let a=wl.waiting(s)[0];if(a===undefined)break;let t=s.players[a].trees,filled=t.flatMap(x=>Object.values(x.slots).flat()).length;if(filled>=6){seat=a;console.log('animals',filled);break}let m=wb.botMove(wl.viewFor(s,a),rnd);wl.apply(s,a,m,rnd)}} if(k==='dc'){
 const dc=await import('../../packages/decrypto/src/index.ts')
 const clues=[[['珠宝','生气','轮船','电量'],['汤汁','引擎','海洋馆','哄睡']],[['耳垂','火冒三丈','渡口','充电器'],['蒸笼','关键词','跃出水面','晚安']]]
 let s=f.state
 for(let i=0;i<40;i++){
 if(s.round===2&&s.phase==='RESULT')break
 for(let j=0;j<4;j++){
 let v=dc.viewForDC(s,j),t=v.myTeam,T=v.teams[t],enc=T.encryptor===j,c
 if(v.phase==='CLUE'&&enc&&!T.clueDone)c={type:'CLUE',clues:s.codes[t].map(x=>clues[s.round-1][t][x-1])}
 else if(v.phase==='GUESS'&&!enc&&!T.done.decode)c={type:'GUESS',kind:'decode',guess:s.codes[t]}
 else if(v.phase==='GUESS'&&v.needIntercept&&!T.done.intercept)c={type:'GUESS',kind:'intercept',guess:t?s.codes[0]:[1,2,3]}
 else if(v.phase==='RESULT'&&s.round===1&&!v.nextReady.includes(j))c={type:'NEXT_ROUND'}
 if(c)s=dc.reduceDC(s,{...c,seat:j,seq:s.seq[j]+1})
 }
 }
 console.log('dc',s.round,s.phase);f.deadline=Date.now()+120000;f.state=s
}
 if(k==='mq'){f.state=LOOKS['亮面具4']().s;console.log(f.state.phase)}
 if(k==='hm'){
 let s=createHm(ids,{side:f.side,spirits:!!f.spirits,pulse:false,trex:false,sanctuaries:false,sprites:false},rand)
 for(let i=0;i<380&&s.phase==='playing';i++){
 let m=hmBotStep(s);if(s.players[s.active].cube.filter(x=>x!==null).length>=3||s.players[s.active].turns>=12){seat=s.active;action=m;break}
 s=applyHm(s,ids[s.active],m)
 }
 f.state=s;f.turnAt=Date.now();console.log(s.players.map(p=>p.turns))
 }
 if(k==='pkm'){
 f.party=false;let s=pk.createPkmGame(ids,{firstPlayerId:ids[0]})
 for(let i=0;i<100;i++){
 let p=s.turnPlayerId,m=pk.choosePkmAutoAction(s,p)
 if(!m)break
 if(i>37&&/evolve|capture/i.test(m.type)){seat=ids.indexOf(p);action=m;break}
 s=pk.applyPkmAction(s,p,m)
 }
 f.state=s;f.match=1;f.deadline=Date.now()+100000
 }
 if(k==='un'||k==='ma'||k==='lt'){
 let r=k==='ma'?new MARoom(f):k==='lt'?new LTRoom(f):new UNRoom(f)
 if(k==='un')f.rules.stack=true;if(k==='un')r.lobby(ps[0].token,{type:'START'})
 ps.forEach(p=>p.bot=true)
 for(let i=0;i<420;i++){
 if(k==='ma'){
 if(r.state.race?.finishers?.length){console.log(r.state.race.finishers);break}
 if(!r.botStep())break
 }else{
 let c=r.autoMove(Date.now()+i*100)
 if(!c)break
 if(k==='lt'&&c.type==='CALL'){action=c;seat=c.actor;f.deadlineHold={at:f.commands.length,until:Date.now()+180000};break}
 r.commit(c)
 if(k==='un'&&i>4&&r.state.pending>=2){seat=r.state.turn;break}
 }
 }
 ps.forEach(p=>delete p.bot)
 console.log(k,r.state.phase,f.commands.length)
 }
 if(k==='rt'){
 f.party=false;let s=rt.create(ps.length,789,{map:0,rounds:20})
 for(let i=0;i<400;i++){
 let a=rt.waiting(s)[0];if(a===undefined)break
 let m=rt.botAct(s,a);if(i>25&&s.pend?.k==='rent'){seat=a;break}
 if(rt.apply(s,a,m))break
 }
 f.state=s;console.log('rt',s.round,s.pend?.k,s.players.map(x=>x.cash))
 }
 if(k==='camel'){
 let s=cu.start(f.names.length,0,rnd,{edition:2})
 for(let i=0;i<11;i++){let a=s.turn;s=cu.play(s,a,'roll',rnd)}
 f.state=s;seat=s.turn;console.log('camel',s.version)
 }
 if(k==='ds'){
 let s=f.game
 for(let i=0;i<20;i++){
 if(s.phase==='draft'){if(!sea.move(s,s.turn,'accept',''))break}
 else if(s.phase==='play'){if(s.trick.length===s.n-1)break;if(!s.hands[s.turn].some(c=>sea.move(s,s.turn,'play',c)))break}
 else break
 }
 seat=s.turn;console.log('ds',s.phase,s.trick)
 }
 const code=name.split('.')[0]
 f.updatedAt=Date.now()
 fs.mkdirSync(out+dir,{recursive:true})
 fs.writeFileSync(out+dir+'/'+name,JSON.stringify(f))
 manifest[k]={dir,code,seat,action}
 console.log(k,seat,JSON.stringify(action)?.slice(0,120))
}catch(e){console.log(k,e.stack.slice(0,210))}
fs.writeFileSync(D+'mid.json',JSON.stringify(manifest))
