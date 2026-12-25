import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import "./title-font.css";
import "./pq.css";
import { COOP_MAX, limits, parse } from "../../../../packages/petiquette/src/engine.ts";
import { PACE, PQ_MAX, type Pace, type PqAction, type PqSettings, type PqSnapshot } from "../../../../packages/petiquette/src/protocol.ts";
import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { getNickname, NICKNAME_MAX, setNickname } from "../nickname.ts";
import { rejectFeedback } from "../feel/index.ts";
import { Card, short } from "./Card.tsx";
import { Final } from "./Final.tsx";
import { createRoom, seatKey, usePqRoom, type PqNet } from "./net.ts";
import { Confirm, Sheet } from "./parts.tsx";
import { Rules } from "./Rules.tsx";
import { cue, isMuted, primeAudio, setMuted } from "./sfx.ts";
import { Table } from "./Table.tsx";

function Shell({ code, party, tools, children, stage, root, live, sub, rules, setRules }: { rules: boolean; setRules: (v: boolean) => void; code?: string; party?: boolean; tools?: ReactNode; children: ReactNode; stage: string; root?: RefObject<HTMLElement | null>; live?: boolean; sub?: string }) {
  const [leaving, setLeaving] = useState(false), [mute, setMute] = useState(isMuted()), own = useRef<HTMLElement>(null), ref = root ?? own;
  // 微信内置浏览器的 100dvh 会比看得见的高，用实际高度；派对房由外壳给 --app-h。
  useEffect(() => {
    if (party) return; const set = () => { const h = Math.round(window.innerHeight); if (h) ref.current?.style.setProperty("--app-h", h + "px"); };
    set(); const late = setTimeout(set, 400); addEventListener("resize", set); window.visualViewport?.addEventListener("resize", set);
    return () => { clearTimeout(late); removeEventListener("resize", set); window.visualViewport?.removeEventListener("resize", set); };
  }, [party]);
  return <main className="pq-app" onPointerDownCapture={primeAudio} ref={ref} data-party={party || undefined} data-pq-stage={stage} data-testid="pq-room" data-code={code}>
    <header className="pq-top">{!party && <a className="pq-tool" href="/" onClick={e => { if (!live || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; e.preventDefault(); setLeaving(true); }}>‹ 大厅</a>}<h1>动物礼仪师{sub && <small>{sub}</small>}</h1>
      <div className="pq-tools">{tools}<button type="button" className="pq-tool" onClick={() => { cue("deal"); setRules(true); }}>规则</button><button type="button" className="pq-tool" aria-pressed={!mute} onClick={() => { setMuted(!mute); setMute(!mute); if (mute) cue("ribbon"); }}>{mute ? "音效关" : "音效开"}</button></div></header>
    {leaving && <Confirm title="要回大厅吗？" text={`你会离开这桌，其他人可以继续，这几轮先不等你。房号是 ${code}，记好了再走，回来还能接着玩。`} yes="离开这桌" no={() => setLeaving(false)} ok={() => location.assign("/")}/>}
    {children}<div className="pq-layer" aria-hidden="true"/>{rules && <Rules coop={sub === "一起猜"} close={() => setRules(false)}/>}
  </main>;
}
/** 在入口填过昵称的人，进房后直接坐下，不用再填一次。 */
const sitLater = (code: string) => { try { if (getNickname()) sessionStorage.setItem("pq-sit", code); } catch { /* 无痕模式 */ } };
const sitNow = (code: string) => { try { if (sessionStorage.getItem("pq-sit") !== code) return false; sessionStorage.removeItem("pq-sit"); return true; } catch { return false; } };
const Poster = () => <div className="pq-poster" role="img" aria-label="戴高礼帽的狗、戴红帽子的猫、戴草帽的海鹦"/>;

const SAMPLE = ["cat-yellow-2", "cat-blue-3", "bird-red-3", null, "bird-blue-4", "dog-yellow-4"];
function Entry({ direct, nonce }: { direct: boolean; nonce: string }) {
  const [name, setName] = useState(getNickname() || ""), [code, setCode] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false), [rules, setRules] = useState(false);
  const go = async () => { setBusy(true); setError(""); const r = await createRoom(nonce); setBusy(false); if (r.ok) { sitLater(r.code); location.replace("/?game=pq&room=" + r.code); } else setError(r.error); };
  useEffect(() => { if (direct) void go(); }, []);
  return <Shell stage="entry" rules={rules} setRules={setRules}><section className="pq-entry"><div className="pq-hall"><Poster/><div className="pq-long" data-mini="" aria-hidden="true">{SAMPLE.map((c, i) => <span key={i}><Card card={c === null ? null : parse(c)} small/></span>)}</div></div><div className="pq-form"><p>墙上挂着五张肖像，还空着一格。你觉得该挂哪张？和朋友想到一起才得分。2 到 6 个人，人不够能加电脑。</p>
    <label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" placeholder="你叫什么" onChange={e => setName(e.target.value)}/></label>
    <button type="button" className="pq-btn main" disabled={busy} onClick={() => { if (name.trim()) setNickname(name.trim()); void go(); }}>{busy ? "正在开桌…" : "开一桌"}</button>
    <form className="pq-join" onSubmit={e => { e.preventDefault(); if (name.trim()) setNickname(name.trim()); sitLater(code); location.href = "/?game=pq&room=" + code; }}><input value={code} maxLength={4} aria-label="朋友的房号" placeholder="房号" onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}/><button className="pq-btn" disabled={code.length !== 4}>进朋友的桌</button></form>
    {error && <p className="pq-error" role="alert">{error}</p>}</div></section></Shell>;
}

