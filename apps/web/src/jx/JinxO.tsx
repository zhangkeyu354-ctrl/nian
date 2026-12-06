import { tokenRoomView } from "../TokenRoomLifecycle.tsx";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSeenSync } from "../seen.ts";
import { HostKickList } from "../KickButton.tsx";
import { feel } from "../drawing/feel.ts";
import { RollingNumber, staggerStyle, toast, useRoomErrorToast, useTurnAlert } from "../feel/index.ts";
import type { JXSnapshot } from "../../../../packages/shared/src/jx-protocol.ts";
import { ROW_BONUS, COL_BONUS, MAX_ANSWER_LEN } from "../../../../packages/jinxo/src/index.ts";
import { useJXRoom } from "./jx-net.ts";
import "./jx.css";

type View = NonNullable<JXSnapshot["view"]>;
type Cell = View["boards"][number][number];
const storage = {
  get: (k: string) => { try { return localStorage.getItem(k) ?? ""; } catch { return ""; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} },
};

export function JinxO(credentials: { code?: string; token?: string } = {}) {
  const room = useJXRoom(credentials);
  useRoomErrorToast(room.error);
  const s = room.snapshot;
  useSeenSync("jx", { code: s?.code, seated: s?.mySeat != null, inGame: !!s?.view && s.view.phase !== "FINISHED" }, [s?.view?.card?.id], (ids) => room.act({ type: "SEEN", ids }));
  const [name, setName] = useState(() => storage.get("jx:name"));
  const [code, setCode] = useState(() => new URLSearchParams(location.search).get("room")?.toUpperCase() ?? "");
  const remember = (n: string) => { setName(n); storage.set("jx:name", n); };

  if (!s || s.mySeat === null) {
    return tokenRoomView(room, "jx", !!credentials.code, "jx-primary", (
      <main className="jx-app jx-entry">
        <a className="jx-back" href="/">‹ 大厅</a>
        <header className="jx-brand">
          <Logo />
          <p>TIME TO SYNC OR SINK · 4–8 人文字联想</p>
        </header>
        <section className="jx-card jx-form">
          <label>
            昵称
            <input value={name} maxLength={12} onChange={(e) => remember(e.target.value)} placeholder="你的名字" />
          </label>
          {s && s.mySeat === null ? (
            <button className="jx-primary" disabled={room.pending} onClick={() => room.claim(name)}>入座 {s.code}</button>
          ) : (
            <>
              <button className="jx-primary" disabled={room.pending} onClick={() => room.create(name)}>创建房间</button>
              <div className="jx-join">
                <input value={code} maxLength={4} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="房间号" />
                <button disabled={room.pending || code.length !== 4} onClick={() => room.join(code, name)}>加入</button>
              </div>
            </>
          )}
          {room.error && <p className="jx-error">{room.error}</p>}
        </section>
        <Rules />
      </main>
    ));
  }
  return tokenRoomView(room, "jx", !!credentials.code, "jx-primary", s.view ? <Game room={room} s={s} v={s.view} /> : <Lobby room={room} s={s} />, ".jx-top, .jx-brand.small");
}

function Logo({ small }: { small?: boolean }) {
  return (
    <h1 className={"jx-logo" + (small ? " small" : "")} aria-label="JinxO">
      <span className="jx-logo-plate"><b>JINX</b><i><em>O</em></i></span>
    </h1>
  );
}

