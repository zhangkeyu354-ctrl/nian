try{muted=localStorage.mzQuiet==='1';volume()}catch{}
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const short=n=>esc(Array.from(n.replace(/^电脑·/,'')).slice(0,3).join(''))
let me=0,send,party=false,snap,locked=false,prior='',nonce=0,deadline=0,errTimer,online=false
const seat=i=>(i+Math.max(me,0))%N
const local=i=>i<0?-1:(i+N-Math.max(me,0))%N
const btn=(type,label,more='',look='')=>`<button class="btn ${look}" data-action="${type}" ${more}>${label}</button>`
const say=(x,sticky=false)=>{clearTimeout(errTimer);$('#msg').textContent=x;if(!sticky)errTimer=setTimeout(()=>$('#msg').textContent='',3400)}
// 候场时上一下还没回音又点了别的（改完玩法马上发牌），排在后面接着做，不能悄悄丢掉；同一个按钮连点只算一次
let doing='',queued=null
async function go(a){
 if(locked){if(!snap?.view&&(a.type!==doing||a.type==='SETTINGS'))queued=a.type==='SETTINGS'&&queued?.type==='SETTINGS'?{...a,settings:{...queued.settings,...a.settings}}:a;return}
 locked=true;doing=a.type
 let error
 try{error=await send(a);if(error)say(error)}
 catch{say('没有收到回音，请重试');error=true}
 finally{locked=false;doing=''}
 const next=queued;queued=null
 if(next&&!error)go(next)
}
$('#bs').onclick=()=>window.openMenu?.()
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-action]')
 if(!b)return
 const {action:type,target}=b.dataset
 if(type==='COPY'){
 try{await navigator.clipboard.writeText(parent.location.href);say('链接已复制')}catch{say('把房号 '+snap.code+' 告诉朋友')}
 return
 }
 const input=$('input')
 if(input&&!input.value.trim()&&['BIND','JOIN','SEND'].includes(type)){input.focus();return}
 if(type==='LOAD'){prior='';paint(snap,party,online,'','',send);return}
 await go({type,name:input?.value,text:input?.value,target:type==='TARGET'?Number(target):target})
})
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing&&e.target.matches('input'))e.target.parentElement.querySelector('[data-action]')?.click()})
document.addEventListener('pointerdown',()=>{if(!ctx&&!muted)sound(1)})
const options={
 edition:['牌库','隐姓埋名要自己给图起名。混合只混基础和流行文化。',{base:'基础版',pop:'流行文化',incognito:'隐姓埋名',mixed:'混合'}],
 holding:['每人几件','最前面那件先送。两人固定两件。',{1:'一件',2:'两件',3:'三件'}],
 color:['箭头','只用一种颜色，更难记。',{all:'黑白都用',black:'只用黑色',white:'只用白色'}],
 any:['万向牌','可以送给任意一位其他玩家。',{false:'不加',true:'加入'}],
 nameMode:['起名','普通记首名，必须改名时旧名不能再用。',{fixed:'普通',optionalRename:'可以改名',mustRename:'必须改名'}],
 speech:['怎么说','开口说时由大家判断对错。隐姓埋名还是先打字取名。',{false:'打字',true:'开口说'}],
 limit:['倒计时','写吊牌 60 秒，收不收 30 秒。',{true:'限时',false:'不限'}],
 series:['打几局','系列赛每人先手一次，最后加总罚牌。',{false:'一局',true:'系列赛'}]
}
menu.onchange=e=>{
 const field=e.target.name
 if(!(field in options))return
 const value=e.target.value
 go({type:'SETTINGS',settings:{[field]:field==='holding'?Number(value):['true','false'].includes(value)?value==='true':value}})
}
function lobby(host,nickname){
 const r=snap.settings,scroll=menu.scrollTop,open=$('details')?.open
 const people=snap.players.map((p,i)=>`<div>${art(A.hats[i])}<span title="${esc(p.name)}">${short(p.name)} · ${p.bot?'电脑':!p.online?'离线':p.host?'房主':i===me?'你':'已到'}</span>${host&&p.bot?'<button class="plain" data-action="REMOVE_BOT" data-target="'+p.id+'">撤</button>':''}</div>`).join('')
 const controls=Object.entries(options).map(([key,[label,tip,choices]])=>{
 if(key==='any'&&!['mixed','pop'].includes(r.edition)||key==='nameMode'&&r.edition!=='incognito')return ''
 return `<label>${label}<select name="${key}" ${!host||key==='holding'&&N===2?'disabled':''}>${Object.entries(choices).map(([v,t])=>'<option value="'+v+'" '+(String(key==='holding'&&N===2?2:r[key])===v?'selected':'')+'>'+t+'</option>').join('')}</select></label><p>${tip}</p>`
 }).join('')
 const input=$('#nickname')?.value||nickname
 menu.innerHTML=`<article><h1>${party?'等你发牌':'房号 '+snap.code}</h1>
 ${!party?'<button class="plain" data-action="COPY">复制邀请链接</button>　<a href="/" target="_top">大厅</a>':''}
 <div class="guests">${people}</div>
 ${me<0&&!party?'<label>怎么称呼你</label><div><input id="nickname" maxlength="12" autocomplete="nickname" value="'+esc(input)+'">'+btn('JOIN','坐下')+'</div>':`
 <div class="row">${host&&N<8?btn('ADD_BOT','加电脑'):''}${host?btn('START','发牌',snap.problem?'disabled':''):'等房主发牌'}</div>
 <p>${snap.problem}</p>
 <details ${open?'open':''}><summary>选玩法 · ${options.edition[2][r.edition]} · ${N===2?2:r.holding} 件</summary>${controls}</details>`}
 </article>`
 menu.scrollTop=scroll
}
/** 谁掉线了、谁由电脑代打：写在名字那里，不重画操作区，打到一半的字不会没 */
function people(){
 if(!G)return
 for(const [i,e] of [...$('#seats').children].entries()){
 const p=snap.players[seat(i)],away=!p.bot&&(p.auto||!p.online)
 e.classList.toggle('away',away)
 e.children[1].textContent=away?(p.auto?'电脑代打':'掉线了'):NAMES[i]
 }
}
const cached=new Map()
async function prepare(edition){
 if(cached.has(edition))return cached.get(edition)
 const task=(async()=>{
 const paths=(await (await fetch('files.json',{cache:'no-cache'})).json())
 const files=edition==='mixed'?[...paths.base,...paths.pop]:paths[edition]
 const images=await Promise.all(files.map(async file=>{
 const im=new Image();im.src='cards/'+file+'.webp';await im.decode();return im
 }))
 return images
 })()
 cached.set(edition,task)
 try{return await task}catch(e){cached.delete(edition);throw e}
}
const nodes=new Map()
function card(c){
 if(!c)return null
 const up=!!c.file
 let el=nodes.get(c.id)
 if(!el){
 el=document.createElement('div');el.className='card'+(up?'':' down');el.innerHTML='<div class="in"><div class="fc"></div><div class="fc bk"></div></div>'
 $('#cards').append(el);nodes.set(c.id,el)
 }
 // 只改变了的那一面。翻开时背面的箭头留着，翻到一半才不会先变成空白
 const face=up?c.file:[c.edition,c.color,c.direction].join()
 if(el.dataset.face!==face){
 el.dataset.face=face
 const [front,back]=el.firstChild.children
 if(up)front.innerHTML=art('cards/'+c.file+'.webp')
 else{
 const arrow=A.arrow[c.color==='black'?'b':'w']
 back.dataset.set=c.edition
 back.innerHTML=c.direction==='any'?[0,90,180,270].map(a=>'<img alt="" style="position:absolute;width:54px;height:54px;transform:rotate('+a+'deg) translateX(30px)" src="'+arrow+'">').join(''):art(arrow)
 }
 }
 const any=c.direction==='any'
 return {...c,up,el,dir:any?0:c.direction==='left'?1:-1}
}
function table(v){
 const old=G
 NAMES=Array.from({length:N},(_,i)=>seat(i)===me?'你':short(snap.players[seat(i)].name))
 if(!old||old.round!==v.round||old.match!==snap.match){
 nodes.clear();$('#cards').innerHTML='<div class="deck"></div><div class="cap"></div>';$('#seats').innerHTML=''
 }
 const active=new Set([...v.hands.flat(),...v.pen.flat(),v.fly,v.top].filter(Boolean).map(x=>x.id))
 for(const [id,e] of nodes)if(!active.has(id)){e.remove();nodes.delete(id)}
 const reorder=rows=>NAMES.map((_,i)=>rows[seat(i)].map(card))
 G={match:snap.match,round:v.round,count:v.shop,hold:reorder(v.hands),pen:reorder(v.pen),shop:v.top?[card(v.top)]:[],from:local(v.from),to:local(v.to),fly:card(v.fly),mode:v.phase==='bind'?'write':v.phase,say:v.claim}
 $('#say').textContent=v.phase==='named'?'它叫'+v.claim:['reveal','judge','appeal','vote'].includes(v.phase)?(v.fly.name?'这是'+v.fly.name:v.named?'它叫'+v.named:'看这张图'):''
 draw()
 if(old?.fly?.up&&G.fly&&!G.fly.up&&!matchMedia('(prefers-reduced-motion:reduce)').matches)G.fly.el.animate?.([{opacity:.4,scale:'.15 1'},{opacity:1,scale:'1 1'}],{duration:310})
 if(!old&&v.phase==='memo'&&!matchMedia('(prefers-reduced-motion:reduce)').matches)G.hold.flat().forEach((c,i)=>c.el.animate?.([{transform:'translate('+L.shop[0]+'px,'+L.shop[1]+'px) scale(.35)'},{transform:c.el.style.transform}],{duration:260,delay:i*90,fill:'backwards'}))
 for(const [i,e] of [...$('#seats').children].entries())e.classList.toggle('hit',v.phase==='penalty'&&i===local(v.loser))
 $('#tag').className=$('#say').className=''
 if(v.claim&&v.to>=0)tag()
 if(['reveal','judge','appeal','vote'].includes(v.phase)){
 $('#say').className='on'
 }
 if(v.phase==='named')$('#say').className='on'
}
const who=seats=>seats.length>3?'其他人':seats.map(i=>nm(local(i))).join('、')
function controls(v,host){
 const mine=v.waiting.includes(me),from=nm(G.from),to=nm(G.to)
 const form=(title,type,label)=>'<div class="st">'+title+'</div><div class="row"><input maxlength="12" placeholder="这是……" autocomplete="off" enterkeyhint="send">'+btn(type,label,'','send')+'</div>'
 const pick=(title,a,b)=>'<div class="st">'+title+'</div><div class="row">'+btn('YES',a)+btn('NO',b)+'</div>'
 const text=esc(v.claim)
 let html=''
 switch(v.phase){
 case 'memo':html=mine?'<div class="st">先记住每个人的礼物</div>'+btn('READY','记住了'):'等'+who(v.waiting)+'记好';break
 case 'show':html=from+'拿到'+(v.fly.name||'新礼物');break
 case 'bind':html=mine?form('看图，给它取个名字','BIND','取名'):from+'在取名';break
 case 'named':html=from+'叫它「'+text+'」';break
 case 'choose':html=mine?'<div class="st">万向牌，送给谁？</div><div class="targets">'+NAMES.slice(1).map((n,i)=>btn('TARGET',n,'data-target="'+seat(i+1)+'"')).join('')+'</div>':from+'在选收礼人';break
 case 'write':html=!mine?from+'正在送给'+to:snap.settings.speech?'<div class="st">告诉'+to+'这是什么</div>'+btn('SEND','说完了，送出'):form('送给'+to+'，这是什么？','SEND','送出');break
 case 'offer':html=mine?'<div class="st">'+from+(snap.settings.speech?'送来的礼物':'说这是'+text)+'</div><div class="row">'+btn('ACCEPT','收下')+btn('DENY',snap.settings.speech?'这不是！':'这不是'+text+'！','style="font-size:'+Math.max(15,Math.min(22,Math.floor((((L.p.width??L.W-28)-9)*.6-22)/(Array.from(v.claim).length+4))))+'px"','no')+'</div>':to+'在想要不要信';break
 case 'pause':html=to+'不信，翻开看看';break
 case 'reveal':html=v.right===null?'说得像吗？':v.right?to+'冤枉了'+from:from+'说错了';break
 case 'judge':html=mine?pick('这说法算对吗？','算他对','他说错了'):'等'+to+'判断';break
 case 'appeal':html=mine?pick('对方说你说错了','认了','不服'):'等'+from+'回应';break
 case 'vote':html=mine?pick('你觉得说得像吗？','算他对','他说错了'):'等'+who(v.waiting)+'投票';break
 case 'accept':html=to+'收下了';break
 case 'penalty':html=nm(local(v.loser))+'留下这张牌';break
 case 'round':html='第 '+v.round+' 局结束，准备下一局';break
 case 'end':{
 const order=v.total.map((_,i)=>i).sort((i,j)=>v.total[i]-v.total[j])
 const winners=order.filter(i=>v.total[i]===v.total[order[0]])
 $('#end').innerHTML='<div class="w">'+art(A.crown[winners[0]])+'</div><h1>'+(winners.length>3?nm(local(winners[0]))+'等 '+winners.length+' 人':winners.map(i=>nm(local(i))).join('、'))+'戴上了真帽子</h1><p>留下的牌最少</p><ol class="'+(N>5?'many':'')+'">'+order.map((i,j)=>'<li style="--i:'+j+'"><div class="h">'+art(winners.includes(i)?A.crown[i]:A.hats[i])+'</div><span>'+nm(local(i))+'</span>'+v.total[i]+' 张</li>').join('')+'</ol><div class="row">'+(!party&&host?btn('START','再来一局')+btn('LOBBY','回房间'):party?'从派对房再开一局':'等房主决定下一局')+'</div>'
 $('#end').className='on';$('#end').onclick=()=>$('#end').getAnimations({subtree:true}).forEach(a=>a.finish())
 break
 }}
 $('#p').innerHTML=html.startsWith('<')?html:'<div class="st">'+html+'</div>'
 if(mine&&deadline&&$('#p .st'))$('#p .st').insertAdjacentHTML('afterbegin','<time></time>')
 if(me<0&&v.phase!=='end'&&!party)$('#p').insertAdjacentHTML('beforeend','<div class="row"><input maxlength="12" placeholder="原昵称">'+btn('JOIN','接回座位')+'</div>')
}
setInterval(()=>{const t=$('#p time');if(t)t.textContent=Math.max(0,Math.ceil((deadline-Date.now())/1000))+' 秒'},250)
window.paint=async function paint(data,inside,connected,error,nickname,dispatch){
 send=dispatch;party=inside;online=connected
 if(!data){menu.innerHTML='<article><p>'+esc(error||'正在找座位…')+'</p>'+btn('RETRY','重新连接')+'</article>';return}
 if(!connected||error)say(error||'正在重连…',true);else if(!snap||!snap.view||!online||$('#msg').textContent==='正在重连…')say('')
 const v=data.view,r=data.settings
 snap=data;N=data.players.length;me=data.players.findIndex(p=>p.id===data.mySeat)
 const host=data.players[me]?.host
 const key=[data.version,me,data.match,data.code,v?.phase,inside].join()
 $('#bs').hidden=party||!v
 if(v&&prior===key){people();return}
 prior=key
 const mark=++nonce
 HOLD=N===2?2:r.holding;T.dataset.set=r.edition
 $('#end').className=''
 if(!v){
  G=null;menu.hidden=false;T.classList.remove('typing')
  for(const sel of ['#cards','#seats','#p','#end'])$(sel).innerHTML=''
  $('#tag').className=$('#say').className=''
  lobby(host,nickname);prepare(r.edition).catch(()=>{})
  if(!party&&me<0&&nickname&&sessionStorage.getItem('mz-sit')===snap.code){sessionStorage.removeItem('mz-sit');go({type:'JOIN',name:nickname})}
  return
 }
 if(!G){menu.hidden=false;menu.innerHTML='<article>正在拆礼物纸…</article>'}
 try{await prepare(r.edition)}catch{
  if(mark===nonce)menu.innerHTML='<article>图片没装好'+btn('LOAD','重新加载')+'</article>'
  return
 }
 if(mark!==nonce)return
 menu.hidden=true;deadline=data.left===null?0:Date.now()+data.left
 const prev=G?.mode
 table(v);controls(v,host);people()
 if(prev!==v.phase)sound(({memo:0,show:1,write:2,offer:3,reveal:v.right?4:5,accept:1,penalty:6,end:7})[v.phase]??0)
}
resize()
