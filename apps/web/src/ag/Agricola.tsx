import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import "../fonts/zcool-xiaowei.css";
import "./ag.css";
import { AG_MAX, DECKS, OLD_DECKS, type AgSettings, type AgSnapshot, type Deck, type OldDeck } from "../../../../packages/agricola/src/protocol.ts";
import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { getNickname, NICKNAME_MAX, setNickname } from "../nickname.ts";
import { rejectFeedback } from "../feel/index.ts";
import type { Act } from "./Ask.tsx";
import { picture } from "./Board.tsx";
import { Final } from "./Final.tsx";
import { createRoom, seatKey, useAgRoom, type AgNet } from "./net.ts";
import { Card, SEAT, TEAM, Sheet } from "./parts.tsx";
import { useStaged, type Banner } from "./stage.ts";
import { Table } from "./Table.tsx";
import { cue, isMuted, setMuted } from "./sfx.ts";
import { Rules } from "./Rules.tsx";
import { loadWords, wordsReady } from "./words.ts";

function Shell({ code, party, tools, children, stage, root, banner, rounds }: { code?: string; party?: boolean; tools?: ReactNode; children: ReactNode; stage: string; root?: RefObject<HTMLElement | null>; banner?: Banner | null; rounds?: ReactNode }) {
  const [mute, setMute] = useState(isMuted()), [rules, setRules] = useState(false), own = useRef<HTMLElement>(null), ref = root ?? own;
  // 微信内置浏览器的 100dvh 会比看得见的高，用实际高度；派对房由外壳给 --app-h。
  useEffect(() => {
    if (party) return; const set = () => { const h = Math.round(window.innerHeight); if (h) ref.current?.style.setProperty("--app-h", h + "px"); };
    set(); const late = setTimeout(set, 400); addEventListener("resize", set); window.visualViewport?.addEventListener("resize", set);
    return () => { clearTimeout(late); removeEventListener("resize", set); window.visualViewport?.removeEventListener("resize", set); };
  }, [party]);
  return <main className="ag-app" ref={ref} data-party={party || undefined} data-ag-stage={stage} data-testid="ag-room">
    <header className="ag-top">{!party && <a className="ag-tool" href="/">‹ 大厅</a>}<h1>农场主{code && !party && <small>{code}</small>}</h1>{rounds}
      <div className="ag-tools">{tools}<button type="button" className="ag-tool" onClick={() => { cue("card"); setRules(true); }}>规则</button><button type="button" className="ag-tool" aria-pressed={!mute} onClick={() => { setMuted(!mute); setMute(!mute); if (mute) cue("turn"); }}>{mute ? "音效关" : "音效开"}</button></div></header>
    {children}<div className="ag-layer" aria-hidden="true"><canvas className="ag-bits"/></div>
    {banner && <div key={banner.id} className="ag-banner" data-kind={banner.kind} role="status" style={banner.color ? { ["--seat" as string]: banner.color } : undefined}>{banner.space && <span className="ag-space-card" style={picture(banner.space)}/>}{banner.card && <Card id={banner.card} big/>}<strong>{banner.title}</strong>{banner.text && <span>{banner.text}</span>}</div>}
    {rules && <Rules close={() => setRules(false)}/>}
  </main>;
}
/** 在入口填过昵称的人，进房后直接坐下，不用再填一次。 */
const sitLater = (code: string) => { try { if (getNickname()) sessionStorage.setItem("ag-sit", code); } catch { /* 无痕模式 */ } };
const sitNow = (code: string) => { try { if (sessionStorage.getItem("ag-sit") !== code) return false; sessionStorage.removeItem("ag-sit"); return true; } catch { return false; } };
/** 门口的小农场：图、行、列，后面两个数是在格子里挪一点（占格宽的百分比）和大小。 */
const YARD: [string, number, number, number?, number?, number?][] = [["house-wood", 0, 0], ["house-wood-2", 1, 0], ["barn-red", 0, 1, 12, 0, .82], ["crop-vegetable-3", 0, 2], ["crop-grain-4", 1, 1], ["crop-grain-3", 1, 2], ["fence-h-red", 0, 3], ["fence-h-red", 0, 4], ["fence-v-red", 0, 3], ["fence-v-red", 1, 3], ["fence-v-red", 0, 5], ["fence-v-red", 1, 5], ["sheep", 0, 3, 8, 10, .5], ["sheep", 0, 4, -20, 34, .5], ["cattle", 1, 4, 6, 12, .54], ["farmer-blue", 1, 3, -2, 22, .5], ["fence-h-red", 2, 3], ["fence-h-red", 2, 4]];
const Gate = () => <div className="ag-gate" aria-hidden="true"><div className="ag-land">{YARD.map(([k, r, c, x = 0, y = 0, size = 1], i) => { const edge = k.startsWith("fence-"); return <span key={i} className={edge ? "ag-edge" : "ag-tile"} data-dir={edge ? k[6].toUpperCase() : undefined} style={{ "--r": r, "--c": c, zIndex: r * 2 + (k.startsWith("fence-h") ? 2 : 3) } as CSSProperties}><i className="ag-prop" style={{ backgroundImage: `url("/assets/agricola/stage/${k}.webp")`, transform: `translate(${x / 1.4}%, ${y / 1.4}%) scale(${size})` }}/></span>; })}</div><b>农场主</b></div>;

