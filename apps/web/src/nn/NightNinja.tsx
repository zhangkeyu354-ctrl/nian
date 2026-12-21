import { tokenRoomView } from "../TokenRoomLifecycle.tsx";
import React, { useEffect, useMemo, useRef, useState } from "react";
import "../fonts/zcool-xiaowei.css";
import "./nn.css";
import { KickButton } from "../KickButton.tsx";
import { feel } from "../drawing/feel.ts";
import { RollingNumber, staggerStyle, toast, useRoomErrorToast, useTurnAlert } from "../feel/index.ts";
import { useNNRoom } from "./nn-net.ts";
import { NinjaCard, HouseCard, PaperScene, Shuriken, PALETTE, Pic } from "./Art.tsx";
import { NN_EMOTES, type NNSnapshot } from "../../../../packages/shared/src/nn-protocol.ts";
import {
  CARDS,
  STAGES,
  KIND_NAME,
  SIDE_NAME,
  MIN_PLAYERS,
  MAX_PLAYERS,
  WIN_SCORE,
  cardName,
  cardText,
  houseName,
  housesFor,
  type House,
  type NNView,
} from "../../../../packages/night-ninja/src/index.ts";

type Room = ReturnType<typeof useNNRoom>;
const storage = {
  get: (k: string) => { try { return localStorage.getItem(k) ?? ""; } catch { return ""; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch {} },
};
const STAGE_HINT: Record<string, string> = {
  spy: "密探可以偷看一名玩家的流派牌。",
  mystic: "隐士偷看流派牌，还能瞥见他一张手牌。",
  trickster: "骗徒各显神通：换牌、盗墓、揭穿、交易、偷窃、审判。",
  blind: "盲眼刺客出手——不看身份，直接击杀。",
  shinobi: "上忍先看身份，再决定要不要下杀手。",
};
const cardLabel = (id: number) => `${cardName(id)}${CARDS[id].n ? " " + CARDS[id].n : ""}`;
const sideClass = (h: House) => h.side;

/* ---------------- 规则说明 ---------------- */
function Rules({ open }: { open?: boolean }) {
  const sample = [0, 6, 12, 13, 14, 15, 16, 17, 18, 24, 30, 31, 32];
  return (
    <details className="nn-panel nn-rules" open={open}>
      <summary>怎么玩</summary>
      <ol>
        <li>每人暗拿一张<b>流派牌</b>：<b>莲花</b>或<b>仙鹤</b>，数字 1 最大；奇数人数时多一张<b>浪人</b>（谁都不帮）。只有你自己能看。</li>
        <li><b>轮抽</b>：每人拿 3 张忍者牌，留 1 张、其余 2 张传给下一位；再从 2 张里留 1 张，另一张弃掉。最后每人手里 2 张。</li>
        <li><b>夜晚</b>按顺序进行五个阶段：<b>密探 → 隐士 → 骗徒 → 盲眼刺客 → 上忍</b>。每个阶段，手里有这类牌的人可以选择亮出；同阶段按牌上的数字 1→6 依次结算。<b>不亮就作废</b>，过了这个阶段就不能再用。</li>
        <li>被击杀的人推倒立牌，<b>不公开流派</b>，还没结算的牌全部失效——但仍可以说话、继续出主意（或者骗人）。</li>
        <li><b>还施僧、殉道者</b>是反应牌：被盲眼刺客或上忍击杀时才打出。<b>首脑</b>活到最后，你的流派直接获胜。</li>
        <li><b>流派揭晓</b>：存活者翻开流派牌。存活者里数字最小（等级最高）的一方获胜，相同就比下一位；<b>获胜流派全员（包括阵亡的人）</b>各得 1 枚荣誉标记。完全平手则所有存活者各得 1 枚。浪人只要活着就得 1 枚。</li>
        <li>荣誉标记是 2、3、4 分的手里剑，只有自己知道分值。某轮结束时有人累计 <b>{WIN_SCORE} 分</b>，最高分者获胜（同分共享胜利）。</li>
        <li>整局<b>随便聊</b>：可以说真话、说假话、互相试探，靠语音或面对面讨论。</li>
      </ol>
      <div className="nn-cardlist">{sample.map((id) => <NinjaCard key={id} id={id} size="md" />)}</div>
    </details>
  );
}

/* ---------------- 入口 ---------------- */
export function NightNinja(credentials: { code?: string; token?: string } = {}) {
  const room = useNNRoom(credentials);
  useRoomErrorToast(room.error);
  const s = room.snapshot;
  const [name, setName] = useState(() => storage.get("nn:name") || storage.get("sk:name"));
  const [code, setCode] = useState(() => new URLSearchParams(location.search).get("room")?.toUpperCase() ?? "");
  const remember = (n: string) => { setName(n); storage.set("nn:name", n); };
  useEffect(() => { document.title = "忍者之夜 · 再来一局"; }, []);
  if (s?.kicked) {
    return (
      <main className="nn-app nn-kicked-page">
        <section className="nn-panel nn-kicked-card" data-testid="nn-kicked">
          <h2>你已被移出本局</h2>
          <p>{credentials.code ? "这局结束后会自动回到房间，语音不受影响。" : "你的座位已由人机接替，本局无法再操作。"}</p>
          {!credentials.code && <a className="nn-primary" href="/?game=nn">回到忍者之夜大厅</a>}
        </section>
      </main>
    );
  }
  if (!s || s.mySeat === null) {
    return (
      <main className="nn-app">
        <div className="nn-hero">
          <PaperScene k="sky" pal={PALETTE.crane} seed={11} moon={[72, 30]} />
          <img src="/assets/night-ninja/shinobi.webp" alt="" onError={(e) => (e.currentTarget.style.display = "none")} />
          <a className="nn-back" href="/">‹ 大厅</a>
          <div className="nn-logo"><h1>忍者之夜</h1><p>NIGHT OF THE NINJA</p></div>
        </div>
        <section className="nn-panel nn-form">
          <label>昵称<input data-testid="nn-name" value={name} maxLength={12} onChange={(e) => remember(e.target.value)} placeholder="你的名字" /></label>
          {s && s.mySeat === null ? (
            <button className="nn-primary" data-testid="nn-claim" disabled={room.pending} onClick={() => room.claim(name)}>入座 {s.code}</button>
          ) : (
            <>
              <button className="nn-primary" data-testid="nn-create" disabled={room.pending} onClick={() => room.create(name)}>创建房间</button>
              <div className="nn-join">
                <input value={code} maxLength={4} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="房间号" />
                <button className="nn-secondary" disabled={room.pending || code.length !== 4} onClick={() => room.join(code, name)}>加入</button>
              </div>
            </>
          )}
          {room.error && <p className="nn-error">{room.error}</p>}
        </section>
        <Rules />
      </main>
    );
  }
  return tokenRoomView(room, "nn", !!credentials.code, "nn-ghost", s.view ? <Game room={room} s={s} v={s.view} /> : <Lobby room={room} s={s} />);
}

/* ---------------- 房间 ---------------- */
function Lobby({ room, s }: { room: Room; s: NNSnapshot }) {
  const me = s.players.find((p) => p.id === s.mySeat)!;
  const host = s.hostId === me.id;
  const full = s.players.length === s.count;
  const allReady = full && s.players.every((p) => p.ready);
  const [copied, setCopied] = useState(false);
  const share = async () => {
    try { await navigator.clipboard.writeText(location.origin + "/?game=nn&room=" + s.code); setCopied(true); toast("已复制邀请链接", "success"); setTimeout(() => setCopied(false), 1500); } catch {}
  };
  const houses = housesFor(s.count);
  return (
    <main className="nn-app">
      <a className="nn-back" href="/">‹ 大厅</a>
      <header className="nn-head">
        <h1>忍者之夜</h1>
        <button className="nn-code" onClick={share}><span>房间号</span><b data-testid="nn-room-code">{s.code}</b><small>{copied ? "已复制邀请链接" : "点击复制邀请链接"}</small></button>
      </header>
      <section className="nn-panel">
        <div className="nn-row">
          <h2>座位 {s.players.length}/{s.count}</h2>
          {host && (
            <div className="nn-stepper">
              <button disabled={s.count <= Math.max(MIN_PLAYERS, s.players.length)} onClick={() => room.act({ type: "SET_COUNT", count: s.count - 1 })} aria-label="减少人数">−</button>
              <span>{s.count} 人</span>
              <button disabled={s.count >= MAX_PLAYERS} onClick={() => room.act({ type: "SET_COUNT", count: s.count + 1 })} aria-label="增加人数">+</button>
            </div>
          )}
        </div>
        <p className="nn-hint" style={{ textAlign: "left", margin: "0 0 10px" }}>
          本局流派牌：莲花 1–{Math.floor(s.count / 2)}、仙鹤 1–{Math.floor(s.count / 2)}{s.count % 2 ? "、浪人" : ""}（共 {houses.length} 张）
        </p>
        <ul className="nn-seats">
          {Array.from({ length: s.count }, (_, i) => {
            const p = s.players[i];
            return (
              <li key={i} className={p ? (p.ready ? "ready" : "") : "empty"}>
                <span className="nn-seat-no">{i + 1}</span>
                <span className="nn-seat-name">{p ? p.name.replace(/^🤖/, "") : "等待加入"}{p?.id === s.hostId && <em>房主</em>}{p && p.id === me.id && <em>我</em>}</span>
                {p && <span className="nn-seat-state">{p.bot ? "人机" : p.ready ? "已准备" : p.connected ? "未准备" : "离线"}</span>}
                {host && p && p.bot && <button className="nn-ghost" style={{ minHeight: 30, padding: "2px 8px" }} onClick={() => room.act({ type: "REMOVE_BOT", seat: i })}>移除</button>}
                {host && p && !p.bot && p.id !== me.id && <KickButton name={p.name} onKick={() => room.act({ type: "KICK", seat: i })} />}
              </li>
            );
          })}
        </ul>
        {host && !full && <button className="nn-ghost" style={{ width: "100%", marginTop: 10 }} data-testid="nn-add-bot" onClick={() => room.act({ type: "ADD_BOT" })}>＋ 加一个人机</button>}
      </section>
      {room.error && <p className="nn-error">{room.error}</p>}
      <Rules />
      <div className="nn-dock">
        <button className={me.ready ? "nn-secondary" : "nn-primary"} data-testid="nn-ready" disabled={room.pending} onClick={() => room.act({ type: "READY" })}>{me.ready ? "取消准备" : "准备"}</button>
        {host && <button className="nn-primary" data-testid="nn-start" disabled={!allReady || room.pending} onClick={() => room.act({ type: "START" })}>{allReady ? "开始" : full ? "等大家准备" : "人还没齐"}</button>}
        <button className="nn-ghost" onClick={() => room.act({ type: "LEAVE" }).then(() => (location.href = "/"))}>离开</button>
      </div>
    </main>
  );
}

/* ---------------- 倒计时 ---------------- */
function Timer({ deadline, offset }: { deadline: number | null; offset: number }) {
  const [now, setNow] = useState(Date.now());
  const total = useRef(0);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, []);
  if (!deadline) return null;
  const left = Math.max(0, Math.ceil((deadline - now - offset) / 1000));
  if (left > total.current || total.current - left > 90) total.current = left;
  const frac = total.current ? left / total.current : 0;
  const C = 2 * Math.PI * 19;
  return (
    <div className={"nn-timer" + (left <= 8 ? " hurry" : "")}>
      <svg width="46" height="46" viewBox="0 0 46 46">
        <circle cx="23" cy="23" r="19" stroke="rgba(255,255,255,.15)" strokeWidth="4" fill="none" />
        <circle cx="23" cy="23" r="19" stroke={left <= 8 ? "#ff5a62" : "#d8b462"} strokeWidth="4" fill="none" strokeDasharray={C} strokeDashoffset={C * (1 - frac)} strokeLinecap="round" />
      </svg>
      <b>{left}</b>
    </div>
  );
}

