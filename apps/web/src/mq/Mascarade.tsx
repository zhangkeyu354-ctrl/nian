import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import "./mq.css";
import { CARDS, MAX, MIN, ROLES, SETS, deck, type Role, type Settings } from "../../../../packages/mascarade/src/data.ts";
import type { MqAction, MqSnapshot } from "../../../../packages/mascarade/src/protocol.ts";
import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { getNickname, NICKNAME_MAX, setNickname } from "../nickname.ts";
import { rejectFeedback } from "../feel/index.ts";
import { Card, guest, images, mask } from "./Face.tsx";
import { createRoom, seatKey, useMqRoom, type MqNet } from "./net.ts";
import { Confirm, Sheet } from "./parts.tsx";
import { Rules } from "./Rules.tsx";
import { buzz, canBuzz, cue, isMuted, primeAudio, setBuzz, setMuted, warmAudio } from "./sfx.ts";
import { Table } from "./Table.tsx";
import { logLine, namer, short } from "./words.ts";

function Shell({ code, party, tools, children, stage, root, live }: { code?: string; party?: boolean; tools?: ReactNode; children: ReactNode; stage: string; root?: RefObject<HTMLElement | null>; live?: boolean }) {
  const [leaving, setLeaving] = useState(false), [rules, setRules] = useState(false), own = useRef<HTMLElement>(null), ref = root ?? own; useEffect(warmAudio, []);
  // 微信内置浏览器的 100dvh 会比看得见的高，用实际高度；派对房由外壳给 --app-h。
  useEffect(() => {
    if (party) return; const set = () => { const h = Math.round(window.innerHeight); if (h) ref.current?.style.setProperty("--app-h", h + "px"); };
    set(); const late = setTimeout(set, 400); addEventListener("resize", set); window.visualViewport?.addEventListener("resize", set);
    return () => { clearTimeout(late); removeEventListener("resize", set); window.visualViewport?.removeEventListener("resize", set); };
  }, [party]);
  return <main className="mq-app" onPointerDownCapture={primeAudio} ref={ref} data-party={party || undefined} data-mq-stage={stage} data-testid="mq-room" data-code={code}>
    <header className="mq-top">{!party && <a className="mq-tool" href="/" onClick={e => { if (!live || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; e.preventDefault(); setLeaving(true); }}>‹ 大厅</a>}<h1>化妆舞会</h1>
      <div className="mq-tools">{tools}<button type="button" className="mq-tool" onClick={() => { cue("tap"); setRules(true); }}>规则</button></div></header>
    {leaving && <Confirm title="要回大厅吗？" text={`你会离开这桌，其他人可以继续，先由电脑替你玩。房号是 ${code}，记好了再走，回来还能接着玩。`} yes="离开这桌" no={() => setLeaving(false)} ok={() => location.assign("/")}/>}
    {children}{rules && <Rules close={() => setRules(false)}/>}
  </main>;
}
/** 在入口填过昵称的人，进房后直接坐下，不用再填一次。 */
const sitLater = (code: string) => { try { if (getNickname()) sessionStorage.setItem("mq-sit", code); } catch { /* 无痕模式 */ } };
const sitNow = (code: string) => { try { if (sessionStorage.getItem("mq-sit") !== code) return false; sessionStorage.removeItem("mq-sit"); return true; } catch { return false; } };
const Poster = () => <div className="mq-poster" aria-hidden="true">{([["king", 0], ["king", 1], ["king", 4]] as [Role, number][]).map(([r, g], i) => <span key={i}><img src={guest(g)} alt=""/><img src={mask(r)} alt=""/></span>)}</div>;

function Entry({ direct, nonce }: { direct: boolean; nonce: string }) {
  const [name, setName] = useState(getNickname() || ""), [code, setCode] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); setError(""); const r = await createRoom(nonce); setBusy(false); if (r.ok) { sitLater(r.code); location.replace("/?game=mq&room=" + r.code); } else setError(r.error); };
  useEffect(() => { if (direct) void go(); }, []);
  return <Shell stage="entry"><section className="mq-entry"><Poster/><div className="mq-form"><p>面具换来换去，没人说得准自己是谁。说一句「我是国王」，没人反对就拿钱；有人说「我才是」，就一起翻开看。先攒到 13 枚金币赢。4 到 12 人，空位能加电脑。</p>
    <label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" placeholder="你叫什么" onChange={e => setName(e.target.value)}/></label>
    <button type="button" className="mq-btn main" disabled={busy} onClick={() => { if (name.trim()) setNickname(name.trim()); void go(); }}>{busy ? "正在开桌…" : "开一桌"}</button>
    <form className="mq-join" onSubmit={e => { e.preventDefault(); if (name.trim()) setNickname(name.trim()); sitLater(code); location.href = "/?game=mq&room=" + code; }}><input value={code} maxLength={4} aria-label="朋友的房号" placeholder="房号" onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}/><button className="mq-btn" disabled={code.length !== 4}>进朋友的桌</button></form>
    {error && <p className="mq-error" role="alert">{error}</p>}</div></section></Shell>;
}

