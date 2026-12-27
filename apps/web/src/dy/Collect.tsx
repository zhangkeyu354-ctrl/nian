import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import "./dy.css";
import { MAX, MIN, MANTIS, nameOf, PEACOCK, poolOf, CROC, CHAM, type Opts } from "../../../../packages/collect/src/data.ts";
import type { DyAction, DySnapshot, Pace } from "../../../../packages/collect/src/protocol.ts";
import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { getNickname, NICKNAME_MAX, setNickname } from "../nickname.ts";
import { rejectFeedback } from "../feel/index.ts";
import { Card, Head, hue, short, src } from "./bits.tsx";
import { createRoom, seatKey, useDyRoom, type DyNet } from "./net.ts";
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
  return <main className="dy-app" onPointerDownCapture={primeAudio} ref={ref} data-party={party || undefined} data-dy-stage={stage} data-testid="dy-room" data-code={code}>
    <header className="dy-top">{!party && <a className="dy-tool" href="/" onClick={e => { if (!live || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; e.preventDefault(); setLeaving(true); }}>‹ 大厅</a>}<h1>小动物大眼萌</h1>
      <div className="dy-tools">{tools}<button type="button" className="dy-tool" onClick={() => { cue("sheet"); setRules(true); }}>规则</button><button type="button" className="dy-tool" aria-pressed={!mute} onClick={() => { setMuted(!mute); setMute(!mute); if (mute) cue("land"); }}>{mute ? "音效关" : "音效开"}</button></div></header>
    {leaving && <Confirm title="要回大厅吗？" text={`你会离开这桌，其他人可以继续，你的位子先由电脑代打。房号是 ${code}，记好了再走，回来还能接着玩。`} yes="离开这桌" no={() => setLeaving(false)} ok={() => location.assign("/")}/>}
    {children}{rules && <Rules close={() => setRules(false)}/>}
  </main>;
}
/** 在入口填过昵称的人，进房后直接坐下，不用再填一次。 */
const sitLater = (code: string) => { try { if (getNickname()) sessionStorage.setItem("dy-sit", code); } catch { /* 无痕模式 */ } };
const sitNow = (code: string) => { try { if (sessionStorage.getItem("dy-sit") !== code) return false; sessionStorage.removeItem("dy-sit"); return true; } catch { return false; } };
const Poster = () => <div className="dy-poster" aria-hidden="true">{[24, 56, 48, 8, 35].map((c, i) => <Card key={c} c={c} style={{ "--i": i } as CSSProperties}/>)}</div>;

function Entry({ direct, nonce }: { direct: boolean; nonce: string }) {
  const [name, setName] = useState(getNickname() || ""), [code, setCode] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); setError(""); const r = await createRoom(nonce); setBusy(false); if (r.ok) { sitLater(r.code); location.replace("/?game=dy&room=" + r.code); } else setError(r.error); };
  useEffect(() => { if (direct) void go(); }, []);
  return <Shell stage="entry"><section className="dy-entry"><Poster/><div className="dy-form"><p>翻一张小动物，放到自己那列的左边或右边，再用它的本事叼走、挪动、换掉别人的牌。先连成四张、凑齐七种，或者摆出三对就赢一轮，拿两枚半冠赢下全场。2 到 5 人，人不够能加电脑。</p>
    <label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" placeholder="你叫什么" onChange={e => setName(e.target.value)}/></label>
    <button type="button" className="dy-btn main" disabled={busy} onClick={() => { if (name.trim()) setNickname(name.trim()); void go(); }}>{busy ? "正在开桌…" : "开一桌"}</button>
    <form className="dy-join" onSubmit={e => { e.preventDefault(); if (name.trim()) setNickname(name.trim()); sitLater(code); location.href = "/?game=dy&room=" + code; }}><input value={code} maxLength={4} aria-label="朋友的房号" placeholder="房号" onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}/><button className="dy-btn" disabled={code.length !== 4}>进朋友的桌</button></form>
    {error && <p className="dy-error" role="alert">{error}</p>}</div></section></Shell>;
}

