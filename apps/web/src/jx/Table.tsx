/** JinxO 的牌桌：整局一屏。上面是座位，中间是话题或喊出来的答案，下面是自己的答题板和操作。做法见 docs/jinxo/画面.md。 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { soundOn, setSoundOn } from "../drawing/feel.ts";
import { toast, useTurnAlert } from "../feel/index.ts";
import { Fx } from "../dd/fx.ts";
import type { JXSnapshot } from "../../../../packages/shared/src/jx-protocol.ts";
import { ANSWERS_PER_TOPIC, MAX_ANSWER_LEN, normalize, scoreBoard } from "../../../../packages/jinxo/src/index.ts";
import { CALL_SHOW } from "../../../../packages/jinxo/src/show.ts";
import { Boom, Emblem, Scene, Ufo } from "./Art.tsx";
import { Board, FRAME, Countdown, MiniBoard, Sheet, boardSize, calm, fitText, listed, rectOf, toss, useBox, useCellGesture, type Cell, type NameOf, type Room, type View } from "./parts.tsx";
import { Final, RoundEnd } from "./Result.tsx";
import { TopicBallot, ClaimVotes } from "./Ballots.tsx";
import { RulesText } from "./rules.tsx";
import { buzz, cue } from "./sfx.ts";

const PAPER = ["#ec1e79", "#ffd21c", "#0fa28c", "#ff8a1e", "#ffffff"];
export type Call = NonNullable<View["call"]>;
export interface Show { key: string; call: Call; marked: boolean }

/* ---------- 喊完一个答案的演出 ---------- */
function useCallShow(v: View, me: number) {
  // calledTexts 每喊一次加一条，换轮清空；history 最多只留 12 条，不能拿它的长度当次数
  const n = v.calledTexts.length, key = v.round + ":" + n, boot = useRef(key);
  const [show, set] = useState<Show | null>(null), timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const clear = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  useLayoutEffect(() => {
    const call = v.history[v.history.length - 1], what = call?.outcome;
    if (key === boot.current || !n || !call || !what || calm()) { set(null); return; }
    boot.current = "";
    const t = CALL_SHOW[what], at = (ms: number, f: () => void) => timers.current.push(setTimeout(f, ms));
    set({ key, call, marked: false });
    if (what === "none") { cue("alien"); at(t.mark, () => cue("bye")); } else at(t.mark, () => cue(what));
    at(t.mark, () => {
      set((s) => (s?.key === key ? { ...s, marked: true } : s));
      if (call.seat === me || call.claims.some((k) => k.seat === me)) buzz(what === "jinx" ? [30, 50, 60] : what === "many" ? 25 : 12);
    });
    at(t.end, () => set((s) => (s?.key === key ? null : s)));
    return clear;
  }, [key]);
  // 下一个人已经喊了，盖完章就让位
  useEffect(() => {
    if (!show?.marked || !v.call) return;
    const t = setTimeout(() => set(null), 650);
    return () => clearTimeout(t);
  }, [!!v.call, show?.marked, show?.key]);
  return [show, () => { clear(); set(null); }] as const;
}
/** 盖章之前，板子先保持喊之前的样子，不提前剧透 */
function before(boards: View["boards"], call: Call) {
  const out = boards.map((b) => b.slice()), back = (seat: number, cell: number) => { const c = out[seat][cell]; if (c) out[seat][cell] = { ...c, mark: "open", star: false }; };
  back(call.seat, call.cell);
  call.claims.forEach((k) => back(k.seat, k.cell));
  return out;
}

/* ---------- 整桌 ---------- */
const phaseName: Record<View["phase"], string> = { CHOOSE: "选话题", WRITE: "写答案", CALL: "轮流喊", MATCH: "对一对", VOTE: "算不算", ROUND_END: "本轮成绩", FINISHED: "本轮成绩" };

