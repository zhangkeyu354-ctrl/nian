import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import "./fn.css";
import { MAX, MIN, MODES, TOTAL, type Mode } from "../../../../packages/cubirds/src/data.ts";
import type { FnAction, FnSnapshot, Pace } from "../../../../packages/cubirds/src/protocol.ts";
import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { getNickname, NICKNAME_MAX, setNickname } from "../nickname.ts";
import { rejectFeedback } from "../feel/index.ts";
import { Card, House, hue, short, src } from "./bits.tsx";
import { createRoom, seatKey, useFnRoom, type FnNet } from "./net.ts";
import { Confirm, Sheet } from "./parts.tsx";
import { Rules } from "./Rules.tsx";
import { cue, isMuted, primeAudio, setMuted } from "./sfx.ts";
import { Table } from "./Table.tsx";

function Shell({ code, party, tools, children, stage, root, live }: { code?: string; party?: boolean; tools?: ReactNode; children: ReactNode; stage: string; root?: RefObject<HTMLElement | null>; live?: boolean }) {
  const [leaving, setLeaving] = useState(false), [mute, setMute] = useState(isMuted()), [rules, setRules] = useState(false), own = useRef<HTMLElement>(null), ref = root ?? own;
  // 微信内置浏览器的 100dvh 会比看得见的高，用实际高度；派对房由外壳给 --app-h。
  useEffect(() => {
    if (party) return; const set = () => { const h = Math.round(window.innerHeight); if (h) ref.current?.style.setProperty("--app-h", h + "px"); };
    set(); const late = setTimeout(set, 400); addEventListener("resize", set); window.visualViewport?.addEventListener("resize", set);
    return () => { clearTimeout(late); removeEventListener("resize", set); window.visualViewport?.removeEventListener("resize", set); };
  }, [party]);
  return <main className="fn-app" onPointerDownCapture={primeAudio} ref={ref} data-party={party || undefined} data-fn-stage={stage} data-testid="fn-room" data-code={code}>
    <header className="fn-top">{!party && <a className="fn-tool" href="/" onClick={e => { if (!live || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; e.preventDefault(); setLeaving(true); }}>‹ 大厅</a>}<h1>方鸟</h1>
      <div className="fn-tools">{tools}<button type="button" className="fn-tool" onClick={() => { cue("sheet"); setRules(true); }}>规则</button><button type="button" className="fn-tool" aria-pressed={!mute} onClick={() => { setMuted(!mute); setMute(!mute); if (mute) cue("land"); }}>{mute ? "音效关" : "音效开"}</button></div></header>
    {leaving && <Confirm title="要回大厅吗？" text={`你会离开这桌，其他人可以继续，你的位子先由电脑代打。房号是 ${code}，记好了再走，回来还能接着玩。`} yes="离开这桌" no={() => setLeaving(false)} ok={() => location.assign("/")}/>}
    {children}{rules && <Rules close={() => setRules(false)}/>}
  </main>;
}
/** 在入口填过昵称的人，进房后直接坐下，不用再填一次。 */
const sitLater = (code: string) => { try { if (getNickname()) sessionStorage.setItem("fn-sit", code); } catch { /* 无痕模式 */ } };
const sitNow = (code: string) => { try { if (sessionStorage.getItem("fn-sit") !== code) return false; sessionStorage.removeItem("fn-sit"); return true; } catch { return false; } };
const Poster = () => <div className="fn-poster" aria-hidden="true">{[58, 1, 41, 9, 30, 92].map((c, i) => <Card key={c} c={c} style={{ "--i": i } as CSSProperties}/>)}</div>;

function Entry({ direct, nonce }: { direct: boolean; nonce: string }) {
  const [name, setName] = useState(getNickname() || ""), [code, setCode] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); setError(""); const r = await createRoom(nonce); setBusy(false); if (r.ok) { sitLater(r.code); location.replace("/?game=fn&room=" + r.code); } else setError(r.error); };
  useEffect(() => { if (direct) void go(); }, []);
  return <Shell stage="entry"><section className="fn-entry"><Poster/><div className="fn-form"><p>栏杆上站满了方方正正的小鸟。把同一种鸟放到一排的头或尾，夹在中间的全归你。攒够一群就收藏，先收齐七种，或者两种各三只就赢。1 到 5 人，人不够能加电脑。</p>
    <label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" placeholder="你叫什么" onChange={e => setName(e.target.value)}/></label>
    <button type="button" className="fn-btn main" disabled={busy} onClick={() => { if (name.trim()) setNickname(name.trim()); void go(); }}>{busy ? "正在开桌…" : "开一桌"}</button>
    <form className="fn-join" onSubmit={e => { e.preventDefault(); if (name.trim()) setNickname(name.trim()); sitLater(code); location.href = "/?game=fn&room=" + code; }}><input value={code} maxLength={4} aria-label="朋友的房号" placeholder="房号" onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}/><button className="fn-btn" disabled={code.length !== 4}>进朋友的桌</button></form>
    {error && <p className="fn-error" role="alert">{error}</p>}</div></section></Shell>;
}

