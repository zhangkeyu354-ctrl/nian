import {useEffect,useLayoutEffect,useRef,useState,type CSSProperties} from "react";
import {ranks} from "../../../../packages/love-letter/src/engine.ts";
import {editionIds,editionName,editions,eligible,validSizes,type Edition} from "../../../../packages/love-letter/src/modes.ts";
import {premiumIds} from "../../../../packages/love-letter/src/premium.ts";
import type {LLAction} from "../../../../packages/love-letter/src/protocol.ts";
import {TokenRoomLifecycle} from "../TokenRoomLifecycle.tsx";
import {DeskEtching,LetterSeal} from "./art.tsx";
import {cardMeta} from "./cards.tsx";
import {createLoveLetter,llStore,seatKey,useLoveLetter} from "./ll-net.ts";
import {cue,setMuted as muteSound,wake} from "./sfx.ts";
import {Study} from "./Study.tsx";
import {CourtTable} from "./Table.tsx";
import "./room.css";
import "./table.css";
import "./fx.css";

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
 return <main className="ll-app ll-entry" data-testid="ll-entry"><Study/>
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
const INK=["#b68172","#b28e74","#8a8d78","#89697d","#a17a78","#8e8799","#b5956c","#a47568"];
function Room({code,token}:{code:string;token?:string}){
 const net=useLoveLetter(code,token),s=net.snap,host=s&&s.mySeat>=0&&s.mySeat===s.host;
 const [name,setName]=useState(()=>llStore.get("zl:nickname")),[busy,setBusy]=useState(false),[err,setErr]=useState(""),[starter,setStarter]=useState("");
 const [muted,setMuted]=useState(()=>llStore.get("ll-muted")==="1"),[showRule,setShowRule]=useState(false),[copied,setCopied]=useState(false),[manualCopy,setManualCopy]=useState(false);
 const lock=useRef(false),roomRoot=useRef<HTMLElement|null>(null);
 useEffect(()=>muteSound(muted),[muted]);
 useEffect(()=>{addEventListener("pointerdown",wake);return()=>removeEventListener("pointerdown",wake);},[]);
 const viewKey=s?s.table?s.match+":table":"lobby":"loading";
 useLayoutEffect(()=>{
  const frame=roomRoot.current?.closest<HTMLElement>(".party-game-frame");
  if(frame)frame.scrollTop=0;
 },[viewKey]);
 async function run(fn:()=>Promise<string|null>){
  if(lock.current)return;lock.current=true;setErr("");setBusy(true);
  try{const e=await fn();setErr(e??"");if(e)cue("deny");}
  catch{setErr("操作没完成，请检查当前牌桌。");}finally{lock.current=false;setBusy(false);}
 }
 const send=(a:LLAction)=>void run(()=>net.action(a)),seated=(s?.mySeat??-1)>=0;
 const copy=async()=>{try{await navigator.clipboard.writeText(location.href);setCopied(true);}catch{setCopied(false);setManualCopy(true);requestAnimationFrame(()=>document.querySelector<HTMLInputElement>(".ll-invite-url")?.select());}};
 if(net.removed)return <main className="ll-app"><h1>席位已结束</h1><p>请返回原大厅或房间。</p>{!token&&<a href="/">返回大厅</a>}</main>;
 return <TokenRoomLifecycle socket={net.socket} game="ll" code={code} host={!!host&&!token} party={!!token} tokenKey={seatKey(code)} buttonClass="ll-tool" actionTarget=".ll-room-tools">
 <main className="ll-app" data-testid="ll-room" data-room-stage={s?.table?"play":"waiting"} ref={roomRoot}><Study/><header className="ll-top"><div><LetterSeal/><span><small>{token?"联机邮局":"房间 "+code}</small><h1>情书</h1>{s&&<small className="ll-mode-tag">{editionName(s.edition)} · {validSizes(s.edition)}</small>}</span></div>
 <div className="ll-room-tools"><button className="ll-tool" type="button" aria-expanded={showRule} onClick={()=>setShowRule(!showRule)}>规则</button><button className="ll-tool" type="button" aria-pressed={muted} onClick={()=>{llStore.set("ll-muted",muted?"":"1");setMuted(!muted);}}>{muted?"音效关":"音效开"}</button>{!token&&<a href="/">大厅</a>}</div></header>
 {showRule&&<RuleDialog edition={s?.edition} people={s?.players.length} onClose={()=>setShowRule(false)}/>}
 {(!net.connected||net.error)&&<p className="ll-network" role="status">{net.error||"正在接回原牌桌。"} <button onClick={net.retry}>重新连接</button></p>}
 {err&&(!s?.table||s.table.phase==="round-end"||s.table.phase==="finished")&&<p className="ll-network" role="alert">{err}</p>}
 {s?.table?<CourtTable key={s.match} latest={s} busy={busy||!net.connected} send={send} error={err}/>:s&&<section className="ll-lobby" data-testid="ll-lobby" data-edition={s.edition}><div className="ll-invitation-art" aria-hidden="true"><DeskEtching/></div>
   <LetterSeal/><aside>候信厅</aside><h2>{!seated&&!token?"写下昵称入座":host?"人齐就能开局":"已入座，等房主开局"}</h2><p>已就位 {s.players.length} 人 · {editionName(s.edition)}适合 {validSizes(s.edition)}</p>
   <ul>{s.players.map((p,i)=><li key={p.id} style={{"--seat-ink":INK[i%8]} as CSSProperties}><b><span className="ll-avatar" aria-hidden="true">{Array.from(p.name)[0]}</span>{p.name}{i===s.mySeat&&<small>（你）</small>}</b><small>{i===s.host?"房主":p.bot?"人机":"送信人"}{p.online?"":" · 离线"}</small>{host&&p.bot&&<button className="ll-bot-remove" disabled={busy} onClick={()=>send({type:"REMOVE_BOT",target:p.id})}>移除</button>}{host&&!token&&i!==s.mySeat&&!p.bot&&<><button disabled={busy||!p.online} onClick={()=>send({type:"TRANSFER",target:p.id})}>让此人接任</button><button disabled={busy} onClick={()=>send({type:"KICK",target:p.id})}>移出</button></>}</li>)}</ul>
   {host&&s.players.length<editions[s.edition].max&&<button type="button" className="ll-add-bot" data-testid="ll-add-bot" disabled={busy||!net.connected} onClick={()=>send({type:"ADD_BOT"})}>＋ 加一个人机</button>}
   {!seated&&!token&&<form onSubmit={e=>{e.preventDefault();if(name.trim())void run(()=>net.seat(name));}}><label>昵称<input value={name} onChange={e=>setName(e.target.value)} maxLength={12}/></label><button className="ll-primary" disabled={busy||!net.connected||!name.trim()}>入座</button></form>}
   {host&&<section className="ll-editions" aria-label="游戏版本"><h3>选择版本</h3><div>{editionIds.map(x=><button key={x} data-ll-edition={x} aria-pressed={s.edition===x} disabled={busy||s.players.length>editions[x].max} type="button" onClick={()=>send({type:"EDITION",edition:x})}>{editionName(x)}<small>{validSizes(x)}</small></button>)}</div><p>{editions[s.edition].hint}</p></section>}
   <section className="ll-guess-setting" aria-label="猜牌提示"><button type="button" data-testid="ll-guess-count-setting" aria-pressed={s.showGuessCounts!==false} disabled={!host||busy||!net.connected} onClick={()=>send({type:"GUESS_COUNTS",enabled:s.showGuessCounts===false})}><span>显示剩余牌数</span><b>{s.showGuessCounts===false?"关闭":"开启"}</b></button><small>{s.showGuessCounts===false?"自己看出过的牌并记牌，不显示各点数余量。":"猜牌时自动提示各角色剩余张数。"}{!host?" · 房主可修改":""}</small></section>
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
