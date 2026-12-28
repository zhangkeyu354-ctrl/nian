import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import "./ld.css";
import { coop, debt, MAX, MODES, open as openCell, usesDoubleAmulets, type AmuletMode, type Mode, type Team } from "../../../../packages/landmarks/src/engine.ts";
import { NEAR } from "../../../../packages/landmarks/src/hex.ts";
import type { LdAction, LdPlayer, LdSnapshot } from "../../../../packages/landmarks/src/protocol.ts";
import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { getNickname, NICKNAME_MAX, setNickname } from "../nickname.ts";
import { rejectFeedback } from "../feel/index.ts";
import { Dock, ending, type Go } from "./Dock.tsx";
import { Crew, Hud } from "./Hud.tsx";
import { Island, Word } from "./Island.tsx";
import { createRoom, seatKey, useLdRoom, type LdNet } from "./net.ts";
import { Compass, Confirm, Face, isItem, Item, NAMES, Sheet, TEAMS, teamStyle, type Ask } from "./parts.tsx";
import { Rules } from "./Rules.tsx";
import { cue, isMuted, primeAudio, setMuted, shore } from "./sfx.ts";
import { eased, useIntro, useStage, type Act } from "./stage.ts";

function Shell({ code, party, tools, children, stage, round, leave, versus, amuletMode }: { code?: string; party?: boolean; tools?: ReactNode; children: ReactNode; stage: string; round?: string; leave?: () => void; versus?: boolean; amuletMode?: AmuletMode }) {
  const [mute, setMute] = useState(isMuted()), [rules, setRules] = useState(false), ref = useRef<HTMLElement>(null);
  // 微信内置浏览器的 100dvh 会比看得见的高，用实际高度；派对房由外壳给 --app-h。键盘弹出来时两种房间都缩到键盘上面，页面不许被顶走。
  useEffect(() => {
    const vv = window.visualViewport, set = () => {
      const n = ref.current; if (!n) return; const plain = vv && Math.abs(vv.scale - 1) < .01, typing = plain && innerHeight - vv.height > 120 && document.activeElement instanceof HTMLInputElement && n.contains(document.activeElement);
      if (typing) scrollTo(0, 0); const h = Math.round((plain ? vv.height : innerHeight) - (party ? n.getBoundingClientRect().top : 0));
      if (party && !typing) n.style.removeProperty("--app-h"); else if (h > 0) n.style.setProperty("--app-h", h + "px");
    };
    set(); const late = setTimeout(set, 400); addEventListener("resize", set); vv?.addEventListener("resize", set); vv?.addEventListener("scroll", set);
    return () => { clearTimeout(late); removeEventListener("resize", set); vv?.removeEventListener("resize", set); vv?.removeEventListener("scroll", set); };
  }, [party]);
  return <main className="ld-app" onPointerDownCapture={primeAudio} ref={ref} data-party={party || undefined} data-ld-stage={stage} data-testid="ld-room" data-code={code}><i className="ld-waves" aria-hidden="true"/>
    <header className="ld-bar">{!party && <a className="ld-tool" href="/" onClick={e => { if (!leave || e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); leave(); }}>‹ 大厅</a>}<h1>神秘导语{round && <small>{round}</small>}</h1>
      <div className="ld-tools">{tools}<button type="button" className="ld-tool" onClick={() => { cue("tap"); setRules(true); }}>规则</button><button type="button" className="ld-tool" aria-pressed={!mute} onClick={() => { setMuted(!mute); setMute(!mute); if (mute) cue("pick"); }}>{mute ? "音效关" : "音效开"}</button></div></header>
    {children}{rules && <Rules versus={versus} amuletMode={amuletMode} close={() => setRules(false)}/>}
  </main>;
}
/** 在入口填过昵称的人，进房后直接坐下，不用再填一次。 */
const sitLater = (code: string) => { try { if (getNickname()) sessionStorage.setItem("ld-sit", code); } catch { /* 无痕模式 */ } };
const sitNow = (code: string) => { try { if (sessionStorage.getItem("ld-sit") !== code) return false; sessionStorage.removeItem("ld-sit"); return true; } catch { return false; } };
const Cover = () => <div className="ld-cover" role="img" aria-label="海上一座长满丛林的小岛"/>;

