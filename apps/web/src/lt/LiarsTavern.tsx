import { TokenRoomLifecycle } from "../TokenRoomLifecycle.tsx";
import { useEffect, useMemo, useRef, useState } from "react";
import { HostKickList } from "../KickButton.tsx";
import {
  CUPS, DEVIL_MIN, HAND, KIND_NAME, MAX_PLAYERS, MIN_PLAYERS, MODES, REVEAL_MS,
  type LTEvent, type LTView, type Mode, type Order,
} from "../../../../packages/liars-tavern/src/index.ts";
import { LT_EMOTES, type LTRoomSnapshot } from "../../../../packages/shared/src/lt-protocol.ts";
import { feel, setSoundOn, soundOn } from "../drawing/feel.ts";
import { playFxSound } from "../game-sound.ts";
import { toast, useRoomErrorToast, useTurnAlert } from "../feel/index.ts";
import { createLTRoom, savedName, useLTRoom } from "./lt-net.ts";
import { CardBack, CardFace, Cup, Goods, Seal } from "./art.tsx";
import { Patron, type Mood } from "./characters.tsx";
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
          {net.emotes.filter((e) => e.emoji && (e.seat < 0 || !snap.view || snap.stage === "lobby")).map((e) => <div key={e.at + e.name} className="lt-emote-pop"><b>{e.name}</b><span>{e.emoji}</span></div>)}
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
              <span className="lt-face-chip"><Patron who={i} size={34} /></span>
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
          <h4>模式 {!host && <small>（房主来选）</small>}</h4>
          <div className="lt-modes">
            {(Object.keys(MODES) as Mode[]).map((m) => (
              <button key={m} className={"lt-btn" + (snap.mode === m ? " on" : "")} disabled={!host} aria-pressed={snap.mode === m} data-testid={"lt-mode-" + m} onClick={() => act({ type: "SET_MODE", mode: m })}>
                {MODES[m].name}
              </button>
            ))}
          </div>
          <p className="lt-mode-blurb" data-testid="lt-mode-blurb">{MODES[snap.mode].blurb}{snap.mode === "devil" && n < DEVIL_MIN ? `（现在只有 ${n} 人，恶魔牌暂时不出现）` : ""}</p>
        </div>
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
            {need || `开局 · ${n} 人 · ${MODES[snap.mode].name}`}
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
        <h4 className="lt-rules-sub">恶魔牌模式</h4>
        <div className="lt-rule-cards"><CardFace kind="bread" size="sm" devil /></div>
        <ul className="lt-rules">
          <li>桌上还有 3 人以上时，每轮点单那种货里有一张带恶魔记号，它就是恶魔牌（不一定发到谁手里）。</li>
          <li>恶魔牌算真话，但只能单独扣下，不能和别的牌一起出。</li>
          <li>有人揭穿时翻出恶魔牌：出它的人不用喝，揭穿的人和其他手里还有牌的人都要各喝一杯。手牌已经出完的人逃过一劫。</li>
          <li>只剩 2 人时恶魔牌不再出现。</li>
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
    case "CALL": return `${nameOf(v, e.caller)}${e.forced ? "只能" : ""}揭穿${nameOf(v, e.accused)}：${e.devil ? "翻出恶魔牌，其他有牌的人都要喝" : e.cards.map((c) => KIND_NAME[c.kind]).join("、") + (e.lie ? "，有假货" : "，全是真的")}`;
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
  const myPoke = pokedAt(net.emotes, me);
  useEffect(() => {
    if (!myPoke) return;
    const e = net.emotes.find((x) => x.at === myPoke && x.poke === me);
    feel("tap");
    if (e) toast(`${e.name}在催你`, "info", 1400);
  }, [myPoke]);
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
          <span className="lt-order-text"><small>第 {v.round} 轮点单{v.devilActive && <em className="lt-devil-chip" data-testid="lt-devil-chip">有恶魔</em>}</small><b>{KIND_NAME[order]}</b></span>
        </div>
        <Timer deadline={v.phase === "PLAY" ? v.deadline : null} total={v.phase === "PLAY" ? v.seconds : 0} now={net.now} urgent={myTurn} />
        <button className="lt-btn lt-tool" aria-label="喊话" data-testid="lt-talk-open" onClick={() => { feel("tap"); setEmoteOpen(!emoteOpen); setMenu(false); }}>喊话</button>
        <button className="lt-btn lt-tool" aria-label="菜单" data-testid="lt-menu" onClick={() => { feel("tap"); setMenu(!menu); setEmoteOpen(false); }}>菜单</button>
        {emoteOpen && (
          <div className="lt-pop lt-emotes" role="menu">
            {LT_EMOTES.map((e) => <button key={e} className="lt-btn lt-emo" data-testid="lt-talk" onClick={() => { feel("tap"); net.emote(e); setEmoteOpen(false); }}>{e}</button>)}
            <p className="lt-emote-tip">点别人的小人可以催他</p>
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

      <section className={"lt-scene n" + others.length} aria-label="酒馆">
        <TavernBackdrop />
        <div className="lt-crowd" aria-label="其他酒客">
          {others.map((i, k) => (
            <div key={i} className={"lt-guest s" + k + (v.phase === "PLAY" && v.turn === i ? " turn" : "") + (v.players[i].out ? " out" : "")}>
              <PatronSpot v={v} i={i} size={92} talk={talkOf(net.emotes, i)} poked={pokedAt(net.emotes, i)}
                onPoke={v.players[me].out || v.players[i].out ? undefined : () => { feel("tap"); playFxSound("card_slide", sound); net.poke(i); }} />
            </div>
          ))}
        </div>
        <div className="lt-board" aria-label="桌面">
          <div className="lt-mats">
            {others.map((i, k) => <Seat key={i} v={v} i={i} slot={k} flash={flash?.who === i ? flash : null} />)}
          </div>
          <div className="lt-pile" data-testid="lt-pile">
            {pileCount === 0 ? <span className="lt-pile-empty">{v.phase === "PLAY" ? "桌上还没有牌" : ""}</span> : (
              <>
                {Array.from({ length: Math.min(pileCount - (last?.n ?? 0), 6) }, (_, k) => (
                  <span key={"o" + k} className="lt-pile-card old" style={{ ["--r" as string]: `${(k * 37) % 24 - 12}deg`, ["--x" as string]: `${(k * 17) % 30 - 15}px` }}><CardBack /></span>
                ))}
                {last && Array.from({ length: last.n }, (_, k) => (
                  <span key={`${v.pile.length}-${k}`} className={"lt-pile-card new" + (flash ? " fly" : "")}
                    style={{ ["--r" as string]: `${(k - (last.n - 1) / 2) * 9}deg`, ["--x" as string]: `${(k - (last.n - 1) / 2) * 30}px`, ["--fx" as string]: `${flyFrom(others, me, last.who)[0]}px`, ["--fy" as string]: `${flyFrom(others, me, last.who)[1]}px`, animationDelay: `${k * 70}ms` }}><CardBack /></span>
                ))}
              </>
            )}
          </div>
          <p className="lt-claim" data-testid="lt-claim-line">
            {last ? <><b>{nameOf(v, last.who)}</b>扣下 <b className="num">{last.n}</b> 张，说「都是{KIND_NAME[order]}」</> : `点单是${KIND_NAME[order]}，等${nameOf(v, v.turn)}先出`}
          </p>
          <small className="lt-pile-total">桌上共 {pileCount} 张</small>
        </div>
      </section>

      <p className={"lt-status" + (myTurn ? " me" : "")} data-testid="lt-status" role="status">{status}</p>

      <section className="lt-mine" aria-label="我的座位">
        <div className="lt-mine-head">
          <PatronSpot v={v} i={me} size={46} talk={talkOf(net.emotes, me)} poked={pokedAt(net.emotes, me)} />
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
                  const devilIn = v.hand.some((x) => x.devil && picked.includes(x.id));
                  if (on) { feel("tap"); setPicked(picked.filter((x) => x !== c.id)); }
                  else if (c.devil && picked.length) { feel("select"); setPicked([c.id]); toast("恶魔牌只能单独出，已换成只扣它", "info", 2000); }
                  else if (devilIn) { feel("select"); setPicked([c.id]); toast("恶魔牌只能单独出，已换成这张", "info", 2000); }
                  else if (picked.length >= 3) { toast("一次最多扣 3 张", "warn"); feel("lose"); }
                  else { feel("select"); setPicked([...picked, c.id]); }
                }}>
                <CardFace kind={c.kind} order={order} devil={c.devil} />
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

