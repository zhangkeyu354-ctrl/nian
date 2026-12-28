import {nextSSAction} from './soda.ts'
export async function play(k,f,r){
let pkg={jx:'jinxo',hw:'hua-wu-yu',nd:'naodong-scale',ss:'soda-smugglers',sc:'so-clover',md:'miao-dian'}[k]
let m=await import('../../packages/'+pkg+'/src/index.ts'),K=k.toUpperCase(),s=f.state,n=f.players.length
let view=i=>m['viewFor'+K](s,i),act=(seat,type,o={})=>{s=m['reduce'+K](s,{seat,type,seq:s.seq[seat]+1,...o});f.version++}
if(k==='ss')for(let j=0;j<24;j++){
 let {seat,action}=nextSSAction(f.players.map((p,i)=>({view:view(i)})))
 s=m.reduceSS(s,{...action,actor:seat,seq:(s.seq[seat]??0)+1,now:Date.now()});f.version++
 if(s.phase==='ROUND_END'&&s.round>=2)break
}
if(k==='jx'){
 let words=['烧麦 虾饺 豆沙包 小笼包 奶黄包 凤爪','黑猫警长 名侦探柯南 葫芦娃 大闹天宫 哪吒闹海 宝莲灯','香菜 辣椒 葱花 大蒜 花椒 生姜']
 for(let j=0;j<150;j++){
 let i=s.active,v=view(0)
 if(s.phase==='CHOOSE')act(v.chooser,'CHOOSE_TOPIC',{index:[0,2,1].find(a=>v.topics?.[a]&&!s.boards[0].some(x=>x?.text===words[a].split(' ')[0]))??0})
 else if(s.phase==='WRITE'){
 for(i=0;i<n;i++){
 if(!words[s.topicIndex])break;let free=s.boards[i].map((x,i)=>x?-1:i).filter(x=>x>=0),choices=(["烧麦 虾饺 豆沙包 小笼包 奶黄包 凤爪","蓝色 橙色 红色 绿色 紫色 黄色",s.topics.at(-1).includes("猫")?"水杯 笔筒 手机 遥控器 花瓶 钥匙":"变身 变大 消失 开门 飞起来 隐身"][s.boards[i].filter(Boolean).length/3|0]||words[s.topicIndex]).split(" ")
 act(i,'SUBMIT',{answers:free.slice(0,3).map((cell,j)=>({cell,text:choices[(i+j)%6]}))})}
 }else if(s.phase==='CALL'){if(s.boards[0].every(Boolean)&&s.boards[0].filter(x=>x.mark!=='open').length>=2)break
 let cell=view(i).callable[0];if(cell==null)act(i,'PASS_CALL');else act(i,'CALL',{cell})}
 else if(s.phase==='MATCH'){let c=v.call;if(c.awaitConfirm)act(c.seat,'CONFIRM');else{let j=s.players.findIndex((_,a)=>a!==c.seat&&!c.done.includes(a)),cell=s.boards[j].findIndex(x=>x&&x.mark==='open'&&x.text===c.text);act(j,'CLAIM',{cell:cell<0?null:cell})}}
 else if(s.phase==='ROUND_END')break
 else s=m.timeoutJX(s)
 }
}
if(k==='nd'){
 let i=s.captain;act(i,'CHOOSE_TOPIC',{topicId:view(i).choices[1].id})
 for(let j=0;j<n;j++)if(j!==i)act(j,'SUBMIT_ANSWER',{text:['一枚硬币','一支口红','一包纸巾','一瓶墨水'][j]})
 act(i,'LOCK_ORDER',{order:s.order})
 while(s.phase==='REVEAL')act(i,'REVEAL_NEXT')
}
if(k==='hw'){
 let i=s.storyteller;act(i,'TELL',{clue:'深夜来信',...(s.variant==='party'?{}:{card:view(i).hand[0]})})
 for(let j=0;j<n;j++)if(view(j).canSubmit)act(j,'SUBMIT',{cards:view(j).hand.slice(0,view(j).submitCount)})
 for(let j=0;j<12&&s.phase==='VOTE';j++)s=m.timeoutHW(s)
}
if(k==='sc'){
 for(let i=0;i<n;i++)for(let j=0;j<4;j++)act(i,'CLUE',{leaf:j,text:['晚霞','浪花','开学','探险'][j]})
}
if(k==='md'){
 let i=s.describer;act(i,'PICK',{index:0});console.log('word',JSON.stringify(s.chosen).slice(0,100));act(i,'CLUE',{text:'夜晚'})
}
f.state=s;console.log(k,s.phase,s.round,JSON.stringify(s.boards?.[0]||s.answers||s.clues||s.table)?.slice(0,170))
}