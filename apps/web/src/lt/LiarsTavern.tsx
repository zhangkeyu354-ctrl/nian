import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { useEffect, useMemo, useRef, useState } from "react";
import { HostKickList } from "../KickButton.tsx";
import {
  CUPS, HAND, KIND_NAME, MAX_PLAYERS, MIN_PLAYERS, REVEAL_MS,
  type LTEvent, type LTView, type Order,
} from "../../../../packages/liars-tavern/src/index.ts";
import { LT_EMOTES, type LTRoomSnapshot } from "../../../../packages/shared/src/lt-protocol.ts";
import { feel, setSoundOn, soundOn } from "../drawing/feel.ts";
import { playFxSound } from "../game-sound.ts";
import { toast, useRoomErrorToast, useTurnAlert } from "../feel/index.ts";
import { createLTRoom, savedName, useLTRoom } from "./lt-net.ts";
import { Avatar, CardBack, CardFace, Cup, Goods, Seal } from "./art.tsx";
import "./lt.css";

type Net = ReturnType<typeof useLTRoom>;

export function LiarsTavern(credentials: { code?: string; token?: string } = {}) {
  const q = new URLSearchParams(location.search);
  const room = credentials.code ?? q.get("room")?.toUpperCase() ?? "";
  const [err, setErr] = useState("");
  useEffect(() => {
    if (room) return;
    void createLTRoom().then((r) => {
      if (r.ok) location.replace(`/?game=lt&room=${r.code}`);
      else setErr(r.error);
    });
  }, [room]);
  if (!room) return <div className="lt-world lt-center"><Spinner />{err || "正在开一张桌子…"}{err && <a className="lt-btn" href="/">回大厅</a>}</div>;
  return <LTRoomView code={room} token={credentials.token} />;
}

function Spinner() {
  return <span className="lt-spinner" aria-hidden="true"><Cup state="full" size={30} /></span>;
}

function LTRoomView({ code, token }: { code: string; token?: string }) {
  const net = useLTRoom(code, { token });
  useRoomErrorToast(net.error);
  const { snap } = net;
  if (net.error && !snap) return <div className="lt-world lt-center">{net.error}<a className="lt-btn" href="/">回大厅</a></div>;
  if (!snap) return <div className="lt-world lt-center"><Spinner />正在进门…</div>;
  const host = snap.players.some((p) => p.playerId === snap.mySeat && p.host);
  return (
    <TokenRoomLifecycle socket={net.socket} game="lt" code={code} host={!token && host} buttonClass="lt-btn lt-host-btn" tokenKey={"lt-seat-" + code} actionTarget=".lt-top, .lt-lobby .lt-lobby-head">
      <div className="lt-world" data-testid="lt-root">
        {!net.connected && <div className="lt-reconnect" role="status">网络断了，正在重连…</div>}
        {!snap.mySeat ? <Join net={net} snap={snap} /> : snap.stage === "lobby" || !snap.view ? <Lobby net={net} snap={snap} party={!!token} /> : <Game key={snap.match} net={net} snap={snap} party={!!token} />}
        <div className="lt-emote-pops" aria-live="polite">
          {net.emotes.map((e) => <div key={e.at + e.name} className="lt-emote-pop"><b>{e.name}</b><span>{e.emoji}</span></div>)}
        </div>
      </div>
    </TokenRoomLifecycle>
  );
}

function Logo({ small = false }: { small?: boolean }) {
  return (
    <div className={"lt-logo" + (small ? " small" : "")}>
      <div className="lt-logo-art" aria-hidden="true">
        <span className="lt-logo-card a"><CardBack size="sm" /></span>
        <span className="lt-logo-card b"><CardFace kind="bread" size="sm" /></span>
        <span className="lt-logo-cup"><Cup state="full" size={small ? 22 : 30} /></span>
      </div>
      <h1>吹牛酒馆</h1>
      <small>暗出手牌，吹自己的牛，拆别人的台</small>
    </div>
  );
}

