import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import "./fc.css";
import { alienCount, DEFAULT, MAX, UNCLEAR, type Settings } from "../../../../packages/first-contact/src/data.ts";
import type { Move, Wish } from "../../../../packages/first-contact/src/engine.ts";
import type { FcAction, FcSnapshot } from "../../../../packages/first-contact/src/protocol.ts";
import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { getNickname, NICKNAME_MAX, setNickname } from "../nickname.ts";
import { rejectFeedback } from "../feel/index.ts";
import { Finale } from "./Finale.tsx";
import { createRoom, seatKey, useFcRoom, type FcNet } from "./net.ts";
import { Seg, Sheet, Switch } from "./parts.tsx";
import { Rules } from "./Rules.tsx";
import { buzz, canBuzz, cue, isMuted, primeAudio, setBuzz, setMuted, warmAudio } from "./sfx.ts";
import { A, Alien, face, Human, Scene } from "./Stage.tsx";
import { Table } from "./Table.tsx";

const short = (n: string) => n.replace(/^电脑·/, "");
function Shell({ code, party, children, stage, root }: { code?: string; party?: boolean; children: ReactNode; stage: string; root?: RefObject<HTMLElement | null> }) {
  const own = useRef<HTMLElement>(null), ref = root ?? own; useEffect(warmAudio, []);
  // 微信内置浏览器的 100dvh 会比看得见的高，用实际高度；派对房由外壳给 --app-h。
  useEffect(() => {
    if (party) return; const set = () => { const h = Math.round(window.innerHeight); if (h) ref.current?.style.setProperty("--app-h", h + "px"); };
    set(); const late = setTimeout(set, 400); addEventListener("resize", set); window.visualViewport?.addEventListener("resize", set);
    return () => { clearTimeout(late); removeEventListener("resize", set); window.visualViewport?.removeEventListener("resize", set); };
  }, [party]);
  return <main className="fc-app" onPointerDownCapture={primeAudio} ref={ref} data-party={party || undefined} data-fc-stage={stage} data-testid="fc-room" data-code={code}>{children}</main>;
}
/** 大厅和入口上面的小舞台：三个外星人站着等 */
const Poster = ({ n = 3, children }: { n?: number; children?: ReactNode }) => <div className="fc-stage fc-poster" data-big data-phase="lobby" aria-hidden="true"><Scene time="day"><div className="fc-ship"><i style={{ backgroundImage: `url(${A}ufo.webp)` }}/><span/></div>{(["r", "b", "g"] as const).slice(0, n).map((c, i) => <Alien key={c} c={c} mood={i === 0 ? "win" : "idle"} spot={n === 1 ? "main" : ["l", "m", "r"][n === 2 ? i * 2 : i]} lag={i * 230}/>)}</Scene>{children}</div>;
const Top = ({ party, rules, menu }: { party?: boolean; rules: () => void; menu?: () => void }) => <header className="fc-top">{!party && <a className="fc-btn" href="/">回大厅</a>}<h1>第一类接触</h1><button type="button" className="fc-btn" onClick={() => { cue("tap"); rules(); }}>规则</button>{menu && <button type="button" className="fc-btn" onClick={() => { cue("tap"); menu(); }}>菜单</button>}</header>;
/** 在入口填过昵称的人，进房后直接坐下，不用再填一次。 */
const sitLater = (code: string) => { try { if (getNickname()) sessionStorage.setItem("fc-sit", code); } catch { /* 无痕模式 */ } };
const sitNow = (code: string) => { try { if (sessionStorage.getItem("fc-sit") !== code) return false; sessionStorage.removeItem("fc-sit"); return true; } catch { return false; } };

function Entry({ direct, nonce }: { direct: boolean; nonce: string }) {
  const [name, setName] = useState(getNickname() || ""), [code, setCode] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false), [rules, setRules] = useState(false);
  const go = async () => { setBusy(true); setError(""); const r = await createRoom(nonce); setBusy(false); if (r.ok) { sitLater(r.code); location.replace("/?game=fc&room=" + r.code); } else setError(r.error); };
  useEffect(() => { if (direct) void go(); }, []);
  return <Shell stage="entry"><div className="fc-page"><Top rules={() => setRules(true)}/><Poster/><section className="fc-form"><p>外星人落在古埃及，只会写星文。地球人指着东西一个字一个字地学，再猜他们想要什么礼物。2 到 7 人，空位能加电脑。</p>
    <label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" placeholder="你叫什么" onChange={e => setName(e.target.value)}/></label>
    <button type="button" className="fc-btn main" disabled={busy} onClick={() => { if (name.trim()) setNickname(name.trim()); void go(); }}>{busy ? "正在开桌" : "开一桌"}</button>
    <form className="fc-join" onSubmit={e => { e.preventDefault(); if (name.trim()) setNickname(name.trim()); sitLater(code); location.href = "/?game=fc&room=" + code; }}><input value={code} maxLength={4} aria-label="朋友的房号" placeholder="房号" onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}/><button className="fc-btn" disabled={code.length !== 4}>进朋友的桌</button></form>
    {error && <p className="fc-error" role="alert">{error}</p>}</section></div>{rules && <Rules close={() => setRules(false)}/>}</Shell>;
}

