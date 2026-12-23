/** 揭晓：一本一本翻，翻完判断传到了没有，再颁 MVP 和坑货。演出时长在 packages/drawing-party/src/show.ts。 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as RPointer, type ReactNode } from "react";
import type { GameView, VerdictChoice } from "../../../../packages/drawing-party/src/index.ts";
import { LAST_PAGE_MS } from "../../../../packages/drawing-party/src/show.ts";
import { useTurnAlert } from "../feel/index.ts";
import { calm, Content, Cup, Drawer, Face, Leaf, Mini, outcome, pageKind, Scene, Seal, seat, stage, Sticker, STICKERS, Strip, useLow, who, Words, type Mood } from "./parts.tsx";
import { buzz, cue } from "./sfx.ts";
import { Top } from "./Table.tsx";
import type { Album, Room, TpSnapshot } from "./tp-net.ts";

const AUTO = "tp-auto", COVER_MS = 1300;
export interface RevealProps { room: Room; s: TpSnapshot; v: GameView; host: boolean; me: number; left: number | null; fresh: boolean; onMenu: () => void; children: ReactNode }
export function Reveal({ room, s, v, host, me, left, fresh, onMenu, children }: RevealProps) {
  const per = v.steps + 1, chain = Math.floor(v.cursor / per), now = v.cursor % per, a = v.albums![chain];
  /* 正在演哪一页：刷新进来的不重演 */
  const seen = useRef(fresh ? -1 : v.cursor), [play, setPlay] = useState(-1), [peek, setPeek] = useState<number | null>(null), [root, low] = useLow();
  useLayoutEffect(() => {
    setPeek(null);
    if (v.cursor !== seen.current && ["REVEAL", "VERDICT"].includes(v.phase) && !calm()) { setPlay(v.cursor); if (now) cue("page"); } else setPlay(-1);
    seen.current = v.cursor;
  }, [v.cursor]);
  const playing = play === v.cursor, done = () => setPlay((x) => (x === v.cursor ? -1 : x));
  // 最后一页揭完再出投票；万一画没送到，也按约好的时间放行
  const [hold, setHold] = useState(false);
  useLayoutEffect(() => { if (v.phase === "VERDICT" && play === v.cursor) setHold(true); }, [v.phase, play]);
  useEffect(() => { if (!hold) return; const t = setTimeout(() => { setHold(false); setPlay(-1); }, LAST_PAGE_MS); return () => clearTimeout(t); }, [hold]);
  const page = v.phase === "REVEAL" || (v.phase === "VERDICT" && (hold || playing));
  const voting = !page && ["VERDICT", "AWARD"].includes(v.phase), sec = voting && left !== null ? Math.min(30, Math.ceil(left / 1000)) : null;
  useTurnAlert(voting && me >= 0 && (v.phase === "VERDICT" ? !(v.players[me].id in (v.verdictVotes ?? {})) : !v.myAwardVote));
  const mood: Mood = page ? "hush" : v.phase === "AWARD_RESULT" ? "gold" : "lamp";
  const hostGone = !s.players.find((p) => p.id === s.host)?.connected;
  const takeover = hostGone && !host && me >= 0 ? <button type="button" className="tp-go" onClick={() => void room.act({ type: "TAKE_HOST" })}>房主掉线了，我来翻页</button> : null;
  const shared = { room, s, v, a, host, me, takeover };
  return (
    <main ref={root} className={"tp-world tp-game tp-reveal " + (page ? "tp-page" : "tp-" + v.phase.toLowerCase()) + low} data-mood={mood}>
      <Scene mood={mood} />
      <Top room={room} s={s} bare left={sec} total={30} title={<Books v={v} at={chain} />} onMenu={onMenu} />
      {page ? <Pages {...shared} now={now} per={per} playing={playing} done={done} peek={peek} setPeek={setPeek} last={v.phase === "VERDICT"} />
        : v.phase === "VERDICT" ? <Verdict {...shared} /> : v.phase === "VERDICT_RESULT" ? <Verdicted {...shared} />
        : v.phase === "AWARD" ? <Award key={chain} {...shared} /> : <Awarded {...shared} end={chain === v.players.length - 1} />}
      <Flying room={room} v={v} />
      {children}
    </main>
  );
}
type Part = { room: Room; s: TpSnapshot; v: GameView; a: Album; host: boolean; me: number; takeover: ReactNode };
/** 顶上一排小本子：翻到第几本，前面几本结果如何 */
const Books = ({ v, at }: { v: GameView; at: number }) => (
  <ol className={"tp-books" + (v.players.length > 6 ? " many" : "")} aria-label={`第 ${at + 1} 本，一共 ${v.players.length} 本`}>{v.players.map((p, i) => <li key={p.id} className={i === at ? "now" : v.verdictResults?.find((r) => r.chain === i)?.outcome ?? ""} style={seat(i)} />)}</ol>
);