const PACES: Record<Pace, string> = { slow: "慢慢想", normal: "正常", fast: "快一点" };
function Lobby({ snap, me, host, party, net, go, busy }: { snap: PqSnapshot; me: number; host: boolean; party: boolean; net: PqNet; go: (a: PqAction) => Promise<boolean>; busy: boolean }) {
  const [name, setName] = useState(getNickname() || ""), [note, setNote] = useState(""), [out, setOut] = useState<{ id: string; name: string } | null>(null), [heir, setHeir] = useState<{ id: string; name: string } | null>(null), n = snap.players.length, set = snap.settings, away = snap.players.find(p => !p.online), why = n < 2 ? "还差 1 个人，能加电脑" : away ? `等${short(away.name)}回来` : "", off = !host || busy, few = n < limits("versus").min, mode = few ? "coop" : set.mode;
  const change = (settings: Partial<PqSettings>) => { cue("pick"); void go({ type: "SETTINGS", settings }); }, turns = set.rounds || Math.max(2, n);
  return <section className="pq-lobby"><div className="pq-scroll"><Poster/><div className="pq-form">
    {!party && <div className="pq-invite"><span>房号</span><b data-testid="pq-code">{snap.code}</b><button type="button" className="pq-btn" onClick={() => { void navigator.clipboard?.writeText(location.href).then(() => setNote("复制好了，发给朋友"), () => setNote("复制不了，把房号告诉朋友")); }}>复制邀请链接</button>{note && <small role="status">{note}</small>}</div>}
    <ul className="pq-people">{snap.players.map(p => <li key={p.id} data-off={!p.online || undefined}><span className="pq-disc"><b>{Array.from(short(p.name))[0]}</b></span><b>{short(p.name)}</b>{!(host && !party && !p.bot && p.online && !p.host) && <small>{p.bot ? "电脑" : !p.online ? "不在线" : p.host ? "房主" : "已到"}</small>}
      {host && (p.bot || !party && !p.online && !p.host) && <button type="button" disabled={busy} aria-label={"移走" + short(p.name)} onClick={() => { if (p.bot) { cue("undo"); void go({ type: "REMOVE_BOT", target: p.id }); } else setOut({ id: p.id, name: p.name }); }}>移走</button>}
      {host && !party && !p.bot && p.online && !p.host && <button type="button" disabled={busy} onClick={() => setHeir({ id: p.id, name: p.name })}>给房主</button>}</li>)}
      {host && n < PQ_MAX && <li className="add"><button type="button" data-testid="pq-add-bot" disabled={busy} onClick={() => { cue("seat"); void go({ type: "ADD_BOT" }); }}><i aria-hidden="true">＋</i>加电脑</button></li>}</ul>
    {out && <Confirm title={`移走${short(out.name)}？`} text="他现在不在线。移走以后，想玩要重新进房间坐下。" yes="移走" no={() => setOut(null)} ok={() => { void go({ type: "KICK_OFFLINE", target: out.id }); setOut(null); }}/>}
    {heir && <Confirm title={`把房主给${short(heir.name)}？`} text="给了以后，玩法和开局都由他来定，你要拿回来得让他再给你。" yes="给他" no={() => setHeir(null)} ok={() => { void go({ type: "TRANSFER_HOST", target: heir.id }); setHeir(null); }}/>}
    {me < 0 && !party ? <form className="pq-sit" onSubmit={x => { x.preventDefault(); if (name.trim()) void net.claim(name.trim()).then(err => { if (err) rejectFeedback(err); }); }}><label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" onChange={x => setName(x.target.value)}/></label><button className="pq-btn main" disabled={!net.online || !name.trim() || n >= PQ_MAX}>{n >= PQ_MAX ? "坐满了" : "坐下"}</button></form> : <>
      <h2>玩法</h2><div className="pq-modes" role="group" aria-label="玩法"><button type="button" data-testid="pq-mode-versus" aria-pressed={mode === "versus"} disabled={off || few} onClick={() => change({ mode: "versus" })}><span className="pq-pic"><Card card={6} small/><Card card={6} small/></span><b>各选各的</b><small>{few ? "3 个人起" : "和别人挂得一样就得分，五轮"}</small></button><button type="button" data-testid="pq-mode-coop" aria-pressed={mode === "coop"} disabled={off} onClick={() => change({ mode: "coop" })}><span className="pq-pic"><Card card={23} shown={false} small/><Card card={23} small/></span><b>一起猜</b><small>一个人选，其他人合起来猜</small></button></div>
      {mode === "coop" && <div className="pq-row"><span>打几轮<small>{set.rounds ? "" : "每人主答一次"}</small></span><div className="pq-count"><button type="button" aria-label="少一轮" disabled={off || turns <= 1} onClick={() => change({ rounds: turns - 1 })}>−</button><b data-testid="pq-turns">{turns}</b><button type="button" aria-label="多一轮" disabled={off || turns >= COOP_MAX} onClick={() => change({ rounds: turns + 1 })}>＋</button></div></div>}
      <h2>选牌时间</h2><div className="pq-seg" role="group" aria-label="选牌时间">{(Object.keys(PACES) as Pace[]).map(k => <button type="button" key={k} aria-pressed={set.pace === k} disabled={off} onClick={() => change({ pace: k })}><b>{PACES[k]}</b><small>{PACE[k]} 秒</small></button>)}</div>
      {mode === "coop" && <label className="pq-row">谁先主答<select value={set.starterId ?? ""} disabled={off} onChange={x => change({ starterId: x.target.value || null })}><option value="">随机</option>{snap.players.map(p => <option key={p.id} value={p.id}>{short(p.name)}</option>)}</select></label>}</>}</div></div>
    {(me >= 0 || party) && <footer>{host ? <button type="button" className="pq-btn main" data-testid="pq-start" disabled={busy || !!why} onClick={() => { cue("hang"); void go({ type: "START" }); }}>{why || "挂画，开始"}</button> : <p role="status">{n < 2 ? why : "等房主开始"}</p>}</footer>}
  </section>;
}

