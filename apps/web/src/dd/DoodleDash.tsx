import { tokenRoomView } from "../TokenRoomLifecycle.tsx";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { KickButton } from "../KickButton.tsx";
import "./doodle-dash.css";
import { useDDRoom } from "./dd-net.ts";
import { useSeenSync } from "../seen.ts";
import { Pad, Sketch, downloadDrawing, clearDrafts, type PadHandle } from "./pad.tsx";
import { Logo, Cylinder, Die, StopMark, Chip, PenIcon, EraserIcon, UndoIcon, TrashIcon, EyeClosed, Art } from "./art.tsx";
import { sfx, soundOn, setSound } from "./sfx.ts";
import { PhaseTransition, toast, useHapticSetting, useRoomErrorToast, useTurnAlert } from "../feel/index.ts";
import { DD_EMOTES } from "../../../../packages/shared/src/dd-protocol.ts";
import { roundsFor, DRAW_LIMIT_MS, MAX_POINTS, MAX_STROKES, PEN_WIDTHS, ERASER_WIDTHS, INK_COLORS, type DDView, type Drawing, type RoundRecord } from "../../../../packages/doodle-dash/src/index.ts";

type Room = ReturnType<typeof useDDRoom>;
const storage = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string) => {
    try {
      localStorage.setItem(k, v);
    } catch {}
  },
};
export const SEAT_COLORS = ["#f0a020", "#e0566b", "#3d7fd6", "#2ea283", "#8d5cc8", "#d9732e", "#4aa8c2"];
const initial = (n: string) => n.replace(/^人机/, "").slice(0, 1);

/* ---------------- 规则 ---------------- */
const RULES = (
  <div className="dd-rules">
    <h3>一句话</h3>
    <p>每轮一人猜，其余人同时画同一个词。最先画完的人最先被看，画得又快又准才能得分。</p>
    <h3>一轮怎么玩</h3>
    <ol>
      <li>
        <b>选号</b>：猜词者看不到词卡，只能从 1–7 里选一个号码。画手们看到这个号码上的词。
      </li>
      <li>
        <b>开画</b>：所有画手同时开始画。
        <br />
        第一个点「画好了」的人拿到 <b>金色圆柱</b>。
        <br />
        第二个画完的人拿到 <b>停止骰</b>，马上连续掷骰；骰子只有一面是 <span className="dd-inline-stop"><StopMark size={16} /></span> 停止，其余五面空白。
        <br />
        掷出停止，所有人立刻停笔，没画完的也一样。
      </li>
      <li>
        <b>翻画猜词</b>：先翻圆柱那幅，猜词者猜一次；猜错再翻骰子那幅，再猜一次；还不对，剩下的画一起翻开，最后猜一次。
      </li>
      <li>
        <b>得分</b>：在哪一组猜中，那一组的每位画手和猜词者各得 1 分；之前没被猜中的画手不得分。三次都错，这轮谁都不得分。
      </li>
    </ol>
    <h3>3 人局</h3>
    <p>不用金色圆柱。第一个画完的人直接拿骰子掷，翻画也是先看他的，再看另一位的，一共猜两次。</p>
    <h3>轮数</h3>
    <p>3–4 人玩 12 轮；5、6、7 人分别玩 10、12、14 轮。每人当猜词者的次数一样多。最后总分最高者获胜，同分共享胜利。</p>
    <h3>画画规定</h3>
    <ul>
      <li>不能写字母、数字或文字。画里有字，大家确认后换一张新词卡重来这一轮（猜词者和分数不变）。</li>
      <li>可以画符号：箭头、货币符号、音符、数学符号都行。</li>
      <li>不能出声提示。</li>
    </ul>
    <h3>怎样算猜对</h3>
    <ul>
      <li>答出卡上的词就算对；卡上用「/」分开的几种说法都算。</li>
      <li>意思一样的说法、相关的动作（例如「潜水员」答「潜水」）也算，由画手们投票决定，过半同意就算对。</li>
    </ul>
    <h3>线上版说明</h3>
    <ul>
      <li>原版第一位猜词者是年纪最大的人，这里随机决定，之后按座位轮流。</li>
      <li>两人同时画完时，服务器先收到谁的就算谁先。</li>
      <li>家庭模式：每张卡上带星号的难词不能选。</li>
      <li>防卡住：持骰的人 8 秒不掷，系统替他接着掷；一轮画了 150 秒还没停，系统自动叫停。</li>
    </ul>
  </div>
);
function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="dd-sheet-wrap" onClick={onClose}>
      <div className="dd-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <header>
          <h2>{title}</h2>
          <button className="dd-x" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </header>
        <div className="dd-sheet-body">{children}</div>
      </div>
    </div>
  );
}

