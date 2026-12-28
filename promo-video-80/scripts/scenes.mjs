import fs from 'node:fs'
import * as az from '../../packages/shared/src/az/index.ts'
import * as lv from '../../packages/las-vegas/src/engine.ts'
import * as lvbot from '../../packages/las-vegas/src/bot.ts'
import * as dy from '../../packages/collect/src/engine.ts'
import {kindOf,CROC,BASE_OPTS} from '../../packages/collect/src/data.ts'
import {choose} from '../../packages/collect/src/bot.ts'
import * as wl from '../../packages/woodland/src/engine.ts'
import * as wb from '../../packages/woodland/src/bot.ts'
import {GMRoom} from '../../apps/server/src/gm-rooms.ts'
import {botMove} from '../../packages/splendor/src/bot.ts'
const D='promo-video-80/.tmp/',dir=D+'stage/',manifest={}
let seed=7231
const rnd=n=>{seed=seed*16807%2147483647;return Math.floor(seed/2147483647*n)}
function load(k){let x=D+'data/'+k+'-rooms/';return JSON.parse(fs.readFileSync(x+fs.readdirSync(x).filter(s=>s.endsWith('.json')).at(-1)))}
function store(k,file,seat,m,extra={}){
 const path=dir+k+'-rooms/'
 fs.mkdirSync(path,{recursive:true})
 file.updatedAt=Date.now()
 if(file.clock&&k==='az')file.clock={}
 fs.writeFileSync(path+file.code+'.json',JSON.stringify(file))
 manifest[k]={code:file.code,seat,m,...extra}
 console.log(k,seat,JSON.stringify(m).slice(0,155))
}
const tasks={
 dy(){
 let file=load('dy')
 for(let j=0;j<80;j++){
 let s=dy.setup(4,BASE_OPTS,rnd)
 for(let i=0;i<350&&s.step!=='over';i++){
 if(s.step==='round'){dy.nextRound(s,rnd);continue}
 if(s.step==='power'&&kindOf(s.played)===CROC&&s.rows.every(r=>r.length>=3)&&Math.max(...s.rows.map(r=>r.length))>=6){
 file.state=s;const target=(s.active+1)%4
 const m={type:'BITE',card:s.rows[target][1],deck:0}
 dy.apply(structuredClone(s),s.active,m)
 console.log(s.rows.map(r=>r.length))
 return store('dy',file,s.active,m)
 }
 dy.apply(s,s.active,choose(dy.viewFor(s),s.active,rnd))
 }
 }
 },
 az(){
 let file=load('az'),s=file.state
 for(let i=0;i<250&&s.phase==='playing';i++){
 let a=az.waitingAz(s)[0],m=az.botAz(s,a,'normal'),t=az.applyAz(s,a,m)
 if(s.round>=4&&t.round!==s.round){
 console.log('round',s.round,JSON.stringify(t.events).slice(0,170))
 file.state=s;return store('az',file,a,{type:'PLAY',move:m})}
 s=t
 }
 },
 gm(){
 let file=load('gm');file.commands=file.commands.slice(0,47);file.stage='game';file.scored=false;let r=new GMRoom(file)
 for(let i=0;i<110;i++){
 let s=r.state,a=s.turn,m=botMove(s,a,()=>rnd(1000)/1000)
 if(i<2)console.log(m);if(i>4&&m.type==='BUY'){let {actor,...command}=m;return store('gm',file,a,{...command,version:file.commands.length})}
 r.commit(m,Date.now())
 }
 },
 lv(){
 let file=load('lv'),s=file.state
 for(let i=0;i<260;i++){
 let a=lv.waiting(s)[0],m=lvbot.botMove(lv.viewFor(s,a),a)??lvbot.safeMove(s,a),prev=structuredClone(s)
 lv.apply(s,a,m,rnd)
 if(s.events.some(e=>e.t==='payday')){console.log(s.events.map(e=>e.t));file.state=prev;return store('lv',file,a,m)}
 }
 },
 wl(){
 let file=load('wl'),s=file.state
 for(let i=0;i<180;i++){
 let a=wl.waiting(s)[0],v=wl.viewFor(s,a),m=wb.botMove(v,rnd)
 if(i>=61&&a===0)return store('wl',file,a,m)
 wl.apply(s,a,m,rnd)
 }
 }
}
for(let [k,fn] of Object.entries(tasks))try{fn()}catch(e){console.log(k,e.stack.slice(0,320))}
fs.writeFileSync(D+'scenes.json',JSON.stringify(manifest))
