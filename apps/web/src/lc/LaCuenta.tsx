import { useScrollTop } from "../scroll-top.ts";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { HostKickList } from "../KickButton.tsx";
import { toast, useRoomErrorToast } from "../feel/index.ts";
import { getNickname } from "../nickname.ts";
import { MAX_PLAYERS, MIN_PLAYERS, startMoney, type LCRules } from "../../../../packages/la-cuenta/src/index.ts";
import type { LCRoomSnapshot } from "../../../../packages/shared/src/lc-protocol.ts";
import { CardFace, preloadArt } from "./cards.tsx";
import { Bust, shopStyle } from "./Faces.tsx";
import { mountFx } from "./fx.ts";
import { createLCRoom, useLCRoom } from "./lc-net.ts";
import { RuleSwitches } from "./RuleSwitches.tsx";
import { RulesSheet } from "./Rules.tsx";
import { Table } from "./Table.tsx";
import "./lc.css";
import "./party.css";

export type Net = ReturnType<typeof useLCRoom>;

export function LaCuenta(credentials: { code?: string; token?: string } = {}) {
  const room = credentials.code ?? new URLSearchParams(location.search).get("room")?.toUpperCase() ?? "";
  const [err, setErr] = useState("");
  useEffect(() => {
    if (room) return;
    void createLCRoom().then((r) => {
      if (r.ok) location.replace(`/?game=lc&room=${r.code}`);
      else setErr(r.error);
    });
  }, [room]);
  if (!room) return <div className="lc-world lc-center">{err || "正在摆桌子…"}{err && <a className="lc-btn" href="/">回大厅</a>}</div>;
  return <RoomView code={room} token={credentials.token} />;
}

function RoomView({ code, token }: { code: string; token?: string }) {
  const net = useLCRoom(code, { token });
  // 派对房顶上有语音栏和规则速览：牌桌按实际剩下的高度排，手牌和按钮永远在屏幕里
  const world = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const fit = () => {
      const el = world.current;
      if (!el) return;
      const top = Math.max(0, el.getBoundingClientRect().top + window.scrollY);
      const h = Math.max(300, (window.visualViewport?.height ?? window.innerHeight) - top);
      el.style.setProperty("--lc-h", Math.round(h) + "px");
      el.dataset.size = h < 590 ? "short" : h < 720 ? "mid" : "tall";
    };
    fit();
    const t = setInterval(fit, 700);
    window.addEventListener("resize", fit);
    return () => { clearInterval(t); window.removeEventListener("resize", fit); };
  });
  useEffect(preloadArt, []);
  useRoomErrorToast(net.error);
  const { snap } = net;
  useScrollTop(snap?.stage === "game" ? (snap.view?.phase === "FINISHED" ? "over" : "game") : "lobby");
  if (net.error && !snap) return <div className="lc-world lc-center">{net.error}<a className="lc-btn" href="/">回大厅</a></div>;
  if (!snap) return <div className="lc-world lc-center">正在进店…</div>;
  const host = snap.players.some((p) => p.playerId === snap.mySeat && p.host);
  const playing = snap.stage === "game" && !!snap.view && !snap.kicked && !!snap.mySeat;
  return (
    <TokenRoomLifecycle socket={net.socket} game="lc" code={code} host={!token && host} buttonClass="lc-btn lc-mini" tokenKey={"lc-seat-" + code} actionTarget=".lc-room-tools">
      <div className={"lc-world" + (playing ? " playing" : "")} data-testid="lc-root" ref={world} style={shopStyle(snap.view?.round ?? 1)}>
        {!net.connected && <div className="lc-reconnect" role="status">网络断了，正在重连…</div>}
        {snap.kicked ? (
          <div className="lc-paper lc-kicked" data-testid="lc-kicked">
            <h2>你已离开这张桌子</h2>
            <p>你太久没有动，人机接替了你的座位，会替你打完这一场。</p>
            {token ? <p>这一场结束后会自动回到房间，等一下就好。</p> : <a className="lc-btn gold" href="/?game=lc">另开一桌</a>}
          </div>
        ) : !snap.mySeat ? <Join net={net} snap={snap} />
          : playing ? <Table key={snap.match} net={net} snap={snap} party={!!token} host={host} />
          : <Lobby net={net} snap={snap} party={!!token} />}
        <canvas className="lc-fx" ref={mountFx} aria-hidden="true" />
        <div className="lc-emotes" aria-live="polite">
          {net.emotes.map((e) => <div key={e.at + e.name}><b>{e.name}</b><span>{e.emoji}</span></div>)}
        </div>
      </div>
    </TokenRoomLifecycle>
  );
}

function Title() {
  return (
    <header className="lc-title">
      <div className="lc-title-cards" aria-hidden="true">
        <CardFace card={{ k: "dish", c: 0, p: 30 }} /><CardFace card={{ k: "dish", c: 1, p: 70 }} /><CardFace card={{ k: "burnt", p: -40 }} />
      </div>
      <h1>买单</h1>
      <p>轮流点菜，接不上的人付整桌的钱</p>
    </header>
  );
}

