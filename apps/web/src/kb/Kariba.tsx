import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { useEffect, useMemo, useRef, useState } from "react";
import { HostKickList } from "../KickButton.tsx";
import { ANIMALS, previewKB, valueOf, type KBEvent } from "../../../../packages/kariba/src/index.ts";
import type { KBRoomSnapshot } from "../../../../packages/shared/src/kb-protocol.ts";
import { feel, setSoundOn, soundOn } from "../drawing/feel.ts";
import { useRoomErrorToast, useTurnAlert } from "../feel/index.ts";
import { createKBRoom, savedName, useKBRoom } from "./kb-net.ts";
import { confetti, dropLifted, liftFromHand, playFlights } from "./fx.ts";
import "./kb.css";

/** 原创动物插画（ChatGPT 生成，用户提供，见 docs/kariba/ASSETS.md） */
/** 卡面：与飞行卡共用同一套结构 */
export const Face = ({ v }: { v: number }) => (
  <span className="kb-face">
    <span className="kb-window">
      <img className="kb-cimg" src={`/assets/kariba/${v}.webp`} alt="" draggable={false} />
    </span>
    <i className="kb-pip tl">{v}</i>
    <i className="kb-pip br">{v}</i>
    <span className="kb-cname">{ANIMALS[v]}</span>
  </span>
);
export const Art = ({ v, cls = "" }: { v: number; cls?: string }) => (
  <img className={"kb-art " + cls} src={`/assets/kariba/${v}.webp`} alt="" draggable={false} />
);
const TEAM = ["A", "B", "C", "D"];

export function Kariba(credentials: { code?: string; token?: string } = {}) {
  const q = new URLSearchParams(location.search);
  const room = credentials.code ?? q.get("room")?.toUpperCase() ?? "";
  const [err, setErr] = useState("");
  useEffect(() => {
    if (room) return;
    void createKBRoom().then((r) => {
      if (r.ok) location.replace(`/?game=kb&room=${r.code}`);
      else setErr(r.error);
    });
  }, [room]);
  if (!room) return <div className="kb-world kb-center">{err || "正在创建房间…"}</div>;
  return <KBRoomView code={room} token={credentials.token} />;
}

function KBRoomView({ code, token }: { code: string; token?: string }) {
  const net = useKBRoom(code, { token });
  useRoomErrorToast(net.error);
  const { snap } = net;
  if (net.error && !snap) return <div className="kb-world kb-center">{net.error}<a href="/">回大厅</a></div>;
  if (!snap) return <div className="kb-world kb-center">正在进入房间…</div>;
  return (
    <TokenRoomLifecycle socket={net.socket} game="kb" code={code} host={!token && (snap.players.some(player => player.playerId === snap.mySeat && player.host))} buttonClass="kb-btn" tokenKey={"kb-seat-" + code} actionTarget=".kb-top, .kb-lobby .kb-logo">
    <div className="kb-world" data-testid="kb-root">
      {!net.connected && <div className="kb-reconnect" role="status">重连中…</div>}
      {snap.kicked ? (
        <div className="kb-panel kb-kicked" data-testid="kb-kicked">
          <h2>你已被移出本局</h2>
          {token ? (
            <p className="kb-kicked-note">这局结束后会自动回到房间，语音不受影响。</p>
          ) : (
            <>
              <p className="kb-kicked-note">你的座位已由人机接替继续完成本局。</p>
              <a className="kb-btn kb-primary" href="/?game=kb">回到卡里巴湖大厅</a>
            </>
          )}
        </div>
      ) : !snap.mySeat ? (
        <Join net={net} snap={snap} />
      ) : snap.stage === "lobby" || !snap.view ? (
        <Lobby net={net} snap={snap} />
      ) : (
        <Game net={net} snap={snap} party={!!token} />
      )}
    </div>
    </TokenRoomLifecycle>
  );
}

type Net = ReturnType<typeof useKBRoom>;

function Join({ net, snap }: { net: Net; snap: KBRoomSnapshot }) {
  const [name, setName] = useState(savedName());
  const [msg, setMsg] = useState("");
  return (
    <div className="kb-panel kb-join">
      <Logo />
      <p>房间 {snap.code} · 已有 {snap.players.length} 人</p>
      <input data-testid="kb-name" value={name} maxLength={12} placeholder="你的昵称" onChange={(e) => setName(e.target.value)} />
      <button className="kb-btn kb-primary" data-testid="kb-claim" onClick={async () => setMsg((await net.claim(name)) ?? "")}>
        加入房间
      </button>
      {snap.stage === "game" && <p className="kb-note">游戏已经开始。输入原昵称接回座位。</p>}
      {(net.error || msg) && <p className="kb-error">{net.error || msg}</p>}
    </div>
  );
}