/** 座位印章：朱印式圆章，外圈颜色 = 已知流派；阵亡盖「亡」字 */
function Seal({ no, side, dead }: { no: number; side?: string; dead?: boolean }) {
  return (
    <span className={"nn-seal" + (side ? " s-" + side : "") + (dead ? " dead" : "")} aria-hidden="true">
      <b>{no}</b>
      {dead && <i>亡</i>}
    </span>
  );
}

/** 立牌（剪影） */
function Standee({ side }: { side?: string }) {
  const c = side === "lotus" ? "#2f72c4" : side === "crane" ? "#c1262f" : side === "ronin" ? "#7a49c2" : "#d8b462";
  return (
    <svg className="nn-standee" viewBox="0 0 26 32" aria-hidden="true">
      <ellipse cx="13" cy="30" rx="10" ry="2" fill="#000" opacity=".45" />
      <rect x="3" y="27" width="20" height="3" rx="1.5" fill={c} />
      <circle cx="13" cy="7" r="4.6" fill="#0e0a10" stroke={c} strokeWidth="1" />
      <path d="M 13 12 q -7 2 -8 15 h 16 q -1 -13 -8 -15 z" fill="#0e0a10" stroke={c} strokeWidth="1" />
      <path d="M 8.5 6 h 9" stroke="#f4ead6" strokeWidth="1.2" />
    </svg>
  );
}

