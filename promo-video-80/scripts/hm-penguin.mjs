import {createHm,applyHm,settleCells,card,cardCapacity,boardCells} from '../../packages/shared/src/hm/engine.ts'
import {hmBotStep} from '../../packages/shared/src/hm/bot.ts'
import fs from 'node:fs'
const D='promo-video-80/.tmp/',f=JSON.parse(fs.readFileSync(D+'mid/hm-rooms/VVFZ.json')),ids=f.players.map(p=>p.id)
let found=[]
for(let seed=1;seed<40;seed++){
 let v=seed*3257,rand=()=> (v=v*16807%2147483647)/2147483647
 let s=createHm(ids,{side:f.side,spirits:false},rand),moves=[]
 for(let j=0;j<340&&s.phase==='playing';j++){
 const a=s.active,p=s.players[a],m=hmBotStep(s,rand)
 const next=applyHm(s,ids[a],m,rand)
 if(m.type==='place'&&p.turns>=3){
 for(const h of p.held){
 const q=next.players[a],cells=settleCells(q,h.id)
 if(!cells.length||settleCells(p,h.id).length)continue
 if(h.id!==20 || h.placed+1>=cardCapacity(h.id))continue;const animal=card(h.id)
 for(const cell of cells){
 const xy=boardCells(f.side),dist=i=>Math.abs(xy[i].q-2)+Math.abs(xy[i].r+xy[i].q*.5-2)
 const complete=h.placed+1===cardCapacity(h.id)
 let score=Number(complete)*7+Math.min(8,p.turns)+3*(cell===m.cell)-dist(cell)*2-dist(m.cell)+Math.min(4,p.cube.filter(x=>x!==null).length)+Number(/熊|狐|鹿|兔|猫|松鼠|猴|鹦鹉|浣熊|翠鸟/.test(animal.zh))*3
 found.push({score,seed,j,s,m,cell,id:h.id,name:animal.zh,complete,pattern:animal.pattern,moves:[...moves]})
 }
 }
 }
 moves.push(m);s=next
 }
 if(found.length>=4)break
}
found.sort((a,b)=>b.score-a.score)
fs.writeFileSync(D+'hm-penguins.json',JSON.stringify(found.slice(0,20)))
for(const [i,x] of found.slice(0,10).entries())console.log(i,x.name,x.score,x.seed,x.j,x.s.players[x.s.active].held,x.s.players[x.s.active].cube,x.s.players[x.s.active].board,x.m.cell,x.cell,x.s.turn.hand,x.s.players[x.s.active].turns,JSON.stringify(x.pattern))


