import { hasRoomInvitation, invitedRoomCode } from "../room-entry-intent.ts";
import {useEffect,useLayoutEffect,useMemo,useRef,useState,type ReactNode} from "react";
import { reviewLatest } from "./receipt-store.ts";
import {LOOKS,MAPS,ROLE,RULES,ROUNDS,SHORT,startingWorth,targetOf,teamCount,teamSeats} from "../../../../packages/rich-town/src/index.ts";
import {MAX_RICH_ROUNDS,type RichAction,type RichFull,type RichSettings,type RichSnapshot} from "../../../../packages/shared/src/rich-town-protocol.ts";
import type {Board} from "../../../../packages/rich-town/trial/main.ts";
import {TokenRoomLifecycle} from "../TokenRoomLifecycle.tsx";
import {getNickname,setNickname,NICKNAME_MAX} from "../nickname.ts";
import {useRichRoom,type RichFeed} from "./net.ts";
import "./rt.css";

const END:Record<RichSettings["end"],[string,string]>={round:["比总资产","打满轮数，总资产最多的赢"],goal:["抢先达标",""],knock:["破产出局","没钱付账就出局，剩最后一个赢；打满 65 轮就比总资产"]};
const yuan=(n:number)=>n.toLocaleString("en-US");
const winBy=(g:RichSettings)=>g.end==="goal"?`${g.team?"两人合计":"谁的"}总资产先到 ${yuan(targetOf(g))} 元${g.team?"就赢":"谁赢"}`:END[g.end][1];
const rounds=(g:RichSettings,n:number,len=g.len)=>len==="short"?SHORT:len==="long"?Math.round((ROUNDS[n]??ROUNDS[4])*1.5):ROUNDS[n]??ROUNDS[4];
declare const __HALL_COVER_V__:Record<string,string>;
const WIDE="/assets/hall/rt-wide.webp"+(typeof __HALL_COVER_V__!=="undefined"&&__HALL_COVER_V__["rt-wide"]?"?v="+__HALL_COVER_V__["rt-wide"]:"");
const COLOR=["#e8503a","#8a55c8","#e39a1e","#2f8fd8","#e56fa0","#3aa35c","#1fa3a0","#9a6a3c"];