function Lobby({ snap, me, host, party, net, go, busy }: { snap: MqSnapshot; me: number; host: boolean; party: boolean; net: MqNet; go: (a: MqAction) => Promise<boolean>; busy: boolean }) {
  const [name, setName] = useState(getNickname() || ""), [note, setNote] = useState(""), [who, setWho] = useState<string | null>(null), [detail, setDetail] = useState<Role | null>(null), n = snap.players.length, set = snap.settings, away = snap.players.find(p => !p.online), man = snap.players.find(p => p.id === who), off = !host || busy;
  const why = away ? `等${short(away.name)}回来` : snap.problem, change = (settings: Partial<Settings>) => { cue("tap"); void go({ type: "SETTINGS", settings }); }, size = Math.max(MIN, Math.min(MAX, n)), roles = deck(set, size), mids = Math.max(0, roles.length - size);
  const toggle = (r: Role) => change({ custom: set.custom.includes(r) ? set.custom.filter(x => x !== r) : [...set.custom, r] });
  return <section className="mq-lobby"><div className="mq-form">
    {!party && <div className="mq-invite"><span>房号</span><b data-testid="mq-code">{snap.code}</b><button type="button" className="mq-btn" onClick={() => { cue("tap"); void navigator.clipboard?.writeText(location.href).then(() => setNote("复制好了，发给朋友"), () => setNote("复制不了，把房号告诉朋友")); }}>复制邀请链接</button>{note && <small role="status">{note}</small>}</div>}
    <h2>来了谁<small>{n} / {MAX}</small></h2><ul className="mq-people">{snap.players.map((p, i) => <li key={p.id} data-off={!p.online || undefined} data-me={i === me || undefined}><button type="button" disabled={!host || busy || p.id === snap.mySeat || party && !p.bot} aria-label={short(p.name)} onClick={() => { cue("tap"); setWho(p.id); }}><img src={guest(i)} alt=""/><b>{short(p.name)}</b><small>{p.bot ? "电脑" : !p.online ? "不在线" : p.host ? "房主" : i === me ? "你" : "已到"}</small></button></li>)}
      {host && n < MAX && <li className="add"><button type="button" data-testid="mq-add-bot" disabled={busy} onClick={() => { cue("tap"); void go({ type: "ADD_BOT" }); }}><b>加电脑</b><small>随时能请走</small></button></li>}</ul>
    {me < 0 && !party ? <form className="mq-sit" onSubmit={x => { x.preventDefault(); if (name.trim()) void net.claim(name.trim()).then(err => { if (err) rejectFeedback(err); }); }}><label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" onChange={x => setName(x.target.value)}/></label><button className="mq-btn main" disabled={!net.online || !name.trim() || n >= MAX}>{n >= MAX ? "坐满了" : "坐下"}</button></form> : <>
      <h2>面具{!host && <small>房主来选</small>}</h2><div className="mq-seg" role="group" aria-label="用哪套面具">{(["A", "B", "custom"] as const).map(k => <button type="button" key={k} data-testid={"mq-set-" + k} aria-pressed={set.set === k} disabled={off} onClick={() => change({ set: k, ...(k === "custom" && set.set !== "custom" ? { custom: [...new Set(SETS[size][set.set])] } : {}) })}>{k === "custom" ? "自选" : `${k} 套`}</button>)}</div>
      <p className="mq-hint">{set.set === "A" ? "官方 A 套，第一次玩选这个。" : set.set === "B" ? "官方 B 套，变数更多。" : `现在 ${roles.length} 张${set.custom.includes("peasant") ? "（农民算两张）" : ""}。`}{set.set !== "custom" && `${size} 个人用 ${roles.length} 张${mids ? `，${mids} 张放在桌子中间` : ""}。`}</p>
      {set.set === "custom" ? <ul className="mq-choose">{ROLES.map(r => { const early = CARDS[r].min > size; return <li key={r}><button type="button" data-testid={"mq-role-" + r} aria-pressed={set.custom.includes(r)} disabled={off || r === "judge" || early && !set.custom.includes(r)} onClick={() => toggle(r)}><img src={mask(r)} alt=""/><b>{CARDS[r].name}</b><small>{r === "judge" ? "必须有" : early ? `${CARDS[r].min} 人起` : CARDS[r].star ? "带星" : ""}</small></button></li>; })}</ul>
        : <ul className="mq-choose" data-view="">{[...new Set(roles)].map(r => <li key={r}><button type="button" aria-pressed={detail === r} onClick={() => { cue("tap"); setDetail(detail === r ? null : r); }}><img src={mask(r)} alt=""/><b>{CARDS[r].name}</b></button></li>)}</ul>}
      {set.set !== "custom" && <p className="mq-hint" data-detail="">{detail && roles.includes(detail) ? `${CARDS[detail].name}：${CARDS[detail].text}` : "点一张面具看它的本事"}</p>}
      <Switch label="限时" text="一个回合 45 秒，表态 15 秒" on={set.limit} off={off} set={v => change({ limit: v })}/><Switch label="记录亮过的面具" text="打开后，记录里会写亮出来的是谁" on={set.note} off={off} set={v => change({ note: v })}/></>}</div>
    {(me >= 0 || party) && <footer>{host ? <button type="button" className="mq-btn main" data-testid="mq-start" disabled={busy || !!why} onClick={() => { cue("tap"); void go({ type: "START" }); }}>{why || "开始"}</button> : <p role="status">{why || "等房主开始"}</p>}</footer>}
    {man && <Sheet title={short(man.name)} close={() => setWho(null)}>{man.bot || !man.online ? <><p>{man.bot ? "这是电脑。有朋友要来，就先请它走。" : "这个人现在不在线。移走以后，想玩要重新进房间坐下。"}</p><button type="button" className="mq-btn main" disabled={busy} onClick={() => { void go({ type: man.bot ? "REMOVE_BOT" : "KICK_OFFLINE", target: man.id }); setWho(null); }}>请{short(man.name)}离开</button></> : <><p>把房主给{short(man.name)}以后，设置和开局都由对方来定。</p><button type="button" className="mq-btn main" disabled={busy} onClick={() => { void go({ type: "TRANSFER_HOST", target: man.id }); setWho(null); }}>把房主给{short(man.name)}</button></>}</Sheet>}
  </section>;
}
/** 散场：赢家站出来，每个人把最后的面具亮给大家看 */
function Finale({ snap, me, host, party, go, busy }: { snap: MqSnapshot; me: number; host: boolean; party: boolean; go: (a: MqAction) => Promise<boolean>; busy: boolean }) {
  const v = snap.view!, { winners, why } = v.over!, who = namer(snap, me), seats = v.who.map((p, pos) => ({ p, coins: v.coins[pos], role: v.faces[pos]! })).sort((a, b) => Number(winners.includes(b.p)) - Number(winners.includes(a.p)) || b.coins - a.coins), lead = host || !snap.players.find(p => p.host)?.online;
  return <section className="mq-finale" data-testid="mq-finale"><div className="mq-winners" data-many={winners.length > 2 || undefined}>{seats.filter(s => winners.includes(s.p)).map(s => <span key={s.p}><img src={guest(s.p)} alt=""/><i aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <span key={i} style={{ left: `${i * 37 % 92 + 4}%`, animationDelay: `${.25 + i * .13}s` }}/>)}</i></span>)}</div>
    <h2>{winners.map(who).join("、")}赢了</h2><p>{why === "goal" ? "攒到了 13 枚金币" : why === "cheater" ? "骗徒有 10 枚，直接赢" : `${seats.filter(s => !s.coins).map(s => who(s.p)).join("、")}一枚都不剩了，最有钱的赢`}</p>
    <ol>{seats.map(s => <li key={s.p} data-me={s.p === me || undefined}><Card role={s.role}/><b>{who(s.p)}</b><span>{s.coins} 枚</span></li>)}</ol>
    {v.faces.length > v.n && <p className="mq-hint">桌子中间是{v.faces.slice(v.n).map(r => CARDS[r!].name).join("、")}</p>}
    {!party && (lead && me >= 0 ? <div className="mq-row"><button type="button" className="mq-btn main" data-testid="mq-again" disabled={busy} onClick={() => { cue("tap"); void go({ type: "START" }); }}>再来一局</button><button type="button" className="mq-btn" data-testid="mq-lobby" disabled={busy} onClick={() => { cue("tap"); void go({ type: "LOBBY" }); }}>换面具、换人</button></div> : <p role="status">等房主再开一局</p>)}
  </section>;
}
/** 进房后先把这种玩法的图取下来，发牌时就不会一张张冒出来 */
function usePreload(roles: Role[]) { const key = roles.join(); useEffect(() => { if (!key) return; const list = images(roles, 12); let i = 0, live = true; const next = () => { if (!live || i >= list.length) return; const m = new Image(); m.onload = m.onerror = next; m.src = list[i++]; }; const t = setTimeout(() => { for (let k = 0; k < 4; k++) next(); }, 200); return () => { live = false; clearTimeout(t); }; }, [key]); }
const Switch = ({ label, text, on, off, set }: { label: string; text: string; on: boolean; off?: boolean; set: (v: boolean) => void }) => <button type="button" className="mq-switch" role="switch" aria-checked={on} disabled={off} onClick={() => set(!on)}><span><b>{label}</b><small>{text}</small></span><i/></button>;

