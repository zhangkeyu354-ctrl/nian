import { hasRoomInvitation, invitedRoomCode } from "../room-entry-intent.ts";
import React,{useEffect,useRef,useState} from "react";
import {useScoutRoom} from "./net.ts";
import {TokenRoomLifecycle} from "../TokenRoomLifecycle.tsx";
import {getNickname,setNickname,NICKNAME_MAX} from "../nickname.ts";
import {scoutInvitation} from "./invitation.ts";
import {scoutSound} from "./sfx.ts";
import {Badge,CardFace,Emblem,Icon,StageSet} from "./art.tsx";
import {Stage} from "./Stage.tsx";
import "./circus.css";
function Rules({close}:{close:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const d=ref.current;d?.showModal();return()=>d?.close()},[]);
 return <dialog ref={ref} className="mc-rules" onCancel={close} onClick={e=>{if(e.target===e.currentTarget)close()}}>
  <article><header><small>开场须知</small><button className="mc-flat" aria-label="关闭规则" onClick={close}><Icon kind="close"/></button></header>
   <h2>怎样让你的演出抢尽风头？</h2>
   <p><strong>先定方向。</strong> 每张牌有两个数字，只有朝上的主数有效。每轮开场可整手掉转，确定后不能重排或翻单张。</p>
   <p><strong>演出。</strong> 只选相邻手牌；同数或顺着排的连号才可出。先比张数，再比同数或顺子，最后比最小的点数。压过舞台就收走旧牌。</p>
   <p><strong>挖角。</strong> 从舞台两端取一张，选择朝向，再插进手牌任意位置。三到五人时，原团长领一券，你可每轮一次挖完立刻演出。</p>
   <p><strong>怎么操作。</strong> 在手牌上横着一滑就选中一组，往上一甩就演出；台上两端的牌可以直接拖进手牌。点牌和按钮也都能完成。</p>
   <p><strong>双人。</strong> 两轮各发11张。每轮每人三张挖角券，自付一券，可继续挖或演出。没花完的券每张加一分。</p>
   <p><strong>分数。</strong> 收下的旧牌和得分券各加1，手中余牌每张扣1。若其他人只挖不出让本轮结束，最后演出者免余牌扣分。整局总分最高获胜，同分共享。</p>
   <p><strong>本站断线处理。</strong> 在线不限时。等待断线席满 90 秒才代一次动作：选向保留发牌方向；手番先试最小合法演出，不行才普通挖角。全桌没人在线时暂停，重新有人入座才重新等候。</p>
   <button className="mc-primary" onClick={close}>回到舞台 <Icon kind="arrow"/></button>
  </article>
 </dialog>
}
function ScoutInvite({code,party}:{code:string;party:boolean}) {
 const [manual,setManual]=useState<ReturnType<typeof scoutInvitation>|null>(null);
 const [status,setStatus]=useState("");
 const [copying,setCopying]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null);
 const value=useRef<HTMLInputElement>(null);
 const trigger=useRef<HTMLButtonElement>(null);
 useEffect(()=>{
  if(!manual)return;
  const d=dialog.current;d?.showModal();
  // iOS can select a read-only input through the explicit selection button or long press.
  return ()=>{if(d?.open)d.close()};
 },[manual]);
 const select=()=>{
  const input=value.current;if(!input)return;
  input.focus({preventScroll:true});input.select();input.setSelectionRange(0,input.value.length);
 };
 const dismiss=()=>dialog.current?.close();
 async function share(){
  const item=scoutInvitation(location.href,code,party);
  if(item.kind==="link"){
   setCopying(true);setStatus("");
   try{
    const clipboard=navigator.clipboard;
    if(typeof clipboard?.writeText==="function"){
     await clipboard.writeText(item.value);
     setStatus("入场链接已复制");return;
    }
   }catch{/* Restricted clipboard: offer the same safe link for manual copying. */}
   finally{setCopying(false)}
  }
  setStatus(item.kind==="link"?"无法自动复制，请手动复制":item.kind==="code"?"本机地址不能分享，请发送房号":"请使用房间的邀请入口");
  setManual(item);
 }
 return <div className="mc-invite">
  <small>马戏房号</small><b data-testid="scout-code">{code}</b>
  <button ref={trigger} className="mc-dark-btn" type="button" disabled={copying} onClick={()=>void share()}>{copying?"正在复制…":"复制入场链接"}</button>
  <small className="mc-invite-status" role="status">{status}</small>
  {manual&&<dialog className="mc-rules mc-invite-dialog" ref={dialog} aria-label="手动分享邀请"
   onClose={()=>{setManual(null);setStatus("已关闭手动分享");trigger.current?.focus()}}
   onClick={e=>{if(e.currentTarget===e.target)dismiss()}}>
   <article><header><h2>手动分享邀请</h2><button type="button" className="mc-flat" onClick={dismiss} autoFocus>关闭</button></header>
    <p>{manual.kind==="link"?"此浏览器不能自动复制。可以先选中文本，再用 Ctrl／⌘ + C 或手机长按复制。":
        manual.kind==="code"?(party?"这个网址只在本机可用。请朋友用可访问的本站地址打开房间，再输入下面的房间号。":"这个网址只在本机可用。请朋友用可访问的本站地址打开，再在大厅输入下面的房号。"):
        "当前页面没有可供分享的房间号。请回房间，通过那里的邀请入口发送给朋友。"}</p>
    {manual.kind!=="party-help"&&<><label>{manual.kind==="link"?"入场链接":party?"房间号":"房号"}
      <input ref={value} type="text" readOnly autoComplete="off" value={manual.value}/></label>
      <button type="button" className="mc-primary" onClick={select}>选中文本</button></>}
   </article>
  </dialog>}
 </div>;
}
export function ScoutCircus(credentials:{code?:string;token?:string}={}){
 const room=useScoutRoom(credentials),s=room.snapshot;
 const [name,changeName]=useState(getNickname()||""),[invite,setInvite]=useState(invitedRoomCode);
 const roomPanel=useRef<HTMLDialogElement>(null);
 const [roomMember,setRoomMember]=useState<string|null>(null);
 const [rules,setRules]=useState(false),[sound,setSound]=useState(()=>{try{const own=localStorage.getItem("scout-sound");return own?own!=="off":localStorage.getItem("dp-sound")!=="0"}catch{return true}});
 const host=s?.mySeat!==null&&s?.mySeat!==undefined&&s.players[s.mySeat]?.id===s.hostId;
 const chosen=()=>{setNickname(name);return name};
 // 候场时就把大幕和背幕取好，开场拉幕不等图
 useEffect(()=>{for(const n of ["curtain",matchMedia("(min-aspect-ratio:1/1)").matches?"stage-wide":"stage-tall"]){const i=new Image();i.src="/assets/scout/"+n+".webp";void i.decode?.().catch(()=>{})}},[]);
 useEffect(()=>{if(room.error)scoutSound("deny",sound)},[room.error]);
 const roomTarget=s?.players.find(p=>p.id===roomMember&&p.seat!==s.mySeat);
 const admin=async(type:"TRANSFER"|"REMOVE",target:string)=>{
  if(await room.act({type,target}))setRoomMember(null);
 };
 return <TokenRoomLifecycle socket={room.socketRef.current} game="scout" code={s?.code??""} host={!!host&&!s?.party} party={s?.party} tokenKey={"scout-seat-"+(s?.code??"")} buttonClass="mc-flat" actionTarget="#mc-shared-room-actions" mySeatId={s?.mySeat!=null?s.players[s.mySeat]?.id:null} players={s?.players} inGame={!!s?.view}><div className={"mc-app"+(credentials.code?" mc-party":"")}>
  <header className="mc-head">
   <div className="mc-brand"><span className="mc-star"><Emblem n={9}/></span><strong>马戏星探</strong></div>
   {s?.view&&<span className="mc-round">第 <b>{s.view.round}</b> / {s.view.n} 幕</span>}
   <nav>
    <button className="mc-flat" aria-label={sound?"关闭音效":"开启音效"} aria-pressed={!sound} data-off={sound?undefined:""} onClick={()=>{const on=!sound;setSound(on);try{localStorage.setItem("scout-sound",on?"on":"off")}catch{};scoutSound("pick",on)}}><Icon kind="sound"/>{sound?"音效开":"音效关"}</button>
    <button className="mc-flat" onClick={()=>setRules(true)}><Icon kind="rules"/>规则</button>
    {!credentials.code&&(s?.mySeat!==null&&s?.mySeat!==undefined?
      <button className="mc-flat" type="button" aria-label="房间管理" onClick={()=>{setRoomMember(null);roomPanel.current?.showModal()}}><Icon kind="room"/>房间</button>:
      <a className="mc-flat" href="/" aria-label="返回大厅">大厅</a>)}
   </nav>
  </header>
  {s?.view&&s.mySeat===null&&!s.party&&<section className="mc-spectator">
    <label>接回座位的昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" onChange={e=>changeName(e.target.value)}/></label>
    <button className="mc-dark-btn" disabled={!name.trim()||room.pending||!room.online} onClick={()=>void room.claim(chosen())}>接回原座位</button>
  </section>}
  {!!room.error&&<p className="mc-error" role="alert" key={room.error}>{room.error}<button aria-label="关闭提示" onClick={()=>room.setError("")}>×</button></p>}
  {!s ? <main className="mc-home">
   <div className="mc-home-art" aria-hidden="true"><StageSet/><div className="mc-home-fan"><CardFace card={{id:"1",up:4,down:9}} w="min(24cqw,34cqh)"/><CardFace card={{id:"2",up:5,down:2}} w="min(24cqw,34cqh)"/><CardFace card={{id:"3",up:6,down:10}} w="min(24cqw,34cqh)"/></div></div>
   <section className="mc-doors"><h1>今晚谁登台？</h1><p>出一手漂亮的牌，或去对手那边挖走你缺的团员。</p>
   {!!room.notice&&<p className="mc-notice" role="status" data-testid="scout-notice">{room.notice}</p>}
   <label>你的昵称<input value={name} maxLength={NICKNAME_MAX} onChange={e=>changeName(e.target.value)} autoComplete="nickname" placeholder="在海报上签个名"/></label>
   {!hasRoomInvitation() && <button className="mc-primary" disabled={!room.online||room.pending||!name.trim()} onClick={()=>void room.create(chosen())}>创建马戏房 <Icon kind="arrow"/></button>}
   <label>已有房号<input value={invite} maxLength={4} onChange={e=>setInvite(e.target.value.toUpperCase())} placeholder="4 位房号"/></label>
   <button className="mc-dark-btn" disabled={!room.online||room.pending||!name.trim()||invite.length!==4} onClick={()=>void room.join(invite,chosen())}>按房号入场</button>
   </section>
  </main>:s.view?<Stage key={s.gameEpoch} room={room} sound={sound}/>:<main className="mc-lobby">
   <section className="mc-callboard"><h1>今晚的马戏团</h1>
    <ScoutInvite key={s.code} code={s.code} party={s.party}/>
    <p>2 人：双人挖角；3–5 人：经典演出。完整局每人做一次开场首家。</p>
   </section>
   <section className="mc-lobby-seats"><h2>已到场 <span>{s.players.length}/5</span></h2>
    {s.players.map((p,i)=><div className="mc-lobby-person" key={p.id} data-bot={p.bot?"":undefined}><Badge name={p.name} num={i}/><b>{p.name}</b>{p.bot&&<em className="mc-bot-tag">人机</em>}<small>{p.id===s.hostId?"房主":p.bot?"随时可开":p.ready?"已就绪":"等准备"}</small>{host&&p.bot&&<button type="button" className="mc-bot-remove" disabled={room.pending||!room.online} onClick={()=>void room.act({type:"REMOVE_BOT",target:p.id})}>移除</button>}</div>)}
    {host&&s.players.length<5&&<button type="button" className="mc-add-bot" data-testid="scout-add-bot" disabled={room.pending||!room.online} onClick={()=>void room.act({type:"ADD_BOT"})}>＋ 加一个人机</button>}
    {s.mySeat===null?<><label>入座昵称<input value={name} maxLength={NICKNAME_MAX} onChange={e=>changeName(e.target.value)}/></label><button className="mc-primary" disabled={!name.trim()||room.pending||!room.online||s.party} onClick={()=>void room.claim(chosen())}>加入本桌</button></>
    :host?<><small role="status">{s.players.length<2?"至少两位玩家才能开场，可以加人机":s.players.some(p=>!p.connected)?"等所有人回桌，或在房间管理移出空座":s.players.some(p=>p.id!==s.hostId&&!p.ready)?"等其他演员准备":"可以开始演出"}</small><button className="mc-primary" disabled={room.pending||!room.online||s.players.length<2||s.players.some(p=>p.id!==s.hostId&&!p.bot&&(!p.ready||!p.connected))} onClick={()=>void room.act({type:"START"})}>开始演出 <Icon kind="arrow"/></button></>
    :<button className="mc-primary" disabled={room.pending||!room.online} onClick={()=>void room.act({type:"READY_LOBBY"})}>{s.players[s.mySeat].ready?"取消准备":"我准备好了"}</button>}
   </section>
  </main>}
  {!credentials.code&&<dialog className="mc-rules mc-room-panel" ref={roomPanel} aria-label="房间管理">
   <article>
    <header><h2>房间管理</h2><button className="mc-flat" onClick={()=>roomPanel.current?.close()}>关闭</button></header>
    {room.pending?<p role="status">正在等待牌桌确认…</p>:room.error&&<p className="mc-room-note" role="alert">{room.error}</p>}
    <a className="mc-flat" href="/">回大厅（保留座位）</a>
    {s?.mySeat!=null&&!s.view&&<button className="mc-dark-btn" disabled={room.pending||!room.online} onClick={()=>{if(window.confirm("退出候场并让出座位？"))void room.act({type:"LEAVE"}).then(ok=>{if(ok)roomPanel.current?.close()})}}>退出候场并让座</button>}
    {host&&s&&!s.party&&s.players.some(p=>p.seat!==s.mySeat&&!p.bot)&&<section className="mc-host-menu">
     <strong>管理座位</strong>
     <div className="mc-host-names">{s.players.filter(p=>p.seat!==s.mySeat&&!p.bot).map(p=><button key={p.id} className="mc-dark-btn" type="button" aria-pressed={p.id===roomMember} onClick={()=>setRoomMember(p.id)}>{p.name}</button>)}</div>
     {roomTarget&&<div className="mc-host-confirm">
      <button className="mc-dark-btn" disabled={room.pending||!room.online||!roomTarget.connected} onClick={()=>{if(window.confirm("把房主交给「"+roomTarget.name+"」？座次与手牌不变。"))void admin("TRANSFER",roomTarget.id)}}>转让房主</button>
      <button className="mc-danger" disabled={room.pending||!room.online||!!s.view&&s.view.phase!=="over"} onClick={()=>{if(window.confirm("移出「"+roomTarget.name+"」？旧座位不能恢复。"+(s.view?"旧局将关闭并回到候场。":"")))void admin("REMOVE",roomTarget.id)}}>移出玩家</button>
      {!!s.view&&s.view.phase!=="over"&&<small>进行中不能移出玩家，以免破坏这场演出。</small>}
      {!roomTarget.connected&&<small>只能把房主交给在线玩家。</small>}
     </div>}
    </section>}
    <div id="mc-shared-room-actions" />
   </article>
  </dialog>}
  {rules&&<Rules close={()=>setRules(false)}/>}
 </div></TokenRoomLifecycle>
}