/* ---------------- 对局 ---------------- */
function Game({ room, s, v }: { room: Room; s: NNSnapshot; v: NNView }) {
  const [sel, setSel] = useState<number[]>([]);
  const [cards, setCards] = useState<number[]>([]);
  const [tab, setTab] = useState<"notes" | "log" | "rules">("notes");
  const [give, setGive] = useState<number | null>(null);
  const [take, setTake] = useState<number | null>(null);
  const pd = v.pending;
  const mine = !!pd?.mine;
  const pkey = `${v.round}:${v.phase}:${v.stage}:${pd?.type}:${pd?.seat}:${(pd as any)?.card}`;
  useEffect(() => { setSel([]); setCards([]); setGive(null); setTake(null); }, [pkey, v.draftStep]);

  // 音效 + 动效：轮到我 / 有人死亡 / 换阶段 / 拿到标记
  const prev = useRef<NNView | null>(null);
  const [fx, setFx] = useState<{ id: number; kind: "kill" | "stage" | "token"; text: string; sub?: string; art?: string } | null>(null);
  const fxTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const show = (f: Omit<NonNullable<typeof fx>, "id">, ms: number) => {
    clearTimeout(fxTimer.current);
    setFx({ ...f, id: Date.now() });
    fxTimer.current = setTimeout(() => setFx(null), ms);
  };
  useEffect(() => {
    const p = prev.current;
    prev.current = v;
    if (!p) return;
    const died = v.players.map((q, i) => (p.players[i]?.alive && !q.alive ? i : -1)).filter((i) => i >= 0);
    if (died.length) show({ kind: "kill", text: died.includes(v.me) ? "你被击杀了" : died.map((i) => `${i + 1}号`).join("、") + " 阵亡", sub: died.includes(v.me) ? "倒下了也能继续说话、出主意" : undefined }, 1800);
    else if (v.phase === "NIGHT" && v.stage !== null && v.stage < 5 && (p.stage !== v.stage || p.phase !== "NIGHT")) show({ kind: "stage", text: KIND_NAME[STAGES[v.stage]] + "阶段", art: STAGES[v.stage] === "trickster" ? "troublemaker" : STAGES[v.stage] }, 1000);
    else if (v.myTokens.length > p.myTokens.length) show({ kind: "token", text: `+${v.myTokens.reduce((a, b) => a + b, 0) - p.myTokens.reduce((a, b) => a + b, 0)} 分`, sub: "获得荣誉标记" }, 1500);
    if (died.length) feel("stamp");
    if ((mine && !p.pending?.mine) || (v.deciding && !p.deciding && v.playable.length)) feel("turn");
    if (v.phase === "FINISHED" && p.phase !== "FINISHED") feel(v.winners.includes(v.me) ? "win" : "lose");
  }, [v]);

  const [afkTarget, setAfkTarget] = useState<number | null>(null);
  const targets = mine && pd?.type === "TARGET" ? pd.targets ?? [] : null;
  const need = mine && pd?.type === "TARGET" && CARDS[pd.card].trick === "shapeshifter" ? 2 : 1;
  const tapPlayer = (i: number) => {
    if (targets) {
      if (!targets.includes(i)) return;
      feel("select");
      setSel((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : need === 1 ? [i] : [...cur, i].slice(-2)));
      return;
    }
    if (v.phase !== "FINISHED" && i !== v.me && s.players[i] && !s.players[i].bot) {
      setAfkTarget(i);
    }
  };
  const actingSeat = pd?.seat ?? null;
  const myAction = mine || (v.deciding && v.playable.length > 0) || (v.phase === "DRAFT" && v.picked === null);
  const actionRef = useRef<HTMLElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  const { turnFlash } = useTurnAlert(myAction, { bannerRef: topRef });
  const [zoom, setZoom] = useState<{ card?: number; house?: House } | null>(null);
  const wasMine = useRef(false);
  useEffect(() => {
    if (myAction && !wasMine.current) actionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    wasMine.current = myAction;
  }, [myAction, pkey]);
  const stageKind = v.stage !== null && v.stage < 5 ? STAGES[v.stage] : null;

  const [sheet, setSheet] = useState(false);
  const unread = v.notes.length;
  const seenNotes = useRef(0);
  useEffect(() => { if (sheet) seenNotes.current = unread; }, [sheet, unread]);
  const finished = v.phase === "FINISHED";
  const isHost = s.hostId === s.mySeat;
  const vote = s.vote ?? null;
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
    <main className={"nn-app nn-table" + (finished ? " finished" : "")}>
      <div ref={topRef} className={"nn-top" + (turnFlash ? " feel-turn-flash" : "")}>
        <a className="nn-back" href="/" aria-label="返回大厅">‹</a>
        <span className="nn-round">第 {v.round} 轮</span>
        <span className="nn-bag"><Shuriken hidden size={16} />{v.bagCount}</span>
        <span className="nn-spacer" />
        <span className="nn-bag">{s.code}</span>
        {!finished && <Timer deadline={s.deadline} offset={room.offset.current} />}
      </div>
      {vote && (
        <div className="nn-afk-vote" role="status">
          {vote.target === v.me ? (
            <>
              <span>大家觉得你可能挂机了…</span>
              <button type="button" className="nn-afk-btn-primary" onClick={() => doAfk({ type: "VOTE_NO" })}>我还在！</button>
            </>
          ) : (
            <>
              <span>{s.players[vote.by]?.name ?? ""} 发起投票：让人机接替 {s.players[vote.target]?.name ?? ""}（{vote.yes.length}/{vote.need}）</span>
              <div className="nn-afk-vote-acts">
                {vote.by === v.me ? (
                  <button type="button" onClick={() => doAfk({ type: "VOTE_NO" })}>撤回</button>
                ) : vote.yes.includes(v.me) ? (
                  <button type="button" onClick={() => doAfk({ type: "VOTE_NO" })}>改为不同意</button>
                ) : (
                  <button type="button" className="nn-afk-btn-primary" onClick={() => doAfk({ type: "VOTE_KICK", seat: vote.target })}>同意</button>
                )}
              </div>
            </>
          )}
        </div>
      )}
      {!finished && (
        <div className="nn-stages">
          {STAGES.map((k, i) => {
            const done = (v.phase === "NIGHT" && (v.stage ?? 0) > i) || v.phase === "ROUND_END";
            const now = v.phase === "NIGHT" && v.stage === i;
            return (
              <div key={k} className={"nn-stage" + (now ? " now" : done ? " done" : "")}>
                <span className="nn-stage-dot"><PaperScene k={k === "trickster" ? "troublemaker" : k} pal={PALETTE[k]} seed={i} moon={[50, 30]} /><Pic name={k === "trickster" ? "troublemaker" : k} /></span>
                <span>{KIND_NAME[k].replace("盲眼", "")}</span>
              </div>
            );
          })}
        </div>
      )}

      {!finished && (
        <section className={"nn-players n" + v.players.length}>
          {v.players.map((p, i) => {
            const seen = v.seen[i];
            const pub = p.house;
            const isT = targets?.includes(i);
            const sp = s.players[i];
            const isTakenOver = !!sp?.bot && !/^🤖|^人机/.test(sp.name);
            const isOffline = !!sp && !sp.bot && !sp.connected;
            const tappable = !targets && !finished && i !== v.me && !!sp && !sp.bot;
            return (
              <button
                key={i}
                type="button"
                className={["nn-player", i === v.me && "me", !p.alive && "dead", targets && (isT ? "target" : "not-target"), sel.includes(i) && "picked", actingSeat === i && "acting", tappable && "tappable"].filter(Boolean).join(" ")}
                onClick={() => tapPlayer(i)}
                aria-label={`${i + 1}号 ${p.name}${p.alive ? "" : "（已死亡）"}`}
                data-testid={`nn-seat-${i}`}
              >
                <div className="nn-prow">
                  <Seal no={i + 1} side={(pub ?? (i !== v.me ? seen : undefined))?.side} dead={!p.alive} />
                  <div className="nn-pmain">
                    <div className="nn-pname">
                      {p.name.replace(/^🤖/, "")}
                      {isTakenOver && <span className="nn-tag-bot">托管</span>}
                      {isOffline && <span className="nn-tag-off">离线</span>}
                    </div>
                    <div className="nn-psub">
                      {i === v.me && <em className="me">我</em>}
                      {pub ? <span className={"nn-house-txt " + pub.side}>{houseName(pub)}</span> : seen && i !== v.me ? <span className={"nn-house-txt seen " + seen.side}>👁 {houseName(seen)}</span> : /^🤖/.test(p.name) ? <em>人机</em> : null}
                    </div>
                  </div>
                  <span className="nn-ptok" aria-label={`${p.tokenCount} 枚荣誉标记`}><Shuriken hidden size={14} /><b>{p.tokenCount}</b></span>
                </div>
                {p.played.length > 0 && (
                  <div className="nn-played">
                    {p.played.map((c) => (
                      <span key={c} className={"nn-slip k-" + CARDS[c].kind} title={cardLabel(c)}>
                        <span className="nn-slip-art"><PaperScene k={CARDS[c].trick ?? CARDS[c].kind} pal={PALETTE[CARDS[c].kind]} seed={c + 2} moon={[50, 30]} /><Pic name={CARDS[c].trick ?? CARDS[c].kind} /></span>
                        <span className="nn-slip-name">{cardName(c)}</span>
                      </span>
                    ))}
                  </div>
                )}
                {room.emotes.filter((e) => e.seat === i).slice(-1).map((e) => <span key={e.at} className="nn-emote">{e.emoji}</span>)}
              </button>
            );
          })}
        </section>
      )}

      {afkPlayer && (
        <div className="nn-afk-backdrop" onClick={() => setAfkTarget(null)}>
          <div className="nn-afk-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <h3>{afkPlayer.name} 好像挂机了？</h3>
            <p className="nn-afk-desc">{isHost ? "接替后，人机会替他打完这局。" : "发起投票并过半后，人机会替他打完这局。"}</p>
            <div className="nn-afk-actions">
              {isHost ? (
                <button type="button" className="nn-afk-btn-danger" onClick={() => doAfk({ type: "TAKEOVER", seat: afkPlayer.seat })}>让人机接替他</button>
              ) : (
                <button type="button" className="nn-afk-btn-danger" onClick={() => doAfk({ type: "VOTE_KICK", seat: afkPlayer.seat })}>
                  发起投票让人机接替（需要 {voteNeedFor(afkPlayer.seat)} 票）
                </button>
              )}
              <button type="button" onClick={() => setAfkTarget(null)}>取消</button>
            </div>
          </div>
        </div>
      )}
      {!finished && <StageBar v={v} stageKind={stageKind} />}

      <section ref={actionRef} className={"nn-action" + (myAction ? " mine" : "")} data-testid="nn-action">
        <Action room={room} v={v} sel={sel} setSel={setSel} cards={cards} setCards={setCards} give={give} setGive={setGive} take={take} setTake={setTake} need={need} />
      </section>
      {room.error && <p className="nn-error">{room.error}</p>}
      {!finished && (() => {
        const mine = v.notes.filter((n) => n.round === v.round);
        return (
          <section className="nn-intel" aria-label="我的情报">
            <h4>🔒 我的情报 <small>仅自己可见 · 第{v.round}轮</small></h4>
            {mine.length ? <ul>{[...mine].reverse().map((n, i) => <li key={i} className={i === 0 ? "new" : ""}>{n.text.replace(/🤖/g, "")}</li>)}</ul> : <p className="nn-intel-empty">本轮还没有获得情报</p>}
          </section>
        );
      })()}
      {fx && (
        <div key={fx.id} className={"nn-fx " + fx.kind} aria-live="polite">
          {fx.kind === "kill" && <i className="nn-fx-slash" />}
          {fx.kind === "stage" && fx.art && <span className="nn-fx-art"><Pic name={fx.art} /></span>}
          {fx.kind === "token" && <Shuriken value={4} size={64} />}
          <b>{fx.text}</b>
          {fx.sub && <small>{fx.sub}</small>}
        </div>
      )}

      {!finished && <Tray v={v} onZoom={setZoom} onInfo={() => setSheet(true)} badge={Math.max(0, unread - seenNotes.current)} />}
      {zoom && (
        <div className="nn-modal" onClick={() => setZoom(null)} role="dialog" aria-label="查看卡牌">
          <div>
            {zoom.card !== undefined ? <NinjaCard id={zoom.card} size="lg" /> : <HouseCard house={zoom.house ?? null} size="lg" stale={v.myDoubt} />}
            <p>点任意处关闭</p>
          </div>
        </div>
      )}
      {sheet && (
        <div className="nn-sheet-mask" onClick={() => setSheet(false)}>
          <section className="nn-sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="情报与记录">
            <i className="nn-grip" />
            <div className="nn-tabs">
              <button className={tab === "notes" ? "on" : ""} onClick={() => setTab("notes")}>🔒 我的情报</button>
              <button className={tab === "log" ? "on" : ""} onClick={() => setTab("log")}>📜 公开记录</button>
              <button className={tab === "rules" ? "on" : ""} onClick={() => setTab("rules")}>📖 规则</button>
            </div>
            {tab === "notes" ? (
              <ul className="nn-log">{[...v.notes].reverse().map((n, i) => <li key={i} className="note"><small>第{n.round}轮</small>{n.text.replace(/🤖/g, "")}</li>)}</ul>
            ) : tab === "log" ? (
              <ul className="nn-log">{[...v.log].reverse().map((l, i) => <li key={i} className={l.kind ?? ""}><small>第{l.round}轮</small>{l.text.replace(/🤖/g, "")}</li>)}</ul>
            ) : (
              <div className="nn-log"><Rules open /></div>
            )}
            <div className="nn-emotes">{NN_EMOTES.map((e) => <button key={e} onClick={() => { room.emote(e); setSheet(false); }} aria-label={"表情 " + e}>{e}</button>)}</div>
          </section>
        </div>
      )}
    </main>
  );
}

