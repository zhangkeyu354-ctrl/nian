// Each effect represents a real state change. Nothing in this module advances a phase.
import {icon} from './heraldry.mjs';
export function questMotion(game,phase,finished){
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 if(reduced.matches||document.hidden||phase!=='missionResult')return ()=>{};
 const source=game.querySelector('.qe-pieces'),slot=game.querySelector('.qe-trail [data-stamp] i');
 if(!source||!slot||!slot.animate)return ()=>{};
 const a=source.getBoundingClientRect(),b=slot.getBoundingClientRect();
 const dx=b.x+b.width/2-(a.x+a.width/2),dy=b.y+b.height/2-(a.y+a.height/2);
 if([a,b].some(r=>!r.width||r.top<0||r.left<0||r.bottom>innerHeight||r.right>innerWidth))return ()=>{};
 // Move a public summary stamp, never a particular player's card.
 const chip=document.createElement('span'),won=slot.parentElement.dataset.stamp==='yes';
 chip.className='qe-file-flight '+(won?'success':'failure');chip.setAttribute('aria-hidden','true');chip.innerHTML=icon(won?'flag':'cross',21);
 Object.assign(chip.style,{left:(a.x+a.width/2-17)+'px',top:(a.y+a.height/2-17)+'px'});document.body.append(chip);
 game.dataset.filing='true';
 let flying=chip.animate([
  {opacity:0,transform:'translateY(6px) scale(.72)',offset:0},
  {opacity:1,transform:'translateY(-12px) scale(1)',offset:.22},
  {opacity:1,transform:`translate(${dx*.75}px,${dy*.82-12}px) scale(.87)`,offset:.72},
  {opacity:0,transform:`translate(${dx}px,${dy}px) scale(.57)`,offset:1}
 ],{delay:635,duration:385,easing:'cubic-bezier(.30,.52,.27,1)',fill:'both'});
 let live=true;
 const hide=()=>{if(document.hidden)stop()};
 const detach=()=>{window.removeEventListener('resize',stop);window.removeEventListener('scroll',stop,true);document.removeEventListener('visibilitychange',hide);reduced.removeEventListener('change',stop)};
 const discard=()=>{if(!live)return;live=false;chip.remove();delete game.dataset.filing;detach()};
 const stop=()=>{flying.cancel();discard()};
 window.addEventListener('resize',stop,{once:true});window.addEventListener('scroll',stop,{capture:true,once:true});document.addEventListener('visibilitychange',hide);reduced.addEventListener('change',stop,{once:true});
 flying.finished.then(()=>{if(!live)return;discard();if(game.isConnected&&game.dataset.phase==='missionResult'){
  slot.animate([{transform:'scale(.80)'},{transform:'scale(1.17) rotate(-6deg)',offset:.48},{transform:'none'}],{duration:280});finished?.();
 }},discard);
 return stop;
}
export function questAttemptText(a) {
 return ({PROPOSE:'签发远征令',MISSION:'封存任务牌',NEXT:'登记已读',HANDOFF:'交付领袖印',INSPECT:'查验护身符',ACCUSE:'封存个人指认',ADJUST:'登记指向',HUNT:'封存身份指认',REMATCH:'重新召集队伍'})[a.type]||'提交行动';
}
