import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import "./bw.css";
import "./show.css";
import { DEFAULT, EDITION, MAX, ROLES, TARGETS, UNCLEAR, crew, type Edition, type Role, type Settings } from "../../../../packages/millions/src/data.ts";
import type { BwAction, BwSnapshot } from "../../../../packages/millions/src/protocol.ts";
import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { getNickname, NICKNAME_MAX, setNickname } from "../nickname.ts";
import { rejectFeedback } from "../feel/index.ts";
import { Card, gang, images, scene, skill } from "./Face.tsx";
import { BG } from "./colors.ts";
import { createRoom, seatKey, useBwRoom, type BwNet } from "./net.ts";
import { calm, Confirm, Named, Sheet } from "./parts.tsx";
import { Rules } from "./Rules.tsx";
import { buzz, canBuzz, cue, isMuted, primeAudio, setBuzz, setMuted, warmAudio } from "./sfx.ts";
import { Rain } from "./Show.tsx";
import { Table } from "./Table.tsx";
import { logLine, namer, short, why } from "./words.ts";

function Shell({ code, party, tools, children, stage, root, live, bg, edition }: { code?: string; party?: boolean; tools?: ReactNode; children: ReactNode; stage: string; root?: RefObject<HTMLElement | null>; live?: boolean; bg?: string; edition?: Edition }) {
  const [leaving, setLeaving] = useState(false), [rules, setRules] = useState(false), own = useRef<HTMLElement>(null), ref = root ?? own; useEffect(warmAudio, []);
  // 微信内置浏览器的 100dvh 会比看得见的高，用实际高度；派对房由外壳给 --app-h。
  useEffect(() => {
    if (party) return; const set = () => { const h = Math.round(window.innerHeight); if (h) ref.current?.style.setProperty("--app-h", h + "px"); };
    set(); const late = setTimeout(set, 400); addEventListener("resize", set); window.visualViewport?.addEventListener("resize", set);
    return () => { clearTimeout(late); removeEventListener("resize", set); window.visualViewport?.removeEventListener("resize", set); };
  }, [party]);
  return <main className="bw-app" style={{ "--bg": bg ?? BG.violin } as CSSProperties} onPointerDownCapture={primeAudio} ref={ref} data-party={party || undefined} data-bw-stage={stage} data-testid="bw-room" data-code={code}>
    <header className="bw-top">{!party && <a className="bw-tool" href="/" onClick={e => { if (!live || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; e.preventDefault(); setLeaving(true); }}>‹ 大厅</a>}<h1>百万美金</h1>
      <div className="bw-tools">{tools}<button type="button" className="bw-tool" onClick={() => { cue("tap"); setRules(true); }}>规则</button></div></header>
    {leaving && <Confirm title="要回大厅吗？" text={`你会离开这桌，其他人可以继续，先由电脑替你玩。房号是 ${code}，记好了再走，回来还能接着玩。`} yes="离开这桌" no={() => setLeaving(false)} ok={() => location.assign("/")}/>}
    {children}{rules && <Rules close={() => setRules(false)} edition={edition}/>}
  </main>;
}
/** 在入口填过昵称的人，进房后直接坐下，不用再填一次。 */
const sitLater = (code: string) => { try { if (getNickname()) sessionStorage.setItem("bw-sit", code); } catch { /* 无痕模式 */ } };
const sitNow = (code: string) => { try { if (sessionStorage.getItem("bw-sit") !== code) return false; sessionStorage.removeItem("bw-sit"); return true; } catch { return false; } };
const Poster = () => <div className="bw-poster" aria-hidden="true"><img src={scene("crown")} alt=""/><span>{[0, 7, 4].map(i => <img key={i} src={gang(i)} alt=""/>)}</span></div>;

function Entry({ direct, nonce }: { direct: boolean; nonce: string }) {
  const [name, setName] = useState(getNickname() || ""), [code, setCode] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); setError(""); const r = await createRoom(nonce); setBusy(false); if (r.ok) { sitLater(r.code); location.replace("/?game=bw&room=" + r.code); } else setError(r.error); };
  useEffect(() => { if (direct) void go(); }, []);
  return <Shell stage="entry"><section className="bw-entry"><Poster/><div className="bw-form"><p>一伙人一起干一票。每人暗中选一个身份，撞了身份就一起出局，所以得谈：出钱请人走，或者收钱走人。嘴上说的可以是假的。3 到 9 人，空位能加电脑。</p>
    <label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" placeholder="你叫什么" onChange={e => setName(e.target.value)}/></label>
    <button type="button" className="bw-btn main" disabled={busy} onClick={() => { if (name.trim()) setNickname(name.trim()); void go(); }}>{busy ? "正在开桌…" : "开一桌"}</button>
    <form className="bw-join" onSubmit={e => { e.preventDefault(); if (name.trim()) setNickname(name.trim()); sitLater(code); location.href = "/?game=bw&room=" + code; }}><input value={code} maxLength={4} aria-label="朋友的房号" placeholder="房号" onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}/><button className="bw-btn" disabled={code.length !== 4}>进朋友的桌</button></form>
    {error && <p className="bw-error" role="alert">{error}</p>}</div></section></Shell>;
}