function Join({ net, snap }: { net: Net; snap: LCRoomSnapshot }) {
  const [name, setName] = useState(getNickname());
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [rules, setRules] = useState(false);
  return (
    <div className="lc-front lc-door-front">
      <Title />
      <div className="lc-paper">
        <p className="lc-muted">房间 <b className="lc-code">{snap.code}</b>，已有 {snap.players.length} 人</p>
        <label className="lc-field"><span>你的昵称</span>
          <input data-testid="lc-name" value={name} placeholder="比如：小张" autoComplete="nickname" onChange={(e) => setName(e.target.value)} />
        </label>
        <button className="lc-btn gold" data-testid="lc-claim" disabled={!name.trim() || busy}
          onClick={async () => { setBusy(true); setMsg((await net.claim([...name.trim()].slice(0, 12).join(""))) ?? ""); setBusy(false); }}>
          {busy ? "正在入座…" : name.trim() ? "入座" : "先填昵称"}
        </button>
        <button className="lc-btn plain" onClick={() => setRules(true)}>看看怎么玩</button>
        {snap.stage === "game" && <p className="lc-muted">这一场已经开始，等结束就能加入。</p>}
        {(net.error || msg) && <p className="lc-error" role="alert">{net.error || msg}</p>}
      </div>
      {rules && <RulesSheet onClose={() => setRules(false)} />}
    </div>
  );
}

function Lobby({ net, snap, party }: { net: Net; snap: LCRoomSnapshot; party: boolean }) {
  const host = !!snap.players.find((p) => p.playerId === snap.mySeat)?.host;
  const n = snap.players.length;
  const [msg, setMsg] = useState("");
  const [rules, setRules] = useState(false);
  const act = async (a: Parameters<Net["lobby"]>[0]) => setMsg((await net.lobby(a)) ?? "");
  const humans = snap.players.filter((p) => !p.bot);
  const short = MIN_PLAYERS - n;
  return (
    <div className="lc-front lc-door-front" data-testid="lc-lobby">
      <Title />
      <div className="lc-paper">
        {!party && <div className="lc-invite">
          <span>房间号<b className="lc-code">{snap.code}</b></span>
          <button className="lc-btn" onClick={() => void navigator.clipboard?.writeText(location.href).then(() => toast("邀请链接已复制，发给朋友就能加入", "success", 2200), () => toast("复制失败，请手动复制地址栏", "warn"))}>复制邀请链接</button>
        </div>}
        <h2>在座 {n} 人 <small>{MIN_PLAYERS} 到 {MAX_PLAYERS} 人开局</small></h2>
        <ul className="lc-seats">
          {snap.players.map((p, i) => (
            <li key={p.playerId} className={p.connected ? "" : "off"}>
              <Bust who={i} mood={p.connected ? "calm" : "worry"} />
              <span className="lc-seat-name">{p.name}</span>
              <span className="lc-tags">{p.playerId === snap.mySeat && <em className="me">我</em>}{p.host && <em>房主</em>}{!p.connected && <em>离线</em>}{p.wins > 0 && <em className="win">赢 {p.wins} 场</em>}</span>
              {host && p.bot && <button className="lc-btn lc-mini" onClick={() => act({ type: "REMOVE_BOT", playerId: p.playerId })}>移除</button>}
            </li>
          ))}
          {Array.from({ length: MAX_PLAYERS - n }, (_, i) => <li key={"e" + i} className="empty" aria-hidden="true"><i /><span className="lc-seat-name">空位</span></li>)}
        </ul>
        {host && n < MAX_PLAYERS && <button className="lc-btn dashed" data-testid="lc-add-bot" onClick={() => act({ type: "ADD_BOT" })}>加一个人机</button>}
        {host && humans.length > 1 && <HostKickList players={humans.map((p) => ({ id: p.playerId, name: p.name }))} me={snap.mySeat} onKick={(id) => act({ type: "KICK", playerId: id })} />}
        <RuleSwitches value={snap.rules} disabled={!host} onChange={(rules: Partial<LCRules>) => void act({ type: "SET_RULES", rules })} />
        <p className="lc-muted">每人带 {startMoney(Math.max(MIN_PLAYERS, n), snap.rules.short)} 块进店{host ? "" : "，玩法由房主设置"}</p>
        <div className="lc-row">
          <button className="lc-btn plain" onClick={() => setRules(true)}>怎么玩</button>
          {!party && <a className="lc-btn plain" href="/">回大厅</a>}
          <span className="lc-room-tools" />
        </div>
        {msg && <p className="lc-error" role="alert">{msg}</p>}
      </div>
      <div className="lc-foot">
        {host
          ? <button className="lc-btn gold" data-testid="lc-start" disabled={short > 0} onClick={() => void act({ type: "START" })}>{short > 0 ? `还差 ${short} 人，可以加人机` : `开吃，${n} 人`}</button>
          : <p>等房主开局</p>}
      </div>
      {rules && <RulesSheet ownTurn={!!snap.rules.ownTurn} onClose={() => setRules(false)} />}
    </div>
  );
}