/* ---------------- 大厅 ---------------- */
function Hero() {
  return (
    <div className="dd-hero">
      <Art name="hero" className="dd-hero-art" fallback={<HeroFallback />} />
      <div className="dd-hero-title">
        <Logo />
      </div>
    </div>
  );
}
function HeroFallback() {
  return (
    <div className="dd-hero-fallback" aria-hidden>
      <Cylinder size={56} />
      <Die face={0} size={60} />
    </div>
  );
}
function Lobby({ room }: { room: Room }) {
  const [name, setName] = useState(storage.get("dd:name") ?? storage.get("tc:name") ?? "");
  const [code, setCode] = useState(new URLSearchParams(location.search).get("room") ?? "");
  const [rules, setRules] = useState(false);
  const [copied, setCopied] = useState(false);
  const s = room.snapshot;
  const save = (n: string) => {
    setName(n);
    storage.set("dd:name", n);
  };
  const sheet = rules && (
    <Sheet title="秒懂 · 规则" onClose={() => setRules(false)}>
      {RULES}
    </Sheet>
  );
  if (!s || !s.mySeat)
    return (
      <div className="dd-lobby">
        <Hero />
        <p className="dd-tagline">3–7 人 · 约 20 分钟 · 抢着画，谁先画完谁先被猜</p>
        <div className="dd-card">
          <label className="dd-field">
            <span>昵称</span>
            <input value={name} maxLength={12} onChange={(e) => save(e.target.value)} placeholder="你的名字" data-testid="dd-name" />
          </label>
          {s ? (
            <button className="dd-btn main" disabled={room.pending} onClick={() => room.claim(name)} data-testid="dd-claim">
              加入房间 {s.code}
            </button>
          ) : (
            <>
              <button className="dd-btn main" disabled={room.pending} onClick={() => room.create(name)} data-testid="dd-create">
                创建房间
              </button>
              <div className="dd-join">
                <input value={code} maxLength={4} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="房间号" data-testid="dd-code" />
                <button className="dd-btn" disabled={room.pending || code.length !== 4} onClick={() => room.join(code, name)} data-testid="dd-join">
                  加入
                </button>
              </div>
            </>
          )}
          {room.error && <p className="dd-err">{room.error}</p>}
        </div>
        <div className="dd-links">
          <button className="dd-link" onClick={() => setRules(true)}>
            规则说明
          </button>
          <a className="dd-link" href="/">
            返回游戏大厅
          </a>
        </div>
        {sheet}
      </div>
    );
  const host = s.hostId === s.mySeat;
  const me = s.players.find((p) => p.id === s.mySeat)!;
  const full = s.players.length === s.count;
  const allReady = full && s.players.every((p) => p.ready);
  const link = location.origin + "/?game=dd&room=" + s.code;
  return (
    <div className="dd-lobby">
      <Hero />
      <div className="dd-card">
        <div className="dd-code">
          <span>房间号</span>
          <b data-testid="dd-room-code">{s.code}</b>
          <button
            className="dd-btn sm"
            onClick={() => {
              navigator.clipboard?.writeText(link).then(() => { setCopied(true); toast("已复制邀请链接", "success"); }, () => {});
              setTimeout(() => setCopied(false), 1600);
            }}
          >
            {copied ? "已复制" : "复制邀请链接"}
          </button>
        </div>
        <div className="dd-seats">
          {Array.from({ length: s.count }, (_, i) => {
            const p = s.players[i];
            return (
              <div key={i} className={`dd-seat${p ? "" : " empty"}${p?.ready ? " ready" : ""}`}>
                <span className="dd-ava" style={{ background: p ? SEAT_COLORS[i] : undefined }}>
                  {p ? initial(p.name) : i + 1}
                </span>
                <span className="dd-seat-name">{p ? p.name : "等待加入…"}</span>
                {p && (
                  <span className="dd-seat-state">
                    {p.bot ? "人机" : (i === 0 ? "房主 · " : "") + (p.ready ? "已准备" : "未准备") + (p.connected ? "" : " · 离线")}
                    {host && p.bot && (
                      <button className="dd-btn xs" onClick={() => room.act({ type: "REMOVE_BOT", seat: i })}>
                        移除
                      </button>
                    )}
                    {host && i > 0 && !p.bot && <KickButton name={p.name} onKick={() => room.act({ type: "KICK", seat: i })} />}
                  </span>
                )}
              </div>
            );
          })}
        </div>
        {host && !full && (
          <button className="dd-btn ghost" disabled={room.pending} onClick={() => room.act({ type: "ADD_BOT" })} data-testid="dd-add-bot">
            添加人机补位
          </button>
        )}
        {host ? (
          <>
            <div className="dd-row">
              <span>人数</span>
              <div className="dd-chips">
                {[3, 4, 5, 6, 7].map((n) => (
                  <button key={n} className={`dd-pill${s.count === n ? " on" : ""}`} disabled={n < s.players.length || room.pending} onClick={() => room.act({ type: "SET_SETTINGS", count: n })} data-testid={`dd-count-${n}`}>
                    {n}
                  </button>
                ))}
              </div>
            </div>
            <div className="dd-row">
              <span>模式</span>
              <div className="dd-chips">
                <button className={`dd-pill dd-wide${!s.family ? " on" : ""}`} disabled={room.pending} onClick={() => room.act({ type: "SET_SETTINGS", family: false })}>
                  标准
                </button>
                <button className={`dd-pill dd-wide${s.family ? " on" : ""}`} disabled={room.pending} onClick={() => room.act({ type: "SET_SETTINGS", family: true })} data-testid="dd-family">
                  家庭（不出难词）
                </button>
              </div>
            </div>
          </>
        ) : (
          <p className="dd-note">
            {s.count} 人局 · {s.family ? "家庭模式" : "标准模式"}
          </p>
        )}
        <p className="dd-note">
          共 {roundsFor(s.count)} 轮，每人当 {roundsFor(s.count) / s.count} 次猜词者
        </p>
        {room.settingNotice && <p className="dd-setting-notice" role="status">{room.settingNotice}</p>}
        <button className={`dd-btn ${me.ready ? "ghost" : "main"}`} disabled={room.pending} onClick={() => room.act({ type: "READY" })} data-testid="dd-ready">
          {me.ready ? "取消准备" : "准备"}
        </button>
        {host && (
          <button className="dd-btn main" disabled={!allReady || room.pending} onClick={() => room.act({ type: "START" })} data-testid="dd-start">
            {allReady ? "开始游戏" : full ? "等待所有人准备" : "等待玩家加入"}
          </button>
        )}
        {room.error && <p className="dd-err">{room.error}</p>}
      </div>
      <div className="dd-links">
        <button className="dd-link" onClick={() => setRules(true)}>
          规则说明
        </button>
        <button className="dd-link" onClick={() => room.act({ type: "LEAVE" })}>
          离开房间
        </button>
      </div>
      {sheet}
    </div>
  );
}