export function Game({ room, s, v }: { room: Room; s: JXSnapshot; v: View }) {
  const me = s.mySeat!, name: NameOf = (i) => v.players[i]?.name ?? "", host = s.hostId === s.players[me]?.id;
  const [root, box] = useBox<HTMLElement>(), top = useRef<HTMLElement>(null), canvas = useRef<HTMLCanvasElement>(null), fx = useRef<Fx | null>(null);
  const [show, skip] = useCallShow(v, me);
  const [podium, setPodium] = useState(v.phase === "FINISHED"); // 刷新回来直接看总结算
  const wasOver = useRef(v.phase === "FINISHED");
  const [panel, setPanel] = useState<null | "rules" | { seat: number }>(null);
  const kb = useKeyboard();
  const ended = !show && (v.phase === "ROUND_END" || v.phase === "FINISHED");
  const myTurn = !show && ((v.phase === "CHOOSE" && (v.topicBallot ? v.topicVote == null : v.chooser === me)) || (v.phase === "CALL" && v.active === me));
  const { turnFlash } = useTurnAlert(myTurn, { bannerRef: top, sound: false });
  useEffect(() => { if (myTurn) { cue("turn"); buzz([20, 50, 20]); } }, [myTurn]);
  useEffect(() => { fx.current = canvas.current && new Fx(canvas.current); return () => fx.current?.stop(); }, []);
  useEffect(() => { if (v.phase !== "FINISHED") { setPodium(false); wasOver.current = false; } setPanel(null); }, [v.phase]);
  // JinxO 相撞的一刻撒纸屑
  useEffect(() => {
    if (!show?.marked || show.call.outcome === "none" || !fx.current) return;
    const p = fx.current.at(root.current?.querySelector(".jx-stage") ?? null), big = show.call.outcome === "jinx";
    fx.current.burst("paper", p.x, p.y, { count: big ? 70 : 18, colors: PAPER, speed: big ? 620 : 300, size: big ? 11 : 8, life: big ? 1900 : 1000 });
    if (big) fx.current.burst("star", p.x, p.y, { count: 14, colors: ["#fff", "#ffd21c"], speed: 520, size: 15, life: 900 });
  }, [show?.marked, show?.key]);

  if (v.phase === "FINISHED" && podium && !show) return <Final room={room} v={v} me={me} host={host} name={name} live={!wasOver.current} />;
  const boards = show && !show.marked ? before(v.boards, show.call) : v.boards;
  const past = v.scores.slice(0, v.round - 1), score = v.players.map((_, i) => past.reduce((a, r) => a + r[i].total, 0) + scoreBoard(boards[i]).total);
  const wide = box.w > box.h * 1.05 && box.w >= 560, typing = !wide && (kb > 0 || (box.h > 0 && box.h < 470 && v.phase === "WRITE"));
  const phase = show ? "show" : v.phase === "FINISHED" ? "round_end" : v.phase.toLowerCase();
  const ballot = !show && ((v.phase === "CHOOSE" && v.topicBallot) || (v.phase === "VOTE" && v.manualBallot));
  const voteNeeded = v.phase === "VOTE" && (!v.manualBallot || v.call?.claims.some(k => !k.auto && k.seat !== me && !(me in k.votes)));
  const common = { room, v, me, name, wide, boards, root };
  return (
    <main ref={root} data-round={v.round} className={`jx-app jx-game phase-${phase}${wide ? " wide" : ""}${typing ? " typing" : ""}${box.h < (wide ? 600 : 700) ? " low" : ""}${wide && box.h < 350 ? " tiny" : ""}${typing && box.h - kb < 280 ? " tight" : ""}`} style={{ "--kb": kb + "px" } as CSSProperties}>
      <Scene round={v.round} wide={wide} />
      <header ref={top} className={"jx-top" + (turnFlash ? " feel-turn-flash" : "")}>
        <a className="jx-chip" href="/">‹ 大厅</a>
        <div className="jx-status"><b>第 {v.round} 轮</b><span>{show ? "对一对" : ballot ? (v.phase === "CHOOSE" ? "全员选题" : "认领表决") : phaseName[v.phase]}</span></div>
        {!show && s.deadline != null && <span className={ballot ? "jx-vote-clock" : undefined}><Countdown deadline={s.deadline} offset={room.offset.current} urgent={(v.phase === "MATCH" && !!v.call && (v.call.awaitConfirm ? !v.call.reviewed?.includes(me) : v.call.seat !== me && !v.call.done.includes(me))) || voteNeeded || (ballot && v.phase === "CHOOSE" && v.topicVote == null)} />{ballot && <span aria-hidden="true">秒</span>}</span>}
        <button type="button" className="jx-chip" onClick={() => setPanel("rules")}>菜单</button>
      </header>
      {!ended && <Seats s={s} v={v} me={me} name={name} boards={boards} score={score} show={show} onPeek={(seat) => { cue("page"); setPanel({ seat }); }} />}
      {show ? <Reveal {...common} show={show} skip={skip} />
        : v.phase === "CHOOSE" ? (v.topicBallot ? <TopicBallot room={room} v={v} /> : <Choose {...common} />)
        : v.phase === "VOTE" && v.manualBallot ? <ClaimVotes room={room} v={v} me={me} />
        : v.phase === "WRITE" ? <Write key={v.round + ":" + v.topicIndex} {...common} code={s.code} typing={typing} />
        : ended ? <RoundEnd {...common} fx={fx} last={v.phase === "FINISHED"} onPodium={() => setPodium(true)} />
        : <Reveal {...common} show={null} skip={skip} />}
      <canvas ref={canvas} className="jx-fx" aria-hidden="true" />
      <RoundCard v={v} name={name} me={me} />
      {panel === "rules" && <Sheet title="怎么玩" onClose={() => setPanel(null)}><SoundButton /><RulesText manualBallot={v.manualBallot} /></Sheet>}
      {panel && panel !== "rules" && <Peek v={v} seat={panel.seat} boards={boards} name={name} onClose={() => setPanel(null)} w={box.w} h={box.h} score={score[panel.seat]} />}
    </main>
  );
}
function SoundButton() {
  const [on, set] = useState(soundOn());
  return <button type="button" className="jx-quiet jx-sound" aria-pressed={on} onClick={() => { setSoundOn(!on); set(!on); if (!on) cue("claim"); }}>{on ? "音效开着，点一下关掉" : "音效关着，点一下打开"}</button>;
}
/** 手机键盘占了多高 */
function useKeyboard() {
  const [kb, set] = useState(0);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const read = () => { const h = innerHeight - vv.height * vv.scale, on = h > 120 && document.activeElement instanceof HTMLInputElement; set(on ? Math.round(h) : 0); if (on) scrollTo(0, 0); };
    vv.addEventListener("resize", read); vv.addEventListener("scroll", read);
    return () => { vv.removeEventListener("resize", read); vv.removeEventListener("scroll", read); };
  }, []);
  return kb;
}
/** 新一轮开始：天色换了，报一下第几轮 */
function RoundCard({ v, name, me }: { v: View; name: NameOf; me: number }) {
  const boot = useRef(v.phase === "CHOOSE" && v.round === 1 && v.topicIndex === 0 && (!v.topicBallot || !v.topicVoted) ? 0 : v.round), [on, set] = useState(false);
  useEffect(() => {
    if (v.phase !== "CHOOSE") { set(false); return; }
    if (v.round === boot.current || calm()) return;
    boot.current = v.round; set(true); cue("round");
    const t = setTimeout(() => set(false), 1700);
    return () => clearTimeout(t);
  }, [v.round, v.phase]);
  if (!on || v.phase !== "CHOOSE") return null;
  return <div className="jx-roundcard" role="status"><div><b>第 {v.round} 轮</b><span>{v.topicBallot ? "全员选题，" : ""}{v.firstPlayer === me ? "你" : name(v.firstPlayer)}{v.topicBallot ? "先喊" : "先选话题、先喊"}</span></div></div>;
}

