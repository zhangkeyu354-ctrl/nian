import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import "../fonts/zcool-xiaowei.css";
import "./gh.css";
import "./decor.css";
import "./solo.css";
import { GH_MAX, type GhAction, type GhSettings, type GhSnapshot } from "../../../../packages/grand-hotel/src/protocol.ts";
import { guest, RIVAL_NAME } from "../../../../packages/grand-hotel/src/engine.ts";
import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { getNickname, NICKNAME_MAX, setNickname } from "../nickname.ts";
import { rejectFeedback } from "../feel/index.ts";
import { Face, Sprites } from "./art.tsx";
import { Portrait } from "./Solo.tsx";
import { createRoom, seatKey, useGhRoom, type GhNet } from "./net.ts";
import { seatStyle, Sheet } from "./parts.tsx";
import { Scene } from "./Scene.tsx";
import { BannerView, Final, Review } from "./Show.tsx";
import { useStaged, type Banner } from "./stage.ts";
import { Table } from "./Table.tsx";
import { cue, isMuted, setMuted } from "./sfx.ts";
import { Rules } from "./Rules.tsx";

type Toggle = Exclude<keyof GhSettings, "starterId">;
const MODULES: [Toggle, string, string][] = [
  ["m1", "舞会", "送舞者进三座舞厅，多了香槟和 29 位新客人"],
  ["m2", "名人", "拿彩色骰子，多付钱请名人帮一轮"],
  ["m3", "各家酒店", "开局竞价，每家酒店能力不同"],
  ["m4", "万能钥匙", "可以拿钥匙抢下一轮先手"],
  ["m5", "更多员工和目标", "加入新员工、新目标和新的皇帝奖惩"],
];
const NOT_SOLO: Toggle[] = ["m4", "draft"];
const LEVELS: [1 | 2 | 3, string, string][] = [[1, "容易", "跳过带边框的符号"], [2, "普通", "多做银框的事"], [3, "困难", "指令卡上全都做"]];
const VARIANTS: [Toggle, string, string][] = [["day", "白天版图", "每人的酒店颜色布局不同"], ["draft", "轮抽员工牌", "开局每次留 1 张，其余传给下一位"]];

function Shell({ code, party, tools, children, stage, root, banner }: { code?: string; party?: boolean; tools?: ReactNode; children: ReactNode; stage: string; root?: RefObject<HTMLElement | null>; banner?: Banner | null }) {
  const [mute, setMute] = useState(isMuted()), [rules, setRules] = useState(false);
  const own = useRef<HTMLElement>(null), ref = root ?? own;
  // 微信内置浏览器的 100dvh 会比看得见的高，用实际高度；派对房由外壳给 --app-h。
  useEffect(() => {
    if (party) return; const set = () => { const h = Math.round(window.innerHeight); if (h) ref.current?.style.setProperty("--app-h", h + "px"); };
    set(); const late = setTimeout(set, 400); addEventListener("resize", set); window.visualViewport?.addEventListener("resize", set);
    return () => { clearTimeout(late); removeEventListener("resize", set); window.visualViewport?.removeEventListener("resize", set); };
  }, [party]);
  return <main className="gh-app" ref={ref} data-party={party || undefined} data-gh-stage={stage} data-testid="gh-room">
    <header className="gh-top">{!party && <a className="gh-tool" href="/">‹ 大厅</a>}<h1>奥地利大饭店{code && !party && <small>{code}</small>}</h1>
      <div className="gh-tools">{tools}<button type="button" className="gh-tool" onClick={() => { cue("card"); setRules(true); }}>规则</button><button type="button" className="gh-tool" aria-pressed={!mute} onClick={() => { setMuted(!mute); setMute(!mute); if (mute) cue("bell"); }}>{mute ? "音效关" : "音效开"}</button></div></header>
    {children}<div className="gh-layer" aria-hidden="true"><canvas className="gh-bits"/></div>{banner && <BannerView key={banner.id} b={banner}/>}<Sprites/>{rules && <Rules close={() => setRules(false)}/>}
  </main>;
}

/** 在入口填过昵称的人，进房后直接坐下，不用再填一次。 */
const sitLater = (code: string) => { try { if (getNickname()) sessionStorage.setItem("gh-sit", code); } catch { /* 无痕模式 */ } };
const sitNow = (code: string) => { try { if (sessionStorage.getItem("gh-sit") !== code) return false; sessionStorage.removeItem("gh-sit"); return true; } catch { return false; } };

