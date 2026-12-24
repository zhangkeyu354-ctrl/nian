/** 两款出包魔法师共用的外壳：顶栏、入口、准备页、弹窗、倒计时、爬塔。 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import "./ab.css";
import { CLOCKS, SAYINGS, type Base, type RoomAction, type RoomSnapshot } from "../../../../packages/abraca/src/protocol.ts";
import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { getNickname, NICKNAME_MAX, setNickname } from "../nickname.ts";
import { haptic, rejectFeedback } from "../feel/index.ts";
import { Burst, Wizard } from "./art.tsx";
import { createRoom, seatKey, useRoom, type Game, type Net } from "./net.ts";
import { cue, isMuted, setMuted } from "./sfx.ts";

export type Go<M, O> = (a: RoomAction<M, O>) => Promise<boolean>;
export interface PlayProps<V, O, M> { snap: RoomSnapshot<V, O>; me: number; host: boolean; party: boolean; go: Go<M, O>; busy: boolean; root: RefObject<HTMLElement | null>; say: (k: number) => void }
export interface GameKit<V, O extends object, M> {
  game: Game; title: string; min: number; max: number; pitch: string; /** 准备页顶上一排人像 */ Strip: () => ReactNode; Rules: () => ReactNode;
  options: { key: keyof O & string; title: string; text: string }[];
  /** 开局以后整个中间部分都归它 */
  Play: (p: PlayProps<V, O, M>) => ReactNode;
}
export const seatVar = (i: number) => ({ "--i": i }) as CSSProperties;

export function Sheet({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { const old = document.activeElement as HTMLElement | null; ref.current?.focus(); const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(); }; addEventListener("keydown", key); return () => { removeEventListener("keydown", key); old?.focus?.(); }; }, []);
  return <div className="ab-mask" onClick={e => { if (e.target === e.currentTarget) close(); }}><div className="ab-sheet" role="dialog" aria-modal="true" aria-label={title} ref={ref} tabIndex={-1}>
    <header><h2>{title}</h2><button type="button" className="ab-btn small" onClick={close}>关闭</button></header><div className="ab-sheet-body">{children}</div></div></div>;
}
/** 牌桌放不下就一级一级收紧，直到一屏放得下。
 * 收到最紧还放不下（派对房顶上开着规则速览或语音提示条），就把整页撑高让它能往下滑，底部按钮靠 CSS 吸在屏幕下沿。 */
export function useFit(ref: RefObject<HTMLElement | null>, deps: unknown[]) {
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const app = el.closest<HTMLElement>(".ab-app"), outer = app?.parentElement; let w = 0, h = 0, room = 0;
    const fit = () => {
      if (app) app.style.minHeight = "";
      let over = 0;
      for (let k = 0; k <= 4; k++) { el.dataset.fit = [1, 2, 3, 4].slice(0, k).join(" "); over = el.scrollHeight - el.clientHeight; if (over <= 1) break; }
      if (app && over > 1) app.style.minHeight = app.offsetHeight + over + "px";
      w = el.clientWidth; h = el.clientHeight; room = outer?.clientHeight ?? 0;
    };
    fit(); if (typeof ResizeObserver === "undefined") return;
    const o = new ResizeObserver(() => { if (el.clientWidth !== w || el.clientHeight !== h || (outer?.clientHeight ?? 0) !== room) fit(); });
    o.observe(el); if (outer) o.observe(outer);
    return () => { o.disconnect(); if (app) app.style.minHeight = ""; };
  }, deps);
}
/** 还剩几秒。服务器时间和手机时间可能不一样，用快照里的 now 对表。 */
export function useLeft(snap: { wait: { until: number } | null; now: number }) {
  const gap = useRef({ now: 0, at: 0 }); if (gap.current.now !== snap.now) gap.current = { now: snap.now, at: Date.now() };
  const [, tick] = useState(0); useEffect(() => { if (!snap.wait) return; const t = setInterval(() => tick(x => x + 1), 500); return () => clearInterval(t); }, [snap.wait?.until]);
  return snap.wait ? Math.max(0, Math.ceil((snap.wait.until - snap.now - (Date.now() - gap.current.at)) / 1000)) : null;
}
/** 牌桌上喊的话：谁喊的、喊了什么，两秒半后消失 */
export function useSay(net: { socket: { on: Function; off: Function } | null }, game: Game) {
  const [said, setSaid] = useState<Record<number, { k: number; id: number }>>({}), n = useRef(0);
  useEffect(() => {
    const s = net.socket; if (!s) return; const timers = new Set<ReturnType<typeof setTimeout>>();
    const hear = (m: { seat: number; k: number }) => { const id = ++n.current; setSaid(x => ({ ...x, [m.seat]: { k: m.k, id } })); cue("pick"); const t = setTimeout(() => { timers.delete(t); setSaid(x => x[m.seat]?.id === id ? Object.fromEntries(Object.entries(x).filter(([k]) => Number(k) !== m.seat)) : x); }, 2500); timers.add(t); };
    s.on(game + ":say", hear); return () => { s.off(game + ":say", hear); timers.forEach(clearTimeout); };
  }, [net.socket, game]);
  return said;
}
/** 等别人的时候可以起哄 */
export function SayBar({ say }: { say: (k: number) => void }) {
  const [rest, setRest] = useState(false); useEffect(() => { if (!rest) return; const t = setTimeout(() => setRest(false), 1300); return () => clearTimeout(t); }, [rest]);
  return <div className="ab-saybar" role="group" aria-label="喊一句">{SAYINGS.map((t, k) => <button type="button" key={t} disabled={rest} onClick={() => { say(k); setRest(true); }}>{t}</button>)}</div>;
}

