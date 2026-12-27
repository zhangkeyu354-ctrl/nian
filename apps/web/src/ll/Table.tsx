import {Fragment,useEffect,useLayoutEffect,useMemo,useRef,useState,type CSSProperties} from "react";
import {BIG_ROUNDS,isRank,ranks,winThreshold,type Story} from "../../../../packages/love-letter/src/engine.ts";
import type {Edition} from "../../../../packages/love-letter/src/modes.ts";
import {premiumThreshold,type PremiumStory} from "../../../../packages/love-letter/src/premium.ts";
import type {LLAction,LLSnapshot} from "../../../../packages/love-letter/src/protocol.ts";
import {haptic} from "../feel/haptic.ts";
import {CourtMark,CourtPortrait} from "./art.tsx";
import {CardBack,CardFace,cardIds,cardMeta} from "./cards.tsx";
import {Director} from "./director.ts";
import {openGuesses} from "./guess.ts";
import {RevealReceipt} from "./RevealReceipt.tsx";
import {cue} from "./sfx.ts";
import {useStaged} from "./staged.ts";
import {useCardDrag,type Drop} from "./Study.tsx";

export const whom=(s:LLSnapshot,i:number|undefined)=>i===undefined?"":i===s.mySeat?"你":s.players[i]?.name??"玩家";
/** 标题里的名字：名字什么字都可能有，整个用系统字体，免得一半是标题字一半不是 */
function Who({s,i}:{s:LLSnapshot;i:number}){return i===s.mySeat?<>你</>:<span className="ll-name">{whom(s,i)}</span>;}
const Names=({s,list}:{s:LLSnapshot;list:number[]})=><>{list.map((i,k)=><Fragment key={i}>{k>0&&"、"}<Who s={s} i={i}/></Fragment>)}</>;
export function story(s:LLSnapshot,e:Story|PremiumStory){
 const name=whom(s,e.seat),targets="targets" in e&&e.targets?e.targets.map(i=>whom(s,i)).join("、"):whom(s,e.target);
 const role=(c:number|undefined)=>c===undefined?"":cardMeta(s.edition,s.players.length,c).name;
 if(e.kind==="out")return name+" 退席 · "+(e.reason==="princess"?"公主被弃出":e.reason==="guard"?"被侍卫猜中":e.reason==="assassin"?"遭刺客反制":"比牌落败");
 if(e.kind==="discarded")return name+" 公开弃下 "+role(e.card);
 if(e.kind==="miss")return name+" 没有猜中 "+targets;
 if(e.kind==="blocked")return name+" 的"+role(e.card)+"找不到合法对象";
 if(e.kind==="favor")return name+" 凭"+role(e.card)+"获得一枚好感";
 if(e.kind==="prediction")return name+" 押 "+targets+" 赢这轮";
 if(e.kind==="forced")return "谄臣指定 "+targets+"。只对紧接着打出的一张生效；那张不选人，指定也结束。";
 if(e.kind==="exchanged")return targets?targets+" 已交换手牌":name+" 已交换手牌";
 if(e.kind==="played")return name+" 打出 "+role(e.card)+(targets?" → "+targets:"")+(e.guess!==undefined?" · 猜 "+("guessNumber" in e&&e.guessNumber?e.guess:role(e.guess)):"");
 return name+" 完成行动";
}
const INK=["#b0596a","#5f7fa6","#6f8f63","#b98546","#8b6aa6","#4f8f8d","#a86a4a","#7a7391"];
const INERT=[1,2,3,7,11,12,13,14,17,18];
type Secret={id:string;title:string;cards:{seat:number;seen:number}[]};