const PACES: Record<Pace, [string, string]> = { slow: ["慢慢来", "时间翻倍"], normal: ["正常", "一步 30 到 75 秒"], fast: ["快一点", "一步 18 到 45 秒"] };
function Lobby({ snap, me, host, party, net, go, busy }: { snap: DySnapshot; me: number; host: boolean; party: boolean; net: DyNet; go: (a: DyAction) => Promise<boolean>; busy: boolean }) {
  const [name, setName] = useState(getNickname() || ""), [note, setNote] = useState(""), [who, setWho] = useState<string | null>(null), n = snap.players.length, set = snap.settings, away = snap.players.find(p => !p.online), man = snap.players.find(p => p.id === who), at = snap.players.findIndex(p => p.id === who), team = set.team && n === 4;
  const why = away ? `等${short(away.name)}回来` : n < MIN ? "还差 1 个人，能加电脑" : set.team && n !== 4 ? "两两一队要正好 4 个人" : "", off = !host || busy, change = (settings: Partial<Opts & { pace: Pace }>) => { cue("tap"); void go({ type: "SETTINGS", settings }); };
  const swap = (k: "peacock" | "mantis", fresh: number, old: number) => <button type="button" data-testid={"dy-opt-" + k} aria-pressed={set[k]} disabled={off} onClick={() => change({ [k]: !set[k] })}><Head k={fresh}/><span><b>{nameOf(fresh)}</b><small>{set[k] ? `上场了，${nameOf(old)}歇着` : `换下${nameOf(old)}`}</small></span></button>;
  return <section className="dy-lobby"><div className="dy-form">
    {!party && <div className="dy-invite"><span>房号</span><b data-testid="dy-code">{snap.code}</b><button type="button" className="dy-btn" onClick={() => { cue("tap"); void navigator.clipboard?.writeText(location.href).then(() => setNote("复制好了，发给朋友"), () => setNote("复制不了，把房号告诉朋友")); }}>复制邀请链接</button>{note && <small role="status">{note}</small>}</div>}
    <h2>谁来玩<small>{n} / {MAX}</small></h2><ul className="dy-people">{snap.players.map((p, i) => <li key={p.id} data-off={!p.online || undefined} data-me={i === me || undefined} style={hue(i, team)}><button type="button" disabled={!host || busy || !set.team && (p.id === snap.mySeat || party && !p.bot)} aria-label={short(p.name)} onClick={() => { cue("sheet"); setWho(p.id); }}><Head k={poolOf(set)[[3, 4, 1, 6, 0][i % 5]]}/><b>{short(p.name)}</b><small>{team ? i % 2 ? "蓝队，" : "红队，" : ""}{p.bot ? "电脑" : !p.online ? "不在线" : p.host ? "房主" : i === me ? "你" : "已到"}</small></button></li>)}
      {host && n < MAX && <li className="add"><button type="button" data-testid="dy-add-bot" disabled={busy} onClick={() => { cue("land"); void go({ type: "ADD_BOT" }); }}><i aria-hidden="true">＋</i><b>加电脑</b><small>随时能走</small></button></li>}</ul>
    {me < 0 && !party ? <form className="dy-sit" onSubmit={x => { x.preventDefault(); if (name.trim()) void net.claim(name.trim()).then(err => { if (err) rejectFeedback(err); }); }}><label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" onChange={x => setName(x.target.value)}/></label><button className="dy-btn main" disabled={!net.online || !name.trim() || n >= MAX}>{n >= MAX ? "坐满了" : "坐下"}</button></form> : <>
      <h2>怎么分</h2><div className="dy-seg two"><button type="button" data-testid="dy-solo" aria-pressed={!set.team} disabled={off} onClick={() => change({ team: false })}><b>各玩各的</b><small>2 到 5 人</small></button><button type="button" data-testid="dy-team" aria-pressed={set.team} disabled={off} onClick={() => change({ team: true })}><b>两两一队</b><small>4 人，对家是队友</small></button></div>{team && host && <p className="dy-tip">点一个人，就能给他换座位、换队友</p>}
      <h2>扩展动物<small>可以都换</small></h2><div className="dy-swaps">{swap("peacock", PEACOCK, CROC)}{swap("mantis", MANTIS, CHAM)}</div>
      <h2>节奏</h2><div className="dy-seg">{(Object.keys(PACES) as Pace[]).map(k => <button type="button" key={k} aria-pressed={set.pace === k} disabled={off} onClick={() => change({ pace: k })}><b>{PACES[k][0]}</b><small>{PACES[k][1]}</small></button>)}</div></>}</div>
    {(me >= 0 || party) && <footer>{host ? <button type="button" className="dy-btn main" data-testid="dy-start" disabled={busy || !!why} onClick={() => { cue("tap"); void go({ type: "START" }); }}>{why || "开始"}</button> : <p role="status">{why || "等房主开始"}</p>}</footer>}
    {man && <Sheet title={short(man.name)} close={() => setWho(null)}>{set.team && <><p>和谁换座位？坐在对面的是队友。</p><div className="dy-talk">{snap.players.map((p, i) => i === at ? null : <button type="button" className="dy-btn" key={p.id} disabled={busy} onClick={() => { cue("tap"); void go({ type: "SEAT", target: man.id, to: i }); setWho(null); }}>和{short(p.name)}换</button>)}</div></>}
      {man.id === snap.mySeat || party && !man.bot ? null : man.bot || !man.online ? <><p>{man.bot ? "这是电脑。有朋友要来，就先请它走。" : "这个人现在不在线。移走以后，想玩要重新进房间坐下。"}</p><button type="button" className="dy-btn main" disabled={busy} onClick={() => { void go({ type: man.bot ? "REMOVE_BOT" : "KICK_OFFLINE", target: man.id }); setWho(null); }}>请{short(man.name)}离开</button></> : <><p>把房主给{short(man.name)}以后，设置和开局都由对方来定。</p><button type="button" className="dy-btn main" disabled={busy} onClick={() => { void go({ type: "TRANSFER_HOST", target: man.id }); setWho(null); }}>把房主给{short(man.name)}</button></>}</Sheet>}
  </section>;
}
/** 进房后趁空把这局用得到的牌都先取下来，翻牌时就不会空着一下 */
function usePreload(on: boolean, kinds: number[]) { useEffect(() => { if (!on) return; let i = 0, live = true; const all = kinds.flatMap(k => Array.from({ length: 8 }, (_, c) => k * 8 + c)); const next = () => { if (!live || i >= all.length) return; const m = new Image(); m.onload = m.onerror = next; m.src = src(all[i++]); }; const t = setTimeout(() => { for (let k = 0; k < 4; k++) next(); }, 300); return () => { live = false; clearTimeout(t); }; }, [on, kinds.join()]); }

