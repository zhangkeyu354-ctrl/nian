import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import "./sky.css";
import type { SkyAction } from "../../../../packages/sky-team/src/protocol.ts";
import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { getNickname, NICKNAME_MAX, setNickname } from "../nickname.ts";
import { rejectFeedback } from "../feel/index.ts";
import { A, short } from "./art.tsx";
import { Lobby } from "./Lobby.tsx";
import { createRoom, seatKey, useSkyRoom } from "./net.ts";
import { Icon, Sheet } from "./parts.tsx";
import { Rules } from "./Rules.tsx";
import { cue, isMuted, primeAudio, setMuted } from "./sfx.ts";
import { Table } from "./Table.tsx";
import { say } from "./words.ts";

function Shell({ code, party, children, stage, root }: { code?: string; party?: boolean; children: ReactNode; stage: string; root: RefObject<HTMLElement | null> }) {
  
  // 微信内置浏览器的 100dvh 会比看得见的高，用实际高度；派对房由外壳给 --app-h
  useEffect(() => { if (party) return; const set = () => { const h = Math.round(window.innerHeight); if (h) root.current?.style.setProperty("--app-h", h + "px"); }; set(); const late = setTimeout(set, 400); addEventListener("resize", set); window.visualViewport?.addEventListener("resize", set); return () => { clearTimeout(late); removeEventListener("resize", set); window.visualViewport?.removeEventListener("resize", set); }; }, [party]);
  return <main className="sky" onPointerDownCapture={primeAudio} ref={root} data-party={party || undefined} data-stage={stage} data-testid="sky-room" data-code={code}>{children}</main>;
}
/** 在入口填过昵称的人，进房后直接坐下 */
const sitLater = (code: string) => { try { if (getNickname()) sessionStorage.setItem("sky-sit", code); } catch { /* 无痕模式 */ } };
const sitNow = (code: string) => { try { if (sessionStorage.getItem("sky-sit") !== code) return false; sessionStorage.removeItem("sky-sit"); return true; } catch { return false; } };

