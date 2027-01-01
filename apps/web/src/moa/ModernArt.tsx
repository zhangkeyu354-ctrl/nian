import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import "./moa.css";
import { artistOf, MAX, MIN, type Opts } from "../../../../packages/modern-art/src/data.ts";
import { PHRASES, type MoaAction, type MoaSnapshot, type Settings } from "../../../../packages/modern-art/src/protocol.ts";
import type { Pace } from "../../../../packages/modern-art/src/pace.ts";
import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { getNickname, NICKNAME_MAX, setNickname } from "../nickname.ts";
import { rejectFeedback } from "../feel/index.ts";
import { Art, nameOf, Num, SEASON, Sheet, short, tint } from "./bits.tsx";
import { createRoom, seatKey, useMoaRoom, type MoaNet } from "./net.ts";
import { Rules } from "./Rules.tsx";
import { cue, isMuted, primeAudio, setMuted } from "./sfx.ts";
import { Table } from "./Table.tsx";

function Shell({ code, party, children, stage, root, bar }: { code?: string; party?: boolean; children: ReactNode; stage: string; root?: RefObject<HTMLElement | null>; bar?: boolean }) {
  const own = useRef<HTMLElement>(null), ref = root ?? own, [mute, setMute] = useState(isMuted()), [rules, setRules] = useState(false);
  // 微信内置浏览器的 100dvh 会比看得见的高，用实际高度；派对房由外壳给 --app-h。
  useEffect(() => {
    if (party) return; const set = () => { const h = Math.round(window.innerHeight); if (h) ref.current?.style.setProperty("--app-h", h + "px"); };
    set(); const late = setTimeout(set, 400); addEventListener("resize", set); window.visualViewport?.addEventListener("resize", set);
    return () => { clearTimeout(late); removeEventListener("resize", set); window.visualViewport?.removeEventListener("resize", set); };
  }, [party]);
  return <main className="moa-app" onPointerDownCapture={primeAudio} ref={ref} data-party={party || undefined} data-moa-stage={stage} data-testid="moa-room" data-code={code}>
    {bar && <header className="moa-bar">{!party && <a className="moa-btn" href="/">‹ 大厅</a>}<h1>现代艺术</h1><button type="button" className="moa-btn" onClick={() => { cue("sheet"); setRules(true); }}>规则</button><button type="button" className="moa-btn" aria-pressed={!mute} onClick={() => { setMuted(!mute); setMute(!mute); if (mute) cue("bid"); }}>{mute ? "音效关" : "音效开"}</button></header>}
    {children}{rules && <Rules close={() => setRules(false)}/>}</main>;
}
/** 在入口填过昵称的人，进房后直接坐下，不用再填一次。 */
const sitLater = (code: string) => { try { if (getNickname()) sessionStorage.setItem("moa-sit", code); } catch { /* 无痕模式 */ } };
const sitNow = (code: string) => { try { if (sessionStorage.getItem("moa-sit") !== code) return false; sessionStorage.removeItem("moa-sit"); return true; } catch { return false; } };
const Poster = () => <div className="moa-poster" aria-hidden="true"/>;

