import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import "./wl.css";
import { MAX, MIN } from "../../../../packages/woodland/src/engine.ts";
import type { Rare, WlAction, WlSettings, WlSnapshot, Pace } from "../../../../packages/woodland/src/protocol.ts";
import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { getNickname, NICKNAME_MAX, setNickname } from "../nickname.ts";
import { rejectFeedback } from "../feel/index.ts";
import { Cave, pic, short } from "./art.tsx";
import { Final } from "./Final.tsx";
import { createRoom, seatKey, useWlRoom, type WlNet } from "./net.ts";
import { Confirm, Sheet } from "./parts.tsx";
import { Rules } from "./Rules.tsx";
import { cue, isMuted, primeAudio, setMuted } from "./sfx.ts";
import { tell, useStaged } from "./stage.ts";
import { Table } from "./Table.tsx";

function Shell({ code, party, tools, children, stage, root, live, sub }: { code?: string; party?: boolean; tools?: ReactNode; children: ReactNode; stage: string; root?: RefObject<HTMLElement | null>; live?: boolean; sub?: string }) {
  const [leaving, setLeaving] = useState(false), [mute, setMute] = useState(isMuted()), [rules, setRules] = useState(false), own = useRef<HTMLElement>(null), ref = root ?? own;
  // 微信内置浏览器的 100dvh 会比看得见的高，用实际高度；派对房由外壳给 --app-h。
  useEffect(() => {
    if (party) return; const set = () => { const h = Math.round(window.innerHeight); if (h) ref.current?.style.setProperty("--app-h", h + "px"); };
    set(); const late = setTimeout(set, 400); addEventListener("resize", set); window.visualViewport?.addEventListener("resize", set);
    return () => { clearTimeout(late); removeEventListener("resize", set); window.visualViewport?.removeEventListener("resize", set); };
  }, [party]);
  return <main className="wl-app" onPointerDownCapture={primeAudio} ref={ref} data-party={party || undefined} data-wl-stage={stage} data-testid="wl-room" data-code={code}>
    <header className="wl-top">{!party && <a className="wl-tool" href="/" onClick={e => { if (!live || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; e.preventDefault(); setLeaving(true); }}>‹ 大厅</a>}<h1>万木成林{sub && <small>{sub}</small>}</h1>
      <div className="wl-tools">{tools}<button type="button" className="wl-tool" onClick={() => { cue("tap"); setRules(true); }}>规则</button><button type="button" className="wl-tool" aria-pressed={!mute} onClick={() => { setMuted(!mute); setMute(!mute); if (mute) cue("bonus"); }}>{mute ? "音效关" : "音效开"}</button></div></header>
    {leaving && <Confirm title="要回大厅吗？" text={`你会离开这桌，其他人可以继续，你的座位先由电脑代打。房号是 ${code}，记好了再走，回来还能接着玩。`} yes="离开这桌" no={() => setLeaving(false)} ok={() => location.assign("/")}/>}
    {children}<div className="wl-layer" aria-hidden="true"/>{rules && <Rules close={() => setRules(false)}/>}
  </main>;
}
/** 在入口填过昵称的人，进房后直接坐下，不用再填一次。 */
const sitLater = (code: string) => { try { if (getNickname()) sessionStorage.setItem("wl-sit", code); } catch { /* 无痕模式 */ } };
const sitNow = (code: string) => { try { if (sessionStorage.getItem("wl-sit") !== code) return false; sessionStorage.removeItem("wl-sit"); return true; } catch { return false; } };
const CAST = [["beech", "0"], ["maple", "1"], ["fir", "2"], ["reddeer", "3"], ["fox", "4"], ["owl", "5"], ["hedgehog", "6"], ["flyagaric", "7"], ["peacock", "8"]];
const Poster = () => <div className="wl-poster" role="img" aria-label="鹿、狐狸、猫头鹰和刺猬住在树林里"><i/>{CAST.map(([k, n]) => <img key={k} data-n={n} src={pic(k)} alt=""/>)}<h2>万木成林</h2></div>;

function Entry({ direct, nonce }: { direct: boolean; nonce: string }) {
  const [name, setName] = useState(getNickname() || ""), [code, setCode] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); setError(""); const r = await createRoom(nonce); setBusy(false); if (r.ok) { sitLater(r.code); location.replace("/?game=wl&room=" + r.code); } else setError(r.error); };
  useEffect(() => { if (direct) void go(); }, []);
  return <Shell stage="entry"><section className="wl-entry"><Poster/><div className="wl-form"><p>种树，让鹿、狐狸、猫头鹰和蘑菇住到树的四面。手牌既是住户也是费用，搭配得越巧分越高。2 到 5 人，约一小时，人不够能加电脑。还能加高山、林缘两盒扩展。</p>
    <label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" placeholder="你叫什么" onChange={e => setName(e.target.value)}/></label>
    <button type="button" className="wl-btn main" disabled={busy} onClick={() => { if (name.trim()) setNickname(name.trim()); void go(); }}>{busy ? "正在开桌…" : "开一桌"}</button>
    <form className="wl-join" onSubmit={e => { e.preventDefault(); if (name.trim()) setNickname(name.trim()); sitLater(code); location.href = "/?game=wl&room=" + code; }}><input value={code} maxLength={4} aria-label="朋友的房号" placeholder="房号" onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}/><button className="wl-btn" disabled={code.length !== 4}>进朋友的桌</button></form>
    {error && <p className="wl-error" role="alert">{error}</p>}</div></section></Shell>;
}

