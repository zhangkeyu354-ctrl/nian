import fs from 'node:fs'
import {randomInt,randomUUID,createHash} from 'node:crypto'
const D='promo-video-80/.tmp/',out=D+'mid/',manifest=JSON.parse(fs.readFileSync(D+'mid.json'))
const pkg=(x,y='index')=>import('../../packages/'+x+'/src/'+y+'.ts')
for(let k of process.argv.slice(3))try{
 let dir=k+'-rooms',name=manifest[k]?.code+'.json',path=[out,D+'data/',D+'stage/'].map(p=>p+dir+'/').find(p=>fs.existsSync(p)&&fs.readdirSync(p).some(x=>x.endsWith('.json')))
 if(!fs.existsSync(path+name))name=fs.readdirSync(path).filter(x=>x.endsWith('.json')).at(-1)
 let f=JSON.parse(fs.readFileSync(path+name)),s=f.state,ps=f.players,n=ps.length,seat=0,now=Date.now(),tokens
 if(k==='ca'){
 let {chooseCaAutoAction,publicView,applyAction}=await pkg('shared','ca/engine')
 for(let j=0;j<41;j++){let a=chooseCaAutoAction(publicView(s));s=applyAction(s,s.activeSeatId,a);f.version++}
 }
 if(k==='uc'){
 let {applyUc}=await pkg('undercover','engine')
 for(let i of s.ids)applyUc(s,i,{type:'READY',match:s.match,round:s.round,step:s.step},now,false)
 for(let text of ['常常要请人来帮忙','家具得重新摆','开销有点大','要提前联系师傅'])if(s.phase==='clue')applyUc(s,s.order[s.cursor],{type:'CLUE',text,match:s.match,round:s.round,step:s.step},now,false)
 }
 if(k==='we'){
 let {applyWe,tickWe}=await pkg('werewords','engine'),a=(i,type,o)=>applyWe(s,i,{type,match:s.match,...o},now,randomInt)
 a(s.mayor,'PICK_WORD',{index:0});tickWe(s,now+95000,randomInt)
 for(let [j,text] of ['是吃的吗','是纸做的吗','上面有字吗','是证书吗'].entries()){
 a(s.seats.filter(x=>x!==s.mayor)[j%(n-1)],'ASK',{text})
 a(s.mayor,'ANSWER',{line:s.lines.at(-1).n,token:['no','yes','yes','close'][j]})}
 seat=s.seats.indexOf(s.mayor)
 }
 if(k==='xb'){let {act}=await pkg('xiabaiwang','engine');s=act(s,s.guesser,{type:'GUESS',target:s.truth,round:s.round})}
 if(k==='cz'){s.deadline=now+2000000;
 let {actCz}=await import('../../apps/server/src/cz-engine.ts')
 for(let i=0;i<n;i++){let a=actCz(s,i,{type:'CLUES',round:s.round,clues:[['来','答'],['院','法'],['小','象'],['业','品'],['旗','王'],['高','短']][i]},now,()=>{});if(a?.phase)s=a}
 }
 if(k==='ld'){
 let {apply,open}=await pkg('landmarks','engine')
 for(let word of ['沙漠','绿洲','仙人掌','果汁','海岛','船帆','港湾','罗盘','藏宝图']){
 apply(s,s.navs[s.turn],{type:'CLUE',word});let cell=s.cells.findIndex((x,i)=>open(s,i)&&!['trap','exit','curse'].includes(x))
 apply(s,s.leads[s.turn],{type:'PLACE',cell});if(s.phase==='over')break
 }
 }
 if(k==='avalon'||k==='quest'){
 let e=(await import('../../apps/server/src/arthur-engines.ts'))[k+'Rules'],a=(i,type,o={})=>s=e.apply(s,i,{type,...o})
 let team=ps.map((_,j)=>j).slice(0,e.view(s,0).size)
 a(s.leader,'PROPOSE',{team,magic:team.at(-1)})
 if(k==='avalon'){for(let i=0;i<n;i++)a(i,'VOTE',{approve:i!==2})}
 else for(let i of team){try{a(i,'MISSION',{fail:true})}catch{a(i,'MISSION',{fail:false})}}
 }
 if(k==='dm'){
 let {reduceDM,actorsDM}=await pkg('dying-message')
 for(let i=0;i<10;i++){let id=actorsDM(s)[0],c={KILLER_SELECTION:{type:'KILL',targets:[s.players[0].id]},VICTIM_EVIDENCE:{type:'TRUE',cards:s.pool.slice(0,s.evidenceGroups[0]?.count||2)},KILLER_FAKE_EVIDENCE:{type:'FAKE',cards:s.pool.slice(-2)},INFO:{type:'INFO_ACK'}}[s.phase]
 if(!c)break;s=reduceDM(s,id,c,now);f.version++}seat=2
 }
 if(k==='cs'){
 let {reduceGame}=await pkg('crime-scene','game')
 let act=(type,o)=>s=reduceGame(s,{type,seat:s.forensicSeat,...o},now,Math.random)
 act('start',{location:s.locationOptions[0]})
 for(let i=0;i<10&&!s.board;i++){now+=200000;act('tick')}
 if(s.board)for(let tile of s.board.tiles.slice(0,5))act('mark',{tile,option:randomInt(6)})
 seat=s.forensicSeat
 }
 if(k==='wt'){
 let {createWitchTown}=await pkg('witch-town')
 s=createWitchTown({players:ps.map(({id,name})=>({id,name})),countsProfile:'candidate-59',allowCandidateCounts:true},Math.random)
 tokens=ps.map(p=>{let t=randomUUID();p.tokenHash=createHash('sha256').update(t).digest('hex');return t})
 }
 f.state=s;f.updatedAt=now;if('party' in f)f.party=false
 console.log(k,s.phase,s.turn?.number||s.turn?.seat||s.turn||'',s.steps?.length,s.board?.tiles?.length)
 fs.mkdirSync(out+dir,{recursive:true});fs.writeFileSync(out+dir+'/'+name,JSON.stringify(f))
 manifest[k]={dir,code:name.split('.')[0],seat,tokens}
}catch(e){console.log(k,e.stack.slice(0,155))}
fs.writeFileSync(D+'mid.json',JSON.stringify(manifest))