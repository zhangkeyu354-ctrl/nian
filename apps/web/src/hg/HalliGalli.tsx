import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import "./hg.css";
import { LEVELS } from "../../../../packages/halli-galli/src/bot.ts";
import { MIN, MODES, type Mode } from "../../../../packages/halli-galli/src/data.ts";
import type { HgAction, HgSnapshot, Settings } from "../../../../packages/halli-galli/src/protocol.ts";
import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { getNickname, NICKNAME_MAX, setNickname } from "../nickname.ts";
import { rejectFeedback } from "../feel/index.ts";
import { Bell, type BellHandle } from "./Bell.tsx";
import { A, Face, images } from "./Face.tsx";
import { createRoom, seatKey, useHgRoom, type HgNet } from "./net.ts";
import { Confirm, Sheet } from "./parts.tsx";
import { Rules, Strip } from "./Rules.tsx";
import { buzz, canBuzz, cue, isMuted, primeAudio, recall, remember, setBuzz, setMuted, warmAudio } from "./sfx.ts";
import { Table } from "./Table.tsx";
import { MODE_TEXT, short } from "./words.ts";

function Shell({ code, party, tools, children, stage, root, live, mode }: { code?: string; party?: boolean; mode?: Mode; tools?: ReactNode; children: ReactNode; stage: string; root?: RefObject<HTMLElement | null>; live?: boolean }) {
  const [leaving, setLeaving] = useState(false), [rules, setRules] = useState(false), own = useRef<HTMLElement>(null), ref = root ?? own; useEffect(warmAudio, []);
  // 微信内置浏览器的 100dvh 会比看得见的高，用实际高度；派对房由外壳给 --app-h。
  useEffect(() => {
    if (party) return; const set = () => { const h = Math.round(window.innerHeight); if (h) ref.current?.style.setProperty("--app-h", h + "px"); };
    set(); const late = setTimeout(set, 400); addEventListener("resize", set); window.visualViewport?.addEventListener("resize", set);
    return () => { clearTimeout(late); removeEventListener("resize", set); window.visualViewport?.removeEventListener("resize", set); };
  }, [party]);
  return <main className="hg-app" onPointerDownCapture={primeAudio} ref={ref} data-party={party || undefined} data-hg-stage={stage} data-testid="hg-room" data-code={code}>
    <header className="hg-top">{!party && <a className="hg-tool" href="/" onClick={e => { if (!live || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; e.preventDefault(); setLeaving(true); }}>‹ 大厅</a>}<h1>德国心脏病</h1>
      <div className="hg-tools">{tools}<button type="button" className="hg-tool" onClick={() => { cue("tap"); setRules(true); }}>规则</button></div></header>
    {leaving && <Confirm title="要回大厅吗？" text={`你会离开这桌，其他人可以继续，你的牌先由电脑帮你翻。房号是 ${code}，记好了再走，回来还能接着玩。`} yes="离开这桌" no={() => setLeaving(false)} ok={() => location.assign("/")}/>}
    {children}{rules && <Rules start={mode} close={() => setRules(false)}/>}
  </main>;
}
/** 在入口填过昵称的人，进房后直接坐下，不用再填一次。 */
const sitLater = (code: string) => { try { if (getNickname()) sessionStorage.setItem("hg-sit", code); } catch { /* 无痕模式 */ } };
const sitNow = (code: string) => { try { if (sessionStorage.getItem("hg-sit") !== code) return false; sessionStorage.removeItem("hg-sit"); return true; } catch { return false; } };
const Poster = () => { const bell = useRef<BellHandle>(null); return <div className="hg-poster" aria-hidden="true">{[[0, -1], [27, 1], [42, -.35], [11, .35]].map(([id, x], i) => <span key={id} style={{ "--x": x, "--i": i } as CSSProperties}><Face mode="classic" id={id}/></span>)}<button type="button" tabIndex={-1} onPointerDown={() => { bell.current?.hit(); cue("bell"); buzz(18); }}><Bell ref={bell} size={150}/></button></div>; };

function Entry({ direct, nonce }: { direct: boolean; nonce: string }) {
  const [name, setName] = useState(getNickname() || ""), [code, setCode] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); setError(""); const r = await createRoom(nonce); setBusy(false); if (r.ok) { sitLater(r.code); location.replace("/?game=hg&room=" + r.code); } else setError(r.error); };
  useEffect(() => { if (direct) void go(); }, []);
  return <Shell stage="entry"><section className="hg-entry"><Poster/><div className="hg-form"><p>轮流翻牌，桌上同一种水果正好 5 个，就抢着拍铃。抢到的拿走全桌的牌，拍错了要赔。2 到 6 人，一个人也能和电脑玩。还有小丑、极限、音乐派对三种玩法。</p>
    <label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" placeholder="你叫什么" onChange={e => setName(e.target.value)}/></label>
    <button type="button" className="hg-btn main" disabled={busy} onClick={() => { if (name.trim()) setNickname(name.trim()); void go(); }}>{busy ? "正在开桌…" : "开一桌"}</button>
    <form className="hg-join" onSubmit={e => { e.preventDefault(); if (name.trim()) setNickname(name.trim()); sitLater(code); location.href = "/?game=hg&room=" + code; }}><input value={code} maxLength={4} aria-label="朋友的房号" placeholder="房号" onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}/><button className="hg-btn" disabled={code.length !== 4}>进朋友的桌</button></form>
    {error && <p className="hg-error" role="alert">{error}</p>}</div></section></Shell>;
}

