import { hasRoomInvitation } from "../room-entry-intent.ts";
import { nameInitial } from "../nickname.ts";
import { useScrollTop } from "../scroll-top.ts";
import { tokenRoomView } from "../TokenRoomLifecycle.tsx";
import { useEffect, useRef, useState } from "react";
import { useSeenSync } from "../seen.ts";
import { HostKickList } from "../KickButton.tsx";
import { feel } from "../drawing/feel.ts";
import { PhaseTransition, staggerStyle, toast, useRoomErrorToast, useTurnAlert } from "../feel/index.ts";
import type { WWSnapshot } from "../../../../packages/shared/src/ww-protocol.ts";
import { MIN_PLAYERS, MAX_PLAYERS, ODDS, BONUS, QUESTIONS_PER_GAME, type WWBet } from "../../../../packages/wits-wagers/src/index.ts";
import { useWWRoom } from "./ww-net.ts";
import "./ww.css";

type Room = ReturnType<typeof useWWRoom>;
type View = NonNullable<WWSnapshot["view"]>;
const COLORS = ["#e2473b", "#2f6fd6", "#2e9a5a", "#f0a51f", "#8b4fd1", "#e0618f", "#17a3a6"];
const storage = {
  get: (k: string) => { try { return localStorage.getItem(k) ?? ""; } catch { return ""; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} },
};
const fmt = (n: number | null) => (n === null ? "—" : n.toLocaleString("zh-CN", { maximumFractionDigits: 3 }));
const slotName = (i: number) => (i === 0 ? "全部太大" : "答案格");

function Logo({ small }: { small?: boolean }) {
  return (
    <div className={"ww-logo" + (small ? " small" : "")}>
      <h1>一智千金</h1>
      {!small && <p>WITS &amp; WAGERS · 猜数字、押答案</p>}
    </div>
  );
}

function Rules() {
  return (
    <details className="ww-card ww-rules">
      <summary>怎么玩</summary>
      <ol>
        <li>共 <b>{QUESTIONS_PER_GAME} 道题</b>，答案都是一个数字。每题每人先写一个答案，尽量接近，但<b>不能超过</b>正确答案。</li>
        <li>答案从小到大摆上下注版，相同答案共用一格。最中间的格子 <b>2 赔 1</b>，越往两边赔率越高；还有一个「<b>全部太大</b>」格，赔 <b>6</b>。</li>
        <li>每人有 <b>2 个下注标记</b>，可以押在任意一个答案上（包括别人的），两个押同一格也行。第 2 题起，还可以在标记下面<b>加筹码</b>。</li>
        <li>公布答案：<b>最接近但不超过</b>正确答案的那格赢。押中的按赔率赔（标记算 1 分，加的筹码一起翻倍），押错的加注筹码没收，标记本身不会丢。</li>
        <li>写出获胜答案的人，不管押没押，额外得 <b>{BONUS}</b> 分。</li>
        <li>{QUESTIONS_PER_GAME} 题后分数最高的人获胜。</li>
      </ol>
    </details>
  );
}