function Entry({ direct, nonce }: { direct: boolean; nonce: string }) {
  const [name, setName] = useState(getNickname() || ""), [code, setCode] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); setError(""); const r = await createRoom(nonce); setBusy(false); if (r.ok) { sitLater(r.code); location.replace("/?game=ld&room=" + r.code); } else setError(r.error); };
  useEffect(() => { if (direct) void go(); }, []);
  return <Shell stage="entry"><section className="ld-entry"><Cover/><div className="ld-card"><p>一个人看着地图给词，一次只给一个。其他人猜这个词该放在岛上哪里，翻开丛林找宝藏，再赶在水喝完前离岛。</p>
    <label>昵称<input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" placeholder="你叫什么" onChange={e => setName(e.target.value)}/></label>
    <button type="button" className="ld-btn main" disabled={busy} onClick={() => { if (name.trim()) setNickname(name.trim()); void go(); }}>{busy ? "正在开桌" : "开一桌"}</button>
    <form className="ld-row" onSubmit={e => { e.preventDefault(); if (name.trim()) setNickname(name.trim()); sitLater(code); location.href = "/?game=ld&room=" + code; }}><input value={code} maxLength={4} aria-label="朋友的房号" placeholder="房号" onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}/><button className="ld-btn" disabled={code.length !== 4}>进朋友的桌</button></form>
    {error && <p className="ld-error" role="alert">{error}</p>}</div></section></Shell>;
}

