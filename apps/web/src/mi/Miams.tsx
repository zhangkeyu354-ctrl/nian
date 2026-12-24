import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import "./mi.css";
import { ARTHUR, LEVELS } from "../../../../packages/miams/src/engine.ts";
import { MI_MAX, type MiAction, type MiSettings, type MiSnapshot } from "../../../../packages/miams/src/protocol.ts";
import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { getNickname, NICKNAME_MAX, setNickname } from "../nickname.ts";
import { rejectFeedback } from "../feel/index.ts";
import { CardFace, furOf, Ham, HamShapes, Need } from "./art.tsx";
import { Final } from "./Final.tsx";
import { createRoom, seatKey, useMiRoom, type MiNet } from "./net.ts";
import { Sheet } from "./parts.tsx";
import { Rules } from "./Rules.tsx";
import { cue, isMuted, setMuted } from "./sfx.ts";
import { useStaged, type Banner } from "./stage.ts";
import { Table } from "./Table.tsx";

function Shell({ code, party, tools, children, stage, root, banner, round }: { code?: string; party?: boolean; tools?: ReactNode; children: ReactNode; stage: string; root?: RefObject<HTMLElement | null>; banner?: Banner | null; round?: string }) {
  const [mute, setMute] = useState(isMuted()), [rules, setRules] = useState(false), own = useRef<HTMLElement>(null), ref = root ?? own;
  // 微信内置浏览器的 100dvh 会比看得见的高，用实际高度；派对房由外壳给 --app-h。
  useEffect(() => {
    if (party) return; const set = () => { const h = Math.round(window.innerHeight); if (h) ref.current?.style.setProperty("--app-h", h + "px"); };
    set(); const late = setTimeout(set, 400); addEventListener("resize", set); window.visualViewport?.addEventListener("resize", set);
    return () => { clearTimeout(late); removeEventListener("resize", set); window.visualViewport?.removeEventListener("resize", set); };
  }, [party]);
  return <main className="mi-app" ref={ref} data-party={party || undefined} data-mi-stage={stage} data-testid="mi-room"><HamShapes/>
    <header className="mi-top">{!party && <a className="mi-tool" href="/">‹ 大厅</a>}<h1>美味水果串{round && <small>{round}</small>}</h1>
      <div className="mi-tools">{tools}<button type="button" className="mi-tool" onClick={() => { cue("card"); setRules(true); }}>规则</button><button type="button" className="mi-tool" aria-pressed={!mute} onClick={() => { setMuted(!mute); setMute(!mute); if (mute) cue("yum"); }}>{mute ? "音效关" : "音效开"}</button></div></header>
    {children}<div className="mi-layer" aria-hidden="true"><canvas className="mi-bits"/></div>{banner && <BannerView key={banner.id} b={banner}/>}{rules && <Rules close={() => setRules(false)}/>}
  </main>;
}
const BannerView = ({ b }: { b: Banner }) => <div className="mi-banner" data-kind={b.kind} data-long={b.title.length > 10 || undefined} role="status">{b.card && <CardFace id={b.card} size={24}/>}{b.row !== undefined && <Need row={b.row}/>}<div><strong>{b.title}</strong><span>{b.text}</span></div></div>;

/** 在入口填过昵称的人，进房后直接坐下，不用再填一次。 */
const sitLater = (code: string) => { try { if (getNickname()) sessionStorage.setItem("mi-sit", code); } catch { /* 无痕模式 */ } };
const sitNow = (code: string) => { try { if (sessionStorage.getItem("mi-sit") !== code) return false; sessionStorage.removeItem("mi-sit"); return true; } catch { return false; } };

/** 顶上的海报：几只仓鼠趴在柜台后面，有的已经塞满了。 */
const Marquee = ({ n = 3 }: { n?: number }) => <div className="mi-marquee" data-n={n} aria-hidden="true"><div className="mi-crowd">{Array.from({ length: n }, (_, i) => <span key={i}><Ham fur={furOf(i)} pose={(["look", "idle", "cheer", "chew", "wow"] as const)[i]} full={[1, .2, .6, .9, 0][i]}/></span>)}</div></div>;

