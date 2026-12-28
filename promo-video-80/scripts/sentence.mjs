import fs from 'node:fs'
import {WMRoom} from '../../apps/server/src/wm-rooms.ts'
let d='promo-video-80/.tmp/mid/wm-rooms/',p=d+fs.readdirSync(d)[0],f=JSON.parse(fs.readFileSync(p))
f.commands=[];f.gameRules={...f.gameRules,chi:'all',multiHu:false};f.rules=f.gameRules
let sentences=['我说你今天怎么还不来和我一起玩','我和你今天一起去玩一个新游戏','你今天要不要和我一起去看电影','今天我们一起去看一场好电影吧','我今天不想上班只想和你在一起','我今天不想上班只想在家玩游戏','你说我们今天要不要一起去吃饭','我今天没有上班在家和你玩游戏','我和你在一起的时候真的很开心','你今天为什么不和我一起去上学','你今天怎么一个人来这里找我了','你今天晚上要不要来我家里吃饭','我今天一定要和你一起出去玩了','我真的不知道你为什么这么好看','你今天怎么不和我们一起出去玩'].filter(x=>x.length===14)
for(let seed=14;seed<15000;seed++){
 f.seed=seed;f.commands=[];let r=new WMRoom(f),s=r.state,deck=[...s.players.flatMap(p=>p.hand),...s.wall]
 let target=sentences.find(t=>[...t].every(x=>deck.some(y=>y.ch===x))&&[...t].filter(x=>deck.filter(y=>y.ch===x).length<t.split(x).length-1).length<=2)
 if(!target)continue
 let a=0,act=(actor,type,b)=>{r.commit({type,actor,now:Date.now()+f.commands.length,...b});s=r.state}
 for(let j=0;j<130&&s.phase==='TURN';j++){
 let i=s.turn,hand=s.players[a].hand,left=[...hand],fills={},order=[],need=[]
 for(let [j,c] of [...target].entries()){
 let x=left.find(t=>t.ch===c&&t.k==='c')||left.find(t=>t.k==='b')
 if(!x){need.push(c);continue}if(x.k==='b')fills[x.id]=c;order.push(x.id);left.splice(left.indexOf(x),1)}
 if(!need.length){
 act(a,'DECLARE',{decl:{mode:'sentence',order,fills,punct:Array.from(target,(_,j)=>j===13?'！':'')}})
 for(let i=1;i<4&&s.phase==='VOTE';i++)act(i,'VOTE',{agree:true})
 console.log(seed,target,s.phase,f.commands.length);fs.writeFileSync(p,JSON.stringify(f));process.exit()}
 let take=t=>need.includes(t.ch)||t.k==='b',x=i===a?left[0]:s.players[i].hand.find(take)||s.players[i].hand[0]
 act(i,'DISCARD',{tile:x.id})
 for(let b=1;b<4&&s.phase==='CLAIM';b++){let q=(i+b)%4;act(q,'CLAIM',{response:q===a&&take(x)?'CHI':b===1?'DRAW':'PASS'})}
 }
}
console.log('no result')