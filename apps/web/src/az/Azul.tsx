import { hasRoomInvitation } from "../room-entry-intent.ts";
/** 花砖物语：入口、候场、牌桌外壳和结算。五款牌桌各自按需加载。 */
import React, { Suspense, lazy, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { editionOf, type AzEdition, type AzEvent, type AzMove } from "../../../../packages/shared/src/az/index.ts";
import { AZ_EMOTES, type AzView } from "../../../../packages/shared/src/az-protocol.ts";
import { KickButton } from "../KickButton.tsx";
import { tokenRoomView } from "../TokenRoomLifecycle.tsx";
import { useRoomErrorToast, useTurnAlert } from "../feel/index.ts";
import { RollingNumber } from "../feel/RollingNumber.tsx";
import { setSoundOn, soundOn } from "../drawing/feel.ts";
import { AzSettingsPicker, settingsLine } from "./AzSettings.tsx";
import { useAZRoom } from "./az-net.ts";
import { Rules } from "./Rules.tsx";
import { Sheet, type Did, type Edition } from "./kit.tsx";
import { Mosaic, SaveArt } from "./Mosaic.tsx";
import { foresee, useStage } from "./stage.ts";
import { cue, setMaterial, setMusic } from "./sfx.ts";
import { Tile, baseTile, duelTile, garTile, pavTile, type Sprite } from "./Tile.tsx";
import "./azul.css";

type Room = ReturnType<typeof useAZRoom>;
const store = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* 隐私模式 */ } } };
const LOAD: Record<AzEdition, () => Promise<Edition>> = {
  base: () => import("./Base.tsx").then(m => m.Base), pavilion: () => import("./Pavilion.tsx").then(m => m.Pavilion), duel: () => import("./Duel.tsx").then(m => m.Duel),
  sintra: () => import("./Sintra.tsx").then(m => m.Sintra), garden: () => import("./Garden.tsx").then(m => m.Garden),
};
const WORK: Record<AzEdition, string> = { base: "花砖墙", pavilion: "行宫地砖", duel: "穹顶", sintra: "彩窗", garden: "花园" };
const TABLES = Object.fromEntries((Object.keys(LOAD) as AzEdition[]).map(id => [id, lazy(async () => { const ed = await LOAD[id](); return { default: (p: Omit<GameProps, "ed">) => <Game {...p} ed={ed} /> }; })])) as Record<AzEdition, React.LazyExoticComponent<React.FC<Omit<GameProps, "ed">>>>;

