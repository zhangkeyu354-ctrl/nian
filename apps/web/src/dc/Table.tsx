/** 截码战的牌桌：整局一屏。上面两块是两队的状态，也是切换接线板的开关；中间是接线板；下面是操作。做法见 docs/decrypto/画面.md。 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { soundOn, setSoundOn } from "../drawing/feel.ts";
import { toast, useTurnAlert } from "../feel/index.ts";
import type { DCSnapshot } from "../../../../packages/shared/src/dc-protocol.ts";
import { CLUE_MAX, MAX_ROUNDS, judge, type DCDraft, type DCState, type Team } from "../../../../packages/decrypto/src/index.ts";
import { DOORS_MS } from "../../../../packages/decrypto/src/show.ts";
import { Agent, Gate, Scene } from "./Art.tsx";
import { Countdown, HoldButton, Past, PlugBoard, Sheet, TC, calm, listed, notesFor, other, useBox, type Guesses, type Room, type Slot, type View } from "./parts.tsx";
import { NotesSheet } from "./Notes.tsx";
import { Verdicts, useReveal } from "./Reveal.tsx";
import { Final } from "./Final.tsx";
import { RulesText } from "./rules.tsx";
import { buzz, cue } from "./sfx.ts";

type Kind = "decode" | "intercept";
const KINDS: Kind[] = ["decode", "intercept"];
const full = (g: number[]) => g.every((x) => x > 0);

/** 本队共用一份答案：自己动了先在本机生效，再按顺序交给服务器；都交完了就跟服务器走 */
function useDraft(room: Room, v: View) {
  const [local, setLocal] = useState<DCDraft | null>(null), want = useRef<Partial<Record<Kind, number[]>>>({}), running = useRef<Promise<void> | null>(null);
  const now = useRef({ room, v }); now.current = { room, v };
  const send = async (a: Parameters<Room["act"]>[0]) => { let r: boolean | null = null; for (let k = 0; k < 60 && (r = await now.current.room.act(a)) === null; k++) await new Promise((ok) => setTimeout(ok, 60)); return r; };
  const flush = () => (running.current ??= (async () => {
    for (let kind = KINDS.find((k) => want.current[k]); kind; kind = KINDS.find((k) => want.current[k])) {
      const guess = want.current[kind]!;
      delete want.current[kind];
      if ((await send({ type: "DRAFT", kind, guess })) === false) { await new Promise((ok) => setTimeout(ok, 40)); if (now.current.v.teams[now.current.v.myTeam].done[kind]) now.current.room.setError(""); } // 队友刚好锁定了，不用打扰
    }
    running.current = null; setLocal(null);
  })());
  const draft = local ?? v.draft;
  return {
    draft,
    change: (kind: Kind, g: number[]) => { want.current[kind] = g; setLocal((x) => ({ ...(x ?? now.current.v.draft), [kind]: g })); void flush(); },
    lock: async (kind: Kind, guess: number[]) => { await running.current; if (!now.current.v.teams[now.current.v.myTeam].done[kind]) await send({ type: "GUESS", kind, guess }); },
  };
}
/** 写到一半的线索，刷新也还在 */
function useClues(v: View) {
  const key = `dc:clue:${v.round}:${v.myWords.join("")}`;
  const read = () => { try { const x = JSON.parse(sessionStorage.getItem(key) ?? "null"); if (Array.isArray(x) && x.length === 3) return x as string[]; } catch {} return ["", "", ""]; };
  const [state, set] = useState(() => ({ key, clues: read() }));
  const clues = state.key === key ? state.clues : read();
  useEffect(() => { if (state.key !== key) set({ key, clues: read() }); }, [key]);
  return [clues, (i: number, val: string) => { const n = clues.slice(); n[i] = val.slice(0, CLUE_MAX); set({ key, clues: n }); try { sessionStorage.setItem(key, JSON.stringify(n)); } catch {} }] as const;
}
/** 我对对手 4 个关键词的私人猜测，只存在本机 */
function useGuesses(code: string, v: View): Guesses {
  const key = `dc:guess:${code}:${v.myWords.join("|")}`;
  const [g, setG] = useState<string[]>(() => { try { const x = JSON.parse(localStorage.getItem(key) ?? "null"); return Array.isArray(x) && x.length === 4 ? x : ["", "", "", ""]; } catch { return ["", "", "", ""]; } });
  const set = (i: number, val: string) => setG((cur) => { const n = cur.slice(); n[i] = val.slice(0, 12); try { localStorage.setItem(key, JSON.stringify(n)); } catch {} return n; });
  return [g, set] as const;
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

export function Game({ room, s, v }: { room: Room; s: DCSnapshot; v: View }) {
  const me = s.mySeat!, t = v.myTeam, o = other(t), host = s.hostId === s.players[me]?.id;
  const [root, box] = useBox<HTMLElement>(), top = useRef<HTMLElement>(null), kb = useKeyboard();
  const guesses = useGuesses(s.code, v), [clues, setClue] = useClues(v), { draft, change, lock } = useDraft(room, v);
  const enc = v.teams[t].encryptor === me, encoding = v.phase === "CLUE" && enc && !v.teams[t].clueDone, done = v.teams[t].done;
  const reveal = useReveal(v), showing = v.phase === "RESULT" && !reveal.over;
  const [look, setLook] = useState<Team | null>(null);
  useEffect(() => setLook(null), [v.round, v.phase]);
  const [side, setSide] = useState<Team>(t), [panel, setPanel] = useState<null | "menu" | { notes: Team }>(null);
  const wasOver = useRef(v.phase === "FINISHED");
  const name = (i: number) => (i === me ? "你" : v.players[i]?.name ?? "");

  const myTurn = encoding || (v.phase === "GUESS" && ((!enc && !done.decode) || (v.needIntercept && !done.intercept))) || (v.phase === "TIEBREAK" && !v.myTiebreakDone);
  const { turnFlash } = useTurnAlert(myTurn, { bannerRef: top, sound: false });
  // 换阶段时翻到该看的那一块
  useEffect(() => {
    setPanel(null);
    if (v.phase === "CLUE") setSide(encoding || v.round === 1 ? t : o);
    else if (v.phase === "GUESS") { setSide(enc && v.needIntercept ? o : t); cue("print"); if (myTurn) buzz([20, 50, 20]); }
    else if (v.phase === "TIEBREAK") setSide(o);
  }, [v.phase, v.round]);
  // 解码锁好了，轮到截获
  const wasDone = useRef(done.decode);
  useEffect(() => { if (done.decode && !wasDone.current && v.phase === "GUESS" && v.needIntercept && !done.intercept) { const k = setTimeout(() => setSide(o), 650); wasDone.current = true; return () => clearTimeout(k); } wasDone.current = done.decode; }, [done.decode]);
  // 队友接线、锁定，对手交卷，都有声音
  const seenDraft = useRef(JSON.stringify(v.draft)), seenDone = useRef("");
  useEffect(() => { const d = JSON.stringify(v.draft); if (d !== seenDraft.current && v.phase === "GUESS" && d !== JSON.stringify(draft)) cue("plug"); seenDraft.current = d; }, [JSON.stringify(v.draft)]);
  const marks = v.phase + JSON.stringify([v.teams[0].clueDone, v.teams[1].clueDone, v.teams[0].done, v.teams[1].done]);
  useEffect(() => { const w = seenDone.current; seenDone.current = marks; if (w && w !== marks && w.slice(0, 4) === marks.slice(0, 4)) cue(v.teams[t].clueDone && v.phase === "CLUE" ? "print" : "note"); }, [marks]);

  if (v.phase === "FINISHED") return <Final room={room} v={v} me={me} host={host} guesses={guesses[0]} live={!wasOver.current} />;

  const wide = box.w > box.h * 1.05 && box.w >= 560, duo = wide && box.w >= 900 && box.h >= 560, result = v.phase === "RESULT";
  /* 派对房顶上有房间栏、规则速览、语音提示，牌桌可能只剩两百多像素高。flat：横着又矮，左栏放状态和按钮，右边整块给牌桌；solo：放不下两张结果卡，一次看一张 */
  const flat = wide && box.h > 0 && box.h < 350, short = !wide && box.h > 0 && box.h < 590, solo = result && (flat || (short && box.h < 480));
  const writing = (v.phase === "CLUE" && side === t && encoding) || (v.phase === "TIEBREAK" && side === o);
  const typing = !flat && (kb > 0 || (writing && box.h > 0 && box.h < 470 && !wide));
  const card = reveal.over ? look ?? reveal.active : reveal.active;
  const past = { [t]: notesFor(v, t), [o]: notesFor(v, o) } as Record<Team, string[][]>;
  const slots = (k: Team): Slot[] => past[k].map((p, i) => (k === t ? { title: v.myWords[i], past: p } : { title: guesses[0][i] || "未知", ghost: !guesses[0][i], past: p }));
  const waitName = name(v.teams[t].encryptor), hurry = s.deadline && !result ? "倒计时走完，没交的算空着" : "";

  /* 每一块的内容和操作 */
  const board = (k: Team): ReactNode => {
    const mine = k === t, kind: Kind = mine ? "decode" : "intercept", T = v.teams[k];
    if (v.phase === "TIEBREAK") return mine ? <PlugBoard key="tm" clues={null} writer={{ seat: me, team: t, text: "猜出对手的四个词" }} slots={slots(k)} guess={[0, 0, 0]} onLook={() => setPanel({ notes: k })} look="看情报记录" /> : null;
    if (mine && encoding) return <Encrypt v={v} clues={clues} setClue={setClue} past={past[t]} typing={typing} submit={submitClues} />;
    const can = v.phase === "GUESS" && !done[kind] && (mine ? !enc : v.needIntercept);
    return (
      <PlugBoard key={k + ":" + v.round} clues={v.phase === "GUESS" || mine ? T.clues : null} writer={{ seat: T.encryptor, team: k, text: T.clueDone ? `${name(T.encryptor)}写好了，等另一队交了一起看` : `${name(T.encryptor)}在写线索` }}
        slots={slots(k)} guess={v.phase === "GUESS" ? draft[kind] : [0, 0, 0]} onChange={can ? (g) => change(kind, g) : undefined} truth={mine && enc ? v.myCode : null} locked={v.phase === "GUESS" && done[kind]}
        onLook={() => { cue("page"); setPanel({ notes: k }); }} look="看情报记录" />
    );
  };
  const submitClues = () => { if (problem || room.pending) return; (document.activeElement as HTMLElement | null)?.blur?.(); cue("send"); buzz([12, 30, 16]); void room.act({ type: "CLUE", clues }); };
  const direct = clues.find((c) => c.trim() && v.myWords.some((w) => c.includes(w))), missing = clues.filter((c) => !c.trim()).length;
  const problem = direct ? "线索里不能直接写关键词" : missing ? `还差 ${missing} 条线索` : "";
  const dock = (k: Team): ReactNode => {
    const hint = (text: ReactNode) => <p className="dc-hint"><span>{text}</span><button type="button" className="dc-chip" onClick={() => { cue("page"); setPanel({ notes: k }); }}>情报记录</button></p>;
    const mine = k === t, kind: Kind = mine ? "decode" : "intercept", oppDone = v.teams[o].done.decode && v.teams[o].done.intercept;
    if (v.phase === "CLUE") {
      if (encoding && mine) return <>{hint(hurry && "对手交了，" + hurry)}<button type="button" className="dc-primary" disabled={!!problem || room.pending} onClick={submitClues}>{problem || "发送情报"}</button></>;
      const text = encoding ? "先翻翻对手以前的线索，写线索点「我队」" : !v.teams[t].clueDone ? `等${waitName}写好线索` : `等对手的${name(v.teams[o].encryptor)}写好线索`;
      return <>{hint(hurry)}<p className="dc-wait">{text}</p></>;
    }
    if (v.phase !== "GUESS") return null;
    const rest = oppDone ? hurry && "对手都锁好了，" + hurry : "对手还在想";
    if (!mine && !v.needIntercept) return <>{hint(rest)}<p className="dc-wait">第 1 轮不截获，先看看对手怎么写</p></>;
    if (done[kind]) return <>{hint(rest)}<p className="dc-wait">{mine ? "解码" : "截获"}锁好了 <span className="dc-digits">{draft[kind].join("-")}</span></p></>;
    if (mine && enc) return <>{hint(rest)}<p className="dc-wait">你是加密者，别出声，看队友接线</p></>;
    return <>{hint(<>{rest}{!duo && (!rest || rest.length < 8) ? `${rest ? "，" : ""}全队共用这块板，商量好再锁` : ""}</>)}<HoldButton label={full(draft[kind]) ? (mine ? "按住锁定解码" : "按住锁定截获") : `还有 ${draft[kind].filter((x) => !x).length} 条没接`} digits={full(draft[kind]) ? draft[kind].join("-") : ""} disabled={!full(draft[kind])} onDone={() => void lock(kind, draft[kind])} /></>;
  };
  const tabs = ([t, o] as Team[]).map((k) => {
    const mine = k === t, T = v.teams[k], got = reveal.score(k);
    const state = result ? "" : v.phase === "TIEBREAK" ? (mine ? "猜词决胜" : v.myTiebreakDone ? "猜词交了" : "猜他们的词") : v.phase === "CLUE" ? (T.clueDone ? "线索写好了" : T.encryptor === me ? "轮到你写" : "正在写线索")
      : mine ? (done.decode ? "解码锁好了" : enc ? "队友在解码" : "解我队的码") : !v.needIntercept ? "这轮不截获" : done.intercept ? "截获锁好了" : "截对手的码";
    const todo = !result && ((v.phase === "CLUE" && encoding && mine) || (v.phase === "GUESS" && (mine ? !enc && !done.decode : v.needIntercept && !done.intercept)) || (v.phase === "TIEBREAK" && !mine && !v.myTiebreakDone));
    return (
      <button type="button" key={k} data-team={k} className={`dc-side ${TC[k]}${(side === k || duo) && !result || (solo && card === k) ? " on" : ""}${todo ? " todo" : ""}`} aria-pressed={side === k} aria-label={`${mine ? "我队" : "对手"}，截获 ${got.intercepts} 次，失误 ${got.misses} 次，${state}`}
        onClick={() => { cue("page"); if (solo && reveal.over) setLook(k); else if (result) setPanel({ notes: k }); else setSide(k); }}>
        <span className="who"><b>{mine ? "我队" : "对手"}</b><em>{state}</em></span>
        <span className="crew">{T.members.map((i) => <span key={i} className={(i === T.encryptor && !result ? "enc" : "") + (s.players[i]?.connected === false ? " off" : "")}><Agent i={i} team={k} /></span>)}</span>
        <Lamps got={got} />
      </button>
    );
  });
  const nextUp = result ? judge(v as unknown as DCState) : null, ready = v.nextReady.includes(me), waiting = v.players.map((_, i) => i).filter((i) => !v.nextReady.includes(i));
  let main: ReactNode, foot: ReactNode;
  if (result) {
    main = <Verdicts v={v} reveal={reveal} side={wide} only={solo ? card : null} />;
    foot = showing ? <><p /><button type="button" className="dc-second" onClick={reveal.skip}>直接看结果</button></>
      : ready ? <><p /><p className="dc-wait">等{listed(waiting.map(name))}看完</p></>
      : <><p>{v.nextReady.length ? `${v.nextReady.length} 人看完了` : solo ? "点队伍看另一张" : ""}</p><button type="button" className="dc-primary" disabled={room.pending} onClick={() => { cue("note"); void room.act({ type: "NEXT_ROUND" }); }}>{nextUp === null ? `看完了，去第 ${v.round + 1} 轮` : nextUp === "tie" ? "打平了，去猜词决胜" : "看完了，看谁赢"}</button></>;
  } else if (v.phase === "TIEBREAK" && (side === o || duo)) {
    main = <Tiebreak room={room} v={v} guesses={guesses} typing={typing} past={past[o]} />;
  } else if (!duo) { main = <div key={side} className={"dc-panel " + TC[side]}>{board(side)}</div>; foot = v.phase === "TIEBREAK" ? <><p /><button type="button" className="dc-primary" onClick={() => setSide(o)}>去写对手的词</button></> : dock(side); }

  return (
    <main ref={root} className={`dc-app dc-game team-${TC[t]} phase-${v.phase.toLowerCase()}${wide ? " wide" : ""}${duo ? " duo" : ""}${typing ? " typing" : ""}${typing && box.h < 400 ? " tight" : ""}${typing && box.h < 300 ? " tiny" : ""}${typing && box.h < 230 ? " mini" : ""}${flat ? " flat" : ""}${short ? " short" : ""}${box.h < 700 ? " low" : ""}`} style={{ "--kb": kb + "px" } as React.CSSProperties}>
      <Scene />
      <header ref={top} className={"dc-top" + (turnFlash ? " feel-turn-flash" : "")}>
        <a className="dc-chip" href="/">‹ 大厅</a>
        <div className="dc-round">第 <span className="dc-digits">{v.round}</span> 轮</div>
        <Countdown deadline={showing ? null : s.deadline} offset={room.offset.current} urgent={myTurn} />
        <button type="button" className="dc-chip" onClick={() => setPanel("menu")}>菜单</button>
      </header>
      {duo && !main ? (
        <div className="dc-duo">{([t, o] as Team[]).map((k, i) => <section key={k}>{tabs[i]}<div className={"dc-panel " + TC[k]}>{board(k)}</div><div className="dc-dock">{dock(k)}</div></section>)}</div>
      ) : (
        <div className="dc-frame"><div className="dc-sides">{tabs}</div><div className="dc-mid">{main}</div>{foot && <div className="dc-dock">{foot}</div>}</div>
      )}
      <RoundDoors v={v} name={name} />
      {panel === "menu" && <Menu s={s} v={v} onNotes={() => setPanel({ notes: o })} onClose={() => setPanel(null)} />}
      {panel && panel !== "menu" && <NotesSheet v={showing ? { ...v, teams: v.teams.map((T) => ({ ...T, log: T.log.slice(0, -1) })) as unknown as View["teams"] } : v} start={panel.notes} guesses={guesses} onClose={() => setPanel(null)} />}
    </main>
  );
}

/** 两种指示灯：截获两次赢，失误两次输 */
export function Lamps({ got }: { got: { intercepts: number; misses: number } }) {
  const row = (n: number, kind: string, label: string) => <span className={"dc-lamps " + kind}>{label}{[0, 1].map((i) => <i key={i} className={i < n ? "on" : ""} />)}</span>;
  return <span className="dc-lampbox">{row(got.intercepts, "int", "截获")}{row(got.misses, "miss", "失误")}</span>;
}

/* ---------- 加密者写线索 ---------- */
function Encrypt({ v, clues, setClue, past, typing, submit }: { v: View; clues: string[]; setClue: (i: number, t: string) => void; past: string[][]; typing: boolean; submit: () => void }) {
  const refs = useRef<(HTMLInputElement | null)[]>([]), [at, setAt] = useState(0);
  useEffect(() => { cue("flap"); }, []);
  return (
    <ol className="dc-encrypt">
      {v.myCode!.map((d, i) => {
        const used = past[d - 1], word = v.myWords[d - 1], c = clues[i].trim(), again = !!c && used.includes(c), direct = !!c && v.myWords.some((w) => c.includes(w));
        return (
          <li key={i} className={(typing && at !== i ? "slim" : "") + (c ? " ok" : "")} onClick={() => refs.current[i]?.focus({ preventScroll: true })}>
            <span className="flap dc-digits" style={{ animationDelay: i * 140 + "ms" }}>{d}</span>
            <div>
              <p className="about"><span>让队友想到</span><b>{word}</b></p>
              {(!typing || at === i) && v.round > 1 && <Past list={used} empty="这个词还没给过线索" max={14} />}
              <input ref={(el) => { refs.current[i] = el; }} value={clues[i]} maxLength={CLUE_MAX} aria-label={`给「${word}」写线索`} autoComplete="off" autoCorrect="off" spellCheck={false} placeholder={`给「${word}」的线索`} enterKeyHint={i < 2 ? "next" : "done"}
                onFocus={() => setAt(i)} onChange={(e) => setClue(i, e.target.value)}
                onKeyDown={(e) => { if (e.key !== "Enter" || e.nativeEvent.isComposing) return; e.preventDefault(); if (!c) return cue("no"); const next = clues.findIndex((x, k) => k !== i && !x.trim()); if (next >= 0) { cue("note"); refs.current[next]?.focus({ preventScroll: true }); } else if (i < 2) refs.current[i + 1]?.focus({ preventScroll: true }); else submit(); }} />
              {(again || direct) && <p className="dc-bad">{direct ? "不能直接写关键词" : "这条以前给过，对手很容易截"}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/* ---------- 猜词决胜 ---------- */
function Tiebreak({ room, v, guesses, typing, past }: { room: Room; v: View; guesses: Guesses; typing: boolean; past: string[][] }) {
  const g = guesses[0], [at, setAt] = useState(0), refs = useRef<(HTMLInputElement | null)[]>([]), left = g.filter((x) => !x.trim()).length, done = v.myTiebreakDone;
  const submit = () => { if (left || done || room.pending) return; (document.activeElement as HTMLElement | null)?.blur?.(); void room.act({ type: "TIEBREAK", words: g }); };
  return (
    <>
      <div className={"dc-panel " + TC[other(v.myTeam)]}>
        <div className="dc-tie">
          <p className="dc-tie-why">打平了。写出对手的四个词，猜中多的队赢。</p>
          <ol className="dc-encrypt">
            {past.map((c, i) => (
              <li key={i} className={typing && at !== i ? "slim" : ""}>
                <span className="flap dc-digits">{i + 1}</span>
                <div>
                  {(!typing || at === i) && <Past list={c} empty="没有线索" max={13} />}
                  <input ref={(el) => { refs.current[i] = el; }} value={g[i]} maxLength={12} disabled={done} autoComplete="off" spellCheck={false} aria-label={`对手的 ${i + 1} 号词`} placeholder={`${i + 1} 号词是什么`} enterKeyHint={i < 3 ? "next" : "done"} onFocus={() => setAt(i)} onChange={(e) => guesses[1](i, e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); if (i < 3) refs.current[i + 1]?.focus({ preventScroll: true }); else e.currentTarget.blur(); } }} />
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
      <div className="dc-dock tie"><p>{done ? "" : "全队交一份就行，先商量好"}</p>{done ? <p className="dc-wait">交上去了，等对手</p> : <HoldButton label={left ? `还有 ${left} 个没写` : "按住交上去"} disabled={left > 0 || room.pending} onDone={submit} />}</div>
    </>
  );
}

/* ---------- 新一轮：两扇门合上再打开 ---------- */
function RoundDoors({ v, name }: { v: View; name: (i: number) => string }) {
  const boot = useRef(v.phase === "CLUE" && v.round === 1 && !v.teams[0].clueDone && !v.teams[1].clueDone ? 0 : v.round), [on, set] = useState(false);
  useLayoutEffect(() => {
    if (v.round === boot.current || v.phase !== "CLUE" || calm()) return;
    boot.current = v.round; set(true); cue("door");
    const t = setTimeout(() => set(false), DOORS_MS);
    return () => clearTimeout(t);
  }, [v.round, v.phase]);
  const T = v.teams[v.myTeam], O = v.teams[other(v.myTeam)];
  const edge = useMemo(() => T.misses === 1 || O.intercepts === 1 ? (T.misses === 1 ? "我队再失误一次就输" : "再被截一次就输") : T.intercepts === 1 ? "再截一次就赢" : O.misses === 1 ? "对手再失误一次就输" : v.round === MAX_ROUNDS ? "最后一轮" : v.round === 1 ? "第 1 轮只解码，不截获" : "", [v.round]);
  if (!on || v.phase !== "CLUE") return null;
  return (
    <div className="dc-doors" role="status" style={{ "--ms": DOORS_MS + "ms" } as React.CSSProperties}>
      <div className="l"><Gate t={0} /></div><div className="r"><Gate t={1} /></div>
      <div className="plate"><b>第 <span className="dc-digits">{v.round}</span> 轮</b>
        <p>{([0, 1] as Team[]).map((k) => <span key={k}><Agent i={v.teams[k].encryptor} team={k} /><em>{name(v.teams[k].encryptor)}</em></span>)}</p>
        <small>负责写线索</small>{edge && <strong>{edge}</strong>}
      </div>
    </div>
  );
}

function Menu({ s, v, onNotes, onClose }: { s: DCSnapshot; v: View; onNotes: () => void; onClose: () => void }) {
  const [on, set] = useState(soundOn());
  return (
    <Sheet title="菜单" onClose={onClose}>
      <div className="dc-row even">
        <button type="button" className="dc-second" onClick={onNotes}>情报记录</button>
        <button type="button" className="dc-second" aria-pressed={on} onClick={() => { setSoundOn(!on); set(!on); if (!on) cue("ok"); else toast("音效关了", "info"); }}>{on ? "关掉音效" : "打开音效"}</button>
      </div>
      <div className="dc-roster">
        {([v.myTeam, other(v.myTeam)] as Team[]).map((k) => <ul key={k} className={TC[k]}>{v.teams[k].members.map((i) => <li key={i}><Agent i={i} team={k} /><span>{v.players[i].name}{i === s.mySeat ? "（你）" : ""}</span>{s.players[i]?.connected === false && <small>离线</small>}</li>)}</ul>)}
      </div>
      <h3>怎么玩</h3><RulesText />
    </Sheet>
  );
}