function Lobby({ snap, me, host, party, net, go, busy }: { snap: BwSnapshot; me: number; host: boolean; party: boolean; net: BwNet; go: (a: BwAction) => Promise<boolean>; busy: boolean }) {
  const [name, setName] = useState(getNickname() || ""), [note, setNote] = useState(""), [who, setWho] = useState<string | null>(null), [detail, setDetail] = useState<Role | null>(null), [more, setMore] = useState(false), n = snap.players.length, set = snap.settings, away = snap.players.find(p => !p.online), man = snap.players.find(p => p.id === who), off = !host || busy, e = EDITION[set.edition];
  const stop = away ? `等${short(away.name)}回来` : snap.problem, change = (settings: Partial<Settings>) => { cue("tap"); void go({ type: "SETTINGS", settings }); }, size = Math.max(e.min, Math.min(e.max, n)), roles = crew(set.edition, size), asks = UNCLEAR.filter(u => u.on.includes(set.edition)), changed = asks.filter(u => set[u.key] !== DEFAULT[u.key]).length;
  return <section className="bw-lobby"><div className="bw-form">
    {!party && <div className="bw-invite"><span>房号</span><b data-testid="bw-code">{snap.code}</b><button type="button" className="bw-btn" onClick={() => { cue("tap"); void navigator.clipboard?.writeText(location.href).then(() => setNote("复制好了，发给朋友"), () => setNote("复制不了，把房号告诉朋友")); }}>复制邀请链接</button>{note && <small role="status">{note}</small>}</div>}
    <h2>来了谁<small>{n} / {e.max}</small></h2><ul className="bw-people">{snap.players.map((p, i) => <li key={p.id} data-off={!p.online || undefined} data-me={i === me || undefined}><button type="button" disabled={!host || busy || p.id === snap.mySeat || party && !p.bot} aria-label={short(p.name)} onClick={() => { cue("tap"); setWho(p.id); }}><img src={gang(i)} alt=""/><b>{short(p.name)}</b><small>{p.bot ? "电脑" : !p.online ? "不在线" : p.host ? "房主" : i === me ? "你" : "已到"}</small></button></li>)}
      {host && n < e.max && <li className="add"><button type="button" data-testid="bw-add-bot" disabled={busy} onClick={() => { cue("tap"); void go({ type: "ADD_BOT" }); }}><b>加电脑</b><small>随时能请走</small></button></li>}</ul>
    {me < 0 && !party ? <form className="bw-sit" onSubmit={x => { x.preventDefault(); if (name.trim()) void net.claim(name.trim()).then(err => { if (err) rejectFeedback(err); }); }}><label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" onChange={x => setName(x.target.value)}/></label><button className="bw-btn main" disabled={!net.online || !name.trim() || n >= MAX}>{n >= MAX ? "坐满了" : "坐下"}</button></form> : <>
      <h2>版本{!host && <small>房主来选</small>}</h2><div className="bw-cases">{(["new", "old"] as Edition[]).map(k => <button type="button" key={k} data-testid={"bw-edition-" + k} aria-pressed={set.edition === k} disabled={off} onClick={() => change({ edition: k })}><img src={scene(k === "new" ? "egg" : "vegas")} alt="" style={{ background: BG[k === "new" ? "egg" : "vegas"] }}/><b>{EDITION[k].label}</b><small>{EDITION[k].min}–{EDITION[k].max} 人，{EDITION[k].rounds} 轮，先到 {EDITION[k].goal}M</small><small>{k === "new" ? "抢宝物，钱都堆在桌上" : "抢银行，钱攒得慢"}</small></button>)}</div>
      <h2>{size} 个人用的身份</h2><ul className="bw-cast">{roles.map(r => <li key={r}><button type="button" aria-pressed={detail === r} onClick={() => { cue("tap"); setDetail(detail === r ? null : r); }}><Card role={r}/></button></li>)}</ul><p className="bw-hint">{detail && roles.includes(detail) ? `${ROLES[detail].name}：${skill(detail, set.edition)}` : "点一张看它的本事"}</p>
      <h2>谈判时间</h2><div className="bw-seg" role="group" aria-label="谈判时间">{([60, 120, 180, 0] as const).map(x => <button type="button" key={x} data-testid={"bw-talk-" + x} aria-pressed={set.talk === x} disabled={off} onClick={() => change({ talk: x })}>{x ? `${x / 60} 分钟` : "不限时"}</button>)}</div>
      {set.edition === "old" && <Switch label="不能连着用同一个身份" text={size < 4 ? "4 个人以上才有用" : "说明书里的可选玩法，上一轮的身份会公开"} on={set.fresh} off={off} set={v => change({ fresh: v })}/>}
      <button type="button" className="bw-more" data-testid="bw-more" aria-expanded={more} onClick={() => { cue("tap"); setMore(!more); }}><span><b>说明书没写清的</b><small>{changed ? `改了 ${changed} 条` : `${asks.length} 条，都选好了，想改再点开`}</small></span><i>{more ? "收起" : "展开"}</i></button>
      {more && <ul className="bw-unclear">{asks.map(u => <li key={u.key}><b>{u.ask}</b><div className="bw-seg">{u.options.map(([value, text]) => <button type="button" key={text} aria-pressed={set[u.key] === value} disabled={off} onClick={() => change({ [u.key]: value } as Partial<Settings>)}>{text}</button>)}</div></li>)}</ul>}</>}</div>
    {(me >= 0 || party) && <footer>{host ? <button type="button" className="bw-btn main" data-testid="bw-start" disabled={busy || !!stop} onClick={() => { cue("tap"); void go({ type: "START" }); }}>{stop || "开始"}</button> : <p role="status">{stop || "等房主开始"}</p>}</footer>}
    {man && <Sheet title={short(man.name)} close={() => setWho(null)}>{man.bot || !man.online ? <><p>{man.bot ? "这是电脑。有朋友要来，就先请它走。" : "这个人现在不在线。移走以后，想玩要重新进房间坐下。"}</p><button type="button" className="bw-btn main" disabled={busy} onClick={() => { void go({ type: man.bot ? "REMOVE_BOT" : "KICK_OFFLINE", target: man.id }); setWho(null); }}>请{short(man.name)}离开</button></> : <><p>把房主给{short(man.name)}以后，设置和开局都由对方来定。</p><button type="button" className="bw-btn main" disabled={busy} onClick={() => { void go({ type: "TRANSFER_HOST", target: man.id }); setWho(null); }}>把房主给{short(man.name)}</button></>}</Sheet>}
  </section>;
}
/** 收工：赢家站在钱堆上 */
function Finale({ snap, me, host, party, go, busy }: { snap: BwSnapshot; me: number; host: boolean; party: boolean; go: (a: BwAction) => Promise<boolean>; busy: boolean }) {
  const v = snap.view!, { winners } = v.over!, who = namer(snap, me), rank = v.cash.map((_, p) => p).sort((a, b) => Number(winners.includes(b)) - Number(winners.includes(a)) || v.cash[b] - v.cash[a]), lead = host || !snap.players.find(p => p.host)?.online;
  // 从最后一名往上揭，赢家压轴
  const lost = rank.length - winners.length, gap = Math.min(520, 2800 / Math.max(1, lost)), last = calm() ? 0 : 500 + lost * gap + 650;
  useEffect(() => { if (last) for (let i = 0; i < lost; i++) cue("card", 500 + i * gap); cue("over", last); const t = setTimeout(() => buzz([40, 60, 120]), last); return () => clearTimeout(t); }, []);
  return <section className="bw-finale" data-testid="bw-finale" data-many={v.n > 6 || undefined} style={{ "--last": last + "ms" } as CSSProperties}><Rain n={22} sides/><div className="bw-winners"><i className="bw-rays" aria-hidden="true"/>{winners.map(p => <img key={p} src={gang(p)} alt=""/>)}<span aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <img key={i} src="/assets/bw/wad.webp" alt="" style={{ left: `${[6, 30, 54, 76, 17, 42, 66, 30, 54][i]}%`, bottom: [0, 0, 0, 0, 18, 18, 18, 36, 36][i], animationDelay: `${i * .07}s` }}/>)}</span></div>
    <h2><Named text={winners.map(who).join("、") + "赢了"} names={winners.map(who)}/></h2><p>{why(v)}</p>
    <ol>{rank.map((p, i) => <li key={p} style={{ "--at": (winners.includes(p) ? last + 150 : 500 + (rank.length - 1 - i) * gap) + "ms" } as CSSProperties} data-me={p === me || undefined} data-win={winners.includes(p) || undefined}><img src={gang(p)} alt=""/><b>{who(p)}</b><span>{v.cash[p]}M</span></li>)}</ol>
    {!party && (lead && me >= 0 ? <div className="bw-row"><button type="button" className="bw-btn main" data-testid="bw-again" disabled={busy} onClick={() => { cue("tap"); void go({ type: "START" }); }}>再来一局</button><button type="button" className="bw-btn" data-testid="bw-lobby" disabled={busy} onClick={() => { cue("tap"); void go({ type: "LOBBY" }); }}>换版本、换人</button></div> : <p role="status">等房主再开一局</p>)}
  </section>;
}
/** 进房后先把这种玩法的图取下来，发牌时就不会一张张冒出来 */
function usePreload(roles: Role[], targets: string[]) { const key = roles.join() + targets.join(); useEffect(() => { if (!key) return; const list = images(roles, MAX, targets); let i = 0, live = true; const next = () => { if (!live || i >= list.length) return; const m = new Image(); m.onload = m.onerror = next; m.src = list[i++]; }; const t = setTimeout(() => { for (let k = 0; k < 4; k++) next(); }, 200); return () => { live = false; clearTimeout(t); }; }, [key]); }
const Switch = ({ label, text, on, off, set }: { label: string; text: string; on: boolean; off?: boolean; set: (v: boolean) => void }) => <button type="button" className="bw-switch" role="switch" aria-checked={on} disabled={off} onClick={() => set(!on)}><span><b>{label}</b><small>{text}</small></span><i/></button>;

