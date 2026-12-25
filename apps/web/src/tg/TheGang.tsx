import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import "./tg.css";
import { exitsFor, fixOpts, FLOWS, LEVELS, MAX, MIN, specialsFit, whyNotFlow, type Exits, type Flow, type Level } from "../../../../packages/the-gang/src/data.ts";
import type { Pace, TgAction, TgSnapshot } from "../../../../packages/the-gang/src/protocol.ts";
import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { getNickname, NICKNAME_MAX, setNickname } from "../nickname.ts";
import { rejectFeedback } from "../feel/index.ts";
import { Face, hue, Pic } from "./bits.tsx";
import { createRoom, seatKey, useTgRoom, type TgNet } from "./net.ts";
import { Confirm, Sheet } from "./parts.tsx";
import { Rules } from "./Rules.tsx";
import { cue, isMuted, primeAudio, setMuted } from "./sfx.ts";
import { Table } from "./Table.tsx";
import { short } from "./words.ts";

function Shell({ code, party, tools, children, stage, root, live }: { code?: string; party?: boolean; tools?: ReactNode; children: ReactNode; stage: string; root?: RefObject<HTMLElement | null>; live?: boolean }) {
  const [leaving, setLeaving] = useState(false), [mute, setMute] = useState(isMuted()), [rules, setRules] = useState(false), own = useRef<HTMLElement>(null), ref = root ?? own;
  // 微信内置浏览器的 100dvh 会比看得见的高，用实际高度；派对房由外壳给 --app-h。
  useEffect(() => {
    if (party) return; const set = () => { const h = Math.round(window.innerHeight); if (h) ref.current?.style.setProperty("--app-h", h + "px"); };
    set(); const late = setTimeout(set, 400); addEventListener("resize", set); window.visualViewport?.addEventListener("resize", set);
    return () => { clearTimeout(late); removeEventListener("resize", set); window.visualViewport?.removeEventListener("resize", set); };
  }, [party]);
  return <main className="tg-app" onPointerDownCapture={primeAudio} ref={ref} data-party={party || undefined} data-tg-stage={stage} data-testid="tg-room" data-code={code}><svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true"><linearGradient id="tg-shine" x1="0" y1="0" x2=".7" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".34"/><stop offset=".45" stopColor="#fff" stopOpacity="0"/><stop offset="1" stopColor="#000" stopOpacity=".26"/></linearGradient></svg>
    <header className="tg-top">{!party && <a className="tg-tool" href="/" onClick={e => { if (!live || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; e.preventDefault(); setLeaving(true); }}>‹ 大厅</a>}<h1>纸牌帮</h1>
      <div className="tg-tools">{tools}<button type="button" className="tg-tool" onClick={() => { cue("sheet"); setRules(true); }}>规则</button><button type="button" className="tg-tool" aria-pressed={!mute} onClick={() => { setMuted(!mute); setMute(!mute); if (mute) cue("chip"); }}>{mute ? "音效关" : "音效开"}</button></div></header>
    {leaving && <Confirm title="要回大厅吗？" text={`你会离开这桌，其他人可以继续，你的位子先由电脑代打。房号是 ${code}，记好了再走，回来还能接着玩。`} yes="离开这桌" no={() => setLeaving(false)} ok={() => location.assign("/")}/>}
    {children}{rules && <Rules close={() => setRules(false)}/>}
  </main>;
}
/** 在入口填过昵称的人，进房后直接坐下，不用再填一次。 */
const sitLater = (code: string) => { try { if (getNickname()) sessionStorage.setItem("tg-sit", code); } catch { /* 无痕模式 */ } };
const sitNow = (code: string) => { try { if (sessionStorage.getItem("tg-sit") !== code) return false; sessionStorage.removeItem("tg-sit"); return true; } catch { return false; } };
const Poster = () => <div className="tg-poster" aria-hidden="true"><Pic n="door"/><Pic n="dial"/><Pic n="wheel" className="tg-wheel"/><span className="tg-mob">{[2, 5, 0, 3, 1].map(i => <Pic key={i} n={"p" + i}/>)}</span></div>;

function Entry({ direct, nonce }: { direct: boolean; nonce: string }) {
  const [name, setName] = useState(getNickname() || ""), [code, setCode] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); setError(""); const r = await createRoom(nonce); setBusy(false); if (r.ok) { sitLater(r.code); location.replace("/?game=tg&room=" + r.code); } else setError(r.error); };
  useEffect(() => { if (direct) void go(); }, []);
  return <Shell stage="entry"><section className="tg-entry"><Poster/><div className="tg-form"><p>一伙人合作的德州扑克。谁也不能说自己的牌，只能靠拿筹码告诉大家自己排第几。排对了金库就开，3 到 10 人，人不够可以加电脑。</p>
    <label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" placeholder="你叫什么" onChange={e => setName(e.target.value)}/></label>
    <button type="button" className="tg-btn main" disabled={busy} onClick={() => { if (name.trim()) setNickname(name.trim()); void go(); }}>{busy ? "正在开桌…" : "开一桌"}</button>
    <form className="tg-join" onSubmit={e => { e.preventDefault(); if (name.trim()) setNickname(name.trim()); sitLater(code); location.href = "/?game=tg&room=" + code; }}><input value={code} maxLength={4} aria-label="朋友的房号" placeholder="房号" onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}/><button className="tg-btn" disabled={code.length !== 4}>进朋友的桌</button></form>
    {error && <p className="tg-error" role="alert">{error}</p>}</div></section></Shell>;
}