/* ———— 入口和候场 ———— */
function Hero() {
  const row = (list: Sprite[]) => <span>{list.map((t, i) => <Tile key={i} t={t} />)}</span>;
  return <div className="az-hero"><div className="az-hero-t" aria-hidden="true">{row([baseTile(1), garTile(6)])}<span className="star">{[2, 3, 1, 4, 0, 5].map((c, i) => <Tile key={c} t={pavTile(c, i)} style={{ left: `calc(50% - .5em + ${Math.sin(i * Math.PI / 3) * .866}em)`, top: `calc(50% - .5em - ${Math.cos(i * Math.PI / 3) * .866}em)` }} />)}</span>{row([baseTile(4), duelTile(0)])}</div><h1>花砖物语</h1><p>五款玩法，2–4 人</p></div>;
}
function Lobby({ room }: { room: Room }) {
  const [name, setName] = useState(store.get("az:name") ?? store.get("site:nickname") ?? ""), [code, setCode] = useState(new URLSearchParams(location.search).get("room") ?? ""), [rules, setRules] = useState(false), [copied, setCopied] = useState(false);
  const s = room.snapshot, save = (n: string) => { setName(n); store.set("az:name", n); };
  const sheet = rules && <Sheet title="玩法规则" onClose={() => setRules(false)} wide><Rules settings={s?.settings} /></Sheet>;
  if (!s || !s.mySeat) return <div className="az-lobby home"><Hero /><section className="az-panel">
    <label className="az-field-l">昵称<input value={name} maxLength={12} onChange={e => save(e.target.value)} placeholder="你的名字" data-testid="az-name" /></label>
    {s ? <button type="button" className="az-btn main big" disabled={room.pending} onClick={() => room.claim(name)}>加入房间 {s.code}</button> : <>
      {!hasRoomInvitation() && <button type="button" className="az-btn main big" disabled={room.pending} onClick={() => room.create(name)} data-testid="az-create">创建房间</button>}
      <div className="az-join"><input value={code} maxLength={4} aria-label="房间号" onChange={e => setCode(e.target.value.toUpperCase())} placeholder="房间号" /><button type="button" className="az-btn" disabled={room.pending || code.length !== 4} onClick={() => room.join(code, name)}>加入</button></div></>}
    {room.error && <p className="az-err" role="alert">{room.error}</p>}</section>
    <div className="az-links"><button type="button" onClick={() => setRules(true)}>玩法规则</button><a href="/">返回游戏大厅</a></div>{sheet}</div>;
  const host = s.hostId === s.mySeat, me = s.players.find(p => p.id === s.mySeat)!, ed = editionOf(s.settings.edition)!, full = s.players.length === s.count, ready = full && s.players.every(p => p.ready);
  return <div className="az-lobby"><div className="az-room-head"><div><small>房间号</small><b>{s.code}</b></div><button type="button" className="az-btn sm" onClick={() => { navigator.clipboard?.writeText(location.origin + "/?game=az&room=" + s.code).then(() => setCopied(true), () => {}); setTimeout(() => setCopied(false), 1600); }}>{copied ? "已复制" : "复制邀请链接"}</button></div>
    <section className="az-panel az-seats">{Array.from({ length: s.count }, (_, i) => { const p = s.players[i]; return <div key={i} className={"az-seat" + (p ? "" : " empty") + (p?.ready ? " ready" : "")}>
      <Tile t={baseTile(p ? [0, 1, 2, 4][i] : 6, i)} cls={p ? "" : "ghost"} /><b>{p ? p.name : "等待加入"}</b>
      {p && (p.bot ? <span>{host ? <><button type="button" className="az-btn sm" onClick={() => room.act({ type: "BOT_LEVEL", seat: i, level: p.bot === "hard" ? "normal" : "hard" })} aria-label={`人机难度：${p.bot === "hard" ? "困难" : "普通"}，点一下切换`}>{p.bot === "hard" ? "困难" : "普通"}</button><button type="button" className="az-btn sm" onClick={() => room.act({ type: "REMOVE_BOT", seat: i })}>移走</button></> : p.bot === "hard" ? "困难人机" : "普通人机"}</span>
        : <span>{p.id === s.hostId ? "房主 · " : ""}{p.ready ? "准备好了" : "未准备"}{p.connected ? "" : " · 离线"}{host && p.id !== s.mySeat && <KickButton name={p.name} onKick={() => room.act({ type: "KICK", seat: i })} />}</span>)}</div>; })}
      {host && <div className="az-count">{ed.max > 2 && <span className="az-seg" role="group" aria-label="人数">{[2, 3, 4].map(n => <button type="button" key={n} aria-pressed={s.count === n} disabled={n < s.players.length || room.pending} onClick={() => room.act({ type: "SET_SETTINGS", count: n })}>{n} 人</button>)}</span>}{!full && <button type="button" className="az-btn sm" disabled={room.pending} onClick={() => room.act({ type: "ADD_BOT" })}>加一个人机</button>}</div>}
    </section>
    {host ? <section className="az-panel"><AzSettingsPicker value={s.settings} seated={s.players.length} locked={room.pending} onChange={settings => room.act({ type: "SET_SETTINGS", settings })} /></section> : <p className="az-setline">{settingsLine(s.settings)}</p>}
    <div className="az-start"><button type="button" className={"az-btn big" + (me.ready ? "" : " main")} disabled={room.pending} onClick={() => room.act({ type: "READY" })}>{me.ready ? "取消准备" : "准备"}</button>
      {host && <button type="button" className="az-btn main big" disabled={!ready || room.pending} onClick={() => room.act({ type: "START" })}>{ready ? "开始游戏" : full ? "等所有人准备" : "还差 " + (s.count - s.players.length) + " 人"}</button>}</div>
    {room.error && <p className="az-err" role="alert">{room.error}</p>}
    <div className="az-links"><button type="button" onClick={() => setRules(true)}>玩法规则</button><button type="button" onClick={() => room.act({ type: "LEAVE" })}>离开房间</button><Actions /></div>{sheet}</div>;
}