function StageBar({ v, stageKind }: { v: NNView; stageKind: string | null }) {
  let k = "back", title = "", text = "", pic = "";
  if (v.phase === "DRAFT") { k = "mystic"; title = `轮抽 · 第 ${v.draftStep} 步`; text = v.draftStep === 1 ? "3 张留 1 张，其余传给下一位" : "2 张留 1 张，另一张弃掉"; }
  else if (v.phase === "NIGHT" && stageKind) {
    k = stageKind; title = `${KIND_NAME[stageKind as keyof typeof KIND_NAME]}阶段`; text = STAGE_HINT[stageKind];
    const pd = v.pending;
    if (pd && pd.type !== "REACT" && (pd as any).card >= 0) pic = CARDS[(pd as any).card].trick ?? CARDS[(pd as any).card].kind;
    if (pd && !pd.mine) text = pd.type === "REACT" ? `${pd.seat + 1}号 遭到袭击……` : `${pd.seat + 1}号 的【${cardLabel(pd.card)}】正在行动`;
  } else if (v.phase === "ROUND_END") { k = "martyr"; title = "流派揭晓"; text = "大家都点「继续」后进入下一轮"; }
  return (
    <div className="nn-stagebar">
      <span className="nn-stage-thumb"><PaperScene k="sky" pal={PALETTE[k]} seed={v.round} moon={[50, 40]} /><Pic name={pic || (k === "trickster" ? "troublemaker" : k)} /></span>
      <div>
        <h3>{title}</h3>
        {text && <p>{text}</p>}
      </div>
    </div>
  );
}

