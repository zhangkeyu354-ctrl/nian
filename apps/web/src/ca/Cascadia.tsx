import { useEffect,useState,useRef,useLayoutEffect } from "react";
import { SeatReclaimDialog } from "../SeatReclaimDialog.tsx";
import { playFxSound } from "../game-sound.ts";
import { useCaNet } from "./ca-net.ts";
import type { CaConfig } from "../../../../packages/shared/src/ca/engine.ts";
import { fauna, Cone, ParkArt, AnimalIcon } from "./ca-art.tsx";
import { StewardBanner,StewardPanel } from "./CaSteward.tsx";
import { Table } from "./CaTable.tsx";
import { CaMap } from "./CaMap.tsx";
import { Rules,Results,Sheet,beasts } from "./CaPanels.tsx";
import "./cascadia.css";
type Tab="menu"|"rules"|"settings"|"members"|"leave"|"close"|"notes";
function Brand(){return <span className="ca-brand"><svg viewBox="0 0 40 40" aria-hidden="true"><path fill="#da9a52" d="M20 2 36 11v18l-16 9-16-9V11z"/><path fill="#2c5845" d="m4 25 9-12 5 8 5-12 13 16v4l-16 9-16-9z"/><path fill="#f5e9c9" d="m23 9 6 9-4-2-2 2-2-3-2 2z"/><path d="m6 27 8-5 5 3 10-4 6 4" fill="none" stroke="#9dbca3" strokeWidth="2"/></svg><b>卡斯卡迪亚之旅</b></span>}
function storedSound(){try{return localStorage.getItem("ca:sound")!=="off"}catch{return true}}
export function Cascadia({code,token}:{code?:string;token?:string}){
 const net=useCaNet(code&&token?{code,token}:undefined),r=net.room,game=r?.info,me=r?.seats[r.me],host=!!me&&me.id===r?.hostId,phase=r?.phase;
 const [nickname,nick]=useState(()=>net.defaultName()),[joinCode,setJoin]=useState(()=>new URLSearchParams(location.search).get("room")??""),[panel,open]=useState<Tab|null>(null),[seat,setSeat]=useState(""),[sound,setSound]=useState(storedSound),[config,setConfig]=useState<CaConfig>({mode:"standard"}),[hint,setHint]=useState(""),[summaryMap,setSummaryMap]=useState<string>(),[history,setHistory]=useState<string[]>([]);
 const [beat,setBeat]=useState("");
 const histKey=r?"ca:field-notes:"+r.code+":"+r.match:"";
 function addNote(text:string){setHistory(rows=>{const next=[text,...rows].slice(0,30);if(histKey)try{sessionStorage.setItem(histKey,JSON.stringify(next))}catch{}return next})}
 useEffect(()=>{let rows:string[]=[];if(histKey)try{const v:unknown=JSON.parse(sessionStorage.getItem(histKey)??"[]");if(Array.isArray(v))rows=v.filter((x):x is string=>typeof x==="string").slice(0,30)}catch{}setHistory(rows);setBeat(rows[0]??"")},[histKey]);
 const [countdown,setCountdown]=useState<number|null>(null);
 useEffect(()=>{if(!r?.waitingForReconnect||r.deadline==null){setCountdown(null);return}
 const start=performance.now(),duration=Math.max(0,r.deadline-r.serverNow),tick=()=>setCountdown(Math.max(0,Math.ceil((duration-(performance.now()-start))/1000)));tick();const t=setInterval(tick,400);return()=>clearInterval(t)},[r?.waitingForReconnect,r?.deadline,r?.serverNow]);
 const trace=useRef<{match:string;players:Map<string,{turns:number;filled:number;nature:number}>}|null>(null);
 useEffect(()=>{if(!r||!game){trace.current=null;setBeat("");return}
 const match=r.code+":"+r.match, prev=trace.current;
 const counts=new Map(game.players.map(p=>[p.seatId,{turns:p.turns,filled:p.board.filter(c=>c.animal).length,nature:p.nature}]));
 if(prev?.match===match){const advanced=game.players.filter(p=>(prev.players.get(p.seatId)?.turns??p.turns)+1===p.turns);
 if(advanced.length===1){const p=advanced[0],old=prev.players.get(p.seatId)!,now=counts.get(p.seatId)!;
 const line=(r.seats.find(s=>s.id===p.seatId)?.name??"伙伴")+(now.filled>old.filled?"安置了一只动物":"拼起地块，放归了动物");
 setBeat(line);addNote(line);if(sound)playFxSound("step",true)}}trace.current={match,players:counts};
 },[r?.code,r?.match,game, sound]);
 const viewport=useRef<HTMLDivElement>(null);
 useLayoutEffect(()=>{const el=viewport.current;if(!el||!r?.party||phase!=="playing")return;const frame=el.closest(".party-game-frame"),vv=window.visualViewport;let raf=0,prev=-1;const measure=()=>{const h=Math.floor(Math.min(vv?vv.height+vv.offsetTop:innerHeight,frame?.getBoundingClientRect().bottom??Infinity)-el.getBoundingClientRect().top);if(h>0&&h!==prev){el.style.setProperty("--ca-party-h",h+"px");prev=h}};const next=()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(measure)};measure();const obs=new ResizeObserver(next);if(frame)obs.observe(frame);addEventListener("resize",next);vv?.addEventListener("resize",next);return()=>{cancelAnimationFrame(raf);obs.disconnect();removeEventListener("resize",next);vv?.removeEventListener("resize",next);el.style.removeProperty("--ca-party-h")}},[phase,r?.party]);
 useEffect(()=>{if(r?.vote&&me?.id===r.vote.targetId)open("members")},[r?.vote?.expiresAt,me?.id,r?.vote?.targetId]);
 const close=()=>open(null),name=(id:string)=>r?.seats.find(p=>p.id===id)?.name??"探访者",focus=game?.players.find(p=>p.seatId===seat)?.seatId??me?.id??game?.players[0]?.seatId??"";
 useEffect(()=>{setConfig(r?.config??{mode:"standard"});setSeat("");setSummaryMap(undefined);setHint("");open(null)},[r?.code,r?.match,phase]);
 useEffect(()=>{if(!hint)return;const h=setTimeout(()=>setHint(""),2800);return()=>clearTimeout(h)},[hint]);
 const cue=()=>{if(sound)playFxSound("click",true)};
 async function copyCode(){if(!r)return;try{await navigator.clipboard.writeText(r.code);setHint("房号已复制")}catch{setHint("房间号："+r.code)}}
 const resolvedMap=game?.players.find(p=>p.seatId===summaryMap),lobby=phase==="waiting",observer=!!r&&r.me<0;
 function log(text:string){addNote(text);setBeat(text)}
 return <div ref={viewport} data-own-click-sound="1" className="ca-world" data-party={r?.party||undefined} data-phase={phase??"entry"}>
 {(!r||phase!=="finished")&&<header className="ca-top"><Brand/><div className="ca-top-end">{game?.phase==="playing"&&<span className="ca-round">第 {Math.min(20,Math.min(...game.players.map(p=>p.turns))+1)} / 20 轮</span>}{r&&!game&&<button type="button" className="ca-code" onClick={copyCode}>{r.code} · 复制</button>}<button type="button" className="ca-menu" onClick={()=>open("menu")}>更多</button></div></header>}
 {!r&&!net.code?<main className="ca-entry"><div className="ca-poster"><ParkArt/><div><small>西北山野 · 栖息地拼图</small><h1>卡斯卡迪亚<br/>之旅</h1><p>拼起山川森林，让野生动物各得其所。</p></div></div><form className="ca-journey" onSubmit={e=>{e.preventDefault();void net.create(nickname)}}><small>准备出发</small><h2>开启你的保护地</h2><label>怎么称呼你<input maxLength={16} value={nickname} placeholder="输入昵称" onChange={e=>nick(e.target.value)}/></label><button type="submit" disabled={net.busy||!nickname.trim()} className="ca-primary">创建房间</button><div className="ca-join"><label>已有房间号<input maxLength={4} value={joinCode} autoCapitalize="characters" placeholder="四位房号" onChange={e=>setJoin(e.target.value.toUpperCase())}/></label><button type="button" disabled={net.busy||joinCode.trim().length!==4||!nickname.trim()} onClick={()=>void net.go(joinCode,nickname)}>加入房间</button></div><button type="button" className="ca-link" onClick={()=>open("rules")}>第一次玩？看看怎么玩</button></form></main>
 :!r?<div className="ca-empty" role="status">{net.error||"正在进入保护地…"}</div>
 :lobby?<main className="ca-camp"><div className="ca-poster"><ParkArt/><div><small>保护地 · 候场营地</small><h1>山谷集合</h1><p>{r.party?"这桌朋友来自同一个派对房。":"把房号告诉朋友，或一个人出发。"}</p></div></div>
 <div className="ca-camp-body"><div className="ca-camp-title"><div><small>一起探访</small><h2>营地里的伙伴</h2></div><span>{r.seats.length} / 4 人</span></div>
 <div className="ca-seats">{r.seats.map((s,i)=><div key={s.id}><AnimalIcon animal={beasts[i%5]}/><span><b>{s.name}</b><small>{s.id===r.hostId?"房主":s.bot?"练习搭档":"队员"}{s.id===me?.id?" · 你":""}{!s.online&&!s.bot?" · 离线":""}</small></span>{s.bot&&host&&<button onClick={()=>void net.act({type:"REMOVE_BOT",playerId:s.id})}>移除</button>}</div>)}</div>
 {observer&&!r.party&&<form className="ca-seat-form" onSubmit={e=>{e.preventDefault();void net.claim(nickname)}}><label>你的昵称<input value={nickname} maxLength={16} onChange={e=>nick(e.target.value)}/></label><button className="ca-primary" disabled={net.busy||!nickname.trim()}>加入座位</button>{net.duplicateName&&<button type="button" disabled={net.pendingClaim} onClick={()=>void net.claim(nickname,true)}>{net.pendingClaim?"等待确认…":"找回我的座位"}</button>}</form>}
 {host?<><div className="ca-camp-actions"><button type="button" onClick={()=>open("settings")}>{config.mode==="family"?"家庭玩法":"标准玩法"} · 调整</button>{r.seats.length<4&&<button disabled={net.busy} onClick={()=>void net.act({type:"ADD_BOT"})}>加练习搭档</button>}</div>
 <button type="button" className="ca-primary" disabled={net.busy||!net.online||!r.readyToDeal||!r.startGate?.ready} onClick={()=>void net.act({type:"START",options:config})}>{!r.readyToDeal?"等待地块核对":r.startGate?.ready?"开始探访":"等待伙伴入座"}</button></>:!observer&&<p className="ca-callout">等待房主选择玩法并开始。</p>}{!r.readyToDeal&&<p className="ca-callout">{r.catalogNotice??"正在核对基础版地块，暂不能开始正式对局。"}</p>}<div className="ca-field-note"><div><small>本地野生动物</small><span>地块上的图案告诉你，谁能在这里安家。</span></div><div className="ca-fauna-line">{beasts.map(a=><span key={a}><AnimalIcon animal={a}/><b>{fauna[a]}</b></span>)}</div><button type="button" className="ca-link" onClick={()=>open("rules")}>查看探访指南</button></div></div></main>:
 game&&phase==="finished"?<><div className="ca-finishbar"><Brand/><button onClick={()=>open("menu")}>更多</button></div><Results view={game} name={name} party={r.party} host={host} pending={net.busy} replay={()=>void net.act({type:"REMATCH"})} map={setSummaryMap}/></>:
 game&&<><div className="ca-players" aria-label="选择要查看的保护地">{game.players.map((p,i)=><button type="button" key={p.seatId} onClick={()=>setSeat(p.seatId)} aria-pressed={p.seatId===focus} data-turn={p.seatId===game.activeSeatId||undefined}>
 <span className="ca-person-icon"><AnimalIcon animal={beasts[i%5]}/></span><span className="ca-person-name">{name(p.seatId)}{p.seatId===me?.id&&<small>我</small>}</span>
 <span className="ca-cones"><svg viewBox="0 0 24 26" aria-label="自然标记"><Cone/></svg>{p.nature}</span></button>)}</div>
 <Table game={game} mine={me?.managed?null:me?.id??null} name={name} viewSeat={focus} changeSeat={setSeat} pending={net.busy} online={net.online} onCue={cue} controls={<StewardBanner room={r} act={net.act} busy={net.busy} open={()=>open("members")}/>} beat={beat} offlineWait={r.waitingForReconnect?(countdown===null?"等待掉线伙伴回座":name(game.activeSeatId??"")+"掉线，"+countdown+"秒后自动代走"):""} move={async a=>{const res=await net.act({type:"ACT",input:a});if(res.ok){if(a.type!=="place"){cue();log("供应区的动物已更新")}}return res.ok}}/></>}
 {(net.error||hint||(!net.online&&r))&&<div role="status" className="ca-toast">{net.error||hint||"正在重连，稍后会回到原座位。"}</div>}
 {r&&!r.party&&<SeatReclaimDialog socket={net.socket} game="ca" code={net.code}/>}
 {panel&&<Sheet title={{menu:"营地手册",rules:"玩法与出处",settings:"选择玩法",members:"营地成员",leave:"离开房间",close:"解散房间",notes:"行动记录"}[panel]} close={close}>
 {panel==="rules"?<Rules game={game}/>:panel==="menu"?<div className="ca-menu-grid">
 <button onClick={()=>open("rules")}>玩法与出处</button>{r&&<button onClick={()=>open("members")}>营地成员</button>}{game&&<button onClick={()=>open("notes")}>行动记录</button>}
 <button aria-pressed={sound} onClick={()=>{const v=!sound;setSound(v);try{localStorage.setItem("ca:sound",v?"on":"off")}catch{}if(v)playFxSound("turn",true)}}>音效{sound?"：开":"：关"}</button>
 {r&&!r.party&&host&&<button className="ca-danger" onClick={()=>open("close")}>解散房间</button>}{r&&!r.party&&<button onClick={()=>open("leave")}>离开房间</button>}{!r&&<a href="/">回游戏大厅</a>}</div>:
 panel==="notes"?<>{history.length?<><p className="ca-log-info">本设备保存最近三十条，刷新仍可查看。</p><ol>{history.map((h,i)=><li key={i}>{h}</li>)}</ol></>:<p>还没有记下这一局的行动。</p>}</>:
 panel==="settings"?<><div className="ca-plain-tabs">{(["standard","family"] as const).map(m=><button key={m} type="button" aria-pressed={config.mode===m} onClick={()=>setConfig(v=>({...v,mode:m}))}>{m==="family"?"家庭玩法":"标准玩法"}</button>)}</div>{config.mode==="standard"?<div className="ca-setting-list"><p>每种动物各用一张计分卡。默认使用 A 卡；也可为每种动物单独选择。</p>{beasts.map(a=><label key={a}><span><AnimalIcon animal={a}/>{fauna[a]}</span><select value={config.cards?.[a]??"A"} onChange={e=>setConfig(v=>({...v,cards:{...v.cards,[a]:e.target.value as "A"|"B"|"C"|"D"}}))}>{["A","B","C","D"].map(c=><option key={c} value={c}>{c} 卡</option>)}</select></label>)}</div>:
 <><p>改用一套家庭计分方式，适合初次探访的朋友。</p><label className="ca-check"><input type="checkbox" checked={config.familyMajority!==false} onChange={e=>setConfig(v=>({...v,familyMajority:e.target.checked}))}/>计算栖息地多数奖励</label></>}<button type="button" className="ca-primary" onClick={close}>使用这个玩法</button></>:
 panel==="members"&&r?<div className="ca-setting-list"><StewardPanel room={r} act={net.act} busy={net.busy}/>{observer&&!r.party&&phase!=="waiting"&&<form className="ca-return-seat" onSubmit={e=>{e.preventDefault();void net.claim(nickname,true)}}><label>原座位的昵称<input maxLength={16} value={nickname} onChange={e=>nick(e.target.value)}/></label><button disabled={net.pendingClaim||!nickname.trim()||net.busy}>{net.pendingClaim?"等待确认…":"找回原座位"}</button></form>}{r.seats.map(s=><div key={s.id}><b>{s.name}</b><span>{s.managed?"托管中":s.id===r.hostId?"房主":s.bot?"搭档":s.online?"在线":"离线"}</span>{!r.party&&host&&s.id!==me?.id&&!s.bot&&(s.online?<button onClick={()=>void net.act({type:"TRANSFER",playerId:s.id})}>转让房主</button>:phase==="waiting"?<button onClick={()=>void net.act({type:"KICK_OFFLINE",playerId:s.id})}>移除离线玩家</button>:null)}</div>)}</div>:
 panel==="close"||panel==="leave"?<><p>{panel==="close"?"所有人都会离开营地，本局无法继续。":"将离开这间营地。"}</p><div className="ca-actions"><button onClick={close}>留下</button><button className="ca-danger" onClick={async()=>{const res=await(panel==="close"?net.dissolve():net.leave());if(res.ok)close()}}>{panel==="close"?"确认解散":"确认离开"}</button></div></>:null}</Sheet>}
 {resolvedMap&&<Sheet title={name(resolvedMap.seatId)+"的最终保护地"} close={()=>setSummaryMap(undefined)}><div className="ca-final-map"><CaMap board={resolvedMap.board} candidates={[]} tokenSpots={[]} stage="watch" showBoard={resolvedMap.seatId} onPoint={()=>{}} focusName={name(resolvedMap.seatId)} label={resolvedMap.board.length+" 块地"}/></div></Sheet>}
 </div>
}
