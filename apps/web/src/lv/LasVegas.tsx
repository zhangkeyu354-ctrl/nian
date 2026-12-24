import { Confirm, useReview } from "./Review.tsx";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import "./lv.css";
import "./stage.css";
import { EDITIONS, MODS, MOD_IDS, type EditionId, type ModId } from "../../../../packages/las-vegas/src/engine.ts";
import { LV_MAX, type LvAction, type LvSettings, type LvSnapshot } from "../../../../packages/las-vegas/src/protocol.ts";
import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { getNickname, NICKNAME_MAX, setNickname } from "../nickname.ts";
import { rejectFeedback } from "../feel/index.ts";
import { Card, Dice, Fist, seatStyle } from "./art.tsx";
import { Final } from "./Final.tsx";
import { createRoom, seatKey, useLvRoom, type LvNet } from "./net.ts";
import { Sheet } from "./parts.tsx";
import { Rules } from "./Rules.tsx";
import { primeAudio, cue, isMuted, setMuted } from "./sfx.ts";
import { useStaged, type Banner } from "./stage.ts";
import { Table } from "./Table.tsx";

export function Shell({ code, party, tools, children, stage, root, banner, round, hurry, edition }: { code?: string; party?: boolean; tools?: ReactNode; children: ReactNode; stage: string; root?: RefObject<HTMLElement | null>; banner?: Banner | null; round?: string; hurry?: () => void; edition?: EditionId }) {
  const [leaving, setLeaving] = useState(false);
  const [mute, setMute] = useState(isMuted()), [rules, setRules] = useState(false), own = useRef<HTMLElement>(null), ref = root ?? own;
  // 微信内置浏览器的 100dvh 会比看得见的高，用实际高度；派对房由外壳给 --app-h。
  useEffect(() => {
    if (party) return; const set = () => { const h = Math.round(window.innerHeight); if (h) ref.current?.style.setProperty("--app-h", h + "px"); };
    set(); const late = setTimeout(set, 400); addEventListener("resize", set); window.visualViewport?.addEventListener("resize", set);
    return () => { clearTimeout(late); removeEventListener("resize", set); window.visualViewport?.removeEventListener("resize", set); };
  }, [party]);
  return <main className="lv-app" onPointerDownCapture={primeAudio} ref={ref} data-party={party || undefined} data-lv-stage={stage} data-testid="lv-room" data-code={code}>
    <header className="lv-top">{!party && <a className="lv-tool" href="/" onClick={e => {
      if (!round || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      setLeaving(true);
    }}>‹ 大厅</a>}<h1>拉斯维加斯{round && <small>{round}</small>}</h1>
      <div className="lv-tools">{hurry && <button type="button" className="lv-tool" onClick={hurry}>快进</button>}{tools}<button type="button" className="lv-tool" onClick={() => { cue("card"); setRules(true); }}>规则</button><button type="button" className="lv-tool" aria-pressed={!mute} onClick={() => { setMuted(!mute); setMute(!mute); if (mute) cue("chip"); }}>{mute ? "音效关" : "音效开"}</button></div></header>
    {leaving && <Confirm review={{ title: "要回大厅吗？", detail: `你会离开这桌，其他玩家可以继续。房号是 ${code}，请记好再离开。`, label: "离开这桌" }}
      cancel={() => setLeaving(false)} submit={() => location.assign("/")}/>}
    {children}<div className="lv-layer" aria-hidden="true"><canvas className="lv-bits"/></div>{banner && <BannerView key={banner.id} b={banner}/>}{rules && <Rules close={() => setRules(false)} edition={edition}/>}
  </main>;
}
const BannerView = ({ b }: { b: Banner }) => <div className="lv-banner" data-kind={b.kind} data-win={b.win === undefined ? undefined : b.win ? "yes" : "no"} role="status"><strong>{b.title}</strong>{b.dice && <span className="lv-blacks">{b.dice.map((f, i) => <span key={i}><Dice d={{ o: -1, black: true }} f={f}/></span>)}</span>}{b.fists !== undefined && <Fist n={b.fists} size={38}/>}{b.card && <Card id={b.card} name="" small/>}{b.piles && <span className="lv-opened">{b.piles.map((l, i) => <span key={i} data-got={!i || undefined}>{l.map((v, k) => <i key={k}>{v || "空"}</i>)}</span>)}</span>}{b.text && <span className="lv-say">{b.text}</span>}</div>;

/** 在入口填过昵称的人，进房后直接坐下，不用再填一次。 */
const sitLater = (code: string) => { try { if (getNickname()) sessionStorage.setItem("lv-sit", code); } catch { /* 无痕模式 */ } };
const sitNow = (code: string) => { try { if (sessionStorage.getItem("lv-sit") !== code) return false; sessionStorage.removeItem("lv-sit"); return true; } catch { return false; } };

/** 站长画的封面：竖着用卡片那张，扁的地方用宽的那张。 */
const Board = () => <div className="lv-board" role="img" aria-label="沙漠公路边的拉斯维加斯招牌和骰子"/>;

function Entry({ direct, nonce }: { direct: boolean; nonce: string }) {
  const [name, setName] = useState(getNickname() || ""), [code, setCode] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); setError(""); const r = await createRoom(nonce); setBusy(false); if (r.ok) { sitLater(r.code); location.replace("/?game=lv&room=" + r.code); } else setError(r.error); };
  useEffect(() => { if (direct) void go(); }, []);
  return <Shell stage="entry"><section className="lv-entry"><Board/><div className="lv-form"><p>掷一把骰子，挑一个点数全押进那家赌场。骰子最多的拿走最大的钞票，打平的谁都没有。2 到 8 人，人不够能加电脑。</p>
    <label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" placeholder="你叫什么" onChange={e => setName(e.target.value)}/></label>
    <button type="button" className="lv-btn main" disabled={busy} onClick={() => { if (name.trim()) setNickname(name.trim()); void go(); }}>{busy ? "正在开桌…" : "开一桌"}</button>
    <form className="lv-join" onSubmit={e => { e.preventDefault(); if (name.trim()) setNickname(name.trim()); sitLater(code); location.href = "/?game=lv&room=" + code; }}><input value={code} maxLength={4} aria-label="朋友的房号" placeholder="房号" onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}/><button className="lv-btn" disabled={code.length !== 4}>进朋友的桌</button></form>
    {error && <p className="lv-error" role="alert">{error}</p>}</div></section></Shell>;
}