function Entry({ direct, nonce }: { direct: boolean; nonce: string }) {
  const [name, setName] = useState(getNickname() || ""), [code, setCode] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); setError(""); const r = await createRoom(nonce); setBusy(false); if (r.ok) { sitLater(r.code); location.replace("/?game=gh&room=" + r.code); } else setError(r.error); };
  useEffect(() => { if (direct) void go(); }, []);
  return <Shell stage="entry"><section className="gh-entry">
    <Marquee tall/><p>开一家维也纳的大饭店：招待客人、备好房间、雇员工，还要讨皇帝欢心。1 到 4 人，一个人可以挑战官方单人对手，人不够也能加电脑。</p>
    <label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" placeholder="你叫什么" onChange={e => setName(e.target.value)}/></label>
    <button type="button" className="gh-btn main" disabled={busy} onClick={() => { if (name.trim()) setNickname(name.trim()); void go(); }}>{busy ? "正在开门…" : "开一桌"}</button>
    <form className="gh-join" onSubmit={e => { e.preventDefault(); if (name.trim()) setNickname(name.trim()); sitLater(code); location.href = "/?game=gh&room=" + code; }}><input value={code} maxLength={4} aria-label="朋友的房号" placeholder="房号" onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}/><button className="gh-btn" disabled={code.length !== 4}>进朋友的桌</button></form>
    {error && <p className="gh-error" role="alert">{error}</p>}
  </section></Shell>;
}
/** 门厅画：客人站在招牌下面。 */
const Marquee = ({ tall }: { tall?: boolean }) => <div className="gh-marquee" aria-hidden="true"><Scene round={5}/><b>奥地利大饭店</b><div>{(tall ? [69, 58, 74, 49, 72, 81, 63, 91, 53, 96] : [69, 58, 74, 49, 72]).map(id => <span key={id} data-color={guest(id).color}><Face kind="guest" id={id}/></span>)}</div></div>;

