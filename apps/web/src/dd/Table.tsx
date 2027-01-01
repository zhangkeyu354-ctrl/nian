/** 秒懂的对局：画室场景、灯光、选号、画画、掷骰、翻画猜词、结果和终局 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import type { useDDRoom } from "./dd-net.ts";
import { Pad, Sketch, downloadDrawing, clearDrafts, type PadHandle } from "./pad.tsx";
import { Logo, Cylinder, Die, StopMark, Chip, PenIcon, EraserIcon, UndoIcon, TrashIcon, EyeClosed, Art } from "./art.tsx";
import { RULES, SEAT_COLORS, Sheet, Avatar } from "./kit.tsx";
import { useStaged, type Beat } from "./staged.ts";
import { Fx, calm } from "./fx.ts";
import { sfx, soundOn, setSound } from "./sfx.ts";
import { PhaseTransition, useHapticSetting, useTurnAlert } from "../feel/index.ts";
import { DRAW_LIMIT_MS, MAX_POINTS, MAX_STROKES, PEN_WIDTHS, ERASER_WIDTHS, INK_COLORS, type DDView, type Drawing, type RoundRecord } from "../../../../packages/doodle-dash/src/index.ts";

type Room = ReturnType<typeof useDDRoom>;
type Cue = { text: string; kind?: string; key: number } | null;
const ART = "/assets/doodle-dash/studio/";
const short = (n: string) => n.replace(/^人机/, "");
const drawersOf = (v: DDView) => v.names.map((_, i) => i).filter((i) => i !== v.guesser);

/* ---------------- 场景 ---------------- */
/** 白板：正面放画，flip 时先亮背面再翻过来 */
function Board({ children, className = "", flip, delay = 0, style, ...rest }: { children?: React.ReactNode; flip?: boolean; delay?: number } & React.HTMLAttributes<HTMLElement>) {
  return (
    <figure className={"dd-wb " + (flip ? "flip " : "") + className} style={{ ...style, "--delay": delay + "ms" } as React.CSSProperties} {...rest}>
      <div className="dd-wb-turn">
        <div className="dd-wb-face">
          <div className="dd-wb-in">{children}</div>
        </div>
        {flip && <div className="dd-wb-back" />}
      </div>
    </figure>
  );
}
/** 画室背景：白天和关灯各一张三维渲染图，按气氛交叉淡入；上面再叠聚光和闪光 */
function Room3D({ mood }: { mood: string }) {
  return (
    <div className="dd-room" data-mood={mood} aria-hidden>
      <i className="day" />
      <i className="lamp" />
      <i className="beam" />
      <i className="pulse" />
    </div>
  );
}

/* ---------------- 顶栏 ---------------- */
function banner(v: DDView, beat: Beat): { text: string; kind?: string } {
  const me = v.me,
    g = short(v.names[v.guesser]);
  if (beat) {
    if (beat.kind === "hit") return { text: "猜中了！", kind: "ok" };
    if (beat.kind === "miss") return { text: `「${beat.text}」不对` };
    return { text: beat.kind === "timeout" ? "时间到，所有人停笔" : "掷出停止！所有人停笔", kind: "stop" };
  }
  switch (v.phase) {
    case "PICK":
      return me === v.guesser ? { text: "你来猜，选一个号码" } : { text: g + " 正在选号，准备好笔" };
    case "DRAW":
      if (me === v.guesser) return { text: v.die !== null ? short(v.names[v.die]) + " 正在掷骰…" : "画手们正在画，你先闭眼" };
      if (v.die === me) return { text: "连续掷，掷出停止就叫停", kind: "die" };
      if (v.token === me) return { text: "你第一个画完，拿到金色圆柱", kind: "token" };
      if (v.finished.includes(me)) return { text: "画已交，等骰子停下" };
      if (v.die !== null) return { text: short(v.names[v.die]) + " 在掷骰，抓紧画！", kind: "die" };
      if (v.token !== null) return { text: "下一个画完的人拿骰子", kind: "token" };
      return { text: "开画！越早画完越先被看" };
    case "REVEAL":
      if (v.violation) return { text: "有人举报画里写了字", kind: "warn" };
      if (v.vote) return { text: "画手们正在判定答案" };
      return { text: me === v.guesser ? `第 ${v.groupIndex + 1} 次机会，共 ${v.groups.length} 次` : `${g} 在猜第 ${v.groupIndex + 1} 组，共 ${v.groups.length} 组` };
    case "RESULT":
      return v.scorers.length ? { text: "这轮猜中了", kind: "ok" } : { text: "这轮没猜中" };
    default:
      return { text: "本局结束" };
  }
}
function TopBar({ v, room, onMenu, cue, beat }: { v: DDView; room: Room; onMenu: () => void; cue: Cue; beat: Beat }) {
  const b = (!beat && cue) || banner(v, beat);
  return (
    <header className="dd-top">
      <div className="dd-top-row">
        <span className="dd-round" data-testid="dd-round">
          第 <b>{v.round + 1}</b>/{v.totalRounds} 轮
        </span>
        <div className={"dd-banner" + (b.kind ? " dd-k-" + b.kind : "")} role="status" key={b.text}>
          {b.kind === "stop" && <StopMark size={18} />}
          {b.kind === "token" && <Cylinder size={18} />}
          {b.kind === "die" && <Die face={null} size={17} />}
          <span>{b.text}</span>
        </div>
        <button className="dd-menu" onClick={onMenu} aria-label="菜单">
          <span />
          <span />
          <span />
        </button>
      </div>
      <Crew v={v} room={room} />
    </header>
  );
}
/** 每个人一块小白板：背面朝你。正在画的人，板后的笔会动 */
function Crew({ v, room }: { v: DDView; room: Room }) {
  const players = room.snapshot!.players;
  return (
    <div className="dd-crew" data-testid="dd-players">
      {v.names.map((n, i) => {
        const online = players[i]?.connected || players[i]?.bot;
        const guess = i === v.guesser,
          done = v.finished.includes(i),
          busy = v.phase === "DRAW" && !guess && !done && !v.stopped;
        return (
          <div key={i} data-seat={i} className={"dd-mate" + (i === v.me ? " me" : "") + (guess ? " guesser" : "") + (busy ? " busy" : "") + (online ? "" : " off")} style={{ "--c": SEAT_COLORS[i], "--i": i } as React.CSSProperties}>
            <span className="dd-mate-board">
              <Avatar seat={i} name={n} size={28} />
              {busy && <i className="dd-pen" style={{ "--p": i } as React.CSSProperties} />}
              {v.token === i ? <em><Cylinder size={20} /></em> : v.die === i ? <em><Die face={null} size={20} /></em> : done ? <em className="ok">✓</em> : null}
              {guess && <em className="guess">猜</em>}
            </span>
            <span className="dd-mate-name">{i === v.me ? "我" : short(n)}</span>
            <b className="dd-mate-score" key={v.scores[i]}>
              {v.scores[i]}
            </b>
          </div>
        );
      })}
    </div>
  );
}