/** 爬塔：goal 级台阶，从 from 一级一级走到 to。 */
export function Climb({ goal, from, to, names, me, win }: { goal: number; from: number[]; to: number[]; names: string[]; me: number; win: number[] }) {
  const [pos, setPos] = useState(from), most = Math.max(0, ...to.map((x, i) => x - from[i]!));
  useEffect(() => { const ts: ReturnType<typeof setTimeout>[] = []; for (let k = 1; k <= most; k++) ts.push(setTimeout(() => { cue("step"); setPos(to.map((x, i) => Math.min(x, from[i]! + k))); }, 1300 + k * 380)); if (win.length) ts.push(setTimeout(() => { cue("win"); haptic("success"); }, 1500 + most * 380)); return () => ts.forEach(clearTimeout); }, []);
  const w = 100 / (goal + 1.35), H = 200, up = (s: number) => 32 + s * (100 / goal);
  return <div className="ab-climb" role="img" aria-label={names.map((n, i) => `${n}在第 ${to[i]} 层`).join("，")}>
    <svg viewBox={`0 0 ${(goal + 1.35) * 40} ${H}`} preserveAspectRatio="none" aria-hidden="true">{Array.from({ length: goal + 1 }, (_, s) => { const h = up(s), last = s === goal, x = s * 40, wd = last ? 54 : 40; return <g key={s}><rect x={x} y={H - h} width={wd + .5} height={h} fill={last ? "#e5432f" : s % 2 ? "#2c3163" : "#1d2149"}/><rect x={x} y={H - h} width={wd + .5} height="7" fill={last ? "#f9bd31" : "#fff0d2"}/></g>; })}</svg>
    {Array.from({ length: goal + 1 }, (_, s) => <b key={s} style={{ left: `${(s + (s === goal ? .67 : .5)) * w}%` }}>{s === goal ? "塔顶" : s || "地面"}</b>)}
    {to.map((_, i) => { const s = pos[i]!, mates = pos.flatMap((p, k) => p === s ? [k] : []), k = mates.indexOf(i); return <span key={i} className="ab-climber" data-me={i === me || undefined} data-top={s === goal || undefined} style={{ left: `${(s + (s === goal ? .67 : .5)) * w}%`, bottom: `calc(${up(s) / H * 100}% + ${k * 25}px)`, zIndex: 9 - k }}><Wizard i={i}/></span>; })}
  </div>;
}