function Rules() {
  return (
    <details className="jx-card jx-rules">
      <summary>怎么玩</summary>
      <ol>
        <li>每人一张 3×3 答题板，一局三轮。每轮选三个话题，每个话题每人写 <b>3 个答案</b>，填进任意空格，写满 9 格。</li>
        <li>答案尽量短（两个词以内，品牌、地名不限），同一张板上不能写重复的答案。</li>
        <li>写满后轮流喊出自己的一个答案，大家看自己板上有没有一样的：
          <ul>
            <li><b>没人一样</b>：喊的人这格划叉，0 分。</li>
            <li><b>正好一个人一样</b>：两人都圈上并点亮星星，这就是 <b>JinxO</b>！</li>
            <li><b>好几个人一样</b>：所有一样的人都圈上。</li>
          </ul>
        </li>
        <li>字完全一样会自动判撞。叫法不同但指同一个东西（番茄/西红柿、小/微小）可以自己认领；大类和小类不算（奶酪/切达奶酪）。有人质疑就大家投票，平票算撞。</li>
        <li>已经喊过的答案这一轮不能再喊。有人的板全部标完，本轮立刻结束。</li>
        <li>计分：每个圈 1 分，每颗星再加 2 分；整行全圈加分（上→下 {ROW_BONUS.join("/")}），整列全圈加分（左→右 {COL_BONUS.join("/")}）。</li>
        <li>上一轮分最低的人下一轮先喊。三轮总分最高的人获胜。</li>
      </ol>
    </details>
  );
}

function Lobby({ room, s }: { room: ReturnType<typeof useJXRoom>; s: JXSnapshot }) {
  const me = s.players[s.mySeat!];
  const host = s.hostId === me.id;
  const full = s.players.length === s.settings.count;
  const allReady = full && s.players.every((p) => p.ready);
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = location.origin + "/?game=jx&room=" + s.code;
    try { await navigator.clipboard.writeText(url); setCopied(true); toast("已复制邀请链接", "success"); setTimeout(() => setCopied(false), 1500); } catch {}
  };
  return (
    <main className="jx-app">
      <a className="jx-back" href="/">‹ 大厅</a>
      <header className="jx-brand small">
        <Logo small />
        <button className="jx-code" onClick={share}><span>房间号</span><b>{s.code}</b><small>{copied ? "已复制链接" : "点击复制邀请链接"}</small></button>
      </header>
      <section className="jx-card">
        <div className="jx-row-head">
          <h2>座位 {s.players.length}/{s.settings.count}</h2>
          {host && (
            <div className="jx-stepper">
              <button disabled={s.settings.count <= Math.max(4, s.players.length)} onClick={() => room.act({ type: "SET_SETTINGS", count: s.settings.count - 1 })} aria-label="减少人数"><i className="jx-ico minus" /></button>
              <span>{s.settings.count} 人</span>
              <button disabled={s.settings.count >= 8} onClick={() => room.act({ type: "SET_SETTINGS", count: s.settings.count + 1 })} aria-label="增加人数"><i className="jx-ico plus" /></button>
            </div>
          )}
        </div>
        <ul className="jx-seats">
          {Array.from({ length: s.settings.count }, (_, i) => {
            const p = s.players[i];
            return (
              <li key={i} className={p ? (p.ready ? "ready" : "") : "empty"}>
                <span className="jx-seat-no">{i + 1}</span>
                <span className="jx-seat-name">{p ? p.name : "等待加入"}{p?.id === s.hostId && <em>房主</em>}{p && p.id === me.id && <em className="me">我</em>}</span>
                {p && <span className="jx-seat-state">{p.ready ? "已准备" : p.connected ? "未准备" : "离线"}</span>}
                {p && p.id !== me.id && <button className="jx-ghost" onClick={() => room.act({ type: "SWAP_SEAT", target: i })}>换座</button>}
              </li>
            );
          })}
        </ul>
        {host && <HostKickList players={s.players} me={me.id} onKick={(id) => room.act({ type: "KICK", target: s.players.findIndex((p) => p.id === id) })} />}
      </section>
      <div className="jx-dock">
        <button className={me.ready ? "jx-secondary" : "jx-primary"} disabled={room.pending} onClick={() => room.act({ type: "READY" })}>{me.ready ? "取消准备" : "准备"}</button>
        {host && <button className="jx-primary" disabled={!allReady || room.pending} onClick={() => room.act({ type: "START" })}>{allReady ? "开始" : full ? "等大家准备" : "人还没齐"}</button>}
        <button className="jx-ghost" onClick={() => room.act({ type: "LEAVE" }).then(() => (location.href = "/"))}>离开</button>
      </div>
      {room.error && <p className="jx-error">{room.error}</p>}
      <Rules />
    </main>
  );
}