const PACES: Record<Pace, [string, string]> = { slow: ["慢慢来", "一步 2 分半"], normal: ["正常", "一步 75 秒"], fast: ["快一点", "一步 45 秒"] };
function Lobby({ snap, me, host, party, net, go, busy }: { snap: FnSnapshot; me: number; host: boolean; party: boolean; net: FnNet; go: (a: FnAction) => Promise<boolean>; busy: boolean }) {
  const [name, setName] = useState(getNickname() || ""), [note, setNote] = useState(""), [who, setWho] = useState<string | null>(null), n = snap.players.length, set = snap.settings, away = snap.players.find(p => !p.online), man = snap.players.find(p => p.id === who), solo = set.mode === "robin", humans = snap.players.filter(p => !p.bot).length;
  const why = away ? `等${short(away.name)}回来` : solo ? humans > 1 ? "单人对罗宾只能一个人玩" : "" : n < MIN ? "还差 1 个人，能加电脑" : "", off = !host || busy, change = (settings: Partial<FnSnapshot["settings"]>) => { cue("tap"); void go({ type: "SETTINGS", settings }); };
  return <section className="fn-lobby"><div className="fn-form">
    {!party && <div className="fn-invite"><span>房号</span><b data-testid="fn-code">{snap.code}</b><button type="button" className="fn-btn" onClick={() => { cue("tap"); void navigator.clipboard?.writeText(location.href).then(() => setNote("复制好了，发给朋友"), () => setNote("复制不了，把房号告诉朋友")); }}>复制邀请链接</button>{note && <small role="status">{note}</small>}</div>}
    <h2>{solo ? "你和罗宾" : "谁来玩"}{!solo && <small>{n} / {MAX}</small>}</h2><ul className="fn-people">{snap.players.filter(p => !solo || !p.bot).map((p, i) => <li key={p.id} data-off={!p.online || undefined} data-me={i === me || undefined} style={hue(i)}><button type="button" disabled={!host || busy || p.id === snap.mySeat || party && !p.bot} aria-label={short(p.name)} onClick={() => { cue("sheet"); setWho(p.id); }}><House i={i}/><b>{short(p.name)}</b><small>{p.bot ? "电脑" : !p.online ? "不在线" : p.host ? "房主" : i === me ? "你" : "已到"}</small></button></li>)}
      {solo && <li style={hue(1)}><button type="button" disabled><House i={1}/><b>罗宾</b><small>自动出牌</small></button></li>}
      {!solo && host && n < MAX && <li className="add"><button type="button" data-testid="fn-add-bot" disabled={busy} onClick={() => { cue("land"); void go({ type: "ADD_BOT" }); }}><i aria-hidden="true">＋</i><b>加电脑</b><small>随时能走</small></button></li>}</ul>
    {me < 0 && !party ? <form className="fn-sit" onSubmit={x => { x.preventDefault(); if (name.trim()) void net.claim(name.trim()).then(err => { if (err) rejectFeedback(err); }); }}><label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" onChange={x => setName(x.target.value)}/></label><button className="fn-btn main" disabled={!net.online || !name.trim() || n >= MAX}>{n >= MAX ? "坐满了" : "坐下"}</button></form> : <>
      <h2>玩法</h2><div className="fn-modes" role="group" aria-label="玩法">{(Object.keys(MODES) as Mode[]).map(k => <button type="button" key={k} data-testid={"fn-mode-" + k} aria-pressed={set.mode === k} disabled={off || k === "robin" && humans > 1 && set.mode !== k} onClick={() => change({ mode: k })}><b>{MODES[k].name}</b><small>{MODES[k].text}</small></button>)}</div>
      {solo && <><h2>罗宾开局多几只收藏<small>越多越难</small></h2><div className="fn-seg">{([0, 1, 2] as const).map(k => <button type="button" key={k} aria-pressed={set.extra === k} disabled={off} onClick={() => change({ extra: k })}>{k ? `多 ${k} 只` : "不多给"}</button>)}</div></>}
      <h2>节奏</h2><div className="fn-seg">{(Object.keys(PACES) as Pace[]).map(k => <button type="button" key={k} aria-pressed={set.pace === k} disabled={off} onClick={() => change({ pace: k })}><b>{PACES[k][0]}</b><small>{PACES[k][1]}</small></button>)}</div></>}</div>
    {(me >= 0 || party) && <footer>{host ? <button type="button" className="fn-btn main" data-testid="fn-start" disabled={busy || !!why} onClick={() => { cue("tap"); void go({ type: "START" }); }}>{why || "开始"}</button> : <p role="status">{why || "等房主开始"}</p>}</footer>}
    {man && <Sheet title={short(man.name)} close={() => setWho(null)}>{man.bot || !man.online ? <><p>{man.bot ? "这是电脑。有朋友要来，就先请它走。" : "这个人现在不在线。移走以后，想玩要重新进房间坐下。"}</p><button type="button" className="fn-btn main" disabled={busy} onClick={() => { void go({ type: man.bot ? "REMOVE_BOT" : "KICK_OFFLINE", target: man.id }); setWho(null); }}>请{short(man.name)}离开</button></> : <><p>把房主给{short(man.name)}以后，设置和开局都由对方来定。</p><button type="button" className="fn-btn main" disabled={busy} onClick={() => { void go({ type: "TRANSFER_HOST", target: man.id }); setWho(null); }}>把房主给{short(man.name)}</button></>}</Sheet>}
  </section>;
}
/** 进房后趁空把鸟都先取下来，发牌时就不会一张张冒出来 */
function usePreload(on: boolean) { useEffect(() => { if (!on) return; let i = 0, live = true; const next = () => { if (!live || i >= TOTAL) return; const m = new Image(); m.onload = m.onerror = next; m.src = src(i++); }; const t = setTimeout(() => { for (let k = 0; k < 4; k++) next(); }, 300); return () => { live = false; clearTimeout(t); }; }, [on]); }