export function WitsWagers(credentials: { code?: string; token?: string } = {}) {
  const room = useWWRoom(credentials);
  useRoomErrorToast(room.error);
  const s = room.snapshot;
  const sv = s?.view;
  useSeenSync("ww", { code: s?.code, seated: s?.mySeat != null, inGame: !!sv && sv.phase !== "FINISHED" }, [sv?.question.id, ...(sv?.burned ?? [])], (ids) => room.act({ type: "SEEN", ids }));
  const [name, setName] = useState(() => storage.get("ww:name"));
  const [code, setCode] = useState(() => new URLSearchParams(location.search).get("room")?.toUpperCase() ?? "");
  const remember = (n: string) => { setName(n); storage.set("ww:name", n); };
  if (s?.kicked) {
    return (
      <main className="ww-app ww-entry ww-kicked-page">
        <section className="ww-card ww-kicked-card" data-testid="ww-kicked">
          <h2>你已被移出本局</h2>
          <p>{credentials.code ? "这局结束后会自动回到房间，语音不受影响。" : "你的座位已由人机接替，本局无法再操作。"}</p>
          {!credentials.code && <a className="ww-primary" href="/?game=ww">回到一智千金大厅</a>}
        </section>
      </main>
    );
  }
  if (!s || s.mySeat === null) {
    return tokenRoomView(room, "ww", !!credentials.code, "ww-primary", (
      <main className="ww-app ww-entry">
        <a className="ww-back" href="/">‹ 大厅</a>
        <Logo />
        <div className="ww-chips-deco" aria-hidden="true"><i className="r" /><i className="b" /><i className="g" /><i className="r" /></div>
        <section className="ww-card ww-form">
          <label>昵称<input value={name} maxLength={12} onChange={(e) => remember(e.target.value)} placeholder="你的名字" /></label>
          {s && s.mySeat === null ? (
            <button className="ww-primary" disabled={room.pending} onClick={() => room.claim(name)}>入座 {s.code}</button>
          ) : (
            <>
              {!hasRoomInvitation() && <button className="ww-primary" disabled={room.pending} onClick={() => room.create(name)}>创建房间</button>}
              <div className="ww-join">
                <input value={code} maxLength={4} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="房间号" />
                <button disabled={room.pending || code.length !== 4} onClick={() => room.join(code, name)}>加入</button>
              </div>
            </>
          )}
          {room.error && <p className="ww-error">{room.error}</p>}
        </section>
        <Rules />
      </main>
    ));
  }
  return tokenRoomView(room, "ww", !!credentials.code, "ww-primary", s.view ? <Game room={room} s={s} v={s.view} /> : <Lobby room={room} s={s} />, ".ww-top, .ww-head");
}

function Lobby({ room, s }: { room: Room; s: WWSnapshot }) {
  const me = s.players[s.mySeat!];
  const host = s.hostId === me.id;
  const full = s.players.length === s.settings.count;
  const allReady = full && s.players.every((p) => p.ready);
  const [copied, setCopied] = useState(false);
  const share = async () => {
    try { await navigator.clipboard.writeText(location.origin + "/?game=ww&room=" + s.code); setCopied(true); toast("已复制邀请链接", "success"); setTimeout(() => setCopied(false), 1500); } catch {}
  };
  const set = (count: number) => room.act({ type: "SET_SETTINGS", count });
  return (
    <main className="ww-app">
      <a className="ww-back" href="/">‹ 大厅</a>
      <header className="ww-head">
        <Logo small />
        <button className="ww-code" onClick={share}><span>房间号</span><b>{s.code}</b><small>{copied ? "已复制邀请链接" : "点击复制邀请链接"}</small></button>
      </header>
      <section className="ww-card">
        <div className="ww-row">
          <h2 className="ww-h">座位 {s.players.length}/{s.settings.count}</h2>
          {host && (
            <div className="ww-stepper">
              <button disabled={s.settings.count <= Math.max(MIN_PLAYERS, s.players.length)} onClick={() => set(s.settings.count - 1)} aria-label="减少人数">−</button>
              <span>{s.settings.count} 人</span>
              <button disabled={s.settings.count >= MAX_PLAYERS} onClick={() => set(s.settings.count + 1)} aria-label="增加人数">+</button>
            </div>
          )}
        </div>
        <ul className="ww-seats">
          {Array.from({ length: s.settings.count }, (_, i) => {
            const p = s.players[i];
            return (
              <li key={i} className={p ? (p.ready ? "ready" : "") : "empty"}>
                <span className="ww-chip-dot" style={{ background: COLORS[i] }} />
                <span className="ww-seat-name">{p ? p.name : "等待加入"}{p?.id === s.hostId && <em>房主</em>}{p && p.id === me.id && <em className="me">我</em>}</span>
                {p && <span className="ww-seat-state">{p.bot ? "人机" : p.ready ? "已准备" : p.connected ? "未准备" : "离线"}</span>}
                {p?.bot && host && <button className="ww-ghost" onClick={() => room.act({ type: "KICK", target: i })}>移除</button>}
                {!p && host && <button className="ww-ghost" disabled={room.pending} onClick={() => room.act({ type: "ADD_BOT" })}>加人机</button>}
                {p && !p.bot && p.id !== me.id && <button className="ww-ghost" onClick={() => room.act({ type: "SWAP_SEAT", target: i })}>换座</button>}
              </li>
            );
          })}
        </ul>
        {host && <HostKickList players={s.players.filter((p) => !p.bot)} me={me.id} onKick={(id) => room.act({ type: "KICK", target: s.players.findIndex((p) => p.id === id) })} />}
      </section>
      <div className="ww-dock">
        <button className={me.ready ? "ww-secondary" : "ww-primary"} disabled={room.pending} onClick={() => room.act({ type: "READY" })}>{me.ready ? "取消准备" : "准备"}</button>
        {host && <button className="ww-primary" disabled={!allReady || room.pending} onClick={() => room.act({ type: "START" })}>{allReady ? "开始" : full ? "等大家准备" : "人还没齐"}</button>}
        <button className="ww-ghost" onClick={() => room.act({ type: "LEAVE" }).then(() => (location.href = "/"))}>离开</button>
      </div>
      {room.error && <p className="ww-error">{room.error}</p>}
      <Rules />
    </main>
  );
}

