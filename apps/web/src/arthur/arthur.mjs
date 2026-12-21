import {questMotion,questAttemptText} from './quest-effects.mjs';
import {heraldChooser} from './quest-heralds.mjs';
import {questHands,questDossier,questPendingFists,questDraftEffects,questDossierEffects} from './quest-comic.mjs';
import {expedition} from './quest-expedition.mjs';
import {lakeView,lakeFace} from './lake.mjs';
import {comicIdentity} from './lake-comic.mjs';
import {crest,icon} from './heraldry.mjs';
const esc=(x)=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const seq=(n)=>Array.from({length:n},(_,i)=>i);
const noz=n=>String(n+1).padStart(2,'0'); const zh=['一','二','三','四','五','六','七','八','九','十'];
const roles={merlin:'梅林',assassin:'刺客',morgana:'莫甘娜',percival:'派西维尔',mordred:'莫德雷德',oberon:'奥伯伦',servant:'亚瑟的忠臣',minion:'莫德雷德的爪牙',loyal:'亚瑟的忠臣',evil:'莫德雷德的爪牙',good:'正义',clerk:'教士',cleric:'教士',duke:'公爵',morgan:'摩根勒菲',morganLeFay:'摩根勒菲',blindHunter:'盲眼猎手',troublemaker:'捣乱者',changeling:'幻形妖',apprentice:'学徒',youth:'青年',prince:'王储'};
const role=r=>roles[r]||r||'身份待揭晓';
const phaseNames={team:'组建远征队',vote:'议会表决',mission:'秘密执行',voteResult:'议会揭票',missionResult:'任务揭晓',assassinate:'最后一刺',finished:'终局',lady:'湖中仙女',questAmulet:'护身符',questLeader:'交付队长印',questFinal:'最终任务',questHunt:'猎杀',questLastChance:'最后指认',amulet:'护身符',chooseLeader:'交付队长印',finalQuest:'最终任务',lastChance:'最后指认',hunt:'猎杀',magic:'授予魔法标记'};
Object.assign(phaseNames,{handoff:'交付领袖印',amulet:'护身符查验','final-discussion':'最终议事',huntChoice:'最终议事',hunt:'猎杀指认',accuse:'两手指认',adjust:'终局改指'});
const cap=(str)=>esc(str);
// Keep the same physical seat/button/input through server updates. In particular a
// fresh snapshot must never detach the DOM target under a finger or a screen reader.
function patchChildren(parent,next){
  const keyed=n=>n.nodeType!==1?'':(n.getAttribute('data-act')||'')+'#'+(n.getAttribute('data-seat')||'')+'#'+(n.getAttribute('data-field')||'');
  for(let i=0;i<next.childNodes.length;i++){const want=next.childNodes[i],was=parent.childNodes[i];
    if(!was){parent.appendChild(want.cloneNode(true));continue;}
    if(was.nodeType!==want.nodeType||was.nodeName!==want.nodeName||keyed(was)!==keyed(want)){parent.replaceChild(want.cloneNode(true),was);continue;}
    if(was.nodeType!==1){if(was.nodeValue!==want.nodeValue)was.nodeValue=want.nodeValue;continue;}
    for(const name of was.getAttributeNames())if(!want.hasAttribute(name)&&!(was.nodeName==='DIALOG'&&name==='open'))was.removeAttribute(name);
    for(const name of want.getAttributeNames()){const value=want.getAttribute(name);if(was.getAttribute(name)!==value)was.setAttribute(name,value);}
    patchChildren(was,want);
    if(was.nodeName==='SELECT'&&was.value!==want.value)was.value=want.value;
    if(was.matches('input.qe-target-radio')&&was.checked!==want.checked)was.checked=want.checked;
  }
  while(parent.childNodes.length>next.childNodes.length)parent.lastChild.remove();
}
export function mountArthur(root){
  const template=document.createElement('template');
  const shortLandscape = matchMedia('(orientation:landscape) and (max-height:480px) and (min-width:560px)');
  const rotate=()=>paint();shortLandscape.addEventListener('change',rotate);
  let props={},v=null,screen='',draft=[],selected=null,vote=null,magic=null,notice='',pendingSig='',busy=false,roundKey='',historyIndex=-1,roleHidden=true,activeFocus='',msgTimer=0,watchdog=0,form={},stamped=-1,animPhase='',returnFocus=null;
  // Keep the pressed button alive across ACK pushes. Replacing a button after pointerdown
  // but before pointerup discards the browser's click, even if the label is identical.
  let press=null, repaintQueued=false, releaseTimer=0,motionTimer=0,questPending=null,questFailure='',questTimeout=0,questFocus=false;
  function pressStart(e){if(!v||!e.isPrimary||e.button!==0)return;const el=e.target.closest('[data-act],select,input.qe-target-radio,[href]');if(!el||!root.contains(el))return;clearTimeout(releaseTimer);press={id:e.pointerId,sig:signature(),el};}
  function release(){press=null;clearTimeout(releaseTimer);if(repaintQueued){repaintQueued=false;paint()}}
  function pressEnd(e){if(!press||press.id!==e.pointerId)return;clearTimeout(releaseTimer);releaseTimer=setTimeout(release,100);}
  function pressCancel(e){if(press?.id===e.pointerId)release()}
  function commitPress(e){if(!press)return;const local=!q()&&['role','rules','history','close','unseal','logRow','skipFinale','skipComic','historyDesk'].includes(press.el.dataset.act);const invalid=!local&&(press.sig!==signature()||props.connected===false);press=null;clearTimeout(releaseTimer);if(invalid){e.preventDefault();e.stopImmediatePropagation();repaintQueued=false;paint();return;}queueMicrotask(()=>{if(repaintQueued&&!press){repaintQueued=false;paint()}})}
  root.addEventListener('pointerdown',pressStart,true);window.addEventListener('pointerup',pressEnd,true);window.addEventListener('pointercancel',pressCancel,true);window.addEventListener('blur',release);root.addEventListener('click',commitPress,true);
  const q=()=>v?.mode==='quest',me=()=>v.me,seatName=i=>v.players?.[i]?.name||'未知席位',label=(i)=>noz(i)+' 席 · '+seatName(i);
  const eligible=i=>(v.eligible||[]).includes(i);
  const amLeader=()=>v.leader===me();const submitted=()=>v.submitted?.includes(me());
  const hasAction=()=> !submitted() && me()>=0 && props.connected!==false && !props.pending&&!busy&&!(q()&&questPending);
  const isTargetPhase=()=>['assassinate','lady','questAmulet','amulet','questLeader','chooseLeader','lastChance','questLastChance','questFinal','finalQuest','questHunt','hunt','magic','succession','investigate','hq','huntStep','lastChancePoint','finalPoint'].includes(v.phase);
  let decisionError='', outro='', finaleTimer=0,returnCard=()=>{};
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const feedback=s=>{notice=s;clearTimeout(msgTimer);paint();msgTimer=setTimeout(()=>{notice='';paint()},q()?2400:4000);};
  const canCommit=()=>q()||hasAction();
  const currentBallot=()=>{const a=v.votesHistory||[];return [...a].reverse().find(x=>x.mission===v.mission&&x.attempt===v.attempt)||null;};
  const currentMission=()=>[...(v.missions||[])].reverse().find(x=>x.mission===v.mission)||null;
  const signature=()=>[v.mode,v.phase,v.mission,v.attempt,v.leader,v.me,v.submitted?.includes(v.me),v.winner].join('|');
  function update(next){if(!next.view)return;const prev=v,wasOnline=props.connected!==false;
    const priorVersion=props.presentationVersion;
    const newerPresentation=!Number.isInteger(next.presentationVersion)||!Number.isInteger(priorVersion)||next.presentationVersion>priorVersion;
    props=next;v=next.view;const k=signature();
    if(q()&&!wasOnline&&next.connected!==false){animPhase='';root.querySelector('.qe')?.removeAttribute('data-motion');}
    if(q()&&next.connected===false&&wasOnline)cleanupFlight();
    if(q()&&questPending&&k!==questPending.scope){questPending=null;clearTimeout(questTimeout);questFocus=true;screen='';roleHidden=true;}
    if(q()&&k!==roundKey)questFailure='';
    if(q()&&questFocus&&next.connected===false)questFocus=false;
    if(prev?.phase!==v.phase)cleanupFlight();if(k!==roundKey){const first=!roundKey;animPhase=prev?.phase!==undefined&&prev.phase!==v.phase&&newerPresentation&&wasOnline&&next.connected!==false&&!document.hidden?v.phase:'';stamped=-1;roundKey=k; draft=[];selected=null;magic=null;vote=null;form={};busy=false;pendingSig='';clearTimeout(watchdog);notice='';
      if(prev?.me!==v.me||!prev||prev.mode!==v.mode){screen='';roleHidden=true}
      if(first&&next.intro&&v.phase==='team'&&v.mission===1&&v.attempt===1&&me()>=0&&v.private?.role&&!document.hidden){
        screen='role';roleHidden=true;returnFocus={act:'role'};
      }
      if(!first&&prev?.phase!==v.phase&&['review','ballot','target','questForm','magicPick'].includes(screen)){screen='';returnFocus=null;}if(!q())decisionError='';
    }
    if(!q()&&next.connected===false&&wasOnline)quietFinale(false);
    if(!q()&&prev?.phase!==v.phase){
      clearTimeout(finaleTimer);finaleTimer=0;outro='';
      if(v.phase==='finished'&&animPhase==='finished'&&!reduced.matches){
        if(Number.isInteger(v.assassinationTarget)&&v.players[v.assassinationTarget]){
          outro='strike';
        }else outro='chronicle';
      }
    }
    if((q()||!busy)&&props.error && props.error!==priorError){busy=false;pendingSig='';clearTimeout(watchdog)}priorError=props.error;
    paint();
  }let priorError;
  function unfoldFinale(){clearTimeout(finaleTimer);finaleTimer=0;if(v?.phase!=='finished')return;outro='chronicle';paint();}
  function quietFinale(repaint=true){
    clearTimeout(finaleTimer);finaleTimer=0;clearTimeout(motionTimer);
    const stage=root.querySelector('.av5'),active=!!(outro||animPhase||stage?.dataset.motion);
    outro='';animPhase='';cleanupFlight();if(stage)stage.dataset.motion='';
    if(active&&repaint)paint();
  }
  const reduceChanged=()=>{if(reduced.matches&&!q())quietFinale()};reduced.addEventListener('change',reduceChanged);
  function palmCard(good,mode,sealed=false){
    const task=mode==='mission',label=sealed?'已封存':task?good?'任务成功':'任务失败':good?'赞成':'反对';
    return '<span class="ar-palm '+(task?'mission':'council')+' '+(sealed?'locked':good?'yes':'no')+'" aria-hidden="true"><i>'+icon(sealed?'seal':task?good?'flag':'cross':good?'tick':'cross',18)+'</i><small>'+esc(label)+'</small></span>';
  }
  const button=(id,title,kind='',disabled=false,extra='')=>`<button type="button" class="ar-btn ${kind}" data-act="${id}" ${disabled?'disabled':''} ${extra}>${title}</button>`;
  const withIcon=(type,t)=>icon(type,17)+'<span>'+esc(t)+'</span>';
  function actionButton(id,t,disabled=false,kind='primary'){return button(id,'<span>'+esc(t)+'</span>'+icon('arrow',17),kind,disabled)}
  function seats(){const hist=screen==='history'&&historyIndex>=0?v.votesHistory?.[historyIndex]:null;const team=hist?hist.team:v.phase==='team'&&amLeader()?draft:(v.team||[]);const ballots=hist?.ballots|| (v.phase==='voteResult'?currentBallot()?.ballots:null);return v.players.map((p,i)=>{const teamOn=team.includes(i);const choice=i===selected, captain=i===v.leader;
    const canPick=v.phase==='team'?amLeader()&&hasAction():isTargetPhase()?eligible(i)&&hasAction():false;
    const badge=i===me()?'我':'', magicSeat=q()&&v.quest?.magic===i, amuletSeat=q()&&v.phase==='amulet'&&v.quest?.amuletHolder===i, extra=v.quest?.veterans?.includes(i)?'曾领队':'';
    const around=(2*Math.PI*i/v.players.length)-Math.PI/2, left=(50+47*Math.cos(around)).toFixed(2),top=(50+42*Math.sin(around)).toFixed(2), voted=ballots?.[i]!==undefined;
    const cols = Math.ceil(v.players.length/2), stackLeft=i<cols, stackIx=stackLeft?i:i-cols, stackCount=stackLeft?cols:v.players.length-cols;
    const stackY=(50+(stackIx-(stackCount-1)/2)*48);
    const stat=ballots?.[i]!==undefined?(ballots[i]?'赞成':'反对'):submittedSeat(i)?'已封签':teamOn?'已入队':extra||'';
    const item=magicSeat?'<i class="ar-quest-token magic" title="魔法令牌">✦</i>':amuletSeat?'<i class="ar-quest-token amulet" title="持有护身符">'+icon('eye',13)+'</i>':'';
    return `<button type="button" class="ar-seat ${teamOn?'picked ':''}${i===stamped?' ar-stamped ':''}${choice?'target':''}" style="--seat-x:${left}%;--seat-y:${top}%;--stack-x:${stackLeft?0:100}%;--stack-y:calc(50% + ${stackY-50}px)" data-act="seat" data-seat="${i}" aria-pressed="${Boolean(teamOn||choice)}" aria-label="${esc(label(i))}${captain?'，队长':''}${teamOn?'，已入队':''}${magicSeat?'，持有魔法令牌':''}${amuletSeat?'，护身符持有者':''}" ${canPick?'':'aria-disabled="true"'}><span class="ar-sig">${crest(i)}<small>${noz(i)}</small></span><span class="ar-seatin"><strong title="${esc(p.name)}">${esc(p.name)}</strong><small>${[captain?'队长':'',badge,stat,(magicSeat?'魔法':'')].filter(Boolean).map(esc).join(' · ')||'在席'}</small></span><i class="ar-seal">${teamOn||choice?icon('tick',12):captain?icon('crown',13):''}</i>${item}${voted?'<i class="ar-vote-mark '+(ballots[i]?'approve':'reject')+'" aria-hidden="true">'+icon(ballots[i]?'tick':'cross',12)+'</i>':''}</button>`}).join('')}
  const submittedSeat=i=>['vote','mission'].includes(v.phase) && v.submitted?.includes(i);
  const teamTags=(arr)=>`<span class="ar-tags">${(arr||[]).map(i=>`<i title="${esc(seatName(i))}">${noz(i)}</i>`).join('')}</span>`;
  function track(){const a=v.missions||[];return `<ol class="ar-track" aria-label="任务轨迹">${seq(q()&&v.players.length===4?4:5).map(i=>{const m=a.find(x=>x.mission===i+1);const cur=i+1===v.mission&&!m;return `<li class="${m?(m.success?'good':'bad'):cur?'current':''}" aria-label="第${i+1}轮${m?(m.success?'成功':'失败'):cur?'进行中':'待进行'}"><b>${m?icon(m.success?'tick':'cross',13):String(i+1).padStart(2,'0')}</b><span>${m?(m.success?'成功':'失败'):cur?'本轮':'待定'}</span></li>`}).join('')}</ol>`;}
  function heading(){let p=v.phase, m=currentMission(), b=currentBallot();let title=phaseNames[p]||v.phaseLabel||'圆桌议事';let desc='';if(p==='team'){title=q()?'指派远征队':'选出远征队';desc=amLeader()?'你是队长，点席位选人，再点一次取消。':seatName(v.leader)+'正在选择队员。'}
    else if(p==='vote')desc='所有人落票后，同时亮出每一席的选择。';
    else if(p==='mission')desc='只有出征者出牌。任务牌混在一起，只公布成功和失败的张数。';
    else if(p==='voteResult'){title=b?.approved?'提案获准':'提案未过';desc=b?(b.ballots.filter(Boolean).length+' 票赞成，'+b.ballots.filter(n=>!n).length+' 票反对。'+(b.approved?'队员准备出发。':'队长印交给下一席。')):'全桌表决已揭晓。';}
    else if(p==='missionResult'){title=m?.success?'远征成功':'远征失败';desc=m?`收到 ${m.team.length} 张任务牌，${m.fails} 张失败。${m.required>1?'本轮需要 '+m.required+' 张失败才会失败。':''}`:'本轮任务已结算。';}
    else if(p==='finished'){title=v.winner==='good'?'正义方获胜':'邪恶方获胜';desc=v.reasonText||v.reason||'本局已结束，公开身份见下方。';}
    else if(p==='assassinate')desc= '三次任务成功。刺客只有一次机会指认梅林。';
    else if(p==='handoff')desc='上一位领袖指定继任者。'+(v.quest?.amuletDue?'本轮还要把护身符交给另一人。':'');
    else if(p==='amulet')desc='护身符持有人可以秘密查验一人，也可以不查验。';
    else if(p==='lady')desc='湖中仙女的持有者可查看一人的阵营；查验结果不会公开。';
    else if(p==='final-discussion'||p==='huntChoice')desc='最终任务开始。和同伴讨论你怀疑的席位。';
    else if(p==='hunt')desc='盲眼杀手指认两位骑士的具体身份。';
    else if(p==='accuse')desc='左右手各指另一人。全员确认前，看不到任何人的选择。';
    else if(p==='adjust')desc='已公开的指认在纪要下方。按角色能力决定是否改指。';
    else desc=v.phaseHint||'根据本轮提示，以你的身份完成行动。';return {title,desc};}
  function selectableTargets(){return isTargetPhase() && Array.isArray(v.eligible)&&v.eligible.length>0;}
  function paperResult(){const b=currentBallot(),m=currentMission(),p=v.phase, sent=v.submitted?.length||0;
    if(p==='vote'||(p==='voteResult'&&b)){
      const yes=b?.ballots.filter(Boolean).length||0,n=v.players.length,isOpen=p==='voteResult',need=Math.floor(n/2)+1;
      return '<div class="ar-tally" aria-label="'+(isOpen?yes+'票赞成，'+(n-yes)+'票反对':sent+' / '+n+' 票已封存')+'"><div class="ar-ballot-rack">'+seq(n).map(i=>{
        const ok=b?.ballots[i];return '<div class="ar-votepiece '+(isOpen?(ok?'approve':'reject'):i<sent?'sealed':'empty')+'" style="--i:'+i+'" aria-hidden="true"><span>'+(isOpen?icon(ok?'tick':'cross',16):i<sent?icon('seal',17):'')+'</span>'+(isOpen?'<small>'+noz(i)+'</small>':'')+'</div>'
      }).join('')+'</div><div class="ar-summary">'+(isOpen?'<strong>'+yes+' <em>赞成</em></strong><b>∶</b><strong>'+(n-yes)+' <em>反对</em></strong>':'<strong>'+sent+' / '+n+' <em>已封票</em></strong>')+'<span>'+need+' 票赞成即通过</span></div></div>';
    }
    if(p==='mission'||p==='missionResult'){
      const n=m&&p==='missionResult'?m.team.length:v.team.length,open=p==='missionResult',fails=m?.fails||0;
      return '<div class="ar-mission-pile"><div class="ar-spread" aria-label="'+(open?'匿名任务牌汇总':'匿名牌堆还在收牌')+'">'+seq(n).map(i=>'<i class="ar-slip '+(open?(i<fails?'fail':'success'):(i<sent?'back':'empty'))+'" style="--i:'+i+'">'+(open?icon(i<fails?'cross':'flag',19)+'<span>'+(i<fails?'失败':'成功')+'</span>':i<sent?icon('seal',19):'')+'</i>').join('')+'</div><div class="ar-summary"><strong>'+(open?fails:sent)+' <em>'+(open?'张失败':'张已收')+'</em></strong><span>'+v.failsRequired+' 张失败才会失败</span></div>'+(open?'<i class="ar-quest-stamp" aria-hidden="true">'+(m.success?'成':'败')+'</i>':'')+'</div>';
    }
    if(q()&&['accuse','final-discussion','huntChoice','hunt','adjust'].includes(p)){const isSeal=p==='accuse';return '<div class="ar-ritual"><div>'+icon('person',26)+icon('seal',22)+'</div><b>'+(isSeal?'左手与右手 · 各指一席':'最终任务')+'</b><span>'+(isSeal?sent+' / '+v.players.length+' 席已封签':'不要公开你的身份')+'</span></div>'}
    if(['handoff','amulet','lady','assassinate'].includes(p))return '<div class="ar-ritual"><div>'+icon(p==='handoff'?'crown':p==='assassinate'?'sword':'eye',40)+'</div><b>'+(p==='assassinate'?'胜负只差一次指认':p==='handoff'?'把领队权交给下一人':'查验结果只对持有者可见')+'</b></div>';
    return '';
  }
  function footer(){const blocked=!hasAction();if(props.connected===false)return '<b>连接中断</b><span>回到原座位后再行动，不会代你出票。</span>';
    if(busy||props.pending||(q()&&questPending))return q()?'<div class="qe-working" role="status"><b>'+esc(questPending?.label||'等待房间确认')+'…</b><small>房间确认后继续。</small></div>':'<b>正在封签…</b><span>等待房间确认，没有重复提交。</span>';
    if(v.phase==='team'){if(!amLeader())return `<b>等队长点将</b><span>${esc(label(v.leader))}正在组队</span>`;
      const needMagic=q()&&v.quest?.needsMagic!==false;const ready=draft.length===v.size&&(!needMagic||magic!=null);
      if(q()&&draft.length<v.size)return '<div class="qe-lineup-note"><b>'+draft.length+' / '+v.size+' 席</b><small>再选 '+(v.size-draft.length)+' 席就能签发。</small></div>'+actionButton('review','核对队伍',true);
      return `<div class="ar-count"><b>${draft.length}<em> / ${v.size} 人</em></b><span>${needMagic?'选队员，再指定魔法':'本次出征'}</span></div>${actionButton(needMagic&&draft.length===v.size&&magic==null?'magicPick':'review',needMagic&&draft.length===v.size&&magic==null?'指定魔法':q()?'确认指派':'核对队伍',blocked||(!ready&&!(needMagic&&draft.length===v.size))) }`;}
    if(v.phase==='vote'&&!submitted())return `<div class="ar-pair">${button('chooseYes',palmCard(true,'vote'),'vote-yes ar-palm-button',blocked,'aria-label="赞成"')}${button('chooseNo',palmCard(false,'vote'),'vote-no ar-palm-button',blocked,'aria-label="反对"')}</div>`;
    if(v.phase==='mission'&&v.team.includes(me())&&!submitted())return `<div class="ar-pair">${button('missionGood',palmCard(true,'mission'),'vote-yes ar-palm-button',blocked||(q()&&v.quest?.canSucceed===false),'aria-label="任务成功"')}${v.private?.canFail?button('missionBad',palmCard(false,'mission'),'vote-no ar-palm-button',blocked,'aria-label="任务失败"'):''}</div>`;
    if(v.phase==='vote'||v.phase==='mission')return `<div><b>${submitted()?'已密封提交':v.phase==='mission'?'远征进行中':'等待全桌'}</b><span>${v.submitted?.length||0} / ${v.phase==='vote'?v.players.length:v.team.length} 人已提交</span></div><i class="ar-wait">${submitted()?palmCard(true,v.phase,true):icon('seal',23)}</i>`;
    if(v.phase==='finished')return props.onRematch?actionButton('rematch','同一批人再来',q()?blocked:false):q()?'<div><b>战报已归档</b><span>可返回房间，或查看这局的远征回顾。</span></div>':'<div><b>本局已结束</b><span>房主可以发起再来一局。</span></div>';
    if(['voteResult','missionResult','final-discussion'].includes(v.phase)){if(!eligible(me())||submitted())return '<div><b>已确认</b><span>等待其他席位看完，自动继续</span></div>';return actionButton('next',v.phase==='voteResult'?'确认表决结果':v.phase==='final-discussion'?'已讨论完毕':'合上战报',blocked);}
    if(['handoff','amulet','accuse','adjust','hunt','huntChoice'].includes(v.phase)){
      const eligibleQ=v.eligible?.length&&!submitted()&&!blocked;
      if(eligibleQ){let prompt={handoff:'交付领袖印',amulet:'使用护身符',accuse:'填写两席指认',adjust:'审阅指认',hunt:'指认两位角色',huntChoice:'决定是否猎杀'}[v.phase];return actionButton('questForm',prompt);}
      return '<div><b>'+ (submitted()?'选择已封签':'等待下一步')+'</b><span>不会显示未公开的个人选择</span></div>'; }
    if(!q()&&['assassinate','lady'].includes(v.phase)&&!selectableTargets())return '<div><b>'+ (v.phase==='assassinate'?'等待刺客指认':'等待湖中仙女的持有者查验')+'</b><span>这一步无需你操作。</span></div>';
    if(selectableTargets())return `<div class="ar-count"><b>${selected===null?'尚未选择':noz(selected)+' 席'}</b><span>点席位后可改选</span></div>${actionButton('targetReview',!q()&&v.phase==='assassinate'&&selected!=null?'核对 '+label(selected):'核对选择',blocked||selected==null)}`;
    const custom=v.availableActions||[];if(custom.length)return custom.map((a,i)=>button('custom:'+i,esc(a.label),'primary',blocked)).join('');
    return '<div><b>等待当事人行动</b><span>下一阶段会自动更新</span></div>';}
  function marchingOrder(){if(v.phase==='finished'){const ms=v.missions||[],wins=ms.filter(x=>x.success).length,ownSide=v.private?.side;return '<div class="ar-epilogue"><div><span>本局终章 · 我的席位</span><b>'+esc(ownSide==='good'?'正义阵营':ownSide==='evil'?'邪恶阵营':'旁观')+' · '+esc(ownSide===v.winner?'获胜':'落败')+'</b></div><i>远征 <strong>'+wins+'胜</strong> / '+(ms.length-wins)+'败</i></div>';}
    if(v.phase!=='team')return '';
    const arr=amLeader()?draft:[],waiting=!amLeader(),needed=Math.floor(v.players.length/2)+1;
    const badge=waiting?'等队长选完':q()?'选满后将魔法交给队员':'选满后全桌表决';
    const hint=q()?'本轮不投组队票':needed+' 票赞成即通过';
    return '<div class="ar-order"><div><span class="ar-rubric">'+badge+'</span><b>'+esc(hint)+'</b></div><ol aria-label="出征队员">'+seq(v.size||0).map((_,j)=>{const n=arr[j];return '<li class="'+(n==null?'empty':'filled')+'" '+(n==null?'':'data-formation="'+n+'"')+' aria-label="'+(n==null?'空席':esc(seatName(n)))+'">'+(n==null?'<span>'+(j+1)+'</span>':crest(n)+'<small>'+noz(n)+'</small>')+'</li>'}).join('')+'</ol></div>';}

  function mobileStandings(){
     const last=(v.missions||[]).at(-1), prior=(v.votesHistory||[]).at(-1);
     const publicNote=v.phase==='vote'?'本轮选票还没公开':v.phase==='mission'?'任务牌不会标出席位':last?'第 '+last.mission+' 轮 '+(last.success?'远征成功':'远征失败'):'尚未结算第一轮任务';
     const secondary=prior?'上次提案 '+(prior.approved?'通过':'未通过'):(q()?'远征队由领袖直接指派':'队长提案由全桌表决');
     return '<div class="ar-mobile-sill" aria-label="当前席位和桌况"><div class="ar-sill-lead">'+crest(v.leader)+'<div><b>'+esc(seatName(v.leader))+'</b><small>'+esc(q()?'当前领袖':'当前队长')+'</small></div></div><div class="ar-sill-note"><b>'+esc(publicNote)+'</b><small>'+esc(secondary)+'</small></div>'+button('history','<span class="ar-sr">对局记录</span>'+icon('history',19),'icon')+'</div>';
  }
  function ledger(){const vs=v.votesHistory||[],ms=v.missions||[];if(!vs.length&&!ms.length)return '<div class="ar-quiet">本局尚无公开记录。<br>秘密任务牌不会记在个人名下。</div>';
    return `<div class="ar-loglist">${[...seq(5)].reverse().map(j=>{let m=ms.find(x=>x.mission===j+1);let rows=vs.map((x,i)=>({x,i})).filter(e=>e.x.mission===j+1).reverse();if(!m&&!rows.length)return '';return `<div class="ar-logrow"><b>第${zh[j]}次任务</b>${m?`<span>${m.success?'远征成功':'远征失败'} · ${m.fails} 张失败</span>`:''}${rows.map(({x,i})=>`<button data-act="logRow" data-idx="${i}" aria-expanded="${historyIndex===i}">第 ${x.attempt} 案 · ${x.approved?'获准':'否决'} ${teamTags(x.team)}</button>${i===historyIndex?`<div class="ar-roll">${x.ballots.map((vote,s)=>`<span>${esc(seatName(s))} · ${vote?'赞成':'反对'}</span>`).join('')}</div>`:''}`).join('')}</div>`}).join('')}</div>`;}
  function roleBrief(){const names={'梅林':'你知道部分邪恶席位，但不能暴露自己。三次任务成功后，刺客仍能指认你。','刺客':'三次远征成功后，你能指认一人。如果指中梅林，邪恶方翻盘。','派西维尔':'你的密札会列出梅林的候选人；不要把莫甘娜错当成梅林。','莫甘娜':'在派西维尔的线索中，你和梅林不可区分。','莫德雷德':'梅林无法识别你。执行秘密任务时，你可以选择成功或失败。','奥伯伦':'你与其他邪恶同伴互不相认，但梅林能看见你。','摩根勒菲':'即使持有魔法令牌，你也可以让任务失败。','王储':'摩根勒菲知道你是谁。你无法从密札得知同伴。','幻形妖':'其他邪恶同伴不知道你是谁，你也不获知他们的身份。','盲眼杀手':'你不知道同伴。猎杀时要同时指出两名玩家及其具体身份。','公爵':'公开两手指认后，你可以收回一只手，也可以保持不变。','大公':'指认公开后，你可以改变一只手的指向，也可以保持不变。','教士':'你的密札会显示首任领袖的查验结果。','侍从':'你是正义方，但持有魔法令牌时必须让任务失败。','捣乱者':'你属于正义方，但护身符和教士的查验会将你显示为邪恶。'};return names[role(v.private?.role)]||(v.private?.side==='good'?'你属于正义方。参加远征时，通常只能提交成功牌。':q()?'你可以提交成功或失败。持有魔法令牌时，只能提交成功。':'你可以提交成功牌来隐藏阵营，也可以让远征失败。');}
  function questHistory(){
    const rounds=v.missions||[];
    return rounds.length?'<ol class="qe-history">'+rounds.map(m=>'<li><i>'+icon(m.success?'flag':'cross',19)+'</i><div><b>第 '+noz(m.mission-1)+' 程 · '+(m.success?'远征成功':'远征失败')+'</b><small>'+esc(m.team.map(seatName).join('、'))+' · '+m.fails+' 张失败</small></div></li>').join('')+'</ol>':'<p>远征完成后会在这里归档。不会记录各人的任务牌。</p>';
  }
  function layer(){if(!screen)return '';let title='',body='',foot='';
    if(screen==='role'&&!q()){
      title='我的密札';
      if(roleHidden)body='<section class="lake-dossier sealed"><span class="ac-role-back" aria-hidden="true"><img src="/assets/arthur/avalon/comic/identity/back.webp" alt="" width="360" height="480"></span><p>这张身份牌只给你看。确认旁边没人，再翻牌。</p></section>';
      else {
        const side=v.private?.side==='evil'?'evil':'good';
        const clues=(v.private?.knowledge||[]).map((x,i)=>'<span style="--i:'+i+'">'+lakeFace(x.seat)+'<b>'+esc(label(x.seat))+'</b><small>'+esc(x.label)+'</small></span>').join('');
        body='<section class="lake-dossier opened" data-side="'+side+'"><div class="ac-role-deal" aria-hidden="true"><em class="ac-sfx">唰！</em></div><div class="lake-role-main">'+(comicIdentity(role(v.private?.role))||lakeFace(me()))+'<div><small>'+noz(me())+' 席 · '+esc(seatName(me()))+'</small><strong>'+esc(role(v.private?.role))+'</strong><b>'+(side==='evil'?'邪恶阵营':'正义阵营')+'</b></div></div><p>'+esc(roleBrief())+'</p><section class="lake-clues"><h4>仅你能看到的线索</h4>'+(clues||'<span>你没有额外线索。</span>')+'</section></section>';
      }
      foot=button(roleHidden?'unseal':'close',roleHidden?'拆开仅自己可见的密札':'我记住了','primary');
    } else if(screen==='role'){
      title='我的密札';
      body=questDossier({v,esc,role,roleHidden,roleBrief:roleBrief(),seatLabel:label});
      foot=button(roleHidden?'unseal':'close',roleHidden?'拆开仅自己可见的密札':'我记住了','primary');
    }
    if(screen==='history'){title=q()?'远征战报':'议事纪要';body=q()?questHistory():ledger();foot=button('close','回到座席','primary');}
    if(screen==='rules'){title=q()?'亚瑟传奇 · 桌边指南':'阿瓦隆 · 桌边指南';body=q()?'<p><b>指派，不表决。</b> 队长选定本轮的队员和魔法标记持有人，随后直接执行任务。</p><p><b>秘密出牌。</b> 你可出的牌由身份和标记决定。公开战报没有出牌人的姓名。</p><p><b>最终任务。</b> 按本桌规则与身份提示分别行动，不是刺杀梅林。</p>':'<p><b>组队。</b> 队长选出当轮人数的队员，全员秘密投票，超过半数赞成才出征。平票也算否决。</p><p><b>出征。</b> 队员匿名出任务牌，正义方只能成功。七人及以上的第四次任务需要两张失败牌，其余通常为一张。</p><p><b>争夺胜利。</b> 三次任务失败，或同一轮五次提案遭否决，邪恶获胜。三次任务成功后，刺客还有一次指认梅林的机会。</p>';foot=button('close','回到座席','primary');}
    if(screen==='magicPick'){title='授予魔法标记';body='<p>将魔法标记交给本轮的一位队员。自己随队时也可以选自己。</p>'+'<div class="qe-magic-seals">'+draft.map(i=>button('magic:'+i,'<span class="qe-magic-stamp">'+crest(i)+'</span><span><b>'+esc(label(i))+'</b><small>授予此席</small></span>',i===magic?'chosen':'')).join('')+'</div>';foot=button('close','返回组队','primary');}
    if(screen==='review'){title=q()?'签发远征令':'提交这支队伍？';body=`<p>${q()?'直接派出以下队员，不进行组队投票。':'提交后全桌将同时表决。'}</p><div class="ar-review">${draft.map(i=>`<div>${q()?crest(i):lakeFace(i)}<b>${esc(label(i))}</b>${i===magic?'<i>魔法</i>':''}</div>`).join('')}</div>`;foot=button('close','返回修改','')+button('submitTeam',q()?'确认指派':'提交提案','primary',!canCommit());}
    if(screen==='ballot'){const mis=v.phase==='mission';title=mis?'密封任务牌？':'封存本人的选票？';body=`<p>${mis?'任务牌会混入牌堆，不能追溯到个人。':'投票结束后，选择会随全桌一起公开。'}</p><div class="ar-palm-preview"><span class="ar-palm-back ${mis?'mission':'council'}" aria-hidden="true">${icon(mis?'flag':'seal',36)}</span>${palmCard(mis?!vote:vote,mis?'mission':'vote')}<strong class="ar-sr">${mis?(vote?'任务失败':'任务成功'):(vote?'赞成':'反对')}</strong></div>`;foot=button('close','重选','')+button('sendBallot','确认封签','primary',!canCommit());}
    if(screen==='questForm'){
      const ph=v.phase, pool=v.eligible||[],all=v.players.map((_,i)=>i),ar=v.quest?.arrows||[],isArch=String(v.quest?.adjustRole||'').includes('大公');
      const seatOpts=(ls)=>ls.map(i=>[String(i),label(i)]),drop=(key,word,opts)=>'<label>'+esc(word)+'<select data-field="'+key+'"><option value="">请选择</option>'+opts.map(([value,t])=>'<option value="'+esc(value)+'" '+(form[key]===value?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label>';
      const a=form.a??'',b=form.b??'',first=Number(a),second=Number(b),z=v.quest||{};
      let ok=false,skip='',picker=null;
      if(['handoff','amulet','hunt','huntChoice'].includes(ph)){
        title=ph==='handoff'?'交付远征令':ph==='amulet'?'护身符查验':'盲眼杀手 · 指认';
        picker=heraldChooser({phase:ph,eligible:pool,players:v.players,form,z,esc,roleDrop:drop});body=picker.body;ok=picker.ready;
        if(ph==='amulet')skip=button('qSkip','本轮不查');if((ph==='hunt'||ph==='huntChoice')&&z.canPassHunt)skip=button('qSkip','保持沉默');
      }
      if(ph==='accuse'){title='最终指认';picker=questHands({players:v.players,eligible:pool,form,esc});body=picker.body;ok=picker.ready;}
      if(ph==='adjust'){title=isArch?'大公 · 改指':'公爵 · 收手';let hands=[];for(const i of pool)(ar[i]||[]).forEach((t,j)=>{if(t!=null)hands.push([i+':'+j,noz(i)+' 席的'+(j?'右':'左')+'手 → '+label(t)])});body=drop('fromhand','选哪一只手',hands);const [from,hand]=(form.fromhand||'').split(':').map(Number);if(isArch)body+=drop('to','改指哪一席',seatOpts(all.filter(i=>i!==from&&i!==ar[from]?.[hand])));ok=!!form.fromhand&&(!isArch||form.to!==undefined&&form.to!=='');skip=button('qSkip','保持不变');}
      foot=skip+button('close','返回')+(picker?.advance?button('qStep:b',picker.nextLabel,'primary',!picker.nextReady):button('qConfirm',picker?.confirm||'确认提交','primary',!ok));
    }
    if(screen==='target'){const assassin=!q()&&v.phase==='assassinate';title=assassin?'最终指认':'确认人选？';body=assassin?'<p>刺客只有这一次机会。提交后，全桌会看到你指认的席位。</p><div class="lake-target">'+lakeFace(selected)+'<strong class="ar-answer">'+esc(label(selected))+'</strong></div>':'<p>提交前还可以改选。</p><strong class="ar-answer">'+esc(label(selected))+'</strong>';foot=button('close','再选一次','')+button('sendTarget',assassin?'确定指认':'确认选择','primary',!canCommit());}
    if(q()&&questPending&&!['role','rules','history'].includes(screen)){
      title='房间确认中';body=(questPending.kind==='ACCUSE'?questPendingFists():'<div class="qe-envelope qe-envelope-pending" aria-hidden="true"><i>'+icon('seal',26)+'</i></div>')+'<p class="qe-confirm-copy" role="status">'+esc(questPending.label)+'中…不必再点一次。</p>';foot=button('qHidePending','先回牌桌','');
    }else if(q()&&questFailure&&!['role','rules','history'].includes(screen)){
      body='<p class="qe-inline-error" role="alert">'+esc(questFailure)+'</p>'+body;
      if(props.connected===false)foot=foot.replace(/data-act="(submitTeam|sendBallot|qConfirm|qSkip)"/g,'data-act="$1" disabled');
    }
    if(!q()&&['review','ballot','target'].includes(screen)){const err=props.connected===false?'连接暂断。恢复后可继续，房间没有代你提交。':decisionError;if(err)body+='<p class="lake-decision-error" role="alert">'+esc(err)+'</p>';}
    return `<dialog class="ar-native" data-screen="${screen}" role="dialog" aria-modal="true" aria-label="${cap(title)}"><section class="ar-modal"><header><h3>${cap(title)}</h3>${button('close',icon('close'),'icon','', 'aria-label="关闭"')}</header><div class="ar-body">${body}</div><footer>${foot}</footer></section></dialog>`;}
  let layoutWatch, scrollFrame;
  const updateScrollHint=()=>{
    const pane=root.querySelector('.ar-grid'), hint=root.querySelector('.ar-scroll-hint');if(!pane||!hint)return;
    const left=pane.scrollHeight-pane.clientHeight-pane.scrollTop;
    hint.textContent=left>3?'向下滑动看完整座席和战报 ↓':'';
  };
  const watchScroll=()=>{
    const frame=root.querySelector('.ar-grid');if(frame===scrollFrame){updateScrollHint();return;}
    layoutWatch?.disconnect();
    scrollFrame=frame;if(!frame)return;
    frame.addEventListener('scroll',updateScrollHint,{passive:true});
    if(typeof ResizeObserver!=='undefined'){layoutWatch=new ResizeObserver(updateScrollHint);layoutWatch.observe(frame);}
    updateScrollHint();
  };
  function paint(){if(!v)return;if(press){repaintQueued=true;return;}repaintQueued=false;const {title,desc}=heading();const name=q()?'亚瑟传奇':'阿瓦隆';const caps=v.private?.side==='evil'?'邪恶方':'正义方';const phase=v.phase;const trackInNav=shortLandscape.matches&&!!root.closest('.arthur-live.embedded');const priorDialog=root.querySelector('dialog.ar-native');const old=q()||priorDialog?.dataset.screen===screen?root.querySelector('.ar-body')?.scrollTop||0:0;const focus=root.contains(document.activeElement)?document.activeElement:null;const focusAct=focus?.dataset.act,focusSeat=focus?.dataset.seat,focusIdx=focus?.dataset.idx;const m=currentMission();const stateGone=phase==='finished';const artState=stateGone?(v.winner==='good'?'good':'bad'):phase==='missionResult'&&m?(m.success?'good':'bad'):phase;const arrowLog=v.quest?.arrows?.length?'<div class="ar-logrow"><b>计入终局的指认</b><small>只计算正义方留下的指向。</small>'+v.quest.arrows.map((a,i)=>a.length?'<span>'+esc(label(i))+' → '+a.map(x=>x==null?'已收手':noz(x)+' 席').join('、')+'</span>':'').join('')+'</div>':'';template.innerHTML=`<main class="ar-game ar-v4 ${q()?'quest':'avalon'}" data-motion="${esc(animPhase||root.querySelector('.ar-game')?.dataset.motion||'')}" data-phase="${esc(phase)}" data-verdict="${phase==='missionResult'?(m?.success?'pass':'fail'):phase==='voteResult'?(currentBallot()?.approved?'approve':'reject'):''}" aria-label="${name}牌桌">
<header class="ar-nav"><div class="ar-brand"><span class="ar-mark">${icon(q()?'moon':'sword',17)}</span><strong>${name}</strong></div>${trackInNav?'<div class="ar-nav-progress">'+track()+'</div>':''}<div class="ar-navbtns">${button('history',withIcon('history','记录'),'tool')}${button('rules',withIcon('book','规则'),'tool')}${button('role',withIcon('seal','身份'),'tool',me()<0)}</div></header>
<div class="ar-grid" tabindex="0" role="region" aria-label="牌桌内容，可滚动"><section class="ar-primary">${trackInNav?'':'<div class="ar-route"><span class="ar-label">'+(q()?'远征路线':'任务进度')+'</span>'+track()+'</div>'}
${stateGone?'<section class="ar-final '+(v.winner==='good'?'bright':'dark')+'"><div class="ar-final-board"><div class="ar-final-medal">'+icon(v.winner==='good'?'flag':'sword',52)+'</div><h1>'+esc(title)+'</h1><p role="status">'+esc(desc)+'</p>'+marchingOrder()+'</div><h2>身份揭晓</h2><div class="ar-seats">'+(v.roles?.length?v.players.map((p,i)=>'<div class="ar-revealseat">'+crest(i)+'<span><b>'+esc(p.name)+'</b><small>'+esc(role(v.roles[i]))+'</small></span></div>').join(''):'')+'</div>'+arrowLog+'</section>':`<section class="ar-arena" aria-label="${name}桌面"><div class="ar-surface" style="--short-table-height:${Math.ceil(v.players.length/2)*48+7}px">
<svg class="ar-table-drawing" viewBox="0 0 720 380" preserveAspectRatio="none" aria-hidden="true"><g class="ar-wood"><path class="ar-wood-depth" d="M25 101 179 27 540 21 695 91 707 257 564 350 168 357 17 266 7 240z" transform="translate(0 14)"/><path class="ar-wood-rim" d="M25 101 179 27 540 21 695 91 707 257 564 350 168 357 17 266 7 240z"/><path class="ar-wood-top" d="M35 106 181 39 539 34 682 99 694 249 558 336 172 343 31 255 21 232z"/><path class="ar-wood-plank" d="M35 106 181 39 539 34 682 99 688 149 29 160zM21 232 694 220 694 249 558 336 172 343 31 255z"/><path class="ar-wood-grain" d="M77 98q145 2 369-7m-341-15 152-4q170-8 303-6m-489 120q170-5 361-5l230-9m-589 36 213-5m163 20 198-3m-527 67q147-2 309-8t130-2m-406 21 381-8m-95 26 91-1m33-226 117 51m-602 94 75 48"/><path class="ar-wood-grooves" d="M29 161 688 149M21 232l676-12M43 266l631-12"/><path class="ar-wood-hinge" d="M42 116h10v10H42zm621-6h10v10h-10zM49 243h10v10H49zM661 235h10v10h-10z"/><path class="ar-wood-star" d="M362 88l13 103 79 7-79 9-14 100-13-100-84-8 84-9z"/><path class="ar-wood-star" d="M360 125l48 75-47 67-49-67z"/></g><g class="ar-map-drawing"><path class="ar-map-paper" d="M62 49 204 35l187 12 119-14 152 22 20 97-12 149-169 32-151-17-136 16-139-21-29-140z"/><path class="ar-map-shore" d="M63 72q91 7 141-17l92 28 85-11q123-16 176-7l96 1-3 79-47 31-8 55 41 43-132 29-73-25-94 22-68-41-173 15-49-85z"/><path class="ar-map-water" d="M58 126q146 34 199-46t152 12Q525 231 663 97M63 130q143 34 190-33t156 17Q532 241 663 107"/><path class="ar-map-hills" d="m98 261 25-35 18 30 31-42 28 38 16-20 16 24m266-145 17-22 13 16 28-29 20 23m-25 163 29-40 25 39 15-19 19 22M139 132l16-18 11 14 36-32 25 29"/><path class="ar-map-road" d="M92 260Q177 180 235 212T366 170q71-41 125 13t104-37"/><circle cx="92" cy="260" r="7"/><circle cx="235" cy="212" r="7"/><circle cx="366" cy="170" r="7"/><circle cx="491" cy="183" r="7"/><path d="M595 156v-36m1 0 24 7-24 8z"/></g><ellipse cx="360" cy="190" rx="328" ry="157" class="ar-table-inlay"/><ellipse cx="360" cy="190" rx="319" ry="149" class="ar-table-pin"/><path class="ar-table-tracer" d="M49 191Q219 68 359 190T668 188M52 209Q252 309 358 188T668 167M251 58l11 19m209-16-11 19M246 311l11-18m219 19-11-18"/><path class="ar-table-axis" d="M155 190h410M360 97v186"/><path class="ar-table-glyph" d="M360 80l20 110-20 110-20-110zM252 190l108-20 108 20-108 20z"/></svg>
<div class="ar-center"><div class="ar-stage-tag">${(q()?icon(phase==='handoff'?'crown':phase==='amulet'?'eye':'flag',14):icon(phase==='vote'||phase==='voteResult'?'seal':'sword',14))}<span>${q()?'远征':'任务'} ${String(v.mission).padStart(2,'0')}</span> <span>${!q()&&phase==='team'?' · 提案 '+v.attempt+' / 5':!q()?' · '+(v.players.length)+' 席':phase==='team'?' · '+v.size+' 人队':' · '+v.players.length+' 席'}</span></div>
<h1>${esc(title)}</h1><p class="ar-note" role="status">${esc(desc)}</p>${paperResult()}${marchingOrder()}</div>
<div class="ar-seats" role="group" aria-label="固定座席">${seats()}</div></div></section>`}
${stateGone?'':mobileStandings()}
</section><aside class="ar-aside"><div class="ar-ledgerhead"><span class="ar-rubric">本桌公开</span><h2>对局记录</h2></div>${ledger()}</aside></div>
<div class="ar-scroll-hint" aria-hidden="true"></div><div class="ar-bottom"><div class="ar-context"><span>${q()?'远征指令':'圆桌议程'}</span><b>${v.phase==='team'&&!q()?'本轮第 '+v.attempt+' 案':esc(phaseNames[v.phase]||v.phaseLabel||'圆桌议事')}</b></div><div class="ar-action">${footer()}</div></div>
${props.error||notice?`<div class="ar-notice" role="status">${esc(props.error||notice)}</div>`:''}${layer()}</main>`;
    if(q()){
      template.innerHTML=expedition({v,esc,role,phaseNames,draft,magic,stamped,hasAction:hasAction(),submitted:submitted(),pending:Boolean(busy||props.pending||questPending),connected:props.connected!==false,footer:footer(),layer:layer(),notice:questFailure?(screen?'':questFailure):props.error||notice,filing:root.querySelector('.qe')?.hasAttribute('data-filing'),motion:animPhase||root.querySelector('.qe')?.dataset.motion||''});
    } else {
      template.innerHTML=lakeView({v,esc,role,phaseNames,title,desc,stamped,selected,draft,outro,amLeader:amLeader(),hasAction:hasAction(),eligible,isTargetPhase:isTargetPhase(),submitted:submitted(),connected:props.connected!==false,pending:Boolean(props.pending||busy),motion:animPhase||root.querySelector('.av5')?.dataset.motion||'',historyBallot:screen==='history'&&historyIndex>=0?v.votesHistory?.[historyIndex]:null,b:currentBallot(),m,footer:footer(),layer:layer(),notice:!q()&&decisionError&&screen?'':props.error||notice,track:track(),onRematch:Boolean(props.onRematch)});
    }
    const oldDialog=root.querySelector('dialog.ar-native');if(oldDialog?.open&&!screen)oldDialog.close();
    patchChildren(root,template.content);watchScroll();
    const game=root.querySelector('.ar-game');
    if(!q()&&!finaleTimer&&game?.dataset.outro===outro){
      if(outro==='strike')finaleTimer=setTimeout(()=>{finaleTimer=0;outro='answer';paint()},515);
      if(outro==='answer')finaleTimer=setTimeout(unfoldFinale,825);
      if(outro==='chronicle')finaleTimer=setTimeout(()=>{finaleTimer=0;outro='';paint()},2550);
    }
    if(game&&Number.isInteger(props.presentationVersion))game.dataset.viewVersion=String(props.presentationVersion);
    if(game&&animPhase){
      const entered=animPhase;
      if(q()&&['team','mission','missionResult','finished'].includes(entered))cleanupFlight=questMotion(game,entered);
      if(!q()&&entered==='missionResult')fileMission(game);
      clearTimeout(motionTimer);
      const len=q()?Number(game.dataset.length)||1450:entered==='missionResult'?2440:entered==='voteResult'?1530:entered==='vote'?1220:entered==='team'?1450:0;
      motionTimer=setTimeout(()=>{
        if(game.dataset.motion===entered){
          game.dataset.motion='';
          if(!q())paint();
        }
      },len);
    }animPhase='';stamped=-1;const newBody=root.querySelector('.ar-body');if(newBody)newBody.scrollTop=old;
    if(screen){const dlg=root.querySelector('dialog.ar-native');if(!dlg.open)dlg.showModal();if(q()&&screen==='questForm'&&v.phase==='accuse')requestAnimationFrame(()=>{if(dlg.open)questDraftEffects(dlg)});if(q()&&screen==='role'&&!roleHidden)questDossierEffects(dlg);if((!q()||focus?.matches('input.qe-target-radio, .qe-guess-role select'))&&dlg.contains(focus)&&!focus?.disabled){/* Preserve native focus across room state updates. */}else if(focusAct){const same=[...dlg.querySelectorAll('[data-act]')].find(b=>b.dataset.act===focusAct&&b.dataset.seat===focusSeat);(same||dlg.querySelector('button'))?.focus({preventScroll:true})}else dlg.querySelector('button')?.focus({preventScroll:true})}
    else if(q()&&questFocus){questFocus=false;const stable=root.querySelector('.qe-receipt[tabindex],.qe h1');stable?.focus({preventScroll:true});}
    else if(focusAct){const same=[...root.querySelectorAll('[data-act]')].find(b=>b.dataset.act===focusAct&&b.dataset.seat===focusSeat&&b.dataset.idx===focusIdx&&!b.disabled);same?.focus({preventScroll:true})}
  }
  let cleanupFlight=()=>{};
  function fileMission(game){
    cleanupFlight(); const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    if(reduced.matches||document.hidden)return;
    const from=game.querySelector('.ac-scene .ac-scene-call .ac-strip'), slot=game.querySelector('[data-slot="'+v.mission+'"]');
    if(!from||!slot||!from.animate)return;
    const a=from.getBoundingClientRect(),b=slot.getBoundingClientRect();
    if([a,b].some(r=>!r.width||r.top<0||r.bottom>innerHeight||r.left<0||r.right>innerWidth))return;
    const ghost=document.createElement('b');ghost.textContent=currentMission()?.success?'✓':'×';ghost.setAttribute('aria-hidden','true');ghost.setAttribute('class','lake-filed-mission ac-flight '+(currentMission()?.success?'good':'bad'));
    Object.assign(ghost.style,{position:'fixed',zIndex:'4',pointerEvents:'none',left:a.left+'px',top:a.top+'px',width:'48px',height:'48px',marginLeft:(a.width-48)/2+'px',marginTop:(a.height-48)/2+'px',transformOrigin:'50% 50%',opacity:'0'});document.body.append(ghost);
    const dx=b.x+b.width/2-(a.x+a.width/2),dy=b.y+b.height/2-(a.y+a.height/2);
    const anim=ghost.animate([{opacity:0,transform:'rotate(-4deg)'},{opacity:.93,offset:.13},{opacity:.95,offset:.75,transform:'translate('+dx*.92+'px,'+dy*.91+'px) scale(.52)'},{opacity:0,transform:'translate('+dx+'px,'+dy+'px) scale(.23)'}],{delay:2030,duration:254,easing:'cubic-bezier(.22,.68,.29,1)',fill:'both'});
    const stop=()=>{anim.cancel();ghost.remove();};cleanupFlight=stop;
    anim.finished.then(()=>{ghost.remove();if(root.contains(slot)&&v.phase==='missionResult')slot.animate([{transform:'scale(.86)'},{transform:'scale(1.27)',offset:.37},{transform:'scale(1)'}],{duration:154,easing:'cubic-bezier(.28,.72,.28,1)'});},()=>ghost.remove());
  }
  function sendShield(i,origin){
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const to=root.querySelector('[data-formation="'+i+'"] .ar-crest');if(!to?.animate)return;
    const end=to.getBoundingClientRect(),x=origin.x+origin.width/2-end.x-end.width/2,y=origin.y+origin.height/2-end.y-end.height/2;
    const hold=to.animate([{opacity:0},{opacity:0,offset:.73},{opacity:1}],{duration:345,easing:'ease-out'});
    const piece=document.createElement('span');piece.className='ar-flying-shield';piece.setAttribute('aria-hidden','true');piece.innerHTML=q()?crest(i):lakeFace(i);Object.assign(piece.style,{left:end.x+'px',top:end.y+'px',width:end.width+'px',height:end.height+'px'});document.body.append(piece);
    // Mark the visual temporary sibling outside the actual render root; updates must not cancel the flight.
    const flight=piece.animate([{transform:'translate('+x+'px,'+y+'px) scale(.87)'},{transform:'translate('+x*.44+'px,'+(y*.38-12)+'px) scale(1.17)',offset:.55},{transform:'translate(0,0) scale(1)'}],{duration:345,easing:'cubic-bezier(.2,.75,.23,1)'});
    flight.finished.then(()=>piece.remove(),()=>piece.remove());hold.finished.catch(()=>{});
  }
  function tuckPrivateCard(box){
    if(!box?.width||reduced.matches||document.hidden)return;
    returnCard();
    const button=root.querySelector('[data-act=role]'),to=button?.getBoundingClientRect();
    if(!to?.width||!button.animate)return;
    const piece=document.createElement('span');piece.className='ac-tuck-card';piece.setAttribute('aria-hidden','true');
    piece.innerHTML=icon('seal',38);
    Object.assign(piece.style,{position:'fixed',zIndex:'8',pointerEvents:'none',width:'55px',height:'73px',left:box.left+box.width/2-27+'px',top:box.top+box.height/2-36+'px'});
    document.body.append(piece);
    const dx=to.left+to.width/2-box.left-box.width/2,dy=to.top+to.height/2-box.top-box.height/2;
    const a=piece.animate([{opacity:1,transform:'none'},{opacity:.9,offset:.64,transform:'translate('+dx*.73+'px,'+dy*.7+'px) rotate(-17deg) scale(.61)'},{opacity:0,transform:'translate('+dx+'px,'+dy+'px) rotate(-24deg) scale(.28)'}],{duration:325,easing:'cubic-bezier(.54,.03,.73,.72)'});
    returnCard=()=>{a.cancel();piece.remove()};a.finished.then(()=>{piece.remove();button.animate([{transform:'scale(.95)'},{transform:'scale(1.08)'},{transform:'none'}],{duration:160});},()=>piece.remove());
  }
  function setScreen(s,el){if(!q())decisionError='';if(!screen&&s){returnFocus={act:el?.dataset.act,seat:el?.dataset.seat};}if(s!=='role') roleHidden=true;screen=s;paint();if(!s&&returnFocus){const same=[...root.querySelectorAll('[data-act]')].find(b=>b.dataset.act===returnFocus.act&&b.dataset.seat===returnFocus.seat);same?.focus({preventScroll:true});returnFocus=null;}}
  async function questSend(a,request){
    if(questPending||props.pending||props.connected===false)return;
    const work={scope:signature(),screen,kind:a.type,label:questAttemptText(a)};
    questPending=work;questFailure='';paint();clearTimeout(questTimeout);
    const finish=(msg)=>{
      if(questPending!==work||signature()!==work.scope)return;
      questPending=null;clearTimeout(questTimeout);
      questFailure=msg||'房间没有确认这次操作。核对牌桌后，可以手动再试。';
      if(work.screen&&(!screen||screen===work.screen)&&!document.hidden)screen=work.screen;
      paint();
    };
    // Requests can time out after server acceptance. Never retry for the player.
    questTimeout=setTimeout(()=>finish('还没有收到确认。先看牌桌是否已更新，再决定要不要重试。'),18500);
    try{
      const reply=await request(a);
      if(questPending!==work)return;
      if(reply===false||reply===null||reply?.ok===false)finish(props.error||reply?.error);
      // A successful transport ACK isn't a confirmed action until a new view arrives.
    }catch(e){finish(e?.message);}
  }
  async function send(a){if(q())return questSend(a,props.dispatch);
    if(busy||props.pending||props.connected===false||(!q()&&!canCommit()))return;
    const before=signature(), decision=screen, token={before};screen='';busy=true;pendingSig=token;decisionError='';paint();clearTimeout(watchdog);
    const recover=(message)=>{if(pendingSig!==token)return;busy=false;pendingSig='';clearTimeout(watchdog);
      if(!q()&&!screen&&signature()===before&&['review','ballot','target'].includes(decision)){decisionError=message;screen=decision;paint();}
      else feedback(message);
    };
    watchdog=setTimeout(()=>recover('房间尚未确认。请先检查当前进度，再重试。'),6500);
    try{const reply=await props.dispatch(a);if(reply===false||reply?.ok===false)throw Error(reply?.error||props.error||'房间未接受这次操作，请重试。');}catch(e){recover(e?.message||'未能提交，请重试。');}}
  function click(e){const btn=e.target.closest('[data-act]');
    if(!q()&&screen==='role'&&!roleHidden&&e.target.closest('.lake-dossier.opened')&&!reduced.matches){
      // A local fast-forward never dismisses the sealed/private workflow.
      for(const animation of root.querySelector('.lake-dossier.opened')?.getAnimations({subtree:true})||[]){try{animation.finish();}catch{}}
    }
    if(!q()&&!screen&&(!btn||btn.dataset.act==='skipComic')&&(outro||root.querySelector('.ac-scene'))){
      quietFinale();return;
    }
    if(!btn||!root.contains(btn)||btn.disabled)return;const a=btn.dataset.act;
    if(a==='close'&&screen==='role'&&!roleHidden){const box=root.querySelector('.lake-role-main,.qe-folio-role')?.getBoundingClientRect();setScreen('');tuckPrivateCard(box);return;}
    if(a==='close'||(q()&&a==='qHidePending'))return setScreen('');if(q()&&questPending&&!['role','rules','history','unseal'].includes(a))return;if(a==='skipFinale'){quietFinale();root.querySelector('.folio h2')?.focus({preventScroll:true});return;}if(a==='unseal'){roleHidden=false;return paint()}if(a==='historyDesk')return setScreen('history',btn);if(['role','rules','history','review','magicPick'].includes(a))return setScreen(a,btn);if(a==='logRow'){const i=Number(btn.dataset.idx);historyIndex=i===historyIndex?-1:i;return paint();}
    if(a.startsWith('magic:')){magic=+a.split(':')[1];return setScreen('');}
    if(a==='seat'){const i=+btn.dataset.seat;if(!hasAction())return;if(v.phase==='team'&&amLeader()){if(draft.includes(i)){draft=draft.filter(n=>n!==i);if(magic===i)magic=null;}else if(draft.length>=v.size)return feedback('队员已满。先取消一席，再换人。');else {const bounds=btn.querySelector('.ar-crest')?.getBoundingClientRect();draft=[...draft,i];stamped=i;paint();if(bounds)sendShield(i,bounds);return;}stamped=i;paint();}
      else if(selectableTargets()&&eligible(i)){selected=i===selected?null:i;stamped=i;paint();}return;}
    if(a==='submitTeam')return send(q()?{type:'PROPOSE',team:draft,...(magic!=null?{magic}:{} )}:{type:'PROPOSE',team:draft});
    if(['chooseYes','chooseNo','missionGood','missionBad'].includes(a)){vote=a==='chooseYes'||a==='missionBad';return setScreen('ballot',btn);}
    if(a==='sendBallot')return send(v.phase==='vote'?{type:'VOTE',approve:vote}:{type:'MISSION',fail:vote});
    if(a==='next')return send({type:'NEXT'});if(a==='targetReview')return setScreen('target',btn);
    if(a==='sendTarget'){const type=v.targetAction||({assassinate:'ASSASSINATE',lady:'INSPECT',amulet:'AMULET',questAmulet:'AMULET',chooseLeader:'LEADER',questLeader:'LEADER',hunt:'HUNT',questHunt:'HUNT',lastChance:'POINT',questLastChance:'POINT',magic:'MAGIC'})[v.phase];if(!type)return feedback('此阶段尚未接入。');return send({type,target:selected});}
    if(a.startsWith('custom:')){const act=v.availableActions?.[+a.split(':')[1]];if(act?.action)return send(act.action);}
    if(a==='questForm'){form={};return setScreen(a,btn);}
    if(a==='qStep:a'||a==='qStep:b'){if(screen!=='questForm'||btn.disabled)return;const step=a.slice(-1);form.step=step;paint();const sheet=root.querySelector('.qe-herald-field');if(sheet){const radio=sheet.querySelector('input:checked')||sheet.querySelector('input');radio?.focus({preventScroll:true});const box=root.querySelector('.ar-body');if(box)box.scrollTop=0;}return;}
    if(a==='qConfirm'||a==='qSkip'){
      const ph=v.phase, skip=a==='qSkip', n=k=>Number(form[k]);
      if(ph==='handoff')return send({type:'HANDOFF',leader:n('a'),...(v.quest?.amuletDue?{amulet:n('b')}:{})});
      if(ph==='amulet')return send(skip?{type:'NEXT'}:{type:'INSPECT',target:n('a')});
      if(ph==='accuse')return send({type:'ACCUSE',targets:[n('a'),n('b')]});
      if(ph==='adjust'){if(skip)return send({type:'ADJUST'});const [from,hand]=form.fromhand.split(':').map(Number);return send({type:'ADJUST',from,hand,...(form.to!==undefined&&form.to!==''?{to:n('to')}:{})});}
      if(ph==='hunt'||ph==='huntChoice')return send(skip?{type:'HUNT'}:{type:'HUNT',guesses:[{seat:n('a'),role:form.roleA},{seat:n('b'),role:form.roleB}]});
    }
    if(a==='rematch')return q()&&props.onRematch?questSend({type:'REMATCH'},props.onRematch):props.onRematch?.();}
  function key(e){if(!screen)return;if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setScreen('');return;}if(e.key==='Tab'){const f=[...root.querySelectorAll('[role=dialog] button:not(:disabled),[role=dialog] select:not(:disabled),[role=dialog] input[type=radio]:not(:disabled),[role=dialog] a[href]')];if(!f.length)return;if(e.shiftKey&&document.activeElement===f[0]){e.preventDefault();f.at(-1).focus()}else if(!e.shiftKey&&document.activeElement===f.at(-1)){e.preventDefault();f[0].focus()}}}
  const nativeCancel=e=>{if(e.target.matches('dialog.ar-native')){e.preventDefault();e.stopPropagation();setScreen('');}};root.addEventListener('cancel',nativeCancel,true);
  const hide=()=>{if(!document.hidden)return;returnCard();if(!q())quietFinale();if(screen==='role'){roleHidden=true;screen='';if(!q())returnFocus=null;paint();}};root.addEventListener('click',click);root.addEventListener('keydown',key);document.addEventListener('visibilitychange',hide);
  const change=e=>{const k=e.target.dataset.field;if(!k)return;
    const shield=e.target.matches('input.qe-target-radio'),target=e.target.value;
    if(shield&&['hunt','huntChoice'].includes(v.phase)&&form[k]!==target)delete form['role'+k.toUpperCase()];
    form[k]=target;
    if(k==='a'&&form.a===form.b){form.b='';if(shield)form.roleB='';}
    if(k==='fromhand')delete form.to;paint();
    const same=[...root.querySelectorAll('[data-field]')].find(n=>n.dataset.field===k&&(!shield||n.value===target));same?.focus({preventScroll:true});};root.addEventListener('change',change);
  return {update,destroy(){returnCard();cleanupFlight();clearTimeout(finaleTimer);reduced.removeEventListener('change',reduceChanged);shortLandscape.removeEventListener('change',rotate);layoutWatch?.disconnect();root.removeEventListener('cancel',nativeCancel,true);root.querySelector('dialog.ar-native[open]')?.close();clearTimeout(releaseTimer);clearTimeout(motionTimer);press=null;repaintQueued=false;root.removeEventListener('pointerdown',pressStart,true);window.removeEventListener('pointerup',pressEnd,true);window.removeEventListener('pointercancel',pressCancel,true);window.removeEventListener('blur',release);root.removeEventListener('click',commitPress,true);root.removeEventListener('click',click);root.removeEventListener('keydown',key);root.removeEventListener('change',change);document.removeEventListener('visibilitychange',hide);clearTimeout(msgTimer);clearTimeout(watchdog);clearTimeout(questTimeout);questPending=null;root.replaceChildren();}};
}
