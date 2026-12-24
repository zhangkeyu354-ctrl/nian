import { useScrollTop } from "../scroll-top.ts";
import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import React,{useEffect,useMemo,useRef,useState} from 'react';
import { beats,classify,createDeck,enumerateLegalPlays,RANKS,SUITS } from '../../../../packages/black-a-510k/src/rules.js';
import { createBARoom,savedBAName,useBARoom,type BASnapshot } from './ba-net.js';
import { playSound,setSoundEnabled,soundEnabled,unlockSound } from './ba-sound.js';
import { KickButton } from '../KickButton.tsx';
import { haptic, RollingNumber, staggerStyle, toast, useRoomErrorToast, useTurnAlert } from '../feel/index.ts';
import './ba.css';

const suitSymbol:Record<string,string>={D:'♦',C:'♣',H:'♥',S:'♠'};
const cardName=(id:string)=>id.slice(0,-1)+suitSymbol[id.slice(-1)];
const order=(a:string,b:string)=>RANKS.indexOf(a.slice(0,-1) as typeof RANKS[number])-RANKS.indexOf(b.slice(0,-1) as typeof RANKS[number])||SUITS.indexOf(a.slice(-1) as typeof SUITS[number])-SUITS.indexOf(b.slice(-1) as typeof SUITS[number]);
const typeName:Record<string,string>={SINGLE:'单牌',PAIR:'对子',STRAIGHT:'顺子',PAIR_RUN:'连对',TRIPLE_SINGLE:'三带一',TRIPLE_PAIR:'三带二',FOUR_TWO:'四带二',BLACK_A:'单黑A',MIXED_510K:'杂五十K',PURE_510K:'纯五十K',BOMB:'炸弹',DOUBLE_BLACK_A:'双黑A'};
/** Black A and the 5/10/K point cards (the pieces of 五十K) can be pulled to the front of the hand. */
const isSpecial=(id:string)=>id==='AS'||id==='AC'||['5','10','K'].includes(id.slice(0,-1));
const savedGroup=()=>{try{return localStorage.getItem('ba-sort-group')!=='off'}catch{return true}};
const sortHand=(list:string[],descending:boolean,group:boolean)=>{list.sort(order);if(descending)list.reverse();if(!group)return list;return [...list.filter(isSpecial),...list.filter(id=>!isSpecial(id))]};
const savedTheme=()=>{try{return localStorage.getItem('ba-theme')==='light'?'light':'dark'}catch{return 'dark'}};
function useBATheme(){const [theme,setTheme]=useState<'dark'|'light'>(savedTheme);const toggle=()=>setTheme(current=>{const next=current==='dark'?'light':'dark';try{localStorage.setItem('ba-theme',next)}catch{}return next});return {theme,toggle}}
function Card({id,selected=false,drawn=false,special=false,source,onClick}: {id:string;selected?:boolean;drawn?:boolean;special?:boolean;source?:string;onClick?:()=>void}){return <button type="button" className={`ba-card ${selected?'ba-selected':''} ${drawn?'ba-card-drawn':''} ${special?'ba-card-special':''}`} data-id={id} aria-label={cardName(id)} aria-pressed={selected} onClick={onClick?e=>{if(e.detail===0)onClick()}:undefined} disabled={!onClick}><img src={`/assets/black-a-510k/cards/${id}.webp`} alt="" draggable={false}/>{drawn&&<span className="ba-drawn-tag">{source?`抽自${source}`:'抽到'}</span>}</button>}
function MiniCard({id}:{id:string}){return <span className="ba-mini-card" aria-label={cardName(id)}><img src={`/assets/black-a-510k/cards/${id}.webp`} alt={cardName(id)} draggable={false}/></span>}
function RecentPlayBadge({play}:{play:{kind:'PLAY';cards:string[]}|{kind:'PASS'}|null|undefined}){
  if(!play)return <span className="ba-recent-empty">—</span>;
  if(play.kind==='PASS')return <span className="ba-pass-badge">过</span>;
  return <div className="ba-recent-cards">{play.cards.map(id=><MiniCard key={id} id={id}/>)}</div>;
}
function Hand({cards,drawnIds,sources,selected,onToggle,descending,group}: {cards:string[];drawnIds?:string[]|null;sources?:Record<string,string>;selected:string[];onToggle?:(id:string)=>void;descending:boolean;group:boolean}){
  const drawnSet=useMemo(()=>new Set(drawnIds??[]),[drawnIds]);
  const mainCards=useMemo(()=>{
    return sortHand([...cards],descending,group);
  },[cards,drawnSet,descending,group]);
  const drag=useRef<{mode:boolean;seen:Set<string>}|null>(null);
  const pick=(e:React.PointerEvent)=>{const el=(document.elementFromPoint(e.clientX,e.clientY) as HTMLElement|null)?.closest<HTMLElement>('[data-id]');return el&&e.currentTarget.contains(el)?el.dataset.id??null:null};
  const down=(e:React.PointerEvent)=>{if(!onToggle||e.button>0)return;const id=pick(e);if(!id)return;drag.current={mode:!selected.includes(id),seen:new Set([id])};onToggle(id);try{(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)}catch{}};
  const move=(e:React.PointerEvent)=>{const d=drag.current;if(!d||!onToggle)return;const id=pick(e);if(!id||d.seen.has(id))return;d.seen.add(id);if(selected.includes(id)!==d.mode)onToggle(id)};
  const up=()=>{drag.current=null};
  return <div className={`ba-hand-wrap ${onToggle?'ba-hand-live':''}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
    <div className="ba-hand" aria-label="我的手牌">{mainCards.map(id=><Card key={id} id={id} drawn={drawnSet.has(id)} source={sources?.[id]} special={group&&isSpecial(id)} selected={selected.includes(id)} onClick={onToggle?()=>onToggle(id):undefined}/>)}</div>
  </div>;
}
function RoomHome(){const {theme,toggle}=useBATheme();const [join,setJoin]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');const create=async()=>{setBusy(true);const r=await createBARoom();setBusy(false);if(r.ok)location.href='/?game=ba&room='+r.code;else setError(r.error)};return <main className={`ba-home ba-theme-${theme}`}><div className="ba-home-nav"><a href="/" className="ba-back">← 游戏大厅</a><button className="ba-theme-toggle" onClick={toggle} aria-label={theme==='dark'?'切换明亮配色':'切换深绿配色'}>{theme==='dark'?'明亮配色':'深绿配色'}</button></div><div className="ba-home-card"><small>网站规则 V1.1 · 仅限四人</small><h1>双黑A<br/>五十K</h1><p>找出藏在牌桌上的队友，抢走每一分。两张黑A可能分属两人，也可能都在你手中。</p><div className="ba-home-cards"><Card id="AS"/><Card id="AC"/><Card id="5H"/><Card id="10H"/><Card id="KH"/></div><button className="ba-primary" onClick={create} disabled={busy}>{busy?'正在建房…':'创建四人房间'}</button><label>输入朋友的房号<input value={join} maxLength={4} autoCapitalize="characters" onChange={e=>setJoin(e.target.value.toUpperCase().replace(/[^A-Z2-9]/g,''))} placeholder="ABCD"/></label><button onClick={()=>location.href='/?game=ba&room='+join} disabled={join.length!==4}>加入房间</button><p>遇到问题，或知道 6 人／8 人两副牌的具体规则？请到首页点「反馈」告诉我们。</p>{error&&<p role="alert">{error}</p>}</div></main>}
function Lobby({snap,claim,ready,configure,addBot,kick}: {snap:BASnapshot;claim:(name:string)=>Promise<string|null>;ready:(v:boolean)=>Promise<string|null>;configure:(v:Partial<BASnapshot['options']>)=>Promise<string|null>;addBot:()=>Promise<string|null>;kick:(playerId:string)=>Promise<string|null>}){
  const [name,setName]=useState(savedBAName()),[error,setError]=useState('');const self=snap.self,me=self===null?null:snap.players[self],isHost=me?.id===snap.hostId;
  const run=async(p:Promise<string|null>)=>setError(await p??'');
  return <div className="ba-lobby"><div className="ba-lobby-head"><span>四人房间</span><strong>{snap.code}</strong><button className="tap" onClick={()=>navigator.clipboard.writeText(location.href).then(()=>toast('已复制邀请链接','success'),()=>{})}>复制邀请链接</button></div><p className="ba-note">本站房规 V1.1 · 四人各13张 · 隐藏阵营 · 分牌共100分</p><div className="ba-seats">{[0,1,2,3].map(i=>{const p=snap.players[i];return <div key={i} className="ba-seat-row"><span>{i+1}号位</span><strong>{p?.name??'等待加入'}{p?.bot?' · 人机':''}</strong><span>{p?p.bot?'待命':p.ready?'已准备':p.online?'在线':'离线':'空位'}</span>{isHost&&p&&p.id!==me?.id&&snap.roundId===0&&<KickButton name={p.name} onKick={()=>void run(kick(p.id))}/>}</div>})}</div>{isHost&&snap.roundId===0&&snap.players.length<4&&<button className="ba-add-bot" onClick={()=>void run(addBot())}>＋ 加入人机</button>}{self===null?<form onSubmit={e=>{e.preventDefault();void run(claim(name))}}><label>你的名字<input value={name} maxLength={16} onChange={e=>setName(e.target.value)} placeholder="输入昵称"/></label><button className="ba-primary" disabled={!name.trim()}>入座</button></form>:<button className="ba-primary" onClick={()=>void run(ready(!me!.ready))}>{me!.ready?'取消准备':'准备开局'}</button>}
  <section className="ba-rules"><h2>本房房规</h2><label>第一手<select disabled={!isHost||snap.roundId>0} value={snap.options.firstLead} onChange={e=>void run(configure({firstLead:e.target.value as BASnapshot['options']['firstLead']}))}><option value="CONTAINS_D3">必须包含 ♦3</option><option value="OWNER_ANY">♦3 持有者任意首出</option></select></label><label>独狼得分<select disabled={!isHost||snap.roundId>0} value={snap.options.soloScoreBasis} onChange={e=>void run(configure({soloScoreBasis:e.target.value as BASnapshot['options']['soloScoreBasis']}))}><option value="FINAL">最终分达到30</option><option value="BASE">基础分达到30</option></select></label><label>出牌倒计时<select disabled={!isHost||snap.roundId>0} value={snap.options.turnSeconds} onChange={e=>void run(configure({turnSeconds:Number(e.target.value) as BASnapshot['options']['turnSeconds']}))}>{[0,15,30,45,60].map(n=><option key={n} value={n}>{n?n+'秒':'关闭'}</option>)}</select></label><label><input type="checkbox" disabled={!isHost||snap.roundId>0} checked={snap.options.advanceExchange} onChange={e=>void run(configure({advanceExchange:e.target.checked}))}/> 连续局抽牌交换</label></section>{error&&<p role="alert" className="ba-error">{error}</p>}</div>
}
function buzz(p:number|number[]){if(Array.isArray(p))haptic('error');else haptic('tap')}
function CountUp({to}:{to:number}){const [v,setV]=useState(0);useEffect(()=>{if(matchMedia('(prefers-reduced-motion: reduce)').matches){setV(to);return}let raf=0;const t0=performance.now();const tick=(t:number)=>{const k=Math.min(1,(t-t0)/900);setV(Math.round(to*(1-Math.pow(1-k,3))));if(k<1)raf=requestAnimationFrame(tick)};raf=requestAnimationFrame(tick);return()=>cancelAnimationFrame(raf)},[to]);return <>{v}</>}
function Result({snap,ready}: {snap:BASnapshot;ready:(v:boolean)=>Promise<string|null>}){const [error,setError]=useState(''),[busy,setBusy]=useState(false);const result=snap.round?.result;if(!result)return null;const black=result.blackTeam,other=result.otherTeam;const teamScore=(ids:readonly number[])=>ids.reduce((n,id)=>n+result.ledger[id].finalScore,0);const loserIndex=result.winningTeam==='BLACK_A'?1:0;const shaved=result.shavedPenalty[loserIndex];return <section className="ba-result feel-phase-in"><span className="ba-eyebrow">本局结算 · 第 {snap.roundId} 局</span><h2>{result.winningTeam==='BLACK_A'?'黑A队获胜':'普通队获胜'}</h2><div className="ba-team-scores"><div className={result.winningTeam==='BLACK_A'?'ba-win feel-win-celebrate':''}>黑A队<strong><CountUp to={teamScore(black)}/></strong></div><div className={result.winningTeam!=='BLACK_A'?'ba-win feel-win-celebrate':''}>普通队<strong><CountUp to={teamScore(other)}/></strong></div></div><p>胜负依据：{result.reason==='BLACK_LEAD_30'?'黑A队领先至少30分':result.reason==='OTHER_HOLDS'?'黑A队未领先30分':result.reason==='SOLO_30'?'独狼达到30分且非末游':'独狼未满足获胜条件'}</p><div className="ba-ledger feel-stagger"><div className="ba-ledger-head"><span>玩家</span><span>实抓</span><span>余牌</span><span>转移</span><span>最终</span></div>{result.ledger.map((x,i)=><div key={i} style={staggerStyle(i)}><span>{snap.players[i]?.name} · {black.includes(i)?'黑A':'普通'} · 第{snap.round?.finishedOrder.indexOf(i)!+1}名</span><span>{x.capturedScore}</span><span>{x.remainderScore}</span><span>{x.transferIn-x.transferOut>0?'+':''}{x.transferIn-x.transferOut}</span><strong><RollingNumber value={x.finalScore}/></strong></div>)}</div><div className="ba-result-audit">{result.earlyEnd?<p>同队两人都已出完，本局立即结束。最后一墩归 {snap.players[snap.round?.finishedOrder[1]??0]?.name}；{(result.remainderRecipients??[]).map(r=>`${snap.players[r.from]?.name}的余牌${r.to===r.from?'压得过，归自己':`压不过，归 ${snap.players[r.to]?.name}`}`).join('；')}。末游按剩余牌数判定（剩得多者为末游）。</p>:<p>最后一墩归三游 {snap.players[snap.round?.finishedOrder[2]??2]?.name}；末游余牌归 {snap.players[result.remainderRecipient]?.name}。</p>}<p>败方实抓 {result.teamZeroCaptured[loserIndex]?"0 分":"有分"}；基础 {result.teamZeroBase[loserIndex]?"0 分":"有分"}。{shaved?"本局被剃光头，下局每笔抽 4 张。":snap.options.advanceExchange?"下局每笔抽 2 张。":"本房关闭跨局交换。"}</p><p>基础总分 100；头游收 30，末游缴 30。{black.length===1?`独狼门槛按${snap.options.soloScoreBasis==='BASE'?'基础分':'最终分'}计算。`:""}</p></div>{snap.self===null?<p className="ba-note">正在观战，等待四位玩家开启下一局。</p>:<button className="ba-result-next" disabled={busy||snap.players[snap.self]?.ready} onClick={async()=>{setBusy(true);const nextError=await ready(true);setBusy(false);setError(nextError??'')}}>{snap.players[snap.self]?.ready?"已准备，等待其他玩家":"准备下一局"}</button>}{error&&<p role="alert" className="ba-error">{error}</p>}</section>}
function GameRoom({code,token}:{code:string;token?:string}){
  const {theme,toggle:toggleTheme}=useBATheme();
  const {snap,error,connected,socket,claim,ready,configure,addBot,kick,action,afk,leave}=useBARoom(code,{token});
  const [afkTarget,setAfkTarget]=useState<number|null>(null);
  const [afkBusy,setAfkBusy]=useState(false);
  const [selected,setSelected]=useState<string[]>([]),[drawIndices,setDrawIndices]=useState<number[]>([]),[descending,setDescending]=useState(false),[group,setGroup]=useState(savedGroup),[busy,setBusy]=useState(false),[localError,setLocalError]=useState(''),[seconds,setSeconds]=useState(0),[hintIndex,setHintIndex]=useState(0),[soundOn,setSoundOn]=useState(soundEnabled());
  const previous=useRef<BASnapshot|null>(null);
  const [fx,setFx]=useState<{key:number;type:string;label:string;from:string}|null>(null),[gain,setGain]=useState<{key:number;text:string}|null>(null),[shake,setShake]=useState(0);
  const toggleGroup=()=>setGroup(v=>{const next=!v;try{localStorage.setItem('ba-sort-group',next?'on':'off')}catch{}return next});
  const sortButtons=<span className="ba-sort-buttons"><button onClick={toggleGroup} aria-pressed={group}>{group?'黑A/五十K 靠左':'按大小排'}</button><button onClick={()=>setDescending(v=>!v)}>排序 {descending?'↓':'↑'}</button></span>;
  useEffect(()=>{const unlock=()=>unlockSound();document.addEventListener('pointerdown',unlock);return()=>document.removeEventListener('pointerdown',unlock)},[]);
  useEffect(()=>{
    if(!snap)return;const old=previous.current;previous.current=snap;if(!old||old.code!==snap.code)return;
    if(snap.phase==='PLAY'&&snap.round?.lastPlay&&old.round?.lastPlay?.cards.join(',')!==snap.round.lastPlay.cards.join(',')){const lp=snap.round.lastPlay;const c=classify(lp.cards);const t=c?.type??'';const labels:Record<string,string>={BLACK_A:'黑 A',MIXED_510K:'五十K',PURE_510K:'纯五十K',BOMB:`${lp.cards.length}炸`,DOUBLE_BLACK_A:'双黑A'};setFx({key:Date.now(),type:t,label:labels[t]??'',from:lp.actor===snap.self?'self':'opp'});if(t==='BOMB'||t==='DOUBLE_BLACK_A'){setShake(Date.now());buzz(t==='DOUBLE_BLACK_A'?[30,40,90]:[40,30,60])}}
    if(snap.phase==='PLAY'&&old.round&&snap.round&&old.round.trickId!==snap.round.trickId&&old.round.tableScore>0&&old.round.lastPlay){setGain({key:Date.now(),text:`${snap.players[old.round.lastPlay.actor]?.name??''} +${old.round.tableScore}分`})}
    if(!soundOn)return;
    if(old.phase!=='RESULT'&&snap.phase==='RESULT'){playSound('result');return}
    if(old.roundId!==snap.roundId&&snap.phase==='PLAY'){playSound('shuffle');return}
    if(snap.phase==='EXCHANGE'&&snap.exchange&&snap.self===snap.exchange.pair?.winner&&(old.exchange?.transactionIndex!==snap.exchange.transactionIndex||old.exchange?.phase!==snap.exchange.phase)){playSound('shuffle');return}
    if(snap.phase==='PLAY'&&snap.round&&old.round?.trickId!==snap.round.trickId){playSound('trick');return}
    if(snap.phase==='PLAY'&&snap.round?.lastPlay){const before=old.round?.lastPlay?.cards.join(',');const now=snap.round.lastPlay.cards.join(',');if(before!==now){const type=classify(snap.round.lastPlay.cards)?.type;const event=type==='BLACK_A'?'blackA':type==='MIXED_510K'?'mixed':type==='PURE_510K'?'pure':type==='BOMB'?'bomb':type==='DOUBLE_BLACK_A'?'double':'play';playSound(event)}}
  },[snap,soundOn]);
  const clockSkew=useRef(0);
  useEffect(()=>{if(snap?.serverNow)clockSkew.current=snap.serverNow-Date.now()},[snap?.serverNow]);
  useEffect(()=>{const calc=()=>setSeconds(snap?.deadline?Math.max(0,Math.ceil((snap.deadline-(Date.now()+clockSkew.current))/1000)):0);calc();const t=setInterval(calc,250);return()=>clearInterval(t)},[snap?.deadline]);
  useEffect(()=>{setSelected([]);setDrawIndices([])},[snap?.roundId,snap?.round?.turnId,snap?.exchange?.transactionIndex,snap?.exchange?.phase]);
  const hand=snap?.phase==='EXCHANGE'?snap.exchange?.hand:snap?.round?.hand;
  const handKey=hand?.join('|')??'';
  useEffect(()=>setSelected(s=>s.filter(id=>hand?.includes(id))),[handKey]);
  const toggle=(id:string)=>{playSound('select');buzz(6);setSelected(s=>s.includes(id)?s.filter(x=>x!==id):[...s,id])};
  const toggleDrawIndex=(idx:number,limit:number)=>{
    playSound('select');
    setDrawIndices(prev=>prev.includes(idx)?prev.filter(x=>x!==idx):prev.length<limit?[...prev,idx]:[...prev.slice(1),idx]);
  };
  const submit=async(a:Parameters<typeof action>[0])=>{setBusy(true);const e=await action(a);setBusy(false);setLocalError(e??'');if(!e){if(a.kind==='RETURN'||a.kind==='DRAW')playSound('return');setSelected([]);setDrawIndices([])}};
  const round=snap?.round,exchange=snap?.exchange,self=snap?.self??null;
  const canPlay=snap?.phase==='PLAY'&&self!==null&&round?.currentActor===self;
  const canExchange=snap?.phase==='EXCHANGE'&&self!==null&&self===exchange?.pair?.winner;
  useRoomErrorToast(localError||error);
  useScrollTop(snap&&(snap.phase==='LOBBY'||snap.phase==='RESULT'?snap.phase:'game'));
  const turnBannerRef=useRef<HTMLDivElement>(null);
  const {turnFlash}=useTurnAlert(canPlay||canExchange,{bannerRef:turnBannerRef});
  const target=round?.lastPlay?.cards??null;
  const play=classify(selected);
  const mustD3=round?.trickId===1&&round?.version===0&&snap?.options.firstLead==='CONTAINS_D3';
  const legal=selected.length>0&&beats(selected,target)&&(!mustD3||selected.includes('3D'));
  const hints=useMemo(()=>canPlay&&hand?enumerateLegalPlays(hand,target,{mustContainD3:mustD3}):[],[canPlay,handKey,target?.join('|'),mustD3]);
  const exchangeLogs=snap?.exchangeLogs?.length?snap.exchangeLogs:exchange?.logs??[];
  const drawnSources=useMemo(()=>{const m:Record<string,string>={};for(const log of exchange?.logs??[])for(const id of log.drawn??[])m[id]=Array.from(snap?.players[log.loser]?.name??'').slice(0,2).join('');return m},[exchange?.logs,snap?.players]);
  if(!snap)return <main className="ba-app"><a href="/">← 游戏大厅</a><p>{error||'正在连接房间…'}</p></main>;
  const isHost = self !== null && snap.players[self]?.id === snap.hostId;
  const voteNeedFor = (targetSeat: number) => {
    const humans = snap.players.filter((p, idx) => idx !== targetSeat && !p.bot).length;
    return Math.max(1, Math.floor(humans / 2) + 1);
  };
  const sendAfk = async (a: { type: 'TAKEOVER'; seat: number } | { type: 'VOTE_KICK'; seat: number } | { type: 'VOTE_NO' }) => {
    if (afkBusy) return;
    setAfkBusy(true);
    const e = await afk(a);
    setAfkBusy(false);
    if (e) setLocalError(e);
    else setAfkTarget(null);
  };
  return <TokenRoomLifecycle socket={socket} game="ba" code={code} host={!token && isHost} buttonClass="ba-leave" tokenKey={"ba-seat-" + code}><main className={`ba-app ba-theme-${theme}`}><header className="ba-top"><a href="/" aria-label="返回游戏大厅">←</a><div><small>双黑A五十K · 网站规则 V1.1</small><strong>房间 {snap.code} · 第 {snap.roundId||1} 局</strong></div><button className="ba-theme-toggle" aria-label={theme==='dark'?'切换明亮配色':'切换深绿配色'} onClick={toggleTheme}>{theme==='dark'?'☼':'☾'}</button><button className="ba-sound-toggle" aria-label={soundOn?'关闭音效':'开启音效'} aria-pressed={soundOn} onClick={()=>{const next=!soundOn;setSoundOn(next);setSoundEnabled(next);unlockSound()}}>{soundOn?'♪':'♪̸'}</button><span>{connected?'● 在线':'○ 重连中'}</span></header>{snap.kicked ? (
    <section className="ba-kicked" data-testid="ba-kicked">
      <div className="ba-kicked-card">
        <h2>你已被移出本局</h2>
        {token ? (
          <p className="ba-kicked-note">这局结束后会自动回到房间，语音不受影响。</p>
        ) : (
          <>
            <p className="ba-kicked-note">你的座位已由人机接替继续完成本局。</p>
            <a className="ba-primary" href="/?game=ba">回到双黑A五十K大厅</a>
          </>
        )}
      </div>
    </section>
  ) : (snap.phase==='LOBBY'||self===null)?<Lobby snap={snap} claim={claim} ready={ready} configure={configure} addBot={addBot} kick={kick}/>:snap.phase==='RESULT'?<Result snap={snap} ready={ready}/>:<>
    {snap.vote && (
      <div className="ba-afk-vote" data-testid="ba-afk-vote" role="status">
        {snap.vote.target === self ? (
          <>
            <span className="ba-afk-vote-msg">大家觉得你可能挂机了…</span>
            <button className="ba-afk-btn pri" data-testid="ba-afk-here" disabled={afkBusy} onClick={() => void sendAfk({ type: 'VOTE_NO' })}>我还在！</button>
          </>
        ) : (
          <>
            <span className="ba-afk-vote-msg">
              {snap.players[snap.vote.by]?.name} 发起投票：让人机接替 {snap.players[snap.vote.target]?.name}（{snap.vote.yes.length}/{snap.vote.need}）
            </span>
            <div className="ba-afk-vote-acts">
              {snap.vote.by === self ? (
                <button className="ba-afk-btn" data-testid="ba-afk-cancel" disabled={afkBusy} onClick={() => void sendAfk({ type: 'VOTE_NO' })}>撤回</button>
              ) : snap.vote.yes.includes(self) ? (
                <button className="ba-afk-btn" data-testid="ba-afk-no" disabled={afkBusy} onClick={() => void sendAfk({ type: 'VOTE_NO' })}>改为不同意</button>
              ) : (
                <button className="ba-afk-btn pri" data-testid="ba-afk-yes" disabled={afkBusy} onClick={() => void sendAfk({ type: 'VOTE_KICK', seat: snap.vote!.target })}>同意</button>
              )}
            </div>
          </>
        )}
      </div>
    )}
    <div className="ba-opponents">{snap.players.filter(p=>p.seat!==self).map(p=>{
      const isTakenOver = !!p.bot && !p.name.startsWith('人机') && !p.name.startsWith('🤖');
      const isOffline = !p.bot && !p.online;
      const tappable = !p.bot && (snap.phase==='PLAY'||snap.phase==='EXCHANGE');
      return <div key={p.id} data-testid={`ba-seat-${p.seat}`} className={`ba-opponent ${round?.currentActor===p.seat?'ba-turn':''} ${tappable?'tappable':''}`} onClick={tappable?()=>setAfkTarget(p.seat):undefined}>{snap.phase==='PLAY'&&round?.currentActor===p.seat&&<span className={`ba-clock ${snap.deadline&&seconds<=10?'ba-clock-urgent':''}`} aria-label="正在出牌">{snap.deadline?seconds:'出牌中'}</span>}<span>{p.name}{isTakenOver&&<em className="ba-tag-bot">托管</em>}{!isTakenOver&&isOffline&&<em className="ba-tag-off">离线</em>}</span>{snap.phase==='PLAY'&&(round?.handCounts[p.seat]??99)>0&&(round?.handCounts[p.seat]??99)<=5&&<em className="ba-low">报牌</em>}<strong><img src="/assets/black-a-510k/cards/back.webp" alt=""/> {snap.phase==='EXCHANGE'?exchange?.handCounts[p.seat]:round?.handCounts[p.seat]} 张</strong><small>实抓 {round?.capturedScores[p.seat]??0}分</small>{snap.phase==='PLAY'&&round&&<div className="ba-opponent-recent"><RecentPlayBadge play={round.recentPlays?.[p.seat]}/></div>}</div>;
    })}</div>
    {afkTarget !== null && snap.players[afkTarget] && (
      <div className="ba-afk-modal" role="dialog" aria-label="挂机处理" data-testid="ba-afk-sheet" onClick={() => setAfkTarget(null)}>
        <div className="ba-afk-card" onClick={(e) => e.stopPropagation()}>
          <h3>{snap.players[afkTarget].name} 好像挂机了？</h3>
          <p className="ba-afk-tip">接替后，人机会替他把这局打完，他会被移出本局。</p>
          <div className="ba-afk-acts">
            {isHost ? (
              <button className="ba-primary" data-testid="ba-afk-takeover" disabled={afkBusy} onClick={() => void sendAfk({ type: 'TAKEOVER', seat: afkTarget })}>让人机接替他</button>
            ) : (
              <button className="ba-primary" data-testid="ba-afk-vote-btn" disabled={afkBusy} onClick={() => void sendAfk({ type: 'VOTE_KICK', seat: afkTarget })}>
                发起投票让人机接替（需要 {voteNeedFor(afkTarget)} 票）
              </button>
            )}
            <button onClick={() => setAfkTarget(null)}>取消</button>
          </div>
        </div>
      </div>
    )}
    {snap.phase==='PLAY'&&round?<>
      {exchangeLogs.length>0&&round.trickId<=2&&<div className="ba-exchange-logs">{exchangeLogs.map((log,i)=><div key={i} className="ba-exchange-log-row"><span>{snap.players[log.winner]?.name} ↔ {snap.players[log.loser]?.name}：</span>{log.drawn?<><span>抽</span>{log.drawn.map(id=><MiniCard key={'d'+id} id={id}/>)}{log.returned&&log.returned.length>0&&<><span>还</span>{log.returned.map(id=><MiniCard key={'r'+id} id={id}/>)}</>}</>:<span>抽 {log.drawnCount} 张、还 {log.returnedCount} 张</span>}</div>)}</div>}
      <div className={`ba-table ${shake?"ba-shake":""}`} key={shake||undefined} onClick={e=>{if(!(e.target as HTMLElement).closest(".ba-card"))setSelected([])}}>{fx&&fx.label&&<div key={fx.key} className={`ba-fx ba-fx-${fx.type}`} aria-hidden="true"><span>{fx.label}</span></div>}{gain&&<div key={gain.key} className="ba-gain" aria-hidden="true">{gain.text}</div>}<div className="ba-table-label">{round.lastPlay?`${snap.players[round.lastPlay.actor]?.name} · ${typeName[classify(round.lastPlay.cards)?.type??'']??'出牌'}`:'新墩 · 请领出'}<span>本墩 {round.tableScore} 分</span></div><div className={`ba-table-cards ba-from-${fx?.from??"opp"}`} key={(round.lastPlay?.cards??[]).join()}>{(round.lastPlay?.cards??[]).map((id,i)=><span key={id} className="ba-fly" style={{animationDelay:`${i*28}ms`}}><Card id={id}/></span>)}</div><div className="ba-table-foot">{canPlay?'轮到你出牌':`等待 ${snap.players[round.currentActor??0]?.name??'结算'}`}{snap.deadline?` · ${seconds}秒`:''}</div></div>
      <div className="ba-self"><div><strong>我的手牌 · {hand?.length??0} 张</strong><span>实抓 <RollingNumber value={self===null?0:round.capturedScores[self]}/> 分</span></div>{self!==null&&<div className="ba-self-recent"><span>我出：</span><RecentPlayBadge play={round.recentPlays?.[self]}/></div>}{sortButtons}</div>
      {canPlay&&<div ref={turnBannerRef} className={`ba-your-turn ${snap.deadline&&seconds<=10?'ba-clock-urgent':''} ${turnFlash?'feel-turn-flash':''}`} role="status">轮到你出牌{snap.deadline?<strong>{seconds}</strong>:null}</div>}
      <Hand cards={hand??[]} selected={selected} onToggle={toggle} descending={descending} group={group}/>
      <div className="ba-selection" onClick={()=>setSelected([])}>{selected.length?`${selected.length}张 · ${play?typeName[play.type]:'非法组合'} · ${legal?'可出':mustD3&&!selected.includes('3D')?'首手需包含♦3':'不可压当前牌'}`:'点选或横向滑动选牌'}</div>
      <div className="ba-actions"><button className="tap" disabled={!canPlay||busy||!hints.length} onClick={()=>{const next=hints[hintIndex%hints.length];setSelected(next);setHintIndex(i=>i+1)}}>提示</button><button className="tap" disabled={!canPlay||busy||!round.lastPlay} onClick={()=>void submit({kind:'PASS'})}>过牌</button><button className={`ba-primary tap ${canPlay&&legal&&!busy?'feel-can-act':''}`} disabled={!canPlay||busy||!legal} onClick={()=>void submit({kind:'PLAY',cards:selected})}>{busy?'提交中…':'出牌'}</button></div>
    </>:exchange?<>
      <div className="ba-exchange-title"><span>{exchange.batch?`${exchange.phase==='RETURN_PENDING'?'还牌':'抽牌'} · 第 ${exchange.transactionIndex+1}/${exchange.transactionCount} 家`:`跨局抽牌 · 第 ${exchange.transactionIndex+1}/${exchange.transactionCount} 笔`}</span><strong>{exchange.phase==='RETURN_PENDING'?`${snap.players[exchange.pair?.winner??0]?.name} 还给 ${snap.players[exchange.pair?.loser??0]?.name} ${exchange.pair?.count} 张`:`${snap.players[exchange.pair?.winner??0]?.name} 从 ${snap.players[exchange.pair?.loser??0]?.name} 抽 ${exchange.pair?.count} 张`}</strong>{exchange.batch&&<em className="ba-batch-note">独狼：先抽完三家，再依次还牌</em>}</div>
      {exchangeLogs.length>0&&<div className="ba-exchange-logs">{exchangeLogs.map((log,i)=><div key={i} className="ba-exchange-log-row"><span>{snap.players[log.winner]?.name} ↔ {snap.players[log.loser]?.name}：</span>{log.drawn?<><span>抽</span>{log.drawn.map(id=><MiniCard key={'d'+id} id={id}/>)}{log.returned&&log.returned.length>0&&<><span>还</span>{log.returned.map(id=><MiniCard key={'r'+id} id={id}/>)}</>}</>:<span>抽 {log.drawnCount} 张{log.returnedCount?`、还 ${log.returnedCount} 张`:''}</span>}</div>)}</div>}
      {exchange.phase==='DRAW_PENDING'?<>
        <p className="ba-note">{self===exchange.pair?.winner?`请从 ${snap.players[exchange.pair.loser]?.name} 打乱的背面手牌中点选 ${exchange.drawCount} 张抽取（超时自动随机抽取）。`:self===exchange.pair?.loser?`等待 ${snap.players[exchange.pair.winner]?.name} 从你的牌中抽取 ${exchange.drawCount} 张…`:'正在进行私密抽牌，你只能看到公开进度。'}</p>
        {self===exchange.pair?.winner&&<>
          <div className="ba-facedown-grid" aria-label="对方背面手牌">{Array.from({length:exchange.faceDownCount},(_,idx)=>{const picked=drawIndices.includes(idx);return <button key={idx} type="button" className={`ba-card ba-facedown ${picked?'ba-selected':''}`} aria-label={`背面牌 ${idx+1}`} aria-pressed={picked} onClick={()=>toggleDrawIndex(idx,exchange.drawCount??2)}><img src="/assets/black-a-510k/cards/back.webp" alt="" draggable={false}/></button>})}</div>
          <div className="ba-selection">已选背面牌 {drawIndices.length}/{exchange.drawCount??0} 张 · 剩余 {seconds} 秒</div>
          <div className="ba-actions"><button onClick={()=>setDrawIndices([])}>取消选择</button><button className="ba-primary" disabled={busy||drawIndices.length!==exchange.drawCount} onClick={()=>void submit({kind:'DRAW',indices:drawIndices})}>{busy?'抽取中…':'确认抽牌'}</button></div>
        </>}
        {self!==exchange.pair?.winner&&<div className="ba-selection">等待对方抽牌 · 剩余 {seconds} 秒</div>}
        <div className="ba-self"><strong>我的手牌 · {hand?.length??0} 张</strong>{sortButtons}</div>
        <Hand cards={hand??[]} drawnIds={self===exchange.pair?.winner?exchange.drawnIds:null} sources={drawnSources} selected={[]} descending={descending} group={group}/>
      </>:<>
        <p className="ba-note">{self===exchange.pair?.winner?exchange.batch?`请选 ${exchange.returnCount??exchange.pair?.count} 张还给 ${snap.players[exchange.pair?.loser??0]?.name}。红边是抽到的牌（角上写着从谁那里抽的），手里任何牌都可以还。`:'请从手牌中选择准确数量归还，红边为刚抽到的牌，可原样归还。':self===exchange.pair?.loser?'对方已完成抽牌，上方记录可查看被抽走的牌，等待对方归还。':'正在进行私密还牌，你只能看到公开进度。'}</p>
        <div className="ba-self"><strong>我的手牌 · {hand?.length??0} 张</strong>{sortButtons}</div>
        <Hand cards={hand??[]} drawnIds={self===exchange.pair?.winner?exchange.drawnIds:null} sources={drawnSources} selected={self===exchange.pair?.winner?selected:[]} onToggle={self===exchange.pair?.winner?toggle:undefined} descending={descending} group={group}/>
        <div className="ba-selection">已选择 {selected.length}/{exchange.returnCount??exchange.pair?.count??0} 张 · 剩余 {seconds} 秒</div>
        <div className="ba-actions"><button onClick={()=>setSelected([])}>取消选择</button><button className="ba-primary" disabled={self!==exchange.pair?.winner||busy||selected.length!==exchange.returnCount} onClick={()=>void submit({kind:'RETURN',cards:selected})}>确认归还</button></div>
      </>}
    </>:null}</>}
  {(error||localError)&&<p role="alert" className="ba-error">{localError||error}</p>}<details className="ba-guide"><summary>规则速览与房间</summary><p>♦3持有者首出；5为5分，10和K各10分。普通牌需同型同张数压牌；单黑A、杂五十K、纯五十K、炸弹、双黑A依次更大。第三人出完立即结算；同队两人都先出完也立即结算，没出完的人压不过最后一手牌时，手中分牌归对方队。末游向头游缴30分。黑A队须领先30分；独狼须得30分且不能末游。</p>{self!==null&&<button className="ba-leave" onClick={()=>void leave()}>离开房间{snap.phase==='PLAY'?'（本局座位保留并托管）':''}</button>}</details></main></TokenRoomLifecycle>;
}
export function BlackA(credentials:{code?:string;token?:string}={}){const code=credentials.code??new URLSearchParams(location.search).get('room')?.toUpperCase()??'';return code?<GameRoom code={code} token={credentials.token}/>:<RoomHome/>}