const phaseTitle: Record<View["phase"], string> = {
  CHOOSE: "选话题", WRITE: "写答案", CALL: "轮流喊", MATCH: "对一对", VOTE: "算不算？", ROUND_END: "本轮结算", FINISHED: "最终结算",
};

function Game({ room, s, v }: { room: ReturnType<typeof useJXRoom>; s: JXSnapshot; v: View }) {
  const me = s.mySeat!;
  const name = (i: number) => v.players[i]?.name ?? "";
  const host = s.hostId === s.players[me]?.id;
  const isMyTurn = (v.phase === "CHOOSE" && v.chooser === me) || (v.phase === "CALL" && v.active === me);
  useTurnAlert(isMyTurn);
  const lastCall = useRef(0);
  useEffect(() => {
    const n = v.history.length;
    if (n > lastCall.current) {
      const o = v.history[n - 1]?.outcome;
      feel(o === "jinx" ? "win" : o === "none" ? "lose" : "stamp");
    }
    lastCall.current = n;
  }, [v.history.length]);
  useEffect(() => {
    if ((v.phase === "CALL" && v.active === me) || (v.phase === "CHOOSE" && v.chooser === me)) feel("turn");
  }, [v.phase, v.active, v.chooser]);
  return (
    <main className={"jx-app jx-game phase-" + v.phase.toLowerCase()}>
      <header className="jx-top">
        <a className="jx-back inline" href="/">‹</a>
        <div className="jx-round">第 {v.round}/3 轮 · {phaseTitle[v.phase]}</div>
        <div className="jx-total">{v.phase === "ROUND_END" || v.phase === "FINISHED" ? <>总 <b>{v.totals[me]}</b></> : <>本轮 <b>{v.live[me].total}</b><small> · 总 {v.totals[me] + v.live[me].total}</small></>}</div>
      </header>
      <TopicStrip v={v} />
      {room.error && <p className="jx-error" onClick={() => room.setError("")}>{room.error}</p>}
      <Burst v={v} name={name} me={me} />
      {v.phase === "CHOOSE" && <Choose room={room} v={v} me={me} name={name} />}
      {v.phase === "WRITE" && <Write room={room} v={v} me={me} name={name} />}
      {(v.phase === "CALL" || v.phase === "MATCH" || v.phase === "VOTE") && <Reveal room={room} v={v} me={me} name={name} deadline={s.deadline} />}
      {(v.phase === "ROUND_END" || v.phase === "FINISHED") && <RoundEnd room={room} v={v} me={me} name={name} host={host} deadline={s.deadline} />}
    </main>
  );
}

function Burst({ v, name, me }: { v: View; name: (i: number) => string; me: number }) {
  const [show, setShow] = useState<null | { a: string; b: string; text: string; mine: boolean }>(null);
  const seen = useRef(v.history.length);
  useEffect(() => {
    if (v.history.length > seen.current) {
      const c = v.history[v.history.length - 1];
      if (c?.outcome === "jinx") {
        const other = c.claims[0]?.seat ?? c.seat;
        setShow({ a: name(c.seat), b: name(other), text: c.text, mine: c.seat === me || other === me });
        const t = setTimeout(() => setShow(null), 1900);
        seen.current = v.history.length;
        return () => clearTimeout(t);
      }
    }
    seen.current = v.history.length;
  }, [v.history.length]);
  if (!show) return null;
  return (
    <div className={"jx-burst" + (show.mine ? " mine" : "")} role="status">
      <div className="jx-burst-star">
        <b>JINX<i>O</i>!</b>
        <span>「{show.text}」</span>
        <small>{show.a} × {show.b} · 各 +3</small>
      </div>
    </div>
  );
}

function Countdown({ deadline, offset }: { deadline: number | null; offset: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, []);
  if (!deadline) return null;
  const left = Math.max(0, Math.ceil((deadline - (now + offset)) / 1000));
  return <span className={"jx-timer" + (left <= 5 ? " low" : "")}>{left}s</span>;
}