function Countdown({ deadline, offset }: { deadline: number | null; offset: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, []);
  if (!deadline) return null;
  const total = 60;
  const left = Math.min(total, Math.max(0, Math.ceil((deadline - (now + offset)) / 1000)));
  return (
    <span className={"ww-timer" + (left <= 10 ? " low" : "")} aria-label={left + " 秒"}>
      <i className="ww-sand" style={{ ["--p" as string]: String(Math.min(1, left / total)) }} />{left}s
    </span>
  );
}

function Game({ room, s, v }: { room: Room; s: WWSnapshot; v: View }) {
  const [afkTarget, setAfkTarget] = useState<number | null>(null);
  const me = s.mySeat!;
  const name = (i: number) => v.players[i]?.name ?? "";
  const host = s.hostId === s.players[me]?.id;
  const offset = room.offset.current;
  useScrollTop(v.phase === "FINISHED");
  const prevPhase = useRef(v.phase);
  const topRef = useRef<HTMLElement>(null);
  const isMyTurn = (v.phase === "ANSWER" && !v.answered[me]) || (v.phase === "BET" && !v.done[me]);
  const { turnFlash } = useTurnAlert(isMyTurn, { bannerRef: topRef });
  useEffect(() => {
    if (v.phase === "REVEAL" && prevPhase.current !== "REVEAL") feel(v.gains[me] > 0 ? "win" : v.gains[me] < 0 ? "lose" : "stamp");
    if (v.phase === "BET" && prevPhase.current !== "BET") feel("turn");
    prevPhase.current = v.phase;
  }, [v.phase]);
  if (v.phase === "FINISHED") return <Final room={room} v={v} me={me} host={host} name={name} />;
  const vote = s.vote ?? null;
  const afkPlayer = afkTarget !== null && s.players[afkTarget] && !s.players[afkTarget].bot ? s.players[afkTarget] : null;
  const voteNeedFor = (targetSeat: number) => {
    const others = s.players.filter((p, idx) => !p.bot && idx !== targetSeat).length;
    return Math.max(1, Math.floor(others / 2) + 1);
  };
  const doAfk = (a: Parameters<Room["act"]>[0]) => {
    room.act(a);
    setAfkTarget(null);
  };
  return (
    <main className={"ww-app ww-game phase-" + v.phase.toLowerCase()}>
      <header ref={topRef} className={"ww-top" + (turnFlash ? " feel-turn-flash" : "")}>
        <a className="ww-back inline" href="/">‹</a>
        <div className="ww-qno">第 <b>{v.qn + 1}</b> / {v.total} 题</div>
        <div className="ww-mine"><i className="ww-chip-ico" /><Rolling value={v.chips[me]} /></div>
      </header>
      {vote && (
        <div className="ww-afk-vote" role="status">
          {vote.target === me ? (
            <>
              <span>大家觉得你可能挂机了…</span>
              <button type="button" className="ww-afk-btn-primary" onClick={() => doAfk({ type: "VOTE_NO" })}>我还在！</button>
            </>
          ) : (
            <>
              <span>{name(vote.by)} 发起投票：让人机接替 {name(vote.target)}（{vote.yes.length}/{vote.need}）</span>
              <div className="ww-afk-vote-acts">
                {vote.by === me ? (
                  <button type="button" onClick={() => doAfk({ type: "VOTE_NO" })}>撤回</button>
                ) : vote.yes.includes(me) ? (
                  <button type="button" onClick={() => doAfk({ type: "VOTE_NO" })}>改为不同意</button>
                ) : (
                  <button type="button" className="ww-afk-btn-primary" onClick={() => doAfk({ type: "VOTE_KICK", seat: vote.target })}>同意</button>
                )}
              </div>
            </>
          )}
        </div>
      )}
      <ol className="ww-scores">
        {v.players.map((_, i) => {
          const sp = s.players[i];
          const isTakenOver = !!sp?.bot && !/^人机|^🤖/.test(sp.name);
          const isOffline = !!sp && !sp.bot && !sp.connected;
          const tappable = i !== me && !!sp && !sp.bot;
          return (
            <li
              key={i}
              data-testid={`ww-seat-${i}`}
              className={(i === me ? "me" : "") + (tappable ? " tappable" : "")}
              onClick={tappable ? () => setAfkTarget(i) : undefined}
            >
              <span className="ww-chip-dot" style={{ background: COLORS[i] }} />
              <span className="ww-score-name">{name(i)}</span>
              {isTakenOver && <span className="ww-tag-bot">托管</span>}
              {isOffline && <span className="ww-tag-off">离线</span>}
              <b><Rolling value={v.chips[i]} /></b>
              {v.phase === "ANSWER" && v.answered[i] && <em>✓</em>}
              {v.phase === "BET" && v.done[i] && <em>✓</em>}
            </li>
          );
        })}
      </ol>
      {afkPlayer && (
        <div className="ww-afk-backdrop" onClick={() => setAfkTarget(null)}>
          <div className="ww-afk-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <h3>{afkPlayer.name} 好像挂机了？</h3>
            <p className="ww-afk-desc">{host ? "接替后，人机会替他打完这局。" : "发起投票并过半后，人机会替他打完这局。"}</p>
            <div className="ww-afk-actions">
              {host ? (
                <button type="button" className="ww-afk-btn-danger" onClick={() => doAfk({ type: "TAKEOVER", seat: afkPlayer.seat })}>让人机接替他</button>
              ) : (
                <button type="button" className="ww-afk-btn-danger" onClick={() => doAfk({ type: "VOTE_KICK", seat: afkPlayer.seat })}>
                  发起投票让人机接替（需要 {voteNeedFor(afkPlayer.seat)} 票）
                </button>
              )}
              <button type="button" onClick={() => setAfkTarget(null)}>取消</button>
            </div>
          </div>
        </div>
      )}
      {room.error && <p className="ww-error" onClick={() => room.setError("")}>{room.error}</p>}
      <section className="ww-question">
        <span className="ww-q-tag">Q{v.qn + 1}</span>
        <p>{v.question.q}</p>
        {v.question.u && <small>单位：{v.question.u}</small>}
      </section>
      {v.phase === "ANSWER" && v.swappedBy.length > 0 && <p className="ww-swapped" key={v.question.id}>🔄 {name(v.swappedBy[v.swappedBy.length - 1])} 说这题玩过了，已换成新题</p>}
      <PhaseTransition phaseKey={`${v.qn}-${v.phase}`}>
        {v.phase === "ANSWER" && <Answer room={room} v={v} me={me} name={name} deadline={s.deadline} offset={offset} />}
        {v.phase === "BET" && <Bet room={room} v={v} me={me} name={name} deadline={s.deadline} offset={offset} />}
        {v.phase === "REVEAL" && <Reveal room={room} v={v} me={me} name={name} deadline={s.deadline} offset={offset} />}
      </PhaseTransition>
    </main>
  );
}

