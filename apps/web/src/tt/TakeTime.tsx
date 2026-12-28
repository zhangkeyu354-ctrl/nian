import { accountReady, accountPending, getAccount, subscribeAccount } from "../account.ts";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import "./tt.css";
import { CLOCK, MAX, MIN, TOKEN_IDS, TOKENS, tokenFits, type TokenId } from "../../../../packages/take-time/src/engine.ts";
import { chapterOf, frontier, tokenOpen, type Pace, type TtAction, type TtSettings, type TtSnapshot } from "../../../../packages/take-time/src/protocol.ts";
import { SavedGames, SaveNote } from "../SavedGames.tsx";
import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { getNickname, NICKNAME_MAX, setNickname } from "../nickname.ts";
import { rejectFeedback } from "../feel/index.ts";
import { Pic, seatHue } from "./bits.tsx";
import { adds, loadBook, saveBook } from "./book.ts";
import { Levels } from "./Levels.tsx";
import { createRoom, seatKey, useTtRoom, type TtNet } from "./net.ts";
import { Confirm, Sheet } from "./parts.tsx";
import { Rules } from "./Rules.tsx";
import { cue, isMuted, primeAudio, setMuted } from "./sfx.ts";
import { Table } from "./Table.tsx";
import { chapterName, clockRules, short } from "./words.ts";

function Shell({ code, party, tools, children, stage, root, live, sub }: { code?: string; party?: boolean; tools?: ReactNode; children: ReactNode; stage: string; root?: RefObject<HTMLElement | null>; live?: boolean; sub?: string }) {
  const [leaving, setLeaving] = useState(false), [mute, setMute] = useState(isMuted()), [rules, setRules] = useState(false), own = useRef<HTMLElement>(null), ref = root ?? own;
  // 微信内置浏览器的 100dvh 会比看得见的高，用实际高度；派对房由外壳给 --app-h。
  useEffect(() => {
    if (party) return; const set = () => { const h = Math.round(window.innerHeight); if (h) ref.current?.style.setProperty("--app-h", h + "px"); };
    set(); const late = setTimeout(set, 400); addEventListener("resize", set); window.visualViewport?.addEventListener("resize", set);
    return () => { clearTimeout(late); removeEventListener("resize", set); window.visualViewport?.removeEventListener("resize", set); };
  }, [party]);
  return <main className="tt-app" onPointerDownCapture={primeAudio} ref={ref} data-party={party || undefined} data-tt-stage={stage} data-testid="tt-room" data-code={code}>
    <header className="tt-top">{!party && <a className="tt-tool" href="/" onClick={e => { if (!live || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; e.preventDefault(); setLeaving(true); }}>‹ 大厅</a>}<h1>时序谜局{sub && <small>{sub}</small>}</h1>
      <div className="tt-tools">{tools}<button type="button" className="tt-tool" onClick={() => { cue("deal"); setRules(true); }}>规则</button><button type="button" className="tt-tool" aria-pressed={!mute} onClick={() => { setMuted(!mute); setMute(!mute); if (mute) cue("ok"); }}>{mute ? "音效关" : "音效开"}</button></div></header>
    {leaving && <Confirm title="要回大厅吗？" text={`你会离开这桌，其他人可以继续，你的牌先由电脑代放。房号是 ${code}，记好了再走，回来还能接着玩。`} yes="离开这桌" no={() => setLeaving(false)} ok={() => location.assign("/")}/>}
    {children}<div className="tt-layer" aria-hidden="true"/>{rules && <Rules close={() => setRules(false)}/>}
  </main>;
}
/** 在入口填过昵称的人，进房后直接坐下，不用再填一次。 */
const sitLater=(code:string,explicit?:string)=>{try{const name=explicit?.trim()||getNickname();if(name||accountPending()){sessionStorage.setItem("tt-sit",code);sessionStorage.setItem("tt-sit-name",name);}}catch{/* no storage */}};
const sitNow=(code:string)=>{try{if(sessionStorage.getItem("tt-sit")!==code)return "";const name=sessionStorage.getItem("tt-sit-name")||getNickname();if(!name&&accountPending())return "";sessionStorage.removeItem("tt-sit");sessionStorage.removeItem("tt-sit-name");return name;}catch{return "";}};
const Poster = () => <div className="tt-poster" role="img" aria-label="一面打开的钟"/>;

function Entry({ direct, nonce }: { direct: boolean; nonce: string }) {
  const [name, setName] = useState(getNickname() || ""), [code, setCode] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); setError(""); const r = await createRoom(nonce); setBusy(false); if (r.ok) { sitLater(r.code,name); location.replace("/?game=tt&room=" + r.code); } else setError(r.error); };
  useEffect(() => { if (direct) void go(); }, []);
  return <Shell stage="entry"><section className="tt-entry"><Poster/><div className="tt-form"><p>大家一起把牌放到钟面的六个时段，让它们从指针开始一个不比一个小。难在看了牌就不能再说话。2 到 4 人合作，44 面钟，过关进度会记着。</p>
    <label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" placeholder="你叫什么" onChange={e => setName(e.target.value)}/></label>
    <button type="button" className="tt-btn main" disabled={busy} onClick={() => { if (name.trim()) setNickname(name.trim()); void go(); }}>{busy ? "正在开桌…" : "开一桌"}</button>
    <form className="tt-join" onSubmit={e => { e.preventDefault(); if (name.trim()) setNickname(name.trim()); sitLater(code,name); location.href = "/?game=tt&room=" + code; }}><input value={code} maxLength={4} aria-label="朋友的房号" placeholder="房号" onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}/><button className="tt-btn" disabled={code.length !== 4}>进朋友的桌</button></form>
    {error && <p className="tt-error" role="alert">{error}</p>}</div></section></Shell>;
}