const FACES = ["fox", "owl", "hare", "hedgehog", "bear"];
const PACES: Record<Pace, [string, string]> = { slow: ["慢慢来", "一回合 150 秒"], normal: ["正常", "一回合 90 秒"], fast: ["快一点", "一回合 60 秒"] };

const RARE: Record<Rare, [string, string]> = { off: ["不用", "只用普通牌"], mix: ["洗进牌堆", "15 张都混进去"], deal: ["每人发两张", "开局就在手里"] };
const EXTRA = [["alpine", "高山", "雪线上的动物", "steinbock"], ["edge", "林缘", "多了灌木", "elder"], ["caves", "特殊山洞", "每人挑一个", ""]] as const;
function Lobby({ snap, me, host, party, net, go, busy }: { snap: WlSnapshot; me: number; host: boolean; party: boolean; net: WlNet; go: (a: WlAction) => Promise<boolean>; busy: boolean }) {
  const [name, setName] = useState(getNickname() || ""), [note, setNote] = useState(""), [out, setOut] = useState<{ id: string; name: string; bot: boolean } | null>(null), [heir, setHeir] = useState<{ id: string; name: string } | null>(null), n = snap.players.length, set = snap.settings, away = snap.players.find(p => !p.online), why = n < MIN ? `还差 ${MIN - n} 个人，能加电脑` : away ? `等${short(away.name)}回来` : "", off = !host || busy;
  const change = (settings: Partial<WlSettings>) => void go({ type: "SETTINGS", settings });
  return <section className="wl-lobby"><Poster/><div className="wl-form">
    {!party && <div className="wl-invite"><span>房号</span><b data-testid="wl-code">{snap.code}</b><button type="button" className="wl-btn" onClick={() => { void navigator.clipboard?.writeText(location.href).then(() => setNote("复制好了，发给朋友"), () => setNote("复制不了，把房号告诉朋友")); }}>复制邀请链接</button>{note && <small role="status">{note}</small>}</div>}
    <ul className="wl-people">{snap.players.map((p, i) => <li key={p.id} data-off={!p.online || undefined}><img src={pic(FACES[i])} alt=""/><b>{short(p.name)}</b><small>{p.bot ? "电脑" : !p.online ? "不在线" : p.host ? "房主" : "已到"}</small>
      {host && (p.bot || !party && !p.online && !p.host) && <button type="button" disabled={busy} aria-label={"移走" + short(p.name)} onClick={() => { if (p.bot) void go({ type: "REMOVE_BOT", target: p.id }); else setOut({ id: p.id, name: p.name, bot: !!p.bot }); }}>移走</button>}
      {host && !party && !p.bot && p.online && !p.host && <button type="button" disabled={busy} onClick={() => setHeir({ id: p.id, name: p.name })}>给房主</button>}</li>)}
      {host && n < MAX && <li className="add"><button type="button" data-testid="wl-add-bot" disabled={busy} onClick={() => { cue("pick"); void go({ type: "ADD_BOT" }); }}><i aria-hidden="true">＋</i>加电脑</button></li>}</ul>
    {out && <Confirm title={`移走${short(out.name)}？`} text="这个人现在不在线。移走以后，想玩要重新进房间坐下。" yes="移走" no={() => setOut(null)} ok={() => { void go({ type: "KICK_OFFLINE", target: out.id }); setOut(null); }}/>}
    {heir && <Confirm title={`把房主给${short(heir.name)}？`} text="给了以后，节奏和开局都由对方来定，想拿回来要对方再给你。" yes="给出房主" no={() => setHeir(null)} ok={() => { void go({ type: "TRANSFER_HOST", target: heir.id }); setHeir(null); }}/>}
    {me < 0 && !party ? <form className="wl-sit" onSubmit={x => { x.preventDefault(); if (name.trim()) void net.claim(name.trim()).then(err => { if (err) rejectFeedback(err); }); }}><label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" onChange={x => setName(x.target.value)}/></label><button className="wl-btn main" disabled={!net.online || !name.trim() || n >= MAX}>{n >= MAX ? "坐满了" : "坐下"}</button></form> : <>
      <h2>扩展</h2><div className="wl-extra" role="group" aria-label="加哪些扩展">{EXTRA.map(([k, t, d, img]) => <button type="button" key={k} data-extra={k} aria-pressed={set[k]} disabled={off} onClick={() => { cue("pick"); change({ [k]: !set[k] }); }}>{k === "caves" ? <Cave/> : <img src={pic(img)} alt=""/>}<span><b>{t}</b><small>{d}</small></span><u aria-hidden="true"><svg viewBox="0 0 12 12"><path d="M2.500 6.300L5 8.800L9.500 3.600" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg></u></button>)}</div>
      <h2>珍稀牌</h2><div className="wl-seg" role="group" aria-label="珍稀牌">{(Object.keys(RARE) as Rare[]).map(k => <button type="button" key={k} data-rare={k} aria-pressed={set.rare === k} disabled={off} onClick={() => { cue("pick"); change({ rare: k }); }}><b>{RARE[k][0]}</b><small>{RARE[k][1]}</small></button>)}</div>
      <h2>节奏</h2><div className="wl-seg" role="group" aria-label="节奏">{(Object.keys(PACES) as Pace[]).map(k => <button type="button" key={k} aria-pressed={set.pace === k} disabled={off} onClick={() => { cue("pick"); change({ pace: k }); }}><b>{PACES[k][0]}</b><small>{PACES[k][1]}</small></button>)}</div>
      <label className="wl-starter">谁先行动<select value={set.starterId ?? ""} disabled={off} onChange={x => change({ starterId: x.target.value || null })}><option value="">随机</option>{snap.players.map(p => <option key={p.id} value={p.id}>{short(p.name)}</option>)}</select></label></>}</div>
    {(me >= 0 || party) && <footer>{host ? <button type="button" className="wl-btn main" data-testid="wl-start" disabled={busy || !!why} onClick={() => { cue("grow"); void go({ type: "START" }); }}>{why || "发牌，开始"}</button> : <p role="status">{n < MIN ? why : "等房主开始"}</p>}</footer>}
  </section>;
}