function Join({ net, snap }: { net: Net; snap: LTRoomSnapshot }) {
  const [name, setName] = useState(savedName());
  const [msg, setMsg] = useState("");
  const [rules, setRules] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <div className="lt-panel lt-join lt-enter">
      <Logo />
      <div className="lt-sheet">
        <p className="lt-join-meta">桌号 <b className="lt-code-big">{snap.code}</b> · 已有 {snap.players.length} 人</p>
        <label className="lt-field">
          <span>你的昵称</span>
          <input data-testid="lt-name" value={name} maxLength={12} placeholder="比如：老张" autoComplete="nickname" onChange={(e) => setName(e.target.value)} />
        </label>
        <button className="lt-btn lt-primary" data-testid="lt-claim" disabled={!name.trim() || busy}
          onClick={async () => { setBusy(true); feel("submit"); setMsg((await net.claim(name.trim())) ?? ""); setBusy(false); }}>
          {busy ? "入座中…" : name.trim() ? "入座" : "先填昵称"}
        </button>
        <button className="lt-btn lt-ghost" onClick={() => setRules(true)}>看看怎么玩</button>
        {snap.stage === "game" && <p className="lt-note">这一桌已经开局。输入原来的昵称就能接回座位。</p>}
        {(net.error || msg) && <p className="lt-error">{net.error || msg}</p>}
      </div>
      {rules && <RulesModal onClose={() => setRules(false)} />}
    </div>
  );
}