/** 总结算：冠军、名次、谁最准、谁出包最多 */
export function Podium({ names, me, host, party, busy, again, champs, did, unit, note, words, rows }: { names: string[]; me: number; host: boolean; party: boolean; busy: boolean; again: () => void; champs: number[]; did: string; unit: string; note: string; words: [string, string]; rows: { score: number; tally: [number, number] }[] }) {
  const order = rows.map((_, i) => i).sort((a, b) => Number(champs.includes(b)) - Number(champs.includes(a)) || rows[b]!.score - rows[a]!.score), rate = (i: number) => rows[i]!.tally[0] / Math.max(1, rows[i]!.tally[0] + rows[i]!.tally[1]);
  // 并列就不发称号
  const top = (f: (i: number) => number) => { const best = Math.max(...rows.map((_, i) => f(i))), who = order.filter(i => f(i) === best); return best > 0 && who.length === 1 ? who[0] : -1; }, worst = top(i => rows[i]!.tally[1]), sharp = top(rate);
  useEffect(() => { cue("win"); }, []);
  return <section className="ab-final"><div className="ab-crown"><Burst className="burst" a="#f9bd31" b="#fff0d2"/><i aria-hidden="true">{Array.from({ length: 16 }, (_, i) => <span key={i} style={seatVar(i)}/>)}</i>{champs.map(i => <Wizard key={i} i={i} mood="win"/>)}</div>
    <h2>{champs.length === 1 && champs[0] === me ? "你" : champs.map(i => names[i]).join("和")}{did}</h2><p>{note}</p>
    <ol>{order.map((i, k) => <li key={i} data-me={i === me || undefined} style={{ "--k": k } as CSSProperties}><b>{champs.includes(i) ? 1 : k + 1}</b><Wizard i={i}/><span><strong>{names[i]}</strong><small>{words[0]} {rows[i]!.tally[0]} 次，{words[1]} {rows[i]!.tally[1]} 次</small></span>{i === worst ? <em data-t="bad">出包王</em> : i === sharp ? <em>最准</em> : null}<strong>{rows[i]!.score}<small>{unit}</small></strong></li>)}</ol>
    <footer>{party ? <p role="status">马上回到房间</p> : host ? <button type="button" className="ab-btn main" data-testid="ab-again" disabled={busy} onClick={again}>再来一局</button> : <p role="status">等房主再开一局</p>}{!party && <a className="ab-btn" href="/">回大厅</a>}</footer></section>;
}

function Shell({ kit, code, party, tools, children, stage, root }: { kit: { title: string; game: Game; Rules: () => ReactNode }; code?: string; party?: boolean; tools?: ReactNode; children: ReactNode; stage: string; root: RefObject<HTMLElement | null> }) {
  const [mute, setMute] = useState(isMuted()), [rules, setRules] = useState(false);
  // 微信内置浏览器的 100dvh 会比看得见的高，用实际高度；派对房由外壳给 --app-h。
  useEffect(() => {
    if (party) return; const set = () => { const h = Math.round(window.innerHeight); if (h) root.current?.style.setProperty("--app-h", h + "px"); };
    set(); const late = setTimeout(set, 400); addEventListener("resize", set); window.visualViewport?.addEventListener("resize", set); return () => { clearTimeout(late); removeEventListener("resize", set); window.visualViewport?.removeEventListener("resize", set); };
  }, [party]);
  return <main className="ab-app" ref={root} data-game={kit.game} data-party={party || undefined} data-stage={stage} data-testid={kit.game + "-room"}>
    <header className="ab-top">{!party && <a className="ab-tool" href="/">‹ 大厅</a>}<h1>{kit.title}</h1>
      <div>{tools}<button type="button" className="ab-tool" onClick={() => { cue("tap"); setRules(true); }}>规则</button><button type="button" className="ab-tool" aria-pressed={!mute} onClick={() => { setMuted(!mute); setMute(!mute); if (mute) cue("turn"); }}>{mute ? "音效关" : "音效开"}</button></div></header>
    {children}<canvas className="ab-bits" aria-hidden="true"/><div className="ab-layer" aria-hidden="true"/>{rules && <Sheet title="怎么玩" close={() => setRules(false)}><kit.Rules/></Sheet>}
  </main>;
}
/** 在入口填过昵称的人，进房后直接坐下 */
const sitLater = (game: Game, code: string) => { try { if (getNickname()) sessionStorage.setItem(game + "-sit", code); } catch { /* 无痕模式 */ } };
const sitNow = (game: Game, code: string) => { try { if (sessionStorage.getItem(game + "-sit") !== code) return false; sessionStorage.removeItem(game + "-sit"); return true; } catch { return false; } };