function Room({ code, token }: { code: string; token?: string }) {
  const net = useMqRoom(code, token), root = useRef<HTMLElement>(null), snap = net.snap, party = !!token, [busy, setBusy] = useState(false), lock = useRef(false), [back, setBack] = useState(getNickname() || ""), [menu, setMenu] = useState(false), [log, setLog] = useState(false), [mute, setMute] = useState(isMuted()), [still, setStill] = useState(!canBuzz());
  const me = snap?.players.findIndex(p => p.id === snap.mySeat) ?? -1, host = !!snap?.players[me]?.host, s = snap?.view, empty = !!snap && !s && me < 0 && !party && net.online;
  useEffect(() => { const mine = getNickname(); if (empty && mine && sitNow(code)) void net.claim(mine).then(err => { if (err) rejectFeedback(err); }); }, [empty]);
  usePreload(s?.roles ?? (snap ? deck(snap.settings, Math.max(MIN, snap.players.length)) : []));
  const go = async (a: MqAction) => {
    if (lock.current) return false; lock.current = true; setBusy(true);
    try { const err = await net.act(a); if (err) { rejectFeedback(err); } return !err; } finally { lock.current = false; setBusy(false); }
  };
  const over = s?.phase === "over", who = snap && namer(snap, me);
  return <TokenRoomLifecycle socket={net.socket} game="mq" code={code} host={!party && host} party={party} tokenKey={seatKey(code)} buttonClass="mq-btn" actionTarget="#mq-room-actions" mySeatId={snap?.mySeat ?? null} players={snap?.players} inGame={!!s}>
    <Shell code={code} party={party} root={root} stage={!s ? "lobby" : over ? "over" : "play"} live={!!s && !over} tools={snap ? <>{s && <button type="button" className="mq-tool" onClick={() => { cue("tap"); setLog(true); }}>记录</button>}<button type="button" className="mq-tool" onClick={() => { cue("tap"); setMenu(true); }}>菜单</button></> : null}>
      {snap && !net.online && <p className="mq-offline" role="status">网络断了，正在重连<button type="button" onClick={() => void net.retry()}>重试</button></p>}
      {net.error && <p className="mq-error" role="alert">{net.error}{!snap && <a href="/?game=mq">去开新的一桌</a>}</p>}
      {!snap ? !net.error && <p className="mq-loading" role="status">正在找座位…</p> : !s ? <Lobby snap={snap} me={me} host={host} party={party} net={net} go={go} busy={busy || !net.online}/> : over ? <Finale snap={snap} me={me} host={host} party={party} go={go} busy={busy || !net.online}/> : <Table key={code + snap.match} snap={snap} me={me} go={go} busy={busy || !net.online}/>}
      {s && me < 0 && !party && <form className="mq-return" onSubmit={e => { e.preventDefault(); if (back.trim()) void net.claim(back.trim()).then(err => { if (err) rejectFeedback(err); }); }}><span>你在旁观</span><input value={back} maxLength={NICKNAME_MAX} aria-label="接回座位的昵称" onChange={e => setBack(e.target.value)}/><button className="mq-btn" disabled={!back.trim()}>接回座位</button></form>}
      {menu && snap && <Sheet title="菜单" close={() => setMenu(false)}><Switch label="音效" text="硬币、换面具、提示声" on={!mute} set={v => { setMuted(!v); setMute(!v); if (v) { primeAudio(); setTimeout(() => cue("tap"), 60); } }}/><Switch label="震动" text="轮到你时轻轻震一下，部分手机没有" on={!still} set={v => { setBuzz(v); setStill(!v); if (v) buzz(30); }}/>{!party && <p><b>房号 {code}</b><br/>{snap.players.map(p => short(p.name) + (p.host ? "（房主）" : "") + (p.online ? "" : "，离线")).join("、")}</p>}<p className="mq-tip">掉线满 45 秒由电脑代打，回来马上还给你</p></Sheet>}
      {log && s && who && <Sheet title="记录" close={() => setLog(false)}>{s.log.length ? <ol className="mq-log">{[...s.log].reverse().map((l, i) => <li key={s.log.length - i} data-k={l.k}><small>{l.turn + 1}</small>{logLine(l, who)}</li>)}</ol> : <p>还没有人动过</p>}</Sheet>}
      <div id="mq-room-actions" data-open={menu && !party || !s && !party || undefined}/>
    </Shell></TokenRoomLifecycle>;
}
export function Mascarade(props: { code?: string; token?: string } = {}) {
  const q = new URLSearchParams(location.search), code = props.code ?? q.get("room")?.toUpperCase();
  return code && /^[A-Z0-9]{4,8}$/.test(code) ? <Room code={code} token={props.token}/> : <Entry direct={q.get("new") === "1"} nonce={q.get("launch") ?? ""}/>;
}