/* ---------------- 选号 ---------------- */
const TIPS = ["先画最好认的轮廓，细节后面再补", "画不出名字就画它的用处", "第二个画完的人拿骰子，能逼别人停笔", "箭头和音符可以画，字和数字不行", "一眼能懂比画得像更重要", "拿到圆柱的那幅画最先翻开"];
function PickStage({ v, room }: { v: DDView; room: Room }) {
  const [chosen, setChosen] = useState<number | null>(null);
  if (v.me === v.guesser)
    return (
      <section className="dd-stage dd-pick">
        <div className="dd-pick-head">
          <EyeClosed />
          <h2>闭上眼，选一个号码</h2>
          <p>号码对应的词只有画手能看到</p>
        </div>
        <div className={"dd-numbers" + (chosen ? " chosen" : "")} data-testid="dd-numbers">
          {[1, 2, 3, 4, 5, 6, 7].map((n) => {
            const blocked = v.blocked.includes(n);
            return (
              <button
                key={n}
                className={"dd-num" + (chosen === n ? " on" : "")}
                style={{ "--i": n, "--c": INK_COLORS[[1, 2, 4, 5, 6, 7, 0][n - 1]] } as React.CSSProperties}
                disabled={blocked || room.pending}
                onClick={() => {
                  setChosen(n);
                  sfx("pick");
                  void room.act({ type: "PICK", number: n }).then((ok) => ok || setChosen(null));
                }}
                data-testid={`dd-num-${n}`}
              >
                <span>{n}</span>
                {blocked && <small>难词</small>}
              </button>
            );
          })}
        </div>
      </section>
    );
  return (
    <section className="dd-stage dd-pick wait">
      <div className="dd-deck" aria-hidden>
        <i />
        <i />
        <div className="dd-wordcard">
          <Art name="card-back" className="dd-wordcard-art" fallback={null} />
          <Logo size="sm" />
        </div>
      </div>
      <h2>
        <Avatar seat={v.guesser} name={v.names[v.guesser]} size={34} /> {short(v.names[v.guesser])} 正在选号
      </h2>
      <p>号码一选好就马上开画</p>
      <p className="dd-tip">{TIPS[v.round % TIPS.length]}</p>
    </section>
  );
}

