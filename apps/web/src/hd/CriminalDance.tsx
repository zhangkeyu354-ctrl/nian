import React, { useEffect, useRef, useState } from "react";
import "../fonts/zcool-xiaowei.css";
import "./hd.css";
import { KickButton } from "../KickButton.tsx";
import { feel } from "../drawing/feel.ts";
import { useHDRoom } from "./hd-net.ts";
import { Card, CardBack } from "./cards.tsx";
import { HD_EMOTES, type HDSnapshot } from "../../../../packages/shared/src/hd-protocol.ts";
import { KIND_NAME, MIN_PLAYERS, MAX_PLAYERS, FIXED, type HDView, type Kind } from "../../../../packages/criminal-dance/src/index.ts";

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
      <div className="hd-cardlist">{ORDER.filter((k) => k !== "boy").map((k) => <Card key={k} kind={k} size="md" />)}</div>
      <p className="hd-small">进阶牌【少年】（房主可开启）：替换一张目击者。开局时少年和犯人互相确认身份，打出没有效果。</p>
    </details>
  );
}

/* ---------------- 入口 ---------------- */
export function CriminalDance(credentials: { code?: string; token?: string } = {}) {
  const room = useHDRoom(credentials);
  const s = room.snapshot;
  const [name, setName] = useState(() => storage.get("hd:name") || storage.get("nn:name"));
  const [code, setCode] = useState(() => new URLSearchParams(location.search).get("room")?.toUpperCase() ?? "");
  const remember = (n: string) => { setName(n); storage.set("hd:name", n); };
  useEffect(() => { document.title = "犯人在跳舞 · 再来一局"; }, []);
  if (!s || s.mySeat === null) {
    return (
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
              <button className="hd-primary" data-testid="hd-create" disabled={room.pending} onClick={() => room.create(name)}>创建房间</button>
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
    );
  }
  if (!s.view) return <Lobby room={room} s={s} />;
  return <Game room={room} s={s} v={s.view} />;
}

/* ---------------- 房间 ---------------- */
function Lobby({ room, s }: { room: Room; s: HDSnapshot }) {
  const me = s.players.find((p) => p.id === s.mySeat)!;
  const host = s.hostId === me.id;
  const full = s.players.length === s.count;
  const allReady = full && s.players.every((p) => p.ready);
  const [copied, setCopied] = useState(false);
  const share = async () => {
    try { await navigator.clipboard.writeText(location.origin + "/?game=hd&room=" + s.code); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {}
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
        <button className="hd-ghost" onClick={() => room.act({ type: "LEAVE" }).then(() => (location.href = "/"))}>离开</button>
      </div>
    </main>
  );
}

/* ---------------- 倒计时 ---------------- */
function Timer({ deadline, offset, mine }: { deadline: number | null; offset: number; mine: boolean }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, []);
  if (!deadline) return null;
  const left = Math.max(0, Math.ceil((deadline - now - offset) / 1000));
  return <span className={"hd-timer" + (mine && left <= 10 ? " hurry" : "")}>{left}s</span>;
}