function TopicStrip({ v }: { v: View }) {
  return (
    <ol className="jx-topics">
      {[0, 1, 2].map((i) => (
        <li key={i} className={"t" + i + (i === v.topicIndex && (v.phase === "CHOOSE" || v.phase === "WRITE") ? " now" : "")}>
          <span>{i + 1}</span>{v.topics[i] ?? "—"}
        </li>
      ))}
    </ol>
  );
}

function Board({ cells, select, picked, highlight, compact, label }: {
  cells: Cell[];
  select?: (i: number) => void;
  picked?: Set<number> | number | null;
  highlight?: Set<number>;
  compact?: boolean;
  label?: string;
}) {
  const isPicked = (i: number) => (picked instanceof Set ? picked.has(i) : picked === i);
  return (
    <div className={"jx-board" + (compact ? " compact" : "")} aria-label={label}>
      <div className="jx-grid">
        {cells.map((c, i) => {
          const hidden = c && "hidden" in c && c.hidden;
          const cls = ["jx-cell", c ? "t" + c.topic : "empty", c?.mark ?? "", c?.star ? "star" : "", isPicked(i) ? "picked" : "", highlight?.has(i) ? "hot" : "", select ? "tap" : ""].join(" ");
          return (
            <button key={i} className={cls} disabled={!select} onClick={() => select?.(i)}>
              {c?.star && <i className="jx-star" aria-label="JinxO 星" />}
              <span className={"jx-cell-text" + (c && !hidden ? ([...c.text].length > 6 ? " xs" : [...c.text].length > 3 ? " sm" : "") : "")}>{c ? (hidden ? "" : c.text) : ""}</span>
              {c?.mark === "circle" && <i className="jx-ring" />}
              {c?.mark === "cross" && <i className="jx-x" />}
            </button>
          );
        })}
      </div>
      {!compact && (
        <>
          <div className="jx-bonus rows">{ROW_BONUS.map((b, i) => <span key={i}><b>{b}</b></span>)}</div>
          <div className="jx-bonus cols">{COL_BONUS.map((b, i) => <span key={i}><b>{b}</b></span>)}</div>
        </>
      )}
    </div>
  );
}

function Choose({ room, v, me, name }: { room: ReturnType<typeof useJXRoom>; v: View; me: number; name: (i: number) => string }) {
  const mine = v.chooser === me;
  return (
    <section className="jx-stage">
      <p className="jx-hint">{mine ? "从这张卡里挑一个话题" : `${name(v.chooser)} 正在挑第 ${v.topicIndex + 1} 个话题`}</p>
      <div className="jx-topic-card">
        {v.card?.topics.map((t, i) => (
          <button key={i} className={"c" + i} disabled={!mine || room.pending} onClick={() => { feel("select"); room.act({ type: "CHOOSE_TOPIC", index: i }); }}>
            {t}
          </button>
        ))}
      </div>
      {mine && (
        <button className="jx-swap" disabled={room.pending || v.swapsLeft[me] <= 0} onClick={() => { feel("tap"); room.act({ type: "REDRAW_TOPIC" }); }}>
          {v.swapsLeft[me] > 0 ? `这几个都玩过，换一张（还剩 ${v.swapsLeft[me]} 次）` : "本局换卡次数用完了"}
        </button>
      )}
      <Board cells={v.boards[me]} label="我的答题板" />
    </section>
  );
}