/** 这个座位此刻的表情 */
function moodOf(v: LTView, i: number): Mood {
  const p = v.players[i];
  if (p.out) return "dead";
  if (v.phase === "FINISHED") return v.winner === i ? "win" : "idle";
  const r = v.reveal;
  if (v.phase === "REVEAL" && r) {
    if (r.drinks.some((d) => d.who === i)) return "shock";
    if (i === r.accused) return r.devil || !r.lie ? "smug" : "shock";
    if (i === r.caller) return "smug";
    return "idle";
  }
  if (v.turn === i) return "think";
  const last = v.pile[v.pile.length - 1];
  if (last?.who === i) return "smug";
  return "idle";
}
type Emotes = ReturnType<typeof useLTRoom>["emotes"];
const talkOf = (list: Emotes, i: number) => [...list].reverse().find((e) => e.seat === i && e.emoji) ?? null;
const pokedAt = (list: Emotes, i: number) => [...list].reverse().find((e) => e.poke === i)?.at ?? 0;

/** 小人：会说话、被催时疯狂弹一下；能点的话就是催人按钮 */
function PatronSpot({ v, i, size, talk, poked, onPoke }: { v: LTView; i: number; size: number; talk: Emotes[number] | null; poked: number; onPoke?: () => void }) {
  const mood = moodOf(v, i);
  const body = (
    <>
      <span key={poked || "still"} className={"lt-patron-wrap" + (poked ? " poked" : "")}><Patron who={i} mood={mood} size={size} /></span>
      {poked > 0 && (
        <span key={"pop" + poked} className="lt-poke-pops" aria-hidden="true">
          {[0, 1, 2].map((k) => <span key={k} className={"lt-poke-head h" + k}><Patron who={i} mood="shock" size={Math.round(size * 0.42)} /></span>)}
          <b className="lt-poke-bang">!!</b>
        </span>
      )}
      {talk && <span key={talk.at} className="lt-bubble" data-testid="lt-bubble">{talk.emoji}</span>}
    </>
  );
  return onPoke
    ? <button className="lt-spot can" aria-label={`催一下${v.players[i].name}`} data-testid="lt-poke" onClick={onPoke}>{body}</button>
    : <span className="lt-spot">{body}</span>;
}