function Room({ code, token }: { code: string; token?: string }) {
  const net = useDyRoom(code, token), root = useRef<HTMLElement>(null), snap = net.snap, party = !!token, [busy, setBusy] = useState(false), lock = useRef(false), [back, setBack] = useState(getNickname() || ""), [menu, setMenu] = useState(false);
  const me = snap?.players.findIndex(p => p.id === snap.mySeat) ?? -1, host = !!snap?.players[me]?.host, s = snap?.view, empty = !!snap && !s && me < 0 && !party && net.online;
  useEffect(() => { const mine = getNickname(); if (empty && mine && sitNow(code)) void net.claim(mine).then(err => { if (err) rejectFeedback(err); }); }, [empty]);
  usePreload(!!snap, snap ? poolOf(snap.settings) : []);
  const go = async (a: DyAction) => {
    // 说话不占位子：话还在路上，牌照样能出
    if (a.type === "SAY") { const err = await net.act(a); if (err) rejectFeedback(err); return !err; }
    if (lock.current) return false; lock.current = true; setBusy(true);
    try { const err = await net.act(a); if (err) { cue("bad"); rejectFeedback(err); } return !err; } finally { lock.current = false; setBusy(false); }
  };
  const over = s?.step === "over";
  return <TokenRoomLifecycle socket={net.socket} game="dy" code={code} host={!party && host} party={party} tokenKey={seatKey(code)} buttonClass="dy-btn" actionTarget="#dy-room-actions" mySeatId={snap?.mySeat ?? null} players={snap?.players} inGame={!!s}>
    <Shell code={code} party={party} root={root} stage={!s ? "lobby" : over ? "over" : "play"} live={!!s && !over} tools={snap && !party && s ? <button type="button" className="dy-tool" onClick={() => { cue("sheet"); setMenu(true); }}>房间</button> : null}>
      {snap && !net.online && <p className="dy-offline" role="status">网络断了，正在重连<button type="button" onClick={() => void net.retry()}>重试</button></p>}
      {net.error && <p className="dy-error" role="alert">{net.error}{!snap && <a href="/?game=dy">去开新的一桌</a>}</p>}
      {!snap ? !net.error && <p className="dy-loading" role="status">正在找座位…</p> : !s ? <Lobby snap={snap} me={me} host={host} party={party} net={net} go={go} busy={busy || !net.online}/> : <Table key={code + snap.match} snap={snap} me={me} go={go} busy={busy || !net.online} host={host} party={party}/>}
      {s && me < 0 && !party && <form className="dy-return" onSubmit={e => { e.preventDefault(); if (back.trim()) void net.claim(back.trim()).then(err => { if (err) rejectFeedback(err); }); }}><span>你在旁观</span><input value={back} maxLength={NICKNAME_MAX} aria-label="接回座位的昵称" onChange={e => setBack(e.target.value)}/><button className="dy-btn" disabled={!back.trim()}>接回座位</button></form>}
      {menu && snap && <Sheet title="房间" close={() => setMenu(false)}><p><b>房号 {code}</b><br/>{snap.players.map(p => short(p.name) + (p.host ? "（房主）" : "") + (p.online ? "" : "，离线")).join("、")}</p><p className="dy-tip">断线 45 秒后由电脑代打，回来就能接着玩</p></Sheet>}
      <div id="dy-room-actions" data-open={menu && !party || !s && !party || undefined}/>
    </Shell></TokenRoomLifecycle>;
}
export function Collect(props: { code?: string; token?: string } = {}) {
  const q = new URLSearchParams(location.search), code = props.code ?? q.get("room")?.toUpperCase();
  return code && /^[A-Z0-9]{4,8}$/.test(code) ? <Room code={code} token={props.token}/> : <Entry direct={q.get("new") === "1"} nonce={q.get("launch") ?? ""}/>;
}