function Entry({ direct, nonce }: { direct: boolean; nonce: string }) {
  const [name, setName] = useState(getNickname() || ""), [code, setCode] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); setError(""); const r = await createRoom(nonce); setBusy(false); if (r.ok) { sitLater(r.code); location.replace("/?game=ag&room=" + r.code); } else setError(r.error); };
  useEffect(() => { if (direct) void go(); }, []);
  return <Shell stage="entry"><section className="ag-entry"><Gate/>
    <p>十四轮里犁田、盖房、养牲口、添人口，六次收获都要喂饱一家人。1 到 6 人，人不够可以加电脑。</p>
    <label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" placeholder="你叫什么" onChange={e => setName(e.target.value)}/></label>
    <button type="button" className="ag-btn main" disabled={busy} onClick={() => { if (name.trim()) setNickname(name.trim()); void go(); }}>{busy ? "正在开门…" : "开一桌"}</button>
    <form className="ag-join" onSubmit={e => { e.preventDefault(); if (name.trim()) setNickname(name.trim()); sitLater(code); location.href = "/?game=ag&room=" + code; }}><input value={code} maxLength={4} aria-label="朋友的房号" placeholder="房号" onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}/><button className="ag-btn" disabled={code.length !== 4}>进朋友的桌</button></form>
    {error && <p className="ag-error" role="alert">{error}</p>}
  </section></Shell>;
}