/** 数字滚动：从上一个值滚到新值。 */
function useCount(target: number, ms = 700) {
  const [v, setV] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const start = performance.now(), a = from.current;
    if (a === target) return;
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / ms);
      const e = 1 - Math.pow(1 - k, 3);
      setV(a + (target - a) * e);
      if (k < 1) raf = requestAnimationFrame(step);
      else from.current = target;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return v;
}
function Rolling({ value, digits = 0 }: { value: number; digits?: number }) {
  const v = useCount(value);
  return <>{v.toLocaleString("zh-CN", { maximumFractionDigits: digits, minimumFractionDigits: 0 })}</>;
}
const sizeFor = (text: string, base: number) => (text.length <= 7 ? base : Math.max(18, Math.round(base * 7 / text.length)));

function Keypad({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const press = (k: string) => {
    feel("tap");
    if (k === "⌫") return onChange(value.slice(0, -1));
    if (k === "C") return onChange("");
    if (k === "." && (value.includes(".") || !value)) return;
    if (value.replace(".", "").length >= 12) return;
    if (k !== "." && value === "0") return onChange(k);
    onChange(value + k);
  };
  return (
    <div className="ww-keypad" role="group" aria-label="数字键盘">
      {["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "⌫"].map((k) => (
        <button key={k} type="button" className={k === "⌫" ? "fn" : k === "." ? "fn" : ""} onClick={() => press(k)} onContextMenu={(e) => { e.preventDefault(); if (k === "⌫") onChange(""); }} aria-label={k === "⌫" ? "删除" : k === "." ? "小数点" : k}>{k}</button>
      ))}
    </div>
  );
}

