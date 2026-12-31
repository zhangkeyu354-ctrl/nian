import { hasRoomInvitation } from "../room-entry-intent.ts";
import { nameInitial } from "../nickname.ts";
import { SeatReclaimDialog } from "../SeatReclaimDialog.tsx";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import "../fonts/zcool-xiaowei.css";
import "./hd.css";
import { KickButton } from "../KickButton.tsx";
import { feel, soundOn, setSoundOn } from "../drawing/feel.ts";
import { RollingNumber, staggerStyle, toast, useHapticSetting, useRoomErrorToast, useTurnAlert } from "../feel/index.ts";
import { useHDRoom } from "./hd-net.ts";
import { Card, CardBack } from "./cards.tsx";
import { HD_EMOTES, type HDSnapshot } from "../../../../packages/shared/src/hd-protocol.ts";
import { KIND_NAME, KIND_TEXT, MIN_PLAYERS, MAX_PLAYERS, FIXED, type HDView, type Kind } from "../../../../packages/criminal-dance/src/index.ts";

type Room = ReturnType<typeof useHDRoom>;
const storage = {
  get: (k: string) => { try { return localStorage.getItem(k) ?? ""; } catch { return ""; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} },
};
const short = (n: string) => n.replace(/^🤖/, "");
const ORDER: Kind[] = ["first", "culprit", "detective", "alibi", "accomplice", "dog", "witness", "info", "rumor", "trade", "normal", "boy"];

/* ---------------- 规则说明 ---------------- */
function Rules({ open }: { open?: boolean }) {
  return (
    <details className="hd-panel hd-rules" open={open}>
      <summary>怎么玩</summary>
      <ol>
        <li>犯人就在我们之中——但<b>犯人牌会在大家手里换来换去</b>。手里拿着【犯人】又没有【不在场证明】的人，就是此刻的犯人。</li>
        <li>每人 4 张手牌。拿到【第一发现者】的人先打出它，讲一句案发经过；之后<b>顺时针每人打出 1 张</b>并执行效果。手牌打光的人轮到时跳过（之后还可能收到牌）。</li>
        <li><b>侦探</b>：手牌 3 张以下才能用，指定一人问“你是犯人吗”。犯人必须认罪——除非手里有【不在场证明】。</li>
        <li><b>神犬</b>：指定一人，他自己选一张手牌弃掉。弃的是【犯人】，神犬就立功；不是的话，神犬交到他手里。</li>
        <li><b>共犯</b>：打出后亮在面前，和犯人同胜同负。<b>犯人</b>牌只能作为最后一张手牌打出——打出就是犯人一方逃脱成功。</li>
        <li><b>计分</b>：侦探破案 侦探 2 分、其余 1 分；神犬咬出犯人 神犬 3 分、其余 1 分；犯人逃脱 犯人和共犯各 2 分、其余 0 分。犯人和共犯被抓时 0 分。先到目标分的人获胜。</li>
        <li>整局<b>随便聊</b>：可以装傻、可以诈人、可以说自己看到了什么——真假随你。</li>
      </ol>
      <div className="hd-cardlist">{ORDER.filter((k) => k !== "boy").map((k) => <Card key={k} kind={k} size="md" text />)}</div>
      <p className="hd-small">进阶牌【少年】（房主可开启）：替换一张目击者。开局时少年和犯人互相确认身份，打出没有效果。</p>
    </details>
  );
}

/* ---------------- 入口 ---------------- */
export function CriminalDance(credentials: { code?: string; token?: string } = {}) {
  const room = useHDRoom(credentials);
  useRoomErrorToast(room.error);
  const s = room.snapshot;
  const [name, setName] = useState(() => storage.get("hd:name") || storage.get("nn:name"));
  const [code, setCode] = useState(() => new URLSearchParams(location.search).get("room")?.toUpperCase() ?? "");
  const remember = (n: string) => { setName(n); storage.set("hd:name", n); };
  useEffect(() => { document.title = "犯人在跳舞 · 再来一局"; }, []);
  const approval = room.socket && <SeatReclaimDialog socket={room.socket} game="hd" code={s?.code ?? code} />;
  if (s?.kicked) {
    return (
      <main className="hd-app hd-kicked-page">
        <section className="hd-panel hd-kicked-card" data-testid="hd-kicked">
          <h2>你已被移出本局</h2>
          <p>{room.managedByParty ? "这局结束后会自动回到房间，语音不受影响。" : "你的座位已由人机接替，本局无法再操作。"}</p>
          {!room.managedByParty && <a className="hd-primary" href="/?game=hd">回到犯人在跳舞大厅</a>}
        </section>
      </main>
    );
  }
  if (!s || s.mySeat === null) {
    return (<>
      {approval}
      <main className="hd-app">
        <a className="hd-back-link" href="/">‹ 大厅</a>
        <div className="hd-hero">
          <div className="hd-hero-cards">
            {(["detective", "culprit", "dog"] as Kind[]).map((k, i) => <span key={k} style={{ "--i": i } as React.CSSProperties}><Card kind={k} size="md" /></span>)}
          </div>
          <h1>犯人在跳舞</h1>
          <p>CRIMINAL DANCE · 犯人は踊る</p>
        </div>
        <section className="hd-panel hd-form">
          <label>昵称<input data-testid="hd-name" value={name} maxLength={12} onChange={(e) => remember(e.target.value)} placeholder="你的名字" /></label>
          {s && s.mySeat === null ? (
            <button className="hd-primary" data-testid="hd-claim" disabled={room.pending} onClick={() => room.claim(name)}>入座 {s.code}</button>
          ) : (
            <>
              {!hasRoomInvitation() && <button className="hd-primary" data-testid="hd-create" disabled={room.pending} onClick={() => room.create(name)}>创建房间</button>}
              <div className="hd-join">
                <input value={code} maxLength={4} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="房间号" />
                <button className="hd-secondary" disabled={room.pending || code.length !== 4} onClick={() => room.join(code, name)}>加入</button>
              </div>
            </>
          )}
          {room.error && <p className="hd-error">{room.error}</p>}
        </section>
        <Rules />
      </main>
    </>);
  }
  return <>{approval}{s.view ? <Game room={room} s={s} v={s.view} /> : <Lobby room={room} s={s} />}</>;
}

