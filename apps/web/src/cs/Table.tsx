/** 犯罪现场的牌桌。上面是阶段和线索，中间是证物或案件板，下面是操作格。做法见 docs/crime-scene/画面.md。 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { setSoundOn, soundOn } from "../drawing/feel.ts";
import { toast, useTurnAlert } from "../feel/index.ts";
import { FullBoard, ClueStrip, optionOf, useFresh } from "./Board.tsx";
import CrimeRules from "./CrimeRules.tsx";
import CrimeTutorial from "./CrimeTutorial.tsx";
import type { Room } from "./cs-net.ts";
import { EVENT_TEXT } from "./events.ts";
import { AllSeats, OneSeat } from "./Evidence.tsx";
import { Final } from "./Final.tsx";
import { noteId, preference, useEvidenceNotes } from "./notes.ts";
import { Card, CardArt, Face, HoldButton, Preview, Ring, Sheet, calm, pc, stage, useBox, useCardHand, useLeft, type Grip } from "./parts.tsx";
import { RoleCard, useHoldOpen } from "./RoleCard.tsx";
import { Scene, type Mood } from "./Scene.tsx";
import { buzz, cue } from "./sfx.ts";
import { AccuseShow, CurtainText, useStaged, type Curtain } from "./Show.tsx";
import { TILE, type Draft, type PlayerCards, type Snapshot } from "./types.ts";

const NONE: Draft = { owner: null, clue: "", means: "" };
const NUM = ["一", "二", "三"];
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function Table({ room, s: latest, party }: { room: Room; s: Snapshot; party: boolean }) {
  const { shown: s, show, next: endShow } = useStaged(latest);
  const v = s.view!, phase = v.phase, me = s.mySeat, board = v.board, forensic = v.myRole === "forensic", expert = v.forensicSeat;
  const name = useCallback((i: number) => s.players[i]?.name ?? "", [s.players]);
  const night = phase.startsWith("night"), search = phase.endsWith("_search"), brief = phase.endsWith("_brief"), bonus = phase === "event_bonus", event = phase === "event" ? v.event : undefined, hunting = phase === "witness_hunt", over = phase === "result";
  const assist = s.nightAssist, choosing = night && v.myRole === "killer" && !v.answer, helping = night && v.myRole === "accomplice" && !!assist, plotting = (choosing || helping);
  const killer = choosing ? me : v.evilPartnerSeat ?? -1;

  const root = useRef<HTMLElement>(null), bannerRef = useRef<HTMLDivElement>(null);
  const [boxRef, box] = useBox<HTMLDivElement>(), wide = box.w >= 900 && box.h >= 560, low = !wide && box.w > box.h * 1.2;
  const boot = useRef({ phase, over }), [tab, setTab] = useState<"all" | "board" | number>(forensic && search ? "board" : "all");
  const [draft, setDraft] = useState<Draft>(NONE), [pen, setPen] = useState(false), [preview, setPreview] = useState<{ list: Grip[]; start: number } | null>(null);
  const [panel, setPanel] = useState<null | "menu" | "rules" | "teach" | "chat" | "plot">(null), [sound, setSound] = useState(soundOn);
  const [marks, setMarks] = useState<Record<string, number>>({}), [targets, setTargets] = useState<string[]>([]), [newTile, setNewTile] = useState(""), [placing, setPlacing] = useState(false);
  const [curtain, setCurtain] = useState<Curtain | null>(null), [verdict, setVerdict] = useState<null | boolean>(null), [peek, peekHand] = useHoldOpen();
  const [night2, setNight2] = useState<"mine" | "all">("mine");
  const notes = useEvidenceNotes(s.code, v.log[0]?.at), fresh = useFresh(board);
  const menuHost = useRef<HTMLDivElement>(null);

  /* ---------- 能做什么 ---------- */
  const canSolve = !forensic && !s.paused && !show && (bonus ? v.bonusSeat === me : (search || brief) && (v.badges[me] || v.bonusAttempts > 0));
  const seats = useMemo(() => v.players.filter((p) => p.seat !== expert), [v.players, expert]);
  const marking = forensic && search && (board!.round === 1 || board!.replaced), swapping = forensic && search && board!.round > 1 && !board!.replaced;
  const missing = board?.tiles.filter((t) => board.markers[t] === undefined) ?? [];
  const ready = missing.filter((t) => marks[t] !== undefined);
  const myEvent = !!event && (event.id === "event-01" ? v.myRole === "witness" : event.id === "event-05" ? event.exclusionNext === me || (event.exclusionNext === undefined && me === (expert - 1 + s.players.length) % s.players.length) : forensic);
  const flipping = event?.id === "event-05" ? event.exclusionNext ?? (expert - 1 + s.players.length) % s.players.length : -1;
  const myTurn = !show && ((phase === "setup" && forensic) || choosing || (search && forensic) || (brief && board!.speaker === me) || (bonus && v.bonusSeat === me) || (hunting && v.myRole === "killer") || myEvent);
  useTurnAlert(myTurn, { bannerRef, sound: false });
  const wasTurn = useRef(myTurn);
  useEffect(() => { if (myTurn && !wasTurn.current && !choosing) cue("turn"); wasTurn.current = myTurn; }, [myTurn]);

  useEffect(() => { if (!canSolve) setDraft(NONE); }, [canSolve]);
  useEffect(() => { setMarks({}); setTargets([]); setNewTile(""); setPreview(null); }, [phase, event?.id]);
  useEffect(() => { setTab(forensic && (search || (event && myEvent)) ? "board" : myEvent && event?.id === "event-01" ? "board" : "all"); }, [phase, forensic, event?.id, myEvent]);
  // 房间按钮（解散、暂离）由外层塞进菜单里，菜单关着时也留着位置

  /* ---------- 换阶段的字幕和声音 ---------- */
  const before = useRef(phase);
  useEffect(() => {
    const old = before.current; before.current = phase; setVerdict(null);
    if (old === phase) return;
    let c: Curtain | null = null;
    if (night && !old.startsWith("night")) { cue("lampOff"); setTimeout(() => cue("night"), 260); c = { key: phase, title: "夜幕降临", sub: choosing ? "轮到你挑作案的牌" : helping ? "给凶手出出主意" : "凶手正在挑作案的牌", tone: "night" }; }
    else if (search && old.startsWith("night")) { cue("lampOn"); setTimeout(() => cue("dawn"), 180); c = { key: phase, title: "第一轮搜证", sub: forensic ? "你已经知道真相，开始放标记" : `等 ${name(expert)} 放标记` }; }
    else if (search && !old.startsWith("event")) { cue("page"); c = { key: phase, title: `第${NUM[board!.round - 1]}轮搜证`, sub: "换一块新线索" }; }
    else if (brief) { cue("lampOn"); c = { key: phase, title: "大家来说说", sub: `从 ${name(board!.speaker)} 开始，一人一段` }; }
    else if (event) { cue("event"); c = { key: event.id, title: TILE.get(event.id)?.title ?? "特殊事件", sub: "特殊事件", tone: "event" }; }
    else if (bonus) { cue("event"); c = { key: phase, title: "扭转局势", sub: `${name(v.bonusSeat ?? -1)} 多一次指认机会`, tone: "event" }; }
    else if (hunting) { cue("evil"); c = { key: phase, title: "最后一搏", sub: "凶手认出目击者就能翻盘", tone: "red" }; }
    if (!c || calm()) return;
    setCurtain(c); const t = setTimeout(() => setCurtain(null), 2100); return () => clearTimeout(t);
  }, [phase, event?.id]);

  /* ---------- 新标记亮出来 ---------- */
  const [pops, setPops] = useState<string[]>([]);
  useEffect(() => {
    const m = [...fresh].filter((f) => f.includes(":")), t = [...fresh].filter((f) => !f.includes(":"));
    if (m.length) { cue("marker"); if (!forensic) setPops((p) => [...p, ...m]); } else if (t.length) cue("page");
  }, [fresh]);
  const pop = pops[0];
  useEffect(() => { if (!pop) return; const t = setTimeout(() => setPops((p) => p.slice(1)), pops.length > 2 ? 700 : 1500); return () => clearTimeout(t); }, [pop, pops.length > 2]);

  /* ---------- 发言气泡 ---------- */
  const [bubble, setBubble] = useState<Record<number, string>>({}), [unread, setUnread] = useState(0);
  const lastChat = s.chat.at(-1), chatKey = lastChat ? `${lastChat.at}:${lastChat.seat}:${lastChat.text}` : "", chatSeen = useRef(chatKey);
  useEffect(() => {
    if (!lastChat || chatSeen.current === chatKey) return; chatSeen.current = chatKey;
    if (lastChat.seat !== me) { cue("chat"); if (panel !== "chat") setUnread((n) => n + 1); }
    setBubble((b) => ({ ...b, [lastChat.seat]: lastChat.text }));
    const t = setTimeout(() => setBubble((b) => (b[lastChat.seat] === lastChat.text ? { ...b, [lastChat.seat]: "" } : b)), 4200); return () => clearTimeout(t);
  }, [chatKey]);
  useEffect(() => { if (panel === "chat") setUnread(0); }, [panel]);
  const plotLast = assist?.messages.findLast((m) => m.role !== v.myRole)?.id ?? 0, plotSeen = useRef(plotLast), [plotNew, setPlotNew] = useState(false);
  useEffect(() => { if (plotLast > plotSeen.current) { if (panel !== "plot") setPlotNew(true); cue("chat"); } plotSeen.current = plotLast; if (panel === "plot") setPlotNew(false); }, [plotLast, panel]);
  useEffect(() => { if (panel === "plot" && !assist) setPanel(null); if (panel === "chat" && !(search || brief)) setPanel(null); }, [panel, !!assist, search, brief]);

  /* ---------- 第一次玩先讲一遍 ---------- */
  useEffect(() => { if (over || plotting) return; const k = forensic ? "forensic-guide-seen" : "tutorial-seen"; if (phase === "setup" && preference(k) !== "1") { setPanel("teach"); preference(k, "1"); } }, [phase]);
  useEffect(() => { if (plotting) setPanel((p) => (p === "teach" ? null : p)); }, [plotting]);

  /* ---------- 牌的操作 ---------- */
  const mine = assist && v.myRole === "accomplice" ? assist.recommended : assist?.selected;
  const plot: Draft = assist ? { owner: killer, clue: assist.selected.clue ?? "", means: assist.selected.means ?? "" } : draft;
  const usable = (g: Grip) => plotting ? g.owner === killer : canSolve && g.owner !== me && !(g.kind === "clue" && v.players[g.owner].excludedClues.includes(g.name));
  const pick = (g: Grip) => {
    if (plotting) {
      const same = (assist ? mine?.[g.kind] : draft[g.kind]) === g.name;
      cue(same ? "back" : "drop"); buzz(9);
      if (assist) void room.assist({ type: "pick", kind: g.kind, card: g.name }); else setDraft((d) => ({ ...(d.owner === g.owner ? d : NONE), owner: g.owner, [g.kind]: same ? "" : g.name }));
      return;
    }
    const same = draft.owner === g.owner && draft[g.kind] === g.name; cue(same ? "back" : "drop"); buzz(9);
    setDraft((d) => { const n = { ...(d.owner === g.owner ? d : { ...NONE, owner: g.owner }), [g.kind]: same ? "" : g.name }; return n.clue || n.means ? n : NONE; });
  };
  const cross = (g: Grip) => { const id = noteId(g.owner, g.kind, g.name), had = notes.cards.includes(id); cue(had ? "erase" : "pen"); buzz(6); notes.toggle(id); };
  const zoom = (g: Grip) => { const p = v.players[g.owner], list: Grip[] = [...p.means.map((n) => ({ owner: g.owner, kind: "means" as const, name: n })), ...p.clues.map((n) => ({ owner: g.owner, kind: "clue" as const, name: n }))]; setPreview({ list, start: list.findIndex((x) => x.kind === g.kind && x.name === g.name) }); };
  const order = seats.map((p) => p.seat);
  const hand = useCardHand({
    onTap: (g) => (pen ? cross(g) : myEvent && event?.id === "event-05" && g.owner === me && g.kind === "clue" ? setTargets((t) => (t[0] === g.name ? [] : [g.name])) : usable(g) ? pick(g) : zoom(g)),
    onHold: zoom, onDrop: (g) => { if (!usable(g)) return; if (plotting ? (assist ? mine?.[g.kind] : draft[g.kind]) !== g.name : !(draft.owner === g.owner && draft[g.kind] === g.name)) pick(g); }, canDrag: (g) => !pen && usable(g),
    onSwipe: typeof tab === "number" ? (d) => { const n = order[order.indexOf(tab) + d]; if (n !== undefined) { cue("page"); setTab(n); } } : undefined,
  });
  const solve = () => { const g = draft; if (g.owner === null || !g.clue || !g.means) return; setDraft(NONE); void room.act({ type: "solve", guess: g }); };
  const lock = () => { cue("lock"); setPanel(null); void room.act({ type: "choose", clue: plot.clue, means: plot.means }).then((ok) => { if (ok) setDraft(NONE); }); };
  const placeAll = async () => { setPlacing(true); const list = ready.map((t) => [t, marks[t]] as const); for (const [i, [tile, option]] of list.entries()) { if (i) await pause(620); if (!(await room.act({ type: "mark", tile, option }))) break; setMarks((m) => { const n = { ...m }; delete n[tile]; return n; }); } setPlacing(false); };
  const setMark = (tile: string, i: number) => { cue("tap"); buzz(6); setMarks((m) => { const n = { ...m }; if (n[tile] === i) delete n[tile]; else n[tile] = i; return n; }); };
  const aim = (tile: string) => { cue("tap"); setTargets((t) => (t.includes(tile) ? t.filter((x) => x !== tile) : event?.id === "event-06" ? [...t, tile].slice(-2) : [tile])); };

  /* ---------- 倒计时 ---------- */
  const deadline = brief && board!.speechStartedAt ? board!.speechStartedAt + board!.speechDurationMs : assist ? assist.deadline : choosing ? v.nightDeadline : hunting ? v.hunt?.deadline : undefined;
  const total = brief ? board!.speechDurationMs / 1000 : assist ? 180 : hunting ? 60 : 60;
  const left = useLeft(deadline, room.offset, s.paused || !!show);
  const urgent = plotting || (hunting && !!v.hunt) || (brief && board!.speaker === me);

  /* ---------- 顶上那句话 ---------- */
  const speaker = brief ? board!.speaker : -1;
  const [title, sub] = ((): [string, string] => {
    if (s.paused) return ["对局暂停", `${name(expert)} 掉线了，回来就继续`];
    if (phase === "setup") return forensic ? ["选一块案发地点", "选完天就黑了，凶手开始挑牌"] : [`等 ${name(expert)} 选案发地点`, "按住身份牌看自己是谁，再看看大家的证物"];
    if (choosing) return ["挑一张手段和一张线索", assist ? "帮凶会给你推荐，最后由你锁定" : "这两张就是真相"];
    if (helping) return ["给凶手推荐两张牌", "点牌就推荐，最后由凶手锁定"];
    if (night) return v.answer && v.myRole === "killer" ? ["作案的牌已锁定", "天亮时间固定，装作什么都没发生"] : v.answer ? ["凶手已经锁定", `${v.answer.means} + ${v.answer.clue}`] : ["凶手正在挑牌", "天亮的时间是固定的，和凶手快慢无关。先看看证物"];
    if (event) return [myEvent ? "轮到你操作" : event.id === "event-05" ? `等 ${name(flipping)} 翻牌` : event.id === "event-01" ? "等目击者悄悄选" : `等 ${name(expert)} 操作`, "特殊事件：" + (TILE.get(event.id)?.title ?? "")];
    if (bonus) return v.bonusSeat === me ? ["你多一次指认机会", "不花本局的徽章，也可以放弃"] : ["扭转局势", `等 ${name(v.bonusSeat ?? -1)} 决定要不要指认`];
    if (search && forensic) return swapping ? (v.pendingDraw ? ["新板换到哪里", "点一块橙色板，再换上去"] : [`第${NUM[board!.round - 1]}轮 · 抽一块新板`, "换掉一块橙色板，再放一枚标记"]) : missing.length ? [`还有 ${missing.length} 块板没标`, "每块点一个最贴近真相的选项"] : ["标记放好了", "可以让大家发言了"];
    if (search) return [`等 ${name(expert)} 放标记`, missing.length ? `还有 ${missing.length} 块，放下一枚就亮一条` : "马上开始发言"];
    if (brief) { const rest = (expert - speaker + s.players.length) % s.players.length - 1; return [speaker === me ? "轮到你说了" : `${name(speaker)} 在发言`, rest > 0 ? `后面还有 ${rest} 位` : "最后一位"]; }
    if (hunting) return v.hunt ? ["找出目击者", v.myRole === "killer" ? "选一个人，按住指认" : "点一个人推荐给凶手"] : ["凶手在找目击者", "别露出表情，等结果"];
    return ["", ""];
  })();
  const mood: Mood = show ? (verdict === null ? "hush" : verdict ? "siren" : "red") : over ? (v.winner === "good" ? "dawn" : "red") : hunting ? "red" : night ? "night" : event || bonus ? "hush" : "lamp";

  /* ---------- 中间 ---------- */
  const shared = { s, v, hand, draft: plotting ? NONE : event?.id === "event-05" && targets[0] ? { owner: me, clue: targets[0], means: "" } : draft, notes: notes.cards, truth: forensic || helping, bubble };
  const evidence = typeof tab === "number" ? <OneSeat {...shared} list={seats} seat={tab} onSeat={(x) => { cue("page"); setTab(x); }} onAll={() => { cue("page"); setTab("all"); }} /> : <AllSeats {...shared} list={seats} onSeat={(x) => { cue("page"); setTab(x); }} />;
  const boardView = board && <FullBoard board={board} fresh={fresh} draft={event?.id === "event-04" ? marks : marking ? marks : undefined}
    onOption={marking && !s.paused && !placing ? setMark : event?.id === "event-04" && myEvent ? (t, i) => { cue("tap"); setMarks({ [t]: i }); } : undefined} move={event?.id === "event-04"}
    onTile={(swapping && v.pendingDraw) || (myEvent && ["event-01", "event-02", "event-06"].includes(event!.id)) ? aim : undefined} any={event?.id === "event-02"} targets={targets} />;
  const plotCards = plotting && <PlotHand p={v.players[killer]} hand={hand} chosen={assist ? assist.selected : draft} tip={assist?.recommended} />;
  let main: ReactNode;
  if (phase === "setup" && forensic) main = <Locations ids={v.locationOptions ?? []} onPick={(id) => void room.act({ type: "start", location: id })} />;
  else if (plotting) main = <div className="cs-pane"><Tabs value={night2} set={setNight2} items={[["mine", helping ? "凶手的证物" : "你的证物"], ["all", "其他人的证物"]]} />{night2 === "mine" ? plotCards : <AllSeats {...shared} list={seats.filter((p) => p.seat !== killer)} onSeat={(x) => zoom({ owner: x, kind: "means", name: v.players[x].means[0] })} />}</div>;
  else if (hunting && v.hunt) main = <div className="cs-hunt">{v.hunt.candidates.map((x) => { const a = v.hunt!.suggestions[me] === x, b = Object.entries(v.hunt!.suggestions).some(([k, t]) => +k !== me && t === x); return <button type="button" key={x} style={pc(x)} aria-pressed={a} className={a ? "on" : ""} onClick={() => { cue("tap"); buzz(9); void room.act({ type: "suggest", target: x }); }}><Face seat={x} name={name(x)} /><b>{name(x)}</b><small>{b ? "同伴选了 TA" : a ? "你选了 TA" : "是目击者吗？"}</small></button>; })}</div>;
  else if (hunting) main = <div className="cs-heartbeat"><i aria-hidden="true" /><b>凶手正在辨认目击者</b><span>认对了坏人翻盘，认错了好人赢</span></div>;
  else main = <div className="cs-pane">{!wide && board && (forensic || myEvent || tab === "board") && <Tabs value={tab === "board" ? "board" : "cards"} set={(x) => { cue("page"); setTab(x === "board" ? "board" : "all"); }} items={[["board", "案件板"], ["cards", "大家的证物"]]} />}{!wide && tab === "board" && board ? boardView : evidence}</div>;

  /* ---------- 下面 ---------- */
  const penTool = !plotting && <button type="button" className={"cs-tool" + (pen ? " on" : "")} aria-pressed={pen} onClick={() => { cue("tap"); setPen(!pen); if (!pen) toast("红笔：点牌划掉，再点恢复，只有自己看得到", "info"); }}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1.2-4.6L16.6 4a2 2 0 012.8 0l.6.6a2 2 0 010 2.8L8.6 18.8z" /></svg>{pen ? "划完了" : "红笔"}</button>;
  const chatTool = s.mode === "online" && (search || brief) && <button type="button" className="cs-tool" onClick={() => setPanel("chat")}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H11l-4.5 4V16H4z" /></svg>讨论{unread > 0 && <i>{unread}</i>}</button>;
  const slots = (d: Draft, empty: string) => <div className="cs-slots">{(["means", "clue"] as const).map((k) => <button type="button" key={k + d[k]} className={"cs-slot " + k + (d[k] ? " full" : "")} aria-label={d[k] ? `取下${d[k]}` : k === "means" ? "手段格" : "线索格"} disabled={!d[k] || (plotting && helping)} onClick={() => pick({ owner: d.owner!, kind: k, name: d[k] })}>{d[k] ? <CardArt name={d[k]} kind={k} /> : <small>{k === "means" ? "手段" : "线索"}</small>}</button>)}{empty && !d.clue && !d.means && <p>{empty}</p>}</div>;
  let dock: ReactNode = null;
  if (plotting) dock = <>{assist && <button type="button" className="cs-tool" onClick={() => setPanel("plot")}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H11l-4.5 4V16H4z" /></svg>私聊{plotNew && <i>新</i>}</button>}{slots(plot, "")}{choosing ? <HoldButton label="按住锁定" sub={plot.clue && plot.means ? "锁定后不能改" : "先挑两张"} disabled={!plot.clue || !plot.means || left <= 0 || room.busy} onDone={lock} /> : <p className="cs-say">{plot.clue && plot.means ? "等凶手锁定" : "等凶手挑牌"}</p>}</>;
  else if (hunting) dock = v.hunt && (v.myRole === "killer" ? <HoldButton className="wide" label={v.hunt.suggestions[me] === undefined ? "先选一个人" : `按住指认 ${name(v.hunt.suggestions[me])}`} sub="只有一次机会" disabled={v.hunt.suggestions[me] === undefined || !!show} onDone={() => { cue("badge"); void room.act({ type: "submit_hunt" }); }} /> : <p className="cs-say">由凶手做最后决定</p>);
  else if (swapping) dock = v.pendingDraw ? <><div className={"cs-drawn"} key={v.pendingDraw}><small>新抽到的，只有你看得到</small><b>{TILE.get(v.pendingDraw)?.title}</b><span>{TILE.get(v.pendingDraw)?.options?.join(" · ")}</span></div><button type="button" className="cs-primary" disabled={!targets[0] || room.busy} onClick={() => { cue("page"); void room.act({ type: "replace", oldTile: targets[0] }); setTargets([]); }}>{targets[0] ? `换掉${TILE.get(targets[0])?.title}` : "点一块橙色板"}</button></> : <><Truth v={v} /><button type="button" className="cs-primary" disabled={room.busy} onClick={() => { cue("paper"); void room.act({ type: "draw" }); }}>抽一块新板</button></>;
  else if (marking) dock = <><Truth v={v} />{missing.length ? <button type="button" className="cs-primary" disabled={!ready.length || placing || s.paused} onClick={() => void placeAll()}>{placing ? "正在放…" : ready.length ? `放下 ${ready.length} 枚标记` : "先点选项"}</button> : <button type="button" className="cs-primary" disabled={room.busy} onClick={() => void room.act({ type: "brief" })}>请大家发言</button>}{missing.length > 0 && <PinDrag onDrop={setMark} />}</>;
  else if (event) dock = myEvent ? <EventAction id={event.id} drawn={event.drawn} targets={targets} newTile={newTile} setNewTile={setNewTile} marks={marks} busy={room.busy} killerClue={v.myRole === "killer" ? v.answer?.clue : undefined} send={(c) => void room.act(c)} /> : <>{penTool}<p className="cs-say">点牌能放大看</p></>;
  else if (canSolve) dock = <>{penTool}{slots(draft, pen ? "红笔开着：点牌就划掉" : "点两张牌，或拖到这里")}{draft.owner !== null ? <HoldButton label={`按住指认 ${name(draft.owner)}`} sub={draft.clue && draft.means ? (v.badges[me] && !bonus ? "用掉你唯一的徽章" : "用额外的机会") : draft.clue ? "再选一张手段" : "再选一张线索"} disabled={!draft.clue || !draft.means || room.busy} onDone={solve} /> : bonus ? <button type="button" className="cs-btn" onClick={() => void room.act({ type: "skip_bonus" })}>放弃机会</button> : chatTool}</>;
  else dock = <>{penTool}{forensic && v.answer && !night ? <Truth v={v} /> : <p className="cs-say">{forensic ? "你不能说话，也不能暗示" : night || phase === "setup" ? "点牌能放大看" : brief || search ? "你的徽章用掉了，帮大家分析吧" : "等一等"}</p>}{notes.cards.length > 0 && <button type="button" className="cs-tool" onClick={() => { cue("erase"); notes.reset(); }}>全擦掉</button>}{chatTool}</>;

  const actions = brief && (speaker === me || forensic) && <span className="cs-speech"><button type="button" className="cs-btn" disabled={board!.speechDurationMs > 120000 || room.busy} onClick={() => void room.act({ type: "extend_speaker" })}>{board!.speechDurationMs > 120000 ? "已加时" : "加 30 秒"}</button><button type="button" className="cs-btn gold" disabled={room.busy} onClick={() => { cue("page"); void room.act({ type: "next_speaker" }); }}>{speaker === me ? "说完了" : "下一位"}</button></span>;
  const teach = <CrimeTutorial role={v.myRole} close={() => setPanel(null)} />;

  return <main ref={root} className={`cs-app cs-play${wide ? " wide" : ""}${low ? " low" : ""}${pen ? " penning" : ""}${over && !show ? " ended" : ""}${show ? " showing" : ""}`}>
    <Scene mood={mood} />
    <div className="cs-frame" ref={boxRef}>
      <header className="cs-top">
        {!party && <a href="/" className="cs-btn">‹ 大厅</a>}
        <span className="cs-rounds" aria-label={board ? `第 ${board.round} 轮，共 3 轮` : "还没开始搜证"}>{[1, 2, 3].map((n) => <i key={n} className={!board || n > board.round ? "" : n === board.round && !over ? "now" : "done"}>{n}</i>)}</span>
        {!over && <button type="button" className={"cs-btn cs-id" + (peek ? " on" : "")} {...peekHand}>按住看身份</button>}
        <button type="button" className="cs-btn" aria-expanded={panel === "menu"} onClick={() => setPanel(panel === "menu" ? null : "menu")}>菜单</button>
      </header>
      {over ? !show && <Final s={s} v={v} live={boot.current.phase !== "result"}>{me === s.hostSeat && !party ? <button type="button" className="cs-primary cs-rematch" onClick={() => void room.lobby({ type: "rematch" })}>再来一局（保留座位）</button> : !party && <p className="cs-say">等房主点「再来一局」，大家会一起回到房间</p>}</Final> : <>
        <div className={"cs-banner" + (myTurn ? " mine" : "")} ref={bannerRef} aria-live="polite">{speaker >= 0 && <Face seat={speaker} name={name(speaker)} />}<div><b key={title}>{title}</b><small>{sub}</small></div>{actions}{deadline && <Ring left={left} total={total} urgent={urgent ? 15 : 10} beep={urgent} />}</div>
        <div className="cs-mid cs-table">
          {event && <div className="cs-event-card" key={event.id}><i style={{ backgroundImage: `url(/assets/crime-scene/events/${event.id}.webp)` }} /><p><b>{TILE.get(event.id)?.title}</b>{EVENT_TEXT[event.id]}</p></div>}
          {board && !hunting && (wide ? <aside className="cs-side">{boardView}</aside> : tab !== "board" && <ClueStrip board={board} fresh={fresh} onOpen={() => { cue("page"); setTab("board"); }} />)}
          {(phase === "setup" || (night && !plotting)) && !(phase === "setup" && forensic) && <button type="button" className="cs-role-btn" {...peekHand} aria-label="按住看身份"><RoleCard v={v} open={peek} name={name} /></button>}
          <div className="cs-main">{main}</div>
        </div>
        {dock && <footer className="cs-dock" key="dock">{dock}</footer>}
      </>}
    </div>
    <div className={"cs-menu" + (panel === "menu" ? " open" : "")} onClick={(e) => { if (e.target === e.currentTarget) setPanel(null); }}><section role="dialog" aria-label="菜单">
      <h2>犯罪现场 {!party && <small>房间 {s.code}</small>}</h2><p>{s.players.length} 人 · {s.mode === "online" ? "线上打字讨论" : "同桌聊"}{s.eventsEnabled ? " · 有特殊事件" : ""}</p>
      <button type="button" className="cs-btn" onClick={() => setPanel("rules")}>规则</button><button type="button" className="cs-btn" onClick={() => setPanel("teach")}>新手教学</button>
      <button type="button" className="cs-btn" aria-pressed={sound} onClick={() => { setSoundOn(!sound); setSound(!sound); if (!sound) cue("marker"); }}>声音：{sound ? "开" : "关"}</button>
      <div className="cs-room-actions" ref={menuHost} />
      <button type="button" className="cs-btn" onClick={() => setPanel(null)}>关闭菜单</button>
    </section></div>
    {peek && !(phase === "setup" || (night && !plotting)) && <div className="cs-peek"><RoleCard v={v} open name={name} /></div>}
    {pop && !show && !curtain && (() => { const i = pop.lastIndexOf(":"), t = pop.slice(0, i), o = +pop.slice(i + 1); return <div className={"cs-pop " + TILE.get(t)?.kind} key={pop} role="status"><small>{TILE.get(t)?.title}</small><b>{optionOf(t, o)}</b><img src={stage("marker")} alt="" /></div>; })()}
    {curtain && !show && <CurtainText c={curtain} />}
    {show && <AccuseShow key={show.at} entry={show} name={name} me={me} onVerdict={setVerdict} onDone={() => { setVerdict(null); endShow(); }} />}
    {preview && <Preview {...preview} who={name(preview.list[0].owner)} onClose={() => setPreview(null)} tools={(g) => { const id = noteId(g.owner, g.kind, g.name), picked = plotting ? (assist ? mine?.[g.kind] : draft[g.kind]) === g.name : draft.owner === g.owner && draft[g.kind] === g.name; return [...(usable(g) ? [{ label: picked ? "不选这张" : plotting ? (helping ? "推荐这张" : "选这张") : "选来指认", tone: "gold", run: () => pick(g) }] : []), ...(plotting ? [] : [{ label: notes.cards.includes(id) ? "擦掉红笔" : "用红笔划掉", run: () => cross(g) }])]; }} />}
    {panel === "rules" && <CrimeRules close={() => setPanel(null)} />}
    {panel === "teach" && teach}
    {panel === "chat" && <TalkSheet s={s} v={v} room={room} name={name} onClose={() => setPanel(null)} />}
    {panel === "plot" && assist && <PlotSheet s={s} room={room} role={v.myRole} onClose={() => setPanel(null)} />}
  </main>;
}