/* ---------------- 对局 ---------------- */
function Game({ room, s, v }: { room: Room; s: HDSnapshot; v: HDView }) {
  const [sel, setSel] = useState<number | null>(null);
  const [sheet, setSheet] = useState<"notes" | "log" | "rules" | null>(null);
  const [zoom, setZoom] = useState<Kind | null>(null);
  const pd = v.pending;
  const me = v.me;
  const myTurn = v.phase === "PLAY" && !pd && v.turn === me;
  const choosingTarget = pd?.type === "TARGET" && pd.seat === me;
  const picking =
    (pd?.type === "DOG_DISCARD" && pd.target === me) ||
    (pd?.type === "TRADE" && ((pd.seat === me && !pd.done[0]) || (pd.target === me && !pd.done[1]))) ||
    (pd?.type === "INFO" && pd.active[me] && !pd.done[me]);
  const pkey = `${v.round}:${v.plays}:${pd?.type}:${v.turn}:${v.waiting.join()}`;
  useEffect(() => setSel(null), [pkey]);

  // 提示音 + 大字特效
  const prev = useRef<HDView | null>(null);
  const [fx, setFx] = useState<{ id: number; kind: Kind; text: string; who: string } | null>(null);
  useEffect(() => {
    const p = prev.current;
    prev.current = v;
    if (!p) return;
    if (v.table.length > p.table.length && v.round === p.round) {
      const t = v.table[v.table.length - 1];
      setFx({ id: Date.now(), kind: t.kind, text: KIND_NAME[t.kind], who: short(v.players[t.seat].name) });
      feel(t.kind === "detective" || t.kind === "dog" ? "stamp" : "page");
    }
    if ((myTurn && !(p.turn === me && !p.pending && p.phase === "PLAY")) || (picking && p.pending?.type !== pd?.type) || (choosingTarget && p.pending?.type !== "TARGET")) feel("turn");
    if (v.phase !== "PLAY" && p.phase === "PLAY") feel(v.result?.winners.includes(me) || (v.result && v.result.gains[me] > 0) ? "win" : "lose");
  }, [v]);
  useEffect(() => {
    if (!fx) return;
    const t = setTimeout(() => setFx(null), 1300);
    return () => clearTimeout(t);
  }, [fx]);

  const act = (a: Parameters<Room["act"]>[0]) => { feel("submit"); return room.act(a); };
  const n = v.players.length;
  // 座位从“我”开始顺时针排列
  const seats = Array.from({ length: n }, (_, k) => (me + k) % n);
  const targets = choosingTarget && pd?.type === "TARGET" ? pd.targets : [];
  const lastPlay = v.table[v.table.length - 1];
  const selCard = v.hand.find((h) => h.id === sel);

  let status: React.ReactNode;
  if (v.phase !== "PLAY") status = "本局结束";
  else if (myTurn) status = v.plays === 0 ? "你是第一发现者，打出它开场！" : "轮到你出牌";
  else if (choosingTarget) status = pd?.type === "TARGET" ? `【${KIND_NAME[pd.kind]}】点上方选一名玩家` : "";
  else if (picking) status = pd?.type === "DOG_DISCARD" ? "神犬扑向了你！选一张手牌弃掉" : pd?.type === "TRADE" ? "交易：选一张牌给对方" : "情报交换：选一张传给左手边";
  else if (pd?.type === "DOG_DISCARD") status = `等 ${short(v.players[pd.target].name)} 选弃牌…`;
  else if (pd) status = `等 ${v.waiting.map((i) => short(v.players[i].name)).join("、")}…`;
  else status = `轮到 ${short(v.players[v.turn].name)}`;

  return (
    <main className="hd-app hd-game">
      <header className="hd-topbar">
        <a className="hd-back-link inline" href="/">‹</a>
        <span className="hd-round">第 {v.round} 局{v.target ? ` · 目标 ${v.target} 分` : " · 单局"}</span>
        <Timer deadline={s.deadline} offset={room.offset.current} mine={v.waiting.includes(me)} />
        <button className="hd-icon" onClick={() => setSheet("notes")} aria-label="笔记">笔记{v.notes.length > 0 && <i>{v.notes.length}</i>}</button>
        <button className="hd-icon" onClick={() => setSheet("rules")} aria-label="规则">规则</button>
      </header>

      <section className="hd-seats-strip">
        {seats.map((i) => {
          const p = v.players[i];
          const live = v.waiting.includes(i) && v.phase === "PLAY";
          const can = targets.includes(i);
          const emo = room.emotes.filter((e) => e.seat === i).at(-1);
          return (
            <button
              key={i}
              type="button"
              className={"hd-player" + (i === me ? " me" : "") + (live ? " live" : "") + (can ? " can" : "") + (p.count === 0 ? " empty" : "")}
              disabled={!can}
              onClick={() => { if (can) { feel("select"); void act({ type: "TARGET", target: i }); } }}
              data-testid={"hd-seat-" + i}
            >
              {emo && <span className="hd-emo" key={emo.at}>{emo.emoji}</span>}
              <span className="hd-pname">{i === me ? "我" : short(p.name)}</span>
              <span className="hd-backs">{Array.from({ length: Math.min(p.count, 5) }, (_, k) => <CardBack key={k} />)}{p.count === 0 && <small>空手</small>}</span>
              <span className="hd-pmeta"><b>{p.score}</b>分{p.accomplice && <em className="hd-acc">共犯</em>}{v.firstSeat === i && v.plays <= n && <em className="hd-first">发现者</em>}</span>
            </button>
          );
        })}
      </section>

      <section className="hd-table">
        <div className="hd-felt">
          {lastPlay ? (
            <div className="hd-last" key={v.table.length}>
              <Card kind={lastPlay.kind} size="lg" note={lastPlay.note} />
              <span className="hd-last-who">{short(v.players[lastPlay.seat].name)} 打出</span>
            </div>
          ) : (
            <p className="hd-felt-empty">等待第一发现者开场…</p>
          )}
          {v.bitten.length > 0 && (
            <div className="hd-bitten">
              <span>神犬咬下</span>
              {v.bitten.map((b, k) => <span key={k} className="hd-bit"><Card kind={b.kind} size="sm" /><small>{short(v.players[b.seat].name)}</small></span>)}
            </div>
          )}
        </div>
        <div className="hd-trail" aria-label="已打出的牌">
          {v.table.slice(0, -1).slice(-12).map((t, k) => <span key={k} className="hd-trail-item" onClick={() => setZoom(t.kind)}><Card kind={t.kind} size="sm" /><small>{short(v.players[t.seat].name)}</small></span>)}
        </div>
      </section>

      <p className={"hd-status" + (myTurn || picking || choosingTarget ? " mine" : "")} data-testid="hd-status">{status}</p>
      {v.notes.length > 0 && (
        <button className="hd-lastnote" onClick={() => setSheet("notes")}>🔒 {v.notes[v.notes.length - 1].text}</button>
      )}

      <section className={"hd-hand n" + v.hand.length} data-testid="hd-hand">
        {v.hand.length === 0 && <p className="hd-small">手牌打光了——之后还可能收到牌。</p>}
        {v.hand.map((h) => {
          const usable = myTurn ? h.ok : picking;
          return <Card key={h.id} kind={h.kind} size="md" ok={usable} dim={(myTurn || picking) && !usable} selected={sel === h.id} onClick={() => { feel("select"); setSel(sel === h.id ? null : h.id); }} />;
        })}
      </section>

      <div className="hd-actbar">
        {myTurn && (
          <button className="hd-primary" data-testid="hd-play" disabled={!selCard || !selCard.ok || room.pending} onClick={() => sel !== null && act({ type: "PLAY", card: sel })}>
            {!selCard ? "选一张牌" : !selCard.ok ? (selCard.kind === "culprit" ? "犯人只能最后打" : selCard.kind === "detective" ? "手牌 3 张以下才能用" : "现在不能打") : `打出【${KIND_NAME[selCard.kind]}】${selCard.works ? "" : "（无效果）"}`}
          </button>
        )}
        {picking && (
          <button className="hd-primary" data-testid="hd-pick" disabled={!selCard || room.pending} onClick={() => selCard && act({ type: "PICK", card: selCard.id })}>
            {!selCard ? "选一张牌" : pd?.type === "DOG_DISCARD" ? `弃掉【${KIND_NAME[selCard.kind]}】` : `交出【${KIND_NAME[selCard.kind]}】`}
          </button>
        )}
        {choosingTarget && pd?.type === "TARGET" && (
          <div className="hd-targets">
            {pd.targets.map((t) => <button key={t} className="hd-secondary" data-testid={"hd-target-" + t} onClick={() => act({ type: "TARGET", target: t })}>{short(v.players[t].name)}</button>)}
          </div>
        )}
        {!myTurn && !picking && !choosingTarget && v.phase === "PLAY" && (
          <div className="hd-emotes">{HD_EMOTES.map((e) => <button key={e} onClick={() => room.emote(e)}>{e}</button>)}</div>
        )}
      </div>
      {room.error && <p className="hd-error">{room.error}</p>}

      {fx && (
        <div className={"hd-fx k-" + fx.kind} key={fx.id} aria-hidden="true">
          <b>{fx.text}</b>
          <span>{fx.who}</span>
        </div>
      )}
      {zoom && (
        <div className="hd-zoom" onClick={() => setZoom(null)}><Card kind={zoom} size="lg" /></div>
      )}
      {sheet && <Sheet v={v} tab={sheet} setTab={setSheet} />}
      {v.phase !== "PLAY" && v.result && <Result room={room} v={v} />}
    </main>
  );
}