/* ---------------- 画画 ---------------- */
function WordTag({ word, children }: { word: string[] | null; children?: React.ReactNode }) {
  if (!word) return null;
  return (
    <div className={`dd-word${word[0].length >= 8 ? " dd-long-word" : ""}`} data-testid="dd-word">
      <span className="dd-word-label">题目</span>
      <b>{word[0]}</b>
      {word.length > 1 && <small>也可以：{word.slice(1).join("、")}</small>}
      {children}
    </div>
  );
}
/** 剩余时间：一条越烧越短的墨线，最后 15 秒变红，最后 5 秒有滴答声 */
function TimeBar({ v, room }: { v: DDView; room: Room }) {
  const left = () => Math.max(0, Math.ceil((DRAW_LIMIT_MS - (Date.now() + room.offset.current - v.drawStart)) / 1000));
  const [sec, setSec] = useState(left);
  useEffect(() => {
    if (v.stopped) return;
    const t = setInterval(() => setSec(left()), 250);
    return () => clearInterval(t);
  }, [v.drawStart, v.stopped]);
  useEffect(() => {
    if (sec > 0 && sec <= 5 && !v.stopped) sfx("tick");
  }, [sec]);
  return (
    <div className={"dd-time" + (sec <= 15 ? " hot" : "")} role="timer" aria-label={`剩余 ${sec} 秒`}>
      <i style={{ transform: `scaleX(${Math.min(1, sec / (DRAW_LIMIT_MS / 1000))})` }} />
      <span>{sec} 秒</span>
    </div>
  );
}
function Status({ v }: { v: DDView }) {
  const drawers = drawersOf(v);
  const who = (p: number | null) => (p === null ? "还没人拿" : p === v.me ? "我" : short(v.names[p]));
  return (
    <div className="dd-status" data-testid="dd-status">
      {v.names.length >= 4 && (
        <div className={"dd-slot" + (v.token !== null ? " taken" : "")} key={"t" + v.token}>
          <Cylinder size={28} dim={v.token === null} />
          <span>{who(v.token)}</span>
        </div>
      )}
      <div className={"dd-slot" + (v.die !== null ? " taken" : "")} key={"d" + v.die}>
        <Die face={null} size={26} />
        <span>{who(v.die)}</span>
      </div>
      <small>
        {v.finished.length}/{drawers.length} 画完
      </small>
    </div>
  );
}
/** 大骰子：每掷一次按结果播一段三维翻滚，最后停在掷出的那一面 */
function BigDie({ v }: { v: DDView }) {
  const last = v.rolls.at(-1);
  return (
    <span className={"dd-bigdie" + (last ? " roll" : "") + (last?.face === 0 ? " stop" : "")} key={last?.at ?? 0} role="img" aria-label={last?.face === 0 ? "骰子：停止" : "骰子：空白"}>
      <b />
      <i />
    </span>
  );
}
function RollDots({ v }: { v: DDView }) {
  return (
    <span className="dd-dots" aria-hidden>
      {v.rolls.slice(-6).map((r) => (
        <i key={r.at} className={r.face === 0 ? "stop" : ""} />
      ))}
    </span>
  );
}
/** 持骰的人：整块都是按钮，可以连着点 */
function RollPad({ v, room }: { v: DDView; room: Room }) {
  const [hits, setHits] = useState(0);
  const roll = () => {
    setHits((x) => x + 1);
    sfx("roll");
    room.fire({ type: "ROLL" });
  };
  const live = useRef(roll);
  live.current = roll;
  useEffect(() => {
    if (v.stopped) return;
    const key = (e: KeyboardEvent) => {
      if ((e.code === "Space" || e.code === "Enter") && !e.repeat && !(e.target instanceof HTMLButtonElement)) e.preventDefault(), live.current();
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [v.stopped]);
  return (
    <button className="dd-roll-btn" disabled={v.stopped} onClick={roll} data-testid="dd-roll">
      <span key={hits} className={hits ? "dd-toss" : ""}>
        <BigDie v={v} />
      </span>
      <b>{v.stopped ? "停！" : "掷骰！"}</b>
      <RollDots v={v} />
    </button>
  );
}
/** 别人在掷：看着同一颗骰子翻 */
function DieWatch({ v }: { v: DDView }) {
  return (
    <div className="dd-watch">
      <BigDie v={v} />
      <span className="dd-watch-who">
        <Avatar seat={v.die!} name={v.names[v.die!]} size={22} /> {v.die === v.me ? "你" : short(v.names[v.die!])} 在掷
      </span>
      <RollDots v={v} />
    </div>
  );
}

function DrawStage({ v, room }: { v: DDView; room: Room }) {
  const pad = useRef<PadHandle>(null);
  const [tool, setTool] = useState({ eraser: false, width: PEN_WIDTHS[1] as number, color: 0 });
  const [hist, setHist] = useState({ canUndo: false, canRedo: false });
  const [confirmClear, setConfirmClear] = useState(false);
  const [drawLimit, setDrawLimit] = useState<"strokes" | "points" | null>(null);
  const finished = v.finished.includes(v.me);
  const locked = finished || v.stopped;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSaved = useRef(-1);
  const flush = () => {
    const d = pad.current?.current();
    if (!d || d.rev === lastSaved.current || locked) return;
    lastSaved.current = d.rev;
    void room.saveDrawing(d);
  };
  const schedule = (soon = false) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, soon ? 120 : 700);
  };
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  // 草稿键带上本轮开画时间：同一房间「再来一局」后轮次从 1 重新开始，旧局的草稿不会再被读回来（反馈 #61）
  const key = `dd:draft:${room.snapshot!.code}:${v.round}:${v.restarts}.${v.swapped}:${v.drawStart}`;
  useEffect(() => clearDrafts(`dd:draft:${room.snapshot!.code}:`, key), [key]);
  const pen = (width: number) => setTool((t) => ({ ...t, eraser: false, width }));
  const erase = () => setTool((t) => ({ ...t, eraser: true, width: ERASER_WIDTHS[1] }));
  const ink = (color: number) => setTool((t) => ({ eraser: false, color, width: t.eraser ? PEN_WIDTHS[1] : t.width }));
  useEffect(() => {
    if (locked) return;
    const down = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (e.ctrlKey || e.metaKey) {
        if (k === "z") e.shiftKey ? pad.current?.redo() : pad.current?.undo();
        else if (k === "y") pad.current?.redo();
        else return;
        e.preventDefault();
      } else if (k === "e") erase();
      else if (k >= "1" && k <= "3") pen(PEN_WIDTHS[+k - 1]);
    };
    addEventListener("keydown", down);
    return () => removeEventListener("keydown", down);
  }, [locked]);
  return (
    <section className={"dd-stage dd-draw" + (locked ? " locked" : "")}>
      <div className="dd-draw-head">
        <WordTag word={v.word}>
          {!locked && !v.finished.length && (v.swaps[v.me] ?? 0) > 0 && (
            <button className="dd-swap" disabled={room.pending} onClick={() => void room.act({ type: "SWAP" })} data-testid="dd-swap">
              玩过了，换一张 ×{v.swaps[v.me]}
            </button>
          )}
        </WordTag>
        <TimeBar v={v} room={room} />
      </div>
      <div className="dd-fit">
        <Board className={"dd-board" + (locked ? " done" : "") + (v.stopped ? " stopped" : "")}>
          <Pad
            ref={pad}
            initial={v.mine}
            draftKey={key}
            locked={locked}
            tool={tool}
            onChange={(d, h) => {
              setHist(h);
              if (d.strokes.length < MAX_STROKES && d.strokes.reduce((sum, stroke) => sum + stroke.p.length / 2, 0) < MAX_POINTS) setDrawLimit(null);
              schedule();
            }}
            onStroke={() => schedule(true)}
            onLimit={setDrawLimit}
          />
        </Board>
        {finished && !v.stopped && <span className="dd-handed">已交</span>}
      </div>
      <div className="dd-dock">
        {v.die === v.me ? (
          <RollPad v={v} room={room} />
        ) : locked ? (
          v.die !== null ? <DieWatch v={v} /> : <p className="dd-hint">你的画最先翻开。下一个画完的人会拿到骰子</p>
        ) : (
          <>
            <div className="dd-pens" role="toolbar" aria-label="颜色和橡皮">
              {INK_COLORS.map((c, i) => (
                <button key={c} className={"dd-penbtn" + (!tool.eraser && tool.color === i ? " on" : "")} style={{ "--p": i } as React.CSSProperties} aria-label={"颜色 " + (i + 1)} aria-pressed={!tool.eraser && tool.color === i} onClick={() => ink(i)}>
                  <i className="dd-pen" />
                </button>
              ))}
              <button className={"dd-penbtn eraser" + (tool.eraser ? " on" : "")} onClick={erase} aria-label="橡皮" aria-pressed={tool.eraser}>
                <i />
              </button>
            </div>
            <div className="dd-actions">
              <div className="dd-tools" role="toolbar" aria-label="粗细和撤销">
                {PEN_WIDTHS.map((w) => (
                  <button key={w} className={"dd-tool" + (!tool.eraser && tool.width === w ? " on" : "")} onClick={() => pen(w)} aria-label={"画笔 " + w} aria-pressed={!tool.eraser && tool.width === w}>
                    <PenIcon w={w} />
                  </button>
                ))}
                <button className="dd-tool gap" disabled={!hist.canUndo} onClick={() => pad.current?.undo()} aria-label="撤销">
                  <UndoIcon />
                </button>
                <button className="dd-tool" disabled={!hist.canRedo} onClick={() => pad.current?.redo()} aria-label="重做">
                  <UndoIcon redo />
                </button>
                <button className={"dd-tool" + (confirmClear ? " warn" : "")} onClick={() => (confirmClear ? (pad.current?.clear(), setConfirmClear(false)) : (setConfirmClear(true), setTimeout(() => setConfirmClear(false), 2500)))} aria-label="清空">
                  {confirmClear ? <b>清空?</b> : <TrashIcon />}
                </button>
              </div>
              <button
                className="dd-done"
                disabled={room.pending}
                onClick={() => {
                  sfx("go");
                  void room.act({ type: "FINISH", drawing: pad.current?.current() });
                }}
                data-testid="dd-finish"
              >
                画好了！
              </button>
            </div>
            {drawLimit && (
              <p className="dd-limit" role="alert">
                画布已达{drawLimit === "strokes" ? "笔画" : "采样点"}上限；可撤销或清空后继续画
              </p>
            )}
          </>
        )}
        <Status v={v} />
      </div>
    </section>
  );
}