function Room({ code, token }: { code: string; token?: string }) {
  const net = usePqRoom(code, token), snap = net.snap, root = useRef<HTMLElement>(null), [rules, setRules] = useState(false), party = !!token, [busy, setBusy] = useState(false), lock = useRef(false), [back, setBack] = useState(getNickname() || ""), [menu, setMenu] = useState(false);
  const me = snap?.players.findIndex(p => p.id === snap.mySeat) ?? -1, host = !!snap?.players[me]?.host, s = snap?.view, empty = !!snap && !s && me < 0 && !party && net.online;
  useEffect(() => { const mine = getNickname(); if (empty && mine && sitNow(code)) void net.claim(mine).then(err => { if (err) rejectFeedback(err); }); }, [empty]);
  const go = async (a: PqAction) => {
    if (lock.current) return false; lock.current = true; setBusy(true);
    try { const err = await net.act(a); if (err) { cue("bad"); rejectFeedback(err); } return !err; } finally { lock.current = false; setBusy(false); }
  };
  const over = s?.phase === "over";
  return <TokenRoomLifecycle socket={net.socket} game="pq" code={code} host={!party && host} party={party} tokenKey={seatKey(code)} buttonClass="pq-btn" actionTarget="#pq-room-actions" mySeatId={snap?.mySeat ?? null} players={snap?.players} inGame={!!s}>
    <Shell code={code} party={party} root={root} stage={!s ? "lobby" : over ? "over" : "play"} live={!!s && !over} sub={s ? s.mode === "coop" ? "一起猜" : "各选各的" : undefined} rules={rules} setRules={setRules} tools={snap && !party ? <button type="button" className="pq-tool" onClick={() => { cue("deal"); setMenu(true); }}>房间</button> : null}>
      {snap && !net.online && <p className="pq-offline" role="status">网络断了，正在重连<button type="button" onClick={() => void net.retry()}>重试</button></p>}
      {net.error && <p className="pq-error" role="alert">{net.error}{!snap && <a href="/?game=pq">去开新的一桌</a>}</p>}
      {!snap ? !net.error && <p className="pq-loading" role="status">正在找座位…</p> : !s ? <Lobby snap={snap} me={me} host={host} party={party} net={net} go={go} busy={busy || !net.online}/> : over ? <Final snap={snap} me={me} host={host} party={party} go={go} busy={busy || !net.online}/> : <Table snap={snap} me={me} go={go} busy={busy || !net.online} open={() => setRules(true)}/>}
      {s && me < 0 && !party && <form className="pq-return" onSubmit={e => { e.preventDefault(); if (back.trim()) void net.claim(back.trim()).then(err => { if (err) rejectFeedback(err); }); }}><span>你在旁观</span><input value={back} maxLength={NICKNAME_MAX} aria-label="接回座位的昵称" onChange={e => setBack(e.target.value)}/><button className="pq-btn" disabled={!back.trim()}>接回座位</button></form>}
      {menu && snap && <Sheet title="房间" close={() => setMenu(false)}><p><b>房号 {code}</b><br/>{snap.players.map(p => short(p.name) + (p.host ? "（房主）" : "") + (p.online ? "" : "，离线")).join("、")}</p><p className="pq-tip">断线 45 秒后先不等他，回来就能接着玩</p></Sheet>}
      <div id="pq-room-actions" data-open={menu && !party || !s || undefined}/>
    </Shell></TokenRoomLifecycle>;
}
export function Petiquette(props: { code?: string; token?: string } = {}) {
  const q = new URLSearchParams(location.search), code = props.code ?? q.get("room")?.toUpperCase();
  return code && /^[A-Z0-9]{4,8}$/.test(code) ? <Room code={code} token={props.token}/> : <Entry direct={q.get("new") === "1"} nonce={q.get("launch") ?? ""}/>;
}