/* ———— 牌桌外壳 ———— */
interface GameProps { room: Room; party: boolean; ed: Edition }
function useNow() { const [n, set] = useState(Date.now()); useEffect(() => { const t = setInterval(() => set(Date.now()), 1000); return () => clearInterval(t); }, []); return n; }
function Game({ room, party, ed }: GameProps) {
  const s = room.snapshot!, latest = s.view as AzView & { players: { score: number }[] }, seat = Math.max(0, s.players.findIndex(p => p.id === s.mySeat)), root = useRef<HTMLDivElement>(null), names = useMemo(() => s.players.map(p => p.name), [s.players]);
  const [toast, setToast] = useState(""), clear = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const say = (t: string) => { setToast(t); clearTimeout(clear.current); clear.current = setTimeout(() => setToast(""), 2600); };
  const { v: shown, busy, dealing, mine, undo } = useStage<typeof latest>(latest, seat, ed.script as never, root, say);
  const [menu, setMenu] = useState(false), [look, setLook] = useState<number | null>(null), [rules, setRules] = useState(false), [log, setLog] = useState(false), [board, setBoard] = useState(false), [step, setStep] = useState(() => (store.get("az:intro:" + latest.edition) ? -1 : 0));
  const [audio, setAudio] = useState(soundOn), [song, setSong] = useState(() => store.get("az:music") !== "off"), now = useNow() + room.offset.current;
  useEffect(() => setMaterial(ed.material), [ed]);
  useEffect(() => { window.scrollTo(0, 0); }, []);
  useEffect(() => { const go = () => setMusic(song); if (song) window.addEventListener("pointerdown", go, { once: true }); else setMusic(false); return () => { window.removeEventListener("pointerdown", go); setMusic(false); }; }, [song]);
  // 事件记录：服务器每次只带最近一段，这里攒起来
  const [history, setHistory] = useState<AzEvent[]>([]);
  useEffect(() => setHistory(h => { const from = h.at(-1)?.n ?? 0; return latest.eventNo < from ? latest.events : [...h, ...latest.events.filter(e => e.n > from)].slice(-400); }), [latest]);
  // 每个对手刚做了什么，跟着演出走；新一轮重新开始记
  const dids = useMemo(() => { const out: Record<number, Did & { e: AzEvent }> = {}; for (const e of history) { if (e.n > shown.eventNo) break; if (e.k === "deal") for (const k in out) delete out[k]; const d = e.seat !== undefined && ed.did?.(e); if (d) out[e.seat!] = { ...d, e }; } return out; }, [history, shown.eventNo, ed]);
  const live = s.waiting.includes(seat) && latest.phase === "playing", can = live && !busy && !room.pending && latest.eventNo === shown.eventNo && step < 0;
  const was = useRef(false); useEffect(() => { if (can && !was.current) cue("turn"); was.current = can; }, [can]);
  const play = (move: AzMove) => {
    let e: AzEvent | null = null;
    try { e = foresee(latest, seat, move); } catch (err) { return say(err instanceof Error ? err.message : "现在不能这样走"); }
    if (e) mine(e);
    void room.act({ type: "PLAY", move }).then(ok => { if (!ok) undo(); });
  };
  const wait = s.waiting.filter(i => i !== seat), leftOf = (i: number) => Math.max(0, Math.ceil(((s.endsAt[i] ?? now) - now) / 1000)), idle = latest.phase === "ended" ? "结束了" : !live && wait.length ? `等${wait.map(i => names[i]).join("、")}${leftOf(wait[0]) <= 30 ? `，还剩 ${leftOf(wait[0])} 秒` : "……"}` : live && busy ? "" : "";
  const ended = shown.phase === "ended" && !!shown.results && !busy, others = s.players.map((_, i) => i).filter(i => i !== seat), emote = room.emotes.at(-1);
  const rush = can && leftOf(seat) <= 30 ? leftOf(seat) : 0, host = s.hostId === s.mySeat, scoreOf = (i: number) => shown.players[i].score;
  if (ended && !board) return <Results room={room} v={shown} names={names} seat={seat} host={host} party={party} ed={ed} onBoard={() => setBoard(true)} />;
  return <div className={"az-game ed-" + shown.edition + (others.length === 1 ? " solo" : "")} ref={root}>
    <div className="az-top">{others.map(i => { const p = s.players[i], did = dids[i], on = s.waiting.includes(i) && latest.phase === "playing"; return <button type="button" key={p.id} className={"az-op" + (on ? " on" : "")} data-k={"o" + i} onClick={() => setLook(i)} aria-label={`看${p.name}的板，${scoreOf(i)} 分${did ? `，刚才${ed.log(did.e, () => "")}` : ""}`}>
        <ed.Mini v={shown} seat={i} /><span className="az-op-t"><b><RollingNumber value={scoreOf(i)} /></b><i>{p.bot ? p.name.replace(/^人机/, "") : p.name}</i>{ed.note && <em>{ed.note(shown, i)}</em>}{!p.connected && <em>离线</em>}</span>{others.length === 1 && ed.Aside && <ed.Aside v={shown} seat={i} />}
        {did && <span className={"az-did" + (did.ts ? "" : " word") + ((did.ts?.length ?? 0) > 2 ? " lots" : "")} key={did.e.n} aria-hidden="true">{did.ts?.map(([t, n], j, all) => <React.Fragment key={j}><Tile t={t} />{!did.text && (n > 1 || all.length === 1) && <b>×{n}</b>}</React.Fragment>)}{did.text && <b>{did.text}</b>}</span>}
        {emote && Date.now() - emote.at < 2800 && emote.seat === i && <span className="az-emote">{emote.emoji}</span>}</button>; })}
      <button type="button" className="az-menu" onClick={() => setMenu(true)} aria-label="菜单"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg><span>第{shown.round}轮</span>{rush > 0 && <b>{rush}</b>}</button></div>
    <ed.Main v={shown} seat={seat} names={names} can={can} play={play} say={say} idle={idle} dealing={dealing} />
    {toast && <div className="az-toast" role="status">{toast}</div>}
    {ended && <button type="button" className="az-btn main az-back" onClick={() => setBoard(false)}>看结算</button>}
    {step >= 0 && !dealing && <div className="az-guide" role="dialog" aria-label="玩法提示"><p><b>{step + 1}/3</b>{ed.intro[step]}</p><button type="button" className="az-btn main" onClick={() => { if (step < 2) return setStep(step + 1); setStep(-1); store.set("az:intro:" + shown.edition, "1"); }}>{step < 2 ? "下一条" : "开始玩"}</button></div>}
    {look !== null && <Sheet title={`${names[look]}的板`} onClose={() => setLook(null)} wide><div className="az-look"><ed.Board v={shown} seat={look} size={Math.min(innerWidth - 36, innerHeight < 500 ? (innerHeight - 110) * 1.3 : 560)} /></div></Sheet>}
    {rules && <Sheet title="玩法规则" onClose={() => setRules(false)} wide><Rules settings={s.settings} only /></Sheet>}
    {log && <Sheet title="本局记录" onClose={() => setLog(false)}><ol className="az-log">{[...history].reverse().map(e => { const t = ed.log(e, i => names[i]); return t && <li key={e.n} className={e.k === "deal" ? "mark" : ""}>{t}{e.auto ? "（超时代走）" : ""}</li>; })}</ol></Sheet>}
    {menu && <Sheet title="菜单" onClose={() => setMenu(false)}><div className="az-menu-body">
      <div className="az-emotes">{AZ_EMOTES.map(e => <button type="button" key={e} onClick={() => { room.emote(e); setMenu(false); }} aria-label={`发表情 ${e}`}>{e}</button>)}</div>
      <div className="az-two"><button type="button" className="az-btn" onClick={() => { setMenu(false); setRules(true); }}>玩法规则</button><button type="button" className="az-btn" onClick={() => { setMenu(false); setLog(true); }}>本局记录</button>
        <button type="button" className="az-btn" aria-pressed={audio} onClick={() => { setSoundOn(!audio); setAudio(!audio); }}>音效：{audio ? "开" : "关"}</button><button type="button" className="az-btn" aria-pressed={song} onClick={() => { store.set("az:music", song ? "off" : "on"); setSong(!song); setMusic(!song); }}>音乐：{song ? "开" : "关"}</button></div>
      <p className="az-setline">{settingsLine(s.settings)}</p>
      {latest.phase === "playing" && s.players.some((p, i) => i !== seat && !p.bot) && <div className="az-people"><small>有人一直不动，可以让人机接替</small>{s.players.map((p, i) => i !== seat && !p.bot && <div key={p.id}><b>{p.name}</b>{host ? <button type="button" className="az-btn sm" onClick={() => room.act({ type: "TAKEOVER", seat: i })}>换成人机</button> : <button type="button" className="az-btn sm" onClick={() => room.act({ type: "VOTE_KICK", seat: i })}>发起投票</button>}</div>)}</div>}
      <div className="az-last"><Actions />{!party && <a className="az-btn" href="/">回游戏大厅</a>}</div></div></Sheet>}
    {s.vote && s.vote.target !== seat && !s.vote.yes.includes(seat) && <div className="az-guide" role="alertdialog"><p>让人机接替 {names[s.vote.target]}？已有 {s.vote.yes.length}/{s.vote.need} 人同意</p><span className="az-two"><button type="button" className="az-btn" onClick={() => room.act({ type: "VOTE_NO" })}>不同意</button><button type="button" className="az-btn main" onClick={() => room.act({ type: "VOTE_KICK", seat: s.vote!.target })}>同意</button></span></div>}
  </div>;
}