function SwapButton({ room, v, me }: { room: Room; v: View; me: number }) {
  const left = v.swapsLeft[me];
  return (
    <button className="ww-swap" disabled={room.pending || left <= 0} onClick={() => { feel("tap"); room.act({ type: "SKIP" }); }}>
      {left > 0 ? `这题玩过了，换一题（还剩 ${left} 次）` : "本局换题次数用完了"}
    </button>
  );
}

function Answer({ room, v, me, name, deadline, offset }: { room: Room; v: View; me: number; name: (i: number) => string; deadline: number | null; offset: number }) {
  const [text, setText] = useState("");
  const waiting = v.players.map((_, i) => i).filter((i) => !v.answered[i]);
  const shown = text ? Number(text.endsWith(".") ? text.slice(0, -1) : text).toLocaleString("zh-CN", { maximumFractionDigits: 3 }) + (text.endsWith(".") ? "." : "") : "";
  const send = async () => {
    const value = Number(text);
    if (!text || !Number.isFinite(value)) return;
    if (await room.act({ type: "ANSWER", value })) { feel("submit"); setText(""); }
  };
  if (v.myAnswer !== null)
    return (
      <section className="ww-wait">
        <div className="ww-answer-card flipped"><span>你的答案</span><b style={{ fontSize: sizeFor(fmt(v.myAnswer), 38) }}>{fmt(v.myAnswer)}</b>{v.question.u && <small>{v.question.u}</small>}</div>
        <ul className="ww-waitlist">
          {v.players.map((_, i) => <li key={i} className={v.answered[i] ? "on" : ""}><span className="ww-chip-dot" style={{ background: COLORS[i] }} />{name(i)}<em>{v.answered[i] ? "写好了" : "思考中…"}</em></li>)}
        </ul>
        <p>还差 {waiting.length} 人 <Countdown deadline={deadline} offset={offset} /></p>
        <SwapButton room={room} v={v} me={me} />
      </section>
    );
  return (
    <section className="ww-act">
      <div className="ww-act-head"><b>写下你的答案</b><Countdown deadline={deadline} offset={offset} /></div>
      <div className={"ww-answer-card" + (text ? " has" : "")} aria-live="polite">
        <b className="ww-entry" style={{ fontSize: sizeFor(shown || "0", 40) }}>{shown || <span className="ph">0</span>}<i className="ww-caret" /></b>
        {v.question.u && <span className="ww-unit">{v.question.u}</span>}
      </div>
      <Keypad value={text} onChange={setText} />
      <button className="ww-primary wide" disabled={room.pending || !text || text === "."} onClick={send}>亮出答案</button>
      <SwapButton room={room} v={v} me={me} />
    </section>
  );
}