/** 出牌的牌从哪个方向飞进桌心 */
function flyFrom(others: number[], me: number, who: number): [number, number] {
  if (who === me) return [0, 190];
  const k = others.indexOf(who);
  const n = others.length;
  const slots: [number, number][] = n === 1 ? [[0, -150]] : n === 2 ? [[-110, -150], [110, -150]] : [[-150, -110], [0, -160], [150, -110]];
  return slots[k] ?? [0, -150];
}

/** 桌边每位酒客面前的位置：名字、扣着的牌、一排酒杯 */
function Seat({ v, i, slot, flash }: { v: LTView; i: number; slot: number; flash: { n: number; key: number } | null }) {
  const p = v.players[i];
  const turn = v.phase === "PLAY" && v.turn === i;
  const last = v.pile[v.pile.length - 1];
  return (
    <div className={"lt-seat s" + slot + (turn ? " turn" : "") + (p.out ? " out" : "") + (last?.who === i ? " last" : "")} data-testid="lt-seat">
      <span className="lt-seat-name">{p.name}</span>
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

/** 酒馆一角：板墙、窗、酒架、吊灯（平涂，没有渐变） */
function TavernBackdrop() {
  const bottles: [number, number, string][] = [[24, 30, "#3f6b67"], [40, 24, "#c2452d"], [54, 32, "#d69a35"], [70, 26, "#3f6b67"], [86, 30, "#8a5631"], [100, 22, "#c2452d"]];
  return (
    <svg className="lt-backdrop" viewBox="0 0 400 260" preserveAspectRatio="xMidYMin slice" aria-hidden="true">
      <rect width="400" height="260" fill="#33241d" />
      {Array.from({ length: 11 }, (_, k) => <rect key={k} x={k * 38 - 4} y="0" width="2" height="260" fill="#2a1d17" />)}
      <rect y="150" width="400" height="110" fill="#2a1d17" />
      <rect y="150" width="400" height="6" fill="#3d2a20" />
      {/* 窗 */}
      <g transform="translate(286 26)">
        <rect width="84" height="92" rx="40" ry="40" fill="#1f2b33" />
        <rect y="40" width="84" height="52" fill="#1f2b33" />
        <circle cx="58" cy="32" r="10" fill="#f3e6c9" opacity=".85" />
        <circle cx="62" cy="29" r="9" fill="#1f2b33" />
        <rect x="40" y="0" width="4" height="92" fill="#4a3527" />
        <rect y="52" width="84" height="4" fill="#4a3527" />
        <rect x="-6" y="90" width="96" height="8" rx="2" fill="#4a3527" />
      </g>
      {/* 酒架 */}
      <g transform="translate(14 40)">
        <rect x="0" y="54" width="122" height="7" fill="#5a3d2c" />
        <rect x="0" y="112" width="122" height="7" fill="#5a3d2c" />
        {bottles.map(([x, h, c], k) => (
          <g key={k} transform={`translate(${x - 14} ${54 - h})`}><rect x="2" y="8" width="12" height={h - 8} rx="3" fill={c} /><rect x="6" y="0" width="4" height="10" fill={c} /></g>
        ))}
        {[16, 40, 64, 92].map((x, k) => <g key={k} transform={`translate(${x} 88)`}><rect width="18" height="24" rx="3" fill={k % 2 ? "#8a5631" : "#d69a35"} opacity=".85" /><rect x="16" y="6" width="6" height="10" rx="3" fill="none" stroke={k % 2 ? "#8a5631" : "#d69a35"} strokeWidth="3" opacity=".85" /></g>)}
      </g>
      {/* 吊灯和灯下一圈亮 */}
      <rect x="199" y="0" width="2" height="30" fill="#1c1410" />
      <ellipse cx="200" cy="150" rx="170" ry="70" fill="#f3e6c9" opacity=".05" />
      <ellipse cx="200" cy="150" rx="110" ry="44" fill="#f3e6c9" opacity=".05" />
      <path d="M180 44q20-18 40 0z" fill="#c2452d" />
      <rect x="178" y="42" width="44" height="5" rx="2" fill="#9c3320" />
      <circle cx="200" cy="50" r="5" fill="#f6d27a" />
    </svg>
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
  const anyPoison = r.drinks.some((d) => d.poison);
  useEffect(() => {
    r.cards.forEach((_, k) => cue("c" + k, T_CARD * (k + 1), () => playFxSound("card_slide", sound)));
    cue("v", T_VERDICT, () => (r.devil ? playFxSound("danger", sound) : feel(r.lie ? "stamp" : "page")));
    cue("d", T_DRINK, () => playFxSound("repair", sound));
    cue("r", T_RESULT, () => { if (anyPoison) { playFxSound("sacrifice", sound); feel("lose"); } else playFxSound("healed", sound); });
  });
  const showVerdict = elapsed >= T_VERDICT;
  const showDrink = elapsed >= T_DRINK;
  const showResult = elapsed >= T_RESULT;
  const many = r.drinks.length > 1;
  const one = r.drinks[0];
  const who = (i: number) => nameOf(v, i);
  return (
    <div className="lt-reveal" role="dialog" aria-label="揭穿" data-testid="lt-reveal">
      <div className={"lt-reveal-sheet" + (showResult && anyPoison ? " dead" : "") + (r.devil && showVerdict ? " devil" : "")}>
        <p className="lt-reveal-head"><b>{who(r.caller)}</b>{r.forced ? "只能" : ""}揭穿了<b>{who(r.accused)}</b></p>
        <p className="lt-reveal-order">点单：{KIND_NAME[v.order]}</p>
        <div className="lt-reveal-cards">
          {r.cards.map((c, k) => (
            <span key={c.id} className={"lt-flip" + (elapsed >= T_CARD * (k + 1) ? " up" : "")}>
              <span className="back"><CardBack /></span>
              <span className="front"><CardFace kind={c.kind} order={v.order as Order} devil={c.devil} /></span>
            </span>
          ))}
        </div>
        <p className={"lt-verdict" + (showVerdict ? " show" : "") + (r.devil ? " devil" : r.lie ? " lie" : " truth")} data-testid="lt-verdict">
          {!showVerdict ? "　" : r.devil ? "恶魔牌！其他人都得喝" : r.lie ? `${who(r.accused)}在吹牛！` : "全是真的！"}
        </p>
        {!many && one ? (
          <div className={"lt-drink" + (showDrink ? " show" : "")}>
            <span className={"lt-drinker-big" + (showDrink && !showResult ? " sip" : "")}><Patron who={one.who} mood={showResult ? (one.poison ? "dead" : "win") : "shock"} size={78} /></span>
            <span className={"lt-drink-cup" + (showDrink && !showResult ? " shake" : "") + (showResult ? " done" : "")}>
              <Cup state={showResult && one.poison ? "poison" : showResult ? "empty" : "full"} size={46} />
            </span>
            <p data-testid="lt-drink">
              {!showDrink ? "　" : !showResult ? `${who(one.who)}端起第 ${one.cup + 1} 杯……` : one.poison ? `毒酒！${who(one.who)}出局` : `没毒，${who(one.who)}活下来了（还剩 ${CUPS - one.cup - 1} 杯）`}
            </p>
            {showResult && one.poison && <span className="lt-seal-pop"><Seal text="毒" size={64} /></span>}
          </div>
        ) : (
          <div className={"lt-drink many" + (showDrink ? " show" : "")} data-testid="lt-drink">
            {r.drinks.length === 0 && <p>没人要喝</p>}
            {r.drinks.map((d, k) => (
              <div key={d.who} className={"lt-drinker" + (showResult && d.poison ? " dead" : "")} style={{ animationDelay: `${k * 90}ms` }}>
                <Patron who={d.who} mood={showResult ? (d.poison ? "dead" : "win") : "shock"} size={44} />
                <span className={"lt-drink-cup small" + (showDrink && !showResult ? " shake" : "") + (showResult ? " done" : "")}>
                  <Cup state={showResult && d.poison ? "poison" : showResult ? "empty" : "full"} size={30} />
                </span>
                <b>{who(d.who)}</b>
                <small>{!showResult ? `第 ${d.cup + 1} 杯…` : d.poison ? "毒酒，出局" : "没毒"}</small>
              </div>
            ))}
          </div>
        )}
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
            <span className="lt-face-chip"><Patron who={i} size={30} mood={k > 0 ? "dead" : "win"} /></span>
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