function Write({ room, v, me, name }: { room: ReturnType<typeof useJXRoom>; v: View; me: number; name: (i: number) => string }) {
  const done = v.submitted.includes(me);
  const [slots, setSlots] = useState<{ cell: number; text: string }[]>([]);
  const [focus, setFocus] = useState<number | null>(null);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  useEffect(() => { setSlots([]); setFocus(null); }, [v.topicIndex, v.round]);
  const cells = useMemo(() => {
    const b = v.boards[me].slice();
    slots.forEach((s) => (b[s.cell] = { text: s.text || "…", topic: v.topicIndex, mark: "open", star: false }));
    return b;
  }, [v.boards, slots]);
  const tap = (i: number) => {
    if (done || v.boards[me][i]) return;
    const at = slots.findIndex((s) => s.cell === i);
    if (at >= 0) { setFocus(at); inputs.current[at]?.focus(); return; }
    if (slots.length >= 3) return;
    feel("tap");
    setSlots([...slots, { cell: i, text: "" }]);
    setFocus(slots.length);
    setTimeout(() => inputs.current[slots.length]?.focus(), 30);
  };
  const ready = slots.length === 3 && slots.every((s) => s.text.trim());
  const dup = (() => { const seen = new Set(v.boards[me].filter(Boolean).map((c) => c!.text.trim())); for (const x of slots) { const t = x.text.trim(); if (t && seen.has(t)) return t; seen.add(t); } return ""; })();
  const submit = () => { if (!ready || dup || room.pending) return; feel("submit"); room.act({ type: "SUBMIT", answers: slots.map((s) => ({ cell: s.cell, text: s.text.trim() })) }); };
  const waiting = v.players.map((_, i) => i).filter((i) => !v.submitted.includes(i));
  return (
    <section className="jx-stage">
      <div className="jx-now-topic"><small>第 {v.topicIndex + 1} 个话题</small><h2>{v.topics[v.topicIndex]}</h2></div>
      {done ? (
        <p className="jx-hint">已交，等 {waiting.map(name).join("、")}</p>
      ) : (
        <p className="jx-hint">点 3 个空格写答案 · 位置影响整行整列加分</p>
      )}
      <Board cells={cells} select={done ? undefined : tap} picked={focus !== null ? slots[focus]?.cell ?? null : null} label="我的答题板" />
      {!done && (
        <div className="jx-inputs">
          {[0, 1, 2].map((k) => {
            const s = slots[k];
            return (
              <label key={k} className={!s ? "off" : focus === k ? "on" : ""}>
                <span>{s ? "第 " + (s.cell + 1) + " 格" : "点格子"}</span>
                <input
                  ref={(el) => { inputs.current[k] = el; }}
                  disabled={!s}
                  value={s?.text ?? ""}
                  maxLength={MAX_ANSWER_LEN}
                  placeholder={s ? "写一个答案" : ""}
                  onFocus={() => setFocus(k)}
                  onChange={(e) => setSlots(slots.map((x, j) => (j === k ? { ...x, text: e.target.value } : x)))}
                  enterKeyHint={k === 2 ? "done" : "next"}
                  onKeyDown={(e) => { if (e.key !== "Enter") return; if (k < 2 && slots[k + 1]) inputs.current[k + 1]?.focus(); else if (ready) submit(); }}
                />
                {s && <button className="jx-ghost" onClick={() => { setSlots(slots.filter((_, j) => j !== k)); setFocus(null); }}>移走</button>}
              </label>
            );
          })}
          <button className="jx-primary wide" disabled={!ready || !!dup || room.pending} onClick={submit}>
            {dup ? `「${dup}」板上已经有了` : ready ? "交卷" : `还差 ${3 - slots.filter((x) => x.text.trim()).length} 个`}
          </button>
        </div>
      )}
      <Progress v={v} name={name} />
    </section>
  );
}

function Progress({ v, name }: { v: View; name: (i: number) => string }) {
  return (
    <ul className="jx-people">
      {v.players.map((_, i) => (
        <li key={i} className={v.submitted.includes(i) ? "ok" : ""}>{name(i)}</li>
      ))}
    </ul>
  );
}

