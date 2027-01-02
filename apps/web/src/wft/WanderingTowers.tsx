import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import "./wft.css";
import { alone, MAX, modeFor, PACKS, spell, usable, type Opts } from "../../../../packages/wandering-towers/src/data.ts";
import { PHRASES, type Settings, type WftAction, type WftSnapshot } from "../../../../packages/wandering-towers/src/protocol.ts";
import { RATE, type Pace } from "../../../../packages/wandering-towers/src/pace.ts";
import type { Move } from "../../../../packages/wandering-towers/src/engine.ts";
import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { getNickname, NICKNAME_MAX, setNickname } from "../nickname.ts";
import { rejectFeedback } from "../feel/index.ts";
import { Seg, Sheet, short } from "./bits.tsx";
import { A, SpellCard } from "./cards.tsx";
import { createRoom, useWftRoom, seatKey, type WftNet } from "./net.ts";
import { Rules } from "./Rules.tsx";
import { TINT } from "./scene.ts";
import { cue, isMuted, primeAudio, setMuted } from "./sfx.ts";
import { Table } from "./Table.tsx";

const keep = (k: string, v?: boolean) => { try { if (v === undefined) return localStorage.getItem(k) === "1"; if (v) localStorage.setItem(k, "1"); else localStorage.removeItem(k); return v; } catch { return !!v; } };
function Shell({ code, party, children, stage, root, bar }: { code?: string; party?: boolean; children: ReactNode; stage: string; root?: RefObject<HTMLElement | null>; bar?: boolean }) {
  const own = useRef<HTMLElement>(null), ref = root ?? own, [mute, setMute] = useState(isMuted()), [rules, setRules] = useState(false);
  // 微信内置浏览器的 100dvh 会比看得见的高，用实际高度；派对房由外壳给 --app-h。
  useEffect(() => {
    if (party) return; const set = () => { const h = Math.round(window.innerHeight); if (h) ref.current?.style.setProperty("--app-h", h + "px"); };
    set(); const late = setTimeout(set, 400); addEventListener("resize", set); window.visualViewport?.addEventListener("resize", set);
    return () => { clearTimeout(late); removeEventListener("resize", set); window.visualViewport?.removeEventListener("resize", set); };
  }, [party]);
  return <main className="wft-app" onPointerDownCapture={primeAudio} ref={ref} data-party={party || undefined} data-wft-stage={stage} data-testid="wft-room" data-code={code}>
    {bar && <header className="wft-bar">{!party && <a className="wft-btn" href="/">‹ 大厅</a>}<h1>巫师飞塔</h1><button type="button" className="wft-btn" onClick={() => setRules(true)}>规则</button><button type="button" className="wft-btn" aria-pressed={!mute} onClick={() => { setMuted(!mute); setMute(!mute); if (mute) cue("turn"); }}>{mute ? "音效关" : "音效开"}</button></header>}
    {children}{rules && <Rules close={() => setRules(false)}/>}</main>;
}
/** 在入口填过昵称的人，进房后直接坐下，不用再填一次。 */
const sitLater = (code: string) => { try { if (getNickname()) sessionStorage.setItem("wft-sit", code); } catch { /* 无痕模式 */ } };
const sitNow = (code: string) => { try { if (sessionStorage.getItem("wft-sit") !== code) return false; sessionStorage.removeItem("wft-sit"); return true; } catch { return false; } };