function Room({ code, token }: { code: string; token?: string }) {
  const net = useWlRoom(code, token), root = useRef<HTMLElement>(null), [watching, watch] = useState(-1), { snap, note, pop, playing, skip } = useStaged(net.snap, root, watching), party = !!token, [busy, setBusy] = useState(false), lock = useRef(false), [back, setBack] = useState(getNickname() || ""), [menu, setMenu] = useState(false);
  const me = snap?.players.findIndex(p => p.id === snap.mySeat) ?? -1, host = !!snap?.players[me]?.host, s = snap?.view, empty = !!snap && !s && me < 0 && !party && net.online, name = (i: number) => i === me ? "你" : short(snap?.players[i]?.name ?? "");
  useEffect(() => { const mine = getNickname(); if (empty && mine && sitNow(code)) void net.claim(mine).then(err => { if (err) rejectFeedback(err); }); }, [empty]);
  const go = async (a: WlAction) => {
    if (lock.current) return false; lock.current = true; setBusy(true);
    try { const err = await net.act(a); if (err) { cue("bad"); rejectFeedback(err); } return !err; } finally { lock.current = false; setBusy(false); }
  };
  const over = s?.step === "over" && !!s.result && !playing, log = menu && s ? (net.snap?.view ?? s).events.flatMap(e => { const t = tell(e, name); return t ? [{ n: e.n, t, big: e.t === "turn" }] : []; }).reverse() : [];
  return <TokenRoomLifecycle socket={net.socket} game="wl" code={code} host={!party && host} party={party} tokenKey={seatKey(code)} buttonClass="wl-btn" actionTarget="#wl-room-actions" mySeatId={snap?.mySeat ?? null} players={snap?.players} inGame={!!s}>
    <Shell code={code} party={party} root={root} stage={!s ? "lobby" : over ? "over" : "play"} live={!!s && !over} tools={snap && (!party || s) ? <button type="button" className="wl-tool" onClick={() => { cue("tap"); setMenu(true); }}>{party ? "记录" : s ? "房间" : "房间"}</button> : null}>
      {snap && !net.online && <p className="wl-offline" role="status">网络断了，正在重连<button type="button" onClick={() => void net.retry()}>重试</button></p>}
      {net.error && <p className="wl-error" role="alert">{net.error}{!snap && <a href="/?game=wl">去开新的一桌</a>}</p>}
      {!snap ? !net.error && <p className="wl-loading" role="status">正在找座位…</p> : !s ? <Lobby snap={snap} me={me} host={host} party={party} net={net} go={go} busy={busy || !net.online}/> : over ? <Final snap={snap} me={me} host={host} party={party} go={go} busy={busy || !net.online}/> : <Table snap={snap} me={me} go={go} busy={busy || !net.online} note={note} pop={pop} playing={playing} skip={skip} watching={watching < 0 ? Math.max(0, me) : watching} watch={watch}/>}
      {s && me < 0 && !party && <form className="wl-return" onSubmit={e => { e.preventDefault(); if (back.trim()) void net.claim(back.trim()).then(err => { if (err) rejectFeedback(err); }); }}><span>你在旁观</span><input value={back} maxLength={NICKNAME_MAX} aria-label="接回座位的昵称" onChange={e => setBack(e.target.value)}/><button className="wl-btn" disabled={!back.trim()}>接回座位</button></form>}
      {menu && snap && <Sheet title={party ? "这局的记录" : "房间"} close={() => setMenu(false)}>{!party && <p><b>房号 {code}</b><br/>{snap.players.map(p => short(p.name) + (p.host ? "（房主）" : "") + (p.online ? "" : "，离线")).join("、")}</p>}{s && <>{!party && <h3>这局的记录</h3>}<ul className="wl-log">{log.map(l => <li key={l.n} data-turn={l.big || undefined}>{l.t}</li>)}{!log.length && <li>还没有人动过</li>}</ul></>}<p className="wl-tip">断线 45 秒后由电脑代打，回来就能接着玩</p></Sheet>}
      <div id="wl-room-actions" data-open={menu && !party || !s || undefined}/>
    </Shell></TokenRoomLifecycle>;
}
export function Woodland(props: { code?: string; token?: string } = {}) {
  const q = new URLSearchParams(location.search), code = props.code ?? q.get("room")?.toUpperCase();
  return code && /^[A-Z0-9]{4,8}$/.test(code) ? <Room code={code} token={props.token}/> : <Entry direct={q.get("new") === "1"} nonce={q.get("launch") ?? ""}/>;
}