function Logo() {
  return (
    <div className="kb-logo">
      <img src="/assets/kariba/box.webp" alt="卡里巴湖" />
      <b>卡里巴湖</b>
      <small>Kariba</small>
    </div>
  );
}

function Lobby({ net, snap }: { net: Net; snap: KBRoomSnapshot }) {
  const me = snap.players.find((p) => p.playerId === snap.mySeat);
  const host = !!me?.host;
  const n = snap.players.length;
  const [msg, setMsg] = useState("");
  const [copied, setCopied] = useState(false);
  const [botLevel, setBotLevel] = useState<"easy" | "normal">("normal");
  const ok = snap.mode === "solo" ? n >= 2 && n <= 5 : [4, 6, 8].includes(n);
  const need =
    snap.mode === "solo"
      ? n < 2 ? `还差 ${2 - n} 人` : n > 5 ? "个人战最多 5 人，请改成组队" : ""
      : n < 4 ? `还差 ${4 - n} 人` : n % 2 ? "再来 1 人就能组队" : n > 8 ? "最多 8 人" : "";
  const act = async (a: Parameters<Net["lobby"]>[0]) => {
    feel("tap");
    setMsg((await net.lobby(a)) ?? "");
  };
  return (
    <div className="kb-panel kb-lobby">
      <Logo />
      <ul className="kb-rules">
        <li>每回合打出一张或几张同种动物，放到水塘对应位置。</li>
        <li>一种动物凑满 3 张，就赶走比它小、最近的一种，那些牌归你。</li>
        <li>老鼠是唯一能赶走大象的动物。牌打完时，收得最多的人（或队伍）赢。</li>
      </ul>
      <div className="kb-row">
        <span>模式</span>
        <div className="kb-seg">
          {(["solo", "team"] as const).map((m) => (
            <button key={m} className={"kb-btn" + (snap.mode === m ? " on" : "")} disabled={!host} aria-pressed={snap.mode === m} data-testid={"kb-mode-" + m} onClick={() => act({ type: "SET_MODE", mode: m })}>
              {m === "solo" ? "个人战 2–5 人" : "组队 4/6/8 人"}
            </button>
          ))}
        </div>
      </div>
      <div className="kb-row">
        <span>每回合</span>
        <div className="kb-seg">
          {([30, 60, 0] as const).map((s) => (
            <button key={s} className={"kb-btn" + (snap.seconds === s ? " on" : "")} disabled={!host} aria-pressed={snap.seconds === s} onClick={() => act({ type: "SET_SECONDS", seconds: s })}>
              {s ? `${s} 秒` : "不限"}
            </button>
          ))}
        </div>
      </div>
      {snap.mode === "team" && <p className="kb-note">两人一队，队友隔开坐（不会连着出牌）。下面选座位就是选队伍；队友手牌互相看不到，可以开麦商量。</p>}
      <SeatTable snap={snap} host={host} act={act} />
      {host && snap.stage === "lobby" && (
        <HostKickList
          players={snap.players.filter((p) => !p.bot).map((p) => ({ id: p.playerId, name: p.name }))}
          me={snap.mySeat}
          onKick={(id) => act({ type: "KICK", playerId: id })}
        />
      )}
      {(host && snap.mode === "solo") && (
        <div className="kb-row" style={{ flexWrap: "wrap" }}>
          <label>人机难度 <select value={botLevel} onChange={(e) => setBotLevel(e.target.value === "easy" ? "easy" : "normal")}>
            <option value="easy">简单</option><option value="normal">普通</option>
          </select></label>
          <button type="button" className="kb-btn" data-testid="kb-add-bot" disabled={n >= 5} onClick={() => act({ type: "ADD_BOT", level: botLevel })}>＋ 人机</button>
        </div>
      )}
      {snap.players.filter((p) => p.bot).map((p) => (
        <div className="kb-row" key={p.playerId} style={{ flexWrap: "wrap" }}>
          <span>{p.name} · {p.bot === "easy" ? "简单" : "普通"}</span>
          {host && <button className="kb-btn kb-mini" onClick={() => act({ type: "REMOVE_BOT", playerId: p.playerId })}>移除人机</button>}
        </div>
      ))}
      <button
        className="kb-btn"
        onClick={() => {
          void navigator.clipboard?.writeText(location.href).then(() => setCopied(true), () => {});
        }}
      >
        {copied ? "已复制邀请链接" : `复制邀请链接 · 房间 ${snap.code}`}
      </button>
      <div className="kb-dock">
        {host ? (
          <button className="kb-btn kb-primary" data-testid="kb-start" disabled={!ok} onClick={() => act({ type: "START" })}>
            {ok ? `开始（${n} 人${snap.mode === "team" ? ` · ${n / 2} 队` : ""}）` : need}
          </button>
        ) : (
          <button className="kb-btn kb-primary" disabled>{need || "等待房主开始…"}</button>
        )}
      </div>
      {msg && <p className="kb-error">{msg}</p>}
    </div>
  );
}