/* ---------- 座位 ---------- */
/** 人多时座位窄，长名字缩小、最多三行，不截断 */
export const nameSize = (text: string, n: number) => { const u = [...text].reduce((a, c) => a + (c.charCodeAt(0) < 0x2e80 ? 0.62 : 1), 0); return n >= 7 ? (u <= 3 ? 12 : u <= 9 ? 11 : 9.5) : u <= 9 ? 12 : 10.5; };
function Seats({ s, v, me, name, boards, score, show, onPeek }: { s: JXSnapshot; v: View; me: number; name: NameOf; boards: View["boards"]; score: number[]; show: Show | null; onPeek: (i: number) => void }) {
  const call = show?.call ?? v.call, turn = show ? show.call.seat : v.phase === "CHOOSE" ? (v.topicBallot ? -1 : v.chooser) : v.phase === "WRITE" ? -1 : v.call ? v.call.seat : v.active;
  return (
    <ul className={"jx-seats n" + v.players.length}>
      {v.players.map((_, i) => {
        const ok = v.phase === "WRITE" ? v.submitted.includes(i) : !show && !!v.call && i !== v.call.seat && v.call.done.includes(i);
        const hit = !!show?.marked && show.call.outcome !== "none" && (i === call?.seat || call!.claims.some((k) => k.seat === i && boards[i][k.cell]?.mark === "circle"));
        return (
          <li key={i} className={[i === turn ? "turn" : "", i === me ? "me" : "", hit ? "hit" : "", s.players[i]?.connected === false ? "off" : ""].join(" ")}>
            <button type="button" data-seat={i} onClick={() => onPeek(i)} aria-label={`看${name(i)}的答题板，${score[i]} 分`}>
              <span className="jx-face"><Emblem i={i} />{ok && <i className="jx-ok" aria-label="好了" />}</span>
              <span className="jx-name" style={{ fontSize: nameSize(i === me ? "我" : name(i), v.players.length) }}>{i === me ? "我" : name(i)}</span>
              <span className="jx-score"><b>{score[i]}</b>{s.players[i]?.connected === false ? "离线" : "分"}</span>
              <MiniBoard cells={boards[i]} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
function Peek({ v, seat, boards, name, onClose, w, h, score }: { v: View; seat: number; boards: View["boards"]; name: NameOf; onClose: () => void; w: number; h: number; score: number }) {
  const { cw, ch } = boardSize(Math.min(w, 520) - 32, Math.min(h * 0.6, 420));
  return (
    <Sheet title={<><Emblem i={seat} /> {name(seat)} · {score} 分</>} onClose={onClose}>
      <Board cells={boards[seat]} cw={cw} ch={ch} label={name(seat) + "的答题板"} />
      <p className="jx-note">还没喊到的答案不会显示。</p>
      {v.topics.length > 0 && <Topics v={v} />}
    </Sheet>
  );
}

/* ---------- 版面：话题区、答题板、操作条 ---------- */
export function Frame({ wide, stageMin, stage, board, dock, className = "" }: { wide: boolean; stageMin: number; stage: ReactNode; board: (cw: number, ch: number) => ReactNode; dock: ReactNode; className?: string }) {
  const [ref, box] = useBox<HTMLDivElement>();
  // 屏幕矮的时候格子至少 38 高，写的字才看得清，剩下的给台子；小手机弹出键盘时再让一点
  // 选题时仅预览答题板；小屏/键盘可用横向长格，给题面与操作区让出纵向空间。
  const compact = !wide && ((className === "choosing" && box.h < 490) || (className === "writing" && box.h < 350));
  const minCellH = compact || box.h < 280 ? 28 : 38;
  const { cw, ch } = wide ? boardSize(box.w * 0.54, box.h - 10, 210) : boardSize(box.w, Math.max(minCellH * 3 + FRAME.y, box.h - stageMin - (box.h < 560 ? 72 : 82)), 168, compact);
  return (
    <div ref={ref} className={"jx-main " + className}>
      <section className="jx-stage">{stage}</section>
      <div className="jx-boardbox">{box.w > 0 && board(cw, ch)}</div>
      <div className="jx-dock">{dock}</div>
    </div>
  );
}
/** 三个话题的色签，颜色和格子对应 */
export function Topics({ v }: { v: View }) {
  return <ol className="jx-topics">{v.topics.map((t, i) => <li key={i} className={"t" + i}>{t}</li>)}</ol>;
}
interface P { room: Room; v: View; me: number; name: NameOf; wide: boolean; boards: View["boards"]; root: React.RefObject<HTMLElement | null> }

/* ---------- 选话题 ---------- */
function Choose({ room, v, me, name, wide }: P) {
  const mine = v.chooser === me, left = v.swapsLeft[me], [sent, setSent] = useState<number | null>(null);
  useEffect(() => { cue("page"); setSent(null); }, [v.card?.id]);
  const pick = async (i: number) => { if (room.pending || sent !== null) return; setSent(i); cue("claim"); buzz(12); if (!(await room.act({ type: "CHOOSE_TOPIC", index: i }))) setSent(null); };
  return (
    <Frame wide={wide} stageMin={252} className="choosing"
      stage={<div className="jx-pick" key={v.card?.id}>
        <h2>{mine ? `挑第 ${v.topicIndex + 1} 个话题` : <><Emblem i={v.chooser} />{name(v.chooser)}正在挑第 {v.topicIndex + 1} 个话题</>}</h2>
        <div className="jx-options">
          {v.card?.topics.map((t, i) => <button type="button" key={i} className={"o" + i + (sent === i ? " sent" : "")} style={{ animationDelay: i * 70 + "ms" }} disabled={!mine || sent !== null} onClick={() => void pick(i)}>{t}</button>)}
        </div>
      </div>}
      board={(cw, ch) => <Board cells={v.boards[me]} cw={cw} ch={ch} label="我的答题板" />}
      dock={mine
        ? <button type="button" className="jx-second" disabled={left <= 0 || room.pending || sent !== null} onClick={() => { cue("page"); void room.act({ type: "REDRAW_TOPIC" }); }}>{left > 0 ? `都不想写，换一张（还能换 ${left} 次）` : "这局的 2 次换卡用完了"}</button>
        : <p className="jx-wait">挑好了大家一起写，每人 3 个答案</p>} />
  );
}

/* ---------- 写答案：点格子直接写 ---------- */
type Draft = { cell: number; text: string };
function Write({ room, v, me, name, wide, code, typing }: P & { code: string; typing: boolean }) {
  const saveKey = `jx:draft:${code}:${v.round}:${v.topicIndex}:${me}`, done = v.submitted.includes(me), mine = v.boards[me];
  const [drafts, setDrafts] = useState<Draft[]>(() => { try { return (JSON.parse(sessionStorage.getItem(saveKey) ?? "[]") as Draft[]).filter((d) => !mine[d.cell]); } catch { return []; } });
  const [cur, setCur] = useState<number | null>(null), [over, setOver] = useState<number | null>(null), input = useRef<HTMLInputElement>(null);
  useEffect(() => { try { done ? sessionStorage.removeItem(saveKey) : sessionStorage.setItem(saveKey, JSON.stringify(drafts)); } catch {} }, [drafts, done]);
  useEffect(() => { cue("page"); }, []);
  // 别人交卷
  const n = v.submitted.length, was = useRef(n);
  useEffect(() => { if (n > was.current && !v.submitted.includes(me)) cue("next"); was.current = n; }, [n]);

  const at = (cell: number | null) => drafts.find((d) => d.cell === cell), filled = drafts.filter((d) => d.text.trim()).length;
  const freeCell = (list: Draft[]) => mine.findIndex((c, i) => !c && !list.some((d) => d.cell === i));
  const put = (list: Draft[], cell: number | null) => { setDrafts(list); setCur(cell); };
  const focus = () => { input.current?.focus({ preventScroll: true }); };
  const tap = (i: number, el: HTMLElement) => {
    if (done) return;
    if (mine[i]) { cue("no"); return; }
    if (at(i)) { cue("pick"); setCur(i); focus(); return; }
    const live = drafts.filter((d) => d.text.trim() || d.cell === cur), now = at(cur);
    if (now && (!now.text.trim() || live.length >= ANSWERS_PER_TOPIC)) put(drafts.map((d) => (d === now ? { ...d, cell: i } : d)), i); // 空着的跟过来；三个都写好了，点空格就是挪过去
    else if (live.length < ANSWERS_PER_TOPIC) put([...live, { cell: i, text: "" }], i);
    else { cue("no"); el.animate([{ transform: "translateX(-4px)" }, { transform: "translateX(4px)" }, { transform: "none" }], 160); toast("三个答案都写好了，点一个再点空格可以换位置", "info"); return; }
    cue(now && live.length >= ANSWERS_PER_TOPIC ? "drop" : "pick"); focus();
  };
  const type = (text: string) => {
    if (at(cur)) return setDrafts(drafts.map((d) => (d.cell === cur ? { ...d, text } : d)));
    const cell = freeCell(drafts);
    if (cell >= 0 && drafts.length < ANSWERS_PER_TOPIC) put([...drafts, { cell, text }], cell); // 没点格子就写，自动放进第一个空格
  };
  const dup = useMemo(() => {
    const seen = new Set(mine.filter(Boolean).map((c) => normalize(c!.text)));
    for (const d of drafts) { const t = normalize(d.text.trim()); if (!t) continue; if (seen.has(t)) return d.text.trim(); seen.add(t); }
    return "";
  }, [drafts, mine]);
  const junk = drafts.some((d) => d.text.trim() && !normalize(d.text)), ready = filled === ANSWERS_PER_TOPIC && !dup && !junk;
  const nextUp = () => {
    const empty = drafts.find((d) => !d.text.trim() && d.cell !== cur);
    if (cur !== null && !at(cur)?.text.trim()) { cue("no"); return focus(); }
    cue("next");
    if (empty) { setCur(empty.cell); return focus(); }
    const cell = freeCell(drafts);
    if (drafts.length < ANSWERS_PER_TOPIC && cell >= 0) { put([...drafts, { cell, text: "" }], cell); focus(); } else input.current?.blur();
  };
  const submit = async () => {
    if (!ready || room.pending) return;
    input.current?.blur(); buzz([12, 30, 16]);
    if (await room.act({ type: "SUBMIT", answers: drafts.map((d) => ({ cell: d.cell, text: d.text.trim() })) })) cue("submit");
  };
  const gesture = useCellGesture({
    onTap: tap, canDrag: (i) => !done && !!at(i),
    onOver: (el) => { const c = el?.closest<HTMLElement>("[data-cell]")?.dataset.cell; setOver(c === undefined || mine[+c] ? null : +c); },
    onDrop: (i, el) => {
      const c = el?.closest<HTMLElement>(".jx-board [data-cell]")?.dataset.cell;
      if (c === undefined || +c === i || mine[+c]) return false;
      const other = at(+c);
      put(drafts.map((d) => (d.cell === i ? { ...d, cell: +c } : d === other ? { ...d, cell: i } : d)), +c); cue("drop");
      return true;
    },
  });
  const cells = mine.slice() as Cell[];
  if (!done) drafts.forEach((d) => (cells[d.cell] = { text: d.text, topic: v.topicIndex, mark: "open", star: false }));
  const waiting = v.players.map((_, i) => i).filter((i) => !v.submitted.includes(i));
  return (
    <Frame wide={wide} stageMin={typing ? 50 : 106} className="writing"
      stage={<div className={"jx-topic t" + v.topicIndex}><small>第 {v.topicIndex + 1} 个话题</small><h2>{v.topics[v.topicIndex]}</h2>{!typing && <p>{done ? "交好了，等大家写完" : "写 3 个，和别人想到一样的才有分"}</p>}</div>}
      board={(cw, ch) => <Board cells={cells} cw={cw} ch={ch} bind={done ? undefined : gesture} picked={done ? null : cur} over={over} drafts={done ? undefined : new Set(drafts.map((d) => d.cell))} label="我的答题板" />}
      dock={done ? <p className="jx-wait">等 {listed(waiting.map(name))} 写完</p> : (
        <div className="jx-write">
          <div className="jx-field">
            <input ref={input} value={at(cur)?.text ?? ""} maxLength={MAX_ANSWER_LEN} aria-label="写答案" autoComplete="off" autoCorrect="off" spellCheck={false}
              placeholder={filled === ANSWERS_PER_TOPIC ? "点格子可以改" : cur === null ? "点个格子，或直接写" : `写第 ${Math.min(ANSWERS_PER_TOPIC, filled + 1)} 个答案`}
              enterKeyHint={filled >= ANSWERS_PER_TOPIC ? "done" : "next"} onChange={(e) => type(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); nextUp(); } }} />
            {at(cur) && <button type="button" className="jx-erase" aria-label="擦掉这个答案" onPointerDown={(e) => e.preventDefault()} onClick={() => { cue("back"); put(drafts.filter((d) => d.cell !== cur), null); }}>擦掉</button>}
          </div>
          {ready || filled === ANSWERS_PER_TOPIC
            ? <button type="button" className="jx-main-btn" disabled={!ready || room.pending} onClick={() => void submit()}>{dup || junk ? "交不了" : "交卷"}</button>
            : <button type="button" className="jx-second" disabled={!at(cur)?.text.trim()} onPointerDown={(e) => e.preventDefault()} onClick={nextUp}>下一个</button>}
          {(dup || junk) && <p className="jx-bad">{dup ? `「${dup}」这张板上已经写过了，换一个` : "答案不能只有符号"}</p>}
        </div>
      )} />
  );
}

/* ---------- 喊、对、投票 ---------- */
function Reveal({ room, v, me, name, wide, boards, root, show, skip }: P & { show: Show | null; skip: () => void }) {
  const call = show ? show.call : v.call, [pick, setPick] = useState<number | null>(null), [over, setOver] = useState(false);
  useEffect(() => setPick(null), [v.phase, v.active, v.calledTexts.length, call?.seat, v.call?.awaitConfirm]);
  // 有人喊：答案从他的座位蹦到台上
  const callId = v.call ? `${v.round}:${v.calledTexts.length}` : "", seenCall = useRef(callId);
  useEffect(() => {
    if (!callId || callId === seenCall.current || show) return;
    seenCall.current = callId; cue("shout");
    toss(root.current, "word", v.call!.text, rectOf(`[data-seat="${v.call!.seat}"]`, root.current), rectOf(".jx-shout", root.current), { ms: 380, k1: 1.2 });
  }, [callId, !!show]);
  const claims = v.call?.claims.filter((k) => !k.auto).length ?? 0, hadClaims = useRef(claims);
  useEffect(() => { if (claims > hadClaims.current) cue("claim"); hadClaims.current = claims; }, [claims]);
  const votes = v.call?.claims.reduce((a, k) => a + k.challengedBy.length * 10 + Object.keys(k.votes).length, 0) ?? 0, hadVotes = useRef(votes);
  useEffect(() => { if (votes > hadVotes.current) cue("vote"); hadVotes.current = votes; }, [votes]);

  const myTurn = !show && v.phase === "CALL" && v.active === me, mine = v.call?.claims.find((k) => k.seat === me);
  const canClaim = !show && v.phase === "MATCH" && !!v.call && !v.call.awaitConfirm && v.call.seat !== me && !mine?.auto, answered = !!v.call?.done.includes(me);
  const open = new Set(v.boards[me].map((c, i) => (c && c.mark === "open" ? i : -1)).filter((i) => i >= 0)), usable = myTurn ? new Set(v.callable) : canClaim ? open : undefined;
  const send = (a: Parameters<Room["act"]>[0]) => { if (!room.pending) void room.act(a); };
  const shout = (i: number) => { buzz(18); setPick(null); send({ type: "CALL", cell: i }); };
  const gesture = useCellGesture({
    onTap: (i, el) => {
      if (!usable) return;
      if (!usable.has(i)) { cue("no"); el.animate([{ transform: "translateX(-4px)" }, { transform: "translateX(4px)" }, { transform: "none" }], 160); if (myTurn && open.has(i)) toast("这个答案已经有人喊过了", "info"); return; }
      if (pick === i) { if (myTurn) return shout(i); setPick(null); cue("back"); return; }
      cue("pick"); setPick(i);
    },
    canDrag: (i) => !!usable?.has(i),
    onOver: (el) => setOver(!!el?.closest(".jx-stage")),
    onDrop: (i, el, dy) => {
      if (!usable?.has(i)) return false; // 手势期间倒计时可能已进入下一阶段。
      if (myTurn) {
        if (!el?.closest(".jx-stage") && dy > -110) return false;
        shout(i); return true;
      }
      // 手动配对：必须松在真实揭晓区，再用下方按钮明确确认，不因长距离上滑误提交。
      if (!canClaim || !el?.closest(".jx-stage")) return false;
      cue("pick"); setPick(i); return true;
    },
  });
  const contested = v.phase === "VOTE" ? v.call?.claims.find((k) => k.challengedBy.length > 0 && k.seat !== me && !(me in k.votes)) : undefined;
  const last = v.history[v.history.length - 1], word = (seat: number, cell: number) => v.boards[seat][cell]?.text ?? "";
  const waiting = v.call ? v.players.map((_, i) => i).filter((i) => i !== v.call!.seat && !v.call!.done.includes(i)) : [];
  const fresh = show?.marked ? new Set([...(show.call.seat === me ? [show.call.cell] : []), ...show.call.claims.filter((k) => k.seat === me).map((k) => k.cell)]) : undefined;
  const nm = (i: number) => (i === me ? "你" : name(i));

  let dock: ReactNode;
  if (show) dock = <button type="button" className="jx-quiet" onClick={skip}>跳过</button>;
  else if (myTurn) dock = v.callable.length
    ? <button type="button" className="jx-main-btn" disabled={pick === null || room.pending} onClick={() => shout(pick!)}>{pick === null ? "点一个答案喊出来" : `喊「${word(me, pick)}」`}</button>
    : <button type="button" className="jx-main-btn" disabled={room.pending} onClick={() => send({ type: "PASS_CALL" })}>没有能喊的了，跳过</button>;
  else if (contested) dock = <div className="jx-ballot"><p>「{word(contested.seat, contested.cell)}」和「{v.call!.text}」算一样吗？</p><button type="button" className="jx-main-btn" disabled={room.pending} onClick={() => send({ type: "VOTE", target: contested.seat, ok: true })}>算一样</button><button type="button" className="jx-second" disabled={room.pending} onClick={() => send({ type: "VOTE", target: contested.seat, ok: false })}>不算</button></div>;
  else if (v.phase === "VOTE") dock = <p className="jx-wait">你投好了，等其他人</p>;
  else if (v.phase === "MATCH" && v.call?.awaitConfirm && !v.call.reviewed?.includes(me)) dock = <button type="button" className="jx-main-btn" disabled={room.pending} onClick={() => send({ type: "CONFIRM" })}>看完了，继续</button>;
  else if (canClaim && pick !== null) dock = <button type="button" className="jx-main-btn" disabled={room.pending} onClick={() => { cue("claim"); send({ type: "CLAIM", cell: pick }); setPick(null); }}>「{word(me, pick)}」是同一个</button>;
  else if (canClaim && !answered) dock = <button type="button" className="jx-main-btn" disabled={room.pending} onClick={() => { cue("next"); send({ type: "CLAIM", cell: null }); }}>我没写这个</button>;
  else if (canClaim && mine) dock = <button type="button" className="jx-second" disabled={room.pending} onClick={() => { cue("back"); send({ type: "CLAIM", cell: null }); }}>算了，撤回「{word(me, mine.cell)}」</button>;
  else dock = <p className="jx-wait">{v.phase === "CALL" ? `轮到${name(v.active)}喊，先想想下一个喊什么` : v.call?.awaitConfirm ? `已看完 ${v.call.reviewed?.length ?? 0}/${v.players.length}，等大家确认` : waiting.length ? `等 ${listed(waiting.map(name))}` : "马上揭晓"}</p>;

  return (
    <Frame wide={wide} stageMin={236} className={"reveal" + (over ? " aim" : "")}
      stage={<>
        <Topics v={v} />
        {show ? <CallShow show={show} name={nm} me={me} boards={v.boards} skip={skip} />
          : v.call ? (
            <div className="jx-call">
              <div className="jx-saying"><Emblem i={v.call.seat} /><div className={"jx-shout t" + (v.boards[v.call.seat][v.call.cell]?.topic ?? 0)}><small>{nm(v.call.seat)}喊</small><Word text={v.call.text} /></div></div>
              <Claims v={v} me={me} name={nm} room={room} word={word} />
              {canClaim && !answered && pick === null && <p className="jx-tip">写了一样的意思？点自己板上那一格</p>}
              {v.call.awaitConfirm ? <p className="jx-tip">{v.manualBallot ? "看完后投票" : "质疑时间"} · {claims} 项已锁定{claims > 3 ? "（可滑动查看）" : ""}</p> : mine?.auto && v.phase !== "VOTE" && <p className="jx-tip">你也写了，自动算上</p>}
            </div>
          ) : (
            <div className={"jx-call idle" + (myTurn ? " mine" : "")}>
              <h2>{myTurn ? "轮到你喊了" : <><Emblem i={v.active} />轮到{name(v.active)}喊</>}</h2>
              {myTurn ? <p>点两下，或者往上拖到这里</p> : last ? <LastLine call={last} name={nm} /> : <p>有两个人写了一样的，就是 JinxO</p>}
            </div>
          )}
      </>}
      board={(cw, ch) => <Board cells={boards[me]} cw={cw} ch={ch} bind={usable ? gesture : undefined} picked={pick} hot={usable} justMarked={fresh} label="我的答题板" />}
      dock={dock} />
  );
}
function LastLine({ call, name }: { call: Call; name: NameOf }) {
  return <p>刚才{name(call.seat)}喊「{call.text}」，{call.outcome === "jinx" ? "JinxO！" : call.outcome === "many" ? "好几个人一样" : "没人一样"}</p>;
}
function Word({ text }: { text: string }) {
  const [ref, box] = useBox<HTMLSpanElement>();
  return <span ref={ref} className="jx-bigword"><b style={{ fontSize: fitText(text, Math.max(80, box.w - 8), box.w > 330 ? 110 : 62, box.w > 330 ? 72 : 46, 16) }}>{text}</b></span>;
}
/** 谁也写了：一字不差的合成一堆，叫法不同的单独列出来让大家看 */
function Claims({ v, me, name, room, word }: { v: View; me: number; name: NameOf; room: Room; word: (s: number, c: number) => string }) {
  const c = v.call!, voting = v.phase === "VOTE", auto = voting ? [] : c.claims.filter((k) => k.auto), other = c.claims.filter((k) => !k.auto && (!voting || k.challengedBy.length > 0)); // 投票时只留要判的那条，小屏才看得清票数
  return (
    <ul className="jx-claims">
      {auto.length > 0 && <li className="auto">{auto.map((k) => <Emblem key={k.seat} i={k.seat} />)}<span>{listed(auto.map((k) => name(k.seat)))}写得一样</span></li>}
      {other.map((k) => {
        const hot = k.challengedBy.length > 0, yes = Object.values(k.votes).filter(Boolean).length, no = Object.values(k.votes).length - yes;
        return (
          <li key={k.seat} className={hot ? "hot" : ""}>
            <Emblem i={k.seat} /><span>{name(k.seat)}写的「{word(k.seat, k.cell)}」</span>
            {v.phase === "VOTE" && hot ? <em>算 {yes}，不算 {no}</em> : hot ? <em>{v.manualBallot && k.votes[me] === false ? "你已投不算" : "有人质疑"}</em> : null}
            {k.seat !== me && v.phase === "MATCH" && (v.manualBallot ? !(me in k.votes) : !hot) && <button type="button" className="jx-quiet" disabled={room.pending} onClick={() => void room.act({ type: "CHALLENGE", target: k.seat })}>不一样吧</button>}
          </li>
        );
      })}
    </ul>
  );
}

/** 结果的三种演法：飞碟吸走、圈在一起、两人相撞 */
function CallShow({ show, name, me, boards, skip }: { show: Show; name: NameOf; me: number; boards: View["boards"]; skip: () => void }) {
  const { call, marked } = show, ok = call.claims.filter((k) => boards[k.seat][k.cell]?.mark === "circle"), topic = boards[call.seat][call.cell]?.topic ?? 0;
  if (call.outcome === "jinx") {
    const other = ok[0]?.seat ?? call.claims[0]?.seat ?? 0, mine = call.seat === me || other === me, text2 = boards[other][ok[0]?.cell ?? 0]?.text ?? call.text;
    return (
      <div className={"jx-show jinx" + (marked ? " marked" : "") + (mine ? " mine" : "")} onClick={skip}>
        <div className={"half a t" + topic}><Emblem i={call.seat} /><b>{call.text}</b></div>
        <div className={"half b t" + topic}><Emblem i={other} /><b>{text2}</b></div>
        <div className="jx-boom"><Boom /><div><img src="/assets/jinxo/logo.webp" alt="JinxO" /><b>{call.text}</b><span>{name(call.seat)}和{name(other)}</span><em>各加 3 分</em></div></div>
      </div>
    );
  }
  if (call.outcome === "many") return (
    <div className={"jx-show many" + (marked ? " marked" : "")} onClick={skip}>
      <div className={"jx-shout t" + topic}><Word text={call.text} /><svg className="jx-loop" viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path pathLength={1} d="M56 2C22 0 2 8 2 20s22 19 48 19 49-8 48-19S72 2 44 4" /></svg></div>
      <div className="crowd">{[call.seat, ...ok.map((k) => k.seat)].map((i, k) => <span key={i} style={{ animationDelay: k * 60 + "ms" }}><Emblem i={i} /></span>)}</div>
      <p className="jx-verdict">{ok.length + 1} 个人都写了，各加 1 分</p>
    </div>
  );
  return (
    <div className={"jx-show none" + (marked ? " marked" : "")} onClick={skip}>
      <div className={"jx-shout t" + topic}><Word text={call.text} /></div>
      <Ufo />
      <p className="jx-verdict">{call.claims.length ? "没算一样" : "没人一样"}，被带走了</p>
    </div>
  );
}