function Lobby({ net, snap, party }: { net: Net; snap: LTRoomSnapshot; party: boolean }) {
  const me = snap.players.find((p) => p.playerId === snap.mySeat);
  const host = !!me?.host;
  const n = snap.players.length;
  const [msg, setMsg] = useState("");
  const [rules, setRules] = useState(false);
  const need = n < MIN_PLAYERS ? `还差 ${MIN_PLAYERS - n} 人才能开局` : n > MAX_PLAYERS ? `最多 ${MAX_PLAYERS} 人` : "";
  const act = async (a: Parameters<Net["lobby"]>[0]) => {
    feel("tap");
    setMsg((await net.lobby(a)) ?? "");
  };
  const humans = snap.players.filter((p) => !p.bot);
  return (
    <div className="lt-panel lt-lobby lt-enter" data-testid="lt-lobby">
      <div className="lt-lobby-head"><Logo small /></div>

      {!party && <section className="lt-sec lt-invite">
        <div>
          <small>桌号</small>
          <b className="lt-code-big">{snap.code}</b>
        </div>
        <button className="lt-btn" onClick={() => { feel("tap"); void navigator.clipboard?.writeText(location.href).then(() => toast("邀请链接已复制，发给朋友就能入座", "success", 2200), () => toast("复制失败，请手动复制地址栏", "warn")); }}>
          复制邀请链接
        </button>
      </section>}

      <section className="lt-sec">
        <h4>酒客 <small>{n} / {MAX_PLAYERS} 人</small></h4>
        <ul className="lt-players">
          {snap.players.map((p, i) => (
            <li key={p.playerId} className={p.connected || p.bot ? "" : "off"}>
              <Avatar name={p.name} seat={i} size={34} />
              <span className="lt-name">{p.name}</span>
              {p.host && <em className="host">房主</em>}
              {p.playerId === snap.mySeat && <em className="me">我</em>}
              {p.bot && <em>人机</em>}
              {!p.connected && !p.bot && <em className="off">离线</em>}
              {host && p.bot && <button className="lt-btn lt-mini" onClick={() => act({ type: "REMOVE_BOT", playerId: p.playerId })}>请走</button>}
            </li>
          ))}
        </ul>
        {host && (
          <button className="lt-btn lt-dashed" data-testid="lt-add-bot" disabled={n >= MAX_PLAYERS} onClick={() => act({ type: "ADD_BOT" })}>
            {n >= MAX_PLAYERS ? `一桌最多 ${MAX_PLAYERS} 人` : "＋ 拉一个人机入座"}
          </button>
        )}
        {host && humans.length > 1 && (
          <HostKickList players={humans.map((p) => ({ id: p.playerId, name: p.name }))} me={snap.mySeat} onKick={(id) => act({ type: "KICK", playerId: id })} />
        )}
      </section>

      <section className="lt-sec">
        <div className="lt-row">
          <h4>每手限时 <small>超时自动替你出一张</small></h4>
          <div className="lt-seg">
            {([30, 60, 0] as const).map((s) => (
              <button key={s} className={"lt-btn" + (snap.seconds === s ? " on" : "")} disabled={!host} aria-pressed={snap.seconds === s} data-testid={"lt-seconds-" + s} onClick={() => act({ type: "SET_SECONDS", seconds: s })}>
                {s ? `${s} 秒` : "不限时"}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="lt-sec lt-howto">
        <h4>三句话学会</h4>
        <ol>
          <li>每轮翻一张<b>点单</b>（面包、奶酪或苹果），每人 5 张牌。</li>
          <li>轮到你就扣下 1–3 张，说它们<b>都是点单的货</b>，真假随你；老鼠什么都能装。</li>
          <li>不信上家就<b>揭穿</b>：有假货上家喝一杯，全是真的你喝。6 杯里藏着 1 杯毒酒。</li>
        </ol>
        <button className="lt-btn lt-ghost" onClick={() => setRules(true)}>完整规则</button>
      </section>

      {!party && <a className="lt-btn lt-ghost" href="/">回大厅</a>}
      {msg && <p className="lt-error">{msg}</p>}
      <div className="lt-dock">
        {host ? (
          <button className="lt-btn lt-primary" data-testid="lt-start" disabled={!!need} onClick={() => { feel("submit"); void act({ type: "START" }); }}>
            {need || `开局 · ${n} 人`}
          </button>
        ) : (
          <button className="lt-btn lt-primary" disabled>{need || "等房主开局…"}</button>
        )}
      </div>
      {rules && <RulesModal onClose={() => setRules(false)} />}
    </div>
  );
}

function RulesModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="lt-modal" role="dialog" aria-label="规则" onClick={onClose}>
      <div className="lt-panel lt-sheet-modal" onClick={(e) => e.stopPropagation()}>
        <h3>怎么玩</h3>
        <div className="lt-rule-cards">
          {(["bread", "cheese", "apple", "rat"] as const).map((k) => <CardFace key={k} kind={k} size="sm" />)}
        </div>
        <ul className="lt-rules">
          <li>一副 20 张：面包、奶酪、苹果各 6 张，老鼠 2 张。2–4 人。</li>
          <li>每轮开始翻一张<b>点单</b>（面包、奶酪、苹果三选一），还在桌上的人每人发 5 张。</li>
          <li>轮到你：扣下 1–3 张，声称都是点单的货；或者<b>揭穿上家</b>刚扣下的牌。每轮第一手不能揭穿。</li>
          <li>老鼠什么都能装，永远算真话。</li>
          <li>揭穿时翻开上家那几张：只要有一张不是点单也不是老鼠，上家喝一杯；全是真的，揭穿的人喝一杯。</li>
          <li>每人面前 6 杯酒，其中 1 杯有毒，谁也不知道是哪杯。喝过的杯子不会再满上，越往后越危险。喝到毒酒就出局。</li>
          <li>手牌出完的人这一轮先歇着。如果只剩你手里有牌，你必须揭穿上家。</li>
          <li>有人喝完酒，重新洗牌、翻点单、开下一轮：抓到撒谎的那人先出；没抓到，就由揭穿那人的下家先出。</li>
          <li>最后还坐在桌上的人赢。</li>
        </ul>
        <button className="lt-btn lt-primary" onClick={onClose}>知道了</button>
      </div>
    </div>
  );
}

function useNow(now: () => number, ms = 250) {
  const [, set] = useState(0);
  useEffect(() => {
    const t = setInterval(() => set((x) => x + 1), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now();
}

function Timer({ deadline, total, now, urgent }: { deadline: number | null; total: number; now: () => number; urgent: boolean }) {
  const t = useNow(now);
  const left = deadline ? Math.max(0, Math.ceil((deadline - t) / 1000)) : null;
  const last = useRef<number | null>(null);
  useEffect(() => {
    if (urgent && left !== null && left <= 5 && left > 0 && last.current !== left) {
      last.current = left;
      feel("tick");
    }
  }, [left, urgent]);
  if (left === null || !total) return <span className="lt-timer off" aria-label="不限时">不限</span>;
  const r = Math.min(1, left / total);
  return (
    <span className={"lt-timer" + (left <= 5 && urgent ? " hot" : "")} data-testid="lt-timer" style={{ ["--p" as string]: `${r * 360}deg` }} aria-label={`剩 ${left} 秒`}>
      {left}
    </span>
  );
}

const nameOf = (v: LTView, i: number, me = true) => (me && i === v.me ? "你" : v.players[i]?.name ?? "?");

function describe(e: LTEvent, v: LTView): string | null {
  switch (e.t) {
    case "ROUND": return `第 ${e.round} 轮 · 点单：${KIND_NAME[e.order]} · ${nameOf(v, e.starter)}先出`;
    case "PLAY": return `${nameOf(v, e.who)}扣下 ${e.n} 张，说都是${KIND_NAME[v.order]}${e.auto ? "（超时代出）" : ""}`;
    case "CALL": return `${nameOf(v, e.caller)}${e.forced ? "只能" : ""}揭穿${nameOf(v, e.accused)}：${e.cards.map((c) => KIND_NAME[c.kind]).join("、")}，${e.lie ? "有假货" : "全是真的"}`;
    case "DRINK": return `${nameOf(v, e.who)}喝下第 ${e.cup + 1} 杯${e.poison ? "，是毒酒，出局" : "，没毒"}`;
    case "SKIP": return null;
    case "END": return `${nameOf(v, e.winner)}笑到了最后`;
  }
}

/** 揭穿演出的节奏（毫秒，从进入亮牌算起） */
const T_CARD = 380;
const T_VERDICT = 1900;
const T_DRINK = 3000;
const T_RESULT = 4500;

function Game({ net, snap, party }: { net: Net; snap: LTRoomSnapshot; party: boolean }) {
  const v = snap.view!;
  const me = v.me;
  const n = v.players.length;
  const [picked, setPicked] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState(false);
  const [emoteOpen, setEmoteOpen] = useState(false);
  const [rules, setRules] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [sound, setSound] = useState(soundOn());
  const [log, setLog] = useState<string[]>([]);
  const seen = useRef(-1);
  const [flash, setFlash] = useState<{ who: number; n: number; key: number } | null>(null);

  const myTurn = v.phase === "PLAY" && v.turn === me && !v.players[me].out;
  useTurnAlert(myTurn);

  // 事件：记录、音效、出牌飞入
  useEffect(() => {
    if (v.eventNo === seen.current) return;
    const first = seen.current < 0;
    seen.current = v.eventNo;
    const lines = v.events.map((e) => describe(e, v)).filter((x): x is string => !!x);
    if (lines.length) setLog((l) => [...l, ...lines].slice(-80));
    if (first) return;
    for (const e of v.events) {
      if (e.t === "PLAY") { playFxSound("card_place", sound); setFlash({ who: e.who, n: e.n, key: v.eventNo }); }
      if (e.t === "ROUND") { playFxSound("card_shuffle", sound); setPicked([]); }
      if (e.t === "CALL") playFxSound("sting_hit", sound);
    }
  }, [v.eventNo]);
  useEffect(() => { if (!myTurn) setPicked([]); }, [myTurn]);
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 1400);
    return () => clearTimeout(t);
  }, [flash]);

  if (v.phase === "FINISHED") return <Final net={net} snap={snap} log={log} party={party} />;

  const send = async (body: { type: "PLAY"; cards: number[] } | { type: "CALL" }) => {
    if (busy) return;
    setBusy(true);
    const err = await net.send({ ...body, version: snap.version });
    setBusy(false);
    if (err) { toast(err, "warn"); feel("lose"); }
  };
  const last = v.pile[v.pile.length - 1];
  const prevName = last ? nameOf(v, last.who, false) : "";
  const order = v.order;
  const others = Array.from({ length: n - 1 }, (_, k) => (me + 1 + k) % n);
  const pileCount = v.pile.reduce((a, p) => a + p.n, 0);
  const waiting = v.players[v.turn];
  const status = v.phase === "REVEAL" ? "亮牌中…"
    : v.players[me].out ? `你已出局，看${nameOf(v, v.turn)}出手`
    : myTurn ? (v.mustCall ? `别人都没牌了，你只能揭穿${prevName}` : !v.pile.length ? "这一轮你先出：扣下 1–3 张" : `轮到你：接着扣牌，或者揭穿${prevName}`)
    : `等${waiting.name}${v.mustCall ? "揭穿" : "出手"}…`;

  return (
    <div className={"lt-game" + (myTurn ? " my-turn" : "")} data-testid="lt-game" data-phase={v.phase}>
      <header className="lt-top">
        <div className="lt-order" data-testid="lt-order" aria-label={`第 ${v.round} 轮，点单：${KIND_NAME[order]}`}>
          <span className="lt-order-icon"><Goods kind={order} size={34} /></span>
          <span className="lt-order-text"><small>第 {v.round} 轮点单</small><b>{KIND_NAME[order]}</b></span>
        </div>
        <Timer deadline={v.phase === "PLAY" ? v.deadline : null} total={v.phase === "PLAY" ? v.seconds : 0} now={net.now} urgent={myTurn} />
        <button className="lt-btn lt-tool" aria-label="发表情" onClick={() => { feel("tap"); setEmoteOpen(!emoteOpen); setMenu(false); }}>表情</button>
        <button className="lt-btn lt-tool" aria-label="菜单" data-testid="lt-menu" onClick={() => { feel("tap"); setMenu(!menu); setEmoteOpen(false); }}>菜单</button>
        {emoteOpen && (
          <div className="lt-pop lt-emotes" role="menu">
            {LT_EMOTES.map((e) => <button key={e} className="lt-btn lt-emo" aria-label={"发送 " + e} onClick={() => { feel("tap"); net.emote(e); setEmoteOpen(false); }}>{e}</button>)}
          </div>
        )}
        {menu && (
          <div className="lt-pop lt-menu" role="menu">
            <button className="lt-btn" onClick={() => { setSoundOn(!sound); setSound(!sound); feel("tap"); }}>音效：{sound ? "开" : "关"}</button>
            <button className="lt-btn" onClick={() => { setRules(true); setMenu(false); }}>规则</button>
            <button className="lt-btn" data-testid="lt-log-open" onClick={() => { setLogOpen(true); setMenu(false); }}>出牌记录</button>
            {!party && <a className="lt-btn lt-danger" href="/">退出到大厅</a>}
          </div>
        )}
      </header>

      <section className={"lt-seats n" + others.length} aria-label="其他酒客">
        {others.map((i) => <Seat key={i} v={v} i={i} flash={flash?.who === i ? flash : null} />)}
      </section>

      <section className="lt-table" aria-label="桌面">
        <div className="lt-pile" data-testid="lt-pile">
          {pileCount === 0 ? <span className="lt-pile-empty">{v.phase === "PLAY" ? "桌上还没有牌" : ""}</span> : (
            <>
              {Array.from({ length: Math.min(pileCount - (last?.n ?? 0), 6) }, (_, k) => (
                <span key={"o" + k} className="lt-pile-card old" style={{ ["--r" as string]: `${(k * 37) % 24 - 12}deg`, ["--x" as string]: `${(k * 17) % 30 - 15}px` }}><CardBack /></span>
              ))}
              {last && Array.from({ length: last.n }, (_, k) => (
                <span key={`${v.pile.length}-${k}`} className={"lt-pile-card new" + (flash ? " fly" : "")} style={{ ["--r" as string]: `${(k - (last.n - 1) / 2) * 9}deg`, ["--x" as string]: `${(k - (last.n - 1) / 2) * 30}px`, animationDelay: `${k * 70}ms` }}><CardBack /></span>
              ))}
            </>
          )}
        </div>
        <p className="lt-claim" data-testid="lt-claim-line">
          {last ? <><b>{nameOf(v, last.who)}</b>扣下 <b className="num">{last.n}</b> 张，说「都是{KIND_NAME[order]}」</> : `点单是${KIND_NAME[order]}，等${nameOf(v, v.turn)}先出`}
        </p>
        <small className="lt-pile-total">桌上共 {pileCount} 张</small>
      </section>

      <p className={"lt-status" + (myTurn ? " me" : "")} data-testid="lt-status" role="status">{status}</p>

      <section className="lt-mine" aria-label="我的座位">
        <div className="lt-mine-head">
          <Avatar name={v.players[me].name} seat={me} size={28} out={v.players[me].out} />
          <b>{v.players[me].name}</b>
          <Cups p={v.players[me]} size={18} />
        </div>
        <div className={"lt-hand c" + v.hand.length} data-testid="lt-hand">
          {v.hand.map((c, k) => {
            const on = picked.includes(c.id);
            return (
              <button key={c.id} className={"lt-hand-card" + (on ? " on" : "")} data-testid="lt-card" data-kind={c.kind} aria-pressed={on} disabled={!myTurn || v.mustCall}
                style={{ animationDelay: `${k * 60}ms` }}
                onClick={() => {
                  if (on) { feel("tap"); setPicked(picked.filter((x) => x !== c.id)); }
                  else if (picked.length >= 3) { toast("一次最多扣 3 张", "warn"); feel("lose"); }
                  else { feel("select"); setPicked([...picked, c.id]); }
                }}>
                <CardFace kind={c.kind} order={order} />
              </button>
            );
          })}
          {!v.hand.length && !v.players[me].out && <p className="lt-note">这一轮你的牌出完了，歇一会儿</p>}
          {v.players[me].out && <p className="lt-note">你喝到毒酒出局了，接着看热闹</p>}
        </div>
      </section>

      <div className="lt-dock">
        {v.canCall && myTurn && (
          <button className="lt-btn lt-call" data-testid="lt-call" disabled={busy} onClick={() => { feel("submit"); void send({ type: "CALL" }); }}>
            揭穿{prevName}
          </button>
        )}
        {!v.mustCall && (
          <button className="lt-btn lt-primary" data-testid="lt-play" disabled={!myTurn || !picked.length || busy}
            onClick={() => { feel("submit"); void send({ type: "PLAY", cards: picked }); setPicked([]); }}>
            {!myTurn ? (v.phase === "REVEAL" ? "亮牌中…" : `等${waiting.name}…`) : picked.length ? `扣下 ${picked.length} 张，说是${KIND_NAME[order]}` : "选 1–3 张牌"}
          </button>
        )}
      </div>

      {v.phase === "REVEAL" && v.reveal && <RevealStage v={v} now={net.now} sound={sound} />}
      {rules && <RulesModal onClose={() => setRules(false)} />}
      {logOpen && <LogModal log={log} onClose={() => setLogOpen(false)} />}
    </div>
  );
}

function Cups({ p, size }: { p: LTView["players"][number]; size: number }) {
  return (
    <span className="lt-cups" aria-label={`已喝 ${p.drunk} 杯，还剩 ${CUPS - p.drunk} 杯`}>
      {Array.from({ length: CUPS }, (_, k) => (
        <Cup key={k} size={size} state={k < p.drunk ? (p.poisonAt === k ? "poison" : "empty") : "full"} />
      ))}
    </span>
  );
}

function Seat({ v, i, flash }: { v: LTView; i: number; flash: { n: number; key: number } | null }) {
  const p = v.players[i];
  const turn = v.phase === "PLAY" && v.turn === i;
  const last = v.pile[v.pile.length - 1];
  return (
    <div className={"lt-seat" + (turn ? " turn" : "") + (p.out ? " out" : "") + (last?.who === i ? " last" : "")} data-testid="lt-seat">
      <div className="lt-seat-top">
        <Avatar name={p.name} seat={i} size={34} out={p.out} />
        <span className="lt-seat-name">{p.name}</span>
      </div>
      <div className="lt-seat-hand" aria-label={`手里 ${p.handCount} 张`}>
        {p.out ? <span className="lt-out-tag">出局</span> : (
          <>
            <span className="lt-mini-fan">{Array.from({ length: Math.min(p.handCount, HAND) }, (_, k) => <CardBack key={k} size="xs" />)}</span>
            <b className="num">{p.handCount}</b>
          </>
        )}
      </div>
      <Cups p={p} size={11} />
      {flash && <span key={flash.key} className="lt-seat-flash">扣 {flash.n}</span>}
    </div>
  );
}

function RevealStage({ v, now, sound }: { v: LTView; now: () => number; sound: boolean }) {
  const r = v.reveal!;
  const t = useNow(now, 100);
  const elapsed = v.deadline ? REVEAL_MS - (v.deadline - t) : REVEAL_MS;
  const played = useRef(new Set<string>());
  const cue = (key: string, at: number, fn: () => void) => {
    if (elapsed >= at && elapsed < at + 1500 && !played.current.has(key)) { played.current.add(key); fn(); }
  };
  useEffect(() => {
    r.cards.forEach((_, k) => cue("c" + k, T_CARD * (k + 1), () => playFxSound("card_slide", sound)));
    cue("v", T_VERDICT, () => feel(r.lie ? "stamp" : "page"));
    cue("d", T_DRINK, () => playFxSound("repair", sound));
    cue("r", T_RESULT, () => { if (r.poison) { playFxSound("sacrifice", sound); feel("lose"); } else playFxSound("healed", sound); });
  });
  const drinker = nameOf(v, r.drinker);
  const showVerdict = elapsed >= T_VERDICT;
  const showDrink = elapsed >= T_DRINK;
  const showResult = elapsed >= T_RESULT;
  return (
    <div className="lt-reveal" role="dialog" aria-label="揭穿" data-testid="lt-reveal">
      <div className={"lt-reveal-sheet" + (showResult && r.poison ? " dead" : "")}>
        <p className="lt-reveal-head"><b>{nameOf(v, r.caller)}</b>{r.forced ? "只能" : ""}揭穿了<b>{nameOf(v, r.accused)}</b></p>
        <p className="lt-reveal-order">点单：{KIND_NAME[v.order]}</p>
        <div className="lt-reveal-cards">
          {r.cards.map((c, k) => (
            <span key={c.id} className={"lt-flip" + (elapsed >= T_CARD * (k + 1) ? " up" : "")}>
              <span className="back"><CardBack /></span>
              <span className="front"><CardFace kind={c.kind} order={v.order as Order} /></span>
            </span>
          ))}
        </div>
        <p className={"lt-verdict" + (showVerdict ? " show" : "") + (r.lie ? " lie" : " truth")} data-testid="lt-verdict">
          {showVerdict ? (r.lie ? `${nameOf(v, r.accused)}在吹牛！` : "全是真的！") : "　"}
        </p>
        <div className={"lt-drink" + (showDrink ? " show" : "")}>
          <span className={"lt-drink-cup" + (showDrink && !showResult ? " shake" : "") + (showResult ? " done" : "")}>
            <Cup state={showResult && r.poison ? "poison" : showResult ? "empty" : "full"} size={46} />
          </span>
          <p data-testid="lt-drink">
            {!showDrink ? "　" : !showResult ? `${drinker}端起第 ${r.cup + 1} 杯……` : r.poison ? `毒酒！${drinker}出局` : `没毒，${drinker}活下来了（还剩 ${CUPS - r.cup - 1} 杯）`}
          </p>
          {showResult && r.poison && <span className="lt-seal-pop"><Seal text="毒" size={64} /></span>}
        </div>
      </div>
    </div>
  );
}

function LogModal({ log, onClose }: { log: string[]; onClose: () => void }) {
  return (
    <div className="lt-modal" role="dialog" aria-label="出牌记录" onClick={onClose}>
      <div className="lt-panel lt-sheet-modal" onClick={(e) => e.stopPropagation()}>
        <h3>出牌记录</h3>
        <ol className="lt-log">{log.length ? log.map((l, k) => <li key={k}>{l}</li>) : <li>还没有记录</li>}</ol>
        <button className="lt-btn lt-primary" onClick={onClose}>关闭</button>
      </div>
    </div>
  );
}

function Final({ net, snap, log, party }: { net: Net; snap: LTRoomSnapshot; log: string[]; party: boolean }) {
  const v = snap.view!;
  const me = snap.players.find((p) => p.playerId === snap.mySeat);
  const [logOpen, setLogOpen] = useState(false);
  const won = v.winner === v.me;
  const ranking = useMemo(() => (v.winner === null ? [] : [v.winner, ...[...v.outOrder].reverse()]), [v]);
  useEffect(() => { feel(won ? "win" : "lose"); playFxSound(won ? "great_success" : "failure", soundOn()); }, []);
  return (
    <div className={"lt-panel lt-final lt-enter" + (won ? " won" : " lost")} data-testid="lt-final">
      <div className="lt-final-art" aria-hidden="true">
        <Cup state="full" size={56} />
        <Seal text={won ? "胜" : "醉"} size={60} />
      </div>
      <p className="lt-result">{won ? "你笑到了最后！" : `${v.winner !== null ? v.players[v.winner].name : "没有人"}笑到了最后`}</p>
      <ol className="lt-rank">
        {ranking.map((i, k) => (
          <li key={i} className={(k === 0 ? "win " : "") + (i === v.me ? "me" : "")}>
            <span className="pos">{k + 1}</span>
            <Avatar name={v.players[i].name} seat={i} size={30} out={k > 0} />
            <span className="lt-name">{v.players[i].name}{i === v.me ? "（我）" : ""}</span>
            <Cups p={v.players[i]} size={12} />
          </li>
        ))}
      </ol>
      <div className={"lt-final-links" + (party ? " one" : "")}>
        <button className="lt-btn lt-ghost" onClick={() => setLogOpen(true)}>查看出牌记录</button>
        {!party && <a className="lt-btn lt-ghost" href="/">回大厅</a>}
      </div>
      <div className="lt-dock">
        {me?.host ? (
          <button className="lt-btn lt-primary" data-testid="lt-again" onClick={() => { feel("submit"); void net.lobby({ type: "START" }); }}>再来一局</button>
        ) : (
          <button className="lt-btn lt-primary" disabled>等房主开下一局…</button>
        )}
      </div>
      {logOpen && <LogModal log={log} onClose={() => setLogOpen(false)} />}
    </div>
  );
}
