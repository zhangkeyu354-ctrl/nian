import React, { useEffect, useRef, useState } from "react";
import "./flip7.css";
import { KickButton } from "../KickButton.tsx";
import { feel, soundOn, setSoundOn } from "../drawing/feel.ts";
import { RollingNumber, staggerStyle, toast, useHapticSetting, useRoomErrorToast, useTurnAlert } from "../feel/index.ts";
import { useFLRoom } from "./fl-net.ts";
import { tokenRoomView } from "../TokenRoomLifecycle.tsx";
import { CardBack, CardFace, NUM_COLOR } from "./cards.tsx";
import { FL_EMOTES, type FLSnapshot } from "../../../../packages/shared/src/fl-protocol.ts";
import { ACTION_TEXT, CARD_NAME, FLIP7_BONUS, MAX_PLAYERS, MIN_PLAYERS, SEVEN, cardName, isAction, numValue, type Card, type FLView, type Status } from "../../../../packages/flip7/src/index.ts";

type Room = ReturnType<typeof useFLRoom>;
type VP = FLView["players"][number];
const storage = {
  get: (k: string) => { try { return localStorage.getItem(k) ?? ""; } catch { return ""; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} },
};
const short = (n: string) => n.replace(/^🤖/, "");
const AV = ["#e0604f", "#2f86c8", "#3c9a52", "#8d4cb0", "#e0a12c", "#1f9aa0", "#c23a6b", "#4f5fc4", "#b0702a", "#6b8a2a"];
const STATUS: Record<Status, string> = { active: "在场", stayed: "停牌", frozen: "冻结", bust: "爆牌", flip7: "FLIP 7" };
const sortLine = (l: Card[]) => [...l].sort((a, b) => numValue(a) - numValue(b));

/* ---------------- 规则 ---------------- */
function Rules({ open }: { open?: boolean }) {
  return (
    <details className="fl-panel fl-rules" open={open}>
      <summary>怎么玩</summary>
      <ol>
        <li>轮到你时选：<b>要牌</b>（翻一张）或<b>停牌</b>（锁定本轮分数，本轮不再翻）。</li>
        <li>翻到<b>和自己面前重复的数字</b>就爆牌，本轮 0 分。翻得越多分越高，也越容易爆。</li>
        <li>凑满 <b>7 张不同数字</b> = FLIP 7：本轮立刻结束，你额外 +{FLIP7_BONUS} 分。</li>
        <li><b>加分牌</b>：+2 到 +10 直接加分；<b>×2</b> 让数字总和翻倍（加分牌不翻倍）。它们不算进 7 张。</li>
        <li><b>冻结</b>：{ACTION_TEXT.freeze}。<b>连抽三张</b>：{ACTION_TEXT.flip3}，中途爆牌或 FLIP 7 就停。<b>第二次机会</b>：{ACTION_TEXT.second}；一次只能拿一张，多的要送给别人。</li>
        <li>所有人都停牌 / 冻结 / 爆牌，或有人 FLIP 7，本轮结束，各自把分加到总分。<b>有人到 200 分</b>，总分最高的人获胜（并列就加赛一轮）。</li>
      </ol>
      <p className="fl-small">牌堆 94 张：数字 12 有 12 张、11 有 11 张……1 有 1 张、0 有 1 张；加分牌 6 张；冻结、连抽三张、第二次机会各 3 张。牌堆不会每轮重洗。</p>
    </details>
  );
}