/* ---------------- 房间 ---------------- */
function DissolveRoomButton({ room }: { room: Room }) {
  const s = room.snapshot;
  if (room.managedByParty || !s?.mySeat || s.mySeat !== s.hostId) return null;
  return <button className="hd-ghost" type="button" disabled={room.pending} onClick={() => {
    if (window.confirm("解散这个房间？所有玩家都会返回大厅，本局将结束。")) void room.dissolve();
  }}>解散房间</button>;
}

function Lobby({ room, s }: { room: Room; s: HDSnapshot }) {
  const me = s.players.find((p) => p.id === s.mySeat)!;
  const host = s.hostId === me.id;
  const full = s.players.length === s.count;
  const allReady = full && s.players.every((p) => p.ready);
  const [copied, setCopied] = useState(false);
  const share = async () => {
    try { await navigator.clipboard.writeText(location.origin + "/?game=hd&room=" + s.code); setCopied(true); toast("已复制邀请链接", "success"); setTimeout(() => setCopied(false), 1500); } catch {}
  };
  const fixed = FIXED[s.count];
  const fixedText = fixed ? Object.entries(fixed).map(([k, n]) => KIND_NAME[k as Kind] + (n! > 1 ? "×" + n : "")).join("、") + ` + 随机 ${s.count * 4 - Object.values(fixed).reduce((a, b) => a + b!, 0)} 张` : "全部 32 张";
  return (
    <main className="hd-app">
      <a className="hd-back-link" href="/">‹ 大厅</a>
      <header className="hd-head">
        <h1>犯人在跳舞</h1>
        <button className="hd-code" onClick={share}><span>房间号</span><b data-testid="hd-room-code">{s.code}</b><small>{copied ? "已复制邀请链接" : "点击复制邀请链接"}</small></button>
      </header>
      <section className="hd-panel">
        <div className="hd-row">
          <h2>座位 {s.players.length}/{s.count}</h2>
          {host && (
            <div className="hd-stepper">
              <button disabled={s.count <= Math.max(MIN_PLAYERS, s.players.length)} onClick={() => room.act({ type: "SET_COUNT", count: s.count - 1 })} aria-label="减少人数">−</button>
              <span>{s.count} 人</span>
              <button disabled={s.count >= MAX_PLAYERS} onClick={() => room.act({ type: "SET_COUNT", count: s.count + 1 })} aria-label="增加人数">+</button>
            </div>
          )}
        </div>
        <p className="hd-small">本局牌组：{fixedText}</p>
        <ul className="hd-seats">
          {Array.from({ length: s.count }, (_, i) => {
            const p = s.players[i];
            return (
              <li key={i} className={p ? (p.ready ? "ready" : "") : "empty"}>
                <span className="hd-seat-no">{i + 1}</span>
                <span className="hd-seat-name">{p ? short(p.name) : "等待加入"}{p?.id === s.hostId && <em>房主</em>}{p && p.id === me.id && <em>我</em>}</span>
                {p && <span className="hd-seat-state">{p.bot ? "人机" : p.ready ? "已准备" : p.connected ? "未准备" : "离线"}</span>}
                {host && p && p.bot && <button className="hd-ghost sm" onClick={() => room.act({ type: "REMOVE_BOT", seat: i })}>移除</button>}
                {host && p && !p.bot && p.id !== me.id && <KickButton name={p.name} onKick={() => room.act({ type: "KICK", seat: i })} />}
              </li>
            );
          })}
        </ul>
        {host && !full && <button className="hd-ghost wide" data-testid="hd-add-bot" onClick={() => room.act({ type: "ADD_BOT" })}>＋ 加一个人机</button>}
      </section>
      <section className="hd-panel">
        <h2>房间设置</h2>
        <div className="hd-opt">
          <span>目标分</span>
          <div className="hd-seg">
            {[5, 10, 0].map((t) => (
              <button key={t} className={s.target === t ? "on" : ""} disabled={!host} onClick={() => room.act({ type: "SET_OPTIONS", target: t })}>{t ? t + " 分" : "只打一局"}</button>
            ))}
          </div>
        </div>
        <div className="hd-opt">
          <span>进阶牌【少年】</span>
          <div className="hd-seg">
            <button className={!s.boy ? "on" : ""} disabled={!host} onClick={() => room.act({ type: "SET_OPTIONS", boy: false })}>不用</button>
            <button className={s.boy ? "on" : ""} disabled={!host} onClick={() => room.act({ type: "SET_OPTIONS", boy: true })}>加入</button>
          </div>
        </div>
        {!host && <p className="hd-small">由房主设置</p>}
      </section>
      {room.error && <p className="hd-error">{room.error}</p>}
      <Rules />
      <div className="hd-dock">
        <button className={me.ready ? "hd-secondary" : "hd-primary"} data-testid="hd-ready" disabled={room.pending} onClick={() => room.act({ type: "READY" })}>{me.ready ? "取消准备" : "准备"}</button>
        {host && <button className="hd-primary" data-testid="hd-start" disabled={!allReady || room.pending} onClick={() => room.act({ type: "START" })}>{allReady ? "开始" : full ? "等大家准备" : "人还没齐"}</button>}
        <button className="hd-ghost" onClick={() => room.act({ type: "LEAVE" }).then(ok => { if (ok) location.href = "/"; })}>离开</button>
        <DissolveRoomButton room={room} />
      </div>
    </main>
  );
}