/** 底部常驻托盘：我的流派、手牌、标记，一眼看全；右侧打开情报 */
function Tray({ v, onZoom, onInfo, badge }: { v: NNView; onZoom: (z: { card?: number; house?: House }) => void; onInfo: () => void; badge: number }) {
  const sum = v.myTokens.reduce((a, b) => a + b, 0);
  return (
    <section className="nn-tray" aria-label="我的牌">
      <button type="button" className="nn-tray-house" onClick={() => onZoom({ house: v.myHouse })} aria-label="放大查看我的流派">
        <HouseCard house={v.myHouse} size="sm" stale={v.myDoubt} />
      </button>
      <div className="nn-tray-hand">
        {v.hand.length ? v.hand.map((c) => <NinjaCard key={c} id={c} size="sm" showText={false} dim={v.phase === "NIGHT" && !isLive(v, c)} onClick={() => onZoom({ card: c })} />) : <span className="nn-empty">没有手牌</span>}
      </div>
      <div className="nn-tray-side">
        <div className="nn-tray-score"><Shuriken value={sum ? 4 : undefined} hidden={!sum} size={22} /><b>{sum}</b><small>/{WIN_SCORE}</small></div>
        <button type="button" className="nn-tray-info" onClick={onInfo}>情报{badge > 0 && <i>{badge}</i>}</button>
      </div>
    </section>
  );
}

/** 手牌在本轮还能不能用（过了阶段就作废） */
function isLive(v: NNView, c: number) {
  const k = CARDS[c].kind;
  const i = STAGES.indexOf(k);
  if (i < 0) return true;
  return v.stage !== null && i >= v.stage;
}