function Lobby({ snap, me, host, party, net, go, busy }: { snap: FcSnapshot; me: number; host: boolean; party: boolean; net: FcNet; go: (a: FcAction) => Promise<boolean>; busy: boolean }) {
  const [name, setName] = useState(getNickname() || ""), [note, setNote] = useState(""), [who, setWho] = useState<string | null>(null), [more, setMore] = useState(false), n = snap.players.length, set = snap.settings, size = Math.max(2, n), coop = size <= 3, away = snap.players.find(p => !p.online), man = snap.players.find(p => p.id === who), off = !host || busy;
  const stop = away ? `等${short(away.name)}回来` : snap.problem, change = (settings: Partial<Settings>) => { cue("tap"); void go({ type: "SETTINGS", settings }); }, asks = UNCLEAR.filter(u => u.on === "all" || u.on === (coop ? "coop" : "vs")), changed = asks.filter(u => set[u.key] !== DEFAULT[u.key]).length, al = alienCount(set, size);
  return <div className="fc-lobby"><Poster n={al}><p className="fc-cap" data-big>{size} 个人：{al} 个外星人，{size - al} 个地球人</p></Poster><section className="fc-form">
    {!party && <div className="fc-invite"><span>房号</span><b data-testid="fc-code">{snap.code}</b><button type="button" className="fc-btn" onClick={() => { cue("tap"); void navigator.clipboard?.writeText(location.href).then(() => setNote("复制好了，发给朋友"), () => setNote("复制不了，把房号告诉朋友")); }}>复制邀请链接</button>{note && <small role="status">{note}</small>}</div>}
    <h2>来了谁<small>{n}／{MAX}</small></h2><ul className="fc-people">{snap.players.map((p, i) => <li key={p.id} data-off={!p.online || undefined} data-me={i === me || undefined}><button type="button" disabled={!host || busy || p.id === snap.mySeat || party && !p.bot} aria-label={short(p.name)} onClick={() => { cue("tap"); setWho(p.id); }}>{p.wish === "alien" || p.wish !== "human" && i > 3 ? <img src={face((["r", "b", "g"] as const)[i % 3])} alt=""/> : <Human who={i % 4} mood={p.wish === "human" ? 1 : 0}/>}<b>{short(p.name)}</b><small>{p.bot ? "电脑" : !p.online ? "不在线" : p.wish === "alien" ? "想当外星人" : p.wish === "human" ? "想当地球人" : p.host ? "房主" : i === me ? "你" : "已到"}</small></button></li>)}
      {host && n < MAX && <li className="add"><button type="button" data-testid="fc-add-bot" disabled={busy} onClick={() => { cue("tap"); void go({ type: "ADD_BOT" }); }}><b>加电脑</b><small>随时能请走</small></button></li>}</ul>
    {me < 0 && !party ? <form className="fc-sit" onSubmit={x => { x.preventDefault(); if (name.trim()) void net.claim(name.trim()).then(err => { if (err) rejectFeedback(err); }); }}><label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" onChange={x => setName(x.target.value)}/></label><button className="fc-btn main" disabled={!net.online || !name.trim() || n >= MAX}>{n >= MAX ? "坐满了" : "坐下"}</button></form> : <>
      {me >= 0 && <><h2>你想当哪边<small>想当的人多就抽签</small></h2><Seg<"alien" | "human" | "any"> label="wish" options={[["any", "都行"], ["alien", "外星人"], ["human", "地球人"]]} value={snap.players[me].wish ?? "any"} off={busy} set={x => { cue("tap"); void go({ type: "WISH", side: (x === "any" ? null : x) as Wish }); }}/></>}
      {coop ? <><h2>怎么算赢{!host && <small>房主来选</small>}</h2><Seg label="coop" options={[["eight", "9 次机会找 8 件"], ["five", "10 次机会找 5 件"]]} value={set.coop} off={off} set={x => change({ coop: x })}/></>
        : <><h2>外星人要收几件{!host && <small>房主来选</small>}</h2><Seg label="hard" options={[[false, "3 件，快一点"], [true, "5 件，难一点"]]} value={set.hard} off={off} set={x => change({ hard: x })}/><h2>几个外星人</h2><Seg label="aliens" options={[[0, "自动"], [1, "1 个"], [2, "2 个"], [3, "3 个"]] as [Settings["aliens"], string][]} value={set.aliens} off={off} set={x => change({ aliens: x })}/></>}
      <h2>每一步最多想多久</h2><Seg label="clock" options={[[60, "1 分钟"], [90, "1 分半"], [150, "2 分半"], [0, "不限时"]] as [Settings["clock"], string][]} value={set.clock} off={off} set={x => change({ clock: x })}/>
      <Switch label="开场先问一个词" text="每个地球人当面问一个，第一次玩建议打开" on={set.zero} off={off} set={zero => change({ zero })}/>
      <button type="button" className="fc-more" data-testid="fc-more" aria-expanded={more} onClick={() => { cue("tap"); setMore(!more); }}><span><b>说明书没写清的</b><small>{changed ? `改了 ${changed} 条` : `${asks.length} 条，都选好了，想改再点开`}</small></span><i>{more ? "收起" : "展开"}</i></button>
      {more && <ul className="fc-unclear">{asks.map(u => <li key={u.key}><b>{u.ask}</b><Seg label={u.key} options={u.options as readonly (readonly [string | number | boolean, string])[]} value={set[u.key]} off={off} set={x => change({ [u.key]: x } as Partial<Settings>)}/></li>)}</ul>}</>}</section>
    {(me >= 0 || party) && <footer>{host ? <button type="button" className="fc-btn main" data-testid="fc-start" disabled={busy || !!stop} onClick={() => { cue("tap"); void go({ type: "START" }); }}>{stop || "开始"}</button> : <p role="status">{stop || "等房主开始"}</p>}</footer>}
    {man && <Sheet title={short(man.name)} close={() => setWho(null)}>{man.bot || !man.online ? <><p>{man.bot ? "这是电脑。有朋友要来，就先请它走。" : "这个人现在不在线。移走以后，想玩要重新进房间坐下。"}</p><button type="button" className="fc-btn main say" disabled={busy} onClick={() => { void go({ type: man.bot ? "REMOVE_BOT" : "KICK_OFFLINE", target: man.id }); setWho(null); }}>请{short(man.name)}离开</button></> : <><p>把房主给{short(man.name)}以后，设置和开局都由对方来定。</p><button type="button" className="fc-btn main say" disabled={busy} onClick={() => { void go({ type: "TRANSFER_HOST", target: man.id }); setWho(null); }}>把房主给{short(man.name)}</button></>}</Sheet>}
  </div>;
}
/** 进房后先把图取下来，演的时候就不会一张张冒出来 */
function usePreload(items: number[] | undefined) {
  const key = items?.join() ?? "";
  useEffect(() => {
    const list = ["al_r", "al_b", "al_g", "people", "face_r", "face_b", "face_g", "slab", "slab2", "lid", "bench", "ufo", "t0", "t1", "t2", "paper", ...["day", "dusk", "night"].flatMap(t => ["back_" + t, "mid_" + t, "front_" + t]), ...(key ? key.split(",").map(i => "i" + i.padStart(2, "0")) : [])]; let i = 0, live = true;
    const next = () => { if (!live || i >= list.length) return; const m = new Image(); m.onload = m.onerror = next; m.src = A + list[i++] + ".webp"; }, t = setTimeout(() => { for (let k = 0; k < 4; k++) next(); }, 200); return () => { live = false; clearTimeout(t); };
  }, [key]);
}