const OLD_NAME = { CWM: "世锦赛", CFL: "法兰德斯" };
type Toggle = "parents" | "seasons" | "moor" | "balance" | "draftParents" | "choose7" | "snake" | "team" | "water";
function Lobby({ snap, me, host, party, net, go, busy }: { snap: AgSnapshot; me: number; host: boolean; party: boolean; net: AgNet; go: Act; busy: boolean }) {
  const [name, setName] = useState(getNickname() || ""), [note, setNote] = useState(""), n = snap.players.length, set = snap.settings, alone = n === 1, away = snap.players.find(p => !p.online);
  const change = (settings: Partial<AgSettings>) => { cue("tap"); void go({ t: "SETTINGS", settings }); }, team = set.team && n === 4, why = !n ? "先坐下" : set.team && n !== 4 ? "组队要正好 4 个人" : away ? `等${away.name}回来` : "";
  const line = (k: Toggle, title: string, text: string, sub?: boolean) => <button type="button" role="switch" aria-checked={set[k]} key={k} className="ag-switch" data-sub={sub || undefined} disabled={!host || busy} onClick={() => change({ [k]: !set[k] })}><i aria-hidden="true"/><span><b>{title}</b><small>{text}</small></span></button>;
  return <section className="ag-lobby"><Gate/>
    {!party && <div className="ag-invite"><span>房号</span><b data-testid="ag-code">{snap.code}</b><button type="button" className="ag-btn" onClick={() => { void navigator.clipboard?.writeText(location.href).then(() => setNote("复制好了，发给朋友"), () => setNote("复制不了，把房号告诉朋友")); }}>复制邀请链接</button>{note && <small role="status">{note}</small>}</div>}
    <ul className="ag-people-list">{snap.players.map((p, i) => <li key={p.id} style={{ ["--seat" as string]: SEAT[i] }} data-off={!p.online || undefined}><b>{team && <i className="ag-team">{TEAM[i === 0 || i === set.mate ? 0 : 1]}</i>}{p.name}</b><small>{p.bot ? "电脑" : !p.online ? "不在线" : p.host ? "房主" : "已到"}</small>
      {host && p.bot && <button type="button" disabled={busy} onClick={() => void go({ t: "REMOVE_BOT", target: p.id })}>移走</button>}
      {host && !party && !p.bot && !p.online && !p.host && <button type="button" disabled={busy} onClick={() => void go({ t: "KICK_OFFLINE", target: p.id })}>移走</button>}
      {host && !party && !p.bot && p.online && !p.host && <button type="button" disabled={busy} onClick={() => void go({ t: "TRANSFER_HOST", target: p.id })}>给房主</button>}</li>)}
      {host && n < AG_MAX && <li className="add"><button type="button" data-testid="ag-add-bot" disabled={busy} onClick={() => void go({ t: "ADD_BOT" })}>＋ 加电脑</button></li>}</ul>
    {me < 0 && !party ? <form className="ag-sit" onSubmit={e => { e.preventDefault(); if (name.trim()) void net.claim(name.trim()).then(err => { if (err) rejectFeedback(err); }); }}><label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" onChange={e => setName(e.target.value)}/></label><button className="ag-btn main" disabled={!net.online || !name.trim() || n >= AG_MAX}>{n >= AG_MAX ? "坐满了" : "坐下"}</button></form> : <>
      <h2>玩哪一版</h2>
      <div className="ag-seg" role="group" aria-label="版本"><button type="button" data-testid="ag-family" aria-pressed={set.family} disabled={!host || busy} onClick={() => change({ family: true })}>不发手牌</button><button type="button" data-testid="ag-full" aria-pressed={!set.family} disabled={!host || busy} onClick={() => change({ family: false })}>发手牌</button></div>
      <p className="ag-tip">{set.family ? "第一次玩选这个，少读很多字" : "每人 7 张职业、7 张小改良"}。一局约 {alone ? 30 : 30 * n} 分钟</p>
      {!set.family && <><h2>用哪些牌</h2><div className="ag-seg" role="group" aria-label="新版还是旧版"><button type="button" aria-pressed={!set.old} disabled={!host || busy} onClick={() => change({ old: false })}>新版</button><button type="button" data-testid="ag-old" aria-pressed={set.old} disabled={!host || busy} onClick={() => change({ old: true })}>旧版</button></div>
        {set.old ? <><div className="ag-seg" role="group" aria-label="旧版牌组">{OLD_DECKS.map(d => <button type="button" key={d} aria-pressed={set.oldDecks.includes(d)} disabled={!host || busy || set.oldDecks.length === 1 && set.oldDecks[0] === d} onClick={() => change({ oldDecks: set.oldDecks.includes(d) ? set.oldDecks.filter(x => x !== d) : [...set.oldDecks, d] as OldDeck[] })}>{OLD_NAME[d]}</button>)}</div><p className="ag-tip">旧版的牌按新版规则打，不能和沼泽、父母、四季一起用</p></> : <div className="ag-seg" role="group" aria-label="牌组">{DECKS.map(d => <button type="button" key={d} aria-pressed={set.decks.includes(d)} disabled={!host || busy || set.decks.length === 1 && set.decks[0] === d} onClick={() => change({ decks: set.decks.includes(d) ? set.decks.filter(x => x !== d) : [...set.decks, d].sort() as Deck[] })}>{d}</button>)}</div>}
        {alone ? line("choose7", "自己挑起手牌", "多发一些，留下 7 张职业和 7 张小改良") : <label className="ag-first-pick">起手牌<select value={set.draft} disabled={!host || busy} onChange={e => change({ draft: Number(e.target.value) as 0 })}><option value={0}>直接发 7 张</option>{[7, 8, 9, 10].map(x => <option key={x} value={x}>轮抽，每包 {x} 张</option>)}</select></label>}</>}
      <h2>加点变化</h2>
      {n > 1 && line("team", "两人一队", n === 4 ? "队友能替对方盖房围栏。每一项按两人里低的那个算分" : "正好 4 个人时才能开局")}{team && <button type="button" className="ag-btn" disabled={!host || busy} data-testid="ag-swap" onClick={() => change({ mate: (set.mate % 3 + 1) as 1 })}>换一种分队</button>}
      {line("water", "灌溉", "挖水渠、种果树、酿苹果酒、建磨坊。只能不发手牌玩，也不和别的扩展混用")}
      {line("moor", "沼泽农夫", "农场里有林地和沼泽，冬天要烧燃料取暖，还能养马")}{set.moor && line("balance", "沼泽平衡规则", "调整开局和强弱牌", true)}
      {line("parents", "父母", "每家有一位父亲和一位母亲，开局能力不同")}{set.parents && !alone && line("draftParents", "从几对父母里选", "不开就随机发", true)}
      {line("seasons", "四季", "每一轮换一个季节，多一格当季行动")}
      {!alone && <>{line("snake", "第一轮蛇形出手", "第二个人倒着走，后手不吃亏")}<label className="ag-first-pick">谁先手<select value={set.starterId ?? ""} disabled={!host || busy} onChange={e => change({ starterId: e.target.value || null })}><option value="">随机</option>{snap.players.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label></>}
      <footer>{host ? <button type="button" className="ag-btn main" data-testid="ag-start" disabled={busy || !!why} onClick={() => void go({ t: "START" })}>{why || (alone ? "一个人开始" : "下地干活")}</button> : <p role="status">等房主开始</p>}</footer></>}
  </section>;
}

function Room({ code, token }: { code: string; token?: string }) {
  const net = useAgRoom(code, token), root = useRef<HTMLElement>(null), { snap, banner, behind } = useStaged(net.snap, root), party = !!token, [busy, setBusy] = useState(false), lock = useRef(false), [back, setBack] = useState(getNickname() || ""), [menu, setMenu] = useState(false), [words, setWords] = useState(wordsReady() ? "ok" : "");
  const me = snap?.players.findIndex(p => p.id === snap.mySeat) ?? -1, host = !!snap?.players[me]?.host, over = !!snap?.view?.over, empty = !!snap && !snap.view && me < 0 && !party && net.online;
  const read = () => { setWords(""); void loadWords().then(() => setWords("ok"), () => setWords("bad")); };
  useEffect(read, []);
  useEffect(() => { const name = getNickname(); if (empty && name && sitNow(code)) void net.claim(name).then(err => { if (err) rejectFeedback(err); }); }, [empty]);
  const go: Act = async a => {
    if (lock.current) return false; lock.current = true; setBusy(true);
    try { const err = await net.act(a); if (err) { cue("bad"); rejectFeedback(/[\u4e00-\u9fa5]/.test(err) ? err : "这一步走不了，换个做法试试"); } return !err; } finally { lock.current = false; setBusy(false); }
  };
  const wait = busy || !net.online || behind, slow = snap?.slow.find(i => i !== me);
  return <TokenRoomLifecycle socket={net.socket} game="ag" code={code} host={!party && host} party={party} tokenKey={seatKey(code)} buttonClass="ag-btn" actionTarget="#ag-room-actions" mySeatId={snap?.mySeat ?? null} players={snap?.players} inGame={!!snap?.view}>
    <Shell code={code} party={party} root={root} banner={banner} stage={over ? "over" : snap?.view ? "play" : "lobby"} tools={!party && snap ? <button type="button" className="ag-tool" onClick={() => setMenu(true)}>房间</button> : null}>
      {snap && !net.online && <p className="ag-offline" role="status">网络断了，正在重连<button type="button" onClick={() => void net.retry()}>重试</button></p>}
      {net.error && <p className="ag-error" role="alert">{net.error}{!snap && <a href="/?game=ag">去开新的一桌</a>}</p>}
      {snap?.view && !over && slow !== undefined && me >= 0 && <p className="ag-offline">{snap.players[slow].name}很久没动了<button type="button" disabled={busy} onClick={() => void go({ t: "TAKEOVER", target: snap.players[slow].id })}>让电脑代走</button></p>}
      {!snap ? !net.error && <p className="ag-loading" role="status">正在进门…</p> : !snap.view ? <Lobby snap={snap} me={me} host={host} party={party} net={net} go={go} busy={wait}/>
        : words !== "ok" ? <p className="ag-loading" role="status">{words === "bad" ? <>卡牌文字没取到<button type="button" className="ag-btn" onClick={read}>再试一次</button></> : "正在读卡牌…"}</p>
        : over ? <Final snap={snap} me={me} host={host} party={party} act={go} busy={wait}/> : <Table snap={snap} me={me} act={go} busy={wait} net={net}/>}
      {snap?.view && me < 0 && !party && <form className="ag-back" onSubmit={e => { e.preventDefault(); if (back.trim()) void net.claim(back.trim()).then(err => { if (err) rejectFeedback(err); }); }}><span>你在旁观</span><input value={back} maxLength={NICKNAME_MAX} aria-label="接回座位的昵称" onChange={e => setBack(e.target.value)}/><button className="ag-btn" disabled={!back.trim()}>接回座位</button></form>}
      {menu && snap && <Sheet title="房间" close={() => setMenu(false)}><p className="ag-note"><b>房号 {code}</b>{snap.players.map(p => p.name + (p.host ? "（房主）" : "") + (p.online ? "" : "，离线")).join("、")}</p><p className="ag-tip">断线 45 秒后由电脑代打，回来就能接着玩</p></Sheet>}
      <div id="ag-room-actions" data-open={menu || !snap?.view || undefined}/>
    </Shell></TokenRoomLifecycle>;
}
export function Agricola(props: { code?: string; token?: string } = {}) {
  const q = new URLSearchParams(location.search), code = props.code ?? q.get("room")?.toUpperCase();
  return code && /^[A-Z0-9]{4,8}$/.test(code) ? <Room code={code} token={props.token}/> : <Entry direct={q.get("new") === "1"} nonce={q.get("launch") ?? ""}/>;
}