const Switch = ({ on, off, set, name, text, id }: { on: boolean; off: boolean; set: () => void; name: string; text: string; id?: string }) => <button type="button" role="switch" aria-checked={on} className="tt-switch" data-testid={id} disabled={off} onClick={() => { cue(on ? "drop" : "pick"); set(); }}><i aria-hidden="true"/><span><b>{name}</b><small>{text}</small></span></button>;
const PACES: Record<Pace, [string, string]> = { slow: ["慢慢来", "放一张 4 分钟"], normal: ["正常", "放一张 2 分钟"], fast: ["快一点", "放一张 1 分钟"] };

function Lobby({ snap, me, host, party, net, go, busy }: { snap: TtSnapshot; me: number; host: boolean; party: boolean; net: TtNet; go: (a: TtAction) => Promise<boolean>; busy: boolean }) {
  const [name, setName] = useState(getNickname() || ""), [note, setNote] = useState(""), [out, setOut] = useState<{ id: string; name: string } | null>(null), [heir, setHeir] = useState<{ id: string; name: string } | null>(null), [pick, setPick] = useState(false), [more, setMore] = useState(false), n = snap.players.length, set = snap.settings, away = snap.players.find(p => !p.online), why = n < MIN ? "还差一个人，能加电脑" : away ? `等${short(away.name)}回来` : "", off = !host || busy, c = CLOCK[set.clock];
  const manualClock=useRef(false);
  const change=(settings:Partial<TtSettings>)=>{if(settings.clock)manualClock.current=true;void go({type:"SETTINGS",settings});};
  // 房主第一次进来：把自己以前的进度带进来，直接停在该打的那一关
  const [cloudReady,setCloudReady]=useState(accountReady),[profile,setProfile]=useState(getAccount);
  useEffect(()=>{const update=()=>{setCloudReady(accountReady());setProfile(getAccount());};const unsub=subscribeAccount(update);update();return unsub;},[]);
  // Profile may arrive after the first room snapshot; a guest book must not mark an authenticated book as already brought.
  const brought=useRef("");useEffect(()=>{if(!cloudReady||accountPending()||!host||busy||!net.online)return;const mine=loadBook();const key=(getAccount()?.accountId??"guest")+":"+JSON.stringify(mine);if(brought.current===key)return;brought.current=key;
    void(async()=>{if(adds(mine,snap.book)&&!await go({type:"BOOK",book:mine})){brought.current="";return;}if(!manualClock.current&&set.clock==="1-1"&&!snap.match){const at=frontier(mine);if(at!=="1-1"&&!await go({type:"SETTINGS",settings:{clock:at}}))brought.current="";}})();
  },[host,busy,net.online,cloudReady,profile]);
  const opened = TOKEN_IDS.filter(t => tokenOpen(snap.book, set.free, t)), rules = clockRules(set.clock, set.tokens);
  return <section className="tt-lobby"><Poster/><div className="tt-form">
    {!party && <div className="tt-invite"><span>房号</span><b data-testid="tt-code">{snap.code}</b><button type="button" className="tt-btn" onClick={() => { void navigator.clipboard?.writeText(location.href).then(() => setNote("复制好了，发给朋友"), () => setNote("复制不了，把房号告诉朋友")); }}>复制邀请链接</button>{note && <small role="status">{note}</small>}</div>}
    <ul className="tt-people">{snap.players.map((p, i) => <li key={p.id} data-off={!p.online || undefined} style={seatHue(i)}><i className="tt-dot">{short(p.name).slice(0, 1)}</i><b>{short(p.name)}</b><small>{p.bot ? "电脑" : !p.online ? "不在线" : p.host ? "房主" : "已到"}</small>
      {host && (p.bot || !party && !p.online && !p.host) && <button type="button" disabled={busy} aria-label={"移走" + short(p.name)} onClick={() => { if (p.bot) void go({ type: "REMOVE_BOT", target: p.id }); else setOut({ id: p.id, name: p.name }); }}>移走</button>}
      {host && !party && !p.bot && p.online && !p.host && <button type="button" disabled={busy} onClick={() => setHeir({ id: p.id, name: p.name })}>给房主</button>}</li>)}
      {host && n < MAX && <li className="add"><button type="button" data-testid="tt-add-bot" disabled={busy} onClick={() => { cue("pick"); void go({ type: "ADD_BOT" }); }}><i aria-hidden="true">＋</i>加电脑</button></li>}</ul>
    {out && <Confirm title={`移走${short(out.name)}？`} text="这个人现在不在线。移走以后，想玩要重新进房间坐下。" yes="移走" no={() => setOut(null)} ok={() => { void go({ type: "KICK_OFFLINE", target: out.id }); setOut(null); }}/>}
    {heir && <Confirm title={`把房主给${short(heir.name)}？`} text="给了以后，选关和开局都由新房主来定，你要拿回来得请人再给你。" yes="给出去" no={() => setHeir(null)} ok={() => { void go({ type: "TRANSFER_HOST", target: heir.id }); setHeir(null); }}/>}
    {me < 0 && !party ? <form className="tt-sit" onSubmit={x => { x.preventDefault(); if (name.trim()) void net.claim(name.trim()).then(err => { if (err) rejectFeedback(err); }); }}><label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" onChange={x => setName(x.target.value)}/></label><button className="tt-btn main" disabled={!net.online || !name.trim() || n >= MAX}>{n >= MAX ? "坐满了" : "坐下"}</button></form> : <>
      {!snap.saveCode && !snap.match && me >= 0 && net.socket && <SavedGames socket={net.socket} game="tt" code={snap.code} people={snap.players.map(p => p.id + p.online).join()}/>}
      <h2>这一面钟</h2><button type="button" className="tt-now" data-testid="tt-pick" onClick={() => { cue("deal"); setPick(true); }}><span className="tt-thumb"><Pic n={"art-" + c.ch}/></span><span><small>{chapterName(c.ch)}　{chapterOf(c.id).name}</small><b>{c.id.replace("M", "幻")}</b><em>{rules.map(x => x.short).join("，")}</em></span><u>{host ? "换一面" : "看看"}</u></button>
      <button type="button" className="tt-more" aria-expanded={more} onClick={() => setMore(!more)}>{more ? "收起更多选项" : "更多选项：节奏、自由选关、重生标记"}</button>
      {more && <><div className="tt-seg" role="group" aria-label="节奏">{(Object.keys(PACES) as Pace[]).map(k => <button type="button" key={k} aria-pressed={set.pace === k} disabled={off} onClick={() => { cue("pick"); change({ pace: k }); }}><b>{PACES[k][0]}</b><small>{PACES[k][1]}</small></button>)}</div>
        <Switch id="tt-free" on={set.free} off={off} set={() => change({ free: !set.free })} name="自由选关" text="44 面钟和重生标记全部打开，不用一关一关来"/>
        <h2>重生标记</h2><p className="tt-tip">四十面都打过以后，加上标记重新来一遍，会更难。{opened.length ? "" : "现在还没解锁，想先试试可以打开自由选关。"}</p><div className="tt-tokens">{TOKEN_IDS.map((t: TokenId) => { const open = opened.includes(t), fits = tokenFits(t, c), on = set.tokens.includes(t); return <button type="button" key={t} data-testid={"tt-token-" + t} aria-pressed={on} disabled={off || !open || !fits} onClick={() => { cue(on ? "drop" : "pick"); change({ tokens: on ? set.tokens.filter(x => x !== t) : [...set.tokens, t] }); }}><b>{TOKENS[t].name}</b><small>{!open ? "未解锁" : !fits ? "这一面用不了" : TOKENS[t].text}</small></button>; })}</div></>}</>}</div>
    {(me >= 0 || party) && <footer>{host ? <button type="button" className="tt-btn main" data-testid="tt-start" disabled={busy || !!why} onClick={() => { cue("lock"); void go({ type: "START" }); }}>{why || "发牌，开始"}</button> : <p role="status">{n < MIN ? why : "等房主开始"}</p>}</footer>}
    {pick && <Sheet title="选一面钟" close={() => setPick(false)}><SaveNote code={snap.saveCode}/><Levels book={snap.book} free={set.free} now={set.clock} off={off} pick={id => { setPick(false); change({ clock: id }); }}/></Sheet>}
  </section>;
}

