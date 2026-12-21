// Quest-only presentation. Inputs are existing public snapshots or the local seat's private view.
import {crest, icon} from './heraldry.mjs';
const num = i => String(i + 1).padStart(2, '0');
const value = s => (s !== '' && s != null ? Number(s) : null);
// Only call after the viewing player opens their own card, or roles are publicly supplied at game end.
const illustrated={ '亚瑟的忠臣':'servant','摩根勒菲':'morgan','盲眼杀手':'hunter','盲眼猎手':'hunter','公爵':'duke','教士':'cleric','大公':'archduke','莫德雷德的爪牙':'minion','王储':'scion','幻形妖':'changeling','侍从':'youth','捣乱者':'troublemaker' };
export function questRoleFigure(name,fallback,large=false){
 const role=illustrated[name];
 return role?'<img class="qe-role-illustration '+(large?'full':'portrait')+'" alt="" width="'+(large?'400':'128')+'" height="'+(large?'533':'128')+'" decoding="async" src="/assets/arthur/quest/comic/identity/'+(large?'':'portrait-')+role+'.webp">':fallback;
}


export function inkHand(side, state = 'point') {
  const palm = state === 'fist'
    ? '<path d="M24 49 22 34l-3-10q-1-5 3-7 3-2 7 1l2 2v-8q1-5 6-4 3 1 4 5l1 2 1-5q1-5 6-4 4 1 4 6l1 2 1-3q2-3 6-2 4 1 4 5l1 6q8 2 6 12L67 49Z"/><path d="m33 23 15 0 12 2m-19-11 1 9m10-10 1 11m10-8 1 10m-29 13q1-7-7-10l10-3 11 6 10 1" fill="none"/>'
    : '<path d="m24 49-2-13-6-10q-3-5 1-8 3-2 7 2l5 5 3-18q2-6 7-5 4 1 4 6l-1 13 5-3q3-2 7 2l2 3 5-1q4 0 6 4l1 3q7 1 5 10l-7 10Z"/><path d="m31 26 5 5m7-10-1 10 7 3m7-11-1 10 7 3m6-8-2 8m-27 3q-1-6-6-9" fill="none"/>';
  return '<svg class="qe-inkhand" viewBox="0 0 90 61" aria-hidden="true"><g transform="'+(side==='b'?'translate(90 0) scale(-1 1)':'')+'" stroke="#0b0b0f" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M18 47 70 45l5 14-59 1Z" fill="var(--hand-sleeve,#0f6b74)"/><g fill="#ffcf8d">'+palm+'</g><path d="m18 48 51-2-3 5-42 4Z" fill="#ffe8a9"/><path d="M22 57l7-1m5 1 9-2m6 1 10-2" fill="none"/></g></svg>';
}

export function questHands({players, eligible, form, esc}) {
  const a = value(form.a), b = value(form.b), first = form.step !== 'b';
  const k = first ? 'a' : 'b', chosen = first ? a : b, other = first ? b : a;
  const index = i => i == null ? '' : '<span class="qe-hand-target">'+crest(i)+'<b>'+esc(players[i]?.name || '未入座')+'</b></span>';
  const tab = (side, present) => '<button type="button" class="qe-hands-tab '+(k===side?'active':'')+'" data-act="qStep:'+side+'" aria-pressed="'+(k===side)+'" '+(side==='b'&&a==null?'disabled':'')+'>'+inkHand(side)+ '<span><b>'+(side==='a'?'左手':'右手')+'</b>'+(present!=null?index(present):'<small>尚未指向</small>')+'</span></button>';
  const roster = eligible.filter(i => i !== other).map(i => {
    const id = 'qe-ink-'+k+'-'+i;
    return '<label class="qe-hands-seat '+(i===chosen?'linked':'')+'" for="'+id+'"><input class="qe-target-radio" type="radio" id="'+id+'" name="qe-ink-'+k+'" data-field="'+k+'" value="'+i+'" '+ (i===chosen?'checked':'')+'/><span>'+crest(i)+'<b>'+esc(players[i]?.name || '未入座')+'</b><small>'+num(i)+' 席</small></span></label>';
  }).join('');
  return {ready:a!=null&&b!=null&&a!==b, advance:first, nextReady:a!=null, nextLabel:'去选右手',confirm:'封存两手指认',
    body:'<section class="qe-ink-hands" aria-label="我的两手指认"><div class="qe-hands-set">'+tab('a',a)+tab('b',b)+'</div><p class="qe-hands-private">点旗席连线；封签前只有你自己看得见。</p><fieldset class="qe-herald-field qe-hands-field"><legend>'+(first?'左手':'右手')+'指给谁？</legend><div class="qe-hands-roster">'+roster+'</div></fieldset><svg class="qe-draft-lines" aria-hidden="true"></svg></section>'};
}

