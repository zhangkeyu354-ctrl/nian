import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import "./gc.css";
import { gunSupply, MAX, MIN, MODULE_IDS, MODULES } from "../../../../packages/good-cop/src/engine.ts";
import type { GcAction, GcSettings, GcSnapshot, Pace } from "../../../../packages/good-cop/src/protocol.ts";
import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { getNickname, NICKNAME_MAX, setNickname } from "../nickname.ts";
import { rejectFeedback } from "../feel/index.ts";
import { Bust, item, person, Pic, seatStyle, short } from "./art.tsx";
import { Final } from "./Final.tsx";
import { createRoom, seatKey, useGcRoom, type GcNet } from "./net.ts";
import { Confirm, Sheet } from "./parts.tsx";
import { Rules } from "./Rules.tsx";
import { cue, isMuted, primeAudio, setMuted } from "./sfx.ts";
import { useStaged } from "./stage.ts";
import { Table } from "./Table.tsx";
import { tell } from "./words.ts";

function Shell({ code, party, tools, children, stage, root, live, sub }: { code?: string; party?: boolean; tools?: ReactNode; children: ReactNode; stage: string; root?: RefObject<HTMLElement | null>; live?: boolean; sub?: string }) {
  const [leaving, setLeaving] = useState(false), [mute, setMute] = useState(isMuted()), [rules, setRules] = useState(false), own = useRef<HTMLElement>(null), ref = root ?? own;
  // 微信内置浏览器的 100dvh 会比看得见的高，用实际高度；派对房由外壳给 --app-h。
  useEffect(() => {
    if (party) return; const set = () => { const h = Math.round(window.innerHeight); if (h) ref.current?.style.setProperty("--app-h", h + "px"); };
    set(); const late = setTimeout(set, 400); addEventListener("resize", set); window.visualViewport?.addEventListener("resize", set);
    return () => { clearTimeout(late); removeEventListener("resize", set); window.visualViewport?.removeEventListener("resize", set); };
  }, [party]);
  return <main className="gc-app" onPointerDownCapture={primeAudio} ref={ref} data-party={party || undefined} data-gc-stage={stage} data-testid="gc-room" data-code={code}>
    <header className="gc-top">{!party && <a className="gc-tool" href="/" onClick={e => { if (!live || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; e.preventDefault(); setLeaving(true); }}>‹ 大厅</a>}<h1>无间风云{sub && <small>{sub}</small>}</h1>
      <div className="gc-tools">{tools}<button type="button" className="gc-tool" onClick={() => { cue("deal"); setRules(true); }}>规则</button><button type="button" className="gc-tool" aria-pressed={!mute} onClick={() => { setMuted(!mute); setMute(!mute); if (mute) cue("rack"); }}>{mute ? "音效关" : "音效开"}</button></div></header>
    {leaving && <Confirm title="要回大厅吗？" text={`你会离开这桌，其他人可以继续，你的座位先由电脑代打。房号是 ${code}，记好了再走，回来还能接着玩。`} yes="离开这桌" no={() => setLeaving(false)} ok={() => location.assign("/")}/>}
    {children}<div className="gc-layer" aria-hidden="true"/>{rules && <Rules close={() => setRules(false)}/>}
  </main>;
}
/** 在入口填过昵称的人，进房后直接坐下，不用再填一次。 */
const sitLater = (code: string) => { try { if (getNickname()) sessionStorage.setItem("gc-sit", code); } catch { /* 无痕模式 */ } };
const sitNow = (code: string) => { try { if (sessionStorage.getItem("gc-sit") !== code) return false; sessionStorage.removeItem("gc-sit"); return true; } catch { return false; } };
const Poster = () => <div className="gc-poster" role="img" aria-label="一张牌的两头：警察，和倒过来的黑帮头目"/>;

function Entry({ direct, nonce }: { direct: boolean; nonce: string }) {
  const [name, setName] = useState(getNickname() || ""), [code, setCode] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); setError(""); const r = await createRoom(nonce); setBusy(false); if (r.ok) { sitLater(r.code); location.replace("/?game=gc&room=" + r.code); } else setError(r.error); };
  useEffect(() => { if (direct) void go(); }, []);
  return <Shell stage="entry"><section className="gc-entry"><Poster/><div className="gc-form"><p>警队里有内鬼。每人三张底细，决定你是忠诚还是变节。查别人、拿枪、瞄准，把对方的首领打倒就赢。4 到 8 人，人不够能加电脑。</p>
    <label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" placeholder="你叫什么" onChange={e => setName(e.target.value)}/></label>
    <button type="button" className="gc-btn main" disabled={busy} onClick={() => { if (name.trim()) setNickname(name.trim()); void go(); }}>{busy ? "正在开桌…" : "开一桌"}</button>
    <form className="gc-join" onSubmit={e => { e.preventDefault(); if (name.trim()) setNickname(name.trim()); sitLater(code); location.href = "/?game=gc&room=" + code; }}><input value={code} maxLength={4} aria-label="朋友的房号" placeholder="房号" onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}/><button className="gc-btn" disabled={code.length !== 4}>进朋友的桌</button></form>
    {error && <p className="gc-error" role="alert">{error}</p>}</div></section></Shell>;
}