/* ---------------- 入口 ---------------- */
export function Flip7(credentials: { code?: string; token?: string } = {}) {
  const room = useFLRoom(credentials);
  useRoomErrorToast(room.error);
  const s = room.snapshot;
  const [name, setName] = useState(() => storage.get("fl:name") || storage.get("hd:name"));
  const [code, setCode] = useState(() => new URLSearchParams(location.search).get("room")?.toUpperCase() ?? "");
  const remember = (n: string) => { setName(n); storage.set("fl:name", n); };
  useEffect(() => { document.title = "Flip 7 · 再来一局"; }, []);
  if (s?.kicked) {
    return (
      <main className="fl-app fl-kicked" data-testid="fl-kicked">
        <div className="fl-kicked-card">
          <h2>你已被移出本局</h2>
          {credentials.code ? (
            <p className="fl-kicked-note">这局结束后会自动回到派对房，语音不受影响。</p>
          ) : (
            <>
              <p className="fl-kicked-note">你的座位已由人机接替继续完成本局。</p>
              <a className="fl-primary" href="/?game=fl">回到 Flip 7 大厅</a>
            </>
          )}
        </div>
      </main>
    );
  }
  if (!s || s.mySeat === null) {
    return (
      <main className="fl-app fl-entry">
        <a className="fl-back-link" href="/">‹ 大厅</a>
        <div className="fl-hero">
          <div className="fl-hero-fan">
            {(["n2", "n7", "n11", "second", "n4"] as Card[]).map((c, i) => <span key={c} style={{ "--i": i - 2 } as React.CSSProperties}><CardFace card={c} size="lg" /></span>)}
          </div>
          <h1>FLIP <em>7</em></h1>
          <p>翻牌 · 赌运气 · 见好就收</p>
        </div>
        <section className="fl-panel fl-form">
          <label>昵称<input data-testid="fl-name" value={name} maxLength={12} onChange={(e) => remember(e.target.value)} placeholder="你的名字" /></label>
          {s && s.mySeat === null ? (
            <button className="fl-primary" data-testid="fl-claim" disabled={room.pending} onClick={() => room.claim(name)}>入座 {s.code}</button>
          ) : (
            <>
              <button className="fl-primary" data-testid="fl-create" disabled={room.pending} onClick={() => room.create(name)}>创建房间</button>
              <div className="fl-join">
                <input value={code} maxLength={4} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="房间号" />
                <button className="fl-secondary" disabled={room.pending || code.length !== 4} onClick={() => room.join(code, name)}>加入</button>
              </div>
            </>
          )}
          {room.error && <p className="fl-error">{room.error}</p>}
        </section>
        <Rules />
      </main>
    );
  }
  const content = !s.view ? <Lobby room={room} s={s} /> : s.view.phase !== "PLAY" && s.view.result
    ? <Result room={room} s={s} v={s.view} /> : <Game room={room} s={s} v={s.view} />;
  return tokenRoomView(room, "fl", !!credentials.code, "fl-secondary", content, ".fl-topbar, .fl-head");
}

/* ---------------- 房间 ---------------- */
function Lobby({ room, s }: { room: Room; s: FLSnapshot }) {
  const me = s.players.find((p) => p.id === s.mySeat)!;
  const host = s.hostId === me.id;
  const full = s.players.length === s.count;
  const allReady = full && s.players.every((p) => p.ready);
  const [copied, setCopied] = useState(false);
  const share = async () => {
    try { await navigator.clipboard.writeText(location.origin + "/?game=fl&room=" + s.code); setCopied(true); toast("已复制邀请链接", "success"); setTimeout(() => setCopied(false), 1500); } catch {}
  };
  return (
    <main className="fl-app">
      <a className="fl-back-link" href="/">‹ 大厅</a>
      <header className="fl-head">
        <h1>FLIP <em>7</em></h1>
        <button className="fl-code" onClick={share}><span>房间号</span><b data-testid="fl-room-code">{s.code}</b><small>{copied ? "已复制邀请链接" : "点击复制邀请链接"}</small></button>
      </header>
      <section className="fl-panel">
        <div className="fl-row">
          <h2>座位 {s.players.length}/{s.count}</h2>
          {host && (
            <div className="fl-stepper">
              <button disabled={s.count <= Math.max(MIN_PLAYERS, s.players.length)} onClick={() => room.act({ type: "SET_COUNT", count: s.count - 1 })} aria-label="减少人数">−</button>
              <span>{s.count} 人</span>
              <button disabled={s.count >= MAX_PLAYERS} onClick={() => room.act({ type: "SET_COUNT", count: s.count + 1 })} aria-label="增加人数">+</button>
            </div>
          )}
        </div>
        <ul className="fl-seats">
          {Array.from({ length: s.count }, (_, i) => {
            const p = s.players[i];
            return (
              <li key={i} className={p ? (p.ready ? "ready" : "") : "empty"}>
                <span className="fl-av sm" style={{ "--c": AV[i % AV.length] } as React.CSSProperties}>{p ? short(p.name).slice(0, 1) : i + 1}</span>
                <span className="fl-seat-name">{p ? short(p.name) : "等待加入"}{p?.id === s.hostId && <em>房主</em>}{p && p.id === me.id && <em>我</em>}</span>
                {p && <span className="fl-seat-state">{p.bot ? "人机" : p.ready ? "已准备" : p.connected ? "未准备" : "离线"}</span>}
                {host && p && p.bot && <button className="fl-ghost sm" onClick={() => room.act({ type: "REMOVE_BOT", seat: i })}>移除</button>}
                {host && p && !p.bot && p.id !== me.id && <KickButton name={p.name} onKick={() => room.act({ type: "KICK", seat: i })} />}
              </li>
            );
          })}
        </ul>
        {host && !full && <button className="fl-ghost wide" data-testid="fl-add-bot" onClick={() => room.act({ type: "ADD_BOT" })}>＋ 加一个人机</button>}
      </section>
      <section className="fl-panel">
        <h2>房间设置</h2>
        <div className="fl-opt">
          <span>目标分</span>
          <div className="fl-seg">
            {[100, 200, 300].map((t) => (
              <button key={t} className={s.target === t ? "on" : ""} disabled={!host} onClick={() => room.act({ type: "SET_OPTIONS", target: t })}>{t}{t === 200 ? "（标准）" : ""}</button>
            ))}
          </div>
        </div>
        {!host && <p className="fl-small">由房主设置</p>}
      </section>
      {room.error && <p className="fl-error">{room.error}</p>}
      <Rules />
      <div className="fl-dock">
        <button className={me.ready ? "fl-secondary" : "fl-primary"} data-testid="fl-ready" disabled={room.pending} onClick={() => room.act({ type: "READY" })}>{me.ready ? "取消准备" : "准备"}</button>
        {host && <button className="fl-primary" data-testid="fl-start" disabled={!allReady || room.pending} onClick={() => room.act({ type: "START" })}>{allReady ? "开始" : full ? "等大家准备" : "人还没齐"}</button>}
        <button className="fl-ghost" onClick={() => room.act({ type: "LEAVE" }).then(() => (location.href = "/"))}>离开</button>
      </div>
    </main>
  );
}