const Switch = ({ on, off, set, name, text, id }: { on: boolean; off: boolean; set: () => void; name: string; text: string; id?: string }) => <button type="button" role="switch" aria-checked={on} className="tg-switch" data-testid={id} disabled={off} onClick={() => { cue(on ? "put" : "chip"); set(); }}><span><b>{name}</b><small>{text}</small></span><i aria-hidden="true"/></button>;
const PACES: Record<Pace, [string, string]> = { slow: ["慢慢来", "一轮 5 分钟"], normal: ["正常", "一轮 2 分半"], fast: ["快一点", "一轮 1 分半"] };

function Lobby({ snap, me, host, party, net, go, busy }: { snap: TgSnapshot; me: number; host: boolean; party: boolean; net: TgNet; go: (a: TgAction) => Promise<boolean>; busy: boolean }) {
  const [name, setName] = useState(getNickname() || ""), [note, setNote] = useState(""), [who, setWho] = useState<string | null>(null), [flows, setFlows] = useState(false), [more, setMore] = useState(false), n = snap.players.length, set = snap.settings, away = snap.players.find(p => !p.online), full = Math.max(MIN, n), real = fixOpts(set, full);
  const why = n < MIN ? `还差 ${MIN - n} 个人，能加电脑` : away ? `等${short(away.name)}回来` : whyNotFlow(set.flow, n), off = !host || busy, change = (settings: Partial<TgSnapshot["settings"]>) => void go({ type: "SETTINGS", settings }), special = specialsFit(set.flow), exits = exitsFor(full, real), man = snap.players.find(p => p.id === who);
  const outs: [Exits, string][] = n === 5 || n === 6 ? [["auto", "不放"], ["easy", "放 1 枚，简单些"]] : n === 10 ? [["auto", "3 枚"], ["fewer", "2 枚，难一些"], ["one", "1 枚，最难"]] : n >= 7 ? [["auto", n === 7 ? "1 枚" : "2 枚"], ["fewer", n === 7 ? "不放，难一些" : "1 枚，难一些"]] : [];
  return <section className="tg-lobby"><div className="tg-form">
    {!party && <div className="tg-invite"><span>房号</span><b data-testid="tg-code">{snap.code}</b><button type="button" className="tg-btn" onClick={() => { cue("tap"); void navigator.clipboard?.writeText(location.href).then(() => setNote("复制好了，发给朋友"), () => setNote("复制不了，把房号告诉朋友")); }}>复制邀请链接</button>{note && <small role="status">{note}</small>}</div>}
    <h2>帮派成员<small>{n} / {MAX}</small></h2><ul className="tg-people">{snap.players.map((p, i) => <li key={p.id} data-off={!p.online || undefined} data-me={i === me || undefined} style={hue(i)}><button type="button" disabled={!host || busy || p.id === snap.mySeat || party && !p.bot} aria-label={short(p.name)} onClick={() => { cue("sheet"); setWho(p.id); }}><Face i={i}/><b>{short(p.name)}</b><small>{p.bot ? "电脑" : !p.online ? "不在线" : p.host ? "房主" : i === me ? "你" : "已到"}</small></button></li>)}
      {host && n < MAX && <li className="add"><button type="button" data-testid="tg-add-bot" disabled={busy} onClick={() => { cue("chip"); void go({ type: "ADD_BOT" }); }}><i aria-hidden="true">＋</i><b>加电脑</b><small>随时能走</small></button></li>}</ul>
    {me < 0 && !party ? <form className="tg-sit" onSubmit={x => { x.preventDefault(); if (name.trim()) void net.claim(name.trim()).then(err => { if (err) rejectFeedback(err); }); }}><label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" onChange={x => setName(x.target.value)}/></label><button className="tg-btn main" disabled={!net.online || !name.trim() || n >= MAX}>{n >= MAX ? "坐满了" : "入伙"}</button></form> : <>
      <h2>难度</h2><div className="tg-levels" role="group" aria-label="难度">{(Object.keys(LEVELS) as Level[]).map(k => <button type="button" key={k} data-testid={"tg-level-" + k} aria-pressed={real.level === k} disabled={off || !special && k !== "basic"} onClick={() => { cue("tap"); change({ level: k }); }}><b>{LEVELS[k].name}</b></button>)}</div><p className="tg-tip">{special ? LEVELS[real.level].text : `${FLOWS[set.flow].name}只有基础难度`}</p>
      <button type="button" className="tg-more" data-testid="tg-more" aria-expanded={more} onClick={() => { cue("tap"); setMore(!more); }}>{more ? "收起" : `更多玩法${set.flow !== "texas" || set.jokers || set.vaults || real.tools ? "（已改）" : ""}`}</button>
      {more && <><h2>牌局</h2><button type="button" className="tg-flow" data-testid="tg-flow" onClick={() => { cue("sheet"); setFlows(true); }}><span><b>{FLOWS[set.flow].name}</b><small>{FLOWS[set.flow].text}</small></span><u>{host ? "换一种" : "看看"}</u></button>
        <Switch id="tg-jokers" on={set.jokers} off={off} set={() => change({ jokers: !set.jokers })} name="加两张小丑" text="抽到就从牌堆翻两张留一张，公共牌翻到就叠两张"/>
        <Switch id="tg-vaults" on={set.vaults} off={off} set={() => change({ vaults: !set.vaults })} name="特殊金库" text="要开五座，里面混着两座带锁的，开到会让下一场更难"/>
        <Switch id="tg-tools" on={real.tools} off={off || real.tools !== set.tools || !special || real.level === "adv" || real.level === "pro" || n > 6} set={() => change({ tools: !set.tools })} name="秘密工具" text={n > 6 ? "最多 6 个人能用" : real.level === "adv" || real.level === "pro" || !special ? "只能配德州的基础或神偷难度" : "每人暗发一件，全场只能用一次"}/>
        {outs.length > 0 && <><h2>撤退筹码<small>这局 {exits} 枚</small></h2><div className="tg-seg">{outs.map(([k, t]) => <button type="button" key={k} aria-pressed={real.exits === k} disabled={off} onClick={() => { cue("tap"); change({ exits: k }); }}>{t}</button>)}</div></>}
        <h2>节奏</h2><div className="tg-seg">{(Object.keys(PACES) as Pace[]).map(k => <button type="button" key={k} aria-pressed={set.pace === k} disabled={off} onClick={() => { cue("tap"); change({ pace: k }); }}><b>{PACES[k][0]}</b><small>{PACES[k][1]}</small></button>)}</div></>}</>}</div>
    {(me >= 0 || party) && <footer>{host ? <button type="button" className="tg-btn main" data-tone="gold" data-testid="tg-start" disabled={busy || !!why} onClick={() => { cue("lock"); void go({ type: "START" }); }}>{why || "开始行动"}</button> : <p role="status">{why || "等房主开始"}</p>}</footer>}
    {man && <Sheet title={short(man.name)} close={() => setWho(null)}>{man.bot || !man.online ? <><p>{man.bot ? "这是电脑。有朋友要来，就先请它走。" : "这个人现在不在线。移走以后，想玩要重新进房间坐下。"}</p><button type="button" className="tg-btn main" data-tone="hot" disabled={busy} onClick={() => { void go({ type: man.bot ? "REMOVE_BOT" : "KICK_OFFLINE", target: man.id }); setWho(null); }}>请{short(man.name)}离开</button></> : <><p>把房主给{short(man.name)}以后，设置和开局都由对方来定。</p><button type="button" className="tg-btn main" disabled={busy} onClick={() => { void go({ type: "TRANSFER_HOST", target: man.id }); setWho(null); }}>把房主给{short(man.name)}</button></>}</Sheet>}
    {flows && <Sheet title="选一种牌局" close={() => setFlows(false)}><div className="tg-flows">{(Object.keys(FLOWS) as Flow[]).map(k => { const no = whyNotFlow(k, n); return <button type="button" key={k} data-testid={"tg-flow-" + k} aria-pressed={set.flow === k} disabled={off || !!no} onClick={() => { cue("tap"); change({ flow: k }); setFlows(false); }}><b>{FLOWS[k].name}</b><small>{no || FLOWS[k].text}</small></button>; })}</div></Sheet>}
  </section>;
}