const Switch = ({ on, off, set, name, text, id }: { on: boolean; off: boolean; set: () => void; name: string; text: string; id?: string }) => <button type="button" role="switch" aria-checked={on} className="gc-switch" data-testid={id} disabled={off} onClick={() => { cue(on ? "drop" : "pick"); set(); }}><i aria-hidden="true"/><span><b>{name}</b><small>{text}</small></span></button>;
const PACES: Record<Pace, [string, string]> = { slow: ["慢慢来", "一步 150 秒"], normal: ["正常", "一步 90 秒"], fast: ["快一点", "一步 60 秒"] };
const ICON = { base: item("Wiretap"), undercover: person("Spy"), promoted: item("medal"), zombies: person("zom1") };

function Lobby({ snap, me, host, party, net, go, busy }: { snap: GcSnapshot; me: number; host: boolean; party: boolean; net: GcNet; go: (a: GcAction) => Promise<boolean>; busy: boolean }) {
  const [name, setName] = useState(getNickname() || ""), [note, setNote] = useState(""), [out, setOut] = useState<{ id: string; name: string; bot: boolean } | null>(null), [heir, setHeir] = useState<{ id: string; name: string } | null>(null), n = snap.players.length, set = snap.settings, away = snap.players.find(p => !p.online), why = n < MIN ? `还差 ${MIN - n} 个人，能加电脑` : away ? `等${short(away.name)}回来` : "", off = !host || busy;
  const change = (settings: Partial<GcSettings>) => void go({ type: "SETTINGS", settings });
  return <section className="gc-lobby"><Poster/><div className="gc-form">
    {!party && <div className="gc-invite"><span>房号</span><b data-testid="gc-code">{snap.code}</b><button type="button" className="gc-btn" onClick={() => { void navigator.clipboard?.writeText(location.href).then(() => setNote("复制好了，发给朋友"), () => setNote("复制不了，把房号告诉朋友")); }}>复制邀请链接</button>{note && <small role="status">{note}</small>}</div>}
    <ul className="gc-people">{snap.players.map((p, i) => <li key={p.id} data-off={!p.online || undefined} style={seatStyle(i)}><Bust i={i}/><b>{short(p.name)}</b><small>{p.bot ? "电脑" : !p.online ? "不在线" : p.host ? "房主" : "已到"}{p.career && ` · ${p.career.medals} 勋章${p.career.promos.length ? ` ${p.career.promos.length} 晋升` : ""}`}</small>
      {host && (p.bot || !party && !p.online && !p.host) && <button type="button" disabled={busy} aria-label={"移走" + short(p.name)} onClick={() => { if (p.bot) void go({ type: "REMOVE_BOT", target: p.id }); else setOut({ id: p.id, name: p.name, bot: !!p.bot }); }}>移走</button>}
      {host && !party && !p.bot && p.online && !p.host && <button type="button" disabled={busy} onClick={() => setHeir({ id: p.id, name: p.name })}>给房主</button>}</li>)}
      {host && n < MAX && <li className="add"><button type="button" data-testid="gc-add-bot" disabled={busy} onClick={() => { cue("pick"); void go({ type: "ADD_BOT" }); }}><i aria-hidden="true">＋</i>加电脑</button></li>}</ul>
    {out && <Confirm title={`移走${short(out.name)}？`} text="他现在不在线。移走以后，想玩要重新进房间坐下。" yes="移走" no={() => setOut(null)} ok={() => { void go({ type: "KICK_OFFLINE", target: out.id }); setOut(null); }}/>}
    {heir && <Confirm title={`把房主给${short(heir.name)}？`} text="给了以后，玩法和开局都由他来定，你要拿回来得让他再给你。" yes="给他" no={() => setHeir(null)} ok={() => { void go({ type: "TRANSFER_HOST", target: heir.id }); setHeir(null); }}/>}
    {me < 0 && !party ? <form className="gc-sit" onSubmit={x => { x.preventDefault(); if (name.trim()) void net.claim(name.trim()).then(err => { if (err) rejectFeedback(err); }); }}><label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" onChange={x => setName(x.target.value)}/></label><button className="gc-btn main" disabled={!net.online || !name.trim() || n >= MAX}>{n >= MAX ? "坐满了" : "坐下"}</button></form> : <>
      <h2>玩法</h2><div className="gc-mods" role="group" aria-label="玩法">{MODULE_IDS.map(k => <button type="button" key={k} data-testid={"gc-mod-" + k} aria-pressed={set.module === k} disabled={off} onClick={() => { cue("pick"); change({ module: k }); }}><Pic src={ICON[k]}/><b>{MODULES[k].name}</b></button>)}</div><p className="gc-tip">{MODULES[set.module].text}</p>
      {set.module === "undercover" && <Switch id="gc-smuggler" on={set.smuggler} off={off} set={() => change({ smuggler: !set.smuggler })} name="加入走私客" text="官方单独发行的一张卧底牌：拿枪不用翻底细"/>}
      {set.module === "promoted" && <Switch id="gc-first" on={set.firstPromo} off={off} set={() => change({ firstPromo: !set.firstPromo })} name="开局先发一张晋升牌" text="只打一局时打开它，第一局就能用上本事"/>}
      <Switch id="gc-classic-guns" on={!!set.classicGuns} off={off} set={() => change({ classicGuns: !set.classicGuns })} name="经典限枪" text={set.classicGuns ? `按人数限枪：4人2把、5–6人3把、7–8人4把；当前 ${n >= MIN ? gunSupply(n, true) + " 把" : "待定"}。其余规则仍按第四版。` : "默认官方第四版：桌上共8把枪。打开后仅调整枪数，其余规则不变。"}/>
      <h2>节奏</h2><div className="gc-seg" role="group" aria-label="节奏">{(Object.keys(PACES) as Pace[]).map(k => <button type="button" key={k} aria-pressed={set.pace === k} disabled={off} onClick={() => { cue("pick"); change({ pace: k }); }}><b>{PACES[k][0]}</b><small>{PACES[k][1]}</small></button>)}</div>
      <label className="gc-starter">谁先行动<select value={set.starterId ?? ""} disabled={off} onChange={x => change({ starterId: x.target.value || null })}><option value="">随机</option>{snap.players.map(p => <option key={p.id} value={p.id}>{short(p.name)}</option>)}</select></label></>}</div>
    {(me >= 0 || party) && <footer>{host ? <button type="button" className="gc-btn main" data-testid="gc-start" disabled={busy || !!why} onClick={() => { cue("stamp"); void go({ type: "START" }); }}>{why || "发底细，开始"}</button> : <p role="status">{n < MIN ? why : "等房主开始"}</p>}</footer>}
  </section>;
}