function Lobby({ snap, me, host, party, net, go, busy }: { snap: GhSnapshot; me: number; host: boolean; party: boolean; net: GhNet; go: (a: GhAction) => Promise<boolean>; busy: boolean }) {
  const [name, setName] = useState(getNickname() || ""), [note, setNote] = useState(""), n = snap.players.length, set = snap.settings, all = MODULES.every(([k]) => set[k]), none = !MODULES.some(([k]) => set[k]);
  const change = (settings: Partial<GhSettings>) => void go({ type: "SETTINGS", settings }), away = snap.players.find(p => !p.online);
  const alone = n === 1, level = set.solo ?? 1, foe = RIVAL_NAME(set), why = !n ? "先坐下" : away ? `等${away.name}回来` : "";
  const line = (list: [Toggle, string, string][]) => list.map(([k, title, text]) => <button type="button" role="switch" aria-checked={set[k] && !(alone && NOT_SOLO.includes(k))} key={k} className="gh-switch" disabled={!host || busy || alone && NOT_SOLO.includes(k)} onClick={() => change({ [k]: !set[k] })}><i aria-hidden="true"/><span><b>{title}</b><small>{alone && NOT_SOLO.includes(k) ? "一个人玩时用不上" : text}</small></span></button>);
  return <section className="gh-lobby"><Marquee/>
    {!party && <div className="gh-invite"><span>房号</span><b data-testid="gh-code">{snap.code}</b><button type="button" className="gh-btn" onClick={() => { void navigator.clipboard?.writeText(location.href).then(() => setNote("复制好了，发给朋友"), () => setNote("复制不了，把房号告诉朋友")); }}>复制邀请链接</button>{note && <small role="status">{note}</small>}</div>}
    <ul className="gh-people">{snap.players.map((p, i) => <li key={p.id} style={seatStyle(i)} data-off={!p.online || undefined}><b>{p.name}</b><small>{p.bot ? "电脑" : !p.online ? "不在线" : p.host ? "房主" : "已到"}</small>
      {host && p.bot && <button type="button" disabled={busy} onClick={() => void go({ type: "REMOVE_BOT", target: p.id })}>移走</button>}
      {host && !party && !p.bot && !p.online && !p.host && <button type="button" disabled={busy} onClick={() => void go({ type: "KICK_OFFLINE", target: p.id })}>移走</button>}
      {host && !party && !p.bot && p.online && !p.host && <button type="button" disabled={busy} onClick={() => void go({ type: "TRANSFER_HOST", target: p.id })}>给房主</button>}</li>)}
      {host && n < GH_MAX && <li className="add"><button type="button" data-testid="gh-add-bot" disabled={busy} onClick={() => void go({ type: "ADD_BOT" })}>＋ 加电脑</button></li>}</ul>
    {me < 0 && !party ? <form className="gh-sit" onSubmit={e => { e.preventDefault(); if (name.trim()) void net.claim(name.trim()).then(err => { if (err) rejectFeedback(err); }); }}><label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" onChange={e => setName(e.target.value)}/></label><button className="gh-btn main" disabled={!net.online || !name.trim() || n >= GH_MAX}>{n >= GH_MAX ? "坐满了" : "坐下"}</button></form> : <>
      {alone && <div className="gh-alone"><Portrait foe={foe} size={64}/><div><h2>一个人玩：对手是{foe}</h2><p>这是官方单人玩法，对手每回合翻一张指令卡照着做。分数比对手高才算赢</p>
        <div className="gh-seg" role="group" aria-label="对手难度">{LEVELS.map(([v, title]) => <button type="button" key={v} data-testid={"gh-level-" + v} aria-pressed={level === v} disabled={!host || busy} onClick={() => change({ solo: v })}>{title}</button>)}</div><small>{LEVELS[level - 1][2]}。想和人玩，就等朋友进来，或者点上面加电脑</small></div></div>}
      <h2>玩哪一版</h2>
      <div className="gh-seg" role="group" aria-label="版本"><button type="button" aria-pressed={none} disabled={!host || busy} onClick={() => change(Object.fromEntries(MODULES.map(([k]) => [k, false])))}>基础版</button><button type="button" aria-pressed={all} disabled={!host || busy} onClick={() => change(Object.fromEntries(MODULES.map(([k]) => [k, true])))}>华尔兹全开</button><button type="button" aria-pressed={!all && !none} disabled>自己搭配</button></div>
      <p className="gh-tip">第一次玩建议选基础版，一局约 {alone ? 40 : 25 * n} 分钟</p>
      {line(MODULES)}<h2>开局变化</h2>{line(VARIANTS)}
      {!alone && <label className="gh-first">谁先手<select value={set.starterId ?? ""} disabled={!host || busy} onChange={e => change({ starterId: e.target.value || null })}><option value="">随机</option>{snap.players.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
      <footer>{host ? <button type="button" className="gh-btn main" data-testid="gh-start" disabled={busy || !!why} onClick={() => void go({ type: "START" })}>{why || (alone ? `一个人玩，挑战${foe}` : "开门营业")}</button> : <p role="status">等房主开始</p>}</footer></>}
  </section>;
}

function Room({ code, token }: { code: string; token?: string }) {
  const net = useGhRoom(code, token), root = useRef<HTMLElement>(null), { snap, banner, behind } = useStaged(net.snap, root), party = !!token, [busy, setBusy] = useState(false), lock = useRef(false), [back, setBack] = useState(getNickname() || ""), [menu, setMenu] = useState(false);
  const me = snap?.players.findIndex(p => p.id === snap.mySeat) ?? -1, host = !!snap?.players[me]?.host, phase = snap?.view?.phase;
  const empty = !!snap && !snap.view && me < 0 && !party && net.online;
  useEffect(() => { const name = getNickname(); if (empty && name && sitNow(code)) void net.claim(name).then(err => { if (err) rejectFeedback(err); }); }, [empty]);
  const go = async (a: GhAction) => {
    if (lock.current) return false; lock.current = true; setBusy(true);
    try { const err = await net.act(a); if (err) { cue("bad"); rejectFeedback(err); } return !err; } finally { lock.current = false; setBusy(false); }
  };
  const wait = busy || !net.online || behind;
  return <TokenRoomLifecycle socket={net.socket} game="gh" code={code} host={!party && host} party={party} tokenKey={seatKey(code)} buttonClass="gh-btn" actionTarget="#gh-room-actions" mySeatId={snap?.mySeat ?? null} players={snap?.players} inGame={!!snap?.view}>
    <Shell code={code} party={party} root={root} banner={banner} stage={phase ?? "lobby"} tools={!party && snap ? <button type="button" className="gh-tool" onClick={() => setMenu(true)}>房间</button> : null}>
      {snap && !net.online && <p className="gh-offline" role="status">网络断了，正在重连<button type="button" onClick={() => void net.retry()}>重试</button></p>}
      {net.error && <p className="gh-error" role="alert">{net.error}{!snap && <a href="/?game=gh">去开新的一桌</a>}</p>}
      {!snap ? !net.error && <p className="gh-loading" role="status">正在进店…</p> : !snap.view ? <Lobby snap={snap} me={me} host={host} party={party} net={net} go={go} busy={wait}/>
        : phase === "review" ? <Review snap={snap} me={me} go={go} busy={wait}/> : phase === "over" ? <Final snap={snap} me={me} host={host} party={party} go={go} busy={wait}/> : <Table snap={snap} me={me} act={go} busy={wait}/>}
      {snap?.view && me < 0 && !party && <form className="gh-back" onSubmit={e => { e.preventDefault(); if (back.trim()) void net.claim(back.trim()).then(err => { if (err) rejectFeedback(err); }); }}><span>你在旁观</span><input value={back} maxLength={NICKNAME_MAX} aria-label="接回座位的昵称" onChange={e => setBack(e.target.value)}/><button className="gh-btn" disabled={!back.trim()}>接回座位</button></form>}
      {menu && snap && <Sheet title="房间" close={() => setMenu(false)}><p className="gh-note"><b>房号 {code}</b>{snap.players.map(p => p.name + (p.host ? "（房主）" : "") + (p.online ? "" : "，离线")).join("、")}</p><p className="gh-tip">断线 45 秒后由电脑代打，回来就能接着玩</p></Sheet>}
      <div id="gh-room-actions" data-open={menu || !snap?.view || undefined}/>
    </Shell></TokenRoomLifecycle>;
}
export function GrandHotel(props: { code?: string; token?: string } = {}) {
  const q = new URLSearchParams(location.search), code = props.code ?? q.get("room")?.toUpperCase();
  return code && /^[A-Z0-9]{4,8}$/.test(code) ? <Room code={code} token={props.token}/> : <Entry direct={q.get("new") === "1"} nonce={q.get("launch") ?? ""}/>;
}