function Sheet({title,close,children}:{title:string;close:()=>void;children:ReactNode}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const d=ref.current;d?.showModal();return()=>d?.close()},[]);
 return <dialog ref={ref} className="rt-sheet" aria-label={title} onCancel={close} onClick={e=>{if(e.target===e.currentTarget)close()}}>
  <article><header><h2>{title}</h2><button type="button" onClick={close}>关闭</button></header>{children}</article>
 </dialog>
}
function Rules({close}:{close:()=>void}){
 return <Sheet title="怎么玩" close={close}>
  <p><b>目标</b> 轮流掷骰子绕着小镇走，买地、盖楼、收租、炒股。打满轮数后，现金、存款、地产、股票加起来减去欠款，最多的人赢。</p>
  <p><b>买地盖楼</b> 停在没人的地上可以买。盖楼要自己走到那块地，一次盖一层；同一条街的地越多，租金越高，一次最多收 {RULES.rentCap.toLocaleString("en-US")} 元。</p>
  <p><b>道具</b> 掷骰子之前可以用道具。开局每人有 {RULES.start.length} 件，其他的用点券在百货买，点券在路上捡，玩小游戏也能挣。</p>
  <p><b>小游戏</b> 走到比赛格就开赛，名次越靠前点券越多。全员赛大家同时玩，决斗两个人比，其他人猜输赢。</p>
  <p><b>公司和股票</b> 五家公司都在地图上，股份最多的人当老板，别人停在那里要给公司付钱，赚的钱每月按股份分。</p>
  <p><b>月中月底</b> {RULES.month} 轮算一个月。月中开乐透、分红，月底发存款利息，有贷款的人没有。</p>
  <p><b>没钱了</b> 自动先卖股票，再抵押、再卖地。还不够就领救济金接着玩；选了“破产出局”才会出局。</p>
  <p><b>掉线和发呆</b> 掉线 12 秒后由电脑代走，回来就能接着自己玩。轮到你时太久没动，电脑也会替你走，点一下就能接回来。全桌都不在时牌局停住等你们。</p>
  <p className="rt-dim">神仙、怪人、每张道具的说明，进游戏后点“更多”里的“玩法说明”都能看到。</p>
 </Sheet>
}
function invite(code:string,party:boolean){
 const page=new URL(location.href),link=new URL("/",page.origin),p=page.searchParams.get("party");
 if(party&&p)link.searchParams.set("party",p);else{link.searchParams.set("game","rt");link.searchParams.set("room",code)}
 return link.href
}
function Invite({code,party}:{code:string;party:boolean}){
 const [note,setNote]=useState(""),link=invite(code,party);
 return <div className="rt-invite"><span>房号</span><b data-testid="rt-code">{code}</b>
  <button type="button" onClick={()=>{void (async()=>{try{await navigator.clipboard.writeText(link);setNote("复制好了，发给朋友")}catch{setNote("复制不了，长按下面的地址")}})()}}>复制邀请链接</button>
  {note&&<small role="status">{note}{note.startsWith("复制不了")&&<><br/><span className="rt-link">{link}</span></>}</small>}
 </div>
}
function RoundPicker({g,n,busy,set}:{g:RichSettings;n:number;busy:boolean;set:(v:Partial<RichSettings>)=>void}){
 const [draft,edit]=useState<string|null>(null);
 const count=Number(draft);
 const valid=/^[0-9]+$/.test(draft??"")&&count>=1&&count<=MAX_RICH_ROUNDS;
 const labels={short:"短局",normal:"标准",long:"长局"};
 return <>
  <div className="rt-pick" role="group" aria-label="多长"><span>多长</span><div>
   {(["short","normal","long"] as const).map(len=><button key={len} type="button" disabled={busy}
    aria-pressed={g.rounds==null&&g.len===len} onClick={()=>set({len})}>{labels[len]} {rounds(g,n,len)} 轮</button>)}
   <button type="button" disabled={busy} aria-pressed={g.rounds!=null}
    onClick={()=>edit(String(g.rounds??rounds(g,n)))}>自定义{g.rounds!=null?` ${g.rounds} 轮`:""}</button>
  </div></div>
  {draft!==null&&<Sheet title="自定义轮数" close={()=>edit(null)}>
   <form onSubmit={e=>{e.preventDefault();if(valid&&!busy){set({rounds:count});edit(null)}}}>
    <label>轮数<input autoFocus inputMode="numeric" value={draft} onFocus={e=>e.target.select()} onChange={e=>edit(e.target.value)} aria-invalid={!valid}/></label>
    <p>{valid?`打完第 ${count} 轮后，按总资产结算。`:`请输入 1 到 ${MAX_RICH_ROUNDS} 之间的整数。`}</p>
    <button type="submit" disabled={busy||!valid}>确定</button>
   </form>
  </Sheet>}
 </>
}

function TargetPicker({g,busy,set}:{g:RichSettings;busy:boolean;set:(v:Partial<RichSettings>)=>void}){
 const [draft,edit]=useState<string|null>(null);
 const amount=Number(draft),min=startingWorth(g);
 const valid=/^[0-9]+$/.test(draft??"")&&Number.isSafeInteger(amount)&&amount>min;
 return <div className="rt-pick" role="group" aria-label="达标金额">
  <span>达标金额</span><div>
   <button type="button" disabled={busy} aria-pressed={g.target==null} onClick={()=>set({target:null})}>自动</button>
   <button type="button" disabled={busy} aria-pressed={g.target!=null} onClick={()=>edit(String(targetOf(g)))}>自定义</button>
  </div>
  {draft!==null&&<Sheet title={g.team?"全队达标金额":"个人达标金额"} close={()=>edit(null)}>
   <form onSubmit={e=>{e.preventDefault();if(valid&&!busy){set({target:amount});edit(null)}}}>
    <label>总资产（元）<input autoFocus inputMode="numeric" value={draft} onFocus={e=>e.target.select()} onChange={e=>edit(e.target.value)} aria-invalid={!valid}/></label>
    <p>请输入大于 {yuan(min)} 元的整数。分队时按两人合计计算。</p>
    <button type="submit" disabled={busy||!valid}>确定</button>
   </form>
  </Sheet>}
 </div>
}

function Pick<T extends string|number|boolean>({label,value,options,disabled,change}:{label:string;value:T;options:[T,string][];disabled:boolean;change:(v:T)=>void}){
 return <div className="rt-pick" role="group" aria-label={label}><span>{label}</span><div>{options.map(([v,t])=><button key={String(v)} type="button" aria-pressed={v===value} disabled={disabled&&v!==value} onClick={()=>{if(!disabled&&v!==value)change(v)}}>{t}</button>)}</div></div>
}