function Room({ code, token }: { code: string; token?: string }) {
  const net = useBwRoom(code, token), root = useRef<HTMLElement>(null), snap = net.snap, party = !!token, [busy, setBusy] = useState(false), lock = useRef(false), [back, setBack] = useState(getNickname() || ""), [menu, setMenu] = useState(false), [log, setLog] = useState(false), [mute, setMute] = useState(isMuted()), [still, setStill] = useState(!canBuzz());
  const me = snap?.players.findIndex(p => p.id === snap.mySeat) ?? -1, host = !!snap?.players[me]?.host, s = snap?.view, empty = !!snap && !s && me < 0 && !party && net.online;
  useEffect(() => { const mine = getNickname(); if (empty && mine && sitNow(code)) void net.claim(mine).then(err => { if (err) rejectFeedback(err); }); }, [empty]);
  usePreload(snap ? crew(snap.settings.edition, Math.max(3, snap.players.length)) : [], snap ? TARGETS[snap.settings.edition].map(t => t.id) : []);
  const go = async (a: BwAction) => {
    if (lock.current) return false; lock.current = true; setBusy(true);
    try { const err = await net.act(a); if (err) { rejectFeedback(err); } return !err; } finally { lock.current = false; setBusy(false); }
  };
  const over = s?.phase === "over", who = snap && namer(snap, me);
  return <TokenRoomLifecycle socket={net.socket} game="bw" code={code} host={!party && host} party={party} tokenKey={seatKey(code)} buttonClass="bw-btn" actionTarget="#bw-room-actions" mySeatId={snap?.mySeat ?? null} players={snap?.players} inGame={!!s}>
    <Shell code={code} party={party} root={root} stage={!s ? "lobby" : over ? "over" : "play"} live={!!s && !over} edition={snap?.settings.edition} bg={s ? over ? BG.violin : BG[s.target] : undefined} tools={snap ? <>{s && <button type="button" className="bw-tool" onClick={() => { cue("tap"); setLog(true); }}>记录</button>}<button type="button" className="bw-tool" onClick={() => { cue("tap"); setMenu(true); }}>菜单</button></> : null}>
      {snap && !net.online && <p className="bw-offline" role="status">网络断了，正在重连<button type="button" onClick={() => void net.retry()}>重试</button></p>}
      {net.error && <p className="bw-error" role="alert">{net.error}{!snap && <a href="/?game=bw">去开新的一桌</a>}</p>}
      {!snap ? !net.error && <p className="bw-loading" role="status">正在找座位…</p> : !s ? <Lobby snap={snap} me={me} host={host} party={party} net={net} go={go} busy={busy || !net.online}/> : over ? <Finale snap={snap} me={me} host={host} party={party} go={go} busy={busy || !net.online}/> : <Table key={code + snap.match} snap={snap} me={me} go={go} busy={busy || !net.online}/>}
      {s && me < 0 && !party && <form className="bw-return" onSubmit={e => { e.preventDefault(); if (back.trim()) void net.claim(back.trim()).then(err => { if (err) rejectFeedback(err); }); }}><span>你在旁观</span><input value={back} maxLength={NICKNAME_MAX} aria-label="接回座位的昵称" onChange={e => setBack(e.target.value)}/><button className="bw-btn" disabled={!back.trim()}>接回座位</button></form>}
      {menu && snap && <Sheet title="菜单" close={() => setMenu(false)}><Switch label="音效" text="钞票、亮牌、提示声" on={!mute} set={v => { setMuted(!v); setMute(!v); if (v) { primeAudio(); setTimeout(() => cue("tap"), 60); } }}/><Switch label="震动" text="轮到你时轻轻震一下，部分手机没有" on={!still} set={v => { setBuzz(v); setStill(!v); if (v) buzz(30); }}/>{!party && <p><b>房号 {code}</b><br/>{snap.players.map(p => short(p.name) + (p.host ? "（房主）" : "") + (p.online ? "" : "，离线")).join("、")}</p>}<p className="bw-tip">掉线满 45 秒由电脑代打，回来马上还给你</p></Sheet>}
      {log && s && who && <Sheet title="记录" close={() => setLog(false)}>{s.log.length ? <ol className="bw-log">{[...s.log].reverse().map((l, i) => <li key={s.log.length - i} data-k={l.k}><small>{l.round + 1}</small>{logLine(l, s, who)}</li>)}</ol> : <p>还没有记录</p>}</Sheet>}
      <div id="bw-room-actions" data-open={menu && !party || !s && !party || undefined}/>
    </Shell></TokenRoomLifecycle>;
}
export function Millions(props: { code?: string; token?: string } = {}) {
  const q = new URLSearchParams(location.search), code = props.code ?? q.get("room")?.toUpperCase();
  return code && /^[A-Z0-9]{4,8}$/.test(code) ? <Room code={code} token={props.token}/> : <Entry direct={q.get("new") === "1"} nonce={q.get("launch") ?? ""}/>;
}