/* 暂离、解散、换座这几个按钮由全站统一渲染进 .az-room-actions。这个节点只有一份，菜单打开时搬进菜单，平时收在根节点里 */
const actions = document.createElement("span"); actions.className = "az-room-actions";
let home: HTMLElement | null = null;
const park = (el: HTMLElement | null) => { home = el; if (el && !actions.isConnected) el.append(actions); };
function Actions() { const ref = useRef<HTMLSpanElement>(null); useLayoutEffect(() => { ref.current!.append(actions); return () => { if (home) home.append(actions); else actions.remove(); }; }, []); return <span className="az-acts" ref={ref} />; }

/* ———— 结算：先把成品墙一块块装上框，同时逐项清点分数 ———— */
function Results({ room, v, names, seat, host, party, ed, onBoard }: { room: Room; v: AzView; names: string[]; seat: number; host: boolean; party: boolean; ed: Edition; onBoard: () => void }) {
  const list = [...v.results!].sort((a, b) => a.rank - b.rank || a.seat - b.seat), rows = Math.max(...list.map(r => r.parts.length)), still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [at, setAt] = useState(still ? rows + 1 : 0), done = at > rows, wins = list.filter(r => r.rank === list[0].rank), [pick, setPick] = useState(seat), its = list.find(r => r.seat === pick)!, art = useMemo(() => ed.art(v, pick), [ed, v, pick]);
  useEffect(() => { window.scrollTo(0, 0); }, []);
  useEffect(() => { if (done) return void cue("win"); const t = setTimeout(() => { if (at) cue("score"); setAt(at + 1); }, at ? 620 : 1300); return () => clearTimeout(t); }, [at, done]);
  const upto = (r: typeof list[0]) => r.parts.slice(0, at).reduce((x, p) => x + p.pts, 0);
  return <div className="az-result" style={{ "--end-top": `url(/assets/az/end-${v.edition}-top.webp)`, "--end-low": `url(/assets/az/end-${v.edition}-low.webp)` } as React.CSSProperties} data-many={list.length > 2 || undefined}>
    <h1 key={String(done)}>{!done ? "清点花砖" : wins.some(w => w.seat === seat) ? (wins.length > 1 ? "并列第一" : "你赢了") : `${wins.map(w => names[w.seat]).join("、")}赢了`}</h1>
    <figure className="az-show" style={{ "--ar": art.h / art.w } as React.CSSProperties}><Mosaic art={art} id={String(pick)} /><figcaption><b>{names[pick]}的{WORK[v.edition]}</b>{done && <SaveArt art={art} title={editionOf(v.edition)!.name} name={names[pick]} score={its.total} />}</figcaption></figure>
    <div className="az-tally"><div className="az-rank">{list.map((r, i) => <button type="button" key={r.seat} aria-pressed={pick === r.seat} className={"az-r" + (done && r.rank === list[0].rank ? " win" : "")} style={{ "--i": i } as React.CSSProperties} onClick={() => setPick(r.seat)} aria-label={`看${names[r.seat]}的成品`}><span className="az-r-n">{done ? r.rank : ""}</span><b>{names[r.seat]}{r.seat === seat ? "（你）" : ""}</b><strong>{done ? r.total : <RollingNumber value={upto(r)} />}</strong></button>)}</div>
      <div className="az-r-parts">{its.parts.map((p, i) => <span key={i} className={i < at ? "in" : ""}><i>{p.label}</i><b>{p.pts > 0 && i ? "+" : ""}{p.pts}</b></span>)}</div>
      {done && !party && !host && <p className="az-setline">等房主开下一局</p>}</div>
    <div className="az-start">{!done ? <button type="button" className="az-btn big" onClick={() => setAt(rows + 1)}>直接看总分</button> : <><button type="button" className="az-btn big" onClick={onBoard}>回到牌桌</button>{!party && host && <button type="button" className="az-btn main big" onClick={() => room.act({ type: "REMATCH" })}>再来一局</button>}</>}</div></div>;
}

export function Azul(credentials: { code?: string; token?: string } = {}) {
  const room = useAZRoom(credentials), s = room.snapshot, v = s?.view, seat = s?.players.findIndex(p => p.id === s.mySeat) ?? -1;
  useRoomErrorToast(room.error);
  useTurnAlert(!!v && v.phase === "playing" && s!.waiting.includes(seat), { sound: false });
  const seated = !!v && seat >= 0, Table = v ? TABLES[v.edition] : null;
  return tokenRoomView(room, "az", !!credentials.code, "az-btn sm", <div className={"az-root" + (seated ? " playing" : "")}><div className="az-bg" aria-hidden="true"><i /></div><span hidden ref={park} />
    {s?.kicked ? <div className="az-lobby"><h2>你已离开这一局</h2><p className="az-setline">你的座位由人机接替。</p>{!credentials.code && <a className="az-btn main big" href="/?game=az">回到花砖物语</a>}</div>
      : seated && Table ? <Suspense fallback={<p className="az-load">正在摆桌……</p>}><Table room={room} party={!!credentials.code} /></Suspense> : <Lobby room={room} />}</div>, ".az-room-actions");
}