function useDialog(onClose:()=>void){
 const ref=useRef<HTMLDialogElement>(null);
 useLayoutEffect(()=>{const el=ref.current;if(!el)return;if(typeof el.showModal==="function"){if(!el.open)el.showModal();}else el.open=true;return()=>{if(el.open&&typeof el.close==="function")el.close();};},[]);
 return {ref,onCancel:(e:React.SyntheticEvent)=>{e.preventDefault();onClose();},onClick:(e:React.MouseEvent)=>{if(e.target===ref.current)onClose();}};
}
/** 记录：自己的私函、每人弃过什么、这一轮的经过 */
function Notes({s,onClose}:{s:LLSnapshot;onClose:()=>void}){
 const g=s.table!,meta=(c:number)=>cardMeta(g.mode,s.players.length,c),intel=s.self?.intel??[];
 return <dialog {...useDialog(onClose)} className="ll-rule-dialog ll-notes" aria-labelledby="ll-notes-title"><header><h2 id="ll-notes-title">本轮记录</h2><button type="button" onClick={onClose}>关闭</button></header>
  {intel.length>0&&<section className="ll-private"><h3>私函 · 仅你可见</h3>{intel.slice().reverse().map(e=><p key={e.event+":"+e.seat}>{e.kind==="baron"||e.kind==="queen"?"比牌时":"查看时"}{whom(s,e.seat)}持有「{meta(e.seen).name} · {meta(e.seen).value}」。</p>)}</section>}
  <section className="ll-discards"><h3>每人打出和弃掉的牌</h3>{s.players.map((p,i)=><p key={p.id}><b>{whom(s,i)}</b>{g.seats[i]!.discard.length?g.seats[i]!.discard.map((c,j)=><span key={j}>{meta(c).value} {meta(c).name}</span>):<small>尚未出牌</small>}</p>)}</section>
  <section><h3>经过</h3><ol>{g.log.slice().reverse().map(e=><li key={e.id}>{story(s,e)}</li>)}</ol></section>
 </dialog>;
}