function Mat({ v, me, name, onPick, highlight }: { v: View; me: number; name: (i: number) => string; onPick?: (slot: number) => void; highlight?: number | null }) {
  // 竖着摆：最上面是「全部太大」，往下答案从小到大
  return (
    <ol className="ww-mat">
      {v.slots.map((sl, i) => {
        const empty = i > 0 && !sl.seats.length;
        if (empty) return null;
        const markers = v.bets.flatMap((bs, p) => bs.map((b, k) => (b && b.slot === i ? { p, k, extra: b.extra } : null))).filter((x): x is { p: number; k: number; extra: number } => !!x);
        return (
          <li key={i} style={{ ["--d" as string]: i * 60 + "ms" }} className={"ww-slot odds-" + ODDS[i] + (i === 0 ? " too-high" : "") + (highlight === i ? " win" : "") + (highlight !== undefined && highlight !== null && highlight !== i ? " lose" : "") + (onPick ? " pickable" : "")}>
            <button disabled={!onPick} onClick={() => onPick?.(i)}>
              <span className="ww-odds"><b>{ODDS[i]}</b><small>赔 1</small></span>
              <span className="ww-slot-main">
                {i === 0 ? <b className="ww-slot-value th">全部太大</b> : <b className="ww-slot-value" style={{ fontSize: sizeFor(fmt(sl.value), 24) }}>{fmt(sl.value)}</b>}
                <small>{i === 0 ? "正确答案比所有答案都小" : sl.seats.map((s) => name(s) + (s === me ? "（我）" : "")).join("、")}</small>
              </span>
              <span className="ww-markers">
                {markers.map((m) => (
                  <i key={m.p + "-" + m.k} className={"ww-marker" + (m.p === me ? " mine" : "")} style={{ background: COLORS[m.p] }} title={name(m.p)}>
                    {nameInitial(name(m.p))}{m.extra > 0 && <sup>+{m.extra}</sup>}
                  </i>
                ))}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

function Bet({ room, v, me, name, deadline, offset }: { room: Room; v: View; me: number; name: (i: number) => string; deadline: number | null; offset: number }) {
  const mine = v.bets[me] ?? [null, null];
  const [sel, setSel] = useState(0);
  const done = v.done[me];
  const stake = mine.reduce((t, b) => t + (b?.extra ?? 0), 0);
  const free = Math.max(0, v.chips[me]) - stake;
  const send = (bets: (WWBet | null)[]) => room.act({ type: "BET", bets });
  const pick = (slot: number) => {
    feel("select");
    const next = [...mine];
    next[sel] = { slot, extra: mine[sel]?.extra ?? 0 };
    send(next);
    if (sel === 0 && !mine[1]) setSel(1);
  };
  const bump = (k: number, d: number) => {
    const b = mine[k];
    if (!b) return;
    const next = [...mine];
    next[k] = { slot: b.slot, extra: Math.max(0, b.extra + d) };
    send(next);
  };
  const label = (b: WWBet | null) => (!b ? "还没放" : b.slot === 0 ? "全部太大" : fmt(v.slots[b.slot].value));
  const waiting = v.players.map((_, i) => i).filter((i) => !v.done[i]);
  return (
    <section className="ww-bet">
      <div className="ww-act-head"><b>{done ? "等其他人下注…" : "押你觉得对的答案"}</b><Countdown deadline={deadline} offset={offset} /></div>
      <Mat v={v} me={me} name={name} onPick={done ? undefined : pick} />
      {!done ? (
        <div className="ww-mybets">
          {[0, 1].map((k) => (
            <div key={k} className={"ww-mybet" + (sel === k ? " sel" : "")} onClick={() => setSel(k)} role="button" aria-pressed={sel === k}>
              <i className="ww-marker big mine" style={{ background: COLORS[me] }}>{k === 0 ? "A" : "B"}</i>
              <span className="ww-mybet-where"><small>标记 {k === 0 ? "A" : "B"}</small><b>{label(mine[k])}</b>{mine[k] && <em>{ODDS[mine[k]!.slot]} 赔 1</em>}</span>
              {v.qn > 0 && mine[k] ? (
                <span className="ww-extra" onClick={(e) => e.stopPropagation()}>
                  <button disabled={room.pending || !mine[k]!.extra} onClick={() => bump(k, -1)} aria-label="减少筹码">−</button>
                  <b>+{mine[k]!.extra}</b>
                  <button disabled={room.pending || free <= 0} onClick={() => bump(k, 1)} aria-label="增加筹码">+</button>
                </span>
              ) : v.qn === 0 ? <small className="ww-note">第 1 题不能加筹码</small> : null}
            </div>
          ))}
          <p className="ww-hint">{sel === 0 ? "点上面的格子放标记 A" : "点上面的格子放标记 B"}{v.qn > 0 ? ` · 可用筹码 ${free}` : ""}</p>
          <button className={"ww-primary wide tap" + (!room.pending ? " feel-can-act" : "")} disabled={room.pending} onClick={() => { feel("submit"); room.act({ type: "DONE_BET" }); }}>{room.pending ? "提交中…" : mine[0] || mine[1] ? "下注完毕" : "这题不押"}</button>
        </div>
      ) : (
        <p className="ww-hint center">还差 {waiting.map(name).join("、")}</p>
      )}
    </section>
  );
}

function Reveal({ room, v, me, name, deadline, offset }: { room: Room; v: View; me: number; name: (i: number) => string; deadline: number | null; offset: number }) {
  const ready = v.ready.includes(me);
  const win = v.winSlot ?? 0;
  const authors = win > 0 ? v.slots[win].seats : [];
  const order = v.players.map((_, i) => i).sort((a, b) => v.gains[b] - v.gains[a]);
  return (
    <section className="ww-reveal">
      <div className="ww-truth">
        <span>正确答案</span>
        <b style={{ fontSize: sizeFor(fmt(v.question.a), 46) }}><Rolling value={v.question.a ?? 0} digits={3} /><small>{v.question.u}</small></b>
        <em>{win === 0 ? "所有答案都太大了！「全部太大」赔 6" : `最接近的是 ${fmt(v.slots[win].value)} · ${ODDS[win]} 赔 1`}</em>
      </div>
      <Mat v={v} me={me} name={name} highlight={win} />
      <ul className="ww-gains">
        {order.map((i) => (
          <li key={i} className={(i === me ? "me " : "") + (v.gains[i] > 0 ? "up" : v.gains[i] < 0 ? "down" : "")}>
            <span className="ww-chip-dot" style={{ background: COLORS[i] }} />
            <span>{name(i)}{authors.includes(i) && <small> 答案最接近 +{BONUS}</small>}</span>
            <b>{v.gains[i] > 0 ? "+" : ""}<Rolling value={v.gains[i]} /></b>
          </li>
        ))}
      </ul>
      <button className="ww-primary wide" disabled={ready || room.pending} onClick={() => room.act({ type: "NEXT" })}>
        {ready ? `等其他人（${v.ready.length}/${v.players.length}）` : v.qn + 1 >= v.total ? "看最终结果" : "下一题"} <Countdown deadline={deadline} offset={offset} />
      </button>
    </section>
  );
}

function Final({ room, v, me, host, name }: { room: Room; v: View; me: number; host: boolean; name: (i: number) => string }) {
  const order = v.players.map((_, i) => i).sort((a, b) => v.chips[b] - v.chips[a]);
  const top = v.chips[order[0]];
  const winners = order.filter((i) => v.chips[i] === top);
  const rank = (i: number) => 1 + order.filter((j) => v.chips[j] > v.chips[i]).length;
  const won = winners.includes(me);
  useEffect(() => { feel(won ? "win" : "lose"); }, []);
  const st = v.stats!;
  const best = (f: (i: number) => number) => {
    const all = v.players.map((_, i) => i);
    const m = Math.max(...all.map(f));
    return m > 0 ? all.filter((i) => f(i) === m) : [];
  };
  const titles = [
    { t: "百科全书", d: "答案最接近的次数最多", who: best((i) => st[i].closest), n: (i: number) => st[i].closest + " 次" },
    { t: "赌神", d: "单注赢得最多", who: best((i) => st[i].bestWin), n: (i: number) => "+" + st[i].bestWin },
    { t: "眼光毒辣", d: "押中的次数最多", who: best((i) => st[i].betWins), n: (i: number) => st[i].betWins + " 次" },
  ].filter((x) => x.who.length);
  const podium = [order[1], order[0], order[2]].filter((x) => x !== undefined);
  return (
    <main className="ww-app ww-final">
      <div className="ww-rays" aria-hidden="true" />
      <header className="ww-top"><a className="ww-back inline" href="/">‹</a><div className="ww-qno">最终结算</div><div /></header>
      <section className="ww-crown feel-win-celebrate">
        <p>{won ? "恭喜你，赢走了全场！" : "本局赢家"}</p>
        <h2>{winners.map(name).join("、")}</h2>
      </section>
      <section className="ww-podium">
        {podium.map((i) => (
          <div key={i} className={"ww-pod r" + rank(i) + (i === me ? " me" : "")}>
            <span className="ww-chip-stack" aria-hidden="true">{Array.from({ length: rank(i) === 1 ? 5 : rank(i) === 2 ? 3 : 2 }, (_, k) => <i key={k} style={{ background: COLORS[i] }} />)}</span>
            <b className="ww-pod-name">{name(i)}</b>
            <span className="ww-pod-score">{v.chips[i]}</span>
            <div className="ww-pod-step">{rank(i)}</div>
          </div>
        ))}
      </section>
      {titles.length > 0 && (
        <ul className="ww-titles">
          {titles.map((x) => <li key={x.t}><b>{x.t}</b><span>{x.who.map(name).join("、")}</span><small>{x.d} · {x.n(x.who[0])}</small></li>)}
        </ul>
      )}
      <table className="ww-table">
        <thead><tr><th>名次</th><th>玩家</th><th>最接近</th><th>押中</th><th>总分</th></tr></thead>
        <tbody className="feel-stagger">
          {order.map((i, idx) => (
            <tr key={i} style={staggerStyle(idx)} className={i === me ? "me" : ""}>
              <td><span className="ww-rank">{rank(i)}</span></td>
              <td><span className="ww-chip-dot" style={{ background: COLORS[i] }} />{name(i)}</td>
              <td>{st[i].closest}</td>
              <td>{st[i].betWins}</td>
              <td><b>{v.chips[i]}</b></td>
            </tr>
          ))}
        </tbody>
      </table>
      <details className="ww-card ww-history">
        <summary>回看 {v.history.length} 道题</summary>
        <ol>
          {v.history.map((h, i) => (
            <li key={i}>
              <span>{h.q}</span>
              <b>答案 {fmt(h.a)} {h.u}</b>
              <em>{h.win === null ? "全部太大" : `最接近：${fmt(h.win)}（${h.winners.map(name).join("、")}）`}</em>
            </li>
          ))}
        </ol>
      </details>
      <div className="ww-dock">
        {host && <button className="ww-primary" disabled={room.pending} onClick={() => room.act({ type: "REMATCH" })}>再来一局</button>}
        <a className="ww-secondary as-btn" href="/">回大厅</a>
      </div>
      {!host && <p className="ww-hint center">等房主开下一局</p>}
    </main>
  );
}