export function questPendingFists(accepted=false) {
  return '<div class="qe-hands-fists" aria-hidden="true">'+inkHand('a','fist')+inkHand('b','fist')+'<i>啪！</i>'+(accepted?'<b class="qe-hand-sealed">已封签</b>':'')+'</div>';
}

export function questDossier({v,esc,role,roleHidden,roleBrief,seatLabel}) {
  if (roleHidden) return '<section class="qe-folio sealed"><div class="qe-folio-back" aria-hidden="true">'+icon('seal',52)+'</div><p>确认旁边没人，再翻开只给你一人的身份牌。</p></section>';
  const side=v.private?.side==='evil'?'evil':'good';
  const items=(v.private?.knowledge||[]).map((x,i)=>'<li style="--clue:'+i+'">'+crest(x.seat)+'<div><b>'+esc(seatLabel(x.seat))+'</b><small>'+esc(x.label)+'</small></div></li>').join('');
  return '<section class="qe-folio opened '+side+'"><div class="qe-folio-deal" aria-hidden="true"><span>唰！</span></div><div class="ar-role qe-folio-role">'+questRoleFigure(role(v.private?.role),crest(Math.max(0,v.me)),true)+'<div><strong>'+esc(role(v.private?.role))+'</strong><b>'+(side==='evil'?'邪恶阵营':'正义阵营')+'</b></div></div><p class="qe-folio-note">'+esc(roleBrief)+'</p><section class="qe-folio-clues"><h4>仅你能看到的线索</h4>'+(items?'<ul>'+items+'</ul>':'<p>你没有额外的身份线索。</p>')+'</section></section>';
}

// A player's live pencil line only reads that player's private DOM, never the room.
export function questDraftEffects(dialog){
 if(!dialog||!dialog.open)return;
 const board=dialog.querySelector('.qe-ink-hands'),path=board?.querySelector('.qe-draft-lines');
 const from=board?.querySelector('.qe-hands-tab.active .qe-inkhand'),to=board?.querySelector('.qe-hands-seat.linked .ar-crest');
 if(!path)return;
 path.replaceChildren();
 if(!from||!to)return;
 const r=board.getBoundingClientRect(),a=from.getBoundingClientRect(),b=to.getBoundingClientRect();
 if(r.width<=0||r.height<=0)return;
 path.setAttribute('viewBox','0 0 '+r.width+' '+r.height);
 const x=a.x+a.width*.47-r.x,y=a.bottom-2-r.y,xx=b.x+b.width*.5-r.x,yy=b.y-r.y;
 const line=document.createElementNS('http://www.w3.org/2000/svg','path');
 const d='M '+x+' '+y+' C '+x+' '+(y+19)+' '+xx+' '+(yy-20)+' '+xx+' '+yy;
 line.setAttribute('d',d);path.append(line);
}

// Tap anywhere on the illustration to finish only its local visual motion, not the identity acknowledgement.
const dossierPanels=new WeakSet();
export function questDossierEffects(dialog){
 const folio=dialog?.querySelector('.qe-folio.opened');
 if(!folio||dossierPanels.has(folio))return;
 dossierPanels.add(folio);
 folio.addEventListener('click',ev=>{
   if(ev.target.closest('button,a,input,select'))return;
   for(const animation of folio.getAnimations({subtree:true})){
     try{animation.finish()}catch{/* Not a finite local effect. */}
   }
 });
}