function Tabs<T extends string>({ value, set, items }: { value: T; set: (v: T) => void; items: [T, string][] }) { return <div className="cs-seg">{items.map(([k, l]) => <button type="button" key={k} aria-pressed={k === value} className={k === value ? "on" : ""} onClick={() => set(k)}>{l}</button>)}</div>; }
function Truth({ v }: { v: Snapshot["view"] & object }) { return v.answer ? <div className="cs-dock-truth" aria-label={`真相：${v.answer.means} 加 ${v.answer.clue}`}><Card name={v.answer.means} kind="means" /><Card name={v.answer.clue} kind="clue" /><small>真相</small></div> : null; }

function PlotHand({ p, hand, chosen, tip }: { p: PlayerCards; hand: ReturnType<typeof useCardHand>; chosen: { clue?: string; means?: string }; tip?: { clue?: string; means?: string } }) {
  const [ref, box] = useBox<HTMLDivElement>(), k = p.means.length, one = box.w > box.h * 1.9, per = one ? k * 2 : k, w = Math.min((box.w - (per - 1) * 8 - (one ? 60 : 20)) / per, ((box.h - (one ? 50 : 100)) / (one ? 1 : 2)) / 1.5, 230);
  return <div ref={ref} className={"cs-plot" + (one ? " one" : "")}>{box.w > 0 && (["means", "clue"] as const).map((kind) => <section key={kind} style={{ "--per": k, "--cw": w + "px", "--ch": Math.min(w * 1.7, (box.h - (one ? 50 : 100)) / (one ? 1 : 2)) + "px" } as CSSProperties}><h3>{kind === "means" ? "手段：怎么作的案" : "线索：现场留下了什么"}</h3><div className="cs-cards">{p[kind === "means" ? "means" : "clues"].map((name) => <Card key={name} name={name} kind={kind} owner={p.seat} hand={hand({ owner: p.seat, kind, name })} picked={chosen[kind] === name} tip={tip?.[kind] === name} />)}</div></section>)}</div>;
}
function Locations({ ids, onPick }: { ids: string[]; onPick: (id: string) => void }) {
  const [on, setOn] = useState("");
  return <div className="cs-locs">{ids.map((id, i) => <button type="button" key={id} className={on === id ? "on" : ""} aria-pressed={on === id} style={{ "--loc-art": `url(/assets/crime-scene/locations/${id}.webp)`, "--i": i } as CSSProperties} onClick={() => { cue("tap"); setOn(id); }}><span>{TILE.get(id)?.options?.map((o) => <i key={o}>{o}</i>)}</span></button>)}<button type="button" className="cs-primary" disabled={!on} onClick={() => { cue("paper"); onPick(on); }}>{on ? "就用这块，天黑了" : "先选一块"}</button></div>;
}
/** 拖一枚弹壳到选项上，和点选项一样 */
function PinDrag({ onDrop }: { onDrop: (tile: string, i: number) => void }) {
  const p = useRef<{ x: number; y: number } | null>(null), at = (x: number, y: number) => document.elementsFromPoint(x, y).map((e) => e.closest<HTMLElement>("[data-option]")).find(Boolean);
  const clear = (el: HTMLElement) => { p.current = null; el.style.transform = ""; document.querySelectorAll(".cs-opt.aim").forEach((e) => e.classList.remove("aim")); };
  return <span className="cs-pin-drag" title="拖到选项上" onPointerDown={(e) => { p.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); cue("pick"); }} onPointerCancel={(e) => clear(e.currentTarget)}
    onPointerMove={(e) => { const s = p.current; if (!s) return; e.currentTarget.style.transform = `translate(${e.clientX - s.x}px,${e.clientY - s.y - 26}px) scale(1.25)`; const t = at(e.clientX, e.clientY - 26); document.querySelectorAll(".cs-opt.aim").forEach((x) => x !== t && x.classList.remove("aim")); t?.classList.add("aim"); }}
    onPointerUp={(e) => { if (!p.current) return; const t = at(e.clientX, e.clientY - 26); clear(e.currentTarget); if (t) onDrop(t.dataset.tile!, +t.dataset.option!); }}><img src={stage("marker")} alt="" draggable={false} /><small>拖</small></span>;
}
function EventAction({ id, drawn, targets, newTile, setNewTile, marks, busy, killerClue, send }: { id: string; drawn?: string[]; targets: string[]; newTile: string; setNewTile: (t: string) => void; marks: Record<string, number>; busy: boolean; killerClue?: string; send: (c: object) => void }) {
  const t = (x?: string) => TILE.get(x ?? "")?.title ?? "", go = (label: string, off: boolean, c: object) => <button type="button" className="cs-primary" disabled={off || busy} onClick={() => { cue("page"); send(c); }}>{label}</button>;
  if (id === "event-01") return go(targets[0] ? `悄悄换掉${t(targets[0])}` : "点一块橙色板", !targets[0], { type: "event_secret", oldTile: targets[0] });
  if (id === "event-02") return <><div className="cs-draw5">{drawn?.map((x) => <button type="button" key={x} className={newTile === x ? "on" : ""} disabled={x.startsWith("event-")} onClick={() => { cue("tap"); setNewTile(x); }}><b>{t(x)}</b><small>{x.startsWith("event-") ? "事件板，不能选" : TILE.get(x)?.options?.join(" · ")}</small></button>)}</div>{go(!newTile ? "先挑一块新板" : targets[0] ? `换掉${t(targets[0])}` : "再点要换掉的板", !newTile || !targets[0], { type: "event_traceable", oldTile: targets[0], newTile })}</>;
  if (id === "event-04") { const [tile, option] = Object.entries(marks)[0] ?? []; return go(tile ? `挪到「${optionOf(tile, option)}」` : "点标记要挪去的选项", !tile, { type: "event_misinformation", tile, option }); }
  if (id === "event-05") return go(!targets[0] ? "点自己的一张线索牌" : targets[0] === killerClue ? "这张是真相，不能翻" : `翻掉「${targets[0]}」`, !targets[0] || targets[0] === killerClue, { type: "event_exclude", clue: targets[0] });
  return go(targets.length === 2 ? "换掉这两块" : `还要选 ${2 - targets.length} 块橙色板`, targets.length !== 2, { type: "event_countdown", oldTiles: targets });
}
function TalkSheet({ s, v, room, name, onClose }: { s: Snapshot; v: NonNullable<Snapshot["view"]>; room: Room; name: (i: number) => string; onClose: () => void }) {
  const [text, setText] = useState(""), log = useRef<HTMLDivElement>(null);
  useEffect(() => { log.current?.scrollTo(0, 1e6); }, [s.chat.length]);
  const send = async () => { if (text.trim() && await room.chat(text)) setText(""); };
  return <Sheet title="讨论" onClose={onClose} className="talk"><div className="cs-chat-log" ref={log} role="log">{!s.chat.length && <p className="none">还没有人说话</p>}{s.chat.map((l, i) => <p key={i} className={l.seat === s.mySeat ? "mine" : ""} style={pc(l.seat)}><b>{name(l.seat)}</b>{l.text}</p>)}</div>
    {v.myRole === "forensic" ? <p className="none">你是鉴证专家，只能看，不能说话</p> : <><div className="cs-quick">{["👍", "🤔", "😱", "👀", "同意", "不太对", "再想想", "我是好人"].map((x) => <button type="button" key={x} onClick={() => void room.chat(x)}>{x}</button>)}{v.players.filter((p) => p.seat !== s.mySeat && p.seat !== v.forensicSeat).map((p) => <button type="button" key={p.seat} className="sus" onClick={() => void room.chat(`我怀疑 ${name(p.seat)}`)}>怀疑 {name(p.seat)}</button>)}</div>
      <form onSubmit={(e) => { e.preventDefault(); void send(); }}><input value={text} maxLength={280} onChange={(e) => setText(e.target.value)} placeholder="说点什么" aria-label="说点什么" /><button type="submit" className="cs-primary" disabled={!text.trim() || room.busy}>发送</button></form></>}</Sheet>;
}
function PlotSheet({ s, room, role, onClose }: { s: Snapshot; room: Room; role: string; onClose: () => void }) {
  const [text, setText] = useState(""), log = useRef<HTMLDivElement>(null), m = s.nightAssist!.messages;
  useEffect(() => { log.current?.scrollTo(0, 1e6); }, [m.length]);
  const send = async () => { if (text.trim() && await room.assist({ type: "message", text })) setText(""); };
  return <Sheet title="凶手和帮凶的私聊" onClose={onClose} className="plot"><div className="cs-chat-log" ref={log} role="log">{!m.length && <p className="none">只有你们两个看得到，锁定后就关闭</p>}{m.map((l) => <p key={l.id} className={l.role === role ? "mine" : ""} style={pc(l.role === "killer" ? 0 : 1)}><b>{l.role === "killer" ? "凶手" : "帮凶"}</b>{l.text}</p>)}</div>
    <form onSubmit={(e) => { e.preventDefault(); void send(); }}><input value={text} maxLength={100} onChange={(e) => setText(e.target.value)} placeholder="输入私聊消息" aria-label="输入私聊消息" /><button type="submit" className="cs-primary" disabled={!text.trim() || room.busy}>发送</button></form></Sheet>;
}