/** 大厅选座：圆桌上 n 个座位，点空位坐下，点自己的座位站起；组队时座位颜色即队伍 */
function SeatTable({ snap, host, act }: { snap: KBRoomSnapshot; host: boolean; act: (a: Parameters<Net["lobby"]>[0]) => void }) {
  const n = snap.players.length;
  const team = snap.mode === "team" && [4, 6, 8].includes(n);
  const teams = team ? n / 2 : 0;
  const bySeat = new Map<number, (typeof snap.players)[number]>();
  for (const p of snap.players) {
    const s = snap.chosen[p.playerId];
    if (s !== undefined) bySeat.set(s, p);
  }
  const mine = snap.mySeat ? snap.chosen[snap.mySeat] : undefined;
  const free = snap.players.filter((p) => snap.chosen[p.playerId] === undefined);
  return (
    <section className="kb-table-wrap" aria-label="选座位">
      <div className="kb-table-head">
        <b>选座位</b>
        <small>{team ? "颜色相同的座位是队友" : "按座位顺序轮流出牌"}</small>
        {host && (
          <button className="kb-btn kb-mini" data-testid="kb-shuffle" onClick={() => act({ type: "SHUFFLE" })}>
            🎲 随机
          </button>
        )}
      </div>
      <div className="kb-table" data-testid="kb-table" style={{ ["--n" as string]: n }}>
        <div className="kb-tabletop">
          <span>{n} 人</span>
          {team && <small>{teams} 队</small>}
        </div>
        {Array.from({ length: n }, (_, i) => {
          const ang = ((i / n) * 360 - 90) * (Math.PI / 180);
          const who = bySeat.get(i);
          const me = who?.playerId === snap.mySeat;
          const t = team ? i % teams : -1;
          return (
            <button
              key={i}
              data-testid={"kb-seat-" + i}
              className={"kb-seatbtn" + (who ? " taken" : " free") + (me ? " me" : "") + (t >= 0 ? " t" + t : "")}
              style={{ left: `${50 + 41 * Math.cos(ang)}%`, top: `${50 + 38 * Math.sin(ang)}%` }}
              disabled={!!who && !me}
              aria-label={who ? `${i + 1}号座位：${who.name}${me ? "（点击站起）" : ""}` : `${i + 1}号座位：空，点击坐下`}
              onClick={() => act(me ? { type: "STAND" } : { type: "SIT", seat: i })}
            >
              <i className="kb-seatno">
                {t >= 0 ? TEAM[t] : ""}
                {i + 1}
              </i>
              <span className="kb-seatname">{who ? who.name : mine === undefined ? "坐这里" : "换到这"}</span>
              {who?.host && <em>房主</em>}
              {me && <em className="me">我</em>}
            </button>
          );
        })}
      </div>
      <p className="kb-note">
        {free.length
          ? `还没选座：${free.map((p) => p.name).join("、")}（开始时随机补到空位）`
          : "所有人都选好座位了"}
        {" · 先手随机"}
      </p>
    </section>
  );
}

function useNow(now: () => number) {
  const [, set] = useState(0);
  useEffect(() => {
    const t = setInterval(() => set((x) => x + 1), 250);
    return () => clearInterval(t);
  }, []);
  return now();
}

