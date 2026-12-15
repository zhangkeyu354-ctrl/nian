import { useEffect,useRef,useState,type FormEvent,type KeyboardEvent } from "react";
import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { CZ_MIN,CZ_MAX,CZ_ROUNDS,CZ_EMOTES,isCzHan,type CzCommand,type CzSnapshot } from "../../../../packages/shared/src/cz-protocol.ts";
import { createCzRoom,savedName,useCzRoom } from "./cz-net.ts";
import "./cz.css";

type Net=ReturnType<typeof useCzRoom>;
type View=NonNullable<CzSnapshot["view"]>;
const composing=(e:KeyboardEvent)=>{if(e.key==="Enter"&&(e.nativeEvent.isComposing||e.keyCode===229))e.preventDefault();};
function Rules(){
  return <details className="cz-rules"><summary>规则说明</summary><ol>
    <li>5–6 人玩 5 轮。中心字没有人能看见，每人只看见自己的隐藏字。</li>
    <li>选两个不同的提示字，各自与自己的字能组成日常词语，前后都可以。锁定后不能改；所有人选完才同时公布。</li>
    <li>根据提示猜其他玩家的隐藏字，不用猜谁拿到了那个字。每猜对一个有效的其他玩家字，你和对应玩家各得 1 分。猜中中心字另得 3 分。</li>
    <li>本轮结算时公布所有隐藏字。五轮总分最高者获胜，同分并列。</li>
    <li>线上防卡住：提示 90 秒、猜字 120 秒，超时按未提交处理；结算 30 秒后自动继续。</li>
  </ol></details>;
}
export function Cz(credentials:{code?:string;token?:string}={}){
  const code=credentials.code??new URLSearchParams(location.search).get("room")?.toUpperCase();
  return code?<Room code={code} token={credentials.token}/>:<Entry/>;
}
function Entry(){
  const [code,setCode]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const go=(c:string)=>location.assign("/?game=cz&room="+encodeURIComponent(c));
  return <main className="cz-world"><header className="cz-hero"><div className="cz-hero-deck" aria-hidden="true"><i>字</i><i>？</i><i>谜</i></div><p className="cz-kicker">联机派对 · 5–6 人</p><h1>猜字解底</h1><p>两字作提示，猜出桌上的隐藏字。</p></header>
    <div className="cz-panel"><button type="button" disabled={busy} onClick={async()=>{
      setBusy(true);const r=await createCzRoom();if(r.ok)go(r.code);else{setError(r.error);setBusy(false);}
    }}>创建新房间</button>
      <form className="cz-form" onKeyDown={composing} onSubmit={e=>{e.preventDefault();const v=code.trim().toUpperCase();if(/^[A-Z2-9]{4}$/.test(v))go(v);else setError("请输入四位房号。");}}>
        <label>房号<input value={code} maxLength={4} autoCapitalize="characters" onChange={e=>setCode(e.target.value)}/></label><button>按房号加入</button>
      </form>{error&&<p role="alert">{error}</p>}
    </div><Rules/><a href="/">回大厅</a></main>;
}
function Room({code,token}:{code:string;token?:string}){
  const net=useCzRoom(code,{token}),snap=net.snap;
  const [name,setName]=useState(savedName),[err,setErr]=useState(""),[busy,setBusy]=useState(false),[copied,setCopied]=useState(false);
  const lock=useRef(false);
  const run=async(fn:()=>Promise<string|null>)=>{
    if(lock.current||!net.connected)return;
    lock.current=true;setBusy(true);setErr("");
    try{setErr(await fn()??"");}finally{lock.current=false;setBusy(false);}
  };
  const host=!!snap?.players.some(p=>p.playerId===snap.mySeat&&p.host);
  const party=!!token;
  const canStart=!!snap&&snap.players.length>=CZ_MIN&&snap.players.length<=CZ_MAX&&net.connected&&!busy;
  const start=()=>void run(()=>net.lobby({type:"START"}));
  return <TokenRoomLifecycle socket={net.socket} game="cz" code={code} host={!party&&host}
    buttonClass="cz-secondary" tokenKey={"cz-seat-"+code} actionTarget=".cz-room-tools">
    <main className="cz-world">
      <header className="cz-room-header"><div><p className="cz-kicker">房号 {code}</p><h1>猜字解底</h1></div><div className="cz-room-tools"/></header>
      {!net.connected&&<p role="status">连接中，网络恢复后会回到原座位。</p>}
      {(err||net.error)&&<p role="alert" className="cz-error">{err||net.error}</p>}
      {!snap?<p>正在进入房间…</p>:!snap.mySeat?
        <section className="cz-panel" data-testid="cz-lobby">
          {snap.stage==="game"||party?<p>正在对局，请等待下一场。派对玩家请使用派对房里的游戏入口。</p>:
          <form className="cz-form" onKeyDown={composing} onSubmit={e=>{e.preventDefault();void run(()=>net.claim(name.trim()));}}>
            <label>玩家昵称<input data-testid="cz-name" autoComplete="nickname" maxLength={12} value={name} onChange={e=>setName(e.target.value)}/></label>
            <button data-testid="cz-claim" disabled={!name.trim()||busy||!net.connected}>加入房间</button>
          </form>}
        </section>:!snap.view?<section className="cz-panel" data-testid="cz-lobby">
          <h2>等待入座 · {snap.players.length}/{CZ_MAX}</h2>
          <ul className="cz-players">{snap.players.map(p=><li key={p.playerId}>{p.name}{p.host?" · 房主":""}{p.playerId===snap.mySeat?" · 你":""}</li>)}</ul>
          <button type="button" className="cz-secondary" onClick={()=>void navigator.clipboard?.writeText(location.href).then(()=>setCopied(true)).catch(()=>setErr("请从地址栏复制邀请链接。"))}>{copied?"已复制邀请链接":"复制邀请链接"}</button>
          <p>{snap.players.length<CZ_MIN?`还差 ${CZ_MIN-snap.players.length} 人。`:host?"现在可以开始。":"等待房主开局。"}</p>
          {host&&<button type="button" data-testid="cz-start" disabled={!canStart} onClick={start}>开始五轮游戏</button>}
        </section>:<Board key={snap.match+":"+snap.view.round+":"+snap.view.phase} snap={snap} view={snap.view} net={net} party={party} host={host} start={start} send={c=>void run(()=>net.send(c))} busy={busy}/>}
      <Rules/>{!party&&<a href="/">回大厅</a>}
    </main>
  </TokenRoomLifecycle>;
}
function HanInput({name,id,v,set,blocked}:{name:string;id:string;v:string;set:(v:string)=>void;blocked:boolean}){
    return <label>{name}<input data-testid={id} value={v} disabled={blocked} autoComplete="off" spellCheck={false} onChange={e=>set(e.target.value)}/></label>;
  }