const SIGNAL = ["网络好", "网络一般", "网络慢"] as const;
/** 开局选项。每一项都写明选了会怎样 */
const OPTIONS: { key: "flip" | "pace" | "ending" | "limit" | "level"; title: string; items: [Settings["flip"] | Settings["pace"] | Settings["ending"] | Settings["limit"] | Settings["level"], string, (s: Settings) => string][] }[] = [
  { key: "flip", title: "翻牌", items: [["hand", "自己翻", () => "轮到谁，谁点自己的牌翻开"], ["auto", "自动翻", () => "电脑按顺序替大家翻，只管看牌抢铃"]] },
  { key: "pace", title: "快慢", items: [["slow", "慢", s => s.flip === "auto" ? "大约 2.2 秒翻一张" : "最多等 5 秒，到点替他翻"], ["normal", "标准", s => s.flip === "auto" ? "大约 1.6 秒翻一张" : "最多等 3 秒，到点替他翻"], ["fast", "快", s => s.flip === "auto" ? "大约 1.1 秒翻一张" : "最多等 2 秒，到点替他翻"]] },
  { key: "ending", title: "怎么结束", items: [["last", "最后一次铃", s => MODE_TEXT[s.mode].ending], ["all", "打到底", () => "一直打到所有牌归一个人，会久一些"]] },
  { key: "limit", title: "时间上限", items: [[5, "5 分钟", () => "到点后，下一次按铃结束"], [10, "10 分钟", () => "到点后，下一次按铃结束"], [0, "不限", () => "打完为止"]] },
  { key: "level", title: "电脑", items: (Object.keys(LEVELS) as (keyof typeof LEVELS)[]).map(k => [k, LEVELS[k].name, () => ({ slow: "一两秒才按，常看漏", normal: "大约一秒按", quick: "半秒多就按，很少看漏" })[k]]) },
];
function Lobby({ snap, me, host, party, net, go, busy }: { snap: HgSnapshot; me: number; host: boolean; party: boolean; net: HgNet; go: (a: HgAction) => Promise<boolean>; busy: boolean }) {
  const [name, setName] = useState(getNickname() || ""), [note, setNote] = useState(""), [who, setWho] = useState<string | null>(null), [hits, setHits] = useState(0), bell = useRef<BellHandle>(null), n = snap.players.length, set = snap.settings, max = MODES[set.mode].max, away = snap.players.find(p => !p.online), man = snap.players.find(p => p.id === who), signal = snap.players[me]?.signal;
  const why = away ? `等${short(away.name)}回来` : n < MIN ? "还差 1 个人，能加电脑" : n > max ? `${MODES[set.mode].name}最多 ${max} 个人` : "", off = !host || busy, change = (settings: Partial<Settings>) => { cue("tap"); void go({ type: "SETTINGS", settings }); };
  return <section className="hg-lobby"><div className="hg-form">
    {!party && <div className="hg-invite"><span>房号</span><b data-testid="hg-code">{snap.code}</b><button type="button" className="hg-btn" onClick={() => { cue("tap"); void navigator.clipboard?.writeText(location.href).then(() => setNote("复制好了，发给朋友"), () => setNote("复制不了，把房号告诉朋友")); }}>复制邀请链接</button>{note && <small role="status">{note}</small>}</div>}
    <div className="hg-try"><button type="button" aria-label="试试按铃" data-testid="hg-try" onPointerDown={e => { if (e.button) return; primeAudio(); bell.current?.hit(); cue("bell"); buzz(18); setHits(hits + 1); }}><Bell ref={bell} size={112}/></button><p><b>{hits ? "就是这个手感" : "先拍一下铃试试"}</b><span>{isMuted() ? "音效关着，在右上角菜单里打开" : hits ? "听不到声音就把手机音量调大" : "顺便打开声音"}</span>{signal !== undefined && <small data-signal={signal}>{SIGNAL[signal]}{signal === 2 && "，按铃时会补回来"}</small>}</p></div>
    <h2>谁来玩<small>{n} / {max}</small></h2><ul className="hg-people">{snap.players.map((p, i) => <li key={p.id} data-off={!p.online || undefined} data-me={i === me || undefined}><button type="button" disabled={!host || busy || p.id === snap.mySeat || party && !p.bot} aria-label={short(p.name)} onClick={() => { cue("tap"); setWho(p.id); }}><b>{short(p.name)}</b><small>{p.bot ? "电脑" : !p.online ? "不在线" : p.host ? "房主" : i === me ? "你" : p.signal === 2 ? "网络慢" : "已到"}</small></button></li>)}
      {host && n < max && <li className="add"><button type="button" data-testid="hg-add-bot" disabled={busy} onClick={() => { cue("tap"); void go({ type: "ADD_BOT" }); }}><b>加电脑</b><small>随时能请走</small></button></li>}</ul>
    {me < 0 && !party ? <form className="hg-sit" onSubmit={x => { x.preventDefault(); if (name.trim()) void net.claim(name.trim()).then(err => { if (err) rejectFeedback(err); }); }}><label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" onChange={x => setName(x.target.value)}/></label><button className="hg-btn main" disabled={!net.online || !name.trim() || n >= max}>{n >= max ? "坐满了" : "坐下"}</button></form> : <>
      <h2>玩法{!host && <small>房主来选</small>}</h2><div className="hg-modes" role="group" aria-label="玩法">{(Object.keys(MODES) as Mode[]).map(k => <button type="button" key={k} data-testid={"hg-mode-" + k} aria-pressed={set.mode === k} disabled={off || n > MODES[k].max} onClick={() => change({ mode: k })}><b>{MODES[k].name}</b><small>{n > MODES[k].max ? `最多 ${MODES[k].max} 人，坐不下` : `${MODE_TEXT[k].rule}。${MIN}–${MODES[k].max} 人`}</small></button>)}</div>
      <Strip mode={set.mode}/>
      {OPTIONS.map(o => { const fixed = o.key === "ending" && n === 2, now = o.items.find(x => x[0] === (fixed ? "all" : set[o.key]))!; if (o.key === "level" && !snap.players.some(p => p.bot)) return null; return <div className="hg-option" key={o.key}><h3>{o.title}<small>{fixed ? "两个人玩，固定打到底" : now[2](set)}</small></h3><div className="hg-seg">{o.items.map(([value, label]) => <button type="button" key={label} data-testid={`hg-${o.key}-${value}`} aria-pressed={now[0] === value} disabled={off || fixed} onClick={() => change({ [o.key]: value } as Partial<Settings>)}>{label}</button>)}</div></div>; })}</>}</div>
    {(me >= 0 || party) && <footer>{host ? <button type="button" className="hg-btn main" data-testid="hg-start" disabled={busy || !!why} onClick={() => { cue("tap"); void go({ type: "START" }); }}>{why || "开始"}</button> : <p role="status">{why || "等房主开始"}</p>}</footer>}
    {man && <Sheet title={short(man.name)} close={() => setWho(null)}>{man.bot || !man.online ? <><p>{man.bot ? "这是电脑。有朋友要来，就先请它走。" : "这个人现在不在线。移走以后，想玩要重新进房间坐下。"}</p><button type="button" className="hg-btn main" disabled={busy} onClick={() => { void go({ type: man.bot ? "REMOVE_BOT" : "KICK_OFFLINE", target: man.id }); setWho(null); }}>请{short(man.name)}离开</button></> : <><p>把房主给{short(man.name)}以后，设置和开局都由对方来定。</p><button type="button" className="hg-btn main" disabled={busy} onClick={() => { void go({ type: "TRANSFER_HOST", target: man.id }); setWho(null); }}>把房主给{short(man.name)}</button></>}</Sheet>}
  </section>;
}
/** 进房后先把这种玩法的图取下来，发牌时就不会一张张冒出来 */
function usePreload(mode: Mode | undefined) { useEffect(() => { if (!mode) return; const list = [A + "bell-body.webp", A + "bell-button.webp", ...images(mode)]; let i = 0, live = true; const next = () => { if (!live || i >= list.length) return; const m = new Image(); m.onload = m.onerror = next; m.src = list[i++]; }; const t = setTimeout(() => { for (let k = 0; k < 4; k++) next(); }, 200); return () => { live = false; clearTimeout(t); }; }, [mode]); }
const Switch = ({ label, text, on, set }: { label: string; text: string; on: boolean; set: (v: boolean) => void }) => <button type="button" className="hg-switch" role="switch" aria-checked={on} onClick={() => set(!on)}><span><b>{label}</b><small>{text}</small></span><i/></button>;