/* ---------------- 对局 ---------------- */
function Avatar({ seat, name, size = 30 }: { seat: number; name: string; size?: number }) {
  return (
    <span className="dd-ava" style={{ background: SEAT_COLORS[seat], width: size, height: size, fontSize: size * 0.46 }}>
      {initial(name)}
    </span>
  );
}
function Players({ v, room }: { v: DDView; room: Room }) {
  const players = room.snapshot!.players;
  return (
    <div className="dd-players" data-testid="dd-players">
      {v.names.map((n, i) => {
        const done = v.finished.includes(i);
        const online = players[i]?.connected || players[i]?.bot;
        const role =
          i === v.guesser ? <span className="dd-role guess">猜</span> : v.token === i ? <Cylinder size={16} /> : v.die === i ? <Die face={null} size={15} /> : done ? <span className="dd-role done">✓</span> : null;
        return (
          <div key={i} className={"dd-pl" + (i === v.me ? " me" : "") + (i === v.guesser ? " guesser" : "") + (online ? "" : " off")}>
            <Avatar seat={i} name={n} size={30} />
            <span className="dd-pl-name">{i === v.me ? "我" : n.replace(/^人机/, "")}</span>
            <span className="dd-pl-meta">
              {role}
              <b>{v.scores[i]}</b>
            </span>
          </div>
        );
      })}
    </div>
  );
}
/** 顶部状态条：固定位置的一行，永远不盖住画板和输入框 */
function banner(v: DDView): { text: string; kind?: string } {
  const me = v.me,
    g = v.names[v.guesser];
  switch (v.phase) {
    case "PICK":
      return me === v.guesser ? { text: "你是猜词者 · 选一个号码" } : { text: g + " 正在选号，准备好笔" };
    case "DRAW":
      if (v.stopped) return { text: v.stopReason === "timeout" ? "时间到，所有人停笔" : "掷出停止！所有人停笔", kind: "stop" };
      if (me === v.guesser) return { text: v.die !== null ? v.names[v.die] + " 正在掷骰…" : "画手们正在画，你先闭眼" };
      if (v.die === me) return { text: "你拿到骰子 · 连续掷，掷出停止就叫停", kind: "die" };
      if (v.token === me) return { text: "你第一个画完，拿到金色圆柱", kind: "token" };
      if (v.finished.includes(me)) return { text: "画已交 · 等骰子停下" };
      if (v.die !== null) return { text: v.names[v.die] + " 在掷骰，抓紧画！", kind: "die" };
      if (v.token !== null) return { text: v.names[v.token] + " 已画完，下一个画完的拿骰子", kind: "token" };
      return { text: "开画！画完点「画好了」，越快越先被看" };
    case "REVEAL":
      if (v.violation) return { text: "有人举报画里写了字，正在确认", kind: "warn" };
      if (v.vote) return { text: "画手们正在判定答案" };
      return { text: `翻开第 ${v.groupIndex + 1} 组 · 共 ${v.groups.length} 组` + (me === v.guesser ? "" : ` · ${g} 在猜`) };
    case "RESULT":
      return v.scorers.length ? { text: "猜中了！", kind: "ok" } : { text: "这轮没猜中" };
    default:
      return { text: "本局结束" };
  }
}
function Banner({ v, cue }: { v: DDView; cue: { text: string; kind?: string; key: number } | null }) {
  const b = cue ?? banner(v);
  return (
    <div className={"dd-banner" + (b.kind ? " dd-k-" + b.kind : "")} role="status" key={cue?.key ?? b.text}>
      {b.kind === "stop" && <StopMark size={18} />}
      {b.kind === "token" && <Cylinder size={18} />}
      {b.kind === "die" && <Die face={null} size={17} />}
      <span>{b.text}</span>
    </div>
  );
}
function TopBar({ v, room, onMenu, cue }: { v: DDView; room: Room; onMenu: () => void; cue: { text: string; kind?: string; key: number } | null }) {
  return (
    <header className="dd-top">
      <div className="dd-top-row">
        <Logo size="sm" />
        <span className="dd-round" data-testid="dd-round">
          第 <b>{v.round + 1}</b> / {v.totalRounds} 轮
        </span>
        <button className="dd-menu" onClick={onMenu} aria-label="菜单">
          <span />
          <span />
          <span />
        </button>
      </div>
      <Players v={v} room={room} />
      <Banner v={v} cue={cue} />
    </header>
  );
}