function Board({snap,view,net,party,host,start,send,busy}:{snap:CzSnapshot;view:View;net:Net;party:boolean;host:boolean;start:()=>void;send:(c:CzCommand)=>void;busy:boolean}){
  const me=snap.players.findIndex(p=>p.playerId===snap.mySeat);
  const [a,setA]=useState(""),[b,setB]=useState(""),[letters,setLetters]=useState(snap.players.slice(1).map(()=>"")),[center,setCenter]=useState("");
  const [time,setTime]=useState(()=>net.now());
  useEffect(()=>{if(view.deadline===null)return;const t=setInterval(()=>setTime(net.now()),250);return ()=>clearInterval(t);},[view.deadline]);
  const blocked=busy||!net.connected||!!view.locked[me];
  const base={round:view.round,match:snap.match};
  const cluesOk=isCzHan(a.trim())&&isCzHan(b.trim())&&a.trim()!==b.trim()&&a.trim()!==view.mine&&b.trim()!==view.mine;
  const guesses=letters.map(x=>x.trim()).filter(Boolean);
  const guessOk=guesses.every(x=>isCzHan(x)&&x!==view.mine)&&new Set(guesses).size===guesses.length&&(!center.trim()||(isCzHan(center.trim())&&center.trim()!==view.mine));
  const result=view.result, max=Math.max(...view.totals);
  function submit(e:FormEvent,can:boolean,cmd:CzCommand){e.preventDefault();if(can&&!blocked)send(cmd);}
  return <section className="cz-panel cz-board" data-testid={view.phase==="FINISHED"?"cz-finished":"cz-game"}>
    <div className="cz-stage"><div><p>第 {view.round}/{CZ_ROUNDS} 轮</p><div className="cz-progress" aria-hidden="true">{Array.from({length:CZ_ROUNDS},(_,i)=><i className={i<view.round?"on":""} key={i}/>)}</div></div>{view.deadline!==null&&<p aria-label="剩余秒数">{Math.max(0,Math.ceil((view.deadline-time)/1000))} 秒</p>}</div>
    {view.phase!=="FINISHED"&&<div className="cz-table"><div className="cz-private"><span>你的隐藏字 · 仅自己可见</span><strong data-testid="cz-my-word">{view.mine}</strong></div><div className={"cz-center-card"+(result?" cz-revealed":"")}><small>中心字</small><strong>{result?.center??"？"}</strong><small>{result?"已揭晓":"结算时揭晓"}</small></div></div>}
    <ul className="cz-players cz-seats">{snap.players.map((p,i)=><li key={p.playerId}>
      <div className="cz-seat-identity"><i className={"cz-avatar tone-"+i} aria-hidden="true">{p.name.slice(0,1)}</i><b>{p.name}{i===me?" · 你":""}</b></div><small>{view.totals[i]} 分</small>
      {view.clues&&view.phase==="GUESS"&&<span className="cz-glyphs">{view.clues[i]?.join("　")||"未提交"}</span>}
      {(view.phase==="CLUES"||view.phase==="GUESS")&&<span className={"cz-ready"+(view.locked[i]?" locked":"")}>{view.locked[i]?(view.phase==="GUESS"?"已作答":"已锁定"):(view.phase==="GUESS"?"思考中":"待提交")}</span>}
    </li>)}</ul>
    {view.phase==="CLUES"&&<div className="cz-phase-card"><h2>选两个提示字</h2><p>每个字都应能和你的隐藏字组成一个词，顺序不限。</p>
      {view.locked[me]?<p role="status">已锁定：{view.mineClues?.join("、")||"未提交"}。等待其他玩家。</p>:
        <form className="cz-form" onKeyDown={composing} onSubmit={e=>submit(e,cluesOk,{...base,type:"CLUES",clues:[a.trim(),b.trim()]})}>
          <HanInput blocked={blocked} name="提示一" id="cz-clue-1" v={a} set={setA}/><HanInput blocked={blocked} name="提示二" id="cz-clue-2" v={b} set={setB}/>
          <button type="submit" data-testid="cz-lock-clues" disabled={blocked||!cluesOk}>锁定两个提示字</button>
        </form>}</div>}
    {view.phase==="GUESS"&&<div className="cz-phase-card"><h2>猜隐藏字</h2><p>不必对应玩家。可少填或留空；每格只写一个字，不能重复。</p>
      {view.locked[me]?<p role="status">猜测已锁定，等待其他玩家。</p>:
        <form className="cz-form" onKeyDown={composing} onSubmit={e=>submit(e,guessOk,{...base,type:"GUESS",guess:{letters:guesses,center:center.trim()||null}})}>
          {letters.map((x,i)=><HanInput blocked={blocked} key={i} name={`猜测 ${i+1}`} id={`cz-guess-${i+1}`} v={x} set={v=>setLetters(p=>p.map((l,j)=>i===j?v:l))}/>)}
          <HanInput blocked={blocked} name="中心字（选填）" id="cz-center-guess" v={center} set={setCenter}/>
          <button type="submit" data-testid="cz-lock-guess" disabled={blocked||!guessOk}>锁定猜测{guesses.length||center.trim()?"":"（本轮放弃）"}</button>
        </form>}</div>}
    {view.phase==="ROUND_END"&&result&&<div className="cz-phase-card" data-testid="cz-round-end"><h2>本轮中心字：<span className="cz-big">{result.center}</span></h2>
      <ul className="cz-results">{snap.players.map((p,i)=><li key={p.playerId}><b>{p.name}：{result.letters[i]}</b><span>本轮 +{result.gained[i]}</span></li>)}</ul>
      <details><summary>查看本轮计分记录</summary>
        {result.matches.length===0&&result.centerHits.length===0?<p>本轮无人猜中。</p>:<ul>{result.matches.map(x=><li key={x.from+":"+x.to}>{snap.players[x.from]?.name} 猜中「{x.letter}」，猜中者和 {snap.players[x.to]?.name} 各 +1</li>)}
        {result.centerHits.map(i=><li key={"c"+i}>{snap.players[i]?.name} 猜中中心字，+3</li>)}</ul>}
      </details>
      <button type="button" data-testid="cz-continue" disabled={blocked} onClick={()=>send({...base,type:"CONTINUE"})}>{view.locked[me]?"已准备，等待玩家":view.round===CZ_ROUNDS?"查看五轮总成绩":"继续下一轮"}</button>
    </div>}
    {view.phase==="FINISHED"&&<div className="cz-phase-card"><h2>五轮结算</h2><p>最高分：{snap.players.filter((_,i)=>view.totals[i]===max).map(p=>p.name).join("、")}（{max} 分）</p>
      {party?<p>本局结束，可通过派对房控件返回。</p>:host?<button type="button" disabled={busy||!net.connected} onClick={start}>原房开始新一场</button>:<p>等待房主开始下一场。</p>}</div>}
    {view.phase!=="FINISHED"&&<div className="cz-social"><span>表情</span>{CZ_EMOTES.map(emoji=><button key={emoji} type="button" className="cz-secondary" aria-label={`发送表情 ${emoji}`} onClick={()=>net.emote(emoji)}>{emoji}</button>)}
      <div role="status">{net.emotes.at(-1)&&`${net.emotes.at(-1)?.name} ${net.emotes.at(-1)?.emoji}`}</div></div>}
  </section>;
}
