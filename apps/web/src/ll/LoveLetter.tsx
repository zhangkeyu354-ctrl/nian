import {useEffect,useLayoutEffect,useRef,useState,type CSSProperties} from "react";
import {BIG_ROUNDS,cardCounts,isRank,names,ranks,valueFor,winThreshold,type Rank,type Story} from "../../../../packages/love-letter/src/engine.ts";
import {editionIds,editionName,editions,eligible,validSizes,type Edition} from "../../../../packages/love-letter/src/modes.ts";
import {premiumCards,premiumCount,premiumIds,premiumIsCard,premiumThreshold,type PremiumStory} from "../../../../packages/love-letter/src/premium.ts";
import type {LLAction,LLSnapshot} from "../../../../packages/love-letter/src/protocol.ts";
import {TokenRoomLifecycle} from "../TokenRoomLifecycle.tsx";
import {CourtMark,CourtPortrait,DeskEtching,LetterSeal,WaxToken,roleRules} from "./art.tsx";
import {RevealReceipt} from "./RevealReceipt.tsx";
import {openGuesses} from "./guess.ts";
import {createLoveLetter,llStore,seatKey,useLoveLetter} from "./ll-net.ts";
import "./love-letter.css";
import "./court-stage.css";
import "./letterpress.css";
import "./correspondence.css";
import courtDesk from "./props/court-desk.webp";
import "./desk-surface.css";
import "./finish.css";

function DeskSurface(){
 const [loaded,setLoaded]=useState(false);
 return <div className="ll-table-inlay" data-desk-texture={loaded?"ready":undefined} aria-hidden="true">
  <DeskEtching/>
  <img className="ll-court-desk-art" src={courtDesk} width={1760} height={391} alt="" draggable={false} decoding="async"
   onLoad={()=>setLoaded(true)} onError={()=>setLoaded(false)}/>
 </div>;
}

const link=(code:string)=>"/?game=ll&room="+encodeURIComponent(code);
const codeOK=(s:string)=>/^[A-HJ-NP-Z2-9]{4}$/.test(s);
const nonce=()=>[...crypto.getRandomValues(new Uint8Array(16))].map(n=>n.toString(16).padStart(2,"0")).join("");
const activeLaunches=new Map<string,ReturnType<typeof createLoveLetter>>();
function goCreate(id:string){
 const known=llStore.get("ll-launch:"+id);
 if(codeOK(known))return Promise.resolve({ok:true,code:known} as const);
 const pending=activeLaunches.get(id);if(pending)return pending;
 const p=createLoveLetter(id).then(r=>{if(r.ok)llStore.set("ll-launch:"+id,r.code);return r;}).finally(()=>activeLaunches.delete(id));
 activeLaunches.set(id,p);return p;
}
function cardMeta(edition:Edition,people:number,id:number){
 if(edition==="premium"&&premiumIsCard(id)){const x=premiumCards[id];return {name:x.name,value:x.value,qty:premiumCount(id,people),art:x.faces as Rank,rule:x.short};}
 if(edition!=="premium"&&isRank(id))return {name:names[id],value:valueFor(id,edition),qty:cardCounts(edition,people)[id],art:id,rule:roleRules[id]};
 return {name:"未知角色",value:0,qty:0,art:0 as Rank,rule:""};
}
function RuleSheet({edition="modern",people=2}:{edition?:Edition;people?:number}){
 const playerCount=Math.max(editions[edition].min,people);
 const cardList=(edition==="premium"?premiumIds:ranks).map(id=>[id,cardMeta(edition,playerCount,id)] as const).filter(([,c])=>c.qty>0);
 return <details className="ll-rules"><summary>怎么算 · 角色与牌数</summary>
 <p>{editionName(edition)} · {validSizes(edition)}。每人先持一张秘密角色牌，每手摸一张再选一张打出。活到最后或牌堆用尽时仍保有最高牌者，能把信送到。</p>
 {edition==="big"?<p>牌组随人数变动。原版单轮比牌并列最高者各得一枚好感，其中最年轻者下轮先手。八轮后比总好感。</p>:edition==="premium"?<p>2/3/4 人需 7/5/4 枚好感，5–8 人需 4 枚。单轮牌值并列先比弃牌总值，再同为本轮赢家；全场同时达标只让并列者加赛。5–8 人加额外角色，侍卫按数字猜，多个角色可以同点。</p>:<p>采用现代规则书的胜利门槛；2/3/4 人依次需 6/5/4 枚，现代标准版另可 5–6 人（3 枚）。并列最高都得好感，下轮先手在其中随机选。</p>}
 {edition==="big"&&<p className="ll-rule-ruling"><b>本站推断：</b>原版未明确整局同分。八轮后好感并列最高，由房主在这些玩家中确认最年轻者，不需填写生日。</p>}
 {edition==="premium"&&<><p className="ll-rule-ruling"><b>本站裁定：</b>主教只猜其他玩家，不能猜 1。原版规则书对这两点没写明。</p>
 <p className="ll-rule-ruling"><b>本站房规：</b>刺客自动亮牌反制；加赛沿用本场牌组，剩两人也不换小牌组；轮末遇到公主、主教与第三人循环互克，先排除主教，其余按实算点数比较。</p></>}
 <p>每轮有一张暗放备用牌，两人再公开移除三张。原版首轮先手可由房主手选。</p>
 <ol>{cardList.map(([id,c])=><li key={id}><b>{c.value} · {c.name} · {c.qty} 张</b><span>{c.rule}</span></li>)}</ol>
 </details>}