/** Fallback for handheld browsers that cannot turn the game surface. */
function LandscapePrompt({party,openRoom}:{party:boolean;openRoom:()=>void}){
 return <div className="rt-rotate" data-testid="rt-landscape-prompt" role="region" aria-label="横屏游玩提示">
  <div className="rt-rotate-card">
   <svg className="rt-rotate-art" viewBox="0 0 250 145" aria-hidden="true" fill="none" stroke="#26222c" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round">
    <g transform="rotate(-9 54 75)">
     <rect x="23" y="17" width="62" height="113" rx="11" fill="#fffcf3"/>
     <rect x="30" y="29" width="48" height="80" rx="4" fill="#bade9d"/>
     <path d="M37 92v-8l9-7 8 7v8m2 0V69l8-8 9 8v23" strokeWidth="2.6" fill="#ffca40"/>
     <path d="M45 22h17m-15 98h13" strokeWidth="3"/>
    </g>
    <path d="M96 47c13-18 30-24 49-18" stroke="#e8503a" strokeWidth="6"/>
    <path d="m136 17 13 15-18 7" stroke="#e8503a" strokeWidth="6"/>
    <g transform="rotate(5 181 86)">
     <rect x="113" y="51" width="123" height="72" rx="12" fill="#fffcf3"/>
     <rect x="129" y="58" width="99" height="58" rx="5" fill="#bade9d"/>
     <path d="M136 98c13 0 18-26 31-26s17 22 34 22 16-13 23-18" stroke="#fffcf3" strokeWidth="12"/>
     <path d="M135 100c14-1 19-26 32-26s17 22 34 22 16-13 23-18" strokeWidth="2.5" strokeDasharray="2 5"/>
     <path d="M151 77v-7l8-7 8 7v8m25 16v-12l9-8 8 8v12" strokeWidth="2.6" fill="#ffca40"/>
     <path d="M121 78v17" strokeWidth="3"/>
    </g>
   </svg>
   <h2>请横屏游玩</h2>
   <p>把手机横过来，就能看到完整的小镇棋盘和操作区。</p>
   {party?<p className="rt-rotate-note">上方的「房间」按钮仍可使用</p>:<div className="rt-rotate-actions"><button type="button" onClick={openRoom}>房间选项</button><a className="rt-btn" href="/">回大厅</a></div>}
  </div>
 </div>
}