export function Lobby({ snap, me, host, party, net, go, busy }: { snap: LdSnapshot; me: number; host: boolean; party: boolean; net: LdNet; go: Go; busy: boolean }) {
  const [name, setName] = useState(getNickname() || ""), [note, setNote] = useState(""), [open, setOpen] = useState<string | null>(null), [ask, setAsk] = useState<Ask | null>(null), n = snap.players.length, mode = snap.settings.mode, versus = mode === "versus", away = snap.players.find(p => !p.online), count = (t: Team) => snap.players.filter(p => p.team === t).length;
  const why = !n ? "先坐下" : n < MODES[mode].min ? versus ? `双队要 4 个人，还差 ${4 - n} 个` : "再来一个人就能开" : versus && [0, 1].some(t => count(t as Team) < 2) ? "每队至少 2 个人" : away ? `等${away.name}回来` : "";
  const act = (a: LdAction) => { cue("pick"); setOpen(null); void go(a); };
  const seat = (p: LdPlayer) => { const i = snap.players.indexOf(p), self = i === me, can = (host || self) && me >= 0; return <li key={p.id} data-off={!p.online || undefined} data-nav={p.nav || undefined}><button type="button" className="ld-seat" disabled={!can || busy} aria-expanded={can ? open === p.id : undefined} data-testid={"ld-seat-" + i} onClick={() => setOpen(open === p.id ? null : p.id)}><Face seat={i} name={p.name}/><span><b>{p.name}</b><small>{[self && "你", !p.online ? "不在线" : p.host && "房主", p.nav ? "向导" : !p.host && "探险者"].filter(Boolean).join("·")}</small></span>{p.nav && <span className="ld-role"><Compass size={20}/></span>}</button>
    {open === p.id && (host || versus || !p.nav) && <div className="ld-seat-more">{!p.nav && <button type="button" className="ld-btn" onClick={() => act({ type: "NAV", target: p.id })}>{self ? "我来当向导" : "让他当向导"}</button>}{versus && <button type="button" className="ld-btn" onClick={() => act({ type: "TEAM", target: p.id, team: p.team ? 0 : 1 })}>换到{TEAMS[p.team ? 0 : 1]}</button>}
      {host && !party && !self && (p.online ? <button type="button" className="ld-btn quiet" onClick={() => setAsk({ title: `把房主交给${p.name}？`, text: "之后由他改设置和开局，你还坐在桌上。", yes: "交给他", run: () => act({ type: "TRANSFER_HOST", target: p.id }) })}>交出房主</button> : <button type="button" className="ld-btn quiet" onClick={() => act({ type: "KICK_OFFLINE", target: p.id })}>移走</button>)}</div>}</li>; };
  return <section className="ld-lobby">{ask && <Confirm ask={ask} close={() => setAsk(null)}/>}<div className="ld-scroll"><Cover/><div className="ld-card">
    {!party && <div className="ld-invite"><span>房号</span><b data-testid="ld-code">{snap.code}</b><button type="button" className="ld-btn" onClick={() => { void navigator.clipboard?.writeText(location.href).then(() => setNote("复制好了，发给朋友"), () => setNote("复制不了，把房号告诉朋友")); }}>复制邀请链接</button>{note && <small role="status">{note}</small>}</div>}
    <div className="ld-modes" role="group" aria-label="玩法">{(Object.keys(MODES) as Mode[]).map(k => <button type="button" key={k} aria-pressed={mode === k} data-testid={"ld-mode-" + k} disabled={!host || busy} onClick={() => act({ type: "SETTINGS", settings: { mode: k } })}><span>{k === "versus" ? <><Item id="green"/><Item id="blue"/></> : Array.from({ length: MODES[k].treasures - 1 }, (_, i) => <Item key={i} id="treasure"/>)}</span><b>{MODES[k].name}</b><small>{k === "versus" ? `4–${MAX} 人` : `2–${MAX} 人`}</small></button>)}</div>
    <p className="ld-tip">{MODES[mode].line}</p>
    {versus && <section className="ld-amulet-options" aria-label="双队对抗护身符规则">
      <h3><Item id="amulet" size={24}/>护身符规则</h3>
      <div role="group" aria-label="选择护身符规则">
        <button type="button" data-testid="ld-amulet-official" aria-pressed={!usesDoubleAmulets(snap.settings)} disabled={!host || busy} onClick={() => act({ type: "SETTINGS", settings: { amuletMode: "official" } })}><b>官方规则（默认）</b><small>岛上 1 枚 · 后手自带 1 枚</small></button>
        <button type="button" data-testid="ld-amulet-double" aria-pressed={usesDoubleAmulets(snap.settings)} disabled={!host || busy} onClick={() => act({ type: "SETTINGS", settings: { amuletMode: "double-on-island" } })}><b>双枚在岛（变体）</b><small>岛上 2 枚 · 两队开局均无</small></button>
      </div>
      <p className="ld-tip">{host ? "按本桌喜好选择，仅双队对抗有效。" : "护身符设置由房主调整。"}</p>
    </section>}
    {versus ? <div className="ld-teams">{([0, 1] as Team[]).map(t => <div key={t} style={teamStyle(t)}><h3>{TEAMS[t]}<small>{count(t)} 人</small></h3><ul className="ld-people">{snap.players.filter(p => p.team === t).map(seat)}</ul></div>)}</div> : <ul className="ld-people">{snap.players.map(seat)}</ul>}
    {n > 0 && me >= 0 && <p className="ld-tip">{host ? "点名字换向导" + (versus ? "、换队" : "") : "点自己的名字报名当向导" + (versus ? "、换队" : "")}</p>}
    {versus && host && n > 3 && <button type="button" className="ld-btn" disabled={busy} onClick={() => act({ type: "SHUFFLE" })}>随机分队</button>}
    {me < 0 && !party && <form className="ld-row" onSubmit={x => { x.preventDefault(); if (name.trim()) void net.claim(name.trim()).then(err => { if (err) rejectFeedback(err); }); }}><input value={name} maxLength={NICKNAME_MAX} autoComplete="nickname" aria-label="昵称" placeholder="昵称" onChange={x => setName(x.target.value)}/><button className="ld-btn main" disabled={!net.online || !name.trim() || n >= MAX}>{n >= MAX ? "坐满了" : "坐下"}</button></form>}</div></div>
    {(me >= 0 || party) && <footer>{host ? <button type="button" className="ld-btn main" data-testid="ld-start" disabled={busy || !!why} onClick={() => void go({ type: "START" })}>{why || "上岛"}</button> : <p role="status">{why || "等房主开始"}</p>}</footer>}
  </section>;
}