function Room({ code, token }: { code: string; token?: string }) {
  const net = useTgRoom(code, token), root = useRef<HTMLElement>(null), snap = net.snap, party = !!token, [busy, setBusy] = useState(false), lock = useRef(false), [back, setBack] = useState(getNickname() || ""), [menu, setMenu] = useState(false);
  const me = snap?.players.findIndex(p => p.id === snap.mySeat) ?? -1, host = !!snap?.players[me]?.host, s = snap?.view, empty = !!snap && !s && me < 0 && !party && net.online;
  useEffect(() => { const mine = getNickname(); if (empty && mine && sitNow(code)) void net.claim(mine).then(err => { if (err) rejectFeedback(err); }); }, [empty]);
  const go = async (a: TgAction) => {
    if (lock.current) return false; lock.current = true; setBusy(true);
    try { const err = await net.act(a); if (err) { cue("bad"); rejectFeedback(err); } return !err; } finally { lock.current = false; setBusy(false); }
  };
  const over = s?.step === "end";
  return <TokenRoomLifecycle socket={net.socket} game="tg" code={code} host={!party && host} party={party} tokenKey={seatKey(code)} buttonClass="tg-btn" actionTarget="#tg-room-actions" mySeatId={snap?.mySeat ?? null} players={snap?.players} inGame={!!s}>
    <Shell code={code} party={party} root={root} stage={!s ? "lobby" : over ? "over" : "play"} live={!!s && !over} tools={snap && !party && s ? <button type="button" className="tg-tool" onClick={() => { cue("sheet"); setMenu(true); }}>房间</button> : null}>
      {snap && !net.online && <p className="tg-offline" role="status">网络断了，正在重连<button type="button" onClick={() => void net.retry()}>重试</button></p>}
      {net.error && <p className="tg-error" role="alert">{net.error}{!snap && <a href="/?game=tg">去开新的一桌</a>}</p>}
      {!snap ? !net.error && <p className="tg-loading" role="status">正在找座位…</p> : !s ? <Lobby snap={snap} me={me} host={host} party={party} net={net} go={go} busy={busy || !net.online}/> : <Table key={code + snap.match} snap={snap} me={me} go={go} busy={busy || !net.online} host={host} party={party}/>}
      {s && me < 0 && !party && <form className="tg-return" onSubmit={e => { e.preventDefault(); if (back.trim()) void net.claim(back.trim()).then(err => { if (err) rejectFeedback(err); }); }}><span>你在旁观</span><input value={back} maxLength={NICKNAME_MAX} aria-label="接回座位的昵称" onChange={e => setBack(e.target.value)}/><button className="tg-btn" disabled={!back.trim()}>接回座位</button></form>}
      {menu && snap && <Sheet title="房间" close={() => setMenu(false)}><p><b>房号 {code}</b><br/>{snap.players.map(p => short(p.name) + (p.host ? "（房主）" : "") + (p.online ? "" : "，离线")).join("、")}</p><p className="tg-tip">断线 45 秒后由电脑代打，回来就能接着玩</p></Sheet>}
      <div id="tg-room-actions" data-open={menu && !party || !s && !party || undefined}/>
    </Shell></TokenRoomLifecycle>;
}
export function TheGang(props: { code?: string; token?: string } = {}) {
  const q = new URLSearchParams(location.search), code = props.code ?? q.get("room")?.toUpperCase();
  return code && /^[A-Z0-9]{4,8}$/.test(code) ? <Room code={code} token={props.token}/> : <Entry direct={q.get("new") === "1"} nonce={q.get("launch") ?? ""}/>;
}