function Action(props: {
  room: Room; v: NNView; sel: number[]; setSel: (x: number[]) => void; cards: number[]; setCards: (x: number[]) => void;
  give: number | null; setGive: (x: number | null) => void; take: number | null; setTake: (x: number | null) => void; need: number;
}) {
  const { room, v, sel, cards, setCards, give, setGive, take, setTake, need } = props;
  const act = room.act;
  const busy = room.pending;
  const pd = v.pending;

  if (v.phase === "DRAFT") {
    if (v.picked !== null || !v.offer) return <div className="nn-waiting"><i className="nn-spin" />已选好，等其他人</div>;
    return (
      <div className="nn-panel">
        <p className="nn-ask">{v.draftStep === 1 ? "留下哪一张？" : "最后再留一张"}</p>
        <p className="nn-hint" style={{ marginTop: 0 }}>{v.draftStep === 1 ? "另外两张会传给下一位玩家" : "另一张会弃到桌中央"}</p>
        <div className="nn-cards">
          {v.offer.map((c) => <NinjaCard key={c} id={c} size="md" selected={cards.includes(c)} onClick={() => { feel("select"); setCards([c]); }} />)}
        </div>
        <div className="nn-btns"><button className="nn-primary" data-testid="nn-draft-go" disabled={busy || cards.length !== 1} onClick={() => act({ type: "DRAFT_PICK", card: cards[0] })}>留下这张</button></div>
      </div>
    );
  }
  if (v.phase === "ROUND_END" || v.phase === "FINISHED") return <Result room={room} v={v} />;

  if (pd?.mine) return <MyTurn {...props} />;
  if (pd && !pd.mine)
    return <div className="nn-waiting"><i className="nn-spin" />{pd.type === "REACT" ? `${pd.seat + 1}号 被${(pd as any).attacker + 1}号 瞄准了` : `${pd.seat + 1}号 正在结算【${cardLabel(pd.card)}】`}</div>;
  if (v.deciding && v.playable.length) {
    const k = KIND_NAME[STAGES[v.stage!]];
    return (
      <div className="nn-panel">
        <p className="nn-ask">要亮出{k}吗？</p>
        <p className="nn-hint" style={{ marginTop: 0 }}>所有人同时亮牌。<b>现在不亮，这张牌本轮就作废。</b></p>
        <div className="nn-cards">
          {v.playable.map((c) => <NinjaCard key={c} id={c} size="md" selected={cards.includes(c)} onClick={() => { feel("select"); setCards(cards.includes(c) ? cards.filter((x) => x !== c) : [...cards, c]); }} />)}
        </div>
        <div className="nn-btns">
          <button className="nn-secondary" disabled={busy} onClick={() => act({ type: "DECIDE", cards: [] })} data-testid="nn-skip">不亮</button>
          <button className="nn-primary" disabled={busy || !cards.length} onClick={() => act({ type: "DECIDE", cards })} data-testid="nn-play">亮牌</button>
        </div>
      </div>
    );
  }
  return <div className="nn-waiting"><i className="nn-spin" />等待有{v.stage !== null && v.stage < 5 ? KIND_NAME[STAGES[v.stage]] : "牌"}的人决定要不要亮牌</div>;
}