/* ---------------- 倒计时 ---------------- */
function Ring({ left, total, hurry }: { left: number; total: number; hurry: boolean }) {
  const C = 2 * Math.PI * 15;
  const f = Math.max(0, Math.min(1, left / total));
  return (
    <span className={"hd-ring-timer" + (hurry ? " hurry" : "")} aria-label={`剩 ${left} 秒`}>
      <svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15" className="bg" /><circle cx="18" cy="18" r="15" className="fg" strokeDasharray={C} strokeDashoffset={C * (1 - f)} /></svg>
      <b>{left}</b>
    </span>
  );
}
function useLeft(deadline: number | null, offset: number) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, []);
  return deadline ? Math.max(0, Math.ceil((deadline - now - offset) / 1000)) : null;
}

const AV_COLORS = ["#c8323c", "#2f6fb2", "#7aa64a", "#8b3f9e", "#b5763e", "#3e9a9a", "#e07a5f", "#d4a72c"];

/** 目标按钮上的动词：一看就知道点了会发生什么 */
const VERB: Partial<Record<Kind, (n: string) => string>> = {
  detective: (n) => `问 ${n}：你是犯人吗？`,
  dog: (n) => `放神犬咬 ${n}`,
  witness: (n) => `偷看 ${n} 的手牌`,
  trade: (n) => `和 ${n} 交换一张牌`,
};
const PICK_HINT: Record<string, string> = {
  DOG_DISCARD: "神犬扑向了你！选一张手牌弃掉——弃的是【犯人】就被抓了",
  TRADE: "交易：选一张手牌交给对方（对方同时也给你一张）",
  INFO: "情报交换：选一张手牌传给左手边的人",
};