function Entry({ direct, nonce }: { direct: boolean; nonce: string }) {
  const [name, setName] = useState(getNickname() || ""), [code, setCode] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); setError(""); const r = await createRoom(nonce); setBusy(false); if (r.ok) { sitLater(r.code); location.replace("/?game=mi&room=" + r.code); } else setError(r.error); };
  useEffect(() => { if (direct) void go(); }, []);
  return <Shell stage="entry"><section className="mi-entry"><div className="mi-marquee mi-hero"><h2 aria-hidden="true">美味<br/>水果串</h2><img src="/assets/mi/hero.svg" alt="" draggable={false}/></div><p>掷骰子凑水果，串成串喂饱你的仓鼠。掷出的叉会让对手划掉格子。1 到 5 人，一个人可以和仓鼠亚瑟比，人不够也能加电脑。</p>
    <label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" placeholder="你叫什么" onChange={e => setName(e.target.value)}/></label>
    <button type="button" className="mi-btn main" disabled={busy} onClick={() => { if (name.trim()) setNickname(name.trim()); void go(); }}>{busy ? "正在支摊子…" : "开一桌"}</button>
    <form className="mi-join" onSubmit={e => { e.preventDefault(); if (name.trim()) setNickname(name.trim()); sitLater(code); location.href = "/?game=mi&room=" + code; }}><input value={code} maxLength={4} aria-label="朋友的房号" placeholder="房号" onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}/><button className="mi-btn" disabled={code.length !== 4}>进朋友的桌</button></form>
    {error && <p className="mi-error" role="alert">{error}</p>}</section></Shell>;
}