function Entry<V, O extends object, M>({ kit, direct, nonce }: { kit: GameKit<V, O, M>; direct: boolean; nonce: string }) {
  const [name, setName] = useState(getNickname() || ""), [code, setCode] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false), root = useRef<HTMLElement>(null);
  const go = async () => { setBusy(true); setError(""); const r = await createRoom(kit.game, nonce); setBusy(false); if (r.ok) { sitLater(kit.game, r.code); location.replace(`/?game=${kit.game}&room=${r.code}`); } else setError(r.error); };
  useEffect(() => { if (direct) void go(); }, []);
  return <Shell kit={kit} stage="entry" root={root}><section className="ab-entry"><img className="ab-cover" src={`/assets/hall/${kit.game}-wide.webp`} width="1120" height="630" alt=""/><p>{kit.pitch}</p>
    <label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" placeholder="你叫什么" onChange={e => setName(e.target.value)}/></label>
    <button type="button" className="ab-btn main" disabled={busy} onClick={() => { cue("tap"); if (name.trim()) setNickname(name.trim()); void go(); }}>{busy ? "正在开门…" : "开一桌"}</button>
    <form onSubmit={e => { e.preventDefault(); if (name.trim()) setNickname(name.trim()); sitLater(kit.game, code); location.href = `/?game=${kit.game}&room=${code}`; }}><input value={code} maxLength={4} aria-label="朋友的房号" placeholder="房号" onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}/><button className="ab-btn" disabled={code.length !== 4}>进朋友的桌</button></form>
    {error && <p className="ab-error" role="alert">{error}</p>}</section></Shell>;
}
function Lobby<V, O extends object, M>({ kit, snap, me, host, party, net, go, busy }: { kit: GameKit<V, O, M>; snap: RoomSnapshot<V, O>; me: number; host: boolean; party: boolean; net: Net<V, O, M>; go: Go<M, O>; busy: boolean }) {
  const [name, setName] = useState(getNickname() || ""), [note, setNote] = useState(""), n = snap.players.length, set = snap.settings, away = snap.players.find(p => !p.online), no = !host || busy;
  const change = (settings: object) => { cue("tap"); void go({ type: "SETTINGS", settings: settings as Partial<O & Base> }); }, why = n < kit.min ? `还差 ${kit.min - n} 人，可以加电脑` : away ? `等${away.name}回来` : "";
  return <section className="ab-lobby"><div className="ab-strip" aria-hidden="true"><kit.Strip/></div>
    {!party && <div className="ab-invite"><span>房号</span><b data-testid="ab-code">{snap.code}</b><button type="button" className="ab-btn small" onClick={() => { void navigator.clipboard?.writeText(location.href).then(() => setNote("复制好了，发给朋友"), () => setNote("复制不了，把房号告诉朋友")); }}>复制邀请链接</button>{note && <small role="status">{note}</small>}</div>}
    <ul className="ab-people">{snap.players.map((p, i) => <li key={p.id} data-off={!p.online || undefined}><Wizard i={i}/><b>{p.name}</b><small>{p.bot ? "电脑" : !p.online ? "不在线" : p.host ? "房主" : "已到"}</small>
      {host && p.bot && <button type="button" disabled={busy} onClick={() => void go({ type: "REMOVE_BOT", target: p.id })}>移走</button>}
      {host && !party && !p.bot && !p.host && (p.online ? <button type="button" disabled={busy} onClick={() => void go({ type: "TRANSFER_HOST", target: p.id })}>给房主</button> : <button type="button" disabled={busy} onClick={() => void go({ type: "KICK", target: p.id })}>请离开</button>)}</li>)}
      {host && n < kit.max && <li className="add"><button type="button" data-testid="ab-add-bot" disabled={busy} onClick={() => { cue("pick"); void go({ type: "ADD_BOT" }); }}>＋ 加电脑</button></li>}</ul>
    {me < 0 && !party ? <form className="ab-sit" onSubmit={e => { e.preventDefault(); if (name.trim()) void net.claim(name.trim()).then(err => { if (err) rejectFeedback(err); }); }}><label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" onChange={e => setName(e.target.value)}/></label><button className="ab-btn main" disabled={!net.online || !name.trim() || n >= kit.max}>{n >= kit.max ? "坐满了" : "坐下"}</button></form> : <>
      {kit.options.map(({ key, title, text }) => <button type="button" role="switch" aria-checked={!!(set as Record<string, unknown>)[key]} key={key} data-testid={"ab-opt-" + key} className="ab-switch" disabled={no} onClick={() => change({ [key]: !(set as Record<string, unknown>)[key] })}><i aria-hidden="true"/><span><b>{title}</b><small>{text}</small></span></button>)}
      <div className="ab-row"><span>每一步想多久</span><div className="ab-seg" role="group" aria-label="每一步想多久">{CLOCKS.map(c => <button type="button" key={c} aria-pressed={set.clock === c} disabled={no} onClick={() => change({ clock: c })}>{c ? c + " 秒" : "不限"}</button>)}</div></div>
      <label className="ab-row"><span>谁先手</span><select value={set.starterId ?? ""} disabled={no} onChange={e => change({ starterId: e.target.value || null })}><option value="">随机</option>{snap.players.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <footer>{host ? <button type="button" className="ab-btn main" data-testid="ab-start" disabled={busy || !!why} onClick={() => { cue("chant"); void go({ type: "START" }); }}>{why || "开始"}</button> : <p role="status">等房主开始</p>}</footer></>}
  </section>;
}
function Room<V extends { phase: string }, O extends object, M>({ kit, code, token }: { kit: GameKit<V, O, M>; code: string; token?: string }) {
  const net = useRoom<V, O, M>(kit.game, code, token), root = useRef<HTMLElement>(null), party = !!token, [busy, setBusy] = useState(false), lock = useRef(false), [back, setBack] = useState(getNickname() || ""), [menu, setMenu] = useState(false), said = useSay(net, kit.game);
  const snap = net.snap, me = snap?.players.findIndex(p => p.id === snap.mySeat) ?? -1, host = !!snap?.players[me]?.host, empty = !!snap && !snap.view && me < 0 && !party && net.online;
  useEffect(() => { const name = getNickname(); if (empty && name && sitNow(kit.game, code)) void net.claim(name).then(err => { if (err) rejectFeedback(err); }); }, [empty]);
  const go: Go<M, O> = async a => { if (lock.current) return false; lock.current = true; setBusy(true); try { const err = await net.act(a); if (err) { cue("bad"); rejectFeedback(err); } return !err; } finally { lock.current = false; setBusy(false); } };
  const wait = busy || !net.online;
  return <TokenRoomLifecycle socket={net.socket} game={kit.game} code={code} host={!party && host} party={party} tokenKey={seatKey(kit.game, code)} buttonClass="ab-btn" actionTarget="#ab-room-actions" mySeatId={snap?.mySeat ?? null} players={snap?.players} inGame={!!snap?.view}>
    <Shell kit={kit} code={code} party={party} root={root} stage={snap?.view?.phase ?? "lobby"} tools={<>{!party && snap && <button type="button" className="ab-tool" onClick={() => setMenu(true)}>房间</button>}</>}>
      {snap && !net.online && <p className="ab-offline" role="status">网络断了，正在重连<button type="button" onClick={() => void net.retry()}>重试</button></p>}
      {net.error && <p className="ab-error" role="alert">{net.error}{!snap && <a href={"/?game=" + kit.game}>去开新的一桌</a>}</p>}
      {!snap ? !net.error && <p className="ab-loading" role="status">正在进门…</p> : !snap.view ? <Lobby kit={kit} snap={snap} me={me} host={host} party={party} net={net} go={go} busy={wait}/> : <kit.Play key={snap.match} snap={snap} me={me} host={host} party={party} go={go} busy={wait} root={root} say={net.say}/>}
      {snap?.view && me < 0 && !party && <form className="ab-back" onSubmit={e => { e.preventDefault(); if (back.trim()) void net.claim(back.trim()).then(err => { if (err) rejectFeedback(err); }); }}><span>你在旁观</span><input value={back} maxLength={NICKNAME_MAX} aria-label="接回座位的昵称" onChange={e => setBack(e.target.value)}/><button className="ab-btn small" disabled={!back.trim()}>接回座位</button></form>}
      <Shouts said={said} root={root}/>
      {menu && snap && <Sheet title="房间" close={() => setMenu(false)}><p><b>房号 {code}</b><br/>{snap.players.map(p => p.name + (p.host ? "（房主）" : "") + (p.online ? "" : "，离线")).join("、")}</p><p>断线 40 秒后，轮到你时会替你走一步稳妥的，回来就能接着玩</p></Sheet>}
      <div id="ab-room-actions" data-open={menu || !snap?.view || undefined}/>
    </Shell></TokenRoomLifecycle>;
}
/** 喊的话冒在那个人的头像旁边 */
function Shouts({ said, root }: { said: Record<number, { k: number; id: number }>; root: RefObject<HTMLElement | null> }) {
  return <>{Object.entries(said).map(([seat, { k, id }]) => { const a = root.current?.querySelector(`[data-seat="${seat}"] .ab-wizard`)?.getBoundingClientRect(), b = root.current?.getBoundingClientRect(); return a && b ? <span key={id} className="ab-say" role="status" style={{ left: Math.min(a.right - b.left + 4, b.width - 104), top: a.top - b.top }}>{SAYINGS[k]}</span> : null; })}</>;
}
export function GameRoot<V extends { phase: string }, O extends object, M>({ kit, code: raw, token }: { kit: GameKit<V, O, M>; code?: string; token?: string }) {
  const q = new URLSearchParams(location.search), code = raw ?? q.get("room")?.toUpperCase();
  return code && /^[A-Z0-9]{4,8}$/.test(code) ? <Room kit={kit} code={code} token={token}/> : <Entry kit={kit} direct={q.get("new") === "1"} nonce={q.get("launch") ?? ""}/>;
}