/* ---------- 翻页 ---------- */
function Pages({ room, v, a, host, me, takeover, now, per, playing, done, peek, setPeek, last }: Part & { now: number; per: number; playing: boolean; done: () => void; peek: number | null; setPeek: (k: number | null) => void; last: boolean }) {
  const [auto, setAuto] = useState(() => { try { return localStorage.getItem(AUTO) === "1"; } catch { return false; } });
  const k = peek ?? now, e = a.entries[k], w = who(v.players, e.author), art = room.arts[e.drawingId ?? ""], cover = playing && now === 0;
  const [open, setOpen] = useState(!cover);
  useEffect(() => {
    if (!cover) { setOpen(true); return; }
    setOpen(false); cue("arrive"); const t = setTimeout(() => { setOpen(true); cue("open"); }, COVER_MS); return () => clearTimeout(t);
  }, [v.cursor, cover]);
  // 画一直没送到，也别让房主卡住
  useEffect(() => { if (!playing) return; const t = setTimeout(done, 7000); return () => clearTimeout(t); }, [v.cursor, playing]);
  const next = () => { if (playing) { done(); return; } void room.act({ type: "NEXT" }); };
  const go = useRef(next); go.current = next;
  useEffect(() => { if (!auto || !host || playing || last || peek !== null || !room.online) return; const t = setTimeout(() => go.current(), 1900 + [...(e.text ?? "")].length * 40); return () => clearTimeout(t); }, [auto, host, playing, v.cursor, last, peek, room.online]);
  const flip = () => { cue("tap"); setAuto(!auto); try { localStorage.setItem(AUTO, auto ? "0" : "1"); } catch {} };
  const act = playing && peek === null && open;
  return (
    <>
      <div className="tp-by" key={k + "-" + v.cursor}>{!open ? <span>第 {v.players.indexOf(v.players.find((p) => p.id === a.owner.id)!) + 1} 本</span> : <><Face i={w} /><b>{w === me ? "我" : v.players[w]?.name}</b><span>{pageKind(k)}</span></>}</div>
      <div className="tp-main tp-flip">
        {!open && <button type="button" className="tp-cover" style={seat(who(v.players, a.owner.id))} onClick={() => host && done()} aria-label={a.owner.name + "的传话本"}><img src={stage("book")} alt="" /><strong>{a.owner.name}<small>的传话本</small></strong></button>}
        {open && <Leaf key={v.cursor + ":" + k} ratio={v.paperAspect ?? 4 / 3} lined={e.kind === "text"} className={playing && peek === null ? "turn" : ""}><Content e={e} art={art} play={act} delay={380} onDone={done} /></Leaf>}
        {peek !== null && <button type="button" className="tp-chip tp-back" onClick={() => { cue("paper"); setPeek(null); }}>回到正在翻的这页</button>}
      </div>
      <Strip a={a} arts={room.arts} players={v.players} now={k} total={per} onPick={(x) => setPeek(x === now ? null : x)} />
      <div className="tp-dock">
        <Throw room={room} />
        {last ? <p className="tp-muted">这一本翻完了</p> : host ? <div className="tp-flip-row"><button type="button" className={"tp-second tp-auto" + (auto ? " on" : "")} aria-pressed={auto} onClick={flip}>自动翻页</button><button type="button" className="tp-go" disabled={!room.online || (room.pending && !playing)} onClick={next}>{playing ? "直接看完" : "翻下一页"}</button></div>
          : takeover ?? <p className="tp-muted">房主来翻页，下面的小图可以点开回看</p>}
      </div>
    </>
  );
}