function Entry({ direct, nonce }: { direct: boolean; nonce: string }) {
  const [name, setName] = useState(getNickname() || ""), [code, setCode] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); setError(""); const r = await createRoom(nonce); setBusy(false); if (r.ok) { sitLater(r.code); location.replace("/?game=wft&room=" + r.code); } else setError(r.error); };
  useEffect(() => { if (direct) void go(); }, []);
  return <Shell stage="entry" bar><section className="wft-entry"><div className="wft-poster" aria-hidden="true"/><div className="wft-form"><p>塔会走路，还会叠起来把巫师压在底下。送自己的巫师进乌鸦堡，趁机盖住别人装药水，还得记得谁压在哪一层。</p>
    <label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" placeholder="你叫什么" onChange={e => setName(e.target.value)}/></label>
    <button type="button" className="wft-btn main" disabled={busy} onClick={() => { if (name.trim()) setNickname(name.trim()); void go(); }}>{busy ? "正在开桌…" : "开一桌"}</button>
    <form className="wft-join" onSubmit={e => { e.preventDefault(); if (name.trim()) setNickname(name.trim()); sitLater(code); location.href = "/?game=wft&room=" + code; }}><input value={code} maxLength={4} aria-label="朋友的房号" placeholder="房号" onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}/><button className="wft-btn" disabled={code.length !== 4}>进朋友的桌</button></form>
    {error && <p className="wft-error" role="alert">{error}</p>}</div></section></Shell>;
}
type Choice = { [K in keyof Opts]: [K, string, [Opts[K], string, string?][]] }[keyof Opts];
const MORE: Choice[] = [
  ["first", "谁先走", [["random", "随机", "开局时抽"], ["host", "房主", "从房主开始"]]],
  ["memo", "被压住的自己人", [[false, "自己记", "说明书的玩法"], [true, "给个记号", "只有自己看得到"]]],
  ["fold", "第二张牌能不能弃掉不走", [[true, "能", "按美版"], [false, "不能", "能走就要走"]]],
  ["enter", "替别人送人进城", [["any", "也结束回合", "谁进城都一样"], ["own", "不结束", "自己人进城才结束"]]],
  ["bothDice", "塔和人二选一的骰子牌", [["one", "共用一个点数"], ["two", "塔和人各掷一个", "按俄版"]]],
  ["duoKeep", "两个巫师一起进城", [["once", "城堡挪一次"], ["each", "城堡挪两次"]]],
  ["bothStop", "塔人同走，先走的进了城", [[false, "另一样也走"], [true, "另一样不走了"]]],
  ["stuck", "谁都动不了的时候", [["score", "按进度分名次"], ["none", "没有人赢"]]],
];
const TEAM: Choice = ["teamEnd", "一队完成以后", [["now", "马上结束"], ["round", "打完这一轮"]]];
const MODES: [Opts["mode"], string, string][] = [["race", "各玩各的", "2 到 6 人"], ["team", "两人一队", "正好 4 或 6 人"], ["coop", "一起过关", "赶在牌用完之前"]];
const PACES: [Pace, string, string][] = [["slow", "慢慢来", "每回合 112 秒"], ["normal", "正常", "每回合 75 秒"], ["fast", "快一点", "每回合 52 秒"]];
const WATER: [Opts["water"], string, string][] = [["none", "不加", "平常的路"], ["fountain", "喷泉", "停上去装满 1 瓶"], ["mixed", "喷泉和蛛网", "一半一半"], ["webs", "蛛网", "撞上就停"]];
function Lobby({ snap, me, host, party, net, go, busy }: { snap: WftSnapshot; me: number; host: boolean; party: boolean; net: WftNet; go: (a: WftAction) => Promise<boolean>; busy: boolean }) {
  const [name, setName] = useState(getNickname() || ""), [note, setNote] = useState(""), [who, setWho] = useState<string | null>(null), [pick, setPick] = useState(false), n = snap.players.length, set = snap.settings, away = snap.players.find(p => !p.online), man = snap.players.find(p => p.id === who);
  const mode = modeFor(set, n), lone = alone(mode), pool = usable(set, mode), why = away ? `等${short(away.name)}回来` : n < 1 ? "先坐下一个人" : "", off = !host || busy, change = (settings: Partial<Settings>) => { cue("tap"); void go({ type: "SETTINGS", settings }); };
  const row = ([k, t, list]: Choice) => <div className="wft-opt" key={k}><h3>{t}</h3><Seg of={k} list={list as [string, string, string?][]} now={set[k] as string} off={off} set={v => change({ [k]: v })}/></div>;
  const yes = (k: "hag" | "raven" | "magic", t: string, sub: string) => <button type="button" className="wft-tog" key={k} data-testid={`wft-opt-${k}`} aria-pressed={set[k]} disabled={off} onClick={() => change({ [k]: !set[k] })}><i/><b>{t}</b><small>{sub}</small></button>;
  return <section className="wft-lobby"><div className="wft-form">
    {!party && <div className="wft-invite"><span>房号</span><b data-testid="wft-code">{snap.code}</b><button type="button" className="wft-btn" onClick={() => { cue("tap"); void navigator.clipboard?.writeText(location.href).then(() => setNote("复制好了，发给朋友"), () => setNote("复制不了，把房号告诉朋友")); }}>复制邀请链接</button>{note && <small role="status">{note}</small>}</div>}
    <h2>谁来玩<small>{n} / {MAX} 人</small></h2><ul className="wft-people">{snap.players.map((p, i) => <li key={p.id} data-off={!p.online || undefined} style={{ "--c": TINT[i] } as CSSProperties}><button type="button" disabled={!host || busy || p.id === snap.mySeat || party && !p.bot} aria-label={short(p.name)} onClick={() => setWho(p.id)}><img src={`${A}i-w${i}.webp`} alt=""/><b>{short(p.name)}</b><small>{p.bot ? "电脑" : !p.online ? "不在线" : p.host ? "房主" : i === me ? "你" : "已到"}</small></button></li>)}
      {host && n < MAX && <li className="add"><button type="button" data-testid="wft-add-bot" disabled={busy} onClick={() => { cue("hop"); void go({ type: "ADD_BOT" }); }}><i aria-hidden="true">＋</i><b>加电脑</b><small>随时能走</small></button></li>}</ul>
    {me < 0 && !party ? <form className="wft-sit" onSubmit={x => { x.preventDefault(); if (name.trim()) void net.claim(name.trim()).then(err => { if (err) rejectFeedback(err); }); }}><label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" onChange={x => setName(x.target.value)}/></label><button className="wft-btn main" disabled={!net.online || !name.trim() || n >= MAX}>{n >= MAX ? "坐满了" : "坐下"}</button></form> : <>
      <h2>怎么玩{!host && <small>由房主来定</small>}</h2>{n === 1 ? <p className="wft-note">现在只有 1 个人，开局就是单人挑战：牌用完之前全员进城。</p> : <><Seg of="mode" list={MODES} now={set.mode === "solo" ? "race" : set.mode} off={off} set={mode => change({ mode })}/>{set.mode === "team" && mode !== "team" && <p className="wft-note">要正好 4 个人或 6 个人才能组队，现在 {n} 个人会各玩各的。</p>}</>}
      {mode === "team" && row(TEAM)}
      {lone && <><Seg of="potions" list={[[true, "带药水", "还要装满药水，有 3 个法术"], [false, "不带药水", "只要全员进城"]]} now={set.potions} off={off} set={potions => change({ potions })}/>{n > 1 && <Seg of="coopHand" list={[["open", "共用一手牌", "大家商量着出"], ["own", "各拿各的", "看不到别人的牌"]]} now={set.coopHand} off={off} set={coopHand => change({ coopHand })}/>}</>}
      {(!lone || set.potions) && <><h2>法术<small>{lone ? "从基础 8 个里选" : "摆出来的大家都能用"}</small></h2>
        <Seg of="spells" list={lone ? [["random", "随机 3 个"], ["pick", "自己挑"]] : [["first", "入门 2 个", "第一次玩选这个"], ["random", "随机几个", "每局不一样"], ["pick", "自己挑", "最多 8 个"]]} now={lone && set.spells === "first" ? "random" : set.spells} off={off} set={spells => { change({ spells }); if (spells === "pick") setPick(true); }}/>
        {set.spells === "random" && !lone && <><Seg of="count" list={[[3, "3 个"], [4, "4 个"], [5, "5 个"], [6, "6 个"], [8, "8 个"]]} now={set.count} off={off} set={count => change({ count })}/><div className="wft-togs">{PACKS.map(([p, t]) => <button type="button" className="wft-tog" key={p} aria-pressed={set.packs.includes(p)} disabled={off} onClick={() => change({ packs: set.packs.includes(p) ? set.packs.filter(x => x !== p) : [...set.packs, p] })}><i/><b>{t}</b></button>)}</div></>}
        {set.spells === "pick" && <button type="button" className="wft-btn" onClick={() => setPick(true)}>{host ? "挑法术" : "看看挑了哪些"}，已选 {set.picked.filter(x => pool.includes(x)).length} 个</button>}</>}
      {!lone && <><h3>什么时候能施法</h3><Seg of="cast" list={[["normal", "自己的回合", "每回合一次"], ["master", "大师玩法", "别人动的时候也能插手"]]} now={set.cast} off={off} set={cast => change({ cast })}/>
        <h2>扩展<small>第一次玩先不加</small></h2><Seg of="water" list={WATER} now={set.water} off={off} set={water => change({ water })}/><div className="wft-togs">{yes("hag", "女巫", "碰到谁就倒谁的药水")}{yes("raven", "渡鸦", "捡羽毛换本事")}{yes("magic", "魔法塔", "走上去免费施法")}</div></>}
      <h2>节奏</h2><Seg of="pace" list={PACES} now={set.pace} off={off} set={pace => change({ pace })}/>
      {!lone && <details><summary>说明书写法不同的地方</summary>{MORE.map(row)}</details>}</>}</div>
    {(me >= 0 || party) && <footer>{host ? <button type="button" className="wft-btn main" data-testid="wft-start" disabled={busy || !!why} onClick={() => { cue("turn"); void go({ type: "START" }); }}>{why || (n === 1 ? "单人开始" : "开始")}</button> : <p role="status">{why || "等房主开始"}</p>}</footer>}
    {pick && <Sheet title="挑法术" close={() => setPick(false)}><p>挑 1 到 {lone ? 3 : 8} 个。{!lone && "喷泉、女巫这些扩展的法术，加了那个扩展才会出现。"}</p><div className="wft-grid">{pool.map(id => { const on = set.picked.includes(id); return <button type="button" key={id} aria-pressed={on} aria-label={spell(id).name} disabled={off || !on && set.picked.filter(x => pool.includes(x)).length >= (lone ? 3 : 8)} onClick={() => change({ picked: on ? set.picked.filter(x => x !== id) : [...set.picked.filter(x => pool.includes(x)), id] })}><SpellCard id={id} tint={Math.max(0, me)} big/></button>; })}</div></Sheet>}
    {man && <Sheet title={short(man.name)} close={() => setWho(null)}>{man.bot || !man.online ? <><p>{man.bot ? "这是电脑。有朋友要来，就先请它走。" : "这个人现在不在线。移走以后，想玩要重新进房间坐下。"}</p><button type="button" className="wft-btn main" disabled={busy} onClick={() => { void go({ type: man.bot ? "REMOVE_BOT" : "KICK_OFFLINE", target: man.id }); setWho(null); }}>请{short(man.name)}离开</button></> : <><p>把房主给{short(man.name)}以后，选项和开局都由对方来定。</p><button type="button" className="wft-btn main" disabled={busy} onClick={() => { void go({ type: "TRANSFER_HOST", target: man.id }); setWho(null); }}>把房主给{short(man.name)}</button></>}</Sheet>}
  </section>;
}
function Menu({ code, party, close, say, rules, still, setStill, flat, setFlat }: { flat: boolean; setFlat: (v: boolean) => void; code: string; party: boolean; close: () => void; say: ((n: number) => void) | null; rules: () => void; still: boolean; setStill: (v: boolean) => void }) {
  const [mute, set] = useState(isMuted());
  return <Sheet title="菜单" close={close}><div className="wft-two"><button type="button" className="wft-btn" onClick={rules}>规则</button><button type="button" className="wft-btn" aria-pressed={!mute} onClick={() => { setMuted(!mute); set(!mute); if (mute) cue("turn"); }}>{mute ? "音效关" : "音效开"}</button>{!party && <a className="wft-btn" href="/">离开，回大厅</a>}</div>
    <button type="button" className="wft-tog" data-testid="wft-flat-pref" aria-pressed={flat} onClick={() => { cue("tap"); setFlat(!flat); close(); }}><i/><b>优先平面棋盘</b><small>棋盘空白或卡顿时开启，不退出本局</small></button>
    <button type="button" className="wft-tog" data-testid="wft-still" aria-pressed={still} onClick={() => { cue("tap"); setStill(!still); }}><i/><b>镜头少动</b><small>一直看全景，不自动凑近</small></button>
    {!party && <p>房号 {code}。离开以后 45 秒由电脑代打，回来能接着玩。</p>}
    {say && <><h3>说句话</h3><div className="wft-talk">{PHRASES.map((x, n) => <button type="button" className="wft-btn" key={x} onClick={() => say(n)}>{x}</button>)}</div></>}</Sheet>;
}
function Room({ code, token }: { code: string; token?: string }) {
  const net = useWftRoom(code, token), root = useRef<HTMLElement>(null), snap = net.snap, party = !!token, [busy, setBusy] = useState(false), lock = useRef(false), [back, setBack] = useState(getNickname() || ""), [menu, setMenu] = useState<"" | "menu" | "rules">(""), [still, setStill] = useState(() => keep("wft-still")), [flat, setFlat] = useState(() => keep("wft-flat"));
  const me = snap?.players.findIndex(p => p.id === snap.mySeat) ?? -1, host = !!snap?.players[me]?.host, s = snap?.view, empty = !!snap && !s && me < 0 && !party && net.online, over = s?.step === "over";
  useEffect(() => { const mine = getNickname(); if (empty && mine && sitNow(code)) void net.claim(mine).then(err => { if (err) rejectFeedback(err); }); }, [empty]);
  const go = async (a: WftAction) => {
    // 说话不占位子：话还在路上，照样能出牌
    if (a.type === "SAY") { const err = await net.act(a); if (err) rejectFeedback(err); return !err; }
    if (lock.current) return false; lock.current = true; setBusy(true);
    try { const err = await net.act(a); if (err) rejectFeedback(err); return !err; } finally { lock.current = false; setBusy(false); }
  };
  const names = useMemo(() => snap?.players.map(p => short(p.name)) ?? [], [snap?.players.map(p => p.name).join()]), tints = [0, 1, 2, 3, 4, 5], open = menu === "menu" && !party || !s && !party;
  const lead = host || !!snap && !snap.players.find(p => p.host)?.online && me >= 0, again = party ? <p>{host ? "看完结果，用下面的按钮回房间。" : "等房主回房间开下一局。"}</p> : lead ? <><button type="button" className="wft-btn" disabled={busy} onClick={() => void go({ type: "LOBBY" })}>回候场改选项</button><button type="button" className="wft-btn main" data-testid="wft-again" disabled={busy} onClick={() => void go({ type: "START" })}>再来一局</button></> : <p role="status">等房主开下一局</p>;
  return <TokenRoomLifecycle socket={net.socket} game="wft" code={code} host={!party && host} party={party} tokenKey={seatKey(code)} buttonClass="wft-btn" actionTarget="#wft-room-actions" mySeatId={snap?.mySeat ?? null} players={snap?.players} inGame={!!s}>
    <Shell code={code} party={party} root={root} stage={!s ? "lobby" : over ? "over" : "play"} bar={!s}>
      {snap && !net.online && <p className="wft-offline" role="status">网络断了，正在重连<button type="button" onClick={() => void net.retry()}>重试</button></p>}
      {net.error && <p className="wft-error" role="alert">{net.error}{!snap && <a href="/?game=wft">去开新的一桌</a>}</p>}
      {!snap ? !net.error && <p className="wft-loading" role="status">正在找座位…</p> : !s ? <Lobby snap={snap} me={me} host={host} party={party} net={net} go={go} busy={busy || !net.online}/> : <Table key={code + snap.match} preferFlat={flat} view={s} me={me} names={names} tints={tints} act={(m: Move) => go({ ...m, at: s.seq })} rate={RATE[snap.settings.pace]} wait={snap.wait} chat={snap.chat} off={snap.players.map(p => !p.online || !!p.auto)} still={still} again={again} menu={() => { cue("tap"); setMenu("menu"); }}/>}
      {s && me < 0 && !party && <form className="wft-return" onSubmit={e => { e.preventDefault(); if (back.trim()) void net.claim(back.trim()).then(err => { if (err) rejectFeedback(err); }); }}><span>你在旁观</span><input value={back} maxLength={NICKNAME_MAX} aria-label="接回座位的昵称" onChange={e => setBack(e.target.value)}/><button className="wft-btn" disabled={!back.trim()}>接回座位</button></form>}
      {menu === "menu" && s && <Menu code={code} party={party} close={() => setMenu("")} rules={() => setMenu("rules")} still={still} flat={flat} setFlat={v => { keep("wft-flat", v); setFlat(v); }} setStill={v => { keep("wft-still", v); setStill(v); }} say={me >= 0 && !over ? n => { void go({ type: "SAY", n }); setMenu(""); } : null}/>}
      {menu === "rules" && <Rules close={() => setMenu("")}/>}
      <div id="wft-room-actions" data-open={open || undefined}/>
    </Shell></TokenRoomLifecycle>;
}
export function WanderingTowers(props: { code?: string; token?: string } = {}) {
  const q = new URLSearchParams(location.search), code = props.code ?? q.get("room")?.toUpperCase();
  return code && /^[A-Z0-9]{4,8}$/.test(code) ? <Room code={code} token={props.token}/> : <Entry direct={q.get("new") === "1"} nonce={q.get("launch") ?? ""}/>;
}