function Entry({ direct, nonce }: { direct: boolean; nonce: string }) {
  const root = useRef<HTMLElement>(null), [name, setName] = useState(getNickname() || ""), [code, setCode] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false), [rules, setRules] = useState(false);
  const go = async () => { setBusy(true); setError(""); const r = await createRoom(nonce); setBusy(false); if (r.ok) { sitLater(r.code); location.replace("/?game=sky&room=" + r.code); } else setError(r.error); };
  useEffect(() => { if (direct) void go(); }, []);
  return <Shell stage="entry" root={root}><div className="sky-lounge" data-entry><img className="sky-hero" src={A("poster")} alt="天合小队"/><header className="sky-bar"><a className="sky-round" href="/" aria-label="回大厅"><Icon k="back"/></a><h1/><button type="button" className="sky-round" data-wide onClick={() => setRules(true)}>怎么玩</button></header><div className="sky-scroll"><h2 className="sky-logo">天合小队<small>Sky Team</small></h2>
    <div className="sky-form"><p>两个人开一架客机，一个机长，一个副机长。先商量好，掷完骰就不能说话，靠放骰子配合着降落。找不到人也能和电脑一起飞。</p><label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" placeholder="你叫什么" onChange={e => setName(e.target.value)}/></label>
      <button type="button" className="sky-go" disabled={busy} onClick={() => { if (name.trim()) setNickname(name.trim()); void go(); }}>{busy ? "正在开桌…" : "开一桌"}</button>
      <form className="sky-join" onSubmit={e => { e.preventDefault(); if (name.trim()) setNickname(name.trim()); sitLater(code); location.href = "/?game=sky&room=" + code; }}><input value={code} maxLength={4} aria-label="朋友的房号" placeholder="房号" onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}/><button className="sky-alt" disabled={code.length !== 4}>进朋友的桌</button></form>{error && <p className="sky-error" role="alert">{error}</p>}</div></div></div>{rules && <Rules close={() => setRules(false)}/>}</Shell>;
}
function Room({ code, token }: { code: string; token?: string }) {
  const net = useSkyRoom(code, token), root = useRef<HTMLElement>(null), snap = net.snap, party = !!token, [busy, setBusy] = useState(false), lock = useRef(false), [again, setAgain] = useState(getNickname() || ""), [menu, setMenu] = useState(false), [rules, setRules] = useState(false), [log, setLog] = useState(false), [leaving, setLeaving] = useState(false), [stop, setStop] = useState(false), [mute, setMute] = useState(isMuted());
  const me = snap?.players.findIndex(p => p.id === snap.mySeat) ?? -1, host = !!snap?.players[me]?.host, s = snap?.view, over = s?.step === "over", empty = !!snap && !s && me < 0 && !party && net.online, back = () => { cue("tap"); if (s && !over && me >= 0) setLeaving(true); else location.assign("/"); };
  useEffect(() => { const mine = getNickname(); if (empty && mine && sitNow(code)) void net.claim(mine).then(err => { if (err) rejectFeedback(err); }); }, [empty]);
  const go = async (a: SkyAction) => { if (lock.current) return false; lock.current = true; setBusy(true); try { const err = await net.act(a); if (err) { cue("bad"); rejectFeedback(err); } return !err; } finally { lock.current = false; setBusy(false); } };
  const lines = snap ? [...snap.log].reverse().map(e => ({ n: e.n, t: say(e, i => snap.players[me]?.seat === i ? "你" : short(snap.players.find(p => p.seat === i)?.name ?? "")) })).filter(x => x.t) : [];
  return <TokenRoomLifecycle socket={net.socket} game="sky" code={code} host={!party && host} party={party} tokenKey={seatKey(code)} buttonClass="sky-alt" actionTarget="#sky-room-actions" mySeatId={snap?.mySeat ?? null} players={snap?.players} inGame={!!s}><Shell code={code} party={party} root={root} stage={!s ? "lobby" : over ? "over" : "play"}>
    {!snap ? !net.error && <p className="sky-loading" role="status">正在找座位…</p> : !s ? <Lobby snap={snap} me={me} host={host} party={party} net={net} go={go} busy={busy || !net.online} back={back} menu={() => setMenu(true)}/> : <Table key={code + snap.match} snap={snap} me={me} go={go} busy={busy || !net.online} host={host} party={party} back={back} menu={() => setMenu(true)} openLog={() => setLog(true)}/>}
    {snap && !net.online && <p className="sky-offline" role="status">网络断了，正在重连<button type="button" onClick={() => void net.retry()}>重试</button></p>}{net.error && <p className="sky-error" data-float role="alert">{net.error}{!snap && <><button type="button" className="sky-alt" onClick={() => void net.retry()}>重试</button>{!party && <a href="/">返回大厅</a>}</>}</p>}
    {s && me < 0 && !party && <form className="sky-return" onSubmit={e => { e.preventDefault(); if (again.trim()) void net.claim(again.trim()).then(err => { if (err) rejectFeedback(err); }); }}><input value={again} maxLength={NICKNAME_MAX} aria-label="接回座位的昵称" onChange={e => setAgain(e.target.value)}/><button className="sky-alt" disabled={!again.trim()}>接回座位</button></form>}
    <div className="sky-mask" hidden={!menu} onClick={e => { if (e.target === e.currentTarget) setMenu(false); }}><div className="sky-sheet" role="dialog" aria-label="菜单"><header><h2>菜单</h2><button type="button" className="sky-round" aria-label="关闭" onClick={() => setMenu(false)}><Icon k="close"/></button></header><div className="sky-body sky-stack">{!party && <p>房号 {code}。断线 45 秒后由电脑代打，回来就能接着玩</p>}<button type="button" className="sky-alt" onClick={() => { setMenu(false); setRules(true); }}>怎么玩</button><button type="button" className="sky-alt" aria-pressed={!mute} onClick={() => { setMuted(!mute); setMute(!mute); if (mute) cue("turn"); }}>{mute ? "声音：关" : "声音：开"}</button>{s && !over && host && <button type="button" className="sky-alt" data-testid="sky-giveup" onClick={() => { setMenu(false); setStop(true); }}>提前结束这一局</button>}<div id="sky-room-actions"/></div></div></div>
    {rules && <Rules close={() => setRules(false)}/>}{log && <Sheet title="这一局发生的事" close={() => setLog(false)}><ol className="sky-log">{lines.map(x => <li key={x.n}>{x.t}</li>)}{!lines.length && <li>还没有人放骰子</li>}</ol></Sheet>}
    {stop && <Sheet title="要提前结束吗？" close={() => setStop(false)}><div className="sky-stack"><p>这一局会算没过，大家一起回到结算页</p><div className="sky-two"><button type="button" className="sky-alt" onClick={() => setStop(false)}>接着打</button><button type="button" className="sky-go" data-testid="sky-giveup-yes" onClick={() => { setStop(false); void go({ type: "GIVEUP" }); }}>结束这一局</button></div></div></Sheet>}
    {leaving && <Sheet title="要回大厅吗？" close={() => setLeaving(false)}><div className="sky-stack"><p>你的座位先由电脑代打。房号是 {code}，回来还能接着玩</p><div className="sky-two"><button type="button" className="sky-alt" onClick={() => setLeaving(false)}>先不走</button><button type="button" className="sky-go" onClick={() => location.assign("/")}>离开这桌</button></div></div></Sheet>}
  </Shell></TokenRoomLifecycle>;
}
export function SkyTeam(props: { code?: string; token?: string } = {}) { const q = new URLSearchParams(location.search), code = props.code ?? q.get("room")?.toUpperCase(); return code && /^[A-Z0-9]{4,8}$/.test(code) ? <Room code={code} token={props.token}/> : <Entry direct={q.get("new") === "1"} nonce={q.get("launch") ?? ""}/>; }