/* ---------- 贴纸 ---------- */
function Throw({ room }: { room: Room }) {
  return <div className="tp-throw" aria-label="扔贴纸">{STICKERS.map((n, i) => <button type="button" key={n} aria-label={"扔贴纸：" + n} onClick={() => { cue("throw"); buzz(8); room.toss(i); }}><Sticker kind={i} /></button>)}</div>;
}
function Flying({ room, v }: { room: Room; v: GameView }) {
  const [list, setList] = useState<{ id: number; from: string; kind: number; x: number; y: number; r: number }[]>([]), id = useRef(0);
  useEffect(() => {
    const ts = new Set<ReturnType<typeof setTimeout>>();
    room.onThrow.current = ({ from, kind }) => {
      const it = { id: ++id.current, from, kind, x: 12 + Math.random() * 76, y: 8 + Math.random() * 84, r: Math.random() * 50 - 25 };
      setList((l) => [...l.slice(-13), it]); ts.add(setTimeout(() => cue(kind === 4 ? "splat" : "tap"), 330)); ts.add(setTimeout(() => setList((l) => l.filter((x) => x.id !== it.id)), 2900));
    };
    return () => { room.onThrow.current = () => {}; ts.forEach(clearTimeout); };
  }, []);
  return <div className="tp-flying" aria-hidden="true">{list.map((t) => <span key={t.id} style={{ left: t.x + "%", top: t.y + "%", "--r": t.r + "deg", ...seat(who(v.players, t.from)) } as CSSProperties}><Sticker kind={t.kind} /><b>{v.players[who(v.players, t.from)]?.name}</b></span>)}</div>;
}