function RuleDialog({edition,people,onClose}:{edition?:Edition;people?:number;onClose:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 useLayoutEffect(()=>{
  const el=ref.current;
  if(!el)return;
  if(typeof el.showModal==="function"){if(!el.open)el.showModal();}
  else el.open=true;
  return ()=>{if(el.open&&typeof el.close==="function")el.close();};
 },[]);
 return <dialog ref={ref} className="ll-rule-dialog" aria-labelledby="ll-rule-dialog-title" onCancel={e=>{e.preventDefault();onClose();}}>
  <header><h2 id="ll-rule-dialog-title">宫廷寄信须知</h2><button type="button" onClick={onClose}>关闭规则</button></header>
  <RuleSheet edition={edition} people={people}/>
 </dialog>;
}
function Entry({direct=false,launcher=""}:{direct?:boolean;launcher?:string}){
 const [code,setCode]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const id=useRef(""),lock=useRef(false);
 async function create(){
  if(lock.current)return;lock.current=true;setBusy(true);setError("");
  try{
   if(!id.current){
    const stored=launcher||sessionStorage.getItem("ll-open-intent")||"";
    id.current=/^[0-9a-f]{32}$/.test(stored)?stored:nonce();
    sessionStorage.setItem("ll-open-intent",id.current);
   }
   const r=await goCreate(id.current);
   if(r.ok){if(!launcher){sessionStorage.removeItem("ll-open-intent");llStore.set("ll-launch:"+id.current,"");}location.replace(link(r.code));return;}
   setError(r.error);
  }catch{setError("开房遇到问题，请重试。");}
  finally{lock.current=false;setBusy(false);}
 }
 useEffect(()=>{if(direct)void create();},[direct]);
 return <main className="ll-app ll-entry" data-testid="ll-entry">
  <section className="ll-invitation"><div className="ll-invitation-art" aria-hidden="true"><DeskEtching/></div><aside>王庭邮局 · 夜间开封</aside><LetterSeal/><h1>情书</h1><p>不是每封信，都能送到公主手里。</p><div className="ll-entry-actions">
   <button className="ll-primary" disabled={busy} onClick={()=>void create()}>{busy?"正在开启牌桌…":"开启牌桌"}</button>
   <form onSubmit={e=>{e.preventDefault();if(codeOK(code))location.assign(link(code));}}>
    <label>房间号<input value={code} onChange={e=>setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,4))} autoCapitalize="characters"/></label>
    <button disabled={!codeOK(code)}>加入房间</button>
   </form>
  </div><small>2–8 人 · 多种版本 · 联机推理</small><a href="/">返回大厅</a><output role="alert">{error}</output></section>
  <RuleSheet/>
 </main>
}
const whom=(s:LLSnapshot,i:number|undefined)=>i===undefined?"":i===s.mySeat?"你":s.players[i]?.name??"玩家";
function story(s:LLSnapshot,e:Story|PremiumStory){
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
function Card({card,people,mode,selected=false,disabled=false,onPick}:{card:number;people:number;mode:Edition;selected?:boolean;disabled?:boolean;onPick?:()=>void}){
 const {value,name,qty,art,rule}=cardMeta(mode,people,card),label=name+" · "+value;
 const body=<><span className="ll-card-head"><b>{value}</b><strong>{name}</strong><CourtMark rank={art}/>{selected&&<span className="ll-card-fold" aria-hidden="true"/>}</span><span className="ll-card-engraving"><CourtPortrait rank={art} variant={card>=10?card:undefined}/><span className="ll-card-pips" aria-label={qty+" 张同角色牌"}>{Array.from({length:qty},(_,i)=><i key={i}/>)}</span></span><span className="ll-card-caption"><span className="ll-card-rule">{rule}</span></span></>;
 return onPick?<button className="ll-card" type="button" data-ll-card={card} aria-label={label} aria-pressed={selected} disabled={disabled} onClick={onPick}>{body}</button>:<article className="ll-card" data-ll-card={card} aria-label={label}>{body}</article>;
}
const ownPerspective=(i:number,my:number,count:number)=>i===(my>=0?my:count-1);
function seatPlace(i:number,count:number,my:number){
 const offset=(i-(my>=0?my:count-1)+count)%count;
 const angle=Math.PI*(count===2?.5:(offset-1)/(count-2));
 const ink=["#b68172","#b28e74","#8a8d78","#89697d","#a17a78","#8e8799","#b5956c","#a47568"][i%8];
 return {"--seat-ink":ink,"--seat-x":(offset?50-41*Math.cos(angle):29)+"%","--seat-y":(offset?62-56*Math.sin(angle):90)+"%"} as CSSProperties;
}
function CourtTable({s,busy,send,error}:{s:LLSnapshot;busy:boolean;send:(action:LLAction)=>void;error:string}){
 const g=s.table!,my=s.mySeat,isTurn=my===g.turn,home=s.self,ended=g.phase==="finished"||g.phase==="round-end";
 const mode=g.mode,people=s.players.length,meta=(c:number)=>cardMeta(mode,people,c),value=(c:number)=>meta(c).value,role=(c:number)=>meta(c).name;
 const playoff=g.result&&"playoff" in g.result?g.result.playoff:undefined;
 const tiebreak=g.phase==="round-end"?(mode==="big"?g.round===BIG_ROUNDS?g.result?.winners:g.result?.roundWinners:mode==="premium"?playoff??g.result?.roundWinners:undefined):undefined;
 const reply=home&&"reply" in home?home.reply:null;
 const publicReply="reply" in g?g.reply:null;
 const [youngest,setYoungest]=useState<number|null>(null);
 const endResult=g.phase==="finished"?g.result:null;
 const overall=g.seats.map((seat,i)=>({seat:i,favor:seat.favor})).sort((a,b)=>b.favor-a.favor||a.seat-b.seat);
 const latest=g.log.at(-1),played=g.log.filter(e=>e.kind==="played"&&e.card!==undefined),lastPlayed=played.at(-1);
 const earlier=played.slice(-3,-1);
 const calls=openGuesses(g.log),lastCall=calls.find(c=>c.last);
 const called=(c:{guess:number;byNumber:boolean})=>c.byNumber?c.guess+" 点":value(c.guess)+" "+role(c.guess);
 const callFace=(c:{guess:number;byNumber:boolean})=>c.byNumber?c.guess:value(c.guess);
 const tableRef=useRef<HTMLElement>(null),lastSeen=useRef(lastPlayed?.id),favorSeen=useRef(g.seats.map(x=>x.favor));
 useLayoutEffect(()=>{
  const stage=tableRef.current,old=lastSeen.current,lastFavor=favorSeen.current;
  lastSeen.current=lastPlayed?.id;favorSeen.current=g.seats.map(seat=>seat.favor);
  if(!stage||typeof matchMedia!=="function"||matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  const at=(i:number)=>stage.querySelector<HTMLElement>(`.ll-seat[data-seat-index="${i}"]`);
  function motion(from:Element|null,to:Element|null,reward=false){
   if(!from||!to||typeof to.animate!=="function")return;
   const a=from.getBoundingClientRect(),b=to.getBoundingClientRect();
   if(!a.width||!a.height||!b.width||!b.height)return;
   const origin=`${a.x+a.width/2-b.x-b.width/2}px ${a.y+a.height/2-b.y-b.height/2}px`;
   to.animate([{translate:origin,scale:.68,opacity:reward?0:.6},{translate:"0 0",scale:reward?1.27:1,opacity:1,offset:.86},{scale:1,opacity:1}],{duration:reward?475:360,easing:"cubic-bezier(.17,.76,.31,1)"});
  }
  if(lastPlayed&&old!==lastPlayed.id){
   const pos=lastPlayed.seat===my?stage.querySelector(".ll-hand")??at(lastPlayed.seat):at(lastPlayed.seat);
   motion(pos,stage.querySelector(".ll-played-slip"));
  }
  g.seats.forEach((seat,i)=>{
   if(seat.favor>(lastFavor[i]??seat.favor))motion(stage.querySelector(".ll-result-prop,.ll-last"),at(i)?.querySelector(".ll-wax-token")??null,true);
  });
 },[lastPlayed?.id,g.seats,my]);
 const [choice,setChoice]=useState<number|null>(null),[pickedIndex,setPickedIndex]=useState<number|null>(null),[targets,setTargets]=useState<number[]>([]),[guess,setGuess]=useState<number|null>(null);
 const [keep,setKeep]=useState<number|null>(null),[flip,setFlip]=useState(false);
 useEffect(()=>{setChoice(null);setPickedIndex(null);setTargets([]);setGuess(null);setKeep(null);setFlip(false);},[g.phase,g.turn]);
 const opt=home?.choices.find(c=>c.card===choice);
 const toPick=opt?.targets??[];
 const multi=opt&&"max" in opt?opt:null;
 const min=multi?.min??(toPick.length?1:0),max=multi?.max??min;
 const must=multi?.must;
 const chosenTargets=toPick.length===1?toPick:must!==undefined?[...new Set([must,...targets.filter(i=>toPick.includes(i))])]:targets.filter(i=>toPick.includes(i));
 const chosenTarget=chosenTargets[0]??null;
 const validTargets=chosenTargets.length>=min&&chosenTargets.length<=max;
 const calledTarget=chosenTarget===null?"":whom(s,chosenTarget);
 const guessSubject=calledTarget?"猜 "+calledTarget+" 的":"猜";
 const guessLabel=mode==="premium"?guessSubject+"点数（"+(opt?.card===18?"不猜自己或 1":"不能猜 1")+"）":guessSubject+"角色（不能猜侍卫）";
 const guesses=opt?.guess?(multi?multi.guesses:ranks.filter(id=>id!==1&&meta(id).qty>0)):[];
 function toggleTarget(i:number){
  if(i===must)return;
  if(max<=1){setTargets([i]);return;}
  if(chosenTargets.includes(i)){setTargets(targets.filter(x=>x!==i));return;}
  if(chosenTargets.length<max)setTargets([...targets,i]);
 }
 const bottom=home?.hand.filter((_,i)=>i!==keep)??[];
 const pendingText=g.phase==="chancellor"?"正在秘密选牌":publicReply?.kind==="bishop"?"正在等被猜中的玩家决定是否换牌":publicReply?"正在等枢机决定查看哪一手":g.result?"本轮信件已揭晓":"正在从手牌中选一位送信人";
 const mine=!ended&&isTurn&&home&&g.seats[my]?.alive;
 const nextMove=opt?meta(opt.card).rule:"";
 const status=reply?reply.kind==="bishop"?"你可以留下原手牌，也可以换一张。":"两人已经交换。你可以秘密查看其中一手。":g.phase==="chancellor"?"选一位留下，余牌压到牌堆底。":choice===null?"选一张牌，看看会发生什么。":!validTargets?"先选收到牌效的对象。":opt?.guess&&guess===null?(mode==="premium"?"请选择要猜的点数。":"请选择要猜的角色。"):chosenTargets.length?"确认交给选中的玩家。":nextMove||"不用选人，可以直接打出。";
 return <section className="ll-table" ref={tableRef} data-testid="ll-table" data-phase={g.phase} data-edition={mode} data-own-turn={!!mine} data-aim-step={opt?.guess&&validTargets?"guess":opt?"letter":"idle"} data-version={s.version} data-testid-turn={g.turn}>
  <header className="ll-turn" role="status"><span className="ll-round-counter">第 {g.round}{mode==="big"?" / "+BIG_ROUNDS:""} 轮</span><div><h2>{ended?"信笺已揭晓":publicReply?(isTurn?"轮到你回应":whom(s,g.turn)+"正在回应"):isTurn?"轮到你送信":whom(s,g.turn)+"的回合"}</h2><p>{ended?"先看这一轮的回执":mine?status:pendingText}</p>{!ended&&s.away&&s.away.seat!==my&&<p className="ll-host-away" data-testid="ll-away">{whom(s,s.away.seat)}已离线，约 {Math.max(1,Math.ceil((s.away.deadline-(s.serverNow??Date.now()))/1000))} 秒内没回来，系统会代为出牌。</p>}</div></header>
  <section className="ll-rail" data-players={people} aria-label="玩家与好感">
   {s.players.map((p,i)=>{
    const a=g.seats[i],aiming=!!mine&&!!opt&&toPick.length>0,legal=aiming&&toPick.includes(i),selected=chosenTargets.includes(i);
    const status=!p.online?"离线":!a.alive?"已退席":a.protected?"受保护":"forced" in a&&a.forced?"指定目标":"bet" in a&&a.bet?"弄臣押注":i===g.turn&&!ended?"正在送信":"在场";
    const caption=aiming?legal?i===must?"指定":selected?"已选":"可选":!a.alive?"已退席":a.protected?"受保护":i===my?"不可自选":"不可选":status;
    const face=<><span className="ll-seat-initial" aria-hidden="true">{a.protected?<CourtMark rank={4}/>:Array.from(p.name)[0]}</span><span className="ll-seat-label"><b title={p.name}>{whom(s,i)}</b><small data-idle={caption==="在场"||undefined}>{caption}</small></span><em aria-label={a.favor+" 枚好感"}><WaxToken filled={a.favor>0}/><b>{a.favor}</b>{mode!=="big"&&<span>/{mode==="premium"?premiumThreshold(people):winThreshold(people)}</span>}</em></>;
    return <div key={p.id} className="ll-seat" style={seatPlace(i,people,my)} data-seat-index={i} data-me={i===my} data-turn={i===g.turn&&!ended} data-out={!a.alive} data-recent-out={latest?.kind==="out"&&latest.seat===i||undefined} data-shield={a.protected} data-aim={aiming?legal?selected?"chosen":"possible":"blocked":undefined}>
     {legal?<button type="button" data-ll-seat-action={i} aria-pressed={selected} aria-label={whom(s,i)+(selected?" · 已选":" · 选择目标")} disabled={busy||i===must} onClick={()=>toggleTarget(i)}>{face}</button>:<div>{face}</div>}
     {!ownPerspective(i,my,people)&&a.alive&&a.discard.length>0&&<span className="ll-seat-history" aria-label={a.discard.length+" 张公开弃牌"}><i aria-hidden="true"/>{a.discard.length}</span>}
     {calls.filter(c=>c.target===i).slice(-1).map(c=><span key={c.id} className="ll-seat-call" data-hit={c.hit} role="img" aria-label={whom(s,c.seat)+"猜过"+called(c)+(c.hit?"，猜中":"，没猜中")}><span>猜</span><b>{callFace(c)}</b>{c.hit?"✓":"✕"}</span>)}
     {aiming&&<span className="ll-seat-symbol" aria-hidden="true"/>}
    </div>;
   })}
  </section>
  <div className="ll-scene">
   <div className="ll-felt"><DeskSurface/>
    <div className="ll-folio" aria-hidden="true"><span/><svg viewBox="0 0 36 32" fill="none"><path d="M18 28c-8-5-15-10-15-17a7 7 0 0 1 13-4l2 3 2-3a7 7 0 0 1 13 4c0 7-7 12-15 17Z" stroke="currentColor" strokeWidth="1.3"/><path d="M9 15h18M12 19h12M18 2v4" stroke="currentColor" strokeWidth=".85"/></svg><span/></div>
    <div className="ll-deck" aria-label={"牌堆剩余 "+g.deckCount+" 张"}><span className="ll-deck-prop"><LetterSeal/></span><span>牌堆 <b>{g.deckCount}</b></span>{g.exposed.length>0&&<small className="ll-exposed"><span>桌外明牌</span><span>{g.exposed.map((c,j)=><i key={j}>{value(c)} {role(c)}</i>)}</span></small>}</div>
    <div className="ll-last" aria-live="polite"><span className="ll-object-label">收信处</span>
     {lastPlayed?.card!==undefined?<div className="ll-public-fan">
      {earlier.map((e,i)=><span aria-hidden="true" className="ll-previous-slip" data-layer={i} key={e.id}><CourtMark rank={meta(e.card!).art}/><small>{value(e.card!)}</small></span>)}
      <div key={lastPlayed.id} className="ll-played-slip"><CourtPortrait rank={meta(lastPlayed.card).art} variant={lastPlayed.card>=10?lastPlayed.card:undefined}/><b><em>{value(lastPlayed.card)}</em>{role(lastPlayed.card)}</b></div>
     </div>:<span className="ll-empty-seal" role="img" aria-label="还没有公开信件"><LetterSeal/></span>}
     {lastCall&&<span key={"call"+lastCall.id} className="ll-guess-call" data-testid="ll-guess-call" data-hit={lastCall.hit}><span>{whom(s,lastCall.seat)}猜{whom(s,lastCall.target)}是</span><b>{called(lastCall)}</b><i>{lastCall.hit?"猜中了":"没猜中"}</i></span>}
     {latest&&!(lastCall&&(latest.kind==="miss"||latest.kind==="out"&&latest.reason==="guard"))&&<span key={latest.id} className="ll-public-receipt" data-kind={latest.kind}>{story(s,latest)}</span>}
    </div>
   </div>
  </div>
  <details className="ll-ledger"><summary>公开弃牌与送信记录</summary>
    <div className="ll-discards">{s.players.map((p,i)=><p key={p.id}><b>{whom(s,i)}</b>{g.seats[i].discard.length?g.seats[i].discard.map((c,j)=><span key={j}>{value(c)} {role(c)}</span>):<small>尚未出牌</small>}</p>)}</div>
    <ol>{g.log.slice().reverse().map(e=><li key={e.id}>{story(s,e)}</li>)}</ol>
  </details>
  {ended&&g.result?<section className="ll-result" data-testid="ll-result">
   <section className="ll-round-result" aria-label="本轮开牌与获心" data-testid="ll-round-result">
    <div className="ll-result-prop ll-open-letter" aria-hidden="true"><LetterSeal/><span className="ll-opening-flap"/><WaxToken filled/></div>
    <span className="ll-result-kicker">第 {g.round} 轮 · 开牌与获心</span>
    {g.result.roundWinners.length>0?<h3>{g.result.roundWinners.map(i=>whom(s,i)).join("、")+"赢了这轮"}</h3>:<h3>本轮提前结束</h3>}
    <p>{g.result.reason==="bonus"?"角色效果送来了赢得比赛的最后一枚好感。":g.result.reason==="last"?"只剩一位送信人仍在场。":"牌堆用尽，仍留场的人公开手牌。"}</p>
    {g.result.revealed.some(r=>g.result!.roundWinners.includes(r.seat))&&<div className="ll-winning-cards" aria-label="公开的本轮胜牌">{g.result.revealed.filter(r=>g.result!.roundWinners.includes(r.seat)).map(r=><div key={r.seat} className="ll-win-mini"><CourtPortrait rank={meta(r.card).art} variant={r.card>=10?r.card:undefined}/><b>{role(r.card)} · {value(r.card)}</b></div>)}</div>}
    <RevealReceipt rows={g.result.revealed} winners={g.result.roundWinners} comparison={"comparison" in g.result?g.result.comparison:undefined} who={i=>whom(s,i)} meta={meta}/>
    {g.result.spyWinner!==null&&<p>{whom(s,g.result.spyWinner)}因间谍额外得到一枚好感。</p>}
   </section>
   {endResult&&<section className="ll-match-result" aria-label="整局总结" data-testid="ll-match-result">
    <div className="ll-result-prop"><LetterSeal/><WaxToken filled/></div>
    <span className="ll-result-kicker">整局总结 · {mode==="big"?"八轮总好感":g.round+" 轮总好感"}</span>
    <h3>{endResult.winners.map(i=>whom(s,i)).join("、")+"获胜"}</h3>
    {mode==="big"&&<p>八轮的好感加总决定整局赢家。同分时按房主确认的座位裁定。</p>}
    <ul className="ll-scoreboard" aria-label="累计好感">{overall.map(p=><li key={p.seat} data-winner={endResult.winners.includes(p.seat)}><b>{whom(s,p.seat)}</b><span>{p.favor} 枚</span></li>)}</ul>
   </section>}
   {playoff&&<p className="ll-warning">同时达标：{playoff.map(i=>whom(s,i)).join("、")}进入决胜回合，其他人留在原座旁观。</p>}
   {my===s.host&&tiebreak&&tiebreak.length>1&&<label className="ll-tiebreak">{mode==="premium"?"在并列者中确认先手（原版按最近约会）":g.round===BIG_ROUNDS?"请确认并列第一中最年轻的玩家":"请选择并列赢家中最年轻的人先手"}<select value={youngest??""} onChange={e=>setYoungest(e.target.value===""?null:Number(e.target.value))}><option value="">请选择座位</option>{tiebreak.map(i=><option key={i} value={i}>{whom(s,i)}</option>)}</select></label>}
   {my===s.host&&(g.phase==="round-end"||!s.party)?<button className="ll-primary" disabled={busy||!!tiebreak&&tiebreak.length>1&&youngest===null} onClick={()=>send(g.phase==="round-end"?{type:"NEXT",starter:youngest??undefined}:{type:"REMATCH"})}>{g.phase==="round-end"?(playoff?"开启决胜轮":mode==="big"&&g.round===BIG_ROUNDS?"确认最终获胜者":"洗牌，开始下一轮"):"再来一局"}</button>:<small>{g.phase==="round-end"?"等待房主发下一轮。":s.party?"可回房间，或由房主再来一局。":"等待房主再开一局。"}{!s.party&&s.players[s.host]&&!s.players[s.host].online&&<span className="ll-host-away">房主暂时离线。1 分钟内没回来，会自动交给在线的人接任房主。</span>}</small>}
  </section>:<section className="ll-hand-area" data-testid="ll-hand">
   <header><strong>{home?"手中信使":"旁观席"}</strong><small>{!home?"不会显示任何玩家手牌":!g.seats[my]?.alive?"你已出局，下轮回来":isTurn?"仅你可以看见与操作":"等待对方行动"}</small></header>
   {home&&g.seats[my].alive?<div className="ll-hand" data-card-count={home.hand.length}>
    {home.hand.map((c,i)=>isTurn&&g.phase==="chancellor"?<Card key={i} card={c} people={people} mode={mode} selected={keep===i} disabled={busy} onPick={()=>{setKeep(i);setFlip(false);}}/>:
     isTurn&&g.phase==="play"?<Card key={i} card={c} people={people} mode={mode} selected={choice===c&&pickedIndex===i} disabled={busy||!home.choices.some(o=>o.card===c)} onPick={()=>{setChoice(c);setPickedIndex(i);setTargets([]);setGuess(null);}}/>:<Card key={i} card={c} people={people} mode={mode}/>)}
   </div>:<div className="ll-observer"><LetterSeal/><span>{home?"这轮的信已送出；可以看公开出牌。":"等这局结束后，请房主开下一局再入座。"}</span></div>}
   <div className="ll-workbench">
   {error&&<p className="ll-inplace-error" role="alert">{error}</p>}
   {isTurn&&g.phase==="chancellor"&&home&&<div className="ll-controls"><p>选一张留在手里，余牌按左右显示压到牌堆底，别人看不到。</p>
   {keep!==null&&<div className="ll-action-row"><span>底部先后：{(flip?[...bottom].reverse():bottom).map(role).join("、")}</span>{bottom.length===2&&<button disabled={busy} onClick={()=>setFlip(!flip)}>调换顺序</button>}</div>}
   <button className="ll-primary" disabled={busy||keep===null} onClick={()=>{const k=keep!==null?home.hand[keep]:undefined;if(isRank(k)&&bottom.every(isRank))send({type:"KEEP",keep:k,bottom:flip?[...bottom].reverse():bottom});}}>保留所选角色</button></div>}
   {isTurn&&g.phase==="play"&&home&&<div className="ll-controls ll-send-desk">
     {opt&&<div className="ll-letter-status"><CourtMark rank={meta(opt.card).art}/><div><b>{role(opt.card)}{chosenTargets.length>0?" → "+chosenTargets.map(i=>whom(s,i)).join("、"):""}</b><small>{busy?"等待牌桌确认。":status}</small></div></div>}
     {home.choices.length===1&&home.hand.length>1&&new Set(home.hand).size>1&&<p className="ll-warning">这手必须打出伯爵夫人，另一张不公开。</p>}
     {opt&&toPick.length>0&&<fieldset className="ll-target-pills" data-ll-min={min}><legend>{max>1?(min===max?"选 "+min+" 位":"选 "+min+"–"+max+" 位")+"收到效果的人":"谁收到这个效果？"}</legend>{toPick.map(i=><button key={i} type="button" data-ll-target={i} aria-pressed={chosenTargets.includes(i)} disabled={busy} onClick={()=>toggleTarget(i)}>{whom(s,i)}{i===must?" · 指定":""}</button>)}</fieldset>}
     {opt?.guess&&validTargets&&<fieldset className="ll-guesses"><legend>{guessLabel}</legend>{guesses.map(c=><button key={c} type="button" data-ll-guess={c} aria-pressed={guess===c} disabled={busy} onClick={()=>setGuess(c)}>{mode==="premium"?<b>{c}</b>:<><b>{value(c)}</b>{role(c)}</>}</button>)}</fieldset>}
     {opt&&!toPick.length&&[1,2,3,7,11,12,13,14,17,18].includes(opt.card)&&<p>无人可选，此牌可打出但不发动。</p>}
     {opt&&(opt.thrownOut||opt.card===5&&chosenTarget===my&&home.hand.includes(9))&&<p className="ll-warning">确认后你这轮会退席。</p>}
     {opt&&<button className="ll-primary" data-testid="ll-confirm" disabled={busy||!opt||!validTargets||!!opt?.guess&&guess===null} onClick={()=>{if(opt)send(mode==="premium"?{type:"PLAY",card:opt.card,targets:chosenTargets,guess:guess??undefined}:{type:"PLAY",card:opt.card,target:chosenTarget??undefined,guess:guess??undefined});}}>
      {busy?"等待牌桌确认…":!opt?"先选一张角色牌":!validTargets?"先选效果对象":opt.guess&&guess===null?"先选要猜的":"打出 "+role(opt.card)}
     </button>}</div>}
   {reply&&<div className="ll-controls ll-reply" data-testid="ll-reply"><h3>{reply.kind==="bishop"?"被主教猜中了":"两手已交换"}</h3>{reply.kind==="bishop"?<>
    <button disabled={busy} onClick={()=>send({type:"PREMIUM_REPLY",choice:"keep"})}>保留当前手牌</button><button className="ll-primary" disabled={busy} onClick={()=>send({type:"PREMIUM_REPLY",choice:"replace"})}>公开弃牌并换一张</button>
   </>:<><div className="ll-action-row">{reply.targets.map(i=><button key={i} disabled={busy} onClick={()=>send({type:"PREMIUM_REPLY",choice:"view",target:i})}>查看{whom(s,i)}的手牌</button>)}</div><button disabled={busy} onClick={()=>send({type:"PREMIUM_REPLY",choice:"skip"})}>不看，继续</button></>}</div>}
   {home&&home.intel.length>0&&<details className="ll-private" open={true}><summary><LetterSeal/> 私函 · 仅你可见</summary>{home.intel.slice().reverse().map(e=><p key={e.event+":"+e.seat}>{(e.kind==="baron"||e.kind==="queen")?"比牌时":"查看时"}{whom(s,e.seat)}持有「{role(e.seen)} · {value(e.seen)}」。</p>)}</details>}
  </div></section>}
 </section>;
}

function Room({code,token}:{code:string;token?:string}){
 const net=useLoveLetter(code,token),s=net.snap,host=s&&s.mySeat>=0&&s.mySeat===s.host;
 const [name,setName]=useState(()=>llStore.get("zl:nickname")),[busy,setBusy]=useState(false),[err,setErr]=useState(""),[starter,setStarter]=useState("");
 const [muted,setMuted]=useState(()=>llStore.get("ll-muted")==="1"),[showRule,setShowRule]=useState(false),[copied,setCopied]=useState(false),[manualCopy,setManualCopy]=useState(false);
 const lock=useRef(false),audio=useRef<AudioContext|null>(null),roomRoot=useRef<HTMLElement|null>(null);
 const muteCurrent=useRef(muted);muteCurrent.current=muted;
 const viewKey=s?s.table?s.match+":table":"lobby":"loading";
 useLayoutEffect(()=>{
  const frame=roomRoot.current?.closest<HTMLElement>(".party-game-frame");
  if(frame)frame.scrollTop=0;
 },[viewKey]);
 useEffect(()=>()=>{if(audio.current)void audio.current.close().catch(()=>{});},[]);
 async function run(fn:()=>Promise<string|null>,note?:"card"|"round"){
  if(lock.current)return;lock.current=true;setErr("");setBusy(true);
  if(note&&!muted){try{const c=audio.current??=new AudioContext();if(c.state==="suspended")void c.resume().catch(()=>{});}catch{}}
  try{const e=await fn();setErr(e??"");
   if(!e&&note&&!muteCurrent.current&&audio.current?.state==="running"){
    const c=audio.current,now=c.currentTime;
    const sound=(hz:number,delay:number,tail:number,volume:number)=>{
     const wave=c.createOscillator(),amp=c.createGain(),t=now+delay;
     wave.type="sine";wave.frequency.setValueAtTime(hz,t);wave.frequency.exponentialRampToValueAtTime(hz*.67,t+tail);
     amp.gain.setValueAtTime(.0001,t);amp.gain.exponentialRampToValueAtTime(volume,t+.009);amp.gain.exponentialRampToValueAtTime(.0001,t+tail);
     wave.connect(amp);amp.connect(c.destination);wave.start(t);wave.stop(t+tail+.005);
    };
    if(note==="card"){sound(246,0,.066,.034);sound(435,.013,.051,.013);}
    else {sound(510,0,.11,.024);sound(700,.034,.123,.015);}
   }
  }catch{setErr("操作没完成，请检查当前牌桌。");}finally{lock.current=false;setBusy(false);}
 }
 const send=(a:LLAction)=>void run(()=>net.action(a),a.type==="PLAY"||a.type==="PREMIUM_REPLY"||a.type==="KEEP"?"card":a.type==="START"||a.type==="NEXT"||a.type==="REMATCH"?"round":undefined),seated=(s?.mySeat??-1)>=0;
 const copy=async()=>{try{await navigator.clipboard.writeText(location.href);setCopied(true);}catch{setCopied(false);setManualCopy(true);requestAnimationFrame(()=>document.querySelector<HTMLInputElement>(".ll-invite-url")?.select());}};
 if(net.removed)return <main className="ll-app"><h1>席位已结束</h1><p>请返回原大厅或房间。</p>{!token&&<a href="/">返回大厅</a>}</main>;
 return <TokenRoomLifecycle socket={net.socket} game="ll" code={code} host={!!host&&!token} party={!!token} tokenKey={seatKey(code)} buttonClass="ll-tool" actionTarget=".ll-room-tools">
 <main className="ll-app" data-testid="ll-room" data-room-stage={s?.table?"play":"waiting"} ref={roomRoot}><header className="ll-top"><div><LetterSeal/><span><small>{token?"联机邮局":"房间 "+code}</small><h1>情书</h1>{s&&<small className="ll-mode-tag">{editionName(s.edition)} · {validSizes(s.edition)}</small>}</span></div>
 <div className="ll-room-tools"><button className="ll-tool" type="button" aria-expanded={showRule} onClick={()=>setShowRule(!showRule)}>规则</button><button className="ll-tool" type="button" aria-pressed={muted} onClick={()=>{llStore.set("ll-muted",muted?"":"1");setMuted(!muted);}}>{muted?"音效关":"音效开"}</button>{!token&&<a href="/">大厅</a>}</div></header>
 {showRule&&<RuleDialog edition={s?.edition} people={s?.players.length} onClose={()=>setShowRule(false)}/>}
 {(!net.connected||net.error)&&<p className="ll-network" role="status">{net.error||"正在接回原牌桌。"} <button onClick={net.retry}>重新连接</button></p>}
 {err&&(!s?.table||s.table.phase==="round-end"||s.table.phase==="finished")&&<p className="ll-network" role="alert">{err}</p>}
 {s?.table?<CourtTable key={s.match+":"+s.table.round} s={s} busy={busy||!net.connected} send={send} error={err}/>:s&&<section className="ll-lobby" data-testid="ll-lobby" data-edition={s.edition}><div className="ll-invitation-art" aria-hidden="true"><DeskEtching/></div>
   <LetterSeal/><aside>候信厅</aside><h2>{!seated&&!token?"写下昵称入座":host?"人齐就能开局":"已入座，等房主开局"}</h2><p>已就位 {s.players.length} 人 · {editionName(s.edition)}适合 {validSizes(s.edition)}</p>
   <ul>{s.players.map((p,i)=><li key={p.id} style={seatPlace(i,s.players.length,-1)}><b><span className="ll-avatar" aria-hidden="true">{Array.from(p.name)[0]}</span>{p.name}{i===s.mySeat&&<small>（你）</small>}</b><small>{i===s.host?"房主":p.bot?"人机":"送信人"}{p.online?"":" · 离线"}</small>{host&&p.bot&&<button className="ll-bot-remove" disabled={busy} onClick={()=>send({type:"REMOVE_BOT",target:p.id})}>移除</button>}{host&&!token&&i!==s.mySeat&&!p.bot&&<><button disabled={busy||!p.online} onClick={()=>send({type:"TRANSFER",target:p.id})}>让此人接任</button><button disabled={busy} onClick={()=>send({type:"KICK",target:p.id})}>移出</button></>}</li>)}</ul>
   {host&&s.players.length<editions[s.edition].max&&<button type="button" className="ll-add-bot" data-testid="ll-add-bot" disabled={busy||!net.connected} onClick={()=>send({type:"ADD_BOT"})}>＋ 加一个人机</button>}
   {!seated&&!token&&<form onSubmit={e=>{e.preventDefault();if(name.trim())void run(()=>net.seat(name));}}><label>昵称<input value={name} onChange={e=>setName(e.target.value)} maxLength={12}/></label><button className="ll-primary" disabled={busy||!net.connected||!name.trim()}>入座</button></form>}
   {host&&<section className="ll-editions" aria-label="游戏版本"><h3>选择版本</h3><div>{editionIds.map(x=><button key={x} data-ll-edition={x} aria-pressed={s.edition===x} disabled={busy||s.players.length>editions[x].max} type="button" onClick={()=>send({type:"EDITION",edition:x})}>{editionName(x)}<small>{validSizes(x)}</small></button>)}</div><p>{editions[s.edition].hint}</p></section>}
   {host&&<div><label>首轮先手<select value={starter} onChange={e=>setStarter(e.target.value)}><option value="">默认房主</option>{s.players.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><button className="ll-primary" disabled={!net.connected||busy||!eligible(s.edition,s.players.length)||s.players.some(p=>!p.online)} onClick={()=>{const i=s.players.findIndex(p=>p.id===starter);send({type:"START",starter:i>=0?i:undefined});}}>开始送信</button>{!eligible(s.edition,s.players.length)?<small>这个版本需要 {validSizes(s.edition)} 才能发牌。</small>:s.players.some(p=>!p.online)?<small>等大家回到牌桌。</small>:null}</div>}
   {seated&&!host&&<p className="ll-waiting-note">等待房主开启牌桌。</p>}
   {seated&&!host&&!token&&s.players[s.host]&&!s.players[s.host].online&&<p className="ll-host-away">房主暂时离线。1 分钟内没回来，会自动交给在线的人接任房主。</p>}
   {!host&&<ol className="ll-lobby-howto" aria-label="玩法速览"><li>每人手里一张秘密角色牌。</li><li>轮到你时摸一张，再从两张里打出一张，发动它的效果。</li><li>只剩你在场，或牌堆摸完时你手牌点数最大，就赢下这一轮，得一枚好感。</li><li>先攒够好感的人赢得整局。</li></ol>}
   {!token&&<div className="ll-invite"><span className="ll-invite-code"><small>房间号</small><b>{code}</b></span><button onClick={()=>void copy()}>{copied?"已复制邀请":"复制邀请链接"}</button><input className="ll-invite-url" readOnly hidden={!manualCopy} value={location.href} aria-label="手动复制邀请链接" onFocus={e=>e.currentTarget.select()}/></div>}
 </section>}
 </main></TokenRoomLifecycle>;
}
export function LoveLetter(props:{code?:string;token?:string}={}){
 const q=new URLSearchParams(location.search),code=(props.code??q.get("room")??"").toUpperCase();
 return codeOK(code)?<Room code={code} token={props.token}/>:<Entry direct={q.get("new")==="1"} launcher={q.get("t")??""}/>;
}
