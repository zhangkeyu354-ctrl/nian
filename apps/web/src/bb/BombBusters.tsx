import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import "./bb.css";
import { BOXES, fits, GEARS, mission, MISSIONS, ROLES, type GearId, type View } from "../../../../packages/bomb-busters/src/engine.ts";
import type { BbAction, BbSettings, BbSnapshot, Pace } from "../../../../packages/bomb-busters/src/protocol.ts";
import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { getNickname, NICKNAME_MAX, setNickname } from "../nickname.ts";
import { SavedGames, SaveNote } from "../SavedGames.tsx";
import { rejectFeedback } from "../feel/index.ts";
import { Hat, Pic, pic, rolePic, seatStyle, short } from "./art.tsx";
import { Final } from "./Final.tsx";
import { createRoom, seatKey, useBbRoom, type BbNet } from "./net.ts";
import { Confirm, Sheet, useSeconds } from "./parts.tsx";
import { Rules } from "./Rules.tsx";
import { cue, isMuted, primeAudio, setMuted } from "./sfx.ts";
import { useStaged } from "./stage.ts";
import { Brief, Table } from "./Table.tsx";
import { people, type Name } from "./words.ts";
import { EventLog } from "./EventLog.tsx";

const MIN = 2, MAX = 5;

function Shell({ code, party, tools, children, stage, root, live, sub }: { code?: string; party?: boolean; tools?: ReactNode; children: ReactNode; stage: string; root?: RefObject<HTMLElement | null>; live?: boolean; sub?: string }) {
  const [leaving, setLeaving] = useState(false), [mute, setMute] = useState(isMuted()), [rules, setRules] = useState(false), own = useRef<HTMLElement>(null), ref = root ?? own;
  // 微信内置浏览器的 100dvh 会比看得见的高，用实际高度；派对房由外壳给 --app-h。
  useEffect(() => {
    if (party) return; const set = () => { const h = Math.round(window.innerHeight); if (h) ref.current?.style.setProperty("--app-h", h + "px"); };
    set(); const late = setTimeout(set, 400); addEventListener("resize", set); window.visualViewport?.addEventListener("resize", set);
    return () => { clearTimeout(late); removeEventListener("resize", set); window.visualViewport?.removeEventListener("resize", set); };
  }, [party]);
  return <main className="bb-app" onPointerDownCapture={primeAudio} ref={ref} data-party={party || undefined} data-bb-stage={stage} data-testid="bb-room" data-code={code}>
    <header className="bb-top">{!party && <a className="bb-tool" href="/" onClick={e => { if (!live || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; e.preventDefault(); setLeaving(true); }}>‹ 大厅</a>}<h1>炸弹克星{sub && <small>{sub}</small>}</h1>
      <div className="bb-tools">{tools}<button type="button" className="bb-tool" onClick={() => { cue("flip"); setRules(true); }}>规则</button><button type="button" className="bb-tool" aria-pressed={!mute} onClick={() => { setMuted(!mute); setMute(!mute); if (mute) cue("unlock"); }}>{mute ? "音效关" : "音效开"}</button></div></header>
    {leaving && <Confirm title="要回大厅吗？" text={`你会离开这桌，其他人可以继续，你的座位先由电脑代打。房号是 ${code}，记好了再走，回来还能接着玩。`} yes="离开这桌" no={() => setLeaving(false)} ok={() => location.assign("/")}/>}
    {children}<div className="bb-layer" aria-hidden="true"/>{rules && <Rules close={() => setRules(false)}/>}
  </main>;
}
/** 在入口填过昵称的人，进房后直接坐下，不用再填一次。 */
const sitLater = (code: string) => { try { if (getNickname()) sessionStorage.setItem("bb-sit", code); } catch { /* 无痕模式 */ } };
const sitNow = (code: string) => { try { if (sessionStorage.getItem("bb-sit") !== code) return false; sessionStorage.removeItem("bb-sit"); return true; } catch { return false; } };
const Poster = () => <div className="bb-poster" role="img" aria-label="桌上放着一颗缠满电线的定时炸弹"><Pic src={pic("bomb")}/></div>;

function Entry({ direct, nonce }: { direct: boolean; nonce: string }) {
  const [name, setName] = useState(getNickname() || ""), [code, setCode] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); setError(""); const r = await createRoom(nonce); setBusy(false); if (r.ok) { sitLater(r.code); location.replace("/?game=bb&room=" + r.code); } else setError(r.error); };
  useEffect(() => { if (direct) void go(); }, []);
  return <Shell stage="entry"><section className="bb-entry"><Poster/><div className="bb-form"><p>大家一起拆弹。自己的线自己看得见，队友的线要靠提示猜。两根一样的才能一起剪，剪到红线就爆炸。2 到 5 人，66 关，人不够能加电脑。</p>
    <label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" placeholder="你叫什么" onChange={e => setName(e.target.value)}/></label>
    <button type="button" className="bb-btn main" disabled={busy} onClick={() => { if (name.trim()) setNickname(name.trim()); void go(); }}>{busy ? "正在开桌…" : "开一桌"}</button>
    <form className="bb-join" onSubmit={e => { e.preventDefault(); if (name.trim()) setNickname(name.trim()); sitLater(code); location.href = "/?game=bb&room=" + code; }}><input value={code} maxLength={4} aria-label="朋友的房号" placeholder="房号" onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}/><button className="bb-btn" disabled={code.length !== 4}>进朋友的桌</button></form>
    {error && <p className="bb-error" role="alert">{error}</p>}</div></section></Shell>;
}