/* ---------- 传到了没有 ---------- */
/** 开头和结尾摆在一起 */
function Ends({ v, a, children }: { v: GameView; a: Album; children?: ReactNode }) {
  const one = (k: number, t: string) => { const e = a.entries[k], i = who(v.players, e.author); return <div className="tp-end"><small><Face i={i} />{v.players[i]?.name} {t}</small><Words text={e.missing ? "（空着）" : e.text ?? ""} /></div>; };
  return <div className="tp-ends">{one(0, "写的题")}<img src={stage("plane")} alt="" />{one(a.entries.length - 1, "最后猜的")}{children}</div>;
}
function Review({ room, v, a }: Part) {
  const [k, setK] = useState<number | null>(null);
  return <><Strip a={a} arts={room.arts} players={v.players} now={-1} total={a.entries.length} onPick={setK} />{k !== null && <Zoom {...{ room, v, a, k, setK }} />}</>;
}
export function Zoom({ room, v, a, k, setK }: { room: Room; v: GameView; a: Album; k: number; setK: (k: number | null) => void }) {
  const e = a.entries[k], i = who(v.players, e.author);
  return (
    <Drawer title={`${v.players[i]?.name ?? ""}${pageKind(k)}`} wide onClose={() => setK(null)}>
      <Leaf ratio={v.paperAspect ?? 4 / 3} lined={e.kind === "text"}><Content key={k} e={e} art={room.arts[e.drawingId ?? ""]} /></Leaf>
      <div className="tp-flip-row"><button type="button" className="tp-second" disabled={!k} onClick={() => { cue("paper"); setK(k - 1); }}>上一页</button><button type="button" className="tp-second" disabled={k >= a.entries.length - 1} onClick={() => { cue("paper"); setK(k + 1); }}>下一页</button></div>
    </Drawer>
  );
}
const Voters = ({ v, ids }: { v: GameView; ids: string[] }) => <span className="tp-voters">{ids.map((id, k) => <i key={id} style={{ "--k": k } as CSSProperties}><Face i={who(v.players, id)} /></i>)}</span>;
function Verdict(p: Part) {
  const { room, v, a, me } = p, votes = v.verdictVotes ?? {}, mine = me >= 0 ? v.players[me].id : "";
  const [tap, setTap] = useState<VerdictChoice | undefined>(), at = mine in votes ? votes[mine] : tap, voted = at !== undefined;
  const say = (choice: VerdictChoice) => { cue("submit"); buzz([18, 30, 24]); setTap(choice); void room.act({ type: "VERDICT_VOTE", chain: v.awardChain!, choice }).then((ok) => { if (!ok) setTap(undefined); }); };
  const by = (c: VerdictChoice) => Object.keys(votes).filter((id) => votes[id] === c);
  return (
    <>
      <div className="tp-say"><h1>传到了吗</h1><p>{voted ? `盖好了，等大家（${v.completed}/${v.players.length}）` : "对一对开头和结尾，盖个章"}</p></div>
      <div className="tp-main tp-stack"><Ends v={v} a={a} /></div>
      <Review {...p} />
      <div className="tp-dock">
        <div className="tp-stamps">{(["success", "offtrack"] as const).map((c) => <button type="button" key={c} className={c + (voted ? (at === c ? " on" : " dim") : "")} disabled={voted || me < 0 || !room.online} aria-pressed={at === c} onClick={() => say(c)}><b>{outcome(c)}</b><Voters v={v} ids={by(c)} /></button>)}</div>
        <button type="button" className="tp-text" disabled={voted || me < 0 || !room.online} onClick={() => say(null)}>{at === null ? "这本我弃权了" : "说不准，弃权"}{by(null).length > 0 && <Voters v={v} ids={by(null)} />}</button>
      </div>
    </>
  );
}
function Verdicted(p: Part) {
  const { room, v, a, host, takeover } = p, r = v.verdictResults!.at(-1)!;
  useEffect(() => { const t = setTimeout(() => { cue(r.outcome === "success" ? "good" : r.outcome === "offtrack" ? "bad" : "mixed"); buzz([30, 40, 50]); }, calm() ? 0 : 520); return () => clearTimeout(t); }, []);
  const by = (c: VerdictChoice) => Object.keys(r.votes).filter((id) => r.votes[id] === c);
  return (
    <>
      <div className="tp-say"><h1>{r.outcome === "success" ? "居然传到了" : r.outcome === "offtrack" ? "跑偏了" : "一半一半"}</h1><p>{r.abstain ? `${r.success} 票传到，${r.offtrack} 票跑偏，${r.abstain} 人弃权` : `${r.success} 票传到，${r.offtrack} 票跑偏`}</p></div>
      <div className="tp-main tp-stack"><Ends v={v} a={a}><span className="tp-drop"><Seal kind={r.outcome} /></span></Ends>
        <div className="tp-tally"><span className="success"><b>传到了</b><Voters v={v} ids={by("success")} /></span><span className="offtrack"><b>跑偏了</b><Voters v={v} ids={by("offtrack")} /></span></div></div>
      <div className="tp-dock"><Throw room={room} />{host ? <button type="button" className="tp-go" disabled={room.pending || !room.online} onClick={() => { cue("tap"); void room.act({ type: "NEXT" }); }}>去颁奖</button> : takeover ?? <p className="tp-muted">马上颁奖</p>}</div>
    </>
  );
}

