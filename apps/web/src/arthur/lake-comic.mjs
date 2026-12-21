// Presentation only. The callers only provide public, authorized room snapshots.
const stamp=(glyph)=>`<svg viewBox="0 0 60 60" aria-hidden="true">
<path d="M30 3 53 12v17c0 14-12 23-23 28C19 52 7 43 7 29V12Z" fill="var(--seal)" stroke="#0b0b0f" stroke-width="4"/>
<path d="M15 17v12c0 10 8 18 15 22" fill="none" stroke="#fff8e8" stroke-opacity=".5" stroke-width="2"/>
<path d="${glyph}" fill="none" stroke="#fff8e8" stroke-width="5" stroke-linecap="square" stroke-linejoin="round"/>
</svg>`;
const check='m19 31 8 8 15-18',cross='m21 21 18 18m0-18L21 39';
export const comicShield=(good)=>stamp(good?check:cross);
export function comicTaskCard(good,back=false){
  const which=back?'back':good?'success':'failure';
  return `<span class="ac-task-face ${back?'back':good?'good':'bad'}" aria-hidden="true">
  <img src="/assets/arthur/avalon/comic/mission/${which}.webp" alt="" width="360" height="480">
  <b>${back?'密封':good?'成功':'失败'}</b></span>`;
}
export function comicVoteFace(approve){
  return `<i class="littlecoin ${approve?'':'against'}"><svg viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="28" fill="var(--seal)" stroke="#0b0b0f" stroke-width="4"/><circle cx="30" cy="30" r="21" fill="none" stroke="#fff8e8" stroke-width="2" stroke-dasharray="2 3"/><path d="${approve?check:cross}" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="square" stroke-linejoin="round"/></svg></i>`;
}
function strip(text,value){
  return `<strong class="ac-strip" data-result="${value?'yes':'no'}">${text}</strong>`;
}
export function comicScene(o){
  const {v,b,m,escaped:l}=o;
  if(!o.motion)return '';
  if(o.motion==='voteResult'&&v.phase==='voteResult'&&b){
    const cards=b.ballots.map((a,i)=>`<span class="ac-vote-unit" style="--i:${i}"><span class="ac-vote-turn"><img class="ac-vote-back" src="/assets/arthur/avalon/comic/vote/back.webp" alt="" width="360" height="480"><img class="ac-vote-up" src="/assets/arthur/avalon/comic/vote/${a?'approve':'reject'}.webp" alt="" width="360" height="480"></span><b>${String(i+1).padStart(2,'0')}</b><small>${l(v.players[i]?.name||'')}</small></span>`).join('');
    return `<section class="ac-scene ac-council" role="group" aria-label="公开表决动画"><button type="button" class="ac-skip" data-act="skipComic"><span>跳过</span></button><p class="ac-story">议会揭票 · 每张票对应一席</p>
      <div class="ac-countdown" aria-hidden="true"><b>3</b><b>2</b><b>1</b></div><div class="ac-vote-row" aria-hidden="true">${cards}</div>
      <aside class="ac-scene-call" aria-hidden="true"><em class="ac-sfx">咚！</em>${strip(b.approved?'通过！':'否决！',b.approved)}</aside></section>`;
  }
  if(o.motion==='missionResult'&&v.phase==='missionResult'&&m){
    // There is no seat, avatar or member index in this anonymous lineup.
    // The only authoritative data consumed are the total and the failure count.
    const n=m.team.length, spacing=Math.min(470,Math.floor(1060/Math.max(1,n-1)));
    const cards=Array.from({length:n},(_,i)=>{
      const a=i>=m.fails, x=(i-(n-1)/2)*4.8;
      return `<div class="ac-task-unit" style="--i:${i};--flip:${730+spacing*i}ms;--fan:${x}%;--tilt:${(i-(n-1)/2)*19}deg">
          <span class="ac-task-turn">${comicTaskCard(a,true)}${comicTaskCard(a)}</span></div>`;
    }).join('');
    return `<section class="ac-scene ac-mission" data-breach="${m.fails>0}" role="group" aria-label="匿名任务揭晓动画"><button type="button" class="ac-skip" data-act="skipComic"><span>跳过</span></button>
      <p class="ac-story">第 ${v.mission} 项任务 · 任务牌混排</p><div class="ac-task-row" aria-hidden="true">${cards}</div>
      <aside class="ac-scene-call" aria-hidden="true"><em class="ac-sfx">${m.fails?'砰！':'唰！'}</em>${strip(m.success?'任务成功！':'任务失败！',m.success)}</aside>
      <p class="ac-scene-tally">${n-m.fails} 张成功 · ${m.fails} 张失败${m.required>1?' · 需 '+m.required+' 张失败才判失败':''}</p></section>`;
  }
  return '';
}
export function comicVerdict({winner,sym}){
  const good=winner==='good';
  return `<section class="lake-verdict ac-finale-title" data-winner="${good?'good':'evil'}" aria-label="${good?'正义':'邪恶'}方获胜">
  <i aria-hidden="true">${sym(good?'sun':'reed')}</i><div aria-hidden="true"><b>${good?'正义方':'邪恶方'}</b><strong>获胜！</strong></div><em class="ac-sfx" aria-hidden="true">轰！</em></section>`;
}
export function comicStrike({x,y,lx,ly,target,answer,hit,targetRole,sym}){
  return `<div class="ac-cutpanel" data-answer="${answer}" data-hit="${hit}" style="--target-x:${x}%;--target-y:${y}%;--target-lx:${lx}%;--target-ly:${ly}%" aria-hidden="true">
     <span class="ac-cut-source"><svg viewBox="0 0 68 50"><path d="m5 39 21-4L60 7l-8 16-24 17-5 7-3-5-10 1Z" fill="#fff8e8" stroke="#0b0b0f" stroke-width="3"/><path d="m26 32 9 12m0-10 15-12" stroke="#e3202b" stroke-width="3"/></svg></span>
     ${answer?`<div class="ac-cut-result"><span>${target} · ${targetRole}</span><strong>${hit?'得手！':'落空！'}</strong>${sym(hit?'cross':'eye')}</div>`:''}</div>`;
}

// Only call after the private docket is opened or full roles are public.
export function comicIdentity(role, crop=false){
 const key=({'梅林':'merlin','刺客':'assassin','派西维尔':'percival','莫甘娜':'morgana','亚瑟的忠臣':'servant','莫德雷德的爪牙':'minion','莫德雷德':'mordred','奥伯伦':'oberon'})[role];
 return key?'<img class="face ac-identity-face" alt="" width="'+(crop?'128':'400')+'" height="'+(crop?'128':'533')+'" src="/assets/arthur/avalon/comic/identity/'+(crop?'portrait-':'')+key+'.webp">':'';
}