/** 猜词者等画：画手们的板子背对着你，看得到谁还在画、谁交了 */
function WaitStage({ v, room }: { v: DDView; room: Room }) {
  const drawers = drawersOf(v);
  return (
    <section className="dd-stage dd-wait">
      <TimeBar v={v} room={room} />
      <div className={"dd-easels n" + drawers.length}>
        {drawers.map((d, k) => {
          const done = v.finished.includes(d);
          return (
            <div key={d} className={"dd-easel" + (done || v.stopped ? " done" : "")} style={{ "--i": k } as React.CSSProperties}>
              <div className="dd-easel-board">
                <Avatar seat={d} name={v.names[d]} size={44} />
                {!done && !v.stopped && <i className="dd-pen" style={{ "--p": (d * 3 + 1) % 8 } as React.CSSProperties} />}
                {v.token === d && <em><Cylinder size={46} /></em>}
                {v.die === d && <em><Die face={null} size={44} /></em>}
              </div>
              <span>
                {short(v.names[d])}
                <small>{done ? (v.token === d ? "第一个画完" : v.die === d ? "拿到骰子" : "画好了") : v.stopped ? "被叫停" : "正在画…"}</small>
              </span>
            </div>
          );
        })}
      </div>
      {v.die !== null ? <DieWatch v={v} /> : <p className="dd-hint">骰子掷出停止，就轮到你看画猜词</p>}
    </section>
  );
}