function Reveal({ room, v, me, name, deadline }: { room: ReturnType<typeof useJXRoom>; v: View; me: number; name: (i: number) => string; deadline: number | null }) {
  const [pick, setPick] = useState<number | null>(null);
  const [claimMode, setClaimMode] = useState(false);
  const call = v.call;
  useEffect(() => { setPick(null); setClaimMode(false); }, [v.active, call?.text, v.history.length]);
  const myTurn = v.phase === "CALL" && v.active === me;
  const callable = new Set(v.callable);
  const myClaim = call?.claims.find((k) => k.seat === me);
  const responded = !!call && (call.seat === me || call.done.includes(me));
  const canClaim = v.phase === "MATCH" && call && call.seat !== me && !myClaim?.auto;
  const myOpen = new Set(v.boards[me].map((c, i) => (c && c.mark === "open" ? i : -1)).filter((i) => i >= 0));
  const last = v.history[v.history.length - 1];
  const select = myTurn
    ? (i: number) => { if (callable.has(i)) { feel("tap"); setPick(i); } }
    : canClaim && claimMode
      ? (i: number) => { if (myOpen.has(i)) { feel("tap"); setPick(i); } }
      : undefined;

  return (
    <section className="jx-stage">
      {call ? (
        <div className={"jx-call" + (call.seat === me ? " mine" : "")}>
          <small>{name(call.seat)} 喊出 <Countdown deadline={deadline} offset={room.offset.current} /></small>
          <h2>{call.text}</h2>
          <ul className="jx-claims">
            {call.claims.map((k) => {
              const contested = k.challengedBy.length > 0;
              const canVote = v.phase === "VOTE" && contested && k.seat !== me && !(me in k.votes);
              const yes = Object.values(k.votes).filter(Boolean).length, no = Object.values(k.votes).filter((x) => !x).length;
              const text = v.boards[k.seat][k.cell]?.text;
              return (
                <li key={k.seat} className={(k.auto ? "auto" : "manual") + (contested ? " contested" : "")}>
                  <b>{name(k.seat)}</b>
                  <span>{k.auto ? "一模一样" : `认领「${text}」`}</span>
                  {contested && <em>{v.phase === "VOTE" ? `算 ${yes} · 不算 ${no}` : "被质疑"}</em>}
                  {!k.auto && k.seat !== me && !contested && <button className="jx-ghost" onClick={() => room.act({ type: "CHALLENGE", target: k.seat })}>质疑</button>}
                  {canVote && (
                    <span className="jx-vote">
                      <button onClick={() => room.act({ type: "VOTE", target: k.seat, ok: true })}>算</button>
                      <button onClick={() => room.act({ type: "VOTE", target: k.seat, ok: false })}>不算</button>
                    </span>
                  )}
                </li>
              );
            })}
            {!call.claims.length && <li className="none">还没人认领</li>}
          </ul>
          <p className="jx-wait">
            {call.awaitConfirm
              ? call.seat === me ? "有人认领了叫法不同的答案，你看算不算？觉得不算可以点「质疑」" : `等 ${name(call.seat)} 确认；觉得不算可以点「质疑」`
              : v.phase === "VOTE"
              ? "有认领被质疑，大家投票：叫法不同但指同一个东西算；大类小类不算"
              : `等 ${v.players.map((_, i) => i).filter((i) => i !== call.seat && !call.done.includes(i)).map(name).join("、") || "结算"}`}
          </p>
        </div>
      ) : (
        <div className="jx-call idle">
          {last && <p className={"jx-last " + last.outcome}>{name(last.seat)}「{last.text}」{last.outcome === "jinx" ? "JinxO！" : last.outcome === "many" ? `${last.claims.length + 1} 人一样` : "没人一样"}</p>}
          <h2>{myTurn ? "轮到你喊了" : `轮到 ${name(v.active)} 喊`}</h2>
        </div>
      )}

      {myTurn && (
        <div className="jx-actions">
          {v.callable.length ? (
            <button className="jx-primary wide" disabled={pick === null || room.pending} onClick={() => { feel("submit"); room.act({ type: "CALL", cell: pick! }); }}>
              {pick === null ? "点亮着的格子选一个答案" : `喊出「${v.boards[me][pick]?.text}」`}
            </button>
          ) : (
            <button className="jx-primary wide" onClick={() => room.act({ type: "PASS_CALL" })}>没有能喊的了，跳过</button>
          )}
        </div>
      )}
      {v.phase === "MATCH" && call?.awaitConfirm && call.seat === me && (
        <div className="jx-actions"><button className="jx-primary wide" disabled={room.pending} onClick={() => { feel("stamp"); room.act({ type: "CONFIRM" }); }}>都算，结算</button></div>
      )}
      {canClaim && !responded && (
        <div className="jx-actions">
          {claimMode ? (
            <>
              <button className="jx-primary" disabled={pick === null} onClick={() => { feel("select"); room.act({ type: "CLAIM", cell: pick }); }}>{pick === null ? "点你板上那一格" : `认领「${v.boards[me][pick]?.text}」`}</button>
              <button className="jx-ghost" onClick={() => { setClaimMode(false); setPick(null); }}>返回</button>
            </>
          ) : (
            <>
              <button className="jx-secondary" onClick={() => setClaimMode(true)}>我有叫法不同的</button>
              <button className="jx-primary" onClick={() => room.act({ type: "CLAIM", cell: null })}>我没有</button>
            </>
          )}
        </div>
      )}
      {canClaim && responded && myClaim && !myClaim.auto && (
        <div className="jx-actions"><button className="jx-ghost" onClick={() => room.act({ type: "CLAIM", cell: null })}>撤回认领</button></div>
      )}

      <Board cells={v.boards[me]} select={select} picked={pick} highlight={myTurn ? callable : claimMode ? myOpen : undefined} label="我的答题板" />
      <Others v={v} me={me} name={name} />
    </section>
  );
}