const PACES: Record<Pace, [string, string]> = { slow: ["慢慢来", "一步 3 分半"], normal: ["正常", "一步 2 分钟"], fast: ["快一点", "一步 80 秒"] };
/** 选关：按章节分开，这桌过了的打勾 */
function Missions({ snap, off, change, close }: { snap: BbSnapshot; off: boolean; change: (s: Partial<BbSettings>) => void; close: () => void }) {
  const n = Math.max(MIN, snap.players.length), now = snap.settings.mission, [look, setLook] = useState(now), m = mission(look), ok = fits(m, n), done = new Set(snap.cleared), at = useRef<HTMLButtonElement>(null);
  useEffect(() => { at.current?.scrollIntoView({ block: "center" }); }, []);
  return <Sheet title="选一关" close={close}><div className="bb-picker"><div className="bb-boxes">{BOXES.map((b, i) => <section key={b.name}><h3><Pic src={pic("c" + i)}/><span>{b.name}<small>{b.text}</small></span></h3><div>{MISSIONS.filter(x => x.box === i).map(x => <button type="button" key={x.id} ref={x.id === now ? at : undefined} className="bb-level" data-testid={"bb-m-" + x.id} aria-pressed={look === x.id} data-done={done.has(x.id) || undefined} data-no={!fits(x, n) || undefined} aria-label={`第 ${x.id} 关 ${x.name}${done.has(x.id) ? "，过了" : ""}${fits(x, n) ? "" : `，${people(x.id)}`}`} onClick={() => { cue("pick"); setLook(x.id); }}>{x.id}</button>)}</div></section>)}</div>
    <footer><b>第 {m.id} 关 {m.name}</b><p>{m.rules[0]}</p>{!ok && <p className="bb-warn">{people(m.id)}才能玩</p>}<button type="button" className="bb-btn main" data-testid="bb-pick" disabled={off || !ok} onClick={() => { cue("press"); change({ mission: look }); close(); }}>{look === now ? "就打这关" : "换到这关"}</button></footer></div></Sheet>;
}
function Lobby({ snap, me, host, party, net, go, busy }: { snap: BbSnapshot; me: number; host: boolean; party: boolean; net: BbNet; go: (a: BbAction) => Promise<boolean>; busy: boolean }) {
  const [name, setName] = useState(getNickname() || ""), [note, setNote] = useState(""), [out, setOut] = useState<{ id: string; name: string } | null>(null), [heir, setHeir] = useState<{ id: string; name: string } | null>(null), [pickOpen, setPick] = useState(false), n = snap.players.length, set = snap.settings, away = snap.players.find(p => !p.online), m = mission(set.mission), why = n < MIN ? `还差 ${MIN - n} 个人，能加电脑` : !fits(m, n) ? `第 ${m.id} 关${people(m.id)}` : away ? `等${short(away.name)}回来` : "", off = !host || busy;
  const change = (settings: Partial<BbSettings>) => void go({ type: "SETTINGS", settings });
  return <section className="bb-lobby"><div className="bb-form">
    {!party && <div className="bb-invite"><span>房号</span><b data-testid="bb-code">{snap.code}</b><button type="button" className="bb-btn" onClick={() => { void navigator.clipboard?.writeText(location.href).then(() => setNote("复制好了，发给朋友"), () => setNote("复制不了，把房号告诉朋友")); }}>复制邀请链接</button>{note && <small role="status">{note}</small>}</div>}
    <button type="button" className="bb-ticket" data-testid="bb-mission" aria-label="选关" onClick={() => { cue("flip"); setPick(true); }}><Pic src={pic("dossier")}/><span className="bb-ticket-in"><em>{BOXES[m.box].name}</em><strong>第 {m.id} 关</strong><b>{m.name}</b><small>{m.story}</small></span><Pic className="bb-ticket-bomb" src={pic("c" + m.box)}/><i>{host ? "换一关" : "看看有哪些关"}{snap.cleared.length > 0 && `，过了 ${snap.cleared.length} 关`}</i></button>
    {me >= 0 && net.socket && !snap.saveCode && !snap.cleared.length && <SavedGames socket={net.socket} game="bb" code={snap.code} people={snap.players.map(p => p.id + p.online).join()}/>}
    <SaveNote code={snap.saveCode}/>
    <ul className="bb-people">{snap.players.map((p, i) => <li key={p.id} data-off={!p.online || undefined} style={seatStyle(i)}><Hat i={i}/><b>{short(p.name)}</b><small>{p.bot ? "电脑" : !p.online ? "不在线" : p.host ? "房主" : "已到"}</small>
      {host && (p.bot || !party && !p.online && !p.host) && <button type="button" disabled={busy} aria-label={"移走" + short(p.name)} onClick={() => { if (p.bot) void go({ type: "REMOVE_BOT", target: p.id }); else setOut({ id: p.id, name: p.name }); }}>移走</button>}
      {host && !party && !p.bot && p.online && !p.host && <button type="button" disabled={busy} onClick={() => setHeir({ id: p.id, name: p.name })}>给房主</button>}</li>)}
      {host && n < MAX && <li className="add"><button type="button" data-testid="bb-add-bot" disabled={busy} onClick={() => { cue("pick"); void go({ type: "ADD_BOT" }); }}><i aria-hidden="true">＋</i>加电脑</button></li>}</ul>
    {out && <Confirm title={`移走${short(out.name)}？`} text="对方现在不在线。移走以后，想玩要重新进房间坐下。" yes="移走" no={() => setOut(null)} ok={() => { void go({ type: "KICK_OFFLINE", target: out.id }); setOut(null); }}/>}
    {heir && <Confirm title={`把房主给${short(heir.name)}？`} text="给了以后，选关和开局都由对方来定，你要拿回来得让对方再给你。" yes="给出去" no={() => setHeir(null)} ok={() => { void go({ type: "TRANSFER_HOST", target: heir.id }); setHeir(null); }}/>}
    {me < 0 && !party ? <form className="bb-sit" onSubmit={x => { x.preventDefault(); if (name.trim()) void net.claim(name.trim()).then(err => { if (err) rejectFeedback(err); }); }}><label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" onChange={x => setName(x.target.value)}/></label><button className="bb-btn main" disabled={!net.online || !name.trim() || n >= MAX}>{n >= MAX ? "坐满了" : "坐下"}</button></form> : <div className="bb-opts">
      <h2>每步多久</h2><div className="bb-seg" role="group" aria-label="每步多久">{(Object.keys(PACES) as Pace[]).map(k => <button type="button" key={k} aria-pressed={set.pace === k} disabled={off} onClick={() => { cue("pick"); change({ pace: k }); }}><b>{PACES[k][0]}</b><small>{PACES[k][1]}</small></button>)}</div>
      <label className="bb-starter">谁当队长<select value={set.captainId ?? ""} disabled={off} onChange={x => change({ captainId: x.target.value || null })}><option value="">轮流当</option>{snap.players.map(p => <option key={p.id} value={p.id}>{short(p.name)}</option>)}</select></label>
      {set.mission === 71 && <label className="bb-starter">在一起几年<select value={set.years ?? ""} disabled={off} onChange={x => change({ years: x.target.value ? Number(x.target.value) : null })}><option value="">不说，随机拿装备</option>{Array.from({ length: 60 }, (_, i) => <option key={i} value={i + 1}>{i + 1} 年</option>)}</select></label>}</div>}</div>
    {pickOpen && <Missions snap={snap} off={off} change={change} close={() => setPick(false)}/>}
    {(me >= 0 || party) && <footer>{host ? <button type="button" className="bb-btn main" data-testid="bb-start" disabled={busy || !!why} onClick={() => { cue("press"); void go({ type: "START" }); }}>{why || `开始第 ${m.id} 关`}</button> : <p role="status">{n < MIN ? why : "等房主开始"}</p>}</footer>}
  </section>;
}
/** 开局：先看任务单，挑随身装备，大家都准备好才开始 */
function Order({ snap, me, go, busy }: { snap: BbSnapshot; me: number; go: (a: BbAction) => Promise<boolean>; busy: boolean }) {
  const v = snap.view as View, m = mission(v.id), my = v.players[me], ready = v.ready.includes(me), sec = useSeconds(snap.wait?.seconds, snap.match + ":brief"), name: Name = i => i === me ? "你" : short(snap.players[i].name), dial = v.id === 53 ? null : v.dial;
  return <section className="bb-brief" data-testid="bb-brief"><div className="bb-job"><Pic src={pic("c" + m.box)}/></div><div className="bb-paper"><Pic className="bb-folder" src={pic("dossier")}/><div className="bb-paper-in"><header><em>{BOXES[m.box].name}{snap.tries > 1 && `，第 ${snap.tries} 次`}</em><h2><span>第 {m.id} 关</span>{m.name}</h2></header><Brief v={v} name={name}/>
    <p className="bb-facts"><span data-k="b">1–{m.blueTo ?? 12} 蓝线</span>{v.yellows > 0 && <span data-k="y">{v.yellows} 根黄线</span>}{v.markers.red.length > 0 && <span data-k="r">{v.stands.length && m.red[0]} 根红线</span>}{dial !== null && <span>错 {dial} 次就炸</span>}<span>{name(v.captain)}当队长</span></p>
    {v.gear.some(g => g.id) && <div className="bb-kit">{v.gear.map(g => g.id && <span key={g.id}><Pic src={`/assets/bb/g${g.id}.webp`}/>{GEARS[g.id as GearId].name}</span>)}</div>}</div></div>
    {my && !ready && v.roles.length > 1 && <div className="bb-roles"><h3>挑一件随身装备</h3><div>{v.roles.map(r => <button type="button" key={r} aria-pressed={my.role === r} disabled={busy} onClick={() => { cue("pick"); void go({ type: "ROLE", role: r }); }}><Pic src={rolePic(r)}/>{ROLES[r].name}</button>)}</div><p>{ROLES[my.role].text}</p></div>}
    <footer><span className="bb-ready">{v.players.map((_, i) => <span key={i} style={seatStyle(i)} data-ok={v.ready.includes(i) || undefined}><Hat i={i}/><small>{name(i)}</small></span>)}</span>{me >= 0 && <button type="button" className="bb-btn main" data-testid="bb-ready" disabled={busy || ready} onClick={() => { cue("press"); void go({ type: "READY" }); }}>{ready ? "等大家看完" : `看完了${sec < 60 && sec > 0 ? `（${sec}）` : ""}`}</button>}</footer></section>;
}