/** 选号阶段 */
function PickStage({ v, room }: { v: DDView; room: Room }) {
  const me = v.me === v.guesser;
  const [chosen, setChosen] = useState<number | null>(null);
  if (me)
    return (
      <section className="dd-stage dd-pick">
        <div className="dd-pick-head">
          <EyeClosed />
          <h2>你来猜</h2>
          <p>闭上眼睛，选一个号码。号码对应的词只有画手能看到。</p>
        </div>
        <div className="dd-numbers" data-testid="dd-numbers">
          {[1, 2, 3, 4, 5, 6, 7].map((n) => {
            const blocked = v.blocked.includes(n);
            return (
              <button
                key={n}
                className={"dd-num" + (chosen === n ? " on" : "")}
                disabled={blocked || room.pending}
                onClick={() => {
                  setChosen(n);
                  sfx("pick");
                  void room.act({ type: "PICK", number: n });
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
      <div className="dd-wordcard back" aria-hidden>
        <Art name="card-back" className="dd-wordcard-art" fallback={null} />
        <Logo size="sm" />
      </div>
      <h2>
        <Avatar seat={v.guesser} name={v.names[v.guesser]} size={28} /> {v.names[v.guesser]} 正在选号
      </h2>
      <p>准备好你的笔，号码一选好就马上开画。</p>
    </section>
  );
}

function WordTag({ word, big }: { word: string[] | null; big?: boolean }) {
  if (!word) return null;
  return (
    <div className={"dd-word" + (big ? " big" : "")} data-testid="dd-word">
      <span className="dd-word-label">题目</span>
      <b>{word[0]}</b>
      {word.length > 1 && <small>（也可以：{word.slice(1).join("、")}）</small>}
    </div>
  );
}

/** 正在掷骰 / 已经停的公共显示 */
function DieShow({ v, size = 54 }: { v: DDView; size?: number }) {
  const last = v.rolls.at(-1);
  const [spin, setSpin] = useState(false);
  const n = v.rolls.length ? v.rolls.at(-1)!.at : 0;
  useEffect(() => {
    if (!n) return;
    setSpin(true);
    const t = setTimeout(() => setSpin(false), 320);
    return () => clearTimeout(t);
  }, [n]);
  return <Die face={spin ? null : last ? last.face : null} rolling={spin} size={size} />;
}

function Status({ v }: { v: DDView }) {
  const n = v.names.length;
  const drawers = v.names.map((_, i) => i).filter((i) => i !== v.guesser);
  return (
    <div className="dd-status" data-testid="dd-status">
      <div className={"dd-slot" + (v.token !== null ? " taken" : "") + (n < 4 ? " none" : "")}>
        <Cylinder size={30} dim={v.token === null} />
        <span>{v.token === null ? "待定" : v.token === v.me ? "我" : v.names[v.token]}</span>
      </div>
      <div className={"dd-slot" + (v.die !== null ? " taken" : "")}>
        <DieShow v={v} size={30} />
        <span>{v.die === null ? "待定" : v.die === v.me ? "我" : v.names[v.die]}</span>
      </div>
      <div className="dd-progress">
        {drawers.map((d) => (
          <span key={d} className={"dot" + (v.finished.includes(d) ? " done" : "")} title={v.names[d]} style={{ ["--c" as string]: SEAT_COLORS[d] }} />
        ))}
        <small>
          {v.finished.length}/{drawers.length} 画完
        </small>
      </div>
    </div>
  );
}

/** 画手的画板 */
function DrawStage({ v, room }: { v: DDView; room: Room }) {
  const pad = useRef<PadHandle>(null);
  const [tool, setTool] = useState({ eraser: false, width: PEN_WIDTHS[1] as number, color: 0 });
  const [colorsOpen, setColorsOpen] = useState(false);
  const [hist, setHist] = useState({ canUndo: false, canRedo: false });
  const [confirmClear, setConfirmClear] = useState(false);
  const [drawLimit, setDrawLimit] = useState<"strokes" | "points" | null>(null);
  const finished = v.finished.includes(v.me);
  const holdsDie = v.die === v.me && !v.stopped;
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
  const remain = Math.max(0, DRAW_LIMIT_MS - (Date.now() + room.offset.current - v.drawStart));
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <section className={"dd-stage dd-draw" + (locked ? " locked" : "")}>
      <WordTag word={v.word} />
      <div className="dd-board">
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
        {locked && <div className={"dd-board-veil" + (v.stopped ? " stop" : "")} />}
      </div>
      {holdsDie ? (
        <RollPad v={v} room={room} />
      ) : (
        <>
          {colorsOpen && !locked && <div className="dd-colors" role="group" aria-label="选择颜色">{INK_COLORS.map((c, i) => <button key={c} className={"dd-color" + (tool.color === i ? " on" : "")} style={{ background: c }} aria-label={"颜色 " + (i + 1)} aria-pressed={tool.color === i} onClick={() => { setTool(t => ({ ...t, eraser: false, color: i, width: t.eraser ? PEN_WIDTHS[1] : t.width })); setColorsOpen(false); }} />)}</div>}
          <div className={"dd-tools" + (locked ? " off" : "")} role="toolbar" aria-label="画笔工具">
            <button className={"dd-tool dd-color-tool" + (colorsOpen ? " on" : "")} disabled={locked} onClick={() => setColorsOpen(o => !o)} aria-label="颜色" aria-expanded={colorsOpen}>
              <i style={{ background: INK_COLORS[tool.color] }} />
            </button>
            {PEN_WIDTHS.map((w) => (
              <button key={w} className={"dd-tool" + (!tool.eraser && tool.width === w ? " on" : "")} disabled={locked} onClick={() => setTool(t => ({ ...t, eraser: false, width: w }))} aria-label={"画笔 " + w}>
                <PenIcon w={w} />
              </button>
            ))}
            <button className={"dd-tool" + (tool.eraser ? " on" : "")} disabled={locked} onClick={() => { setColorsOpen(false); setTool(t => ({ ...t, eraser: true, width: ERASER_WIDTHS[1] })); }} aria-label="橡皮">
              <EraserIcon />
            </button>
            <span className="dd-tool-gap" />
            <button className="dd-tool" disabled={locked || !hist.canUndo} onClick={() => pad.current?.undo()} aria-label="撤销">
              <UndoIcon />
            </button>
            <button className="dd-tool" disabled={locked || !hist.canRedo} onClick={() => pad.current?.redo()} aria-label="重做">
              <UndoIcon redo />
            </button>
            <button className={"dd-tool" + (confirmClear ? " warn" : "")} disabled={locked} onClick={() => (confirmClear ? (pad.current?.clear(), setConfirmClear(false)) : (setConfirmClear(true), setTimeout(() => setConfirmClear(false), 2500)))} aria-label="清空">
              {confirmClear ? <b>清空?</b> : <TrashIcon />}
            </button>
          </div>
          {!locked && !v.finished.length && (v.swaps[v.me] ?? 0) > 0 && (
            <button className="dd-link dd-swap" disabled={room.pending} onClick={() => void room.act({ type: "SWAP" })} data-testid="dd-swap">
              玩过这个词了，换一张（还剩 {v.swaps[v.me]} 次）
            </button>
          )}
          {!locked && <p className="dd-limit" role="timer">本轮剩余 {Math.ceil(remain / 1000)} 秒 · 时间到自动停笔</p>}
          {!locked && drawLimit && <p className="dd-limit" role="alert">画布已达{drawLimit === "strokes" ? "笔画" : "采样点"}上限；可撤销或清空后继续画</p>}
          {!locked ? (
            <button
              className="dd-done"
              disabled={room.pending}
              onClick={() => {
                const d = pad.current?.current();
                sfx("go");
                void room.act({ type: "FINISH", drawing: d });
              }}
              data-testid="dd-finish"
            >
              画好了！
            </button>
          ) : (
            <Status v={v} />
          )}
        </>
      )}
      {!locked && !holdsDie && <Status v={v} />}
    </section>
  );
}

/** 持骰者的掷骰区：单手大按钮，可连续点 */
function RollPad({ v, room }: { v: DDView; room: Room }) {
  const [shake, setShake] = useState(0);
  const blanks = v.rolls.filter((r) => r.face !== 0).length;
  return (
    <div className="dd-roll">
      <button
        className="dd-roll-btn"
        onClick={() => {
          setShake((x) => x + 1);
          sfx("roll");
          room.fire({ type: "ROLL" });
        }}
        data-testid="dd-roll"
      >
        <span key={shake} className="dd-roll-die">
          <DieShow v={v} size={92} />
        </span>
        <b>掷骰！</b>
        <small>{blanks ? `空白 ×${blanks}，接着掷` : "掷出停止就叫停所有人"}</small>
      </button>
    </div>
  );
}

/** 猜词者在画画阶段：闭眼等待 */
function WaitStage({ v }: { v: DDView }) {
  return (
    <section className="dd-stage dd-wait">
      <div className="dd-wait-card">
        <EyeClosed />
        <h2>画手们正在画</h2>
        <p>你看不到题目，也看不到画。骰子停下就开始翻画。</p>
        {v.die !== null && (
          <div className="dd-wait-die">
            <DieShow v={v} size={76} />
          </div>
        )}
      </div>
      <Status v={v} />
    </section>
  );
}

/** 翻画猜词 */
function RevealStage({ v, room, big, setBig }: { v: DDView; room: Room; big: number | null; setBig: (n: number | null) => void }) {
  const me = v.me;
  const guesser = me === v.guesser;
  const [text, setText] = useState("");
  const [report, setReport] = useState<number | null>(null);
  const group = v.groups[v.groupIndex] ?? [];
  const label = (gi: number) => {
    const g = v.groups[gi];
    if (v.token !== null && g?.[0] === v.token && g.length === 1) return "圆柱";
    if (v.die !== null && g?.[0] === v.die && g.length === 1) return "骰子";
    return "其余画手";
  };
  useEffect(() => setText(""), [v.groupIndex]);
  return (
    <section className="dd-stage dd-reveal">
      {!guesser && <WordTag word={v.word} />}
      <div className="dd-groups">
        {v.groups.map((g, gi) => {
          const shown = gi <= v.groupIndex;
          const miss = v.guesses.find((x) => x.group === gi && !x.correct);
          return (
            <div key={gi} className={"dd-gtab" + (gi === v.groupIndex ? " on" : "") + (miss ? " miss" : "") + (shown ? "" : " hidden")}>
              <span className="n">{gi + 1}</span>
              {label(gi) === "圆柱" ? <Cylinder size={18} /> : label(gi) === "骰子" ? <Die face={null} size={16} /> : <span className="many">×{g.length}</span>}
              {miss && <s>{miss.text}</s>}
            </div>
          );
        })}
      </div>
      <div className={"dd-gallery n" + Math.min(group.length, 4)}>
        {group.map((p) => (
          <figure key={p + ":" + v.groupIndex} className="dd-frame flip" onClick={() => setBig(p)}>
            <Sketch drawing={v.revealed[p]} label={v.names[p] + " 的画"} />
            <figcaption>
              <Avatar seat={p} name={v.names[p]} size={20} /> {v.names[p]}
              {!v.violation && !v.vote && p !== me && (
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
            </figcaption>
          </figure>
        ))}
      </div>
      {v.groupIndex > 0 && (
        <div className="dd-earlier">
          <span>之前翻开的</span>
          {v.groups.slice(0, v.groupIndex).flat().map((p) => (
            <button key={p} className="dd-mini" onClick={() => setBig(p)}>
              <Sketch drawing={v.revealed[p]} />
            </button>
          ))}
        </div>
      )}
      {v.violation ? (
        <ViolationPanel v={v} room={room} />
      ) : v.vote ? (
        <VotePanel v={v} room={room} />
      ) : guesser ? (
        <form
          className="dd-guess"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) void room.act({ type: "GUESS", text });
          }}
        >
          <span className="dd-chance">
            第 {v.groupIndex + 1}/{v.groups.length} 次
          </span>
          <input value={text} maxLength={24} onChange={(e) => setText(e.target.value)} placeholder="你觉得画的是…" enterKeyHint="send" autoComplete="off" data-testid="dd-guess-input" />
          <button className="dd-btn main" disabled={!text.trim() || room.pending} data-testid="dd-guess">
            就是它
          </button>
        </form>
      ) : (
        <p className="dd-hint">
          {v.names[v.guesser]} 在猜第 {v.groupIndex + 1} 组（共 {v.groups.length} 组）。不能出声提示哦。
        </p>
      )}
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
  return (
    <div className="dd-zoom" onClick={onClose}>
      <figure className="dd-frame" onClick={(e) => e.stopPropagation()}>
        <Sketch drawing={drawing} />
        <figcaption>
          <Avatar seat={seat} name={v.names[seat]} size={22} /> {v.names[seat]}
          {save && (
            <button className="dd-btn xs" onClick={() => downloadDrawing(drawing, save)}>
              保存图片
            </button>
          )}
          <button className="dd-btn xs ghost" onClick={onClose}>
            关闭
          </button>
        </figcaption>
      </figure>
    </div>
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
        {v.names[v.guesser]} 答：<b className="dd-ans">「{vote.text}」</b>
      </p>
      {drawer ? (
        vote.mine === null ? (
          <>
            <p className="dd-small">和题目不完全一样。意思对吗？过半画手同意就算对。</p>
            <div className="dd-twin">
              <button className="dd-btn ghost" onClick={() => room.act({ type: "JUDGE", accept: false })} data-testid="dd-judge-no">
                不算
              </button>
              <button className="dd-btn main" onClick={() => room.act({ type: "JUDGE", accept: true })} data-testid="dd-judge-yes">
                算对
              </button>
            </div>
          </>
        ) : (
          <p className="dd-small">你投了「{vote.mine ? "算对" : "不算"}」，等其他画手…</p>
        )
      ) : (
        <p className="dd-small">和卡上写法不完全一样，画手们正在投票…</p>
      )}
      <span className="dd-vote-meta">
        {vote.voted.length}/{total} 已投 · {left} 秒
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
        {v.names[x.by]} 举报：<b>{v.names[x.artist]}</b> 的画里有字或数字
      </p>
      {canVote ? (
        <div className="dd-twin">
          <button className="dd-btn ghost" onClick={() => room.act({ type: "REPORT_VOTE", accept: false })}>
            没有
          </button>
          <button className="dd-btn warn" onClick={() => room.act({ type: "REPORT_VOTE", accept: true })}>
            有，重来
          </button>
        </div>
      ) : (
        <p className="dd-small">等其他人确认…过半同意就换卡重来这一轮。</p>
      )}
    </div>
  );
}

/** 本轮结果 */
function ResultStage({ v, room, setBig, big }: { v: DDView; room: Room; big: number | null; setBig: (n: number | null) => void }) {
  const hit = v.guesses.find((g) => g.correct);
  const ready = v.ready.includes(v.me);
  const humans = room.snapshot!.players.filter((p) => !p.bot).length;
  const readyHumans = v.ready.filter((i) => !room.snapshot!.players[i]?.bot).length;
  const last = v.round + 1 >= v.totalRounds;
  return (
    <section className="dd-stage dd-result">
      <div className={"dd-verdict" + (hit ? " hit" : " miss")} data-testid="dd-verdict">
        <span className="dd-verdict-tag">{hit ? `第 ${hit.group + 1} 组猜中` : "三次都没猜中"}</span>
        <b className="dd-answer">{v.word?.[0]}</b>
        <span className="dd-scorers">
          {v.scorers.length ? (
            v.scorers.map((s) => (
              <span key={s} className="dd-plus">
                <Avatar seat={s} name={v.names[s]} size={22} />
                {s === v.me ? "我" : v.names[s]} <Chip size={18} />
              </span>
            ))
          ) : (
            <span className="dd-small">这一轮谁都不得分</span>
          )}
        </span>
      </div>
      {v.guesses.length > 0 && (
        <ol className="dd-tries">
          {v.guesses.map((g, i) => (
            <li key={i} className={g.correct ? "ok" : "no"}>
              <span>第 {g.group + 1} 组</span>「{g.text}」{g.correct ? (g.by === "vote" ? " ✓ 投票算对" : " ✓") : g.by === "timeout" ? " ✗ 超时" : " ✗"}
            </li>
          ))}
        </ol>
      )}
      <div className="dd-all">
        {v.groups.map((g, gi) =>
          g.map((p) => (
            <figure key={p} className={"dd-frame sm" + (v.scorers.includes(p) ? " won" : "")} onClick={() => setBig(p)}>
              <Sketch drawing={v.revealed[p]} />
              <figcaption>
                <span className="gi">{gi + 1}</span>
                {v.token === p && <Cylinder size={14} />}
                {v.die === p && <Die face={null} size={13} />}
                {v.names[p]}
              </figcaption>
            </figure>
          )),
        )}
      </div>
      <button className={"dd-btn " + (ready ? "ghost" : "main")} disabled={ready || room.pending} onClick={() => room.act({ type: "NEXT" })} data-testid="dd-next">
        {ready ? `等其他人（${readyHumans}/${humans}）` : last ? "看总成绩" : "下一轮"}
      </button>
      {big !== null && v.revealed[big] && <Zoom v={v} seat={big} drawing={v.revealed[big]} onClose={() => setBig(null)} save={`秒懂-${v.word?.[0]}-${v.names[big]}`} />}
    </section>
  );
}

/** 终局 */
function FinalStage({ v, room }: { v: DDView; room: Room }) {
  const top = Math.max(...v.scores);
  const order = v.names.map((_, i) => i).sort((a, b) => v.scores[b] - v.scores[a] || a - b);
  const host = room.snapshot!.hostId === room.snapshot!.mySeat;
  const [zoom, setZoom] = useState<{ r: RoundRecord; p: number } | null>(null);
  useEffect(() => sfx("win"), []);
  let rank = 0;
  return (
    <section className="dd-stage dd-final">
      <div className="dd-podium" data-testid="dd-final">
        <h2>
          {order.filter((i) => v.scores[i] === top).length > 1 ? "并列冠军" : "冠军"}
          <span>{order.filter((i) => v.scores[i] === top).map((i) => v.names[i]).join("、")}</span>
        </h2>
        <ol>
          {order.map((i, k) => {
            if (k === 0 || v.scores[i] !== v.scores[order[k - 1]]) rank = k + 1;
            return (
              <li key={i} className={v.scores[i] === top ? "win" : ""}>
                <span className="rk">{rank}</span>
                <Avatar seat={i} name={v.names[i]} size={30} />
                <span className="nm">{v.names[i]}</span>
                <span className="chips">
                  {Array.from({ length: Math.min(v.scores[i], 14) }, (_, j) => (
                    <Chip key={j} size={14} />
                  ))}
                </span>
                <b>{v.scores[i]}</b>
              </li>
            );
          })}
        </ol>
      </div>
      <h3 className="dd-h3">本局画廊</h3>
      <div className="dd-review">
        {v.history.map((r) => (
          <div key={r.no} className="dd-review-row">
            <div className="dd-review-head">
              <span>第 {r.no} 轮</span>
              <b>{r.word[0]}</b>
              <small>
                {v.names[r.guesser]} 猜 · {r.scorers.length ? `第 ${r.guesses.findIndex((g) => g.correct) + 1} 次猜中` : "没猜中"}
              </small>
            </div>
            <div className="dd-review-strip">
              {r.groups.flat().map((p) => (
                <button key={p} className={"dd-mini" + (r.scorers.includes(p) ? " won" : "")} onClick={() => setZoom({ r, p })}>
                  <Sketch drawing={r.drawings[p]} />
                  <span>{v.names[p]}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="dd-final-actions">
        {host ? (
          <button className="dd-btn main" disabled={room.pending} onClick={() => room.act({ type: "REMATCH" })} data-testid="dd-rematch">
            再来一局
          </button>
        ) : (
          <p className="dd-small">等房主开始下一局</p>
        )}
        <a className="dd-btn ghost" href="/">
          回到大厅
        </a>
      </div>
      {zoom && <Zoom v={v} seat={zoom.p} drawing={zoom.r.drawings[zoom.p]} onClose={() => setZoom(null)} save={`秒懂-${zoom.r.word[0]}-${v.names[zoom.p]}`} />}
    </section>
  );
}

/** 声音与小提示：跟着状态变化播放 */
function useCues(v: DDView) {
  const prev = useRef<DDView | null>(null);
  const [toast, setToast] = useState<{ text: string; key: number; kind?: string } | null>(null);
  void Emotes;
  useEffect(() => {
    const p = prev.current;
    prev.current = v;
    if (p && p.round === v.round && p.swapped !== v.swapped) {
      const who = v.swapper === v.me ? "你" : v.names[v.swapper ?? 0];
      setToast({ text: `${who}玩过这张词卡，换了一张新的，猜词者重新选号`, key: Date.now() });
      return;
    }
    if (!p || p.round !== v.round || p.restarts !== v.restarts) {
      if (p && p.restarts !== v.restarts) setToast({ text: "确认违规：换一张新词卡重来这一轮", key: Date.now(), kind: "warn" });
      return;
    }
    const show = (text: string, kind?: string) => setToast({ text, key: Date.now(), kind });
    if (p.phase === "PICK" && v.phase === "DRAW") {
      sfx("go");
      if (v.me !== v.guesser) show("开画！");
    }
    if (p.token === null && v.token !== null) {
      sfx("token");
      if (v.token !== v.me) show(v.names[v.token] + " 第一个画完，拿走了圆柱", "token");
    }
    if (p.die === null && v.die !== null) {
      sfx("die");
      if (v.die !== v.me) show(v.names[v.die] + " 拿到骰子，开始掷！", "die");
      else show("你拿到了骰子，快掷！", "die");
    }
    if ((v.rolls.at(-1)?.at ?? 0) !== (p.rolls.at(-1)?.at ?? 0) && !v.stopped && v.die !== v.me) sfx("blank", { vibrate: false });
    if (!p.stopped && v.stopped) {
      sfx("stop");
      show(v.stopReason === "timeout" ? "时间到，停笔！" : "停！所有人放下笔", "stop");
    }
    if (p.phase === "DRAW" && v.phase === "REVEAL") sfx("flip");
    if (p.phase === "REVEAL" && v.phase === "REVEAL" && p.groupIndex !== v.groupIndex) {
      sfx("wrong");
      setTimeout(() => sfx("flip"), 380);
    }
    if (p.phase === "REVEAL" && v.phase === "RESULT") {
      if (v.scorers.length) {
        sfx("right");
        if (v.scorers.includes(v.me)) setTimeout(() => sfx("point"), 520);
      } else sfx("wrong");
    }
  }, [v]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(t);
  }, [toast]);
  return toast;
}

function Menu({ room, onClose }: { room: Room; onClose: () => void }) {
  const [sound, setS] = useState(soundOn());
  const [hapticOn, setHapticOn] = useHapticSetting();
  const [rules, setRules] = useState(false);
  return (
    <Sheet title="菜单" onClose={onClose}>
      {rules ? (
        RULES
      ) : (
        <div className="dd-menu-list">
          <button className="dd-btn ghost" onClick={() => setRules(true)}>
            规则说明
          </button>
          <button
            className="dd-btn ghost"
            onClick={() => {
              setSound(!sound);
              setS(!sound);
            }}
          >
            音效：{sound ? "开" : "关"}
          </button>
          <button
            className="dd-btn ghost"
            onClick={() => setHapticOn(!hapticOn)}
          >
            震动：{hapticOn ? "开" : "关"}
          </button>
          <p className="dd-small">房间号 {room.snapshot?.code}</p>
          <a className="dd-btn ghost" href="/">
            回到游戏大厅
          </a>
        </div>
      )}
    </Sheet>
  );
}

function Emotes({ room, v }: { room: Room; v: DDView }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="dd-emote-float" aria-live="polite">
        {room.emotes.map((e) => (
          <span key={e.at + ":" + e.seat} className="dd-emote-pop">
            <Avatar seat={e.seat} name={v.names[e.seat]} size={20} />
            {e.emoji}
          </span>
        ))}
      </div>
      <div className={"dd-emote-bar" + (open ? " open" : "")}>
        {open &&
          DD_EMOTES.map((e) => (
            <button
              key={e}
              onClick={() => {
                room.emote(e);
                setOpen(false);
              }}
            >
              {e}
            </button>
          ))}
        <button className="dd-emote-toggle" onClick={() => setOpen(!open)} aria-label="表情">
          {open ? "×" : "☺"}
        </button>
      </div>
    </>
  );
}

function Game({ room, v }: { room: Room; v: DDView }) {
  const [menu, setMenu] = useState(false);
  const [big, setBig] = useState<number | null>(null);
  const toast = useCues(v);
  useEffect(() => setBig(null), [v.phase, v.groupIndex, v.round]);
  const drawing = v.phase === "DRAW" && v.me !== v.guesser;
  const isMyTurn =
    (v.phase === "PICK" && v.me === v.guesser) ||
    (v.phase === "DRAW" && (v.me !== v.guesser || v.die === v.me)) ||
    (v.phase === "REVEAL" && v.me === v.guesser);
  useTurnAlert(isMyTurn);
  const stage = useMemo(() => {
    switch (v.phase) {
      case "PICK":
        return <PickStage key={"p" + v.round + ":" + v.restarts + "." + v.swapped} v={v} room={room} />;
      case "DRAW":
        return v.me === v.guesser ? <WaitStage v={v} /> : <DrawStage key={"d" + v.round + ":" + v.restarts + "." + v.swapped} v={v} room={room} />;
      case "REVEAL":
        return <RevealStage v={v} room={room} big={big} setBig={setBig} />;
      case "RESULT":
        return <ResultStage v={v} room={room} big={big} setBig={setBig} />;
      case "FINISHED":
        return <FinalStage v={v} room={room} />;
    }
  }, [v, room, big]);
  return (
    <div className={"dd-game phase-" + v.phase.toLowerCase() + (drawing ? " is-drawing" : "")}>
      <TopBar v={v} room={room} onMenu={() => setMenu(true)} cue={toast} />
      <main className="dd-main">
        <PhaseTransition phaseKey={`${v.round}-${v.phase}`}>{stage}</PhaseTransition>
      </main>
      {!room.online && <div className="dd-offline">连接断开，正在重连…</div>}
      {room.error && (
        <div className="dd-errbar" onClick={() => room.setError("")}>
          {room.error}
        </div>
      )}
      {menu && <Menu room={room} onClose={() => setMenu(false)} />}
    </div>
  );
}

export function DoodleDash(credentials: { code?: string; token?: string } = {}) {
  const room = useDDRoom(credentials);
  useRoomErrorToast(room.error);
  const v = room.snapshot?.view;
  useSeenSync("dd", { code: room.snapshot?.code, seated: room.snapshot?.mySeat != null, inGame: !!v && v.phase !== "FINISHED" }, [v?.cardKey], (ids) => room.act({ type: "SEEN", ids }));
  useEffect(() => {
    document.title = "秒懂 · 心领神绘 | 再来一局";
  }, []);
  return tokenRoomView(room, "dd", !!credentials.code, "dd-btn", <div className="dd-root">{v ? <Game room={room} v={v} /> : <Lobby room={room} />}</div>);
}