/* ---------------- 翻画猜词 ---------------- */
/** 猜完当场画在板上：错了打叉，对了画圈 */
function Mark({ beat }: { beat: NonNullable<Beat> }) {
  const hit = beat.kind === "hit";
  return (
    <div className={"dd-mark " + beat.kind} aria-live="assertive">
      <svg viewBox="0 0 100 100" aria-hidden>
        {hit ? <path pathLength={1} d="M71 13 C 42 0, 8 17, 7 50 C 6 82, 34 96, 58 93 C 86 89, 99 62, 91 38 C 85 20, 68 9, 47 12" /> : <><path pathLength={1} d="M14 17 C 38 40, 60 62, 87 86" /><path pathLength={1} className="b" d="M86 14 C 62 38, 38 64, 13 87" /></>}
      </svg>
      <p>
        <small>「{beat.text}」</small>
        <b>{hit ? "猜中了！" : "不是！"}</b>
      </p>
    </div>
  );
}
function RevealStage({ v, room, big, setBig, beat }: { v: DDView; room: Room; big: number | null; setBig: (n: number | null) => void; beat: Beat }) {
  const guesser = v.me === v.guesser;
  const [text, setText] = useState("");
  const [report, setReport] = useState<number | null>(null);
  const group = v.groups[v.groupIndex] ?? [];
  const kind = (g: number[]) => (g.length === 1 && g[0] === v.token ? "token" : g.length === 1 && g[0] === v.die ? "die" : "rest");
  useEffect(() => setText(""), [v.groupIndex]);
  return (
    <section className="dd-stage dd-reveal">
      <div className="dd-reveal-head">
        {!guesser && <WordTag word={v.word} />}
        <div className="dd-groups">
          {v.groups.map((g, gi) => {
            const miss = v.guesses.find((x) => x.group === gi && !x.correct);
            return (
              <div key={gi} className={"dd-gtab" + (gi === v.groupIndex ? " on" : "") + (miss ? " miss" : "")}>
                {kind(g) === "token" ? <Cylinder size={22} /> : kind(g) === "die" ? <Die face={null} size={20} /> : <span className="many">其余 {g.length} 幅</span>}
                {miss && <s>{miss.text}</s>}
              </div>
            );
          })}
        </div>
      </div>
      <div className="dd-fit">
        <div className={"dd-gallery n" + Math.min(group.length, 6)}>
          {group.map((p, k) => (
            <Board key={p + ":" + v.groupIndex} flip delay={k * 140} className={"dd-shown" + (beat ? " " + beat.kind : "")} onClick={() => setBig(p)}>
              <Sketch drawing={v.revealed[p]} label={v.names[p] + " 的画"} replay={620 + k * 140} />
              {!v.revealed[p]?.strokes.length && <span className="dd-blank">还没来得及画</span>}
              <figcaption>
                <Avatar seat={p} name={v.names[p]} size={20} /> {short(v.names[p])}
              </figcaption>
              {!v.violation && !v.vote && !beat && p !== v.me && (
                <button
                  className="dd-flag"
                  onClick={(e) => {
                    e.stopPropagation();
                    setReport(p);
                  }}
                >
                  画了字？
                </button>
              )}
            </Board>
          ))}
        </div>
        {beat && <Mark beat={beat} key={beat.key} />}
        {v.groupIndex > 0 && (
          <div className="dd-earlier" aria-label="之前翻开的画">
            {v.groups.slice(0, v.groupIndex).flat().map((p) => (
              <button key={p} className="dd-mini" onClick={() => setBig(p)} aria-label={"看 " + v.names[p] + " 的画"}>
                <Sketch drawing={v.revealed[p]} />
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="dd-dock">
        {v.violation ? (
          <ViolationPanel v={v} room={room} />
        ) : v.vote ? (
          <VotePanel v={v} room={room} />
        ) : guesser ? (
          <form
            className="dd-guess"
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim() && !beat) void room.act({ type: "GUESS", text });
            }}
          >
            <input value={text} maxLength={24} onChange={(e) => setText(e.target.value)} placeholder="你觉得画的是…" enterKeyHint="send" autoComplete="off" data-testid="dd-guess-input" />
            <button className="dd-btn main" disabled={!text.trim() || room.pending || !!beat} data-testid="dd-guess">
              就是它
            </button>
          </form>
        ) : (
          <p className="dd-hint">{group.includes(v.me) ? "正在看你的画，别出声提示" : "不能出声提示哦"}</p>
        )}
      </div>
      {report !== null && (
        <Sheet title="举报违规" onClose={() => setReport(null)}>
          <p className="dd-p">{v.names[report]} 的画里写了字母、数字或文字？其他人过半同意后，这一轮换一张新词卡重来，猜词者和分数都不变。</p>
          <div className="dd-twin">
            <button className="dd-btn ghost" onClick={() => setReport(null)}>
              算了
            </button>
            <button
              className="dd-btn warn"
              onClick={() => {
                void room.act({ type: "REPORT", artist: report });
                setReport(null);
              }}
            >
              发起举报
            </button>
          </div>
        </Sheet>
      )}
      {big !== null && v.revealed[big] && <Zoom v={v} seat={big} drawing={v.revealed[big]} onClose={() => setBig(null)} />}
    </section>
  );
}
function Zoom({ v, seat, drawing, onClose, save }: { v: DDView; seat: number; drawing: Drawing; onClose: () => void; save?: string }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [onClose]);
  return (
    <div className="dd-zoom" onClick={onClose} role="dialog" aria-label={v.names[seat] + " 的画"}>
      <Board onClick={(e) => e.stopPropagation()}>
        <Sketch drawing={drawing} replay={120} />
      </Board>
      <div className="dd-zoom-bar" onClick={(e) => e.stopPropagation()}>
        <Avatar seat={seat} name={v.names[seat]} size={26} /> <span>{short(v.names[seat])}</span>
        {save && (
          <button className="dd-btn sm" onClick={() => downloadDrawing(drawing, save)}>
            保存图片
          </button>
        )}
        <button className="dd-btn sm" onClick={onClose}>
          关闭
        </button>
      </div>
    </div>
  );
}
function Votes({ total, voted }: { total: number; voted: number }) {
  return (
    <span className="dd-votes" aria-hidden>
      {Array.from({ length: total }, (_, i) => (
        <i key={i} className={i < voted ? "on" : ""} />
      ))}
    </span>
  );
}
function VotePanel({ v, room }: { v: DDView; room: Room }) {
  const vote = v.vote!;
  const drawer = v.me !== v.guesser;
  const total = v.names.length - 1;
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, Math.ceil((vote.deadline - now - room.offset.current) / 1000));
  return (
    <div className="dd-vote" data-testid="dd-vote">
      <p>
        {short(v.names[v.guesser])} 答：<b className="dd-ans">「{vote.text}」</b>
      </p>
      {drawer ? (
        vote.mine === null ? (
          <div className="dd-twin">
            <button className="dd-btn" onClick={() => room.act({ type: "JUDGE", accept: false })} data-testid="dd-judge-no">
              不算
            </button>
            <button className="dd-btn yes" onClick={() => room.act({ type: "JUDGE", accept: true })} data-testid="dd-judge-yes">
              意思对，算对
            </button>
          </div>
        ) : (
          <p className="dd-small">你投了「{vote.mine ? "算对" : "不算"}」，等其他画手…</p>
        )
      ) : (
        <p className="dd-small">和卡上写法不完全一样，画手们正在投票…</p>
      )}
      <span className="dd-vote-meta">
        <Votes total={total} voted={vote.voted.length} /> 过半同意就算对 · {left} 秒
      </span>
    </div>
  );
}
function ViolationPanel({ v, room }: { v: DDView; room: Room }) {
  const x = v.violation!;
  const canVote = v.me !== x.artist && x.mine === null;
  return (
    <div className="dd-vote warn" data-testid="dd-violation">
      <p>
        {short(v.names[x.by])} 举报：<b>{short(v.names[x.artist])}</b> 的画里有字或数字
      </p>
      {canVote ? (
        <div className="dd-twin">
          <button className="dd-btn" onClick={() => room.act({ type: "REPORT_VOTE", accept: false })}>
            没有
          </button>
          <button className="dd-btn warn" onClick={() => room.act({ type: "REPORT_VOTE", accept: true })}>
            有，重来
          </button>
        </div>
      ) : (
        <p className="dd-small">等其他人确认，过半同意就换卡重来这一轮</p>
      )}
      <span className="dd-vote-meta">
        <Votes total={v.names.length - 1} voted={x.voted.length} />
      </span>
    </div>
  );
}