const SAY = { start: "", empty: "这里什么都没有", treasure: "找到宝藏！", green: "绿队的宝藏！", blue: "蓝队的宝藏！", water: "找到水源", trap: "踩中陷阱！", curse: "惹上诅咒！", amulet: "找到护身符", exit: "出口到了！" } as const;
function Banner({ act, v }: { act: Act; v: NonNullable<LdSnapshot["view"]> }) {
  const s = act.step, versus = !coop(v), easy = eased(v, s), g = v.got[s.to], note = s.kind === "water" ? s.water ? `补了 ${s.water} 格水` : "水本来就是满的" : s.kind === "trap" ? "水少了，上限也少 1 格" : s.kind === "curse" ? easy ? "护身符正好解掉它" : !versus && g.curse > 1 ? "第二个了，护身符也救不了" : "要靠护身符才能解" : s.kind === "amulet" ? easy ? debt(g) ? "解掉了一个诅咒" : "诅咒解掉了！" : "能解掉一个诅咒" : versus && isItem(s.kind) && s.to !== s.team ? `归${TEAMS[s.to]}` : versus && s.kind === "treasure" ? `归${TEAMS[s.to]}` : "";
  return <div className="ld-banner" role="status" data-kind={s.kind}>{isItem(s.kind) && <Item id={s.kind}/>}<b>{SAY[s.kind]}</b>{note && <span>{note}</span>}</div>;
}
/** 刚上岛先报身份 */
function Role({ v, me, players }: { v: NonNullable<LdSnapshot["view"]>; me: number; players: LdPlayer[] }) {
  const versus = !coop(v), nav = v.navs.includes(me), team = v.teams[me], guide = players[v.navs[versus ? team ?? 0 : 0]]?.name;
  return <div className="ld-role-card" role="status" style={versus ? teamStyle(team) : undefined}>{nav ? <Compass size={42}/> : <Item id="treasure" size={48}/>}<div><b>{me < 0 ? "探险开始" : nav ? "你是向导" : "你是探险者"}</b><span>{me < 0 ? "你在旁观" : versus ? `你在${TEAMS[team]}，${nav ? "只有两队的向导看得到地图" : `向导是${guide}`}` : nav ? "只有你看得到地图" : `听${guide}的词，找出宝藏`}</span></div></div>;
}
/** 合作赢了：带着宝藏坐船离岛 */
const Ship = () => <div className="ld-ship" aria-hidden="true"><i/><span/></div>;
const Coins = () => <div className="ld-coins" aria-hidden="true">{Array.from({ length: 26 }, (_, i) => <i key={i} style={{ "--l": `${(i * 37 + 11) % 100}%`, "--t": `${(i * 53 % 26) * 48}ms`, "--s": `${13 + i * 7 % 9}px`, "--r": `${i % 2 ? 1 : -1}` } as CSSProperties}/>)}</div>;
function Table({ snap, me, act, before, playing, skip, go, busy, host, party, again, intro }: { snap: LdSnapshot; me: number; intro: boolean; act: Act | null; before: LdSnapshot["view"]; playing: boolean; skip: () => void; go: Go; busy: boolean; host: boolean; party: boolean; again: () => void }) {
  const v = snap.view!, versus = !coop(v), placing = !playing && v.phase === "place" && v.objection === null && me >= 0 && v.teams[me] === v.turn && !v.knows[me], [mine, setMine] = useState<number | null>(null), key = `${snap.match}:${v.steps.length}:${v.clue}`;
  useEffect(() => { setMine(v.marks[me] ?? null); }, [key]);
  // 向导先在心里定好去哪格：只记在自己手机上，别人看不到
  const guiding = !playing && v.phase !== "over" && me >= 0 && v.navs[v.turn] === me, [aimed, setAimed] = useState<{ at: string; cell: number } | null>(null), spot = `${snap.match}:${v.steps.length}`, aim = guiding && aimed?.at === spot && openCell(v, aimed.cell) ? aimed.cell : null;
  const near = aim === null ? null : NEAR[aim].flatMap(i => v.words[i] ?? []), mark = (cell: number) => { cue(aim === cell ? "tap" : "pick"); setAimed(aim === cell ? null : { at: spot, cell }); };
  // 新的词送到大家面前
  useEffect(() => { if (!playing && v.phase === "place" && !guiding) cue("word"); if (!playing && v.phase === "place" && !versus) cue("spill", 260); }, [v.clue, playing]);
  useEffect(() => shore(), []);
  const thirsty = !versus && !playing && v.phase === "write" && v.water <= 2; useEffect(() => { if (thirsty) cue("low", 300); }, [thirsty, spot]);
  const pick = placing ? mine : null, tap = (cell: number) => { const next = mine === cell ? null : cell; setMine(next); cue(next === null ? "tap" : "pick"); navigator.vibrate?.(8); void go({ type: "MARK", cell: next }).then(ok => { if (!ok) setMine(null); }); };
  // 翻到的东西从格子上飞进顶栏，正好赶上数字变
  useEffect(() => {
    if (act?.beat !== "show" || !["treasure", "green", "blue", "amulet", "curse"].includes(act.step.kind) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const k = (globalThis as { __ldPace?: number }).__ldPace ?? 1, st = act.step; let n: HTMLElement | undefined;
    const id = setTimeout(() => {
      const from = document.querySelector<HTMLElement>(".ld-top[data-live] .found"), box = document.querySelectorAll<HTMLElement>(versus ? ".ld-side" : ".ld-hud")[versus ? st.to : 0];
      const to = box?.querySelector<HTMLElement>(["amulet", "curse"].includes(st.kind) ? `[data-item="${st.kind}"]` : '.want:is([data-item="treasure"], [data-item="green"], [data-item="blue"])'); if (!from || !to) return;
      const a = from.getBoundingClientRect(), b = to.getBoundingClientRect(), x = b.left + b.width / 2 - a.left - a.width / 2, y = b.top + b.height / 2 - a.top - a.height / 2;
      n = from.cloneNode() as HTMLElement; n.className = "ld-item ld-fly"; Object.assign(n.style, { left: a.left + "px", top: a.top + "px", width: a.width + "px" }); from.closest(".ld-app")!.append(n);
      const move = n.animate([{ transform: "none" }, { transform: `translate(${x * .3}px, ${y * .55 - 30}px) scale(1.5)`, offset: .5 }, { transform: `translate(${x}px, ${y}px) scale(${b.width / a.width})` }], { duration: 480 * k, easing: "cubic-bezier(.45, 0, .5, 1)" }); move.onfinish = () => n?.remove();
    }, 1020 * k);
    return () => { clearTimeout(id); setTimeout(() => n?.remove(), 500 * k); };
  }, [act]);
  const hud = before && act?.beat !== "count" ? before : v, over = v.phase === "over" && !playing, turn = !playing && v.phase === "write" && v.navs[v.turn] === me || placing && v.leads[v.turn] === me;
  useEffect(() => { if (turn) cue("turn"); }, [turn, key]);
  useEffect(() => { if (over && v.reason !== "quit") cue(ending(v, me).won === false ? "lose" : "win", 650); if (over) cue("reveal", 250); }, [over]);
  return <div className="ld-play" data-over={over || undefined} data-lost={over && ending(v, me).won === false || undefined} onClick={act ? skip : undefined}><div className="ld-head"><Hud v={hud} act={act} players={snap.players} me={me}/><Crew v={v} players={snap.players} me={me}/></div>
    <Island v={v} act={act} players={snap.players} pick={pick} ghost={v.clue} tap={placing ? tap : mark} placing={placing} clear={over} intro={intro} fog={v.phase === "over" && !v.knows[me]} aim={aim} aiming={guiding && v.phase === "write"}/>
    {intro && <Role v={v} me={me} players={snap.players}/>}{over && ending(v, me).won && <Coins/>}{over && v.reason === "escape" && <Ship/>}
    {versus && !playing && !intro && v.phase === "write" && v.steps.length > 0 && <div className="ld-turn" key={v.steps.length} style={teamStyle(v.turn)} role="status">轮到{TEAMS[v.turn]}</div>}
    {act && (act.beat === "show" || act.beat === "count") && <Banner act={act} v={v}/>}
    {playing ? <section className="ld-dock" data-phase="show">{act && <div className="ld-place"><span className="ld-plank" data-team={versus ? act.step.team : undefined}><Word w={act.step.word}/></span><div><h2>{act.beat === "drop" || act.beat === "part" ? "翻开看看" : isItem(act.step.kind) ? NAMES[act.step.kind] : "空地"}</h2><p>{snap.players[act.step.seat]?.name}拍的板。点一下跳过</p></div></div>}</section> : <Dock snap={snap} me={me} go={go} busy={busy} pick={pick} host={host} party={party} again={again} aim={near}/>}
  </div>;
}

function Room({ code, token }: { code: string; token?: string }) {
  const net = useLdRoom(code, token), { snap, act, before, playing, skip } = useStage(net.snap), intro = useIntro(net.snap), party = !!token, [busy, setBusy] = useState(false), lock = useRef(false), [back, setBack] = useState(getNickname() || ""), [menu, setMenu] = useState(false), [ask, setAsk] = useState<Ask | null>(null);
  const me = snap?.players.findIndex(p => p.id === snap.mySeat) ?? -1, host = !!snap?.players[me]?.host, v = snap?.view, empty = !!snap && !v && me < 0 && !party && net.online;
  useEffect(() => { const name = getNickname(); if (empty && name && sitNow(code)) void net.claim(name).then(err => { if (err) rejectFeedback(err); }); }, [empty]);
  const go: Go = async a => {
    // 点格子表态要跟手，不占用按钮的锁
    if (a.type === "MARK") { const err = await net.act(a); if (err) { cue("bad"); rejectFeedback(err); } return !err; }
    if (lock.current) return false; lock.current = true; setBusy(true);
    try { const err = await net.act(a); if (err) { cue("bad"); rejectFeedback(err); } return !err; } finally { lock.current = false; setBusy(false); }
  };
  const wait = busy || !net.online, versus = snap?.settings.mode === "versus";
  return <TokenRoomLifecycle socket={net.socket} game="ld" code={code} host={!party && host} party={party} tokenKey={seatKey(code)} buttonClass="ld-btn" actionTarget="#ld-room-actions" mySeatId={snap?.mySeat ?? null} players={snap?.players} inGame={!!v}>
    <Shell code={code} party={party} stage={v?.phase ?? "lobby"} versus={versus} amuletMode={v ? v.amuletMode : snap?.settings.amuletMode} round={v && v.phase !== "over" ? usesDoubleAmulets(v) ? "双符变体" : MODES[v.mode].name : undefined} leave={v && v.phase !== "over" ? () => setAsk({ title: "要回大厅吗？", text: `其他人可以继续。房号是 ${code}，用原来的昵称能接回座位。`, yes: "离开这桌", run: () => location.assign("/") }) : undefined} tools={v ? <button type="button" className="ld-tool" onClick={() => setMenu(true)}>{party ? "记录" : "房间"}</button> : null}>
      {ask && <Confirm ask={ask} close={() => setAsk(null)}/>}
      {snap && !net.online && <p className="ld-offline" role="status">网络断了，正在重连<button type="button" onClick={() => void net.retry()}>重试</button></p>}
      {net.error && <p className="ld-error" role="alert">{net.error}{!snap && <a href="/?game=ld">去开新的一桌</a>}</p>}
      {!snap ? !net.error && <p className="ld-loading" role="status">正在找座位</p> : !v ? <Lobby snap={snap} me={me} host={host} party={party} net={net} go={go} busy={wait}/> : <Table intro={intro} snap={snap} me={me} act={act} before={before} playing={playing} skip={skip} go={go} busy={wait} host={host} party={party} again={() => setAsk({ title: "回到准备页？", text: "大家会离开这局的结果页，向导换成下一个人。", yes: "回到准备页", run: () => void go({ type: "RESTART" }) })}/>}
      {v && me < 0 && !party && <form className="ld-return" onSubmit={e => { e.preventDefault(); if (back.trim()) void net.claim(back.trim()).then(err => { if (err) rejectFeedback(err); }); }}><span>你在旁观</span><input value={back} maxLength={NICKNAME_MAX} aria-label="接回座位的昵称" onChange={e => setBack(e.target.value)}/><button className="ld-btn" disabled={!back.trim()}>接回座位</button></form>}
      {menu && snap && <Sheet title={party ? "这局的记录" : "房间"} close={() => setMenu(false)}>{!party && <p><b>房号 {code}</b><br/>{snap.players.map(p => p.name + (p.host ? "（房主）" : "") + (p.online ? "" : "，离线")).join("、")}</p>}{v && <>{!party && <h3>这局的记录</h3>}<ul className="ld-log">{v.steps.slice(0, playing ? -1 : undefined).map((s, i) => <li key={i}><small>{i + 1}</small><b>{s.word}</b><span>{snap.players[s.nav]?.name}给词，{snap.players[s.seat]?.name}拍板，{isItem(s.kind) ? `翻到${NAMES[s.kind]}` : "是空地"}</span></li>)}{!v.steps.length && <li>还没有放下过词</li>}</ul></>}
        {v && usesDoubleAmulets(v) && <p className="ld-tip">本局：双枚在岛（自定义变体），两队开局均无护身符。</p>}{v && v.phase !== "over" && host && <button type="button" className="ld-btn" data-testid="ld-end" onClick={() => { setMenu(false); setAsk({ title: "结束这局？", text: "没有输赢，整座岛会翻给大家看。", yes: "结束这局", run: () => void go({ type: "QUIT" }) }); }}>结束这局</button>}<p className="ld-tip">有人掉线 45 秒，或者 3 分钟没动，同伴可以替他，也可以结束这局。</p></Sheet>}
      <div id="ld-room-actions" data-open={menu && !party || !v || undefined}/>
    </Shell></TokenRoomLifecycle>;
}
export function Landmarks(props: { code?: string; token?: string } = {}) {
  const q = new URLSearchParams(location.search), code = props.code ?? q.get("room")?.toUpperCase();
  return code && /^[A-Z0-9]{4,8}$/.test(code) ? <Room code={code} token={props.token}/> : <Entry direct={q.get("new") === "1"} nonce={q.get("launch") ?? ""}/>;
}