function Room({ code, token }: { code: string; token?: string }) {
  const net = useFcRoom(code, token), root = useRef<HTMLElement>(null), snap = net.snap, party = !!token, [busy, setBusy] = useState(false), lock = useRef(false), [back, setBack] = useState(getNickname() || ""), [menu, setMenu] = useState(false), [rules, setRules] = useState(false), [mute, setMute] = useState(isMuted()), [still, setStill] = useState(!canBuzz());
  const me = snap?.players.findIndex(p => p.id === snap.mySeat) ?? -1, host = !!snap?.players[me]?.host, s = snap?.view, empty = !!snap && !s && me < 0 && !party && net.online, over = s?.phase === "over";
  useEffect(() => { const mine = getNickname(); if (empty && mine && sitNow(code)) void net.claim(mine).then(err => { if (err) rejectFeedback(err); }); }, [empty]);
  usePreload(s?.items);
  const go = async (a: FcAction) => {
    // 记笔记和“看完了”随时能点，不跟别的操作抢
    if (a.type === "NOTE" || a.type === "READY" && s?.phase !== "tidy") { const err = await net.act(a); if (err && a.type === "NOTE") rejectFeedback(err); return !err; }
    if (lock.current) return false; lock.current = true; setBusy(true);
    try { const err = await net.act(a); if (err) rejectFeedback(err); return !err; } finally { lock.current = false; setBusy(false); }
  };
  const lead = host || !snap?.players.find(p => p.host)?.online;
  return <TokenRoomLifecycle socket={net.socket} game="fc" code={code} host={!party && host} party={party} tokenKey={seatKey(code)} buttonClass="fc-btn" actionTarget="#fc-room-actions" mySeatId={snap?.mySeat ?? null} players={snap?.players} inGame={!!s}>
    <Shell code={code} party={party} root={root} stage={!s ? "lobby" : over ? "over" : "play"}>
      {snap && !net.online && <p className="fc-offline" role="status">网络断了，正在重连<button type="button" onClick={() => void net.retry()}>重试</button></p>}
      {net.error && <p className="fc-error" role="alert">{net.error}{!snap && <a href="/?game=fc">去开新的一桌</a>}</p>}
      {!snap ? !net.error && <p className="fc-loading" role="status">正在找座位</p> : !s ? <div className="fc-page"><Top party={party} rules={() => setRules(true)} menu={() => setMenu(true)}/><Lobby snap={snap} me={me} host={host} party={party} net={net} go={go} busy={busy || !net.online}/></div>
        : over ? <Finale key={snap.match} view={s} names={snap.players.map(p => p.name)}>{!party && (lead && me >= 0 ? <><button type="button" className="fc-btn main" data-testid="fc-lobby" disabled={busy} onClick={() => { cue("tap"); void go({ type: "LOBBY" }); }}>回房间改设置</button><button type="button" className="fc-btn" data-testid="fc-again" disabled={busy} onClick={() => { cue("tap"); void go({ type: "START" }); }}>沿用设置再来</button></> : <p role="status">等房主再开一局</p>)}</Finale>
        : <Table key={code + snap.match} view={s} names={snap.players.map(p => p.name)} left={snap.waiting ? null : snap.left} offline={snap.players.map(p => !p.online)} act={(m: Move) => go(m)} menu={() => { cue("tap"); setMenu(true); }}/>}
      {s && me < 0 && !party && <form className="fc-return" onSubmit={e => { e.preventDefault(); if (back.trim()) void net.claim(back.trim()).then(err => { if (err) rejectFeedback(err); }); }}><span>你在旁观</span><input value={back} maxLength={NICKNAME_MAX} aria-label="接回座位的昵称" onChange={e => setBack(e.target.value)}/><button className="fc-btn" disabled={!back.trim()}>接回座位</button></form>}
      {menu && snap && <Sheet title="菜单" close={() => setMenu(false)}><button type="button" className="fc-btn wide" onClick={() => { cue("tap"); setMenu(false); setRules(true); }}>看规则</button><Switch label="音效" text="外星人说话、揭盖子、提示声" on={!mute} set={v => { setMuted(!v); setMute(!v); if (v) { primeAudio(); setTimeout(() => cue("tap"), 60); } }}/><Switch label="震动" text="轮到你时轻轻震一下，部分手机没有" on={!still} set={v => { setBuzz(v); setStill(!v); if (v) buzz(30); }}/>{!party && <p><b>房号 {code}</b><br/>{snap.players.map(p => short(p.name) + (p.host ? "（房主）" : "") + (p.online ? "" : "，离线")).join("、")}</p>}<p>掉线满 45 秒由电脑代打，回来马上还给你。</p>{!party && <a className="fc-btn wide" href="/">{s && !over && me >= 0 ? "回大厅，先由电脑替你玩" : "回大厅"}</a>}</Sheet>}
      {rules && <Rules close={() => setRules(false)}/>}
      <div id="fc-room-actions" data-open={menu && !party || !s && !party || undefined}/>
    </Shell></TokenRoomLifecycle>;
}
export function FirstContact(props: { code?: string; token?: string } = {}) {
  const q = new URLSearchParams(location.search), code = props.code ?? q.get("room")?.toUpperCase();
  return code && /^[A-Z0-9]{4,8}$/.test(code) ? <Room code={code} token={props.token}/> : <Entry direct={q.get("new") === "1"} nonce={q.get("launch") ?? ""}/>;
}
