// Presentation listens to an already delivered canonical phase. No room dispatcher is used here.
import {icon} from './heraldry.mjs';
const easing='cubic-bezier(.24,.72,.28,1)';
const svgNS='http://www.w3.org/2000/svg';

export function questMotion(game,phase,finished){
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 if(document.hidden||!['mission','missionResult','finished'].includes(phase))return ()=>{};
 const duration=Number(game.dataset.length)||0;
 if(!duration)return ()=>{};
 const run=game.dataset.motion;
 let live=true, chip, flight, alarm;
 const listeners=[];
 function listen(where,event,fn,options){where.addEventListener(event,fn,options);listeners.push(()=>where.removeEventListener(event,fn,options));}
 function finish(quiet=false){
   if(!live)return;
   live=false;clearTimeout(alarm);
   flight?.cancel();chip?.remove();delete game.dataset.filing;
   if(game.dataset.motion===run)game.dataset.motion='';
   for(const undo of listeners.splice(0))undo();
   if(!quiet)finished?.();
 }
 function skip(ev){
   if(!live)return;
   const skipButton=ev.target.closest('.qe-skip');
   // Preserve intended real game actions and modal decisions when tapping live controls.
   if(!skipButton&&ev.target.closest('button,input,select,textarea,a,dialog'))return;
   if(skipButton){ev.preventDefault();ev.stopPropagation();game.querySelector('.qe-copy h1')?.focus({preventScroll:true});}
   finish();
 }
 listen(game,'click',skip);
 listen(window,'resize',()=>finish());
 listen(document,'visibilitychange',()=>{if(document.hidden)finish(true)});
 listen(reduced,'change',()=>finish());
 alarm=setTimeout(finish,reduced.matches?200:duration);
 if(reduced.matches)return finish;
 if(phase==='mission'){
   const map=game.querySelector('.qe-team-lines');
   const seats=[...game.querySelectorAll('.qe-seat.enrolled')];
   if(map&&seats.length>1){
     const area=map.getBoundingClientRect();
     map.setAttribute('viewBox','0 0 '+area.width+' '+area.height);
     const points=seats.map(s=>{const r=s.querySelector('.qe-crest')?.getBoundingClientRect()||s.getBoundingClientRect();return [r.x+r.width/2-area.x,r.y+r.height/2-area.y]});
     for(let i=1;i<points.length;i++){
       const l=document.createElementNS(svgNS,'line');[l.x1,l.y1,l.x2,l.y2].forEach((x,j)=>x.baseVal.value=[...points[i-1],...points[i]][j]);
       map.append(l);
     }
   }
   return finish;
 }
 if(phase!=='missionResult')return finish;
 // A single neutral center stack, never card journeys from seat positions.
 const rack=game.querySelector('.qe-pieces');
 if(rack){
   const center=rack.clientWidth/2;
   for(const card of rack.querySelectorAll('.qe-slip')){
     if(card.offsetParent===rack)card.style.setProperty('--qe-origin-x',(center-card.offsetLeft-card.offsetWidth/2)+'px');
   }
 }
 const source=game.querySelector('.qe-result-band'),slot=game.querySelector('.qe-trail [data-stamp] i');
 if(!source||!slot||!slot.animate)return finish;
 const a=source.getBoundingClientRect(),b=slot.getBoundingClientRect();
 if([a,b].some(r=>!r.width||r.top<0||r.left<0||r.bottom>innerHeight||r.right>innerWidth))return finish;
 const dx=b.x+b.width/2-(a.x+a.width/2),dy=b.y+b.height/2-(a.y+a.height/2);
 // One public stamp from the aggregate report. Never travel from a seat to an outcome.
 chip=document.createElement('span');
 const won=slot.parentElement.dataset.stamp==='yes';
 chip.className='qe-file-flight '+(won?'success':'failure');
 chip.setAttribute('aria-hidden','true');chip.innerHTML=icon(won?'flag':'cross',21);
 Object.assign(chip.style,{left:(a.x+a.width/2-17)+'px',top:(a.y+a.height/2-17)+'px',border:'3px solid #0b0b0f',borderRadius:'3px',background:won?'#43d0de':'#ff5a1f',color:'#0b0b0f'});
 document.body.append(chip);game.dataset.filing='true';
 flight=chip.animate([
   {opacity:0,transform:'translateY(7px) scale(.82)',offset:0},
   {opacity:1,transform:'translateY(-7px) scale(1.06)',offset:.21},
   {opacity:1,transform:'translate('+dx*.83+'px,'+dy*.84+'px) scale(.82)',offset:.80},
   {opacity:0,transform:'translate('+dx+'px,'+dy+'px) scale(.59)',offset:1}
 ],{delay:(Number(game.dataset.reveal)||1420)+100,duration:235,easing,fill:'both'});
 flight.finished.then(()=>{
   if(!live)return;
   chip.remove();delete game.dataset.filing;
   slot.animate([{transform:'scale(.78)'},{transform:'scale(1.24) rotate(-8deg)',offset:.45},{transform:'none'}],{duration:170,easing});
   if(!won)game.querySelector('.qe-atlas')?.animate([{transform:'translateX(0)'},{transform:'translateX(2px)'},{transform:'translateX(-2px)'},{transform:'translateX(0)'}],{duration:170,easing});
 },()=>{chip?.remove()});
 return finish;
}

export function questAttemptText(a) {
 return ({PROPOSE:'签发远征令',MISSION:'封存任务牌',NEXT:'登记已读',HANDOFF:'交付领袖印',INSPECT:'查验护身符',ACCUSE:'封存个人指认',ADJUST:'登记指向',HUNT:'封存身份指认',REMATCH:'重新召集队伍'})[a.type]||'提交行动';
}