function Sheet({ v, tab, setTab }: { v: HDView; tab: "notes" | "log" | "rules"; setTab: (t: "notes" | "log" | "rules" | null) => void }) {
  return (
    <div className="hd-sheet-wrap" onClick={() => setTab(null)}>
      <div className="hd-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="hd-tabs">
          {(["notes", "log", "rules"] as const).map((t) => <button key={t} className={tab === t ? "on" : ""} onClick={() => setTab(t)}>{{ notes: "我的笔记", log: "记录", rules: "规则" }[t]}</button>)}
          <button className="hd-close" onClick={() => setTab(null)} aria-label="关闭">×</button>
        </div>
        <div className="hd-sheet-body">
          {tab === "notes" && (v.notes.length ? <ul className="hd-notes">{v.notes.map((n, k) => <li key={k}>{n.text}</li>)}</ul> : <p className="hd-small">本局还没有只有你知道的信息。目击、交易、谣言、情报交换的结果会记在这里。</p>)}
          {tab === "log" && <ul className="hd-log">{[...v.log].reverse().map((l, k) => <li key={k} className={l.kind}>{l.text}</li>)}</ul>}
          {tab === "rules" && <Rules open />}
        </div>
      </div>
    </div>
  );
}

const OUTCOME: Record<string, { title: string; sub: string }> = {
  detective: { title: "侦探破案！", sub: "犯人当场认罪" },
  dog: { title: "神犬咬出了犯人！", sub: "汪！就是你" },
  culprit: { title: "犯人逃脱了！", sub: "最后一张，翩然离场" },
};