function Room({ code, token }: { code: string; token?: string }) {
  const net = useGcRoom(code, token), root = useRef<HTMLElement>(null), { snap, note, pop, bubbles, playing, skip } = useStaged(net.snap, root), party = !!token, [busy, setBusy] = useState(false), lock = useRef(false), [back, setBack] = useState(getNickname() || ""), [menu, setMenu] = useState(false);
  const me = snap?.players.findIndex(p => p.id === snap.mySeat) ?? -1, host = !!snap?.players[me]?.host, s = snap?.view, empty = !!snap && !s && me < 0 && !party && net.online, name = (i: number) => i === me ? "你" : short(snap?.players[i]?.name ?? "");
  useEffect(() => { const mine = getNickname(); if (empty && mine && sitNow(code)) void net.claim(mine).then(err => { if (err) rejectFeedback(err); }); }, [empty]);
  const go = async (a: GcAction) => {
    if (lock.current) return false; lock.current = true; setBusy(true);
    try { const err = await net.act(a); if (err) { cue("bad"); rejectFeedback(err); } return !err; } finally { lock.current = false; setBusy(false); }
  };
  const over = s?.step === "over" && !playing, log = menu && s ? (net.snap?.view ?? s).events.flatMap(e => { const t = tell(e, name); return t ? [{ n: e.n, t, big: e.t === "turn" }] : []; }).reverse() : [];
  return <TokenRoomLifecycle socket={net.socket} game="gc" code={code} host={!party && host} party={party} tokenKey={seatKey(code)} buttonClass="gc-btn" actionTarget="#gc-room-actions" mySeatId={snap?.mySeat ?? null} players={snap?.players} inGame={!!s}>
    <Shell code={code} party={party} root={root} stage={!s ? "lobby" : over ? "over" : "play"} live={!!s && !over} sub={s ? MODULES[s.opts.module].short + "版" + (s.opts.classicGuns ? " · 经典限枪" : "") : undefined} tools={snap && (!party || s) ? <button type="button" className="gc-tool" onClick={() => { cue("deal"); setMenu(true); }}>{party ? "记录" : s ? "房间" : "房间"}</button> : null}>
      {snap && !net.online && <p className="gc-offline" role="status">网络断了，正在重连<button type="button" onClick={() => void net.retry()}>重试</button></p>}
      {net.error && <p className="gc-error" role="alert">{net.error}{!snap && <a href="/?game=gc">去开新的一桌</a>}</p>}
      {!snap ? !net.error && <p className="gc-loading" role="status">正在找座位…</p> : !s ? <Lobby snap={snap} me={me} host={host} party={party} net={net} go={go} busy={busy || !net.online}/> : over ? <Final snap={snap} me={me} host={host} party={party} go={go} busy={busy || !net.online}/> : <Table snap={snap} me={me} go={go} busy={busy || !net.online} note={note} pop={pop} bubbles={bubbles} playing={playing} skip={skip}/>}
      {s && me < 0 && !party && <form className="gc-return" onSubmit={e => { e.preventDefault(); if (back.trim()) void net.claim(back.trim()).then(err => { if (err) rejectFeedback(err); }); }}><span>你在旁观</span><input value={back} maxLength={NICKNAME_MAX} aria-label="接回座位的昵称" onChange={e => setBack(e.target.value)}/><button className="gc-btn" disabled={!back.trim()}>接回座位</button></form>}
      {menu && snap && <Sheet title={party ? "这局的记录" : "房间"} close={() => setMenu(false)}>{!party && <p><b>房号 {code}</b><br/>{snap.players.map(p => short(p.name) + (p.host ? "（房主）" : "") + (p.online ? "" : "，离线")).join("、")}</p>}{s && <>{!party && <h3>这局的记录</h3>}<ul className="gc-log">{log.map(l => <li key={l.n} data-turn={l.big || undefined}>{l.t}</li>)}{!log.length && <li>还没有人动过</li>}</ul></>}<p className="gc-tip">断线 45 秒后由电脑代打，回来就能接着玩</p></Sheet>}
      <div id="gc-room-actions" data-open={menu && !party || !s || undefined}/>
    </Shell></TokenRoomLifecycle>;
}
export function GoodCop(props: { code?: string; token?: string } = {}) {
  const q = new URLSearchParams(location.search), code = props.code ?? q.get("room")?.toUpperCase();
  return code && /^[A-Z0-9]{4,8}$/.test(code) ? <Room code={code} token={props.token}/> : <Entry direct={q.get("new") === "1"} nonce={q.get("launch") ?? ""}/>;
}