function Room({ code, token }: { code: string; token?: string }) {
  const net = useTtRoom(code, token), root = useRef<HTMLElement>(null), snap = net.snap, party = !!token, [busy, setBusy] = useState(false), lock = useRef(false), [back, setBack] = useState(getNickname() || ""), [menu, setMenu] = useState(false);
  const me = snap?.players.findIndex(p => p.id === snap.mySeat) ?? -1, host = !!snap?.players[me]?.host, s = snap?.view, empty = !!snap && !s && me < 0 && !party && net.online;
  const [roomCloudReady,setRoomCloudReady]=useState(accountReady);useEffect(()=>{const update=()=>setRoomCloudReady(accountReady());const unsub=subscribeAccount(update);update();return unsub;},[]);
  useEffect(()=>{if(!empty)return;const mine=sitNow(code);if(mine)void net.claim(mine).then(err=>{if(err)rejectFeedback(err);});},[empty,roomCloudReady]);
  // 打完一关，每个人都把进度记在自己这里
  useEffect(() => { if (snap && me >= 0 && Object.keys(snap.book.tried).length && snap.match) saveBook(snap.book); }, [me, snap?.match, s?.step]);
  const go = async (a: TtAction) => {
    if (lock.current) return false; lock.current = true; setBusy(true);
    try { const err = await net.act(a); if (err) { cue("bad"); rejectFeedback(err); } return !err; } finally { lock.current = false; setBusy(false); }
  };
  const over = s?.step === "over";
  return <TokenRoomLifecycle socket={net.socket} game="tt" code={code} host={!party && host} party={party} tokenKey={seatKey(code)} buttonClass="tt-btn" actionTarget="#tt-room-actions" mySeatId={snap?.mySeat ?? null} players={snap?.players} inGame={!!s}>
    <Shell code={code} party={party} root={root} stage={!s ? "lobby" : over ? "over" : "play"} live={!!s && !over} sub={s ? s.clock.replace("M", "幻") : undefined} tools={snap && !party ? <button type="button" className="tt-tool" onClick={() => { cue("deal"); setMenu(true); }}>房间</button> : null}>
      {snap && !net.online && <p className="tt-offline" role="status">网络断了，正在重连<button type="button" onClick={() => void net.retry()}>重试</button></p>}
      {net.error && <p className="tt-error" role="alert">{net.error}{!snap && <a href="/?game=tt">去开新的一桌</a>}</p>}
      {!snap ? !net.error && <p className="tt-loading" role="status">正在找座位…</p> : !s ? <Lobby snap={snap} me={me} host={host} party={party} net={net} go={go} busy={busy || !net.online}/> : <Table key={code} snap={snap} me={me} go={go} busy={busy || !net.online} host={host} party={party}/>}
      {s && me < 0 && !party && <form className="tt-return" onSubmit={e => { e.preventDefault(); if (back.trim()) void net.claim(back.trim()).then(err => { if (err) rejectFeedback(err); }); }}><span>你在旁观</span><input value={back} maxLength={NICKNAME_MAX} aria-label="接回座位的昵称" onChange={e => setBack(e.target.value)}/><button className="tt-btn" disabled={!back.trim()}>接回座位</button></form>}
      {menu && snap && <Sheet title="房间" close={() => setMenu(false)}><p><b>房号 {code}</b><br/>{snap.players.map(p => short(p.name) + (p.host ? "（房主）" : "") + (p.online ? "" : "，离线")).join("、")}</p><p className="tt-tip">断线 45 秒后由电脑代放，回来就能接着玩</p></Sheet>}
      <div id="tt-room-actions" data-open={menu && !party || !s || undefined}/>
    </Shell></TokenRoomLifecycle>;
}
export function TakeTime(props: { code?: string; token?: string } = {}) {
  const q = new URLSearchParams(location.search), code = props.code ?? q.get("room")?.toUpperCase();
  return code && /^[A-Z0-9]{4,8}$/.test(code) ? <Room code={code} token={props.token}/> : <Entry direct={q.get("new") === "1"} nonce={q.get("launch") ?? ""}/>;
}