function Game({ net, snap, party }: { net: Net; snap: KBRoomSnapshot; party: boolean }) {
  const v = snap.view!;
  const seat = v.you;
  const myTurn = v.phase === "PLAY" && v.turn === seat;
  useTurnAlert(myTurn, { sound: false });
  const [sel, setSel] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState("");
  const [sound, setSound] = useState(soundOn());
  const [menu, setMenu] = useState(false);
  const team = v.options.mode === "team";

  // 新版本到来：清掉不在手里的选择
  useEffect(() => {
    setSel((s) => s.filter((id) => v.hand.includes(id)));
  }, [snap.version]);

  // 出牌后的效果：赶走动画 + 音效
  const [fx, setFx] = useState<{ key: number; events: KBEvent[] } | null>(null);
  const [showFinal, setShowFinal] = useState(v.phase === "FINISHED" && !v.lastEvents.length);
  const endTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(endTimer.current), []);
  useEffect(() => {
    if (v.phase === "FINISHED" && !endTimer.current) endTimer.current = setTimeout(() => setShowFinal(true), 3500);
    if (v.phase !== "FINISHED") setShowFinal(false);
  }, [v.phase]);
  const [rules, setRules] = useState(false);
  const drag = useRef<{ id: string; x: number; y: number; timer: number; ghost: HTMLElement | null; over: number; moved: boolean } | null>(null);
  const [hover, setHover] = useState(0);
  const seen = useRef(snap.version);
  useEffect(() => {
    if (snap.version === seen.current) return;
    seen.current = snap.version;
    const ev = v.lastEvents;
    if (!ev.length) return;
    setFx({ key: snap.version, events: ev });
    feel("page");
    let dur = 0;
    const raf = requestAnimationFrame(() => {
      dur = playFlights(ev, seat, (mine) => feel(mine ? "win" : "stamp", { vibration: mine }));
      if (!dur && ev.some((e) => e.type === "CHASE")) feel("stamp");
      if (ev.some((e) => e.type === "END"))
        endTimer.current = setTimeout(() => setShowFinal(true), dur + 600);
    });
    const t = setTimeout(() => setFx(null), Math.max(2400, dur + 1200));
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
    };
  }, [snap.version]);
  useEffect(() => {
    document.querySelector(`[data-kb-seat="${v.turn}"]`)?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }, [v.turn]);
  useEffect(() => {
    if (myTurn) feel("turn", { vibration: true });
  }, [myTurn, v.turnNo]);

  const selValue = sel.length ? valueOf(sel[0]) : 0;
  const pv = selValue ? previewKB(v.pond.map((n) => Array(n).fill("x")), selValue, sel.length) : null;
  const toggle = (id: string) => {
    if (!myTurn) return;
    feel("select");
    const val = valueOf(id);
    setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length && valueOf(s[0]) !== val ? [id] : [...s, id]));
  };
  const pickSlot = (val: number) => {
    if (!myTurn) return;
    const ids = v.hand.filter((id) => valueOf(id) === val);
    if (!ids.length) return;
    feel("select");
    setSel(selValue === val && sel.length < ids.length ? ids.slice(0, sel.length + 1) : selValue === val ? [] : [ids[0]]);
  };
  const submit = async (ids = sel) => {
    if (!ids.length || busy) return;
    setBusy(true);
    feel("submit");
    liftFromHand(ids);
    const e = await net.play(ids, snap.version);
    setBusy(false);
    if (e) {
      dropLifted(true);
      setShake(e);
      feel("lose");
      setTimeout(() => setShake(""), 2500);
    } else setSel([]);
  };

  // 拖拽：长按 150ms 拿起，拖到水塘对应位置松手即出牌（同种已选中的牌一起出）
  const endDrag = () => {
    const d = drag.current;
    if (!d) return;
    clearTimeout(d.timer);
    d.ghost?.remove();
    document.querySelector(`[data-testid="kb-card-${d.id}"]`)?.classList.remove("lifting");
    drag.current = null;
    setHover(0);
  };
  const onDown = (e: React.PointerEvent, id: string) => {
    if (!myTurn || busy) return;
    const d = { id, x: e.clientX, y: e.clientY, timer: 0, ghost: null as HTMLElement | null, over: 0, moved: false };
    try {
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
    } catch {}
    d.timer = window.setTimeout(() => {
      const g = (e.currentTarget as HTMLElement | null)?.cloneNode(true) as HTMLElement | undefined;
      const src = document.querySelector(`[data-testid="kb-card-${id}"]`) as HTMLElement | null;
      const ghost = (g ?? src?.cloneNode(true)) as HTMLElement | undefined;
      if (!ghost) return;
      ghost.classList.add("kb-ghost", "kb-cardlike");
      ghost.removeAttribute("data-testid");
      ghost.style.left = d.x + "px";
      ghost.style.top = d.y + "px";
      document.body.appendChild(ghost);
      d.ghost = ghost;
      src?.classList.add("lifting");
      feel("select");
    }, 150);
    drag.current = d;
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    if (!d.ghost) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12) {
        clearTimeout(d.timer);
        drag.current = null;
      }
      return;
    }
    e.preventDefault();
    d.moved = true;
    d.ghost.style.left = e.clientX + "px";
    d.ghost.style.top = e.clientY + "px";
    d.ghost.style.display = "none";
    const under = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-kb-slot]") as HTMLElement | null;
    d.ghost.style.display = "";
    const over = under ? Number(under.dataset.kbSlot) : 0;
    if (over !== d.over) {
      d.over = over;
      setHover(over);
    }
  };
  const onUp = () => {
    const d = drag.current;
    if (!d) return;
    const dropped = d.ghost && d.over;
    const val = valueOf(d.id);
    const over = d.over;
    endDrag();
    if (!dropped) return;
    if (over !== val) {
      setShake(`${ANIMALS[val]}只能放到 ${val} 号「${ANIMALS[val]}」的位置`);
      feel("lose");
      setTimeout(() => setShake(""), 2200);
      return;
    }
    const same = sel.length && valueOf(sel[0]) === val ? (sel.includes(d.id) ? sel : [...sel, d.id]) : [d.id];
    setSel(same);
    void submit(same);
  };

  const sortedHand = useMemo(() => v.hand.slice().sort((a, b) => valueOf(a) - valueOf(b) || a.localeCompare(b)), [v.hand]);
  const cur = v.players[v.turn];

  const [afkTarget, setAfkTarget] = useState<number | null>(null);
  const [afkBusy, setAfkBusy] = useState(false);
  const isHost = snap.players.some((p) => p.playerId === snap.mySeat && p.host);
  const afkVote = snap.vote;
  const voteNeedFor = (targetSeat: number) => {
    let humans = 0;
    for (let i = 0; i < snap.seats.length; i++) {
      if (i === targetSeat) continue;
      const rp = snap.players.find((x) => x.playerId === snap.seats[i]);
      if (rp && !rp.bot) humans++;
    }
    return Math.max(1, Math.floor(humans / 2) + 1);
  };
  const sendAfk = async (action: { type: "TAKEOVER"; seat: number } | { type: "VOTE_KICK"; seat: number } | { type: "VOTE_NO" }) => {
    if (afkBusy) return;
    setAfkBusy(true);
    const err = await net.lobby(action);
    setAfkBusy(false);
    if (err) setShake(err);
    else setAfkTarget(null);
  };

  if (v.phase === "FINISHED" && showFinal) return <Final snap={snap} net={net} party={party} />;

  return (
    <div className={"kb-game" + (myTurn ? " my-turn" : "")} data-testid="kb-game">
      <header className="kb-top">
        <span className="kb-code">房间 {snap.code}</span>
        <span className="kb-deck" data-testid="kb-deck">库 {v.deck}{v.lastRound ? " · 最后一圈" : ""}</span>
        <Timer deadline={v.deadline} total={v.options.seconds} now={net.now} myTurn={myTurn} />
        <button className="kb-btn kb-icon" aria-label="菜单" onClick={() => setMenu(!menu)}>☰</button>
        {menu && (
          <div className="kb-menu" role="menu">
            <button className="kb-btn" onClick={() => { setSoundOn(!sound); setSound(!sound); }}>音效：{sound ? "开" : "关"}</button>
            <button className="kb-btn" onClick={() => { setRules(true); setMenu(false); }}>规则</button>
            <a className="kb-btn" href="/">退出到大厅</a>
          </div>
        )}
      </header>
      {afkVote && (
        <div className="kb-afk-vote" data-testid="kb-afk-vote" role="status">
          {afkVote.target === seat ? (
            <>
              <span className="kb-afk-vote-msg">大家觉得你可能挂机了…</span>
              <button className="kb-btn kb-primary" data-testid="kb-afk-here" disabled={afkBusy} onClick={() => sendAfk({ type: "VOTE_NO" })}>我还在！</button>
            </>
          ) : (
            <>
              <span className="kb-afk-vote-msg">
                {v.players[afkVote.by]?.name} 发起投票：让人机接替 {v.players[afkVote.target]?.name}（{afkVote.yes.length}/{afkVote.need}）
              </span>
              <div className="kb-afk-vote-acts">
                {afkVote.by === seat ? (
                  <button className="kb-btn" data-testid="kb-afk-cancel" disabled={afkBusy} onClick={() => sendAfk({ type: "VOTE_NO" })}>撤回</button>
                ) : afkVote.yes.includes(seat) ? (
                  <button className="kb-btn" data-testid="kb-afk-no" disabled={afkBusy} onClick={() => sendAfk({ type: "VOTE_NO" })}>改为不同意</button>
                ) : (
                  <button className="kb-btn kb-primary" data-testid="kb-afk-yes" disabled={afkBusy} onClick={() => sendAfk({ type: "VOTE_KICK", seat: afkVote.target })}>同意</button>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {rules && (
        <div className="kb-modal" role="dialog" aria-label="规则" onClick={() => setRules(false)}>
          <div className="kb-panel kb-rules-card" onClick={(e) => e.stopPropagation()}>
            <h3>怎么玩</h3>
            <ul className="kb-rules">
              <li>轮到你时，打出 1 张或几张<b>同一种</b>动物，放到水塘里它的位置。</li>
              <li>这个位置凑满 <b>3 只或更多</b>，就把<b>比它小、最近的一种</b>动物全部赶走，那些牌归你。中间空着的位置跳过。</li>
              <li><b>老鼠</b>只能赶大象，大象被老鼠赶。</li>
              <li>出完补到 5 张。牌库空后有人打完最后一张，游戏结束。收的<b>张数</b>最多的人{team ? "（队伍）" : ""}赢。</li>
              <li>操作：点手牌或点水塘位置选牌，或者长按手牌拖到水塘。</li>
            </ul>
            <button className="kb-btn kb-primary" onClick={() => setRules(false)}>知道了</button>
          </div>
        </div>
      )}
      {v.lastRound && <div className="kb-banner last">🏁 牌库空了 · 补完这一圈就结束</div>}
      {v.phase === "FINISHED" ? (
        <div className="kb-banner turn">本局结束，马上结算…</div>
      ) : myTurn ? (
        <div className="kb-banner turn">轮到你了</div>
      ) : (
        <div className="kb-banner">轮到 {v.turn + 1}号 {cur.name}{team ? `（${TEAM[cur.team]}队）` : ""}</div>
      )}

      <Pond pond={v.pond} sel={selValue || hover} target={pv?.target ?? 0} onPick={pickSlot} fx={fx} hover={hover} />

      <div className="kb-side">
      <div className="kb-preview" data-testid="kb-preview" aria-live="polite">
        {pv ? (
          <span className={"kb-chip" + (pv.target ? " gain" : "")}>
            <Art v={selValue} cls="mini" />×{pv.total}
            {pv.target ? (
              <>
                <span className="arrow">赶走</span>
                <Art v={pv.target} cls="mini" />×{pv.cards}
                <b>+{pv.cards} 张</b>
              </>
            ) : (
              <span className="arrow">{pv.total >= 3 ? "没有可赶的动物" : `还差 ${3 - pv.total} 只触发`}</span>
            )}
          </span>
        ) : fx
            ? describe(fx.events, v.players)
            : myTurn
              ? "点手牌选牌，或长按拖进水塘"
              : null}
      </div>

      <ol className="kb-seats" data-testid="kb-seats">
        {v.players.map((p, i) => {
          const rp = snap.players.find((x) => x.playerId === snap.seats[i]);
          const isTakenOver = !!rp?.bot && !rp.name.startsWith("人机") && !rp.name.startsWith("🤖");
          const isNativeBot = !!rp?.bot && !isTakenOver;
          const isOffline = !rp?.bot && !!rp && !rp.connected;
          const tappable = i !== seat && !rp?.bot && v.phase !== "FINISHED";
          return (
          <li key={i} data-kb-seat={i} data-testid={`kb-seat-${i}`}
            className={(i === v.turn ? "cur " : "") + (i === seat ? "me " : "") + (tappable ? "tappable " : "") + (team ? "t" + p.team : "")}
            onClick={tappable ? () => setAfkTarget(i) : undefined}>
            {team && <span className="kb-team">{TEAM[p.team]}</span>}
            <span className="kb-name">{p.name}</span>
            <span className="kb-score" title={team ? `本人 ${p.score} · 队伍 ${p.teamScore}` : undefined}>
              <b>{team ? p.teamScore : p.score}</b>
              <small>{team ? "队分" : "张"}</small>
            </span>
            <span className="kb-hc" aria-label={`手牌 ${p.handCount} 张`}>
              {Array.from({ length: 5 }, (_, k) => (
                <i key={k} className={k < p.handCount ? "on" : ""} />
              ))}
            </span>
            {i === seat && <em>我</em>}
            {isTakenOver && <em className="kb-tag-bot">托管</em>}
            {isNativeBot && <em>人机</em>}
            {!isTakenOver && !isNativeBot && rp?.auto ? <em>托管中</em> :
              !isTakenOver && !isNativeBot && isOffline && <em className="kb-tag-off">离线</em>}
          </li>
          );
        })}
      </ol>

      <div className="kb-hand" data-testid="kb-hand">
        {sortedHand.map((id) => {
          const val = valueOf(id);
          return (
            <button
              key={id}
              data-testid={"kb-card-" + id}
              className={"kb-card v" + val + (sel.includes(id) ? " sel" : "") + (selValue && val !== selValue ? " dim" : "")}
              aria-pressed={sel.includes(id)}
              aria-label={`${ANIMALS[val]} ${val}`}
              disabled={!myTurn}
              onClick={() => {
                if (drag.current?.moved) return;
                toggle(id);
              }}
              onPointerDown={(e) => onDown(e, id)}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={endDrag}
              onContextMenu={(e) => e.preventDefault()}
            >
              <Face v={val} />
            </button>
          );
        })}
      </div>

      <div className={"kb-dock" + (myTurn ? " glow" : "")}>
        {myTurn ? (
          <>
            <button className={"kb-btn kb-primary" + (shake ? " shake" : "")} data-testid="kb-play" disabled={!sel.length || busy} onClick={() => submit()}>
              {busy ? "…" : sel.length ? `放 ${sel.length} 只${ANIMALS[selValue]}` : "先选牌"}
            </button>
            {sel.length > 0 && <button className="kb-btn" onClick={() => setSel([])}>取消</button>}
          </>
        ) : (
          <button className="kb-btn kb-primary kb-wait" disabled><span>等待 {v.turn + 1}号 {cur.name}…</span></button>
        )}
      </div>
      {afkTarget !== null && v.players[afkTarget] && (
        <div className="kb-modal kb-afk-modal" role="dialog" aria-label="挂机处理" data-testid="kb-afk-sheet" onClick={() => setAfkTarget(null)}>
          <div className="kb-panel kb-afk-card" onClick={(e) => e.stopPropagation()}>
            <h3>{v.players[afkTarget].name} 好像挂机了？</h3>
            <p className="kb-afk-tip">接替后，人机会替他把这局打完，他会被移出本局。</p>
            <div className="kb-afk-acts">
              {isHost ? (
                <button className="kb-btn kb-primary" data-testid="kb-afk-takeover" disabled={afkBusy} onClick={() => sendAfk({ type: "TAKEOVER", seat: afkTarget })}>让人机接替他</button>
              ) : (
                <button className="kb-btn kb-primary" data-testid="kb-afk-vote-btn" disabled={afkBusy} onClick={() => sendAfk({ type: "VOTE_KICK", seat: afkTarget })}>
                  发起投票让人机接替（需要 {voteNeedFor(afkTarget)} 票）
                </button>
              )}
              <button className="kb-btn" onClick={() => setAfkTarget(null)}>取消</button>
            </div>
          </div>
        </div>
      )}
      {shake && <p className="kb-error" role="alert">{shake}</p>}
      </div>
    </div>
  );
}

function describe(ev: KBEvent[], players: { name: string }[]) {
  const play = ev.find((e) => e.type === "PLAY");
  const chase = ev.find((e) => e.type === "CHASE");
  const to = ev.find((e) => e.type === "TIMEOUT");
  if (!play || play.type !== "PLAY") return null;
  const who = players[play.seat].name;
  let s = `${to ? "⏱ 超时，" : ""}${who} 放了 ${play.count} 只${ANIMALS[play.value]}`;
  if (chase && chase.type === "CHASE")
    s += chase.by === 1 ? `，🐭 老鼠吓跑了 ${chase.cards} 头大象！` : `，赶走 ${ANIMALS[chase.target]} ×${chase.cards}`;
  if (ev.some((e) => e.type === "LAST_ROUND")) s += "。牌打完了，补完这一圈结束";
  return s;
}

function Timer({ deadline, total, now, myTurn }: { deadline: number | null; total: number; now: () => number; myTurn: boolean }) {
  const t = useNow(now);
  const left = deadline ? Math.max(0, Math.ceil((deadline - t) / 1000)) : null;
  const lastTick = useRef<number | null>(null);
  useEffect(() => {
    if (myTurn && left !== null && left <= 5 && left > 0 && lastTick.current !== left) {
      lastTick.current = left;
      feel("tick");
    }
  }, [left, myTurn]);
  if (left === null || !total) return <span className="kb-timer">∞</span>;
  const r = left / total;
  const color = r > 0.5 ? "var(--kb-ok)" : r > 0.2 ? "var(--kb-warn)" : "var(--kb-bad)";
  return (
    <span className={"kb-timer" + (left <= 10 ? " hot" : "")} style={{ ["--p" as string]: `${r * 360}deg`, ["--c" as string]: color }} aria-label={`剩 ${left} 秒`}>
      {left}
    </span>
  );
}

/** 水塘：8 个位置排成一圈，1→8 顺时针，老鼠与大象相邻 */
function Pond({ pond, sel, target, onPick, fx, hover }: { pond: number[]; sel: number; target: number; onPick: (v: number) => void; fx: { key: number; events: KBEvent[] } | null; hover: number }) {
  const chase = fx?.events.find((e) => e.type === "CHASE");
  const played = fx?.events.find((e) => e.type === "PLAY");
  return (
    <div className="kb-pond" data-testid="kb-pond">
      <div className="kb-water" aria-hidden>
        <i className="ripple" />
        <i className="ripple r2" />
      </div>
      <div className="kb-rule-hint" aria-hidden>
        <Art v={1} cls="mini" />
        <span>赶</span>
        <Art v={8} cls="mini" />
      </div>
      {Array.from({ length: 8 }, (_, k) => {
        const val = k + 1;
        const ang = ((k / 8) * 360 - 90 - 22.5) * (Math.PI / 180);
        const n = pond[val];
        const cls = [
          "kb-slot",
          "v" + val,
          n >= 3 ? "hot" : "",
          sel === val ? "sel" : "",
          target === val ? "target" : "",
          played && played.type === "PLAY" && played.value === val ? "just" : "",
          chase && chase.type === "CHASE" && chase.target === val ? "fled" : "",
          hover === val ? "drop" : "",
          n ? "has" : "empty",
        ].join(" ");
        return (
          <button
            key={val}
            className={cls}
            style={{ left: `${50 + 36 * Math.cos(ang)}%`, top: `${50 + 36 * Math.sin(ang)}%`, ["--n" as string]: Math.min(n, 6) }}
            data-testid={"kb-slot-" + val}
            data-kb-slot={val}
            aria-label={`${ANIMALS[val]}（${val}）${n} 张`}
            onClick={() => onPick(val)}
          >
            <span className="kb-pad" aria-hidden />
            <span className="kb-stack" aria-hidden>
              {Array.from({ length: Math.min(n, 6) }, (_, i) => (
                <i key={i} style={{ ["--i" as string]: i, ["--k" as string]: Math.min(n, 6) }} />
              ))}
            </span>
            <Art v={val} cls="kb-ico" />
            <b className="kb-cnt">{n}</b>
            <small className="kb-tag"><i>{val}</i>{ANIMALS[val]}</small>
          </button>
        );
      })}
    </div>
  );
}

function Final({ snap, net, party }: { snap: KBRoomSnapshot; net: Net; party: boolean }) {
  const [restarting, setRestarting] = useState(false);
  const [restartError, setRestartError] = useState("");
  const v = snap.view!;
  const team = v.options.mode === "team";
  const me = snap.players.find((p) => p.playerId === snap.mySeat);
  const rows = v.players.slice().sort((a, b) => b.teamScore - a.teamScore || b.score - a.score);
  const titles: string[] = [];
  const best = (f: (p: (typeof v.players)[number]) => number, label: string) => {
    const m = Math.max(...v.players.map(f));
    if (m > 0) titles.push(`${label}：${v.players.filter((p) => f(p) === m).map((p) => p.name).join("、")}（${m}）`);
  };
  best((p) => p.stats?.biggest ?? 0, "最大一口");
  best((p) => p.stats?.mouseElephant ?? 0, "老鼠英雄");
  best((p) => p.stats?.chases ?? 0, "驱赶次数最多");
  const win = v.winners;
  const mine = win.includes(v.you);
  useEffect(() => {
    if (mine) confetti();
  }, []);
  return (
    <div className={"kb-panel kb-final" + (mine ? " won" : " lost")} data-testid="kb-final">
      <p className="kb-result">{mine ? "🎉 你赢了！" : "差一点！下一局再来"}</p>
      <Logo />
      <h2>
        {team
          ? `${[...new Set(win.map((i) => TEAM[v.players[i].team]))].join("、")} 队获胜！`
          : `${win.map((i) => v.players[i].name).join("、")} 获胜！`}
      </h2>
      <ol className="kb-podium">
        {rows.map((p) => (
          <li key={p.seat} className={win.includes(p.seat) ? "win" : ""}>
            {team && <span className="kb-team">{TEAM[p.team]}</span>}
            <span className="kb-name">{p.name}</span>
            <b>{p.score} 张</b>
            {team && <small>队伍 {p.teamScore}</small>}
          </li>
        ))}
      </ol>
      {restartError && <p role="alert" className="kb-note">{restartError}</p>}
      {titles.length > 0 && <ul className="kb-titles">{titles.map((t) => <li key={t}>{t}</li>)}</ul>}
      <div className="kb-dock">
        {me?.host ? (
          <>{!party && <button className="kb-btn kb-primary" data-testid="kb-reopen" disabled={restarting || !net.connected} onClick={async () => { setRestarting(true); try { setRestartError((await net.lobby({ type: "REOPEN", round: snap.round })) ?? ""); } finally { setRestarting(false); } }}>回房间改设置</button>}<button className={"kb-btn" + (party ? " kb-primary" : "")} data-testid="kb-again" disabled={restarting || !net.connected} onClick={async () => { setRestarting(true); try { setRestartError((await net.lobby({ type: "START" })) ?? ""); } finally { setRestarting(false); } }}>{party ? "再来一局" : "沿用设置再来"}</button></>
        ) : (
          <button className="kb-btn kb-primary" disabled>等房主开下一局…</button>
        )}
      </div>
    </div>
  );
}
