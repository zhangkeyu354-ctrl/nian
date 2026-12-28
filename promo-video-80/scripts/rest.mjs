import fs from 'node:fs'
import {randomInt} from 'node:crypto'
const D='promo-video-80/.tmp/',out=D+'mid/',manifest=JSON.parse(fs.readFileSync(D+'mid.json'))
const pkg=(x,y='index')=>import('../../packages/'+x+'/src/'+y+'.ts'),server=x=>import('../../apps/server/src/'+x+'.ts')
for(let k of process.argv.slice(3))try{
 let dir=(k==='fa'?'dp':k)+'-rooms',path=[...(['wt','md'].includes(k)?[out]:[]),D+'stage/',D+'data/'].map(p=>p+dir+'/').find(p=>fs.existsSync(p)&&fs.readdirSync(p).some(x=>x.endsWith('.json')))
 let name=fs.readdirSync(path).filter(x=>x.endsWith('.json')).at(-1)
 let f=JSON.parse(fs.readFileSync(path+name)),ps=f.players,seat=0,now=Date.now(),s=f.state,r
 if('party' in f)f.party=false
 fs.mkdirSync(out+dir,{recursive:true})
 if(k==='bf'){
 let {BFRoom}=await server('bf-rooms'),{botCommand}=await pkg('boss-fighters');r=new BFRoom(f)
 for(let j=0;j<45;j++){let c=botCommand(r.state,'coop',Math.random);if(!c)break;r.commit(c)}s=r.state
 }
 if(k==='ek'){
 let {PrivateTable}=await server('private-table'),{ekRules}=await server('ek-rooms'),{ekDefaultMove}=await server('ek-assist'),a=f.table;a.party=false;ps=a.seats
 r=new PrivateTable(a.code,false,{min:2,max:10},ekRules(),v=>f.table=v,a,undefined,true)
 ps.forEach(p=>r.connect(p.token));r.dispatch(ps[0].token,r.version,{type:'START',options:{edition:'original',starter:0}})
 for(let j=0;j<22;j++){let info=r.view(ps[0].token).info,i=info.actionSeat;if(i==null)break
 let move=ekDefaultMove(info,r.automationView(i).privateZone,'bot',randomInt);if(!move)break
 r.automationAct(r.version,i,'timeout',move)}
 s=f.table;f.savedAt=now
 }
 if(k==='pq'){
 let {PqRoom}=await server('pq-rooms'),{botMove}=await pkg('petiquette','bot'),{viewFor,apply}=await pkg('petiquette','engine')
 r=new PqRoom(f,D+'sim/',()=>now);ps.forEach(p=>r.connections.set(p.id,1));r.command(f.hostId,{type:'START'},false)
 f=r.file;s=f.state
 for(let j=0;j<30&&s.phase!=='show';j++){for(let i=0;i<ps.length;i++){let m=botMove(viewFor(s,i),i,randomInt);if(m){apply(s,i,m,randomInt);f.version++}if(s.phase==='show')break}}
 }
 if(k==='cn'){
 let {CNRoom}=await server('cn-rooms')
 if(f.stage==='lobby'){r=new CNRoom(f);r.lobby(ps[0].token,{type:'START'})}
 f.startedAt=now-54000;f.commands=[];r=new CNRoom(f)
 for(let j=0;j<4;j++){
 s=r.state;let t=s.turn;r.commit({type:'GIVE_CLUE',word:['航海','花园','魔术','森林'][j],number:3,player:s.captains[t],at:now-50000+j*10000})
 for(let i=0;i<3&&r.state.phase==='guess';i++){s=r.state;r.commit({type:'REVEAL',player:s.operators[t],at:now-49000+j*10000+i*800,index:s.cards.findIndex(c=>!c.revealed&&c.role===t)})}
 if(r.state.phase==='guess')r.commit({type:'END_GUESSING',player:r.state.operators[t],at:now-45500+j*10000})
 }s=r.state
 }
 if(k==='rr'){
 let {RRRoom}=await server('rr-rooms');f.startedAt=now-11000;f.commands=[];r=new RRRoom(f,{readyMs:80,cardMs:11000,revealMs:2200});ps.forEach(p=>p.bot=true)
 for(let j=0;j<4;j++){s=r.state;if(s.phase==='over')break;r.botTick(s.deadline-1);r.tick(r.state.deadline)}
 ps.forEach(p=>delete p.bot);s=r.state
 }
 if(k==='md'){
 let {reduceMD}=await pkg('miao-dian')
 let i=s.describer;if(s.phase==='CLUE')s=reduceMD(s,{type:'CLUE',seat:i,seq:s.seq[i]+1,text:'太空'});if(s.phase==='JUDGE')s=reduceMD(s,{type:'JUDGE',correct:[(i+1)%4,(i+2)%4],seat:i,seq:s.seq[i]+1})
 f.state=s;f.deadline=now+3600000;f.version++
 }
 if(k==='wt'){
 let {reduceWitchTown}=await pkg('witch-town')
 for(let p of s.players.filter(p=>p.everWitch))s=reduceWitchTown(s,p.id,{type:'DAWN_TARGET',targetId:ps[1].id})
 f.state=s;f.version++
 }
 const oval=(x,y,w,h)=>Array.from({length:47},(_,j)=>[Math.round(x+Math.cos(j/46*6.284)*w),Math.round(y+Math.sin(j/46*6.284)*h)])
 const bunny=[oval(368,240,80,210),oval(645,246,81,210),oval(505,607,335,283),oval(355,552,24,41),oval(647,552,24,41),[[475,621],[525,621],[500,650],[475,621]],[[500,650],[500,690],[463,710],[422,687]],[[500,690],[538,712],[580,688]],[[345,665],[76,615],[334,703],[90,746]],[[677,658],[936,612],[673,697],[930,762]]]
 if(k==='di'){
 let {DIRoom}=await server('di-rooms'),{loadPromptDeck}=await server('di-deck'),{scopeOf,advance,roundOf}=await pkg('drawing-impostor','rules')
 let pack=loadPromptDeck();pack.prompts=pack.prompts.filter(p=>p.id==='DI063')
 r=new DIRoom(f,out+dir,pack);ps.forEach(p=>{r.connections.set(p.id,new Set(['live']));p.ready=true});r.start(ps[0],now);s=f.game
 now=s.until+1;advance(s,now)
 for(let [j,p] of ps.entries()){
 let id=1,draw=(points,color='#292138',width=9)=>{let z='pen'+id++;r.ink(p,scopeOf(s),{type:'stroke',id:z,stroke:z,pen:'brush',color,width,points,part:0,done:true},now+500)}
 for(let i=0;i<4;i++){
 let x=169+i*210,y=665-i*45,h=350+j*24,u=i===0? -60-28*j:0
 draw([[x,y],[x+u,y-h],[x+150+u,y-h],[x+150,y],[x,y],[x+49,y-54],[x+198,y-54],[x+150,y]],'#4479bc')
 draw([[x+150+u,y-h],[x+198+u,y-h-54],[x+198,y-54]],'#4479bc')
 draw([[x+u,y-h],[x+48+u,y-h-54],[x+198+u,y-h-54]],'#4479bc')
 draw([[x+u/2,y-h/2],[x+150+u/2,y-h/2]].map(p=>p.map(Math.round)))
 for(let b=0;b<=i;b++)draw(oval(x+44+(b%2)*56+Math.round(.7*u),y-h+59+Math.floor(b/2)*55,9,9),'#e45b71',18)
 draw(oval(x+75+Math.round(.2*u),y-74,9,9),'#292138',18)
 }}
 advance(s,s.until+1);s.until=Date.now()+3600000;r.save()
 }
 if(k==='fa'){
 let {DrawingRoom}=await server('drawing-rooms'),m=await pkg('drawing-party');r=new DrawingRoom(out+dir,f)
 ps.forEach(p=>{p.ready=true;r.connections.set(p.id,new Set(['live']))})
 s=f.game=m.startGame('fa',ps.map(({id,name})=>({id,name})),now,{wordIndex:m.WORDS.flatMap(b=>b.words).indexOf('兔子'),fakeIndex:2,optionOffset:0})
 for(let [i,line] of bunny.entries()){s=r.file.game;if(s.phase!=='DRAW')break
 s=r.file.game;let p=ps.find(a=>a.id===s.players[s.turn%s.players.length].id);r.ink(p,{scope:r.scope(),chunk:{id:'b'+i,seq:0,color:i%4,width:8,points:line.map(([x,y],j)=>[x,y,16*j]),end:true}})
 if(i<9)r.apply(p,{op:'b'+i,scope:r.scope(),action:{type:'SUBMIT'}},now+i*1500)
 }
 f=r.file;s=f.game;s.deadline=Date.now()+3600000;f.updated=now;r.save()
 }
 console.log(k,s?.phase,f.version,f.commands?.length)
 f.updatedAt=now;fs.writeFileSync(out+dir+'/'+name,JSON.stringify(f));manifest[k]={...manifest[k],dir,code:name.split('.')[0],seat}
}catch(e){console.log(k,e.stack.slice(0,175))}
fs.writeFileSync(D+'mid.json',JSON.stringify(manifest))