/* ---------------- 本轮结果 ---------------- */
function ResultStage({ v, room, setBig, big }: { v: DDView; room: Room; big: number | null; setBig: (n: number | null) => void }) {
  const hit = v.guesses.find((g) => g.correct);
  const ready = v.ready.includes(v.me);
  const humans = room.snapshot!.players.filter((p) => !p.bot).length;
  const readyHumans = v.ready.filter((i) => !room.snapshot!.players[i]?.bot).length;
  const last = v.round + 1 >= v.totalRounds;
  const drawn = v.groups.flatMap((g, gi) => g.map((p) => ({ p, gi })));
  return (
    <section className="dd-stage dd-result">
      <div className="dd-scroll">
        <div className={"dd-verdict" + (hit ? " hit" : " miss")} data-testid="dd-verdict">
          <span className="dd-verdict-tag">{hit ? `第 ${hit.group + 1} 组猜中` : `${v.guesses.length} 次都没猜中`}</span>
          <b className={`dd-answer${(v.word?.[0].length ?? 0) >= 8 ? " dd-long-answer" : ""}`}>{v.word?.[0]}</b>
          <span className="dd-scorers">
            {v.scorers.length ? (
              v.scorers.map((s, i) => (
                <span key={s} className="dd-plus" style={{ "--i": i } as React.CSSProperties}>
                  <Avatar seat={s} name={v.names[s]} size={24} />
                  {s === v.me ? "我" : short(v.names[s])} <b>+1</b>
                </span>
              ))
            ) : (
              <span className="dd-small">这一轮谁都不得分</span>
            )}
          </span>
          {v.guesses.length > 0 && (
            <ol className="dd-tries">
              {v.guesses.map((g, i) => (
                <li key={i} className={g.correct ? "ok" : "no"}>
                  {g.text}
                  {g.correct ? (g.by === "vote" ? " ✓ 投票算对" : " ✓") : g.by === "timeout" ? "（超时）" : ""}
                </li>
              ))}
            </ol>
          )}
        </div>
        <div className={"dd-all n" + drawn.length}>
          {drawn.map(({ p, gi }, k) => (
            <div key={p} className={"dd-hung" + (v.scorers.includes(p) ? " won" : "")} style={{ "--i": k } as React.CSSProperties}>
              <Board onClick={() => setBig(p)}>
                <Sketch drawing={v.revealed[p]} />
                {!v.revealed[p]?.strokes.length && <span className="dd-blank">空白</span>}
              </Board>
              <span className="dd-hung-name">
                {v.token === p ? <Cylinder size={18} /> : v.die === p ? <Die face={null} size={17} /> : <i>{gi + 1}</i>}
                {short(v.names[p])}
              </span>
            </div>
          ))}
        </div>
      </div>
      <button className={"dd-btn dd-next " + (ready ? "" : "main")} disabled={ready || room.pending} onClick={() => room.act({ type: "NEXT" })} data-testid="dd-next">
        {ready ? `等其他人（${readyHumans}/${humans}）` : last ? "看总成绩" : "下一轮"}
      </button>
      {big !== null && v.revealed[big] && <Zoom v={v} seat={big} drawing={v.revealed[big]} onClose={() => setBig(null)} save={`秒懂-${v.word?.[0]}-${v.names[big]}`} />}
    </section>
  );
}