function Result({ room, v }: { room: Room; v: HDView }) {
  const r = v.result!;
  const n = v.players.length;
  const o = OUTCOME[r.outcome];
  const done = v.phase === "FINISHED";
  const ranking = v.players.map((_, i) => i).sort((a, b) => v.players[b].score - v.players[a].score);
  return (
    <div className={"hd-result o-" + r.outcome}>
      <div className="hd-result-card">
        <div className="hd-result-head">
          <Card kind={r.outcome === "culprit" ? "culprit" : r.outcome} size="md" />
          <div>
            <h2>{o.title}</h2>
            <p>
              {r.outcome === "culprit" ? `${short(v.players[r.culprit].name)} 打出了犯人牌` : `${short(v.players[r.by].name)} 抓到了 ${short(v.players[r.culprit].name)}`}
              {r.accomplices.length > 0 && `；共犯：${r.accomplices.map((i) => short(v.players[i].name)).join("、")}`}
              {r.outcome !== "culprit" && r.winners.length === 0 && "——但立功的人自己是共犯，本局无人立功"}
            </p>
          </div>
        </div>
        <ul className="hd-score">
          {Array.from({ length: n }, (_, i) => i).map((i) => (
            <li key={i} className={(r.gains[i] >= 2 ? "big" : "") + (i === v.me ? " me" : "")}>
              <span className="nm">{short(v.players[i].name)}{i === r.culprit && <em className="bad">犯人</em>}{r.accomplices.includes(i) && <em className="bad">共犯</em>}{i === r.by && r.outcome !== "culprit" && <em>{r.outcome === "dog" ? "神犬" : "侦探"}</em>}</span>
              <span className="hand">{r.hands[i].map((k, j) => <Card key={j} kind={k} size="sm" />)}</span>
              <span className="gain">+{r.gains[i]}</span>
              <span className="tot">{v.players[i].score}</span>
            </li>
          ))}
        </ul>
        {done ? (
          <>
            <div className="hd-final">
              <h3>{v.winners.includes(v.me) ? "你赢了！" : "最终排名"}</h3>
              <ol>{ranking.map((i) => <li key={i} className={v.winners.includes(i) ? "win" : ""}><span>{short(v.players[i].name)}</span><b>{v.players[i].score} 分</b></li>)}</ol>
            </div>
            <div className="hd-dock inline">
              <button className="hd-primary" onClick={() => room.act({ type: "REMATCH" })}>再来一局</button>
              <a className="hd-ghost" href="/">回大厅</a>
            </div>
          </>
        ) : (
          <div className="hd-dock inline">
            <button className="hd-primary" data-testid="hd-ack" disabled={v.ack[v.me] || room.pending} onClick={() => room.act({ type: "ACK" })}>
              {v.ack[v.me] ? `等其他人（${v.ack.filter(Boolean).length}/${n}）` : "下一局"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