function MyTurn({ room, v, sel, setSel, give, setGive, take, setTake, need }: Parameters<typeof Action>[0]) {
  const act = room.act;
  const busy = room.pending;
  const pd = v.pending!;
  const name = (i: number) => (i === v.me ? "你自己" : `${i + 1}号 ${v.players[i].name.replace(/^🤖/, "")}`);
  const Card = ({ id }: { id: number }) => (
    <div className="nn-cardline">
      <NinjaCard id={id} size="sm" showText={false} />
      <p><b>{cardLabel(id)}</b>{cardText(id)}</p>
    </div>
  );
  switch (pd.type) {
    case "TARGET": {
      const c = CARDS[pd.card];
      const verb = c.kind === "blind" || c.trick === "judge" ? "击杀" : c.trick === "thief" ? "拿标记" : "查看";
      return (
        <div className="nn-panel">
          <Card id={pd.card} />
          <p className="nn-ask">{need === 2 ? "选两名玩家（可以包括你自己）" : `选择要${verb}的玩家`}</p>
          <div className={"nn-targets" + ((pd.targets ?? []).length > 6 ? " many" : "")}>
            {(pd.targets ?? []).map((t) => (
              <button key={t} type="button" className={"nn-target" + (sel.includes(t) ? " on" : "")} onClick={() => { feel("select"); setSel(sel.includes(t) ? sel.filter((x) => x !== t) : need === 1 ? [t] : [...sel, t].slice(-2)); }}>
                <span className="nn-seal"><b>{t + 1}</b></span>
                <span>{t === v.me ? "我自己" : v.players[t].name.replace(/^🤖/, "")}</span>
              </button>
            ))}
          </div>
          <div className="nn-btns">
            <button className="nn-ghost" disabled={busy} onClick={() => act({ type: "CHOOSE", choice: "forfeit" })}>不发动</button>
            <button className="nn-primary" disabled={busy || sel.length !== need} onClick={() => act({ type: "TARGET", target: sel[0], ...(need === 2 ? { target2: sel[1] } : {}) })} data-testid="nn-confirm-target">确定</button>
          </div>
        </div>
      );
    }
    case "SHAPESHIFT":
      return (
        <div className="nn-panel">
          <p className="nn-hint">{name(pd.a)}：<b>{houseName(v.seen[pd.a] ?? v.myHouse)}</b>　{name(pd.b)}：<b>{houseName(v.seen[pd.b] ?? v.myHouse)}</b></p>
          <div className="nn-cards"><HouseCard house={v.seen[pd.a] ?? v.myHouse} size="md" /><HouseCard house={v.seen[pd.b] ?? v.myHouse} size="md" /></div>
          <p className="nn-hint">要秘密交换这两张流派牌吗？他们自己不会知道。</p>
          <div className="nn-btns">
            <button className="nn-secondary" disabled={busy} onClick={() => act({ type: "CHOOSE", choice: "keep" })}>不换</button>
            <button className="nn-primary" disabled={busy} onClick={() => act({ type: "CHOOSE", choice: "swap" })}>交换</button>
          </div>
        </div>
      );
    case "TROUBLE":
      return (
        <div className="nn-panel">
          <div className="nn-cards"><HouseCard house={v.seen[pd.target]} size="md" /></div>
          <p className="nn-hint">{name(pd.target)} 是 <b>{houseName(v.seen[pd.target])}</b>。要把它翻开给所有人看吗？</p>
          <div className="nn-btns">
            <button className="nn-secondary" disabled={busy} onClick={() => act({ type: "CHOOSE", choice: "keep" })}>保密</button>
            <button className="nn-primary" disabled={busy} onClick={() => act({ type: "CHOOSE", choice: "reveal" })}>公开</button>
          </div>
        </div>
      );
    case "MERCHANT_LOOK":
      return (
        <div className="nn-panel">
          <Card id={pd.card} />
          <p className="nn-hint">要看 {name(pd.target)} 的什么？</p>
          <div className="nn-btns">
            <button className="nn-secondary" disabled={busy} onClick={() => act({ type: "CHOOSE", choice: "house" })}>流派牌</button>
            <button className="nn-primary" disabled={busy || !pd.targetTokens} onClick={() => act({ type: "CHOOSE", choice: "token" })}>{pd.targetTokens ? "1 枚荣誉标记" : "他没有标记"}</button>
          </div>
        </div>
      );
    case "MERCHANT_SWAP": {
      const n = pd.targetTokens ?? 0;
      return (
        <div className="nn-panel">
          <p className="nn-hint">用你的 1 枚标记换 {name(pd.target)} 的 1 枚？{pd.seenValue ? `（你看到的是第 ${(pd.seenIdx ?? 0) + 1} 枚：${pd.seenValue} 分）` : ""}</p>
          <p className="nn-hint">给出：</p>
          <div className="nn-tokpick">{v.myTokens.map((t, i) => <button key={i} className={give === i ? "on" : ""} onClick={() => setGive(i)}><Shuriken value={t} size={32} /></button>)}</div>
          <p className="nn-hint">拿走：</p>
          <div className="nn-tokpick">
            {Array.from({ length: n }, (_, i) => (
              <button key={i} className={take === i ? "on" : ""} onClick={() => setTake(i)}>
                <Shuriken hidden={!(pd.seenIdx === i && pd.seenValue)} value={pd.seenIdx === i ? pd.seenValue : undefined} size={32} /><small>第{i + 1}枚</small>
              </button>
            ))}
          </div>
          <div className="nn-btns">
            <button className="nn-secondary" disabled={busy} onClick={() => act({ type: "CHOOSE", choice: "keep" })}>不换</button>
            <button className="nn-primary" disabled={busy || give === null || take === null} onClick={() => act({ type: "CHOOSE", choice: "swap", give: give!, take: take! })}>交换</button>
          </div>
        </div>
      );
    }
    case "DIG":
      return (
        <div className="nn-panel">
          <p className="nn-hint">弃牌堆顶的牌，拿走一张：</p>
          <div className="nn-cards">{pd.options.map((c, i) => <NinjaCard key={c} id={c} size="md" onClick={() => !busy && act({ type: "CHOOSE", choice: "pick", index: i })} />)}</div>
        </div>
      );
    case "DIG_PLAY": {
      const later = STAGES.indexOf(CARDS[pd.got].kind) > (v.stage ?? 0);
      return (
        <div className="nn-panel">
          <Card id={pd.got} />
          <p className="nn-hint">{later ? "可以现在立刻打出，也可以留到它自己的阶段再打。" : "它的阶段已经过了：现在打出，或者留在手里（之后不能再用）。"}</p>
          <div className="nn-btns">
            <button className="nn-secondary" disabled={busy} onClick={() => act({ type: "CHOOSE", choice: "keep" })}>{later ? "留着" : "留在手里"}</button>
            <button className="nn-primary" disabled={busy} onClick={() => act({ type: "CHOOSE", choice: "now" })}>立刻打出</button>
          </div>
        </div>
      );
    }
    case "SHINOBI":
      return (
        <div className="nn-panel">
          <div className="nn-cards"><HouseCard house={v.seen[pd.target]} size="md" /></div>
          <p className="nn-hint">{name(pd.target)} 是 <b>{houseName(v.seen[pd.target])}</b>。要下杀手吗？</p>
          <div className="nn-btns">
            <button className="nn-secondary" disabled={busy} onClick={() => act({ type: "CHOOSE", choice: "spare" })}>放过</button>
            <button className="nn-primary" disabled={busy} onClick={() => act({ type: "CHOOSE", choice: "kill" })}>击杀</button>
          </div>
        </div>
      );
    case "REACT": {
      const monk = v.hand.find((c) => CARDS[c].kind === "monk");
      const martyr = v.hand.find((c) => CARDS[c].kind === "martyr");
      return (
        <div className="nn-alert">
          <h3>你遭到袭击！</h3>
          <p className="nn-hint" style={{ color: "#ffd9db" }}>{name(pd.attacker)} 的【{cardName(pd.card)}】要击杀你。</p>
          {(monk !== undefined || martyr !== undefined) && <div className="nn-cards">{[monk, martyr].filter((x): x is number => x !== undefined).map((c) => <NinjaCard key={c} id={c} size="sm" showText={false} />)}</div>}
          <div className="nn-btns" style={{ flexWrap: "wrap" }}>
            {monk !== undefined && <button className="nn-primary" disabled={busy} onClick={() => act({ type: "CHOOSE", choice: "monk" })}>还施僧：反杀</button>}
            {martyr !== undefined && <button className="nn-secondary" disabled={busy} onClick={() => act({ type: "CHOOSE", choice: "martyr" })}>殉道者：拿 1 枚标记</button>}
            <button className={monk === undefined && martyr === undefined ? "nn-secondary" : "nn-ghost"} disabled={busy} onClick={() => act({ type: "CHOOSE", choice: "none" })}>{monk === undefined && martyr === undefined ? "……（倒下）" : "不打出"}</button>
          </div>
        </div>
      );
    }
  }
  return null;
}

const SIDE_ZH: Record<string, string> = { lotus: "莲花", crane: "仙鹤", none: "无人", tie: "平手" };