/* ---------- 颁奖 ---------- */
type Prize = "mvp" | "dud";
const PRIZE = { mvp: "MVP", dud: "坑货" };
function Award({ room, v, a, me }: Part) {
  const mine = me >= 0 ? v.players[me].id : "", sent = v.myAwardVote, [pick, setPick] = useState<Record<Prize, string | null>>({ mvp: null, dud: null }), [hand, setHand] = useState<Prize>("mvp"), [sending, setSending] = useState(false), [zoom, setZoom] = useState<number | null>(null);
  const cur = sent ?? pick, off = !!sent || sending || me < 0;
  const [drag, setDrag] = useState<null | { kind: Prize; x: number; y: number; over: string | null }>(null), start = useRef<null | { x: number; y: number }>(null), moved = useRef(false);
  const give = (kind: Prize, id: string) => { if (id === mine || off) return; const same = pick[kind] === id; cue(same ? "back" : kind === "mvp" ? "trophy" : "dud"); buzz(14); setPick({ ...pick, [kind]: same ? null : id }); if (!same && kind === "mvp" && !pick.dud) setHand("dud"); };
  const under = (x: number, y: number) => { const id = (document.elementFromPoint(x, y)?.closest("[data-work]") as HTMLElement | null)?.dataset.work ?? null; return id === mine ? null : id; };
  const cup = (kind: Prize) => ({
    onPointerDown: (e: RPointer<HTMLButtonElement>) => { if (off) return; start.current = { x: e.clientX, y: e.clientY }; moved.current = false; try { e.currentTarget.setPointerCapture(e.pointerId); } catch {} },
    onPointerMove: (e: RPointer) => { const s0 = start.current; if (!s0 || (!moved.current && Math.hypot(e.clientX - s0.x, e.clientY - s0.y) < 9)) return; moved.current = true; setHand(kind); setDrag({ kind, x: e.clientX, y: e.clientY, over: under(e.clientX, e.clientY) }); },
    onPointerUp: (e: RPointer) => { if (moved.current) { const id = under(e.clientX, e.clientY); if (id && pick[kind] !== id) give(kind, id); } start.current = null; setDrag(null); },
    onPointerCancel: () => { start.current = null; setDrag(null); },
    onClick: () => { if (moved.current) { moved.current = false; return; } cue("tap"); setHand(kind); },
  });
  const send = async (b: Record<Prize, string | null>) => { setSending(true); cue("submit"); buzz([14, 40, 22]); await room.act({ type: "AWARD_VOTE", chain: v.awardChain!, mvp: b.mvp, dud: b.dud }); setSending(false); };
  const any = pick.mvp || pick.dud;
  return (
    <>
      <div className="tp-say"><h1>颁奖</h1><p>{sent ? `颁好了，等大家（${v.completed}/${v.players.length}）` : `点一张作品，把${PRIZE[hand]}奖杯给 TA`}</p></div>
      <Works {...{ room, v, a, me }} cur={cur} over={drag?.over} setZoom={setZoom} onPick={off ? undefined : (id) => give(hand, id)} />
      <div className="tp-dock">
        {!sent && <div className="tp-cups">{(["mvp", "dud"] as const).map((k) => <button type="button" key={k} className={k + (hand === k ? " on" : "")} aria-pressed={hand === k} disabled={off} {...cup(k)}><Cup kind={k} /><span><b>{PRIZE[k]}</b><small>{pick[k] ? "给 " + v.players[who(v.players, pick[k]!)]?.name : k === "mvp" ? "功劳最大" : "带偏全场"}</small></span></button>)}</div>}
        {sent ? <p className="tp-muted">{sent.mvp || sent.dud ? "你的奖杯已经放上去了" : "这本你弃权了"}</p> : <div className="tp-flip-row"><button type="button" className="tp-second" disabled={off || !room.online} onClick={() => void send({ mvp: null, dud: null })}>弃权</button><button type="button" className="tp-go" disabled={off || !any || !room.online} onClick={() => void send(pick)}>{any ? "就这么颁" : "先选一个"}</button></div>}
      </div>
      {drag && <span className="tp-drag" style={{ left: drag.x, top: drag.y }}><Cup kind={drag.kind} /></span>}
      {zoom !== null && <Zoom {...{ room, v, a, k: zoom, setK: setZoom }} />}
    </>
  );
}
function Works({ room, v, a, me, cur, over, setZoom, onPick, foot }: { room: Room; v: GameView; a: Album; me: number; cur?: { mvp: string | null; dud: string | null }; over?: string | null; setZoom: (k: number) => void; onPick?: (id: string) => void; foot?: (id: string) => ReactNode }) {
  return (
    <div className="tp-main tp-works" data-n={a.entries.length}>{a.entries.map((e, k) => { const i = who(v.players, e.author), self = i === me; return (
      <article key={k} data-work={e.author} className={(self ? "self " : "") + (over === e.author ? "over " : "")} style={{ ...seat(i), "--k": k } as CSSProperties}>
        <button type="button" className="tp-work" disabled={!onPick || self} aria-label={`${v.players[i]?.name}${pageKind(k)}${self ? "，不能颁给自己" : ""}`} onClick={() => onPick?.(e.author)}><Mini e={e} art={room.arts[e.drawingId ?? ""]} /><span className="tp-work-by"><Face i={i} /><b>{self ? "我" : v.players[i]?.name}</b></span></button>
        <button type="button" className="tp-zoom" aria-label="放大看" onClick={() => { cue("paper"); setZoom(k); }}><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6" /><path d="m15 15 5 5" /></svg></button>
        {foot ? foot(e.author) : <span className="tp-on">{cur?.mvp === e.author && <Cup kind="mvp" />}{cur?.dud === e.author && <Cup kind="dud" />}</span>}
      </article>); })}</div>
  );
}
function Awarded({ room, v, a, me, host, takeover, end }: Part & { end: boolean }) {
  const r = v.awardResults!.at(-1)!, [zoom, setZoom] = useState<number | null>(null), names = (ids: string[]) => ids.map((id) => v.players[who(v.players, id)]?.name).join("、");
  useEffect(() => { if (calm()) return; const t = [setTimeout(() => { if (r.mvpWinners.length) cue("trophy"); buzz(20); }, 500), setTimeout(() => { if (r.dudWinners.length) cue("dud"); }, 1100)]; return () => t.forEach(clearTimeout); }, []);
  const votes = r.votes ?? {}, by = (k: Prize, id: string) => Object.keys(votes).filter((x) => votes[x][k] === id);
  return (
    <>
      <div className="tp-say"><h1>{r.mvpWinners.length ? `MVP 是 ${names(r.mvpWinners)}` : "这本没人拿 MVP"}</h1><p>{r.dudWinners.length ? `坑货奖给 ${names(r.dudWinners)}` : "也没有坑货，大家都很靠谱"}</p></div>
      <Works {...{ room, v, a, me }} setZoom={setZoom} foot={(id) => <>
        <span className="tp-on won">{r.mvpWinners.includes(id) && <Cup kind="mvp" />}{r.dudWinners.includes(id) && <Cup kind="dud" />}</span>
        {(by("mvp", id).length > 0 || by("dud", id).length > 0) && <span className="tp-got">{(["mvp", "dud"] as const).map((k) => by(k, id).length > 0 && <span key={k} className={k}>{PRIZE[k]} {by(k, id).length} 票</span>)}</span>}</>} />
      <div className="tp-dock"><Throw room={room} />{host ? <button type="button" className="tp-go" disabled={room.pending || !room.online} onClick={() => { cue("page"); void room.act({ type: "NEXT" }); }}>{end ? "看全场结果" : `翻 ${v.players[(v.awardChain ?? 0) + 1]?.name} 的本子`}</button> : takeover ?? <p className="tp-muted">等房主翻下一本</p>}</div>
      {zoom !== null && <Zoom {...{ room, v, a, k: zoom, setK: setZoom }} />}
    </>
  );
}