function Entry({ direct, nonce }: { direct: boolean; nonce: string }) {
  const [name, setName] = useState(getNickname() || ""), [code, setCode] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); setError(""); const r = await createRoom(nonce); setBusy(false); if (r.ok) { sitLater(r.code); location.replace("/?game=moa&room=" + r.code); } else setError(r.error); };
  useEffect(() => { if (direct) void go(); }, []);
  return <Shell stage="entry" bar><section className="moa-entry"><Poster/><div className="moa-form"><p>你手里有画，口袋里有 100 万。轮流把画挂上墙拍卖，五种卖法各有讲究，还要看准哪位画家会红。四季以后钱最多的人赢。</p>
    <label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" placeholder="你叫什么" onChange={e => setName(e.target.value)}/></label>
    <button type="button" className="moa-btn red" disabled={busy} onClick={() => { if (name.trim()) setNickname(name.trim()); void go(); }}>{busy ? "正在开桌…" : "开一桌"}</button>
    <form className="moa-join" onSubmit={e => { e.preventDefault(); if (name.trim()) setNickname(name.trim()); sitLater(code); location.href = "/?game=moa&room=" + code; }}><input value={code} maxLength={4} aria-label="朋友的房号" placeholder="房号" onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}/><button className="moa-btn" disabled={code.length !== 4}>进朋友的桌</button></form>
    {error && <p className="moa-error" role="alert">{error}</p>}</div></section></Shell>;
}
type Choice = { [K in keyof Opts]: [K, string, [Opts[K], string, string][]] }[keyof Opts];
const RULES: Choice[] = [
  ["split", "两个人合卖双拍，钱怎么分", [["second", "归后配的人", "先拿画的人没有钱"], ["even", "两人平分", "单数多的一万给后配的人"]]],
  ["last", "所有人手牌打光的最后一张", [["stop", "不拍，直接收场", "只算张数"], ["sell", "照常拍", "拍完再收场"]]],
  ["zero", "只剩 0 万又轮到定价", [["free", "可以标 0 万", "谁要谁拿走"], ["keep", "画直接归自己", "不问别人"]]],
  ["first", "第一季谁先卖", [["random", "随机", "开局时抽"], ["host", "房主", "从房主开始"]]],
  ["cash", "现金", [["hidden", "各看各的", "打完才公开"], ["open", "全桌公开", "随时能看"]]],
];
const GHOST: Choice[] = [
  ["ghost", "没人的牌", [[false, "不加", "一人 10 张开局"], [true, "加一份", "一人 9 张开局"]]],
  ["ghostBy", "谁决定翻不翻", [["seller", "卖家", "每拍完一件问一次"], ["winner", "买到的人", "每拍完一件问一次"]]],
  ["ghostFree", "没人出价，卖家白拿以后", [[true, "能翻", "照样问"], [false, "不能翻", "直接下一位"]]],
  ["ghostLone", "双拍没配上，卖家白拿以后", [[false, "不能翻", "直接下一位"], [true, "能翻", "照样问"]]],
];
const PACES: [Pace, string, string][] = [["slow", "慢慢来", "加价后等 14 秒"], ["normal", "正常", "加价后等 8 秒"], ["fast", "快一点", "加价后等 5 秒"]];
function Lobby({ snap, me, host, party, net, go, busy }: { snap: MoaSnapshot; me: number; host: boolean; party: boolean; net: MoaNet; go: (a: MoaAction) => Promise<boolean>; busy: boolean }) {
  const [name, setName] = useState(getNickname() || ""), [note, setNote] = useState(""), [who, setWho] = useState<string | null>(null), n = snap.players.length, set = snap.settings, away = snap.players.find(p => !p.online), man = snap.players.find(p => p.id === who);
  const why = away ? `等${short(away.name)}回来` : n < MIN ? "还差 1 个人，能加电脑" : "", off = !host || busy, change = (settings: Partial<Settings>) => { cue("tap"); void go({ type: "SETTINGS", settings }); };
  const row = ([k, t, list]: Choice) => <div className="moa-opt" key={k}><h3>{t}</h3><div className="moa-seg">{list.map(([v, a, b]) => <button type="button" key={String(v)} data-testid={`moa-opt-${k}-${v}`} aria-pressed={set[k] === v} disabled={off} onClick={() => change({ [k]: v })}><b>{a}</b><small>{b}</small></button>)}</div></div>;
  return <section className="moa-lobby"><div className="moa-form">
    {!party && <div className="moa-invite"><span>房号</span><b data-testid="moa-code">{snap.code}</b><button type="button" className="moa-btn" onClick={() => { cue("tap"); void navigator.clipboard?.writeText(location.href).then(() => setNote("复制好了，发给朋友"), () => setNote("复制不了，把房号告诉朋友")); }}>复制邀请链接</button>{note && <small role="status">{note}</small>}</div>}
    <h2>谁来玩<small>{n} / {MAX} 人{n === 2 ? "，两个人时多两个没人的席位" : ""}</small></h2><ul className="moa-people">{snap.players.map((p, i) => <li key={p.id} data-off={!p.online || undefined} style={tint(i)}><button type="button" disabled={!host || busy || p.id === snap.mySeat || party && !p.bot} aria-label={short(p.name)} onClick={() => { cue("sheet"); setWho(p.id); }}><Art id={[0, 13, 27, 40, 55][i]} alt={false}/><b>{short(p.name)}</b><small>{p.bot ? "电脑" : !p.online ? "不在线" : p.host ? "房主" : i === me ? "你" : "已到"}</small></button></li>)}
      {host && n < MAX && <li className="add"><button type="button" data-testid="moa-add-bot" disabled={busy} onClick={() => { cue("hang"); void go({ type: "ADD_BOT" }); }}><i aria-hidden="true">＋</i><b>加电脑</b><small>随时能走</small></button></li>}</ul>
    {me < 0 && !party ? <form className="moa-sit" onSubmit={x => { x.preventDefault(); if (name.trim()) void net.claim(name.trim()).then(err => { if (err) rejectFeedback(err); }); }}><label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" onChange={x => setName(x.target.value)}/></label><button className="moa-btn red" disabled={!net.online || !name.trim() || n >= MAX}>{n >= MAX ? "坐满了" : "坐下"}</button></form> : <>
      <h2>节奏</h2><div className="moa-seg">{PACES.map(([k, a, b]) => <button type="button" key={k} data-testid={"moa-pace-" + k} aria-pressed={set.pace === k} disabled={off} onClick={() => change({ pace: k })}><b>{a}</b><small>{b}</small></button>)}</div>
      <h2>规则选项<small>{host ? "说明书写法不同的地方，你来定" : "由房主来定"}</small></h2>{RULES.map(row)}
      {(n === 3 || set.ghost) && <><h2>三人局可选<small>{n === 3 ? "多一份没人的牌，张数更难猜" : "正好 3 个人时才用得上"}</small></h2>{(set.ghost ? GHOST : GHOST.slice(0, 1)).map(row)}</>}</>}</div>
    {(me >= 0 || party) && <footer>{host ? <button type="button" className="moa-btn red" data-testid="moa-start" disabled={busy || !!why} onClick={() => { cue("turn"); void go({ type: "START" }); }}>{why || "开始"}</button> : <p role="status">{why || "等房主开始"}</p>}</footer>}
    {man && <Sheet title={short(man.name)} close={() => setWho(null)}>{man.bot || !man.online ? <><p>{man.bot ? "这是电脑。有朋友要来，就先请它走。" : "这个人现在不在线。移走以后，想玩要重新进房间坐下。"}</p><button type="button" className="moa-btn red" disabled={busy} onClick={() => { void go({ type: man.bot ? "REMOVE_BOT" : "KICK_OFFLINE", target: man.id }); setWho(null); }}>请{short(man.name)}离开</button></> : <><p>把房主给{short(man.name)}以后，选项和开局都由对方来定。</p><button type="button" className="moa-btn red" disabled={busy} onClick={() => { void go({ type: "TRANSFER_HOST", target: man.id }); setWho(null); }}>把房主给{short(man.name)}</button></>}</Sheet>}
  </section>;
}
function Menu({ snap, code, party, close, say, rules }: { snap: MoaSnapshot; code: string; party: boolean; close: () => void; say: ((n: number) => void) | null; rules: () => void }) {
  const [mute, set] = useState(isMuted()), v = snap.view!, name = (i: number) => i < 0 ? "银行" : short(snap.players[i].name), list = [...v.log].reverse();
  return <Sheet title="菜单" close={close}><div className="moa-two"><button type="button" className="moa-btn" onClick={rules}>规则</button><button type="button" className="moa-btn" aria-pressed={!mute} onClick={() => { setMuted(!mute); set(!mute); if (mute) cue("bid"); }}>{mute ? "音效关" : "音效开"}</button>{!party && <a className="moa-btn" href="/">离开，回大厅</a>}</div>{!party && <p>房号 {code}。离开以后 45 秒由电脑代打，回来能接着玩。</p>}
    {say && <><h3>说句话</h3><div className="moa-talk">{PHRASES.map((x, n) => <button type="button" className="moa-btn" key={x} onClick={() => say(n)}>{x}</button>)}</div></>}
    <h3>成交记录</h3>{list.length ? <ul className="moa-log">{list.map((e, i) => <li key={i} style={tint(artistOf(e.cards[0]))}>{(!i || list[i - 1].season !== e.season) && <h4>{SEASON[e.season]}</h4>}<div><Art id={e.cards[0]} alt={false}/><p><b>{e.cards.map(nameOf).join("和")}</b><small>{e.ghost ? "没人的牌，只算张数" : e.winner === null ? `${name(e.sellers.at(-1)!)}挂出来，收场了，没有卖` : e.price ? `${name(e.winner)}买下，付给${e.pays.map(p => `${name(p.to)} ${p.n} 万`).join("，")}` : `没人要，归${name(e.winner)}`}</small></p>{e.price > 0 && <Num>{e.price}</Num>}</div></li>)}</ul> : <p>还没有成交。</p>}</Sheet>;
}
function Room({ code, token }: { code: string; token?: string }) {
  const net = useMoaRoom(code, token), root = useRef<HTMLElement>(null), snap = net.snap, party = !!token, [busy, setBusy] = useState(false), lock = useRef(false), [back, setBack] = useState(getNickname() || ""), [menu, setMenu] = useState<"" | "menu" | "rules">("");
  const me = snap?.players.findIndex(p => p.id === snap.mySeat) ?? -1, host = !!snap?.players[me]?.host, s = snap?.view, empty = !!snap && !s && me < 0 && !party && net.online;
  useEffect(() => { const mine = getNickname(); if (empty && mine && sitNow(code)) void net.claim(mine).then(err => { if (err) rejectFeedback(err); }); }, [empty]);
  const go = async (a: MoaAction) => {
    // 说话不占位子：话还在路上，照样能出价
    if (a.type === "SAY") { const err = await net.act(a); if (err) rejectFeedback(err); return !err; }
    if (lock.current) return false; lock.current = true; setBusy(true);
    try { const err = await net.act(a); if (err) rejectFeedback(err); return !err; } finally { lock.current = false; setBusy(false); }
  };
  const open = menu === "menu" && !party || !s && !party;
  return <TokenRoomLifecycle socket={net.socket} game="moa" code={code} host={!party && host} party={party} tokenKey={seatKey(code)} buttonClass="moa-btn" actionTarget="#moa-room-actions" mySeatId={snap?.mySeat ?? null} players={snap?.players} inGame={!!s}>
    <Shell code={code} party={party} root={root} stage={!s ? "lobby" : s.step === "over" ? "over" : "play"} bar={!s}>
      {snap && !net.online && <p className="moa-offline" role="status">网络断了，正在重连<button type="button" onClick={() => void net.retry()}>重试</button></p>}
      {net.error && <p className="moa-error" role="alert">{net.error}{!snap && <a href="/?game=moa">去开新的一桌</a>}</p>}
      {!snap ? !net.error && <p className="moa-loading" role="status">正在找座位…</p> : !s ? <Lobby snap={snap} me={me} host={host} party={party} net={net} go={go} busy={busy || !net.online}/> : <Table key={code + snap.match} snap={snap} me={me} go={go} busy={busy || !net.online} host={host} party={party} menu={() => setMenu("menu")}/>}
      {s && me < 0 && !party && <form className="moa-return" onSubmit={e => { e.preventDefault(); if (back.trim()) void net.claim(back.trim()).then(err => { if (err) rejectFeedback(err); }); }}><span>你在旁观</span><input value={back} maxLength={NICKNAME_MAX} aria-label="接回座位的昵称" onChange={e => setBack(e.target.value)}/><button className="moa-btn" disabled={!back.trim()}>接回座位</button></form>}
      {menu === "menu" && snap?.view && <Menu snap={snap} code={code} party={party} close={() => setMenu("")} rules={() => setMenu("rules")} say={me >= 0 && s?.step !== "over" ? n => { void go({ type: "SAY", n }); setMenu(""); } : null}/>}
      {menu === "rules" && <Rules close={() => setMenu("")}/>}
      <div id="moa-room-actions" data-open={open || undefined}/>
    </Shell></TokenRoomLifecycle>;
}
export function ModernArt(props: { code?: string; token?: string } = {}) {
  const q = new URLSearchParams(location.search), code = props.code ?? q.get("room")?.toUpperCase();
  return code && /^[A-Z0-9]{4,8}$/.test(code) ? <Room code={code} token={props.token}/> : <Entry direct={q.get("new") === "1"} nonce={q.get("launch") ?? ""}/>;
}