function Others({ v, me, name }: { v: View; me: number; name: (i: number) => string }) {
  return (
    <div className="jx-others">
      {v.boards.map((b, i) =>
        i === me ? null : (
          <figure key={i} className={v.active === i && v.phase === "CALL" ? "active" : ""}>
            <Board cells={b} compact label={name(i) + " 的答题板"} />
            <figcaption>{name(i)} · {v.totals[i]}</figcaption>
          </figure>
        ),
      )}
    </div>
  );
}

function CountUp({ to, delay = 0 }: { to: number; delay?: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let raf = 0;
    const start = performance.now() + delay;
    const step = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - start) / 900));
      setN(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to]);
  return <>{n}</>;
}

function RoundEnd({ room, v, me, name, host, deadline }: { room: ReturnType<typeof useJXRoom>; v: View; me: number; name: (i: number) => string; host: boolean; deadline: number | null }) {
  const finished = v.phase === "FINISHED";
  const round = v.scores[v.scores.length - 1];
  const seats = v.players.map((_, i) => i);
  const [look, setLook] = useState(me);
  const best = Math.max(...v.totals);
  useEffect(() => { feel(finished ? (v.totals[me] === best ? "win" : "page") : "page"); }, [finished, v.round]);
  const last = v.lastCall;
  const reason = v.doneBy !== null ? `${name(v.doneBy)} 的答题板全部标完` : "大家都喊不出新答案了";
  const iReady = v.nextReady.includes(me);
  const waiting = seats.filter((i) => !v.nextReady.includes(i));

  if (finished) {
    const rank = [...seats].sort((a, b) => v.totals[b] - v.totals[a]);
    const place = (i: number) => 1 + seats.filter((j) => v.totals[j] > v.totals[i]).length;
    const sum = (i: number, k: "circles" | "stars" | "bonus" | "crosses") => v.scores.reduce((a, r) => a + (r[i][k] ?? 0), 0);
    const award = (title: string, desc: string, k: "circles" | "stars" | "bonus" | "crosses") => {
      const top = Math.max(...seats.map((i) => sum(i, k)));
      if (top <= 0) return null;
      return { title, desc: desc.replace("N", String(top)), who: seats.filter((i) => sum(i, k) === top).map(name).join("、") };
    };
    const awards = [
      award("心有灵犀王", "三轮共 N 次 JinxO", "stars"),
      award("大众嘴替", "三轮共被圈 N 次", "circles"),
      award("连线大师", "整行整列加分共 N 分", "bonus"),
      award("脑回路清奇", "三轮共 N 个答案没人一样", "crosses"),
    ].filter(Boolean) as { title: string; desc: string; who: string }[];
    const podium = [rank[1], rank[0], rank[2]].filter((i) => i !== undefined);
    return (
      <section className="jx-stage jx-final">
        <div className="jx-final-head feel-win-celebrate">
          <small>三轮结束</small>
          <h2>{seats.filter((i) => v.totals[i] === best).map(name).join("、")} 获胜！</h2>
        </div>
        <div className="jx-podium">
          {podium.map((i, k) => (
            <div key={i} className={"jx-step p" + place(i) + (i === me ? " me" : "")} style={{ animationDelay: `${[300, 0, 600][k]}ms` }}>
              <b className="jx-step-name">{name(i)}</b>
              <span className="jx-step-score"><CountUp to={v.totals[i]} delay={[300, 0, 600][k] + 300} /> 分</span>
              <i className="jx-step-block">{place(i)}</i>
            </div>
          ))}
        </div>
        <table className="jx-table">
          <thead>
            <tr><th>名次</th><th>玩家</th><th>第1轮</th><th>第2轮</th><th>第3轮</th><th>总分</th></tr>
          </thead>
          <tbody className="feel-stagger">
            {rank.map((i, k) => (
              <tr key={i} className={i === me ? "me" : ""} style={{ ...staggerStyle(k), animationDelay: `${900 + k * 90}ms` }}>
                <td>{place(i)}</td><td>{name(i)}</td>
                {v.scores.map((r, j) => <td key={j}>{r[i].total}</td>)}
                <td><b><RollingNumber value={v.totals[i]} /></b></td>
              </tr>
            ))}
          </tbody>
        </table>
        {awards.length > 0 && (
          <ul className="jx-awards">
            {awards.map((a, k) => (
              <li key={a.title} style={{ animationDelay: `${1300 + k * 150}ms` }}>
                <b>{a.title}</b><span>{a.who}</span><small>{a.desc}</small>
              </li>
            ))}
          </ul>
        )}
        <details className="jx-card jx-lastboards">
          <summary>看第 3 轮大家的答题板</summary>
          <div className="jx-chips">{seats.map((i) => <button key={i} className={i === look ? "on" : ""} onClick={() => setLook(i)}>{name(i)}</button>)}</div>
          <Board cells={v.boards[look]} label={name(look) + " 的答题板"} />
        </details>
        <div className="jx-actions">
          {host ? <button className="jx-primary" onClick={() => room.act({ type: "REMATCH" })}>再来一局</button> : <p className="jx-hint">等房主开下一局</p>}
          <a className="jx-secondary jx-linkbtn" href="/">回大厅</a>
        </div>
      </section>
    );
  }

  const order = [...seats].sort((a, b) => round[b].total - round[a].total);
  return (
    <section className="jx-stage jx-roundend">
      <div className="jx-round-banner">
        <small>第 {v.round} 轮结束</small>
        <h2>{reason}</h2>
        {last && <p>最后一喊：{name(last.seat)}「{last.text}」{last.outcome === "jinx" ? "JinxO！" : last.outcome === "many" ? `${last.claims.length + 1} 人一样` : "没人一样"}</p>}
      </div>
      <table className="jx-table">
        <thead>
          <tr><th>玩家</th><th>圈</th><th>星</th><th>叉</th><th>加分</th><th>本轮</th><th>总分</th></tr>
        </thead>
        <tbody>
          {order.map((i, k) => (
            <tr key={i} className={(i === me ? "me " : "") + (i === look ? "look" : "")} style={{ animationDelay: `${k * 90}ms` }} onClick={() => setLook(i)}>
              <td>{name(i)}{v.nextReady.includes(i) && <em className="jx-ok">✓</em>}</td><td>{round[i].circles}</td><td>{round[i].stars}</td><td>{round[i].crosses ?? 0}</td><td>{round[i].bonus}</td><td><b>{round[i].total}</b></td><td>{v.totals[i]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="jx-hint">点一行看那个人的答题板 · 第 {v.round + 1} 轮由本轮最低分的人先喊</p>
      <Board cells={v.boards[look]} label={name(look) + " 的答题板"} />
      <div className="jx-actions">
        {iReady ? (
          <p className="jx-hint">等 {waiting.map(name).join("、")} 看完 <Countdown deadline={deadline} offset={room.offset.current} /></p>
        ) : (
          <button className="jx-primary wide" disabled={room.pending} onClick={() => { feel("submit"); room.act({ type: "NEXT_ROUND" }); }}>看完了，开始第 {v.round + 1} 轮（{v.nextReady.length}/{v.players.length}）</button>
        )}
      </div>
    </section>
  );
}