/* ---------------- 对局 ---------------- */
function Game({ room, s, v }: { room: Room; s: HDSnapshot; v: HDView }) {
  const [afkTarget, setAfkTarget] = useState<number | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [sheet, setSheet] = useState<"notes" | "log" | "rules" | "menu" | null>(null);
  const [zoom, setZoom] = useState<Kind | null>(null);
  const [emo, setEmo] = useState(false);
  const pd = v.pending;
  const me = v.me;
  const name = (i: number) => (i === me ? "你" : short(v.players[i].name));
  const myTurn = v.phase === "PLAY" && !pd && v.turn === me;
  const choosingTarget = pd?.type === "TARGET" && pd.seat === me;
  const picking =
    (pd?.type === "DOG_DISCARD" && pd.target === me) ||
    (pd?.type === "TRADE" && ((pd.seat === me && !pd.done[0]) || (pd.target === me && !pd.done[1]))) ||
    (pd?.type === "INFO" && pd.active[me] && !pd.done[me]);
  const acting = myTurn || choosingTarget || picking;
  const statusRef = useRef<HTMLElement>(null);
  // 提示和倒计时贴在手牌托盘上沿；托盘高度随阶段变，量出来给样式用
  const bottomRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = bottomRef.current, box = el?.parentElement;
    if (!el || !box) return;
    const set = () => box.style.setProperty("--hd-bottom-h", el.offsetHeight + "px");
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  });
  const { turnFlash } = useTurnAlert(acting, { bannerRef: statusRef });
  const pkey = `${v.round}:${v.plays}:${pd?.type}:${v.turn}:${v.waiting.join()}`;
  useEffect(() => setSel(null), [pkey]);
  const left = useLeft(s.deadline, room.offset.current);

  // 大字特效：谁打出了什么 + 发生了什么（取最新一条公开记录）
  const prev = useRef<HDView | null>(null);
  const [fx, setFx] = useState<{ id: number; kind: Kind; text: string; sub: string; card?: boolean } | null>(null);
  // 只有自己知道的新信息：弹窗，必须自己点掉
  const [secret, setSecret] = useState<string[]>([]);
  useEffect(() => {
    const p = prev.current;
    prev.current = v;
    if (!p) return;
    if (v.round === p.round && v.table.length > p.table.length) {
      const t = v.table[v.table.length - 1];
      setFx({ id: Date.now(), kind: t.kind, text: `${name(t.seat)} 打出【${KIND_NAME[t.kind]}】`, sub: t.note ? "手牌太多，没有效果" : KIND_TEXT[t.kind], card: t.seat !== me });
      feel(t.kind === "detective" || t.kind === "dog" ? "stamp" : "page");
    } else if (v.round === p.round && v.log.length && p.log.length && v.log[v.log.length - 1].text !== p.log[p.log.length - 1].text) {
      const l = v.log[v.log.length - 1];
      if (/不是我|咬下|留在了|交易|左手边|右手边|偷看/.test(l.text)) setFx({ id: Date.now(), kind: v.table[v.table.length - 1]?.kind ?? "normal", text: l.text.replace(/🤖/g, ""), sub: "" });
    }
    if (v.round === p.round && v.notes.length > p.notes.length) setSecret((cur) => [...cur, ...v.notes.slice(p.notes.length).map((n) => n.text)]);
    if (v.round !== p.round && v.notes.length) setSecret(v.notes.map((n) => n.text));
    const wasActing = (p.phase === "PLAY" && !p.pending && p.turn === me) || p.waiting.includes(me);
    if (acting && !wasActing) feel("turn");
    if (v.phase !== "PLAY" && p.phase === "PLAY") feel(v.result && v.result.gains[me] >= 2 ? "win" : "lose");
  }, [v]);
  useEffect(() => {
    if (!fx) return;
    const t = setTimeout(() => setFx(null), 1700);
    return () => clearTimeout(t);
  }, [fx]);
  useEffect(() => { if (v.phase !== "PLAY") setSecret([]); }, [v.phase]);

  const act = (a: Parameters<Room["act"]>[0]) => { feel("submit"); return room.act(a); };
  const n = v.players.length;
  const seats = Array.from({ length: n }, (_, k) => (me + k) % n);
  const targets = choosingTarget && pd?.type === "TARGET" ? pd.targets : [];
  const lastPlay = v.table[v.table.length - 1];
  const floorRef = useRef<HTMLElement>(null);
  const lastRef = useRef<HTMLButtonElement>(null);
  // 新打出的牌：从出牌人的位置飞到舞池中央
  useLayoutEffect(() => {
    const el = lastRef.current, floor = floorRef.current;
    if (!el || !floor || !lastPlay) return;
    const from = document.querySelector(`[data-seat="${lastPlay.seat}"]`)?.getBoundingClientRect();
    const to = el.getBoundingClientRect();
    if (!from) return;
    el.animate(
      [
        { transform: `translate(${from.left + from.width / 2 - (to.left + to.width / 2)}px, ${from.top + from.height / 2 - (to.top + to.height / 2)}px) scale(.35) rotate(-18deg)`, opacity: 0.4 },
        { transform: "translate(0,0) scale(1.06) rotate(3deg)", opacity: 1, offset: 0.75 },
        { transform: "translate(0,0) scale(1) rotate(0deg)", opacity: 1 },
      ],
      { duration: 520, easing: "cubic-bezier(.2,.8,.3,1)" },
    );
  }, [v.table.length, v.round]);
  const selCard = v.hand.find((h) => h.id === sel);
  if (v.phase !== "PLAY" && v.result) return <Result room={room} s={s} v={v} left={left} />;
  const waitWho = v.waiting.filter((i) => i !== me).map(name).join("、");

  // 状态栏：现在该谁、做什么（一句话说清）
  let title: string, hint = "";
  if (myTurn) {
    title = v.plays === 0 ? "你是第一发现者" : "轮到你出牌";
    hint = v.plays === 0 ? "打出【第一发现者】开场，可以随口编一句案发经过" : selCard ? (selCard.ok ? KIND_TEXT[selCard.kind] : "") : "先点一张牌看看，再点下面的按钮打出";
  } else if (choosingTarget && pd?.type === "TARGET") {
    title = `【${KIND_NAME[pd.kind]}】选一个人`;
    hint = KIND_TEXT[pd.kind];
  } else if (picking && pd) {
    title = pd.type === "DOG_DISCARD" ? "神犬来了！" : pd.type === "TRADE" ? "交易" : "情报交换";
    hint = PICK_HINT[pd.type];
  } else if (pd?.type === "TARGET") {
    title = `${name(pd.seat)} 打出了【${KIND_NAME[pd.kind]}】`;
    hint = "正在选目标…";
  } else if (pd?.type === "DOG_DISCARD") {
    title = `神犬扑向 ${name(pd.target)}`;
    hint = `等 ${name(pd.target)} 选一张牌弃掉`;
  } else if (pd?.type === "TRADE") {
    title = `${name(pd.seat)} 和 ${name(pd.target)} 交易`;
    hint = pd.seat === me || pd.target === me ? `你已选好，等 ${waitWho}` : "两人各选一张牌交换";
  } else if (pd?.type === "INFO") {
    title = "情报交换";
    hint = `等 ${waitWho} 选好要传的牌`;
  } else {
    title = `轮到 ${name(v.turn)}`;
    hint = "大家可以随便聊、互相试探";
  }

  let btn: React.ReactNode = null;
  if (myTurn)
    btn = (
      <button className={"hd-primary tap" + (selCard?.ok && !room.pending ? " feel-can-act" : "")} data-testid="hd-play" disabled={!selCard || !selCard.ok || room.pending} onClick={() => selCard && act({ type: "PLAY", card: selCard.id })}>
        {room.pending ? "提交中…" : !selCard ? "先选一张手牌" : !selCard.ok ? (v.plays === 0 ? "第一张必须打第一发现者" : selCard.kind === "culprit" ? "犯人只能作为最后一张打出" : selCard.kind === "detective" ? "手牌 3 张以下才能用侦探" : "这张现在不能打") : `打出【${KIND_NAME[selCard.kind]}】${selCard.works ? "" : "（没有效果）"}`}
      </button>
    );
  else if (picking && pd)
    btn = (
      <button className={"hd-primary tap" + (pd.type === "DOG_DISCARD" ? " danger" : "") + (selCard && !room.pending ? " feel-can-act" : "")} data-testid="hd-pick" disabled={!selCard || room.pending} onClick={() => selCard && act({ type: "PICK", card: selCard.id })}>
        {room.pending ? "提交中…" : !selCard ? "先选一张手牌" : pd.type === "DOG_DISCARD" ? `弃掉【${KIND_NAME[selCard.kind]}】` : pd.type === "TRADE" ? `把【${KIND_NAME[selCard.kind]}】交给对方` : `把【${KIND_NAME[selCard.kind]}】传给左手边`}
      </button>
    );
  else if (choosingTarget && pd?.type === "TARGET")
    btn = (
      <div className="hd-targets">
        {pd.targets.map((t) => <button key={t} className="hd-target" data-testid={"hd-target-" + t} disabled={room.pending} onClick={() => act({ type: "TARGET", target: t })}>{(VERB[pd.kind] ?? ((x: string) => x))(short(v.players[t].name))}</button>)}
      </div>
    );

  const isHost = s.hostId === s.mySeat;
  const vote = s.vote ?? null;
  const finished = v.phase === "FINISHED";
  const afkPlayer = afkTarget !== null && !finished && s.players[afkTarget] && !s.players[afkTarget].bot ? s.players[afkTarget] : null;
  const voteNeedFor = (targetSeat: number) => {
    const others = s.players.filter((p, idx) => !p.bot && idx !== targetSeat).length;
    return Math.max(1, Math.floor(others / 2) + 1);
  };
  const doAfk = (a: Parameters<Room["act"]>[0]) => {
    room.act(a);
    setAfkTarget(null);
  };

  return (
    <main className={"hd-app hd-game" + (acting ? " acting" : "")}>
      <header className="hd-topbar">
        <button className="hd-tb" onClick={() => setSheet("menu")} aria-label="菜单"><svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16" /></svg><span>菜单</span></button>
        <div className="hd-tb-mid">
          <b>第 {v.round} 局</b>
          <span>{v.target ? `先到 ${v.target} 分获胜` : "只打一局"}</span>
        </div>
        <button className="hd-tb" onClick={() => setSheet("notes")} aria-label="我的笔记"><svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 8h6M9 12h6M9 16h3" /></svg><span>笔记</span>{v.notes.length > 0 && <i>{v.notes.length}</i>}</button>
      </header>
      {vote && (
        <div className="hd-afk-vote" role="status">
          {vote.target === me ? (
            <>
              <span>大家觉得你可能挂机了…</span>
              <button type="button" className="hd-afk-btn-primary" onClick={() => doAfk({ type: "VOTE_NO" })}>我还在！</button>
            </>
          ) : (
            <>
              <span>{short(s.players[vote.by]?.name ?? "")} 发起投票：让人机接替 {short(s.players[vote.target]?.name ?? "")}（{vote.yes.length}/{vote.need}）</span>
              <div className="hd-afk-vote-acts">
                {vote.by === me ? (
                  <button type="button" onClick={() => doAfk({ type: "VOTE_NO" })}>撤回</button>
                ) : vote.yes.includes(me) ? (
                  <button type="button" onClick={() => doAfk({ type: "VOTE_NO" })}>改为不同意</button>
                ) : (
                  <button type="button" className="hd-afk-btn-primary" onClick={() => doAfk({ type: "VOTE_KICK", seat: vote.target })}>同意</button>
                )}
              </div>
            </>
          )}
        </div>
      )}

      <section className="hd-ring" aria-label="其他玩家">
        {seats.filter((i) => i !== me).map((i) => {
          const p = v.players[i];
          const sp = s.players[i];
          const live = v.waiting.includes(i) && v.phase === "PLAY";
          const can = targets.includes(i);
          const isTakenOver = !!sp?.bot && !/^🤖|^人机/.test(sp.name);
          const isOffline = !!sp && !sp.bot && !sp.connected;
          const tappable = !can && !finished && !!sp && !sp.bot;
          const e = room.emotes.filter((x) => x.seat === i).at(-1);
          return (
            <button
              key={i}
              type="button"
              data-seat={i}
              className={"hd-av" + (live ? " live" : "") + (can ? " can" : "") + (tappable ? " tappable" : "") + (p.count === 0 ? " empty" : "")}
              disabled={!can && !tappable}
              onClick={() => (can ? act({ type: "TARGET", target: i }) : tappable ? setAfkTarget(i) : undefined)}
              data-testid={"hd-seat-" + i}
            >
              {e && <span className="hd-emo" key={e.at}>{e.emoji}</span>}
              <span className="hd-av-face" style={{ "--c": AV_COLORS[i % AV_COLORS.length] } as React.CSSProperties}>
                {nameInitial(short(p.name))}
                <span className="hd-av-cards">{p.count}</span>
                {p.accomplice && <span className="hd-av-acc">共犯</span>}
                {isTakenOver && <span className="hd-tag-bot">托管</span>}
                {isOffline && <span className="hd-tag-off">离线</span>}
              </span>
              <span className="hd-av-name">{short(p.name)}</span>
              <span className="hd-av-score"><RollingNumber value={p.score} suffix=" 分" /></span>
            </button>
          );
        })}
      </section>
      {afkPlayer && (
        <div className="hd-afk-backdrop" onClick={() => setAfkTarget(null)}>
          <div className="hd-afk-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <h3>{short(afkPlayer.name)} 好像挂机了？</h3>
            <p className="hd-afk-desc">{isHost ? "接替后，人机会替他打完这局。" : "发起投票并过半后，人机会替他打完这局。"}</p>
            <div className="hd-afk-actions">
              {isHost ? (
                <button type="button" className="hd-afk-btn-danger" onClick={() => doAfk({ type: "TAKEOVER", seat: afkPlayer.seat })}>让人机接替他</button>
              ) : (
                <button type="button" className="hd-afk-btn-danger" onClick={() => doAfk({ type: "VOTE_KICK", seat: afkPlayer.seat })}>
                  发起投票让人机接替（需要 {voteNeedFor(afkPlayer.seat)} 票）
                </button>
              )}
              <button type="button" onClick={() => setAfkTarget(null)}>取消</button>
            </div>
          </div>
        </div>
      )}

      <section className="hd-floor" ref={floorRef}>
        <div className="hd-spot" aria-hidden="true" />
        <div className="hd-pile">
          {v.table.slice(0, -1).slice(-6).map((t, k, arr) => (
            <span key={v.table.length - arr.length + k} className="hd-pile-card" style={{ transform: `translate(${((k * 37) % 5 - 2) * 9}px, ${((k * 53) % 5 - 2) * 6}px) rotate(${((k * 71) % 9 - 4) * 5}deg)` }}><Card kind={t.kind} size="md" /></span>
          ))}
          {lastPlay ? (
            <button className="hd-last" key={v.table.length} ref={lastRef} onClick={() => setZoom(lastPlay.kind)} aria-label="放大查看">
              <Card kind={lastPlay.kind} size="lg" note={lastPlay.note} />
            </button>
          ) : (
            <p className="hd-felt-empty">等第一发现者开场…</p>
          )}
        </div>
        {lastPlay && <span className="hd-last-who">{name(lastPlay.seat)} 打出 · 第 {v.table.length} 张</span>}
        {v.bitten.length > 0 && (
          <div className="hd-bitten" aria-label="神犬咬下的牌">
            <span>神犬咬下</span>
            <div>{v.bitten.map((b, k) => <span key={k} className="hd-bit"><Card kind={b.kind} size="sm" /><small>{name(b.seat)}</small></span>)}</div>
          </div>
        )}
        {v.table.length > 1 && <button className="hd-floor-log" onClick={() => setSheet("log")}>出牌记录 ›</button>}
      </section>

      <section ref={statusRef} className={"hd-status" + (acting ? " mine" : "") + (turnFlash ? " feel-turn-flash" : "")} data-testid="hd-status">
        <div className="hd-status-row">
          <b>{title}</b>
          {left !== null && <Ring left={left} total={pd ? 40 : 40} hurry={acting && left <= 10} />}
        </div>
        {hint && <p>{hint}</p>}
      </section>

      <div className="hd-bottom" ref={bottomRef}>
      <section className={"hd-tray" + (acting ? " acting" : "")} data-seat={me}>
        <div className="hd-tray-head">
          <span className="hd-av-face sm" style={{ "--c": AV_COLORS[me % AV_COLORS.length] } as React.CSSProperties}>{nameInitial(short(v.players[me].name))}</span>
          <b>我</b>
          {v.players[me].accomplice && <em className="hd-acc">共犯</em>}
          {v.firstSeat === me && v.plays <= n && <em className="hd-first">发现者</em>}
          <span className="hd-tray-score"><RollingNumber value={v.players[me].score} suffix=" 分" /></span>
        </div>
        <div className={"hd-hand n" + v.hand.length} data-testid="hd-hand" aria-label="我的手牌">
          {v.hand.length === 0 && <p className="hd-small">手牌打光了——之后还可能收到牌。</p>}
          {v.hand.map((h, k) => {
            const usable = myTurn ? h.ok : picking;
            const mid = (v.hand.length - 1) / 2;
            return (
              <span key={h.id} className="hd-hand-slot" style={{ "--r": `${(k - mid) * 3}deg`, "--y": `${Math.abs(k - mid) * Math.abs(k - mid) * 3}px` } as React.CSSProperties}>
                <Card kind={h.kind} size="md" ok={usable && (myTurn || picking)} dim={(myTurn || picking) && !usable} selected={sel === h.id} onClick={() => { feel("select"); setSel(sel === h.id ? null : h.id); }} />
              </span>
            );
          })}
        </div>
      </section>

      <footer className="hd-actbar">
        {btn ?? (
          <div className="hd-idle">
            <button className="hd-chip" onClick={() => setEmo(!emo)}>😀 表情</button>
            <button className="hd-chip" onClick={() => setSheet("log")}>出牌记录</button>
            <button className="hd-chip" onClick={() => setSheet("rules")}>规则</button>
          </div>
        )}
        {emo && !btn && <div className="hd-emotes">{HD_EMOTES.map((e) => <button key={e} onClick={() => { room.emote(e); setEmo(false); }}>{e}</button>)}</div>}
        {room.error && <p className="hd-error">{room.error}</p>}
      </footer>
      </div>

      {fx && (
        <div className={"hd-fx k-" + fx.kind} key={fx.id} aria-hidden="true">
          {fx.card && <Card kind={fx.kind} size="md" />}
          <div><b>{fx.text}</b>{fx.sub && <span>{fx.sub}</span>}</div>
        </div>
      )}
      {zoom && <div className="hd-zoom" onClick={() => setZoom(null)}><Card kind={zoom} size="lg" /><p>点任意处关闭</p></div>}
      {secret.length > 0 && !fx && (
        <div className="hd-secret" role="dialog">
          <div className="hd-secret-card">
            <h3>🔒 只有你知道</h3>
            <ul>{secret.map((t, k) => <li key={k}>{t.replace(/🤖/g, "")}</li>)}</ul>
            <p className="hd-small">记在「笔记」里，随时可以再看。</p>
            <button className="hd-primary" onClick={() => setSecret([])}>知道了</button>
          </div>
        </div>
      )}
      {sheet && <Sheet room={room} v={v} tab={sheet} setTab={setSheet} />}
    </main>
  );
}