function Room({ code, token }: { code: string; token?: string }) {
  const net = useHgRoom(code, token), root = useRef<HTMLElement>(null), snap = net.snap, party = !!token, [busy, setBusy] = useState(false), lock = useRef(false), [back, setBack] = useState(getNickname() || ""), [menu, setMenu] = useState(false), [mute, setMute] = useState(isMuted()), [still, setStill] = useState(!canBuzz()), [swap, setSwap] = useState(recall("hg-swap"));
  const me = snap?.players.findIndex(p => p.id === snap.mySeat) ?? -1, host = !!snap?.players[me]?.host, s = snap?.view, empty = !!snap && !s && me < 0 && !party && net.online;
  useEffect(() => { const mine = getNickname(); if (empty && mine && sitNow(code)) void net.claim(mine).then(err => { if (err) rejectFeedback(err); }); }, [empty]);
  usePreload(snap?.settings.mode);
  const go = async (a: HgAction) => {
    // 说话不占位子：话还在路上，牌照样能出
    if (a.type === "SAY") { const err = await net.act(a); if (err) rejectFeedback(err); return !err; }
    if (lock.current) return false; lock.current = true; setBusy(true);
    try { const err = await net.act(a); if (err) { rejectFeedback(err); } return !err; } finally { lock.current = false; setBusy(false); }
  };
  // 最后一次铃的演出还没放完，桌子先留着，不提前换成傍晚
  const [ended, setEnded] = useState(0), over = !!s?.over && ended === snap!.match;
  return <TokenRoomLifecycle socket={net.socket} game="hg" code={code} host={!party && host} party={party} tokenKey={seatKey(code)} buttonClass="hg-btn" actionTarget="#hg-room-actions" mySeatId={snap?.mySeat ?? null} players={snap?.players} inGame={!!s}>
    <Shell code={code} party={party} root={root} stage={!s ? "lobby" : over ? "over" : "play"} live={!!s && !s.over} mode={snap?.settings.mode} tools={snap ? <button type="button" className="hg-tool" onClick={() => { cue("tap"); setMenu(true); }}>菜单</button> : null}>
      {snap && !net.online && <p className="hg-offline" role="status">网络断了，正在重连<button type="button" onClick={() => void net.retry()}>重试</button></p>}
      {net.error && <p className="hg-error" role="alert">{net.error}{!snap && <a href="/?game=hg">去开新的一桌</a>}</p>}
      {!snap ? !net.error && <p className="hg-loading" role="status">正在找座位…</p> : !s ? <Lobby snap={snap} me={me} host={host} party={party} net={net} go={go} busy={busy || !net.online}/> : <Table key={code + snap.match} snap={snap} me={me} net={net} go={go} busy={busy || !net.online} host={host} party={party} swap={swap} onEnd={() => setEnded(snap.match)}/>}
      {s && me < 0 && !party && <form className="hg-return" onSubmit={e => { e.preventDefault(); if (back.trim()) void net.claim(back.trim()).then(err => { if (err) rejectFeedback(err); }); }}><span>你在旁观</span><input value={back} maxLength={NICKNAME_MAX} aria-label="接回座位的昵称" onChange={e => setBack(e.target.value)}/><button className="hg-btn" disabled={!back.trim()}>接回座位</button></form>}
      {menu && snap && <Sheet title="菜单" close={() => setMenu(false)}><Switch label="音效" text="铃声、翻牌声" on={!mute} set={v => { setMuted(!v); setMute(!v); if (v) { primeAudio(); setTimeout(() => cue("tap"), 60); } }}/><Switch label="震动" text="按铃时手机轻轻震一下，部分手机没有" on={!still} set={v => { setBuzz(v); setStill(!v); if (v) buzz(18); }}/><Switch label="左右对调" text="牌堆换到铃的右边，适合左手按铃" on={swap} set={v => { remember("hg-swap", v); setSwap(v); }}/>
        {!party && <p><b>房号 {code}</b><br/>{snap.players.map(p => short(p.name) + (p.host ? "（房主）" : "") + (p.online ? "" : "，离线")).join("、")}</p>}<p className="hg-tip">掉线时到点会替你翻牌，满 45 秒由电脑代打，回来就能接着玩</p></Sheet>}
      <div id="hg-room-actions" data-open={menu && !party || !s && !party || undefined}/>
    </Shell></TokenRoomLifecycle>;
}
export function HalliGalli(props: { code?: string; token?: string } = {}) {
  const q = new URLSearchParams(location.search), code = props.code ?? q.get("room")?.toUpperCase();
  return code && /^[A-Z0-9]{4,8}$/.test(code) ? <Room code={code} token={props.token}/> : <Entry direct={q.get("new") === "1"} nonce={q.get("launch") ?? ""}/>;
}
