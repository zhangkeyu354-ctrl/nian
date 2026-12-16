import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { io, type Socket } from "socket.io-client";
import { UC_BASE_THEMES, UC_SPECIAL_THEMES, UC_THEMES as themes, type UcAction, type UcRole, type UcSnapshot, type UcTheme } from "../../../../packages/undercover/src/protocol.ts";
import type { Ack } from "../../../../packages/shared/src/protocol.ts";
import { TokenRoomLifecycle, bindTokenReclaim } from "../TokenRoomLifecycle.tsx";
import { roomSyncGuard } from "../room-sync-guard.ts";
import "./undercover.css";
import "./undercover-v8.css";
import "./undercover-v11.css";

const title="谁是卧底";
const roles: Record<UcRole,string>={civilian:"平民",undercover:"卧底",white:"白板"};
const timeout="请求超时，请稍后重试。";
const validCode=(s:string)=>/^[A-Z0-9]{4,8}$/.test(s);
const seatKey=(c:string)=>"uc-seat-"+c;
function read(k:string){try{return localStorage.getItem(k)??"";}catch{return "";}}
function write(k:string,v:string){try{if(v)localStorage.setItem(k,v);else localStorage.removeItem(k);}catch{}}
const seatCookie=(code:string)=>"zl_s_"+seatKey(code).replace(/[^A-Za-z0-9]/g,"_");
function readSeat(code:string){
  const saved=read(seatKey(code));if(saved)return saved;
  try{
    const prefix=seatCookie(code)+"=";
    const cookie=document.cookie.split(";").map(value=>value.trim()).find(value=>value.startsWith(prefix));
    return cookie?decodeURIComponent(cookie.slice(prefix.length)):"";
  }catch{return "";}
}
function writeSeat(code:string,token:string){
  write(seatKey(code),token);
  try{document.cookie=`${seatCookie(code)}=${encodeURIComponent(token)}; Path=/; Max-Age=${token?86400:0}; SameSite=Lax${location.protocol==="https:"?"; Secure":""}`;}catch{}
}
function request<T extends object>(s:Socket,event:string,data:object):Promise<Ack<T>> {
  return new Promise(resolve=>s.timeout(6500).emit(event,data,(err:unknown,result?:Ack<T>)=>resolve(!err&&result?result:{ok:false,error:timeout})));
}
const newSocket=()=>io({transports:["websocket","polling"]});
const route=(code:string)=>"/?game=uc&room="+encodeURIComponent(code);
const ignoreIme=(e:KeyboardEvent)=>{if(e.key==="Enter"&&(e.nativeEvent.isComposing||e.keyCode===229))e.preventDefault();};
type TurnAction = Extract<UcAction,{match:number}>;
type ActionInput = Exclude<UcAction,TurnAction> | (TurnAction extends infer A ? A extends TurnAction ? Omit<A,"match"|"round"|"step">:never:never);
const clock=(n:number)=>Math.floor(n/60)+":"+String(n%60).padStart(2,"0");
function Mark(){return <svg className="uc-hero-mark" viewBox="0 0 44 36" fill="none" aria-hidden="true"><path d="M1 18 15 4h14l14 14-14 14H15Z" stroke="currentColor" strokeWidth="2.5"/><path d="M22 4v28" stroke="currentColor" strokeWidth="2"/><path d="M22 12a6 6 0 1 0 0 12Z" fill="currentColor"/></svg>}
function Rules(){return <details className="uc-rules"><summary>玩法与胜负</summary><ul><li>只看自己的密信。拿到词的人不会提前知道自己是平民还是卧底。白板不拿词，要从他人的描述中找线索。</li><li>按顺序各描述一次，别直接说出手里的词。投票秘密锁定，开票前只显示谁已投。首轮平票只在平票对象中复投；仍平票则无人出局。</li><li>平民需要找出卧底及白板。卧底人数追平其余存活者时，卧底获胜。白板是独立身份：出局可猜一次平民词，猜中单独获胜；卧底已全部出局且只剩白板和一位其他玩家时，白板也获胜。</li></ul></details>}
const creations=new Map<string,Promise<Ack<{code:string}>>>();
let memoryIntent="";
const directKey="uc-create-intent";
const validNonce=(nonce:string)=>/^[a-f0-9]{32}$/.test(nonce);
const launchCookie="zl_uc_launches";
type LaunchEntry={nonce:string;code:string;expiry:number};
function launchHistory():LaunchEntry[]{
  try{
    const raw=document.cookie.split(";").map(v=>v.trim()).find(v=>v.startsWith(launchCookie+"="));
    const entries:unknown=raw?JSON.parse(decodeURIComponent(raw.slice(launchCookie.length+1))):[];
    return Array.isArray(entries)?entries.filter((e):e is LaunchEntry=>e&&typeof e.nonce==="string"&&validNonce(e.nonce)&&typeof e.code==="string"&&validCode(e.code)&&typeof e.expiry==="number"&&e.expiry>Date.now()):[];
  }catch{return [];}
}
function rememberLaunch(nonce:string,code:string){
  const expiry=Date.now()+43200000;
  const entries=[{nonce,code,expiry},...launchHistory().filter(e=>e.nonce!==nonce)].slice(0,8);
  try{document.cookie=`${launchCookie}=${encodeURIComponent(JSON.stringify(entries))}; Path=/; Max-Age=43200; SameSite=Lax${location.protocol==="https:"?"; Secure":""}`;}catch{}
}
function createRoom(launchNonce:string){
  const resolved=launchNonce&&launchHistory().find(e=>e.nonce===launchNonce)?.code;
  if(resolved)return Promise.resolve({ok:true,code:resolved} as const);
  if(!launchNonce){
    try{memoryIntent ||= sessionStorage.getItem(directKey)??"";}catch{}
    if(!validNonce(memoryIntent))memoryIntent=Array.from(crypto.getRandomValues(new Uint8Array(16)), byte=>byte.toString(16).padStart(2,"0")).join("");
    try{sessionStorage.setItem(directKey,memoryIntent);}catch{}
  }
  const requestId=launchNonce||memoryIntent;
  const pending=creations.get(requestId);
  if(pending)return pending;
  const s=newSocket();
  const p=request<{code:string}>(s,"uc:create",{requestId}).finally(()=>{creations.delete(requestId);s.disconnect();});
  creations.set(requestId,p);
  return p;
}
function Entry({direct=false,launchNonce=""}:{direct?:boolean;launchNonce?:string}){

  const [join,setJoin]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const lock=useRef(false);
  const create=async()=>{
    if(lock.current)return;lock.current=true;setBusy(true);setError("");
    const r=await createRoom(launchNonce);
    if(r.ok){
      if(launchNonce)rememberLaunch(launchNonce,r.code);
      else {memoryIntent="";try{sessionStorage.removeItem(directKey);}catch{}}
      if(direct)location.replace(route(r.code));else location.assign(route(r.code));
      return;
    }
    lock.current=false;setBusy(false);setError(r.error);
  };
  useEffect(()=>{if(direct)void create();},[direct]);
  return <main className="uc uc-v2 uc-v3 uc-v4 uc-v5 uc-v8 uc-v9 uc-v10 uc-v11 uc-entry"><section className="uc-stage"><article className="uc-card"><Mark/><h1 className="uc-title">{title}</h1></article><section className="uc-panel"><button className="uc-primary" data-testid="uc-create" disabled={busy} onClick={create}>{busy?"正在开房…":"创建房间"}</button><form className="uc-lane" onKeyDown={ignoreIme} onSubmit={e=>{e.preventDefault();if(validCode(join)) location.assign(route(join));else setError("请输入有效的房间号。");}}><label>已有房间号<input aria-label="房间号" value={join} onChange={e=>setJoin(e.target.value.trim().toUpperCase().slice(0,8))} autoCapitalize="characters" /></label><button>进入房间</button></form>{error&&<p role="alert" className="uc-error">{error}</p>}</section><Rules/><a href="/">回大厅</a></section></main>;
}
function useRoom(code:string,partyToken?:string){
  const [snap,setSnap]=useState<UcSnapshot|null>(null),[synced,setSynced]=useState(false),[error,setError]=useState("");
  const sref=useRef<Socket|null>(null), latest=useRef<UcSnapshot|null>(null),offset=useRef(0),syncRef=useRef<()=>Promise<void>>(async()=>{}),tokenRef=useRef("");
  useEffect(()=>{
    const s=newSocket();sref.current=s;latest.current=null;setSnap(null);setSynced(false);setError("");
    tokenRef.current=partyToken??readSeat(code);
    let active=true, generation=0;
    let joining:Promise<void>|null=null;
    const debugWindow=window as Window & {render_game_to_text?:()=>string};
    const inspect=()=>JSON.stringify(latest.current);
    debugWindow.render_game_to_text=inspect;
    const accept=(n:UcSnapshot)=>{if(!active||n.code!==code||(latest.current&&n.version<latest.current.version))return;latest.current=n;offset.current=n.serverNow-Date.now();setSnap(n);};
    const sync=()=>{
      if(!s.connected||!active)return Promise.resolve();
      if(joining)return joining;
      const epoch=++generation;
      const attempt=async()=>{
        const go=()=>request<{snapshot:UcSnapshot;replaced?:boolean}>(s,"uc:join",{code,token:tokenRef.current||undefined});
        let r=await go();
        if(active&&epoch===generation&&s.connected&&!r.ok&&r.error===timeout)r=await go();
        if(!active||epoch!==generation||!s.connected)return;
        if(!r.ok){setError(r.error);return;}
        if(r.replaced&&!partyToken){writeSeat(code,"");tokenRef.current="";}
        accept(r.snapshot);setSynced(true);setError(r.replaced?"座位已在其他设备登录。":"");
      };
      joining=attempt().finally(()=>{if(epoch===generation)joining=null;});
      return joining;
    };
    syncRef.current=sync;
    const connected=()=>{void sync();}, disconnected=()=>{generation++;joining=null;setSynced(false);};
    const repair=()=>{if(document.visibilityState==="visible")void sync();};
    s.on("connect",connected);s.on("disconnect",disconnected);s.on("uc:update",accept);
    const guard=roomSyncGuard(s,"uc",()=>code,()=>latest.current?.version,sync);
    const unbind=bindTokenReclaim(s,"uc",()=>code,fresh=>{
      if(partyToken)return;
      tokenRef.current=fresh;writeSeat(code,fresh);
      generation++;joining=null;setSynced(false);setError("");void sync();
    },setError,()=>{
      if(partyToken)return;
      tokenRef.current="";writeSeat(code,"");
      latest.current=null;setSnap(null);generation++;joining=null;setSynced(false);void sync();
    });
    window.addEventListener("online",repair);document.addEventListener("visibilitychange",repair);
    const reconcile=window.setInterval(()=>{if(s.connected&&!latest.current)void sync();},12000);
    if(s.connected)connected();
    return ()=>{active=false;generation++;guard();unbind();window.clearInterval(reconcile);s.off("connect",connected);s.off("disconnect",disconnected);s.off("uc:update",accept);s.disconnect();sref.current=null;if(debugWindow.render_game_to_text===inspect)Reflect.deleteProperty(debugWindow,"render_game_to_text");window.removeEventListener("online",repair);document.removeEventListener("visibilitychange",repair);};
  },[code,partyToken]);
  async function claim(name:string) {
    const s=sref.current;if(!s?.connected)return "等待网络恢复。";
    const r=await request<{token?:string;pending?:boolean}>(s,"uc:claim",{code,name});
    if(!r.ok)return r.error;
    if(r.pending)return "正在等待房主确认回座。";
    if(!r.token)return "未能确认座位。";
    tokenRef.current=r.token;writeSeat(code,r.token);write("zl:nickname",name);
    await syncRef.current();
    if(!latest.current?.mySeat)await syncRef.current();
    return latest.current?.mySeat?null:"未确认座位，请重试。";
  }
  async function act(action:UcAction, checking?:()=>void){
    const socket=sref.current, seat=latest.current?.mySeat;
    if(!socket?.connected||!synced)return "等待恢复原座位。";
    const r=await request(socket,"uc:act",{code,token:tokenRef.current,action});
    if(r.ok)return null;
    if(r.error!==timeout||!seat)return r.error;
    if(action.type==="REDRAW_WORD"){
      const confirmed=()=>{const v=latest.current;return v?.mySeat===seat&&v.match===action.match&&v.redrawUsed&&v.step>action.step;};
      if(confirmed())return null;
      if(socket.connected){checking?.();await syncRef.current();}
      return confirmed()?null:r.error;
    }
    if(action.type!=="VOTE")return r.error;
    // A private room snapshot, never the animation, confirms a ballot.
    const accepted=()=>{const v=latest.current;return v?.mySeat===seat&&v.code===code&&v.match===action.match&&v.round===action.round&&v.step===action.step&&v.myVote===action.target;};
    if(accepted())return null;
    const current=latest.current;
    if(!socket.connected||current?.phase!=="vote"||current.step!==action.step)return r.error;
    checking?.();
    await syncRef.current();
    return accepted()?null:"没确认这张票。选的人还在，可以再试一次。";
  }
  return {snap,synced,error,claim,act,socket:sref.current,now:()=>Date.now()+offset.current, retry:()=>syncRef.current()};
}
function tone(audio:AudioContext|null,kind:string){
  if(!audio||audio.state!=="running")return;
  const base=audio.currentTime;
  // Original close, dry desk sounds; never needed to understand an action.
  const ticket=kind==="ticket", paper=kind==="word"||ticket;
  const notes:Record<string,number[]>={word:[195],ticket:[],vote:[115,232],reveal:[93,139,186],finish:[174,233,294]};
  if(paper||kind==="vote"){
    const duration=ticket ? .032 : .065;
    const size=Math.ceil(audio.sampleRate*duration),buffer=audio.createBuffer(1,size,audio.sampleRate),data=buffer.getChannelData(0);
    for(let i=0;i<size;i++)data[i]=(Math.random()-.5)*Math.pow(1-i/size,2.5);
    const source=audio.createBufferSource(),filter=audio.createBiquadFilter(),gain=audio.createGain();
    source.buffer=buffer;filter.type="lowpass";filter.frequency.value=paper?2300:580;
    gain.gain.value=ticket?.065:.115;
    source.connect(filter);filter.connect(gain);gain.connect(audio.destination);source.start(base);
  }
  for(const [i,hz]of (notes[kind]??[]).entries()){
    const o=audio.createOscillator(),gain=audio.createGain(),t=base+i*(kind==="reveal"?.16:.067),duration=kind==="reveal"?.26:.14;
    o.type="sine";o.frequency.setValueAtTime(hz*1.09,t);o.frequency.exponentialRampToValueAtTime(hz,t+.047);
    o.connect(gain);gain.connect(audio.destination);
    gain.gain.setValueAtTime(.001,t);gain.gain.exponentialRampToValueAtTime(kind==="word"?.018:.036,t+.013);
    gain.gain.exponentialRampToValueAtTime(.001,t+duration);o.start(t);o.stop(t+duration+.01);
  }
}
function Board({code,token}:{code:string;token?:string}){
  const net=useRoom(code,token), s=net.snap;
  const [name,setName]=useState(()=>read("zl:nickname")),[mute,setMute]=useState(()=>read("uc-muted")==="yes"),[still,setStill]=useState(()=>read("uc-still")==="yes"),[action,setAction]=useState<{scope:string;pending:boolean;error:string;checking?:boolean}>(),[invite,setInvite]=useState<"hidden"|"done"|"manual">("hidden");
  const inviteButton=useRef<HTMLButtonElement>(null), link=useRef<HTMLInputElement>(null), lock=useRef<object|null>(null), last=useRef<{scope:string;pending:boolean}|null>(null), audio=useRef<AudioContext|null>(null);
  const scope=s?`${s.code}:${s.mySeat}:${s.match}:${s.round}:${s.step}:${s.phase}`:"connecting";
  const busy=action?.scope===scope&&action.pending;
  const error=action?.scope===scope?action.error:"";
  const me=s?.players.find(p=>p.id===s.mySeat);
  const blocked=busy||!net.synced;
  const [now,setNow]=useState(Date.now);
  useEffect(()=>{const t=setInterval(()=>setNow(net.now()),200);return()=>clearInterval(t);},[s?.deadline]);
  useEffect(()=>{if(invite==="manual"){link.current?.focus();link.current?.select();}},[invite]);
  useEffect(()=>{if(invite!=="done")return;let t=setTimeout(()=>setInvite("hidden"),2000);return()=>clearTimeout(t);},[invite]);
  useEffect(()=>()=>{if(audio.current)void audio.current.close();},[]);
  const phase=s?.phase;
  const seenPhase=useRef<string|undefined>(undefined);
  useEffect(()=>{
    if(!mute&&seenPhase.current&&seenPhase.current!==phase){if(phase==="reveal")tone(audio.current,"reveal");if(phase==="finished")tone(audio.current,"finish");}
    seenPhase.current=phase;
  },[phase,mute]);
  function arm(){if(mute)return;try{audio.current??=new AudioContext();if(audio.current.state==="suspended")void audio.current.resume().catch(()=>{});}catch{}}
  const run=async(fn:(checking:()=>void)=>Promise<string|null>)=>{
    if((last.current?.scope===scope&&last.current.pending)||!net.synced)return;
    const ident={};lock.current=ident;last.current={scope,pending:true};setAction({scope,pending:true,error:""});arm();
    let message:string|null=null;
    try{message=await fn(()=>{if(lock.current===ident)setAction({scope,pending:true,error:"",checking:true});});}catch{message="操作未完成，请再试一次。";}
    if(lock.current===ident){lock.current=null;last.current=null;setAction({scope,pending:false,error:message??""});}
    return message;
  };
  const act=(input:ActionInput)=>{
    if(!s)return;
    const a=("match" in input || input.type==="START"||input.type==="RESTART"||input.type==="SETTINGS"||input.type==="KICK_OFFLINE")?input:{...input,match:s.match,round:s.round,step:s.step};
    return run(checking=>net.act(a as UcAction,checking));
  };
  const closeLink=()=>{setInvite("hidden");inviteButton.current?.focus();};
  return <TokenRoomLifecycle socket={net.socket} game="uc" code={code} host={!token&&!!me?.host} party={!!token} tokenKey={seatKey(code)} buttonClass="uc-tool" actionTarget=".uc-room-tools"><main className={"uc uc-v2 uc-v3 uc-v4 uc-v5 uc-v8 uc-v9 uc-v10 uc-v11"+(token?" uc-v2-party":"")} data-motion={still?"off":undefined} onPointerDown={arm} data-testid="uc-room">
    <header className="uc-header"><div className="uc-brand"><Mark/><div><h1 className="uc-title">{title}</h1><div className="uc-id">{token?"派对房":"房间 "+code}{!s?"　／　接入中":""}</div></div></div><div className="uc-header-actions">{s?.deadline!=null&&<time className="uc-clock" aria-label="剩余时间">{clock(Math.max(0,Math.ceil((s.deadline-now)/1000)))}</time>}<button aria-pressed={mute} aria-label="静音" onClick={()=>{setMute(!mute);write("uc-muted",mute?"":"yes");}}>{mute?"音效关":"音效开"}</button><button aria-label="减少动态效果" aria-pressed={still} onClick={()=>{setStill(!still);write("uc-still",still?"":"yes");}}>{still?"简动画":"动效开"}</button><div className="uc-room-tools"/></div></header>
    {!net.synced&&<div className="uc-notice" role="status">正在连接，确认原座位后可操作。{net.error&&<button onClick={()=>void net.retry()}>重试连接</button>}</div>}
    {net.error&&<p role="alert" className="uc-error">{net.error}</p>}
    {!s?<article className="uc-card"><Mark/><p>正在连接房间…</p></article>:
    !me?<section className="uc-stage"><article className="uc-card"><Mark/><h2>加入房间</h2><p className="uc-caption">入座后，密信只发给你。</p></article>{!token&&s.phase==="lobby"?<form className="uc-panel" onKeyDown={ignoreIme} onSubmit={e=>{e.preventDefault();if(name.trim())void run(()=>net.claim(name.trim()));}}><label>昵称<input value={name} onChange={e=>setName(e.target.value)} maxLength={16} autoComplete="nickname" data-testid="uc-name" /></label><button className="uc-primary" data-testid="uc-claim" disabled={blocked||!name.trim()}>{busy?"正在入座…":"确认入座"}</button></form>:<p className="uc-notice">当前不能入座，等待开下一局。</p>}</section>:
    s.phase==="lobby"?<section className="uc-console uc-waiting-room" data-testid="uc-lobby"><section className="uc-lane"><article className="uc-card"><Mark/><h2>等待玩家入座</h2><p className="uc-caption">{s.players.length} 人入座 · {themes[s.settings.theme]}</p></article><div className="uc-panel">
    {me.host?<><label>词库主题<select value={s.settings.theme} disabled={blocked} onChange={e=>void act({type:"SETTINGS",settings:{...s.settings,theme:e.target.value as UcTheme}})}><option value="mixed">{themes.mixed}</option><optgroup label="基础词库">{Object.entries(UC_BASE_THEMES).map(([id,label])=><option key={id} value={id}>{label}</option>)}</optgroup><optgroup label="趣味主题">{Object.entries(UC_SPECIAL_THEMES).map(([id,label])=><option key={id} value={id}>{label}</option>)}</optgroup></select></label><button type="button" aria-pressed={s.settings.white} className={s.settings.white?"uc-selected":""} disabled={blocked} onClick={()=>void act({type:"SETTINGS",settings:{...s.settings,white:!s.settings.white}})}>白板反击：{s.settings.white?"开启":"关闭"}</button><button data-testid="uc-start" className="uc-primary" disabled={blocked||s.players.some(p=>!p.online)||s.players.length<(s.settings.white?5:4)} onClick={()=>void act({type:"START"})}>{busy?"处理中…":"发出密信"}</button><p className="uc-caption">{s.players.some(p=>!p.online)?"请等离线玩家回来，或从大厅移出离线席位。":s.settings.white?"白板版至少 5 人在线":"标准版至少 4 人在线"}</p></>:<p className="uc-caption">等待房主发密信。{s.settings.white?"本场含白板反击。":""}</p>}
    {!token&&<><button ref={inviteButton} aria-expanded={invite==="manual"} aria-controls={invite==="manual"?"uc-manual-invite":undefined} onClick={async()=>{try{if(!navigator.clipboard?.writeText)throw Error();await navigator.clipboard.writeText(location.href);setInvite("done");}catch{setInvite("manual");}}}>{invite==="done"?"已复制邀请链接":"复制邀请链接"}</button>{invite==="manual"&&<label id="uc-manual-invite" onKeyDown={e=>{if(e.key==="Escape")closeLink();}}>手动复制邀请链接<input ref={link} readOnly value={location.href} onFocus={e=>e.currentTarget.select()}/><button type="button" onClick={closeLink}>关闭</button></label>}</>}
    </div></section><Seats s={s} remove={!token&&me.host?id=>void act({type:"KICK_OFFLINE",target:id}):undefined} blocked={!!blocked}/></section>:
    <Round key={scope} checking={!!(busy&&action?.checking)} error={error} s={s} blocked={!!blocked} synchronized={net.synced} busy={!!busy} party={!!token} still={still} act={act} effect={kind=>{if(!mute)tone(audio.current,kind);}}/>}
    {error&&(!s||!me||s.phase==="lobby")&&<p role="alert" className="uc-error">{error}</p>}
    <Rules/>{!token&&<a href="/">回大厅</a>}
  </main></TokenRoomLifecycle>;
}
function SeatFace({i,mood}:{i:number;mood:string}){
 return <svg className="uc-v8-face" viewBox="0 0 68 54" fill="none" aria-hidden="true"><path d={mood==="out"?"m16 22 9 9m0-9-9 9m27-9 9 9m0-9-9 9":mood==="voted"?"M13 29q6-9 12 0m17 0q6-9 12 0":mood==="turn"?"M16 28v-8m35 8v-8":i%2===0?"M13 27q8-9 16 0m11 0q8-8 15 0":"M18 29v-7m31 7v-7"} stroke="currentColor" strokeWidth="3" strokeLinecap="round"/><path d={mood==="turn"?"M27 39q7-7 14 0-6 9-14 0Z":mood==="picked"?"M28 43q7-7 15 0":mood==="out"?"M28 43h15":"M27 39q8 6 16 0"} stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"/></svg>;
}
function SeatRail({s,indexes,mark,revealMask,blocked,choose}:{s:UcSnapshot;indexes:number[];mark:string|null;revealMask:string|null;blocked:boolean;choose?:(id:string)=>void}){
  return <ul className="uc-rail" aria-label={choose?"选择要投票的席位":"圆桌席位"} data-count={indexes.length}>{indexes.map(i=>{
    const p=s.players[i]!, mine=p.id===s.mySeat, on=s.turn===p.id, voted=s.voted.includes(p.id);
    const active=p.alive||p.id===revealMask, selectable=!!choose&&!mine&&s.candidates.includes(p.id);
    const role=s.phase==="finished"?s.outcome?.roles.find(r=>r.id===p.id)?.role:undefined;
    const label=role?roles[role]:!active?"出局":!p.online?"离线":on?"正在发言":voted?"已封票":s.phase==="deal"&&s.ready.includes(p.id)?"密信已读":mine?"你":"在席";
    const selected=mark===p.id;
    const mood=!active?"out":on?"turn":selected?"picked":voted?"voted":"idle";
    const piece=<><span className="uc-rail-number">{String(i+1).padStart(2,"0")}</span><SeatFace i={i} mood={mood}/><strong title={p.name}>{p.name}</strong><small>{label}</small>{selectable&&<span className="uc-seat-symbol" aria-hidden="true">{selected?"✓":"＋"}</span>}</>;
    return <li key={p.id} data-suit={i%3} data-role={role} className={"uc-seat-slot"+(on?" is-speaking":"")+(selected?" is-picked":"")+(!active?" is-out":"")+(mine?" is-mine":"")}>
      {selectable?<button type="button" className="uc-seat-piece" data-testid="uc-vote-option" aria-label={p.name} aria-pressed={selected} disabled={blocked} onClick={()=>choose?.(p.id)}>{piece}</button>:<div className="uc-seat-piece">{piece}</div>}
    </li>;
  })}</ul>;
}
function Seats({s,remove,blocked=false}:{s:UcSnapshot;remove?:(id:string)=>void;blocked?:boolean}){
  return <section className="uc-ledger" aria-label="房间席位"><p className="uc-kicker">席位　／　{String(s.players.length).padStart(2,"0")}</p><ul className="uc-seats">{s.players.map((p,i)=><li key={p.id} className={"uc-seat"+(p.id===s.turn?" uc-active":"")+(!p.alive&&s.phase!=="lobby"?" uc-out":"")}>
    <span className="uc-seat-top"><span className="uc-seat-no">{String(i+1).padStart(2,"0")}</span><strong title={p.name}>{p.name}{p.id===s.mySeat?" · 你":""}</strong></span>
    <small className="uc-seat-note">{s.phase==="vote"&&s.voted.includes(p.id)?"已锁票":s.phase==="deal"&&s.ready.includes(p.id)?"已确认":!p.online?"暂时离线":s.phase!=="lobby"&&!p.alive?"已出局":p.id===s.turn?"正在描述":p.host?"房主":"在线"}</small>
    {remove&&!p.online&&!p.host&&<button className="uc-danger" aria-label={`移出离线玩家 ${p.name}`} disabled={blocked} onClick={()=>remove(p.id)}>移出席位</button>}
  </li>)}</ul></section>;
}
function TablePiece({phase,picked,vote,settled,role}:{phase:UcSnapshot["phase"];picked:boolean;vote:boolean;settled:boolean;role?:UcRole|null}){
 if(phase==="vote")return <div className="uc-v8-drop" data-picked={picked||undefined} data-locked={vote||undefined} aria-hidden="true"><span className="uc-v8-cast"/><span className="uc-v8-slot"><Mark/></span></div>;
 if(phase==="reveal"||phase==="white-guess")return <div className={"uc-v8-identity"+(settled||phase!=="reveal"?" uc-v8-show":"")} aria-hidden="true"><span className="uc-v8-role-back"><Mark/></span><span className="uc-v8-role-front"><Mark/><b>{phase==="white-guess"?"白板":settled&&role?roles[role]:"无人出局"}</b></span></div>;
 return null;
}
function CluePile({s,names}:{s:UcSnapshot;names:(id:string|null)=>string}){
  if(!s.clues.length)return null;
  return <ol className="uc-v11-pile" aria-label="这一轮大家说的">{s.clues.map((x,i)=><li key={x.id+":"+i} data-new={i===s.clues.length-1||undefined}><b>{names(x.id)}</b><span>{x.text?"「"+x.text+"」":"这轮没说"}</span></li>)}</ol>;
}
type Act=(a:ActionInput)=>Promise<string|null|undefined>|undefined;
function Round({s,error,checking,blocked,synchronized,busy,party,still,act,effect}:{s:UcSnapshot;error:string;checking:boolean;blocked:boolean;synchronized:boolean;busy:boolean;party:boolean;still:boolean;act:Act;effect:(name:string)=>void}){
  const [open,setOpen]=useState(false),[draft,setDraft]=useState(""),[selected,setSelected]=useState<string|null>(null);
  const [settled,setSettled]=useState(false);
  const [redrawOpen,setRedrawOpen]=useState(false);
  const redrawTrigger=useRef<HTMLButtonElement>(null), redrawConfirm=useRef<HTMLButtonElement>(null);
  const closeRedraw=()=>{setRedrawOpen(false);redrawTrigger.current?.focus();};
  useEffect(()=>{if(redrawOpen)redrawConfirm.current?.focus();},[redrawOpen]);
  const ballotKey=useRef(false), ballotButton=useRef<HTMLButtonElement>(null), receipt=useRef<HTMLDivElement>(null);
  const priorVote=useRef(s.myVote);
  useEffect(()=>{
    if(s.myVote&&!priorVote.current){
      effect("vote");
      if(ballotKey.current&&(document.activeElement===document.body||document.activeElement===ballotButton.current))receipt.current?.focus({preventScroll:true});
    }
    priorVote.current=s.myVote;
  },[s.myVote]);
  const selectedLabel=s.players.find(p=>p.id===selected)?.name??"";
  const own=s.players.find(p=>p.id===s.mySeat), seated=!!own?.alive;
  const names=(id:string|null)=>s.players.find(p=>p.id===id)?.name??"";
  const result=s.outcome;
  useEffect(()=>{
    if(s.phase!=="reveal")return;
    const reduced=still||window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t=setTimeout(()=>setSettled(true),reduced?0:560);
    return()=>clearTimeout(t);
  },[s.phase,still]);
  const submit=(e:FormEvent,white:boolean)=>{
    e.preventDefault();
    if(blocked||!draft.trim())return;
    void act({type:white?"WHITE_GUESS":"CLUE",text:draft.trim()});
  };
  const indexes=s.players.map((_,i)=>i), split=Math.ceil(indexes.length/2);
  const dense=indexes.length>6;
  const choose=s.phase==="vote"&&seated&&!s.myVote?(id:string)=>{if(selected!==id)effect("ticket");setSelected(id);}:undefined;
  const mark=s.phase==="vote"?(s.myVote??selected):null;
  const current=s.players.find(p=>p.id===s.turn);
  const step=s.phase==="deal"?0:s.phase==="clue"?1:s.phase==="vote"?2:3;
  const revealMask=s.phase==="reveal"&&!settled?s.reveal?.eliminated??null:null;
  useEffect(()=>{
    if(!open)return;
    const close=()=>{if(document.hidden)setOpen(false);};
    document.addEventListener("visibilitychange",close);
    return()=>document.removeEventListener("visibilitychange",close);
  },[open]);
  return <section className="uc-round-layout" data-stage={s.phase} data-testid={"uc-"+(s.phase==="white-guess"?"white-guess-stage":s.phase)}>
    <div className="uc-v8-marker" aria-label="本轮状态"><span>第 {s.round||1} 轮</span><span>{["摸牌","轮流说","暗投","翻牌"][step]}</span><span>{s.players.filter(p=>p.alive||p.id===revealMask).length} 人在席</span></div>
    <div className="uc-round-table" data-dense={dense||undefined}>
      <div className="uc-gallery uc-v5-gallery-first"><SeatRail s={s} indexes={dense?indexes:indexes.slice(0,split)} mark={mark} revealMask={revealMask} blocked={blocked} choose={choose}/></div>
      <div className="uc-table-core"><div className="uc-lane">
      {(!open||s.phase!=="deal")&&<TablePiece phase={s.phase} picked={!!selected} vote={!!s.myVote} settled={settled} role={s.reveal?.role}/>}
      {s.mine&&s.phase!=="finished"&&<section className={"uc-card uc-secret"+(open?" uc-face":s.phase!=="deal"?" uc-card-compact":"")} aria-label="我的密信">
        {open?<><span className="uc-kicker">{s.mine.white?"你的牌是空的":"你的牌，不给别人看"}</span><strong className="uc-word" data-testid="uc-private-word">{s.mine.white?"你是白板":s.mine.word}</strong><p className="uc-caption">{s.mine.white?"听听大家怎么说。":"描述它，但别念出来。"}</p><button onClick={()=>setOpen(false)}>翻回去</button></>:<button className={s.phase==="deal"?"uc-v8-draw":"uc-v8-peek"} data-testid="uc-open-word" onClick={()=>{setOpen(true);effect("word");}}>{s.phase==="deal"&&<Mark/>}<span>{s.phase==="deal"?"翻我的牌":"瞄一眼手牌"}</span></button>}

      </section>}
      {s.phase==="deal"&&<section className="uc-panel"><h2>摸到什么了？</h2><p className="uc-caption">{s.ready.length} / {s.players.length} 人看好牌</p>{s.mySeat&&s.ready.includes(s.mySeat)?<p className="uc-receipt" role="status">已确认 · 等待其他人</p>:seated&&open&&<button className="uc-primary" disabled={blocked} data-testid="uc-ready" onClick={()=>void act({type:"READY"})}>{busy?"正在确认…":"我看好了"}</button>}</section>}
      {s.phase==="deal"&&s.redrawUsed&&<p className="uc-redraw-note" role="status">词牌已换，大家重新翻牌。</p>}
      {s.canRedraw&&<div className="uc-redraw">
        <button ref={redrawTrigger} type="button" data-testid="uc-redraw-open" aria-expanded={redrawOpen} aria-controls="uc-redraw-confirmation" disabled={blocked} onClick={()=>redrawOpen?closeRedraw():setRedrawOpen(true)}>给这桌换组词</button>
        {redrawOpen&&<div id="uc-redraw-confirmation" role="group" aria-label="确认换词" onKeyDown={e=>{if(e.key==="Escape"&&!busy){e.preventDefault();closeRedraw();}}}>
          <p>使用同主题的一组新词。所有人重新看牌，每局只能换一次。</p>
          <button ref={redrawConfirm} data-testid="uc-redraw-confirm" type="button" className="uc-primary" aria-busy={busy} disabled={blocked} onClick={()=>void act({type:"REDRAW_WORD"})}>{checking?"核对中…":busy?"正在换词…":"确认换词"}</button>
          <button type="button" disabled={busy} onClick={closeRedraw}>取消</button>
        </div>}
      </div>}
      {s.phase==="clue"&&<section className="uc-panel uc-talking">
        <div className="uc-stage-heading"><div className="uc-field-number" aria-hidden="true">{String(s.players.findIndex(p=>p.id===s.turn)+1).padStart(2,"0")}</div><div><p className="uc-kicker">{s.turn===s.mySeat?"你的回合":"正在发言"}</p><h2>{s.turn===s.mySeat?"该你说了":current?.name??"等待发言"}</h2></div></div>
        {s.turn===s.mySeat?<form className="uc-clue-desk" onSubmit={e=>submit(e,false)} onKeyDown={ignoreIme}><label><span className="uc-sr-only">给一条线索</span><input data-testid="uc-clue-input" value={draft} onChange={e=>setDraft(e.target.value)} maxLength={46} readOnly={busy&&synchronized} placeholder="说一个特征，别直接说词" autoComplete="off"/></label><button data-testid="uc-send-clue" className="uc-primary" aria-busy={busy} disabled={blocked||!draft.trim()}>{busy?"发送中…":"送出线索"}<span aria-hidden="true">↗</span></button></form>:<div className="uc-desk-listening">{s.clues.length?<p>{current?.name??"本席"} 正在想怎么说…</p>:<p>等 {current?.name??"本席"} 先开口。</p>}</div>}
        <CluePile s={s} names={names}/>
      </section>}
      {s.phase==="vote"&&<CluePile s={s} names={names}/>}
      {s.phase==="vote"&&<section className="uc-panel uc-ballot" aria-label="封票"><div className="uc-v8-ballot-title"><h2>{s.myVote?"这票投了。":"谁有点不对劲？"}</h2><small>{s.voted.length} / {s.players.filter(p=>p.alive).length} 人已投</small></div>
        {s.myVote?<div className="uc-v4-receipt" role="status" tabIndex={-1} ref={receipt}><span aria-hidden="true">✓</span><div><strong>已锁票给 {names(s.myVote)}</strong><small>已签收。只对你可见。</small></div></div>:seated&&s.candidates.some(id=>id!==s.mySeat)?
        <div className="uc-vote-submit" data-vote-state={checking?"checking":busy?"pending":error?"error":selected?"selected":"empty"}>
          <small role={error?"alert":"status"}>{checking?"正在核对你的票…":busy?"正在送出。":error?error:selected?"已选人，按下才投出。":"轻点一张玩家牌。"}</small>
          <button ref={ballotButton} data-testid="uc-lock-vote" className="uc-primary" aria-busy={busy} disabled={blocked||!selected} onClick={e=>{ballotKey.current=e.detail===0;if(selected)void act({type:"VOTE",target:selected});}}>{checking?"核对中…":busy?"封票中…":error?"重试封票":selected?`投给 ${selectedLabel}`:"封票"}</button>
        </div>
        :<p className="uc-caption">{seated?"没有可投对象，等其他人封票。":"你已离席，可以继续旁观揭晓。"}</p>}
      </section>}
      {s.phase==="reveal"&&s.reveal&&<section className={"uc-panel uc-reveal"+(settled?" uc-revealed":" uc-sealed")} aria-live="polite"><p className="uc-kicker">第 {s.round} 轮　／　开票</p>{!settled?<div className="uc-sealed-fold"><h2>正在开票</h2></div>:<>{s.reveal.eliminated?<><h2>{names(s.reveal.eliminated)} 出局</h2><span className="uc-role-seal" data-role={s.reveal.role??undefined}>{s.reveal.role?roles[s.reveal.role]:"身份未明"}</span></>:<h2>本次无人出局</h2>}<div className="uc-actions" aria-label="票数">{s.reveal.counts.filter(x=>x.votes>0).map(x=><span key={x.id} className="uc-seat">{names(x.id)} · {x.votes} 票</span>)}</div><p className="uc-caption">{s.reveal.role==="white"?"白板接着猜词。":"全桌马上进入下一步。"}</p></>}</section>}
      {s.phase==="white-guess"&&<section className="uc-panel uc-reveal uc-counter"><span className="uc-counter-mark" aria-hidden="true">?</span><h2>白板反击</h2>{s.whiteGuesser===s.mySeat?<form className="uc-lane" onSubmit={e=>submit(e,true)} onKeyDown={ignoreIme}><label>猜一个平民词<input data-testid="uc-white-input" maxLength={20} value={draft} readOnly={busy&&synchronized} onChange={e=>setDraft(e.target.value)} autoComplete="off"/></label><button data-testid="uc-white-guess" className="uc-primary" aria-busy={busy} disabled={blocked||!draft.trim()}>{busy?"确认中…":"锁定最后一猜"}</button></form>:<p className="uc-caption">等待 {names(s.whiteGuesser)} 猜平民词。只有白板本人能提交。</p>}</section>}
      {s.phase==="finished"&&result&&<section className="uc-panel uc-result"><Mark/><h2 className="uc-word">{roles[result.winner]}获胜</h2><div className="uc-result-grid"><section>平民词<b>{result.civilian}</b></section><section>卧底词<b>{result.undercover}</b></section></div>{result.whiteGuess&&<p className="uc-caption">白板最后猜的是「{result.whiteGuess}」</p>}<p className="uc-caption uc-v11-roles-hint">每个人的身份已经翻在座位牌上。</p>{own?.host&&!party&&<button data-testid="uc-restart" className="uc-primary" aria-busy={busy} disabled={blocked} onClick={()=>void act({type:"RESTART"})}>{busy?"正在重开…":"再开一局"}</button>}</section>}
      {error&&!(s.phase==="vote"&&seated&&s.candidates.some(id=>id!==s.mySeat)&&!s.myVote)&&<p role="alert" className="uc-error uc-action-error">{error}</p>}
      </div></div>
      {!dense&&<div className="uc-gallery uc-v5-gallery-second"><SeatRail s={s} indexes={indexes.slice(split)} mark={mark} revealMask={revealMask} blocked={blocked} choose={choose}/></div>}
    </div>
    {(s.pastClues?.length??0)>0&&<details className="uc-ledger uc-transcript uc-past-clues" data-testid="uc-past-clues" aria-label="往轮描述"><summary className="uc-kicker">前几轮都说了什么？ <span>{s.pastClues.length} 轮</span></summary><div className="uc-transcript-list">{s.pastClues.map(r=><section key={r.round} className="uc-past-round"><h3 className="uc-kicker">第 {r.round} 轮</h3>{r.clues.map((x,i)=><div className="uc-ledger-entry" key={x.id+":"+i}><span className="uc-seat-no">{String(i+1).padStart(2,"0")}</span><div><strong>{names(x.id)}</strong><p>{x.text||"本次略过"}</p></div></div>)}</section>)}</div></details>}
    {s.clues.length>0&&s.phase!=="clue"&&s.phase!=="vote"&&<details className="uc-ledger uc-transcript" aria-label="本轮线索"><summary className="uc-kicker">刚才他们说了什么？ <span>{s.clues.length} 条</span></summary><div className="uc-transcript-list">{s.clues.map((x,i)=><div className="uc-ledger-entry" key={x.id}><span className="uc-seat-no">{String(i+1).padStart(2,"0")}</span><div><strong>{names(x.id)}</strong><p>{x.text||"本次略过"}</p></div></div>)}</div></details>}
  </section>;
}
export function Undercover({code,token}:{code?:string;token?:string}={}){
  const params=new URLSearchParams(location.search);
  const c=(code??params.get("room")??"").toUpperCase();
  const direct=params.get("new")==="1",nonce=params.get("t")??"";
  return validCode(c)?<Board key={c} code={c} token={token}/>:<Entry direct={direct} launchNonce={direct&&validNonce(nonce)?nonce:""}/>;
}