/* ---------------- 终局 ---------------- */
function FinalStage({ v, room, fx }: { v: DDView; room: Room; fx: React.RefObject<Fx | null> }) {
  const top = Math.max(...v.scores);
  const order = v.names.map((_, i) => i).sort((a, b) => v.scores[b] - v.scores[a] || a - b);
  const winners = order.filter((i) => v.scores[i] === top);
  const host = room.snapshot!.hostId === room.snapshot!.mySeat;
  const [zoom, setZoom] = useState<{ r: RoundRecord; p: number } | null>(null);
  const cup = useRef<HTMLDivElement>(null);
  useEffect(() => {
    sfx("win");
    const pop = (n: number) => {
      const c = fx.current?.at(cup.current, 0.5, 0.2);
      if (c) fx.current!.burst("paper", c.x, c.y, { count: n, colors: PARTY, speed: 620, spread: 2.2, size: 10, life: 2600 });
    };
    const t = [450, 1300, 2300].map((ms, i) => setTimeout(() => pop([70, 45, 45][i]), ms));
    return () => t.forEach(clearTimeout);
  }, []);
  return (
    <section className="dd-stage dd-final">
      <div className="dd-scroll">
        <div className="dd-podium" data-testid="dd-final">
          <div className="dd-cup" ref={cup}>
            <i />
            <img src={ART + "trophy.webp"} alt="" />
          </div>
          <h2>
            {winners.length > 1 ? "并列冠军" : "冠军"}
            <span>{winners.map((i) => short(v.names[i])).join("、")}</span>
          </h2>
          <ol>
            {order.map((i, k) => (
              <li key={i} className={v.scores[i] === top ? "win" : ""} style={{ "--i": k, "--c": SEAT_COLORS[i], "--w": top ? v.scores[i] / top : 0 } as React.CSSProperties}>
                <span className="rk">{v.scores.filter((s) => s > v.scores[i]).length + 1}</span>
                <Avatar seat={i} name={v.names[i]} size={32} />
                <span className="nm">{short(v.names[i])}</span>
                <Chip size={20} />
                <b>{v.scores[i]}</b>
              </li>
            ))}
          </ol>
        </div>
        <div className="dd-review">
          <h3 className="dd-h3">本局画廊</h3>
          {v.history.map((r) => (
            <div key={r.no} className="dd-review-row">
              <div className="dd-review-head">
                <span>第 {r.no} 轮</span>
                <b>{r.word[0]}</b>
                <small>
                  {short(v.names[r.guesser])} 猜 · {r.scorers.length ? `第 ${r.guesses.findIndex((g) => g.correct) + 1} 次猜中` : "没猜中"}
                </small>
              </div>
              <div className="dd-review-strip">
                {r.groups.flat().map((p) => (
                  <button key={p} className={"dd-mini" + (r.scorers.includes(p) ? " won" : "")} onClick={() => setZoom({ r, p })}>
                    <Sketch drawing={r.drawings[p]} />
                    <span>{short(v.names[p])}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="dd-final-actions">
        {host ? (
          <button className="dd-btn main" disabled={room.pending} onClick={() => room.act({ type: "REMATCH" })} data-testid="dd-rematch">
            再来一局
          </button>
        ) : (
          <p className="dd-small">等房主开始下一局</p>
        )}
        <a className="dd-btn" href="/">
          回到大厅
        </a>
      </div>
      {zoom && <Zoom v={v} seat={zoom.p} drawing={zoom.r.drawings[zoom.p]} onClose={() => setZoom(null)} save={`秒懂-${zoom.r.word[0]}-${v.names[zoom.p]}`} />}
    </section>
  );
}

/* ---------------- 演出 ---------------- */
const PARTY = ["#e0453a", "#ffd23f", "#2f7fd8", "#3ba55c", "#fffdf6", "#8a55c9"] as const;
/** 换轮：板擦扫过整块白板，露出下一轮 */
function RoundWipe({ v }: { v: DDView }) {
  const key = `${v.round}:${v.restarts}.${v.swapped}`;
  const [show, setShow] = useState<string | null>(null);
  const picking = v.phase === "PICK";
  useEffect(() => {
    if (!picking || calm()) return setShow(null);
    setShow(key);
    sfx("wipe");
    const t = setTimeout(() => setShow(null), 1500);
    return () => clearTimeout(t);
  }, [key, picking]);
  if (show === null) return null;
  return (
    <div className="dd-wipe" key={show} aria-hidden>
      <div className="dd-wipe-board">
        <b>第 {v.round + 1} 轮</b>
        <span>{v.me === v.guesser ? "你来猜" : short(v.names[v.guesser]) + " 来猜"}</span>
      </div>
      <img src={ART + "eraser.webp"} alt="" />
    </div>
  );
}
/** 状态变化时的声音、提示和特效 */
function useShow(v: DDView, beat: Beat, fx: React.RefObject<Fx | null>, root: React.RefObject<HTMLDivElement | null>) {
  const prev = useRef<DDView | null>(null);
  const [cue, setCue] = useState<Cue>(null);
  const [go, setGo] = useState(0);
  const $ = (s: string) => root.current?.querySelector(s) ?? null;
  const say = (text: string, kind?: string) => setCue({ text, key: Date.now(), kind });
  useEffect(() => {
    const p = prev.current;
    prev.current = v;
    if (!p) return;
    if (p.round === v.round && p.swapped !== v.swapped) {
      const who = v.swapper === v.me ? "你" : short(v.names[v.swapper ?? 0]);
      return say(`${who}玩过这张，换卡重新选号`);
    }
    if (p.round !== v.round || p.restarts !== v.restarts) {
      if (p.restarts !== v.restarts) say("确认违规，换一张卡重来", "warn");
      return;
    }
    if (p.phase === "PICK" && v.phase === "DRAW") {
      sfx("go");
      setGo(Date.now());
    }
    if (v.phase === "DRAW") {
      if (p.token === null && v.token !== null) {
        sfx("token");
        const c = fx.current?.at($(`.dd-mate[data-seat="${v.token}"]`), 0.5, 0.35);
        if (c) fx.current!.ring(c.x, c.y, 60, "#ffd23f"), fx.current!.burst("star", c.x, c.y, { count: 14, colors: ["#ffd23f", "#fff4c7"], speed: 230, size: 7, life: 700 });
        if (v.token !== v.me) say(short(v.names[v.token]) + " 拿走了金色圆柱", "token");
      }
      if (p.die === null && v.die !== null) {
        sfx("die");
        say(v.die === v.me ? "你拿到骰子，快掷！" : short(v.names[v.die]) + " 拿到骰子，开始掷！", "die");
      }
      if (!v.stopped && v.die !== v.me && (v.rolls.at(-1)?.at ?? 0) !== (p.rolls.at(-1)?.at ?? 0)) sfx("blank", { vibrate: false });
    }
    if (v.phase === "REVEAL" && (p.phase !== "REVEAL" || p.groupIndex !== v.groupIndex)) {
      sfx("flip");
      const t = setTimeout(() => {
        for (const el of root.current?.querySelectorAll(".dd-shown") ?? []) {
          const c = fx.current?.at(el, 0.5, 0.96);
          if (c) fx.current!.burst("dust", c.x, c.y, { count: 9, colors: ["#fff4d8"], speed: 130, spread: 2.6, size: 13, life: 620, width: c.w * 0.8 });
        }
      }, 480);
      return () => clearTimeout(t);
    }
  }, [v]);
  useEffect(() => {
    if (!beat) return;
    const T: ReturnType<typeof setTimeout>[] = [];
    const at = (ms: number, fn: () => void) => T.push(setTimeout(fn, calm() ? 0 : ms));
    const f = fx.current;
    if (beat.kind === "stop" || beat.kind === "timeout")
      at(beat.kind === "stop" ? 520 : 0, () => {
        sfx("slam");
        const c = f?.at($(".dd-bigdie") ?? $(".dd-main"));
        if (!f || !c) return;
        f.ring(c.x, c.y, 260, "#e5443a", 700);
        f.burst("ink", c.x, c.y, { count: 34, colors: ["#e5443a", "#c4322a", "#1d1b1a"], speed: 620, size: 13, life: 900 });
      });
    if (beat.kind === "miss") {
      sfx("sketch");
      at(430, () => sfx("wrong"));
    }
    if (beat.kind === "hit") {
      sfx("sketch");
      at(480, () => {
        sfx("right");
        const c = f?.at($(".dd-gallery"));
        if (!f || !c) return;
        f.ring(c.x, c.y, Math.min(c.w, c.h) * 0.62, "#ffd23f", 800);
        f.burst("paper", c.x, c.y, { count: 90, colors: PARTY, speed: 760, size: 10, life: 2100 });
        const win = [v.guesser, ...(v.groups[v.groupIndex] ?? [])];
        win.forEach((s, i) => f.chip($(".dd-gallery"), $(`.dd-mate[data-seat="${s}"]`), 180 + i * 90, i === 0 && win.includes(v.me) ? () => sfx("point") : undefined));
      });
    }
    return () => T.forEach(clearTimeout);
  }, [beat?.key]);
  useEffect(() => {
    if (!cue) return;
    const t = setTimeout(() => setCue(null), 2200);
    return () => clearTimeout(t);
  }, [cue]);
  useEffect(() => {
    if (!go) return;
    const t = setTimeout(() => setGo(0), 900);
    return () => clearTimeout(t);
  }, [go]);
  return { cue, go };
}
/** 手机键盘弹出时把牌桌缩到键盘上面，打字时一直看得到画 */
function useKeyboard() {
  const [kb, setKb] = useState(0);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const fit = () => {
      const typing = document.activeElement instanceof HTMLInputElement;
      const h = typing && vv.scale < 1.05 ? Math.round(innerHeight - vv.height) : 0;
      setKb(h > 120 ? h : 0);
      if (h > 120) requestAnimationFrame(() => window.scrollTo(0, 0));
    };
    vv.addEventListener("resize", fit);
    return () => vv.removeEventListener("resize", fit);
  }, []);
  return kb;
}

/** 一直挂着，只切换显示：里面的「暂离、解散」按钮由外层放进来 */
function Menu({ room, open, onClose }: { room: Room; open: boolean; onClose: () => void }) {
  const [sound, setS] = useState(soundOn());
  const [hapticOn, setHapticOn] = useHapticSetting();
  const [rules, setRules] = useState(false);
  const close = () => {
    setRules(false);
    onClose();
  };
  return (
    <div hidden={!open}>
      <Sheet title={rules ? "规则说明" : "菜单"} onClose={close}>
        {rules && RULES}
        <div className="dd-menu-list" hidden={rules}>
          <button className="dd-btn" onClick={() => setRules(true)}>
            规则说明
          </button>
          <div className="dd-twin">
            <button
              className="dd-btn"
              onClick={() => {
                setSound(!sound);
                setS(!sound);
              }}
            >
              音效：{sound ? "开" : "关"}
            </button>
            <button className="dd-btn" onClick={() => setHapticOn(!hapticOn)}>
              震动：{hapticOn ? "开" : "关"}
            </button>
          </div>
          <div className="dd-room-tools" />
          <a className="dd-btn" href="/">
            回到游戏大厅
          </a>
          <p className="dd-small">房间号 {room.snapshot?.code}</p>
        </div>
      </Sheet>
    </div>
  );
}

const LATE_VOTE = "没有需要判定的答案";

export function Game({ room, v: raw }: { room: Room; v: DDView }) {
  const { view: v, beat } = useStaged(raw);
  const [menu, setMenu] = useState(false);
  const [big, setBig] = useState<number | null>(null);
  const root = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    fx = useRef<Fx | null>(null);
  useEffect(() => {
    fx.current = new Fx(canvas.current!);
    // 马上要用的图先取回来，免得翻板、掷骰时闪白
    for (const n of ["board", "back", "roll-blank", "roll-stop", "eraser"]) new Image().src = ART + n + ".webp";
    return () => fx.current?.stop();
  }, []);
  const { cue, go } = useShow(v, beat, fx, root);
  const kb = useKeyboard();
  useEffect(() => {
    if (!room.error) return;
    // 自己点的同时别人已经判完了：不算出错，不提示
    if (room.error === LATE_VOTE) return room.setError("");
    const t = setTimeout(() => room.setError(""), 3500);
    return () => clearTimeout(t);
  }, [room.error]);
  useEffect(() => setBig(null), [v.phase, v.groupIndex, v.round, beat]);
  useTurnAlert((v.phase === "PICK" && v.me === v.guesser) || (v.phase === "DRAW" && v.me !== v.guesser) || (v.phase === "REVEAL" && v.me === v.guesser));
  const mood = beat ? beat.kind : v.phase === "REVEAL" ? "lamp" : v.phase === "DRAW" && v.die !== null ? "tense" : "day";
  const stage = useMemo(() => {
    const turn = v.round + ":" + v.restarts + "." + v.swapped;
    switch (v.phase) {
      case "PICK":
        return <PickStage key={"p" + turn} v={v} room={room} />;
      case "DRAW":
        return v.me === v.guesser ? <WaitStage v={v} room={room} /> : <DrawStage key={"d" + turn} v={v} room={room} />;
      case "REVEAL":
        return <RevealStage v={v} room={room} big={big} setBig={setBig} beat={beat} />;
      case "RESULT":
        return <ResultStage v={v} room={room} big={big} setBig={setBig} />;
      case "FINISHED":
        return <FinalStage v={v} room={room} fx={fx} />;
    }
  }, [v, room, big, beat]);
  return (
    <div ref={root} className={"dd-game phase-" + v.phase.toLowerCase() + (kb ? " typing" : "") + (beat ? " beat-" + beat.kind : "")} style={{ "--kb": kb + "px" } as React.CSSProperties}>
      <Room3D mood={mood} />
      <TopBar v={v} room={room} onMenu={() => setMenu(true)} cue={cue} beat={beat} />
      <main className="dd-main">
        <PhaseTransition phaseKey={`${v.round}-${v.phase}`} className="dd-stage-wrap">
          {stage}
        </PhaseTransition>
      </main>
      <canvas ref={canvas} className="dd-fx" aria-hidden />
      {(beat?.kind === "stop" || beat?.kind === "timeout") && (
        <div className={"dd-slam " + beat.kind} aria-hidden>
          <StopMark size={120} />
          <b>{beat.kind === "timeout" ? "时间到！" : "停！"}</b>
        </div>
      )}
      {go > 0 && (
        <div className="dd-slam go" key={go} aria-hidden>
          <b>{v.me === v.guesser ? "闭眼！" : "开画！"}</b>
        </div>
      )}
      <RoundWipe v={v} />
      {!room.online && <div className="dd-offline">连接断开，正在重连…</div>}
      {room.error && room.error !== LATE_VOTE && (
        <div className="dd-errbar" onClick={() => room.setError("")}>
          {room.error}
        </div>
      )}
      <Menu room={room} open={menu} onClose={() => setMenu(false)} />
    </div>
  );
}