function Result({ room, v }: { room: Room; v: NNView }) {
  const r = v.result;
  const end = v.phase === "FINISHED";
  const win = r?.winner;
  const nm = (i: number) => v.players[i].name.replace(/^🤖/, "");
  const host = room.snapshot?.hostId === room.snapshot?.mySeat;
  const roundLog = v.log.filter((l) => l.round === v.round && (l.kind === "kill" || l.kind === "reveal" || l.kind === "token"));
  const iGain = !!r?.gainers.includes(v.me);

  if (!end) {
    const title = win === "lotus" ? "莲花派获胜" : win === "crane" ? "仙鹤派获胜" : win === "none" ? "无人获胜" : "两派平手";
    const sub = r?.mastermind !== null && r?.mastermind !== undefined ? `${r.mastermind + 1}号 亮出首脑！` : win === "tie" ? "存活者各得 1 枚标记" : win === "none" ? "浪人首脑搅局" : "全派（包括阵亡者）各得 1 枚标记";
    const art = win === "lotus" ? "lotus" : win === "crane" ? "crane" : "ronin";
    return (
      <div className="nn-result">
        <div className={"nn-banner w-" + art}>
          <PaperScene k="sky" pal={PALETTE[art]} seed={v.round} moon={[50, 34]} />
          <Pic name={art} />
          <h2>{title}<small>{sub}</small></h2>
          <span className={"nn-mychip" + (iGain ? " gain" : "")}>{iGain ? "你 +1 标记" : "你这轮没拿到标记"}</span>
        </div>
        {r && (
          <div className="nn-panel nn-reveal-grid">
            {r.houses.map((h, i) => (
              <div key={i} className={(r.gainers.includes(i) ? "gain " : "") + (r.alive[i] ? "" : "dead") + (i === v.me ? " me" : "")} style={{ animationDelay: i * 0.07 + "s" }}>
                <span className="nn-gain">{r.gainers.includes(i) ? "+1" : ""}</span>
                <HouseCard house={h.rank < 0 ? null : h} size="sm" />
                <span>{i + 1} {nm(i)}{r.alive[i] ? "" : " · 亡"}</span>
              </div>
            ))}
          </div>
        )}
        {roundLog.length > 0 && (
          <div className="nn-panel nn-recap">
            <h2>本轮回顾</h2>
            <ul>{roundLog.map((l, i) => <li key={i} className={l.kind}>{l.text.replace(/^☠ /, "").replace(/🤖/g, "")}</li>)}</ul>
          </div>
        )}
        <div className="nn-panel nn-standing">
          <h2>标记数</h2>
          <div className="nn-bars">
            {v.players.map((p, i) => (
              <div key={i} className={i === v.me ? "me" : ""}>
                <span>{i + 1} {nm(i)}</span>
                <i style={{ width: `${Math.min(100, (p.tokenCount / 4) * 100)}%` }} />
                <b>{p.tokenCount}</b>
              </div>
            ))}
          </div>
          <p className="nn-hint">分值只有自己知道，先到 {WIN_SCORE} 分的人获胜</p>
        </div>
        <div className="nn-btns nn-sticky-btn">
          <button className="nn-primary" disabled={room.pending || v.acked[v.me]} onClick={() => room.act({ type: "ACK" })} data-testid="nn-ack">
            {v.acked[v.me] ? `等其他人 ${v.acked.filter(Boolean).length}/${v.acked.length}` : "继续下一轮"}
          </button>
        </div>
      </div>
    );
  }

  // ---------- 终局 ----------
  const ranking = v.players.map((p, i) => ({ ...p, i })).sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || b.tokenCount - a.tokenCount);
  const iWin = v.winners.includes(v.me);
  const st = v.stats;
  const award = (arr: number[] | undefined, label: string, unit: string, icon: string) => {
    if (!arr) return null;
    const top = Math.max(...arr);
    if (top <= 0) return null;
    const who = arr.map((x, i) => (x === top ? i : -1)).filter((i) => i >= 0);
    return { label, icon, who, text: `${top} ${unit}` };
  };
  const awards = [award(st?.kills, "刺客之王", "次击杀", "🗡️"), award(st?.survived, "不死之身", "轮存活", "🛡️"), award(st?.houseWins, "忠义之士", "次流派获胜", "🏯"), award(st?.plays, "忍术大师", "张牌", "🎴")].filter(Boolean) as { label: string; icon: string; who: number[]; text: string }[];
  const podium = [ranking[1], ranking[0], ranking[2]].filter(Boolean);
  return (
    <div className="nn-result nn-final">
      <div className="nn-banner big feel-win-celebrate">
        <PaperScene k="sky" pal={PALETTE.mastermind} seed={v.round} moon={[50, 30]} />
        <Pic name={iWin ? "shinobi" : "martyr"} />
        <h2>{iWin ? "荣耀归你！" : `${v.winners.map(nm).join("、")} 获胜`}<small>{v.winners.length > 1 ? "并列 · " : ""}{ranking[0]?.score} 分 · 共 {v.round} 轮</small></h2>
      </div>
      <div className="nn-podium3">
        {podium.map((p) => {
          const place = ranking.indexOf(p) + 1;
          return (
            <div key={p.i} className={"p" + place + (p.i === v.me ? " me" : "")}>
              <span className="nn-seal big"><b>{p.i + 1}</b>{place === 1 && <em>👑</em>}</span>
              <b className="who">{nm(p.i)}</b>
              <span className="pts">{p.score} 分</span>
              <i className="step">{place}</i>
            </div>
          );
        })}
      </div>
      {awards.length > 0 && (
        <div className="nn-panel">
          <h2>本局称号</h2>
          <div className="nn-awards">
            {awards.map((a) => (
              <div key={a.label}>
                <span className="ic">{a.icon}</span>
                <b>{a.label}</b>
                <small>{a.who.map(nm).join("、")}</small>
                <em>{a.text}</em>
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="nn-panel">
        <h2>每轮战况</h2>
        <ol className="nn-timeline">
          {v.history.map((h) => (
            <li key={h.round}>
              <span className={"tag " + h.winner}>{h.winner === "lotus" || h.winner === "crane" ? SIDE_ZH[h.winner] + "胜" : SIDE_ZH[h.winner]}</span>
              <b>第 {h.round} 轮</b>
              <small>{h.dead.length ? `阵亡 ${h.dead.map((d) => d + 1).join("、")}号` : "无人阵亡"}{h.gainers.includes(v.me) ? " · 你 +1" : ""}</small>
            </li>
          ))}
        </ol>
      </div>
      <div className="nn-panel">
        <h2>最终得分</h2>
        <ol className="nn-podium feel-stagger">
          {ranking.map((p, k) => (
            <li key={p.i} style={staggerStyle(k)} className={(v.winners.includes(p.i) ? "win" : "") + (p.i === v.me ? " me" : "")}>
              <span className="rank">{v.winners.includes(p.i) ? "🏆" : k + 1}</span>
              <b>{p.i + 1}号 {nm(p.i)}{p.i === v.me ? "（我）" : ""}</b>
              <small style={{ color: "#a99db4" }}>{p.tokenCount} 枚</small>
              <span className="pts"><RollingNumber value={p.score ?? 0} /></span>
            </li>
          ))}
        </ol>
      </div>
      <div className="nn-btns nn-sticky-btn">
        <button className="nn-ghost" onClick={() => (location.href = "/")}>回大厅</button>
        {host ? <button className="nn-primary" disabled={room.pending} onClick={() => room.act({ type: "REMATCH" })}>再来一局</button> : <button className="nn-secondary" disabled>等房主开下一局</button>}
      </div>
    </div>
  );
}