function Sheet({ room, v, tab, setTab }: { room: Room; v: HDView; tab: "notes" | "log" | "rules" | "menu"; setTab: (t: "notes" | "log" | "rules" | "menu" | null) => void }) {
  const [sound, setSound] = useState(soundOn());
  const [hapticOn, setHapticOn] = useHapticSetting();
  return (
    <div className="hd-sheet-wrap" onClick={() => setTab(null)}>
      <div className="hd-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="hd-tabs">
          {(["notes", "log", "rules", "menu"] as const).map((t) => <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{{ notes: "我的笔记", log: "出牌记录", rules: "规则", menu: "设置" }[t]}</button>)}
          <button className="hd-close" onClick={() => setTab(null)} aria-label="关闭">×</button>
        </div>
        <div className="hd-sheet-body">
          {tab === "notes" && (v.notes.length ? <ul className="hd-notes">{v.notes.map((n, k) => <li key={k}>{n.text}</li>)}</ul> : <p className="hd-small">本局还没有只有你知道的信息。目击、交易、谣言、情报交换的结果会记在这里。</p>)}
          {tab === "log" && <ul className="hd-log">{[...v.log].reverse().map((l, k) => <li key={k} className={l.kind}>{l.text.replace(/🤖/g, "")}</li>)}</ul>}
          {tab === "rules" && <Rules open />}
          {tab === "menu" && (
            <div className="hd-menu">
              <button className="hd-secondary" onClick={() => { setSoundOn(!sound); setSound(!sound); }}>音效：{sound ? "开" : "关"}</button>
              <button className="hd-secondary" onClick={() => setHapticOn(!hapticOn)}>震动：{hapticOn ? "开" : "关"}</button>
              <p className="hd-small">房间号 {room.snapshot?.code}</p>
              <a className="hd-ghost" href="/">回到游戏大厅</a>
              <DissolveRoomButton room={room} />
              {room.error && <p className="hd-error" role="alert">{room.error}</p>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const OUTCOME: Record<string, string> = { detective: "侦探破案！", dog: "神犬咬出了犯人！", culprit: "犯人逃脱了！" };

/** 结算：整页显示（不用浮层，避免在微信 / 派对房里被挡） */
function Result({ room, s, v, left }: { room: Room; s: HDSnapshot; v: HDView; left: number | null }) {
  const r = v.result!;
  const n = v.players.length;
  const done = v.phase === "FINISHED";
  const name = (i: number) => (i === v.me ? "你" : short(v.players[i].name));
  const ranking = v.players.map((_, i) => i).sort((a, b) => v.players[b].score - v.players[a].score);
  const host = s.hostId === s.mySeat;
  const mine = r.gains[v.me];
  return (
    <main className={"hd-app hd-result o-" + r.outcome}>
      {mine >= 2 && <div className="hd-confetti" aria-hidden="true">{Array.from({ length: 26 }, (_, k) => <i key={k} style={{ "--x": `${(k * 37) % 100}%`, "--d": `${(k % 7) * 0.18}s`, "--c": ["#e0604f", "#f2b33d", "#4c8f6b", "#5a7bd8", "#8b3f9e"][k % 5] } as React.CSSProperties} />)}</div>}
      <section className="hd-result-hero">
        <Card kind={r.outcome === "culprit" ? "culprit" : r.outcome} size="lg" />
        <div>
          <p className="hd-result-round">第 {v.round} 局结束</p>
          <h2>{OUTCOME[r.outcome]}</h2>
          <p>
            {r.outcome === "culprit" ? `犯人是 ${name(r.culprit)}，最后一张打出了犯人牌` : `${name(r.by)} 抓到了犯人 ${name(r.culprit)}`}
            {r.accomplices.length > 0 && `；共犯：${r.accomplices.map(name).join("、")}`}
          </p>
          {r.outcome !== "culprit" && r.winners.length === 0 && <p className="hd-warn">立功的人自己是共犯——共犯跟着犯人一起输，本局没人立功。</p>}
          <p className={"hd-mine" + (mine >= 2 ? " good" : mine === 0 ? " bad" : "")}>你本局 +{mine} 分</p>
        </div>
      </section>
      <section className="hd-panel">
        <h2>得分与最后的手牌</h2>
        <ul className="hd-score feel-stagger">
          {ranking.map((i, idx) => (
            <li key={i} style={staggerStyle(idx)} className={(r.gains[i] >= 2 ? "big" : "") + (i === v.me ? " me" : "")}>
              <span className="nm">{short(v.players[i].name)}{i === r.culprit && <em className="bad">犯人</em>}{r.accomplices.includes(i) && <em className="bad">共犯</em>}{i === r.by && r.outcome !== "culprit" && <em>{r.outcome === "dog" ? "神犬" : "侦探"}</em>}</span>
              <span className="hand">{r.hands[i].length ? r.hands[i].map((k, j) => <Card key={j} kind={k} size="sm" />) : <small>空手</small>}</span>
              <span className="gain">+{r.gains[i]}</span>
              <span className="tot"><RollingNumber value={v.players[i].score} /></span>
            </li>
          ))}
        </ul>
        <p className="hd-small">计分：侦探破案 侦探 2 分、其余 1 分；神犬 3 分、其余 1 分；犯人逃脱 犯人与共犯各 2 分；被抓的犯人和共犯 0 分。</p>
      </section>
      {done ? (
        <section className="hd-panel hd-final feel-win-celebrate">
          <h2>{v.winners.includes(v.me) ? "🏆 你赢了！" : `🏆 ${v.winners.map(name).join("、")} 获胜`}</h2>
          <ol className="feel-stagger">{ranking.map((i, k) => <li key={i} style={staggerStyle(k)} className={v.winners.includes(i) ? "win" : ""}><span>{k + 1}. {short(v.players[i].name)}</span><b>{v.players[i].score} 分</b></li>)}</ol>
        </section>
      ) : (
        <p className="hd-small center">还差 {v.target - Math.max(...v.players.map((p) => p.score))} 分有人获胜</p>
      )}
      <div className="hd-dock">
        {done ? (
          <>
            <button className="hd-primary" disabled={!host} onClick={() => room.act({ type: "REMATCH" })}>{host ? "再来一场" : "等房主开新一场"}</button>
            <a className="hd-ghost" href="/">回大厅</a>
          </>
        ) : (
          <button className="hd-primary" data-testid="hd-ack" disabled={v.ack[v.me] || room.pending} onClick={() => room.act({ type: "ACK" })}>
            {v.ack[v.me] ? `已准备，等其他人（${v.ack.filter(Boolean).length}/${n}）${left !== null ? ` · ${left}s 后自动开始` : ""}` : "开始下一局"}
          </button>
        )}
      </div>
    </main>
  );
}