function Room({ code, token }: { code: string; token?: string }) {
  const net = useBbRoom(code, token), root = useRef<HTMLElement>(null), { snap, note, pop, focus, playing, skip } = useStaged(net.snap, root), party = !!token, [busy, setBusy] = useState(false), lock = useRef(false), [back, setBack] = useState(getNickname() || ""), [menu, setMenu] = useState(false);
  const me = snap?.players.findIndex(p => p.id === snap.mySeat) ?? -1, host = !!snap?.players[me]?.host, s = snap?.view, empty = !!snap && !s && me < 0 && !party && net.online, name = (i: number) => i === me ? "你" : short(snap?.players[i]?.name ?? "");
  useEffect(() => { const mine = getNickname(); if (empty && mine && sitNow(code)) void net.claim(mine).then(err => { if (err) rejectFeedback(err); }); }, [empty]);
  const go = async (a: BbAction) => {
    if (lock.current) return false; lock.current = true; setBusy(true);
    try { const err = await net.act(a); if (err) { cue("bad"); rejectFeedback(err); } return !err; } finally { lock.current = false; setBusy(false); }
  };
  const over = s?.step === "over" && !playing;
  return <TokenRoomLifecycle socket={net.socket} game="bb" code={code} host={!party && host} party={party} tokenKey={seatKey(code)} buttonClass="bb-btn" actionTarget="#bb-room-actions" mySeatId={snap?.mySeat ?? null} players={snap?.players} inGame={!!s}>
    <Shell code={code} party={party} root={root} stage={!s ? "lobby" : over ? "over" : s.step === "brief" ? "brief" : "play"} live={!!s && !over} sub={s && !over ? `第 ${s.id} 关` : undefined} tools={snap && (!party || s) ? <button type="button" className={"bb-tool" + (s ? " bb-record-tool" : "")} data-testid="bb-record-button" aria-label={s ? "本局记录" : "房间"} onClick={() => { cue("flip"); setMenu(true); }}>{s ? "记录" : "房间"}</button> : null}>
      {snap && !net.online && <p className="bb-offline" role="status">网络断了，正在重连<button type="button" onClick={() => void net.retry()}>重试</button></p>}
      {net.error && <p className="bb-error" role="alert">{net.error}{!snap && <a href="/?game=bb">去开新的一桌</a>}</p>}
      {!snap ? !net.error && <p className="bb-loading" role="status">正在找座位…</p> : !s ? <Lobby snap={snap} me={me} host={host} party={party} net={net} go={go} busy={busy || !net.online}/>   : s.step === "brief" ? <Order snap={snap} me={me} go={go} busy={busy || !net.online}/> : over ? <Final snap={snap} me={me} host={host} party={party} go={go} busy={busy || !net.online}/> : <Table snap={snap} me={me} go={go} busy={busy || !net.online} note={note} pop={pop} focus={focus} playing={playing} skip={skip}/>}
      {s && me < 0 && !party && <form className="bb-return" onSubmit={e => { e.preventDefault(); if (back.trim()) void net.claim(back.trim()).then(err => { if (err) rejectFeedback(err); }); }}><span>你在旁观</span><input value={back} maxLength={NICKNAME_MAX} aria-label="接回座位的昵称" onChange={e => setBack(e.target.value)}/><button className="bb-btn" disabled={!back.trim()}>接回座位</button></form>}
      {menu && snap && <Sheet title={s ? "本局拆弹记录" : "房间"} close={() => setMenu(false)}>{s && <EventLog v={net.snap?.view ?? s} players={net.snap?.players ?? snap.players} me={me}/>}
        {!party && (s ? <details className="bb-log-room"><summary>房间信息 · {code}</summary><p>{snap.players.map(p => short(p.name) + (p.host ? "（房主）" : "") + (p.online ? "" : "，离线")).join("、")}</p></details> : <p><b>房号 {code}</b><br/>{snap.players.map(p => short(p.name) + (p.host ? "（房主）" : "") + (p.online ? "" : "，离线")).join("、")}</p>)}<p className="bb-tip">断线 45 秒后由电脑代打，回来就能接着玩</p></Sheet>}
      <div id="bb-room-actions" data-open={menu && !party || !s || undefined}/>
    </Shell></TokenRoomLifecycle>;
}
export function BombBusters(props: { code?: string; token?: string } = {}) {
  const q = new URLSearchParams(location.search), code = props.code ?? q.get("room")?.toUpperCase();
  return code && /^[A-Z0-9]{4,8}$/.test(code) ? <Room code={code} token={props.token}/> : <Entry direct={q.get("new") === "1"} nonce={q.get("launch") ?? ""}/>;
}