/* ---------------- 倒计时 ---------------- */
function useLeft(deadline: number | null, offset: number) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, []);
  return deadline ? Math.max(0, Math.ceil((deadline - now - offset) / 1000)) : null;
}
function Ring({ left, total, hurry }: { left: number; total: number; hurry: boolean }) {
  const C = 2 * Math.PI * 15;
  const f = Math.max(0, Math.min(1, left / total));
  return (
    <span className={"fl-timer" + (hurry ? " hurry" : "")} aria-label={`剩 ${left} 秒`}>
      <svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15" className="bg" /><circle cx="18" cy="18" r="15" className="fg" strokeDasharray={C} strokeDashoffset={C * (1 - f)} /></svg>
      <b>{left}</b>
    </span>
  );
}

/* ---------------- 一名对手 ---------------- */
function Opponent({ v, rp, i, can, onPick, onAfk, emo }: { v: FLView; rp?: FLSnapshot["players"][number]; i: number; can: boolean; onPick: () => void; onAfk: () => void; emo?: string }) {
  const p = v.players[i];
  const live = v.waiting.includes(i) && v.phase === "PLAY";
  const f3 = v.flip3?.seat === i;
  const flipped = v.last?.seat === i ? v.last.n : 0;
  const ref = useRef<HTMLButtonElement>(null);
  // 人多时列表会滚动：轮到谁 / 谁在翻牌，就把他滚到看得见的地方
  useEffect(() => { if ((live || f3 || flipped) && ref.current) ref.current.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [live, f3, flipped]);
  const isTakenOver = !!rp?.bot && !rp.name.startsWith("人机") && !rp.name.startsWith("🤖");
  const isOffline = !rp?.bot && !!rp && !rp.connected;
  const tappable = !can && !rp?.bot && v.phase !== "FINISHED";
  return (
    <button ref={ref} type="button" className={`fl-opp st-${p.status}${live ? " live" : ""}${can ? " can" : ""}${f3 ? " f3" : ""}${tappable ? " tappable" : ""}`} disabled={!can && !tappable} onClick={can ? onPick : tappable ? onAfk : undefined} data-seat={i} data-testid={"fl-seat-" + i}>
      {emo && <span className="fl-emo">{emo}</span>}
      <span className="fl-av" style={{ "--c": AV[i % AV.length] } as React.CSSProperties}>
        {short(p.name).slice(0, 1)}
        {v.dealer === i && <i className="fl-dealer" title="庄家">庄</i>}
      </span>
      <span className="fl-opp-main">
        <span className="fl-opp-top">
          <b className="fl-opp-name">{short(p.name)}</b>
          {isTakenOver && <em className="fl-tag-bot">托管</em>}
          {!isTakenOver && isOffline && <em className="fl-tag-off">离线</em>}
          <span className={"fl-chip s-" + p.status}>{STATUS[p.status]}</span>
          {p.second && <span className="fl-heart" title="有第二次机会">♥</span>}
          <span className="fl-opp-total"><RollingNumber value={p.score} /></span>
        </span>
        <span className="fl-opp-line">
          {p.line.length === 0 && p.mods.length === 0 ? <small>还没有牌</small> : null}
          {sortLine(p.line).map((c) => <CardFace key={c} card={c} size="xs" />)}
          {p.mods.map((c, k) => <CardFace key={"m" + k} card={c} size="xs" />)}
          {p.status === "bust" && p.bustCard && <CardFace card={p.bustCard} size="xs" className="bust" />}
        </span>
      </span>
      <span className="fl-opp-pts">
        <b><RollingNumber value={p.status === "bust" ? 0 : p.points} /></b>
        <small>{p.line.length}/{SEVEN}</small>
      </span>
    </button>
  );
}

/* ---------------- 对局 ---------------- */
function Game({ room, s, v }: { room: Room; s: FLSnapshot; v: FLView }) {
  const me = v.me;
  const mine = v.players[me];
  const pd = v.pending;
  const myTurn = v.waiting.includes(me) && !pd;
  const choosing = pd?.seat === me;
  const statusRef = useRef<HTMLElement>(null);
  const { turnFlash } = useTurnAlert(myTurn || choosing, { bannerRef: statusRef });
  const name = (i: number) => (i === me ? "你" : short(v.players[i].name));
  const left = useLeft(s.deadline, room.offset.current);
  const [sheet, setSheet] = useState<"log" | "rules" | "menu" | "odds" | null>(null);
  const [afkTarget, setAfkTarget] = useState<number | null>(null);
  const [emo, setEmo] = useState(false);
  const [fx, setFx] = useState<{ id: number; kind: string; title: string; sub?: string; card?: Card } | null>(null);
  const prev = useRef<FLView | null>(null);

  useEffect(() => {
    const p = prev.current;
    prev.current = v;
    if (!p || p.round !== v.round) return;
    // 有人爆牌 / FLIP 7 / 被冻结：大字提示
    for (let i = 0; i < v.players.length; i++) {
      const a = p.players[i].status, b = v.players[i].status;
      if (a === b) continue;
      if (b === "bust") { setFx({ id: Date.now(), kind: "bust", title: `${name(i)} 爆牌！`, sub: v.players[i].bustCard ? `重复的 ${numValue(v.players[i].bustCard!)}` : "", card: v.players[i].bustCard }); feel(i === me ? "lose" : "stamp"); return; }
      if (b === "flip7") { setFx({ id: Date.now(), kind: "flip7", title: "FLIP 7！", sub: `${name(i)} 凑满 7 张，+${FLIP7_BONUS}` }); feel("win"); return; }
      if (b === "frozen") { setFx({ id: Date.now(), kind: "freeze", title: `${name(i)} 被冻结`, sub: `锁定 ${v.players[i].points} 分` }); feel("stamp"); return; }
    }
    if (v.last && v.last.n !== p.last?.n) {
      const c = v.last.card;
      if (isAction(c)) setFx({ id: Date.now(), kind: c, title: `${name(v.last.seat)} 翻到【${CARD_NAME[c]}】`, card: c });
      else feel("page");
    }
    if (p.players[me].second && !v.players[me].second && v.players[me].status === "active") setFx({ id: Date.now(), kind: "second", title: "第二次机会救了你！", sub: "重复的牌和第二次机会一起弃掉" });
    const was = p.waiting.includes(me);
    if (v.waiting.includes(me) && !was) feel("turn");
  }, [v]);
  useEffect(() => {
    if (!fx) return;
    const t = setTimeout(() => setFx(null), fx.kind === "flip7" ? 2200 : 1500);
    return () => clearTimeout(t);
  }, [fx]);

  const act = (a: Parameters<Room["act"]>[0]) => { feel("submit"); return room.act(a); };
  const n = v.players.length;
  const others = Array.from({ length: n - 1 }, (_, k) => (me + 1 + k) % n);
  const targets = choosing && pd ? pd.options : [];
  const risk = Math.round(v.risk * 100);

  let title = "", hint = "";
  if (choosing && pd) {
    title = `【${CARD_NAME[pd.card]}】给谁？`;
    hint = pd.card === "second" ? "你已经有一张了，送给一位在场的玩家" : ACTION_TEXT[pd.card];
  } else if (myTurn) {
    title = mine.line.length === 0 ? "轮到你了" : "要牌，还是见好就收？";
    hint = mine.second ? "你有第二次机会，放心翻" : mine.line.length ? `再翻一张有 ${risk}% 会爆牌` : "第一张不会爆，放心翻";
  } else if (pd) {
    title = `${name(pd.seat)} 翻到【${CARD_NAME[pd.card]}】`;
    hint = "正在选目标…";
  } else if (v.flip3) {
    title = `${name(v.flip3.seat)} 正在连抽三张`;
    hint = `还剩 ${v.flip3.left} 张`;
  } else if (v.waiting.length) {
    title = `轮到 ${name(v.waiting[0])}`;
    hint = mine.status === "active" ? `你本轮 ${mine.points} 分，还在场` : `你已${STATUS[mine.status]}${mine.status === "bust" ? "，本轮 0 分" : `，锁定 ${mine.points} 分`}`;
  } else title = "翻牌中…";

  const lastP = v.last ? v.players[v.last.seat] : null;
  const slots = Array.from({ length: SEVEN }, (_, k) => sortLine(mine.line)[k]);
  const isHost = s.mySeat === s.hostId;
  const voteNeedFor = (targetSeat: number) => {
    const humans = s.players.filter((p, idx) => idx !== targetSeat && !p.bot).length;
    return Math.max(1, Math.floor(humans / 2) + 1);
  };
  const sendAfk = async (action: Parameters<Room["act"]>[0]) => {
    await room.act(action);
    setAfkTarget(null);
  };

  return (
    <main className={"fl-app fl-game" + (myTurn || choosing ? " acting" : "")}>
      <header className="fl-topbar">
        <button className="fl-tb" onClick={() => setSheet("menu")} aria-label="菜单"><svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16" /></svg><span>菜单</span></button>
        <div className="fl-tb-mid"><b>第 {v.round} 轮</b><span>先到 {v.target} 分</span></div>
        <button className="fl-tb" onClick={() => setSheet("log")} aria-label="记录"><svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 8h6M9 12h6M9 16h3" /></svg><span>记录</span></button>
      </header>
      {s.vote && (
        <div className="fl-afk-vote" data-testid="fl-afk-vote" role="status">
          {s.vote.target === me ? (
            <>
              <span className="fl-afk-vote-msg">大家觉得你可能挂机了…</span>
              <button className="fl-afk-btn pri" data-testid="fl-afk-here" disabled={room.pending} onClick={() => void sendAfk({ type: "VOTE_NO" })}>我还在！</button>
            </>
          ) : (
            <>
              <span className="fl-afk-vote-msg">
                {short(s.players[s.vote.by]?.name ?? "")} 发起投票：让人机接替 {short(s.players[s.vote.target]?.name ?? "")}（{s.vote.yes.length}/{s.vote.need}）
              </span>
              <div className="fl-afk-vote-acts">
                {s.vote.by === me ? (
                  <button className="fl-afk-btn" data-testid="fl-afk-cancel" disabled={room.pending} onClick={() => void sendAfk({ type: "VOTE_NO" })}>撤回</button>
                ) : s.vote.yes.includes(me) ? (
                  <button className="fl-afk-btn" data-testid="fl-afk-no" disabled={room.pending} onClick={() => void sendAfk({ type: "VOTE_NO" })}>改为不同意</button>
                ) : (
                  <button className="fl-afk-btn pri" data-testid="fl-afk-yes" disabled={room.pending} onClick={() => void sendAfk({ type: "VOTE_KICK", seat: s.vote!.target })}>同意</button>
                )}
              </div>
            </>
          )}
        </div>
      )}

      <section className={"fl-opps n" + Math.min(n - 1, 9)} aria-label="其他玩家">
        {others.map((i) => (
          <Opponent key={i} v={v} rp={s.players[i]} i={i} can={targets.includes(i)} onPick={() => act({ type: "TARGET", target: i })} onAfk={() => setAfkTarget(i)} emo={room.emotes.filter((x) => x.seat === i).at(-1)?.emoji} />
        ))}
      </section>

      <section className="fl-center">
        <button className="fl-deck" onClick={() => setSheet("odds")} aria-label="查看剩余牌">
          <CardBack size="md" className="d3" />
          <CardBack size="md" className="d2" />
          <CardBack size="md" className="d1" />
          <small>牌堆 {v.deckCount}</small>
        </button>
        <div className="fl-flip">
          {v.last && lastP ? (
            <>
              <span className="fl-flip-card" key={v.last.n}><CardFace card={v.last.card} size="lg" /></span>
              <span className="fl-flip-who">{name(v.last.seat)} 翻到 {cardName(v.last.card)}</span>
            </>
          ) : (
            <span className="fl-flip-empty">发牌中…</span>
          )}
        </div>
        {v.flip3 && (
          <div className="fl-f3-banner" aria-live="polite">
            <b>连抽三张</b>
            <span>{name(v.flip3.seat)}</span>
            <span className="fl-f3-dots">{[0, 1, 2].map((k) => <i key={k} className={k < 3 - v.flip3!.left ? "on" : ""} />)}</span>
          </div>
        )}
      </section>

      <section ref={statusRef} className={"fl-status" + (myTurn || choosing ? " mine" : "") + (turnFlash ? " feel-turn-flash" : "")} data-testid="fl-status">
        <div className="fl-status-row">
          <b>{title}</b>
          {left !== null && (myTurn || choosing) && <Ring left={left} total={choosing ? 30 : 45} hurry={left <= 10} />}
        </div>
        {hint && <p>{hint}</p>}
      </section>

      <section className={`fl-me st-${mine.status}${v.flip3?.seat === me ? " f3" : ""}${targets.includes(me) ? " can" : ""}`} data-seat={me} data-testid="fl-me">
        <div className="fl-me-head">
          <span className="fl-av sm" style={{ "--c": AV[me % AV.length] } as React.CSSProperties}>{short(mine.name).slice(0, 1)}{v.dealer === me && <i className="fl-dealer">庄</i>}</span>
          <b>我</b>
          <span className={"fl-chip s-" + mine.status}>{STATUS[mine.status]}</span>
          {mine.second && <span className="fl-heart big" title="第二次机会">♥ 第二次机会</span>}
          <span className="fl-me-total">总分 <b><RollingNumber value={mine.score} /></b></span>
        </div>
        <div className="fl-me-body">
          <div className="fl-slots" aria-label="我的数字牌">
            {slots.map((c, k) => (
              <span key={k} className={"fl-slot" + (c ? " on" : "")}>
                {c ? <CardFace card={c} size="sm" /> : <i>{k + 1}</i>}
              </span>
            ))}
          </div>
          <div className="fl-me-score">
            <b><RollingNumber value={mine.status === "bust" ? 0 : mine.points} /></b>
            <small>本轮</small>
          </div>
        </div>
        {(mine.mods.length > 0 || (mine.status === "bust" && mine.bustCard)) && (
          <div className="fl-me-mods">
            {mine.mods.map((c, k) => <CardFace key={k} card={c} size="sm" />)}
            {mine.status === "bust" && mine.bustCard && <span className="fl-bust-note"><CardFace card={mine.bustCard} size="sm" className="bust" />重复，爆牌</span>}
          </div>
        )}
        {mine.status === "active" && mine.line.length > 0 && !mine.second && (
          <div className="fl-risk" aria-label={`爆牌概率 ${risk}%`}>
            <span style={{ width: `${Math.max(3, risk)}%`, background: risk >= 40 ? "#e0604f" : risk >= 20 ? "#e0a12c" : "#3c9a52" }} />
            <small>爆牌 {risk}%</small>
          </div>
        )}
      </section>

      <footer className="fl-actbar">
        {choosing && pd ? (
          <div className="fl-targets">
            {pd.options.map((t) => (
              <button key={t} className={"fl-target" + (t === me ? " self" : "")} data-testid={"fl-target-" + t} disabled={room.pending} onClick={() => act({ type: "TARGET", target: t })}>
                <span>{t === me ? "我自己" : short(v.players[t].name)}</span>
                <small>{v.players[t].line.length} 张 · 本轮 {v.players[t].points} 分</small>
              </button>
            ))}
          </div>
        ) : myTurn ? (
          <div className="fl-choice">
            <button className="fl-stay" data-testid="fl-stay" disabled={room.pending || mine.line.length + mine.mods.length === 0} onClick={() => act({ type: "STAY" })}>
              <b>{room.pending ? "提交中…" : "停牌"}</b><small>{mine.line.length + mine.mods.length === 0 ? "还没有牌，先翻一张" : `锁定 ${mine.points} 分`}</small>
            </button>
            <button className={"fl-hit" + (!room.pending ? " feel-can-act" : "")} data-testid="fl-hit" disabled={room.pending} onClick={() => { feel("tap"); room.act({ type: "HIT" }); }}>
              <b>{room.pending ? "提交中…" : "要牌"}</b><small>{mine.second ? "有第二次机会" : mine.line.length ? `爆牌 ${risk}%` : "翻一张"}</small>
            </button>
          </div>
        ) : (
          <div className="fl-idle">
            <button className="fl-chipbtn" onClick={() => setEmo(!emo)}>😀 表情</button>
            <button className="fl-chipbtn" onClick={() => setSheet("odds")}>剩余牌</button>
            <button className="fl-chipbtn" onClick={() => setSheet("rules")}>规则</button>
          </div>
        )}
        {emo && !myTurn && !choosing && <div className="fl-emotes">{FL_EMOTES.map((e) => <button key={e} onClick={() => { room.emote(e); setEmo(false); }}>{e}</button>)}</div>}
        {room.error && <p className="fl-error">{room.error}</p>}
      </footer>

      {fx && (
        <div className={"fl-fx k-" + fx.kind} key={fx.id} aria-hidden="true">
          {fx.kind === "flip7" && <div className="fl-rays" />}
          {fx.card && <CardFace card={fx.card} size="lg" />}
          <div><b>{fx.title}</b>{fx.sub && <span>{fx.sub}</span>}</div>
        </div>
      )}
      {afkTarget !== null && s.players[afkTarget] && (
        <div className="fl-sheet-wrap fl-afk-modal" role="dialog" aria-label="挂机处理" data-testid="fl-afk-sheet" onClick={() => setAfkTarget(null)}>
          <div className="fl-sheet fl-afk-card" onClick={(e) => e.stopPropagation()}>
            <h3>{short(s.players[afkTarget].name)} 好像挂机了？</h3>
            <p className="fl-afk-tip">接替后，人机会替他把这局打完，他会被移出本局。</p>
            <div className="fl-afk-acts">
              {isHost ? (
                <button className="fl-primary" data-testid="fl-afk-takeover" disabled={room.pending} onClick={() => void sendAfk({ type: "TAKEOVER", seat: afkTarget })}>让人机接替他</button>
              ) : (
                <button className="fl-primary" data-testid="fl-afk-vote-btn" disabled={room.pending} onClick={() => void sendAfk({ type: "VOTE_KICK", seat: afkTarget })}>
                  发起投票让人机接替（需要 {voteNeedFor(afkTarget)} 票）
                </button>
              )}
              <button className="fl-secondary" onClick={() => setAfkTarget(null)}>取消</button>
            </div>
          </div>
        </div>
      )}
      {sheet && <Sheet room={room} v={v} tab={sheet} setTab={setSheet} />}
    </main>
  );
}

/* ---------------- 底部抽屉：记录 / 剩余牌 / 规则 / 设置 ---------------- */
type Tab = "log" | "rules" | "menu" | "odds";
function Sheet({ room, v, tab, setTab }: { room: Room; v: FLView; tab: Tab; setTab: (t: Tab | null) => void }) {
  const [sound, setSound] = useState(soundOn());
  const [hapticOn, setHapticOn] = useHapticSetting();
  const counts = Array.from({ length: 13 }, (_, k) => v.unseen[("n" + k) as Card] ?? 0);
  const other: Card[] = ["p2", "p4", "p6", "p8", "p10", "x2", "freeze", "flip3", "second"];
  const mineSet = new Set(v.players[v.me].line);
  return (
    <div className="fl-sheet-wrap" onClick={() => setTab(null)}>
      <div className="fl-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="fl-tabs">
          {(["odds", "log", "rules", "menu"] as const).map((t) => <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{{ odds: "剩余牌", log: "记录", rules: "规则", menu: "设置" }[t]}</button>)}
          <button className="fl-close" onClick={() => setTab(null)} aria-label="关闭">×</button>
        </div>
        <div className="fl-sheet-body">
          {tab === "odds" && (
            <>
              <p className="fl-small">牌堆还剩 {v.deckCount} 张（弃牌堆 {v.discardCount} 张，摸完会洗回来）。标红的是你已经有的数字——翻到就爆。</p>
              <div className="fl-odds">
                {counts.map((c, k) => (
                  <span key={k} className={"fl-odd" + (mineSet.has(("n" + k) as Card) ? " danger" : "") + (c === 0 ? " zero" : "")}>
                    <b style={{ color: NUM_COLOR[k] }}>{k}</b>
                    <small>×{c}</small>
                  </span>
                ))}
              </div>
              <div className="fl-odds other">
                {other.map((c) => <span key={c} className={"fl-odd" + (!(v.unseen[c] ?? 0) ? " zero" : "")}><CardFace card={c} size="xs" /><small>×{v.unseen[c] ?? 0}</small></span>)}
              </div>
            </>
          )}
          {tab === "log" && <ul className="fl-log">{[...v.log].reverse().map((l, k) => <li key={k} className={l.kind}>{l.text.replace(/🤖/g, "")}</li>)}</ul>}
          {tab === "rules" && <Rules open />}
          {tab === "menu" && (
            <div className="fl-menu">
              <button className="fl-secondary" onClick={() => { setSoundOn(!sound); setSound(!sound); }}>音效：{sound ? "开" : "关"}</button>
              <button className="fl-secondary" onClick={() => setHapticOn(!hapticOn)}>震动：{hapticOn ? "开" : "关"}</button>
              <p className="fl-small">房间号 {room.snapshot?.code}</p>
              <a className="fl-ghost" href="/">回到游戏大厅</a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------------- 最后一轮：先看本轮结果 ---------------- */
function RoundView({ v, name, gain, best, onNext }: { room: Room; v: FLView; name: (i: number) => string; gain: number; best: number; onNext: () => void }) {
  const r = v.result!;
  const order = v.players.map((_, i) => i).sort((a, b) => r.gains[b] - r.gains[a]);
  return (
    <main className="fl-app fl-result">
      <section className="fl-result-hero">
        <p className="fl-result-round">第 {v.round} 轮结束 · 最后一轮</p>
        <h2>{r.flip7 !== null ? `${name(r.flip7)} FLIP 7！` : r.gains.every((g) => g === 0) ? "全员爆牌" : `${name(best)}${best === v.me ? "" : " "}本轮最高 +${r.gains[best]}`}</h2>
        <p className={"fl-mine" + (gain > 0 ? " good" : " bad")}>你本轮 +{gain} 分</p>
      </section>
      <section className="fl-panel">
        <h2>本轮得分</h2>
        <ul className="fl-score feel-stagger">
          {order.map((i, k) => {
            const l = r.lines[i];
            return (
              <li key={i} style={staggerStyle(k)} className={(i === v.me ? "me " : "") + "s-" + l.status}>
                <span className="rk">{k + 1}</span>
                <span className="nm"><b>{short(v.players[i].name)}</b><span className={"fl-chip s-" + l.status}>{STATUS[l.status]}</span></span>
                <span className="gain">{l.status === "bust" ? "0" : "+" + r.gains[i]}</span>
                <span className="tot">{v.players[i].score}</span>
                <span className="cards">{sortLine(l.line).map((c) => <CardFace key={c} card={c} size="xs" />)}{l.mods.map((c, j) => <CardFace key={"m" + j} card={c} size="xs" />)}{!l.line.length && !l.mods.length && <small>没有牌</small>}</span>
              </li>
            );
          })}
        </ul>
      </section>
      <div className="fl-dock">
        <button className="fl-primary" data-testid="fl-final" onClick={onNext}>看最终排名 ›</button>
      </div>
    </main>
  );
}

/* ---------------- 结算：整页 ---------------- */
function Result({ room, s, v }: { room: Room; s: FLSnapshot; v: FLView }) {
  const r = v.result!;
  const done = v.phase === "FINISHED";
  const left = useLeft(s.deadline, room.offset.current);
  const name = (i: number) => (i === v.me ? "你" : short(v.players[i].name));
  const ranking = v.players.map((_, i) => i).sort((a, b) => v.players[b].score - v.players[a].score);
  const host = s.hostId === s.mySeat;
  const gain = r.gains[v.me];
  const iWon = v.winners.includes(v.me);
  useEffect(() => { feel(done ? (iWon ? "win" : "lose") : gain > 0 ? "win" : "lose"); }, []);
  const best = r.gains.indexOf(Math.max(...r.gains));
  const [showFinal, setShowFinal] = useState(false);
  if (done && !showFinal) return <RoundView room={room} v={v} name={name} gain={gain} best={best} onNext={() => setShowFinal(true)} />;
  return (
    <main className={"fl-app fl-result" + (done ? " final" : "")}>
      {(done ? iWon : r.flip7 === v.me) && <div className="fl-confetti" aria-hidden="true">{Array.from({ length: 30 }, (_, k) => <i key={k} style={{ "--x": `${(k * 37) % 100}%`, "--d": `${(k % 7) * 0.17}s`, "--c": NUM_COLOR[(k % 12) + 1] } as React.CSSProperties} />)}</div>}
      <section className={"fl-result-hero" + (done ? " feel-win-celebrate" : "")}>
        {done ? (
          <>
            <p className="fl-result-round">第 {v.round} 轮后 · 有人到 {v.target} 分</p>
            <h2>{iWon ? "🏆 你赢了！" : `🏆 ${v.winners.map(name).join("、")} 获胜`}</h2>
            <p>总分 {v.players[v.winners[0]].score}</p>
          </>
        ) : (
          <>
            <p className="fl-result-round">第 {v.round} 轮结束</p>
            <h2>{r.flip7 !== null ? `${name(r.flip7)} FLIP 7！` : r.gains.every((g) => g === 0) ? "全员爆牌" : `${name(best)}${best === v.me ? "" : " "}本轮最高 +${r.gains[best]}`}</h2>
            {(best !== v.me || r.flip7 !== null) && <p className={"fl-mine" + (gain > 0 ? " good" : " bad")}>你本轮 +{gain} 分</p>}
          </>
        )}
      </section>
      <section className="fl-panel">
        <h2>{done ? "最终排名" : "本轮得分"}</h2>
        <ul className="fl-score feel-stagger">
          {ranking.map((i, k) => {
            const l = r.lines[i];
            return (
              <li key={i} style={staggerStyle(k)} className={(i === v.me ? "me " : "") + (v.winners.includes(i) ? "win " : "") + "s-" + l.status}>
                <span className="rk">{k + 1}</span>
                <span className="nm">
                  <b>{short(v.players[i].name)}</b>
                  <span className={"fl-chip s-" + l.status}>{STATUS[l.status]}</span>
                </span>
                <span className="gain">{l.status === "bust" ? "0" : "+" + r.gains[i]}</span>
                <span className="tot">{v.players[i].score}</span>
                <span className="cards">
                  {sortLine(l.line).map((c) => <CardFace key={c} card={c} size="xs" />)}
                  {l.mods.map((c, j) => <CardFace key={"m" + j} card={c} size="xs" />)}
                  {!l.line.length && !l.mods.length && <small>没有牌</small>}
                </span>
                <span className="bar"><i style={{ width: `${Math.min(100, (v.players[i].score / v.target) * 100)}%`, background: AV[i % AV.length] }} /></span>
              </li>
            );
          })}
        </ul>
        <p className="fl-small">计分：数字相加（有 ×2 先翻倍）+ 加分牌；FLIP 7 再 +{FLIP7_BONUS}；爆牌 0 分。</p>
      </section>
      <div className="fl-dock">
        {done ? (
          <>
            <button className="fl-primary" disabled={!host} onClick={() => room.act({ type: "REMATCH" })}>{host ? "再来一场" : "等房主开新一场"}</button>
            <a className="fl-ghost" href="/">回大厅</a>
          </>
        ) : (
          <button className={v.ack[v.me] ? "fl-secondary wait" : "fl-primary"} data-testid="fl-ack" disabled={v.ack[v.me] || room.pending} onClick={() => room.act({ type: "ACK" })}>
            {v.ack[v.me] ? `已准备，等其他人（${v.ack.filter(Boolean).length}/${v.players.length}）${left !== null ? ` · ${left}s` : ""}` : "下一轮"}
          </button>
        )}
      </div>
    </main>
  );
}