export function CourtTable({latest,busy:sending,send,error}:{latest:LLSnapshot;busy:boolean;send:(action:LLAction)=>void;error:string}){
 const root=useRef<HTMLElement>(null),[curtain,setCurtain]=useState(true);
 const fx=useMemo(()=>new Director(()=>root.current,whom,(s,c)=>cardMeta(s.edition,s.players.length,c)),[]);
 useEffect(()=>{fx.onCurtain=setCurtain;return()=>fx.dispose();},[fx]);
 useEffect(()=>{
  const el=root.current;if(!el)return;let w=el.offsetWidth,h=el.offsetHeight;
  const ro=new ResizeObserver(()=>{const nw=el.offsetWidth,nh=el.offsetHeight;if(Math.abs(nw-w)<8&&Math.abs(nh-h)<8)return;w=nw;h=nh;fx.resized();});
  ro.observe(el);return()=>ro.disconnect();
 },[fx]);
 const [secrets,setSecrets]=useState<Secret[]>([]);
 const {shown:s,playing}=useStaged(latest,fx,secrets.length>0);
 const g=s.table??latest.table!,my=s.mySeat,home=s.self,isTurn=my===g.turn,ended=(g.phase==="finished"||g.phase==="round-end")&&!!g.result;
 const busy=sending||playing||s.version!==latest.version;
 const mode:Edition=g.mode,people=s.players.length,meta=(c:number)=>cardMeta(mode,people,c),value=(c:number)=>meta(c).value,role=(c:number)=>meta(c).name;
 const goal=mode==="big"?0:mode==="premium"?premiumThreshold(people):winThreshold(people);
 const ids=useMemo(()=>cardIds(mode,people),[mode,people]);
 const reply=home&&"reply" in home?home.reply:null,publicReply="reply" in g?g.reply:null;
 const played=g.log.filter(e=>e.kind==="played"&&e.card!==undefined),lastPlayed=played.at(-1),earlier=played.slice(-4,-1),latestNote=g.log.at(-1);
 const calls=openGuesses(g.log),lastCall=calls.find(c=>c.last);
 const called=(c:{guess:number;byNumber:boolean})=>c.byNumber?c.guess+" 点":value(c.guess)+" "+role(c.guess);
 const [choice,setChoice]=useState<number|null>(null),[pickedIndex,setPickedIndex]=useState<number|null>(null),[targets,setTargets]=useState<number[]>([]),[guess,setGuess]=useState<number|null>(null);
 const [keep,setKeep]=useState<number|null>(null),[flip,setFlip]=useState(false),[notes,setNotes]=useState(false),[hover,setHover]=useState<{seat:number|null;table:boolean;card:number}|null>(null);
 const clear=()=>{setChoice(null);setPickedIndex(null);setTargets([]);setGuess(null);};
 useEffect(()=>{clear();setKeep(null);setFlip(false);},[g.phase,g.turn,g.round,s.match]);

 /* 刚看到的私密手牌：弹出来，本人点掉才收；同时记进「记录」 */
 const known=useRef<Set<string>>(new Set((home?.intel??[]).map(e=>s.match+":"+e.event)));
 useEffect(()=>{
  const fresh=new Map<string,Secret>();
  for(const e of home?.intel??[]){
   const id=s.match+":"+e.event;if(known.current.has(id)&&!fresh.has(id))continue;
   known.current.add(id);const x=fresh.get(id)??{id,title:e.kind==="baron"||e.kind==="queen"?"比牌结果 · 只有你们两人看得到":"只有你看得到",cards:[]};x.cards.push({seat:e.seat,seen:e.seen});fresh.set(id,x);
  }
  if(fresh.size)setSecrets(v=>[...v,...fresh.values()]);
 },[home?.intel,s.match]);
 const secret=secrets[0];

 const optOf=(c:number|null)=>home?.choices.find(x=>x.card===c);
 const opt=isTurn&&g.phase==="play"?optOf(choice):undefined,toPick:number[]=opt?.targets??[];
 const multi=opt&&"max" in opt?opt:null,min=multi?.min??(toPick.length?1:0),max=multi?.max??min,must=multi?.must;
 const chosen=toPick.length===1?toPick:must!==undefined?[...new Set([must,...targets.filter(i=>toPick.includes(i))])]:targets.filter(i=>toPick.includes(i));
 const valid=chosen.length>=min&&chosen.length<=max;
 const guesses:number[]=opt?.guess?(multi?multi.guesses:ranks.filter(id=>id!==1&&meta(id).qty>0)):[];
 const guessing=!!opt?.guess&&valid&&!ended&&!busy;
 const mine=!ended&&isTurn&&!!home&&!!g.seats[my]?.alive,canPlay=mine&&g.phase==="play"&&!busy;
 function submit(o:NonNullable<typeof opt>,ts:number[],gs:number|null){
  haptic("tap");send(mode==="premium"?{type:"PLAY",card:o.card,targets:ts,guess:gs??undefined}:{type:"PLAY",card:o.card,target:ts[0],guess:gs??undefined});
 }
 function pick(c:number,i:number){if(choice===c&&pickedIndex===i){clear();cue("drop");return;}setChoice(c);setPickedIndex(i);setTargets([]);setGuess(null);cue("pick");haptic("tap");}
 function toggleTarget(i:number){
  if(i===must)return;cue("pick");haptic("tap");
  if(max<=1){setTargets([i]);return;}
  if(chosen.includes(i)){setTargets(targets.filter(x=>x!==i));return;}
  if(chosen.length<max)setTargets([...targets,i]);
 }
 const drag=useCardDrag({enabled:canPlay,over:(d,c)=>setHover(h=>!d?null:h&&h.seat===d.seat&&h.table===d.table&&h.card===c?h:{...d,card:c}),
  drop:(d:Drop,c:number,i:number)=>{
   const o=optOf(c),el=root.current?.querySelector(`.ll-hand [data-index="${i}"]`)??null;
   if(!o){fx.refuse(el);return false;}
   if(!d.table&&d.seat===null)return false;
   const seat=d.seat!==null&&o.targets.includes(d.seat)?d.seat:null;
   if(d.seat!==null&&seat===null&&o.targets.length>1){fx.refuse(el);return false;}
   setChoice(c);setPickedIndex(i);setGuess(null);const ts=seat!==null?[seat]:o.targets.length===1?[...o.targets]:[];setTargets(ts);cue("drop");
   const need="max" in o?o.min:o.targets.length?1:0,single=!("max" in o)||o.max<=1&&o.must===undefined;
   // 不需要再选什么、也不会害自己退席，就直接打出；否则停在选好的状态等确认
   if(single&&ts.length===need&&!o.guess&&!o.thrownOut&&!(c===5&&ts[0]===my&&home?.hand.includes(9))){submit(o,ts,null);return true;}
   return false;
  }});
 const hoverOpt=hover?optOf(hover.card):undefined,aimOpt=opt??hoverOpt,aiming=mine&&!busy&&!!aimOpt&&aimOpt.targets.length>0;
 const bottom=home?.hand.filter((_,i)=>i!==keep)??[];
 const suicide=!!opt&&(opt.thrownOut||opt.card===5&&chosen[0]===my&&!!home?.hand.includes(9));
 const countess=mine&&home!.choices.length===1&&home!.hand.length>1&&new Set(home!.hand).size>1;
 const waiting=g.phase==="chancellor"?"正在秘密选牌":publicReply?.kind==="bishop"?"被猜中，正在决定要不要换牌":publicReply?"正在决定要看哪一手牌":"正在选牌";
 const heading=ended?(g.phase==="finished"?"信已送达":"第 "+g.round+" 轮揭晓"):publicReply?(isTurn?"轮到你回应":"正在回应"):isTurn?"轮到你送信":"的回合",named=!ended&&!isTurn;
 const hint=ended?"看看这一轮是谁的信":mine&&busy&&opt?"打出了"+role(opt.card):!mine?waiting:reply?reply.kind==="bishop"?"留下原来的手牌，或公开弃掉换一张":"两手已交换，可以偷看其中一手":g.phase==="chancellor"?"留一张在手里，其余压到牌堆底":!opt?countess?"这手必须打出伯爵夫人":"点一张牌，或拖到桌上、对手身上":!valid?max>1?"再选要影响的人":"点上面的一位对手":guessing?"选一个你猜的"+(mode==="premium"?"点数":"角色"):toPick.length&&chosen.length?"对 "+chosen.map(i=>whom(s,i)).join("、")+" 生效":toPick.length||!INERT.includes(opt.card)?"按下面的按钮打出":"没有人可选，打出也不会发动";

 /** 还没现身的牌：总数减去公开弃牌、桌外明牌和自己手里的 */
 const unseen=useMemo(()=>{
  const left=new Map<number,number>(),gone=[...g.seats.flatMap(x=>x.discard as number[]),...(g.exposed as number[]),...((home?.hand??[]) as number[])];
  for(const id of ids)left.set(id,cardMeta(mode,people,id).qty);for(const c of gone)left.set(c,(left.get(c)??0)-1);
  const by=new Map<number,{left:number;names:string[]}>();for(const id of ids){const v=cardMeta(mode,people,id),x=by.get(v.value)??{left:0,names:[]};x.left+=Math.max(0,left.get(id)??0);x.names.push(v.name);by.set(v.value,x);}
  return [...by].sort((a,b)=>a[0]-b[0]);
 },[g,home,ids,mode,people]);
 const showGuessCounts=s.showGuessCounts!==false;
 const leftOf=(c:number)=>unseen.find(([v])=>v===(mode==="premium"?c:value(c)))?.[1].left??0;

 const seatView=(i:number)=>{
  const p=s.players[i]!,a=g.seats[i]!,self=i===my,legal=aiming&&aimOpt!.targets.includes(i),picked=!!opt&&chosen.includes(i)||hover?.seat===i&&legal;
  const state=!a.alive?"已退席":!p.online?"离线":aiming?legal?picked?"已选中":"可以选":a.protected?"受保护":"":a.protected?"受保护":"forced" in a&&a.forced?"被指定":"bet" in a&&a.bet?"被押注":i===g.turn&&!ended?(self?"轮到你":"思考中"):"";
  const call=calls.filter(c=>c.target===i).at(-1),discard=a.discard as number[];
  const body=<>{!self&&a.alive&&<span className="ll-hold"><CardBack/></span>}
   <span className="ll-seat-initial" aria-hidden="true">{/^人机\d/.test(p.name)?p.name.slice(2):Array.from(p.name)[0]}{a.protected&&<i className="ll-aegis"/>}</span>
   <span className="ll-seat-label"><b title={p.name}>{whom(s,i)}</b><em className="ll-favor" aria-label={a.favor+" 枚好感"}><i data-filled={a.favor>0||undefined}/>{a.favor}{goal>0&&<small>/{goal}</small>}</em></span>
   <small className="ll-seat-state" data-kind={!a.alive?"out":a.protected?"shield":legal?"legal":undefined}>{state}</small></>;
  return <div key={p.id} className="ll-seat" style={{"--ink":INK[i%8]} as CSSProperties} data-seat-index={i} data-me={self} data-turn={i===g.turn&&!ended} data-out={!a.alive} data-shield={a.protected} data-trail={!self&&discard.length>0||undefined} data-aim={aiming?legal?picked?"chosen":"possible":"blocked":undefined}>
   {legal?<button type="button" data-ll-seat-action={i} aria-pressed={!!opt&&chosen.includes(i)} aria-label={whom(s,i)+(chosen.includes(i)?" · 已选":" · 选择目标")} disabled={busy||i===must} onClick={()=>toggleTarget(i)}>{body}</button>:<div className="ll-seat-body">{body}</div>}
   {!self&&discard.length>0&&<span className="ll-seat-trail" aria-label={"出过 "+discard.map(role).join("、")}>{discard.map((c,j)=><i key={j}>{value(c)}</i>)}</span>}
   {call&&<span className="ll-seat-call" data-hit={call.hit} role="img" aria-label={whom(s,call.seat)+"猜过"+called(call)+(call.hit?"，猜中":"，没猜中")}>{call.hit?"是":"非"}{call.byNumber?call.guess:value(call.guess)}</span>}
  </div>;
 };
 const others=s.players.map((_,i)=>(Math.max(0,my)+(my>=0?1:0)+i)%people).filter(i=>i!==my).slice(0,my>=0?people-1:people);
 const confirmText=sending?"等待牌桌确认…":!opt?"":!valid?"先选一位对手":opt.guess&&guess===null?(mode==="premium"?"先选要猜的点数":"先选要猜的角色"):"打出"+role(opt.card)+(chosen.length?chosen[0]===my&&chosen.length===1?"，对自己":"":""),confirmTail=!opt||!valid||opt.guess&&guess===null?"":(guess!==null?"，猜 "+(mode==="premium"?guess+" 点":role(guess)):"");
 const seated=!!home&&!!g.seats[my]?.alive;

 return <section className="ll-table" ref={root} data-testid="ll-table" data-phase={g.phase} data-edition={mode} data-own-turn={mine} data-playing={playing||undefined} data-aim-step={guessing?"guess":opt?"letter":"idle"} data-drag={hover?hover.table||hover.seat!==null?"over":"on":undefined} data-version={s.version} data-testid-turn={g.turn} data-ended={ended&&curtain||undefined}
  onPointerDown={e=>{if(playing&&!(e.target as Element).closest("button,a,dialog"))fx.hurry();}}>
  <header className="ll-turn" role="status"><span className="ll-round-counter">第 {g.round}{mode==="big"?"/"+BIG_ROUNDS:""} 轮</span><div><h2 key={g.turn+heading}>{named&&<Who s={s} i={g.turn}/>}{heading}</h2><p>{hint}</p></div><button type="button" className="ll-notes-open" onClick={()=>setNotes(true)}>记录</button></header>
  <section className="ll-rail" data-count={others.length} aria-label="其他玩家与好感">{others.map(seatView)}</section>
  <div className="ll-board">
   <div className="ll-deck" role="img" aria-label={"牌堆剩余 "+g.deckCount+" 张"}><span className="ll-deck-prop" style={{"--thick":Math.min(9,Math.ceil(g.deckCount/2))} as CSSProperties} data-empty={g.deckCount===0||undefined}><CardBack/></span><span className="ll-deck-count">牌堆 <b>{g.deckCount}</b></span></div>
   <div className="ll-last"><div className="ll-drop">
     {earlier.map((e,i)=><span aria-hidden="true" className="ll-previous-slip" data-layer={earlier.length-i} key={e.id}><CardFace card={e.card!} people={people} mode={mode} small/></span>)}
     {lastPlayed?<div key={lastPlayed.id} className="ll-played-slip" role="img" aria-label={"刚打出 "+role(lastPlayed.card!)}><CardFace card={lastPlayed.card!} people={people} mode={mode} small/></div>:<span className="ll-empty-seal" role="img" aria-label="还没有人出牌"/>}
    </div>
    <div className="ll-word" aria-live="polite">
     {lastCall&&<span key={"call"+lastCall.id} className="ll-guess-call" data-testid="ll-guess-call" data-hit={lastCall.hit}><span>{whom(s,lastCall.seat)}猜{whom(s,lastCall.target)}是</span><b>{called(lastCall)}</b><i>{lastCall.hit?"猜中了":"没猜中"}</i></span>}
     {latestNote&&!(lastCall&&(latestNote.kind==="miss"||latestNote.kind==="out"&&latestNote.reason==="guard"))&&<span key={latestNote.id} className="ll-public-receipt" data-kind={latestNote.kind}>{story(s,latestNote).replace(/；那张不选人.*$/,"")}</span>}
    </div></div>
   <div className="ll-side">{g.exposed.length>0&&<div className="ll-exposed"><small>桌外明牌</small><span>{g.exposed.map((c,j)=><i key={j}><CardFace card={c} people={people} mode={mode} small/></i>)}</span></div>}</div>
  </div>
  {!ended&&showGuessCounts&&<div className="ll-unseen" role="img" aria-label={"还没现身的牌："+unseen.map(([v,x])=>v+" "+x.names.join("或")+" "+x.left+" 张").join("，")}><small>还没<br/>现身</small>{unseen.map(([v,x])=><span key={v} data-none={x.left===0||undefined} title={x.names.join("、")}><b>{v}</b><i>{"×"+x.left}</i></span>)}</div>}

  {ended?curtain&&<Result s={s} g={g} busy={busy} send={send} goal={goal} meta={meta}/>:<section className="ll-hand-area" data-testid="ll-hand" data-guessing={guessing||undefined}>
   {home&&g.seats[my]&&<div className="ll-self">{seatView(my)}<span className="ll-self-trail">{(g.seats[my]!.discard as number[]).length>0&&<><small>你出过</small>{(g.seats[my]!.discard as number[]).slice(-6).map((c,j)=><i key={j}>{value(c)}</i>)}</>}</span></div>}
   {seated?<div className="ll-hand" data-card-count={home!.hand.length} inert={guessing||undefined}>
    {home!.hand.map((c,i)=>{
     const label=role(c)+" · "+value(c),chancellor=mine&&g.phase==="chancellor",can=mine&&g.phase==="play"&&home!.choices.some(o=>o.card===c),sel=chancellor?keep===i:choice===c&&pickedIndex===i;
     return mine&&(chancellor||g.phase==="play")?<button key={i} type="button" className="ll-card" data-ll-card={c} data-index={i} data-locked={!chancellor&&!can||undefined} aria-label={label} aria-pressed={sel} disabled={busy||!chancellor&&!can}
       {...(chancellor?{}:{onPointerDown:drag.onPointerDown,onPointerMove:drag.onPointerMove,onPointerUp:drag.onPointerUp,onPointerCancel:drag.onPointerCancel})}
       onClick={()=>{if(drag.swallow())return;if(chancellor){setKeep(i);setFlip(false);cue("pick");haptic("tap");}else pick(c,i);}}><CardFace card={c} people={people} mode={mode}/></button>
      :<article key={i} className="ll-card" data-ll-card={c} data-index={i} aria-label={label}><CardFace card={c} people={people} mode={mode}/></article>;
    })}
   </div>:<div className="ll-observer"><span className="ll-empty-seal"/><b>{home?"你这轮已经退席":"你在旁观"}</b><span>{home?"看看谁能把信送到，下一轮再回来。":"等这局结束，请房主开下一局再入座。"}</span></div>}
   {guessing&&<div className="ll-guess-panel" role="group" aria-label={"猜"+chosen.map(i=>whom(s,i)).join("、")+"手里的牌"}>
     <header><b><Who s={s} i={chosen[0]!}/>手里是哪张？</b><button type="button" onClick={()=>{if(toPick.length>1){setTargets([]);setGuess(null);}else clear();cue("drop");}}>{toPick.length>1?"换个人":"换张牌"}</button></header>
     <div className="ll-guesses" data-counts={showGuessCounts} data-numbers={mode==="premium"||undefined}>{guesses.map(c=><button key={c} type="button" data-ll-guess={c} aria-pressed={guess===c} disabled={busy} data-none={showGuessCounts&&leftOf(c)===0||undefined} onClick={()=>{setGuess(c);cue("pick");haptic("tap");}}>
      {mode==="premium"?<><b>{c}</b><span>{unseen.find(([v])=>v===c)?.[1].names.join(" ")}</span></>:<><CourtPortrait rank={c as (typeof ranks)[number]}/><b>{value(c)}</b><span>{role(c)}</span></>}{showGuessCounts&&<i>{leftOf(c)?"剩 "+leftOf(c):"没了"}</i>}</button>)}</div>
    </div>}
   <div className="ll-workbench ll-controls">
    {error&&<p className="ll-inplace-error" role="alert">{error}</p>}
    {!s.away||s.away.seat===my?null:<p className="ll-host-away" data-testid="ll-away">{whom(s,s.away.seat)}已离线，约 {Math.max(1,Math.ceil((s.away.deadline-(s.serverNow??Date.now()))/1000))} 秒内没回来，系统会代为出牌。</p>}
    {suicide&&<p className="ll-warning">打出这张，你这一轮会退席。</p>}
    {countess&&!opt&&<p className="ll-warning">手里有国王或王子，只能打出伯爵夫人。</p>}
    {mine&&g.phase==="chancellor"&&<>{keep!==null&&bottom.length===2&&<div className="ll-action-row"><span>牌堆底先后：{(flip?[...bottom].reverse():bottom).map(role).join("、")}</span><button type="button" disabled={busy} onClick={()=>setFlip(!flip)}>调换顺序</button></div>}
     <button type="button" className="ll-primary" disabled={busy||keep===null} onClick={()=>{const k=keep!==null?home!.hand[keep]:undefined;if(isRank(k)&&bottom.every(isRank))send({type:"KEEP",keep:k,bottom:flip?[...bottom].reverse():bottom});}}>{keep===null?"先选一张留下":"留下"+role(home!.hand[keep]!)}</button></>}
    {mine&&g.phase==="play"&&opt&&!playing&&<><button type="button" className="ll-primary" data-testid="ll-confirm" data-danger={suicide||undefined} disabled={busy||!valid||!!opt.guess&&guess===null} onClick={()=>submit(opt,chosen,guess)}>{confirmText}{!sending&&confirmText.startsWith("打出")&&<>{!(chosen[0]===my&&chosen.length===1)&&chosen.length>0&&<> → <Names s={s} list={chosen}/></>}{confirmTail}</>}</button></>}
    {reply&&<div className="ll-reply" data-testid="ll-reply">{reply.kind==="bishop"?<><button type="button" disabled={busy} onClick={()=>send({type:"PREMIUM_REPLY",choice:"keep"})}>保留当前手牌</button><button type="button" className="ll-primary" disabled={busy} onClick={()=>send({type:"PREMIUM_REPLY",choice:"replace"})}>公开弃牌并换一张</button></>
     :<>{reply.targets.map(i=><button key={i} type="button" disabled={busy} onClick={()=>send({type:"PREMIUM_REPLY",choice:"view",target:i})}>查看{whom(s,i)}的手牌</button>)}<button type="button" disabled={busy} onClick={()=>send({type:"PREMIUM_REPLY",choice:"skip"})}>不看，继续</button></>}</div>}
   </div>
  </section>}

  <div className="ll-veil" aria-hidden="true"/><canvas className="ll-bits" aria-hidden="true"/><div className="ll-fx" aria-hidden="true"/>
  <div className="ll-faces" aria-hidden="true"><div data-face="back"><CardBack/></div>{ids.map(id=><div key={id} data-face={id}><CardFace card={id} people={people} mode={mode} small/></div>)}</div>
  {secret&&!playing&&<div className="ll-secret" role="dialog" aria-modal="true" aria-label={secret.title} data-testid="ll-secret"><div><small>{secret.title}</small><div className="ll-secret-cards">{secret.cards.map(c=><figure key={c.seat}><CardFace card={c.seen} people={people} mode={mode}/><figcaption><Who s={s} i={c.seat}/>手里是{role(c.seen)}</figcaption></figure>)}</div>
   <button type="button" className="ll-primary" autoFocus onClick={()=>{cue("drop");setSecrets(v=>v.slice(1));}}>我知道了</button></div></div>}
  {notes&&<Notes s={s} onClose={()=>setNotes(false)}/>}
 </section>;
}