const Switch = ({ on, off, set, name, text, id }: { on: boolean; off: boolean; set: () => void; name: string; text: string; id?: string }) => <button type="button" role="switch" aria-checked={on} className="lv-switch" data-testid={id} disabled={off} onClick={() => { cue(on ? "drop" : "pick"); set(); }}><i aria-hidden="true"/><span><b>{name}</b><small>{text}</small></span></button>;
export function Lobby({ snap, me, host, party, net, go, busy }: { snap: LvSnapshot; me: number; host: boolean; party: boolean; net: LvNet; go: (a: LvAction) => Promise<boolean>; busy: boolean }) {
  const [name, setName] = useState(getNickname() || ""), [note, setNote] = useState(""), n = snap.players.length, set = snap.settings, e = EDITIONS[set.edition], away = snap.players.find(p => !p.online), why = !n ? "先坐下" : n < 2 ? "再来一个人，或者加电脑" : away ? `等${away.name}回来` : "", off = !host || busy;
  const change = (settings: Partial<LvSettings>) => void go({ type: "SETTINGS", settings }), mod = (m: ModId) => change({ mods: set.mods.includes(m) ? set.mods.filter(x => x !== m) : [...set.mods, m] }), mins = set.edition === "royale" ? 10 + n * 7 : set.edition === "classic" ? 10 + n * 5 : 8 + n * 5;
  const { act, dialog } = useReview(snap, me, busy, go);
  return <section className="lv-lobby">{dialog}<Board/><div className="lv-form">
    {!party && <div className="lv-invite"><span>房号</span><b data-testid="lv-code">{snap.code}</b><button type="button" className="lv-btn" onClick={() => { void navigator.clipboard?.writeText(location.href).then(() => setNote("复制好了，发给朋友"), () => setNote("复制不了，把房号告诉朋友")); }}>复制邀请链接</button>{note && <small role="status">{note}</small>}</div>}
    <ul className="lv-people">{snap.players.map((p, i) => <li key={p.id} data-off={!p.online || undefined} style={seatStyle(i)}><Dice d={{ o: i }} f={i % 6 + 1}/><b>{p.bot ? p.name.replace(/^电脑·/, "") : p.name}</b><small>{p.bot ? "电脑" : !p.online ? "不在线" : p.host ? "房主" : "已到"}</small>
      {host && p.bot && <button type="button" disabled={busy} onClick={() => act({ type: "REMOVE_BOT", target: p.id })}>移走</button>}
      {host && !party && !p.bot && !p.online && !p.host && <button type="button" disabled={busy} onClick={() => act({ type: "KICK_OFFLINE", target: p.id })}>移走</button>}
      {host && !party && !p.bot && p.online && !p.host && <button type="button" disabled={busy} onClick={() => act({ type: "TRANSFER_HOST", target: p.id })}>给房主</button>}</li>)}
      {host && n < LV_MAX && <li className="add"><button type="button" data-testid="lv-add-bot" disabled={busy} onClick={() => void go({ type: "ADD_BOT" })}>＋ 加电脑</button></li>}</ul>
    {me < 0 && !party ? <form className="lv-sit" onSubmit={x => { x.preventDefault(); if (name.trim()) void net.claim(name.trim()).then(err => { if (err) rejectFeedback(err); }); }}><label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" onChange={x => setName(x.target.value)}/></label><button className="lv-btn main" disabled={!net.online || !name.trim() || n >= LV_MAX}>{n >= LV_MAX ? "坐满了" : "坐下"}</button></form> : <>
      <div className="lv-editions" role="group" aria-label="版本">{(Object.keys(EDITIONS) as EditionId[]).map(k => { const x = EDITIONS[k]; return <button type="button" key={k} data-testid={"lv-ed-" + k} aria-pressed={set.edition === k} disabled={off || n > x.max} onClick={() => { cue("pick"); change({ edition: k }); }}><i data-ed={k} aria-hidden="true"/><b>{x.name}</b><small>{x.min}–{x.max} 人</small></button>; })}</div>
      <p className="lv-tip">{e.line}</p>
      {set.edition === "royale" && <><div className="lv-row"><span><b>每轮几家有特别玩法</b><small>{set.tiles ? "放骰子就触发，像猜大小、彩池、包场" : "只比骰子，适合第一次玩"}</small></span><div className="lv-seg" role="group" aria-label="特别玩法数量">{[0, 3, 6].map(v => <button type="button" key={v} data-testid={"lv-tiles-" + v} aria-pressed={set.tiles === v} disabled={off} onClick={() => { cue("pick"); change({ tiles: v }); }}>{v || "不加"}</button>)}</div></div>{!set.tiles && <Switch on={set.cards} off={off} set={() => change({ cards: !set.cards })} name="行动牌" text="每人每轮暗中拿一张，能重掷、收回、平手算赢"/>}</>}
      {set.edition === "new" && <Switch on={set.slot} off={off} set={() => change({ slot: !set.slot })} name="老虎机" text="多一家赌场，哪个点数都收，每个点数只收一次"/>}
      {set.edition === "classic" && <details className="lv-mods" open={set.mods.length > 0 || undefined}><summary>林荫大道扩展<small>{set.mods.length ? `加了 ${set.mods.length} 样` : "没加"}</small></summary>{MOD_IDS.map(m => <Switch key={m} id={"lv-mod-" + m} on={set.mods.includes(m) && n <= MODS[m].max} off={off || n > MODS[m].max} set={() => mod(m)} name={MODS[m].name} text={n > MODS[m].max ? `最多 ${MODS[m].max} 人` : MODS[m].text}/>)}</details>}
      {n <= 4 && <Switch on={set.neutral} off={off} set={() => change({ neutral: !set.neutral })} name="中立骰子" text="人少时场上多一方白骰子，更容易打平"/>}
      <Switch on={set.open} off={off} set={() => change({ open: !set.open })} name="钱摊开放" text={set.open ? "谁有多少钱都看得到" : "钱扣着，打完才亮出来"}/>
      <label className="lv-starter">谁先手<select value={set.starterId ?? ""} disabled={off} onChange={x => change({ starterId: x.target.value || null })}><option value="">随机</option>{snap.players.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <p className="lv-tip">一局约 {mins} 分钟</p></>}</div>
    {(me >= 0 || party) && <footer>{host ? <button type="button" className="lv-btn main" data-testid="lv-start" disabled={busy || !!why} onClick={() => void go({ type: "START" })}>{why || "开始掷骰"}</button> : <p role="status">等房主开始</p>}</footer>}
  </section>;
}

function Room({ code, token }: { code: string; token?: string }) {
  const net = useLvRoom(code, token), root = useRef<HTMLElement>(null), { snap, banner, note, playing, behind, hurry } = useStaged(net.snap, root), party = !!token, [busy, setBusy] = useState(false), lock = useRef(false), [back, setBack] = useState(getNickname() || ""), [menu, setMenu] = useState(false);
  const me = snap?.players.findIndex(p => p.id === snap.mySeat) ?? -1, host = !!snap?.players[me]?.host, s = snap?.view, phase = s?.phase, empty = !!snap && !s && me < 0 && !party && net.online;
  useEffect(() => { const name = getNickname(); if (empty && name && sitNow(code)) void net.claim(name).then(err => { if (err) rejectFeedback(err); }); }, [empty]);
  const go = async (a: LvAction) => {
    if (lock.current) return false; lock.current = true; setBusy(true);
    try { const err = await net.act(a); if (err) { cue("bad"); rejectFeedback(err); } return !err; } finally { lock.current = false; setBusy(false); }
  };
  const wait = busy || !net.online || behind, long = playing && (net.snap?.view?.events.some(e => e.t === "payday") ?? false);
  return <TokenRoomLifecycle socket={net.socket} game="lv" code={code} host={!party && host} party={party} tokenKey={seatKey(code)} buttonClass="lv-btn" actionTarget="#lv-room-actions" mySeatId={snap?.mySeat ?? null} players={snap?.players} inGame={!!s}>
    <Shell code={code} party={party} root={root} banner={banner} stage={phase ?? "lobby"} edition={snap?.settings.edition} hurry={long ? hurry : undefined} round={s && phase !== "over" ? s.round >= s.rounds ? "最后一轮" : `${s.round}／${s.rounds} 轮` : undefined} tools={snap && !long && (!party || s) ? <button type="button" className="lv-tool" onClick={() => setMenu(true)}>{party ? "记录" : "房间"}</button> : null}>
      {snap && !net.online && <p className="lv-offline" role="status">网络断了，正在重连<button type="button" onClick={() => void net.retry()}>重试</button></p>}
      {net.error && <p className="lv-error" role="alert">{net.error}{!snap && <a href="/?game=lv">去开新的一桌</a>}</p>}
      {!snap ? !net.error && <p className="lv-loading" role="status">正在找座位…</p> : !s ? <Lobby snap={snap} me={me} host={host} party={party} net={net} go={go} busy={wait}/> : phase === "over" ? <Final snap={snap} me={me} host={host} party={party} go={go} busy={wait}/> : <Table snap={snap} me={me} go={go} busy={wait} note={note} playing={playing}/>}
      {s && me < 0 && !party && <form className="lv-return" onSubmit={e => { e.preventDefault(); if (back.trim()) void net.claim(back.trim()).then(err => { if (err) rejectFeedback(err); }); }}><span>你在旁观</span><input value={back} maxLength={NICKNAME_MAX} aria-label="接回座位的昵称" onChange={e => setBack(e.target.value)}/><button className="lv-btn" disabled={!back.trim()}>接回座位</button></form>}
      {menu && snap && <Sheet title={party ? "这局的记录" : "房间"} close={() => setMenu(false)}>{!party && <p><b>房号 {code}</b><br/>{snap.players.map(p => p.name + (p.host ? "（房主）" : "") + (p.online ? "" : "，离线")).join("、")}</p>}{s && <><h3>这局的记录</h3><ul className="lv-log">{[...s.log].reverse().map((l, i, a) => <li key={a.length - i}>{(i === 0 || a[i - 1].r !== l.r) && <em>第 {l.r} 轮</em>}<b>{snap.players[l.p]?.name}</b>{l.text}</li>)}{!s.log.length && <li>还没有人动过</li>}</ul></>}<p className="lv-tip">断线 45 秒后由电脑代打，回来就能接着玩</p></Sheet>}
      <div id="lv-room-actions" data-open={menu && !party || !s || undefined}/>
    </Shell></TokenRoomLifecycle>;
}
export function LasVegas(props: { code?: string; token?: string } = {}) {
  const q = new URLSearchParams(location.search), code = props.code ?? q.get("room")?.toUpperCase();
  return code && /^[A-Z0-9]{4,8}$/.test(code) ? <Room code={code} token={props.token}/> : <Entry direct={q.get("new") === "1"} nonce={q.get("launch") ?? ""}/>;
}