function Room({ code, token }: { code: string; token?: string }) {
  const net = useFnRoom(code, token), root = useRef<HTMLElement>(null), snap = net.snap, party = !!token, [busy, setBusy] = useState(false), lock = useRef(false), [back, setBack] = useState(getNickname() || ""), [menu, setMenu] = useState(false);
  const me = snap?.players.findIndex(p => p.id === snap.mySeat) ?? -1, host = !!snap?.players[me]?.host, s = snap?.view, empty = !!snap && !s && me < 0 && !party && net.online;
  useEffect(() => { const mine = getNickname(); if (empty && mine && sitNow(code)) void net.claim(mine).then(err => { if (err) rejectFeedback(err); }); }, [empty]);
  usePreload(!!snap);
  const go = async (a: FnAction) => {
    // 说话不占位子：话还在路上，牌照样能出
    if (a.type === "SAY") { const err = await net.act(a); if (err) rejectFeedback(err); return !err; }
    if (lock.current) return false; lock.current = true; setBusy(true);
    try { const err = await net.act(a); if (err) { cue("bad"); rejectFeedback(err); } return !err; } finally { lock.current = false; setBusy(false); }
  };
  const over = s?.step === "over";
  return <TokenRoomLifecycle socket={net.socket} game="fn" code={code} host={!party && host} party={party} tokenKey={seatKey(code)} buttonClass="fn-btn" actionTarget="#fn-room-actions" mySeatId={snap?.mySeat ?? null} players={snap?.players} inGame={!!s}>
    <Shell code={code} party={party} root={root} stage={!s ? "lobby" : over ? "over" : "play"} live={!!s && !over} tools={snap && !party && s ? <button type="button" className="fn-tool" onClick={() => { cue("sheet"); setMenu(true); }}>房间</button> : null}>
      {snap && !net.online && <p className="fn-offline" role="status">网络断了，正在重连<button type="button" onClick={() => void net.retry()}>重试</button></p>}
      {net.error && <p className="fn-error" role="alert">{net.error}{!snap && <a href="/?game=fn">去开新的一桌</a>}</p>}
      {!snap ? !net.error && <p className="fn-loading" role="status">正在找座位…</p> : !s ? <Lobby snap={snap} me={me} host={host} party={party} net={net} go={go} busy={busy || !net.online}/> : <Table key={code + snap.match} snap={snap} me={me} go={go} busy={busy || !net.online} host={host} party={party}/>}
      {s && me < 0 && !party && <form className="fn-return" onSubmit={e => { e.preventDefault(); if (back.trim()) void net.claim(back.trim()).then(err => { if (err) rejectFeedback(err); }); }}><span>你在旁观</span><input value={back} maxLength={NICKNAME_MAX} aria-label="接回座位的昵称" onChange={e => setBack(e.target.value)}/><button className="fn-btn" disabled={!back.trim()}>接回座位</button></form>}
      {menu && snap && <Sheet title="房间" close={() => setMenu(false)}><p><b>房号 {code}</b><br/>{snap.players.map(p => short(p.name) + (p.host ? "（房主）" : "") + (p.online ? "" : "，离线")).join("、")}</p><p className="fn-tip">断线 45 秒后由电脑代打，回来就能接着玩</p></Sheet>}
      <div id="fn-room-actions" data-open={menu && !party || !s && !party || undefined}/>
    </Shell></TokenRoomLifecycle>;
}
export function Cubirds(props: { code?: string; token?: string } = {}) {
  const q = new URLSearchParams(location.search), code = props.code ?? q.get("room")?.toUpperCase();
  return code && /^[A-Z0-9]{4,8}$/.test(code) ? <Room code={code} token={props.token}/> : <Entry direct={q.get("new") === "1"} nonce={q.get("launch") ?? ""}/>;
}
