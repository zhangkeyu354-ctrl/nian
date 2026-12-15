import { useEffect,useRef,useState,type FormEvent,type KeyboardEvent } from "react";
import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { CZ_MIN,CZ_MAX,CZ_ROUNDS,CZ_EMOTES,isCzHan,type CzCommand,type CzSnapshot } from "../../../../packages/shared/src/cz-protocol.ts";
import { createCzRoom,savedName,useCzRoom } from "./cz-net.ts";
import { useCzSound } from "./feedback.ts";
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
  return <main className="cz-world" data-own-click-sound><header className="cz-hero"><div className="cz-hero-deck" aria-hidden="true"><i>字</i><i>？</i><i>谜</i></div><p className="cz-kicker">联机派对 · 5–6 人</p><h1>猜字解底</h1><p>两字作提示，猜出桌上的隐藏字。</p></header>
    <div className="cz-panel cz-ticket"><div className="cz-print-title"><span>开桌凭证</span><span>五轮字局</span></div><button type="button" disabled={busy} onClick={async()=>{
      setBusy(true);const r=await createCzRoom();if(r.ok)go(r.code);else{setError(r.error);setBusy(false);}
    }}>{busy?"开桌中…":"创建新房间"}</button>
      <form className="cz-form" onKeyDown={composing} onSubmit={e=>{e.preventDefault();const v=code.trim().toUpperCase();if(/^[A-Z2-9]{4}$/.test(v))go(v);else setError("请输入四位房号。");}}>
        <label>房号<input value={code} maxLength={4} autoCapitalize="characters" onChange={e=>setCode(e.target.value)}/></label><button>按房号加入</button>
      </form>{error&&<p role="alert">{error}</p>}
    </div><Rules/><a href="/">回大厅</a></main>;
}
function Room({code,token}:{code:string;token?:string}){
  const net=useCzRoom(code,{token}),snap=net.snap;
  const [name,setName]=useState(savedName),[err,setErr]=useState(""),[busy,setBusy]=useState(false),[copied,setCopied]=useState(false);
  const lock=useRef(false);
  const surface=useRef<HTMLElement>(null);
  useEffect(()=>{
    if(snap?.view?.phase!=="FINISHED")return;
    // The Party shell retains its own scroll position. Reset only this game's pane
    // after switching to the shorter final screen; don't move the Party controls.
    const frame=surface.current?.closest(".party-game-frame");
    if(frame)frame.scrollTop=0;
  },[snap?.view?.phase]);
  const [soundOn,setSoundOn]=useCzSound();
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
    <main className="cz-world" data-own-click-sound ref={surface}>
      <header className="cz-room-header"><div><p className="cz-kicker">房号 {code}</p><h1>猜字解底</h1></div><div className="cz-top-actions"><button type="button" className="cz-secondary cz-icon-button" aria-pressed={soundOn} aria-label="游戏音效" title={soundOn?"关闭音效":"开启音效"} onClick={()=>setSoundOn(!soundOn)}>{soundOn?"音效开":"音效关"}</button><div className="cz-room-tools"/></div></header>
      {!net.connected&&<p role="status">连接中，网络恢复后会回到原座位。</p>}
      {(net.error||(!snap?.view&&err))&&<p role="alert" className="cz-error">{net.error||err}</p>}
      {!snap?<p>正在进入房间…</p>:!snap.mySeat?
        <section className="cz-panel" data-testid="cz-lobby">
          {snap.stage==="game"||party?<p>正在对局，请等待下一场。派对玩家请使用派对房里的游戏入口。</p>:
          <><div className="cz-print-title"><span>入座凭证</span><span>房号 {code}</span></div><h2>给自己取个昵称</h2><form className="cz-form" onKeyDown={composing} onSubmit={e=>{e.preventDefault();void run(()=>net.claim(name.trim()));}}>
            <label>玩家昵称<input data-testid="cz-name" autoComplete="nickname" maxLength={12} value={name} onChange={e=>setName(e.target.value)}/></label>
            <button data-testid="cz-claim" disabled={!name.trim()||busy||!net.connected}>{busy?"正在入座…":"加入房间"}</button>
          </form></>}
        </section>:!snap.view?<section className="cz-panel" data-testid="cz-lobby">
          <div className="cz-print-title"><span>开桌准备</span><span>{snap.players.length}/{CZ_MAX} 已入座</span></div><h2>等待玩家入座</h2>
          <ul className="cz-lobby-seats">{Array.from({length:CZ_MAX},(_,i)=>{const p=snap.players[i];return <li className={p?"occupied":"empty"} key={i}>{p?<><SeatMark p={p} i={i}/><b>{p.name}</b><small>{p.playerId===snap.mySeat?"你":p.host?"房主":"已入座"}</small></>:<><span className="cz-avatar">{ringNo(i)}</span><span>空位</span></>}</li>;})}</ul>
          <button type="button" className="cz-secondary" onClick={()=>void navigator.clipboard?.writeText(location.href).then(()=>setCopied(true)).catch(()=>setErr("请从地址栏复制邀请链接。"))}>{copied?"已复制邀请链接":"复制邀请链接"}</button>
          <p>{snap.players.length<CZ_MIN?`还差 ${CZ_MIN-snap.players.length} 人。`:host?"现在可以开始。":"等待房主开局。"}</p>
          {host&&<button type="button" data-testid="cz-start" disabled={!canStart} onClick={start}>{busy?"开桌中…":"开始五轮游戏"}</button>}
        </section>:<Board key={snap.match+":"+snap.view.round+":"+snap.view.phase} snap={snap} view={snap.view} net={net} party={party} host={host} start={start} send={c=>void run(()=>net.send(c))} busy={busy} error={err}/>}
      <Rules/>{!party&&<a href="/">回大厅</a>}
    </main>
  </TokenRoomLifecycle>;
}
type Seat = CzSnapshot["players"][number];
const ringNo=(i:number)=>String(i+1).padStart(2,"0");
function SeatMark({i}:{p:Seat;i:number}){
  return <span className={"cz-avatar tone-"+i} aria-hidden="true">{ringNo(i)}</span>;
}
function Seal({children,tone=""}:{children:string;tone?:string}){
  return <span className={"cz-seal "+tone}>{children}</span>;
}
function HanInput({name,id,v,set,blocked,issue,slot}:{name:string;id:string;v:string;set:(v:string)=>void;blocked:boolean;issue?:string;slot?:string}){
  const [composingNow,setComposing]=useState(false);
  const bad=!composingNow&&!!issue;
  return <label className={"cz-entry-tile"+(v.trim()&&!bad?" has-ink":"")+(bad?" bad":"")}>
    <span>{name}</span>
    <span className="cz-square"><input data-testid={id} value={v} disabled={blocked} autoComplete="off"
      spellCheck={false} inputMode="text" placeholder={slot??"字"} aria-invalid={bad||undefined}
      aria-describedby={bad?id+"-issue":undefined} onCompositionStart={()=>setComposing(true)}
      onCompositionEnd={e=>{setComposing(false);set(e.currentTarget.value);}}
      onChange={e=>set(e.target.value)}/></span>
    {bad&&<small id={id+"-issue"}>{issue}</small>}
  </label>;
}
const phases={CLUES:"写提示",GUESS:"看线索，猜字",ROUND_END:"翻牌与计分",FINISHED:"终局成绩"};
function Board({snap,view,net,party,host,start,send,busy,error}:{snap:CzSnapshot;view:View;net:Net;party:boolean;host:boolean;start:()=>void;send:(c:CzCommand)=>void;busy:boolean;error:string}){
  const me=snap.players.findIndex(p=>p.playerId===snap.mySeat);
  const [a,setA]=useState(""),[b,setB]=useState(""),[letters,setLetters]=useState(snap.players.slice(1).map(()=>"")),[center,setCenter]=useState("");
  const [time,setTime]=useState(()=>net.now());
  const [details,setDetails]=useState(false);
  const [skipAsk,setSkipAsk]=useState(false);
  useEffect(()=>{if(view.deadline===null)return;const t=setInterval(()=>setTime(net.now()),250);return ()=>clearInterval(t);},[view.deadline]);
  const locked=!!view.locked[me], pending=busy&&!locked, blocked=busy||!net.connected||locked;
  const waiting=view.locked.filter(x=>!x).length;
  const base={round:view.round,match:snap.match};
  const singleIssue=(value:string)=>value&&(!isCzHan(value)?"只填一个汉字":value===view.mine?"不能用自己的字":"");
  const x=a.trim(), y=b.trim(), centerWord=center.trim();
  const aIssue=singleIssue(x),bIssue=singleIssue(y)||(x&&y===x?"两个字不能相同":"");
  const cluesOk=!!x&&!!y&&!aIssue&&!bIssue;
  const guesses=letters.map(x=>x.trim()).filter(Boolean);
  const hasGuess=guesses.length>0||!!centerWord;
  const guessIssues=letters.map((value,i)=>singleIssue(value.trim())||(value.trim()&&letters.slice(0,i).some(t=>t.trim()===value.trim())?"这个字已填过":""));
  const centerIssue=singleIssue(centerWord), guessOk=!guessIssues.some(Boolean)&&!centerIssue;
  const result=view.result, max=Math.max(...view.totals);
  const secs=view.deadline===null?null:Math.max(0,Math.ceil((view.deadline-time)/1000));
  const step=view.phase==="CLUES"?0:view.phase==="GUESS"?1:2;
  const submit=(e:FormEvent,valid:boolean,cmd:CzCommand)=>{e.preventDefault();if(valid&&!blocked)send(cmd);};
  const receipts=(cmd:"CLUES"|"GUESS")=><div className="cz-receipt" role="status">
    <Seal tone="confirmed">已锁</Seal><div><h3>{cmd==="CLUES"?"提示字已锁定":"猜测已锁定"}</h3>
    <p>{waiting>0?`还在等 ${waiting} 位玩家`:"大家都准备好了"}</p></div>
    {cmd==="CLUES"&&view.mineClues&&<span className="cz-chit-pair">{view.mineClues.map(c=><b key={c}>{c}</b>)}</span>}
  </div>;
  return <section className={"cz-board cz-"+view.phase.toLowerCase()} data-testid={view.phase==="FINISHED"?"cz-finished":"cz-game"}>
    <header className="cz-game-head">
      <div className="cz-roundfolio"><span>第 <b>{ringNo(view.round-1)}</b> / {ringNo(CZ_ROUNDS-1)} 轮</span>
      <div className="cz-round-ticks" aria-hidden="true">{Array.from({length:CZ_ROUNDS},(_,i)=><i key={i} className={i<view.round?"is-ink":""}/>)}</div></div>
      <ol className="cz-steps" aria-label="本轮流程">{["提示","猜字","揭晓"].map((s,i)=><li key={s} aria-current={i===step?"step":undefined} className={i<=step?"is-ink":""}>{s}</li>)}</ol>
      {secs!==null&&<div className={"cz-clock"+(secs<=10?" urgent":"")} aria-label="剩余秒数"><b>{String(secs).padStart(2,"0")}</b><small>秒</small></div>}
    </header>
    {view.phase!=="FINISHED"&&<div className="cz-felt" aria-label="字牌桌">
      <div className="cz-card-stack cz-mine"><span className="cz-card-label">你的字 · 私密</span><strong data-testid="cz-my-word">{view.mine}</strong><span className="cz-card-foot">仅你可见</span></div>
      <div className="cz-table-caption" aria-hidden="true"><span>猜字</span><i/><span>解底</span></div>
      <div className={"cz-card-stack cz-center"+(result?" is-revealed":"")}><span className="cz-card-label">本轮中心字</span>
        <strong key={result?.center??"back"}>{result?.center??"？"}</strong><span className="cz-card-foot">{result?"已揭晓":"等待揭晓"}</span></div>
    </div>}
    <div className="cz-play-layout">
      <aside className="cz-seat-rail" aria-label="桌上席位">
        <div className="cz-print-title"><span>席位与积分</span><span>{snap.players.length} 人</span></div>
        <ul className="cz-seat-list">{snap.players.map((p,i)=><li key={p.playerId} className={(i===me?"is-mine ":"")+(view.locked[i]?"is-locked":"")}>
          <div className="cz-seat-top"><SeatMark p={p} i={i}/><b>{p.name}{i===me&&<small> 你</small>}</b><span className="cz-seat-score">{view.totals[i]}<small> 分</small></span></div>
          {view.phase==="GUESS"&&<span className="cz-seat-clues">{view.clues?.[i]?.map((c,j)=><i key={j}>{c}</i>)??<span>未交提示</span>}</span>}
          {(view.phase==="CLUES"||view.phase==="GUESS"||view.phase==="ROUND_END")&&<span className="cz-seat-status"><i/>{view.locked[i]?(view.phase==="CLUES"?"已锁定":view.phase==="GUESS"?"已作答":"已准备"):(view.phase==="CLUES"?"写提示":view.phase==="GUESS"?"思考中":"看结算")}</span>}
        </li>)}</ul>
      </aside>
      <section className="cz-workbench" aria-label={phases[view.phase]}>
        <div className="cz-print-title"><span>第 {ringNo(step)} 步</span><span>{view.phase==="FINISHED"?"总计":pending?"确认中…":locked?"已提交":net.connected?"进行中":"等候重连"}</span></div>
        {view.phase==="CLUES"&&<>
          <h2>写两个提示字</h2><p>每个提示都能与你的字组成一个常用词，前后顺序不限。</p>
          {locked?receipts("CLUES"):<form onKeyDown={composing} onSubmit={e=>submit(e,cluesOk,{...base,type:"CLUES",clues:[x,y]})}>
            <div className="cz-tile-tray clue-tray"><HanInput name="提示一" id="cz-clue-1" v={a} set={setA} blocked={blocked} issue={aIssue}/>
            <HanInput name="提示二" id="cz-clue-2" v={b} set={setB} blocked={blocked} issue={bIssue}/></div>
            {error&&<p role="alert" className="cz-action-error">{error}</p>}
            <div className="cz-action-strip"><span>{!net.connected?"连接恢复后可提交":aIssue||bIssue||(!cluesOk?"两格都填好才能锁定":"锁定后不能更改")}</span>
            <button type="submit" data-testid="cz-lock-clues" disabled={blocked||!cluesOk}>{pending?"锁定中…":"锁定两个提示字"}</button></div>
          </form>}
        </>}
        {view.phase==="GUESS"&&<>
          <h2>猜隐藏字</h2><p>上方只公开提示。猜到哪个字就写哪个，不用猜它是谁的。</p>
          {locked?receipts("GUESS"):<form onKeyDown={composing} onSubmit={e=>{e.preventDefault();if(blocked||!guessOk)return;if(!hasGuess){setSkipAsk(true);return;}send({...base,type:"GUESS",guess:{letters:guesses,center:centerWord||null}});}}>
            <div className="cz-guess-grid"><div className="cz-tile-tray guess-tray">{letters.map((v,i)=><HanInput key={i} name={`猜测 ${i+1}`} id={`cz-guess-${i+1}`} v={v} set={word=>{setSkipAsk(false);setLetters(p=>p.map((l,j)=>j===i?word:l));}} blocked={blocked} issue={guessIssues[i]}/>)}</div>
            <div className="cz-guess-center"><HanInput name="猜中心字" id="cz-center-guess" v={center} set={word=>{setSkipAsk(false);setCenter(word);}} blocked={blocked} issue={centerIssue} slot="?"/><small>选填 · 命中 +3</small></div></div>
            {error&&<p role="alert" className="cz-action-error">{error}</p>}
            {skipAsk&&!hasGuess?<div className="cz-skip-ask" role="group" aria-labelledby="cz-skip-label">
              <p id="cz-skip-label" role="status">这一轮不猜任何字？</p>
              <div className="cz-skip-actions">
                <button type="button" className="cz-secondary" disabled={blocked} onClick={e=>{
                  const first=e.currentTarget.form?.querySelector<HTMLInputElement>('input[data-testid="cz-guess-1"]');
                  setSkipAsk(false);first?.focus();
                }}>继续填写</button>
                <button type="button" className="cz-secondary" data-testid="cz-confirm-skip" disabled={blocked} onClick={()=>{
                  if(!blocked)send({...base,type:"GUESS",guess:{letters:[],center:null}});
                }}>{pending?"提交中…":"确认不猜"}</button>
              </div>
            </div>:<div className="cz-action-strip"><span>{!net.connected?"连接恢复后可提交":guessIssues.find(Boolean)||centerIssue||(guesses.length?`已写 ${guesses.length} 个猜测`:"可以少填或留空")}</span>
            <button type="submit" className={!hasGuess?"cz-secondary":undefined} aria-expanded={!hasGuess?false:undefined} data-testid="cz-lock-guess" disabled={blocked||!guessOk}>{pending?"提交中…":hasGuess?"锁定猜测":"本轮不猜"}</button></div>}
          </form>}
        </>}
        {view.phase==="ROUND_END"&&result&&<div data-testid="cz-round-end">
          <h2>本轮中心字：<span className="cz-reveal-inline">{result.center}</span></h2>
          <div className="cz-round-ticket">
            <Seal tone={result.gained[me]>0?"confirmed":"neutral"}>{result.gained[me]>0?"得分":"未得分"}</Seal>
            <div><b>本轮 +{result.gained[me]??0} 分</b><p>{result.centerHits.includes(me)?"你猜中了中心字。":
              result.matches.some(m=>m.from===me)?"你猜中了桌上的隐藏字。":
              result.matches.some(m=>m.to===me)?"有人猜中了你的字。":"这一轮没有加分。"}</p></div>
          </div>
          {result.guesses[me]&&<div className="cz-mine-guess" aria-label="我的猜测结果">
            {result.guesses[me]?.letters.map(letter=>{const hit=result.matches.some(m=>m.from===me&&m.letter===letter);return <span className={hit?"hit":"miss"} key={letter}>{letter}·{hit?"猜中":"未中"}</span>;})}
            {result.guesses[me]?.center&&<span className={result.centerHits.includes(me)?"hit":"miss"}>中心 {result.guesses[me]?.center}·{result.centerHits.includes(me)?"猜中":"未中"}</span>}
          </div>}
          <ul className="cz-reveal-list">{snap.players.map((p,i)=><li key={p.playerId}><SeatMark p={p} i={i}/><b>{p.name}</b><span className="cz-answer-stamp">{result.letters[i]}</span><strong className={result.gained[i]>0?"scored":""}>+{result.gained[i]}</strong></li>)}</ul>
          <button type="button" className="cz-text-btn" aria-expanded={details} onClick={()=>setDetails(d=>!d)}>{details?"收起计分来由":"查看每笔分数"}</button>
          {details&&(result.matches.length||result.centerHits.length?<ul className="cz-score-log">{result.matches.map(m=><li key={m.from+":"+m.to}>{snap.players[m.from]?.name} 猜中「{m.letter}」，双方各 +1。</li>)}{result.centerHits.map(i=><li key={"c"+i}>{snap.players[i]?.name} 猜中中心字，+3。</li>)}</ul>:<p>本轮无人猜中。</p>)}
          {error&&<p role="alert" className="cz-action-error">{error}</p>}
          <div className="cz-action-strip"><span>{locked?`已准备，等 ${waiting} 位`:"全员准备后继续"}</span>
          <button type="button" data-testid="cz-continue" disabled={blocked} onClick={()=>send({...base,type:"CONTINUE"})}>{locked?"已准备":pending?"确认中…":view.round===CZ_ROUNDS?"看五轮总成绩":"继续下一轮"}</button></div>
        </div>}
        {view.phase==="FINISHED"&&<div className="cz-final-paper"><Seal tone="confirmed">终局</Seal><h2>五轮结算</h2><p>{snap.players.filter((_,i)=>view.totals[i]===max).map(p=>p.name).join("、")} · {max} 分</p>
          {error&&<p role="alert" className="cz-action-error">{error}</p>}
          {party?<p>本局结束，可通过派对房控件返回。</p>:host?<button type="button" disabled={busy||!net.connected} onClick={start}>{busy?"开桌中…":"原房开始新一场"}</button>:<p>等待房主开始下一场。</p>}</div>}
      </section>
    </div>
    {view.phase!=="FINISHED"&&<div className="cz-social"><span>桌边表情</span>{CZ_EMOTES.map(emoji=><button key={emoji} type="button" className="cz-secondary" aria-label={`发送表情 ${emoji}`} onClick={()=>net.emote(emoji)}>{emoji}</button>)}
      <div role="status" className="cz-social-live">{net.emotes.at(-1)&&`${net.emotes.at(-1)?.name} ${net.emotes.at(-1)?.emoji}`}</div></div>}
  </section>;
}