function Result({s,g,busy,send,goal,meta}:{s:LLSnapshot;g:NonNullable<LLSnapshot["table"]>;busy:boolean;send:(a:LLAction)=>void;goal:number;meta:(c:number)=>ReturnType<typeof cardMeta>}){
 const r=g.result!,my=s.mySeat,mode=g.mode,final=g.phase==="finished",[youngest,setYoungest]=useState<number|null>(null);
 const playoff="playoff" in r?r.playoff:undefined;
 const tiebreak=!final?(mode==="big"?g.round===BIG_ROUNDS?r.winners:r.roundWinners:mode==="premium"?playoff??r.roundWinners:undefined):undefined;
 const overall=g.seats.map((seat,i)=>({seat:i,favor:seat.favor})).sort((a,b)=>b.favor-a.favor||a.seat-b.seat);
 const best=r.revealed.filter(x=>r.roundWinners.includes(x.seat)),names=(v:number[])=>v.map(i=>whom(s,i)).join("、");
 return <section className="ll-result" data-testid="ll-result" data-final={final||undefined}>
  <div className="ll-result-scroll">
  {final&&<section className="ll-match-result" aria-label="整局总结" data-testid="ll-match-result">
   <div className="ll-princess" aria-hidden="true"><CourtPortrait rank={9}/></div>
   <div><span className="ll-result-kicker">{mode==="big"?"八轮总好感":"整局共 "+g.round+" 轮"}</span><h3><Names s={s} list={r.winners}/>获胜</h3><p>{r.winners.length>1?"他们的信都":r.winners[0]===my?"你的信":"这封信"}送到了公主手里，好感 {Math.max(...r.winners.map(i=>g.seats[i]!.favor))} 枚。</p></div>
   {mode==="big"&&<p className="ll-score-explanation">八轮的好感加总决定整局赢家。同分时按房主确认的座位裁定。</p>}
  </section>}
  <section className="ll-round-result" aria-label="本轮开牌与获心" data-testid="ll-round-result">
   <span className="ll-result-kicker">第 {g.round} 轮 · 开牌</span>
   <h3>{r.roundWinners.length>0?<><Names s={s} list={r.roundWinners}/>赢了这轮</>:"本轮提前结束"}</h3>
   <p>{r.reason==="bonus"?"角色效果送来了赢得比赛的最后一枚好感。":r.reason==="last"?"只剩一位送信人仍在场。":"牌堆用尽，在场的人亮出手牌，点数最大的赢。"}</p>
   {best.length>0&&<div className="ll-winning-cards" aria-label="公开的本轮胜牌">{best.map(x=><div key={x.seat} className="ll-win-mini"><CardFace card={x.card} people={s.players.length} mode={mode} small/></div>)}</div>}
   <RevealReceipt rows={r.revealed} winners={r.roundWinners} comparison={"comparison" in r?r.comparison:undefined} who={i=>whom(s,i)} meta={meta}/>
   {r.spyWinner!==null&&<p>{whom(s,r.spyWinner)}因间谍额外得到一枚好感。</p>}
  </section>
  <ul className="ll-scoreboard" aria-label="累计好感">{overall.map(p=><li key={p.seat} data-winner={final?r.winners.includes(p.seat):r.roundWinners.includes(p.seat)}><b>{whom(s,p.seat)}</b><span className="ll-tokens" aria-label={p.favor+" 枚好感"}>{goal>0?Array.from({length:Math.max(goal,p.favor)},(_,i)=><i key={i} data-filled={i<p.favor||undefined}/>):null}<em>{p.favor}</em></span></li>)}</ul>
  {playoff&&<p className="ll-warning">同时达标：{names(playoff)}进入决胜回合，其他人留在原座旁观。</p>}
  {my===s.host&&tiebreak&&tiebreak.length>1&&<label className="ll-tiebreak">{mode==="premium"?"在并列者中确认先手（原版按最近约会）":g.round===BIG_ROUNDS?"请确认并列第一中最年轻的玩家":"请选择并列赢家中最年轻的人先手"}<select value={youngest??""} onChange={e=>setYoungest(e.target.value===""?null:Number(e.target.value))}><option value="">请选择座位</option>{tiebreak.map(i=><option key={i} value={i}>{whom(s,i)}</option>)}</select></label>}
  </div>
  {my===s.host&&(!final||!s.party)?<button type="button" className="ll-primary" disabled={busy||!!tiebreak&&tiebreak.length>1&&youngest===null} onClick={()=>send(final?{type:"REMATCH"}:{type:"NEXT",starter:youngest??undefined})}>{final?"再来一局":playoff?"开启决胜轮":mode==="big"&&g.round===BIG_ROUNDS?"确认最终获胜者":"洗牌，开始下一轮"}</button>
   :<small className="ll-result-wait">{!final?"等待房主发下一轮。":s.party?"可回房间，或由房主再来一局。":"等待房主再开一局。"}{!s.party&&s.players[s.host]&&!s.players[s.host]!.online&&<span className="ll-host-away">房主暂时离线。1 分钟内没回来，会自动交给在线的人接任房主。</span>}</small>}
 </section>;
}