function Lobby({ snap, me, host, party, net, go, busy }: { snap: MiSnapshot; me: number; host: boolean; party: boolean; net: MiNet; go: (a: MiAction) => Promise<boolean>; busy: boolean }) {
  const [name, setName] = useState(getNickname() || ""), [note, setNote] = useState(""), n = snap.players.length, set = snap.settings, away = snap.players.find(p => !p.online), alone = n === 1, why = !n ? "先坐下" : away ? `等${away.name}回来` : "";
  const change = (settings: Partial<MiSettings>) => void go({ type: "SETTINGS", settings });
  return <section className="mi-lobby"><Marquee n={Math.max(2, n)}/>
    {!party && <div className="mi-invite"><span>房号</span><b data-testid="mi-code">{snap.code}</b><button type="button" className="mi-btn" onClick={() => { void navigator.clipboard?.writeText(location.href).then(() => setNote("复制好了，发给朋友"), () => setNote("复制不了，把房号告诉朋友")); }}>复制邀请链接</button>{note && <small role="status">{note}</small>}</div>}
    <ul className="mi-people">{snap.players.map((p, i) => <li key={p.id} data-off={!p.online || undefined}><Ham fur={furOf(i)}/><b>{p.name}</b><small>{p.bot ? "电脑" : !p.online ? "不在线" : p.host ? "房主" : "已到"}</small>
      {host && p.bot && <button type="button" disabled={busy} onClick={() => void go({ type: "REMOVE_BOT", target: p.id })}>移走</button>}
      {host && !party && !p.bot && !p.online && !p.host && <button type="button" disabled={busy} onClick={() => void go({ type: "KICK_OFFLINE", target: p.id })}>移走</button>}
      {host && !party && !p.bot && p.online && !p.host && <button type="button" disabled={busy} onClick={() => void go({ type: "TRANSFER_HOST", target: p.id })}>给房主</button>}</li>)}
      {host && n < MI_MAX && <li className="add"><button type="button" data-testid="mi-add-bot" disabled={busy} onClick={() => void go({ type: "ADD_BOT" })}>＋ 加电脑</button></li>}</ul>
    {me < 0 && !party ? <form className="mi-sit" onSubmit={e => { e.preventDefault(); if (name.trim()) void net.claim(name.trim()).then(err => { if (err) rejectFeedback(err); }); }}><label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" onChange={e => setName(e.target.value)}/></label><button className="mi-btn main" disabled={!net.online || !name.trim() || n >= MI_MAX}>{n >= MI_MAX ? "坐满了" : "坐下"}</button></form> : <>
      {alone ? <div className="mi-alone"><Ham fur="arthur"/><div><h2>一个人玩：对手是{ARTHUR}</h2><p>这是官方单人玩法。分数要比亚瑟高才算赢</p></div>
        <div className="mi-seg" role="group" aria-label="亚瑟的饭量">{LEVELS.map((l, v) => <button type="button" key={v} data-testid={"mi-level-" + v} aria-pressed={set.solo === v} disabled={!host || busy} onClick={() => change({ solo: v })}>{l.name}<small>{["容易", "普通", "困难"][v]}</small></button>)}</div><small>{LEVELS[set.solo].cross ? `亚瑟每行先划掉 ${LEVELS[set.solo].cross} 格，直接串后面值钱的` : "亚瑟从空白的记分纸开始"}。想和人玩，等朋友进来，或者点上面加电脑</small></div> : <>
        <button type="button" role="switch" aria-checked={set.sameSheet} className="mi-switch" disabled={!host || busy} onClick={() => change({ sameSheet: !set.sameSheet })}><i aria-hidden="true"/><span><b>{host ? "用同一张记分纸" : set.sameSheet ? "大家用同一张记分纸" : "每人一张不同的记分纸"}</b><small>{set.sameSheet ? "所有人的奖励位置一样，更公平" : host ? "现在每人一张不同的，奖励位置各不一样" : "奖励位置各不一样，房主可以改"}</small></span></button>
        <label className="mi-starter">谁先手<select value={set.starterId ?? ""} disabled={!host || busy} onChange={e => change({ starterId: e.target.value || null })}><option value="">随机</option>{snap.players.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label></>}
      <p className="mi-tip">一局约 {alone ? 15 : 8 + n * 6} 分钟</p>
      <footer>{host ? <button type="button" className="mi-btn main" data-testid="mi-start" disabled={busy || !!why} onClick={() => void go({ type: "START" })}>{why || (alone ? `和${ARTHUR}比一局` : "开始串水果")}</button> : <p role="status">等房主开始</p>}</footer></>}
  </section>;
}

function Room({ code, token }: { code: string; token?: string }) {
  const net = useMiRoom(code, token), root = useRef<HTMLElement>(null), { snap, banner, behind } = useStaged(net.snap, root), party = !!token, [busy, setBusy] = useState(false), lock = useRef(false), [back, setBack] = useState(getNickname() || ""), [menu, setMenu] = useState(false);
  const me = snap?.players.findIndex(p => p.id === snap.mySeat) ?? -1, host = !!snap?.players[me]?.host, s = snap?.view, phase = s?.phase, empty = !!snap && !s && me < 0 && !party && net.online;
  useEffect(() => { const name = getNickname(); if (empty && name && sitNow(code)) void net.claim(name).then(err => { if (err) rejectFeedback(err); }); }, [empty]);
  const go = async (a: MiAction) => {
    if (lock.current) return false; lock.current = true; setBusy(true);
    try { const err = await net.act(a); if (err) { cue("bad"); rejectFeedback(err); } return !err; } finally { lock.current = false; setBusy(false); }
  };
  const wait = busy || !net.online || behind;
  return <TokenRoomLifecycle socket={net.socket} game="mi" code={code} host={!party && host} party={party} tokenKey={seatKey(code)} buttonClass="mi-btn" actionTarget="#mi-room-actions" mySeatId={snap?.mySeat ?? null} players={snap?.players} inGame={!!s}>
    <Shell code={code} party={party} root={root} banner={banner} stage={phase ?? "lobby"} round={s && phase !== "over" ? s.last ? "最后一轮" : `第 ${s.round} 轮` : undefined} tools={snap && (!party || s) ? <button type="button" className="mi-tool" onClick={() => setMenu(true)}>{party ? "记录" : "房间"}</button> : null}>
      {snap && !net.online && <p className="mi-offline" role="status">网络断了，正在重连<button type="button" onClick={() => void net.retry()}>重试</button></p>}
      {net.error && <p className="mi-error" role="alert">{net.error}{!snap && <a href="/?game=mi">去开新的一桌</a>}</p>}
      {!snap ? !net.error && <p className="mi-loading" role="status">正在找座位…</p> : !s ? <Lobby snap={snap} me={me} host={host} party={party} net={net} go={go} busy={wait}/> : phase === "over" ? <Final snap={snap} me={me} host={host} party={party} go={go} busy={wait}/> : <Table snap={snap} me={me} go={go} busy={wait}/>}
      {s && me < 0 && !party && <form className="mi-return" onSubmit={e => { e.preventDefault(); if (back.trim()) void net.claim(back.trim()).then(err => { if (err) rejectFeedback(err); }); }}><span>你在旁观</span><input value={back} maxLength={NICKNAME_MAX} aria-label="接回座位的昵称" onChange={e => setBack(e.target.value)}/><button className="mi-btn" disabled={!back.trim()}>接回座位</button></form>}
      {menu && snap && <Sheet title={party ? "这局的记录" : "房间"} close={() => setMenu(false)}>{!party && <p className="mi-note"><b>房号 {code}</b>{snap.players.map(p => p.name + (p.host ? "（房主）" : "") + (p.online ? "" : "，离线")).join("、")}</p>}{s && <><h3>这局的记录</h3><ul className="mi-log">{[...s.log].reverse().map((l, i, a) => <li key={a.length - i}>{(i === 0 || a[i - 1].r !== l.r) && <em>第 {l.r} 轮</em>}<b>{snap.players[l.p]?.name}</b>{l.text}</li>)}{!s.log.length && <li>还没有人动过</li>}</ul></>}<p className="mi-tip">断线 45 秒后由电脑代打，回来就能接着玩</p></Sheet>}
      <div id="mi-room-actions" data-open={menu && !party || !s || undefined}/>
    </Shell></TokenRoomLifecycle>;
}
export function Miams(props: { code?: string; token?: string } = {}) {
  const q = new URLSearchParams(location.search), code = props.code ?? q.get("room")?.toUpperCase();
  return code && /^[A-Z0-9]{4,8}$/.test(code) ? <Room code={code} token={props.token}/> : <Entry direct={q.get("new") === "1"} nonce={q.get("launch") ?? ""}/>;
}