export function RichTown(credentials:{code?:string;token?:string}={}){
 const feed=useRef<RichFeed|null>(null),room=useRichRoom(credentials,feed),s=room.snapshot;
 const viewport=useRef<HTMLDivElement>(null);
 const frame=useRef<HTMLIFrameElement>(null),[board,setBoard]=useState<Board|null>(null),opened=useRef(0);
 const snap=useRef<RichSnapshot|null>(null);snap.current=s;const api=useRef(room);api.current=room;
 const [name,changeName]=useState(getNickname()||""),[code,setCode]=useState(invitedRoomCode),[rules,setRules]=useState(false),[menu,setMenu]=useState(false),[picked,setPicked]=useState<string|null>(null);
 const me=s&&s.mySeat!==null?s.players[s.mySeat]:undefined,host=!!me&&me.id===s?.hostId,n=s?.players.length??0;
 const faces=useMemo(()=>board?.faces()??[],[board]);
 const named=()=>{setNickname(name);return name};
 // 和棋盘原有的“自动横屏”一致：转的是网页里的游戏区域，不需要系统解锁旋转或进入全屏。
 // 外层先转好，iframe 直接收到横屏宽高，自己的 turn.ts 不会再转第二次。
 useLayoutEffect(()=>{
  const el=viewport.current;if(!el)return;
  const ua=navigator.userAgent, handheld=!/Windows|MacWechat|CrOS/.test(ua)&&(/Android|iPhone|iPad|iPod|Mobile|HarmonyOS/i.test(ua)||(matchMedia("(pointer:coarse)").matches&&matchMedia("(hover:none)").matches));
  const supported=typeof CSS!=="undefined"&&typeof CSS.supports==="function"&&CSS.supports("transform","rotate(90deg)");
  const measure=()=>{
   const w=el.clientWidth,h=el.clientHeight,portrait=!!s?.code&&handheld&&h>w&&w>0;
   el.toggleAttribute("data-rt-turned",portrait&&supported);
   el.toggleAttribute("data-rt-fallback",portrait&&!supported);
   if(portrait&&supported){el.style.setProperty("--rt-turn-w",h+"px");el.style.setProperty("--rt-turn-h",w+"px")}
  };
  measure();const ro=typeof ResizeObserver!=="undefined"?new ResizeObserver(measure):null;ro?.observe(el);
  addEventListener("resize",measure);return()=>{ro?.disconnect();removeEventListener("resize",measure)}
 },[s?.code]);

 // 棋盘在内嵌页里，画面搭好会说一声
 useEffect(()=>{
  const ready=()=>{const b=(frame.current?.contentWindow as unknown as {RT?:Board}|null)?.RT;if(b)setBoard(b)};
  const on=(e:MessageEvent)=>{if(e.origin===location.origin&&e.source===frame.current?.contentWindow&&e.data==="rt-ready")ready()};
  addEventListener("message",on);ready();return()=>removeEventListener("message",on)
 },[]);
 // 刘海屏的安全边距，内嵌页自己量不到
 useEffect(()=>{
  const put=()=>{const d=frame.current?.contentDocument?.documentElement;if(!d)return;const p=document.createElement("div");p.style.cssText="position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)";document.body.append(p);const c=getComputedStyle(p);
   const turned=viewport.current?.hasAttribute("data-rt-turned");d.style.setProperty("--it",turned?c.paddingRight:c.paddingTop);d.style.setProperty("--ir",turned?c.paddingBottom:c.paddingRight);d.style.setProperty("--ib",turned?c.paddingLeft:c.paddingBottom);d.style.setProperty("--il",turned?c.paddingTop:c.paddingLeft);p.remove()};
  put();addEventListener("resize",put);return()=>removeEventListener("resize",put)
 },[board,s?.code]);
 useEffect(()=>{
  if(!board)return;opened.current=0;
  feed.current={
   full(f:RichFull,now){
    if(opened.current===f.epoch){board.full(f);return}
    opened.current=f.epoch;
    board.open({report:()=>reviewLatest(now.code),play:(rev,a)=>api.current.play(rev,a),mini:v=>api.current.mini(v),ack:(rev,wake)=>api.current.ack(rev,wake),resync:()=>void api.current.sync(),menu:()=>setMenu(true),again:()=>void api.current.act({type:"REMATCH"}),canAgain:()=>{const x=snap.current;return !!x&&!x.party&&x.mySeat!==null&&x.players[x.mySeat]?.id===x.hostId}},now,f)
   },
   step(q){if(opened.current===q.epoch)board.step(q);else void api.current.sync()},table(q){if(opened.current===q.epoch)board.table(q)}
  };
  if(snap.current?.playing)void api.current.sync();
  return()=>{feed.current=null}
 },[board]);
 useEffect(()=>{if(board&&s?.playing&&opened.current===s.gameEpoch)board.room(s)},[board,s]);
 const map=s?.settings.map??0;
 useEffect(()=>{if(board&&!s?.playing){opened.current=0;board.idle(map)}},[board,s?.playing,map]);
 const set=(settings:Partial<RichSettings>)=>void room.act({type:"SET",settings});
 const target=s?.players.find(p=>p.id===picked&&!p.bot&&p.id!==me?.id),busy=room.pending||!room.online,canTeam=n>=4&&n%2===0,g=s?.settings;
 const waits=!s?"":n<2?"至少两个人，可以加电脑":s.players.some(p=>!p.connected&&!p.bot)?"等大家回来":s.players.some(p=>p.id!==s.hostId&&!p.ready)?"等其他人准备":g?.team&&!canTeam?"两人一队要 4、6 或 8 个人":"";
 return <div className="rt-viewport" ref={viewport}><div className="rt-app" data-playing={s?.playing?"":undefined} data-in-room={s?"":undefined}>
  {/* 内嵌页放在最外层：房间外壳换来换去的时候不能让棋盘重新加载 */}
  <iframe ref={frame} className="rt-board" src="/rich-town.html?v=1" title="大富翁棋盘" allow="autoplay"/>
  <TokenRoomLifecycle socket={room.socketRef.current} game="rt" code={s?.code??""} host={host&&!s?.party} party={s?.party} tokenKey={"rt-seat-"+(s?.code??"")} buttonClass="rt-btn" actionTarget="#rt-room-actions" mySeatId={me?.id??null} players={s?.players} inGame={!!s?.playing}>
  {s?.playing&&!board&&<p className="rt-loading" role="status">正在铺开地图…</p>}
  {s&&<LandscapePrompt party={s.party} openRoom={()=>setMenu(true)}/>}
  {s?.playing&&!room.online&&<p className="rt-off" role="status">连接断了，正在重新连…</p>}
  {!s?.playing&&<div className="rt-front">
   <picture className="rt-cover"><img src={WIDE} alt=""/></picture>
   <main className="rt-panel">
    <header><h1>大富翁</h1><nav><button type="button" onClick={()=>setRules(true)}>规则</button>{!s?.party&&(me?<button type="button" onClick={()=>setMenu(true)}>房间</button>:<a href="/">大厅</a>)}</nav></header>
    {room.error&&<p className="rt-error" role="alert">{room.error}<button type="button" aria-label="关闭提示" onClick={()=>room.setError("")}>×</button></p>}
    {!s?<section className="rt-home">
      <p>买地、盖楼、收租、坑朋友，路上还有三十多款小游戏。2 到 8 人，人不够可以加电脑。</p>
      {!!room.notice&&<p className="rt-dim" role="status">{room.notice}</p>}
      <label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" placeholder="你叫什么" onChange={e=>changeName(e.target.value)}/></label>
      {!hasRoomInvitation() && <button type="button" className="rt-go" disabled={busy||!name.trim()} onClick={()=>void room.create(named())}>开一桌</button>}
      <div className="rt-join"><input value={code} maxLength={4} aria-label="已有房号" placeholder="房号" onChange={e=>setCode(e.target.value.toUpperCase())}/><button type="button" disabled={busy||!name.trim()||code.length!==4} onClick={()=>void room.join(code,named())}>进朋友的桌</button></div>
     </section>:
     <section className="rt-lobby" data-testid="rt-lobby">
      <Invite code={s.code} party={s.party}/>
      <ul className="rt-seats" aria-label={`已到 ${n} 人，最多 8 人`}>{s.players.map((p,i)=><li key={p.id} style={{"--c":COLOR[i]} as React.CSSProperties} data-off={p.connected||p.bot?undefined:""}>
        <b>{p.name}</b><small>{p.bot?"电脑":p.id===s.hostId?"房主":!p.connected?"不在线":p.ready?"准备好了":"还没准备"}</small>
        {host&&p.bot&&<button type="button" aria-label={"移走"+p.name} disabled={busy} onClick={()=>void room.act({type:"REMOVE_BOT",target:p.id})}>×</button>}
       </li>)}{host&&n<8&&<li className="rt-add"><button type="button" data-testid="rt-add-bot" disabled={busy} onClick={()=>void room.act({type:"ADD_BOT"})}>＋ 加电脑</button></li>}</ul>
      {g&&me&&<Looks s={s} me={me.id} busy={busy} faces={faces} act={room.act}/>}
      {g?.team&&(n<3?<p className="rt-dim">再来几个人就能选队，两人一队要 4、6 或 8 个人</p>:<Teams s={s} me={me?.id} host={host} busy={busy} act={room.act}/>)}
      {g&&!host&&<div className="rt-sum"><b>这一局</b>{[MAPS[g.map]?.name,END[g.end][0]+"，"+winBy(g),`每人 ${yuan(g.cash??RULES.cash)} 元开局`,...(g.end==="round"?[`打 ${g.rounds??rounds(g,n)} 轮`]:[]),g.team?"两人一队":"各打各的",...(g.roles?["有角色技能"]:[]),...(g.garage?["随身载具商店"]:[]),...(g.exact?["神仙和宝箱要停在那格才拿到"]:[])].map(x=><span key={x}>{x}</span>)}</div>}
      {g&&host&&<div className="rt-set">
       <Pick label="地图" value={g.map} disabled={busy} options={MAPS.map(m=>[m.id,m.name])} change={v=>set({map:v})}/>
       <p className="rt-dim">{MAPS[g.map]?.text}</p>
       <Pick label="怎么算赢" value={g.end} disabled={busy} options={(Object.keys(END) as RichSettings["end"][]).map(k=>[k,END[k][0]])} change={v=>set({end:v,target:null})}/>
       <p className="rt-dim">{winBy(g)}</p>
       {g.end==="goal"&&<TargetPicker g={g} busy={busy} set={set}/>}
       {g.end==="round"&&<RoundPicker g={g} n={n} set={set} busy={busy}/>}
       <Pick label="初始资金" value={g.cash??RULES.cash} disabled={busy} options={RULES.cashes.map(v=>[v,v%10000?v<10000?v/1000+"千":v/10000+"万":v/10000+"万"])} change={v=>set({cash:v})}/>
       <Pick label="两人一队" value={g.team} disabled={busy} options={[[false,"不分队"],[true,"分队"]]} change={v=>set({team:v})}/>
       <Pick label="角色技能" value={g.roles} disabled={busy} options={[[false,"不要"],[true,"要"]]} change={v=>set({roles:v})}/>
       <Pick label="载具商店" value={g.garage===true} disabled={busy} options={[[false,"关闭"],[true,"开启"]]} change={v=>set({garage:v})}/>
       {g.garage&&<p className="rt-dim">轮到自己时，掷骰前可用点券买车或乘车一次，每回合限购一次。</p>}
       <Pick label="神仙和宝箱" value={g.exact===true} disabled={busy} options={[[false,"路过就拿到"],[true,"停下才拿到"]]} change={v=>set({exact:v})}/>
       <p className="rt-dim">{g.exact?"神仙、随从、怪人、宝箱、礼物箱，要正好停在那一格才算，好的坏的都一样":"神仙、随从、怪人、宝箱、礼物箱，走过那一格就算"}。路上的点券和目的地一直是路过就算</p>
      </div>}
      <footer>{!me?<><label>昵称<input value={name} maxLength={NICKNAME_MAX} onChange={e=>changeName(e.target.value)}/></label><button type="button" className="rt-go" disabled={busy||s.party||!name.trim()||n>=8} onClick={()=>void room.claim(named())}>坐下</button></>
       :host?<><small role="status">{waits||"人齐了，随时可以开始"}</small><button type="button" className="rt-go" data-testid="rt-start" disabled={busy||!!waits} onClick={()=>void room.act({type:"START"})}>开始</button></>
       :<><small role="status">{me.ready?"等房主开始":"看好设置就点准备"}</small><button type="button" className={me.ready?"":"rt-go"} data-testid="rt-ready" disabled={busy} onClick={()=>void room.act({type:"READY_LOBBY"})}>{me.ready?"取消准备":"准备"}</button></>}
       <small className="rt-turn">开始后画面是横着的，手机横过来玩</small>
      </footer>
     </section>}
   </main>
  </div>}
  {s?.playing&&!me&&!s.party&&<form className="rt-back" onSubmit={e=>{e.preventDefault();void room.claim(named())}}><input value={name} maxLength={NICKNAME_MAX} aria-label="接回座位的昵称" onChange={e=>changeName(e.target.value)}/><button disabled={busy||!name.trim()}>接回座位</button><a href="/">大厅</a></form>}
  {menu&&s&&<Sheet title="房间" close={()=>{setMenu(false);setPicked(null)}}>
   <Invite code={s.code} party={s.party}/>
   {room.error&&<p className="rt-error" role="alert">{room.error}</p>}
   <ul className="rt-seats">{s.players.map((p,i)=><li key={p.id} style={{"--c":COLOR[i]} as React.CSSProperties} data-off={p.connected||p.bot?undefined:""}><b>{p.name}</b><small>{p.bot?"电脑":!p.connected?"不在线":p.away?"电脑代走":p.id===s.hostId?"房主":"在线"}</small></li>)}</ul>
   {host&&!s.party&&s.players.some(p=>!p.bot&&p.id!==me?.id)&&<div className="rt-admin"><span>管理</span>{s.players.filter(p=>!p.bot&&p.id!==me?.id).map(p=><button key={p.id} type="button" aria-pressed={p.id===picked} onClick={()=>setPicked(p.id===picked?null:p.id)}>{p.name}</button>)}
    {target&&<div><button type="button" disabled={busy||!target.connected} onClick={()=>{void room.act({type:"TRANSFER",target:target.id}).then(ok=>{if(ok)setPicked(null)})}}>把房主给{target.name}</button>
     <button type="button" className="rt-red" disabled={busy||s.playing&&!s.over} onClick={()=>{if(confirm(`移出「${target.name}」？`))void room.act({type:"REMOVE",target:target.id}).then(ok=>{if(ok)setPicked(null)})}}>移出{target.name}</button>{s.playing&&!s.over&&<small>这一局打完才能移出玩家</small>}</div>}
   </div>}
   <div className="rt-row"><button type="button" onClick={()=>{setMenu(false);setRules(true)}}>规则</button>
    {!s.party&&<a className="rt-btn" href="/">回大厅，座位留着</a>}
    {me&&!s.playing&&!s.party&&<button type="button" className="rt-red" disabled={busy} onClick={()=>{if(confirm("让出座位离开这桌？"))void room.act({type:"LEAVE"}).then(ok=>{if(ok)setMenu(false)})}}>让出座位</button>}
    {host&&s.over&&!s.party&&<button type="button" className="rt-go" disabled={busy} onClick={()=>void room.act({type:"REMATCH"}).then(ok=>{if(ok)setMenu(false)})}>再来一局</button>}
   </div>
   <div id="rt-room-actions"/>
  </Sheet>}
  {rules&&<Rules close={()=>setRules(false)}/>}
  </TokenRoomLifecycle>
 </div></div>
}
/** 候场选人物：一人一个，没选的开局随机。 */
function Looks({s,me,busy,faces,act}:{s:RichSnapshot;me:string;busy:boolean;faces:string[];act:(a:RichAction)=>unknown}){
 return <section className="rt-looks" aria-label="选人物">
  <p className="rt-dim">选个人物，再点一次取消，没选的开局随机。{s.settings.roles?"每人的技能不一样":"房主打开“角色技能”，技能才有用"}</p>
  <div>{LOOKS.map((l,i)=>{const at=s.players.findIndex(p=>p.look===i),mine=at>=0&&s.players[at]!.id===me;
   return <button key={i} type="button" data-testid={"rt-look-"+i} aria-pressed={mine} disabled={busy||at>=0&&!mine} onClick={()=>void act({type:"LOOK",look:mine?null:i})}>
    {faces[i]?<img src={faces[i]} alt=""/>:<i/>}<b>{l.name}</b>{at>=0&&<em style={{background:COLOR[at]}}>{mine?"你":s.players[at]!.name}</em>}<small data-off={s.settings.roles?undefined:""}>{ROLE[l.role].name}：{ROLE[l.role].text}</small>
   </button>})}</div>
 </section>
}
/** 候场选队伍：每队两个位子，没选的先按自动补位的样子摆出来。 */
function Teams({s,me,host,busy,act}:{s:RichSnapshot;me?:string;host:boolean;busy:boolean;act:(a:RichAction)=>unknown}){
 const h=teamCount(s.players.length),at=teamSeats(s.players.map(p=>p.team)),took=(t:number,but?:string,human=false)=>s.players.filter(p=>p.id!==but&&p.team===t&&!(human&&p.bot)).length;
 const move=(id:string,t:number)=>{for(let d=1;d<h;d++){const to=(t+d)%h;if(took(to,id)<2){void act({type:"TEAM",team:to,target:id});return}}};
 return <section className="rt-teams" aria-label="选队伍">
  <p className="rt-dim">点一队加入，再点一次退出。没选的人自动补位{host&&s.players.some(p=>p.bot)?"。点电脑的名字给它换队":""}</p>
  <div>{Array.from({length:h},(_,t)=>{
   const l=s.players.map((p,i)=>({p,i})).filter(x=>at[x.i]===t),mine=!!me&&s.players.find(p=>p.id===me)?.team===t,full=!mine&&took(t,me,true)>1;
   return <div key={t} className="rt-team" data-mine={mine||undefined}>
    <button type="button" className="rt-in" data-testid={"rt-team-"+t} aria-pressed={mine} disabled={busy||!me||full} onClick={()=>void act({type:"TEAM",team:mine?null:t})}><b>{"甲乙丙丁"[t]}队</b><small>{!me?"":mine?"退出":full?"满了":"加入"}</small></button>
    {[0,1].map(k=>{const x=l[k];if(!x)return <span key={k} className="rt-mate" data-empty="">空位</span>;const body=<><i style={{background:COLOR[x.i]}}/><span>{x.p.name}</span>{x.p.team!==t&&<small>自动</small>}</>;
     return x.p.bot&&host?<button key={k} type="button" className="rt-mate" aria-label={`给${x.p.name}换队`} disabled={busy} onClick={()=>move(x.p.id,t)}>{body}</button>:<span key={k} className="rt-mate">{body}</span>})}
   </div>})}</div>
 </section>
}
